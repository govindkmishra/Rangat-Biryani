// Practice version of the kitchen dashboard for a phone. It runs the real backend
// code on the phone itself, with made-up orders. Live orders use /kitchen on the web.
import { render } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { App as Native } from '@capacitor/app';
import { StatusBar, Style } from '@capacitor/status-bar';
import { SplashScreen } from '@capacitor/splash-screen';
import { Geolocation } from '@capacitor/geolocation';
import { Admin } from '../admin/Admin.jsx';
import { serviceTransport } from '../src/lib.js';
import { demoService } from '../src/demo-service.js';
import { DEFAULT_SETTINGS } from '../../shared/rules.js';

const A = 'Mansaram Park / Uttam Nagar East';
const SAMPLES = [
  { name: 'Test: Meera', address: { line: 'C-41, second floor', landmark: 'Gali 6', area: A }, payMode: 'upi', lines: [{ item: 'nawabs-feast', qty: 1, addons: [{ id: 'boondi-raita', qty: 1 }], leaveOut: ['No onion'], note: 'Less spicy please' }, { item: 'shahi-chicken-curry', variant: 'half', qty: 1 }] },
  { name: 'Test: Arjun', address: { line: 'B-12, ground floor', landmark: '', area: 'Bindapur' }, payMode: 'cash', lines: [{ item: 'solo-kebab-combo', qty: 1, choices: { drink: 'Thums Up' } }] },
  { name: 'Test: Priya', address: { line: 'F-7, third floor', landmark: 'Near the temple', area: 'Uttam Nagar West' }, payMode: 'online', lines: [{ item: 'rangat-table', qty: 1 }, { item: 'gulab-jamun', qty: 4 }] },
  { name: 'Test: Rohit', address: { line: 'PG, room 4', landmark: '', area: A }, payMode: 'upi', lines: [{ item: 'mini-bowl', qty: 2 }, { item: 'egg-bhurji-maggi', qty: 1 }] },
];
const svc = await demoService(), send = serviceTransport(svc);
await svc.repo.saveStaff({ id: 's1', username: 'owner', name: 'Owner', role: 'owner', pass: 'x' });
const tok = 'a'.repeat(64), h = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('s:' + tok)))].map((b) => b.toString(16).padStart(2, '0')).join('');
await svc.repo.addSession(h, 's1', 9e15);
let n = 0;
async function testOrder() {
  const s = SAMPLES[n % SAMPLES.length], phone = String(9000000000 + n++);
  const { token } = await send('POST', '/session', {}), { bill } = await send('POST', '/quote', { lines: s.lines, place: s.address, phone });
  const r = await send('POST', '/orders', { ...s, phone, slot: null, idem: 'practice-' + n + Date.now(), expected: bill.total }, token);
  // Call and WhatsApp on a test order go to the kitchen's own number, never to a stranger.
  await svc.repo.updateOrder(r.order.id, {}, { phone: DEFAULT_SETTINGS.business.phone });
  if (r.pay) await send('POST', `/orders/${r.order.id}/verify`, { orderId: r.pay.orderId, paymentId: 'pay_' + r.pay.orderId, signature: 'x' }, token);
}
const platform = { demo: true, sound: true, img: (p) => p, biz: DEFAULT_SETTINGS.business, locate: async () => { const p = await Geolocation.getCurrentPosition({ enableHighAccuracy: true, timeout: 12000 }); return { lat: p.coords.latitude, lng: p.coords.longitude }; } };
function Kitchen() {
  const [err, setErr] = useState(''), box = useRef();
  const go = () => testOrder().then(() => setErr('')).catch((e) => setErr(e.message));
  useEffect(() => { const t = setTimeout(go, 3000); return () => clearTimeout(t); }, []);
  return <div class="practice" ref={box}><p><span>{err || 'Practice only. No real orders.'}</span><button onClick={go}>Send a test order</button></p>
    <div><Admin api={send} platform={platform} auto={{ token: tok, me: { id: 's1', name: 'Owner', role: 'owner' } }} /></div></div>;
}
render(<Kitchen />, document.getElementById('app'));
Native.addListener('backButton', () => { const s = document.querySelector('.sheet'); if (s) s.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); else Native.exitApp(); });
StatusBar.setStyle({ style: Style.Dark }).catch(() => {});
SplashScreen.hide().catch(() => {});
