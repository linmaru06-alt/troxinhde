import React, { useState } from 'react';
import { Search, MapPin } from 'lucide-react';

// Render the same functional GET form at build time and in the SPA.
export function HomeSearch({navigate}: {navigate?: (url:string) => void}) {
  const first = typeof document === 'undefined' ? null : document.querySelector<HTMLFormElement>('#first-search form');
  const [selectedDistrict, setSelectedDistrict] = useState(() => first?.querySelector('select')?.value ?? '');
  const [searchQuery, setSearchQuery] = useState(() => first?.querySelector('input')?.value ?? '');
  const [focus] = useState(() => {
    const active = first?.querySelector<HTMLInputElement | HTMLSelectElement>(':focus');
    if (!active) return;
    return { name: active.name, selection: active instanceof HTMLInputElement ? [active.selectionStart, active.selectionEnd] as const : null };
  });
  const form = React.useRef<HTMLFormElement>(null);
  React.useLayoutEffect(() => {
    if (!focus) return;
    const active = form.current?.elements.namedItem(focus.name);
    if (active instanceof HTMLElement) active.focus({preventScroll:true});
    if (active instanceof HTMLInputElement && focus.selection) active.setSelectionRange(...focus.selection);
  }, [focus]);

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
    if (!navigate) return;
    e.preventDefault();
    const params = new URLSearchParams();
    if (searchQuery.trim()) params.set('q', searchQuery.trim());
    if (selectedDistrict) params.set('khuVuc', selectedDistrict);
    navigate(`/tim-kiem?${params.toString()}`);
  };

  return (<>
      {/* 1. HERO BANNER WITH CUSTOM ILLUSTRATION BACKGROUND */}
      <section className="relative pt-6 pb-4 sm:pt-8 sm:pb-5 md:pt-10 md:pb-20 px-4 sm:px-6 lg:px-8 border-b border-emerald-400/20 bg-[#e6f4ea] bg-[url('/hero-bg.webp')] bg-cover bg-center bg-no-repeat overflow-visible">
        {/* Background Image Container */}
        <div className="absolute inset-0 overflow-hidden -z-10 pointer-events-none">
          <img
            src="/hero-bg.webp"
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
              ref={form} method="get" action="/tim-kiem" onSubmit={handleSearchSubmit}
              className="bg-white rounded-2xl md:rounded-full p-2 sm:p-2.5 shadow-2xl border border-gray-200/90 ring-1 ring-black/5 flex flex-col md:flex-row items-center gap-2"
            >
              {/* Search Input */}
              <div className="flex-1 w-full flex items-center px-3.5 py-1.5 text-gray-900">
                <Search className="w-5 h-5 text-gray-400 shrink-0 mr-3" />
                <input
                  name="q" type="text"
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
                  <select name="khuVuc" aria-label="Khu vực tìm phòng"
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

  </>);
}
