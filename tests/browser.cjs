'use strict';

// Integration tests use generated conversations only. No WhatsApp login is needed.
const { before, after, test } = require('node:test');
const assert = require('node:assert/strict');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright-core');

const offlineURL = pathToFileURL(join(__dirname, '..', 'Goygoy.html')).href;
let browser;

before(async () => {
  const executablePath = process.env.CHROME_PATH;
  browser = await chromium.launch(executablePath ? { executablePath } : { channel: 'chrome' });
});
after(async () => browser?.close());

async function open(t, url = offlineURL, { width = 390, height = 844, motion = false } = {}) {
  const page = await browser.newPage({
    viewport: { width, height }, locale: 'tr-TR', reducedMotion: motion ? 'no-preference' : 'reduce'
  });
  page.setDefaultTimeout(10000);
  const errors = [], external = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => {
    const address = new URL(route.request().url());
    if (/^https?:$/.test(address.protocol) && address.origin !== new URL(url).origin) {
      external.push(address.origin);
      return route.abort();
    }
    return route.continue();
  });
  t.after(async () => {
    await page.close();
    assert.deepEqual(errors, []);
    assert.deepEqual(external, []);
  });
  await page.goto(url);
  await page.evaluate(() => document.fonts.ready);
  return page;
}

const transcript = (partner, n) => ({
  name: '_chat.txt', mimeType: 'text/plain',
  buffer: Buffer.from(Array.from({ length: n }, (_, i) =>
    '[14.02.2026, 14:' + String(i).padStart(2, '0') + ':00] ' +
    (i % 2 === 0 ? 'Deniz' : partner) + ': Kahve içelim mi? ☕').join('\n'))
});

test('offline import opens the matching anonymous chat, retains masking on resume and clears data', async t => {
  const p = await open(t);
  await p.click('#start');
  await p.setInputFiles('#files', [transcript('Bora', 4), transcript('İpek', 8)]);
  await p.waitForFunction(() => document.querySelector('#filelist').children.length === 2);
  await p.selectOption('#sender', 'Deniz');
  await p.click('#analyze');
  await p.click('#details-btn');
  assert.match(await p.textContent('#report-body'), /İpek/);
  await p.click('.report-duo-btn');
  await p.waitForSelector('#duo-back:visible');
  assert.match(await p.textContent('#mode'), /İpek/);
  await p.click('#duo-back');
  await p.click('#next');
  await p.click('#mask');
  await p.keyboard.press('Escape');
  await p.click('#resume-card');
  assert.equal(await p.getAttribute('#mask', 'aria-pressed'), 'true');
  assert.doesNotMatch(await p.textContent('#live'), /Deniz|İpek|Bora/);
  await p.click('#details-btn');
  assert.doesNotMatch(await p.textContent('#report-body'), /Deniz|İpek|Bora|kahve/i);
  await p.keyboard.press('Escape');
  await p.click('#other');
  await p.click('#clear');
  assert.equal(await p.isVisible('#resume-card'), false);
  assert.equal(await p.textContent('#resume-meta'), '');
  assert.equal(await p.locator('#filelist .item').count(), 0);
});

test('closing while a swipe settles cannot change a newly opened story', async t => {
  const p = await open(t, offlineURL, { motion: true });
  await p.click('#demo');
  await p.click('#pause-btn');
  const card = await p.locator('#live').boundingBox();
  const x = card.x + card.width * 0.85, y = card.y + card.height * 0.45;
  await p.mouse.move(x, y);
  await p.mouse.down();
  await p.mouse.move(x - card.width * 0.65, y, { steps: 6 });
  assert.equal(await p.locator('.peek-layer').count(), 1);
  await p.mouse.up();
  await p.evaluate(() => {
    document.querySelector('#story').close();
    document.querySelector('#demo').click();
  });
  await p.waitForTimeout(420);
  assert.match(await p.getAttribute('#live', 'aria-label'), /^1 \//);
  assert.equal(await p.locator('.peek-layer').count(), 0);
  await p.click('#next');
  assert.match(await p.getAttribute('#live', 'aria-label'), /^2 \//);
});

test('offline poster is a real 1080×1920 PNG and the story fits small screens', async t => {
  const p = await open(t, offlineURL, { width: 360, height: 740 });
  await p.click('#demo');
  await p.locator('#timeline button').last().click();
  const box = await p.locator('#download').boundingBox();
  assert.ok(box.y >= 0 && box.y + box.height <= 740);
  const [download] = await Promise.all([p.waitForEvent('download'), p.click('#download')]);
  const stream = await download.createReadStream();
  const parts = [];
  for await (const part of stream) parts.push(part);
  const png = Buffer.concat(parts);
  assert.equal(png.toString('hex', 0, 8), '89504e470d0a1a0a');
  assert.equal(png.readUInt32BE(16), 1080);
  assert.equal(png.readUInt32BE(20), 1920);
});

test('bridge filters, VCF aliases, selections across filters and import of 72 distinct chats', async t => {
  const { createBridgeServer } = await import('../bridge/server.mjs');
  const server = createBridgeServer({ port: 0 });
  const { session } = server;
  session.status = 'connected';
  session.meName = 'Deniz';
  session.syncState = 'complete';
  session.syncDone = true;
  const year = new Date().getFullYear();
  for (let i = 0; i < 72; i++) {
    const group = i % 3 === 0;
    const jid = '90000000' + String(i).padStart(4, '0') + (group ? '@g.us' : '@s.whatsapp.net');
    if (group) session.ensureChat(jid, 'Grup ' + i);
    else if (i !== 1) session.upsertContact(jid, { name: 'Kişi ' + i });
    session.ingestBaileysMessage({
      key: { remoteJid: jid, fromMe: true, id: 'item-' + i },
      messageTimestamp: new Date(year, 0, 1, 12).getTime() / 1000,
      message: { conversation: 'Merhaba dünya' }
    });
  }
  const { url } = await server.listen();
  t.after(() => server.close());
  const p = await open(t, url);
  await p.click('#wa-hero-btn');
  await p.waitForSelector('.wa-chat-row');
  await p.setInputFiles('#wa-vcf', {
    name: 'contacts.vcf', mimeType: 'text/vcard',
    buffer: Buffer.from('BEGIN:VCARD\r\nVERSION:3.0\r\nFN:İpek\r\nTEL:+900000000001\r\nEND:VCARD')
  });
  await p.fill('#wa-search', 'ipek');
  await p.waitForFunction(() => document.querySelector('#wa-results').textContent.includes('1 sonuç'));
  await p.click('#wa-select-all');
  await p.fill('#wa-search', '');
  await p.click('#wa-filter-group');
  await p.click('#wa-select-all');
  assert.match(await p.textContent('#wa-pick-summary'), /25 seçili/);
  await p.click('#wa-filter-all');
  await p.click('#wa-select-all');
  assert.match(await p.textContent('#wa-pick-summary'), /72 seçili/);
  await p.click('#wa-import-btn');
  await p.waitForFunction(() => document.querySelector('#filelist').children.length === 72);
  assert.equal(await p.inputValue('#sender'), 'Deniz');
  assert.match(await p.textContent('#coverage'), /72 sohbet · 72 mesaj/);
  assert.match(await p.textContent('#filelist'), /İpek/);
});

test('linked sticker card decodes a real WebP backup beyond four unavailable items, including after masking', async t => {
  const { createBridgeServer } = await import('../bridge/server.mjs');
  const server = createBridgeServer({ port: 0 });
  const { session } = server;
  session.status = 'connected';
  session.meName = 'Deniz';
  session.syncState = 'complete';
  session.syncDone = true;
  const jid = '90000001@s.whatsapp.net';
  const year = new Date().getFullYear();
  const { url } = await server.listen();
  t.after(() => server.close());
  const p = await open(t, url);
  const webp = Buffer.from(await p.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 80;
    canvas.height = 60;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#caff44';
    ctx.fillRect(0, 0, 80, 60);
    return canvas.toDataURL('image/webp').split(',')[1];
  }), 'base64');
  for (let i = 0; i < 5; i++) {
    const thumb = i === 4 ? webp : (i === 0 ? Buffer.from('RIFFoopsWEBP') : null);
    for (let count = 0; count < 5 - i; count++) {
      session.ingestBaileysMessage({
        key: { remoteJid: jid, fromMe: true, id: 'sticker-' + i + '-' + count },
        messageTimestamp: new Date(year, 0, 1, 12).getTime() / 1000 + i,
        message: { stickerMessage: { fileSha256: Buffer.alloc(32, i + 1), pngThumbnail: thumb } }
      });
    }
  }
  await p.reload(); // The session fixture was populated after creating the WebP.
  await p.click('#wa-hero-btn');
  await p.waitForSelector('.wa-chat-row');
  await p.click('#wa-select-all');
  await p.click('#wa-import-btn');
  await p.waitForSelector('#filelist small');
  await p.click('#analyze');
  await p.click('#timeline button[title="Medya ve GIF’ler"]');
  const decoded = () => p.waitForFunction(() => document.querySelector('#live .reaction-thumb')?.naturalWidth === 80);
  await decoded();
  assert.equal(await p.textContent('#live .media-card .title'), 'Öne çıkan çıkartma');
  assert.match(await p.textContent('#live .media-card .sub'), /^1 kez/);
  assert.equal(await p.locator('#live .reaction-label').isVisible(), false);
  await p.click('#mask');
  assert.equal(await p.locator('#live .reaction-stage img').count(), 0);
  await p.click('#mask');
  await decoded();
});

test('offline archive search: Turkish folding, whole words, phrases, prefixes, filters and pagination', async t => {
  const p = await open(t);
  await p.click('#start');
  const ece = [
    '[01.05.2026, 10:00:00] Deniz: İyi geceler kahve içelim mi',
    '[01.05.2026, 10:01:00] Ece: iyi geceler, yarın görüşürüz',
    '[02.05.2026, 09:30:00] Deniz: Kahveler hazır, CAFÉ açık mı?',
    '[03.05.2026, 21:00:00] Ece: release notları hazır, lease bitti',
    '[04.05.2026, 22:15:00] Deniz: yarın kahve içelim mi?'
  ].join('\n');
  const group = [
    '[01.05.2026, 10:05:00] Mert: iyi geceler arkadaşlar',
    '[02.05.2026, 12:00:00] Selin: kahve içelim mi?',
    '[05.05.2026, 08:00:00] Mert: günaydın'
  ].join('\n');
  const bulk = Array.from({ length: 45 }, (_, i) => `[05.05.2026, 10:${String(i).padStart(2, '0')}:00] Can: Toplantı notu ${i}`).join('\n');
  await p.setInputFiles('#files', [
    { name: 'Ece.txt', mimeType: 'text/plain', buffer: Buffer.from(ece) },
    { name: 'Grup.txt', mimeType: 'text/plain', buffer: Buffer.from(group) },
    { name: 'Ekip.txt', mimeType: 'text/plain', buffer: Buffer.from(bulk) }
  ]);
  await p.waitForFunction(() => document.querySelector('#filelist').children.length === 3);
  await p.click('#setup-search');
  await p.waitForSelector('#archive[open] #archive-results .archive-empty');
  await p.waitForFunction(() => !document.querySelector('#archive').dataset.loading && document.querySelector('#archive').dataset.state !== 'loading' && document.querySelectorAll('#archive-sender option').length === 6);
  assert.equal(await p.isVisible('#archive-scope'), false);
  assert.match(await p.textContent('#archive-lead'), /yüklenen sohbetlerde/);
  assert.deepEqual(await p.locator('#archive-sender option').allTextContents(), ['Herkes', 'Can', 'Deniz', 'Ece', 'Mert', 'Selin']);
  const waitHits = (n, needle) => p.waitForFunction(([count, text]) => {
    const hits = [...document.querySelectorAll('#archive-results .archive-hit')];
    return hits.length === count && (!text || hits.some(hit => hit.innerText.includes(text)));
  }, [n, needle]);
  await p.fill('#archive-query', '"iyi geceler"');
  await waitHits(3, 'arkadaşlar');
  const phraseRows = await p.locator('#archive-results .archive-hit').evaluateAll(nodes => nodes.map(node => ({
    meta: node.querySelector('.hit-meta').innerText.replace(/\s+/g, ' '),
    marks: [...node.querySelectorAll('mark')].map(mark => mark.textContent)
  })));
  assert.deepEqual(phraseRows.map(row => row.meta), [
    'Grup Mert 1 May 2026 · 10:05',
    'Ece Ece 1 May 2026 · 10:01',
    'Ece Deniz 1 May 2026 · 10:00'
  ]);
  assert.deepEqual(phraseRows[0].marks, ['iyi', 'geceler']);
  await p.fill('#archive-query', 'kahve*');
  await waitHits(4, 'Kahveler');
  await p.selectOption('#archive-sender', 'Deniz');
  await waitHits(3, 'Kahveler');
  await p.selectOption('#archive-sender', '');
  await waitHits(4, 'Kahveler');
  await p.fill('#archive-from', '2026-05-02');
  await p.fill('#archive-to', '2026-05-02');
  await waitHits(2, 'Selin');
  assert.equal(await p.isVisible('#archive-clear'), true);
  await p.click('#archive-clear');
  await waitHits(4, 'Kahveler');
  assert.equal(await p.inputValue('#archive-from'), '');
  assert.equal(await p.inputValue('#archive-to'), '');
  await p.fill('#archive-query', 'lease');
  await waitHits(1, 'lease bitti');
  assert.deepEqual(await p.locator('#archive-results mark').allTextContents(), ['lease']);
  await p.fill('#archive-query', 'CAFE');
  await waitHits(1, 'CAFÉ');
  await p.fill('#archive-query', 'tamam');
  await waitHits(0, null);
  await p.waitForFunction(() => document.querySelector('#archive-count').textContent.includes('Sonuç bulunamadı'));
  assert.match(await p.textContent('#archive-results'), /Sonuç bulunamadı/);
  await p.locator('.archive-example').first().click();
  await waitHits(3, 'arkadaşlar');
  assert.equal(await p.inputValue('#archive-query'), '"iyi geceler"');
  await p.fill('#archive-query', 'kahve');
  await p.press('#archive-query', 'Enter');
  await waitHits(3, 'Selin');
  await p.fill('#archive-query', 'toplanti');
  await waitHits(40, 'Toplantı notu 44');
  assert.match(await p.textContent('#archive-count'), /45 sonuç · en yeni önce/);
  assert.equal(await p.locator('#archive-results .archive-hit').first().locator('.hit-text').innerText(), 'Toplantı notu 44');
  assert.equal(await p.isVisible('#archive-more'), true);
  await p.click('#archive-more');
  await p.waitForFunction(() => document.querySelectorAll('#archive-results .archive-hit').length === 45);
  assert.equal(await p.isVisible('#archive-more'), false);
  await p.keyboard.press('Escape');
  await p.waitForFunction(() => !document.querySelector('#archive').open);
});

test('live bridge archive search works from the connected picker with filters', async t => {
  const { createBridgeServer } = await import('../bridge/server.mjs');
  const server = createBridgeServer({ port: 0 });
  const { session } = server;
  session.status = 'connected';
  session.meName = 'Deniz';
  session.syncState = 'complete';
  session.syncDone = true;
  const ece = '905551112233@s.whatsapp.net';
  const group = '120363000000000009@g.us';
  const mert = '905553334455@s.whatsapp.net';
  session.upsertContact(ece, { name: 'Ece' });
  session.ensureChat(group, 'Goygoy Ekibi');
  session.upsertContact(mert, { name: 'Mert' });
  const at = (d, hh, mm) => Math.floor(new Date(2026, 4, d, hh, mm, 0).getTime() / 1000);
  const send = (jid, id, ts, fromMe, text, participant) => session.ingestBaileysMessage({
    key: { remoteJid: jid, id, fromMe, participant }, messageTimestamp: ts, message: { conversation: text }
  });
  send(ece, 'l1', at(1, 10, 0), false, 'İyi geceler kahve içelim mi');
  send(ece, 'l2', at(1, 10, 1), true, 'iyi geceler, yarın görüşürüz');
  send(group, 'l3', at(4, 22, 15), false, 'yarın kahve içelim mi?', mert);
  send(group, 'l4', at(4, 22, 16), false, 'iyi geceler ekip', mert);
  const { url } = await server.listen();
  t.after(() => server.close());
  const p = await open(t, url);
  await p.click('#wa-hero-btn');
  await p.waitForSelector('.wa-chat-row');
  await p.click('#wa-archive-btn');
  await p.waitForSelector('#archive[open]');
  assert.match(await p.textContent('#archive-lead'), /bağlı WhatsApp arşivinde/);
  assert.equal(await p.isVisible('#archive-scope'), false);
  const waitHits = (n, needle) => p.waitForFunction(([count, text]) => {
    const hits = [...document.querySelectorAll('#archive-results .archive-hit')];
    return hits.length === count && (!text || hits.some(hit => hit.innerText.includes(text))) &&
      !document.querySelector('#archive-count').textContent.includes('Aranıyor');
  }, [n, needle]);
  await p.fill('#archive-query', '"iyi geceler"');
  await waitHits(3, 'ekip');
  const rows = await p.locator('#archive-results .archive-hit').evaluateAll(nodes => nodes.map(node => node.querySelector('.hit-meta').innerText.replace(/\s+/g, ' ')));
  assert.deepEqual(rows, [
    'Goygoy Ekibi Mert 4 May 2026 · 22:16',
    'Ece Deniz 1 May 2026 · 10:01',
    'Ece Ece 1 May 2026 · 10:00'
  ]);
  assert.deepEqual(await p.locator('#archive-sender option').allTextContents(), ['Herkes', 'Mert', 'Deniz', 'Ece']);
  await p.selectOption('#archive-sender', 'Ece');
  await waitHits(1, 'İyi geceler kahve');
  await p.selectOption('#archive-sender', '');
  await p.fill('#archive-query', 'kahve*');
  await waitHits(2, 'yarın kahve');
  await p.fill('#archive-from', '2026-05-04');
  await waitHits(1, 'yarın kahve');
  assert.equal(await p.locator('#archive-results .hit-chat').innerText(), 'Goygoy Ekibi');
  await p.keyboard.press('Escape');
});

test('switching archives restores file senders and disconnect removes live results', async t => {
  const { createBridgeServer } = await import('../bridge/server.mjs');
  const server = createBridgeServer({ port: 0 });
  const { session } = server;
  session.status = 'connected';
  session.meName = 'Deniz';
  session.syncState = 'complete';
  session.syncDone = true;
  session.ingestBaileysMessage({
    key: { remoteJid: '905551112233@s.whatsapp.net', id: 'connected', fromMe: true },
    messageTimestamp: Math.floor(new Date(2026, 4, 2, 10).getTime() / 1000),
    message: { conversation: 'kahve canlı' }
  });
  const { url } = await server.listen();
  t.after(() => server.close());
  const p = await open(t, url);
  await p.click('#wa-hero-btn');
  await p.waitForSelector('.wa-chat-row');
  await p.click('#tab-files');
  await p.setInputFiles('#files', {
    name: 'Ece.txt', mimeType: 'text/plain', buffer: Buffer.from('[01.05.2026, 10:00:00] Ece: kahve dosya')
  });
  await p.waitForFunction(() => document.querySelector('#filelist').children.length === 1);
  await p.click('#setup-search');
  await p.fill('#archive-query', 'kahve');
  const hit = text => p.waitForFunction(value =>
    document.querySelector('#archive-results .hit-text')?.innerText.includes(value), text);
  await hit('dosya');
  await p.click('#archive-scope-live');
  await hit('canlı');
  await p.click('#archive-scope-files');
  await hit('dosya');
  const names = () => p.locator('#archive-sender option').allTextContents();
  assert.deepEqual(await names(), ['Herkes', 'Ece']);
  await p.click('#archive-scope-live');
  await hit('canlı');
  session.status = 'idle';
  session.emit('update', session.getSnapshot());
  await p.waitForSelector('#archive-scope', { state: 'hidden' });
  await p.waitForFunction(() => document.querySelectorAll('#archive-sender option').length === 2);
  assert.deepEqual(await names(), ['Herkes', 'Ece']);
  assert.equal(await p.inputValue('#archive-query'), '');
  assert.doesNotMatch(await p.textContent('#archive-results'), /canlı|Deniz/);
});

test('new word and award cards render, export PNG and never leak masked content', async t => {
  const p = await open(t);
  await p.click('#demo');
  await p.waitForSelector('#live .card');
  const titles = await p.locator('#timeline button').evaluateAll(nodes => nodes.map(node => node.title));
  for (const label of ['En sık kullanılan ifadeler', 'Kelime bulutu', 'İmza kelimelerin', 'Ödül dolabın']) {
    assert.ok(titles.includes(label), label);
  }
  await p.locator('#timeline button[title="Ödül dolabın"]').click();
  assert.match(await p.locator('#live .card').innerText(), /Çift Mesaj CEO’su/);
  assert.match(await p.locator('#live .card').innerText(), /Sohbet Katili/);
  await p.locator('#timeline button[title="Kelime bulutu"]').click();
  assert.match(await p.locator('#live .card').innerText(), /tamam/);
  const [download] = await Promise.all([p.waitForEvent('download'), p.click('#shot-card')]);
  const stream = await download.createReadStream();
  const parts = [];
  for await (const part of stream) parts.push(part);
  const png = Buffer.concat(parts);
  assert.equal(png.toString('hex', 0, 8), '89504e470d0a1a0a');
  assert.equal(png.readUInt32BE(16), 1080);
  assert.equal(png.readUInt32BE(20), 1920);
  // Details report includes the word cloud, phrase tables and signature words.
  await p.click('#details-btn');
  await p.waitForSelector('#report[open] .report-words');
  const reportText = await p.textContent('#report-body');
  assert.match(reportText, /Kelime bulutu/);
  assert.match(reportText, /Sık kullanılan ifadeler/);
  assert.match(reportText, /İkili ifadeler/);
  assert.match(reportText, /İmza kelimelerin/);
  assert.match(reportText, /Unvanlar/);
  assert.match(await p.textContent('#report-body .report-words'), /tamam/);
  // Masked story cards hide words and unique signature counts.
  await p.keyboard.press('Escape');
  await p.locator('#timeline button[title="Kelime bulutu"]').click();
  await p.click('#mask');
  await p.locator('#timeline button[title="Kelime bulutu"]').click();
  const maskedCloud = await p.locator('#live .card').innerText();
  assert.doesNotMatch(maskedCloud, /tamam|hadi|aynen/);
  assert.match(maskedCloud, /••••/);
  await p.locator('#timeline button[title="En sık kullanılan ifadeler"]').click();
  assert.doesNotMatch(await p.locator('#live .card').innerText(), /tamam|zaman|geceler/);
  await p.locator('#timeline button[title="İmza kelimelerin"]').click();
  assert.doesNotMatch(await p.locator('#live .card').innerText(), /hallederiz|aynen|buluşalım|kahve|tamamdır/);
  assert.match(await p.locator('#live .card').innerText(), /••••/);
  await p.click('#mask');
  await p.click('#details-btn');
  await p.click('#report-search');
  await p.waitForSelector('#archive[open]');
  assert.match(await p.textContent('#archive-results'), /Henüz aranacak sohbet yok/);
  await p.keyboard.press('Escape');
});

test('short screens keep archive and story poster actions reachable with keyboard focus intact', async t => {
  const p = await open(t, offlineURL, { width: 320, height: 568 });
  await p.click('#start');
  const bulk = Array.from({ length: 45 }, (_, i) => `[05.05.2026, 10:${String(i).padStart(2, '0')}:00] Can: Toplantı notu ${i}`).join('\n');
  await p.setInputFiles('#files', { name: 'Ekip.txt', mimeType: 'text/plain', buffer: Buffer.from(bulk) });
  await p.waitForFunction(() => document.querySelector('#filelist').children.length === 1);
  await p.click('#setup-search');
  await p.waitForFunction(() => document.querySelectorAll('#archive-sender option').length >= 2 && document.getElementById('archive').dataset.state !== 'loading');
  await p.fill('#archive-query', 'toplantı');
  await p.waitForFunction(() => document.querySelectorAll('#archive-results .archive-hit').length === 40 && !document.getElementById('archive-more').hidden);
  const archiveLayout = await p.evaluate(() => {
    const dialog = document.getElementById('archive').getBoundingClientRect();
    const results = document.getElementById('archive-results').getBoundingClientRect();
    const more = document.getElementById('archive-more').getBoundingClientRect();
    const cross = document.querySelector('#archive .cross').getBoundingClientRect();
    const query = document.getElementById('archive-query').getBoundingClientRect();
    const heading = document.querySelector('#archive h2').getBoundingClientRect();
    const hit = document.elementFromPoint(more.left + more.width / 2, more.top + more.height / 2);
    return {
      resultsH: results.height,
      moreInView: more.top >= 0 && more.bottom <= innerHeight,
      moreHit: hit?.id || hit?.tagName,
      fontSize: getComputedStyle(document.getElementById('archive-from')).fontSize,
      crossQueryGap: query.top - cross.bottom,
      headingCrossGap: cross.left - heading.right,
      dialogBottom: dialog.bottom
    };
  });
  assert.ok(archiveLayout.resultsH >= 100, JSON.stringify(archiveLayout));
  assert.ok(archiveLayout.crossQueryGap >= 0, JSON.stringify(archiveLayout));
  assert.ok(archiveLayout.headingCrossGap >= 0, JSON.stringify(archiveLayout));
  assert.equal(archiveLayout.moreInView, true);
  assert.equal(archiveLayout.moreHit, 'archive-more');
  assert.equal(archiveLayout.fontSize, '16px');
  await p.click('#archive-more');
  await p.waitForFunction(() => document.querySelectorAll('#archive-results .archive-hit').length === 45);
  await p.keyboard.press('Escape');
  await p.waitForFunction(() => !document.getElementById('archive').open);
  // Archive opened from setup layers over it and returns focus to its trigger.
  assert.equal(await p.evaluate(() => document.getElementById('imports').open), true);
  assert.equal(await p.evaluate(() => document.activeElement?.id), 'setup-search');
  await p.keyboard.press('Escape');
  await p.waitForFunction(() => !document.getElementById('imports').open);
  await p.click('#demo');
  await p.waitForSelector('#live .card');
  const timeline = await p.locator('#timeline button').evaluateAll(nodes => nodes.map(n => ({ tab: n.tabIndex })));
  assert.equal(timeline.length, 23);
  assert.equal(timeline.filter(x => x.tab === 0).length, 1);
  await p.locator('#timeline button').nth(21).click();
  await p.focus('#next');
  await p.keyboard.press('Enter');
  await p.waitForFunction(() => !document.getElementById('save').hidden);
  const finalState = await p.evaluate(() => {
    const inside = id => { const r = document.getElementById(id).getBoundingClientRect(); return r.top >= -1 && r.bottom <= innerHeight + 1 && r.left >= -1 && r.right <= innerWidth + 1; };
    return { active: document.activeElement.id, inDialog: document.getElementById('story').contains(document.activeElement), download: inside('download'), details: inside('details-final'), other: inside('other') };
  });
  assert.deepEqual(finalState, { active: 'download', inDialog: true, download: true, details: true, other: true });
  await p.keyboard.press('ArrowLeft');
  await p.waitForFunction(() => document.getElementById('save').hidden);
  assert.equal(await p.evaluate(() => document.activeElement?.id), 'pause-btn');
  assert.equal(await p.evaluate(() => [...document.querySelectorAll('#timeline button')].findIndex(b => b.getAttribute('aria-current') === 'true')), 21);
  await p.focus('#timeline button[tabindex="0"]');
  await p.keyboard.press('ArrowRight');
  await p.waitForTimeout(120);
  assert.equal(await p.evaluate(() => [...document.querySelectorAll('#timeline button')].findIndex(b => b.getAttribute('aria-current') === 'true')), 22);
  assert.equal(await p.evaluate(() => document.activeElement === document.querySelector('#timeline button[tabindex="0"]')), true);
});

test('keyboard focus pauses story autoplay and report chart is a single roving tab stop', async t => {
  const p = await open(t, offlineURL, { motion: true });
  await p.click('#demo');
  await p.waitForSelector('#live .card');
  await p.waitForTimeout(350);
  assert.equal(await p.getAttribute('#pause-btn', 'aria-label'), 'Duraklat');
  await p.keyboard.press('Tab');
  await p.waitForTimeout(250);
  assert.equal(await p.getAttribute('#pause-btn', 'aria-label'), 'Devam et');
  // Resuming with the mouse works and tabbing again pauses.
  await p.click('#pause-btn');
  await p.waitForTimeout(150);
  assert.equal(await p.getAttribute('#pause-btn', 'aria-label'), 'Duraklat');
  await p.keyboard.press('Tab');
  await p.waitForTimeout(250);
  assert.equal(await p.getAttribute('#pause-btn', 'aria-label'), 'Devam et');
  await p.locator('#timeline button[title="Haftanın ritmi"]').click();
  const table = p.locator('#live .card table.sr-only');
  assert.equal(await table.count(), 1);
  assert.match(await table.locator('caption').innerText(), /Gün ve zaman dilimine göre mesaj sayıları/);
  assert.equal(await table.locator('tbody tr').count(), 4);
  assert.equal(await table.locator('tbody td').count(), 28);
  await p.locator('#timeline button[title="Ödül dolabın"]').click();
  await p.click('#details-btn');
  await p.waitForSelector('#report[open]');
  assert.equal(await p.locator('#report-chart button[tabindex="0"]').count(), 1);
  await p.focus('#report-chart button[tabindex="0"]');
  await p.keyboard.press('Home');
  assert.equal(await p.evaluate(() => document.activeElement === document.querySelector('#report-chart button')), true);
  assert.equal(await p.locator('#report-chart button').first().getAttribute('aria-pressed'), 'true');
  await p.keyboard.press('ArrowRight');
  assert.equal(await p.evaluate(() => document.activeElement === document.querySelectorAll('#report-chart button')[1]), true);
  assert.equal(await p.locator('#report-chart button').nth(1).getAttribute('aria-pressed'), 'true');
  // Tapping anywhere on the chart selects the nearest bar (coarse-pointer path).
  await p.evaluate(() => {
    const chart = document.getElementById('report-chart');
    const r = chart.getBoundingClientRect();
    chart.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: r.left + r.width * (23.5 / 24), clientY: r.top + 10 }));
  });
  assert.equal(await p.locator('#report-chart button').last().getAttribute('aria-pressed'), 'true');
});

test('import problems are listed and clear or remove actions can be undone', async t => {
  const p = await open(t);
  await p.click('#start');
  const transcript = '[01.05.2026, 10:00:00] Ece: kahve içelim mi\n[02.05.2026, 10:00:00] Deniz: kahve hazır';
  await p.setInputFiles('#files', [
    { name: 'Ece.txt', mimeType: 'text/plain', buffer: Buffer.from(transcript) },
    { name: 'Ece-kopya.txt', mimeType: 'text/plain', buffer: Buffer.from(transcript) }
  ]);
  await p.waitForFunction(() => document.querySelector('#filelist').children.length === 1);
  assert.equal(await p.isVisible('#problems'), true);
  assert.match(await p.textContent('#problems'), /zaten ekli/);
  await p.click('.problems-close');
  assert.equal(await p.isVisible('#problems'), false);
  await p.click('#filelist .item button');
  assert.equal(await p.locator('#filelist .item').count(), 0);
  assert.equal(await p.isVisible('#toast'), true);
  assert.match(await p.textContent('#toast'), /kaldırıldı/);
  await p.click('#toast-action');
  await p.waitForFunction(() => document.querySelectorAll('#filelist .item').length === 1);
  assert.match(await p.textContent('#coverage'), /2 mesaj/);
  await p.click('#clear');
  assert.equal(await p.isVisible('#setup'), false);
  await p.click('#toast-action');
  await p.waitForFunction(() => !document.getElementById('setup').hidden && document.querySelectorAll('#filelist .item').length === 1);
  assert.match(await p.textContent('#coverage'), /2 mesaj/);
});

test('archive layers over report without closing story and restores focus to its trigger', async t => {
  const p = await open(t);
  await p.click('#demo');
  await p.waitForSelector('#live .card');
  await p.click('#details-btn');
  await p.waitForSelector('#report[open]');
  await p.click('#report-search');
  await p.waitForSelector('#archive[open]');
  assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('dialog[open]')].map(d => d.id)), ['story', 'report', 'archive']);
  await p.keyboard.press('Escape');
  await p.waitForFunction(() => !document.getElementById('archive').open);
  assert.equal(await p.evaluate(() => document.getElementById('story').open && document.getElementById('report').open), true);
  assert.equal(await p.evaluate(() => document.activeElement?.id), 'report-search');
});

test('Android header and small-phone story layout respect safe areas', async t => {
  const p = await open(t);
  await p.addStyleTag({ path: join(__dirname, '..', 'android', 'app', 'src', 'main', 'assets', 'android.css') });
  await p.setViewportSize({ width: 320, height: 568 });
  await p.evaluate(() => {
    for (const [k, v] of [['--sat', '24px'], ['--sab', '16px'], ['--sal', '0px'], ['--sar', '0px']]) document.documentElement.style.setProperty(k, v);
  });
  const header = await p.evaluate(() => {
    const logo = document.querySelector('#home .logo').getBoundingClientRect();
    const nav = document.querySelector('#home nav').getBoundingClientRect();
    return { gap: nav.left - logo.right, navH: Math.round(nav.height), overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth };
  });
  assert.ok(header.gap > 4, JSON.stringify(header));
  assert.ok(header.navH <= 48);
  assert.equal(header.overflowX, 0);
  await p.click('#demo');
  await p.waitForSelector('#live .card');
  await p.locator('#timeline button').last().click();
  await p.waitForFunction(() => !document.getElementById('save').hidden);
  const inside = ids => p.evaluate(list => {
    const out = {};
    for (const id of list) { const r = document.getElementById(id).getBoundingClientRect(); out[id] = r.top >= -1 && r.bottom <= innerHeight + 1 && r.left >= -1 && r.right <= innerWidth + 1; }
    return out;
  }, ids);
  assert.deepEqual(await inside(['download', 'theme-bar', 'details-final', 'other']), { download: true, 'theme-bar': true, 'details-final': true, other: true });
  await p.click('#back-final');
  await p.waitForTimeout(120);
  await p.click('#details-btn');
  await p.waitForSelector('#report[open]');
  await p.locator('.report-duo-btn', { hasText: 'Goygoy Ekibi' }).click();
  await p.waitForSelector('#duo-back:visible');
  assert.deepEqual(await inside(['duo-back', 'other', 'next']), { 'duo-back': true, other: true, next: true });
  await p.locator('#timeline button').last().click();
  await p.waitForFunction(() => !document.getElementById('save').hidden);
  assert.deepEqual(await inside(['download', 'theme-bar', 'duo-back', 'other']), { download: true, 'theme-bar': true, 'duo-back': true, other: true });
});

test('bridge disconnect and replacing file chats ask for confirmation first', async t => {
  const { createBridgeServer } = await import('../bridge/server.mjs');
  const server = createBridgeServer({ port: 0 });
  const { session } = server;
  session.status = 'connected';
  session.meName = 'Deniz';
  session.syncState = 'complete';
  session.syncDone = true;
  session.ingestBaileysMessage({
    key: { remoteJid: '905551112233@s.whatsapp.net', id: 'confirm-1', fromMe: true },
    messageTimestamp: Math.floor(new Date(2026, 4, 2, 10).getTime() / 1000),
    message: { conversation: 'kahve canlı' }
  });
  const { url } = await server.listen();
  t.after(() => server.close());
  const p = await open(t, url);
  await p.click('#wa-hero-btn');
  await p.waitForSelector('.wa-chat-row');
  await p.click('#tab-files');
  await p.setInputFiles('#files', { name: 'Ece.txt', mimeType: 'text/plain', buffer: Buffer.from('[01.05.2026, 10:00:00] Ece: kahve dosya') });
  await p.waitForFunction(() => document.querySelector('#filelist').children.length === 1);
  await p.click('#tab-wa');
  await p.click('#wa-select-all');
  await p.click('#wa-import-btn');
  await p.waitForSelector('#confirm[open]');
  assert.match(await p.textContent('#confirm-title'), /Sohbetleri değiştir/);
  await p.click('#confirm [data-close]');
  await p.waitForFunction(() => !document.getElementById('confirm').open);
  assert.equal(await p.locator('#filelist .item').count(), 1);
  await p.click('#wa-disconnect');
  await p.waitForSelector('#confirm[open]');
  assert.match(await p.textContent('#confirm-title'), /Bağlantıyı kes/);
  await p.click('#confirm [data-close]');
  await p.waitForFunction(() => !document.getElementById('confirm').open);
  await p.waitForTimeout(150);
  assert.equal(session.status, 'connected');
  await p.click('#wa-disconnect');
  await p.waitForSelector('#confirm[open]');
  await p.click('#confirm-ok');
  await p.waitForFunction(() => !document.getElementById('confirm').open);
  await p.waitForTimeout(450);
  assert.equal(session.status, 'idle');
});
