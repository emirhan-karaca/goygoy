/* Runs only inside the bundled app. No web server, cookies or persisted link. */
'use strict';
(() => {
  const phone = window.GoygoyPhone;
  if (!phone) return;
  const el = id => document.getElementById(id);
  const calls = new Map();
  let number = 0, revision = 0, imports = Promise.resolve(), screenKept = false;
  let lastPairCode = '';

  function decodeStats(key, value) {
    if (Array.isArray(value?.mapEntries)) return new Map(value.mapEntries);
    if (Array.isArray(value?.setValues)) return new Set(value.setValues);
    return value;
  }

  function request(action, args = {}, useStatsDecoder = false) {
    return new Promise((resolve, reject) => {
      const requestId = ++number;
      calls.set(requestId, { resolve, reject, useStatsDecoder });
      try { phone.request(JSON.stringify({ ...args, action, requestId })); }
      catch (e) { calls.delete(requestId); reject(e); }
    });
  }

  function haptic(kind = 'tick') {
    request('haptic', { kind }).catch(() => {});
  }

  function setKeepScreen(on) {
    const next = Boolean(on);
    if (next === screenKept) return;
    screenKept = next;
    request('keepScreen', { on: next }).catch(() => {});
  }

  async function local(url) {
    if (!/^\/local\/[a-f0-9-]+$/.test(url)) throw Error('Geçici veri geçersiz.');
    const result = await fetch(url, { cache: 'no-store' });
    if (!result.ok) throw Error('Geçici veri okunamadı. Tekrar dene.');
    return result;
  }

  window.addEventListener('message', async event => {
    if (typeof event.data !== 'string') return;
    let packet;
    try { packet = JSON.parse(event.data); } catch { return; }
    if (!packet || typeof packet.id !== 'number') return;
    if (packet.id === -1) {
      const target = packet.name;
      if (target === 'wa' || target === 'files') {
        haptic('tick');
        window.GoygoyBridge?.openImports?.(target);
      } else if (target === 'demo') {
        haptic('tick');
        el('demo')?.click();
      }
      return;
    }
    if (packet.id === 0) {
      imports = imports.then(async () => {
        if (packet.error) throw Error(packet.error);
        let body;
        try {
          const result = await local(packet.url);
          body = await result.blob();
        } catch {
          throw Error('Dosya okunamadı. Tekrar paylaşmayı dene.');
        }
        while (busy) await new Promise(r => setTimeout(r, 120));
        window.GoygoyBridge?.openImports?.('files');
        await addFiles([new File([body], packet.name, { type: /\.zip$/i.test(packet.name) ? 'application/zip' : 'text/plain' })]);
      }).catch(error => {
        window.GoygoyBridge?.openImports?.('files');
        const message = error && typeof error.message === 'string' && error.message
          ? error.message
          : 'Dosya okunamadı. Tekrar paylaşmayı dene.';
        if (typeof warn === 'function') warn(message);
      });
      return;
    }
    const call = calls.get(packet.id);
    if (!call) return;
    calls.delete(packet.id);
    try {
      if (packet.error) throw packet.error === 'cancel' ? new DOMException('İptal', 'AbortError') : Error(packet.error);
      let data = {};
      if (packet.url) {
        const res = await local(packet.url);
        data = call.useStatsDecoder ? JSON.parse(await res.text(), decodeStats) : await res.json();
      }
      if (data.failure) throw Error(data.failure);
      call.resolve(data);
    } catch (error) { call.reject(error); }
  });

  document.documentElement.classList.add('android-app');

  el('wa-hero-btn').setAttribute('aria-label', 'WhatsApp ile bağlan');
  el('tab-wa').lastChild.textContent = 'Toplu seçim';
  el('wa-contact-note').textContent = 'Eksik adları telefonundan dışa aktardığın VCF dosyasıyla eşleştirebilirsin.';
  el('drop').querySelector('b').textContent = 'Telefondan dosya seç';

  const connect = el('wa-connect');
  connect.lastChild.textContent = 'Eşleştirme kodu al';
  connect.insertAdjacentHTML('beforebegin',
    '<label class="phone-label" for="phone-number">WhatsApp numaran</label>' +
    '<div class="phone-input"><svg class="i"><use href="#wa"/></svg>' +
    '<input id="phone-number" type="tel" inputmode="tel" autocomplete="off" maxlength="26" placeholder="+90 5XX XXX XX XX"></div>' +
    '<p class="phone-help">Ülke kodunu ekle. Kodu aynı telefondaki WhatsApp’ta onaylayabilirsin.</p>');
  connect.nextElementSibling.textContent = 'Goygoy, resmî olmayan bir bağlı cihaz olarak WhatsApp’ın gönderdiği sohbetleri seçimden önce belleğe alır. İşin bitince bağlantıyı kes.';

  const codePane = el('wa-qr-box');
  codePane.querySelector('.wa-qr-plate').hidden = true;
  codePane.insertAdjacentHTML('afterbegin',
    '<div class="code-caption">EŞLEŞTİRME KODUN</div>' +
    '<button type="button" id="pair-code-btn" class="pair-code-card" aria-label="Eşleştirme kodunu kopyala">' +
      '<output id="pair-code" aria-live="polite"></output>' +
      '<span id="pair-copy-hint" class="pair-copy-hint">Kopyalamak için dokun</span>' +
    '</button>' +
    '<div class="pair-bg-pill">Bildirimler açıksa kodu oradan da kopyalayabilirsin.</div>');
  codePane.querySelector('.wa-qr-help').innerHTML =
    'WhatsApp’ta <b>Bağlı cihazlar → Cihaz bağla → Telefon numarasıyla bağla</b> adımlarını izle. Kodu yapıştırıp Goygoy’a dön.' +
    '<small>İstek Chrome (Linux) olarak görünebilir. Yalnızca kendi başlattığın isteği onayla. Kodu kimseyle paylaşma.</small>';

  el('wa-cancel').insertAdjacentHTML('beforebegin',
    '<button id="open-wa" class="btn full primary"><svg class="i"><use href="#wa"/></svg>Kodu kopyala ve WhatsApp’ı aç</button>');

  async function copyCurrentCode(silent = false) {
    const raw = (lastPairCode || el('pair-code').textContent || '').trim();
    if (!raw) return false;
    const clean = raw.replace(/-/g, '');
    try {
      await request('copy', { text: clean });
      if (!silent) {
        const hint = el('pair-copy-hint');
        hint.textContent = 'Panoya kopyalandı ✓';
        hint.classList.add('copied');
        setTimeout(() => {
          hint.textContent = 'Kopyalamak için dokun';
          hint.classList.remove('copied');
        }, 2200);
      }
      return true;
    } catch {
      el('pair-copy-hint').textContent = 'Kopyalanamadı. Kodu WhatsApp’ta elle gir.';
      return false;
    }
  }

  el('pair-code-btn').onclick = () => copyCurrentCode(false);
  el('open-wa').onclick = async () => {
    if (!await copyCurrentCode(true)) return;
    request('open').catch(e => el('wa-status').textContent = e.message);
  };

  el('wa-status').insertAdjacentHTML('afterend', '<button class="under" id="cancel-connect" hidden>Bağlanmayı iptal et</button>');
  el('cancel-connect').onclick = () => el('wa-cancel').click();
  el('phone-number').onkeydown = e => { if (e.key === 'Enter') connect.click(); };

  const privacy = el('privacy').querySelectorAll('p');
  privacy[0].textContent = 'Dosya yüklerken yalnızca seçtiğin veya paylaştığın sohbetler telefonda işlenir. Dosya analizi için internet gerekmez.';
  privacy[1].previousElementSibling.textContent = 'WhatsApp bağlantısı';
  privacy[1].textContent = 'Bağlı cihazı onayladığında WhatsApp eşleştirme için numaranı alır ve erişilebilir geçmişi Goygoy’a gönderir. Sohbetleri bu listeden seçersin. Oturum anahtarları yalnızca bellekte tutulur. İşin bitince bağlantıyı kes veya bildirimdeki “Bağlantıyı kes” düğmesini kullan.';

  el('help').querySelector('.switch').remove();
  el('help').querySelector('ol').innerHTML =
    '<li><b>Toplu seçim</b><p>WhatsApp ile bağlan’a dokun. Tarihi ve numaranı gir, kodu kopyalayıp WhatsApp’ta onayla. Bağlantı arka planda açık kalır.</p></li>' +
    '<li><b>Tek sohbet</b><p>WhatsApp’ta sohbeti aç. Üç nokta → Diğer → Sohbeti dışa aktar yolundan Goygoy’u seç.</p></li>' +
    '<li><b>Dosya yükle</b><p>Telefondaki TXT ve ZIP dosyalarını birlikte seçebilirsin. GIF ve çıkartmalar için medyalı ZIP kullan.</p></li>';
  el('help').querySelector('.hint').textContent = 'Yalnızca WhatsApp’ın aktardığı mesajlar sayılır. Aynı sohbetin birden fazla kopyasını ekleme.';

  // Subtle native haptics on key interactive taps
  for (const id of ['next', 'prev', 'demo', 'wa-hero-btn', 'analyze', 'wa-import-btn']) {
    el(id)?.addEventListener('click', () => haptic('tick'));
  }
  el('theme-bar')?.addEventListener('click', e => {
    if (e.target && e.target.closest('button')) haptic('tick');
  });
  el('wa-chat-list')?.addEventListener('change', () => haptic('tick'));

  async function api(path, options = {}) {
    const url = new URL(path, location.origin);
    const action = url.pathname.split('/').pop();
    const args = options.body ? JSON.parse(options.body) : Object.fromEntries(url.searchParams);
    if (action === 'connect') {
      const input = el('phone-number');
      args.phone = input.value.replace(/[\s()-]/g, '').replace(/^(\+|00)/, '');
      if (!/^[1-9]\d{6,14}$/.test(args.phone)) {
        input.focus();
        throw Error('Numaranı ülke koduyla birlikte gir. Örneğin +90 5XX XXX XX XX.');
      }
      args.zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      input.blur();
    }
    if (action === 'connect' || action === 'disconnect') revision++;
    const useStatsDecoder = action === 'import' && Boolean(args.summaryOnly);
    const data = await request(action, args, useStatsDecoder);
    if (action === 'import') {
      for (const chat of data.chats || []) {
        if (!chat.stats && Array.isArray(chat.lines)) {
          chat.stats = Goygoy.parseMessages(chat.lines);
          delete chat.lines;
        }
      }
    }
    if (action === 'chats') data.chats.sort((a, b) =>
      b.inRangeCount - a.inRangeCount || b.lastTs - a.lastTs || a.jid.localeCompare(b.jid));
    return data;
  }

  async function media(path) {
    const payload = await api(path);
    if (!payload.data) return new Response(null, { status: 204 });
    const raw = atob(payload.data), bytes = new Uint8Array(raw.length);
    for (let i = 0; i < bytes.length; i++) bytes[i] = raw.charCodeAt(i);
    return new Response(bytes, { headers: { 'Content-Type': payload.mime } });
  }

  let last = '', watching = true;
  function update(data) {
    last = JSON.stringify(data);
    watching = ['connecting', 'connected', 'qr'].includes(data.status);
    lastPairCode = data.pairCode || '';
    el('pair-code').textContent = lastPairCode;
    el('cancel-connect').hidden = data.status !== 'connecting';
    if (data.status === 'connected') el('phone-number').value = '';
    if (data.status === 'qr') el('imports').scrollTop = 0;
    const activeWork = !data.error && (['connecting', 'qr'].includes(data.status)
      || (data.status === 'connected' && (data.syncState !== 'complete' || data.fetchingOlder)));
    setKeepScreen(activeWork);
  }

  function events(apply) {
    let waiting = false;
    async function poll() {
      if (!watching || waiting || document.hidden) return;
      const token = revision;
      waiting = true;
      try {
        const data = await request('status');
        if (token === revision && last !== JSON.stringify(data)) apply(data);
      } catch (e) {
        if (token === revision) apply({ status: 'error', error: e.message });
      } finally { waiting = false; }
    }
    poll();
    setInterval(poll, 1200);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) {
        watching = true;
        poll();
      }
    });
  }

  async function save(canvas, share, ok, filename = '') {
    try {
      await request(share ? 'share' : 'save', {
        data: canvas.toDataURL('image/png').split(',')[1],
        name: filename
      });
      if (!share) el('feedback').textContent = 'Kart kaydedildi.';
    } catch (e) {
      if (e.name !== 'AbortError') el('feedback').textContent = e.message;
    }
  }

  function back() {
    const report = el('report');
    if (report && report.open) {
      report.close();
      return true;
    }
    const story = el('story');
    if (story && story.open) {
      const duoBack = el('duo-back');
      if (duoBack && !duoBack.hidden) {
        duoBack.click();
        return true;
      }
      story.close();
      return true;
    }
    const dialog = document.querySelector('dialog[open]');
    if (!dialog) return false;
    dialog.close();
    return true;
  }

  window.GoygoyAndroid = { api, media, events, update, save, back, haptic };
})();
