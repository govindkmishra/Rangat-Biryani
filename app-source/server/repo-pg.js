import pg from 'pg';
import { readFileSync } from 'node:fs';
pg.types.setTypeParser(20, Number); // bigint timestamps fit safely in a JS number

const ORDER_COLS = { status: 'status', updatedAt: 'updated_at', payMode: 'pay_mode', payStatus: 'pay_status', rzpOrder: 'rzp_order', rzpPayment: 'rzp_payment', refund: 'refund', customerId: 'customer_id', phone: 'phone', name: 'name' };
const order = (r) => r && { id: r.id, no: r.no, customerId: r.customer_id, idem: r.idem, phone: r.phone, name: r.name, status: r.status, slot: r.slot, placedAt: r.placed_at, updatedAt: r.updated_at, total: r.total, payMode: r.pay_mode, payStatus: r.pay_status, rzpOrder: r.rzp_order, rzpPayment: r.rzp_payment, refund: r.refund, data: r.data };
const cust = (r) => r && { id: r.id, phone: r.phone, name: r.name, addresses: r.addresses, createdAt: r.created_at };

// Hosted databases (Neon and others) hand out addresses ending in
// ?sslmode=require&channel_binding=require. We always verify TLS for them.
export function pgConfig(url) {
  if (/@(localhost|127\.0\.0\.1)[:/]|host=\/|sslmode=disable/.test(url)) return { connectionString: url, ssl: false };
  const u = new URL(url); u.searchParams.delete('sslmode'); u.searchParams.delete('channel_binding');
  return { connectionString: u.toString(), ssl: { rejectUnauthorized: true } };
}
export async function pgRepo(url) {
  const pool = new pg.Pool({ ...pgConfig(url), max: 8, idleTimeoutMillis: 30000, connectionTimeoutMillis: 15000 });
  pool.on('error', (e) => console.error('db', e.message));
  await pool.query(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'));
  const q = async (sql, a = []) => (await pool.query(sql, a)).rows;
  const one = async (sql, a) => (await q(sql, a))[0];
  return {
    close: () => pool.end(),
    getSetting: async (k) => (await one('select value from settings where key=$1', [k]))?.value,
    setSetting: (k, v) => q('insert into settings values($1,$2) on conflict(key) do update set value=excluded.value', [k, JSON.stringify(v)]),
    initSetting: (k, v) => q('insert into settings values($1,$2) on conflict do nothing', [k, JSON.stringify(v)]),
    items: async () => (await q('select id,sort,data from items order by sort,id')).map((r) => ({ ...r.data, id: r.id, sort: r.sort })),
    saveItem: ({ id, sort = 0, ...data }) => q('insert into items values($1,$2,$3) on conflict(id) do update set sort=excluded.sort,data=excluded.data', [id, sort, JSON.stringify(data)]),
    deleteItem: (id) => q('delete from items where id=$1', [id]),
    saveImage: async (id, mime, buf) => { await q('insert into images values($1,$2,$3)', [id, mime, Buffer.from(buf)]); return `/api/images/${id}`; },
    image: (id) => one('select mime,data from images where id=$1', [id]),

    customerByToken: async (h) => cust(await one('select * from customers where token_hash=$1', [h])),
    createCustomer: async (c) => cust(await one('insert into customers(id,token_hash,created_at) values($1,$2,$3) returning *', [c.id, c.tokenHash, c.createdAt])),
    saveCustomer: (c) => q('update customers set phone=$2,name=$3,addresses=$4 where id=$1', [c.id, c.phone, c.name, JSON.stringify(c.addresses)]),
    // Order amounts are kept for the accounts; everything that identifies the person goes.
    async eraseCustomer(id) {
      const c = await pool.connect();
      try {
        await c.query('begin');
        await c.query(`update orders set customer_id=null,name='Deleted customer',phone='',data=data-'address'-'feedback'-'note' where customer_id=$1`, [id]);
        await c.query('delete from push_subs where owner=$1', [id]);
        await c.query('delete from customers where id=$1', [id]);
        await c.query('commit');
      } catch (e) { await c.query('rollback'); throw e; } finally { c.release(); }
    },
    phoneKnown: async (p) => !!(await one('select 1 from known_phones where phone=$1', [p])),
    addPhones: async (list, now) => (await q('insert into known_phones select unnest($1::text[]),null,$2 on conflict do nothing returning phone', [list, now])).length,
    knownPhones: async () => (await one('select count(*)::int n from known_phones')).n,

    // Places the order and claims the phone number in one transaction.
    async placeOrder(o, needFirst) {
      const c = await pool.connect();
      try {
        await c.query('begin');
        const r = await c.query(`insert into orders(id,no,customer_id,idem,phone,name,status,slot,placed_at,updated_at,total,pay_mode,pay_status,data)
          values($1,nextval('order_no'),$2,$3,$4,$5,$6,$7,$8,$8,$9,$10,$11,$12) on conflict(idem) do nothing returning *`,
        [o.id, o.customerId, o.idem, o.phone, o.name, o.status, o.slot, o.placedAt, o.total, o.payMode, o.payStatus, JSON.stringify(o.data)]);
        if (!r.rowCount) { await c.query('rollback'); return { conflict: 'idem' }; }
        const claimed = (await c.query('insert into known_phones values($1,$2,$3) on conflict do nothing returning phone', [o.phone, o.id, o.placedAt])).rowCount;
        if (needFirst && !claimed) { await c.query('rollback'); return { conflict: 'first' }; }
        await c.query('commit');
        return { order: order(r.rows[0]) };
      } catch (e) { await c.query('rollback'); throw e; } finally { c.release(); }
    },
    releasePhone: (orderId) => q(`delete from known_phones k where order_id=$1 and not exists (select 1 from orders o where o.phone=k.phone and o.id<>$1 and o.status not in ('cancelled','expired'))`, [orderId]),
    orderById: async (id) => order(await one('select * from orders where id=$1', [id])),
    orderByIdem: async (i) => order(await one('select * from orders where idem=$1', [i])),
    orderByRzp: async (i) => order(await one('select * from orders where rzp_order=$1', [i])),
    ordersOf: async (cid) => (await q('select * from orders where customer_id=$1 order by placed_at desc limit 50', [cid])).map(order),
    orders: async ({ from = 0, to = 9e15, statuses = null, limit = 5000 }) => (await q('select * from orders where placed_at>=$1 and placed_at<$2 and ($3::text[] is null or status=any($3)) order by placed_at desc limit $4', [from, to, statuses, limit])).map(order),
    activeCount: async (phone) => (await one(`select count(*)::int n from orders where phone=$1 and status in ('placed','cooking','out','awaiting_payment')`, [phone])).n,
    // Changes an order only if it is still in the state we think it is.
    async updateOrder(id, expect, patch, event) {
      const set = [], a = [id];
      for (const [k, v] of Object.entries(patch)) if (ORDER_COLS[k]) { a.push(v); set.push(`${ORDER_COLS[k]}=$${a.length}`); }
      let data = 'data';
      if (patch.data) { a.push(JSON.stringify(patch.data)); data = `(data||$${a.length}::jsonb)`; }
      if (event) { a.push(JSON.stringify([event])); data = `jsonb_set(${data},'{events}',coalesce(data->'events','[]'::jsonb)||$${a.length}::jsonb)`; }
      set.push(`data=${data}`);
      const w = [];
      for (const [k, v] of Object.entries(expect)) { a.push([].concat(v)); w.push(`${ORDER_COLS[k]}=any($${a.length}::text[])`); }
      return order(await one(`update orders set ${set.join(',')} where id=$1${w.map((x) => ' and ' + x).join('')} returning *`, a));
    },

    addSub: (owner, sub, now) => q('insert into push_subs values($1,$2,$3,$4) on conflict(endpoint) do update set owner=excluded.owner,sub=excluded.sub', [sub.endpoint, owner, JSON.stringify(sub), now]),
    subs: async (owner) => (await q('select sub from push_subs where owner=$1', [owner])).map((r) => r.sub),
    dropSub: (e) => q('delete from push_subs where endpoint=$1', [e]),

    staffByName: (u) => one('select * from staff where username=$1', [u]),
    staff: () => q('select id,username,name,role from staff order by role desc,username'),
    saveStaff: (s) => q('insert into staff values($1,$2,$3,$4,$5) on conflict(id) do update set name=excluded.name,role=excluded.role,pass=excluded.pass', [s.id, s.username, s.name, s.role, s.pass]),
    deleteStaff: (id) => q('delete from staff where id=$1', [id]),
    addSession: (h, sid, exp) => q('insert into staff_sessions values($1,$2,$3)', [h, sid, exp]),
    session: (h, now) => one('select s.id,s.username,s.name,s.role from staff_sessions x join staff s on s.id=x.staff_id where x.token_hash=$1 and x.expires>$2', [h, now]),
    dropSession: (h) => q('delete from staff_sessions where token_hash=$1', [h]),
    dropSessions: (sid) => q('delete from staff_sessions where staff_id=$1', [sid]),
  };
}
