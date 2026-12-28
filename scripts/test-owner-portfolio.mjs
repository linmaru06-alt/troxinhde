import assert from "node:assert/strict";
import { build } from "esbuild";
const bundle = await build({
  entryPoints: ["src/demo/portfolio.ts"],
  bundle: true,
  write: false,
  format: "esm",
});
const { seed, active, collect, bill } = await import(
  "data:text/javascript;base64," +
    Buffer.from(bundle.outputFiles[0].text).toString("base64")
);
for (const date of ["2027-01-05", "2028-02-29", "2026-12-31"]) {
  const { rooms, bills } = seed(Date.parse(date));
  const leases = rooms.flatMap((r) => r.leases);
  const live = rooms.map(active).filter(Boolean);
  const all = leases.flatMap((l) => l.people);
  assert.equal(rooms.length, 37);
  assert.equal(leases.length, 40);
  assert.equal(live.length, 30);
  assert.equal(live.flatMap((l) => l.people).length, 70);
  assert.equal(new Set(all.map((p) => p.id)).size, 80);
  assert.equal(new Set(all.map((p) => p.name)).size, 80);
  assert.equal(bills.length, 90);
  assert.equal(bills[2].total, 4250000);
  for (const l of live) {
    const lines = bills.filter((i) => i.lease === l.id);
    assert.equal(lines.length, 3);
    assert.equal(new Set(lines.map((i) => i.month)).size, 3);
    for (const [k, i] of lines.entries()) {
      assert.equal(
        i.paid,
        i.receipts.reduce((s, x) => s + x.amount, 0),
      );
      if (k) assert.deepEqual(i.previous, lines[k - 1].next);
      const room = rooms.find((r) => r.id === i.room);
      assert.equal(active(room), l);
      assert.equal(i.total, bill(room, l, i.month, i.previous, i.next).total);
      if (i.paid < i.total) collect(i, i.total - i.paid, date);
      assert.throws(() => collect(i, 1, date));
    }
  }
}
console.log("PASS owner demo: 70 current members, 10 former tenants, 90 bills");

// Exercise the data adapters used by the existing owner pages, including
// persistence across a fresh import, without connecting to external services.
const native = await build({
  stdin: {
    contents:
      "export * from './src/demo/ownerApi'; export * from './src/demo/ownerData'",
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  format: "esm",
  platform: "node",
  plugins: [
    {
      name: "isolate-owner-data",
      setup(b) {
        b.onResolve({ filter: /store\/useAppStore$|lib\/api\// }, (args) => ({
          path: args.path,
          namespace: "fixture",
        }));
        b.onLoad({ filter: /.*/, namespace: "fixture" }, (args) => ({
          contents: args.path.includes("store/")
            ? "export const useAppStore={getState:()=>({currentUser:globalThis.ownerFixture})}"
            : 'module.exports=new Proxy({}, {get:()=>()=>{throw Error("unexpected network")}})',
        }));
      },
    },
  ],
});
const memory = new Map();
Object.defineProperty(globalThis, "sessionStorage", {
  value: { getItem: (k) => memory.get(k), setItem: (k, v) => memory.set(k, v) },
  configurable: true,
});
globalThis.ownerFixture = {
  id: "demo",
  role: "owner",
  isDemoAccount: true,
  name: "Chủ mẫu",
};
const url =
  "data:text/javascript;base64," +
  Buffer.from(native.outputFiles[0].text).toString("base64");
const api = await import(url);
const store = api.sample();
assert.equal(store.rooms.length, 37);
assert.equal(store.readings.length, 180);
assert.equal(
  store.contracts
    .filter((c) => c.status !== "terminated")
    .flatMap((c) => c.members).length,
  70,
);
assert.equal(store.bookings.length, 3);
const invoices = await api.getInvoices({ ownerId: "demo" });
assert.equal(invoices.length, 90);
for (const i of invoices)
  assert.equal(
    i.items.reduce((sum, item) => sum + item.amount, 0),
    i.total_amount,
  );
const pending = invoices.find((i) => i.remaining > 0);
await api.updateInvoiceStatus(pending.id, "paid");
const again = await import(url + "#after-refresh");
assert.equal((await again.getInvoiceById(pending.id)).remaining, 0);
await again.terminateK23Contract(pending.contract_id);
assert.equal(
  again.sample().rooms.find((r) => r.id === pending.room_id).status,
  "Còn trống",
);
globalThis.ownerFixture = { role: "owner", id: "real" };
assert.equal(again.sample(), undefined);
console.log("PASS native owner screens, demo isolation and reload");
