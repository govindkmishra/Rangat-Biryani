// Crops the brand's own photos so the food fills the frame, and saves WebP.
import sharp from 'sharp'; import { mkdirSync } from 'node:fs';
const SRC = process.argv[2], OUT = 'web/public/img'; mkdirSync(OUT, { recursive: true });
const C = { 'bread-omelette': [.12, .24, .72], 'cheese-bread-omelette': [.16, .2, .72], 'classic-maggi': [.19, .1, .62], 'butter-masala-maggi': [.19, .1, .62], 'egg-bhurji-maggi': [.19, .1, .62], 'cheese-burst-maggi': [.19, .1, .62], 'chicken-tikka-maggi': [.19, .1, .62],
  'chicken-curry': [.13, .07, .84], 'chicken-piece': [.08, .08, .82], 'nawab-feast': [.16, .1, .62], 'office-darbar': [.17, .07, .66], 'rangat-table': [.26, .14, .57], 'solo-rangat': [.2, .15, .58], 'boiled-egg': [.2, .05, .66], 'gulab-jamun': [.2, .18, .6],
  'egg-curry': [.2, .05, .72], 'egg-biryani': [.08, .08, .84], 'seekh-kebab': [.06, .22, .78], 'tawa-roti': [.15, .1, .68], 'tawa-roti-butter': [.15, .1, .68], 'tawa-roti-ghee': [.15, .1, .68], raita: [.14, .05, .76], 'onion-salad': [.12, .08, .76], 'cold-drink': [.05, .02, .95],
  'egg-bhurji': [.17, .12, .7], 'basmati-rice': [.16, .12, .74], 'jeera-rice': [.16, .14, .72], 'masala-omelette': [.06, .1, .84], 'combo-solo-kebab-combo': [0, 0, 1], 'combo-nawab-duo': [0, 0, 1], 'combo-dastarkhwan': [0, 0, 1] };
const NAME = { 'nawab-feast': 'nawabs-feast', 'combo-solo-kebab-combo': 'solo-kebab-combo', 'combo-nawab-duo': 'nawab-duo', 'combo-dastarkhwan': 'dastarkhwan' };
for (const [f, [x, y, s]] of Object.entries(C)) {
  const i = sharp(`${SRC}/${f}.jpg`), { width: w, height: h } = await i.metadata();
  const light = /maggi|seekh/.test(f);
  await i.extract({ left: Math.round(x * w), top: Math.round(y * h), width: Math.round(Math.min(s, 1 - x) * w), height: Math.round(Math.min(s, 1 - y) * h) }).resize(780, 560, { fit: 'cover' }).modulate({ brightness: light ? .88 : .97, saturation: 1.05 }).webp({ quality: 74 }).toFile(`${OUT}/${NAME[f] || f}.webp`);
}
await sharp(`${SRC}/solo-rangat.jpg`).extract({ left: 440, top: 170, width: 320, height: 230 }).resize(780, 560).webp({ quality: 74 }).toFile(`${OUT}/mini-bowl.webp`);
await sharp(`${SRC}/banner-first25.jpg`).extract({ left: 800, top: 40, width: 700, height: 700 }).resize(900).webp({ quality: 78 }).toFile(`${OUT}/hero.webp`);
await sharp(`${SRC}/logo.png`).webp({ lossless: true }).toFile(`${OUT}/logo.webp`);
