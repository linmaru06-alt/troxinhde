import React from "react";

import { PlusCircle, Menu, Receipt, Flag, X } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { useAppStore } from "../../store/useAppStore";
import {
  Home,
  Compass,
  Heart,
  User as UserIcon,
  LayoutDashboard,
  Building2,
  MessageSquare,
  ShieldCheck,
  Users,
} from "lucide-react";

import { deduplicateChatNotifications } from "../../utils/formatters";

const DrawerContent = React.lazy(() =>
  import("./DashboardSidebar").then((m) => ({ default: m.DashboardSidebar })),
);

interface NavLinkItem {
  to: string;
  label: string;
  icon: React.ElementType;
  badge?: number;
}

export const MobileBottomNav: React.FC = () => {
  const currentUser = useAppStore(s => s.currentUser);
  const notifications = useAppStore(s => s.notifications);
  const savedRoomIds = useAppStore(s => s.savedRoomIds);
  const location = useLocation();
  const [showContent, setShowContent] = React.useState(false);
  const drawer = React.useRef<HTMLDialogElement>(null);
  React.useEffect(() => {
    drawer.current?.close();
  }, [location.key, currentUser?.role]);

  const cleanNotifs = deduplicateChatNotifications(notifications || []);

  const unreadMessages = cleanNotifs.filter(
    (n) => !n.read && (n.type === "chat_message" || n.type === "message"),
  ).length;

  // Hidden on specific fullscreen auth pages or inside multi-step Wallet Topup subpages
  const isWalletTopupStep =
    ["/vi-xu", "/chu-tro/vi-xu", "/chu-tro/tro-xinh-xu"].includes(
      location.pathname,
    ) && new URLSearchParams(location.search).has("buoc");

  if (
    ["/dang-nhap", "/dang-ky", "/quen-mat-khau", "/xac-thuc-otp"].includes(
      location.pathname,
    ) ||
    isWalletTopupStep
  ) {
    return null;
  }

  // Check if viewing room detail page with mobile bottom CTA active
  const isRoomDetailPage = /^\/(phong|phong-tro)\//.test(location.pathname);

  // 1. Renter / Guest Tabs (5 items): Trang chủ · Tìm phòng · Đã lưu · Tin nhắn · Tài khoản
  const userTabs: NavLinkItem[] = [
    { to: "/", label: "Trang chủ", icon: Home },
    { to: "/tim-kiem", label: "Tìm phòng", icon: Compass },
    {
      to: "/da-luu",
      label: "Đã lưu",
      icon: Heart,
      badge: (savedRoomIds || []).length,
    },
    {
      to: "/tin-nhan",
      label: "Tin nhắn",
      icon: MessageSquare,
      badge: unreadMessages,
    },
    {
      to: currentUser ? "/toi" : "/dang-nhap",
      label: "Tài khoản",
      icon: UserIcon,
    },
  ];

  const more = { to: "#more", label: "Thêm", icon: Menu };
  const ownerTabs: NavLinkItem[] = [
    { to: "/chu-tro", label: "Tổng quan", icon: LayoutDashboard },
    { to: "/chu-tro/toa-nha", label: "Phòng", icon: Building2 },
    { to: "/chu-tro/phong/tao-moi", label: "Đăng tin", icon: PlusCircle },
    { to: "/chu-tro/hoa-don", label: "Hóa đơn", icon: Receipt },
    more,
  ];
  const adminTabs: NavLinkItem[] = [
    { to: "/admin", label: "Tổng quan", icon: LayoutDashboard },
    { to: "/admin/nguoi-dung", label: "Tài khoản", icon: Users },
    { to: "/admin/kiem-duyet", label: "Duyệt tin", icon: ShieldCheck },
    { to: "/admin/bao-cao", label: "Báo cáo", icon: Flag },
    more,
  ];
  const currentTabs =
    currentUser?.role === "owner"
      ? ownerTabs
      : currentUser?.role === "admin"
        ? adminTabs
        : userTabs;

  if (isRoomDetailPage) return null;
  return (
    <>
      <dialog
        ref={drawer}
        onClose={() => setShowContent(false)}
        aria-label="Menu quản lý"
        className="mobile-drawer"
        onClick={(e) => {
          if (
            e.target === e.currentTarget ||
            (e.target as Element).closest("a")
          )
            drawer.current?.close();
        }}
      >
        <div className="bg-white rounded-t-3xl max-h-[85dvh] overflow-y-auto overscroll-contain">
          <div className="sticky top-0 bg-white z-10 flex items-center justify-between px-4 border-b">
            <strong>Menu quản lý</strong>
            <button
              aria-label="Đóng menu quản lý"
              className="p-3"
              onClick={() => drawer.current?.close()}
            >
              <X size={20} />
            </button>
          </div>
          {showContent &&
            (currentUser?.role === "admin" ||
              currentUser?.role === "owner") && (
              <React.Suspense fallback={<p className="p-4">Đang tải menu…</p>}>
                <DrawerContent drawer role={currentUser.role} />
              </React.Suspense>
            )}
        </div>
      </dialog>
      <nav
        className="lg:hidden fixed left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-gray-200/80 shadow-[0_-4px_20px_rgba(0,0,0,0.06)] transition-[bottom] duration-200"
        style={{ bottom: 0, paddingBottom: "env(safe-area-inset-bottom, 0px)" }}
        aria-label="Thanh điều hướng dưới"
      >
        <div className="grid grid-cols-5 h-14 max-w-lg mx-auto px-1">
          {currentTabs.map((tab, idx) => {
            const Icon = tab.icon;
            if (tab === more)
              return (
                <button
                  key="more"
                  aria-haspopup="dialog"
                  onClick={() => {
                    setShowContent(true);
                    drawer.current?.showModal();
                  }}
                  className="flex flex-col items-center justify-center gap-0.5 text-gray-600 text-[11px]"
                >
                  <Menu size={20} />
                  Thêm
                </button>
              );
            const isActive =
              location.pathname === tab.to ||
              (tab.to === "/tim-kiem" &&
                (location.pathname === "/tim-phong" ||
                  location.pathname === "/tim-kiem")) ||
              (tab.to === "/lich-hen" &&
                location.pathname.startsWith("/lich-hen"));
            return (
              <Link
                key={`${tab.to}-${idx}`}
                to={tab.to}
                aria-current={isActive ? "page" : undefined}
                aria-label={tab.label}
                className={`flex flex-col items-center justify-center gap-0.5 transition-all relative tap-bounce select-none min-h-[48px] py-1 ${
                  isActive
                    ? "text-[#00a854]"
                    : "text-gray-500 hover:text-gray-800"
                }`}
              >
                <div className="relative flex items-center justify-center">
                  <Icon
                    className={`w-5 h-5 transition-transform duration-200 ${isActive ? "scale-110 stroke-[2.5px]" : "stroke-[1.75px]"}`}
                  />
                  {tab.badge !== undefined && tab.badge > 0 && (
                    <span className="absolute -top-1.5 -right-2.5 min-w-4 h-4 px-1 bg-rose-600 text-white text-[9px] font-black rounded-full flex items-center justify-center ring-2 ring-white shadow-xs animate-pulse">
                      {tab.badge > 99 ? "99+" : tab.badge}
                    </span>
                  )}
                </div>
                <span
                  className={`text-[10.5px] transition-all tracking-tight ${isActive ? "font-black text-[#00a854]" : "font-medium"}`}
                >
                  {tab.label}
                </span>
                {isActive && (
                  <span className="absolute bottom-1 w-1 h-1 bg-[#00a854] rounded-full" />
                )}
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
};
