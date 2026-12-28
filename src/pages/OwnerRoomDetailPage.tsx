import { InvoiceHistory } from '../components/k23/A5Preview';
import { useOwnerData } from '../demo/ownerData';
import React, { useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { DashboardSidebar } from '../components/layout/DashboardSidebar';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { formatPrice, formatCurrency } from '../components/ui/Cards';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import {
  Home,
  CheckCircle2,
  Clock,
  XCircle,
  Eye,
  Heart,
  Calendar,
  Trash2,
  Edit,
  ExternalLink,
  ArrowLeft,
  Rocket,
  Phone,
} from 'lucide-react';

export const OwnerRoomDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { rooms, updateRoomStatus, showToast } = useOwnerData();

  const [showDeleteConfirm, setShowDeleteConfirm] = useState<boolean>(false);

  const room = rooms.find((r) => r.id === id);

  if (!room) {
    return <div className="p-8 text-center">Không tìm thấy phòng</div>;
  }

  const handleDelete = () => {
    showToast('Đã xóa phòng trọ khỏi hệ thống', '', 'info');
    setShowDeleteConfirm(false);
    navigate('/chu-tro');
  };

  return (
    <div className="flex bg-gray-50 min-h-[calc(100vh-4rem)]">
      <DashboardSidebar role="owner" />

      <main className="flex-1 p-4 sm:p-8 max-w-5xl space-y-6 overflow-y-auto">
        <div className="flex items-center gap-2 text-xs text-gray-500">
          <Link to="/chu-tro" className="hover:text-[#006d37]">Bảng điều khiển</Link>
          <span>/</span>
          <span className="font-bold text-gray-900">{room.roomNumber} - {room.title}</span>
        </div>

        {/* Status Banner */}
        <div className="bg-white rounded-3xl p-6 border border-gray-200 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <img
              src={room.images?.[0] || '/images/hero-banner.webp'}
              alt=""
              className="w-16 h-16 rounded-2xl object-cover shrink-0"
            />
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-bold text-gray-900">{room.roomNumber} - {room.title}</h1>
                <Badge
                  variant={
                    room.status === 'Còn trống'
                      ? 'available'
                      : room.status === 'Chờ duyệt'
                      ? 'pending'
                      : 'rented'
                  }
                  size="sm"
                >
                  {room.status}
                </Badge>
              </div>
              <p className="text-xs text-gray-500">{room.buildingName} • {room.area} m²</p>
            </div>
          </div>

          {/* Quick status dropdown or Pending indicator */}
          <div className="flex items-center gap-2 w-full sm:w-auto justify-between">
            {room.status === 'Chờ duyệt' ? (
              <span className="px-3.5 py-2 rounded-xl bg-amber-50 text-amber-800 border border-amber-200 text-xs font-black flex items-center gap-1.5 shadow-2xs">
                <Clock className="w-4 h-4 text-amber-600" />
                <span>Trạng thái: Chờ duyệt</span>
              </span>
            ) : (
              <select
                value={room.status}
                onChange={(e) => updateRoomStatus(room.id, e.target.value as any)}
                className="bg-gray-50 border border-gray-300 rounded-xl px-3 py-2 text-xs font-bold text-gray-800 focus:ring-2 focus:ring-[#00a854]"
              >
                <option value="Còn trống">Trạng thái: Còn trống</option>
                <option value="Đã cho thuê">Trạng thái: Đã cho thuê</option>
                <option value="Chờ duyệt">Trạng thái: Chờ duyệt</option>
              </select>
            )}

            <Link to={`/chu-tro/nang-cap-tin/${room.id}`}>
              <Button
                variant="outline"
                size="sm"
                leftIcon={<Rocket className="w-3.5 h-3.5 text-amber-600" />}
                className="border-amber-400 bg-amber-50/70 text-amber-900 hover:bg-amber-100 font-bold"
              >
                Đẩy tin nổi bật
              </Button>
            </Link>

            <Link to={`/chu-tro/phong/chinh-sua/${room.id}`}>
              <Button variant="primary" size="sm" leftIcon={<Edit className="w-3.5 h-3.5" />}>
                Sửa Tin
              </Button>
            </Link>

            <Link to={`/phong/${room.id}`} target="_blank">
              <Button variant="outline" size="sm" rightIcon={<ExternalLink className="w-3.5 h-3.5" />}>
                Xem Như Khách
              </Button>
            </Link>
          </div>
        </div>

        {/* Pending Notice Banner when room is in 'Chờ duyệt' */}
        {room.status === 'Chờ duyệt' && (
          <div className="p-5 bg-amber-50/90 rounded-2xl border border-amber-200 text-xs text-amber-900 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-2xs">
            <div className="flex items-start gap-3">
              <Clock className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h4 className="font-bold text-amber-950 text-sm">Tin Đăng Đang Chờ Ban Quản Trị Phê Duyệt ⏳</h4>
                <p className="text-amber-800 leading-relaxed max-w-2xl">
                  Tin đăng phòng trọ của bạn đã được tiếp nhận và đang trong hàng đợi kiểm duyệt thông tin & giấy tờ PCCC (trong vòng 2-4 giờ). Sau khi được Admin duyệt, tin sẽ tự động hiển thị công khai trên Trọ Xinh.
                </p>
              </div>
            </div>
            <div className="shrink-0 bg-white px-4 py-2.5 rounded-xl border border-amber-200 shadow-2xs self-start sm:self-auto">
              <span className="block text-[11px] text-gray-500 font-semibold">Cần duyệt gấp?</span>
              <a href="tel:19006868" className="font-bold text-amber-900 hover:underline flex items-center gap-1 mt-0.5 text-xs">
                <Phone className="w-3.5 h-3.5 text-amber-600" />
                <span>Hotline: 1900 6868 (Phím 2)</span>
              </a>
            </div>
          </div>
        )}

        {/* Performance metrics */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="bg-white p-4 rounded-2xl border border-gray-200 text-center space-y-1 shadow-2xs">
            <Eye className="w-5 h-5 text-emerald-600 mx-auto" />
            <span className="text-xs text-gray-500">Lượt xem</span>
            <div className="text-xl font-black text-gray-900">{room.views}</div>
          </div>
          <div className="bg-white p-4 rounded-2xl border border-gray-200 text-center space-y-1 shadow-2xs">
            <Heart className="w-5 h-5 text-rose-500 mx-auto" />
            <span className="text-xs text-gray-500">Lượt lưu</span>
            <div className="text-xl font-black text-gray-900">{room.savedCount}</div>
          </div>
          <Link to="/chu-tro/lich-hen" className="bg-white p-4 rounded-2xl border border-gray-200 text-center space-y-1 hover:border-[#006d37] transition shadow-2xs block">
            <Calendar className="w-5 h-5 text-amber-500 mx-auto" />
            <span className="text-xs text-gray-500">Lịch hẹn</span>
            <div className="text-xl font-black text-gray-900">4 cuộc hẹn</div>
            <span className="text-[10px] text-emerald-700 font-bold block">Xem lịch hẹn →</span>
          </Link>
          <div className="bg-white p-4 rounded-2xl border border-gray-200 text-center space-y-1 shadow-2xs">
            <CheckCircle2 className="w-5 h-5 text-blue-500 mx-auto" />
            <span className="text-xs text-gray-500">Giá thuê</span>
            <div className="text-sm font-black text-[#006d37]">{formatPrice(room.price)}</div>
          </div>
        </div>

        {/* Action buttons */}
        <InvoiceHistory roomId={room.id}/>
        <div className="flex items-center justify-between gap-3 pt-4 border-t border-gray-200">
          <Link to="/chu-tro">
            <Button variant="outline" size="sm" leftIcon={<ArrowLeft className="w-4 h-4" />}>
              Quay Lại Danh Sách
            </Button>
          </Link>
          <div className="flex items-center gap-2">
            <Button
              variant="destructive"
              size="sm"
              onClick={() => setShowDeleteConfirm(true)}
              leftIcon={<Trash2 className="w-4 h-4" />}
            >
              Xóa Phòng
            </Button>
            <Link to={`/chu-tro/phong/chinh-sua/${room.id}`}>
              <Button variant="primary" size="sm" leftIcon={<Edit className="w-4 h-4" />}>
                Chỉnh Sửa Tin Phòng
              </Button>
            </Link>
          </div>
        </div>
      </main>

      <ConfirmDialog
        isOpen={showDeleteConfirm}
        onClose={() => setShowDeleteConfirm(false)}
        onConfirm={handleDelete}
        title="Xác nhận xóa phòng trọ"
        description="Bạn có chắc chắn muốn xóa phòng này khỏi danh sách quản lý? Hành động này không thể hoàn tác."
        variant="destructive"
        confirmText="Xóa vĩnh viễn"
      />
    </div>
  );
};
