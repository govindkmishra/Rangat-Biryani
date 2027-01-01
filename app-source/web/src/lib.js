import { useEffect, useRef, useState } from 'preact/hooks';
export * from '../../shared/rules.js';

export const store = {
  get(k, d = null) { try { const v = localStorage.getItem('rangat.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { v == null ? localStorage.removeItem('rangat.' + k) : localStorage.setItem('rangat.' + k, JSON.stringify(v)); } catch { /* private mode: keep going in memory */ } },
};
export class ApiError extends Error { constructor(m, status, body) { super(m); this.status = status; this.body = body || {}; } }

export function httpTransport(base = '') {
  return async (method, path, body, token) => {
    let r;
    try {
      r = await fetch(base + '/api' + path, { method, headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: body && JSON.stringify(body), signal: AbortSignal.timeout(20000) });
    } catch { throw new ApiError('No connection. Please check your internet and try again.', 0); }
    const j = await r.json().catch(() => null);
    if (!r.ok || !j) throw new ApiError(j?.error || 'Something went wrong. Please try again.', r.status, j);
    return j;
  };
}
export const serviceTransport = (svc) => async (method, path, body, token) => {
  const u = new URL(path, 'http://x');
  const r = await svc.handle({ method, path: u.pathname, query: Object.fromEntries(u.searchParams), body: body ? structuredClone(body) : {}, token, ip: 'demo' });
  if (r.status !== 200) throw new ApiError(r.body.error, r.status, r.body);
  return structuredClone(r.body);
};

// Repeats `fn` while the screen is visible; refreshes at once on return.
export function usePoll(fn, ms, deps = []) {
  const f = useRef(fn); f.current = fn;
  useEffect(() => {
    let t, dead = false;
    const run = async () => { clearTimeout(t); if (document.visibilityState !== 'hidden') await f.current(); if (!dead) t = setTimeout(run, ms); };
    run();
    const vis = () => document.visibilityState === 'visible' && run();
    document.addEventListener('visibilitychange', vis);
    return () => { dead = true; clearTimeout(t); document.removeEventListener('visibilitychange', vis); };
  }, deps);
}
export function useTick(ms) { const [, s] = useState(0); useEffect(() => { const t = setInterval(() => s((n) => n + 1), ms); return () => clearInterval(t); }, [ms]); }

export async function enablePush(api, path, key, token) {
  if (!key || !('serviceWorker' in navigator) || !('PushManager' in window)) throw new Error('Notifications are not available in this browser.');
  if ((await Notification.requestPermission()) !== 'granted') throw new Error('Notifications are blocked. You can allow them in your browser settings.');
  const reg = await navigator.serviceWorker.ready;
  const raw = Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  const sub = (await reg.pushManager.getSubscription()) || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: raw }));
  await api('POST', path, sub.toJSON(), token);
}
