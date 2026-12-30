import { ChatImage } from '../components/ChatImage';
import { supabase } from '../lib/supabase';
import { demoChat, isSameUserId } from '../lib/api/messages';
import React, { useState, useEffect, useRef } from 'react';
import { useLocation, useNavigate, useParams, Link } from 'react-router-dom';
import { useAppStore } from '../store/useAppStore';
import { DashboardSidebar } from '../components/layout/DashboardSidebar';
import { useRealtimeChat } from '../hooks/useRealtimeChat';
import { getConversations, markConversationAsRead } from '../lib/api/messages';
import { Conversation } from '../types';
import { Button } from '../components/ui/Button';
import {
  ArrowLeft,
  MessageSquare,
  Send,
  CheckCheck,
  Phone,
  Loader2,
  Sparkles,
  Users,
  Calendar,
} from 'lucide-react';
import {
  formatMessageDateTime,
  isSameCalendarDay,
  formatChatDateDivider,
  formatConversationTime,
} from '../utils/formatters';

const FALLBACK_OWNER_CONVERSATIONS: Conversation[] = [
  {
    id: '67000000-0000-4000-8000-000000000001',
    participant_1: 'user_owner_1',
    participant_2: 'user_renter_1',
    room_id: 'room_1',
    last_message: 'Em chào anh, phòng Studio P.305 chiều nay em qua xem được không ạ?',
    last_message_at: new Date(Date.now() - 10 * 60000).toISOString(),
    created_at: new Date(Date.now() - 3600000).toISOString(),
    unread_count_p1: 0,
    unread_count_p2: 0,
    p2: {
      id: 'user_renter_1',
      name: 'Nguyễn Thị Thùy Linh',
      full_name: 'Nguyễn Thị Thùy Linh',
      avatar_url: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150',
      phone: '0987654321',
      app_role: 'user',
    },
  },
  {
    id: '67000000-0000-4000-8000-000000000002',
    participant_1: 'user_owner_1',
    participant_2: 'user_renter_2',
    room_id: 'room_2',
    last_message: 'Dạ anh cho em hỏi phòng có sẵn máy giặt và tủ lạnh chưa ạ?',
    last_message_at: new Date(Date.now() - 45 * 60000).toISOString(),
    created_at: new Date(Date.now() - 7200000).toISOString(),
    unread_count_p1: 0,
    unread_count_p2: 0,
    p2: {
      id: 'user_renter_2',
      name: 'Trần Văn Hoàng (ĐH Bách Khoa)',
      full_name: 'Trần Văn Hoàng (ĐH Bách Khoa)',
      avatar_url: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150',
      phone: '0912345678',
      app_role: 'user',
    },
  },
  {
    id: '67000000-0000-4000-8000-000000000003',
    participant_1: 'user_owner_1',
    participant_2: 'user_renter_3',
    room_id: 'room_3',
    last_message: 'Vâng em đã nhận được thông tin, em sẽ chuyển cọc giữ phòng ạ.',
    last_message_at: new Date(Date.now() - 120 * 60000).toISOString(),
    created_at: new Date(Date.now() - 14400000).toISOString(),
    unread_count_p1: 0,
    unread_count_p2: 0,
    p2: {
      id: 'user_renter_3',
      name: 'Lê Mai Anh',
      full_name: 'Lê Mai Anh',
      avatar_url: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=150',
      phone: '0934567890',
      app_role: 'user',
    },
  },
];

export const OwnerChatPage: React.FC = () => {
  const { conversationId } = useParams<{ conversationId?: string }>();
  const { currentUser, showToast } = useAppStore();
  const navigate = useNavigate();
  const [conversations,setConversations] = useState<Conversation[]>([]);
  const [isConvLoading,setIsConvLoading] = useState(true);
  const [inputText,setInputText] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const location = useLocation();
  const activeConversationId = conversations.find(c => c.id === conversationId)?.id || '';
  const activeConversation = conversations.find(c => c.id===activeConversationId);
  const demo = demoChat();
  useEffect(() => {
    setInputText('');
  },[activeConversationId]);
  useEffect(() => {
    if (!currentUser?.id) return;
    let alive=true;
    let sequence=0;
    setConversations([]);
    setIsConvLoading(true);
    const refresh=async () => {
      const version=++sequence;
      try {
        const data=await getConversations(currentUser.id);
        if (!alive || version!==sequence) return;
        const list=demo ? [...data,...FALLBACK_OWNER_CONVERSATIONS] : data;
        setConversations(list);
      } catch {
        if (alive) showToast('Không tải được hộp thư','Vui lòng kiểm tra kết nối.','error');
      } finally {
        if (alive && version===sequence) setIsConvLoading(false);
      }
    };
    void refresh();
    const channel=demo ? null : supabase.channel('owner-inbox-'+currentUser.id)
      .on('postgres_changes',{event:'*',schema:'public',table:'conversations'},()=>void refresh())
      .subscribe(status=>{if(status==='SUBSCRIBED') void refresh()});
    const timer=window.setInterval(()=>{if (!document.hidden) void refresh()},15000);
    window.addEventListener('focus',refresh);
    window.addEventListener('troxinh:internal-message-sent',refresh);
    return () => {
      alive=false;
      window.clearInterval(timer);
      window.removeEventListener('focus',refresh);
      window.removeEventListener('troxinh:internal-message-sent',refresh);
      if(channel) void supabase.removeChannel(channel);
    };
  },[currentUser?.id,demo,showToast]);

  // Đánh dấu đã đọc khi chủ trọ chọn hoặc mở cuộc hội thoại
  useEffect(() => {
    if (!activeConversationId) return;
    markConversationAsRead(activeConversationId, currentUser?.id).then();
    useAppStore.getState().markChatNotificationsRead(activeConversationId);
    setConversations((prev) =>
      prev.map((c) =>
        c.id === activeConversationId
          ? { ...c, unread_count: 0, unread_count_p1: 0, unread_count_p2: 0 }
          : c
      )
    );
  }, [activeConversationId, currentUser?.id]);

  // 2. Realtime Chat hook
  const {
    messages,
    isLoading: isMessagesLoading,
    sendMessage, retryMessage,
    isOtherOnline,
  } = useRealtimeChat(activeConversationId, isSameUserId(activeConversation?.participant_1,currentUser?.id) ? activeConversation?.participant_2 : activeConversation?.participant_1);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    if (activeConversationId) {
      markConversationAsRead(activeConversationId, currentUser?.id).then();
      useAppStore.getState().markChatNotificationsRead(activeConversationId);
    }
  }, [messages.length, activeConversationId, currentUser?.id]);

  const isP1Me = isSameUserId(activeConversation?.participant_1,currentUser?.id);
  const otherParticipant = isP1Me ? activeConversation?.p2 : activeConversation?.p1;
  const otherName = activeConversation?.other_name || otherParticipant?.full_name || otherParticipant?.name || (activeConversation?.p2 as any)?.name || 'Khách thuê Trọ Xinh';
  const otherAvatar = otherParticipant?.avatar_url || (activeConversation?.p2 as any)?.avatar_url || '/images/user-avatar.jpg';
  const otherPhone = otherParticipant?.phone || (activeConversation?.p2 as any)?.phone;

  const quickReplies = [
    'Phòng này hiện vẫn còn trống bạn nhé!',
    'Bạn có thể qua xem phòng vào lúc mấy giờ hôm nay?',
    'Giá thuê đã bao gồm tiền phòng, điện 3.8k/số, nước 100k/người ạ.',
    'Bạn cần mình giữ phòng cọc trước không ạ?',
  ];

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const content = inputText.trim();
    if (!content || !activeConversationId) return;

    setInputText('');
    try { await sendMessage(content); }
    catch (err) {
      showToast('Gửi thất bại',err instanceof Error ? err.message : 'Vui lòng thử lại','error');
      return;
    }

    markConversationAsRead(activeConversationId, currentUser?.id).then();
    useAppStore.getState().markChatNotificationsRead(activeConversationId);

    setConversations((prev) =>
      prev.map((c) =>
        c.id === activeConversationId
          ? {
              ...c,
              last_message: content,
              last_message_at: new Date().toISOString(),
              unread_count: 0,
              unread_count_p1: 0,
              unread_count_p2: 0,
            }
          : c
      )
    );
  };

  const handleQuickReply = async (text: string) => {
    if (!activeConversationId) return;
    try { await sendMessage(text); }
    catch (err) {
      showToast('Gửi thất bại',err instanceof Error ? err.message : 'Vui lòng thử lại','error');
      return;
    }

    markConversationAsRead(activeConversationId, currentUser?.id).then();
    useAppStore.getState().markChatNotificationsRead(activeConversationId);

    setConversations((prev) =>
      prev.map((c) =>
        c.id === activeConversationId
          ? {
              ...c,
              last_message: text,
              last_message_at: new Date().toISOString(),
              unread_count: 0,
              unread_count_p1: 0,
              unread_count_p2: 0,
            }
          : c
      )
    );
  };

  return (
    <div className="flex bg-gray-50 min-h-[calc(100vh-4rem)]">
      {/* Sidebar giữ nguyên vẹn */}
      <DashboardSidebar role="owner" />

      <main className="flex-1 p-4 sm:p-6 max-w-6xl space-y-4 overflow-y-auto">
        {/* Breadcrumb & Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2 text-xs text-gray-500 mb-1">
              <Link to="/chu-tro" className="hover:text-[#006d37]">Bảng điều khiển</Link>
              <span>/</span>
              <span className="font-bold text-gray-900">Tin nhắn khách thuê</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-gray-950">
              Hộp Thư Tin Nhắn Khách Thuê
            </h1>
          </div>
        </div>

        {/* Chat Layout Container */}
        <div className="bg-white rounded-3xl border border-gray-200 shadow-md overflow-hidden grid grid-cols-1 md:grid-cols-12 h-[calc(100vh-14rem)] min-h-[500px]">
          {/* Left: Conversations List (4 cols) */}
          <div className={`${conversationId ? 'hidden md:flex' : 'flex'} md:col-span-5 lg:col-span-4 border-r border-gray-200 flex-col min-h-0 h-full bg-gray-50/50`}>
            <div className="p-3.5 border-b border-gray-200 bg-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-[#006d37]" />
                <h3 className="text-xs font-bold text-gray-900 uppercase tracking-wider">
                  Khách đang liên hệ ({conversations.length})
                </h3>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-gray-100">
              {isConvLoading ? (
                <div className="p-8 text-center text-gray-400 space-y-2">
                  <Loader2 className="w-5 h-5 animate-spin mx-auto text-[#006d37]" />
                  <p className="text-xs">Đang tải danh sách hội thoại...</p>
                </div>
              ) : conversations.length === 0 ? (
                <div className="p-8 text-center text-gray-400 space-y-2">
                  <MessageSquare className="w-8 h-8 mx-auto text-gray-300" />
                  <p className="text-xs font-bold text-gray-700">Chưa có tin nhắn</p>
                  <p className="text-[11px]">Khách thuê liên hệ từ trang phòng sẽ hiển thị tại đây.</p>
                </div>
              ) : (
                conversations.map((c) => {
                  const p2 = isSameUserId(c.participant_1,currentUser?.id) ? c.p2 : c.p1;
                  const name = c.other_name || p2?.full_name || p2?.name || (c.p2 as any)?.name || 'Khách thuê';
                  const avatar = p2?.avatar_url || (c.p2 as any)?.avatar_url || '/images/user-avatar.jpg';
                  const isSelected = c.id === activeConversationId;
                  return (
                    <div
                      key={c.id}
                      onClick={() => navigate('/chu-tro/tin-nhan/'+c.id, {replace: Boolean(conversationId), state: {fromInbox: !conversationId || location.state?.fromInbox}})}
                      className={`p-3 flex items-center gap-3 transition cursor-pointer hover:bg-white ${
                        isSelected ? 'bg-emerald-50/80 border-l-4 border-[#006d37]' : ''
                      }`}
                    >
                      <div className="relative shrink-0">
                        <img
                          src={avatar}
                          alt={name}
                          className="w-10 h-10 rounded-full object-cover ring-1 ring-gray-200"
                        />
                        <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-white" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between">
                          <h4 className="text-xs font-bold text-gray-900 truncate">{name}</h4>
                          <span className="text-[10px] text-gray-400 shrink-0 whitespace-nowrap">
                            {c.last_message_at
                              ? formatConversationTime(c.last_message_at)
                              : ''}
                          </span>
                        </div>
                        <p className="text-[11px] text-gray-500 truncate mt-0.5">
                          {c.last_message || 'Bấm để nhắn tin trực tiếp...'}
                        </p>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Right: Message Window (8 cols) */}
          <div className={`${conversationId ? 'flex' : 'hidden md:flex'} md:col-span-7 lg:col-span-8 flex-col min-h-0 h-full bg-white`}>
            {conversationId && <button type="button" aria-label="Quay lại hộp thư"
              onClick={() => location.state?.fromInbox ? navigate(-1) : navigate('/chu-tro/tin-nhan',{replace:true})}
              className="flex items-center gap-2 px-4 py-2 text-sm text-[#006d37] hover:bg-gray-50">
              <ArrowLeft className="w-5 h-5" /> Hộp thư
            </button>}
            {!activeConversation ? <div className="m-auto text-sm text-gray-500">{isConvLoading ? 'Đang tải…' : conversationId ? 'Không tìm thấy hội thoại này.' : 'Chọn cuộc trò chuyện trong danh sách.'}</div> : <>
            {/* Chat Header */}
            <div className="p-3.5 border-b border-gray-200 flex items-center justify-between bg-white">
              <div className="flex items-center gap-3">
                <div className="relative">
                  <img
                    src={otherAvatar}
                    alt={otherName}
                    className="w-10 h-10 rounded-full object-cover ring-2 ring-[#006d37]/20"
                  />
                  <span
                    className={`absolute bottom-0 right-0 w-3 h-3 rounded-full ring-2 ring-white ${
                      isOtherOnline ? 'bg-emerald-500' : 'bg-gray-300'
                    }`}
                  />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-gray-900">{otherName}</h3>
                  <p className="text-[11px] text-emerald-600 font-medium">
                    {isOtherOnline ? 'Đang trực tuyến' : 'Khách quan tâm phòng'}
                  </p>
                </div>
              </div>

              {otherPhone && (
                <a
                  href={`tel:${otherPhone}`}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 text-[#006d37] hover:bg-emerald-100 text-xs font-bold transition"
                >
                  <Phone className="w-3.5 h-3.5" />
                  <span>{otherPhone}</span>
                </a>
              )}
            </div>

            {/* Chat Body */}
            <div className="flex-1 p-4 overflow-y-auto space-y-3 bg-[#f8fafc]">
              {isMessagesLoading ? (
                <div className="flex items-center justify-center h-full text-gray-400 gap-2">
                  <Loader2 className="w-5 h-5 animate-spin text-[#006d37]" />
                  <span className="text-xs">Đang đồng bộ tin nhắn...</span>
                </div>
              ) : messages.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full text-center space-y-2 text-gray-400">
                  <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-[#006d37] flex items-center justify-center">
                    <Sparkles className="w-6 h-6" />
                  </div>
                  <p className="text-sm font-bold text-gray-800">Chưa có tin nhắn trong hội thoại này</p>
                  <p className="text-xs text-gray-500 max-w-xs">
                    Hãy gửi lời chào hoặc giải đáp thắc mắc về phòng trọ cho khách thuê.
                  </p>
                </div>
              ) : (
                messages.map((msg, index) => {
                  const prevMsg = index > 0 ? messages[index - 1] : null;
                  const isNewDay = !prevMsg || !isSameCalendarDay(msg.created_at, prevMsg.created_at);
                  const isMe = msg.sender_id === currentUser?.id || msg.sender_id === 'user_owner_1';
                  const formattedTime = formatMessageDateTime(msg.created_at);
                  return (
                    <React.Fragment key={msg.id || `owner-msg-${index}`}>
                      {isNewDay && msg.created_at && (
                        <div className="flex items-center justify-center pt-2 pb-1 w-full">
                          <div className="inline-flex items-center gap-1.5 bg-gray-100/90 text-gray-500 text-[11px] font-medium px-3 py-1 rounded-full border border-gray-200/80 shadow-2xs select-none">
                            <Calendar className="w-3 h-3 text-gray-400" />
                            <span>{formatChatDateDivider(msg.created_at)}</span>
                          </div>
                        </div>
                      )}
                      <div
                        className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}
                      >
                        <div
                          className={`max-w-[75%] px-4 py-2.5 rounded-2xl text-xs sm:text-sm leading-relaxed ${
                            isMe
                              ? 'bg-[#006d37] text-white rounded-br-xs shadow-xs'
                              : 'bg-white text-gray-900 rounded-bl-xs border border-gray-200 shadow-xs'
                          }`}
                        >
                          {msg.content.startsWith('chat-image:') || msg.content.startsWith('data:image/') ?
                          <ChatImage src={msg.content} conversation={msg.conversation_id} alt="Ảnh trò chuyện" className="max-w-52 rounded-lg"/> :
                          <p className="whitespace-pre-line">{msg.content}</p>}
                        </div>
                        <div className="flex items-center gap-1 text-[10px] text-gray-400 mt-1 px-1 whitespace-nowrap">
                          <span>{formattedTime}</span>
                          {isMe && msg.status==='failed' && <button onClick={()=>void retryMessage(msg)}>Gửi lại</button>}
                          {isMe && msg.status==='sending' && 'Đang gửi…'}
                          {isMe && msg.status!=='failed' && msg.status!=='sending' && <CheckCheck className="w-3 h-3 text-[#006d37]" />}
                        </div>
                      </div>
                    </React.Fragment>
                  );
                })
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Quick Replies */}
            <div className="px-3 py-2 bg-white border-t border-gray-100 flex items-center gap-2 overflow-x-auto no-scrollbar">
              <span className="text-[10px] font-bold text-gray-400 uppercase shrink-0">Gợi ý nhanh:</span>
              {quickReplies.map((qr, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => handleQuickReply(qr)}
                  className="shrink-0 text-xs bg-gray-100 hover:bg-emerald-50 hover:text-[#006d37] text-gray-700 px-3 py-1 rounded-full border border-gray-200 transition font-medium cursor-pointer"
                >
                  {qr}
                </button>
              ))}
            </div>

            {/* Input Bar */}
            <form onSubmit={handleSend} className="p-3 bg-white border-t border-gray-200 flex items-center gap-2">
              <input
                type="text"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder="Nhập tin nhắn phản hồi khách thuê..."
                className="flex-1 bg-gray-100 border border-transparent rounded-full px-4 py-2.5 text-xs sm:text-sm text-gray-900 focus:bg-white focus:ring-2 focus:ring-[#006d37]/50 focus:border-[#006d37] focus:outline-none"
              />
              <button
                type="submit"
                disabled={!inputText.trim()}
                className="w-10 h-10 rounded-full bg-[#006d37] hover:bg-emerald-700 disabled:opacity-40 text-white flex items-center justify-center shrink-0 transition shadow-xs cursor-pointer"
              >
                <Send className="w-4 h-4" />
              </button>
            </form></>}
          </div>
        </div>
      </main>
    </div>
  );
};
