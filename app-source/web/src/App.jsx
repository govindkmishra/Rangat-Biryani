import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Icon, Crown, Diet, Stepper, Sheet, Field } from './ui.jsx';
import { Bill, Sums, PAY, dateLabel } from './bill.jsx';
import { Tracker } from './Tracker.jsx';
import { OrderWa } from './OrderWa.jsx';
import * as L from './lib.js';
const { money, store } = L;

const lineKey = (l) => JSON.stringify([l.item, l.variant || '', l.choices || {}, (l.addons || []).map((a) => [a.id, a.qty]).sort(), [...(l.leaveOut || [])].sort(), l.note || '']);
const ACTIVE = ['awaiting_payment', 'placed', 'cooking', 'out'];

export function App({ api: send, platform }) {
  const [shop, setShop] = useState(() => store.get('shop'));
  const [loadErr, setLoadErr] = useState('');
  const [cart, setCartRaw] = useState(() => store.get('cart', []));
  const [me, setMe] = useState(() => store.get('me', { name: '', phone: '', addresses: [], orders: [], first: true }));
  const [stack, setStack] = useState([{ n: 'menu' }]);
  const [toast, setToast] = useState(null);
  const token = useRef(store.get('token'));
  const skew = useRef(0);
  const view = stack.at(-1);
  const now = () => Date.now() + skew.current;

  const api = async (m, p, b) => send(m, p, b, token.current);
  const authed = async (m, p, b) => {
    if (!token.current) { token.current = (await send('POST', '/session', {})).token; store.set('token', token.current); }
    try { return await api(m, p, b); } catch (e) {
      if (e.status !== 401) throw e; // our record of this phone is gone: start a fresh one
      token.current = (await send('POST', '/session', {})).token; store.set('token', token.current);
      return api(m, p, b);
    }
  };
  const setCart = (f) => setCartRaw((c) => { const n = typeof f === 'function' ? f(c) : f; store.set('cart', n); return n; });
  const say = (t, kind = 'ok') => { setToast({ t, kind, id: Math.random() }); };
  useEffect(() => { if (toast) { const t = setTimeout(() => setToast(null), toast.kind === 'bad' ? 5000 : 2600); return () => clearTimeout(t); } }, [toast]);

  const loadShop = async () => {
    try { const s = await api('GET', '/shop'); skew.current = s.now - Date.now(); setShop(s); store.set('shop', s); setLoadErr(''); }
    catch (e) { setLoadErr(e.message); }
  };
  const loadMe = async () => {
    if (!token.current) return;
    try { const m = await api('GET', '/me'); setMe(m); store.set('me', m); } catch (e) { if (e.status === 401) { token.current = null; store.set('token', null); } }
  };
  L.usePoll(loadShop, platform.demo ? 3000 : 60000);
  useEffect(() => { loadMe(); }, []);

  /* ---------- moving between screens (phone back button included) ---------- */
  const go = (n, x = {}) => { setStack((s) => [...s, { n, ...x }]); platform.pushed?.(); };
  const back = () => platform.back ? platform.back() : pop();
  const pop = () => { let moved = false; setStack((s) => { moved = s.length > 1; return moved ? s.slice(0, -1) : s; }); return moved; };
  const tab = (n) => setStack([{ n }]);
  const stackLen = useRef(1); stackLen.current = stack.length;
  useEffect(() => platform.onBack?.(() => { if (stackLen.current > 1) { pop(); return true; } return false; }), []);
  useEffect(() => { if (platform.openOrder && me.orders.some((o) => o.id === platform.openOrder)) { const id = platform.openOrder; platform.openOrder = null; go('order', { id }); } }, [me]);

  if (!shop) return <div class="app"><div class="splash"><img src={platform.img('/img/logo.webp')} alt="Rangat Biryani" width="210" height="139" />{loadErr ? <><p role="alert">{loadErr}</p><button class="btn" onClick={loadShop}>Try again</button></> : <p>Lifting the lid</p>}</div></div>;

  const menu = shop.menu, byId = new Map(menu.map((m) => [m.id, m]));
  const status = L.kitchenStatus(shop.settings, now());
  // Drop lines the menu no longer has, so the cart can always be priced.
  const live = cart.filter((l) => { try { L.priceLines(menu, [l]); return true; } catch { return false; } });
  const gone = cart.length - live.length;
  const bill = (x = {}) => { try { return L.makeBill({ settings: shop.settings, menu, lines: live, isFirst: me.first, now: now(), ...x }); } catch { return null; } };
  const count = live.reduce((s, l) => s + l.qty, 0);

  const add = (line) => setCart((c) => { const k = lineKey(line), i = c.findIndex((l) => lineKey(l) === k); return i < 0 ? [...c, line] : c.map((l, j) => j === i ? { ...l, qty: Math.min(50, l.qty + line.qty) } : l); });
  const setQty = (i, q) => setCart((c) => { const k = lineKey(live[i]); return q < 1 ? c.filter((l) => lineKey(l) !== k) : c.map((l) => lineKey(l) === k ? { ...l, qty: Math.min(50, q) } : l); });
  const reorder = (o) => {
    let miss = 0;
    for (const l of o.lines) { const raw = { item: l.item, variant: l.variant || undefined, choices: Object.fromEntries(l.choices.map((c) => [c.id, c.pick])), addons: l.addons.map(({ id, qty }) => ({ id, qty })), leaveOut: l.leaveOut, note: l.note, qty: l.qty }; try { L.priceLines(menu, [raw]); add(raw); } catch { miss++; } }
    if (miss === o.lines.length) return say('Those dishes are not available right now.', 'bad');
    go('cart'); if (miss) say(`${miss} ${miss > 1 ? 'dishes are' : 'dish is'} not available right now.`, 'bad');
  };
  const putOrder = (o) => setMe((m) => { const n = { ...m, orders: [o, ...m.orders.filter((x) => x.id !== o.id)].sort((a, b) => b.placedAt - a.placedAt) }; store.set('me', n); return n; });
  const img = platform.img;
  // On WhatsApp nobody reports back, so an order counts as current for a few hours.
  const isActive = (o) => (platform.wa ? now() - (o.slot || o.placedAt) < (o.wa === 'sent' ? 3 : 24) * 3600e3 : ACTIVE.includes(o.status));
  const label = (o) => (platform.wa ? (o.wa === 'sent' ? 'Opened in WhatsApp' : 'Not sent yet') : L.statusLabel(o, now()));
  const ctx = { shop, menu, byId, status, cart: live, count, bill, add, setQty, setCart, me, setMe, loadMe, api, authed, go, back, tab, say, now, platform, putOrder, reorder, img, isActive, label, loadShop };
  const activeOrder = me.orders.find(isActive);
  const tabs = [['menu', 'Menu', 'menu'], ['offers', 'Offers', 'tag'], ['orders', 'Orders', 'bag'], ['you', 'You', 'user']];
  const base = stack.findLast((v) => tabs.some((t) => t[0] === v.n)).n;
  const over = tabs.some((t) => t[0] === view.n) ? null : view;
  const cartBill = count ? bill() : null;

  return <div class="app">
    {platform.demo && !platform.embedded && <p class="demo-bar">Preview. Orders placed here do not reach the kitchen.</p>}
    {loadErr && <p class="net-bar" role="status">{loadErr}</p>}
    <main class="scroll" key={base} inert={!!over}>
      {base === 'menu' && <Menu {...ctx} activeOrder={activeOrder} />}
      {base === 'offers' && <Offers {...ctx} />}
      {base === 'orders' && <Orders {...ctx} />}
      {base === 'you' && <You {...ctx} />}
    </main>
    <div class="dock" inert={!!over}>
      {count > 0 && <button class="cartbar" onClick={() => go('cart')}><span><b>{count} {count > 1 ? 'items' : 'item'}</b><small>{cartBill?.discount ? `${money(cartBill.discount)} off with ${cartBill.offer.code}` : money(cartBill?.subtotal || 0)}</small></span><strong>View cart <Icon n="right" s={18} /></strong></button>}
      <nav class="tabs" aria-label="Main">{tabs.map(([id, t, ic]) => <button key={id} class={base === id ? 'on' : ''} aria-current={base === id ? 'page' : undefined} onClick={() => tab(id)}><Icon n={ic} /><span>{t}</span>{id === 'orders' && activeOrder && <i class="dot" aria-label="Order in progress" />}</button>)}</nav>
    </div>
    {over?.n === 'dish' && <Dish {...ctx} it={byId.get(over.id)} key={over.id} />}
    {over?.n === 'cart' && <Cart {...ctx} gone={gone} clearGone={() => setCart(live)} />}
    {over?.n === 'checkout' && <Checkout {...ctx} />}
    {over?.n === 'order' && (platform.wa ? <OrderWa {...ctx} id={over.id} /> : <Order {...ctx} id={over.id} fresh={over.fresh} />)}
    {over?.n === 'bill' && <Sheet title="Your bill" onClose={back}><Bill o={me.orders.find((o) => o.id === over.id)} biz={shop.settings.business} logo={img('/img/logo.webp')} /></Sheet>}
    {over?.n === 'address' && <AddressSheet {...ctx} edit={over.edit} />}
    {toast && <div class={'toast ' + toast.kind} role="status" key={toast.id}>{toast.t}</div>}
  </div>;
}

/* ================= Menu ================= */
function Menu({ shop, menu, status, me, cart, go, tab, add, setQty, img, reorder, activeOrder, count, now, platform, label }) {
  const [q, setQ] = useState(''), [veg, setVeg] = useState(false), [on, setOn] = useState('degchi');
  const box = useRef(), chips = useRef();
  const term = q.trim().toLowerCase();
  const show = menu.filter((m) => (!veg || m.diet === 'veg') && (!term || (m.name + ' ' + m.desc).toLowerCase().includes(term)));
  const secs = shop.sections.map((s) => ({ ...s, items: show.filter((m) => m.section === s.id).sort((a, b) => b.available - a.available) })).filter((s) => s.items.length);
  const last = me.orders.find((o) => (platform.wa ? o.wa === 'sent' : o.status === 'delivered'));
  const low = Math.min(...menu.filter((m) => m.section === 'degchi' && m.available).map((m) => m.price));
  useEffect(() => {
    const root = box.current.closest('.scroll');
    const f = () => { let c = secs[0]?.id; for (const el of box.current.querySelectorAll('[data-sec]')) if (el.getBoundingClientRect().top - root.getBoundingClientRect().top < 150) c = el.dataset.sec; if (c) setOn(c); };
    root.addEventListener('scroll', f, { passive: true }); return () => root.removeEventListener('scroll', f);
  }, [secs.length]);
  useEffect(() => { const c = chips.current, b = c?.querySelector('.on'); if (b) c.scrollTo({ left: b.offsetLeft - 60, behavior: 'smooth' }); }, [on]);
  const jump = (id) => { const root = box.current.closest('.scroll'), el = box.current.querySelector(`[data-sec="${id}"]`); root.scrollTo({ top: root.scrollTop + el.getBoundingClientRect().top - root.getBoundingClientRect().top - 112, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); };
  const first = shop.settings.offers.find((o) => o.firstOnly && o.auto);
  return <div ref={box}>
    <header class="hero">
      <img class="hero-pic" src={img('/img/hero.webp')} alt="Chicken dum biryani in a copper degchi, steam rising" width="900" height="900" />
      <div class="hero-top"><img src={img('/img/logo.webp')} alt="Rangat Biryani" width="92" height="61" /><span class={'open ' + (status.open ? 'yes' : 'no')}><i />{status.text}</span></div>
      <div class="hero-copy"><h1>The color of <em>real</em> biryani</h1><p>Chicken dum biryani from {money(low)}. Free delivery within {shop.settings.delivery.bands.find((b) => !b.base && !b.perKm)?.max ?? 1} km.</p></div>
    </header>
    {activeOrder && <button class="strip live" onClick={() => go('order', { id: activeOrder.id })}><Icon n="flame" /><span><b>{label(activeOrder)}</b><small>Order {activeOrder.no}</small></span><Icon n="right" s={18} /></button>}
    {!activeOrder && last && !term && <button class="strip" onClick={() => reorder(last)}><Icon n="repeat" /><span><b>Order it again</b><small>{last.lines.map((l) => `${l.qty} ${l.name}`).join(', ')}</small></span><Icon n="right" s={18} /></button>}
    {me.first && first && !activeOrder && <button class="strip" onClick={() => tab('offers')}><Icon n="tag" /><span><b>{first.title}</b><small>{first.code}. On orders of {money(first.min)} or more{first.excludeCombos ? ', not on combos' : ''}.</small></span><Icon n="right" s={18} /></button>}
    <Rangat img={img} />
    <div class="finder">
      <div class="searchrow"><label class="search"><Icon n="search" s={19} /><input type="search" placeholder="Search the menu" aria-label="Search the menu" value={q} onInput={(e) => setQ(e.target.value)} /></label>
        <button class={'vegonly' + (veg ? ' on' : '')} aria-pressed={veg} onClick={() => setVeg(!veg)}><Diet d="veg" />Veg</button></div>
      <div class="chips" ref={chips} role="navigation" aria-label="Menu sections">{secs.map((s) => <button key={s.id} class={on === s.id ? 'on' : ''} onClick={() => jump(s.id)}>{s.name.replace('From the ', '').replace('Rangat ', '').replace(' & Extras', '')}</button>)}</div>
    </div>
    {!secs.length && <div class="empty"><h2>Nothing matches</h2><p>{veg ? 'Try turning off the veg filter, or a different word.' : 'Try a different word, like biryani, egg or maggi.'}</p><button class="btn ghost" onClick={() => { setQ(''); setVeg(false); }}>Show the full menu</button></div>}
    {secs.map((s) => <section key={s.id} data-sec={s.id} class={'sec ' + (s.id === 'degchi' || s.id === 'combos' ? 'grand' : s.compact ? 'compact' : '')}>
      <h2>{s.name}</h2>{s.note && <p class="secnote">{s.note}</p>}
      <div class="dishes">{s.items.map((it) => <DishCard key={it.id} {...{ it, cart, go, add, setQty, img }} big={s.id === 'degchi' || s.id === 'combos'} />)}</div>
    </section>)}
    <footer class="foot"><Crown s={30} /><p>A home kitchen in Uttam Nagar. Fresh dum every evening, never reheated.</p><p><small>FSSAI {shop.settings.business.fssai}</small></p></footer>
    <div style={{ height: count ? '150px' : '84px' }} />
  </div>;
}
const PROMISES = [['dum', 'Authentic dum', 'About two hours, sealed and slow.'], ['fresh', 'Never reheated', 'Fresh dum every evening.'], ['ingredients', 'Pure ingredients', 'Real spices and real saffron.'], ['aroma', 'Rich aroma', 'Opened at your table.']];
function Rangat({ img }) {
  const [r, setR] = useState(62);
  return <section class="rangat" aria-label="Our rangat">
    <div class="rg-top"><div><blockquote>“Agar rangat nahi, toh biryani nahi.”</blockquote><p>Rangat is the amber colour that rice takes on under a slow, sealed dum.</p></div>
      <div class="rg-pot" style={`--r:${r}%`}><img src={img('/img/hero.webp')} alt="" width="900" height="900" /><img class="pale" src={img('/img/hero.webp')} alt="" width="900" height="900" /><i /></div></div>
    <label><span>Drag to bring the rangat in</span><input type="range" min="0" max="100" value={r} aria-valuetext={`${r}% rangat`} onInput={(e) => setR(Number(e.target.value))} /></label>
    <ul class="promises" tabIndex={0} aria-label="Our promises">{PROMISES.map(([k, t, d]) => <li key={k}><img src={img(`/img/promise-${k}.webp`)} alt="" loading="lazy" decoding="async" /><div><b>{t}</b><small>{d}</small></div></li>)}</ul>
  </section>;
}
const fast = (it) => !it.variants.length && !it.choices.length && !it.addons.length && !it.leaveOut.length;
function DishCard({ it, cart, go, add, setQty, img, big }) {
  const mine = cart.map((l, i) => [l, i]).filter(([l]) => l.item === it.id), q = mine.reduce((s, [l]) => s + l.qty, 0);
  const open = () => go('dish', { id: it.id });
  const plus = () => (fast(it) ? add({ item: it.id, qty: 1 }) : open());
  const minus = () => (mine.length > 1 ? go('cart') : setQty(mine[0][1], mine[0][0].qty - 1));
  return <article class={'dish' + (big ? ' big' : '') + (it.available ? '' : ' off')}>
    <button class="pic" onClick={open} tabIndex={-1} aria-hidden="true">{it.img ? <img src={img(it.img)} alt="" width="780" height="560" loading="lazy" decoding="async" /> : <span class="nopic"><Crown s={36} /></span>}{it.tag && <span class="tag">{it.tag}</span>}</button>
    <div class="txt"><h3><button onClick={open}><Diet d={it.diet} /> {it.name}</button></h3>
      {it.desc && <p>{it.desc}</p>}
      <div class="row"><span class="price">{it.variants.length > 0 && <small>from </small>}{money(it.variants.length ? Math.min(...it.variants.map((v) => v.price)) : it.price)}{it.serves && <small class="serves">Serves {it.serves}</small>}</span>
        {!it.available ? <span class="sold">Sold out</span> : q ? <Stepper q={q} onMinus={minus} onPlus={plus} label={it.name} small={mine.length > 1 || undefined} /> : <button class="btn add" onClick={plus} aria-label={`Add ${it.name}`}>Add</button>}</div></div>
  </article>;
}

function Dish({ it, byId, add, back, say, img }) {
  const [variant, setV] = useState(it?.variants[0]?.id), [choices, setC] = useState({}), [ad, setAd] = useState({}), [lo, setLo] = useState([]), [note, setNote] = useState(''), [qty, setQty] = useState(1), [err, setErr] = useState('');
  if (!it) { back(); return null; }
  const addons = it.addons.map((id) => byId.get(id)).filter((a) => a?.available);
  const line = { item: it.id, qty, ...(it.variants.length ? { variant } : {}), choices, addons: Object.entries(ad).filter(([, n]) => n).map(([id, n]) => ({ id, qty: n })), leaveOut: lo, note: note.trim() };
  const unit = (it.variants.find((v) => v.id === variant)?.price ?? it.price) + line.addons.reduce((s, a) => s + byId.get(a.id).price * a.qty, 0);
  const ok = () => { const miss = it.choices.find((c) => !choices[c.id]); if (miss) return setErr(`Please choose: ${miss.name.toLowerCase()}`); add(line); back(); };
  return <Sheet title={it.name} onClose={back} cls="dishsheet" foot={it.available ? <><Stepper q={qty} small label={it.name} onMinus={() => setQty(Math.max(1, qty - 1))} onPlus={() => setQty(Math.min(50, qty + 1))} /><button class="btn wide" onClick={ok}>Add, {money(unit * qty)}</button></> : <p class="sold">Sold out for now</p>}>
    {it.img && <img class="dishpic" src={img(it.variants.find((v) => v.id === variant)?.img || it.img)} alt={it.name} width="780" height="560" />}
    <p class="lead"><Diet d={it.diet} /> {it.desc}{it.serves && !it.variants.length && ` Serves ${it.serves}.`}</p>
    {it.variants.length > 0 && <fieldset><legend>Size</legend>{it.variants.map((v) => <label class="opt" key={v.id}><input type="radio" name="v" checked={variant === v.id} onChange={() => setV(v.id)} /><span><b>{v.name}</b><small>{v.detail}{v.serves && `, serves ${v.serves}`}</small></span><em>{money(v.price)}</em></label>)}</fieldset>}
    {it.choices.map((c) => <fieldset key={c.id}><legend>{c.name}</legend><div class="pills">{c.options.map((o) => <label key={o}><input type="radio" name={c.id} checked={choices[c.id] === o} onChange={() => { setC({ ...choices, [c.id]: o }); setErr(''); }} /><span>{o}</span></label>)}</div></fieldset>)}
    {err && <p class="err" role="alert"><Icon n="info" s={16} /> {err}</p>}
    {addons.length > 0 && <fieldset><legend>Add something extra</legend>{addons.map((a) => <div class="opt" key={a.id}><Diet d={a.diet} /><span><b>{a.name}</b><small>{money(a.price)}</small></span>{ad[a.id] ? <Stepper small q={ad[a.id]} label={a.name} onMinus={() => setAd({ ...ad, [a.id]: ad[a.id] - 1 })} onPlus={() => setAd({ ...ad, [a.id]: Math.min(20, ad[a.id] + 1) })} /> : <button class="btn add" onClick={() => setAd({ ...ad, [a.id]: 1 })} aria-label={`Add ${a.name}`}>Add</button>}</div>)}</fieldset>}
    {it.leaveOut.length > 0 && <fieldset><legend>Leave something out</legend><div class="pills">{it.leaveOut.map((x) => <label key={x}><input type="checkbox" checked={lo.includes(x)} onChange={() => setLo(lo.includes(x) ? lo.filter((y) => y !== x) : [...lo, x])} /><span>{x}</span></label>)}</div></fieldset>}
    <Field label="Note for the kitchen (optional)"><input type="text" maxLength={120} value={note} onInput={(e) => setNote(e.target.value)} /></Field>
  </Sheet>;
}

/* ================= Cart ================= */
function Cart({ cart, menu, byId, bill, setQty, add, back, go, tab, gone, clearGone, img, status }) {
  useEffect(() => { if (gone) return () => clearGone(); }, []);
  const b = cart.length ? bill() : null;
  const has = (id) => cart.some((l) => l.item === id);
  const biryani = b?.lines.some((l) => byId.get(l.item)?.section === 'degchi' || l.item === 'egg-biryani');
  const more = [...(biryani ? ['boiled-egg'] : []), 'gulab-jamun', 'cold-drink', 'seekh-kebab'].map((i) => byId.get(i)).filter((m) => m?.available && !has(m.id));
  return <Sheet title="Your cart" onClose={back} full foot={b && <button class="btn wide" onClick={() => go('checkout')}>{status.open ? 'Continue' : 'Choose a delivery time'}, {money(b.total)}</button>}>
    {gone > 0 && <p class="notice"><Icon n="info" s={18} /> {gone > 1 ? 'Some dishes' : 'A dish'} in your cart sold out, so we took {gone > 1 ? 'them' : 'it'} out.</p>}
    {!b ? <div class="empty"><Crown s={44} /><h2>Your cart is empty</h2><p>Start with something from the degchi.</p><button class="btn" onClick={() => tab('menu')}>See the menu</button></div> : <>
      <ul class="lines">{b.lines.map((l, i) => <li key={i}><Diet d={byId.get(l.item).diet} /><div><b>{l.name}</b>{L.describeLine(l) && <small>{L.describeLine(l)}</small>}<span class="price">{money(l.total)}</span></div><Stepper q={l.qty} label={l.name} onMinus={() => setQty(i, l.qty - 1)} onPlus={() => setQty(i, l.qty + 1)} /></li>)}</ul>
      {more.length > 0 && <><h3 class="mini">Goes well with it</h3><div class="more">{more.map((m) => <button key={m.id} onClick={() => (fast(m) ? add({ item: m.id, qty: 1 }) : go('dish', { id: m.id }))} aria-label={`Add ${m.name}, ${money(m.price)}`}><img src={img(m.img)} alt="" width="120" height="86" loading="lazy" /><b>{m.name}</b><small>{money(m.price)}</small><Icon n="plus" s={18} /></button>)}</div></>}
      {b.offerNote && <p class="notice"><Icon n="tag" s={18} /> {b.offerNote}</p>}
      {b.offer && <p class="notice good"><Icon n="check" s={18} /> {b.offer.code} applied. You save {money(b.discount)}.</p>}
      <dl class="sums"><div><dt>Items</dt><dd>{money(b.subtotal)}</dd></div>{b.discount > 0 && <div class="cut"><dt>{b.offer.code}</dt><dd>-{money(b.discount)}</dd></div>}<div><dt>Delivery</dt><dd><small>Worked out at the next step</small></dd></div></dl></>}
  </Sheet>;
}

/* ================= Checkout ================= */
function PlacePicker({ shop, place, onPick, platform, error }) {
  const [busy, setBusy] = useState(false), [why, setWhy] = useState('');
  const here = async () => { setBusy(true); setWhy(''); try { onPick(await platform.locate()); } catch { setWhy('We could not get your location. Please choose your area below.'); } setBusy(false); };
  const d = L.deliveryFor(shop.settings, L.locate(shop.settings, place));
  return <div class="place">
    <button type="button" class="btn ghost wide" onClick={here} disabled={busy}><Icon n="target" s={19} /> {busy ? 'Finding you' : place?.lat != null ? 'Location set. Update it' : 'Use my current location'}</button>
    {why && <p class="err" role="alert">{why}</p>}
    <Field label="Or choose your area" error={error}><select value={place?.area || ''} onChange={(e) => e.target.value && onPick({ area: e.target.value })}><option value="">{place?.lat != null ? 'Using your current location' : 'Select area'}</option>{shop.settings.delivery.areas.map((a) => <option key={a.name}>{a.name}</option>)}</select></Field>
    {d && (d.ok ? <p class="notice good"><Icon n="pin" s={18} /> {d.fee ? `${d.km.toFixed(1)} km away. Delivery ${money(d.fee)} by ${d.by}.` : `${d.km.toFixed(1)} km away. Delivery is free.`}</p> : <p class="notice"><Icon n="info" s={18} /> That is outside our delivery area. Call {shop.settings.business.phone} and we will try to help.</p>)}
  </div>;
}
function Checkout(c) {
  const { shop, me, bill, cart, back, tab, say, now, platform, authed, api, setCart, setMe, putOrder, loadMe, status } = c;
  const saved = useMemo(() => store.get('draft', {}), []);
  const a0 = me.addresses[0];
  const [f, setF] = useState({ name: me.name || saved.name || '', phone: me.phone || saved.phone || '', addr: a0 || { line: '', landmark: '', label: 'Home', ...saved.addr }, isNew: !a0, when: status.open ? 'now' : 'later', slot: null, pay: saved.pay || 'upi', code: '', note: '' });
  const [err, setErr] = useState({}), [busy, setBusy] = useState(false), [first, setFirst] = useState(me.first), [codeIn, setCodeIn] = useState(''), [codeMsg, setCodeMsg] = useState('');
  const idem = useRef(crypto.randomUUID?.() || String(Math.random()).slice(2) + Date.now());
  const body = useRef();
  const set = (x) => { setF((o) => ({ ...o, ...x })); setErr({}); };
  useEffect(() => { store.set('draft', { name: f.name, phone: f.phone, pay: f.pay, addr: f.isNew ? f.addr : undefined }); }, [f]);
  const p10 = L.phone10(f.phone);
  useEffect(() => { if (!p10 || !cart.length) return; let on = true; api('POST', '/quote', { lines: cart, phone: p10 }).then((r) => on && setFirst(r.isFirst)).catch(() => {}); return () => { on = false; }; }, [p10]);
  if (!cart.length) return <Sheet title="Checkout" full onClose={back}><div class="empty"><h2>Your cart is empty</h2><button class="btn" onClick={() => tab('menu')}>See the menu</button></div></Sheet>;
  const place = f.addr.lat != null ? { lat: f.addr.lat, lng: f.addr.lng } : f.addr.area ? { area: f.addr.area } : null;
  const b = bill({ place, code: f.code, isFirst: first });
  const slots = L.slots(shop.settings, now(), b.subtotal), slow = b.lines.find((l) => l.leadMins);
  const canNow = status.open && !slow;
  const when = canNow ? f.when : 'later';
  const days = [...new Set(slots.map((s) => L.dayLabel(s, now())))];
  const slot = slots.includes(f.slot) ? f.slot : null, day = f.day && days.includes(f.day) ? f.day : days[0];
  const pays = [['upi', 'UPI on delivery', 'Scan and pay when it arrives'], ['cash', 'Cash on delivery', ''], ...(shop.online ? [['online', 'Pay now', 'UPI, card or netbanking']] : [])];

  const applyCode = () => { const k = codeIn.trim().toUpperCase(); if (!k) return; const t = bill({ place, code: k, isFirst: first }); if (t.offer) { set({ code: k }); setCodeMsg(''); } else setCodeMsg(t.offerNote); };
  const fail = (e) => { setErr(e); requestAnimationFrame(() => body.current?.querySelector('.bad, .err')?.scrollIntoView({ block: 'center', behavior: 'smooth' })); };
  async function submit() {
    const e = {};
    if (f.name.trim().length < 2) e.name = 'Please enter your name.';
    if (!p10) e.phone = 'Please enter a valid 10-digit mobile number.';
    if (!place) e.place = 'Please set your location.';
    if (f.addr.line.trim().length < 4) e.line = 'Please add your flat or house number and street.';
    if (when === 'later' && !slot) e.slot = 'Please pick a delivery time.';
    if (place && !b.delivery.ok) e.place = 'This is outside our delivery area.';
    if (Object.keys(e).length) return fail(e);
    setBusy(true);
    try {
      const r = await authed('POST', '/orders', { idem: idem.current, name: f.name, phone: p10, address: f.addr, payMode: f.pay, slot: when === 'later' ? slot : null, lines: cart, code: f.code, note: f.note, expected: b.total });
      setCart([]); putOrder(r.order); loadMe();
      c.tab('orders'); c.go('order', { id: r.order.id, fresh: true });
      if (r.pay) payNow({ ...c, r });
      else if (r.payError) say(r.payError, 'bad');
    } catch (x) {
      if (x.status >= 400 && x.status < 500) idem.current = crypto.randomUUID?.() || String(Math.random()).slice(2) + Date.now();
      if (x.body?.field) fail({ [x.body.field]: x.message }); else { if (['total', 'sold_out', 'paused', 'closed'].includes(x.body?.code)) c.loadShop(); if (x.body?.code === 'total') { api('POST', '/quote', { lines: cart, phone: p10 }).then((q) => setFirst(q.isFirst)).catch(() => {}); } fail({ top: x.message }); }
      setBusy(false);
    }
  }
  return <Sheet title="Checkout" full onClose={back} foot={<button class="btn wide" onClick={submit} disabled={busy}>{busy ? 'Placing your order' : `${platform.wa ? 'Continue to WhatsApp' : f.pay === 'online' ? 'Pay and order' : 'Place order'}, ${money(b.total)}`}</button>}>
    <div ref={body} class="co">
      {err.top && <p class="err" role="alert"><Icon n="info" s={17} /> {err.top}</p>}
      <section><h3>Deliver to</h3>
        {me.addresses.length > 0 && <div class="addrs">{me.addresses.map((a) => <label class="opt" key={a.id}><input type="radio" name="addr" checked={!f.isNew && f.addr.id === a.id} onChange={() => set({ addr: a, isNew: false })} /><span><b>{a.label}</b><small>{a.line}{a.landmark && `, ${a.landmark}`}</small></span></label>)}
          <label class="opt"><input type="radio" name="addr" checked={f.isNew} onChange={() => set({ addr: { line: '', landmark: '', label: 'Home' }, isNew: true })} /><span><b>A new address</b></span></label></div>}
        {f.isNew && <AddressFields {...{ shop, platform, err }} a={f.addr} set={(x) => set({ addr: { ...f.addr, ...x } })} />}
        {!f.isNew && b.delivery && <p class={'notice' + (b.delivery.ok ? ' good' : '')}><Icon n="pin" s={18} /> {!b.delivery.ok ? 'This is outside our delivery area.' : b.deliveryFee ? `Delivery ${money(b.deliveryFee)} for ${b.delivery.km.toFixed(1)} km.` : 'Delivery is free.'}</p>}
        {!f.isNew && err.place && <p class="err" role="alert">{err.place}</p>}
      </section>
      <section><h3>Your details</h3>
        <Field label="Name" error={err.name}><input type="text" autocomplete="name" value={f.name} maxLength={60} onInput={(e) => set({ name: e.target.value })} /></Field>
        <Field label="Mobile number" error={err.phone} hint="We call only about this order."><input type="tel" inputMode="numeric" autocomplete="tel-national" value={f.phone} maxLength={16} onInput={(e) => set({ phone: e.target.value })} /></Field>
      </section>
      <section><h3>When</h3>
        {!status.open && <p class="notice"><Icon n="clock" s={18} /> {status.text}. You can order now for later.</p>}
        {status.open && slow && <p class="notice"><Icon n="clock" s={18} /> {slow.name} needs about {slow.leadMins / 60} hours of fresh dum. Please pick a time.</p>}
        {canNow && <div class="pills"><label><input type="radio" name="when" checked={when === 'now'} onChange={() => set({ when: 'now' })} /><span>As soon as it is ready</span></label><label><input type="radio" name="when" checked={when === 'later'} onChange={() => set({ when: 'later' })} /><span>Pick a time</span></label></div>}
        {when === 'now' && <p class="hint">{platform.wa ? 'The kitchen confirms your delivery time on WhatsApp.' : 'The kitchen confirms your delivery time as soon as it accepts the order.'}</p>}
        {when === 'later' && (slots.length ? <><div class="pills">{days.map((d) => <label key={d}><input type="radio" name="day" checked={day === d} onChange={() => set({ day: d, slot: null })} /><span>{d}</span></label>)}</div>
          <div class={'pills times' + (err.slot ? ' bad' : '')}>{slots.filter((s) => L.dayLabel(s, now()) === day).map((s) => <label key={s}><input type="radio" name="slot" checked={slot === s} onChange={() => set({ slot: s })} /><span>{L.timeLabel(s)}</span></label>)}</div>
          {b.subtotal < shop.settings.hours.advanceMin && <p class="hint">Deliveries before {L.clock(L.toMins(shop.settings.hours.open))} open up at {money(shop.settings.hours.advanceMin)} or more.</p>}</> : <p class="notice">No delivery times are open right now. Please call us.</p>)}
        {err.slot && <p class="err" role="alert">{err.slot}</p>}
      </section>
      <section><h3>Pay with</h3><div class={err.pay ? 'bad' : ''}>{pays.map(([id, t, d]) => <label class="opt" key={id}><input type="radio" name="pay" checked={f.pay === id} onChange={() => set({ pay: id })} /><span><b>{t}</b>{d && <small>{d}</small>}</span></label>)}</div></section>
      <section><h3>Offer</h3>
        {b.offer ? <p class="notice good"><Icon n="check" s={18} /><span>{b.offer.code} saves you {money(b.discount)}</span>{f.code && <button class="link" onClick={() => { set({ code: '' }); setCodeIn(''); }}>Remove</button>}</p> : b.offerNote && <p class="notice"><Icon n="tag" s={18} /> {b.offerNote}</p>}
        {!b.offer && <><div class="coderow"><input type="text" aria-label="Offer code" placeholder="Offer code" value={codeIn} autocapitalize="characters" onInput={(e) => { setCodeIn(e.target.value); setCodeMsg(''); }} /><button class="btn ghost" onClick={applyCode}>Apply</button></div>{codeMsg && <p class="err" role="alert">{codeMsg}</p>}</>}
      </section>
      <section><h3>Bill</h3><Sums b={b} /><Field label="Note for delivery (optional)"><input type="text" maxLength={200} value={f.note} onInput={(e) => set({ note: e.target.value })} /></Field></section>
    </div>
  </Sheet>;
}
function AddressFields({ shop, platform, a, set, err }) {
  return <><PlacePicker shop={shop} platform={platform} place={a.lat != null ? { lat: a.lat, lng: a.lng } : a.area ? { area: a.area } : null} onPick={(p) => set({ lat: undefined, lng: undefined, area: undefined, ...p })} error={err.place} />
    <Field label="Flat or house number, street" error={err.line}><input type="text" autocomplete="street-address" maxLength={160} value={a.line} onInput={(e) => set({ line: e.target.value })} /></Field>
    <Field label="Landmark (optional)"><input type="text" maxLength={100} value={a.landmark} onInput={(e) => set({ landmark: e.target.value })} /></Field>
    <div class="pills" role="group" aria-label="Save as">{['Home', 'Work', 'Other'].map((l) => <label key={l}><input type="radio" name="label" checked={a.label === l} onChange={() => set({ label: l })} /><span>{l}</span></label>)}</div></>;
}
function AddressSheet({ shop, platform, me, setMe, authed, back, say, edit }) {
  const old = me.addresses.find((a) => a.id === edit);
  const [a, setA] = useState(old || { line: '', landmark: '', label: 'Home' }), [err, setErr] = useState({}), [busy, setBusy] = useState(false);
  const save = async (list, msg) => { setBusy(true); try { const r = await authed('POST', '/me', { addresses: list }); setMe((m) => ({ ...m, ...r })); back(); say(msg); } catch (e) { setErr({ [e.body.field || 'line']: e.message }); setBusy(false); } };
  return <Sheet title={old ? 'Edit address' : 'Add an address'} onClose={back} full foot={<button class="btn wide" disabled={busy} onClick={() => save(old ? me.addresses.map((x) => x.id === edit ? a : x) : [...me.addresses, a], 'Address saved')}>Save address</button>}>
    <AddressFields {...{ shop, platform, a, err }} set={(x) => { setA({ ...a, ...x }); setErr({}); }} />
    {old && <button class="link danger" onClick={() => save(me.addresses.filter((x) => x.id !== edit), 'Address removed')}>Remove this address</button>}
  </Sheet>;
}
async function payNow({ r, platform, api, authed, putOrder, say }) {
  try {
    const res = await platform.pay(r.pay, r.order);
    if (res) return putOrder(await authed('POST', `/orders/${r.order.id}/verify`, res));
    const o = await api('GET', `/orders/${r.order.id}`); putOrder(o);
    if (o.status === 'awaiting_payment') say('We have not received the payment yet. If money was taken, this will update shortly.', 'bad');
  } catch (e) { say(e.status != null ? e.message : 'The payment was not completed. Your order is saved below.', 'bad'); }
}

/* ================= Orders ================= */
function Order(c) {
  const { id, me, back, go, authed, api, putOrder, say, now, shop, platform, reorder, fresh } = c;
  const o = me.orders.find((x) => x.id === id), [busy, setBusy] = useState(false), [ask, setAsk] = useState(false), [stars, setStars] = useState(0), [fb, setFb] = useState('');
  const act = async (path, body, msg) => { setBusy(true); try { const r = await authed('POST', `/orders/${id}${path}`, body || {}); const n = r.order || r; putOrder(n); if (msg) say(msg); setBusy(false); return r; } catch (e) { say(e.message, 'bad'); setBusy(false); } };
  L.usePoll(async () => { if (o && ACTIVE.includes(o.status)) try { putOrder(await api('GET', `/orders/${id}`)); } catch { /* next tick tries again */ } }, platform.demo ? 1200 : 10000, [id, o?.status]);
  const was = useRef(o?.status); useEffect(() => { if (was.current === 'awaiting_payment' && o?.status === 'placed') platform.paid?.(); was.current = o?.status; }, [o?.status]);
  L.useTick(15000);
  if (!o) return <Sheet title="Order" full onClose={back}><p>We could not find this order.</p></Sheet>;
  const biz = shop.settings.business, tel = 'tel:+91' + biz.phone;
  const wa = `https://wa.me/91${biz.phone}?text=${encodeURIComponent(`Hi Rangat, about order ${o.no}: `)}`;
  const head = { awaiting_payment: 'Waiting for your payment', placed: 'We have your order', cooking: L.isBooked(o, now()) ? 'Your order is confirmed' : 'Your order is on dum', out: 'On its way to you', delivered: 'The rangat has arrived', cancelled: 'This order was cancelled', expired: 'Payment was not completed' }[o.status];
  const mins = o.eta ? Math.ceil((o.eta - now()) / 60000) : 0;
  const sub = {
    awaiting_payment: 'We send it to the kitchen once the payment is confirmed.',
    placed: o.slot ? `For ${L.whenLabel(o.slot, now())}. The kitchen will confirm shortly.` : 'The kitchen will confirm your delivery time shortly.',
    cooking: o.slot ? `Arriving ${L.whenLabel(o.slot, now()).replace('Today, ', 'today at ').replace(', ', ' at ')}` : mins > 1 ? `Arriving in about ${mins} minutes` : 'Arriving very soon',
    out: o.rider?.name ? `${o.rider.name} is bringing your food.` : 'Please keep your phone close.', delivered: 'Enjoy your meal.',
    cancelled: o.reason, expired: 'The order did not go to the kitchen. If money was taken, it will be refunded.',
  }[o.status];
  return <Sheet title={`Order ${o.no}`} full onClose={back} cls="ordersheet">
    <div class="trackhead"><Tracker o={o} now={now()} /><h3 class="bigline" aria-live="polite">{head}</h3><p>{sub}</p></div>
    {o.status === 'awaiting_payment' && <div class="stack"><button class="btn wide" disabled={busy} onClick={async () => { const r = await act('/pay'); if (r?.pay) payNow({ ...c, r }); else if (r?.payError) say(r.payError, 'bad'); }}>Pay {money(o.total)} now</button><button class="btn ghost wide" disabled={busy} onClick={() => act('/cash', { payMode: 'upi' }, 'Changed to pay on delivery')}>Pay on delivery instead</button></div>}
    {o.refund && <p class="notice"><Icon n="info" s={18} /> {o.refund === 'sent' ? `${money(o.total)} has been sent back to you. Banks usually take 5 to 7 working days.` : 'Your refund is being arranged. Please call us if you need help.'}</p>}
    {o.status === 'out' && (o.rider?.phone || o.rider?.link) && <div class="stack two">{o.rider.phone && <a class="btn ghost" href={'tel:+91' + o.rider.phone}><Icon n="phone" s={18} /> Call rider</a>}{o.rider.link && <a class="btn ghost" href={o.rider.link} target="_blank" rel="noopener noreferrer"><Icon n="pin" s={18} /> Follow on map</a>}</div>}
    {o.status === 'delivered' && !o.rating && <div class="rate"><h3>How was it?</h3><div class="stars" role="radiogroup" aria-label="Rating">{[1, 2, 3, 4, 5].map((n) => <button key={n} role="radio" aria-checked={stars === n} aria-label={`${n} star${n > 1 ? 's' : ''}`} class={n <= stars ? 'on' : ''} onClick={() => setStars(n)}><Icon n="star" s={32} fill={n <= stars} /></button>)}</div>{stars > 0 && <><Field label={stars < 4 ? 'What should we fix?' : 'Tell us more (optional)'}><textarea rows="2" maxLength={500} value={fb} onInput={(e) => setFb(e.target.value)} /></Field><button class="btn wide" disabled={busy} onClick={() => act('/rate', { rating: stars, feedback: fb }, 'Thank you. The kitchen will read this.')}>Send</button></>}</div>}
    {o.rating && <p class="notice good"><Icon n="star" s={18} fill /> You rated this order {o.rating} out of 5.</p>}
    {fresh && o.status === 'placed' && shop.pushKey && platform.push && !store.get('push') && <button class="strip" onClick={async () => { try { await platform.push(c); store.set('push', 1); say('We will notify you about this order.'); } catch (e) { say(e.message, 'bad'); } }}><Icon n="bell" /><span><b>Notify me</b><small>When it is confirmed and on its way</small></span><Icon n="right" s={18} /></button>}
    <section class="odetail"><ul class="lines plain">{o.lines.map((l, i) => <li key={i}><div><b>{l.qty} x {l.name}</b>{L.describeLine(l) && <small>{L.describeLine(l)}</small>}</div><span>{money(l.total)}</span></li>)}</ul><Sums b={o.bill} total={o.total} /><p class="hint">{PAY[o.payMode]}{o.payMode !== 'online' && o.payStatus === 'paid' && ', paid'}{o.address && `. To ${o.address.line}`}</p></section>
    <div class="stack two"><button class="btn ghost" onClick={() => go('bill', { id })}>View bill</button>{!ACTIVE.includes(o.status) && <button class="btn" onClick={() => reorder(o)}>Order again</button>}<a class="btn ghost" href={tel}><Icon n="phone" s={18} /> Call us</a><a class="btn ghost" href={wa} target="_blank" rel="noopener noreferrer">WhatsApp us</a></div>
    {['placed', 'awaiting_payment'].includes(o.status) && (ask ? <div class="stack two confirm"><p>Cancel this order?</p><button class="btn ghost" onClick={() => setAsk(false)}>Keep it</button><button class="btn danger" disabled={busy} onClick={() => act('/cancel', {}, 'Order cancelled')}>Cancel order</button></div> : <button class="link danger" onClick={() => setAsk(true)}>Cancel this order</button>)}
  </Sheet>;
}
function Orders({ me, go, reorder, tab, loadMe, label, isActive }) {
  useEffect(() => { loadMe(); }, []);
  return <div class="page"><h1>Your orders</h1>{!me.orders.length ? <div class="empty"><Crown s={44} /><h2>No orders yet</h2><p>Your orders and bills will be kept here.</p><button class="btn" onClick={() => tab('menu')}>See the menu</button></div> :
    me.orders.map((o) => <article class="ocard" key={o.id}><button onClick={() => go('order', { id: o.id })}><span class={'st ' + o.status}>{label(o)}</span><b>{o.lines.map((l) => `${l.qty} ${l.name}`).join(', ')}</b><small>{dateLabel(o.placedAt)} · {o.no} · {money(o.total)}</small></button>{!isActive(o) && <button class="btn ghost" onClick={() => reorder(o)}><Icon n="repeat" s={18} /> Order again</button>}</article>)}<div style={{ height: '150px' }} /></div>;
}
/* ================= Offers ================= */
function Offers({ shop, me, menu, cart, go, add, setQty, img, tab }) {
  const combos = menu.filter((m) => m.combo);
  const offers = shop.settings.offers.filter((o) => !o.firstOnly || me.first);
  return <div class="page"><h1>Offers</h1>
    {offers.map((o) => <article class="coupon" key={o.code}><div><strong>{o.type === 'pct' ? `${o.value}%` : money(o.value)}</strong><span>off</span></div><div><h2>{o.title}</h2><p>{[o.min > 0 && `On ${money(o.min)} or more`, o.cap ? `Up to ${money(o.cap)}` : 'No upper limit', o.excludeCombos && 'Not on combos'].filter(Boolean).join('. ')}.</p><p class="code">{o.code}{o.auto && <small>Applied for you</small>}</p></div></article>)}
    {!offers.length && <p class="secnote">Our direct prices are already our lowest. No code needed.</p>}
    <section class="sec grand"><h2>Rangat Combos</h2><p class="secnote">About 25% below the same dishes bought separately.</p><div class="dishes">{combos.map((it) => <DishCard key={it.id} {...{ it, cart, go, add, setQty, img }} big />)}</div></section>
    <div style={{ height: '150px' }} /></div>;
}
/* ================= You ================= */
function You({ me, setMe, authed, api, go, say, shop, platform, setCart, tab }) {
  const [name, setName] = useState(me.name || ''), [phone, setPhone] = useState(me.phone || ''), [err, setErr] = useState({}), [ask, setAsk] = useState(false), [busy, setBusy] = useState(false);
  const biz = shop.settings.business, dirty = name !== (me.name || '') || phone !== (me.phone || '');
  const save = async () => { setBusy(true); try { const r = await authed('POST', '/me', { name, phone }); setMe((m) => ({ ...m, ...r })); setPhone(r.phone); say('Saved'); } catch (e) { setErr({ [e.body?.field || 'name']: e.message }); } setBusy(false); };
  const wipe = async () => { setBusy(true); try { if (store.get('token')) await api('POST', '/me/delete', {}); for (const k of ['token', 'me', 'cart', 'draft', 'push']) store.set(k, null); setCart([]); setMe({ name: '', phone: '', addresses: [], orders: [], first: true }); setName(''); setPhone(''); setAsk(false); say('Your data has been deleted.'); } catch (e) { say(e.message, 'bad'); } setBusy(false); };
  const link = (p) => platform.site + (platform.wa ? p.slice(1) + '.html' : p);
  return <div class="page"><h1>You</h1>
    <section class="card"><Field label="Name" error={err.name}><input type="text" autocomplete="name" value={name} maxLength={60} onInput={(e) => { setName(e.target.value); setErr({}); }} /></Field><Field label="Mobile number" error={err.phone}><input type="tel" inputMode="numeric" autocomplete="tel-national" value={phone} maxLength={16} onInput={(e) => { setPhone(e.target.value); setErr({}); }} /></Field>{dirty && <button class="btn wide" disabled={busy} onClick={save}>Save</button>}</section>
    <section class="card"><h2>Addresses</h2>{me.addresses.map((a) => <button class="rowbtn" key={a.id} onClick={() => go('address', { edit: a.id })}><Icon n="pin" /><span><b>{a.label}</b><small>{a.line}{a.landmark && `, ${a.landmark}`}</small></span><Icon n="right" s={18} /></button>)}<button class="rowbtn" onClick={() => go('address')}><Icon n="plus" /><span><b>Add an address</b></span></button></section>
    <section class="card"><h2>Talk to the kitchen</h2><a class="rowbtn" href={'tel:+91' + biz.phone}><Icon n="phone" /><span><b>Call {biz.phone}</b></span></a><a class="rowbtn" href={'https://wa.me/91' + biz.phone} target="_blank" rel="noopener noreferrer"><Icon n="info" /><span><b>Message on WhatsApp</b></span></a><p class="hint">{L.clock(L.toMins(shop.settings.hours.open))} to {L.clock(L.toMins(shop.settings.hours.close))}. Closed on {shop.settings.hours.closedDays.map((d) => L.DAYS[d]).join(', ') || 'no days'}.<br />{biz.address}<br />FSSAI {biz.fssai}</p></section>
    {platform.getApp && <section class="card"><h2>Get the app</h2>{/iPhone|iPad/.test(navigator.userAgent) ? <p class="hint">In Safari, tap Share, then Add to Home Screen.</p> : <a class="rowbtn" href="Rangat-Biryani.apk" download><Icon n="bag" /><span><b>Download for Android</b></span><Icon n="right" s={18} /></a>}</section>}
    <section class="card"><a class="rowbtn" href={link('/privacy')} target="_blank" rel="noopener"><span><b>Privacy</b></span><Icon n="right" s={18} /></a><a class="rowbtn" href={link('/terms')} target="_blank" rel="noopener"><span><b>Terms</b></span><Icon n="right" s={18} /></a><a class="rowbtn" href={link('/refunds')} target="_blank" rel="noopener"><span><b>Cancellations and refunds</b></span><Icon n="right" s={18} /></a>
      {ask ? <div class="confirm"><p>This deletes your name, number, addresses and order history {platform.wa ? 'from this phone. Messages you sent us stay in WhatsApp.' : 'from our records.'} It cannot be undone.</p><div class="stack two"><button class="btn ghost" onClick={() => setAsk(false)}>Keep my data</button><button class="btn danger" disabled={busy} onClick={wipe}>Delete it</button></div></div> : <button class="rowbtn danger" onClick={() => setAsk(true)}><span><b>Delete my data</b></span></button>}</section>
    <div style={{ height: '150px' }} /></div>;
}
