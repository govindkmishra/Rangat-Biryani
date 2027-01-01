import { useEffect, useState } from 'preact/hooks';
import { Icon, Sheet } from './ui.jsx';
import { Sums, PAY } from './bill.jsx';
import { waText } from './wa.js';
import * as L from './lib.js';
// The order screen when orders travel by WhatsApp: the last step is the customer's own "send".
export function OrderWa({ id, me, back, tab, go, authed, putOrder, loadMe, say, now, shop, reorder }) {
  const o = me.orders.find((x) => x.id === id), [busy, setBusy] = useState(false), [ask, setAsk] = useState(false);
  useEffect(() => { if (!o) back(); }, [!o]);
  if (!o) return null;
  const biz = shop.settings.business, wa = 'https://wa.me/91' + biz.phone + '?text=', sent = o.wa === 'sent';
  const opened = () => { authed('POST', `/orders/${id}/sent`, {}).then(putOrder).catch(() => {}); };
  const drop = async (after) => { setBusy(true); try { await authed('POST', `/orders/${id}/cancel`, {}); await loadMe(); after(); } catch (e) { say(e.message, 'bad'); setBusy(false); } };
  return <Sheet title={`Order ${o.no}`} full onClose={back} cls="ordersheet">
    <div class="trackhead wahead"><h3 class="bigline">{sent ? 'Did you press send in WhatsApp?' : 'One last step'}</h3><p>{sent ? 'The kitchen gets your order once the message is sent. We confirm the time in the same chat.' : 'Your order is written out and ready. Send it to the kitchen on WhatsApp.'}</p></div>
    <a class={'btn wide' + (sent ? ' ghost' : '')} href={wa + encodeURIComponent(waText(o, now()))} target="_blank" rel="noopener noreferrer" onClick={opened}>{sent ? 'Open it in WhatsApp again' : 'Send on WhatsApp'}</a>
    <section class="odetail"><ul class="lines plain">{o.lines.map((l, i) => <li key={i}><div><b>{l.qty} x {l.name}</b>{L.describeLine(l) && <small>{L.describeLine(l)}</small>}</div><span>{L.money(l.total)}</span></li>)}</ul><Sums b={o.bill} total={o.total} />
      <p class="hint">{PAY[o.payMode]}. To {o.address.line}. {o.slot ? L.whenLabel(o.slot, o.placedAt) : 'As soon as it is ready'}.</p></section>
    <div class="stack two"><button class="btn ghost" onClick={() => go('bill', { id })}>View bill</button>{sent && <button class="btn" onClick={() => reorder(o)}>Order again</button>}<a class="btn ghost" href={'tel:+91' + biz.phone}><Icon n="phone" s={18} /> Call us</a>{!sent && <button class="btn ghost" disabled={busy} onClick={() => drop(() => { tab('menu'); reorder(o); })}>Change it</button>}</div>
    {sent ? <p class="hint">To change or cancel, message us in the same WhatsApp chat or call.</p>
      : ask ? <div class="stack two confirm"><p>Remove this order?</p><button class="btn ghost" onClick={() => setAsk(false)}>Keep it</button><button class="btn danger" disabled={busy} onClick={() => drop(() => { tab('orders'); say('Order removed'); })}>Remove it</button></div>
      : <button class="link danger" onClick={() => setAsk(true)}>Remove this order</button>}
  </Sheet>;
}
