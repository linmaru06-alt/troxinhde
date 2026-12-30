import { useState, useEffect, useCallback, useRef } from 'react';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { useAppStore } from '../store/useAppStore';
import { Message } from '../types';
import { demoChat, getMessages, sendMessage as sendMessageApi, markConversationAsRead } from '../lib/api/messages';

function mergeMessages(previous: Message[], incoming: Message[]) {
  const rows = new Map(previous.map(m => [m.id, m]));
  for (const m of incoming) {
    const prior = rows.get(m.id);
    rows.set(m.id, { ...prior, ...m, is_read: !!(prior?.is_read || m.is_read), status: 'sent' });
  }
  return Array.from(rows.values()).sort((a,b) => Date.parse(a.created_at || '') - Date.parse(b.created_at || ''));
}

export interface UseRealtimeChatReturn {
  messages: Message[];
  isLoading: boolean;
  isReconnecting: boolean;
  sendMessage: (content: string) => Promise<void>;
  retryMessage: (failedMessage: Message) => Promise<void>;
  isOtherOnline: boolean;
  lastSeenText: string;
}

export function useRealtimeChat(conversationId?: string, peerId?: string): UseRealtimeChatReturn {
  const { currentUser, showToast } = useAppStore();
  const [messages, setMessages] = useState<Message[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isReconnecting, setIsReconnecting] = useState<boolean>(false);
  const [onlineUserIds, setOnlineUserIds] = useState<Set<string>>(new Set());

  // Lưu trữ conversationId hiện tại vào ref để tránh stale closure trong realtime callback
  const activeConversationIdRef = useRef<string | undefined>(conversationId);
  useEffect(() => {
    activeConversationIdRef.current = conversationId;
  }, [conversationId]);

  // 1. Tải lịch sử tin nhắn thật từ Supabase / Local Storage khi mở conversation & đánh dấu đã đọc
  useEffect(() => {
    if (!conversationId) {
      setMessages([]);
      return;
    }

    let isMounted = true;
    setMessages([]);
    setIsLoading(true);

    getMessages(conversationId)
      .then((data) => {
        if (isMounted) {
          setMessages(prev => mergeMessages(prev, data || []));
          // Đánh dấu toàn bộ tin nhắn trong hội thoại là đã đọc
          if (currentUser?.id) {
            markConversationAsRead(conversationId, currentUser.id).then();
            // Cập nhật ngay trạng thái đã đọc cho các thông báo liên quan trong store
            useAppStore.setState((state) => ({
              notifications: (state.notifications || []).map((n) =>
                (n.ctaUrl && n.ctaUrl.includes(`/tin-nhan/${conversationId}`))
                  ? { ...n, read: true }
                  : n
              ),
            }));
          }
        }
      })
      .catch((err) => {
        console.warn('[useRealtimeChat] Lỗi tải tin nhắn:', err);
        if (isMounted) {
          showToast('Không tải được tin nhắn', 'Vui lòng thử lại.', 'error');
          setMessages([]);
        }
      })
      .finally(() => {
        if (isMounted) {
          setIsLoading(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [conversationId, currentUser?.id, showToast]);

  // 1.1 Tự động đồng bộ tin nhắn khi ứng dụng thức dậy từ chế độ ngủ (Resume Auto-Sync)
  useEffect(() => {
    if (!conversationId) return;

    let active = true;
    let loading = false;
    const handleResume = async () => {
      if (loading || document.hidden) return;
      loading = true;
      try {
        const latest = await getMessages(conversationId);
        if (!active) return;
        setMessages(prev => mergeMessages(prev, latest));
        if (latest.some(m=>!m.is_read && m.sender_id!==currentUser?.id)) {
          await markConversationAsRead(conversationId,currentUser?.id);
        }
      } catch { if (active) setIsReconnecting(true); }
      finally { loading = false; }
    };
    const timer = window.setInterval(handleResume, isReconnecting ? 5000 : 30000);
    window.addEventListener('focus', handleResume);
    window.addEventListener('troxinh:resume-sync', handleResume);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener('focus', handleResume);
      window.removeEventListener('troxinh:resume-sync', handleResume);
    };
  }, [conversationId, currentUser?.id, isReconnecting]);

  // 2. Lắng nghe tin nhắn mới qua Supabase Realtime Channel
  useEffect(() => {
    if (!conversationId || !isSupabaseConfigured || demoChat()) return;

    const channel = supabase
      .channel(`conversation:${conversationId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'messages',
          filter: `conversation_id=eq.${conversationId}`,
        },
        (payload: any) => {
          const newRow = payload.new;
          if (!newRow) return;

          // Chỉ nhận tin nhắn thuộc đúng conversation đang mở
          if (newRow.conversation_id !== activeConversationIdRef.current) return;

          const incomingMsg: Message = {
            id: newRow.id,
            conversation_id: newRow.conversation_id,
            sender_id: newRow.sender_id,
            content: newRow.content,
            type: newRow.type,
            item_id: newRow.item_id,
            is_read: Boolean(newRow.is_read),
            created_at: newRow.created_at || new Date().toISOString(),
            status: 'sent',
          };

          setMessages(prev => mergeMessages(prev, [incomingMsg]));

          // Đánh dấu khi đang xem đúng cuộc trò chuyện.
          if (!document.hidden && currentUser?.id && incomingMsg.sender_id !== currentUser.id) {
            markConversationAsRead(conversationId, currentUser.id).then();
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'messages',
          filter: `conversation_id=eq.${conversationId}`,
        },
        (payload: any) => {
          const updatedRow = payload.new;
          if (!updatedRow) return;

          setMessages((prev) =>
            prev.map((m) =>
              m.id === updatedRow.id
                ? {
                    ...m,
                    is_read: Boolean(updatedRow.is_read),
                    content: updatedRow.content,
                  }
                : m
            )
          );
        }
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          setIsReconnecting(false);
          window.dispatchEvent(new Event('troxinh:resume-sync'));
        } else if (status === 'TIMED_OUT' || status === 'CHANNEL_ERROR') {
          setIsReconnecting(true);
        }
      });

    return () => {
      supabase.removeChannel(channel);
    };
  }, [conversationId]);

  // 2.1 Lắng nghe tin nhắn mới tức thì đa tab & nội bộ qua BroadcastChannel & CustomEvent
  useEffect(() => {
    if (!conversationId) return;

    if (!demoChat()) return;
    const handleIncomingSync = (payload: any) => {
      if (!payload || payload.type !== 'NEW_MESSAGE') return;
      if (payload.conversationId !== activeConversationIdRef.current) return;

      const incomingMsg: Message = payload.message || {
        id: `msg_sync_${Date.now()}`,
        conversation_id: payload.conversationId,
        sender_id: payload.senderId,
        content: payload.content,
        is_read: false,
        created_at: new Date().toISOString(),
        status: 'sent',
      };

      setMessages(prev => mergeMessages(prev, [incomingMsg]));

      // Nếu tin nhắn do đối phương gửi và mình đang mở hội thoại này, tự động đánh dấu đã đọc
      if (!document.hidden && currentUser?.id && incomingMsg.sender_id !== currentUser.id) {
        markConversationAsRead(conversationId, currentUser.id).then();
      }
    };

    const handleCustomEvent = (e: Event) => {
      const ce = e as CustomEvent;
      if (ce.detail) {
        handleIncomingSync(ce.detail);
      }
    };

    window.addEventListener('troxinh:internal-message-sent', handleCustomEvent);

    let bc: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        bc = new BroadcastChannel('troxinh_chat_sync');
        bc.onmessage = (event) => {
          handleIncomingSync(event.data);
        };
      } catch {}
    }

    return () => {
      window.removeEventListener('troxinh:internal-message-sent', handleCustomEvent);
      if (bc) {
        bc.close();
      }
    };
  }, [conversationId, currentUser?.id]);

  // 3. Quản lý trạng thái trực tuyến (Presence)
  useEffect(() => {
    setOnlineUserIds(new Set());
    if (!isSupabaseConfigured || !currentUser?.id || !conversationId || demoChat()) return;

    const presenceChannel = supabase.channel('chat-presence-'+conversationId);

    presenceChannel
      .on('presence', { event: 'sync' }, () => {
        const state = presenceChannel.presenceState();
        const activeIds = new Set<string>();
        Object.values(state).forEach((presences: any) => {
          presences.forEach((p: any) => {
            if (p.user_id) activeIds.add(p.user_id);
          });
        });
        setOnlineUserIds(activeIds);
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED' && currentUser?.id) {
          await presenceChannel.track({
            user_id: currentUser.id,
            online_at: new Date().toISOString(),
          });
        }
      });

    return () => {
      supabase.removeChannel(presenceChannel);
    };
  }, [currentUser?.id, conversationId]);

  // 4. Hàm gửi tin nhắn với Optimistic Update và xử lý lỗi
  const sendMessage = useCallback(
    async (content: string) => {
      const cleanContent = content.trim();
      if (!conversationId || !cleanContent || !currentUser?.id) return;

      const tempId = crypto.randomUUID();
      const tempMessage: Message = {
        id: tempId,
        conversation_id: conversationId,
        sender_id: currentUser.id,
        content: cleanContent,
        created_at: new Date().toISOString(),
        status: 'sending',
        sender: {
          id: currentUser.id,
          full_name: currentUser.name,
          name: currentUser.name,
          avatar_url: currentUser.avatarUrl,
        },
      };

      // Optimistic update vào giao diện ngay lập tức
      setMessages((prev) => [...prev, tempMessage]);

      try {
        const savedMessage = await sendMessageApi(
          conversationId,
          currentUser.id,
          cleanContent,
          currentUser.name, tempId
        );

        // Cập nhật trạng thái thành 'sent' và giữ sender_id đồng bộ với currentUser
        setMessages((prev) =>
          prev.map((m) =>
            m.id === tempId
              ? {
                  ...savedMessage,
                  sender_id: currentUser.id,
                  status: 'sent',
                  sender: tempMessage.sender,
                }
              : m
          )
        );
      } catch (err: any) {
        setMessages(prev => prev.map(m =>
          m.id === tempId && m.status === 'sending' ? { ...m, status: 'failed' } : m
        ));
        throw err;
      }
    },
    [conversationId, currentUser]
  );

  // 5. Thử gửi lại tin nhắn lỗi
  const retryMessage = useCallback(
    async (failedMessage: Message) => {
      if (!conversationId || !currentUser?.id) return;

      // Đặt lại trạng thái sending
      setMessages((prev) =>
        prev.map((m) => (m.id === failedMessage.id ? { ...m, status: 'sending' } : m))
      );

      try {
        const saved = await sendMessageApi(
          conversationId,
          currentUser.id,
          failedMessage.content,
          currentUser.name,
          failedMessage.id
        );

        setMessages((prev) =>
          prev.map((m) => (m.id === failedMessage.id ? { ...saved, status: 'sent' } : m))
        );
      } catch (err: any) {
        setMessages((prev) =>
          prev.map((m) => (m.id === failedMessage.id ? { ...m, status: 'failed' } : m))
        );
        showToast('Gửi lại thất bại', 'Kiểm tra kết nối và thử lại sau.', 'error');
      }
    },
    [conversationId, currentUser, showToast]
  );

  const isOtherOnline = Boolean(peerId && onlineUserIds.has(peerId));
  const lastSeenText = isOtherOnline ? 'Đang trực tuyến' : 'Hoạt động gần đây';

  return {
    messages,
    isLoading,
    isReconnecting,
    sendMessage,
    retryMessage,
    isOtherOnline,
    lastSeenText,
  };
}
