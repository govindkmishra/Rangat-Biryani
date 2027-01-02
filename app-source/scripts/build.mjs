// node scripts/build.mjs [--native] [--demo]
import esbuild from 'esbuild';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { pages, waPages } from './pages.mjs';
const kitchenApp = process.argv.includes('--kitchen');
const native = process.argv.includes('--native') || kitchenApp, demo = process.argv.includes('--demo'), wa = process.argv.includes('--wa');
const out = native ? 'dist/native' : demo ? 'dist/demo' : wa ? 'dist/wa' : 'dist/web';
if (existsSync('.env')) process.loadEnvFile('.env');
const apiBase = native ? (process.env.API_BASE || '').replace(/\/$/, '') : '';
if (apiBase && !/^https:\/\/[\w.-]+(:\d+)?$/.test(apiBase)) throw new Error('API_BASE must look like https://app.example.com');
rmSync(out, { recursive: true, force: true }); mkdirSync(out + '/fonts', { recursive: true });
cpSync('web/public', out, { recursive: true });
const F = [['montserrat', 'Montserrat', [400, 500, 600, 700], ['latin', 'latin-ext']], ['cinzel', 'Cinzel', [600, 700], ['latin']], ['instrument-serif', 'Instrument Serif', [400], ['latin']]];
const range = { latin: 'U+0000-00FF,U+0131,U+2000-206F,U+2122', 'latin-ext': 'U+0100-02BA,U+20A0-20C0' };
let fonts = '';
for (const [pkg, fam, ws, subs] of F) for (const w of ws) for (const s of subs) for (const st of fam === 'Instrument Serif' ? ['normal', 'italic'] : ['normal']) {
  const f = `${pkg}-${s}-${w}-${st}.woff2`; cpSync(`node_modules/@fontsource/${pkg}/files/${f}`, `${out}/fonts/${f}`);
  fonts += `@font-face{font-family:"${fam}";font-weight:${w};font-style:${st};font-display:swap;src:url(fonts/${f}) format("woff2");unicode-range:${range[s]}}\n`;
}
const css = (...f) => fonts + f.map((x) => readFileSync(x, 'utf8')).join('\n');
const mini = async (s) => (await esbuild.transform(s, { loader: 'css', minify: true })).code;
const js = (entry, name) => esbuild.build({ entryPoints: { [name]: entry }, bundle: true, minify: true, format: 'esm', target: ['chrome111', 'safari16'], outdir: out, jsx: 'automatic', jsxImportSource: 'preact', splitting: native, define: { __VERSION__: JSON.stringify(JSON.parse(readFileSync('package.json', 'utf8')).version), __WA__: String(wa), __NATIVE__: String(native), __API_BASE__: JSON.stringify(apiBase) }, legalComments: 'none', external: native ? [] : ['@capacitor/*'] });
const shell = (title, cssf, jsf, extra = '') => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>${title}</title><meta name="theme-color" content="#060504">${extra}<link rel="stylesheet" href="${cssf}"></head><body><div id="app"></div><script type="module" src="${jsf}"></script></body></html>`;
const page = 'html,body{margin:0;height:100%;background:#060504;overflow:hidden;overscroll-behavior:none}#app{height:100%}';
if (demo) {
  await js('web/demo/main.jsx', 'demo');
  writeFileSync(out + '/demo.css', await mini(css('web/src/base.css', 'web/src/app.css', 'web/admin/admin.css', 'web/demo/demo.css')));
  for (const f of ['sw.js', 'manifest.webmanifest', 'kitchen.webmanifest', 'pay.html', 'pay.js', 'badge.png', 'apple-touch-icon.png', 'icon-maskable.png', 'icon-512.png', 'icon-192.png']) rmSync(`${out}/${f}`, { force: true });
  writeFileSync(out + '/index.html', `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Rangat Biryani app preview</title><meta name="claude:search" content="Working preview of a biryani kitchen's food-ordering app, with the customer phone app and the kitchen order dashboard side by side. Order a dish, accept it, send it out and watch the tracker turn from pale to amber rice. Black and gold look. Also called a food delivery app demo or restaurant ordering system."><link rel="stylesheet" href="demo.css"></head><body><div id="root"></div><script type="module" src="demo.js"></script></body></html>`);
} else {
  await js(kitchenApp ? 'web/kitchen-app/main.jsx' : 'web/src/main.jsx', 'app');
  writeFileSync(out + '/app.css', page + await mini(kitchenApp ? css('web/src/base.css', 'web/admin/admin.css', 'web/kitchen-app/kitchen-app.css') : css('web/src/base.css', 'web/src/app.css')));
  const meta = '<meta name="description" content="Order chicken dum biryani straight from the Rangat Biryani kitchen in Uttam Nagar, Delhi."><link rel="manifest" href="/manifest.webmanifest"><link rel="icon" href="/icon-192.png"><link rel="apple-touch-icon" href="/apple-touch-icon.png"><meta property="og:title" content="Rangat Biryani"><meta property="og:description" content="The Color of Real Biryani. Order direct."><meta property="og:image" content="/icon-512.png">';
  writeFileSync(out + '/index.html', shell('Rangat Biryani', native || wa ? 'app.css' : '/app.css', native || wa ? 'app.js' : '/app.js', native ? '' : wa ? meta.replace(/(href|content)="\//g, '$1="') : meta));
  if (wa && !native) {
    for (const f of ['kitchen.webmanifest', 'pay.html', 'pay.js', 'badge.png']) rmSync(`${out}/${f}`, { force: true });
    cpSync('web/wa', out, { recursive: true });
    const m = JSON.parse(readFileSync('web/public/manifest.webmanifest', 'utf8'));
    writeFileSync(out + '/manifest.webmanifest', JSON.stringify({ ...m, id: './', start_url: './', scope: './', icons: m.icons.map((i) => ({ ...i, src: i.src.slice(1) })) }));
    for (const [n, html] of Object.entries(waPages)) writeFileSync(`${out}/${n}.html`, html);
  } else if (!native) {
    await js('web/admin/main.jsx', 'kitchen');
    writeFileSync(out + '/kitchen.css', page + await mini(css('web/src/base.css', 'web/admin/admin.css')));
    writeFileSync(out + '/kitchen.html', shell('Rangat kitchen', '/kitchen.css', '/kitchen.js', '<meta name="robots" content="noindex"><link rel="manifest" href="/kitchen.webmanifest"><link rel="icon" href="/icon-192.png"><link rel="apple-touch-icon" href="/apple-touch-icon.png">'));
    for (const [n, html] of Object.entries(pages)) writeFileSync(`${out}/${n}.html`, html);
  } else for (const f of ['sw.js', 'manifest.webmanifest', 'kitchen.webmanifest', 'pay.html', 'pay.js', 'badge.png', 'apple-touch-icon.png', 'icon-maskable.png', 'icon-512.png', 'icon-192.png']) rmSync(`${out}/${f}`, { force: true });
}
console.log('built', out, wa ? '(orders on WhatsApp)' : native ? (apiBase || '(preview mode: no API_BASE set)') : '');
