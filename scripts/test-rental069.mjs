import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { setup, owner, room, other } from "./k23-fixture.mjs";
const db = new PGlite();
await setup(db);
await db.exec(`alter function current_profile_id() set search_path=pg_catalog,public;alter table k23_tenants add column email text;
create function private_admin_058() returns boolean language sql as 'select false';
create function auth.jwt() returns jsonb language sql as $$select jsonb_build_object('iss','https://securetoken.google.com/troxinh-eb','aud','troxinh-eb','firebase',jsonb_build_object('sign_in_provider','google.com'),'sub',current_setting('test.subject'),'email',current_setting('test.email'),'email_verified',current_setting('test.verified'))$$;
alter table profiles add column app_role text default 'user';
update profiles set app_role='owner' where id='${owner}';
create function room_owner_066() returns uuid language sql as 'select public.current_profile_id()';
create policy room_update_guard_066 on rooms as restrictive for update using(owner_id=current_profile_id());
alter table rooms add column deposit numeric,add column moderation_status text,add column expires_at timestamptz,add column published_at timestamptz,add column created_at timestamptz;
update rooms set price=3000000,deposit=500000,status='available',title='QA',moderation_status='approved',created_at=now();
create table notifications(user_id uuid,type text,title text,body text,cta_url text,cta_label text,is_read boolean);
`);
for (const n of ["060", "069", "069"])
  await db.exec(readFileSync("docs/sql/" + n + ".sql", "utf8"));
const call = async (op, p = {}, api = "rental_069") =>
  (
    await db.query("select public." + api + "($1,$2::jsonb) as x", [
      op,
      JSON.stringify(p),
    ])
  ).rows[0].x;
const login = async (role) =>
  db.exec(
    "reset role; set role authenticated;set test.subject='firebase-" +
      role +
      "';set test.email='" +
      role +
      "@example.com';set test.verified='true'",
  );
const ink = "data:image/png;base64,iVBORw0KGgo" + "A".repeat(250);
const req = {
  room_id: room,
  name: "Khách QA",
  phone: "0912345678",
  rent: 3000000,
  deposit: 500000,
  starts: "2090-01-01",
  ends: "2091-01-01",
};
await db.exec("set role anon");
await assert.rejects(call("list"));
await login("owner");
await assert.rejects(call("request", req));
await login("other");
await assert.rejects(call("request", { ...req, rent: 1 }));
await call("request", req);
await call("withdraw", (await call("list"))[0]);
assert.equal((await call("list"))[0].state, "withdrawn");
await call("request", req);
await login("owner");
await call("reject", (await call("list"))[0]);
await login("other");
assert.equal((await call("list"))[0].state, "rejected");
await call("request", req);
await assert.rejects(call("request", req));
const q = (await call("list"))[0];
await assert.rejects(call("approve", { ...q, ink }));
await login("owner");
await assert.rejects(call("approve", { ...q, ink, body: "tamper" }));
await call("approve", { ...q, ink });
const id = (await call("list"))[0].doc_id;
const sign = (op, data) => call(op, data, "sign_060");
const doc = await sign("get", { id });
assert.ok(doc.body.includes("Điều 9: Điều khoản thi hành"));
const action = { id, ink, digest: doc.digest };
await assert.rejects(sign("signed", action));
await login("other");
await assert.rejects(sign("signed", { ...action, digest: "x" }));
await db.exec("reset role");
assert.equal((await db.query("select * from k23_tenants")).rows.length, 0);
await login("other");
await sign("signed", action);
await assert.rejects(sign("signed", action));
await db.exec("reset role");
assert.equal(
  (
    await db.query(
      "select * from k23_contracts c join k23_tenants t on c.tenant_id=t.id join rooms r on r.id=c.room_id join tx_sign_060.docs d on d.contract_id=c.id where r.status='rented' and c.status='active' and d.state='signed' and t.email='other@example.com'",
    )
  ).rows.length,
  1,
);
console.log(
  "PASS rental 069, double install, permissions, rollback, signature and K23 readback",
);
