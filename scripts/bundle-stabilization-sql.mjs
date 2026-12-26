import { readFileSync,writeFileSync } from 'node:fs';
const migrations = ['054_firebase_saves', '055_booking_participants'];
const body = migrations.map(name => {
  const sql=readFileSync('specs/stabilization/sql/'+name+'.sql','utf8');
  return '-- '+name+'\n'+sql.replace(/^begin;$/m,'').replace(/commit;\s*$/,'');
}).join('\n');
writeFileSync('specs/stabilization/TroXinh-Supabase.sql', `-- Trọ Xinh 054 + 055. Chạy cùng bản web đã cập nhật. Không chứa tài khoản hay khóa.
-- Bản gộp tạo từ scripts/bundle-stabilization-sql.mjs
begin;
set local lock_timeout='5s';
do $$
begin
  if to_regprocedure('public.current_profile_id()') is null or to_regprocedure('public.is_admin()') is null
      or to_regclass('public.idx_unique_active_viewing_slot') is null
      or not exists (select 1 from pg_trigger where tgrelid='public.booking_audit_logs'::regclass
        and tgname='trg_booking_outbox_notify' and tgenabled <> 'D') then
    raise exception 'Thiếu cấu hình nền 032, 045 hoặc 047. Dừng cập nhật.';
  end if;
  perform id,firebase_uid from public.profiles limit 0;
  perform id,title,owner_id from public.rooms limit 0;
  perform user_id,room_id from public.saved_rooms limit 0;
  perform user_id,type,title,body,cta_url,cta_label,is_read from public.notifications limit 0;
  perform id,room_id,owner_id,renter_id,requested_date,requested_time,status,contact_phone,message from public.viewing_requests limit 0;
  perform booking_id,from_status,to_status,actor_id,actor_role,actor_name,note from public.booking_audit_logs limit 0;
end $$;
${body}
commit;
select 'Tro Xinh 054 + 055 OK' as ket_qua;
`);
