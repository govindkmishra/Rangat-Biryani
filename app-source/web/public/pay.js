// Opened by the phone apps. Details arrive after the # so they never reach server logs.
const q = new URLSearchParams(location.hash.slice(1)), m = document.getElementById('m'), b = document.getElementById('b');
history.replaceState(null, '', '/pay');
const ok = /^rzp_(live|test)_\w+$/.test(q.get('key') || '') && /^order_\w+$/.test(q.get('order') || '');
function open() {
  b.hidden = true; m.textContent = 'Opening secure payment';
  const s = document.createElement('script'); s.src = 'https://checkout.razorpay.com/v1/checkout.js';
  s.onerror = () => fail('We could not open the payment page. Please check your internet.');
  s.onload = () => new window.Razorpay({ key: q.get('key'), order_id: q.get('order'), name: 'Rangat Biryani', description: 'The Color of Real Biryani', image: '/icon-192.png', prefill: { name: q.get('name') || '', contact: '+91' + (q.get('phone') || '') }, theme: { color: '#D4941A' }, handler: () => { m.textContent = 'Payment received. Close this page to go back to your order.'; }, modal: { ondismiss: () => fail('The payment was not completed.') } }).open();
  document.head.append(s);
}
function fail(t) { m.textContent = t; b.hidden = false; }
b.onclick = open;
if (ok) open(); else m.textContent = 'This payment link is not valid. Please go back to the app and try again.';
