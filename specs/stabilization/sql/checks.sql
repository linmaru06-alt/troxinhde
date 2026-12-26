-- Chỉ đọc cấu hình. Không sửa dữ liệu.
with checks(ten, ok) as (values
('054 - Mục đã lưu', exists (
 select 1 from pg_policies where schemaname='public' and tablename='saved_listings'
 and policyname='Own saved listings' and qual like '%current_profile_id%' and with_check like '%current_profile_id%' and (select relrowsecurity from pg_class where oid=to_regclass('public.saved_listings')))),
('055 - Khung giờ', to_regprocedure('public.occupied_viewing_slots(uuid,date)') is not null),
('055 - Quyền xem lịch', exists (
 select 1 from pg_policies where schemaname='public' and tablename='viewing_requests'
 and policyname='booking_participants_only' and permissive='RESTRICTIVE')),
('055 - Đặt lịch', exists (select 1 from pg_proc where oid=to_regprocedure('public.book_viewing_slot_atomic(uuid,uuid,uuid,date,text,text,text)') and prosrc like '%valid_viewing_slot%')),
('055 - Đổi giờ', exists (select 1 from pg_proc where oid=to_regprocedure('public.transition_booking_status(uuid,text,uuid,text,text,text)') and prosrc like '%valid_viewing_slot%')),
('055 - Hàm thông báo', exists (select 1 from pg_proc where oid=to_regprocedure('public.trg_booking_outbox_notify_fn()') and prosrc like '%Chủ trọ đề xuất đổi giờ%')),
('055 - Kích hoạt thông báo', exists (select 1 from pg_trigger where tgrelid=to_regclass('public.booking_audit_logs') and tgname='trg_booking_outbox_notify' and tgtype=5 and tgfoid=to_regprocedure('public.trg_booking_outbox_notify_fn()') and tgenabled in ('O','A')))
)
select ten as hang_muc, case when ok then 'Có' else 'Thiếu hoặc khác phiên bản' end as ket_qua from checks order by ten;
