import { render } from 'preact';
import { useState } from 'preact/hooks';
import { App } from '../src/App.jsx';
import { Admin } from '../admin/Admin.jsx';
import { serviceTransport } from '../src/lib.js';
import { demoService, demoPlatform } from '../src/demo-service.js';
import { DEFAULT_SETTINGS } from '../../shared/rules.js';
const svc = await demoService();
await svc.repo.saveStaff({ id: 's1', username: 'owner', name: 'Owner', role: 'owner', pass: 'x' });
const tok = 'a'.repeat(64), h = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('s:' + tok)))].map((b) => b.toString(16).padStart(2, '0')).join('');
await svc.repo.addSession(h, 's1', 9e15);
try { ['token', 'me', 'cart', 'shop', 'draft', 'staff'].forEach((k) => localStorage.removeItem('rangat.' + k)); } catch { /* fine */ }
const img = (p) => p.replace(/^\/img\//, 'img/'), api = serviceTransport(svc);
const phone = demoPlatform({ img, embedded: true }), desk = { demo: true, img, biz: DEFAULT_SETTINGS.business, locate: phone.locate };
const auto = { token: tok, me: { id: 's1', name: 'Owner', role: 'owner' } };
function Demo() {
  const [v, setV] = useState('app');
  return <div class="demo"><header><h1>Rangat Biryani app</h1><p>Order on the phone, then accept it in the kitchen. Both run the real app code. Nothing here reaches your kitchen or charges money, and it resets when you reload.</p>
    <div class="sw"><button class={v === 'app' ? 'on' : ''} onClick={() => setV('app')}>Customer</button><button class={v === 'kitchen' ? 'on' : ''} onClick={() => setV('kitchen')}>Kitchen</button></div></header>
    <div class="panes"><div class={'phone' + (v === 'app' ? '' : ' hide')}><App api={api} platform={phone} /></div><div class={'desk' + (v === 'kitchen' ? '' : ' hide')}><Admin api={api} platform={desk} auto={auto} /></div></div></div>;
}
render(<Demo />, document.getElementById('root'));
