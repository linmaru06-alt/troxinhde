-- Requires current_profile_id() from 032. Keep all existing rows and policy predicates.
begin;
do $$
declare
  p record;
  clauses text;
begin
  for p in
    select * from pg_policies
    where schemaname = 'public'
      and tablename in ('saved_rooms','marketplace_items','user_hidden_items','viewing_requests')
      and (qual like '%auth.uid()%' or with_check like '%auth.uid()%')
  loop
    clauses := '';
    if p.qual is not null then
      clauses := clauses || ' using (' || replace(p.qual, 'auth.uid()', 'public.current_profile_id()') || ')';
    end if;
    if p.with_check is not null then
      clauses := clauses || ' with check (' || replace(p.with_check, 'auth.uid()', 'public.current_profile_id()') || ')';
    end if;
    execute format('alter policy %I on public.%I%s',p.policyname,p.tablename,clauses);
  end loop;
end $$;

create table if not exists public.saved_listings (
  user_id uuid not null references public.profiles(id),
  kind text not null check (kind in ('roommate','marketplace')),
  listing_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (user_id,kind,listing_id)
);
alter table public.saved_listings enable row level security;
do $$
begin
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='saved_listings' and policyname='Own saved listings') then
    create policy "Own saved listings" on public.saved_listings for all to authenticated
      using (user_id = (select public.current_profile_id()))
      with check (user_id = (select public.current_profile_id()));
  end if;
end $$;
grant select, insert, delete on public.saved_listings to authenticated;
commit;
