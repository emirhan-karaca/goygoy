import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WhatsAppSession, defaultYearRange } from './wa-session.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const BRIDGE_CLIENT_PATH = path.join(__dirname, 'wa-bridge.js');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
  '.json': 'application/json; charset=utf-8'
};

function encodeStats(key, value) {
  if (value instanceof Map) return { mapEntries: [...value] };
  if (value instanceof Set) return { setValues: [...value] };
  return value;
}

function sendJson(res, status, data, replacer) {
  const body = JSON.stringify(data, replacer);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff'
  });
  res.end(body);
}

function readJsonBody(req, maxBytes = 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(Object.assign(new Error('Sohbet kimlikleri 1 MB sınırını aşıyor. Daha az sohbet seç.'), { statusCode: 413 }));
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(new Error('Geçersiz JSON isteği.'));
      }
    });
    req.on('error', reject);
  });
}

function isAllowedHost(hostHeader, port) {
  if (!hostHeader) return false;
  const h = hostHeader.toLowerCase();
  return h === `127.0.0.1:${port}` || h === `localhost:${port}` || h === `[::1]:${port}`;
}

function isAllowedOrigin(originHeader, port) {
  if (!originHeader) return true;
  const o = originHeader.toLowerCase();
  return o === `http://127.0.0.1:${port}` || o === `http://localhost:${port}` || o === `http://[::1]:${port}`;
}

export function createBridgeServer({ session = new WhatsAppSession(), port = Number(process.env.PORT) || 4173 } = {}) {
  const token = crypto.randomBytes(24).toString('hex');
  const sseClients = new Set();

  const broadcast = (snapshot) => {
    const frame = `event: status\ndata: ${JSON.stringify({ ...snapshot, defaultRange: defaultYearRange() })}\n\n`;
    for (const client of sseClients) {
      try {
        client.write(frame);
      } catch {
        sseClients.delete(client);
      }
    }
  };
  session.on('update', broadcast);

  const heartbeat = setInterval(() => {
    for (const client of sseClients) {
      try {
        client.write(': ping\n\n');
      } catch {
        sseClients.delete(client);
      }
    }
  }, 20000);
  heartbeat.unref();

  let actualPort = port;

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url || '/', `http://127.0.0.1:${actualPort}`);
      const pathname = url.pathname;

      // DNS rebinding guard: accept only local loopback Host headers
      if (!isAllowedHost(req.headers.host, actualPort)) {
        return sendJson(res, 403, { error: 'Geçersiz Host başlığı.' });
      }

      // API routes require exact local Origin + per-run session token
      if (pathname.startsWith('/api/wa/')) {
        if (!isAllowedOrigin(req.headers.origin, actualPort)) {
          return sendJson(res, 403, { error: 'Geçersiz Origin başlığı.' });
        }
        const supplied =
          req.headers['x-goygoy-token'] ||
          (pathname === '/api/wa/events' ? url.searchParams.get('token') : null);
        if (supplied !== token) {
          return sendJson(res, 401, { error: 'Oturum doğrulama anahtarı geçersiz.' });
        }

        if (req.method === 'GET' && pathname === '/api/wa/status') {
          return sendJson(res, 200, {
            ...session.getSnapshot(),
            defaultRange: defaultYearRange()
          });
        }

        if (req.method === 'GET' && pathname === '/api/wa/events') {
          res.writeHead(200, {
            'Content-Type': 'text/event-stream; charset=utf-8',
            'Cache-Control': 'no-store',
            Connection: 'keep-alive',
            'X-Content-Type-Options': 'nosniff'
          });
          sseClients.add(res);
          const initial = { ...session.getSnapshot(), defaultRange: defaultYearRange() };
          res.write(`event: status\ndata: ${JSON.stringify(initial)}\n\n`);
          req.on('close', () => sseClients.delete(res));
          return;
        }

        if (req.method === 'POST' && pathname === '/api/wa/connect') {
          const { from } = await readJsonBody(req);
          const snapshot = await session.connect(from);
          return sendJson(res, 200, { ...snapshot, defaultRange: defaultYearRange() });
        }

        if (req.method === 'POST' && pathname === '/api/wa/history-start') {
          const { from } = await readJsonBody(req);
          session.setHistoryStart(from);
          return sendJson(res, 200, { from: session.historyFrom });
        }

        if (req.method === 'GET' && pathname === '/api/wa/chats') {
          const from = url.searchParams.get('from');
          const to = url.searchParams.get('to');
          return sendJson(res, 200, session.listChats(from, to));
        }

        if (req.method === 'GET' && (pathname === '/api/wa/avatar' || pathname === '/api/wa/reaction')) {
          const pic = pathname === '/api/wa/avatar'
            ? await session.getAvatar(url.searchParams.get('jid') || '')
            : await session.getReaction(url.searchParams.get('id') || '');
          if (!pic) {
            res.writeHead(204, { 'Cache-Control': 'no-store' });
            return res.end();
          }
          res.writeHead(200, {
            'Content-Type': pic.contentType,
            'Cache-Control': 'no-store',
            'X-Content-Type-Options': 'nosniff'
          });
          return res.end(pic.buffer);
        }

        if (req.method === 'POST' && pathname === '/api/wa/stop-older') {
          return sendJson(res, 200, session.stopOlderHistory());
        }

        if (req.method === 'POST' && pathname === '/api/wa/fetch-older') {
          const body = await readJsonBody(req);
          const result = await session.fetchOlderHistory({
            chatIds: body.chatIds,
            from: body.from,
            maxRounds: Math.min(8, Math.max(1, Number(body.maxRounds) || 4))
          });
          return sendJson(res, 200, {
            ...result,
            ...session.listChats(body.from, body.to)
          });
        }

        if (req.method === 'POST' && pathname === '/api/wa/search') {
          const body = await readJsonBody(req);
          return sendJson(res, 200, session.searchMessages(body));
        }

        if (req.method === 'POST' && pathname === '/api/wa/import') {
          const body = await readJsonBody(req);
          const payload = session.buildExportPayload({
            chatIds: body.chatIds,
            from: body.from,
            to: body.to,
            summaryOnly: body.summaryOnly === true
          });
          if (body.summaryOnly === true) return sendJson(res, 200, payload, encodeStats);
          if (!payload.chats.length) {
            return sendJson(res, 404, { error: 'Seçili tarih aralığında ve sohbetlerde mesaj bulunamadı.' });
          }
          return sendJson(res, 200, payload);
        }

        if (req.method === 'POST' && pathname === '/api/wa/disconnect') {
          const body = await readJsonBody(req);
          const snapshot = await session.disconnect({ logout: body.logout !== false });
          return sendJson(res, 200, { ...snapshot, defaultRange: defaultYearRange() });
        }

        return sendJson(res, 404, { error: 'Bilinmeyen API uç noktası.' });
      }

      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.writeHead(405);
        return res.end();
      }

      // Inject local bridge client script with per-run token. Only the local
      // page origin may receive the token; cross-origin <script> loads get 403.
      if (pathname === '/wa-bridge.js') {
        const site = String(req.headers['sec-fetch-site'] || '').toLowerCase();
        if (site && site !== 'same-origin' && site !== 'none') {
          res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
          return res.end('Yasak');
        }
        const clientSource = fs.readFileSync(BRIDGE_CLIENT_PATH, 'utf8');
        const localOrigins = [`http://127.0.0.1:${actualPort}`, `http://localhost:${actualPort}`, `http://[::1]:${actualPort}`];
        const body = `if(${JSON.stringify(localOrigins)}.includes(location.origin))window.__GOYGOY_TOKEN__=${JSON.stringify(token)};\n${clientSource}`;
        res.writeHead(200, {
          'Content-Type': 'text/javascript; charset=utf-8',
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff'
        });
        return res.end(req.method === 'HEAD' ? undefined : body);
      }

      // Serve index.html with local-only connect-src 'self' & /wa-bridge.js hook
      if (pathname === '/' || pathname === '/index.html') {
        let html = fs.readFileSync(path.join(DIST_DIR, 'index.html'), 'utf8');
        html = html
          .replace("connect-src 'none'", "connect-src 'self'")
          .replace('</body>', '<script src="/wa-bridge.js"></script>\n</body>');
        res.writeHead(200, {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff'
        });
        return res.end(req.method === 'HEAD' ? undefined : html);
      }

      // Serve static files from dist/ safely
      let decodedPath;
      try {
        decodedPath = decodeURIComponent(pathname);
      } catch {
        res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
        return res.end('Geçersiz yol');
      }
      const safeRel = path.normalize(decodedPath).replace(/^([/\\])+/, '');
      const fullPath = path.resolve(DIST_DIR, safeRel);
      if (!fullPath.startsWith(DIST_DIR + path.sep) || !fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        return res.end('Bulunamadı');
      }

      const ext = path.extname(fullPath).toLowerCase();
      const mime = MIME_TYPES[ext] || 'application/octet-stream';
      const content = fs.readFileSync(fullPath);
      res.writeHead(200, {
        'Content-Type': mime,
        'Cache-Control': 'no-cache',
        'X-Content-Type-Options': 'nosniff'
      });
      res.end(req.method === 'HEAD' ? undefined : content);
    } catch (err) {
      sendJson(res, err?.statusCode || 500, { error: err?.message || 'Sunucu hatası.' });
    }
  });

  server.on('close', () => {
    clearInterval(heartbeat);
    session.off('update', broadcast);
    for (const client of sseClients) {
      try {
        client.end();
      } catch {
        // Ignore
      }
    }
    sseClients.clear();
  });

  return {
    server,
    session,
    token,
    listen() {
      return new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(port, '127.0.0.1', () => {
          server.off('error', reject);
          const addr = server.address();
          actualPort = typeof addr === 'object' && addr ? addr.port : port;
          resolve({ port: actualPort, url: `http://127.0.0.1:${actualPort}` });
        });
      });
    },
    async close({ logout = true } = {}) {
      await session.disconnect({ logout });
      // Active EventSource responses would otherwise keep server.close() waiting.
      for (const client of sseClients) client.end();
      sseClients.clear();
      await new Promise((resolve) => server.close(() => resolve()));
    }
  };
}

export function openBrowser(url) {
  try {
    let child;
    if (process.platform === 'win32') {
      child = spawn('cmd', ['/c', 'start', '', url], { detached: true, stdio: 'ignore', windowsHide: true });
    } else if (process.platform === 'darwin') {
      child = spawn('open', [url], { detached: true, stdio: 'ignore' });
    } else {
      child = spawn('xdg-open', [url], { detached: true, stdio: 'ignore' });
    }
    child.on('error', () => {});
    child.unref();
    return true;
  } catch {
    return false;
  }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const noOpen = process.argv.includes('--no-open') || process.env.NO_OPEN === '1' || Boolean(process.env.CI);
  const preferredPort = Number(process.env.PORT) || 4173;
  let bridge = createBridgeServer({ port: preferredPort });

  const start = async () => {
    try {
      return await bridge.listen();
    } catch (err) {
      if (err && err.code === 'EADDRINUSE' && !process.env.PORT) {
        bridge = createBridgeServer({ port: 0 });
        return await bridge.listen();
      }
      throw err;
    }
  };

  start().then(({ url }) => {
    console.log(`\nGoygoy yerel WhatsApp Web köprüsü hazır: ${url}`);
    console.log('Verilerin ve WhatsApp oturumun yalnızca bu bilgisayarın belleğinde tutulur.');
    console.log('Kapatmak için Ctrl+C tuşlarına bas.\n');
    if (!noOpen) openBrowser(url);
  }).catch((err) => {
    console.error('Köprü sunucusu başlatılamadı:', err.message);
    process.exit(1);
  });

  let shuttingDown = false;
  const shutdown = async () => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log('\nWhatsApp oturumu kapatılıyor ve bellek temizleniyor…');
    await bridge.close({ logout: true });
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
