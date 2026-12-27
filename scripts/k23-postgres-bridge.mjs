// Test-only PostgREST subset over stdin. No network listener or external DB.
import { createInterface } from 'node:readline';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { setup, owner, building, service, entities } from './k23-fixture.mjs';
const db = new PGlite();
await setup(db);
await db.exec(
  readFileSync('supabase/migrations/057_k23_operations.sql', 'utf8'),
);
await db.exec(`
update rooms set title='Phòng kiểm thử',room_number='P.201',price=3500000,status='available';
insert into buildings values ('d0000000-0000-0000-0000-000000000002','Nhà Mộc','Cơ sở B','${owner}');
update building_services set service_id=id,is_active=true;
insert into building_services(id,service_id,owner_id,building_id,is_active)
values ('00000000-0000-4000-8000-000000000006','00000000-0000-4000-8000-000000000006','${owner}','${building}',true);
insert into service_catalog values ('${service}','zap','per_unit'),('00000000-0000-4000-8000-000000000006','droplets','per_unit');
grant select on service_catalog to authenticated;
set role authenticated;
set test.subject='firebase-owner';`);
const tables = new Set([
  ...entities,
  'rooms',
  'buildings',
  'k23_staff_assignments',
]);
function identifier(value) {
  if (!/^[a-z_]+$/.test(value)) throw Error('Unknown column');
  return '"' + value + '"';
}
async function handle({ table, method, body, filters }) {
  if (table === 'contract_056')
    return (
      await db.query('select contract_056($1,$2::jsonb) as result', [
        body.op,
        JSON.stringify(body.payload),
      ])
    ).rows[0].result;
  if (!tables.has(table)) return [];
  const args = [];
  const bind = (x) => {
    args.push(x);
    return '$' + args.length;
  };
  const where = [];
  for (const [key, value] of Object.entries(filters)) {
    if (['select', 'order', 'limit', 'offset', 'on_conflict'].includes(key))
      continue;
    const col = identifier(key);
    if (value.startsWith('eq.')) where.push(col + '=' + bind(value.slice(3)));
    else if (value === 'is.null') where.push(col + ' is null');
    else if (value.startsWith('in.('))
      where.push(
        col + ' in (' + value.slice(4, -1).split(',').map(bind).join(',') + ')',
      );
  }
  const cond = where.length ? ' where ' + where.join(' and ') : '';
  if (method === 'GET' || method === 'HEAD') {
    let fields = '*';
    if (table === 'building_services')
      fields +=
        ', (select to_jsonb(c) from service_catalog c where c.id=building_services.service_id) as service';
    if (table === 'k23_contracts')
      fields +=
        ', (select to_jsonb(t) from k23_tenants t where t.id=k23_contracts.tenant_id) as tenant';
    return (
      await db.query(
        'select ' +
          fields +
          ' from ' +
          table +
          cond +
          (table === 'buildings' ? ' order by id' : ''),
        args,
      )
    ).rows;
  }
  if (method === 'PATCH' && filters.id) {
    const updates = Object.entries(body).map(
      ([k, v]) => identifier(k) + '=' + bind(v),
    );
    const updated = await db.query(
      'update ' + table + ' set ' + updates.join(',') + cond + ' returning id',
      args,
    );
    if (!updated.rows.length) throw Error('No matching row');
    return updated.rows[0];
  }
  if (method !== 'POST') throw Error('Unexpected method');
  const rows = Array.isArray(body) ? body : [body];
  const cols = Object.keys(rows[0]);
  const values = rows.map(
    (r) => '(' + cols.map((k) => bind(r[k])).join(',') + ')',
  );
  const conflict =
    table === 'meter_readings'
      ? ' on conflict (' +
        filters.on_conflict.split(',').map(identifier).join(',') +
        ') do update set current_reading=excluded.current_reading'
      : '';
  const saved = await db.query(
    'insert into ' +
      table +
      ' (' +
      cols.map(identifier).join(',') +
      ') values ' +
      values.join(',') +
      conflict +
      ' returning *',
    args,
  );
  return Array.isArray(body) ? saved.rows : saved.rows[0];
}
for await (const line of createInterface({ input: process.stdin })) {
  try {
    console.log(JSON.stringify({ data: await handle(JSON.parse(line)) }));
  } catch (e) {
    console.log(JSON.stringify({ error: e.message }));
  }
}
await db.close();
