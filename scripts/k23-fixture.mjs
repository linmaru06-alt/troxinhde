const owner = '00000000-0000-0000-0000-000000000002',
  building = 'd0000000-0000-0000-0000-000000000001',
  room = 'c0000000-0000-0000-0000-000000000001',
  other = '00000000-0000-4000-8000-000000000003',
  service = '00000000-0000-4000-8000-000000000005';
const entities = [
  'k23_expenses',
  'k23_issues',
  'k23_contracts',
  'k23_tenants',
  'building_services',
  'meter_readings',
];

export async function setup(db) {
  await db.exec(`
create role authenticated;
create role anon;
create schema auth;
create function auth.uid() returns uuid language sql as $$select current_setting('test.subject')::uuid$$;
create table profiles(id uuid primary key,firebase_uid text);
insert into profiles values ('${owner}','firebase-owner'),('${other}','firebase-other');
create function current_profile_id() returns uuid language sql stable security definer as $$select id from profiles where firebase_uid=current_setting('test.subject')$$;
create table buildings(id uuid primary key,name text,address text,owner_id uuid);
insert into buildings values ('${building}','Nhà Mộc',null,'${owner}'),('${other}','B',null,'${other}');
create table rooms(id uuid primary key,room_number text,price numeric,title text,building_id uuid,owner_id uuid,status text,availability_status text);
insert into rooms(id,owner_id) values ('${room}','${owner}');
alter table rooms enable row level security;
create policy owner_only on rooms using(owner_id=current_profile_id());
create table service_catalog(id uuid,icon text,charge_type text);
create table building_services(id uuid,owner_id uuid,building_id uuid,service_id uuid,custom_price numeric,is_active boolean,created_at timestamptz);
insert into building_services(id,owner_id,building_id) values ('${service}','${owner}','${building}');
create table meter_readings(room_id uuid,owner_id uuid,building_service_id uuid,billing_month int,billing_year int,previous_reading numeric,current_reading numeric);
create table k23_tenants(id uuid primary key default gen_random_uuid(),owner_id uuid,full_name text,phone text);
create table k23_contracts(id uuid default gen_random_uuid(),owner_id uuid,contract_code text,room_id uuid,tenant_id uuid,start_date date,end_date date,rent_amount numeric,deposit_amount numeric,payment_cycle_months int,payment_due_day int,status text,created_at timestamptz);
create table k23_issues(id uuid default gen_random_uuid(),owner_id uuid,building_id uuid,room_id uuid,title text,description text,status text,priority text,repair_cost numeric,created_at timestamptz default now());
create table k23_expenses(id uuid default gen_random_uuid(),owner_id uuid,building_id uuid,title text,category text,expense_date date,amount numeric);
grant select on buildings to authenticated;
grant select,update on rooms to authenticated;
${entities
  .map(
    (t) => `alter table ${t} enable row level security;
grant select,insert,update on ${t} to authenticated;
create policy own on ${t} using(owner_id=auth.uid()) with check(owner_id=auth.uid());`,
  )
  .join('\n')}
`);
}
export { owner, building, other, room, service, entities };
