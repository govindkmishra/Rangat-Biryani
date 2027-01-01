// Copies the built web app into the website's /app folder. The kitchen's own file and the Android download are kept.
import { cpSync, existsSync, readdirSync, rmSync } from 'node:fs';
const to = '../app'; if (!existsSync('../assets/js/menu-data.js')) throw new Error('Run this from app-source inside the website repository.');
const keep = ['kitchen.json', 'README.md', 'Rangat-Biryani.apk'];
if (existsSync(to)) for (const f of readdirSync(to)) if (!keep.includes(f)) rmSync(`${to}/${f}`, { recursive: true });
cpSync('dist/wa', to, { recursive: true, filter: (s) => !(s.endsWith('kitchen.json') && existsSync(to + '/kitchen.json')) });
