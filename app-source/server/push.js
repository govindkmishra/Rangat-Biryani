import * as webpush from 'web-push';
// Browser notifications. Keys are created once and kept in the database.
export async function pushSender(repo, subject) {
  await repo.initSetting('vapid', webpush.generateVAPIDKeys());
  const keys = await repo.getSetting('vapid');
  webpush.setVapidDetails(subject, keys.publicKey, keys.privateKey);
  return {
    key: keys.publicKey,
    notify: async (owner, msg) => {
      if (!msg) return;
      for (const sub of await repo.subs(owner)) {
        try { await webpush.sendNotification(sub, JSON.stringify(msg), { TTL: 3600, urgency: 'high', timeout: 8000 }); }
        catch (e) { if (e.statusCode === 404 || e.statusCode === 410) await repo.dropSub(sub.endpoint); else console.error('push', e.statusCode || e.message); }
      }
    },
  };
}
