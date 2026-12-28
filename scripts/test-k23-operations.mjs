// Disposable PostgreSQL. The original RLS predicates deliberately expect UUID subjects.
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const db = new PGlite();
const patch = readFileSync(
  'supabase/migrations/057_k23_operations.sql',
  'utf8',
);
import {
  setup,
  owner,
  building,
  other,
  room,
  service,
  entities,
} from './k23-fixture.mjs';
const run = (sql) => db.exec(sql);
try {
  await setup(db);
  await run('revoke select on k23_expenses from authenticated');
  await assert.rejects(run(patch), /k23_expenses/);
  await run('rollback');
  assert.equal(
    (await db.query("select to_regclass('k23_staff_assignments') as t")).rows[0]
      .t,
    null,
  );
  await run('grant select on k23_expenses to authenticated');
  for (let i = 0; i < 2; i++) {
    const result = (await run(patch)).at(-1).rows[0];
    assert.equal(result.so_trigger_du_kien_4, 4);
    assert.equal(result.so_phong_can_lien_ket, 1);
    assert.equal(result.co_ham_hop_dong, true);
  }
  const ocr = readFileSync('supabase/migrations/059_ocr.sql','utf8');
  await run(ocr);
  await run(ocr);
  await run("set role authenticated;set test.subject='firebase-owner'");
  await assert.rejects(
    run(`update rooms set building_id='${other}'`),
    /Tòa nhà/,
  );
  await run(`update rooms set building_id='${building}'`);
  const meter = (n) =>
    run(`insert into meter_readings(room_id,owner_id,building_service_id,billing_month,billing_year,previous_reading,current_reading)
values ('${room}','${owner}','${service}',6,2026,100,${n}) on conflict(room_id,building_service_id,billing_month,billing_year) do update set current_reading=excluded.current_reading`);
  await meter(130);
  await meter(140);
  await assert.rejects(meter(90), /Chỉ số/);
  const contract = (rpc="contract_059",dob="1995-01-01") =>
    db.query(`select ${rpc}('create',$1::jsonb)`, [
      JSON.stringify({
        room_id: room,
        tenant_name: 'QA',tenant_birth_date:dob,
        tenant_phone: '0900000000',
        start_date: '2026-01-01',
        end_date: '2099-01-01',
        rent_amount: 3500000,
        deposit_amount: 0,
      }),
    ]);
  await assert.rejects(contract("contract_059","2100-01-01"),/Ngày sinh/);
  await contract();
  assert.equal((await db.query("select birth_date::text as dob from k23_tenants where full_name='QA'")).rows[0].dob,'1995-01-01');
  await assert.rejects(contract("contract_056"), /đang hoạt động/);
  await assert.rejects(contract(), /đang hoạt động/);
  await assert.rejects(
    run(
      `insert into k23_expenses(owner_id,building_id,amount) values ('${owner}','${building}',-5)`,
    ),
    /Số tiền/,
  );
  await run(`insert into k23_expenses(owner_id,building_id,amount) values ('${owner}','${building}',650000);
insert into k23_issues(owner_id,building_id,room_id,status) values ('${owner}','${building}','${room}','pending');
update k23_issues set assigned_to='An',status='in_progress';
insert into k23_staff_assignments(owner_id,building_id,staff_name,staff_phone,role_type) values ('${owner}','${building}','QA','0900000000','manager');
update k23_staff_assignments set can_record_meter=true;`);
  assert.equal(
    (await db.query('select can_record_meter from k23_staff_assignments'))
      .rows[0].can_record_meter,
    true,
  );
  assert.equal(
    (await db.query('select assigned_to from k23_issues')).rows[0].assigned_to,
    'An',
  );
  assert.equal(
    (await db.query('select current_reading from meter_readings')).rows[0]
      .current_reading,
    '140',
  );
  for (const subject of ['firebase-owner', 'firebase-other', 'unmapped']) {
    await run(`set test.subject='${subject}'`);
    for (const t of [...entities, 'k23_staff_assignments'])
      assert.equal(
        (await db.query('select * from ' + t)).rows.length,
        subject === 'firebase-owner' ? 1 : 0,
      );
  }
  await run("set test.subject='firebase-other'");
  await assert.rejects(contract(), /insufficient_privilege|permission denied/);
  await assert.rejects(
    run(
      `insert into k23_staff_assignments(owner_id,building_id,staff_name,staff_phone,role_type) values ('${other}','${building}','Test','0900000000','manager')`,
    ),
    /row-level security/,
  );
  await run("set test.subject='firebase-owner'");
  await assert.rejects(
    run(`update k23_issues set building_id='${other}'`),
    /Phòng không thuộc/,
  );
  await assert.rejects(
    run(`update meter_readings set building_service_id='${other}'`),
    /Dịch vụ/,
  );
  await assert.rejects(
    run(`update k23_expenses set building_id='${other}'`),
    /Tòa nhà/,
  );
  await run('reset role;set role anon');
  await assert.rejects(contract(), /permission denied/);
  await assert.rejects(
    run('select * from k23_staff_assignments'),
    /permission denied/,
  );
  console.log(
    'PASS 057 rollback, repeat, room ownership, readings, contracts, expenses, issues, staff and RLS',
  );
} finally {
  await db.close();
}
