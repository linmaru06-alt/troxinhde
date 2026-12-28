import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { setup, owner, room, other } from "./k23-fixture.mjs";
const db = new PGlite();
await setup(db);
await db.exec(`alter function current_profile_id() set search_path=pg_catalog,public;alter table k23_tenants add column email text;
create function private_admin_058() returns boolean language sql as 'select false';
create function auth.jwt() returns jsonb language sql as $$select jsonb_build_object('sub',current_setting('test.subject'),'email',current_setting('test.email'),'email_verified',current_setting('test.verified'))$$;
insert into k23_tenants(id,owner_id,email) values('${other}','${owner}','r@example.com');
insert into k23_contracts(id,owner_id,tenant_id,contract_code,status) values('${room}','${owner}','${other}','TX','active');`);
const sql = readFileSync(process.argv[2] || "docs/sql/060.sql", "utf8");
for (let i = 0; i < 2; i++) await db.exec(sql);
const call = async (op, p = {}) =>
  (
    await db.query("select public.sign_060($1,$2::jsonb) as result", [
      op,
      JSON.stringify(p),
    ])
  ).rows[0].result;
const ink = "data:image/png;base64,iVBORw0KGgo" + "A".repeat(250);
const draft = {
  ink,
  body: "Kiểm thử hợp đồng thuê phòng Trọ Xinh",
  email: "r@example.com",
  kind: "lease",
  contract_id: room,
};
await db.exec("set role anon");
await assert.rejects(call("list"));
await db.exec(
  "set role authenticated;set test.subject='firebase-owner';set test.email='o@example.com';set test.verified='true'",
);
await assert.rejects(db.query("select * from tx_sign_060.docs"));
await call("save_mark", { ink });
assert.equal(await call("mark"), ink);
await assert.rejects(call("create", { ...draft, email: "wrong@example.com" }));
const d = await call("create", draft);
const action = { id: d.id, digest: d.digest, ink };
await assert.rejects(call("signed", action));
await assert.rejects(call("create", draft));
await db.exec("set test.subject='firebase-other'");
await assert.rejects(call("get", action));
await assert.rejects(call("audit"));
await db.exec("set test.email='r@example.com';set test.verified='false'");
await assert.rejects(call("signed", action));
await db.exec("set test.verified='true'");
assert.equal((await call("list")).length, 1);
assert.equal(await call("mark"), "");
await assert.rejects(call("signed", { ...action, digest: "wrong" }));
assert.equal((await call("signed", action)).signer, other);
await assert.rejects(call("declined", action));
await call("archive", {
  id: d.id,
  pdf: Buffer.from("%PDF-" + "a".repeat(600)).toString("base64"),
});
await db.exec(
  "set test.subject='firebase-owner';set test.email='o@example.com'",
);
assert.equal((await call("get", action)).archived, true);
const next = await call("create", draft);
assert.equal(next.version, 2);
await call("cancelled", next);
assert.equal((await call("get", action)).body, draft.body);
await db.close();
console.log("PASS 060");
