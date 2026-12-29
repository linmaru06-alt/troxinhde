-- Trọ Xinh 062. Chạy toàn bộ sau 053 và 058. Chỉ đọc số liệu, không sửa giao dịch.
begin;
set local lock_timeout = '5s';
create or replace function public.admin_finance_062()
returns jsonb language plpgsql stable security definer
set search_path=pg_catalog, public, pg_temp
as $finance$
begin
  if public.private_admin_058() is not true or not exists (
    select 1 from public.profiles p where p.id=public.current_profile_id()
    and coalesce(to_jsonb(p)->>'is_banned','false')='false'
  ) then
    raise exception 'Cần tài khoản quản trị thật' using errcode='42501';
  end if;
  return (
    with accounts as (
      select id from public.profiles p where firebase_uid !~* '^demo[_-]'
      and coalesce(to_jsonb(p)->>'is_demo_account','false')='false'
    ), orders as (
      select t.* from public.transactions t join accounts a on a.id=t.user_id
    ), wallet as (
      select w.* from public.k23_wallet_transactions w join accounts a on a.id=w.owner_id
    ), plans as (
      select k.* from public.k23_subscriptions k join accounts a on a.id=k.owner_id
    ), entries as (
      select order_code::text id, 'Đơn hàng' kind, plan_id::text label, amount::bigint amount,
        'đ' unit, status::text status, created_at as "at" from orders
      union all
      select id::text,'Ví Xu',reason,amount_real_xu,'Xu',transaction_type,created_at from wallet
      union all
      select id::text,'K23',plan_code,null,'',status,current_period_end from plans
    )
    select jsonb_build_object(
      'revenue',coalesce((select sum(amount) from orders where status in ('paid','success') and plan_id <> 'wallet_topup' and amount>0),0),
      'deposits',coalesce((select sum(amount_real_xu) from wallet where transaction_type='deposit'),0),
      'spent',coalesce((select sum(abs(amount_real_xu)) from wallet where transaction_type='spend'),0),
      'plans',(select count(*) from plans where status='active' and current_period_end>now()),
      'rows',coalesce((select jsonb_agg(e order by e."at" desc,e.id) from
        (select * from entries order by "at" desc nulls last,id limit 500) e),'[]'::jsonb)
    )
  );
end;
$finance$;
revoke all on function public.admin_finance_062() from public,anon,authenticated;
grant execute on function public.admin_finance_062() to authenticated;
-- Kiểm tra điều kiện và quyền trước khi commit.
do $verify$
begin
  perform public.private_admin_058(), public.current_profile_id() where false;
  perform id,firebase_uid from public.profiles limit 0;
  perform order_code,plan_id,amount,status,created_at,user_id from public.transactions limit 0;
  perform id,owner_id,amount_real_xu,reason,transaction_type,created_at from public.k23_wallet_transactions limit 0;
  perform id,owner_id,plan_code,status,current_period_end from public.k23_subscriptions limit 0;
  if has_function_privilege('anon','public.admin_finance_062()','execute')
    or not has_function_privilege('authenticated','public.admin_finance_062()','execute') then
    raise exception 'Sai quyền RPC 062';
  end if;
end;
$verify$;
notify pgrst,'reload schema';
commit;
select 'Trọ Xinh 062 OK' as ket_qua;
