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
await db.close();
