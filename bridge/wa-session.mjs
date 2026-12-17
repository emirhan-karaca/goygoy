import { createHash } from 'node:crypto';
import { EventEmitter } from 'node:events';
import makeWASocket, {
  Browsers,
  DisconnectReason,
  downloadContentFromMessage,
  fetchLatestWaWebVersion,
  initAuthCreds,
  isJidBroadcast,
  isJidGroup,
  isJidNewsletter,
  isJidStatusBroadcast,
  jidNormalizedUser,
  makeCacheableSignalKeyStore,
  normalizeMessageContent,
  proto,
  toNumber
} from '@whiskeysockets/baileys';
import QRCode from 'qrcode';
import Goygoy from '../dist/engine.js';

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const LINE_STAMP_RE = /^\s*\[?\d{1,4}[./-]\d{1,2}[./-]\d{1,4}/;
const AVATAR_MAX_BYTES = 512 * 1024;
const AVATAR_CACHE_LIMIT = 600;
const AVATAR_CONCURRENCY = 4;

function mapSyncPhase(syncType) {
  const T = proto.HistorySync?.HistorySyncType || {};
  if (syncType === T.INITIAL_BOOTSTRAP) return 'bootstrap';
  if (syncType === T.PUSH_NAME) return 'names';
  if (syncType === T.RECENT) return 'recent';
  if (syncType === T.FULL) return 'full';
  if (syncType === T.ON_DEMAND) return 'ondemand';
  if (syncType === T.NON_BLOCKING_DATA) return 'meta';
  return 'recent';
}

function isAllowedAvatarUrl(rawUrl) {
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== 'https:' || u.port || u.username || u.password) return false;
    const h = u.hostname.toLowerCase();
    return h.endsWith('.whatsapp.net') || h.endsWith('.fbcdn.net') || h.endsWith('.whatsapp.com');
  } catch {
    return false;
  }
}

async function fetchAvatarBytes(url) {
  const signal = AbortSignal.timeout(5000);
  for (let redirects = 0; redirects <= 3 && isAllowedAvatarUrl(url); redirects++) {
    const res = await fetch(url, { signal, redirect: 'manual' });
    if (res.ok) return readLimited(res.body, AVATAR_MAX_BYTES);
    const next = res.headers.get('location');
    await res.body?.cancel();
    if (res.status < 300 || res.status >= 400 || !next) break;
    url = new URL(next, url).href;
  }
  return null;
}

async function readLimited(stream, limit) {
  if (!stream) return null;
  const parts = [];
  let length = 0;
  for await (const chunk of stream) {
    length += chunk.length;
    if (length > limit) return null;
    parts.push(chunk);
  }
  return Buffer.concat(parts, length);
}
function rasterType(bytes) {
  if (!bytes) return null;
  if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return 'image/jpeg';
  if (bytes.toString('ascii',1,4) === 'PNG') return 'image/png';
  if (bytes.toString('ascii',0,3) === 'GIF') return 'image/gif';
  if (bytes.toString('ascii',8,12) === 'WEBP') return 'image/webp';
  return null;
}

const silentLogger = {
  level: 'silent',
  trace() {},
  debug() {},
  info() {},
  warn() {},
  error() {},
  fatal() {},
  child() {
    return silentLogger;
  }
};

export function localIsoDate(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function defaultYearRange(now = new Date()) {
  return {
    from: `${now.getFullYear()}-01-01`,
    to: localIsoDate(now)
  };
}

export function normalizeDateRange(from, to, now = new Date()) {
  const fallback = defaultYearRange(now);
  const f = ISO_DATE_RE.test(String(from || '')) ? String(from) : fallback.from;
  const t = ISO_DATE_RE.test(String(to || '')) ? String(to) : fallback.to;
  return f <= t ? { from: f, to: t } : { from: t, to: f };
}

export function tsToLocalIsoDate(tsSec) {
  return localIsoDate(new Date(tsSec * 1000));
}

export function formatLocalStamp(tsSec) {
  const d = new Date(tsSec * 1000);
  const date = localIsoDate(d);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${date}, ${hh}:${mm}:${ss}`;
}

export function formatLocalClock(tsSec) {
  const d = new Date(tsSec * 1000);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function sanitizeSenderName(name) {
  const cleaned = String(name || '')
    .replace(/[\u200b\u200e\u200f\u202a-\u202e\u2066-\u2069\uFEFF]/g, '')
    .replace(/[\r\n\u0000-\u001f]+/g, ' ')
    .replace(/:/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);
  return cleaned || 'Bilinmeyen';
}

export function sanitizeBodyForTxt(body) {
  const lines = String(body || '')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line, idx) => (idx > 0 && LINE_STAMP_RE.test(line) ? '> ' + line : line));
  return lines.join('\n').trim() || '<Medya>';
}

export function isIgnoredChatJid(jid) {
  if (!jid || typeof jid !== 'string') return true;
  if (jid === 'status@broadcast') return true;
  if (isJidStatusBroadcast(jid) || isJidNewsletter(jid) || isJidBroadcast(jid)) return true;
  return false;
}

// Inspect wrapper flags before Baileys strips them. Neither a caption nor a
// retrievable media reference should survive a view-once envelope.
function visibleContent(raw) {
  let item = raw;
  for (let depth = 0; item && depth <= 5; depth++) {
    if (item.viewOnceMessage || item.viewOnceMessageV2 || item.viewOnceMessageV2Extension ||
        item.imageMessage?.viewOnce || item.audioMessage?.viewOnce || item.videoMessage?.viewOnce ||
        item.stickerMessage?.viewOnce || item.ptvMessage?.viewOnce) return null;
    const wrapper = item.ephemeralMessage || item.documentWithCaptionMessage || item.editedMessage ||
      item.associatedChildMessage || item.pollCreationOptionImageMessage ||
      item.groupStatusMessage || item.groupStatusMessageV2 || item.audioStickerMessage || item.lottieStickerMessage;
    if (!wrapper) return item;
    item = wrapper.message;
  }
  return null;
}

function mediaKind(content) {
  if (content?.videoMessage?.gifPlayback) return 'gif';
  if (content?.videoMessage || content?.ptvMessage) return 'video';
  if (content?.imageMessage) return 'image';
  if (content?.stickerMessage) return 'sticker';
  if (content?.audioMessage) return 'audio';
  if (content?.documentMessage) return 'other';
  return null;
}

export function extractMessageText(rawMessage) {
  return contentText(visibleContent(rawMessage));
}

function contentText(content) {
  if (!content || typeof content !== 'object') return null;

  if (typeof content.conversation === 'string') return content.conversation;
  if (typeof content.extendedTextMessage?.text === 'string') return content.extendedTextMessage.text;
  if (typeof content.imageMessage?.caption === 'string' && content.imageMessage.caption.trim()) {
    return content.imageMessage.caption;
  }
  if (typeof content.videoMessage?.caption === 'string' && content.videoMessage.caption.trim()) {
    return content.videoMessage.caption;
  }
  if (typeof content.documentMessage?.caption === 'string' && content.documentMessage.caption.trim()) {
    return content.documentMessage.caption;
  }
  if (typeof content.buttonsResponseMessage?.selectedDisplayText === 'string') {
    return content.buttonsResponseMessage.selectedDisplayText;
  }
  if (typeof content.listResponseMessage?.title === 'string') {
    return content.listResponseMessage.title;
  }
  if (typeof content.templateButtonReplyMessage?.selectedDisplayText === 'string') {
    return content.templateButtonReplyMessage.selectedDisplayText;
  }
  if (typeof content.pollCreationMessage?.name === 'string') return content.pollCreationMessage.name;
  if (typeof content.pollCreationMessageV2?.name === 'string') return content.pollCreationMessageV2.name;
  if (typeof content.pollCreationMessageV3?.name === 'string') return content.pollCreationMessageV3.name;
  if (typeof content.eventMessage?.name === 'string') return content.eventMessage.name;

  if (content.videoMessage?.gifPlayback) return '<GIF>';
  if (content.stickerMessage) return '<Çıkartma>';
  if (content.audioMessage) return '<Sesli mesaj>';
  if (content.imageMessage) return '<Fotoğraf>';
  if (content.videoMessage || content.ptvMessage) return '<Video>';

  const mediaKeys = [
    'documentMessage',
    'contactMessage',
    'contactsArrayMessage',
    'locationMessage',
    'liveLocationMessage',
    'orderMessage',
    'productMessage'
  ];
  for (const key of mediaKeys) {
    if (content[key]) return '<Medya>';
  }

  return null;
}

function bytesToBase64(val) {
  if (!val) return '';
  if (typeof val === 'string') return val;
  if (Buffer.isBuffer(val)) return val.toString('base64');
  if (val instanceof Uint8Array) return Buffer.from(val).toString('base64');
  return '';
}

export function extractMediaSignature(rawMessage) {
  return contentSignature(visibleContent(rawMessage));
}

function contentSignature(content) {
  if (!content || typeof content !== 'object') return null;
  const target = content.videoMessage?.gifPlayback
    ? { kind: 'gif', obj: content.videoMessage }
    : content.stickerMessage
      ? { kind: 'sticker', obj: content.stickerMessage }
      : null;
  if (!target) return null;
  const sha = bytesToBase64(target.obj.fileSha256);
  const location = target.obj.directPath || target.obj.url;
  const rawThumb = target.kind === 'sticker'
    ? (target.obj.pngThumbnail || target.obj.jpegThumbnail)
    : (target.obj.jpegThumbnail || target.obj.pngThumbnail);
  const thumbB64 = bytesToBase64(rawThumb);
  const id = sha || ((location || thumbB64) && createHash('sha256').update(location || thumbB64).digest('base64'));
  if (!id) return null;
  const thumbMime = thumbB64 && rasterType(Buffer.from(thumbB64, 'base64'));
  const thumb = thumbMime && thumbB64.length <= 87384 ? `data:${thumbMime};base64,${thumbB64}` : null;
  return { kind: target.kind, id: target.kind + ':' + id.slice(0, 48), thumb, isLottie: Boolean(target.obj.isLottie) };
}

export function createMemoryAuthState() {
  const creds = initAuthCreds();
  const store = new Map();

  const bucket = (type) => {
    let map = store.get(type);
    if (!map) {
      map = new Map();
      store.set(type, map);
    }
    return map;
  };

  const keys = {
    get(type, ids) {
      const map = store.get(type);
      const out = {};
      if (!map) return out;
      for (const id of ids) {
        if (map.has(id)) {
          let value = map.get(id);
          if (type === 'app-state-sync-key' && value && !(value instanceof proto.Message.AppStateSyncKeyData)) {
            value = proto.Message.AppStateSyncKeyData.fromObject(value);
          }
          out[id] = value;
        }
      }
      return out;
    },
    set(data) {
      for (const type in data) {
        const map = bucket(type);
        const entries = data[type];
        for (const id in entries) {
          const val = entries[id];
          if (val === null || val === undefined) map.delete(id);
          else map.set(id, val);
        }
      }
    },
    clear() {
      store.clear();
    },
    async *list(type) {
      const map = store.get(type);
      if (!map) return;
      for (const entry of map.entries()) yield entry;
    },
    async *listIds(type) {
      const map = store.get(type);
      if (!map) return;
      for (const id of map.keys()) yield id;
    }
  };

  return {
    state: {
      creds,
      keys: makeCacheableSignalKeyStore(keys, silentLogger)
    },
    clear() {
      store.clear();
    }
  };
}

function jidUserLabel(jid) {
  if (!jid) return 'Sohbet';
  const raw = jid.split('@')[0].split(':')[0];
  if (jid.endsWith('@lid')) return 'İsimsiz kişi · ' + raw.slice(-4);
  if (/^\d{7,15}$/.test(raw)) return '+' + raw;
  return raw || 'Sohbet';
}

function usableName(value) {
  if (typeof value !== 'string') return '';
  const name = value.trim();
  // A formatted phone number or an internal account ID is not a contact name.
  if (/^[+\d().\s\u200e\u200f-]+$/.test(name) && name.replace(/\D/g, '').length >= 6) return '';
  return /@(lid|s\.whatsapp\.net|c\.us)$/i.test(name) ? '' : name;
}

function normalizeId(value, domain) {
  if (typeof value !== 'string') return '';
  if (domain && /^\+?[\d()\s.-]+$/.test(value)) {
    const digits = value.replace(/\D/g, '');
    return digits ? digits + '@' + domain : '';
  }
  return jidNormalizedUser(value).replace(/@hosted\.lid$/, '@lid').replace(/@hosted$/, '@s.whatsapp.net');
}

export class WhatsAppSession extends EventEmitter {
  constructor() {
    super();
    this.resetData();
  }

  resetData() {
    this.mediaAbort?.abort();
    for (const task of this.avatarQueue || []) task.cancel();
    this.sock = null;
    this.auth = null;
    this.status = 'idle'; // idle | connecting | qr | connected | error
    this.error = null;
    this.qrDataUrl = null;
    this.meJid = null;
    this.meName = 'Ben';
    this.syncProgress = 0;
    this.syncDone = false;
    this.syncState = 'idle'; // idle | waiting | syncing | complete
    this.syncPhase = null;
    this.syncChunks = 0;
    this.connectedAt = 0;
    this.lastSyncChunkAt = 0;
    this.lastActivityAt = 0;
    this.aborted = false;
    this.fetchingOlder = false;
    this.historyProgress = null;
    this.reconnectTimer = null;
    this.syncSettleTimer = null;
    this.emitTimer = null;

    this.chats = new Map(); // canonicalJid -> { jid, name, isGroup, lastTs, messages: Map<id, rec>, oldestKey, oldestTs }
    this.contacts = new Map(); // jid -> { name, notify, verifiedName, username }
    this.lidToPn = new Map();
    this.pnToLid = new Map();
    this.avatars = new Map(); // canonicalJid -> { buffer, contentType } | null
    this.avatarInFlight = new Map();
    this.avatarActive = 0;
    this.avatarQueue = [];
    this.avatarMisses = new Map();
    this.historyFrom = null;
    this.mediaSources = new Map();
    this.mediaCache = new Map();
    this.mediaPending = new Map();
    this.mediaAbort = new AbortController();
  }

  _armSyncSettle(delayMs) {
    if (this.syncSettleTimer) {
      clearTimeout(this.syncSettleTimer);
      this.syncSettleTimer = null;
    }
    this.syncSettleTimer = setTimeout(() => {
      this.syncSettleTimer = null;
      if (this.status !== 'connected' || this.aborted) return;
      if (this.fetchingOlder) {
        this._armSyncSettle(3000);
        return;
      }
      this.syncState = 'complete';
      this.syncDone = true;
      this.syncProgress = 100;
      this.emitNow();
    }, delayMs);
    this.syncSettleTimer.unref?.();
  }

  _runAvatarTask(fn) {
    const queue = this.avatarQueue;
    return new Promise((resolve, reject) => {
      const run = () => {
        if (queue !== this.avatarQueue || this.aborted) return resolve(null);
        this.avatarActive++;
        Promise.resolve().then(fn).then(resolve, reject).finally(() => {
          if (queue !== this.avatarQueue) return;
          this.avatarActive--;
          queue.shift()?.();
        });
      };
      run.cancel = () => resolve(null);
      if (this.avatarActive < AVATAR_CONCURRENCY) run();
      else queue.push(run);
    });
  }

  invalidateAvatar(jid) {
    this.avatars.delete(jid);
    this.avatarMisses.delete(jid);
    this.avatarInFlight.delete(jid);
    const chat = this.chats.get(jid);
    if (chat) chat.avatarVersion = (chat.avatarVersion || 0) + 1;
  }

  async getAvatar(rawJid) {
    if (this.status !== 'connected' || !this.sock || !rawJid) return null;
    const jid = this.canonicalJid(rawJid);
    const chat = this.chats.get(jid);
    if (!jid || !(chat || this.contacts.has(jid) || jid === this.canonicalJid(this.meJid))) return null;
    if (this.avatars.has(jid)) return this.avatars.get(jid);
    if (this.avatarMisses.get(jid) > Date.now()) return null;
    if (this.avatarInFlight.has(jid)) return this.avatarInFlight.get(jid);
    const sock = this.sock;
    if (!sock.profilePictureUrl) return null;
    const candidates = new Set([this.pnToLid.get(jid), jid, chat?.rawJid].filter(Boolean));
    const current = () => this.sock === sock && !this.aborted && this.avatarInFlight.get(jid) === job;
    const job = this._runAvatarTask(async () => {
      const tried = new Set();
      for (const size of ['preview', 'image']) {
        for (const target of candidates) {
          if (!current()) return null;
          try {
            const url = await sock.profilePictureUrl(target, size, 4500);
            if (!current() || !url || tried.has(url) || !isAllowedAvatarUrl(url)) continue;
            tried.add(url);
            const buffer = await fetchAvatarBytes(url);
            const contentType = rasterType(buffer);
            if (!contentType || !current()) continue;
            const pic = { buffer, contentType };
            if (this.avatars.size >= AVATAR_CACHE_LIMIT) this.avatars.delete(this.avatars.keys().next().value);
            this.avatars.set(jid, pic);
            this.avatarMisses.delete(jid);
            return pic;
          } catch (error) {
            if ([401,403,429].includes(error?.output?.statusCode)) {
              if (current()) this.avatarMisses.set(jid, Date.now() + 60000);
              return null;
            }
          }
        }
      }
      if (current()) this.avatarMisses.set(jid, Date.now() + 15000);
      return null;
    }).finally(() => {
      if (this.avatarInFlight.get(jid) === job) this.avatarInFlight.delete(jid);
    });
    this.avatarInFlight.set(jid, job);
    return job;
  }

  // Only previously received, non-view-once reactions can be requested.
  // No URLs, keys or arbitrary message identifiers come from the browser.
  async getReaction(id) {
    const source = this.mediaSources.get(id);
    if (!source || this.aborted) return null;
    if (this.mediaCache.has(id)) return this.mediaCache.get(id);
    if (this.status !== 'connected') {
      if (!source.thumb) return null;
      const mime = source.thumb.slice(5, source.thumb.indexOf(';'));
      return { buffer: Buffer.from(source.thumb.split(',')[1], 'base64'), contentType: mime };
    }
    if (this.mediaPending.has(id)) return this.mediaPending.get(id);
    const pending = this.mediaPending;
    const sock = this.sock;
    const signal = AbortSignal.any([this.mediaAbort.signal, AbortSignal.timeout(16000)]);
    const job = (async () => {
      const copies = Array.isArray(source.copies) ? source.copies.slice() : [source];
      const mediaKind = source.kind === 'gif' ? 'video' : 'sticker';
      const tryDownload = async (cp) => {
        if (!cp || !cp.mediaKey || cp.length > 16 * 1024 * 1024) return null;
        const stream = await downloadContentFromMessage(cp, mediaKind, { options: { signal } });
        const buffer = await readLimited(stream, 16 * 1024 * 1024);
        if (pending !== this.mediaPending || signal.aborted || !buffer?.length) return null;
        const contentType = buffer.toString('ascii', 4, 8) === 'ftyp' ? 'video/mp4' : rasterType(buffer);
        return contentType ? { buffer, contentType } : null;
      };
      const retryQueue = [];
      for (const cp of copies) {
        if (signal.aborted) break;
        try {
          const hit = await tryDownload(cp);
          if (hit) {
            if (this.mediaCache.size >= 16) this.mediaCache.delete(this.mediaCache.keys().next().value);
            this.mediaCache.set(id, hit);
            return hit;
          }
        } catch {
          if (cp.msg && cp.mediaKey && !cp.isLottie && retryQueue.length < 2) retryQueue.push(cp);
        }
      }
      // Ask the phone to re-upload expired 403/404/410 CDN media on demand.
      if (sock?.updateMediaMessage && !signal.aborted) {
        for (const cp of retryQueue) {
          if (signal.aborted) break;
          try {
            const refreshed = await Promise.race([
              sock.updateMediaMessage(cp.msg),
              new Promise((_, rej) => setTimeout(() => rej(new Error('retry timeout')), 5500))
            ]);
            const content = normalizeMessageContent(refreshed?.message || cp.msg.message);
            const updatedObj = source.kind === 'gif' ? content?.videoMessage : content?.stickerMessage;
            if (updatedObj?.directPath || updatedObj?.url) {
              cp.directPath = updatedObj.directPath || cp.directPath;
              cp.url = updatedObj.url || cp.url;
              const hit = await tryDownload(cp);
              if (hit) {
                if (this.mediaCache.size >= 16) this.mediaCache.delete(this.mediaCache.keys().next().value);
                this.mediaCache.set(id, hit);
                return hit;
              }
            }
          } catch { /* Phone may no longer hold this media copy; try next copy or thumbnail. */ }
        }
      }
      if (pending !== this.mediaPending || this.aborted || !source.thumb) return null;
      const mime = source.thumb.slice(5, source.thumb.indexOf(';'));
      return { buffer: Buffer.from(source.thumb.split(',')[1], 'base64'), contentType: mime };
    })().finally(() => pending.delete(id));
    pending.set(id, job);
    return job;
  }

  canonicalJid(jid) {
    if (!jid || typeof jid !== 'string') return '';
    const norm = normalizeId(jid);
    if (this.lidToPn.has(norm)) return this.lidToPn.get(norm);
    return norm;
  }

  registerLidMapping(lid, pn) {
    if (!lid || !pn) return;
    const normLid = normalizeId(lid, 'lid');
    const normPn = normalizeId(pn, 's.whatsapp.net');
    if (!normLid.endsWith('@lid') || !normPn.endsWith('@s.whatsapp.net')) return;
    if (this.lidToPn.get(normLid) === normPn) return;
    this.lidToPn.set(normLid, normPn);
    this.pnToLid.set(normPn, normLid);
    this.invalidateAvatar(normLid);
    this.invalidateAvatar(normPn);

    // Merge contact metadata if any
    const lidContact = this.contacts.get(normLid);
    if (lidContact) {
      const phoneContact = this.contacts.get(normPn);
      this.contacts.set(normPn, { ...lidContact, ...phoneContact });
      this.contacts.delete(normLid);
    }

    // Merge previously created LID chat into PN chat
    const lidChat = this.chats.get(normLid);
    if (lidChat) {
      this.chats.delete(normLid);
      const target = this.ensureChat(normPn, lidChat.name);
      target.lastTs = Math.max(target.lastTs, lidChat.lastTs);
      if (lidChat.coveredFrom && (!target.coveredFrom || lidChat.coveredFrom < target.coveredFrom)) {
        target.coveredFrom = lidChat.coveredFrom;
      }
      for (const [id, msg] of lidChat.messages) {
        if (!target.messages.has(id)) {
          target.messages.set(id, msg);
        }
      }
      if (lidChat.oldestTs && (!target.oldestTs || lidChat.oldestTs < target.oldestTs)) {
        target.oldestTs = lidChat.oldestTs;
        target.oldestKey = lidChat.oldestKey;
      }
    }
  }

  linkAddresses(primary, alternate) {
    const a = normalizeId(primary), b = normalizeId(alternate);
    if (a.endsWith('@lid')) this.registerLidMapping(a, b);
    else if (b.endsWith('@lid')) this.registerLidMapping(b, a);
  }

  linkRecord(info) {
    const id = normalizeId(info.id);
    const lid = info.lid || info.lidJid || info.accountLid || (id.endsWith('@lid') ? id : '');
    const phone = info.phoneNumber || info.pnJid || (id.endsWith('@s.whatsapp.net') ? id : '');
    this.registerLidMapping(lid, phone);
  }

  upsertContact(jid, info = {}, history = false) {
    this.linkRecord({ ...info, id: jid });
    const key = this.canonicalJid(jid) || this.canonicalJid(normalizeId(info.phoneNumber,'s.whatsapp.net') || normalizeId(info.lid,'lid'));
    if (!key) return;
    if (info.imgUrl !== undefined) this.invalidateAvatar(key);
    const prev = this.contacts.get(key) || {};
    // History events also contain a "name", often just an old display name.
    // Keep it separate from contacts.upsert / contacts.update (address book).
    const saved = usableName(info.name) || usableName(info.fullName) || usableName(info.firstName);
    if (saved) prev[history ? 'historyName' : 'name'] = saved;
    for (const property of ['verifiedName', 'notify', 'username']) {
      const value = usableName(info[property]);
      if (value) prev[property] = value;
    }
    this.contacts.set(key, prev);
  }

  ingestChat(info) {
    if (!info?.id || isIgnoredChatJid(info.id)) return;
    this.linkRecord(info);
    const title = isJidGroup(info.id)
      ? info.name || info.displayName || ''
      : usableName(info.displayName) || usableName(info.name) || usableName(info.username);
    this.ensureChat(info.id, title);
  }

  async matchKnownContacts(sock) {
    const mappings = sock?.signalRepository?.lidMapping;
    if (!mappings?.getPNsForLIDs) return;
    const ids = [...this.chats.keys(), ...this.contacts.keys()].filter(id => id.endsWith('@lid') && !this.lidToPn.has(id));
    if (!ids.length) return;
    const pairs = await mappings.getPNsForLIDs([...new Set(ids)]);
    if (this.sock !== sock) return;
    for (const pair of pairs || []) this.registerLidMapping(pair.lid, pair.pn);
    if (pairs?.length) this.scheduleStateEmit();
  }

  ensureChat(rawJid, fallbackName = '') {
    const jid = this.canonicalJid(rawJid);
    let chat = this.chats.get(jid);
    if (!chat) {
      chat = {
        jid,
        rawJid: jidNormalizedUser(rawJid),
        name: fallbackName || '',
        isGroup: isJidGroup(jid),
        lastTs: 0,
        messages: new Map(),
        oldestKey: null,
        oldestTs: 0
      };
      this.chats.set(jid, chat);
    } else if (fallbackName && (chat.isGroup || !usableName(chat.name))) {
      chat.name = fallbackName;
    }
    return chat;
  }

  resolveChatName(chat) {
    const c = this.contacts.get(chat.jid);
    if (chat.isGroup) return chat.name?.trim() || c?.historyName || c?.name || 'İsimsiz grup';
    return c?.name || c?.historyName || usableName(chat.name) || c?.verifiedName || c?.notify || c?.username || jidUserLabel(chat.jid);
  }

  resolveSenderName(rec, chat) {
    if (rec.fromMe) return sanitizeSenderName(this.meName || 'Ben');
    const otherName = name => {
      const label = sanitizeSenderName(name);
      return label === sanitizeSenderName(this.meName || 'Ben') ? label.slice(0, 112) + ' (kişi)' : label;
    };
    if (!chat.isGroup) return otherName(this.resolveChatName(chat));
    const senderJid = rec.senderJid ? this.canonicalJid(rec.senderJid) : '';
    const c = senderJid ? this.contacts.get(senderJid) : null;
    if (c) {
      const picked = c.name || c.historyName || c.verifiedName || c.notify || c.username;
      if (picked && picked.trim()) return otherName(picked);
    }
    if (rec.pushName && rec.pushName.trim()) return otherName(rec.pushName);
    return otherName(jidUserLabel(senderJid));
  }

  setHistoryStart(from) {
    if (!ISO_DATE_RE.test(String(from)) || !Number.isFinite(Goygoy.toDayNum(from)) ||
        Goygoy.fromDayNum(Goygoy.toDayNum(from)) !== from) throw new Error('Geçerli bir başlangıç tarihi seç.');
    if (this.historyFrom && from !== this.historyFrom && this.fetchingOlder) this.stopOlderHistory();
    this.historyFrom = from;
  }

  reachedStart(chat, from) {
    return Boolean(chat && ((chat.coveredFrom && chat.coveredFrom <= from) ||
      (chat.oldestTs && tsToLocalIsoDate(chat.oldestTs) <= from)));
  }

  ingestBaileysMessage(msg) {
    if (!msg || !msg.key || !msg.key.remoteJid) return false;
    const rawChatJid = msg.key.remoteJid;
    if (isIgnoredChatJid(rawChatJid)) return false;

    const ts = toNumber(msg.messageTimestamp);
    if (!ts || ts < 1230768000 || ts > 4102444800) return false;

    if (msg.key.remoteJidAlt) this.linkAddresses(rawChatJid, msg.key.remoteJidAlt);
    if (msg.key.participantAlt) this.linkAddresses(msg.key.participant || msg.participant, msg.key.participantAlt);
    const chat = this.ensureChat(rawChatJid);
    const localDate = tsToLocalIsoDate(ts);
    // A WhatsApp history chunk can mix chats and arrive out of order. Never
    // drop another message on the first day or move the cursor past it.
    if (this.historyFrom && localDate < this.historyFrom) {
      if (!chat.coveredFrom || this.historyFrom < chat.coveredFrom) chat.coveredFrom = this.historyFrom;
      return false;
    }
    chat.lastTs = Math.max(chat.lastTs, ts);

    // Track oldest message key for on-demand history sync even if it's media/stub
    if (msg.key.id && (!chat.oldestTs || ts < chat.oldestTs)) {
      chat.oldestTs = ts;
      chat.oldestKey = {
        remoteJid: rawChatJid,
        fromMe: Boolean(msg.key.fromMe),
        id: msg.key.id,
        participant: msg.key.participant || undefined
      };
    }

    if (!msg.message) return false;
    const content = visibleContent(msg.message);
    const body = contentText(content);
    if (body === null) return false;

    const msgId = msg.key.id || `${ts}:${msg.key.fromMe ? 1 : 0}:${body.slice(0, 24)}`;
    const previous = chat.messages.get(msgId);
    const mediaSig = contentSignature(content);
    if (previous && (!mediaSig || previous.mediaSig?.id !== mediaSig.id)) return false;

    const fromMe = Boolean(msg.key.fromMe);
    const senderJid = fromMe
      ? this.meJid || ''
      : (chat.isGroup ? (msg.key.participantAlt || msg.key.participant || msg.participant || '') : chat.jid);

    if (!fromMe && msg.pushName && senderJid) {
      this.upsertContact(senderJid, { notify: msg.pushName });
    }

    if (mediaSig) {
      const obj = mediaSig.kind === 'gif' ? content.videoMessage : content.stickerMessage;
      const cp = {
        msgId, ts, length: Number(obj.fileLength || 0),
        mediaKey: obj.mediaKey, directPath: obj.directPath, url: obj.url,
        isLottie: Boolean(mediaSig.isLottie),
        msg: msg.key?.id ? { key: msg.key, message: msg.message } : null
      };
      let rec = this.mediaSources.get(mediaSig.id);
      if (!rec) {
        if (this.mediaSources.size >= 512) this.mediaSources.delete(this.mediaSources.keys().next().value);
        rec = { kind: mediaSig.kind, copies: [cp], thumb: mediaSig.thumb || null, thumbTs: mediaSig.thumb ? ts : 0 };
        this.mediaSources.set(mediaSig.id, rec);
      } else {
        const idx = rec.copies.findIndex(c => c.msgId === msgId);
        if (idx < 0) rec.copies.push(cp);
        else if (cp.mediaKey && (cp.directPath || cp.url)) rec.copies[idx] = cp;
        rec.copies.sort((a, b) => {
          const pa = Boolean(a.directPath || a.url) ? 1 : 0;
          const pb = Boolean(b.directPath || b.url) ? 1 : 0;
          if (pa !== pb) return pb - pa;
          if (a.isLottie !== b.isLottie) return a.isLottie ? 1 : -1;
          return b.ts - a.ts;
        });
        if (rec.copies.length > 4) rec.copies.length = 4;
        if (mediaSig.thumb && (!rec.thumb || ts >= rec.thumbTs)) {
          rec.thumb = mediaSig.thumb;
          rec.thumbTs = ts;
        }
      }
    }

    if (previous) {
      if (mediaSig.thumb) previous.mediaSig.thumb = mediaSig.thumb;
      return false;
    }
    const context = (content.extendedTextMessage || content.imageMessage || content.videoMessage || content.documentMessage)?.contextInfo;
    const forwarded = context?.isForwarded || Number(context?.forwardingScore) > 0;
    chat.messages.set(msgId, {
      id: msgId,
      ts,
      localDate,
      fromMe,
      senderJid,
      pushName: msg.pushName || '',
      body,
      authored: !forwarded && !content.buttonsResponseMessage && !content.listResponseMessage && !content.templateButtonReplyMessage,
      mediaKind: mediaKind(content),
      hasCaption: Boolean((content.imageMessage || content.videoMessage || content.documentMessage)?.caption?.trim()),
      mediaSig
    });
    return true;
  }

  scheduleStateEmit() {
    if (this.emitTimer) return;
    this.emitTimer = setTimeout(() => {
      this.emitTimer = null;
      this.emit('update', this.getSnapshot());
    }, 220);
  }

  emitNow() {
    if (this.emitTimer) {
      clearTimeout(this.emitTimer);
      this.emitTimer = null;
    }
    this.emit('update', this.getSnapshot());
  }

  getSnapshot() {
    let totalSyncedMessages = 0;
    let earliestDate = null;
    for (const chat of this.chats.values()) {
      totalSyncedMessages += chat.messages.size;
      if (chat.oldestTs) {
        const d = tsToLocalIsoDate(chat.oldestTs);
        if (!earliestDate || d < earliestDate) earliestDate = d;
      }
    }
    return {
      status: this.status,
      error: this.error,
      qrDataUrl: this.status === 'qr' ? this.qrDataUrl : null,
      meName: this.meName,
      mePhone: this.meJid ? jidUserLabel(this.meJid) : null,
      chatCount: this.chats.size,
      totalSyncedMessages,
      syncProgress: this.syncProgress,
      syncDone: this.syncDone,
      syncState: this.status === 'connected' ? (this.syncState === 'idle' ? (this.syncDone ? 'complete' : 'waiting') : this.syncState) : 'idle',
      syncPhase: this.syncPhase,
      syncChunks: this.syncChunks,
      connectedAt: this.connectedAt,
      lastSyncChunkAt: this.lastSyncChunkAt,
      fetchingOlder: this.fetchingOlder,
      historyProgress: this.historyProgress,
      historyFrom: this.historyFrom,
      earliestDate
    };
  }

  listChats(from, to) {
    const range = normalizeDateRange(from, to);
    const out = [];
    for (const chat of this.chats.values()) {
      let inRangeCount = 0;
      let latestInRange = 0;
      let earliestSynced = null;
      for (const m of chat.messages.values()) {
        if (!earliestSynced || m.localDate < earliestSynced) earliestSynced = m.localDate;
        if (m.localDate >= range.from && m.localDate <= range.to) {
          inRangeCount++;
          if (m.ts > latestInRange) latestInRange = m.ts;
        }
      }
      if (!earliestSynced && chat.oldestTs) {
        earliestSynced = tsToLocalIsoDate(chat.oldestTs);
      }
      out.push({
        jid: chat.jid,
        lid: this.pnToLid.get(chat.jid),
        avatarVersion: chat.avatarVersion || 0,
        phone: chat.jid.endsWith('@s.whatsapp.net') ? jidUserLabel(chat.jid) : '',
        saved: !chat.isGroup && Boolean(this.contacts.get(chat.jid)?.name),
        label: this.resolveChatName(chat),
        isGroup: chat.isGroup,
        inRangeCount,
        totalSynced: chat.messages.size,
        lastTs: latestInRange || chat.lastTs,
        earliestSynced,
        reachedStart: this.reachedStart(chat, range.from),
        needsReconnect: Boolean(!chat.oldestKey && chat.coveredFrom && range.from < chat.coveredFrom),
        needsOlder: Boolean(chat.oldestKey && !this.reachedStart(chat, range.from))
      });
    }
    out.sort((a, b) => (b.inRangeCount - a.inRangeCount) || (b.lastTs - a.lastTs));
    return {
      range,
      meName: this.meName,
      chats: out
    };
  }

  *exportLines(chat, filtered, summaryOnly) {
    for (const message of filtered) {
      const sender = this.resolveSenderName(message, chat);
      const body = sanitizeBodyForTxt(message.body);
      const line = `[${formatLocalStamp(message.ts)}] ${sender}: ${body}`;
      const kind = message.mediaKind || message.mediaSig?.kind;
      yield summaryOnly
        ? { line, authored: message.authored, media: kind ? { kind, id: message.mediaSig?.id, hasCaption: message.hasCaption } : null }
        : line;
    }
  }

  buildExportPayload({ chatIds, from, to, summaryOnly = false }) {
    const range = normalizeDateRange(from, to);
    const wanted = new Set((Array.isArray(chatIds) ? chatIds : []).map(id => this.canonicalJid(id)));

    const exported = [];
    let totalMessages = 0;

    for (const jid of wanted) {
      const chat = this.chats.get(this.canonicalJid(jid));
      if (!chat) continue;
      const filtered = [];
      for (const m of chat.messages.values()) {
        if (m.localDate >= range.from && m.localDate <= range.to) {
          filtered.push(m);
        }
      }
      if (!filtered.length) continue;
      filtered.sort((a, b) => a.ts - b.ts);

      const lines = this.exportLines(chat, filtered, summaryOnly);
      totalMessages += filtered.length;

      // Aggregate repeated GIFs & Stickers with inline thumbnails for the chosen date range
      const gifMap = new Map();
      const stickerMap = new Map();
      for (const m of filtered) {
        if (!m.mediaSig) continue;
        const map = m.mediaSig.kind === 'gif' ? gifMap : stickerMap;
        const sender = this.resolveSenderName(m, chat);
        let rec = map.get(m.mediaSig.id);
        if (!rec) {
          rec = { id: m.mediaSig.id, kind: m.mediaSig.kind, count: 0, fromMeCount: 0, bySender: Object.create(null), thumb: m.mediaSig.thumb || null };
          map.set(m.mediaSig.id, rec);
        }
        rec.count++;
        if (m.fromMe) rec.fromMeCount++;
        rec.bySender[sender] = (rec.bySender[sender] || 0) + 1;
        if (!rec.thumb && m.mediaSig.thumb) rec.thumb = m.mediaSig.thumb;
      }
      const previewCandidates = map => {
        const sorted = [...map.values()].sort((a, b) => b.count - a.count);
        for (const item of sorted) item.thumb ||= this.mediaSources.get(item.id)?.thumb || null;
        return [...sorted.slice(0, 4), ...sorted.slice(4).filter(item => item.thumb).slice(0, 4)];
      };
      const topGifs = previewCandidates(gifMap);
      const topStickers = previewCandidates(stickerMap);

      exported.push({
        jid: chat.jid,
        label: this.resolveChatName(chat).slice(0, 100),
        sender: chat.isGroup ? undefined : this.resolveSenderName({ fromMe: false }, chat),
        isGroup: Boolean(chat.isGroup),
        count: filtered.length,
        ...(topGifs.length ? { topGifs } : {}),
        ...(topStickers.length ? { topStickers } : {}),
        ...(summaryOnly ? { stats: Goygoy.parseMessages(lines) } : { text: [...lines].join('\n') })
      });
    }

    return {
      from: range.from,
      to: range.to,
      meName: sanitizeSenderName(this.meName || 'Ben'),
      totalMessages,
      chats: exported
    };
  }

  // Full-text archive search over the messages already held in memory. No text is persisted.
  searchMessages({ query, from, to, sender, offset = 0, limit = 40 } = {}) {
    const rawFrom = typeof from === 'string' ? from.trim() : '';
    const rawTo = typeof to === 'string' ? to.trim() : '';
    const validDate = value => value === '' || (ISO_DATE_RE.test(value) && Goygoy.toDayNum(value) !== null && Goygoy.fromDayNum(Goygoy.toDayNum(value)) === value);
    if (!validDate(rawFrom) || !validDate(rawTo)) {
      throw Object.assign(new Error('Geçerli bir tarih aralığı seç.'), { statusCode: 400 });
    }
    let fromDate = rawFrom;
    let toDate = rawTo;
    if (fromDate && toDate && fromDate > toDate) [fromDate, toDate] = [toDate, fromDate];
    const off = Math.max(0, Math.trunc(Number(offset)) || 0);
    const lim = Math.min(100, Math.max(1, Math.trunc(Number(limit)) || 40));
    const parsed = Goygoy.parseSearchQuery(query);
    if (!parsed.valid) return { total: 0, offset: off, limit: lim, hasMore: false, hits: [], senders: [] };

    const wantedSender = typeof sender === 'string' ? sender : '';
    const hits = [];
    const senderCounts = new Map();
    let seq = 0;
    for (const chat of this.chats.values()) {
      const inRange = [];
      for (const m of chat.messages.values()) {
        if (fromDate && m.localDate < fromDate) continue;
        if (toDate && m.localDate > toDate) continue;
        inRange.push(m);
      }
      if (!inRange.length) continue;
      inRange.sort((a, b) => a.ts - b.ts);
      const chatLabel = this.resolveChatName(chat).slice(0, 100);
      const senderCache = new Map();
      for (const m of inRange) {
        let name;
        if (m.fromMe) name = this.resolveSenderName(m, chat);
        else {
          const cacheKey = m.senderJid + '\u0000' + (m.pushName || '');
          name = senderCache.get(cacheKey);
          if (name === undefined) {
            name = this.resolveSenderName(m, chat);
            senderCache.set(cacheKey, name);
          }
        }
        senderCounts.set(name, (senderCounts.get(name) || 0) + 1);
        if (wantedSender && name !== wantedSender) { seq++; continue; }
        const tokens = m._tokens || (m._tokens = Goygoy.searchTokens(m.body));
        if (!Goygoy.matchSearchTokens(tokens, parsed)) { seq++; continue; }
        hits.push({ ts: m.ts, seq: seq++, chat: chatLabel, sender: name, date: m.localDate, time: formatLocalClock(m.ts), text: m.body });
      }
    }
    hits.sort((a, b) => b.ts - a.ts || b.seq - a.seq);
    const senders = [...senderCounts]
      .sort((a, b) => b[1] - a[1] || (a[0] === b[0] ? 0 : a[0] < b[0] ? -1 : 1))
      .map(([name]) => name);
    const start = Math.min(off, hits.length);
    const page = hits.slice(start, start + lim).map(({ ts: _ts, seq: _seq, ...hit }) => hit);
    return { total: hits.length, offset: start, limit: lim, hasMore: start + page.length < hits.length, senders, hits: page };
  }

  async connect(from = defaultYearRange().from) {
    if (this.status === 'connecting' || this.status === 'qr' || this.status === 'connected') {
      return this.getSnapshot();
    }
    this.resetData();
    this.setHistoryStart(from);
    this.status = 'connecting';
    this.auth = createMemoryAuthState();
    this.emitNow();
    await this._openSocket();
    return this.getSnapshot();
  }

  async _openSocket() {
    if (this.aborted || !this.auth) return;
    const auth = this.auth;

    let version;
    try {
      const res = await Promise.race([
        fetchLatestWaWebVersion({}),
        new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 3500))
      ]);
      if (res && Array.isArray(res.version)) version = res.version;
    } catch {
      // Fallback to Baileys default WA Web version
    }

    if (this.aborted || this.auth !== auth) return;
    const socketConfig = {
      auth: this.auth.state,
      browser: Browsers.macOS('Desktop'),
      logger: silentLogger,
      markOnlineOnConnect: false,
      syncFullHistory: true,
      shouldSyncHistoryMessage: () => true,
      getMessage: async () => undefined
    };
    if (version) socketConfig.version = version;

    const sock = makeWASocket(socketConfig);
    this.sock = sock;

    sock.ev.on('connection.update', async (update) => {
      if (this.sock !== sock || this.aborted) return;
      const { connection, lastDisconnect, qr } = update;

      if (qr) {
        try {
          const qrDataUrl = await QRCode.toDataURL(qr, {
            width: 280,
            margin: 2,
            errorCorrectionLevel: 'M',
            color: { dark: '#100f14', light: '#ffffff' }
          });
          if (this.sock !== sock || this.aborted || this.status === 'connected') return;
          this.qrDataUrl = qrDataUrl;
          this.status = 'qr';
          this.error = null;
          this.emitNow();
        } catch (err) {
          this.status = 'error';
          this.error = 'QR kod oluşturulamadı: ' + err.message;
          this.emitNow();
        }
      }

      if (connection === 'open') {
        this.status = 'connected';
        this.error = null;
        this.qrDataUrl = null;
        this.meJid = sock.user?.id ? jidNormalizedUser(sock.user.id) : null;
        this.meName = sanitizeSenderName(sock.user?.name || this.auth?.state?.creds?.me?.name || 'Ben');
        this.connectedAt = this.connectedAt || Date.now();
        this.lastActivityAt = Date.now();
        if (this.syncChunks === 0) {
          this.syncState = 'waiting';
          this.syncDone = false;
          this._armSyncSettle(10000);
        } else if (!this.syncDone) {
          this.syncState = 'syncing';
          this._armSyncSettle(6500);
        }
        this.emitNow();

        // Pull group titles in background so group chats have friendly names immediately
        sock.groupFetchAllParticipating?.()
          .then((groups) => {
            if (!groups || this.sock !== sock) return;
            for (const [jid, meta] of Object.entries(groups)) {
              if (meta?.subject) this.ensureChat(jid, meta.subject);
            }
            this.scheduleStateEmit();
          })
          .catch(() => {});
      }

      if (connection === 'close') {
        const code = lastDisconnect?.error?.output?.statusCode;
        const qrTimedOut = this.status === 'qr' && code === DisconnectReason.timedOut;
        const shouldReconnect =
          !this.aborted &&
          !qrTimedOut &&
          code !== DisconnectReason.loggedOut &&
          code !== DisconnectReason.forbidden &&
          code !== DisconnectReason.badSession;

        if (code === DisconnectReason.restartRequired || shouldReconnect) {
          this.status = 'connecting';
          this.qrDataUrl = null;
          this.emitNow();
          this.reconnectTimer = setTimeout(() => {
            this.reconnectTimer = null;
            this._openSocket().catch((err) => {
              this.status = 'error';
              this.error = 'Yeniden bağlanılamadı: ' + err.message;
              this.emitNow();
            });
          }, code === DisconnectReason.restartRequired ? 400 : 1800);
        } else {
          this.status = code === DisconnectReason.loggedOut ? 'idle' : 'error';
          this.error =
            code === DisconnectReason.loggedOut
              ? null
              : qrTimedOut
                ? 'QR kod süresi doldu. Yeni kod oluşturmak için tekrar bağlan.'
                : 'WhatsApp Web oturumu kapandı. Yeniden QR kod oluşturabilirsin.';
          this.qrDataUrl = null;
          this.sock = null;
          this.emitNow();
        }
      }
    });

    const refreshNames = () => {
      this.scheduleStateEmit();
      this.matchKnownContacts(sock).catch(() => {}); // Best effort, local cache only
    };
    sock.ev.on('lid-mapping.update', (mapping) => {
      if (this.sock !== sock) return;
      this.registerLidMapping(mapping?.lid, mapping?.pn);
      this.scheduleStateEmit();
    });

    for (const event of ['contacts.upsert', 'contacts.update']) {
      sock.ev.on(event, (contacts) => {
        if (this.sock !== sock) return;
        for (const contact of contacts || []) this.upsertContact(contact.id, contact);
        refreshNames();
      });
    }

    for (const event of ['chats.upsert', 'chats.update']) {
      sock.ev.on(event, (chats) => {
        if (this.sock !== sock) return;
        for (const chat of chats || []) this.ingestChat(chat);
        refreshNames();
      });
    }

    sock.ev.on('messaging-history.set', (payload) => {
      if (this.sock !== sock) return;
      for (const m of payload.lidPnMappings || []) {
        this.registerLidMapping(m.lid, m.pn);
      }
      for (const c of payload.contacts || []) this.upsertContact(c.id, c, true);
      for (const c of payload.chats || []) this.ingestChat(c);
      let added = 0;
      for (const msg of payload.messages || []) {
        if (this.ingestBaileysMessage(msg)) added++;
      }
      // Late history outside the requested window must not restart the progress
      // indicator. Still propagate contact updates and newly reached boundaries.
      if (!added && this.syncDone) {
        refreshNames();
        return;
      }
      this.syncChunks++;
      this.lastActivityAt = Date.now();
      this.lastSyncChunkAt = Date.now();
      this.syncPhase = mapSyncPhase(payload.syncType);
      this.syncState = 'syncing';
      this.syncDone = false;

      if (typeof payload.progress === 'number') {
        const capped = Math.min(95, Math.max(12, payload.progress));
        this.syncProgress = Math.max(this.syncProgress, capped);
      } else {
        this.syncProgress = Math.min(92, Math.max(this.syncProgress + 8, 18));
      }
      this._armSyncSettle(payload.isLatest || payload.progress === 100 ? 4500 : 7500);
      refreshNames();
    });

    sock.ev.on('messaging-history.status', (info) => {
      if (this.sock !== sock) return;
      if (info?.status === 'complete' || info?.status === 'paused') {
        this._armSyncSettle(2500);
        this.scheduleStateEmit();
      }
    });

    sock.ev.on('messages.upsert', ({ messages }) => {
      if (this.sock !== sock) return;
      let added = 0;
      for (const msg of messages || []) {
        if (this.ingestBaileysMessage(msg)) added++;
      }
      if (added) {
        this.lastActivityAt = Date.now();
        this.scheduleStateEmit();
      }
    });
  }

  stopOlderHistory() {
    if (this.historyProgress) this.historyProgress.stopping = true;
    this.emitNow();
    return this.getSnapshot();
  }

  async fetchOlderHistory({ chatIds, from, maxRounds = 4, batchSize = 100 }) {
    if (this.status !== 'connected' || !this.sock) {
      throw new Error('WhatsApp Web bağlantısı aktif değil.');
    }
    if (this.fetchingOlder) {
      return { requested: 0, alreadyRunning: true };
    }
    const targetFrom = ISO_DATE_RE.test(String(from || '')) ? String(from) : defaultYearRange().from;
    const ids = [...new Set((Array.isArray(chatIds) ? chatIds : [])
      .map((id) => this.canonicalJid(id))
      .filter((id) => this.chats.has(id)))];

    if (!ids.length) return { requested: 0 };

    const sock = this.sock;
    this.setHistoryStart(targetFrom);
    const progress = { current: 0, total: ids.length, stopping: false };
    this.historyProgress = progress;
    const stopped = () => progress.stopping || this.aborted || this.sock !== sock || this.status !== 'connected';
    this.fetchingOlder = true;
    this.emitNow();
    let requested = 0;

    try {
      for (const jid of ids) {
        if (stopped()) break;
        progress.current++;
        this.scheduleStateEmit();
        for (let round = 0; round < maxRounds; round++) {
          if (stopped()) break;
          const currentChat = () => this.chats.get(this.canonicalJid(jid));
          const chat = currentChat();
          if (!chat?.oldestKey || !chat.oldestTs || this.reachedStart(chat, targetFrom)) break;
          const beforeOldest = chat.oldestTs;
          try {
            await this.sock.fetchMessageHistory(batchSize, chat.oldestKey, chat.oldestTs * 1000);
            requested++;
          } catch {
            break;
          }

          // Wait briefly for phone to push the on-demand chunk via messaging-history.set
          const deadline = Date.now() + 4000;
          while (Date.now() < deadline && !stopped()) {
            const latest = currentChat();
            if (!latest || this.reachedStart(latest, targetFrom) || latest.oldestTs < beforeOldest) break;
            await new Promise((r) => setTimeout(r, 250));
          }

          if (!currentChat() || currentChat().oldestTs >= beforeOldest) {
            break; // No older history arrived from phone for this chat
          }
        }
      }
    } finally {
      if (this.historyProgress === progress) {
        this.historyProgress = null;
        this.fetchingOlder = false;
        this.emitNow();
      }
    }

    return { requested };
  }

  async disconnect({ logout = true } = {}) {
    this.aborted = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.syncSettleTimer) {
      clearTimeout(this.syncSettleTimer);
      this.syncSettleTimer = null;
    }
    this.avatars?.clear();
    this.avatarInFlight?.clear();
    this.mediaAbort.abort();
    this.mediaSources.clear();
    this.mediaCache.clear();
    for (const task of this.avatarQueue) task.cancel();
    this.avatarQueue = [];
    const sock = this.sock;
    this.sock = null;
    if (sock) {
      try {
        if (logout && this.status === 'connected') {
          await Promise.race([
            sock.logout(),
            new Promise((r) => setTimeout(r, 2500))
          ]);
        }
      } catch {
        // Ignore logout errors on closed socket
      }
      try {
        sock.end(undefined);
      } catch {
        // Ignore
      }
    }
    if (this.auth) this.auth.clear();
    this.resetData();
    this.emitNow();
    return this.getSnapshot();
  }
}
