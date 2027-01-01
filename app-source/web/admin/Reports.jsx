import { useEffect, useMemo, useState } from 'preact/hooks';
import { Icon } from '../src/ui.jsx';
import { money, ist, istToMs, clock, describeLine, timeLabel } from '../src/lib.js';
import { dateLabel } from '../src/bill.jsx';
const RANGES = [['today', 'Today', 1], ['7', '7 days', 7], ['30', '30 days', 30], ['90', '90 days', 90]];
function save(name, rows) {
  // Stops a spreadsheet from running anything a customer typed as a formula.
  const cell = (v) => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + rows.map((r) => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv' })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
// Same 22 columns, in the same order, as the "Direct Orders" tab of the kitchen sheet.
const HEAD = ['Date', 'Time', 'Order ID', 'Customer Name', 'Phone (WhatsApp)', 'Address / Society', 'Source', 'Customer Type', 'Menu Items', 'Qty', 'Subtotal (List Price)', 'Discount %', 'Discount Rs (auto)', 'Delivery Charge', 'Net Total (auto)', 'Payment Mode', 'Payment Status', 'Delivered By', 'Delivery Cost Paid', 'Order Status', 'Feedback / Rating', 'Notes'];
export const sheetRow = (o) => [ist(o.placedAt).date, timeLabel(o.placedAt), o.no, o.name, o.phone, o.address ? [o.address.line, o.address.landmark, o.address.area].filter(Boolean).join(', ') : '', 'Rangat App', o.repeat ? 'Repeat' : 'New', o.lines.map((l) => `${l.name}${l.variantName ? ` ${l.variantName}` : ''}${l.qty > 1 ? ` x${l.qty}` : ''}${l.addons.length ? ` (${l.addons.map((a) => `+${a.qty} ${a.name}`).join(', ')})` : ''}`).join(', '), o.lines.reduce((s, l) => s + l.qty, 0), o.bill.subtotal, o.bill.discount ? `${+((o.bill.discount / o.bill.subtotal) * 100).toFixed(1)}%` : '0%', o.bill.discount, o.bill.deliveryFee, o.total, o.payMode === 'cash' ? 'Cash' : o.payMode === 'online' ? 'Online' : 'UPI', o.payStatus === 'paid' ? 'Paid' : 'Pending', o.rider?.name || o.bill.delivery?.by || '', '', o.status === 'delivered' ? 'Delivered' : o.status === 'cancelled' ? 'Cancelled' : 'In progress', [o.rating && `${o.rating}/5`, o.feedback].filter(Boolean).join(' '), [o.bill.offer && `${o.bill.offer.code} applied`, o.note].filter(Boolean).join(' | ')];
function useOrders(api, days, now) {
  const [d, setD] = useState(null), [e, setE] = useState('');
  useEffect(() => { setD(null); const end = istToMs(ist(now()).date, 0) + 864e5; api('GET', `/admin/report?from=${end - days * 864e5}&to=${end}`).then((r) => { setD(r.orders); setE(''); }).catch((x) => setE(x.message)); }, [days]);
  return [d, e];
}
const Bars = ({ rows, fmt = (x) => x }) => { const m = Math.max(1, ...rows.map((r) => r[1])); return <ul class="bars">{rows.map(([k, v, n]) => <li key={k}><span>{k}</span><i><b style={{ width: `${(v / m) * 100}%` }} /></i><em>{fmt(v, n)}</em></li>)}</ul>; };
export function Reports({ api, now, platform }) {
  const [r, setR] = useState('7'), days = RANGES.find((x) => x[0] === r)[2], [all, err] = useOrders(api, days, now);
  const s = useMemo(() => {
    if (!all) return null;
    const ok = all.filter((o) => o.status === 'delivered'), dish = {}, hour = {}, day = {};
    for (const o of ok) { for (const l of o.lines) { const k = l.name + (l.variantName ? ` ${l.variantName.split(' (')[0]}` : ''); (dish[k] ??= [0, 0]); dish[k][0] += l.qty; dish[k][1] += l.total; } const t = ist(o.placedAt); hour[Math.floor(t.mins / 60)] = (hour[Math.floor(t.mins / 60)] || 0) + 1; day[t.date] = (day[t.date] || 0) + o.total; }
    const rated = ok.filter((o) => o.rating), food = ok.reduce((a, o) => a + o.bill.subtotal - o.bill.discount, 0);
    return { ok, food, del: ok.reduce((a, o) => a + o.bill.deliveryFee, 0), disc: ok.reduce((a, o) => a + o.bill.discount, 0), newC: ok.filter((o) => !o.repeat).length, cancelled: all.filter((o) => o.status === 'cancelled').length, rating: rated.length ? (rated.reduce((a, o) => a + o.rating, 0) / rated.length).toFixed(1) : null, rated: rated.length, unpaid: ok.filter((o) => o.payStatus !== 'paid'), dish: Object.entries(dish).map(([k, v]) => [k, v[0], v[1]]).sort((a, b) => b[1] - a[1]).slice(0, 8), hour: Object.entries(hour).map(([h, n]) => [clock(h * 60), n, +h]).sort((a, b) => a[2] - b[2]), day: Object.entries(day).sort() };
  }, [all]);
  return <div class="pane"><header class="top"><h1>Reports</h1><div class="pills">{RANGES.map(([id, t]) => <label key={id}><input type="radio" name="range" checked={r === id} onChange={() => setR(id)} /><span>{t}</span></label>)}</div></header>
    {err ? <p class="err">{err}</p> : !s ? <p class="wait">Adding it up</p> : <>
      <p class="sub">App orders only. Delivered orders are counted as sales.</p>
      <dl class="kpis"><div><dt>Food sales</dt><dd>{money(s.food)}<small>after {money(s.disc)} in offers</small></dd></div><div><dt>Orders</dt><dd>{s.ok.length}<small>{s.cancelled} cancelled</small></dd></div><div><dt>Average order</dt><dd>{money(s.ok.length ? Math.round(s.food / s.ok.length) : 0)}<small>food only</small></dd></div><div><dt>First-time / repeat</dt><dd>{s.newC} / {s.ok.length - s.newC}<small>orders</small></dd></div><div><dt>Delivery collected</dt><dd>{money(s.del)}<small>before paying riders</small></dd></div><div><dt>Rating</dt><dd>{s.rating || 'None yet'}<small>{s.rated} rated</small></dd></div></dl>
      {s.unpaid.length > 0 && <p class="notice"><Icon n="info" s={18} /> <span>{s.unpaid.length} delivered {s.unpaid.length > 1 ? 'orders are' : 'order is'} not marked paid: {money(s.unpaid.reduce((a, o) => a + o.total, 0))}. {s.unpaid.slice(0, 5).map((o) => o.no).join(', ')}</span></p>}
      {s.ok.length > 0 ? <div class="charts"><section><h2>Most ordered</h2><Bars rows={s.dish} fmt={(v, t) => `${v}, ${money(t)}`} /></section><section><h2>Orders by hour</h2><Bars rows={s.hour} /></section>{days > 1 && <section><h2>Sales by day</h2><Bars rows={s.day.slice(-14).map(([d, v]) => [dateLabel(istToMs(d, 60)).replace(/ \d{4}$/, ''), v])} fmt={(v) => money(v)} /></section>}</div> : <p class="none">No delivered orders in this period.</p>}
      {!platform.demo && <div class="export"><button class="btn ghost" disabled={!all.length} onClick={() => save(`rangat-app-orders-${ist(now()).date}.csv`, [HEAD, ...[...all].reverse().map(sheetRow)])}><Icon n="down" s={18} /> Download for the kitchen sheet</button><small>The columns match your Direct Orders tab, so you can paste the rows straight in.</small></div>}</>}
  </div>;
}
export function Customers({ api, now }) {
  const [all, err] = useOrders(api, 365, now), [q, setQ] = useState('');
  const list = useMemo(() => { const m = {}; for (const o of all || []) { if (!o.phone || o.status === 'cancelled') continue; const c = (m[o.phone] ??= { phone: o.phone, name: o.name, n: 0, total: 0, last: 0, fav: {} }); c.n++; c.total += o.total; c.last = Math.max(c.last, o.placedAt); for (const l of o.lines) c.fav[l.name] = (c.fav[l.name] || 0) + l.qty; } return Object.values(m).sort((a, b) => b.last - a.last); }, [all]);
  const shown = list.filter((c) => (c.name + c.phone).toLowerCase().includes(q.toLowerCase()));
  return <div class="pane"><header class="top"><h1>Customers</h1></header><p class="sub">Everyone who has ordered in the app in the last year.</p>
    <label class="search"><Icon n="search" s={19} /><input type="search" placeholder="Name or number" aria-label="Search customers" value={q} onInput={(e) => setQ(e.target.value)} /></label>
    {err ? <p class="err">{err}</p> : !all ? <p class="wait">Loading customers</p> : !shown.length ? <p class="none">{list.length ? 'No one matches that.' : 'Your first app customer will show here.'}</p> : <ul class="cust">{shown.slice(0, 200).map((c) => <li key={c.phone}><div><b>{c.name}</b><small>{c.phone} · likes {Object.entries(c.fav).sort((a, b) => b[1] - a[1])[0][0]}</small></div><div><b>{c.n} {c.n > 1 ? 'orders' : 'order'}, {money(c.total)}</b><small>Last on {dateLabel(c.last)}</small></div><a class="btn ghost" href={`https://wa.me/91${c.phone}`} target="_blank" rel="noopener noreferrer">WhatsApp</a></li>)}</ul>}</div>;
}
