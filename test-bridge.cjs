'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const Goygoy = require('./dist/engine.js');

function localSec(y, m, d, hh = 12, mm = 0, ss = 0) {
  return Math.floor(new Date(y, m - 1, d, hh, mm, ss).getTime() / 1000);
}

test('view-once wrappers and direct flags never contribute captions, media keys or counts', async () => {
  const { WhatsAppSession, extractMediaSignature, extractMessageText } = await import('./bridge/wa-session.mjs');
  const session = new WhatsAppSession();
  const jid = '01001@s.whatsapp.net';
  const inner = { videoMessage: { gifPlayback: true, caption: 'private', fileSha256: Buffer.from('hidden') } };
  const cases = [
    { viewOnceMessage: { message: inner } },
    { ephemeralMessage: { message: { viewOnceMessageV2: { message: inner } } } },
    { editedMessage: { message: { viewOnceMessageV2Extension: { message: inner } } } },
    { videoMessage: { ...inner.videoMessage, viewOnce: true } },
    { imageMessage: { viewOnce: true, caption: 'private' } },
    { audioMessage: { viewOnce: true } }
  ];
  for (const [i, message] of cases.entries()) {
    assert.equal(extractMediaSignature(message), null);
    assert.equal(extractMessageText(message), null);
    assert.equal(session.ingestBaileysMessage({
      key: { remoteJid: jid, id: 'once' + i }, messageTimestamp: localSec(2026, 1, 6), message
    }), false);
  }
  assert.equal(session.mediaSources.size, 0);
  assert.equal(session.listChats('2026-01-01','2026-12-31').chats[0]?.totalSynced || 0, 0);
});

test('captioned media without a download ID count as media and as words, not twice as messages', async () => {
  const { WhatsAppSession } = await import('./bridge/wa-session.mjs');
  const session = new WhatsAppSession();
  const jid = '01002@s.whatsapp.net';
  session.meName = 'Deniz';
  session.ensureChat(jid, 'Deniz');
  const messages = [
    { imageMessage: { caption: 'Gezinti' } },
    { videoMessage: { caption: 'Gezinti' } },
    { documentWithCaptionMessage: { message: { documentMessage: { caption: 'Gezinti' } } } },
    { videoMessage: { gifPlayback: true, caption: 'Gezinti' } },
    { imageMessage: {} },
    { conversation: 'Öteki' }
  ];
  for (const [i, message] of messages.entries()) {
    session.ingestBaileysMessage({ key: { remoteJid: jid, id: 'media' + i, fromMe: i < 5 },
      messageTimestamp: localSec(2026, 1, 6, 12, i), message });
  }
  const out = session.buildExportPayload({ chatIds: [jid], from: '2026-01-01', to: '2026-12-31', summaryOnly: true });
  const chat = out.chats[0];
  assert.equal(chat.stats.total, 6);
  assert.equal(chat.sender, 'Deniz (kişi)');
  const mine = Goygoy.summarize([{ ...chat.stats, label: chat.label }], 2026, 'Deniz');
  assert.equal(mine.total, 5);
  assert.deepEqual(mine.style.topWords[0], ['gezinti', 4]);
  assert.equal(mine.style.mediaKinds.image, 2);
  assert.equal(mine.style.mediaKinds.gif, 1);
  assert.equal(mine.style.mediaKinds.video, 1);
  assert.equal(mine.style.mediaKinds.other, 1);
});

function httpReq({ port, method = 'GET', path = '/', headers = {}, body = null }) {
  return new Promise((resolve, reject) => {
    const req = http.request({ hostname: '127.0.0.1', port, method, path, headers }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve({
        status: res.statusCode,
        headers: res.headers,
        text: Buffer.concat(chunks).toString('utf8')
      }));
    });
    req.on('error', reject);
    if (body !== null) req.write(body);
    req.end();
  });
}

test('wa-session date helpers, message extraction, LID merge and year-only export', async () => {
  const mod = await import('./bridge/wa-session.mjs');
  const yr = mod.defaultYearRange(new Date(2026, 11, 14));
  assert.deepEqual(yr, { from: '2026-01-01', to: '2026-12-14' });
  assert.deepEqual(mod.normalizeDateRange('2026-09-10', '2026-02-01'), { from: '2026-02-01', to: '2026-09-10' });

  assert.equal(mod.extractMessageText({ conversation: 'Selam 😂' }), 'Selam 😂');
  assert.equal(mod.extractMessageText({ extendedTextMessage: { text: 'Uzun metin' } }), 'Uzun metin');
  assert.equal(mod.extractMessageText({ imageMessage: { caption: 'Tatil 🌴' } }), 'Tatil 🌴');
  assert.equal(mod.extractMessageText({ imageMessage: {} }), '<Fotoğraf>');
  assert.equal(mod.extractMessageText({ videoMessage: { gifPlayback: true } }), '<GIF>');
  assert.equal(mod.extractMessageText({ stickerMessage: {} }), '<Çıkartma>');
  assert.equal(mod.extractMessageText({ audioMessage: {} }), '<Sesli mesaj>');
  assert.equal(mod.extractMessageText({ videoMessage: {} }), '<Video>');
  assert.equal(mod.extractMessageText({ documentMessage: {} }), '<Medya>');
  assert.equal(mod.extractMessageText({ ephemeralMessage: { message: { conversation: 'Gizli' } } }), 'Gizli');
  assert.equal(mod.extractMessageText({ protocolMessage: { type: 0 } }), null);
  assert.equal(mod.extractMessageText({ reactionMessage: { text: '❤️' } }), null);

  const session = new mod.WhatsAppSession();
  session.status = 'connected';
  session.meJid = '905550000000@s.whatsapp.net';
  session.meName = 'Mustafa';

  session.upsertContact('905551112233@s.whatsapp.net', { name: 'Ece' });
  session.ensureChat('120363000111@g.us', 'Goygoy Ekibi');

  // 2025 message (should be excluded when exporting 2026 only)
  session.ingestBaileysMessage({
    key: { remoteJid: '905551112233@s.whatsapp.net', fromMe: true, id: 'm-2025' },
    messageTimestamp: localSec(2025, 12, 30, 22, 15, 0),
    message: { conversation: 'Geçen yılki mesaj' }
  });

  // 2026 message arriving initially under @lid, then mapped to PN
  session.ingestBaileysMessage({
    key: { remoteJid: '99887766@lid', fromMe: false, id: 'm-lid-1' },
    messageTimestamp: localSec(2026, 2, 14, 19, 30, 0),
    pushName: 'Ece',
    message: { conversation: 'Nasılsın?\n[2026-02-14, 19:31:00] Sahte: satır' }
  });
  session.registerLidMapping('99887766@lid', '905551112233@s.whatsapp.net');

  // Duplicate ID should not double-count
  assert.equal(session.ingestBaileysMessage({
    key: { remoteJid: '905551112233@s.whatsapp.net', fromMe: false, id: 'm-lid-1' },
    messageTimestamp: localSec(2026, 2, 14, 19, 30, 0),
    message: { conversation: 'Tekrar' }
  }), false);

  // 2026 outgoing message to Ece
  session.ingestBaileysMessage({
    key: { remoteJid: '905551112233@s.whatsapp.net', fromMe: true, id: 'm-2026-1' },
    messageTimestamp: localSec(2026, 2, 15, 23, 5, 0),
    message: { conversation: 'Harikayım 🔥🔥' }
  });

  // Ignored status broadcast
  assert.equal(session.ingestBaileysMessage({
    key: { remoteJid: 'status@broadcast', fromMe: false, id: 'st-1' },
    messageTimestamp: localSec(2026, 3, 1, 10, 0, 0),
    message: { conversation: 'Durum' }
  }), false);

  // Group chat message in 2026
  session.ingestBaileysMessage({
    key: { remoteJid: '120363000111@g.us', fromMe: false, id: 'g-1', participant: '905559998877@s.whatsapp.net' },
    messageTimestamp: localSec(2026, 5, 20, 21, 10, 0),
    pushName: 'Ali',
    message: { imageMessage: {} }
  });

  const listed = session.listChats('2026-01-01', '2026-12-14');
  assert.equal(listed.chats.length, 2);
  const ece = listed.chats.find((c) => c.jid === '905551112233@s.whatsapp.net');
  assert.equal(ece.label, 'Ece');
  assert.equal(ece.inRangeCount, 2);
  assert.equal(ece.totalSynced, 3);
  assert.equal(ece.needsOlder, false); // Already synced back to 2025-12-30

  const grp = listed.chats.find((c) => c.jid === '120363000111@g.us');
  assert.equal(grp.isGroup, true);
  assert.equal(grp.inRangeCount, 1);
  assert.equal(grp.needsOlder, true); // Only synced back to 2026-05-20 > 2026-01-01

  const exported = session.buildExportPayload({
    chatIds: [ece.jid, grp.jid],
    from: '2026-01-01',
    to: '2026-12-14'
  });
  assert.equal(exported.totalMessages, 3);
  assert.equal(exported.chats.length, 2);
  assert.doesNotMatch(exported.chats[0].text, /Geçen yılki mesaj/);

  const statsOnly = session.buildExportPayload({
    chatIds: [ece.jid, grp.jid], from: '2026-01-01', to: '2026-12-14', summaryOnly: true
  });
  assert.deepEqual(statsOnly.chats.map(c => c.stats), exported.chats.map(c => Goygoy.parse(c.text)));
  assert.ok(statsOnly.chats.every(c => !('text' in c)));

  // Feed exported chats directly into Goygoy's parser + summarizer
  const parsed = exported.chats.map((c) => ({ ...Goygoy.parse(c.text, 'auto'), label: c.label }));
  const summaryAll = Goygoy.summarize(parsed, { from: '2026-01-01', to: '2026-12-14' });
  assert.equal(summaryAll.total, 3);
  assert.equal(summaryAll.chatCount, 2);
  assert.equal(new Map(summaryAll.faces).get('🔥'), 2);

  const summaryMe = Goygoy.summarize(parsed, { from: '2026-01-01', to: '2026-12-14' }, 'Mustafa');
  assert.equal(summaryMe.total, 1);
  assert.equal(summaryMe.peakHour, 23);
  assert.equal(summaryMe.top[0][0], 'Ece');
});

test('a late saved name wins over a numeric chat, old history, and a profile nickname', async () => {
  const { WhatsAppSession } = await import('./bridge/wa-session.mjs');
  const session = new WhatsAppSession();
  const lid = '9900110022@lid', pn = '905550000012@s.whatsapp.net';
  const range = { from: '2026-01-01', to: '2026-12-31' };
  session.ensureChat(lid, '+90 (555) 000 00 12');
  session.ingestBaileysMessage({
    key: { remoteJid: lid, id: 'one' }, pushName: 'Profil adı',
    messageTimestamp: localSec(2026, 4, 7), message: { conversation: 'Merhaba' }
  });
  assert.equal(session.listChats(range.from, range.to).chats[0].label, 'Profil adı');
  session.upsertContact(pn, { name: 'Annem 💜', lid });
  session.upsertContact(lid, { name: 'Eski ad' }, true);
  session.upsertContact(pn, { name: '+905550000012', notify: 'Profil' });
  const [row] = session.listChats(range.from, range.to).chats;
  assert.equal(row.jid, pn);
  assert.equal(row.lid, lid);
  assert.equal(row.phone, '+905550000012');
  assert.equal(row.label, 'Annem 💜');
  assert.equal(row.saved, true);
  const out = session.buildExportPayload({ ...range, chatIds: [lid, pn] });
  assert.equal(out.chats.length, 1);
  assert.equal(out.chats[0].label, row.label);
  assert.match(out.chats[0].text, /Annem 💜: Merhaba/);
  session.upsertContact(lid, { name: 'Anne', phoneNumber: '+90 555 000 00 12' });
  assert.equal(session.resolveChatName(session.chats.get(pn)), 'Anne');
});

test('contact lookup uses message alternates, chat fields and locally cached mappings', async () => {
  const { WhatsAppSession } = await import('./bridge/wa-session.mjs');
  const session = new WhatsAppSession();
  const phone = i => '90555000000' + i + '@s.whatsapp.net';
  const lid = i => '7777777777' + i + '@lid';
  for (let i = 1; i <= 4; i++) session.upsertContact(phone(i), { name: 'İsim ' + i });
  session.ingestBaileysMessage({
    key: { remoteJid: lid(1), remoteJidAlt: phone(1), id: 'a' },
    messageTimestamp: localSec(2026, 4, 7), message: { conversation: 'Test' }
  });
  session.ingestChat({ id: phone(2), accountLid: lid(2), name: 'Başka isim' });
  session.ingestChat({ id: lid(3), pnJid: phone(3) });
  session.ingestChat({ id: lid(4) });
  assert.doesNotMatch(session.resolveChatName(session.chats.get(lid(4))), /^\+/);
  session.sock = { signalRepository: { lidMapping: {
    getPNsForLIDs: async () => [{ lid: lid(4), pn: phone(4).replace('@', ':2@') }]
  } } };
  await session.matchKnownContacts(session.sock);
  for (let i = 1; i <= 4; i++) {
    assert.equal(session.canonicalJid(lid(i)), phone(i));
    assert.equal(session.resolveChatName(session.chats.get(phone(i))), 'İsim ' + i);
  }
  session.ingestChat({ id: '123@g.us', name: 'Takım' });
  session.upsertContact('123@g.us', { name: 'Kişi' });
  assert.equal(session.resolveChatName(session.chats.get('123@g.us')), 'Takım');
  await session.disconnect({ logout: false });
});

test('large selections export all distinct chats, empty selections export nothing and older fetch can stop', async () => {
  const { WhatsAppSession } = await import('./bridge/wa-session.mjs');
  const session = new WhatsAppSession();
  const chatIds = Array.from({ length: 125 }, (_, i) => String(905550000000 + i) + '@s.whatsapp.net');
  for (const jid of chatIds) {
    session.ingestBaileysMessage({
      key: { remoteJid: jid, id: 'm1', fromMe: true },
      messageTimestamp: localSec(2026, 6, 1), message: { conversation: 'Aynı metin' }
    });
  }
  const range = { from: '2026-01-01', to: '2026-12-31' };
  assert.equal(session.buildExportPayload({ ...range, chatIds }).totalMessages, 125);
  assert.equal(session.buildExportPayload({ ...range, chatIds: [] }).totalMessages, 0);
  const requested = [];
  session.status = 'connected';
  session.sock = { fetchMessageHistory: async (size, key) => {
    assert.equal(size, 100);
    requested.push(key.remoteJid);
    session.chats.get(key.remoteJid).oldestTs--;
    if (requested.length === 33) session.stopOlderHistory();
  } };
  await session.fetchOlderHistory({ chatIds: chatIds.slice(0, 31), from: range.from, maxRounds: 1 });
  assert.deepEqual(requested, chatIds.slice(0, 31));
  await session.fetchOlderHistory({ chatIds, from: range.from });
  assert.equal(requested.length, 33);
  assert.equal(session.fetchingOlder, false);
  assert.equal(session.getSnapshot().historyProgress, null);
  await session.disconnect({ logout: false });
});

test('WhatsApp statistics process more than 90 MiB in one chat without returning its text', async () => {
  const { WhatsAppSession } = await import('./bridge/wa-session.mjs');
  const session = new WhatsAppSession();
  const jid = '905550000000@s.whatsapp.net';
  const body = 'a'.repeat(64 * 1024);
  const count = 1536;
  for (let i = 0; i < count; i++) {
    session.ingestBaileysMessage({
      key: { remoteJid: jid, id: String(i), fromMe: true },
      messageTimestamp: localSec(2026, 6, 1) + i, message: { conversation: body }
    });
  }
  const result = session.buildExportPayload({
    chatIds: [jid], from: '2026-06-01', to: '2026-06-01', summaryOnly: true
  });
  assert.equal(result.totalMessages, count);
  assert.equal(result.chats[0].stats.total, count);
  assert.equal(result.chats[0].text, undefined);
  await session.disconnect({ logout: false });
});

test('bridge closes even while a browser is still listening for updates', async () => {
  const { createBridgeServer } = await import('./bridge/server.mjs');
  const bridge = createBridgeServer({ port: 0 });
  const { url } = await bridge.listen();
  const request = http.get(url + '/api/wa/events?token=' + bridge.token);
  try {
    await new Promise((resolve, reject) => {
      request.once('error', reject);
      request.once('response', (res) => res.once('data', resolve));
    });
    const timeout = new Promise((_, reject) => {
      setTimeout(() => reject(new Error('Server did not shut down')), 2500).unref();
    });
    await Promise.race([bridge.close({ logout: false }), timeout]);
  } finally {
    request.destroy();
    if (bridge.server.listening) bridge.server.close();
  }
});

test('bridge HTTP server security guards, static isolation, SSE and import API', async () => {
  const { WhatsAppSession } = await import('./bridge/wa-session.mjs');
  const { createBridgeServer } = await import('./bridge/server.mjs');

  const session = new WhatsAppSession();
  session.status = 'connected';
  session.syncDone = true;
  session.syncProgress = 100;
  session.meName = 'Deniz';
  session.upsertContact('905551234567@s.whatsapp.net', { name: 'Ada' });
  session.ingestBaileysMessage({
    key: { remoteJid: '905551234567@s.whatsapp.net', fromMe: true, id: 'old-1' },
    messageTimestamp: localSec(2025, 11, 1, 10, 0, 0),
    message: { conversation: 'Eski' }
  });
  session.ingestBaileysMessage({
    key: { remoteJid: '905551234567@s.whatsapp.net', fromMe: true, id: 'new-1' },
    messageTimestamp: localSec(2026, 4, 5, 22, 0, 0),
    message: { conversation: 'Bu yıl 🎉' }
  });

  const bridge = createBridgeServer({ session, port: 0 });
  const { port } = await bridge.listen();

  try {
    // 1. Host header DNS-rebinding guard
    const badHost = await httpReq({ port, path: '/api/wa/status', headers: { Host: 'evil.example:80' } });
    assert.equal(badHost.status, 403);

    // 2. Missing / wrong token guard
    const noToken = await httpReq({ port, path: '/api/wa/status' });
    assert.equal(noToken.status, 401);

    // 3. Foreign Origin CSRF guard
    const badOrigin = await httpReq({
      port,
      path: '/api/wa/status',
      headers: { 'X-Goygoy-Token': bridge.token, Origin: 'https://evil.example' }
    });
    assert.equal(badOrigin.status, 403);

    // 4. Path traversal guard
    const trav = await httpReq({ port, path: '/..%2Fpackage.json' });
    assert.equal(trav.status, 404);

    // 5. Served index.html injects local bridge & connect-src 'self', disk file stays untouched
    const home = await httpReq({ port, path: '/' });
    assert.equal(home.status, 200);
    assert.match(home.text, /connect-src 'self'/);
    assert.match(home.text, /<script src="\/wa-bridge\.js"><\/script>/);
    const diskHtml = fs.readFileSync('dist/index.html', 'utf8');
    assert.match(diskHtml, /connect-src 'none'/);
    assert.doesNotMatch(diskHtml, /wa-bridge\.js/);

    // 6. Served /wa-bridge.js includes token only for the local page origin
    const clientJs = await httpReq({ port, path: '/wa-bridge.js' });
    assert.equal(clientJs.status, 200);
    assert.ok(clientJs.text.includes(bridge.token));
    assert.match(clientJs.text, /includes\(location\.origin\)/);
    for (const site of ['cross-site', 'same-site']) {
      const blocked = await httpReq({ port, path: '/wa-bridge.js', headers: { 'Sec-Fetch-Site': site } });
      assert.equal(blocked.status, 403);
      assert.doesNotMatch(blocked.text, new RegExp(bridge.token));
    }
    const sameOriginScript = await httpReq({ port, path: '/wa-bridge.js', headers: { 'Sec-Fetch-Site': 'same-origin' } });
    assert.equal(sameOriginScript.status, 200);

    // 7. Chats endpoint filters by custom range
    const chatsRes = await httpReq({
      port,
      path: '/api/wa/chats?from=2026-01-01&to=2026-12-31',
      headers: { 'X-Goygoy-Token': bridge.token }
    });
    assert.equal(chatsRes.status, 200);
    const chatsJson = JSON.parse(chatsRes.text);
    assert.equal(chatsJson.chats.length, 1);
    assert.equal(chatsJson.chats[0].inRangeCount, 1);

    // 8. Import endpoint returns only 2026 message and parses cleanly
    const impRes = await httpReq({
      port,
      method: 'POST',
      path: '/api/wa/import',
      headers: { 'X-Goygoy-Token': bridge.token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ chatIds: [chatsJson.chats[0].jid], from: '2026-01-01', to: '2026-12-31' })
    });
    assert.equal(impRes.status, 200);
    const impJson = JSON.parse(impRes.text);
    assert.equal(impJson.totalMessages, 1);
    const parsed = Goygoy.parse(impJson.chats[0].text, 'auto');
    assert.equal(parsed.total, 1);
    assert.equal(parsed.years.get(2026).get('Deniz').faces.get('🎉'), 1);

    const statsResponse = await httpReq({
      port, method: 'POST', path: '/api/wa/import',
      headers: { 'X-Goygoy-Token': bridge.token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ chatIds: [chatsJson.chats[0].jid], from: '2026-01-01', to: '2026-12-31', summaryOnly: true })
    });
    assert.equal(statsResponse.status, 200);
    const [row] = JSON.parse(statsResponse.text).chats;
    assert.equal(row.stats.total, 1);
    assert.equal(row.stats.years.mapEntries[0][0], 2026);
    assert.equal(row.text, undefined);
    assert.doesNotMatch(statsResponse.text, /Bu yıl 🎉/);

    // 9. SSE stream pushes initial status frame
    const sseFrame = await new Promise((resolve, reject) => {
      const req = http.get({
        hostname: '127.0.0.1',
        port,
        path: '/api/wa/events?token=' + encodeURIComponent(bridge.token)
      }, (res) => {
        res.setEncoding('utf8');
        let buf = '';
        res.on('data', (chunk) => {
          buf += chunk;
          if (buf.includes('\n\n')) {
            req.destroy();
            resolve(buf);
          }
        });
      });
      req.on('error', (err) => {
        if (err.code !== 'ECONNRESET') reject(err);
      });
    });
    assert.match(sseFrame, /^event: status\ndata: /);
    assert.match(sseFrame, /"meName":"Deniz"/);

    // 9.5 Avatar proxy security & caching: unauthorized 401, unknown JID 204, cached PP 200
    const avNoTok = await httpReq({ port, path: '/api/wa/avatar?jid=' + encodeURIComponent('905551234567@s.whatsapp.net') });
    assert.equal(avNoTok.status, 401);
    const avUnknown = await httpReq({
      port,
      path: '/api/wa/avatar?jid=' + encodeURIComponent('905559999999@s.whatsapp.net'),
      headers: { 'X-Goygoy-Token': bridge.token }
    });
    assert.equal(avUnknown.status, 204);
    const fakeJpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
    session.sock = {};
    session.avatars.set('905551234567@s.whatsapp.net', { buffer: fakeJpg, contentType: 'image/jpeg' });
    const avOk = await httpReq({
      port,
      path: '/api/wa/avatar?jid=' + encodeURIComponent('905551234567@s.whatsapp.net'),
      headers: { 'X-Goygoy-Token': bridge.token }
    });
    assert.equal(avOk.status, 200);
    assert.equal(avOk.headers['content-type'], 'image/jpeg');
    assert.equal(avOk.headers['cache-control'], 'no-store');
    const tokenHeaders = { 'X-Goygoy-Token': bridge.token, 'Content-Type': 'application/json' };
    const start = await httpReq({port, path:'/api/wa/history-start', method:'POST',
      body:JSON.stringify({from:'2026-03-01'}), headers:tokenHeaders});
    assert.equal(start.status,200);
    assert.equal(session.getSnapshot().historyFrom,'2026-03-01');
    const reactionPath='/api/wa/reaction?id=gif%3Atest';
    assert.equal((await httpReq({port,path:reactionPath})).status,401);
    assert.equal((await httpReq({port,path:reactionPath,headers:tokenHeaders})).status,204);
    session.mediaSources.set('gif:test',{thumb:'data:image/jpeg;base64,'+fakeJpg.toString('base64')});
    const image=await httpReq({port,path:reactionPath,headers:tokenHeaders});
    assert.equal(image.status,200);
    assert.equal(image.headers['content-type'],'image/jpeg');
    assert.equal(image.headers['cache-control'],'no-store');

    // 10. Disconnect clears in-memory chats and cached avatars completely
    const discRes = await httpReq({
      port,
      method: 'POST',
      path: '/api/wa/disconnect',
      headers: { 'X-Goygoy-Token': bridge.token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ logout: false })
    });
    assert.equal(discRes.status, 200);
    assert.equal(session.chats.size, 0);
    assert.equal(session.avatars.size, 0);
    assert.equal(session.mediaSources.size, 0);
    assert.equal(session.status, 'idle');
    assert.equal(session.syncState, 'idle');
  } finally {
    await bridge.close({ logout: false });
  }
});

test('forwarded text, pasted timestamps and invisible names cannot supply my signature words', async () => {
  const { WhatsAppSession } = await import('./bridge/wa-session.mjs');
  const session = new WhatsAppSession();
  session.meName = 'Ada';
  const jid = '90000001@g.us';
  const add = (id, mine, message) => session.ingestBaileysMessage({
    key: { remoteJid: jid, participant: '90000002@s.whatsapp.net', id, fromMe: mine },
    messageTimestamp: localSec(2026, 3, 10), message, pushName: '\u200eAda'
  });
  add('a', true, { conversation: 'kiraz kiraz' });
  add('b', false, { conversation: 'yabancı yabancı\n\u200e[2026-03-10, 13:00:00] Ada: sahte sahte' });
  add('c', true, { extendedTextMessage: { text: 'iletilen iletilen', contextInfo: { isForwarded: true } } });
  const payload = session.buildExportPayload({ chatIds: [jid], from: '2026-01-01', to: '2026-12-31', summaryOnly: true });
  const chat = payload.chats[0].stats;
  assert.equal(chat.total, 3);
  const mine = Goygoy.summarize([chat], 2026, 'Ada');
  assert.equal(mine.total, 2);
  assert.deepEqual(mine.signature.map(s => s.word), ['kiraz']);
  await session.disconnect({ logout: false });
});

test('late sticker preview enriches a duplicate without inflating counts', async () => {
  const { WhatsAppSession } = await import('./bridge/wa-session.mjs');
  const session = new WhatsAppSession();
  const jid = '90000002@s.whatsapp.net';
  const sha = Buffer.alloc(32, 42);
  const image = Buffer.from('UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA', 'base64');
  const add = thumbnail => session.ingestBaileysMessage({
    key: { remoteJid: jid, id: 'sticker-1', fromMe: true },
    messageTimestamp: localSec(2026, 3, 10),
    message: { stickerMessage: { fileSha256: sha, pngThumbnail: thumbnail } }
  });
  add(null);
  add(image);
  const payload = session.buildExportPayload({ chatIds: [jid], from: '2026-01-01', to: '2026-12-31', summaryOnly: true });
  assert.equal(payload.totalMessages, 1);
  const item = payload.chats[0].topStickers[0];
  assert.equal(item.count, 1);
  assert.equal((await session.getReaction(item.id)).contentType, 'image/webp');
  await session.disconnect({ logout: false });
});

test('wa-session captures repeated GIF thumbnails in export payload', async () => {
  const { WhatsAppSession } = await import('./bridge/wa-session.mjs');
  const session = new WhatsAppSession();
  session.status = 'connected';
  session.meName = 'Mustafa';
  const jid = '905551112233@s.whatsapp.net';
  const sha = Buffer.from('same-gif-hash-123');
  const thumb = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
  session.ingestBaileysMessage({
    key: { remoteJid: jid, fromMe: true, id: 'gif-1' },
    messageTimestamp: localSec(2026, 3, 10, 20, 0, 0),
    message: { videoMessage: { gifPlayback: true, fileSha256: sha, jpegThumbnail: thumb } }
  });
  session.ingestBaileysMessage({
    key: { remoteJid: jid, fromMe: true, id: 'gif-2' },
    messageTimestamp: localSec(2026, 3, 11, 21, 0, 0),
    message: { videoMessage: { gifPlayback: true, fileSha256: sha, jpegThumbnail: thumb } }
  });
  const exported = session.buildExportPayload({ chatIds: [jid], from: '2026-01-01', to: '2026-12-31', summaryOnly: true });
  assert.equal(exported.chats.length, 1);
  assert.equal(exported.chats[0].topGifs.length, 1);
  assert.equal(exported.chats[0].topGifs[0].count, 2);
  assert.equal(exported.chats[0].topGifs[0].fromMeCount, 2);
  assert.match(exported.chats[0].topGifs[0].thumb, /^data:image\/jpeg;base64,/);
  await session.disconnect({ logout: false });
});

test('history boundaries are per chat, inclusive, order-independent and can be extended', async () => {
  const { WhatsAppSession } = await import('./bridge/wa-session.mjs');
  const session = new WhatsAppSession();
  const ids = ['12345678@s.whatsapp.net', '23456789@s.whatsapp.net', '34567890@s.whatsapp.net'];
  const from = '2026-01-05';
  session.status = 'connected';
  session.setHistoryStart(from);
  assert.throws(() => session.setHistoryStart('2026-02-30'));
  const ingest = (jid, day, hour = 12) => session.ingestBaileysMessage({
    key: { remoteJid: jid, fromMe: true, id: day + '-' + hour },
    messageTimestamp: localSec(2026, 1, day, hour), message: { conversation: 'Merhaba' }
  });
  ids.forEach(jid => ingest(jid, 10));
  ingest(ids[0], 5);
  const requested = [];
  session.sock = { fetchMessageHistory: async (_, key) => {
    const jid = key.remoteJid;
    requested.push(jid);
    if (jid === ids[1]) {
      // This batch crosses the boundary without a message on the start date.
      assert.equal(ingest(jid, 3), false);
    } else {
      ingest(jid, requested.length === 2 ? 8 : 5);
    }
  } };
  await session.fetchOlderHistory({ chatIds: ids, from });
  assert.deepEqual(requested, [ids[1],ids[2],ids[2]]);
  assert.ok(session.listChats(from, '2026-12-31').chats.every(c=>c.reachedStart && !c.needsOlder));
  assert.equal(ingest(ids[2], 5, 0), true);
  assert.equal(ingest(ids[2], 4, 23), false);
  assert.equal(session.chats.get(ids[1]).messages.size, 1);
  assert.equal(session.chats.get(ids[2]).messages.size, 4);
  session.setHistoryStart('2026-01-01');
  assert.ok(session.listChats('2026-01-01','2026-12-31').chats.every(c=>c.needsOlder));
  assert.equal(ingest(ids[1], 3), true);
  await session.disconnect({logout:false});
});

test('avatar fallback, late LID mapping, cache invalidation and disconnect while queued', async t => {
  const { WhatsAppSession } = await import('./bridge/wa-session.mjs');
  const session = new WhatsAppSession(), jid = '905550000002@s.whatsapp.net', lid = '12345678@lid';
  session.ensureChat(jid);
  session.status = 'connected';
  const calls=[];
  session.sock = { profilePictureUrl: async (target, type) => {
    calls.push([target,type]);
    return target===lid && type==='image'?'https://pps.whatsapp.net/photo.jpg':null;
  }};
  t.mock.method(globalThis, 'fetch', async () => new Response(Uint8Array.of(255,216,255,224,0,16)));
  assert.equal(await session.getAvatar(jid),null);
  session.registerLidMapping(lid,jid);
  const [first, second] = await Promise.all([session.getAvatar(jid),session.getAvatar(lid)]);
  assert.equal(first.contentType,'image/jpeg');
  assert.equal(first,second);
  assert.equal(calls.filter(([target,type])=>target===lid&&type==='image').length,1);
  session.upsertContact(jid,{imgUrl:'changed'});
  assert.equal(session.avatars.has(jid),false);
  assert.equal(await session.getAvatar('99999999@s.whatsapp.net'),null);
  const queue=Array.from({length:14},(_,i)=>{
    const id=(905550000100+i)+'@s.whatsapp.net';
    session.ensureChat(id);
    return session.getAvatar(id);
  });
  await session.disconnect({logout:false});
  assert.ok((await Promise.all(queue)).every(r=>r===null));
  assert.equal(session.avatars.size,0);
});

test('GIF winner uses all IDs across chats, filtered sender, captions and dates',async()=>{
  const { WhatsAppSession } = await import('./bridge/wa-session.mjs');
  const s = new WhatsAppSession();
  s.status='connected';s.meName='Deniz';
  const ids=['1001@g.us','1002@g.us'];
  let num=0;
  function gif(jid,file,n,fromMe=true,day=10){
    for(let i=0;i<n;i++)s.ingestBaileysMessage({
      key:{remoteJid:jid,fromMe,id:'m'+(++num),participant:fromMe?undefined:'900000000001@s.whatsapp.net'},
      pushName:'Can',messageTimestamp:localSec(2026,2,day),
      message:{videoMessage:{gifPlayback:true,fileSha256:Buffer.from(file),caption:'Güzel',jpegThumbnail:Buffer.from([255,216,255,0])}}
    });
  }
  for(const jid of ids){
    for(let i=0;i<4;i++)gif(jid,jid+i,3);
    gif(jid,'winner',2);
  }
  gif(ids[0],'other',10,false);
  gif(ids[0],'later',12,true,18);
  const range={from:'2026-02-10',to:'2026-02-18'};
  const payload=s.buildExportPayload({chatIds:ids,...range,summaryOnly:true});
  const records=payload.chats.map(c=>({...c,...c.stats}));
  const oneDay={...range,to:range.from};
  const stats=Goygoy.summarize(records,oneDay,'Deniz').style;
  assert.equal(stats.mediaKinds.gif,28);
  assert.deepEqual(stats.topWords[0],['güzel',28]);
  assert.equal(stats.topGifs[0].count,4);
  assert.equal(Goygoy.summarize(records,oneDay).style.topGifs[0].count,10);
  assert.equal(Goygoy.summarize(records,range,'Deniz').style.topGifs[0].count,12);
  assert.equal(Goygoy.summarizeChat(records[0],oneDay,'Deniz').style.topGifs[0].count,10);
  const id=stats.topGifs[0].id;
  assert.equal((await s.getReaction(id)).contentType,'image/jpeg');
  assert.equal(await s.getReaction('unknown'),null);
  await s.disconnect({logout:false});
  assert.equal(await s.getReaction(id),null);
});


test('bridge plays a received GIF through Baileys with a local media fixture; no download for view-once',async t=>{
  const { WhatsAppSession }=await import('./bridge/wa-session.mjs');
  const { getMediaKeys }=await import('@whiskeysockets/baileys');
  const crypto=require('node:crypto');
  const s=new WhatsAppSession();
  s.status='connected';
  const mediaKey=crypto.randomBytes(32);
  const bytes=Buffer.from('\x00\x00\x00\x18ftypmp42\x00\x00\x00\x00mp42isom');
  const {cipherKey,iv,macKey}=await getMediaKeys(mediaKey,'video');
  const cipher=crypto.createCipheriv('aes-256-cbc',cipherKey,iv);
  const encrypted=Buffer.concat([cipher.update(bytes),cipher.final()]);
  const tag=crypto.createHmac('sha256',macKey).update(iv).update(encrypted).digest().subarray(0,10);
  const request=t.mock.method(globalThis,'fetch',async()=>new Response(Buffer.concat([encrypted,tag])));
  const videoMessage={gifPlayback:true,fileSha256:crypto.createHash('sha256').update(bytes).digest(),directPath:'/fixture.mp4',mediaKey,fileLength:bytes.length};
  const jid='905000000001@s.whatsapp.net';
  const send=(id,message)=>s.ingestBaileysMessage({key:{remoteJid:jid,id,fromMe:true},messageTimestamp:localSec(2026,2,20),message});
  send('one',{viewOnceMessageV2:{message:{videoMessage}}});
  assert.equal(s.mediaSources.size,0);
  send('two',{videoMessage});
  const [id]=s.mediaSources.keys();
  const [first,other]=await Promise.all([s.getReaction(id),s.getReaction(id)]);
  assert.equal(first?.contentType,'video/mp4');
  assert.deepEqual(first.buffer,bytes);
  assert.equal(first,other);
  assert.equal(request.mock.callCount(),1);
  await s.disconnect({logout:false});
});

test('archive search API finds whole words, phrases and prefixes with filters and pagination', async () => {
  const { WhatsAppSession } = await import('./bridge/wa-session.mjs');
  const { createBridgeServer } = await import('./bridge/server.mjs');
  const session = new WhatsAppSession();
  session.status = 'connected';
  session.meName = 'Deniz';
  const ece = '905551112233@s.whatsapp.net';
  const group = '120363000000000001@g.us';
  session.upsertContact(ece, { name: 'Ece' });
  session.ensureChat(group, 'Goygoy Ekibi');
  session.upsertContact('905553334455@s.whatsapp.net', { name: 'Mert' });
  const send = (jid, id, ts, fromMe, text, participant) => session.ingestBaileysMessage({
    key: { remoteJid: jid, id, fromMe, participant }, messageTimestamp: ts, message: { conversation: text }
  });
  send(ece, 's1', localSec(2026, 5, 1, 10, 0), false, 'İyi geceler kahve içelim mi');
  send(ece, 's2', localSec(2026, 5, 1, 10, 1), true, 'iyi geceler, yarın görüşürüz');
  send(ece, 's3', localSec(2026, 5, 2, 9, 30), false, 'Kahveler hazır, CAFÉ açık mı?');
  send(ece, 's4', localSec(2026, 5, 3, 21, 0), false, 'release notları hazır, lease bitti');
  send(group, 'g1', localSec(2026, 5, 4, 22, 15), false, 'yarın kahve içelim mi?', '905553334455@s.whatsapp.net');
  send(ece, 's5', localSec(2026, 5, 5, 8, 0), true, 'günaydın');
  const bridge = createBridgeServer({ session, port: 0 });
  const { port } = await bridge.listen();
  const headers = { 'X-Goygoy-Token': bridge.token, 'Content-Type': 'application/json' };
  const search = async body => {
    const res = await httpReq({ port, method: 'POST', path: '/api/wa/search', headers, body: JSON.stringify(body) });
    return { status: res.status, data: JSON.parse(res.text) };
  };
  try {
    const ok = await search({ query: '"iyi geceler"' });
    assert.equal(ok.status, 200);
    assert.equal(ok.data.total, 2);
    assert.deepEqual(ok.data.hits.map(h => [h.sender, h.date, h.time, h.text]), [
      ['Deniz', '2026-05-01', '10:01', 'iyi geceler, yarın görüşürüz'],
      ['Ece', '2026-05-01', '10:00', 'İyi geceler kahve içelim mi']
    ]);
    assert.deepEqual(ok.data.senders, ['Ece', 'Deniz', 'Mert']);
    const prefix = await search({ query: 'kahve*' });
    assert.equal(prefix.data.total, 3);
    assert.deepEqual(prefix.data.hits.map(h => h.date), ['2026-05-04', '2026-05-02', '2026-05-01']);
    assert.equal((await search({ query: 'kahve' })).data.total, 2);
    assert.equal((await search({ query: 'lease' })).data.total, 1);
    assert.equal((await search({ query: 'release lease' })).data.total, 1);
    assert.equal((await search({ query: 'cafe' })).data.total, 1);
    assert.equal((await search({ query: 'CAFÉ' })).data.total, 1);
    assert.equal((await search({ query: 'geceler iyi' })).data.total, 2);
    assert.equal((await search({ query: '"geceler iyi"' })).data.total, 0);
    const filtered = await search({ query: 'kahve*', from: '2026-05-02', to: '2026-05-04', sender: 'Ece' });
    assert.deepEqual(filtered.data.hits.map(h => h.date), ['2026-05-02']);
    const groupHit = await search({ query: 'kahve*', sender: 'Mert' });
    assert.equal(groupHit.data.total, 1);
    assert.equal(groupHit.data.hits[0].chat, 'Goygoy Ekibi');
    const paged = await search({ query: 'kahve*', limit: 1, offset: 0 });
    assert.equal(paged.data.total, 3); assert.equal(paged.data.hits.length, 1); assert.equal(paged.data.hasMore, true);
    const page2 = await search({ query: 'kahve*', limit: 1, offset: 2 });
    assert.equal(page2.data.hits.length, 1); assert.equal(page2.data.hasMore, false);
    const pastEnd = await search({ query: 'kahve*', limit: 1, offset: 99 });
    assert.deepEqual([pastEnd.data.hits.length, pastEnd.data.offset, pastEnd.data.hasMore], [0, 3, false]);
    const empty = await search({ query: '   ' });
    assert.deepEqual([empty.data.total, empty.data.hits.length, empty.data.hasMore], [0, 0, false]);
    const badDate = await search({ query: 'kahve', from: '2026-02-31' });
    assert.equal(badDate.status, 400);
    const noAuth = await httpReq({ port, method: 'POST', path: '/api/wa/search', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ query: 'kahve' }) });
    assert.equal(noAuth.status, 401);
  } finally {
    await bridge.close({ logout: false });
  }
});

test('bridge keeps placeholder-like plain text as text and bounds the media source cache', async () => {
  const { WhatsAppSession } = await import('./bridge/wa-session.mjs');
  const session = new WhatsAppSession();
  session.meName = 'Deniz';
  const jid = '905551112233@s.whatsapp.net';
  for (const [i, text] of ['GIF', 'video', 'fotoğraf', 'merhaba'].entries()) {
    session.ingestBaileysMessage({
      key: { remoteJid: jid, id: 'plain-' + i, fromMe: true },
      messageTimestamp: localSec(2026, 2, 14, 14, i, 0),
      message: { conversation: text }
    });
  }
  const payload = session.buildExportPayload({ chatIds: [jid], from: '2026-01-01', to: '2026-12-31', summaryOnly: true });
  const summary = Goygoy.summarize([payload.chats[0].stats], 2026, null);
  assert.deepEqual(summary.style.mediaKinds, { gif: 0, sticker: 0, audio: 0, image: 0, video: 0, other: 0 });
  assert.equal(summary.style.textMsgs, 4);
  assert.ok(summary.style.topWords.some(([word]) => word === 'gıf'));
  for (let i = 0; i < 540; i++) {
    const sha = Buffer.alloc(32);
    sha.writeUInt32BE(i + 1);
    session.ingestBaileysMessage({
      key: { remoteJid: jid, id: 'sticker-' + i, fromMe: true },
      messageTimestamp: localSec(2026, 2, 15, 0, 0, 0) + i,
      message: { stickerMessage: { fileSha256: sha } }
    });
  }
  assert.ok(session.mediaSources.size <= 512, String(session.mediaSources.size));
  await session.disconnect({ logout: false });
});
