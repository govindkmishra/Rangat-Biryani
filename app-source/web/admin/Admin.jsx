import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Icon, Crown, Diet, Sheet, Field } from '../src/ui.jsx';
import { Bill, dateLabel } from '../src/bill.jsx';
import * as L from '../src/lib.js';
import { Menu } from './Menu.jsx';
import { Settings } from './Settings.jsx';
import { Reports, Customers } from './Reports.jsx';
const { money, store } = L;

export function Admin({ api: send, platform, auto }) {
  const [auth, setAuth] = useState(() => auto || store.get('staff'));
  const [tab, setTab] = useState('orders'), [live, setLive] = useState(null), [err, setErr] = useState(''), [toast, setToast] = useState(null);
  const skew = useRef(0);
  const leave = () => { setAuth(null); if (!auto) store.set('staff', null); setLive(null); };
  const api = async (m, p, b) => { try { return await send(m, p, b, auth?.token); } catch (e) { if (e.status === 401) leave(); throw e; } };
  const say = (t, kind = 'ok') => setToast({ t, kind, id: Math.random() });
  useEffect(() => { if (toast) { const t = setTimeout(() => setToast(null), 3200); return () => clearTimeout(t); } }, [toast]);
  const load = async () => { if (!auth) return; try { const r = await api('GET', '/admin/live'); skew.current = r.now - Date.now(); setLive(r); setErr(''); } catch (e) { setErr(e.status === 0 ? 'No connection. New orders will not show until this is fixed.' : e.message); } };
  L.usePoll(load, platform.demo ? 1000 : 5000, [auth?.token]);
  const waiting = live?.orders.filter((o) => o.status === 'placed').length || 0;
  const sound = useAlarm(waiting > 0, platform);
  useEffect(() => { if (platform.demo) return; document.title = waiting ? `(${waiting}) New order` : 'Rangat kitchen'; }, [waiting]);
  useEffect(() => { if (platform.demo || !auth) return; let l; const f = () => document.visibilityState === 'visible' && navigator.wakeLock?.request('screen').then((x) => (l = x)).catch(() => {}); f(); document.addEventListener('visibilitychange', f); return () => { l?.release(); document.removeEventListener('visibilitychange', f); }; }, [auth?.token]);

  if (!auth) return <Login send={send} platform={platform} done={(a) => { store.set('staff', a); setAuth(a); }} />;
  const owner = auth.me.role === 'owner', now = () => Date.now() + skew.current;
  const tabs = [['orders', 'Orders', 'flame'], ['menu', 'Menu', 'menu'], ...(owner ? [['reports', 'Reports', 'chart'], ['customers', 'Customers', 'people']] : []), ['settings', 'Settings', 'gear']];
  const ctx = { api, say, now, platform, owner, me: auth.me, live, load };
  return <div class="adm">
    <aside><div class="brand"><Crown s={30} /><b>Rangat<small>Kitchen</small></b></div>
      <nav aria-label="Dashboard">{tabs.map(([id, t, ic]) => <button key={id} class={tab === id ? 'on' : ''} aria-current={tab === id ? 'page' : undefined} onClick={() => setTab(id)}><Icon n={ic} /><span>{t}</span>{id === 'orders' && waiting > 0 && <i>{waiting}</i>}</button>)}</nav></aside>
    <div class="body">
      {err && <p class="bar bad" role="alert"><Icon n="info" s={18} /> {err}</p>}
      {live?.paused?.on && <p class="bar"><Icon n="clock" s={18} /> Orders are paused. Customers cannot order. {<button class="link" onClick={async () => { await api('POST', '/admin/settings', { key: 'paused', value: { on: false } }); load(); }}>Start taking orders</button>}</p>}
      {sound.blocked && <button class="bar tap" onClick={sound.unlock}><Icon n="bell" s={18} /> Tap to turn on the new-order sound</button>}
      {live?.refundsFailed?.length > 0 && owner && live.refundsFailed.map((o) => <p class="bar bad" key={o.id}><Icon n="info" s={18} /> Refund of {money(o.total)} for {o.no} did not go through. <button class="link" onClick={async () => { const r = await api('POST', `/admin/orders/${o.id}`, { action: 'refund' }); say(r.refund === 'sent' ? 'Refund sent' : 'Still not going through. Check Razorpay.', r.refund === 'sent' ? 'ok' : 'bad'); load(); }}>Try again</button></p>)}
      {tab === 'orders' && (live ? <Board {...ctx} /> : <p class="wait">Loading orders</p>)}
      {tab === 'menu' && <Menu {...ctx} />}
      {tab === 'reports' && <Reports {...ctx} />}
      {tab === 'customers' && <Customers {...ctx} />}
      {tab === 'settings' && <Settings {...ctx} signOut={async () => { await api('POST', '/admin/logout').catch(() => {}); leave(); }} />}
    </div>
    {toast && <div class={'toast ' + toast.kind} role="status" key={toast.id}>{toast.t}</div>}
  </div>;
}

function useAlarm(on, platform) {
  const ac = useRef(), [blocked, setBlocked] = useState(false);
  const ring = () => { const a = ac.current; if (!a || a.state !== 'running') return false; [0, .22, .44].forEach((t, i) => { const o = a.createOscillator(), g = a.createGain(); o.type = 'triangle'; o.frequency.value = [784, 988, 1175][i]; g.gain.setValueAtTime(0, a.currentTime + t); g.gain.linearRampToValueAtTime(.55, a.currentTime + t + .02); g.gain.exponentialRampToValueAtTime(.001, a.currentTime + t + .5); o.connect(g).connect(a.destination); o.start(a.currentTime + t); o.stop(a.currentTime + t + .55); }); return true; };
  const unlock = async () => { ac.current ??= new (window.AudioContext || window.webkitAudioContext)(); await ac.current.resume(); setBlocked(false); ring(); };
  useEffect(() => { if (platform.demo && !platform.sound) return; try { ac.current ??= new (window.AudioContext || window.webkitAudioContext)(); setBlocked(ac.current.state !== 'running'); } catch { /* no sound on this device */ }
    const f = () => ac.current?.resume().then(() => setBlocked(false)); document.addEventListener('pointerdown', f, { once: true }); return () => document.removeEventListener('pointerdown', f); }, []);
  // Rings every 4 seconds until someone accepts or cancels the order.
  useEffect(() => { if (!on || (platform.demo && !platform.sound)) return; const go = () => { ring(); navigator.vibrate?.([200, 100, 200]); }; go(); const t = setInterval(go, 4000); return () => clearInterval(t); }, [on]);
  return { blocked, unlock };
}

function Login({ send, done }) {
  const [u, setU] = useState('owner'), [p, setP] = useState(''), [e, setE] = useState(''), [b, setB] = useState(false);
  const go = async (x) => { x.preventDefault(); setB(true); setE(''); try { done(await send('POST', '/admin/login', { username: u, password: p })); } catch (z) { setE(z.message); setB(false); } };
  return <div class="adm login"><form onSubmit={go}><img src="/img/logo.webp" alt="Rangat Biryani" width="170" height="113" /><h1>Kitchen sign in</h1><Field label="Name"><input type="text" autocomplete="username" autocapitalize="none" value={u} onInput={(x) => setU(x.target.value)} /></Field><Field label="Password" error={e}><input type="password" autocomplete="current-password" value={p} onInput={(x) => setP(x.target.value)} /></Field><button class="btn wide" disabled={b}>{b ? 'Signing in' : 'Sign in'}</button></form></div>;
}

/* ================= Live orders ================= */
const COLS = [['placed', 'New', 'New orders ring here until you accept them.'], ['cooking', 'Cooking', 'Accepted orders show here.'], ['out', 'On the way', 'Orders with a rider show here.']];
function Board({ live, now, api, say, load, owner, platform }) {
  const [act, setAct] = useState(null), [col, setCol] = useState('placed'), [busy, setBusy] = useState(false), [bill, setBill] = useState(null);
  L.useTick(10000);
  const done = live.orders.filter((o) => ['delivered', 'cancelled'].includes(o.status));
  const sales = done.filter((o) => o.status === 'delivered').reduce((s, o) => s + o.total, 0);
  const post = async (o, body, msg) => { setBusy(true); try { await api('POST', `/admin/orders/${o.id}`, body); say(msg); setAct(null); } catch (e) { say(e.message, 'bad'); } setBusy(false); load(); };
  const key = (o) => o.slot || o.placedAt;
  return <div class="board-wrap">
    <header class="top"><h1>Orders</h1><p><span class={'open ' + (live.status.open ? 'yes' : 'no')}><i />{live.status.text}</span></p><dl class="today"><div><dt>Delivered today</dt><dd>{done.filter((o) => o.status === 'delivered').length}</dd></div><div><dt>Sales today</dt><dd>{money(sales)}</dd></div></dl></header>
    <div class="seg" role="tablist">{[...COLS, ['done', 'Done']].map(([s, t]) => <button key={s} role="tab" aria-selected={col === s} class={col === s ? 'on' : ''} onClick={() => setCol(s)}>{s === 'out' ? 'Out' : t} {s === 'done' ? done.length : live.orders.filter((o) => o.status === s).length}</button>)}</div>
    <div class="board">{COLS.map(([s, t, hint]) => { const l = live.orders.filter((o) => o.status === s).sort((a, b) => key(a) - key(b)); return <section key={s} class={'col ' + (col === s ? 'show' : '')}><h2>{t} <span>{l.length}</span></h2>{!l.length && <p class="none">{hint}</p>}{l.map((o) => <Card key={o.id} {...{ o, now, setAct, setBill }} />)}</section>; })}
      <section class={'col done ' + (col === 'done' ? 'show' : '')}><h2>Done today <span>{done.length}</span></h2>{!done.length && <p class="none">Delivered and cancelled orders show here.</p>}{done.map((o) => <button class="mini-row" key={o.id} onClick={() => setBill(o)}><span class={'st ' + o.status}>{L.STATUS[o.status]}</span><b>{o.no} {o.name}</b><small>{money(o.total)} · {o.payStatus === 'paid' ? 'paid' : o.status === 'delivered' ? 'payment not marked' : 'not paid'}{o.rating && ` · ${o.rating} of 5`}</small></button>)}</section></div>
    {act && <Action {...{ act, post, busy, now }} close={() => setAct(null)} />}
    {bill && <Sheet title={bill.no} onClose={() => setBill(null)} foot={(!platform.demo || (bill.status === 'delivered' && bill.payStatus !== 'paid')) && <>{!platform.demo && <button class="btn ghost" onClick={() => print()}><Icon n="print" s={18} /> Print</button>}{bill.status === 'delivered' && bill.payStatus !== 'paid' && <><button class="btn" onClick={() => { post(bill, { action: 'paid', payMode: 'upi' }, 'Marked paid by UPI'); setBill(null); }}>Paid by UPI</button><button class="btn" onClick={() => { post(bill, { action: 'paid', payMode: 'cash' }, 'Marked paid in cash'); setBill(null); }}>Cash</button></>}</>}>
      <Bill o={bill} biz={platform.biz} logo={platform.img('/img/logo.webp')} />{bill.feedback && <p class="notice">"{bill.feedback}"</p>}{bill.reason && <p class="notice">{bill.reason}</p>}</Sheet>}
  </div>;
}
function Card({ o, now, setAct, setBill }) {
  const age = Math.floor((now() - o.placedAt) / 60000), late = o.eta && o.eta < now(), a = o.address || {};
  const map = a.lat != null ? `https://www.google.com/maps/dir/?api=1&destination=${a.lat},${a.lng}` : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${a.line}, ${a.area || ''}, New Delhi`)}`;
  const msg = { placed: `Hi ${o.name}, this is Rangat Biryani about your order ${o.no}.`, cooking: `Hi ${o.name}, your Rangat Biryani order ${o.no} is confirmed${o.eta ? `. It should reach you by ${L.timeLabel(o.eta)}` : ''}.`, out: `Hi ${o.name}, your Rangat Biryani order ${o.no} is on the way.` }[o.status];
  return <article class={'card ' + o.status + (late ? ' late' : '')}>
    <header><b>{o.no}</b><span>{o.slot ? L.whenLabel(o.slot, now()) : o.status === 'placed' ? (age < 1 ? 'Just now' : `${age} min ago`) : o.eta ? `${late ? 'Was due' : 'Due'} ${L.timeLabel(o.eta)}` : ''}</span></header>
    <ul>{o.lines.map((l, i) => <li key={i}><b>{l.qty}</b><span>{l.name}{l.variantName && <> {l.variantName}</>}{[...l.choices.map((c) => c.pick), ...l.addons.map((x) => `+ ${x.qty} ${x.name}`)].map((t) => <small key={t}>{t}</small>)}{l.leaveOut.map((t) => <small class="warn" key={t}>{t}</small>)}{l.note && <small class="warn">{l.note}</small>}</span></li>)}</ul>
    <p class="who"><b>{o.name}</b> {o.repeat ? 'Repeat customer' : 'First app order'}<br />{a.line}{a.landmark && `, ${a.landmark}`}{a.area && `, ${a.area}`} ({o.bill.delivery.km.toFixed(1)} km, {o.bill.delivery.by}){o.note && <em>{o.note}</em>}</p>
    <p class="pay"><b>{money(o.total)}</b> <span class={o.payStatus === 'paid' ? 'ok' : ''}>{o.payStatus === 'paid' ? 'Paid' : o.payMode === 'cash' ? 'Collect cash' : 'Collect UPI'}</span></p>
    <div class="links"><a href={'tel:+91' + o.phone} aria-label={`Call ${o.name}`}>Call</a><a href={`https://wa.me/91${o.phone}?text=${encodeURIComponent(msg)}`} target="_blank" rel="noopener noreferrer">WhatsApp</a><a href={map} target="_blank" rel="noopener noreferrer">Map</a><button onClick={() => setBill(o)}>Bill</button></div>
    <div class="acts"><button class="btn" onClick={() => setAct({ o, to: { placed: 'cooking', cooking: 'out', out: 'delivered' }[o.status] })}>{{ placed: 'Accept', cooking: 'Hand to rider', out: 'Mark delivered' }[o.status]}</button><button class="btn ghost" onClick={() => setAct({ o, to: 'cancelled' })}>Cancel</button></div>
  </article>;
}
function Action({ act: { o, to }, post, busy, close, now }) {
  const [eta, setEta] = useState(45), [r, setR] = useState({ name: '', phone: '', link: '' }), [why, setWhy] = useState('');
  if (to === 'cooking') return <Sheet title={`Accept ${o.no}`} onClose={close} foot={<button class="btn wide" disabled={busy} onClick={() => post(o, { to, eta }, `${o.no} accepted. The customer can see the time.`)}>{o.slot ? 'Accept' : `Accept, arriving by ${L.timeLabel(now() + eta * 60000)}`}</button>}>
    {o.slot ? <p class="lead">The customer asked for {L.whenLabel(o.slot, now())}.</p> : <fieldset><legend>When will it reach the customer?</legend><div class="pills">{[20, 30, 45, 60, 90, 120, 150].map((m) => <label key={m}><input type="radio" name="eta" checked={eta === m} onChange={() => setEta(m)} /><span>{m} min</span></label>)}</div></fieldset>}</Sheet>;
  if (to === 'out') return <Sheet title={`${o.no} to the rider`} onClose={close} foot={<button class="btn wide" disabled={busy} onClick={() => post(o, { to, ...r }, `${o.no} is on the way`)}>Mark as on the way</button>}>
    <p class="lead">{o.bill.delivery.km.toFixed(1)} km. Suggested: {o.bill.delivery.by}.{o.payStatus !== 'paid' && ` Collect ${money(o.total)}.`}</p>
    <Field label="Rider name (optional)"><input type="text" value={r.name} onInput={(e) => setR({ ...r, name: e.target.value })} /></Field><Field label="Rider phone (optional)" hint="The customer gets a button to call the rider."><input type="tel" value={r.phone} onInput={(e) => setR({ ...r, phone: e.target.value })} /></Field><Field label="Tracking link (optional)" hint="Paste the Rapido or Porter share link so the customer can follow the trip."><input type="url" placeholder="https://" value={r.link} onInput={(e) => setR({ ...r, link: e.target.value.trim() })} /></Field></Sheet>;
  if (to === 'delivered') return <Sheet title={`${o.no} delivered`} onClose={close} foot={o.payStatus === 'paid' ? <button class="btn wide" disabled={busy} onClick={() => post(o, { to }, `${o.no} delivered`)}>Mark delivered</button> : null}>
    {o.payStatus === 'paid' ? <p class="lead">Already paid online.</p> : <><p class="lead">How did {o.name} pay {money(o.total)}?</p><div class="stack">{[['upi', 'Paid by UPI'], ['cash', 'Paid in cash']].map(([m, t]) => <button key={m} class="btn" disabled={busy} onClick={async () => { await post(o, { to }, `${o.no} delivered`); await post(o, { action: 'paid', payMode: m }, `${o.no} delivered and paid`); }}>{t}</button>)}<button class="btn ghost" disabled={busy} onClick={() => post(o, { to }, `${o.no} delivered, payment not marked`)}>Not paid yet</button></div></>}</Sheet>;
  return <Sheet title={`Cancel ${o.no}`} onClose={close} foot={<><button class="btn ghost" onClick={close}>Keep the order</button><button class="btn danger" disabled={busy || why.trim().length < 3} onClick={() => post(o, { to, reason: why }, `${o.no} cancelled`)}>Cancel order</button></>}>
    <p class="lead">{o.name} will see this reason.{o.payMode === 'online' && o.payStatus === 'paid' && ` ${money(o.total)} will be refunded automatically.`}</p><div class="pills">{['A dish has run out', 'We are too busy right now', 'The address is too far', 'We could not reach you by phone'].map((t) => <label key={t}><input type="radio" name="why" checked={why === t} onChange={() => setWhy(t)} /><span>{t}</span></label>)}</div><div style={{ height: '14px' }} /><Field label="Reason"><input type="text" value={why} maxLength={200} onInput={(e) => setWhy(e.target.value)} /></Field></Sheet>;
}
