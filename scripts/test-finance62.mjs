import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const db = new PGlite();
await db.exec(`create role anon; create role authenticated;
create table profiles(id int,firebase_uid text,is_banned boolean);
insert into profiles values(1,'owner',false),(2,'demo_owner',false),(3,'administrator',false);
create function current_profile_id() returns int language sql as 'select 3';
create function private_admin_058() returns boolean language sql as 'select false';
create table transactions(order_code text,amount int,plan_id text,status text,created_at timestamptz default now(),user_id int);
insert into transactions values('a',3000,'vip','paid',now(),1),('b',5000,'wallet_topup','paid',now(),1),('c',3000,'vip','pending',now(),1),('d',3000,'vip','paid',now(),2);
create table k23_wallet_transactions(id int,owner_id int,reason text,amount_real_xu bigint,transaction_type text,created_at timestamptz);
insert into k23_wallet_transactions values(1,1,'a',5,'deposit',now()),(2,1,'b',-3,'spend',now());
create table k23_subscriptions(id int,owner_id int,plan_code text,status text,current_period_end timestamptz);
insert into k23_subscriptions values(1,1,'standard','active',now()+interval '1 day');`);
const sql = readFileSync("supabase/migrations/062_admin_finance.sql", "utf8");
await db.exec(sql);
await db.exec(sql);
const run = () => db.query("select admin_finance_062() as result");
await db.exec("set role anon");
await assert.rejects(run, { code: "42501" });
await db.exec("set role authenticated");
await assert.rejects(run, { code: "42501" });
await db.exec(
  "reset role; create or replace function private_admin_058() returns boolean language sql as 'select true';set role authenticated",
);
const x = (await run()).rows[0].result;
assert.deepEqual(
  [x.revenue, x.deposits, x.spent, x.plans, x.rows.length],
  [3000, 5, 3, 1, 6],
);
await db.exec(
  "reset role;update profiles set is_banned=true where id=3;set role authenticated",
);
await assert.rejects(run, { code: "42501" });
console.log("PASS 062 rerun, access, totals, demo exclusion");
await db.exec(`reset role;
create schema auth;
create function auth.jwt() returns jsonb language sql as
  'select nullif(current_setting(''request.jwt.claims'',true),'''')::jsonb';
alter table profiles add column role text, add column app_role text;
update profiles set is_banned=false,app_role=case when id=3 then 'admin' else 'owner' end;
create table viewing_requests(status text,requested_date date,requested_time text,created_at timestamptz);
insert into viewing_requests values('pending',current_date,'15:30',now());
create table owner_applications(status text);
insert into owner_applications values('pending');`);
const bridge = readFileSync("supabase/migrations/063_firebase_admin.sql", "utf8");
await db.exec(bridge);
await db.exec(bridge);
const claims = {iss:'https://securetoken.google.com/troxinh-eb',aud:'troxinh-eb',
  sub:'administrator', firebase:{sign_in_provider:'google.com'}};
const setClaims = c => db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify(c)]);
const finance = () => db.query("select admin_finance_063() as result");
const counts = () => db.query("select admin_counts_063() as result");
await db.exec("set role anon");
for (const c of [{},{...claims,sub:'owner'},{...claims,aud:'other'},{...claims,iss:'other'},
  {...claims,firebase:{sign_in_provider:'anonymous'}}]) {
  await setClaims(c);
  for (const query of [finance, counts]) await assert.rejects(query,{code:'42501'});
}
await setClaims(claims);
assert.deepEqual((await finance()).rows[0].result,x);
const totals=(await counts()).rows[0].result;
assert.deepEqual([totals.applications,totals.owners,totals.pending.length,totals.bookings],[1,2,1,1]);
await assert.rejects(run,{code:'42501'});
await db.exec("reset role; update profiles set is_banned=true where id=3;set role anon");
await assert.rejects(finance,{code:'42501'});
console.log("PASS 063 Firebase identity, denied roles, totals, rerun");
await db.close();
