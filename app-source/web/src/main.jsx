import { render } from 'preact';
import { App } from './App.jsx';
import { httpTransport, serviceTransport } from './lib.js';
import { webPlatform, nativePlatform, sw } from './platform.js';
const SITE = 'https://govindkmishra.github.io/Rangat-Biryani/', RAW = 'https://raw.githubusercontent.com/govindkmishra/rangat-biryani/main/';
const root = document.getElementById('app');
if (__WA__) { // orders go to the kitchen on WhatsApp; everything lives on GitHub
  const { waShop } = await import('./wa.js'), at = __NATIVE__ ? RAW + 'app/' : './', img = (p) => p.replace(/^\//, '');
  const p = __NATIVE__ ? await nativePlatform('') : webPlatform();
  let fresh = null;
  if (__NATIVE__) {
    const [{ updates }, { CapacitorUpdater }, { App: Phone }, { store }] = await Promise.all([import('./updates.js'), import('@capgo/capacitor-updater'), import('@capacitor/app'), import('./lib.js')]);
    const build = Number((await Phone.getInfo().catch(() => ({ build: 0 }))).build) || 0;
    fresh = updates({ plugin: CapacitorUpdater, version: __VERSION__, build, store, url: at + 'update/update.json' });
    if (await fresh.switchOver()) await new Promise(() => {}); // restarting into the newer version
  }
  const api = await waShop({ kitchenUrl: at + 'kitchen.json', menuUrl: at + '../assets/js/menu-data.js' });
  render(<App api={api} platform={{ ...p, wa: true, img, site: __NATIVE__ ? SITE + 'app/' : './', getApp: !__NATIVE__ && !matchMedia('(display-mode: standalone)').matches }} />, root);
  p.ready?.(); if (!__NATIVE__) sw('sw.js');
  if (fresh) { await fresh.working(); setTimeout(fresh.fetchNew, 4000); }
} else if (__NATIVE__) {
  const p = await nativePlatform(__API_BASE__);
  if (__API_BASE__) render(<App api={httpTransport(__API_BASE__)} platform={p} />, root);
  else { // no server address was built in: run as a self-contained preview
    const d = await import('./demo-service.js'), svc = await d.demoService(); d.autoKitchen(svc);
    try { ['token', 'me', 'cart', 'shop'].forEach((k) => localStorage.removeItem('rangat.' + k)); } catch { /* fine */ }
    render(<App api={serviceTransport(svc)} platform={{ ...p, ...d.demoPlatform(), onBack: p.onBack }} />, root);
  }
  p.ready();
} else { render(<App api={httpTransport()} platform={webPlatform()} />, root); sw(); }
