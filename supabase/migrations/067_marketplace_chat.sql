begin;
set local lock_timeout='5s';
select 'public.current_profile_id()'::regprocedure,'public.is_blocked_between(uuid,uuid)'::regprocedure;
select id,renter_id,owner_id,room_id from public.viewing_requests limit 0;
select id,tenant_id,contract_id,room_id,owner_id from public.invoices limit 0;
select id,owner_id from public.k23_tenants limit 0;
select id,owner_id from public.rooms limit 0;
select id,app_role,is_banned,firebase_uid,full_name from public.profiles limit 0;
drop policy if exists "Allow participants access conversations" on public.conversations;
drop policy if exists "Allow participants access messages" on public.messages;
alter table public.conversations add column if not exists support_profile_id uuid;

alter table public.conversations add column if not exists last_item_id uuid;
alter table public.conversations add column if not exists item_id uuid;
alter table public.messages add column if not exists item_id uuid;
alter table public.messages add column if not exists type text default 'text';
create or replace function public.chat_actor_067() returns uuid
language sql stable security definer set search_path=pg_catalog,public,pg_temp
as $fn$
  select p.id from public.profiles p
  where p.id=public.current_profile_id()
    and p.firebase_uid=auth.jwt()->>'sub'
    and auth.jwt()->>'iss'='https://securetoken.google.com/troxinh-eb'
    and auth.jwt()->>'aud'='troxinh-eb'
    and coalesce(auth.jwt()->'firebase'->>'sign_in_provider','') not in ('','anonymous')
    and p.firebase_uid !~* '^demo[_-]'
    and coalesce(to_jsonb(p)->>'is_demo_account','false')='false'
    and coalesce(to_jsonb(p)->>'is_banned','false')='false'
$fn$;
create or replace function public.chat_allowed_067(a uuid,b uuid) returns boolean
language sql stable security definer set search_path=pg_catalog,public,pg_temp as $$
 select a<>b and public.chat_actor_067() in (a,b)
 and not public.is_blocked_between(a,b)
 and (select count(*) from public.profiles p where id in (a,b) and not coalesce(p.is_banned,false))=2
$$;

alter table public.conversations enable row level security;
drop policy if exists chat_guard_067 on public.conversations;
create policy chat_guard_067 on public.conversations as restrictive for all using ((select public.chat_actor_067()) in (participant_1,participant_2)) with check (public.chat_allowed_067(participant_1,participant_2));
drop policy if exists chat_access_067 on public.conversations;
create policy chat_access_067 on public.conversations for all using ((select public.chat_actor_067()) in (participant_1,participant_2)) with check (public.chat_allowed_067(participant_1,participant_2));
revoke update,delete,truncate on public.conversations from public,anon,authenticated;
grant select,insert on public.conversations to anon,authenticated;

alter table public.messages enable row level security;
drop policy if exists chat_guard_067 on public.messages;
create policy chat_guard_067 on public.messages as restrictive for all using (exists(select 1 from public.conversations c where c.id=conversation_id and (select public.chat_actor_067()) in (c.participant_1,c.participant_2))) with check (sender_id=public.chat_actor_067() and type='text' and not is_read and length(trim(content))>0
 and exists(select 1 from public.conversations c where c.id=conversation_id and public.chat_allowed_067(c.participant_1,c.participant_2)));
drop policy if exists chat_access_067 on public.messages;
create policy chat_access_067 on public.messages for all using (exists(select 1 from public.conversations c where c.id=conversation_id and (select public.chat_actor_067()) in (c.participant_1,c.participant_2))) with check (sender_id=public.chat_actor_067() and type='text' and not is_read and length(trim(content))>0
 and exists(select 1 from public.conversations c where c.id=conversation_id and public.chat_allowed_067(c.participant_1,c.participant_2)));
revoke update,delete,truncate on public.messages from public,anon,authenticated;
grant select,insert on public.messages to anon,authenticated;

create or replace function public.mark_conversation_read(p_conversation_id uuid) returns void
language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare me uuid:=public.chat_actor_067();
begin
 perform 1 from public.conversations where id=p_conversation_id and me in (participant_1,participant_2) for update;
 if not found then raise exception 'Không có quyền đọc'; end if;
 update public.messages set is_read=true where conversation_id=p_conversation_id and sender_id<>me and not is_read;
 update public.conversations set
 unread_count_p1=case when participant_1=me then 0 else unread_count_p1 end,
 unread_count_p2=case when participant_2=me then 0 else unread_count_p2 end
 where id=p_conversation_id and ((participant_1=me and unread_count_p1>0) or (participant_2=me and unread_count_p2>0));
end;
$$;
CREATE OR REPLACE FUNCTION public.find_or_create_conversation(p_item_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  v_caller_id UUID;
  v_seller_id UUID;

  v_new_conv_count INTEGER;
  v_title TEXT;
  v_price BIGINT;
  v_images JSONB;
  v_p1 UUID;
  v_p2 UUID;
  v_conv_id UUID;
  v_last_item_id text;
  v_is_new BOOLEAN := false;
  v_context_inserted BOOLEAN := false;
  v_summary TEXT;
  v_card_content TEXT;
BEGIN
  v_caller_id := public.chat_actor_067();
  if v_caller_id is null then raise exception 'Vui lòng đăng nhập lại'; end if;
  select seller_id,title,price,to_jsonb(images) into v_seller_id,v_title,v_price,v_images
    from public.marketplace_items i where id=p_item_id
    and coalesce(i.status::text,'') not in ('deleted','hidden','sold','given','pending','rejected')
    and coalesce(to_jsonb(i)->>'moderation_status','') not in ('pending','rejected');
  if not found then raise exception 'Món đồ không còn khả dụng'; end if;
  if public.chat_allowed_067(v_caller_id,v_seller_id) is not true then
    raise exception 'Không thể gửi tin nhắn trong cuộc trò chuyện này';
  end if;
  perform pg_advisory_xact_lock(hashtext(v_caller_id::text));
  perform pg_advisory_xact_lock(hashtextextended(least(v_caller_id,v_seller_id)::text||greatest(v_caller_id,v_seller_id)::text,67));
  v_p1 := LEAST(v_caller_id, v_seller_id);
  v_p2 := GREATEST(v_caller_id, v_seller_id);

  v_summary := '[Món đồ] ' || COALESCE(v_title, 'Món đồ thanh lý') ||
               CASE
                 WHEN v_price = 0 THEN ' (Đồ tặng miễn phí)'
                 WHEN v_price IS NOT NULL THEN ' (' || to_char(v_price, 'FM999,999,999,999') || ' đ)'
                 ELSE ''
               END;

  -- 7. Khóa dòng và tìm cuộc hội thoại đã có giữa 2 người (FOR UPDATE)
  SELECT id, last_item_id
  INTO v_conv_id, v_last_item_id
  FROM public.conversations
  WHERE least(participant_1,participant_2)=v_p1 AND greatest(participant_1,participant_2)=v_p2 ORDER BY last_message_at DESC LIMIT 1
  FOR UPDATE;

  -- Nếu chưa có hội thoại -> Kiểm tra rate limit và Tạo mới
  IF NOT FOUND THEN
    -- Giới hạn: Mỗi người mở tối đa 10 hội thoại mới trong 1 giờ
    SELECT count(*)
    INTO v_new_conv_count
    FROM public.conversations
    WHERE (participant_1 = v_caller_id OR participant_2 = v_caller_id)
      AND created_at > (now() - interval '1 hour');

    IF v_new_conv_count >= 10 THEN
      RAISE EXCEPTION 'Bạn thao tác quá nhanh, thử lại sau' USING ERRCODE = 'P0003';
    END IF;

    INSERT INTO public.conversations (
      participant_1,
      participant_2,
      last_item_id,
      last_message,
      last_message_at,
      updated_at
    )
    VALUES (
      v_p1,
      v_p2,
      p_item_id,
      v_summary,
      now(),
      now()
    )
    RETURNING id, last_item_id INTO v_conv_id, v_last_item_id;

    v_is_new := true;
  END IF;

  -- Khóa lại dòng hội thoại
  SELECT last_item_id INTO v_last_item_id
  FROM public.conversations
  WHERE id = v_conv_id
  FOR UPDATE;

  -- 8. Chèn tin nhắn ngữ cảnh món đồ khi là hội thoại mới hoặc last_item_id khác món đang hỏi
  IF v_is_new OR v_last_item_id IS DISTINCT FROM p_item_id::text THEN
    v_card_content := jsonb_build_object(
      'type', 'item_context',
      'itemId', p_item_id,
      'title', v_title,
      'price', v_price,
      'image', COALESCE(v_images->>0, ''),
      'summary', v_summary
    )::text;

    -- Chèn tin nhắn hệ thống
    INSERT INTO public.messages (
      conversation_id,
      sender_id,
      content,
      type,
      item_id,
      is_read,
      created_at
    )
    VALUES (
      v_conv_id,
      v_caller_id,
      v_card_content,
      'item_context',
      p_item_id,
      false,
      now()
    );

    -- Cập nhật last_item_id và last_message vào conversations
    UPDATE public.conversations
    SET last_item_id = p_item_id,
        last_message = v_summary,
        last_message_at = now(),
        updated_at = now()
    WHERE id = v_conv_id;

    v_context_inserted := true;
  END IF;

  -- 9. Trả về kết quả JSON cho frontend
  RETURN jsonb_build_object(
    'conversationId', v_conv_id,
    'isNew', v_is_new,
    'contextInserted', v_context_inserted,
    'itemId', p_item_id,
    'lastItemId', p_item_id
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.handle_new_message()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_p1 UUID;
  v_p2 UUID;
  v_receiver_id UUID;
  v_sender_name TEXT;
  v_preview TEXT;
BEGIN
  -- Lấy thông tin người tham gia hội thoại
  SELECT participant_1, participant_2
  INTO v_p1, v_p2
  FROM public.conversations
  WHERE id = NEW.conversation_id;

  IF NOT FOUND THEN
    RETURN NEW;
  END IF;

  -- Xác định người nhận
  IF NEW.sender_id = v_p1 THEN
    v_receiver_id := v_p2;
  ELSIF NEW.sender_id = v_p2 THEN
    v_receiver_id := v_p1;
  ELSE
    -- Tin nhắn hệ thống (sender_id IS NULL)
    v_receiver_id := NULL;
  END IF;

  -- Rút gọn nội dung xem trước
  IF NEW.type = 'item_context' THEN
    v_preview := '[Món đồ] Đã gửi thông tin món đồ';
  ELSIF NEW.content like 'chat-image:%' OR NEW.content like 'data:image/%' THEN
    v_preview := 'Ảnh đính kèm';
  ELSIF NEW.content IS NOT NULL AND LENGTH(TRIM(NEW.content)) > 0 THEN
    v_preview := LEFT(TRIM(NEW.content), 80);
    IF LENGTH(TRIM(NEW.content)) > 80 THEN
      v_preview := v_preview || '...';
    END IF;
  ELSE
    v_preview := 'Tin nhắn mới';
  END IF;

  -- Cập nhật cuộc hội thoại: last_message, last_message_at, và tăng unread_count người nhận
  IF NEW.sender_id = v_p1 THEN
    UPDATE public.conversations
    SET last_message = v_preview,
        last_message_at = NEW.created_at,
        unread_count_p2 = COALESCE(unread_count_p2, 0) + 1,
        updated_at = now()
    WHERE id = NEW.conversation_id;
  ELSIF NEW.sender_id = v_p2 THEN
    UPDATE public.conversations
    SET last_message = v_preview,
        last_message_at = NEW.created_at,
        unread_count_p1 = COALESCE(unread_count_p1, 0) + 1,
        updated_at = now()
    WHERE id = NEW.conversation_id;
  ELSE
    -- Tin nhắn hệ thống
    UPDATE public.conversations
    SET last_message = v_preview,
        last_message_at = NEW.created_at,
        updated_at = now()
    WHERE id = NEW.conversation_id;
  END IF;

  -- Tự động chèn thông báo cho người nhận (nếu có người nhận hợp lệ và có sender)
  IF v_receiver_id IS NOT NULL AND NEW.sender_id IS NOT NULL THEN
    SELECT COALESCE(full_name, 'Người dùng')
    INTO v_sender_name
    FROM public.profiles
    WHERE id = NEW.sender_id;

    INSERT INTO public.notifications (
      user_id,
      type,
      title,
      body,
      cta_url,
      cta_label,
      is_read,
      created_at
    )
    VALUES (
      v_receiver_id,
      'chat_message',
      'Tin nhắn từ ' || COALESCE(v_sender_name, 'Người dùng') || ' 💬',
      v_preview,
      '/tin-nhan/' || NEW.conversation_id::text,
      'Trả lời ngay',
      false,
      now()
    );
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_handle_new_message ON public.messages;
CREATE TRIGGER trg_handle_new_message
  AFTER INSERT ON public.messages
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_message();
alter function public.handle_new_message() security definer;
alter function public.handle_new_message() set search_path=pg_catalog,public,pg_temp;
grant execute on function public.find_or_create_conversation(uuid),public.mark_conversation_read(uuid) to anon,authenticated;
do $$
declare rel text;
begin
 foreach rel in array array['messages','conversations'] loop
 if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename=rel) then
 execute format('alter publication supabase_realtime add table public.%I',rel);
 end if;
 end loop;
end;
$$;
-- Chỉ tạo hội thoại bằng danh tính từ Firebase. Không nhận sender_id từ client.
create or replace function public.open_chat_067(kind text, target text default null, room uuid default null)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare
 me uuid:=public.chat_actor_067();
 peer uuid;
 cid uuid;
 rid uuid;
 contract uuid;
 linked text;
begin
 if me is null then raise exception 'Vui lòng đăng nhập lại'; end if;
 case kind
 when 'support' then
   select id into peer from public.profiles p
   where app_role='admin' and p.id<>me and p.firebase_uid !~* '^demo[_-]'
     and coalesce(to_jsonb(p)->>'is_demo_account','false')='false' and not coalesce(p.is_banned,false)
   order by exists(select from public.conversations c where me in (c.participant_1,c.participant_2)
     and p.id in(c.participant_1,c.participant_2)) desc,id limit 1;
 when 'booking' then
   select renter_id,room_id into peer,rid from public.viewing_requests
     where id::text=target and owner_id=me;
 when 'invoice' then
   select i.room_id,i.contract_id,coalesce(to_jsonb(t)->>'profile_id',to_jsonb(t)->>'user_id')
     into rid,contract,linked from public.invoices i join public.k23_tenants t
     on t.id=i.tenant_id and t.owner_id=i.owner_id where i.id::text=target and i.owner_id=me;
   if contract is not null and to_regclass('tx_sign_060.docs') is not null then
     execute 'select signer from tx_sign_060.docs where owner_id=$1 and contract_id=$2 and state=''signed'' and kind=''lease'' order by decision_at desc limit 1'
       into peer using me,contract;
   end if;
   if peer is null then
     select id into peer from public.profiles where id::text=linked;
   end if;
 when 'direct' then
   select id into peer from public.profiles where id::text=target;
   if room is not null then
     select id into rid from public.rooms where id=room and owner_id=peer;
     if rid is null then raise exception 'Không xác định được chủ phòng'; end if;
   end if;
 else raise exception 'Loại liên hệ không hợp lệ';
 end case;
 if peer is null then raise exception 'Chưa có tài khoản liên kết để nhắn tin'; end if;
 if public.chat_allowed_067(me,peer) is not true then raise exception 'Không thể gửi tin nhắn trong cuộc trò chuyện này'; end if;
 perform pg_advisory_xact_lock(hashtextextended(least(me,peer)::text||greatest(me,peer)::text,67));
 select id into cid from public.conversations where least(participant_1,participant_2)=least(me,peer)
 and greatest(participant_1,participant_2)=greatest(me,peer)
 order by (room_id is not distinct from rid) desc,last_message_at desc limit 1;
 if cid is null then
   insert into public.conversations(participant_1,participant_2,room_id,last_message,last_message_at)
   values(least(me,peer),greatest(me,peer),rid,'Bắt đầu cuộc trò chuyện...',now()) returning id into cid;
 end if;
 if kind='support' then
   update public.conversations set support_profile_id=peer where id=cid and support_profile_id is distinct from peer;
 end if;
 return jsonb_build_object('id',cid,'peer',peer);
end;
$$;
grant execute on function public.open_chat_067(text,text,uuid) to anon,authenticated;
revoke insert on public.conversations from public,anon,authenticated;
do $$
declare f regprocedure;
begin
 for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid=p.pronamespace
 where n.nspname='public' and p.proname in ('get_or_create_conversation_v2','get_or_create_conversation')
 loop execute format('revoke execute on function %s from public,anon,authenticated',f); end loop;
end;
$$;
drop policy if exists chat_notice_067 on public.notifications;
create policy chat_notice_067 on public.notifications as restrictive for all
 using (type is distinct from 'chat_message' or user_id=public.chat_actor_067())
 with check (type is distinct from 'chat_message' or user_id=public.chat_actor_067());
-- Ảnh mới nằm trong bucket riêng theo mã hội thoại và người gửi.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('chat-private','chat-private',false,5242880,array['image/jpeg','image/png','image/webp'])
on conflict(id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;
create or replace function public.chat_file_067(path text,writing boolean)
returns boolean language sql stable security definer set search_path=pg_catalog,public,pg_temp as $$
 select exists(select 1 from public.conversations c where c.id::text=split_part(path,'/',1)
 and public.chat_actor_067() in(c.participant_1,c.participant_2)
 and (not writing or (split_part(path,'/',2)=public.chat_actor_067()::text and public.chat_allowed_067(c.participant_1,c.participant_2))))
$$;
drop policy if exists chat_file_guard_067 on storage.objects;
create policy chat_file_guard_067 on storage.objects as restrictive for all
 using (bucket_id<>'chat-private' or public.chat_file_067(name,false))
 with check (bucket_id<>'chat-private' or public.chat_file_067(name,true));
drop policy if exists chat_no_replace_067 on storage.objects;
create policy chat_no_replace_067 on storage.objects as restrictive for update using(bucket_id<>'chat-private');
drop policy if exists chat_no_delete_067 on storage.objects;
create policy chat_no_delete_067 on storage.objects as restrictive for delete using(bucket_id<>'chat-private');
drop policy if exists chat_download_067 on storage.objects;
create policy chat_download_067 on storage.objects for select using(bucket_id='chat-private' and public.chat_file_067(name,false));
drop policy if exists chat_upload_067 on storage.objects;
create policy chat_upload_067 on storage.objects for insert with check(bucket_id='chat-private' and public.chat_file_067(name,true));
notify pgrst,'reload schema';

select 1 / ((select count(*) from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename in ('conversations','messages'))=2
 and exists(select from storage.buckets where id='chat-private' and not public)
 and not has_table_privilege('anon','public.messages','UPDATE'))::int;
commit;
select '067B OK' as ket_qua;
