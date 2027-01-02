// Points a build at the test machine instead of GitHub, and marks which version is running.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
const [v, extra = ''] = process.argv.slice(2); let n = 0;
for (const f of readdirSync('dist/native').filter((x) => x.endsWith('.js'))) {
  const p = 'dist/native/' + f; let s = readFileSync(p, 'utf8'); const o = s;
  s = s.replace('/^https:\\/\\//.test', () => { n++; return '/^http/.test'; }).replaceAll('https://raw.githubusercontent.com/govindkmishra/rangat-biryani/main/', 'http://10.0.2.2:8300/');
  if (f === 'app.js') s = `globalThis.RUNNING="${v}";${extra}` + s;
  if (s !== o) writeFileSync(p, s);
}
if (n !== 1) throw new Error('The update address check was not found');
