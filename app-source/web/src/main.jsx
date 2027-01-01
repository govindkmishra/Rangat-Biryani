import { render } from 'preact';
import { App } from './App.jsx';
import { httpTransport, serviceTransport } from './lib.js';
import { webPlatform, nativePlatform, sw } from './platform.js';
const SITE = 'https://govindkmishra.github.io/Rangat-Biryani/', RAW = 'https://raw.githubusercontent.com/govindkmishra/rangat-biryani/main/';
const root = document.getElementById('app');
if (__WA__) { // orders go to the kitchen on WhatsApp; everything lives on GitHub
  const { waShop } = await import('./wa.js'), at = __NATIVE__ ? RAW + 'app/' : './', img = (p) => p.replace(/^\//, '');
  const p = __NATIVE__ ? await nativePlatform('') : webPlatform();
  const api = await waShop({ kitchenUrl: at + 'kitchen.json', menuUrl: at + '../assets/js/menu-data.js' });
  render(<App api={api} platform={{ ...p, wa: true, img, site: __NATIVE__ ? SITE + 'app/' : './', getApp: !__NATIVE__ && !matchMedia('(display-mode: standalone)').matches }} />, root);
  p.ready?.(); if (!__NATIVE__) sw('sw.js');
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
