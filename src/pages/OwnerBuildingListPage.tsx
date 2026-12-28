import { useOwnerData } from '../demo/ownerData';
import React, { useState, useEffect, useRef } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { DashboardSidebar } from '../components/layout/DashboardSidebar';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import { Input } from '../components/ui/Input';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { BuildingServicesConfig } from '../components/k23/tariffs/BuildingServicesConfig';
import {
  Building2,
  PlusCircle,
  MapPin,
  ChevronRight,
  MoreVertical,
  Edit,
  Trash2,
  Sliders,
  LocateFixed,
  Crown,
  CheckCircle2,
  DoorOpen,
} from 'lucide-react';
import { Building } from '../types';
import { MapPinPicker } from '../components/map/TroXinhMap';
import { geocodeAddressCached, resolveEntityCoordsSync } from '../lib/geocoding';
import { updateBuilding as apiUpdateBuilding } from '../lib/api/buildings';
import { useK23Subscription } from '../hooks/queries/useK23Subscription';

export const OwnerBuildingListPage: React.FC = () => {
  const { portfolio, buildings, currentUser, ownerApplications, addBuilding, updateBuilding, removeBuilding, showToast } =
    useOwnerData();
  const { currentPlan, buildingCount, maxBuildings, roomCount, maxRooms, isTrial } = useK23Subscription();

  const [searchParams, setSearchParams] = useSearchParams();
  const currentTab = searchParams.get('tab') === 'services' ? 'services' : 'buildings';
  const targetBuildingId = searchParams.get('buildingId') || undefined;

  const [activeMenuId, setActiveMenuId] = useState<string | null>(null);
  const [editingBuilding, setEditingBuilding] = useState<Building | null>(null);
  const [deletingBuildingId, setDeletingBuildingId] = useState<string | null>(null);

  // Form edit state
  const [editName, setEditName] = useState('');
  const [editAddress, setEditAddress] = useState('');
  const [editDistrict, setEditDistrict] = useState('');
  const [editTotalRooms, setEditTotalRooms] = useState(12);
  const [editDescription, setEditDescription] = useState('');
  const [editGeo, setEditGeo] = useState<{ lat: number; lng: number }>({ lat: 21.0338, lng: 105.7982 });
  const [isLocatingEditGeo, setIsLocatingEditGeo] = useState(false);

  // Close menu on click outside
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setActiveMenuId(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Sync / Populate first building from registration form if not already present
  useEffect(() => {
    if (!currentUser) return;
    const hasMyBuilding = buildings.some(
      (b) =>
        b.ownerId === currentUser.id ||
        (currentUser.id === 'user_owner_1' && b.ownerId === 'user_owner_1') ||
        (currentUser.firebaseUid && b.ownerId === currentUser.firebaseUid)
    );

    if (!hasMyBuilding) {
      const userApp = ownerApplications.find(
        (a) => a.userId === currentUser.id || a.userId === 'user_renter_1'
      );
      if (userApp && userApp.buildingName) {
        addBuilding({
          ownerId: currentUser.id,
          ownerName: userApp.fullName || userApp.userName || currentUser.name || 'Chủ Trọ',
          ownerPhone: userApp.userPhone || currentUser.phone || '0987654321',
          ownerAvatar: currentUser.avatarUrl || '/images/user-avatar.jpg',
          name: userApp.buildingName,
          address: userApp.address || 'Số 18 Ngõ 165 Cầu Giấy, P. Dịch Vọng',
          district: userApp.district || 'Quận Cầu Giấy',
          city: 'Hà Nội',
          totalRooms: userApp.totalRooms || 12,
          availableRooms: userApp.totalRooms || 12,
          amenities: ['Wifi tốc độ cao', 'Bảo vệ 24/7', 'Khóa vân tay', 'Thang máy', 'Nhà để xe rộng', 'Camera an ninh'],
          images: [
            'https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?w=800&auto=format&fit=crop&q=80',
            'https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?w=800&auto=format&fit=crop&q=80',
          ],
          verifiedBadge: true,
          rating: 5.0,
          reviewCount: 0,
          description: userApp.legalDocsNote || 'Tòa nhà quản lý chính chủ trên Trọ Xinh.',
          geo: { lat: 21.0333, lng: 105.7937 },
          nearbyUniversities: [{ name: 'ĐH Quốc Gia Hà Nội', distanceKm: 0.5 }],
        });
      }
    }
  }, [currentUser, buildings, ownerApplications, addBuilding]);

  const isDemo = currentUser?.isDemoAccount || currentUser?.id === '00000000-0000-0000-0000-000000000002' || currentUser?.id === 'user_owner_1';
  const myBuildings = buildings.filter(
    (b) =>
      b.ownerId === currentUser?.id ||
      (isDemo && (b.ownerId === 'user_owner_1' || b.ownerId === '00000000-0000-0000-0000-000000000002')) ||
      (currentUser?.firebaseUid && b.ownerId === currentUser.firebaseUid)
  );

  const handleOpenEdit = (bld: Building) => {
    setEditingBuilding(bld);
    setEditName(bld.name);
    setEditAddress(bld.address);
    setEditDistrict(bld.district);
    setEditTotalRooms(bld.totalRooms);
    setEditDescription(bld.description || '');
    const resolved = resolveEntityCoordsSync({
      lat: bld.geo?.lat,
      lng: bld.geo?.lng,
      address: bld.address,
      district: bld.district,
    });
    setEditGeo({ lat: resolved.lat, lng: resolved.lng });
    setActiveMenuId(null);
  };

  const handleLocateEditGeo = async () => {
    setIsLocatingEditGeo(true);
    try {
      const coords = await geocodeAddressCached(editAddress.trim(), editDistrict.trim());
      if (coords) {
        setEditGeo(coords);
        showToast('Đã định vị địa chỉ tòa nhà', `${editAddress || editDistrict}`, 'success');
      }
    } finally {
      setIsLocatingEditGeo(false);
    }
  };

  const handleOpenServicesForBuilding = (buildingId: string) => {
    setActiveMenuId(null);
    setSearchParams({ tab: 'services', buildingId });
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingBuilding) return;
    if (!editName.trim()) {
      showToast('Thiếu tên tòa nhà', 'Vui lòng nhập tên tòa nhà', 'warning');
      return;
    }

    const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (UUID_REGEX.test(editingBuilding.id)) {
      try {
        await apiUpdateBuilding(editingBuilding.id, {
          name: editName.trim(),
          address: editAddress.trim(),
          district: editDistrict.trim(),
          total_rooms: Number(editTotalRooms) || editingBuilding.totalRooms,
          description: editDescription.trim(),
          lat: editGeo.lat,
          lng: editGeo.lng,
        });
      } catch (err) {
        console.warn('[Buildings] Không thể đồng bộ cập nhật lên Supabase:', err);
      }
    }

    updateBuilding(editingBuilding.id, {
      name: editName.trim(),
      address: editAddress.trim(),
      district: editDistrict.trim(),
      totalRooms: Number(editTotalRooms) || editingBuilding.totalRooms,
      description: editDescription.trim(),
      geo: editGeo,
    });

    setEditingBuilding(null);
  };

  const handleConfirmDelete = () => {
    if (deletingBuildingId) {
      removeBuilding(deletingBuildingId);
      setDeletingBuildingId(null);
    }
  };

  return (
    <div className="flex bg-gray-50 min-h-[calc(100vh-4rem)]">
      <DashboardSidebar role="owner" />

      <main className="flex-1 p-4 sm:p-8 max-w-6xl space-y-6 overflow-y-auto">
        {/* Top Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-gray-200">
          <div>
            <div className="flex items-center gap-2">
              <Building2 className="w-6 h-6 text-[#006d37]" />
              <h1 className="text-xl sm:text-2xl font-black text-gray-900 tracking-tight">
                Tòa Nhà Của Tôi
              </h1>
            </div>
            <p className="text-xs text-gray-500 mt-1">
              Quản lý các cơ sở tòa nhà, danh sách phòng và biểu phí dịch vụ của bạn.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              to="/chu-tro/quan-ly-goi-k23"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 text-xs font-bold transition shadow-2xs"
            >
              <Crown className="w-3.5 h-3.5 text-amber-600" />
              <span>
                {currentPlan?.name || 'K23'}{isTrial ? ' (Dùng thử)' : ''}:{' '}
                {portfolio?.blocks.length ?? buildingCount}/{maxBuildings === -1 ? '∞' : maxBuildings} tòa •{' '}
                {portfolio?.rooms.length ?? roomCount}/{maxRooms === -1 ? '∞' : maxRooms} phòng
              </span>
            </Link>
            <Link to="/chu-tro/toa-nha/tao-moi">
              <Button variant="primary" size="md" leftIcon={<PlusCircle className="w-4 h-4" />}>
                Tạo Tòa Nhà Mới
              </Button>
            </Link>
          </div>
        </div>

        {/* Navigation Tabs: Tòa nhà vs Bảng giá dịch vụ */}
        <div className="flex items-center gap-2 border-b border-gray-200">
          <button
            type="button"
            onClick={() => setSearchParams({ tab: 'buildings' })}
            className={`flex items-center gap-2 px-4 py-3 text-xs sm:text-sm font-extrabold border-b-2 transition-all cursor-pointer ${
              currentTab === 'buildings'
                ? 'border-[#006d37] text-[#006d37] bg-white rounded-t-2xl shadow-2xs'
                : 'border-transparent text-gray-500 hover:text-gray-900 hover:border-gray-300'
            }`}
          >
            <Building2 className="w-4 h-4" />
            <span>Tòa Nhà Của Tôi</span>
            <span
              className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                currentTab === 'buildings'
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-gray-200 text-gray-600'
              }`}
            >
              {myBuildings.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setSearchParams({ tab: 'services' })}
            className={`flex items-center gap-2 px-4 py-3 text-xs sm:text-sm font-extrabold border-b-2 transition-all cursor-pointer ${
              currentTab === 'services'
                ? 'border-[#006d37] text-[#006d37] bg-white rounded-t-2xl shadow-2xs'
                : 'border-transparent text-gray-500 hover:text-gray-900 hover:border-gray-300'
            }`}
          >
            <Sliders className="w-4 h-4 text-emerald-600" />
            <span>Bảng Giá Dịch Vụ & VietQR</span>
            <span className="px-1.5 py-0.5 text-[9px] font-black rounded-md bg-gradient-to-r from-amber-500 to-yellow-400 text-slate-950 uppercase tracking-wider shadow-2xs">
              K23
            </span>
          </button>
        </div>

        {/* Tab 1: Danh sách Tòa nhà */}
        {currentTab === 'buildings' && (
          <>
            {myBuildings.length === 0 ? (
              <div className="bg-white rounded-3xl border border-gray-200 p-12 text-center space-y-4 shadow-xs">
                <div className="w-16 h-16 bg-emerald-50 text-[#00a854] rounded-full flex items-center justify-center mx-auto">
                  <Building2 className="w-8 h-8" />
                </div>
                <h3 className="text-lg font-bold text-gray-900">Chưa Có Hồ Sơ Tòa Nhà Nào</h3>
                <p className="text-xs text-gray-500 max-w-sm mx-auto">
                  Tạo hồ sơ tòa nhà để bắt đầu đăng và quản lý danh sách phòng trọ cho thuê trên Trọ Xinh.
                </p>
                <Link to="/chu-tro/toa-nha/tao-moi" className="inline-block pt-2">
                  <Button variant="primary" size="md" leftIcon={<PlusCircle className="w-4 h-4" />}>
                    Thêm Hồ Sơ Tòa Nhà
                  </Button>
                </Link>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6" ref={menuRef}>
                {myBuildings.map((bld, index) => (
                  <div
                    key={bld.id}
                    className="bg-white rounded-3xl overflow-hidden border border-gray-200 shadow-sm hover:shadow-md transition-all space-y-4 relative"
                  >
                    <div className="relative aspect-16/9 w-full bg-gray-100">
                      <img
                        src={bld.images?.[0] || '/images/hero-banner.webp'}
                        alt={bld.name}
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute top-3 left-3 flex items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-600/90 text-white text-[11px] font-bold shadow-sm backdrop-blur-xs">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Đang hoạt động
                        </span>
                        {index === 0 && (
                          <span className="text-[10px] font-black bg-emerald-800 text-white px-2 py-0.5 rounded-full shadow-xs">
                            Tòa chính
                          </span>
                        )}
                      </div>

                      {/* 3-Dots Actions Menu Button */}
                      <div className="absolute top-3 right-3">
                        <button
                          type="button"
                          onClick={() => setActiveMenuId(activeMenuId === bld.id ? null : bld.id)}
                          className="w-8 h-8 rounded-full bg-white/90 backdrop-blur-md shadow-md flex items-center justify-center text-gray-700 hover:bg-white hover:text-gray-950 transition cursor-pointer"
                          title="Tùy chọn quản lý tòa nhà"
                        >
                          <MoreVertical className="w-4 h-4" />
                        </button>

                        {activeMenuId === bld.id && (
                          <div className="absolute right-0 mt-1 w-52 bg-white rounded-2xl shadow-xl border border-gray-100 py-1.5 z-20 text-xs font-semibold animate-in fade-in zoom-in-95 duration-100">
                            <button
                              type="button"
                              onClick={() => handleOpenEdit(bld)}
                              className="w-full text-left px-3.5 py-2 hover:bg-gray-50 flex items-center gap-2 text-gray-800 transition cursor-pointer"
                            >
                              <Edit className="w-3.5 h-3.5 text-blue-600" />
                              <span>Chỉnh sửa hồ sơ tòa</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenServicesForBuilding(bld.id)}
                              className="w-full text-left px-3.5 py-2 hover:bg-emerald-50/70 flex items-center gap-2 text-emerald-800 transition cursor-pointer font-bold"
                            >
                              <Sliders className="w-3.5 h-3.5 text-[#006d37]" />
                              <span>Cài đặt biểu phí & VietQR</span>
                            </button>
                            <Link
                              to={`/chu-tro/phong/tao-moi/${bld.id}`}
                              className="w-full text-left px-3.5 py-2 hover:bg-gray-50 flex items-center gap-2 text-gray-800 transition block cursor-pointer"
                            >
                              <PlusCircle className="w-3.5 h-3.5 text-[#00a854]" />
                              <span>Đăng phòng vào tòa</span>
                            </Link>
                            <div className="my-1 border-t border-gray-100" />
                            <button
                              type="button"
                              onClick={() => {
                                setActiveMenuId(null);
                                setDeletingBuildingId(bld.id);
                              }}
                              className="w-full text-left px-3.5 py-2 hover:bg-rose-50 flex items-center gap-2 text-rose-600 transition cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Xóa hồ sơ tòa nhà</span>
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="p-6 pt-0 space-y-3">
                      <div>
                        <h3 className="text-lg font-bold text-gray-900">{bld.name}</h3>
                        <p className="text-xs text-gray-500 flex items-center gap-1 mt-0.5">
                          <MapPin className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                          {bld.address}, {bld.district}
                        </p>
                      </div>

                      <div className="grid grid-cols-2 gap-2 p-3 bg-gray-50 rounded-2xl text-xs">
                        <div>
                          <span className="text-gray-400 block">Tổng quy mô:</span>
                          <span className="font-bold text-gray-900">{bld.totalRooms} phòng</span>
                        </div>
                        <div>
                          <span className="text-gray-400 block">Phòng còn trống:</span>
                          <span className="font-bold text-[#006d37]">{bld.availableRooms} phòng</span>
                        </div>
                      </div>

                      {/* Actions grid theo phong cách Stitch Bento */}
                      <div className="space-y-2 pt-2 border-t border-gray-100">
                        <Link to={`/chu-tro/toa-nha/${bld.id}`} className="block">
                          <button
                            type="button"
                            className="w-full inline-flex items-center justify-center gap-2 bg-emerald-50 hover:bg-emerald-100 text-[#006d37] px-4 py-2.5 rounded-xl text-xs font-bold transition shadow-2xs cursor-pointer"
                          >
                            <DoorOpen className="w-4 h-4" />
                            <span>Quản lý phòng</span>
                          </button>
                        </Link>
                        <div className="grid grid-cols-3 gap-2">
                          <button
                            type="button"
                            onClick={() => handleOpenEdit(bld)}
                            className="inline-flex items-center justify-center gap-1 border border-gray-200 text-gray-700 hover:bg-gray-50 px-2 py-2 rounded-xl text-xs font-semibold transition cursor-pointer"
                          >
                            <Edit className="w-3.5 h-3.5 text-blue-600" />
                            <span>Chỉnh sửa</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenServicesForBuilding(bld.id)}
                            className="inline-flex items-center justify-center gap-1 border border-gray-200 text-gray-700 hover:bg-gray-50 px-2 py-2 rounded-xl text-xs font-semibold transition cursor-pointer"
                          >
                            <Sliders className="w-3.5 h-3.5 text-emerald-600" />
                            <span>Biểu phí</span>
                          </button>
                          <Link
                            to={`/chu-tro/phong/tao-moi/${bld.id}`}
                            className="inline-flex items-center justify-center gap-1 border border-gray-200 text-gray-700 hover:bg-gray-50 px-2 py-2 rounded-xl text-xs font-semibold transition cursor-pointer"
                          >
                            <PlusCircle className="w-3.5 h-3.5 text-emerald-600" />
                            <span>Đăng phòng</span>
                          </Link>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {/* Tab 2: Bảng giá dịch vụ & VietQR */}
        {currentTab === 'services' && (
          <BuildingServicesConfig
            initialBuildingId={targetBuildingId}
            hideBuildingSelector={false}
          />
        )}

        {/* Modal Chỉnh Sửa Hồ Sơ Tòa Nhà */}
        <Modal
          isOpen={Boolean(editingBuilding)}
          onClose={() => setEditingBuilding(null)}
          title="Chỉnh Sửa Hồ Sơ Tòa Nhà"
          maxWidth="lg"
        >
          {editingBuilding && (
            <form onSubmit={handleSaveEdit} className="space-y-4 text-left">
              <Input
                label="Tên tòa nhà / Cơ sở"
                required
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                placeholder="Ví dụ: Tòa Nhà Xanh Trọ Xinh - Cơ Sở Cầu Giấy"
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Input
                  label="Địa chỉ chi tiết"
                  required
                  value={editAddress}
                  onChange={(e) => setEditAddress(e.target.value)}
                  placeholder="Ví dụ: Số 18 Ngõ 165 Cầu Giấy"
                />
                <Input
                  label="Quận / Huyện"
                  required
                  value={editDistrict}
                  onChange={(e) => setEditDistrict(e.target.value)}
                  placeholder="Ví dụ: Quận Cầu Giấy"
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider">
                    Vị trí trên bản đồ
                  </label>
                  <button
                    type="button"
                    onClick={handleLocateEditGeo}
                    disabled={isLocatingEditGeo}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-[#006d37] border border-emerald-200 text-[11px] font-bold transition cursor-pointer"
                  >
                    <LocateFixed className={`w-3.5 h-3.5 ${isLocatingEditGeo ? 'animate-spin' : ''}`} />
                    {isLocatingEditGeo ? 'Đang định vị...' : 'Định vị theo địa chỉ'}
                  </button>
                </div>
                <MapPinPicker
                  initialLat={editGeo.lat}
                  initialLng={editGeo.lng}
                  onLocationChange={(loc) => setEditGeo({ lat: loc.lat, lng: loc.lng })}
                  className="h-52 rounded-2xl overflow-hidden"
                />
              </div>

              <Input
                label="Tổng số phòng quy mô"
                type="number"
                required
                min={1}
                max={500}
                value={editTotalRooms}
                onChange={(e) => setEditTotalRooms(Number(e.target.value))}
              />

              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider">
                  Mô tả / Ghi chú tòa nhà
                </label>
                <textarea
                  rows={3}
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  placeholder="Mô tả về quy mô, bảo vệ, hệ thống PCCC, tiện ích chung..."
                  className="w-full rounded-xl border border-gray-300 p-3 text-sm focus:ring-2 focus:ring-[#006d37] focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-gray-100">
                <Button type="button" variant="outline" size="sm" onClick={() => setEditingBuilding(null)}>
                  Hủy bỏ
                </Button>
                <Button type="submit" variant="primary" size="sm">
                  Lưu Thay Đổi
                </Button>
              </div>
            </form>
          )}
        </Modal>

        {/* Dialog Xác Nhận Xóa Tòa Nhà */}
        <ConfirmDialog
          isOpen={Boolean(deletingBuildingId)}
          onClose={() => setDeletingBuildingId(null)}
          onConfirm={handleConfirmDelete}
          title="Xác nhận xóa hồ sơ tòa nhà"
          description="Bạn có chắc chắn muốn xóa hồ sơ tòa nhà này? Tất cả dữ liệu liên quan sẽ bị xóa khỏi danh sách quản lý của bạn."
          variant="destructive"
          confirmText="Xác Nhận Xóa"
          cancelText="Hủy"
        />
      </main>
    </div>
  );
};
