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