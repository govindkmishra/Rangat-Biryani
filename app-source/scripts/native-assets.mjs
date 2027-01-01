import sharp from 'sharp'; import { rmSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
const R = 'android/app/src/main/res', D = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
for (const [d, k] of Object.entries(D)) {
  await sharp('store/android/foreground.png').resize(108 * k).png().toFile(`${R}/mipmap-${d}/ic_launcher_foreground.png`);
  await sharp('store/android/mono.png').resize(108 * k).png().toFile(`${R}/mipmap-${d}/ic_launcher_mono.png`);
  const s = 48 * k, r = Buffer.from(`<svg width="${s}" height="${s}"><circle cx="${s / 2}" cy="${s / 2}" r="${s / 2}"/></svg>`);
  const sq = Buffer.from(`<svg width="${s}" height="${s}"><rect width="${s}" height="${s}" rx="${s * .2}"/></svg>`);
  await sharp('store/icon-1024.png').resize(s).composite([{ input: sq, blend: 'dest-in' }]).png().toFile(`${R}/mipmap-${d}/ic_launcher.png`);
  await sharp('store/icon-1024.png').resize(s).composite([{ input: r, blend: 'dest-in' }]).png().toFile(`${R}/mipmap-${d}/ic_launcher_round.png`);
}
for (const n of ['ic_launcher', 'ic_launcher_round']) writeFileSync(`${R}/mipmap-anydpi-v26/${n}.xml`, '<?xml version="1.0" encoding="utf-8"?>\n<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n  <background android:drawable="@color/rangat_black"/>\n  <foreground android:drawable="@mipmap/ic_launcher_foreground"/>\n  <monochrome android:drawable="@mipmap/ic_launcher_mono"/>\n</adaptive-icon>\n');
for (const d of readdirSync(R)) if (/^drawable-(land|port)/.test(d)) rmSync(`${R}/${d}`, { recursive: true });
for (const f of ['drawable/splash.png', 'drawable/ic_launcher_background.xml', 'drawable-v24/ic_launcher_foreground.xml', 'values/ic_launcher_background.xml']) if (existsSync(`${R}/${f}`)) rmSync(`${R}/${f}`);
writeFileSync(`${R}/values/colors.xml`, '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n  <color name="rangat_black">#060504</color>\n  <color name="colorPrimary">#060504</color>\n  <color name="colorPrimaryDark">#060504</color>\n  <color name="colorAccent">#D4941A</color>\n</resources>\n');
const I = 'ios/App/App/Assets.xcassets';
await sharp('store/icon-1024.png').flatten({ background: '#060504' }).removeAlpha().png().toFile(`${I}/AppIcon.appiconset/AppIcon-512@2x.png`);
const logo = await sharp('web/public/img/logo.webp').resize(840).png().toBuffer();
for (const f of readdirSync(`${I}/Splash.imageset`).filter((x) => x.endsWith('.png'))) await sharp({ create: { width: 2732, height: 2732, channels: 3, background: '#060504' } }).composite([{ input: logo }]).png({ compressionLevel: 9 }).toFile(`${I}/Splash.imageset/${f}`);
