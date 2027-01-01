// What differs between the website, the phone apps and the preview.
import { enablePush, store } from './lib.js';

const geo = () => new Promise((ok, no) => navigator.geolocation ? navigator.geolocation.getCurrentPosition((p) => ok({ lat: p.coords.latitude, lng: p.coords.longitude }), no, { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 }) : no(new Error('none')));
const rzpOptions = (p, biz = 'Rangat Biryani') => ({ key: p.key, order_id: p.orderId, amount: String(p.amount), currency: 'INR', name: biz, description: 'The Color of Real Biryani', prefill: { name: p.name, contact: '+91' + p.phone }, theme: { color: '#D4941A', backdrop_color: '#060504' }, retry: { enabled: true, max_count: 2 } });
const result = (r) => ({ orderId: r.razorpay_order_id, paymentId: r.razorpay_payment_id, signature: r.razorpay_signature });

export function webPlatform() {
  const handlers = new Set();
  addEventListener('popstate', () => { for (const h of handlers) h(); });
  let script;
  const load = () => (script ??= new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'https://checkout.razorpay.com/v1/checkout.js'; s.onload = ok; s.onerror = () => { script = null; no(new Error('load')); }; document.head.append(s); }));
  return {
    site: '', img: (p) => p, locate: geo, openOrder: new URLSearchParams(location.search).get('order'),
    pushed: () => history.pushState({ r: 1 }, ''), back: () => history.back(), onBack: (f) => { handlers.add(f); return () => handlers.delete(f); },
    push: (c) => enablePush((m, p, b) => c.authed(m, p, b), '/push', c.shop.pushKey),
    pay: async (p) => { await load(); return new Promise((ok, no) => { const z = new window.Razorpay({ ...rzpOptions(p), handler: (r) => ok(result(r)), modal: { ondismiss: () => no(new Error('closed')) } }); z.open(); }); },
  };
}
export async function nativePlatform(base) {
  const [{ Browser }, { App }, { Geolocation }, { StatusBar, Style }, { SplashScreen }] = await Promise.all([import('@capacitor/browser'), import('@capacitor/app'), import('@capacitor/geolocation'), import('@capacitor/status-bar'), import('@capacitor/splash-screen')]);
  StatusBar.setStyle({ style: Style.Dark }).catch(() => {});
  let onBack = null;
  App.addListener('backButton', () => { if (!onBack?.()) App.exitApp(); });
  return {
    site: base, img: (p) => (p.startsWith('/api/') ? base + p : p),
    ready: () => SplashScreen.hide().catch(() => {}),
    locate: async () => { const p = await Geolocation.getCurrentPosition({ enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 }); return { lat: p.coords.latitude, lng: p.coords.longitude }; },
    onBack: (f) => { onBack = f; },
    // Opens the payment page in the phone's own secure browser tab. The server then
    // confirms the payment with Razorpay, so nothing the page says is taken on trust.
    pay: (p) => new Promise((done, no) => {
      let h; Browser.addListener('browserFinished', () => { h?.remove(); done(null); }).then((x) => { h = x; });
      Browser.open({ url: `${base}/pay#${new URLSearchParams({ key: p.key, order: p.orderId, name: p.name, phone: p.phone })}`, toolbarColor: '#060504' }).catch(no);
    }),
    paid: () => Browser.close().catch(() => {}),
  };
}
export const sw = (at = '/sw.js') => { if ('serviceWorker' in navigator) navigator.serviceWorker.register(at).catch(() => {}); };
