// Keeps the installed app's screens current without a new download.
// A new version is fetched quietly while the app is in use and switched on only at
// the next fresh start, before anything is drawn. Never while the app is in the
// background: that is when a customer is in WhatsApp sending the order.
export const newer = (a, b) => { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; };
const TRIES = 2;
export function updates({ plugin, version, build, store, url, get = fetch }) {
  const tries = (v) => { const t = store.get('update', {}); return t.v === v ? t.n : 0; };
  const count = (v) => store.set('update', { v, n: tries(v) + 1 });
  const ready = async () => (await plugin.list()).bundles.filter((b) => newer(b.version, version) && ['success', 'pending'].includes(b.status) && tries(b.version) < TRIES).sort((a, b) => (newer(a.version, b.version) ? -1 : 1))[0];
  return {
    // True when the app is about to restart into a newer version, so draw nothing.
    async switchOver() {
      try { const b = await ready(); if (!b) return false; count(b.version); await plugin.set({ id: b.id }); return true; } catch { return false; }
    },
    // Tells the phone these screens work. Without this it goes back to the last good version by itself.
    async working() { try { await plugin.notifyAppReady(); } catch { /* nothing to confirm */ } },
    async fetchNew() {
      try {
        const r = await get(url, { cache: 'no-cache', signal: AbortSignal.timeout(8000) }); if (!r.ok) return null;
        const u = await r.json();
        if (!/^\d+\.\d+\.\d+$/.test(u.version) || !/^https:\/\//.test(u.url) || !/^[0-9a-f]{64}$/.test(u.checksum)) return null;
        if (!newer(u.version, version) || u.needsApp > build || tries(u.version) >= TRIES) return null;
        const has = (await plugin.list()).bundles.find((b) => b.version === u.version && b.status !== 'error');
        if (has) return null; // already here, or still arriving
        await plugin.download({ url: u.url, version: u.version, checksum: u.checksum });
        return u.version;
      } catch { return null; }
    },
  };
}
