begin;
set local lock_timeout = '5s';
select 'public.current_profile_id()'::regprocedure;
select 'public.private_admin_058()'::regprocedure;
select 'auth.jwt()'::regprocedure;
select id,owner_id,tenant_id,contract_code,status from public.k23_contracts limit 0;
select id,owner_id from public.k23_tenants limit 0;

create schema if not exists tx_sign_060;
revoke all on schema tx_sign_060 from public,anon,authenticated;
create table if not exists tx_sign_060.marks(
  actor uuid primary key references public.profiles(id), ink text not null
);
create table if not exists tx_sign_060.docs(
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id),
  signer uuid references public.profiles(id),
  contract_id uuid not null, code text not null, kind text not null,
  version int not null, email text not null, body text not null, digest text not null,
  owner_ink text not null, tenant_ink text,
  created_at timestamptz not null default now(),
  expires timestamptz not null default now()+interval '7 days',
  decision_at timestamptz, state text not null default 'pending',
  unique(contract_id,kind,version)
);
create table if not exists tx_sign_060.files(
  doc uuid primary key references tx_sign_060.docs(id),
  actor uuid not null references public.profiles(id),
  saved_at timestamptz not null default now(), pdf bytea not null
);
alter table tx_sign_060.marks enable row level security;
alter table tx_sign_060.docs enable row level security;
alter table tx_sign_060.files enable row level security;
revoke all on all tables in schema tx_sign_060 from public,anon,authenticated;

-- Truy cập qua RPC. Không cấp quyền trực tiếp vào bảng.
create or replace function public.sign_060(op text, p jsonb default '{}')
returns jsonb language plpgsql security definer
set search_path=pg_catalog,tx_sign_060,pg_temp as $tx$
declare
  a uuid := public.current_profile_id();
  claims jsonb := auth.jwt();
  mail text := lower(trim(claims->>'email'));
  verified boolean := coalesce(claims->>'email_verified'='true',false);
  ink text := p->>'ink';
  dest text := lower(trim(p->>'email'));
  cid uuid := (p->>'contract_id')::uuid;
  typ text := p->>'kind';
  d tx_sign_060.docs;
  c public.k23_contracts;
  expected text;
  binary_pdf bytea;
begin
  if a is null or not exists(select from public.profiles pr where pr.id=a
    and pr.firebase_uid=claims->>'sub' and pr.firebase_uid !~* '^demo[_-]'
    and coalesce(to_jsonb(pr)->>'is_demo_account','false')<>'true')
    or coalesce(claims->>'is_demo_account','false')='true'
    then raise insufficient_privilege; end if;
  if op in ('create','signed','save_mark') and
    (ink is null or length(ink) not between 200 and 130000 or ink !~ '^data:image/png;base64,iVBORw0KGgo[A-Za-z0-9+/]+={0,2}$')
    then raise exception 'Chữ ký không hợp lệ'; end if;

  if op='mark' then
    return coalesce((select to_jsonb(m.ink) from marks m where m.actor=a),'""'::jsonb);
  elsif op='save_mark' then
    insert into marks values(a,ink) on conflict(actor) do update set ink=excluded.ink;
    return 'true';
  elsif op='clear_mark' then
    delete from marks m where m.actor=a;
    return 'true';
  elsif op='audit' then
    if public.private_admin_058() is not true then raise insufficient_privilege; end if;
    return (select coalesce(jsonb_agg(x),'[]') from (
      select id,code,kind,version,created_at,expires,decision_at,state,digest,owner_id,signer
      from docs order by created_at desc limit 100) x);
  elsif op='list' then
    return (select coalesce(jsonb_agg(x),'[]') from (
      select id,code,kind,version,created_at,expires,decision_at,state,digest
      from docs where (cid is null or contract_id=cid) and
      (owner_id=a or signer=a or (verified and signer is null and email=mail and state='pending' and expires>now()))
      order by created_at desc limit 100) x);
  elsif op='create' then
    select * into strict c from public.k23_contracts where id=cid and owner_id=a for update;
    select lower(trim(to_jsonb(t)->>'email')) into strict expected from public.k23_tenants t where t.id=c.tenant_id and t.owner_id=a;
    if c.status='terminated' or typ is null or typ not in ('lease','settlement')
      or dest is null or dest !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
      or dest=mail or length(dest)>254 or (nullif(expected,'') is not null and expected<>dest)
      or coalesce(length(trim(p->>'body')),0) not between 30 and 9000
      then raise exception 'Kiểm tra hợp đồng, nội dung và email người thuê'; end if;
    if exists(select from docs where contract_id=cid and kind=typ and state='pending' and expires>now())
      then raise exception 'Đã có bản đang chờ ký'; end if;
    insert into docs(owner_id,contract_id,code,kind,version,email,body,digest,owner_ink)
      values(a,cid,c.contract_code,typ,(select coalesce(max(version),0)+1 from docs where contract_id=cid and kind=typ),
      dest,p->>'body',encode(sha256(convert_to(p->>'body','UTF8')),'hex'),ink) returning * into d;
  else
    select * into d from docs where id=(p->>'id')::uuid and
      (owner_id=a or signer=a or (verified and email=mail and signer is null and state='pending' and expires>now())) for update;
    if not found then raise exception 'Kiểm tra email đã xác minh hoặc hạn ký'; end if;
    if op in ('signed','declined','cancelled') then
      if d.state<>'pending' or d.expires<=clock_timestamp() or d.digest is distinct from (p->>'digest')
        then raise exception 'Yêu cầu đã thay đổi hoặc hết hạn'; end if;
      if (op='cancelled')<>(a=d.owner_id) then raise insufficient_privilege; end if;
      if op='signed' and not exists(select from public.k23_contracts where id=d.contract_id and owner_id=d.owner_id and status<>'terminated')
        then raise exception 'Hợp đồng đã kết thúc'; end if;
      update docs set state=op,decision_at=clock_timestamp(),signer=case when op<>'cancelled' then a end,
        tenant_ink=case when op='signed' then ink end where id=d.id returning * into d;
    elsif op='archive' and d.state='signed' then
      binary_pdf:=decode(p->>'pdf','base64');
      if length(binary_pdf) not between 500 and 6000000 or left(encode(binary_pdf,'hex'),10)<>'255044462d' then raise exception 'PDF không hợp lệ'; end if;
      insert into files(doc,actor,pdf) values(d.id,a,binary_pdf) on conflict do nothing;
      return 'true';
    elsif op is distinct from 'get' then raise insufficient_privilege;
    end if;
  end if;
  return to_jsonb(d)||jsonb_build_object('archived',exists(select from files where doc=d.id));
end;
$tx$;
revoke all on function public.sign_060(text,jsonb) from public,anon;
grant execute on function public.sign_060(text,jsonb) to authenticated;
notify pgrst,'reload schema';
select 1 / ((not has_function_privilege('anon','public.sign_060(text,jsonb)','execute')
 and has_function_privilege('authenticated','public.sign_060(text,jsonb)','execute')
 and not has_schema_privilege('authenticated','tx_sign_060','usage'))::int);
commit;
select 'Trọ Xinh 060 OK' as ket_qua;
