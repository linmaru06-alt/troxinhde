-- Trọ Xinh 065B (migration 066). Chạy toàn bộ sau 063. Không sửa tin cũ.
begin;
set local lock_timeout = '5s';
select 'public.require_admin_063()'::regprocedure;
select id,owner_id,moderation_status,status,title from public.rooms limit 0;
select user_id,type,title,body,cta_url,cta_label,is_read from public.notifications limit 0;

create or replace function public.room_owner_066() returns uuid
language sql stable security definer set search_path=pg_catalog,public,pg_temp
as $fn$
  select p.id from public.profiles p
  where p.id=public.current_profile_id() and p.app_role='owner'
    and p.firebase_uid=auth.jwt()->>'sub'
    and auth.jwt()->>'iss'='https://securetoken.google.com/troxinh-eb'
    and auth.jwt()->>'aud'='troxinh-eb'
    and coalesce(auth.jwt()->'firebase'->>'sign_in_provider','') not in ('','anonymous')
    and p.firebase_uid !~* '^demo[_-]'
    and coalesce(to_jsonb(p)->>'is_demo_account','false')='false'
    and coalesce(to_jsonb(p)->>'is_banned','false')='false'
$fn$;

create or replace function public.room_admin_066() returns boolean
language plpgsql stable security definer set search_path=pg_catalog,public,pg_temp
as $fn$
begin
  perform public.require_admin_063();
  return true;
exception when insufficient_privilege then return false;
end;
$fn$;
revoke all on function public.room_owner_066(), public.room_admin_066() from public;
grant execute on function public.room_owner_066(), public.room_admin_066() to anon,authenticated;

alter table public.rooms enable row level security;
alter table public.rooms alter column moderation_status set default 'pending';
-- Restrictive policies also apply when legacy permissive policies exist.
drop policy if exists room_read_guard_066 on public.rooms;
create policy room_read_guard_066 on public.rooms as restrictive for select to anon,authenticated
using (moderation_status='approved' or owner_id=(select public.room_owner_066()) or (select public.room_admin_066()));
drop policy if exists room_review_read_066 on public.rooms;
create policy room_review_read_066 on public.rooms for select to anon,authenticated
using (owner_id=(select public.room_owner_066()) or (select public.room_admin_066()));
drop policy if exists room_review_update_066 on public.rooms;
create policy room_review_update_066 on public.rooms for update to anon,authenticated
using ((select public.room_admin_066())) with check ((select public.room_admin_066()));
drop policy if exists room_update_guard_066 on public.rooms;
create policy room_update_guard_066 on public.rooms as restrictive for update to anon,authenticated
using (owner_id=(select public.room_owner_066()) or (select public.room_admin_066()))
with check (owner_id=(select public.room_owner_066()) or (select public.room_admin_066()));
drop policy if exists room_insert_guard_066 on public.rooms;
create policy room_insert_guard_066 on public.rooms as restrictive for insert to anon,authenticated
with check (owner_id=(select public.room_owner_066()) and moderation_status='pending');

create or replace function public.guard_review_066() returns trigger
language plpgsql security invoker set search_path=pg_catalog,public,pg_temp
as $fn$
begin
  if current_user not in ('anon','authenticated') then return new; end if;
  if tg_op='INSERT' then
    new.moderation_status:='pending';
    new.status:='pending';
    new.rejection_reason:=null;
  elsif (new.moderation_status is distinct from old.moderation_status
      or new.owner_id is distinct from old.owner_id
      or new.rejection_reason is distinct from old.rejection_reason)
      and not public.room_admin_066() then
    raise exception 'Không có quyền thay đổi kiểm duyệt phòng' using errcode='42501';
  end if;
  return new;
end;
$fn$;
drop trigger if exists guard_review_066 on public.rooms;
create trigger guard_review_066 before insert or update on public.rooms
for each row execute function public.guard_review_066();

alter table public.notifications enable row level security;
drop policy if exists review_notice_read_066 on public.notifications;
create policy review_notice_read_066 on public.notifications as restrictive for select to anon,authenticated
using (cta_url is distinct from '/admin/kiem-duyet' or (user_id=(select public.current_profile_id()) and (select public.room_admin_066())));

create or replace function public.notify_review_066() returns trigger
language plpgsql security definer set search_path=pg_catalog,public,pg_temp
as $fn$
begin
  insert into public.notifications(user_id,type,title,body,cta_url,cta_label,is_read)
  select p.id,'system','Phòng trọ mới cần duyệt',
    concat('Tin phòng ',left(coalesce(new.title,new.name),140),' đang chờ kiểm duyệt.'),
    '/admin/kiem-duyet','Kiểm duyệt',false
  from public.profiles p where p.app_role='admin'
    and p.firebase_uid !~* '^demo[_-]'
    and coalesce(to_jsonb(p)->>'is_demo_account','false')='false'
    and coalesce(to_jsonb(p)->>'is_banned','false')='false';
  return new;
end;
$fn$;
revoke all on function public.notify_review_066(),public.guard_review_066() from public,anon,authenticated;
drop trigger if exists notify_review_066 on public.rooms;
create trigger notify_review_066 after insert on public.rooms
for each row when (new.moderation_status='pending') execute function public.notify_review_066();

do $verify$
begin
  if exists(select 1 from pg_publication where pubname='supabase_realtime')
    and not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='rooms') then
    alter publication supabase_realtime add table public.rooms;
  end if;
  if (select count(*) from pg_trigger where tgrelid='public.rooms'::regclass and tgname in ('guard_review_066','notify_review_066') and tgenabled='O')<>2 then
    raise exception 'Thiếu trigger kiểm duyệt';
  end if;
end;
$verify$;
notify pgrst, 'reload schema';
commit;
select '065B OK - Đã cài kiểm duyệt phòng' as ket_qua;
