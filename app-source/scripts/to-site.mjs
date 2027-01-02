// Copies the built web app into the website's /app folder, and packs the same version for
// installed Android apps, which fetch it by themselves. The kitchen's own file and the Android download are kept.
// Raise "version" in package.json first, or installed apps will not see a change.
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process'; import { createHash } from 'node:crypto'; import { resolve } from 'node:path';
const to = '../app'; if (!existsSync('../assets/js/menu-data.js')) throw new Error('Run this from app-source inside the website repository.');
const { version } = JSON.parse(readFileSync('package.json', 'utf8')), feed = `${to}/update/update.json`;
const keep = ['kitchen.json', 'README.md', 'Rangat-Biryani.apk', 'update'];
if (existsSync(to)) for (const f of readdirSync(to)) if (!keep.includes(f)) rmSync(`${to}/${f}`, { recursive: true });
cpSync('dist/wa', to, { recursive: true, filter: (s) => !(s.endsWith('kitchen.json') && existsSync(to + '/kitchen.json')) });
if (!readFileSync('dist/native/app.js', 'utf8').includes(version)) throw new Error('dist/native is not version ' + version);
// A published pack is never changed, because phones check it against its fingerprint.
const name = `rangat-${version}.zip`, zip = resolve(`${to}/update/${name}`);
if (existsSync(zip)) throw new Error(`Version ${version} is already published. Raise "version" in package.json.`);
mkdirSync(`${to}/update`, { recursive: true });
execFileSync('zip', ['-qr9X', zip, '.'], { cwd: 'dist/native' });
// The oldest installed app that can run these screens. Raise it only when a phone feature (plugin) is added.
const NEEDS_APP = 4;
writeFileSync(feed, JSON.stringify({ version, url: `https://raw.githubusercontent.com/govindkmishra/rangat-biryani/main/app/update/${name}`, checksum: createHash('sha256').update(readFileSync(zip)).digest('hex'), needsApp: NEEDS_APP }, null, 2) + '\n');
// Keep the last three packs, so a phone halfway through a download still finds its file.
const packs = readdirSync(`${to}/update`).filter((f) => f.endsWith('.zip')).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
for (const f of packs.slice(0, -3)) rmSync(`${to}/update/${f}`);
