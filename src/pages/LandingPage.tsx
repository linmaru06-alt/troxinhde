import { isPublicRoom } from '../lib/roomSearch';
import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAppStore } from '../store/useAppStore';
import { Button } from '../components/ui/Button';
import { RoomCard, RoommateCard, MarketplaceCard } from '../components/ui/Cards';
import { SEOHead } from '../components/seo/SEOHead';
import { AIRecommendationsSection } from '../components/rooms/AIRecommendationsSection';
import {
  Search,
  MapPin,
  ArrowRight,
  Users,
  ShoppingBag,
} from 'lucide-react';

import { Room } from '../types';
import { useRooms } from '../hooks/queries/useRooms';

export const LandingPage: React.FC = () => {
  const navigate = useNavigate();
  const { rooms = [], roommates = [], marketplaceItems = [] } = useAppStore();
  const { data: cloudRooms, isLoading: waitingForRooms } = useRooms();

  const displayRooms: Room[] = (cloudRooms ?? rooms).filter(isPublicRoom) as unknown as Room[];

  const [selectedDistrict, setSelectedDistrict] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const districts = [
    'Quận Cầu Giấy',
    'Quận Đống Đa',
    'Quận Hai Bà Trưng',
    'Quận Thanh Xuân',
    'Quận Nam Từ Liêm',
    'Quận Hà Đông',
    'Quận Ba Đình',
    'Quận Hoàng Mai',
    'Quận Bắc Từ Liêm',
  ];

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (searchQuery.trim()) params.set('q', searchQuery.trim());
    if (selectedDistrict) params.set('khuVuc', selectedDistrict);
    navigate(`/tim-kiem?${params.toString()}`);
  };

  const verifiedRooms = (displayRooms || []).filter((r: any) => r.verified && (r.status === 'Còn trống' || r.availability_status === 'available')).slice(0, 6);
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

      {/* 1. HERO BANNER WITH CUSTOM ILLUSTRATION BACKGROUND */}
      <section className="relative pt-6 pb-4 sm:pt-8 sm:pb-5 md:pt-10 md:pb-20 px-4 sm:px-6 lg:px-8 border-b border-emerald-400/20 bg-[#e6f4ea] bg-[url('/hero-bg.png')] bg-cover bg-center bg-no-repeat overflow-visible">
        {/* Background Image Container */}
        <div className="absolute inset-0 overflow-hidden -z-10 pointer-events-none">
          <img
            src="/hero-bg.png"
            alt="Trọ Xinh Hero Background"
            className="w-full h-full object-cover object-center"
            loading="eager"
            fetchPriority="high"
            decoding="async"
          />
        </div>

        <div className="max-w-6xl mx-auto text-center relative z-10">
          {/* Slogan Banner with Bold Text */}
          <div className="relative max-w-2xl mx-auto py-1">
            <h1 className="text-xl sm:text-2xl md:text-3xl lg:text-4xl font-black text-gray-950 tracking-tight leading-snug drop-shadow-xs">
              Phòng tốt chốt ngay, đồ hay giá rẻ
            </h1>
          </div>
        </div>

        {/* 2. FLOATING DOCKED SEARCH BAR (EXACTLY 50% ON BANNER, 50% ON BODY WITH GREEN BUTTON) */}
        <div className="relative mt-4 md:mt-0 md:absolute md:left-0 md:right-0 md:bottom-0 md:translate-y-1/2 z-30 md:px-4">
          <div className="max-w-4xl mx-auto">
            <form
              onSubmit={handleSearchSubmit}
              className="bg-white rounded-2xl md:rounded-full p-2 sm:p-2.5 shadow-2xl border border-gray-200/90 ring-1 ring-black/5 flex flex-col md:flex-row items-center gap-2"
            >
              {/* Search Input */}
              <div className="flex-1 w-full flex items-center px-3.5 py-1.5 text-gray-900">
                <Search className="w-5 h-5 text-gray-400 shrink-0 mr-3" />
                <input
                  type="text"
                  aria-label="Từ khóa tìm phòng"
                  placeholder="Tìm sản phẩm, phòng trọ, trường ĐH (Bách Khoa, ĐHQG, Cầu Giấy...)..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full bg-transparent text-xs sm:text-sm font-semibold text-gray-900 focus:outline-none placeholder:text-gray-400"
                />
              </div>

              {/* Location Selector Pill (Chợ Tốt Style) */}
              <div className="w-full md:w-auto shrink-0 flex items-center">
                <div className="w-full md:w-56 flex items-center bg-white hover:bg-gray-50 rounded-xl md:rounded-full border border-gray-200 px-3.5 py-2 transition cursor-pointer shadow-2xs">
                  <MapPin className="w-4 h-4 text-[#00a854] shrink-0 mr-2" />
                  <select aria-label="Khu vực tìm phòng"
                    value={selectedDistrict}
                    onChange={(e) => setSelectedDistrict(e.target.value)}
                    className="w-full bg-transparent text-xs font-bold text-gray-900 focus:outline-none cursor-pointer"
                  >
                    <option value="">Chọn khu vực (Toàn HN)</option>
                    {districts.map((d) => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Search Action CTA Button (GREEN BUTTON) */}
              <button
                type="submit"
                className="w-full md:w-auto px-8 py-2.5 bg-[#00a854] hover:bg-[#008f47] text-white font-black text-xs sm:text-sm rounded-xl md:rounded-full transition shadow-md flex items-center justify-center gap-1.5 shrink-0"
              >
                <span>Tìm kiếm</span>
              </button>
            </form>
          </div>
        </div>
      </section>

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
          {!verifiedRooms.length && (waitingForRooms ?
            <div role="status" className="min-h-96 md:min-h-0 rounded-2xl bg-slate-100 p-5 text-slate-700">Đang tải phòng…</div>
            : <p>Hiện chưa có phòng đã xác minh còn hạn.</p>)}
          {verifiedRooms.map((room: Room) => (
            <RoomCard key={room.id} room={room} />
          ))}
        </div>
      </section>

      {/* 6. AI RECOMMENDATIONS SECTION */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <AIRecommendationsSection />
      </section>

      {/* 7. ROOMMATE SECTION */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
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
  );
};
