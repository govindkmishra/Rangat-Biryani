create table if not exists settings (key text primary key, value jsonb not null);
create table if not exists items (id text primary key, sort int not null default 0, data jsonb not null);
create table if not exists images (id text primary key, mime text not null, data bytea not null);
create table if not exists customers (
  id text primary key, token_hash text not null unique, phone text, name text not null default '',
  addresses jsonb not null default '[]', created_at bigint not null);
-- One row per phone number that has ordered before. The primary key is what
-- makes the first-order offer impossible to claim twice, even at the same instant.
create table if not exists known_phones (phone text primary key, order_id text, created_at bigint not null);
create sequence if not exists order_no start 1001;
create table if not exists orders (
  id text primary key, no int not null unique, customer_id text, idem text not null unique,
  phone text not null, name text not null, status text not null, slot bigint, placed_at bigint not null,
  updated_at bigint not null, total int not null, pay_mode text not null, pay_status text not null,
  rzp_order text unique, rzp_payment text, refund text not null default '',
  data jsonb not null);
create index if not exists orders_placed on orders (placed_at desc);
create index if not exists orders_customer on orders (customer_id, placed_at desc);
create index if not exists orders_status on orders (status);
create table if not exists push_subs (endpoint text primary key, owner text not null, sub jsonb not null, created_at bigint not null);
create table if not exists staff (id text primary key, username text not null unique, name text not null, role text not null, pass text not null);
create table if not exists staff_sessions (token_hash text primary key, staff_id text not null references staff(id) on delete cascade, expires bigint not null);
