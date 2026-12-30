import { isPublicRoom } from '../lib/roomSearch';
import React, { useState, useEffect, useMemo } from 'react';
import { useAppStore } from '../store/useAppStore';
import { DashboardSidebar } from '../components/layout/DashboardSidebar';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { AdminConfirmModal } from '../components/admin/AdminConfirmModal';
import { formatPrice } from '../components/ui/Cards';
import {
  getAllRoomsAdmin,
  getAllBuildingsAdmin,
  getPendingOwnerApplications,
  getReportsAdmin,
  approveRoom as approveRoomApi,
  rejectRoom as rejectRoomApi,
  hideRoom as hideRoomApi,
  approveBuilding as approveBuildingApi,
  rejectBuilding as rejectBuildingApi,
  approveOwnerApplication as approveOwnerAppApi,
  rejectOwnerApplication as rejectOwnerAppApi,
  requestOwnerApplicationInfo as requestOwnerAppInfoApi,
  resolveReport as resolveReportApi,
  getAllMarketplaceItemsAdmin,
  approveMarketplaceItem as approveMarketplaceItemApi,
  rejectMarketplaceItem as rejectMarketplaceItemApi,
} from '../lib/api/admin';
import { CONDITION_LABELS, MarketplaceConditionCode } from '../lib/marketplaceFilter';
import { supabase } from '../lib/supabase';
import {
  ShieldCheck,
  Check,
  X,
  Eye,
  AlertTriangle,
  Building2,
  Clock,
  MapPin,
  Phone,
  ShieldAlert,
  RefreshCw,
  CheckSquare,
  Square,
  ZoomIn,
  ShoppingBag,
  Tag,
  ExternalLink,
  Home,
  FileCheck,
  Flag,
} from 'lucide-react';

const MODERATION_CHECKLIST = [
  { id: 'photos', label: 'Ảnh chụp đầy đủ, rõ góc phòng, không bị mờ/lóa/giả mạo' },
  { id: 'pricing', label: 'Mức giá phòng và tiền cọc phù hợp mặt bằng thực tế khu vực' },
  { id: 'location', label: 'Địa chỉ cụ thể, xác thực được trên bản đồ' },
  { id: 'amenities', label: 'Tiện ích (điều hòa, nóng lạnh, PCCC) khai báo trung thực' },
  { id: 'contact', label: 'Không chèn số điện thoại, watermark hoặc link ngoài vào ảnh/mô tả' },
];

export const AdminModerationPage: React.FC = () => {
  const {
    currentUser,
    showToast,
    marketplaceItems,
    approveMarketplaceItem,
    rejectMarketplaceItem,
  } = useAppStore();

  const [mainSection, setMainSection] = useState<'rooms' | 'buildings' | 'marketplace' | 'roommates' | 'owner_upgrades' | 'reports'>('rooms');
  const [activeRoomTab, setActiveRoomTab] = useState<'all' | 'pending' | 'approved' | 'rejected'>('pending');
  const [activeBuildingTab, setActiveBuildingTab] = useState<'all' | 'pending' | 'approved' | 'rejected'>('pending');
  const [activeMarketplaceTab, setActiveMarketplaceTab] = useState<'all' | 'pending' | 'approved' | 'rejected'>('pending');

  const [rooms, setRooms] = useState<any[]>([]);
  const [buildings, setBuildings] = useState<any[]>([]);
  const [ownerApps, setOwnerApps] = useState<any[]>([]);
  const [reports, setReports] = useState<any[]>([]);
  const [adminMarketplaceItems, setAdminMarketplaceItems] = useState<any[]>([]);
  const [roommatePosts, setRoommatePosts] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  // Xem chi tiết phòng & checklist kiểm duyệt
  const [inspectingRoom, setInspectingRoom] = useState<any | null>(null);
  const [checkedItems, setCheckedItems] = useState<string[]>([]);
  const [zoomedImage, setZoomedImage] = useState<string | null>(null);

  // Modal xác nhận 2 bước
  const [confirmModal, setConfirmModal] = useState<{
    isOpen: boolean;
    type: 'room' | 'owner' | 'user' | 'marketplace' | 'custom';
    title: string;
    description: string;
    entityName?: string;
    variant?: 'warning' | 'danger' | 'primary';
    confirmText?: string;
    onConfirm: (reason: string) => Promise<void>;
  }>({
    isOpen: false,
    type: 'room',
    title: '',
    description: '',
    onConfirm: async () => {},
  });

  const roomRequest = React.useRef(0);
  const roomError = React.useRef(false);
  const refreshRooms = React.useCallback(async () => {
    const request = ++roomRequest.current;
    try {
      const list = await getAllRoomsAdmin();
      if (request !== roomRequest.current) return;
      roomError.current = false;
      setRooms(list);
    } catch {
      if (request !== roomRequest.current) return;
      if (!roomError.current) showToast('Không tải được hàng chờ duyệt phòng. Hệ thống sẽ thử lại.', 'error');
      roomError.current = true;
    }
  }, [showToast]);

  const fetchData = async () => {
    setIsLoading(true);
    try {
      const [, b, o, rep, m] = await Promise.all([
        refreshRooms(),
        getAllBuildingsAdmin(),
        getPendingOwnerApplications(),
        getReportsAdmin(),
        getAllMarketplaceItemsAdmin(),
      ]);

      const { data: rm } = await supabase.from('roommate_posts').select('*').order('created_at', { ascending: false });
      setRoommatePosts(rm || []);
      setBuildings(b);
      setOwnerApps(o);
      setReports(rep);
      if (m && m.length > 0) {
        setAdminMarketplaceItems(m);
      }
    } catch (err) {
      console.warn('[Moderation Page] Lỗi tải dữ liệu:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchData();

    if (currentUser?.isDemoAccount) return;
    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      clearTimeout(timer);
      timer = setTimeout(() => void refreshRooms(), 300);
    };
    const onVisible = () => { if (!document.hidden) schedule(); };
    const fallback = window.setInterval(onVisible, 30000);
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
    // Lắng nghe Realtime bảng owner_applications: Tự động cập nhật khi có đơn nộp mới hoặc trạng thái thay đổi
    const channel = supabase
      .channel('admin-moderation-' + crypto.randomUUID())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'rooms' }, schedule)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'owner_applications' },
        () => {
          getPendingOwnerApplications().then(setOwnerApps);
        }
      )
      .subscribe();

    return () => {
      ++roomRequest.current;
      clearTimeout(timer);
      window.clearInterval(fallback);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onVisible);
      supabase.removeChannel(channel);
    };
  }, []);

  const handleToggleCheck = (id: string) => {
    if (checkedItems.includes(id)) {
      setCheckedItems(checkedItems.filter((i) => i !== id));
    } else {
      setCheckedItems([...checkedItems, id]);
    }
  };

  const canApprove = inspectingRoom?.moderation_status === 'pending';
  const isChecklistComplete = checkedItems.length === MODERATION_CHECKLIST.length;

  // 1. Phê duyệt phòng
  const handleApproveRoom = async (roomId: string) => {
    try {
      if (!canApprove || !isChecklistComplete || inspectingRoom?.id !== roomId) return;
      await approveRoomApi(roomId, currentUser);
      showToast('Đã phê duyệt phòng và gửi thông báo cho chủ trọ! 🎉', 'success');
      setInspectingRoom(null);
      setCheckedItems([]);
      fetchData();
    } catch (err: any) {
      showToast(`Lỗi khi duyệt phòng: ${err?.message || 'Thất bại'}`, 'error');
    }
  };

  // 2. Mở modal từ chối phòng
  const handleOpenRejectRoomModal = (room: any) => {
    setConfirmModal({
      isOpen: true,
      type: 'room',
      title: 'Từ chối duyệt tin đăng phòng',
      description: 'Tin đăng phòng sẽ bị chuyển sang trạng thái "Bị từ chối". Vui lòng chọn lý do chuẩn hóa và ghi chú rõ ràng.',
      entityName: room.name,
      onConfirm: async (reason: string) => {
        try {
          await rejectRoomApi(room.id, reason, currentUser);
          setConfirmModal((prev) => ({ ...prev, isOpen: false }));
          setInspectingRoom(null);
          showToast('Đã từ chối tin đăng phòng và lưu lý do!', 'info');
          fetchData();
        } catch (err: any) {
          showToast(`Lỗi: ${err?.message}`, 'error');
        }
      },
    });
  };

  // 3. Mở modal hạ tin phòng đang công khai
  const handleOpenHideRoomModal = (room: any) => {
    setConfirmModal({
      isOpen: true,
      type: 'room',
      title: 'Hạ tin phòng trọ khỏi hệ thống',
      description: 'Phòng này sẽ bị ẩn khỏi kết quả tìm kiếm ngay lập tức.',
      entityName: room.name,
      onConfirm: async (reason: string) => {
        try {
          await hideRoomApi(room.id, reason, currentUser);
          setConfirmModal((prev) => ({ ...prev, isOpen: false }));
          showToast('Đã hạ tin phòng thành công!', 'success');
          fetchData();
        } catch (err: any) {
          showToast(`Lỗi: ${err?.message}`, 'error');
        }
      },
    });
  };

  // 3b. Duyệt Tòa nhà
  const handleApproveBuilding = async (buildingId: string) => {
    try {
      await approveBuildingApi(buildingId, currentUser);
      showToast('Đã phê duyệt tòa nhà thành công! 🎉', 'success');
      fetchData();
    } catch (err: any) {
      showToast(`Lỗi khi duyệt tòa nhà: ${err?.message || 'Thất bại'}`, 'error');
    }
  };

  const handleOpenRejectBuildingModal = (building: any) => {
    setConfirmModal({
      isOpen: true,
      type: 'custom',
      title: 'Từ chối / Yêu cầu bổ sung thông tin tòa nhà',
      description: 'Tòa nhà sẽ chuyển sang trạng thái "Bị từ chối". Vui lòng ghi rõ lý do để chủ trọ cập nhật.',
      entityName: building.name,
      onConfirm: async (reason: string) => {
        try {
          await rejectBuildingApi(building.id, reason, currentUser);
          setConfirmModal((prev) => ({ ...prev, isOpen: false }));
          showToast('Đã từ chối và gửi lý do cho chủ trọ!', 'info');
          fetchData();
        } catch (err: any) {
          showToast(`Lỗi: ${err?.message}`, 'error');
        }
      },
    });
  };

  // 4. Duyệt chủ trọ
  const handleApproveOwner = async (appId: string, userId: string) => {
    try {
      await approveOwnerAppApi(appId, userId, currentUser);
      showToast('Đã phê duyệt đối tác Chủ trọ thành công!', 'success');
      fetchData();
    } catch (err: any) {
      showToast(`Lỗi: ${err?.message}`, 'error');
    }
  };

  // 5. Từ chối chủ trọ
  const handleOpenRejectOwnerModal = (app: any) => {
    setConfirmModal({
      isOpen: true,
      type: 'owner',
      title: 'Từ chối hồ sơ đăng ký Chủ trọ',
      description: 'Hồ sơ đối tác này sẽ bị từ chối. Người dùng sẽ nhận được lý do giải thích để bổ sung CCCD/giấy tờ.',
      entityName: app.building_name,
      onConfirm: async (reason: string) => {
        try {
          await rejectOwnerAppApi(app.id, app.user_id, reason, currentUser);
          if (!currentUser?.isDemoAccount) useAppStore.getState().rejectOwnerApplication(app.id, reason);
          setConfirmModal((prev) => ({ ...prev, isOpen: false }));
          showToast('Đã từ chối đơn đăng ký!', 'Đã gửi thông báo từ chối tới chủ trọ.', 'info');
          fetchData();
        } catch (err: any) {
          showToast('Lỗi thao tác', `Lỗi: ${err?.message}`, 'error');
        }
      },
    });
  };

  const handleOpenRequestInfoOwnerModal = (app: any) => {
    setConfirmModal({
      isOpen: true,
      type: 'owner',
      variant: 'warning',
      title: 'Yêu cầu bổ sung thông tin Chủ trọ',
      description: 'Hồ sơ sẽ được chuyển sang trạng thái "Cần bổ sung". Người dùng sẽ nhận được thông báo kèm nút "Cập nhật ngay" để hoàn thiện hồ sơ.',
      confirmText: 'Gửi yêu cầu bổ sung',
      entityName: app.building_name,
      onConfirm: async (reason: string) => {
        try {
          await requestOwnerAppInfoApi(app.id, app.user_id, reason, currentUser);
          if (!currentUser?.isDemoAccount) useAppStore.getState().requestInfoOwnerApplication(app.id, reason);
          setConfirmModal((prev) => ({ ...prev, isOpen: false }));
          showToast('Đã gửi yêu cầu bổ sung!', 'Đã gửi thông báo yêu cầu cập nhật hồ sơ tới người dùng.', 'info');
          fetchData();
        } catch (err: any) {
          showToast('Lỗi thao tác', `Lỗi: ${err?.message}`, 'error');
        }
      },
    });
  };

  // Xử lý kiểm duyệt Chợ Đồ Cũ
  const handleApproveMarketplace = async (item: any) => {
    try {
      await approveMarketplaceItemApi(item.id, currentUser);
      approveMarketplaceItem(item.id);
      showToast('Đã phê duyệt tin đăng thanh lý! 🎉', 'Tin đăng đã được công khai trên chợ.', 'success');
      fetchData();
    } catch (err: any) {
      showToast('Lỗi duyệt tin', `Lỗi: ${err?.message || 'Thất bại'}`, 'error');
    }
  };

  const handleOpenRejectMarketplaceModal = (item: any) => {
    setConfirmModal({
      isOpen: true,
      type: 'marketplace',
      title: 'Từ chối duyệt tin đăng thanh lý',
      description: 'Tin đăng này sẽ chuyển sang trạng thái "Bị từ chối". Người đăng sẽ nhận được thông báo kèm lý do cụ thể để chỉnh sửa và gửi lại.',
      entityName: item.name || item.title,
      onConfirm: async (reason: string) => {
        try {
          await rejectMarketplaceItemApi(item.id, reason, currentUser);
          rejectMarketplaceItem(item.id, reason);
          setConfirmModal((prev) => ({ ...prev, isOpen: false }));
          showToast('Đã từ chối tin đăng!', 'Lý do từ chối đã được gửi cho người đăng.', 'info');
          fetchData();
        } catch (err: any) {
          showToast('Lỗi thao tác', `Lỗi: ${err?.message}`, 'error');
        }
      },
    });
  };

  // Kết hợp danh sách đồ cũ từ store và Supabase
  const allMergedMarketplaceItems = useMemo(() => {
    const map = new Map<string, any>();
    adminMarketplaceItems.forEach((item: any) => map.set(item.id, item));
    if (!currentUser?.isDemoAccount) marketplaceItems.forEach((item: any) => {
      const existing = map.get(item.id);
      map.set(item.id, { ...existing, ...item });
    });
    return Array.from(map.values()).sort(
      (a: any, b: any) =>
        new Date(b.createdAt || b.created_at || 0).getTime() -
        new Date(a.createdAt || a.created_at || 0).getTime()
    );
  }, [marketplaceItems, adminMarketplaceItems]);

  const filteredMarketplaceItems = allMergedMarketplaceItems.filter((item: any) => {
    const isPending =
      item.moderationStatus === 'pending' ||
      item.status === 'Chờ duyệt' ||
      item.moderation_status === 'pending';
    const isRejected =
      item.moderationStatus === 'rejected' ||
      item.status === 'Bị từ chối' ||
      item.moderation_status === 'rejected';
    const isApproved = !isPending && !isRejected;

    if (activeMarketplaceTab === 'pending') return isPending;
    if (activeMarketplaceTab === 'approved') return isApproved;
    if (activeMarketplaceTab === 'rejected') return isRejected;
    return true;
  });

  const pendingMarketplaceCount = allMergedMarketplaceItems.filter(
    (i: any) =>
      i.moderationStatus === 'pending' ||
      i.status === 'Chờ duyệt' ||
      i.moderation_status === 'pending'
  ).length;

  // Lọc phòng theo tab
  const filteredRooms = rooms.filter((r) => {
    const mod = r.moderation_status || 'approved';
    const st = r.status || 'Còn trống';
    if (activeRoomTab === 'pending') return mod === 'pending' || (mod !== 'rejected' && (st === 'Chờ duyệt' || st === 'pending'));
    if (activeRoomTab === 'approved') return isPublicRoom(r);
    if (activeRoomTab === 'rejected') return mod === 'rejected' || st === 'Bị từ chối' || st === 'hidden' || st === 'rejected';
    return true;
  });

  // Lọc tòa nhà theo tab
  const filteredBuildings = buildings.filter((b) => {
    const mod = b.moderation_status || 'approved';
    if (activeBuildingTab === 'pending') return mod === 'pending';
    if (activeBuildingTab === 'approved') return mod === 'approved';
    if (activeBuildingTab === 'rejected') return mod === 'rejected';
    return true;
  });

  return (
    <div className="flex bg-gray-50 min-h-[calc(100vh-4rem)]">
      <DashboardSidebar role="admin" />

      <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6 overflow-y-auto">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-gray-200">
          <div>
            <h1 className="text-2xl sm:text-3xl font-black text-gray-950 tracking-tight flex items-center gap-2">
              <ShieldCheck className="w-8 h-8 text-[#006d37]" />
              Trung Tâm Kiểm Duyệt Nội Dung
            </h1>

          </div>

          <Button
            variant="outline"
            size="sm"
            className="text-xs flex items-center gap-1.5 self-start sm:self-auto"
            onClick={fetchData}
            disabled={isLoading}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            Làm mới
          </Button>
        </div>

        {/* Chuyển đổi 5 phân hệ */}
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3 w-full">
          {/* Item 1: Tin đăng phòng */}
          <button
            onClick={() => setMainSection('rooms')}
            className={`relative flex flex-col items-center justify-center p-4 rounded-2xl transition-all duration-200 overflow-hidden ${
              mainSection === 'rooms' 
              ? 'bg-[#006d37] text-white shadow-lg shadow-[#006d37]/30 scale-[1.02] border-none' 
              : 'bg-white text-gray-600 border border-gray-200 hover:border-[#006d37]/30 hover:bg-emerald-50/50'
            }`}
          >
            <Home className={`w-6 h-6 mb-2 ${mainSection === 'rooms' ? 'text-white' : 'text-gray-400'}`} />
            <span className="font-bold text-sm">Tin Đăng Phòng</span>
            <span
              className={`absolute top-2 right-2 px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                mainSection === 'rooms' ? 'bg-white/20 text-white' : 'bg-emerald-100 text-[#006d37]'
              }`}
            >
              {rooms.filter((r) => r.moderation_status === 'pending' || r.status === 'Chờ duyệt').length}
            </span>
          </button>

          {/* Item 2: Tòa nhà */}
          <button
            onClick={() => setMainSection('buildings')}
            className={`relative flex flex-col items-center justify-center p-4 rounded-2xl transition-all duration-200 overflow-hidden ${
              mainSection === 'buildings' 
              ? 'bg-[#006d37] text-white shadow-lg shadow-[#006d37]/30 scale-[1.02] border-none' 
              : 'bg-white text-gray-600 border border-gray-200 hover:border-[#006d37]/30 hover:bg-emerald-50/50'
            }`}
          >
            <Building2 className={`w-6 h-6 mb-2 ${mainSection === 'buildings' ? 'text-white' : 'text-gray-400'}`} />
            <span className="font-bold text-sm">Tòa Nhà</span>
            <span
              className={`absolute top-2 right-2 px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                mainSection === 'buildings' ? 'bg-white/20 text-white' : 'bg-emerald-100 text-[#006d37]'
              }`}
            >
              {buildings.filter((b) => b.moderation_status === 'pending').length}
            </span>
          </button>

          {/* Item 3: Chợ đồ cũ */}
          <button
            onClick={() => setMainSection('marketplace')}
            className={`relative flex flex-col items-center justify-center p-4 rounded-2xl transition-all duration-200 overflow-hidden ${
              mainSection === 'marketplace' 
              ? 'bg-[#006d37] text-white shadow-lg shadow-[#006d37]/30 scale-[1.02] border-none' 
              : 'bg-white text-gray-600 border border-gray-200 hover:border-[#006d37]/30 hover:bg-emerald-50/50'
            }`}
          >
            <ShoppingBag className={`w-6 h-6 mb-2 ${mainSection === 'marketplace' ? 'text-white' : 'text-gray-400'}`} />
            <span className="font-bold text-sm">Chợ Đồ Cũ</span>
            <span
              className={`absolute top-2 right-2 px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                mainSection === 'marketplace' 
                ? 'bg-white/20 text-white' 
                : pendingMarketplaceCount > 0
                ? 'bg-amber-100 text-amber-900 animate-pulse'
                : 'bg-gray-100 text-gray-600'
              }`}
            >
              {pendingMarketplaceCount}
            </span>
          </button>

          <button onClick={() => setMainSection('roommates')} className={`relative flex flex-col items-center justify-center p-4 rounded-2xl transition-all duration-200 overflow-hidden ${mainSection === 'roommates' ? 'bg-[#006d37] text-white shadow-lg scale-[1.02] border-none' : 'bg-white text-gray-600 border border-gray-200 hover:bg-emerald-50/50'}`}>
            <Home className={`w-6 h-6 mb-2 ${mainSection === 'roommates' ? 'text-white' : 'text-gray-400'}`} />
            <span className="font-bold text-sm">Tìm Bạn Cùng Phòng</span>
          </button>

          {/* Item 4: Hồ sơ chủ trọ */}
          <button
            onClick={() => setMainSection('owner_upgrades')}
            className={`relative flex flex-col items-center justify-center p-4 rounded-2xl transition-all duration-200 overflow-hidden ${
              mainSection === 'owner_upgrades' 
              ? 'bg-[#006d37] text-white shadow-lg shadow-[#006d37]/30 scale-[1.02] border-none' 
              : 'bg-white text-gray-600 border border-gray-200 hover:border-[#006d37]/30 hover:bg-emerald-50/50'
            }`}
          >
            <FileCheck className={`w-6 h-6 mb-2 ${mainSection === 'owner_upgrades' ? 'text-white' : 'text-gray-400'}`} />
            <span className="font-bold text-sm">Hồ Sơ Chủ Trọ</span>
            <span
              className={`absolute top-2 right-2 px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                mainSection === 'owner_upgrades' ? 'bg-white/20 text-white' : 'bg-amber-100 text-amber-800'
              }`}
            >
              {ownerApps.filter((a) => a.status === 'pending').length}
            </span>
          </button>

          {/* Item 5: Báo cáo vi phạm */}
          <button
            onClick={() => setMainSection('reports')}
            className={`relative flex flex-col items-center justify-center p-4 rounded-2xl transition-all duration-200 overflow-hidden ${
              mainSection === 'reports' 
              ? 'bg-[#006d37] text-white shadow-lg shadow-[#006d37]/30 scale-[1.02] border-none' 
              : 'bg-white text-gray-600 border border-gray-200 hover:border-[#006d37]/30 hover:bg-emerald-50/50'
            }`}
          >
            <Flag className={`w-6 h-6 mb-2 ${mainSection === 'reports' ? 'text-white' : 'text-gray-400'}`} />
            <span className="font-bold text-sm">Báo Cáo Vi Phạm</span>
            <span
              className={`absolute top-2 right-2 px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                mainSection === 'reports' ? 'bg-white/20 text-white' : 'bg-rose-100 text-rose-800'
              }`}
            >
              {reports.filter((r) => r.status === 'pending').length}
            </span>
          </button>
        </div>

        {/* SECTION 1: DUYỆT PHÒNG TRỌ KÈM CHECKLIST */}
        {mainSection === 'rooms' && (
          <div className="space-y-4">
            <div className="inline-flex items-center p-1 bg-gray-100/80 rounded-xl overflow-x-auto border border-gray-200 shadow-inner max-w-full">
              {[
                {
                  id: 'pending',
                  label: 'Chờ duyệt',
                  count: rooms.filter((r) => r.moderation_status === 'pending' || r.status === 'Chờ duyệt').length,
                },
                {
                  id: 'approved',
                  label: 'Đang công khai',
                  count: rooms.filter(isPublicRoom).length,
                },
                {
                  id: 'rejected',
                  label: 'Bị từ chối / Hạ tin',
                  count: rooms.filter((r) => r.moderation_status === 'rejected' || r.status === 'Bị từ chối').length,
                },
                { id: 'all', label: 'Tất cả', count: rooms.length },
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveRoomTab(tab.id as any)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg transition-all whitespace-nowrap ${
                    activeRoomTab === tab.id
                      ? 'bg-white text-[#006d37] shadow-sm ring-1 ring-black/5'
                      : 'text-gray-500 hover:text-gray-900 hover:bg-gray-200/50'
                  }`}
                >
                  {tab.label}
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] ${
                      activeRoomTab === tab.id ? 'bg-emerald-100 text-[#006d37]' : 'bg-gray-200 text-gray-500'
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              ))}
            </div>

            {filteredRooms.length === 0 ? (
              <div className="p-12 text-center bg-white rounded-3xl border border-gray-200 text-gray-400 text-xs">
                Không có phòng trọ nào trong danh mục này.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredRooms.map((room) => {
                  const isPending = room.moderation_status === 'pending' || room.status === 'Chờ duyệt';
                  return (
                    <div
                      key={room.id}
                      className="bg-white rounded-3xl border border-gray-200/80 shadow-xs p-5 flex flex-col justify-between space-y-4 hover:shadow-md transition-all"
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              isPending
                                ? 'bg-amber-100 text-amber-800'
                                : room.status === 'Bị từ chối' || room.moderation_status === 'rejected'
                                ? 'bg-rose-100 text-rose-800'
                                : 'bg-emerald-100 text-emerald-800'
                            }`}
                          >
                            {isPending
                              ? 'Chờ duyệt'
                              : room.status === 'Bị từ chối' || room.moderation_status === 'rejected'
                              ? 'Bị từ chối'
                              : 'Đã duyệt'}
                          </span>
                          <span className="text-[10px] text-gray-400">
                            {new Date(room.created_at).toLocaleDateString('vi-VN')}
                          </span>
                        </div>

                        <h3 className="font-extrabold text-sm text-gray-900 line-clamp-1">{room.name}</h3>
                        <p className="text-xs text-gray-500 line-clamp-1 flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                          {room.buildings?.name || 'Tòa nhà'} • {room.buildings?.district || 'Hà Nội'}
                        </p>

                        <div className="text-base font-black text-[#006d37]">
                          {room.price ? `${(room.price / 1000000).toFixed(1)} tr/tháng` : 'Thỏa thuận'}
                        </div>

                        <div className="text-xs text-gray-500 bg-gray-50 p-2.5 rounded-xl space-y-1">
                          <div>
                            Chủ trọ: <strong>{room.profiles?.full_name || 'Đối tác'}</strong>
                          </div>
                          <div>SĐT: {room.profiles?.phone || 'Chưa có'}</div>
                        </div>

                        {room.rejection_reason && (
                          <div className="text-[11px] text-rose-700 bg-rose-50 border border-rose-100 p-2.5 rounded-xl">
                            <strong>Lý do từ chối:</strong> {room.rejection_reason}
                          </div>
                        )}
                      </div>

                      {/* Nút hành động */}
                      <div className="pt-2 border-t border-gray-100 flex items-center gap-2">
                        {isPending ? (
                          <Button
                            variant="primary"
                            size="sm"
                            className="w-full text-xs py-2"
                            onClick={() => {
                              setInspectingRoom(room);
                              setCheckedItems([]);
                            }}
                          >
                            <ShieldCheck className="w-3.5 h-3.5 mr-1" />
                            Kiểm duyệt theo Checklist
                          </Button>
                        ) : (
                          <div className="flex gap-2 w-full">
                            <Button
                              variant="outline"
                              size="sm"
                              className="flex-1 text-xs text-rose-600 border-rose-200"
                              onClick={() => handleOpenHideRoomModal(room)}
                            >
                              Hạ tin
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              className="flex-1 text-xs"
                              onClick={() => {
                                setInspectingRoom(room);
                                setCheckedItems(MODERATION_CHECKLIST.map((c) => c.id));
                              }}
                            >
                              Xem lại
                            </Button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* SECTION 1b: DUYỆT TÒA NHÀ */}
        {mainSection === 'buildings' && (
          <div className="space-y-4">
            <div className="inline-flex items-center p-1 bg-gray-100/80 rounded-xl overflow-x-auto border border-gray-200 shadow-inner max-w-full">
              {[
                { id: 'pending', label: 'Chờ duyệt', count: buildings.filter((b) => b.moderation_status === 'pending').length },
                { id: 'approved', label: 'Đã duyệt', count: buildings.filter((b) => (b.moderation_status || 'approved') === 'approved').length },
                { id: 'rejected', label: 'Bị từ chối', count: buildings.filter((b) => b.moderation_status === 'rejected').length },
                { id: 'all', label: 'Tất cả', count: buildings.length },
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveBuildingTab(tab.id as any)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg transition-all whitespace-nowrap ${
                    activeBuildingTab === tab.id
                      ? 'bg-white text-[#006d37] shadow-sm ring-1 ring-black/5'
                      : 'text-gray-500 hover:text-gray-900 hover:bg-gray-200/50'
                  }`}
                >
                  {tab.label}
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] ${
                      activeBuildingTab === tab.id ? 'bg-emerald-100 text-[#006d37]' : 'bg-gray-200 text-gray-500'
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              ))}
            </div>

            {filteredBuildings.length === 0 ? (
              <div className="p-12 text-center bg-white rounded-3xl border border-gray-200 text-gray-400 text-xs">
                Không có tòa nhà nào trong danh mục này.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredBuildings.map((building) => {
                  const isPending = building.moderation_status === 'pending';
                  return (
                    <div
                      key={building.id}
                      className="bg-white rounded-3xl border border-gray-200/80 shadow-xs p-5 flex flex-col justify-between space-y-4 hover:shadow-md transition-all"
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              isPending
                                ? 'bg-amber-100 text-amber-800'
                                : building.moderation_status === 'rejected'
                                ? 'bg-rose-100 text-rose-800'
                                : 'bg-emerald-100 text-emerald-800'
                            }`}
                          >
                            {isPending
                              ? 'Chờ duyệt'
                              : building.moderation_status === 'rejected'
                              ? 'Bị từ chối'
                              : 'Đã duyệt'}
                          </span>
                          <span className="text-[10px] text-gray-400">
                            {new Date(building.created_at).toLocaleDateString('vi-VN')}
                          </span>
                        </div>

                        <h3 className="font-extrabold text-sm text-gray-900 line-clamp-1">{building.name}</h3>
                        <p className="text-xs text-gray-500 line-clamp-2 flex items-start gap-1">
                          <MapPin className="w-3.5 h-3.5 text-gray-400 shrink-0 mt-0.5" />
                          {building.address}, {building.district}, {building.city || 'Hà Nội'}
                        </p>

                        <div className="text-xs text-gray-500 bg-gray-50 p-2.5 rounded-xl space-y-1 mt-2">
                          <div>
                            Chủ trọ: <strong>{building.profiles?.full_name || 'Đối tác'}</strong>
                          </div>
                          <div>SĐT: {building.profiles?.phone || 'Chưa có'}</div>
                        </div>

                        {building.rejection_reason && (
                          <div className="text-[11px] text-rose-700 bg-rose-50 border border-rose-100 p-2.5 rounded-xl mt-2">
                            <strong>Lý do từ chối:</strong> {building.rejection_reason}
                          </div>
                        )}
                      </div>

                      <div className="pt-2 border-t border-gray-100 flex items-center gap-2">
                        {isPending ? (
                          <div className="flex gap-2 w-full">
                            <Button
                              variant="outline"
                              size="sm"
                              className="flex-1 text-xs text-rose-600 border-rose-200"
                              onClick={() => handleOpenRejectBuildingModal(building)}
                            >
                              Từ chối
                            </Button>
                            <Button
                              variant="primary"
                              size="sm"
                              className="flex-1 text-xs"
                              onClick={() => handleApproveBuilding(building.id)}
                            >
                              Duyệt
                            </Button>
                          </div>
                        ) : (
                          <Button
                            variant="outline"
                            size="sm"
                            className="w-full text-xs"
                            disabled
                          >
                            Đã xử lý
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* SECTION: DUYỆT TIN ĐĂNG CHỢ ĐỒ CŨ SINH VIÊN */}
        {mainSection === 'marketplace' && (
          <div className="space-y-4">
            <div className="inline-flex items-center p-1 bg-gray-100/80 rounded-xl overflow-x-auto border border-gray-200 shadow-inner max-w-full">
              {[
                {
                  id: 'pending',
                  label: 'Chờ duyệt',
                  count: allMergedMarketplaceItems.filter(
                    (i) =>
                      i.moderationStatus === 'pending' ||
                      i.status === 'Chờ duyệt' ||
                      i.moderation_status === 'pending'
                  ).length,
                },
                {
                  id: 'approved',
                  label: 'Đang công khai',
                  count: allMergedMarketplaceItems.filter(
                    (i) =>
                      (i.moderationStatus === 'approved' ||
                        i.status === 'Còn hàng' ||
                        i.status === 'Đã bán') &&
                      i.status !== 'Chờ duyệt' &&
                      i.status !== 'Bị từ chối' &&
                      i.moderation_status !== 'pending' &&
                      i.moderation_status !== 'rejected'
                  ).length,
                },
                {
                  id: 'rejected',
                  label: 'Bị từ chối / Đã ẩn',
                  count: allMergedMarketplaceItems.filter(
                    (i) =>
                      i.moderationStatus === 'rejected' ||
                      i.status === 'Bị từ chối' ||
                      i.moderation_status === 'rejected'
                  ).length,
                },
                { id: 'all', label: 'Tất cả', count: allMergedMarketplaceItems.length },
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveMarketplaceTab(tab.id as any)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg transition-all whitespace-nowrap ${
                    activeMarketplaceTab === tab.id
                      ? 'bg-white text-[#006d37] shadow-sm ring-1 ring-black/5'
                      : 'text-gray-500 hover:text-gray-900 hover:bg-gray-200/50'
                  }`}
                >
                  {tab.label}
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] ${
                      activeMarketplaceTab === tab.id ? 'bg-emerald-100 text-[#006d37]' : 'bg-gray-200 text-gray-500'
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              ))}
            </div>

            {filteredMarketplaceItems.length === 0 ? (
              <div className="p-12 text-center bg-white rounded-3xl border border-gray-200 text-gray-400 text-xs">
                Không có món đồ thanh lý nào trong danh mục này.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredMarketplaceItems.map((item) => {
                  const isPending =
                    item.moderationStatus === 'pending' ||
                    item.status === 'Chờ duyệt' ||
                    item.moderation_status === 'pending';
                  const isRejected =
                    item.moderationStatus === 'rejected' ||
                    item.status === 'Bị từ chối' ||
                    item.moderation_status === 'rejected';
                  const images =
                    Array.isArray(item.images) && item.images.length > 0
                      ? item.images
                      : Array.isArray(item.image_urls) && item.image_urls.length > 0
                      ? item.image_urls
                      : ['/images/marketplace-banner.webp'];

                  return (
                    <div
                      key={item.id}
                      className="bg-white rounded-3xl border border-gray-200/80 shadow-xs p-4 flex flex-col justify-between space-y-3.5 hover:shadow-md transition-all"
                    >
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold flex items-center gap-1 ${
                              isPending
                                ? 'bg-amber-100 text-amber-800'
                                : isRejected
                                ? 'bg-rose-100 text-rose-800'
                                : 'bg-emerald-100 text-emerald-800'
                            }`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                isPending
                                  ? 'bg-amber-500 animate-pulse'
                                  : isRejected
                                  ? 'bg-rose-500'
                                  : 'bg-emerald-500'
                              }`}
                            />
                            {isPending
                              ? 'Chờ duyệt'
                              : isRejected
                              ? 'Bị từ chối'
                              : 'Đã duyệt công khai'}
                          </span>
                          <span className="text-[10px] text-gray-400">
                            {new Date(
                              item.createdAt || item.created_at || Date.now()
                            ).toLocaleDateString('vi-VN')}
                          </span>
                        </div>

                        {/* Ảnh sản phẩm */}
                        <div className="relative aspect-video w-full rounded-2xl overflow-hidden bg-gray-100 border border-gray-100">
                          <img
                            src={images[0]}
                            alt={item.name || item.title}
                            className="w-full h-full object-cover cursor-pointer hover:scale-105 transition-transform"
                            onClick={() => setZoomedImage(images[0])}
                          />
                          <div className="absolute top-2 left-2 bg-slate-900/80 backdrop-blur-xs text-white text-[10px] font-bold px-2 py-0.5 rounded-lg">
                            {item.pricingType === 'Miễn phí' || item.price === 0
                              ? 'Tặng 0đ'
                              : `${Number(item.price).toLocaleString('vi-VN')}đ`}
                          </div>
                          <div className="absolute bottom-2 right-2 bg-white/90 text-gray-800 text-[10px] font-semibold px-2 py-0.5 rounded-md shadow-xs">
                            {(item.condition && CONDITION_LABELS[item.condition as MarketplaceConditionCode]) || item.condition || 'Còn tốt'}
                          </div>
                        </div>

                        <div>
                          <span className="text-[10px] font-bold uppercase text-gray-400 tracking-wider">
                            {item.category || 'Đồ thanh lý'}
                          </span>
                          <h3 className="font-extrabold text-sm text-gray-900 line-clamp-2 leading-snug mt-0.5">
                            {item.name || item.title}
                          </h3>
                        </div>

                        <p className="text-xs text-gray-600 line-clamp-2 bg-gray-50 p-2.5 rounded-xl">
                          {item.description || 'Chưa có mô tả chi tiết.'}
                        </p>

                        <div className="flex items-center justify-between text-xs text-gray-500 pt-1 border-t border-gray-100">
                          <div className="flex items-center gap-1.5 truncate">
                            <span className="font-semibold text-gray-800 truncate">
                              {item.userName || item.seller?.full_name || 'Người bán'}
                            </span>
                            {item.userPhone && (
                              <span className="text-[11px] text-gray-400">
                                ({item.userPhone})
                              </span>
                            )}
                          </div>
                          <span className="text-[11px] text-gray-400 shrink-0">
                            {item.district || 'Hà Nội'}
                          </span>
                        </div>

                        {/* Banner hiển thị lý do nếu bị từ chối */}
                        {isRejected && (item.rejectionReason || item.rejection_reason) && (
                          <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 space-y-1">
                            <span className="font-bold flex items-center gap-1 text-[11px] text-rose-900">
                              <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
                              Lý do từ chối:
                            </span>
                            <p className="text-[11px] leading-relaxed text-rose-700">
                              {item.rejectionReason || item.rejection_reason}
                            </p>
                          </div>
                        )}
                      </div>

                      {/* Các nút hành động */}
                      <div className="pt-2 border-t border-gray-100 flex gap-2">
                        {isPending ? (
                          <>
                            <Button
                              variant="outline"
                              size="sm"
                              className="flex-1 text-xs text-rose-600 border-rose-200 hover:bg-rose-50 cursor-pointer"
                              onClick={() => handleOpenRejectMarketplaceModal(item)}
                            >
                              <X className="w-3.5 h-3.5 mr-1" />
                              Từ chối
                            </Button>
                            <Button
                              variant="primary"
                              size="sm"
                              className="flex-1 text-xs cursor-pointer"
                              onClick={() => handleApproveMarketplace(item)}
                            >
                              <Check className="w-3.5 h-3.5 mr-1" />
                              Duyệt tin
                            </Button>
                          </>
                        ) : isRejected ? (
                          <Button
                            variant="outline"
                            size="sm"
                            className="w-full text-xs text-emerald-700 border-emerald-300 hover:bg-emerald-50 cursor-pointer"
                            onClick={() => handleApproveMarketplace(item)}
                          >
                            <Check className="w-3.5 h-3.5 mr-1" />
                            Duyệt lại tin này
                          </Button>
                        ) : (
                          <div className="flex gap-2 w-full">
                            <Button
                              variant="outline"
                              size="sm"
                              className="flex-1 text-xs text-rose-600 border-rose-200 hover:bg-rose-50 cursor-pointer"
                              onClick={() => handleOpenRejectMarketplaceModal(item)}
                            >
                              Hạ tin
                            </Button>
                            <a
                              href={`/cho-do-cu/${item.id}`}
                              target="_blank"
                              rel="noreferrer"
                              className="flex-1 inline-flex items-center justify-center gap-1 text-xs font-bold text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-xl px-3 py-1.5 transition"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                              Xem tin
                            </a>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* SECTION 2: HỒ SƠ CHỦ TRỌ */}
        {mainSection === 'roommates' && (
          <div className="space-y-3">
            {roommatePosts.filter((r:any)=>r.status==='pending').length===0 && <div className="bg-white rounded-2xl border p-6 text-center text-sm text-gray-500">Không có tin tìm bạn nào chờ duyệt.</div>}
            {roommatePosts.filter((r:any)=>r.status==='pending').map((r:any)=>(
              <div key={r.id} className="bg-white rounded-2xl border p-4 flex items-center justify-between gap-4">
                <div><div className="font-bold">{r.nickname || 'Người đăng'} - {r.district || ''}</div><div className="text-xs text-gray-500">{r.school || ''} - {Number(r.budget_per_person||0).toLocaleString('vi-VN')}đ/tháng</div><div className="text-sm mt-1">{r.self_intro || ''}</div></div>
                <div className="flex gap-2 shrink-0">
                  <Button variant="primary" size="sm" onClick={async()=>{await supabase.from('roommate_posts').update({status:'active'}).eq('id',r.id); showToast('Đã duyệt tin tìm bạn','Tin đã hiện công khai.','success'); fetchData();}}>Duyệt</Button>
                  <Button variant="outline" size="sm" onClick={async()=>{await supabase.from('roommate_posts').update({status:'rejected'}).eq('id',r.id); showToast('Đã từ chối tin tìm bạn','','warning'); fetchData();}}>Từ chối</Button>
                </div>
              </div>
            ))}
          </div>
        )}

        {mainSection === 'owner_upgrades' && (
          <div className="space-y-4">
            {ownerApps.length === 0 ? (
              <div className="p-12 text-center bg-white rounded-3xl border border-gray-200 text-gray-400 text-xs">
                Chưa có đơn đăng ký đối tác chủ trọ nào cần xử lý.
              </div>
            ) : (
              <div className="space-y-3">
                {ownerApps.map((app) => (
                  <div
                    key={app.id}
                    className="p-5 rounded-3xl bg-white border border-gray-200 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-2">
                        <h3 className="font-black text-sm text-gray-950">
                          {app.profiles?.full_name || 'Người dùng'}
                        </h3>
                        <span className="text-xs text-gray-500 font-bold">({app.profiles?.phone})</span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            app.status === 'approved'
                              ? 'bg-emerald-100 text-emerald-800'
                              : app.status === 'pending'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-rose-100 text-rose-800'
                          }`}
                        >
                          {app.status === 'approved'
                            ? 'Đã duyệt'
                            : app.status === 'pending'
                            ? 'Chờ thẩm định'
                            : 'Từ chối'}
                        </span>
                      </div>
                      <p className="text-xs text-gray-600">
                        🏢 Tòa nhà: <strong className="text-gray-900">{app.building_name}</strong> • 📍{' '}
                        {app.address}, {app.district}
                      </p>
                      <p className="text-xs text-gray-500">
                        Số CCCD: <strong className="font-mono text-gray-900">{app.cccd_number}</strong> • Ngày nộp:{' '}
                        {new Date(app.created_at).toLocaleDateString('vi-VN')}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 w-full md:w-auto justify-end">
                      {app.status === 'pending' && (
                        <>
                          <Button
                            variant="primary"
                            size="sm"
                            className="text-xs py-2"
                            onClick={() => handleApproveOwner(app.id, app.user_id)}
                          >
                            <Check className="w-3.5 h-3.5 mr-1" />
                            Cấp quyền Chủ trọ
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            className="text-xs py-2 text-amber-700 border-amber-300 hover:bg-amber-50"
                            onClick={() => handleOpenRequestInfoOwnerModal(app)}
                          >
                            <AlertTriangle className="w-3.5 h-3.5 mr-1 text-amber-600" />
                            Yêu cầu bổ sung
                          </Button>
                          <Button
                            variant="destructive"
                            size="sm"
                            className="text-xs py-2"
                            onClick={() => handleOpenRejectOwnerModal(app)}
                          >
                            <X className="w-3.5 h-3.5 mr-1" />
                            Từ chối
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* SECTION 3: BÁO CÁO VI PHẠM */}
        {mainSection === 'reports' && (
          <div className="space-y-4">
            {reports.length === 0 ? (
              <div className="p-12 text-center bg-white rounded-3xl border border-gray-200 text-gray-400 text-xs">
                Hiện không có báo cáo vi phạm nào từ người dùng.
              </div>
            ) : (
              <div className="space-y-3">
                {reports.map((rep) => (
                  <div
                    key={rep.id}
                    className="p-5 rounded-3xl bg-white border border-rose-200/70 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4"
                  >
                    <div className="space-y-1.5 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="px-2.5 py-0.5 bg-rose-100 text-rose-800 text-[10px] font-black rounded-full flex items-center gap-1">
                          <ShieldAlert className="w-3 h-3 text-rose-600" /> Báo cáo vi phạm
                        </span>
                        <h3 className="font-bold text-sm text-gray-950">Lý do: {rep.reason}</h3>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            rep.status === 'resolved'
                              ? 'bg-emerald-100 text-emerald-800'
                              : rep.status === 'dismissed'
                              ? 'bg-gray-100 text-gray-600'
                              : 'bg-rose-100 text-rose-800'
                          }`}
                        >
                          {rep.status === 'resolved'
                            ? 'Đã xử lý'
                            : rep.status === 'dismissed'
                            ? 'Đã đóng'
                            : 'Đang chờ'}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-gray-600">
                        <span>Đối tượng: <strong className="uppercase">{rep.target_type}</strong> (Mã: {rep.target_id})</span>
                        {rep.target_type === 'room' && (
                          <a
                            href={`/phong/${rep.target_id}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-[#006d37] font-bold hover:underline"
                          >
                            <ExternalLink className="w-3.5 h-3.5" /> Xem phòng
                          </a>
                        )}
                        {rep.target_type === 'roommate' && (
                          <a
                            href={`/roommate/${rep.target_id}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-[#006d37] font-bold hover:underline"
                          >
                            <ExternalLink className="w-3.5 h-3.5" /> Xem bài tìm bạn
                          </a>
                        )}
                        {rep.target_type === 'marketplace' && (
                          <a
                            href={`/cho-do-cu/${rep.target_id}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-[#006d37] font-bold hover:underline"
                          >
                            <ExternalLink className="w-3.5 h-3.5" /> Xem món đồ
                          </a>
                        )}
                      </div>
                      <p className="text-xs text-gray-800 bg-rose-50/50 p-2.5 rounded-xl border border-rose-100">
                        {rep.description || 'Không có mô tả chi tiết'}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      {rep.status === 'pending' && (
                        <>
                          <Button
                            variant="outline"
                            size="sm"
                            className="text-xs"
                            onClick={async () => {
                              await resolveReportApi(rep.id, 'dismiss', 'Bỏ qua báo cáo', currentUser);
                              showToast('Đã đóng báo cáo!', 'info');
                              fetchData();
                            }}
                          >
                            Bỏ qua
                          </Button>
                          <Button
                            variant="destructive"
                            size="sm"
                            className="text-xs"
                            onClick={() => {
                              setConfirmModal({
                                isOpen: true,
                                type: 'custom',
                                title: 'Xử lý báo cáo vi phạm & Hạ tin',
                                description: 'Hệ thống sẽ ẩn nội dung bị phản ánh và gửi thông báo nhắc nhở.',
                                entityName: rep.reason,
                                onConfirm: async (reason: string) => {
                                  await resolveReportApi(rep.id, 'hide_listing', reason, currentUser);
                                  setConfirmModal((prev) => ({ ...prev, isOpen: false }));
                                  showToast('Đã xử lý và hạ tin vi phạm!', 'success');
                                  fetchData();
                                },
                              });
                            }}
                          >
                            Hạ tin & Xử lý
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* MODAL KIỂM DUYỆT PHÒNG CHI TIẾT KÈM CHECKLIST BẮT BUỘC */}
        {inspectingRoom && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-fadeIn">
            <div className="bg-white rounded-3xl p-6 max-w-2xl w-full shadow-2xl border border-gray-100 animate-scaleUp space-y-5 max-h-[90vh] overflow-y-auto">
              <div className="flex items-start justify-between border-b border-gray-100 pb-3">
                <div>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-[#006d37]">
                    Quy chuẩn kiểm duyệt an toàn
                  </span>
                  <h3 className="font-extrabold text-base text-gray-900 mt-1">{inspectingRoom.name}</h3>
                  <p className="text-xs text-gray-500">
                    {inspectingRoom.buildings?.name} • {inspectingRoom.buildings?.address},{' '}
                    {inspectingRoom.buildings?.district}
                  </p>
                </div>
                <button
                  onClick={() => setInspectingRoom(null)}
                  className="p-1.5 text-gray-400 hover:text-gray-600 rounded-lg hover:bg-gray-100"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Thông số phòng */}
              <div className="grid grid-cols-3 gap-3 bg-gray-50 p-3.5 rounded-2xl text-xs">
                <div>
                  <span className="text-gray-400 block text-[10px]">Giá cho thuê:</span>
                  <span className="font-bold text-[#006d37]">
                    {inspectingRoom.price ? `${(inspectingRoom.price / 1000000).toFixed(1)} tr/th` : 'Thỏa thuận'}
                  </span>
                </div>
                <div>
                  <span className="text-gray-400 block text-[10px]">Diện tích:</span>
                  <span className="font-bold text-gray-800">{inspectingRoom.area || 20} m²</span>
                </div>
                <div>
                  <span className="text-gray-400 block text-[10px]">Chủ trọ:</span>
                  <span className="font-bold text-gray-800">{inspectingRoom.profiles?.full_name || 'Đối tác'}</span>
                </div>
              </div>

              {/* Mô tả */}
              <div className="space-y-1">
                <h4 className="text-xs font-bold text-gray-700">Mô tả phòng:</h4>
                <p className="text-xs text-gray-600 bg-gray-50 p-3 rounded-xl leading-relaxed">
                  {inspectingRoom.description || 'Chủ trọ chưa nhập mô tả chi tiết.'}
                </p>
              </div>

              {/* CHECKLIST KIỂM DUYỆT BẮT BUỘC */}
              <div className="space-y-2 pt-2 border-t border-gray-100">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-gray-900 flex items-center gap-1.5">
                    <CheckSquare className="w-4 h-4 text-[#006d37]" />
                    Checklist Kiểm Duyệt Bắt Buộc (Tick đủ 5/5 để duyệt):
                  </h4>
                  <span className="text-xs font-bold text-[#006d37]">
                    {checkedItems.length}/{MODERATION_CHECKLIST.length}
                  </span>
                </div>

                <div className="space-y-1.5">
                  {MODERATION_CHECKLIST.map((item) => {
                    const isChecked = checkedItems.includes(item.id);
                    return (
                      <div
                        key={item.id}
                        onClick={() => handleToggleCheck(item.id)}
                        className={`flex items-center gap-2.5 p-2.5 rounded-xl border text-xs cursor-pointer transition-all ${
                          isChecked
                            ? 'bg-emerald-50/50 border-[#006d37] text-gray-900 font-semibold'
                            : 'bg-white border-gray-200 text-gray-600 hover:border-gray-300'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => {}}
                          className="rounded text-[#006d37] focus:ring-[#006d37]"
                        />
                        <span>{item.label}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Nút hành động */}
              <div className="flex gap-2.5 pt-3 border-t border-gray-100">
                <Button
                  variant="outline"
                  size="sm"
                  className="flex-1 py-2 text-rose-600 border-rose-200 hover:bg-rose-50"
                  onClick={() => handleOpenRejectRoomModal(inspectingRoom)}
                >
                  <X className="w-4 h-4 mr-1" />
                  Từ chối tin này
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  className="flex-1 py-2"
                  disabled={!canApprove || !isChecklistComplete}
                  onClick={() => handleApproveRoom(inspectingRoom.id)}
                >
                  <Check className="w-4 h-4 mr-1" />
                  {!canApprove ? 'Không chờ duyệt' : isChecklistComplete ? 'Phê duyệt & Xuất bản' : 'Cần hoàn thành Checklist'}
                </Button>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Modal xác nhận thao tác nguy hiểm */}
      <AdminConfirmModal
        isOpen={confirmModal.isOpen}
        onClose={() => setConfirmModal((prev) => ({ ...prev, isOpen: false }))}
        onConfirm={confirmModal.onConfirm}
        title={confirmModal.title}
        description={confirmModal.description}
        type={confirmModal.type}
        variant={confirmModal.variant}
        confirmText={confirmModal.confirmText}
        entityName={confirmModal.entityName}
      />
    </div>
  );
};
