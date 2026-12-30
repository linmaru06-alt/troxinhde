-- Trọ Xinh 070: bổ sung cột kiểm duyệt cho buildings.
-- Code đã có fallback nên đăng phòng không phụ thuộc việc chạy SQL này ngay;
-- chạy SQL để Admin duyệt/từ chối tòa nhà bằng moderation_status như thiết kế.
begin;

alter table public.buildings
  add column if not exists moderation_status text,
  add column if not exists rejection_reason text;

update public.buildings
set moderation_status = case
  when status = 'pending' then 'pending'
  else 'approved'
end
where moderation_status is null
   or moderation_status not in ('pending', 'approved', 'rejected');

alter table public.buildings
  alter column moderation_status set default 'pending',
  alter column moderation_status set not null;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'buildings_moderation_status_check'
      and conrelid = 'public.buildings'::regclass
  ) then
    alter table public.buildings
      add constraint buildings_moderation_status_check
      check (moderation_status in ('pending', 'approved', 'rejected'));
  end if;
end $$;

create index if not exists idx_buildings_moderation_status
  on public.buildings (moderation_status);

commit;

notify pgrst, 'reload schema';

select 'Trọ Xinh 070 OK' as ket_qua;
