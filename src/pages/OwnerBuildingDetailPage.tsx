import {useOwnerData,write} from '../demo/ownerData';
import React, { useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { useAppStore } from '../store/useAppStore';
import { DashboardSidebar } from '../components/layout/DashboardSidebar';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { formatPrice } from '../components/ui/Cards';
import { BatchCreateRoomsModal } from '../components/k23/rooms/BatchCreateRoomsModal';
import { RoomMatrixGrid } from '../components/k23/rooms/RoomMatrixGrid';
import { BuildingServicesConfig } from '../components/k23/tariffs/BuildingServicesConfig';
import {
  Building2,
  MapPin,
  CheckCircle2,
  PlusCircle,
  ArrowLeft,
  ShieldCheck,
  ExternalLink,
  Rocket,
  Layers,
  LayoutGrid,
  List,
  Sparkles,
  Sliders,
  Receipt,
} from 'lucide-react';

export const OwnerBuildingDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { portfolio, buildings, rooms, updateRoomStatus, showToast, currentUser } = useOwnerData();

  const [activeTab, setActiveTab] = useState<'rooms' | 'services'>('rooms');
  const [isBatchModalOpen, setIsBatchModalOpen] = useState<boolean>(false);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  const building = buildings.find((b) => b.id === id) || buildings[0];
  const buildingRooms = rooms.filter((r) => r.buildingId === building?.id);

  const totalCount = buildingRooms.length || building?.totalRooms || 1;
  const occupiedCount = buildingRooms.filter((r) => r.status === 'Đã cho thuê').length;
  const vacantCount = buildingRooms.filter((r) => r.status === 'Còn trống').length;
  const pendingCount = buildingRooms.filter((r) => r.status === 'Chờ duyệt').length;
  const occupancyPct = totalCount > 0 ? Math.round((occupiedCount / totalCount) * 100) : 0;

  const ownerInfo = {
    id: currentUser?.id || 'user_owner_1',
    name: currentUser?.name || 'Chủ trọ',
    phone: currentUser?.phone || '0988 888 888',
    avatar: currentUser?.avatarUrl,
  };

  const handleBatchSuccess = (newRooms: any[]) => {
    if(portfolio) write(d=>{d.rooms.push(...newRooms)});
    else useAppStore.setState((state) => ({
      rooms: [...newRooms, ...state.rooms],
    }));
    showToast('Khởi tạo thành công! 🎉', `Đã tạo ${newRooms.length} phòng vào tòa nhà!`, 'success');
  };

  if (!building) {
    return (
      <div className="flex bg-gray-50 min-h-[calc(100vh-4rem)]">
        <DashboardSidebar role="owner" />
        <main className="flex-1 p-8 text-center space-y-4">
          <h2 className="text-xl font-bold">Không tìm thấy tòa nhà</h2>
          <Link to="/chu-tro/toa-nha" className="text-[#006d37] font-semibold">← Về danh sách tòa nhà</Link>
        </main>
      </div>
    );
  }

  const handleUpdateStatus = (roomId: string, newStatus: any) => {
    updateRoomStatus(roomId, newStatus);
    showToast('Cập nhật trạng thái thành công! ✅', `Phòng đã chuyển sang: ${newStatus}`, 'success');
  };

  return (
    <div className="flex bg-gray-50 min-h-[calc(100vh-4rem)]">
      <DashboardSidebar role="owner" />

      <main className="flex-1 p-4 sm:p-8 max-w-6xl space-y-6 overflow-y-auto">
        {/* Breadcrumb Back */}
        <div className="flex items-center justify-between">
          <Link
            to="/chu-tro/toa-nha"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-gray-500 hover:text-[#006d37] transition"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Quay lại Danh sách Tòa nhà</span>
          </Link>

          <Link
            to={`/toa-nha/${building.id}`}
            target="_blank"
            className="inline-flex items-center gap-1 text-xs font-bold text-[#006d37] hover:underline"
          >
            <span>Xem trang công khai</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </Link>
        </div>

        {/* Building Banner */}
        <div className="bg-white rounded-3xl p-6 border border-gray-200 shadow-xs space-y-5">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
            <div className="flex items-center gap-4">
              <img
                src={building.images[0] || '/images/hero-banner.webp'}
                alt={building.name}
                className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl object-cover ring-1 ring-gray-200 shrink-0"
              />
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-xl sm:text-2xl font-black text-gray-950">{building.name}</h1>
                  {building.verifiedBadge && (
                    <Badge variant="verified" size="sm">Đạt Chuẩn PCCC</Badge>
                  )}
                </div>
                <p className="text-xs text-gray-500 flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-gray-400" />
                  {building.address}, {building.district}, {building.city}
                </p>
                {/* 3 Status Chips */}
                <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
                  <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 font-bold flex items-center gap-1.5 border border-emerald-200">
                    <span className="w-2 h-2 rounded-full bg-emerald-500" />
                    Còn trống: {vacantCount} phòng
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-800 font-bold flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-slate-400" />
                    Đã thuê: {occupiedCount} phòng
                  </span>
                  {pendingCount > 0 && (
                    <span className="px-2.5 py-1 rounded-lg bg-amber-50 text-amber-800 font-bold flex items-center gap-1.5 border border-amber-200">
                      <span className="w-2 h-2 rounded-full bg-amber-500" />
                      Chờ duyệt: {pendingCount} phòng
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
              <button
                onClick={() => setIsBatchModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs shadow-md transition cursor-pointer"
              >
                <Sparkles className="w-4 h-4 fill-current text-slate-950" />
                <span>Khởi tạo phòng hàng loạt</span>
              </button>

              <Link to={`/chu-tro/phong/tao-moi/${building.id}`}>
                <Button variant="primary" size="md" leftIcon={<PlusCircle className="w-4 h-4" />}>
                  Đăng Phòng Lẻ
                </Button>
              </Link>
            </div>
          </div>

          {/* Occupancy Progress Bar (chuẩn phong cách Stitch) */}
          <div className="pt-2 border-t border-gray-100 space-y-1.5">
            <div className="flex justify-between items-center text-xs text-gray-500">
              <span className="font-semibold">Tỷ lệ lấp đầy tòa nhà ({occupiedCount}/{totalCount} phòng)</span>
              <span className="font-black text-[#006d37]">{occupancyPct}%</span>
            </div>
            <div className="w-full h-2 rounded-full bg-gray-100 overflow-hidden flex">
              <div className="h-full bg-blue-600 transition-all duration-500" style={{ width: `${(occupiedCount / totalCount) * 100}%` }} />
              <div className="h-full bg-amber-500 transition-all duration-500" style={{ width: `${(pendingCount / totalCount) * 100}%` }} />
              <div className="h-full bg-emerald-500 transition-all duration-500" style={{ width: `${(vacantCount / totalCount) * 100}%` }} />
            </div>
          </div>
        </div>

        {/* Tabs: Sơ đồ phòng vs Bảng giá dịch vụ của tòa */}
        <div className="flex items-center gap-2 border-b border-gray-200">
          <button
            type="button"
            onClick={() => setActiveTab('rooms')}
            className={`flex items-center gap-2 px-4 py-3 text-xs sm:text-sm font-extrabold border-b-2 transition-all cursor-pointer ${
              activeTab === 'rooms'
                ? 'border-[#006d37] text-[#006d37] bg-white rounded-t-2xl shadow-2xs'
                : 'border-transparent text-gray-500 hover:text-gray-900 hover:border-gray-300'
            }`}
          >
            <LayoutGrid className="w-4 h-4" />
            <span>Sơ Đồ & Danh Sách Phòng</span>
            <span
              className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                activeTab === 'rooms'
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-gray-200 text-gray-600'
              }`}
            >
              {buildingRooms.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('services')}
            className={`flex items-center gap-2 px-4 py-3 text-xs sm:text-sm font-extrabold border-b-2 transition-all cursor-pointer ${
              activeTab === 'services'
                ? 'border-[#006d37] text-[#006d37] bg-white rounded-t-2xl shadow-2xs'
                : 'border-transparent text-gray-500 hover:text-gray-900 hover:border-gray-300'
            }`}
          >
            <Sliders className="w-4 h-4 text-emerald-600" />
            <span>Bảng Giá Dịch Vụ & VietQR Tòa</span>
            <span className="px-1.5 py-0.5 text-[9px] font-black rounded-md bg-gradient-to-r from-amber-500 to-yellow-400 text-slate-950 uppercase tracking-wider shadow-2xs">
              K23
            </span>
          </button>
        </div>

        {/* Tab 1: Rooms in Building List */}
        {activeTab === 'rooms' && (
          <div className="bg-white rounded-3xl p-6 border border-gray-200 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-gray-100">
              <div>
                <h2 className="text-lg font-black text-gray-950">
                  Sơ Đồ & Danh Sách Phòng ({buildingRooms.length})
                </h2>
                <p className="text-xs text-gray-500">Quản lý trạng thái phòng và theo dõi lấp đầy của tòa nhà</p>
              </div>

              {/* Toggle Grid vs List */}
              <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl self-start sm:self-auto text-xs">
                <button
                  onClick={() => setViewMode('grid')}
                  className={`px-3 py-1.5 rounded-lg font-bold flex items-center gap-1.5 transition cursor-pointer ${
                    viewMode === 'grid'
                      ? 'bg-white text-emerald-800 shadow-xs'
                      : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                  <span>Sơ đồ tầng (Grid)</span>
                </button>
                <button
                  onClick={() => setViewMode('list')}
                  className={`px-3 py-1.5 rounded-lg font-bold flex items-center gap-1.5 transition cursor-pointer ${
                    viewMode === 'list'
                      ? 'bg-white text-emerald-800 shadow-xs'
                      : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  <List className="w-3.5 h-3.5" />
                  <span>Dạng danh sách</span>
                </button>
              </div>
            </div>

            {viewMode === 'grid' ? (
              <RoomMatrixGrid
                rooms={buildingRooms}
                onUpdateStatus={handleUpdateStatus}
                onOpenBatchModal={() => setIsBatchModalOpen(true)}
              />
            ) : buildingRooms.length === 0 ? (
              <div className="text-center py-10 space-y-3">
                <Building2 className="w-10 h-10 text-gray-300 mx-auto" />
                <p className="text-xs text-gray-500">Chưa có phòng nào được tạo trong tòa nhà này.</p>
                <Link to={`/chu-tro/phong/tao-moi/${building.id}`}>
                  <Button variant="primary" size="sm" leftIcon={<PlusCircle className="w-4 h-4" />}>
                    Đăng Phòng Đầu Tiên
                  </Button>
                </Link>
              </div>
            ) : (
              <div className="space-y-3">
                {buildingRooms.map((room) => (
                  <div
                    key={room.id}
                    className="p-4 rounded-2xl border border-gray-200 hover:border-[#00a854]/40 bg-white transition flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
                  >
                    <div className="flex items-center gap-4">
                      <img
                        src={room.images[0]}
                        alt={room.title}
                        className="w-16 h-16 rounded-xl object-cover shrink-0"
                      />
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-black text-sm text-gray-950">{room.roomNumber} - {room.title}</span>
                        </div>
                        <p className="text-xs text-gray-500">{room.area} m² • Tầng {room.floor || 1}</p>
                        <div className="text-xs font-black text-[#00a854]">
                          {formatPrice(room.price)}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto justify-end">
                      <select
                        value={room.status}
                        onChange={(e) => handleUpdateStatus(room.id, e.target.value as any)}
                        className="bg-gray-50 border border-gray-200 rounded-xl px-3 py-1.5 text-xs font-bold text-gray-800 focus:ring-2 focus:ring-[#00a854]"
                      >
                        <option value="Còn trống">Còn trống</option>
                        <option value="Đã cho thuê">Đã cho thuê</option>
                        <option value="Chờ duyệt">Chờ duyệt</option>
                      </select>

                      <Link to={`/chu-tro/nang-cap-tin/${room.id}`}>
                        <Button variant="outline" size="sm" leftIcon={<Rocket className="w-3.5 h-3.5 text-amber-600" />}>
                          Đẩy Tin
                        </Button>
                      </Link>

                      <Link to={`/chu-tro/phong/${room.id}`}>
                        <Button variant="outline" size="sm">
                          Chi tiết →
                        </Button>
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Tab 2: Building Services Config */}
        {activeTab === 'services' && (
          <BuildingServicesConfig
            initialBuildingId={building.id}
            hideBuildingSelector={true}
          />
        )}

        {/* Modal Khởi tạo phòng hàng loạt */}
        <BatchCreateRoomsModal
          isOpen={isBatchModalOpen}
          onClose={() => setIsBatchModalOpen(false)}
          building={building}
          owner={ownerInfo}
          onSuccess={handleBatchSuccess}
        />
      </main>
    </div>
  );
};
