// Draws the app icon, splash and store graphics from the brand crown and fonts.
import { chromium } from 'playwright-core'; import { readFileSync, mkdirSync } from 'node:fs'; import sharp from 'sharp';
const { d, v } = JSON.parse(readFileSync('store/crown.json')); const b64 = (f, t) => `data:${t};base64,${readFileSync(f).toString('base64')}`;
const face = (n, w, f, s = 'normal') => `@font-face{font-family:"${n}";font-weight:${w};font-style:${s};src:url(${b64(`node_modules/@fontsource/${f}`, 'font/woff2')})}`;
const fonts = face('Cinzel', 700, 'cinzel/files/cinzel-latin-700-normal.woff2') + face('Instrument Serif', 400, 'instrument-serif/files/instrument-serif-latin-400-normal.woff2') + face('Instrument Serif', 400, 'instrument-serif/files/instrument-serif-latin-400-italic.woff2', 'italic') + face('Montserrat', 600, 'montserrat/files/montserrat-latin-600-normal.woff2') + face('Montserrat', 600, 'montserrat/files/montserrat-latin-ext-600-normal.woff2');
const crown = (w, c = '#E8293A') => `<svg viewBox="${v}" width="${w}"><path fill="${c}" fill-rule="evenodd" d="${d}"/></svg>`;
const b = await chromium.launch({ executablePath: process.env.CHROME || '/opt/pw-browsers/chromium' + (process.env.PWX || ''), args: ['--no-sandbox'] }).catch(() => chromium.launch({ channel: 'chrome', args: ['--no-sandbox'] }));
async function shot(w, h, html, path, omit = false) { const p = await b.newPage({ viewport: { width: w, height: h } }); await p.setContent(`<style>${fonts}*{box-sizing:border-box;margin:0}body{width:${w}px;height:${h}px;overflow:hidden}</style>${html}`); await p.evaluate(() => document.fonts.ready); const r = await p.screenshot({ path, omitBackground: omit }); await p.close(); return r; }
const mark = (s, c1, c2) => `<div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center"><div style="line-height:0;margin-bottom:${s * -.035}px">${crown(s * .47, c1)}</div><div style="font:700 ${s * .56}px/0.86 Cinzel;color:${c2 || '#D4941A'};padding-left:${s * .02}px">R</div></div>`;
mkdirSync('store/android', { recursive: true });
await shot(1024, 1024, `<div style="position:relative;width:1024px;height:1024px;background:#060504">${mark(880)}</div>`, 'store/icon-1024.png');
await shot(1024, 1024, `<div style="position:relative;width:1024px;height:1024px;background:#060504">${mark(640)}</div>`, 'store/maskable-1024.png');
await shot(1024, 1024, `<div style="position:relative;width:1024px;height:1024px">${mark(600)}</div>`, 'store/android/foreground.png', true);
await shot(1024, 1024, `<div style="position:relative;width:1024px;height:1024px">${mark(600, '#fff', '#fff')}</div>`, 'store/android/mono.png', true);
await shot(96, 96, `<div style="position:relative;width:96px;height:96px;display:grid;place-items:center">${crown(84, '#fff')}</div>`, 'web/public/badge.png', true);
await sharp('store/icon-1024.png').resize(512).png().toFile('store/play-icon-512.png');
for (const [n, s] of [['icon-512', 512], ['icon-192', 192], ['apple-touch-icon', 180]]) await sharp('store/icon-1024.png').resize(s).png().toFile(`web/public/${n}.png`);
await sharp('store/maskable-1024.png').resize(512).png().toFile('web/public/icon-maskable.png');
await shot(1024, 500, `<div style="position:relative;width:1024px;height:500px;background:#060504"><img src="${b64('web/public/img/hero.webp', 'image/webp')}" style="position:absolute;right:-20px;top:-60px;width:620px"><div style="position:absolute;inset:0;background:linear-gradient(90deg,#060504 40%,rgba(6,5,4,0) 72%)"></div><div style="position:absolute;left:60px;top:64px"><img src="${b64('web/public/img/logo.webp', 'image/webp')}" width="210"><p style="font:400 74px/1 'Instrument Serif';color:#F6EEDF;margin-top:26px;width:460px">The color of <i style="color:#D4941A">real</i> biryani</p></div></div>`, 'store/feature-graphic-1024x500.png');
await b.close();
