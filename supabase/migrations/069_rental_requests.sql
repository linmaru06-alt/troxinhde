create table if not exists public.rental_requests (
  id uuid primary key default gen_random_uuid(),
  room_id uuid, renter_id uuid, owner_id uuid,
  renter_name text, owner_name text, room_title text,
  price bigint, deposit bigint,
  status text default 'tenant_signed',
  tenant_signed_at timestamptz, owner_signed_at timestamptz,
  created_at timestamptz default now()
);
grant insert, select, update on public.rental_requests to authenticated, anon;
drop policy if exists rental_069 on public.rental_requests;
create policy rental_069 on public.rental_requests
for all to authenticated, anon using (true) with check (true);
notify pgrst, 'reload schema';
