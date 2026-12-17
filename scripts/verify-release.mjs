#!/usr/bin/env node
// Zero-dependency release preflight: version parity, changelog/readme links,
// offline bundle invariants and optional SHA256SUMS.txt generation.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');
let failed = false;
const fail = message => { failed = true; console.error('verify-release: ' + message); };

const pkg = JSON.parse(read('package.json'));
const version = String(pkg.version || '');
if (!/^\d+\.\d+\.\d+$/.test(version)) fail(`package.json sürümü geçersiz: ${version}`);

const lock = JSON.parse(read('package-lock.json'));
if (lock.version !== version) fail(`package-lock.json sürümü (${lock.version}) package.json (${version}) ile uyuşmuyor.`);
if (lock.packages?.['']?.version !== version) fail('package-lock.json kök paket sürümü package.json ile uyuşmuyor.');

const gradle = read('android/app/build.gradle');
const versionName = gradle.match(/versionName\s+"([^"]+)"/)?.[1] || '';
const versionCode = gradle.match(/versionCode\s+(\d+)/)?.[1] || '';
if (versionName !== version) fail(`android versionName (${versionName || 'yok'}) package.json (${version}) ile uyuşmuyor.`);
if (!/^[1-9]\d*$/.test(versionCode)) fail(`android versionCode geçersiz: ${versionCode || 'yok'}`);

const changelog = read('CHANGELOG.md');
const top = changelog.match(/^## \[(\d+\.\d+\.\d+)\] — (\d{4}-\d{2}-\d{2})/m);
if (!top || top[1] !== version) fail(`CHANGELOG.md ilk sürüm kaydı (${top ? top[1] : 'yok'}) package.json (${version}) ile uyuşmuyor.`);
const releaseUrl = `https://github.com/emirhan-karaca/goygoy/releases/tag/v${version}`;
if (!changelog.includes(`[${version}]: ${releaseUrl}`)) fail(`CHANGELOG.md sürüm bağlantısı eksik: ${releaseUrl}`);

const readme = read('README.md');
if (!readme.includes(`**Yeni — v${version}:**`) || !readme.includes(releaseUrl)) {
  fail('README.md güncel sürüm duyurusu veya sürüm notları bağlantısı eksik.');
}

const bundlePath = path.join(root, process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : 'Goygoy.html');
if (!fs.existsSync(bundlePath)) {
  fail('Goygoy.html bulunamadı; önce npm run bundle çalıştır.');
} else {
  const html = fs.readFileSync(bundlePath, 'utf8');
  if (!html.includes("connect-src 'none'")) fail('Çevrimdışı pakette connect-src none eksik.');
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(match => match[1]);
  if (scripts.length !== 5) fail(`Çevrimdışı paket 5 script içermeli, ${scripts.length} bulundu.`);
  for (const code of scripts) {
    const hash = crypto.createHash('sha256').update(code).digest('base64');
    if (!html.includes(`'sha256-${hash}'`)) fail('Bir script için CSP sha256 özeti eksik.');
  }
  if (/(?:src|href)="(?:\.|https?:|art\/)/.test(html)) fail('Çevrimdışı paket harici kaynak içeriyor.');
}

const sumsIndex = process.argv.indexOf('--sums');
if (sumsIndex !== -1) {
  const dir = path.resolve(process.argv[sumsIndex + 1] || '');
  const names = ['Goygoy-Android-source.zip', 'Goygoy-Android.apk', 'Goygoy.html'];
  const lines = [];
  for (const name of names) {
    const file = path.join(dir, name);
    if (!fs.existsSync(file)) { fail(`SHA256SUMS için dosya eksik: ${file}`); continue; }
    lines.push(`${crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')}  ${name}`);
  }
  if (lines.length === names.length) fs.writeFileSync(path.join(dir, 'SHA256SUMS.txt'), lines.join('\n') + '\n');
}

if (!failed) console.log(`verify-release: v${version} (versionCode ${versionCode}) tutarlı, çevrimdışı paket doğrulandı.`);
if (failed) process.exit(1);
