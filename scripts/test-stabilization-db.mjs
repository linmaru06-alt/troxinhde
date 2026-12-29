// Disposable PostgreSQL, no network or credentials. Only dependent tables are fixtures.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
const db = new PGlite();
const sql = name => readFileSync('specs/stabilization/sql/'+name+'.sql','utf8');
const users=['renter','owner','admin','other'];
const ids=users.map((_,i)=>'00000000-0000-4000-8000-00000000000'+(i+1));
try {
  await db.exec(`
    create role authenticated;
    create role anon;
    create schema auth;
    create function auth.uid() returns uuid language sql as $$select current_setting('test.uid')::uuid$$;
    create function auth.jwt() returns jsonb language sql as $$select jsonb_build_object('sub',current_setting('test.uid'))$$;
    create table profiles(id uuid primary key, firebase_uid text unique);
    create table saved_rooms(user_id uuid, room_id uuid);
    alter table saved_rooms enable row level security;
    create policy own on saved_rooms for all using(auth.uid()=user_id) with check(auth.uid()=user_id);
    grant select,insert on saved_rooms to authenticated;
    create table viewing_requests(id uuid primary key default gen_random_uuid(),room_id uuid,renter_id uuid,
      owner_id uuid,requested_date date,requested_time text,contact_phone text,message text,status text,
      updated_at timestamptz,owner_response_note text);
  `);
  for (const [i,user] of users.entries()) {
    await db.query('insert into profiles values ($1,$2)',[ids[i],user]);
  }
  const files=await import('node:fs').then(fs=>fs.readdirSync('supabase/migrations'));
  const load=prefix=>readFileSync('supabase/migrations/'+files.find(n=>n.startsWith(prefix)),'utf8');
  const identity=load('032_');
  const start=identity.indexOf('CREATE OR REPLACE FUNCTION public.current_profile_id()');
  assert(start>=0);
  await db.exec(identity.slice(start, identity.indexOf('$$;', start)+3));
  await db.exec(sql('054_firebase_saves'));
  await db.exec("set role authenticated; set test.uid='renter'");
  await db.query('insert into saved_rooms values ($1,$2)',[ids[0],ids[2]]);
  await db.query("insert into saved_listings values ($1,'roommate',$2,now())",[ids[0],ids[2]]);
  await db.exec('reset role');
  await db.exec(sql('054_firebase_saves'));
  for (const user of users) {
    await db.exec(`set role authenticated; set test.uid='${user}'`);
    for (const table of ['saved_rooms','saved_listings']) {
      assert.equal((await db.query('select * from '+table)).rows.length,user==='renter'?1:0);
    }
    await db.exec('reset role');
  }
  await db.exec('set role anon');
  await assert.rejects(db.query('select * from saved_listings'),/permission denied/);
  await db.exec('reset role');
  await db.exec(load('045_slot'));
  const fsm=load('047_booking');
  await db.exec(fsm);
  const extended = process.argv.includes('--056');
  const bundle=readFileSync('specs/stabilization/'+(extended ? 'TROXINH_FIX_056_ALL_IN_ONE.sql' : 'TroXinh-Supabase.sql'),'utf8');
  await assert.rejects(db.exec(bundle),/Thiếu cấu hình nền/);
  await db.exec('rollback');
  await db.exec(`
    create function public.is_admin() returns boolean language sql as $$select current_setting('test.uid')='admin'$$;
    create table rooms(id uuid primary key, owner_id uuid, title text);
    create table notifications(user_id uuid,type text,title text,body text,cta_url text,cta_label text,is_read boolean);
    grant select on booking_audit_logs to authenticated;
    grant select,update,insert on viewing_requests to authenticated,anon;
    create policy legacy on viewing_requests for all using(true);
  `);
  await db.query('insert into rooms values ($1,$2,$3)',[ids[2],ids[1],'Phòng thử']);
  if (extended) await db.exec(`
    alter table profiles add column role text, add column app_role text, add column updated_at timestamptz, add column owner_application_status text;
    create table owner_applications(id uuid primary key,user_id uuid,status text, reviewed_at timestamptz);
    create table buildings(id uuid primary key,owner_id uuid);
    grant select on buildings to authenticated;
    insert into buildings values ('${ids[0]}','${ids[1]}');
    insert into owner_applications values ('${ids[0]}','${ids[3]}','pending',null);
    alter table rooms add column building_id uuid, add column published_at timestamptz, add column created_at timestamptz default now(),
      add column expires_at timestamptz default now()+interval '30 days', add column status text default 'available',
      add column moderation_status text default 'approved', add column availability_status text default 'available',
      add column is_boosted boolean default false, add column boost_expires_at timestamptz;
    create table k23_expenses(owner_id uuid);
    create table k23_tenants(id uuid primary key default gen_random_uuid(),owner_id uuid,full_name text,phone text,email text,id_card_number text,hometown text,vehicle_plate text,id_card_front_url text,id_card_back_url text);
    create table k23_contracts(id uuid primary key default gen_random_uuid(),contract_code text,owner_id uuid,room_id uuid,tenant_id uuid,start_date date,end_date date,rent_amount numeric,deposit_amount numeric,payment_cycle_months int,payment_due_day int,status text,notes text,updated_at timestamptz);
    grant select,insert,update on k23_contracts,k23_tenants,rooms to authenticated;
    alter table rooms enable row level security;
    create policy qa_rooms on rooms for all using(owner_id=current_profile_id());
    create policy own on k23_expenses using(owner_id=auth.uid());
  `);
  const report = bundle.slice(bundle.lastIndexOf('with checks'));
  if (!extended) assert.equal((await db.query(report)).rows[0].ket_qua, 'CHƯA ĐỦ');
  await assert.rejects(db.exec(bundle.replace('create policy booking_participants_only ', 'create policy invalid_test_policy ')), /Hủy cập nhật/);
  assert.equal((await db.query("select to_regprocedure('public.occupied_viewing_slots(uuid,date)') as fn")).rows[0].fn, null);
  for (let attempt=0; attempt<2; attempt++) {
    const result = await db.exec(bundle);
    assert.deepEqual(result.at(-1).rows[0], {so_muc_dat:extended?'14/14':'7/7', ...(extended?{tin_het_han:0,phong_can_kiem_tra_toa:1}:{}),ket_qua:'ĐẠT',con_thieu:null});
  }
  const act = i=>db.exec(`reset role; set role authenticated; set test.uid='${users[i]}'`);
  const slot='14:00 - 15:00 (Chiều)';
  const next='15:30 - 16:30 (Chiều)';
  const book=async (i,time)=>(await db.query("select book_viewing_slot_atomic($1,$2,$3,current_date+2,$4,'0912345678',null) as result",[ids[2],ids[i],ids[1],time])).rows[0].result;
  await act(0);
  await assert.rejects(book(3,slot),/insufficient_privilege|permission denied/);
  if (extended) {
    const approve = () => db.query("select approve_owner_056($1,$2)",[ids[0],ids[3]]);
    await assert.rejects(approve(),/permission denied|insufficient_privilege/);
    const staff = () => db.query("insert into k23_staff_assignments(building_id,owner_id,staff_name,staff_phone,role_type) values($1,$2,'QA','0123456789','manager')",[ids[0],ids[1]]);
    await assert.rejects(staff(),/row-level security/);
    await act(1);
    await staff();
    const rpc=async(op,payload)=>(await db.query('select contract_056($1,$2) as c',[op,JSON.stringify(payload)])).rows[0].c;
    const params={room_id:ids[2],tenant_name:'QA',tenant_phone:'0912345678',start_date:'2026-01-01',end_date:'2099-01-01',rent_amount:100,deposit_amount:50};
    const contract=await rpc('create',params);
    await assert.rejects(rpc('create',params),/đã có/);
    assert.equal((await rpc('renew',{contract_id:contract.id,months:1})).end_date,'2099-02-01');
    await act(0);
    await assert.rejects(rpc('terminate',{contract_id:contract.id}));
    await act(1);
    assert.equal((await rpc('terminate',{contract_id:contract.id})).status,'terminated');
    await act(2);
    await approve();
    await assert.rejects(approve(),/no rows/);
    await db.exec("reset role; update rooms set expires_at=now()-interval '1 day'");
    assert.equal((await db.query("select app_role from profiles where id=$1",[ids[3]])).rows[0].app_role,'owner');
    await assert.rejects(db.exec("update rooms set is_boosted=true"), /không còn/);
    await act(0);
    assert.equal((await db.query('select * from k23_staff_assignments')).rows.length,0);
    assert.equal((await book(0,slot)).success,false);
    await db.exec("reset role; update rooms set expires_at=now()+interval '1 day'");
    await act(0);
    assert.equal((await db.query("select book_viewing_slot_atomic($1,$2,$3,current_date+2,$4,'123',null) as result",[ids[2],ids[0],ids[1],slot])).rows[0].result.success,false);
  }
  if (extended) {
    const patch=readFileSync("docs/sql/061.sql","utf8");
    await db.exec("reset role");
    await db.exec(patch); await db.exec(patch);
    assert.equal((await db.query("select public.viewing_future_061((clock_timestamp() at time zone $$Asia/Ho_Chi_Minh$$)::date, to_char(clock_timestamp() at time zone $$Asia/Ho_Chi_Minh$$,$$HH24:MI$$)) as ok")).rows[0].ok,false);
    await db.exec("begin");
    await act(0);
    const stale=[];
    for(let hour of ["08:30 - 09:30 (Sáng)","09:30 - 10:30 (Sáng)","10:30 - 11:30 (Trưa)",slot,next]) stale.push(await book(0,hour));
    assert.ok(stale.every(x=>x.success));
    assert.equal((await book(0,"19:00 - 20:00 (Tối)")).error_code,"MAX_PENDING_LIMIT_REACHED");
    await db.exec("reset role;update viewing_requests set requested_date=current_date-2");
    await act(1);
    assert.equal((await db.query("select transition_booking_status($1,$2,$3,$4,null,null) as result",[stale[0].booking_id,"confirmed",ids[1],"owner"])).rows[0].result.error_code,"SLOT_EXPIRED");
    await act(0);
    assert.ok((await book(0,slot)).success);
    await db.exec("rollback"); await act(0);
  }
  const first=await book(0,slot);
  assert.equal(first.success,true);
  const id=first.booking_id;
  await act(3);
  assert.equal((await book(3,slot)).error_code,'SLOT_ALREADY_BOOKED');
  assert.equal((await db.query('select * from viewing_requests')).rows.length,0);
  assert.equal((await db.query('select * from occupied_viewing_slots($1,current_date+2)',[ids[2]])).rows[0].requested_time,slot);
  const move=async (booking,status,i,note=null)=>(await db.query('select transition_booking_status($1,$2,$3,$4,null,$5) as result',[booking,status,ids[i],i===3?'renter':users[i],note])).rows[0].result;
  await assert.rejects(move(id,'confirmed',1),/insufficient_privilege|permission denied/);
  await assert.rejects(db.query("update viewing_requests set status='completed'"),/permission denied/);
  const other=await book(3,next);
  await act(1);
  assert.equal((await move(id,'rescheduled',1,next)).success,true);
  await act(0);
  assert.equal((await move(id,'confirmed',0)).error_code,'SLOT_ALREADY_BOOKED');
  await act(3);
  assert.equal((await move(other.booking_id,'cancelled_by_renter',3)).success,true);
  await act(0);
  assert.equal((await move(id,'confirmed',0)).success,true);
  assert.equal((await db.query('select requested_time from viewing_requests')).rows[0].requested_time,next);
  assert.equal((await move(id,'confirmed',0)).success,false);
  await act(1);
  assert.equal((await move(id,'completed',1)).success,true);
  await act(0);
  assert.equal((await db.query('select * from booking_audit_logs')).rows.length,3);
  await db.exec('reset role');
  assert.equal((await db.query('select * from notifications')).rows.length,4);
  assert.equal((await db.query('select * from saved_listings')).rows.length,1);
  await db.exec('set role anon');
  await assert.rejects(book(0,slot),/permission denied/);
  console.log('PASS bundled migration twice, preflight, RLS, slots, reschedule, conflict, cancel, completion, audit and notifications');
} finally { await db.close(); }
