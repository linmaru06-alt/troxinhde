import { isPublicRoom } from '../lib/roomSearch';
import React from 'react';
import { HomeSearch } from '../components/HomeSearch';
import { useNavigate, Link } from 'react-router-dom';
import { useAppStore } from '../store/useAppStore';
import { Button } from '../components/ui/Button';
import { RoomCard, RoommateCard, MarketplaceCard } from '../components/ui/Cards';
import { SEOHead } from '../components/seo/SEOHead';
import { AIRecommendationsSection } from '../components/rooms/AIRecommendationsSection';
import {
  ArrowRight,
  Users,
  ShoppingBag,
} from 'lucide-react';

import { Room } from '../types';
import { useRooms } from '../hooks/queries/useRooms';

export const LandingPage: React.FC = () => {
  const navigate = useNavigate();
  const rooms = useAppStore(s=>s.rooms);
  const roommates = useAppStore(s=>s.roommates);
  const marketplaceItems = useAppStore(s=>s.marketplaceItems);
  const loadingStore = useAppStore(s=>s.roomLoadState === 'loading');
  const { data: cloudRooms, isLoading: waitingForRooms } = useRooms();

  const displayRooms: Room[] = (cloudRooms ?? rooms).filter(isPublicRoom) as unknown as Room[];

  const verifiedRooms = waitingForRooms ? [] : (displayRooms || []).filter((r: any) => r.verified && (r.status === 'Còn trống' || r.availability_status === 'available')).slice(0, 6);
  const featuredRoommates = (roommates || []).slice(0, 3);
  const approvedMarketplaceItems = (marketplaceItems || []).filter(
    (item) =>
      item.status !== 'Chờ duyệt' &&
      item.moderationStatus !== 'pending' &&
      item.status !== 'Bị từ chối' &&
      item.moderationStatus !== 'rejected'
  );
  const featuredMarketplace = approvedMarketplaceItems.slice(0, 4);

  return (
    <div className="home-feed space-y-6 sm:space-y-8 pb-16 bg-[#f8f9fa]">
      <SEOHead
        title="Trọ Xinh - Nền Tảng Tìm Phòng Trọ Đã Xác Minh Tại Hà Nội"
        description="Tìm phòng trọ sinh viên đã đối chiếu thực tế, biết rõ tổng chi phí hàng tháng, tìm bạn ở ghép và chợ đồ cũ sinh viên."
        url="/"
        isHome={true}
      />

      <HomeSearch navigate={navigate} />

      {/* Spacer for bottom half of docked search bar */}
      <div className="hidden md:block md:h-8" />

      {/* 3. VERIFIED ROOMS FEED */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-gray-200">
          <div>
            <h2 className="text-xl sm:text-2xl font-black text-gray-900 tracking-tight">
              Phòng Trọ Đã Kiểm Tra Mới Nhất
            </h2>
          </div>

          <Link to="/tim-phong">
            <Button variant="outline" size="sm" rightIcon={<ArrowRight className="w-4 h-4" />}>
              Xem tất cả ({displayRooms.length} phòng)
            </Button>
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {!verifiedRooms.length && (waitingForRooms || loadingStore ?
            <div role="status" className="text-slate-700">Đang tải phòng…</div>
            : <p>Hiện chưa có phòng đã xác minh còn hạn.</p>)}
          {verifiedRooms.map((room: Room) => (
            <RoomCard key={room.id} room={room} />
          ))}
        </div>
      </section>

      <div className="home-lower space-y-6 sm:space-y-8">
      {/* 6. AI RECOMMENDATIONS SECTION */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {loadingStore && !rooms.length && <div aria-hidden="true" className="h-[26rem] rounded-3xl bg-emerald-50/60 md:hidden" />}
        <AIRecommendationsSection />
      </section>

      {/* 7. ROOMMATE SECTION */}
      <section id="community-feed" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-gray-200">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-emerald-100 text-[#00a854]">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-xl sm:text-2xl font-black text-gray-900 tracking-tight">
                Tìm Bạn Cùng Phòng Văn Minh
              </h2>
              <p className="text-xs text-gray-500">Kết nối sinh viên chung trường, hợp lối sống, share tiền phòng an tâm</p>
            </div>
          </div>

          <Link to="/tim-ban-cung-phong">
            <Button variant="outline" size="sm" rightIcon={<ArrowRight className="w-4 h-4" />}>
              Xem tất cả ({(roommates || []).length} bài đăng)
            </Button>
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {featuredRoommates.map((item) => (
            <RoommateCard key={item.id} post={item} />
          ))}
        </div>
      </section>

      {/* 8. MARKETPLACE SECTION */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-gray-200">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-amber-100 text-amber-700">
              <ShoppingBag className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-xl sm:text-2xl font-black text-gray-900 tracking-tight">
                Chợ Đồ Cũ Sinh Viên Pass Nhanh
              </h2>
              <p className="text-xs text-gray-500">Tủ lạnh, bàn học, máy giặt, đồ gia dụng giá sinh viên gần trường</p>
            </div>
          </div>

          <Link to="/cho-do-cu">
            <Button variant="outline" size="sm" rightIcon={<ArrowRight className="w-4 h-4" />}>
              Xem tất cả ({approvedMarketplaceItems.length} món đồ)
            </Button>
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {featuredMarketplace.map((item) => (
            <MarketplaceCard key={item.id} item={item} />
          ))}
        </div>
      </section>

      {/* 9. CTA FOR LANDLORDS */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-gradient-to-r from-[#00a854] to-[#006d37] rounded-3xl p-6 sm:p-10 text-white shadow-xl flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="space-y-2 text-center md:text-left">
            <span className="text-xs font-black uppercase tracking-wider text-emerald-200">
              Dành riêng cho chủ trọ tại Hà Nội
            </span>
            <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
              Bạn có phòng trống cần tìm khách thuê tử tế?
            </h2>
            <p className="text-xs sm:text-sm text-emerald-50 font-medium max-w-xl leading-relaxed">
              Nền tảng kết nối phòng trọ sinh viên uy tín tại Hà Nội. Đăng tin nhanh chóng, quản lý lịch hẹn và khách thuê thông minh.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 shrink-0">
            <Link to="/landlord-registration">
              <button className="px-6 py-3 bg-gray-950 hover:bg-black text-white font-black rounded-2xl text-xs sm:text-sm shadow-md transition">
                Đăng ký làm chủ trọ
              </button>
            </Link>
            <Link to="/bang-gia">
              <button className="px-6 py-3 bg-white/20 hover:bg-white/30 text-white font-black rounded-2xl text-xs sm:text-sm border border-white/20 transition">
                Xem bảng giá gói VIP
              </button>
            </Link>
          </div>
        </div>
      </section>
      </div>
    </div>
  );
};
