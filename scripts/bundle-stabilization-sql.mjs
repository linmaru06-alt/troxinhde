import { readFileSync, writeFileSync } from 'node:fs';
const dir = 'specs/stabilization/';
const read = name => readFileSync(dir+'sql/'+name+'.sql','utf8');
const body = ['054_firebase_saves', '055_booking_participants'].map(name =>
  '-- '+name+'\n'+read(name).replace(/^begin;$/m,'').replace(/commit;\s*$/,'').trim()
).join('\n');
const checks = read('checks').split('select ten as hang_muc')[0].trim();

// Use SQL string literals so editor-side parsing doesn't depend on nested dollar tags.
const quote = text => "'" + text.replaceAll("'", "''") + "'";
const block = `declare
-- Sao lưu trước. Chạy toàn bộ cùng bản web mới. Không bôi đen riêng một đoạn.
-- Mọi thay đổi và kiểm tra nằm trong cùng một khối DO nguyên tử.
  missing text;
begin
  perform set_config('lock_timeout','5s',true);
  perform set_config('search_path','pg_catalog,public,pg_temp',true);
  missing := (select string_agg(label, ', ') from (values
    ('032 current_profile_id()', to_regprocedure('public.current_profile_id()') is not null),
    ('032 is_admin()', to_regprocedure('public.is_admin()') is not null),
    ('profiles', to_regclass('public.profiles') is not null),
    ('rooms', to_regclass('public.rooms') is not null),
    ('saved_rooms', to_regclass('public.saved_rooms') is not null),
    ('notifications', to_regclass('public.notifications') is not null),
    ('viewing_requests', to_regclass('public.viewing_requests') is not null)
  ) as prereq(label,ok) where not ok);
  if missing is not null then
    raise exception 'Thiếu cấu hình nền %. Dừng cập nhật.', missing;
  end if;
  perform id,firebase_uid from public.profiles limit 0;
  perform id,title,owner_id from public.rooms limit 0;
  perform user_id,room_id from public.saved_rooms limit 0;
  perform user_id,type,title,body,cta_url,cta_label,is_read from public.notifications limit 0;
  perform id,room_id,owner_id,renter_id,requested_date,requested_time,status,contact_phone,message from public.viewing_requests limit 0;

  -- Bổ sung phần cần thiết của 045 và 047 nếu chưa có.
  begin
    create unique index if not exists idx_unique_active_viewing_slot
      on public.viewing_requests(room_id,requested_date,requested_time)
      where status in ('pending','confirmed');
  exception when unique_violation then
    raise exception 'Có lịch đang trùng giờ. Dừng cập nhật, giữ nguyên các lịch.';
  end;
  if not exists (select 1 from pg_index where indexrelid=to_regclass('public.idx_unique_active_viewing_slot')
      and indrelid='public.viewing_requests'::regclass and indisunique and indisvalid
      and indnkeyatts=3 and pg_get_indexdef(indexrelid,1,true)='room_id'
      and pg_get_indexdef(indexrelid,2,true)='requested_date'
      and pg_get_indexdef(indexrelid,3,true)='requested_time'
      and pg_get_expr(indpred,indrelid) like '%pending%confirmed%') then
    raise exception 'Chỉ mục chống trùng lịch 045 khác cấu trúc dự kiến.';
  end if;
  create table if not exists public.booking_audit_logs (
    id uuid primary key default gen_random_uuid(),
    booking_id uuid not null references public.viewing_requests(id) on delete cascade,
    from_status text, to_status text not null, actor_id uuid,
    actor_role text not null check(actor_role in ('renter','owner','system','admin')),
    actor_name text, note text, created_at timestamptz not null default now()
  );
  perform booking_id,from_status,to_status,actor_id,actor_role,actor_name,note from public.booking_audit_logs limit 0;
  create index if not exists idx_booking_audit_booking_id on public.booking_audit_logs(booking_id,created_at);
  alter table public.booking_audit_logs enable row level security;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='booking_audit_logs'
      and policyname='booking_audit_logs_read_policy') then
    create policy booking_audit_logs_read_policy on public.booking_audit_logs for select to authenticated using(false);
  end if;
  grant select on public.booking_audit_logs to authenticated;
  revoke select on public.booking_audit_logs from public,anon;

${body.replace(/\$\$([\s\S]*?)\$\$/g, (_, sql) => quote(sql))}
  if not exists (select 1 from pg_trigger where tgrelid='public.booking_audit_logs'::regclass
      and tgname='trg_booking_outbox_notify') then
    create trigger trg_booking_outbox_notify after insert on public.booking_audit_logs
      for each row execute function public.trg_booking_outbox_notify_fn();
  end if;
  perform user_id,kind,listing_id,created_at from public.saved_listings limit 0;
  if has_table_privilege('authenticated','public.viewing_requests','INSERT,UPDATE,DELETE')
     or has_function_privilege('anon','public.transition_booking_status(uuid,text,uuid,text,text,text)','EXECUTE')
     or has_function_privilege('anon','public.book_viewing_slot_atomic(uuid,uuid,uuid,date,text,text,text)','EXECUTE') then
    raise exception 'Quyền ghi lịch chưa được giới hạn. Hủy cập nhật.';
  end if;
  missing := (${checks}
  select string_agg(ten, ', ') from checks where ok is not true);
  if missing is not null then
    raise exception 'Hủy cập nhật. Chưa đạt kiểm tra %', missing;
  end if;
  notify pgrst, 'reload schema';
end;`;
writeFileSync(dir+'TroXinh-Supabase.sql', `-- BAT DAU TRO XINH V2
do ${quote(block)};

${checks}
select count(*) filter (where ok) || '/' || count(*) as so_muc_dat,
  case when bool_and(ok is true) then 'ĐẠT' else 'CHƯA ĐỦ' end as ket_qua,
  string_agg(ten, ', ') filter (where ok is not true) as con_thieu
from checks;
-- HET TRO XINH V2
`);
