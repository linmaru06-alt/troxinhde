import { PGlite } from '@electric-sql/pglite';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const db = new PGlite();
const migration = name => readFileSync('supabase/migrations/'+name+'.sql','utf8');
const owner = '10000000-0000-4000-8000-000000000001';
const run = sql => db.exec(sql);
const read = async sql => (await db.query(sql)).rows;
const login = uid => run(`reset role; set test.uid='${uid}'; set role anon;`);
try {
 await run(`create role anon; create role authenticated;
 create schema auth;
 create function auth.jwt() returns jsonb language sql as $$
 select jsonb_build_object('sub',current_setting('test.uid'),'iss','https://securetoken.google.com/troxinh-eb','aud','troxinh-eb','firebase',jsonb_build_object('sign_in_provider','google.com')) $$;
 create table profiles(id uuid primary key default gen_random_uuid(),firebase_uid text,app_role text);
 insert into profiles values ('${owner}','owner','owner');
 insert into profiles(firebase_uid,app_role) values ('admin','admin'),('demo_admin','admin'),('other','owner'),('tenant','renter');
 create function current_profile_id() returns uuid language sql security definer as $$select id from profiles where firebase_uid=auth.jwt()->>'sub'$$;
 create function private_admin_058() returns boolean language sql as $$select app_role='admin' from profiles where id=current_profile_id()$$;
 create table rooms(owner_id uuid,id serial primary key,moderation_status text,status text,title text,name text,rejection_reason text);
 create table notifications(user_id uuid,type text,title text,body text,cta_url text,cta_label text,is_read boolean);
 grant select,insert,update on rooms,notifications to anon,authenticated;
 grant usage on sequence rooms_id_seq to anon,authenticated;
 create policy old on rooms for all using(true) with check(true);
 create policy notices on notifications for all using(true) with check(true);`);
 await run(migration('063_firebase_admin').split('create or replace function public.admin_counts_063')[0]+'commit;');
 const sql=migration('066_room_review');
 await run(sql); await run(sql);
 await login('owner');
 assert.deepEqual(await read(`insert into rooms(owner_id,title,moderation_status,status) values ('${owner}','QA','approved','available') returning moderation_status,status`),[{moderation_status:'pending',status:'pending'}]);
 await assert.rejects(read("update rooms set moderation_status='approved'"),/kiểm duyệt/);
 for(const uid of ['', 'tenant','other','demo_admin']){
   await login(uid);
   assert.deepEqual(await read('select * from rooms'),[]);
   assert.deepEqual(await read('select * from notifications'),[]);
   await assert.rejects(read(`insert into rooms(owner_id) values ('${owner}')`),/row-level security/);
 }
 await login('admin');
 assert.equal((await read("select * from rooms where moderation_status='pending'")).length,1);
 assert.equal((await read("select * from notifications where user_id=current_profile_id()")).length,1);
 assert.equal((await read("update rooms set moderation_status='approved',status='available' where moderation_status='pending' returning id")).length,1);
 await login('');
 assert.equal((await read("select * from rooms")).length,1);
 console.log('PASS 066 rerun, owner, guest, tenant, other owner, demo exclusion, admin notification, approval and public visibility');
} finally {await db.close()}
