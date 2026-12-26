-- Run as part of the atomic bundle generated with --056.
begin;
perform id,user_id,status,reviewed_at from public.owner_applications limit 0;
perform id,app_role,role,owner_application_status,updated_at from public.profiles limit 0;
perform id,owner_id,building_id,created_at,expires_at,published_at,status,moderation_status,availability_status,is_boosted,boost_expires_at from public.rooms limit 0;

-- Firebase subjects are text. Preserve each policy's predicates and roles.
do $$
declare pol record; clauses text;
begin
  for pol in select * from pg_policies where schemaname='public'
    and tablename in ('messages','conversations','k23_issues','k23_expenses','k23_contracts','k23_tenants','meter_readings','building_services')
    and (qual like '%auth.uid()%' or with_check like '%auth.uid()%')
  loop
    clauses := coalesce(' using (' || replace(pol.qual,'auth.uid()','public.current_profile_id()') || ')','')
            || coalesce(' with check (' || replace(pol.with_check,'auth.uid()','public.current_profile_id()') || ')','');
    execute format('alter policy %I on public.%I%s',pol.policyname,pol.tablename,clauses);
  end loop;
end;
$$;

alter table public.rooms enable row level security;
revoke delete on public.rooms from public,anon;
drop policy if exists room_delete_guard_056 on public.rooms;
create policy room_delete_guard_056 on public.rooms as restrictive for delete to public
  using (owner_id=public.current_profile_id() or public.is_admin());

create or replace function public.guard_boost_056() returns trigger
language plpgsql set search_path=pg_catalog,public,pg_temp as $$
begin
  if new.is_boosted and (not coalesce(old.is_boosted,false) or new.boost_expires_at is distinct from old.boost_expires_at)
    and (coalesce(new.expires_at,coalesce(new.published_at,new.created_at)+interval '30 days') <= now()
      or new.moderation_status is distinct from 'approved'
      or new.status not in ('available','Còn trống') or new.availability_status='rented') then
    raise exception 'Tin không còn khả dụng để đẩy.';
  end if;
  return new;
end;
$$;
drop trigger if exists guard_boost_056 on public.rooms;
create trigger guard_boost_056 before update of is_boosted,boost_expires_at on public.rooms
  for each row execute function public.guard_boost_056();

create or replace function public.approve_owner_056(p_application uuid,p_user text)
returns void language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare target uuid;
begin
  if public.is_admin() is not true then raise insufficient_privilege; end if;
  select p.id into strict target from public.owner_applications a
    join public.profiles p on p.id::text=a.user_id::text
    where a.id=p_application and a.status='pending' and p.id::text=p_user
    and p.app_role is distinct from 'admin' and p.role is distinct from 'admin'
    for update of a,p;
  update public.profiles set app_role='owner',role='owner',owner_application_status='approved',updated_at=now()
    where id=target;
  update public.owner_applications set status='approved',reviewed_at=now() where id=p_application;
end;
$$;
revoke execute on function public.approve_owner_056(uuid,text) from public,anon;
grant execute on function public.approve_owner_056(uuid,text) to authenticated;

create table if not exists public.k23_staff_assignments (
  id uuid primary key default gen_random_uuid(),
  building_id uuid not null references public.buildings(id),
  owner_id uuid not null references public.profiles(id),
  staff_user_id uuid references public.profiles(id),
  staff_name text not null, staff_phone text not null, building_name text,
  role_type text not null, can_record_meter boolean not null default false,
  can_manage_issues boolean not null default false, can_collect_cash boolean not null default false,
  can_view_revenue boolean not null default false, created_at timestamptz not null default now()
);
perform building_id,owner_id,staff_name,staff_phone,building_name,role_type,can_record_meter,can_manage_issues,can_collect_cash,can_view_revenue,created_at from public.k23_staff_assignments limit 0;
create index if not exists staff_owner_056 on public.k23_staff_assignments(owner_id,building_id);
alter table public.k23_staff_assignments enable row level security;
revoke all on public.k23_staff_assignments from public,anon;
grant select,insert,update,delete on public.k23_staff_assignments to authenticated;
drop policy if exists staff_owner_056 on public.k23_staff_assignments;
drop policy if exists staff_boundary_056 on public.k23_staff_assignments;
create policy staff_boundary_056 on public.k23_staff_assignments as restrictive for all to authenticated
  using (owner_id=public.current_profile_id() and exists (
    select 1 from public.buildings b where b.id=k23_staff_assignments.building_id and b.owner_id=public.current_profile_id()))
  with check (owner_id=public.current_profile_id() and exists (
    select 1 from public.buildings b where b.id=k23_staff_assignments.building_id and b.owner_id=public.current_profile_id()));
create policy staff_owner_056 on public.k23_staff_assignments for all to authenticated
  using (owner_id=public.current_profile_id()) with check (owner_id=public.current_profile_id());
-- All writes run under the caller's RLS, in one transaction.
create or replace function public.contract_056(op text, payload jsonb) returns jsonb
language plpgsql security invoker set search_path=pg_catalog,public,pg_temp as $$
declare
  actor uuid := public.current_profile_id();
  rid uuid;
  tid uuid;
  cid uuid;
  result jsonb;
  months integer;
begin
  if actor is null then raise insufficient_privilege; end if;
  if op='create' then
    rid := (payload->>'room_id')::uuid;
  else
    cid := (payload->>'contract_id')::uuid;
    select room_id into strict rid from public.k23_contracts where id=cid and owner_id=actor;
  end if;
  perform 1 from public.rooms where id=rid and owner_id=actor for update;
  if not found then raise insufficient_privilege; end if;
  if op='create' then
    if not coalesce((payload->>'is_roommate_member')::boolean,false)
       and exists(select 1 from public.k23_contracts where room_id=rid and status='active' and end_date>=current_date) then
      raise exception 'Phòng đã có hợp đồng đang hoạt động.';
    end if;
    if (payload->>'end_date')::date <= (payload->>'start_date')::date
       or (payload->>'rent_amount')::numeric < 0 or (payload->>'deposit_amount')::numeric < 0 then
      raise exception 'Thời hạn hoặc số tiền không hợp lệ.';
    end if;
    tid := (payload->>'tenant_id')::uuid;
    if tid is null then
      insert into public.k23_tenants(owner_id,full_name,phone,email,id_card_number,hometown,vehicle_plate,id_card_front_url,id_card_back_url)
      values(actor,payload->>'tenant_name',payload->>'tenant_phone',payload->>'tenant_email',payload->>'tenant_id_card',
        payload->>'tenant_hometown',payload->>'tenant_vehicle_plate',payload->>'tenant_id_front_url',payload->>'tenant_id_back_url')
      returning id into strict tid;
    elsif not exists(select 1 from public.k23_tenants where owner_id=actor and id=tid) then
      raise insufficient_privilege;
    end if;
    insert into public.k23_contracts as c(contract_code,owner_id,room_id,tenant_id,start_date,end_date,rent_amount,deposit_amount,
      payment_cycle_months,payment_due_day,status,notes)
    values('HD-'||left(gen_random_uuid()::text,8),actor,rid,tid,(payload->>'start_date')::date,(payload->>'end_date')::date,
      (payload->>'rent_amount')::numeric,(payload->>'deposit_amount')::numeric,coalesce((payload->>'payment_cycle_months')::int,1),
      coalesce((payload->>'payment_due_day')::int,5),'active',payload->>'notes')
    returning to_jsonb(c) into strict result;
    update public.rooms set status='rented',availability_status='rented' where id=rid and owner_id=actor;
    if not found then raise insufficient_privilege; end if;
  elsif op='renew' then
    months := (payload->>'months')::integer;
    if months is null or months<=0 then raise exception 'Số tháng không hợp lệ.'; end if;
    update public.k23_contracts as c set end_date=(end_date+make_interval(months=>months))::date,status='active',updated_at=now()
      where id=cid and owner_id=actor and room_id=rid and status='active' returning to_jsonb(c) into strict result;
  elsif op='terminate' then
    update public.k23_contracts as c set status='terminated',updated_at=now()
      where id=cid and owner_id=actor and room_id=rid and status<>'terminated' returning to_jsonb(c) into strict result;
    if not exists(select 1 from public.k23_contracts where room_id=rid and status='active' and end_date>=current_date) then
      update public.rooms set status='available',availability_status='available' where id=rid and owner_id=actor;
      if not found then raise insufficient_privilege; end if;
    end if;
  else raise exception 'Thao tác hợp đồng không hợp lệ.';
  end if;
  return result;
end;
$$;
revoke execute on function public.contract_056(text,jsonb) from public,anon;
grant execute on function public.contract_056(text,jsonb) to authenticated;
commit;
