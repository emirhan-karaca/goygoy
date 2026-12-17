/* Shared picker for the loopback bridge and the Android in-process client. */
'use strict';
(() => {
  const TOKEN = window.__GOYGOY_TOKEN__;
  const bridge = window.GoygoyBridge;
  const mobile = window.GoygoyAndroid;
  if ((!TOKEN && !mobile) || !bridge) return;
  const mediaFetch = mobile ? mobile.media : window.fetch.bind(window);

  const $ = (id) => document.getElementById(id);
  const fmt = bridge.format;

  let snapshot = null;
  let allChats = [];
  let selected = new Set();
  let typeFilter = 'all';
  let refreshTimer = null;
  let refreshVersion = 0;
  let connectionVersion = 0;
  let loadedRange = '';
  let importing = false;
  let eventSource = null;
  let syncTickTimer = null;

  const SYNC_PHASE_LABELS = {
    bootstrap: 'İlk sohbet listesi',
    names: 'Kişi adları',
    recent: 'Yakın geçmiş',
    full: 'Tam geçmiş',
    ondemand: 'Eski mesajlar',
    meta: 'Ek veriler'
  };

  // Lazy in-memory profile photo cache for the picker (revoked on disconnect)
  const avatarUrls = new Map(); // jid -> blobUrl | null
  const avatarDataUrls = new Map(); // jid -> data:image/... | null
  const avatarInFlight = new Map();
  let avatarObserver = null;
  const avatarFailures = new Map();
  const avatarKeys = new Map();
  const reactionBlobs = new Map(); // id -> Blob (kept for imported session even after WA disconnect)
  const reactionInFlight = new Map();
  let importedConnection = -1;
  let importGeneration = 0;
  function dropAvatar(jid) {
    const url = avatarUrls.get(jid);
    if (url) URL.revokeObjectURL(url);
    avatarUrls.delete(jid);
    avatarDataUrls.delete(jid);
    avatarInFlight.delete(jid);
    avatarFailures.delete(jid);
  }

  function clearAvatars() {
    for (const url of avatarUrls.values()) {
      if (url) URL.revokeObjectURL(url);
    }
    avatarFailures.clear();
    avatarKeys.clear();
    avatarUrls.clear();
    avatarDataUrls.clear();
    avatarInFlight.clear();
    if (avatarObserver) avatarObserver.disconnect();
  }

  function blobToDataUrl(blob) {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  }

  function mountAvatarImg(node, url) {
    if (!node || !url || node.querySelector('img')) return;
    const img = document.createElement('img');
    img.className = 'wa-avatar-img';
    img.width = 39;
    img.height = 39;
    img.alt = '';
    img.decoding = 'async';
    img.onload = () => img.classList.add('ready');
    img.onerror = () => {
      if (avatarUrls.get(node.dataset.jid) === url) dropAvatar(node.dataset.jid);
      img.remove();
    };
    img.src = url;
    node.append(img);
  }

  async function fetchAvatar(jid, { needDataUrl = false, retry = false } = {}) {
    if (!jid || snapshot?.status !== 'connected') return null;
    const ver = connectionVersion;
    if (needDataUrl && avatarDataUrls.has(jid)) return avatarDataUrls.get(jid);
    if (!needDataUrl && avatarUrls.has(jid)) return avatarUrls.get(jid);

    if (avatarFailures.get(jid) > Date.now()) return null;
    let pending = avatarInFlight.get(jid);
    if (!pending) {
      const current = () => ver === connectionVersion && avatarInFlight.get(jid) === pending;
      pending = (async () => {
        try {
          const res = await mediaFetch('/api/wa/avatar?jid=' + encodeURIComponent(jid), {
            headers: { 'X-Goygoy-Token': TOKEN }, cache: 'no-store'
          });
          if (!current()) return null;
          if (res.status === 204 || !res.ok) return null;
          const blob = await res.blob();
          const dataUrl = await blobToDataUrl(blob);
          if (!current() || !blob.size || !dataUrl) return null;
          const objUrl = URL.createObjectURL(blob);
          avatarUrls.set(jid, objUrl);
          avatarDataUrls.set(jid, dataUrl);
          avatarFailures.delete(jid);
          for (const el of list.querySelectorAll('.wa-avatar')) {
            if (el.dataset.jid === jid) mountAvatarImg(el, objUrl);
          }
          return objUrl;
        } catch {
          return null;
        } finally {
          if (current()) {
            avatarInFlight.delete(jid);
            if (!avatarUrls.has(jid)) {
              avatarFailures.set(jid, Date.now() + 15000);
              // Retry once for rows still on screen after the initial sync.
              if (!retry) setTimeout(() => {
                if (ver !== connectionVersion || !avatarFailures.has(jid)) return;
                for (const node of list.querySelectorAll('.wa-avatar')) {
                  if (node.dataset.jid === jid && node.getClientRects().length) {
                    fetchAvatar(jid, { retry: true });
                    break;
                  }
                }
              }, 15500);
            }
          }
        }
      })();
      avatarInFlight.set(jid, pending);
    }
    await pending;
    if (ver !== connectionVersion) return null;
    return (needDataUrl ? avatarDataUrls : avatarUrls).get(jid) || null;
  }

  bridge.resolveAvatar = async jid => {
    if (importedConnection !== connectionVersion) return null;
    const url = await fetchAvatar(jid, { needDataUrl: true });
    if (url && importedConnection === connectionVersion) bridge.rememberAvatar(jid, url);
    return url;
  };
  bridge.clearReactionCache = () => {
    importGeneration++;
    importedConnection = -1;
    reactionBlobs.clear();
    reactionInFlight.clear();
  };
  bridge.liveSearchReady = () => snapshot?.status === 'connected';
  bridge.searchLive = params => api('/api/wa/search', {
    method: 'POST',
    body: JSON.stringify(params || {})
  });
  bridge.resolveReaction = async id => {
    if (!id) return null;
    if (reactionBlobs.has(id)) return reactionBlobs.get(id);
    if (reactionInFlight.has(id)) return reactionInFlight.get(id);
    const ver = connectionVersion, generation = importGeneration;
    if (ver !== importedConnection || snapshot?.status !== 'connected') return null;
    const job = (async () => {
      try {
        const res = await mediaFetch('/api/wa/reaction?id=' + encodeURIComponent(id), {
          headers: { 'X-Goygoy-Token': TOKEN }, cache: 'no-store'
        });
        if (!res.ok || res.status === 204) return null;
        const blob = await res.blob();
        if (!blob || !blob.size || generation !== importGeneration) return null;
        if (ver === importedConnection) {
          if (reactionBlobs.size >= 12) reactionBlobs.delete(reactionBlobs.keys().next().value);
          reactionBlobs.set(id, blob);
        }
        return blob;
      } catch {
        return null;
      } finally {
        if (generation === importGeneration) reactionInFlight.delete(id);
      }
    })();
    reactionInFlight.set(id, job);
    return job;
  };
  function prewarmTopReactions(chats) {
    const counts = new Map();
    for (const chat of chats || []) {
      const years = chat?.stats?.years;
      if (!(years instanceof Map)) continue;
      for (const authors of years.values()) {
        for (const author of authors.values()) {
          if (!(author?.daily instanceof Map)) continue;
          for (const dr of author.daily.values()) {
            if (!(dr?.mediaIds instanceof Map)) continue;
            for (const [id, n] of dr.mediaIds) counts.set(id, (counts.get(id) || 0) + n);
          }
        }
      }
    }
    const pick = prefix => [...counts.entries()]
      .filter(([id]) => id.startsWith(prefix))
      .sort((a, b) => b[1] - a[1])
      .slice(0, 2)
      .map(([id]) => id);
    const queue = [...pick('gif:'), ...pick('sticker:')];
    if (!queue.length) return;
    const generation = importGeneration;
    (async () => {
      for (const id of queue) {
        if (generation !== importGeneration || snapshot?.status !== 'connected') break;
        if (reactionBlobs.has(id)) continue;
        await bridge.resolveReaction(id);
      }
    })().catch(() => {});
  }

  function ensureAvatarObserver() {
    if (avatarObserver || typeof IntersectionObserver !== 'function') return avatarObserver;
    avatarObserver = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const el = entry.target;
        avatarObserver.unobserve(el);
        const jid = el.dataset.jid;
        if (jid) fetchAvatar(jid);
      }
    }, { root: list, rootMargin: '160px 0px' });
    return avatarObserver;
  }

  function updateSyncCard() {
    const card = $('wa-sync-card');
    if (!snapshot || snapshot.status !== 'connected') {
      card.hidden = true;
      if (syncTickTimer) {
        clearInterval(syncTickTimer);
        syncTickTimer = null;
      }
      return;
    }
    card.hidden = false;
    const titleEl = $('wa-sync-title');
    const barWrap = $('wa-progress-wrap');
    const barEl = $('wa-progress-bar');
    const textEl = $('wa-progress-text');

    if (snapshot.fetchingOlder) {
      card.dataset.state = 'older';
      barWrap.hidden = false;
      const cur = snapshot.historyProgress?.current || 0;
      const tot = snapshot.historyProgress?.total || 1;
      const pct = Math.max(8, Math.min(100, Math.round((cur / tot) * 100)));
      barEl.style.transform = 'scaleX(' + (pct / 100) + ')';
      titleEl.textContent = snapshot.historyProgress?.stopping
        ? 'Eski mesaj isteği durduruluyor…'
        : 'Eski mesajlar telefondan çekiliyor…';
      const parts = [`${fmt(cur)} / ${fmt(tot)} sohbet`, `${fmt(snapshot.totalSyncedMessages)} mesaj`];
      if (snapshot.earliestDate) parts.push('En eski: ' + formatShortIso(snapshot.earliestDate));
      textEl.textContent = parts.join(' · ');
      return;
    }

    const syncState = snapshot.syncState || (snapshot.syncDone ? 'complete' : 'waiting');
    if (syncState === 'complete') {
      card.dataset.state = 'complete';
      barWrap.hidden = true;
      barEl.style.transform = 'scaleX(1)';
      titleEl.textContent = 'Senkronizasyon tamamlandı';
      const parts = [
        `${fmt(snapshot.chatCount)} sohbet`,
        `${fmt(snapshot.totalSyncedMessages)} mesaj hazır`
      ];
      if (snapshot.earliestDate) parts.push('En eski: ' + formatShortIso(snapshot.earliestDate));
      textEl.textContent = parts.join(' · ');
      if (syncTickTimer) {
        clearInterval(syncTickTimer);
        syncTickTimer = null;
      }
      return;
    }

    barWrap.hidden = false;
    if (syncState === 'waiting') {
      card.dataset.state = 'waiting';
      barEl.style.transform = '';
      titleEl.textContent = 'Sohbet geçmişi bekleniyor…';
      textEl.textContent = 'Bağlantı kuruldu. Telefonundan ilk sohbet paketleri alınıyor.';
    } else {
      card.dataset.state = 'syncing';
      const pct = Math.max(14, Math.min(95, snapshot.syncProgress || 22));
      barEl.style.transform = 'scaleX(' + (pct / 100) + ')';
      const phase = SYNC_PHASE_LABELS[snapshot.syncPhase] || 'Geçmiş';
      titleEl.textContent = 'Senkronizasyon devam ediyor…';
      const agoSec = snapshot.lastSyncChunkAt ? Math.max(0, Math.floor((Date.now() - snapshot.lastSyncChunkAt) / 1000)) : 0;
      const agoText = agoSec <= 1 ? 'son veri az önce' : `son veri ${agoSec} sn önce`;
      textEl.textContent = `${phase} (${fmt(snapshot.syncChunks)}. paket) · ${fmt(snapshot.chatCount)} sohbet · ${fmt(snapshot.totalSyncedMessages)} mesaj · ${agoText}`;
    }

    if (!syncTickTimer) {
      syncTickTimer = setInterval(updateSyncCard, 1000);
    }
  }

  function localIso(d) {
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function yearPreset() {
    return bridge.thisYearRange();
  }

  function last90Preset() {
    const end = new Date();
    const start = new Date(end.getFullYear(), end.getMonth(), end.getDate() - 89);
    return { from: localIso(start), to: localIso(end) };
  }

  function setStatus(msg, isError = false) {
    const el = $('wa-status');
    el.textContent = msg || '';
    el.classList.toggle('err', Boolean(isError && msg));
  }

  function updatePresetButtons() {
    const from = $('wa-from').value;
    const to = $('wa-to').value;
    const yr = yearPreset();
    const d90 = last90Preset();
    const isYr = from === yr.from && to === yr.to;
    const is90 = from === d90.from && to === d90.to;
    $('wa-preset-year').setAttribute('aria-pressed', String(isYr));
    $('wa-preset-90d').setAttribute('aria-pressed', String(is90));
    $('wa-preset-custom').setAttribute('aria-pressed', String(!isYr && !is90));
    $('wa-date-short').textContent = isYr ? 'Bu yıl · ' + new Date().getFullYear() : is90 ? 'Son 90 gün' : formatShortIso(from) + ' – ' + formatShortIso(to);
    $('wa-date-note').textContent = isYr
      ? `Sadece bu yıl (${new Date().getFullYear()}) içindeki mesajlar aktarılır.`
      : `Yalnızca ${from || 'başlangıç'} – ${to || 'bugün'} arasındaki mesajlar aktarılır.`;
  }

  function decodeStats(key, value) {
    if (Array.isArray(value?.mapEntries)) return new Map(value.mapEntries);
    if (Array.isArray(value?.setValues)) return new Set(value.setValues);
    return value;
  }

  async function api(path, options = {}, stats = false) {
    if (mobile) return mobile.api(path, options);
    const res = await fetch(path, {
      ...options,
      headers: {
        'X-Goygoy-Token': TOKEN,
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...(options.headers || {})
      }
    });
    const data = stats && res.ok ? JSON.parse(await res.text(), decodeStats) : await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Yerel köprü isteği başarısız oldu.');
    return data;
  }

  function formatShortIso(iso) {
    if (!iso) return '';
    const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return iso;
    const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    return d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  }

  // VCF data stays in this tab and is never sent to the bridge.
  let addressBook = new Map();
  let contactRead = 0;
  const contactHint = $('wa-contact-note').textContent;
  const searchKey = value => String(value || '').toLocaleLowerCase('tr')
    .normalize('NFD').replace(/\p{M}/gu, '').replace(/ı/g, 'i');
  const digits = value => String(value || '').replace(/\D/g, '');
  const phoneKey = value => {
    const number = digits(value).replace(/^00/, '');
    // Accept domestic Turkish mobile numbers as well as their +90 form.
    return /^0?5\d{9}$/.test(number) ? '90' + number.slice(-10) : number;
  };

  function readContacts(text) {
    const book = new Map();
    const unfolded = text.replace(/\r\n?/g, '\n').replace(/=\n(?=[a-f\d]{2})/gi, '').replace(/\n[ \t]/g, '');
    for (const card of unfolded.split(/BEGIN:VCARD/i).slice(1)) {
      let name = '', fallback = '';
      const numbers = [];
      for (const line of card.split('\n')) {
        if (/^END:VCARD/i.test(line)) break;
        const colon = line.indexOf(':');
        if (colon < 0) continue;
        const header = line.slice(0, colon);
        const field = header.split(';')[0].split('.').pop().toUpperCase();
        if (!['FN', 'TEL', 'N'].includes(field)) continue;
        let value = line.slice(colon + 1).trim();
        if (/quoted-printable/i.test(header)) {
          try { value = decodeURIComponent(value.replace(/%/g, '%25').replace(/=([a-f\d]{2})/gi, '%$1')); } catch { continue; }
        }
        value = value.replace(/\\([,;\\])/g, '$1').replace(/\\n/gi, ' ').trim();
        if (field === 'FN') name = value;
        if (field === 'N') fallback = value.split(';').slice(0, 2).reverse().join(' ').trim();
        if (field === 'TEL') numbers.push(phoneKey(value.split(';')[0]));
      }
      name = (name || fallback).slice(0, 100);
      if (!name) continue;
      for (const number of numbers) {
        if (number.length < 7 || number.length > 15) continue;
        // Do not guess if two address book entries share a phone number.
        book.set(number, book.has(number) && book.get(number) !== name ? '' : name);
      }
    }
    return book;
  }

  function updateNames() {
    let matches = 0;
    for (const chat of allChats) {
      const match = !chat.isGroup && !chat.saved && chat.phone && addressBook.get(phoneKey(chat.phone));
      chat.localName = match || '';
      chat.display = chat.localName || chat.label;
      if (match) matches++;
      chat.search = searchKey(chat.display + ' ' + chat.label);
    }
    $('wa-contact-note').textContent = addressBook.size
      ? fmt(matches) + ' sohbet rehber dosyasıyla eşleşti. Dosya yalnızca bu sekmede kullanılır.'
      : contactHint;
    $('wa-vcf-clear').hidden = !addressBook.size;
  }

  $('wa-vcf-open').onclick = () => $('wa-vcf').click();
  $('wa-vcf').onchange = async e => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    const version = ++contactRead;
    try {
      const content = await file.text();
      if (contactRead !== version) return;
      const book = readContacts(content);
      if (!book.size) throw Error();
      addressBook = book;
      updateNames();
      renderChatList();
    } catch {
      if (contactRead === version) $('wa-contact-note').textContent = 'Ad ve telefon içeren bir VCF dosyası seç. Önceki eşleşmeler korunuyor.';
    }
  };
  $('wa-vcf-clear').onclick = () => {
    contactRead++;
    addressBook.clear();
    updateNames();
    renderChatList();
  };

  const collator = new Intl.Collator('tr', { sensitivity: 'base', numeric: true });
  const filterButtons = { all: $('wa-filter-all'), dm: $('wa-filter-dm'), group: $('wa-filter-group'), selected: $('wa-filter-selected') };
  let visible = [], rendered = 0;
  const list = $('wa-chat-list');
  const fmtDate = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'short', year: 'numeric' });

  function visibleChats() {
    const raw = $('wa-search').value.trim();
    const query = searchKey(raw);
    const phone = /^[+\d\s().-]+$/.test(raw) ? digits(raw).replace(/^00/, '') : '';
    const rows = allChats.filter(c => {
      if (typeFilter === 'dm' && c.isGroup) return false;
      if (typeFilter === 'group' && !c.isGroup) return false;
      if (typeFilter === 'selected' && !selected.has(c.jid)) return false;
      if (!query || c.search.includes(query)) return true;
      if (!phone || !c.phone) return false;
      const number = digits(c.phone);
      return number.includes(phone) || (number.startsWith('90') && ('0' + number.slice(2)).includes(phone));
    });
    if ($('wa-sort').value === 'name') rows.sort((a, b) => collator.compare(a.display, b.display));
    if ($('wa-sort').value === 'recent') rows.sort((a, b) => b.lastTs - a.lastTs);
    return rows;
  }

  function syncSelectionSummary() {
    let msgSum = 0, needsOlderCount = 0, active = 0, visibleSelected = 0, available = 0;
    for (const c of allChats) {
      if (!selected.has(c.jid)) continue;
      msgSum += c.inRangeCount;
      if (c.inRangeCount) active++;
      if (c.needsOlder) needsOlderCount++;
    }
    for (const c of visible) {
      if (selected.has(c.jid)) visibleSelected++;
      else if (c.inRangeCount) available++;
    }
    const filtered = typeFilter !== 'all' || Boolean($('wa-search').value.trim());
    $('wa-results').textContent = fmt(visible.length) + (filtered ? ' sonuç' : ' sohbet');
    $('wa-filter-selected').textContent = 'Seçili (' + fmt(selected.size) + ')';
    $('wa-select-all').textContent = filtered ? 'Sonuçları seç' : 'Tümünü seç';
    $('wa-select-all').disabled = !available || importing;
    $('wa-deselect').disabled = !visibleSelected || importing;
    $('wa-deselect').textContent = filtered ? 'Sonuçları kaldır' : 'Seçimi kaldır';
    $('wa-deselect').hidden = !filtered;
    $('wa-select-none').disabled = !selected.size || importing;
    $('wa-pick-summary').textContent = fmt(selected.size) + ' seçili · ' + fmt(msgSum) + ' mesaj';
    const notes = [];
    if (selected.size > visibleSelected) notes.push(fmt(selected.size - visibleSelected) + ' seçim filtre dışında.');
    if (selected.size > active) notes.push(fmt(selected.size - active) + ' sohbette bu aralıkta mesaj yok.');
    $('wa-selected-note').textContent = notes.join(' ');
    const stale = loadedRange !== $('wa-from').value + '/' + $('wa-to').value;
    const importBtn = $('wa-import-btn');
    importBtn.disabled = stale || importing || !active;
    importBtn.textContent = importing ? 'Mesajlar aktarılıyor…' : active ? fmt(active) + ' sohbeti aktar' : 'Seçili sohbetleri aktar';
    const olderBtn = $('wa-fetch-older');
    olderBtn.hidden = (!needsOlderCount && !snapshot?.fetchingOlder) || snapshot?.status !== 'connected';
    const stopping = snapshot?.historyProgress?.stopping;
    olderBtn.disabled = importing || (snapshot?.fetchingOlder ? Boolean(stopping) : stale);
    olderBtn.textContent = snapshot?.fetchingOlder
      ? stopping ? 'Durduruluyor…' : 'Eski mesajları istemeyi durdur'
      : fmt(needsOlderCount) + ' sohbet için eski mesajları iste';
  }

  function element(tag, className, text) {
    const node = document.createElement(tag);
    node.className = className;
    if (text) node.textContent = text;
    return node;
  }

  function createRow(c) {
    const row = element('label', 'wa-chat-row');
    row.setAttribute('role', 'listitem');
    row.classList.toggle('checked', selected.has(c.jid));
    row.classList.toggle('empty', !c.inRangeCount);
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.checked = selected.has(c.jid);
    box.dataset.jid = c.jid;
    box.disabled = !c.inRangeCount && !c.needsOlder && !box.checked;
    box.onchange = () => {
      if (box.checked) selected.add(c.jid);
      else selected.delete(c.jid);
      if (typeFilter === 'selected') {
        const nearest = row.nextElementSibling || row.previousElementSibling;
        renderChatList(true);
        const next = nearest?.querySelector('input')?.dataset.jid;
        const focus = Array.from(list.querySelectorAll('input')).find(b => b.dataset.jid === next);
        (focus || filterButtons.selected).focus({preventScroll:true});
      } else {
        row.classList.toggle('checked', box.checked);
        syncSelectionSummary();
      }
    };
    const avatar = element('span', 'wa-avatar');
    avatar.setAttribute('aria-hidden', 'true');
    avatar.dataset.jid = c.jid;
    if (c.isGroup) avatar.innerHTML = '<svg class="i"><use href="#people"/></svg>';
    else {
      const initials = c.display.match(/(?:^|\s)(\p{L})/gu);
      avatar.textContent = initials ? initials.slice(0, 2).join('').replace(/\s/g,'').toLocaleUpperCase('tr') : '#';
      avatar.dataset.tone = String(c.display.codePointAt(0) % 4);
    }
    const cachedAvatar = avatarUrls.get(c.jid);
    if (cachedAvatar) {
      mountAvatarImg(avatar, cachedAvatar);
    } else if (!avatarUrls.has(c.jid)) {
      const obs = ensureAvatarObserver();
      if (obs) obs.observe(avatar);
      else fetchAvatar(c.jid);
    }
    const main = element('span','wa-chat-main');
    const nameLine = element('span','wa-chat-name');
    const title = element('span','',c.display);
    title.dir = 'auto';
    title.title = c.display;
    nameLine.append(title);
    if (c.isGroup) nameLine.append(element('em','wa-tag','Grup'));
    const sub = [];
    if (c.phone && c.display !== c.phone) sub.push(c.phone);
    if (c.localName) sub.push('VCF');
    if (c.reachedStart && c.inRangeCount) sub.push('Başlangıca ulaştı');
    if (c.lastTs) sub.push(fmtDate.format(c.lastTs * 1000));
    if (!c.inRangeCount) sub.push(c.needsReconnect ? 'Daha eski tarih için yeniden bağlan' : c.needsOlder ? 'Eski mesajları iste' : 'Bu aralıkta mesaj yok');
    const info = element('span', 'wa-chat-sub', sub.join(' · '));
    info.title = c.earliestSynced ? 'Yüklü geçmişin başlangıcı ' + formatShortIso(c.earliestSynced) : info.textContent;
    main.append(nameLine, info);
    const count = element('span','wa-count',fmt(c.inRangeCount));
    count.append(element('small','','mesaj'));
    row.append(avatar, main, count, box);
    return row;
  }

  function appendRows(amount = 50) {
    const fragment = document.createDocumentFragment();
    const end = Math.min(visible.length, rendered + amount);
    while (rendered < end) fragment.append(createRow(visible[rendered++]));
    list.append(fragment);
  }

  list.onscroll = () => {
    if (rendered < visible.length && list.scrollTop + list.clientHeight >= list.scrollHeight - 180) appendRows();
  };

  function renderChatList(preserve = false) {
    const top = preserve ? list.scrollTop : 0;
    const previous = preserve ? document.activeElement?.dataset.jid : null;
    const size = preserve ? Math.max(50, rendered) : 50;
    visible = visibleChats();
    rendered = 0;
    avatarObserver?.disconnect();
    list.replaceChildren();
    if (!visible.length) {
      const msg = !allChats.length ? 'Sohbetler bekleniyor…' : typeFilter === 'selected' && !selected.size ? 'Henüz bir sohbet seçmedin.' : 'Bu filtrelerle eşleşen sohbet yok.';
      list.append(element('div', 'wa-empty-list', msg));
    } else {
      appendRows(size);
      list.scrollTop = top;
      if (previous) Array.from(list.querySelectorAll('input')).find(b => b.dataset.jid === previous)?.focus({preventScroll:true});
    }
    syncSelectionSummary();
  }

  async function refreshChats() {
    if (!snapshot || snapshot.status !== 'connected') return;
    const version = ++refreshVersion;
    try {
      const from = $('wa-from').value;
      const to = $('wa-to').value;
      syncSelectionSummary();
      const q = new URLSearchParams({ from, to }).toString();
      const data = await api('/api/wa/chats?' + q);
      if (version !== refreshVersion || snapshot.status !== 'connected') return;
      const sameRange = loadedRange === from + '/' + to;
      loadedRange = from + '/' + to;
      allChats = data.chats || [];
      for (const chat of allChats) {
        const key = (chat.lid || '') + '/' + chat.avatarVersion;
        if (avatarKeys.has(chat.jid) && avatarKeys.get(chat.jid) !== key) dropAvatar(chat.jid);
        avatarKeys.set(chat.jid, key);
      }
      const complete = allChats.filter(c => c.reachedStart).length;
      const historyNote = complete
        ? fmt(complete) + ' sohbet başlangıca ulaştı. Bu sohbetlerden daha eski mesaj istenmeyecek.'
        : 'Her sohbet seçtiğin başlangıç gününe ulaştığında geçmiş isteği durur.';
      $('wa-date-note').textContent = historyNote + (allChats.some(c=>c.needsReconnect)
        ? ' Geçmişi yüklenmeyen eski sohbetler için bu tarihle yeniden bağlan.' : '');
      selected = new Set(allChats.filter(c => selected.has(c.jid) || (c.lid && selected.has(c.lid))).map(c => c.jid));
      updateNames();
      renderChatList(sameRange);
    } catch (err) {
      if (version === refreshVersion) setStatus(err.message, true);
    }
  }

  function scheduleChatRefresh() {
    if (refreshTimer) return;
    const activeSync = snapshot && (snapshot.syncState === 'syncing' || snapshot.fetchingOlder);
    const delay = mobile && activeSync ? 1400 : 450;
    refreshTimer = setTimeout(() => {
      refreshTimer = null;
      refreshChats();
    }, delay);
  }

  function applySnapshot(next) {
    const prevStatus = snapshot?.status;
    snapshot = next;
    const st = next.status;
    if (mobile) mobile.update(next);
    if (prevStatus === 'connected' && (st === 'idle' || st === 'error')) {
      connectionVersion++;
      bridge.archiveDisconnected?.();
      clearAvatars();
    }
    if (!prevStatus && next.historyFrom) {
      $('wa-from').value = next.historyFrom;
      if ($('wa-to').value < next.historyFrom) $('wa-to').value = next.historyFrom;
      updatePresetButtons();
    }

    $('wa-bar').hidden = st !== 'connected';
    $('wa-date-card').hidden = st === 'qr';
    $('wa-connect-box').hidden = st === 'qr' || st === 'connected' || st === 'connecting';
    $('wa-qr-box').hidden = st !== 'qr';
    $('wa-picker').hidden = st !== 'connected';
    $('wa-contacts').hidden = st !== 'connected';
    $('wa-connect').disabled = st === 'connecting';

    if (st === 'idle' || st === 'error') {
      refreshVersion++;
      loadedRange = '';
      allChats = [];
      selected.clear();
      clearAvatars();
      $('wa-chat-list').replaceChildren();
      $('wa-account').textContent = '';
      $('wa-search').value = '';
      $('wa-qr-img').removeAttribute('src');
      visible = [];
      rendered = 0;
      contactRead++;
      addressBook.clear();
      typeFilter = 'all';
      $('wa-sort').value = 'count';
      for (const [type, button] of Object.entries(filterButtons)) button.setAttribute('aria-pressed', String(type === 'all'));
      updateNames();
      syncSelectionSummary();
      updateSyncCard();
      setStatus(st === 'error' ? next.error || 'Bağlantı hatası oluştu.' : '', st === 'error');
    } else if (st === 'connecting') {
      updateSyncCard();
      setStatus('WhatsApp Web oturumu hazırlanıyor…');
    } else if (st === 'qr') {
      updateSyncCard();
      if (next.qrDataUrl) $('wa-qr-img').src = next.qrDataUrl;
      setStatus(mobile ? '' : 'QR kod hazır. Telefonundaki WhatsApp ile okut.');
    } else if (st === 'connected') {
      $('wa-account').textContent = next.meName && next.meName !== 'Ben'
        ? `${next.meName}${next.mePhone ? ' · ' + next.mePhone : ''}`
        : (next.mePhone || 'WhatsApp Web bağlı');

      updateSyncCard();

      if (next.error) {
        setStatus(next.error, true);
      } else if (!importing) {
        setStatus('');
      }

      if (prevStatus !== 'connected') {
        refreshChats();
      } else {
        scheduleChatRefresh();
      }
      syncSelectionSummary();
    }
  }

  function startEvents() {
    if (mobile) return mobile.events(applySnapshot);
    if (eventSource) eventSource.close();
    eventSource = new EventSource('/api/wa/events?token=' + encodeURIComponent(TOKEN));
    eventSource.addEventListener('status', (e) => {
      try {
        applySnapshot(JSON.parse(e.data));
      } catch {
        // Ignore malformed frame
      }
    });
    eventSource.onerror = () => {
      // Browser auto-reconnects SSE while local server is alive
    };
  }

  // Activate live WhatsApp Web UI
  $('wa-offline').hidden = true;
  $('wa-live').hidden = false;

  const yr = yearPreset();
  $('wa-from').value = yr.from;
  $('wa-to').value = yr.to;
  updatePresetButtons();

  // Promote live WhatsApp Web entry on home hero while keeping file upload accessible
  const heroBtn = $('wa-hero-btn');
  heroBtn.hidden = false;
  $('start').className = 'file-link';
  $('start').lastChild.textContent = 'Dosya yükle';
  document.querySelector('.trust').prepend($('start'));
  heroBtn.onclick = () => bridge.openImports('wa');
  $('start').onclick = () => bridge.openImports('files');

  $('wa-settings-toggle').onclick = () => {
    const toggle = $('wa-settings-toggle');
    toggle.setAttribute('aria-expanded', String(toggle.getAttribute('aria-expanded') !== 'true'));
  };

  let dateUpdates = Promise.resolve();
  function changeRange() {
    updatePresetButtons();
    if (!snapshot || !['connecting','connected'].includes(snapshot.status)) return;
    const from = $('wa-from').value;
    const version = connectionVersion;
    loadedRange = '';
    refreshVersion++;
    syncSelectionSummary();
    dateUpdates = dateUpdates.then(async () => {
      if (version !== connectionVersion || from !== $('wa-from').value) return;
      await api('/api/wa/history-start', { method: 'POST', body: JSON.stringify({ from }) });
      if (version === connectionVersion && from === $('wa-from').value) await refreshChats();
    }).catch(err => setStatus(err.message, true));
  }

  // Wire preset buttons and date inputs
  $('wa-preset-year').onclick = () => {
    const r = yearPreset();
    $('wa-from').value = r.from;
    $('wa-to').value = r.to;
    changeRange();
  };
  $('wa-preset-90d').onclick = () => {
    const r = last90Preset();
    $('wa-from').value = r.from;
    $('wa-to').value = r.to;
    changeRange();
  };
  $('wa-preset-custom').onclick = () => {
    $('wa-from').focus();
    if (typeof $('wa-from').showPicker === 'function') {
      try { $('wa-from').showPicker(); } catch { /* ignore */ }
    }
  };

  function onDateChange(event) {
    if (!$('wa-from').value) $('wa-from').value = yearPreset().from;
    if (!$('wa-to').value) $('wa-to').value = yearPreset().to;
    if ($('wa-from').value && $('wa-to').value && $('wa-from').value > $('wa-to').value) {
      if (event.target === $('wa-to')) $('wa-from').value = $('wa-to').value;
      else $('wa-to').value = $('wa-from').value;
    }
    changeRange();
  }
  $('wa-from').onchange = onDateChange;
  $('wa-to').onchange = onDateChange;

  // Bulk actions apply to all matching rows, including those not yet rendered.
  $('wa-search').oninput = $('wa-sort').onchange = () => renderChatList();
  for (const [type, button] of Object.entries(filterButtons)) {
    button.onclick = () => {
      typeFilter = type;
      for (const other of Object.values(filterButtons)) other.setAttribute('aria-pressed', String(other === button));
      renderChatList();
    };
  }

  $('wa-select-all').onclick = () => {
    for (const c of visible) if (c.inRangeCount > 0) selected.add(c.jid);
    renderChatList(true);
  };
  $('wa-deselect').onclick = () => {
    for (const c of visible) selected.delete(c.jid);
    renderChatList(true);
  };
  $('wa-select-none').onclick = () => {
    selected.clear();
    renderChatList(true);
  };

  // Wire connection actions
  $('wa-connect').onclick = async () => {
    setStatus('WhatsApp Web bağlantısı başlatılıyor…');
    $('wa-connect').disabled = true;
    try {
      const data = await api('/api/wa/connect', { method: 'POST', body: JSON.stringify({from: $('wa-from').value}) });
      applySnapshot(data);
    } catch (err) {
      $('wa-connect').disabled = false;
      setStatus(err.message, true);
    }
  };

  $('wa-cancel').onclick = async () => {
    try {
      const data = await api('/api/wa/disconnect', { method: 'POST', body: JSON.stringify({ logout: false }) });
      applySnapshot(data);
    } catch (err) {
      setStatus(err.message, true);
    }
  };

  $('wa-disconnect').onclick = async () => {
    if (importing) return;
    if (typeof askConfirm === 'function') {
      const ok = await askConfirm({
        title: 'Bağlantıyı kes',
        message: 'Bağlantıyı kesmek cihaz eşleşmesini kaldırır ve bu oturumdaki sohbetleri Goygoy’dan siler. Devam etmek istiyor musun?',
        confirmLabel: 'Bağlantıyı kes',
        danger: true
      });
      if (!ok) return;
    }
    $('wa-disconnect').disabled = true;
    setStatus('Oturum kapatılıyor ve cihaz bağlantısı kaldırılıyor…');
    try {
      const data = await api('/api/wa/disconnect', { method: 'POST', body: JSON.stringify({ logout: true }) });
      applySnapshot(data);
    } catch (err) {
      setStatus(err.message, true);
    } finally {
      $('wa-disconnect').disabled = false;
    }
  };

  $('wa-fetch-older').onclick = async () => {
    if (snapshot?.fetchingOlder) {
      $('wa-fetch-older').disabled = true;
      try {
        await api('/api/wa/stop-older', { method: 'POST' });
      } catch (err) {
        setStatus(err.message, true);
        syncSelectionSummary();
      }
      return;
    }
    const ids = allChats.filter(c => selected.has(c.jid) && c.needsOlder).map(c => c.jid);
    if (!ids.length) return;
    $('wa-fetch-older').disabled = true;
    try {
      const data = await api('/api/wa/fetch-older', {
        method: 'POST',
        body: JSON.stringify({
          chatIds: ids,
          from: $('wa-from').value,
          to: $('wa-to').value
        })
      });
      if (Array.isArray(data.chats)) await refreshChats();
    } catch (err) {
      setStatus(err.message, true);
    } finally {
      syncSelectionSummary();
    }
  };

  $('wa-import-btn').onclick = async () => {
    if (importing || !selected.size || $('wa-import-btn').disabled) return;
    if (bridge.hasFileRecords?.() && typeof askConfirm === 'function') {
      const ok = await askConfirm({
        title: 'Sohbetleri değiştir',
        message: 'Şu anda eklediğin dosya sohbetleri, WhatsApp’tan aktarılacak sohbetlerle değiştirilecek. Devam etmek istiyor musun?',
        confirmLabel: 'Değiştir ve aktar'
      });
      if (!ok) return;
    }
    const chosen = allChats.filter(c => selected.has(c.jid) && c.inRangeCount > 0);
    const version = connectionVersion;
    const labels = new Map(chosen.filter(c => c.localName).map(c => [c.jid, c.localName]));
    importing = true;
    list.inert = $('wa-options').inert = true;
    syncSelectionSummary();
    setStatus('Seçili tarih aralığındaki mesajlar aktarılıyor…');
    try {
      const data = { chats: [], from: $('wa-from').value, to: $('wa-to').value, totalMessages: 0 };
      // Both Node bridge and Android Go library compute per-chat stats natively (summaryOnly: true).
      const batchSize = 16;
      for (let i = 0; i < chosen.length; i += batchSize) {
        const ids = chosen.slice(i, i + batchSize).map(c => c.jid);
        setStatus('Sohbetler işleniyor · ' + fmt(i) + ' / ' + fmt(chosen.length));
        const page = await api('/api/wa/import', {
          method: 'POST',
          body: JSON.stringify({ chatIds: ids, from: data.from, to: data.to, summaryOnly: true })
        }, true);
        if (version !== connectionVersion || snapshot?.status !== 'connected') {
          throw Error('Bağlantı değişti. Sohbetleri kontrol edip aktarımı yeniden başlat.');
        }
        data.meName = page.meName;
        data.totalMessages += page.totalMessages;
        for (const chat of page.chats) {
          if (!(chat.stats?.years instanceof Map)) throw Error('Yerel köprüyü yeniden başlatıp sayfayı yenile.');
          const alias = labels.get(chat.jid);
          if (alias && !chat.isGroup) {
            chat.label = alias;
            const sender = chat.sender;
            if (sender && sender !== data.meName && alias !== data.meName) {
              for (const rows of chat.stats.years.values()) {
                if (!rows.has(sender)) continue;
                rows.set(alias, rows.get(sender));
                if (alias !== sender) rows.delete(sender);
              }
              for (const parts of chat.stats.sessions) {
                for (const part of parts) if (part.people.delete(sender)) part.people.add(alias);
              }
            }
          }
          data.chats.push(chat);
        }
      }
      // Reuse visible rows immediately. Story and report fetch other portraits
      // as they appear, including filtered leaders and late replies.
      if (version !== connectionVersion) throw Error('Bağlantı değişti. Tekrar aktar.');
      for (const chat of data.chats) {
        const durl = avatarDataUrls.get(chat.jid);
        if (durl) chat.avatar = durl;
      }

      const res = await bridge.ingestChats({
        chats: data.chats,
        from: data.from,
        to: data.to,
        preferredSender: data.meName,
        replace: true
      });
      if (res.added) {
        bridge.clearReactionCache();
        importedConnection = version;
        prewarmTopReactions(data.chats);
        setStatus(`${res.added} sohbet (${fmt(data.totalMessages)} mesaj) aktarıldı.`);
        $('analyze').focus();
      } else {
        setStatus(res.problems?.[0] || 'Aktarılacak uygun mesaj bulunamadı.', true);
      }
    } catch (err) {
      setStatus(err.message, true);
    } finally {
      importing = false;
      list.inert = $('wa-options').inert = false;
      syncSelectionSummary();
    }
  };

  startEvents();
})();
