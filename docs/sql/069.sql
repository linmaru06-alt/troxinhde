-- Trọ Xinh 069. Chạy toàn bộ sau 057B, 060 và 066.
begin;
set local lock_timeout='5s';
do $guard$ begin
 if not exists(select 1 from pg_class where oid='public.rooms'::regclass and relrowsecurity)
  or not exists(select 1 from pg_policy where polrelid='public.rooms'::regclass
    and polname='room_update_guard_066' and not polpermissive and polcmd='w')
 then raise exception 'Cần kiểm tra bảo vệ cập nhật phòng của SQL 066 trước khi cài 069.'; end if;
end $guard$;
select 'public.sign_060(text,jsonb)'::regprocedure;
select owner_id,price,deposit,moderation_status,availability_status,expires_at,published_at,created_at from public.rooms limit 0;
select id,owner_id,email,full_name,phone from public.k23_tenants limit 0;
select id,tenant_id,room_id,contract_code,payment_cycle_months,payment_due_day from public.k23_contracts limit 0;
select user_id,type,title,body,cta_url,cta_label,is_read from public.notifications limit 0;

create table if not exists tx_sign_060.requests(
 id uuid primary key default gen_random_uuid(),
 room_id uuid not null references public.rooms(id),
 owner_id uuid not null references public.profiles(id),
 renter_id uuid not null references public.profiles(id),
 name text not null, phone text not null, email text not null, title text not null,
 rent numeric not null, deposit numeric not null, starts date not null, ends date not null,
 body text not null, code text not null unique, doc_id uuid unique references tx_sign_060.docs(id),
 state text not null default 'requested' check(state in ('requested','pending','signed','rejected','withdrawn','declined','cancelled','expired')),
 created_at timestamptz not null default now(),
 check(owner_id<>renter_id and rent>0 and deposit>=0 and ends>starts)
);
alter table tx_sign_060.requests enable row level security;
revoke all on tx_sign_060.requests from public,anon,authenticated;
create unique index if not exists rent_one_request on tx_sign_060.requests(room_id,renter_id) where state in ('requested','pending');
create unique index if not exists rent_one_offer on tx_sign_060.requests(room_id) where state='pending';
create index if not exists rent_landlord on tx_sign_060.requests(owner_id,created_at);
create index if not exists rent_applicant on tx_sign_060.requests(renter_id,created_at);

create or replace function public.rental_069(op text,p jsonb default '{}')
returns jsonb language plpgsql security definer set search_path=pg_catalog,tx_sign_060,pg_temp as $rent$
declare
 a uuid:=public.current_profile_id();
 claims jsonb:=auth.jwt();
 mail text:=lower(trim(claims->>'email'));
 r public.rooms; q requests; today date:=(now() at time zone 'Asia/Ho_Chi_Minh')::date;
 rid uuid; ink text:=p->>'ink'; landlord text;
begin
 if a is null or claims->>'iss' is distinct from 'https://securetoken.google.com/troxinh-eb'
   or claims->>'aud' is distinct from 'troxinh-eb' or coalesce(claims->'firebase'->>'sign_in_provider','') in ('','anonymous')
   or coalesce(claims->>'is_demo_account','false')='true'
   or not exists(select 1 from public.profiles f where f.id=a and f.firebase_uid=claims->>'sub'
   and f.firebase_uid !~* '^demo[_-]' and coalesce(to_jsonb(f)->>'is_demo_account','false')<>'true'
   and coalesce(to_jsonb(f)->>'is_banned','false')<>'true') then raise insufficient_privilege; end if;
 if op='list' then
   return (select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at desc),'[]') from
    (select x.*, x.renter_id=a as mine, d.expires from requests x left join docs d on d.id=x.doc_id
     where (x.owner_id=a or x.renter_id=a) and (p->>'room_id' is null or x.room_id=(p->>'room_id')::uuid)) t);
 end if;
 if op='request' then rid:=(p->>'room_id')::uuid;
 else
   select room_id into strict rid from requests where id=(p->>'id')::uuid and a in (owner_id,renter_id);
 end if;
 select * into strict r from public.rooms where id=rid for update;
 update requests x set state='expired' where x.room_id=rid and
   ((x.state='requested' and x.starts<today) or (x.state='pending' and exists(select 1 from docs d where d.id=x.doc_id and d.expires<=now())));
 if op<>'request' then
   select * into strict q from requests where id=(p->>'id')::uuid and state='requested' for update;
   if (op='withdraw' and a=q.renter_id) or (op='reject' and a=q.owner_id) then
     update requests set state=case when op='withdraw' then 'withdrawn' else 'rejected' end where id=q.id;
     return 'true';
   end if;
   if op is distinct from 'approve' or a<>q.owner_id or public.room_owner_066() is distinct from a or r.owner_id is distinct from a then raise insufficient_privilege; end if;
 end if;
 if (r.moderation_status='approved' and r.status::text in ('available','Còn trống') and r.availability_status is distinct from 'rented'
  and coalesce(r.expires_at,coalesce(r.published_at,r.created_at)+interval '30 days')>now()) is not true
  or exists(select 1 from public.k23_contracts where room_id=rid and status::text in ('active','expiring_soon') and end_date>=today)
  or exists(select 1 from requests where room_id=rid and state='pending')
  then raise exception 'Phòng không còn trống hoặc đã có người chờ ký.'; end if;
 if op='request' then
   if r.owner_id=a or not exists(select 1 from public.profiles f where f.id=r.owner_id and f.app_role='owner'
     and coalesce(to_jsonb(f)->>'is_banned','false')='false')
    or claims->>'email_verified' is distinct from 'true' or coalesce(mail,'') !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
    or coalesce(p->>'phone','') !~ '^0[35789][0-9]{8}$' or coalesce(length(trim(p->>'name')),0) not between 2 and 100
    or (p->>'name') ~ '[[:cntrl:]]' then raise exception 'Kiểm tra tên, số điện thoại và email đăng nhập đã xác minh.'; end if;
   q.starts:=(p->>'starts')::date; q.ends:=(p->>'ends')::date;
   if q.starts is null or q.ends is null or q.starts<today or q.ends<=q.starts
    or r.price is distinct from (p->>'rent')::numeric or coalesce(r.deposit,0) is distinct from (p->>'deposit')::numeric
    then raise exception 'Kiểm tra thời hạn, giá và cọc. Hãy tải lại tin.'; end if;
   if exists(select 1 from requests where room_id=rid and renter_id=a and state='requested') then raise exception 'Bạn đã gửi yêu cầu.'; end if;
   q.id:=gen_random_uuid(); q.code:='HD-'||left(q.id::text,8);
   q.title:=concat_ws(' · ',r.title,r.room_number,coalesce(nullif(to_jsonb(r)->>'address',''),
     (select b.address from public.buildings b where b.id=r.building_id and b.owner_id=r.owner_id)));
   select coalesce(to_jsonb(f)->>'full_name',to_jsonb(f)->>'name',f.id::text) into landlord from public.profiles f where f.id=r.owner_id;
   q.body:=concat_ws(chr(10),'HỢP ĐỒNG THUÊ PHÒNG '||q.code,'Bên A (Chủ trọ): '||landlord,
     'Bên B (Người thuê): '||trim(p->>'name')||' · '||mail,
     'Điều 1: Thông tin phòng cho thuê',q.title,'Điều 2: Thời hạn thuê phòng',q.starts||' đến '||q.ends,'Khi hết hạn hợp đồng, nếu Bên B có nhu cầu tiếp tục thuê thì phải thông báo trước cho Bên A tối thiểu 30 ngày để gia hạn.','Điều 3: Giá thuê và phương thức thanh toán',
     'Giá thuê (đồng/tháng): '||r.price,'Thanh toán mỗi 1 tháng, ngày 5',
     'Điều 4: Tiền đặt cọc và hoàn cọc','Tiền cọc (đồng): '||coalesce(r.deposit,0),
     'Bên A có trách nhiệm hoàn trả 100% tiền đặt cọc cho Bên B khi kết thúc hợp đồng đúng hạn, đã thanh toán đủ các chi phí dịch vụ và bàn giao nguyên vẹn phòng cùng trang thiết bị.',
     'Điều 5: Quyền và nghĩa vụ của Bên A (Chủ trọ)',
     'Bàn giao phòng và trang thiết bị cho Bên B đúng hiện trạng đã cam kết.',
     'Đảm bảo quyền sử dụng phòng hợp pháp, an ninh trật tự và hệ thống PCCC của tòa nhà hoạt động tốt.',
     'Sửa chữa kịp thời các hư hỏng kết cấu công trình không do lỗi của Bên B gây ra.',
     'Điều 6: Quyền và nghĩa vụ của Bên B (Người thuê)',
     'Sử dụng phòng đúng mục đích để ở, chấp hành quy định an ninh trật tự và đăng ký tạm trú đúng pháp luật.',
     'Thanh toán tiền thuê phòng và các chi phí dịch vụ đầy đủ, đúng hạn.',
     'Tuyệt đối chấp hành các quy định về an toàn phòng cháy chữa cháy (PCCC), không chứa hóa chất độc hại, chất cấm.',
     'Không tự ý đục phá, sửa chữa kết cấu phòng hoặc cho người khác thuê lại khi chưa có sự đồng ý bằng văn bản của Bên A.',
     'Điều 7: Điều khoản chấm dứt hợp đồng',
     'Hợp đồng chấm dứt khi hết thời hạn thỏa thuận; hoặc một trong hai bên có quyền đơn phương chấm dứt hợp đồng nếu bên kia vi phạm nghiêm trọng các điều khoản, nhưng phải thông báo bằng văn bản trước tối thiểu 30 ngày.',
     'Điều 8: Giải quyết tranh chấp',
     'Hai bên cam kết thực hiện đúng các điều khoản trong hợp đồng. Mọi tranh chấp phát sinh sẽ được ưu tiên giải quyết qua thương lượng, hòa giải. Trường hợp không thể tự giải quyết, vụ việc sẽ được đưa ra Tòa án nhân dân có thẩm quyền.',
     'Điều 9: Điều khoản thi hành',
     'Hợp đồng này có hiệu lực kể từ ngày ký. Hợp đồng được lập thành 02 (hai) bản có giá trị pháp lý như nhau, mỗi bên giữ 01 bản để thực hiện.');
   insert into requests(id,room_id,owner_id,renter_id,name,phone,email,title,rent,deposit,starts,ends,body,code)
    values(q.id,rid,r.owner_id,a,trim(p->>'name'),p->>'phone',mail,q.title,r.price,coalesce(r.deposit,0),q.starts,q.ends,q.body,q.code);
   insert into public.notifications(user_id,type,title,body,cta_url,cta_label,is_read)
    values(r.owner_id,'system','Yêu cầu thuê phòng',q.title,'/chu-tro/hop-dong','Xem yêu cầu',false);
 else
   if r.price is distinct from q.rent or coalesce(r.deposit,0)<>q.deposit or q.body is distinct from p->>'body'
    or ink is null or length(ink) not between 200 and 130000 or ink !~ '^data:image/png;base64,iVBORw0KGgo[A-Za-z0-9+/]+={0,2}$'
    then raise exception 'Thông tin đã thay đổi hoặc chữ ký không hợp lệ.'; end if;
   insert into docs(owner_id,contract_id,code,kind,version,email,body,digest,owner_ink,expires)
    values(a,q.id,q.code,'lease',1,q.email,q.body,encode(sha256(convert_to(q.body,'UTF8')),'hex'),ink,
     least(now()+interval '7 days',(q.starts+1)::timestamp at time zone 'Asia/Ho_Chi_Minh')) returning id into q.doc_id;
   update requests set state='pending',doc_id=q.doc_id where id=q.id;
   insert into public.notifications(user_id,type,title,body,cta_url,cta_label,is_read)
    values(q.renter_id,'system','Chủ trọ đã ký hợp đồng',q.title,'/lich-hen','Xem và ký',false);
 end if;
 return 'true';
end $rent$;

-- Giữ nguyên nghiệp vụ ký, kiểm tra email và lưu PDF của 060.
do $move$ begin
 if to_regprocedure('tx_sign_060.sign_060(text,jsonb)') is null then
  alter function public.sign_060(text,jsonb) set schema tx_sign_060;
 end if;
end $move$;
revoke all on function tx_sign_060.sign_060(text,jsonb) from public,anon,authenticated;
create or replace function public.sign_060(op text,p jsonb default '{}')
returns jsonb language plpgsql security definer set search_path=pg_catalog,tx_sign_060,pg_temp as $sign$
declare
 a uuid:=public.current_profile_id(); q requests; t uuid; result jsonb; r public.rooms;
begin
 if op in ('signed','declined','cancelled','get','archive') then
   select * into q from requests where doc_id=(p->>'id')::uuid;
 end if;
 if q.id is null then return tx_sign_060.sign_060(op,p); end if;
 if a is null or a not in (q.owner_id,q.renter_id) then raise insufficient_privilege; end if;
 if op in ('signed','declined','cancelled') then
   select * into strict r from public.rooms where id=q.room_id for update;
   select * into strict q from requests where doc_id=(p->>'id')::uuid and state='pending' for update;
   if op='signed' then
     if a<>q.renter_id or not exists(select 1 from public.profiles f where f.id=a
        and coalesce(to_jsonb(f)->>'is_banned','false')='false')
      or r.price is distinct from q.rent or coalesce(r.deposit,0)<>q.deposit or r.owner_id is distinct from q.owner_id or r.status::text not in ('available','Còn trống') or r.status is null
      or r.availability_status='rented' or r.moderation_status is distinct from 'approved'
      or exists(select 1 from public.k23_contracts where room_id=q.room_id and status::text in ('active','expiring_soon') and end_date>=current_date)
      then raise exception 'Không thể chốt phòng này.'; end if;
     insert into public.k23_tenants(owner_id,full_name,phone,email) values(q.owner_id,q.name,q.phone,q.email) returning id into t;
     insert into public.k23_contracts(id,contract_code,owner_id,room_id,tenant_id,start_date,end_date,rent_amount,deposit_amount,payment_cycle_months,payment_due_day,status)
      values(q.id,q.code,q.owner_id,q.room_id,t,q.starts,q.ends,q.rent,q.deposit,1,5,'active');
     update public.rooms set status='rented',availability_status='rented' where id=q.room_id;
     update requests set state='rejected' where room_id=q.room_id and state='requested';
   end if;
 end if;
 -- Lỗi xác minh ở 060 sẽ hoàn tác toàn bộ giao dịch, kể cả hợp đồng và cư dân.
 result:=tx_sign_060.sign_060(op,p);
 if op in ('signed','declined','cancelled') then
   update requests set state=op where id=q.id;
   insert into public.notifications(user_id,type,title,body,cta_url,cta_label,is_read)
    values(case when a=q.owner_id then q.renter_id else q.owner_id end,'system',
     case when op='signed' then 'Hợp đồng đã ký hai bên' else 'Yêu cầu ký đã đóng' end,q.title,
     case when a=q.owner_id then '/lich-hen' else '/chu-tro/hop-dong' end,'Xem chi tiết',false);
 end if;
 if op <> 'get' then return result; end if;
 return result||jsonb_build_object('is_landlord',a=q.owner_id);
end $sign$;
revoke all on function public.sign_060(text,jsonb),public.rental_069(text,jsonb) from public,anon;
grant execute on function public.sign_060(text,jsonb),public.rental_069(text,jsonb) to authenticated;
select 1/((not has_function_privilege('anon','public.rental_069(text,jsonb)','execute')
 and has_function_privilege('authenticated','public.sign_060(text,jsonb)','execute')
 and not has_schema_privilege('authenticated','tx_sign_060','usage'))::int);
notify pgrst,'reload schema';
commit;
select 'Trọ Xinh 069 OK' as ket_qua;
