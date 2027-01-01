import { money, describeLine, ist, timeLabel } from '../../shared/rules.js';
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const dateLabel = (ms) => { const [y, m, d] = ist(ms).date.split('-'); return `${Number(d)} ${MON[m - 1]} ${y}`; };
export const PAY = { upi: 'UPI on delivery', cash: 'Cash on delivery', online: 'Paid online' };
export function Bill({ o, biz, logo }) {
  return <div class="bill">
    <div class="bill-top"><img src={logo} alt="Rangat Biryani" width="120" height="79" /><p>{biz.address}<br />Phone / WhatsApp {biz.phone}<br /><b>FSSAI {o.bill.fssai || biz.fssai}</b></p></div>
    <div class="bill-meta"><span>Bill {o.no}</span><span>{dateLabel(o.placedAt)}, {timeLabel(o.placedAt)}</span></div>
    <p class="bill-to">{o.name}{o.phone && `, ${o.phone}`}{o.address && <><br />{o.address.line}{o.address.landmark && `, ${o.address.landmark}`}{o.address.area && `, ${o.address.area}`}</>}</p>
    <table><thead><tr><th>Item</th><th>Qty</th><th>Amount</th></tr></thead><tbody>
      {o.lines.map((l, i) => <tr key={i}><td>{l.name}{describeLine({ ...l, note: '' }) && <small>{describeLine({ ...l, note: '' })}</small>}</td><td>{l.qty}</td><td>{money(l.total)}</td></tr>)}
    </tbody></table>
    <Sums b={o.bill} total={o.total} />
    <p class="bill-pay">{o.payMode === 'online' ? 'Online payment' : o.payMode === 'cash' ? 'Cash' : 'UPI'}: {o.refund === 'sent' ? 'refunded' : o.payStatus === 'paid' ? 'paid' : 'to be paid'}</p>
    <p class="bill-foot">Thank you for ordering from Rangat Biryani.</p>
  </div>;
}
export const Sums = ({ b, total }) => <dl class="sums">
  <div><dt>Items</dt><dd>{money(b.subtotal)}</dd></div>
  {b.discount > 0 && <div class="cut"><dt>{b.offer?.code || 'Offer'}</dt><dd>-{money(b.discount)}</dd></div>}
  <div><dt>Delivery{b.delivery?.ok && <small> {b.delivery.km.toFixed(1)} km</small>}</dt><dd>{!b.delivery ? <small>Set location</small> : !b.delivery.ok ? <small>Too far</small> : b.deliveryFee ? money(b.deliveryFee) : 'Free'}</dd></div>
  <div class="tot"><dt>Total</dt><dd>{money(total ?? b.total)}</dd></div>
</dl>;
