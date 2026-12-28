import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import {
  User,
  UserRole,
  OwnerApplication,
  Building,
  Room,
  RoommatePost,
  
  MarketplaceItem,
  NotificationItem,
  BookingRequest,
  ReportItem,
  SubscriptionPlanId,
  SubscriptionPlan,
  PaymentMethod,
  PaymentTransaction,
  OwnerSubscription,
} from '../types';
import {
  K23Wallet,
  K23WalletTransaction,
  getWallet,
  depositWalletXu,
  spendWalletXu,
  getWalletTransactions,
} from '../lib/api/k23Wallet';
import { initialUsers } from '../data/demoUsers';
import { signOut } from '../lib/api/auth';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { logoutAuth } from '../lib/authService';
import { resolveUserIdToUuid } from '../lib/demoAliases';
import { syncUserToSupabase } from '../lib/supabaseAuthSync';
import {
  fetchRoomsFromSupabase,
  fetchBuildingsFromSupabase,
  fetchRoommatesFromSupabase,
  fetchMarketplaceItemsFromSupabase,
  syncRoomToSupabase,
  syncRoommatePostToSupabase,
} from '../lib/supabaseDataService';
import { toggleSaveRoom as apiToggleSaveRoom, getSavedRooms } from '../lib/api/rooms';
import { getMyOwnerApplication } from '../lib/api/ownerUpgrade';
import {
  blockUser as apiBlockUser,
  unblockUser as apiUnblockUser,
  fetchBlockedUsers as apiFetchBlockedUsers,
  hideMarketplaceItem as apiHideMarketplaceItem,
  unhideMarketplaceItem as apiUnhideMarketplaceItem,
  fetchHiddenItemIds as apiFetchHiddenItemIds,
  fetchHiddenItems as apiFetchHiddenItems,
  BlockedUserRecord,
  HiddenItemRecord,
} from '../lib/api/blocksAndHides';
import { onAutoModerationTriggered } from '../lib/api/reports';
import { isAdminIdentifier, isPermittedAdmin } from '../lib/security/sessionIntegrity';
import { isTargetDeletedRoom } from '../lib/roomSearch';
import { isTargetDeletedMarketplaceItem } from '../lib/marketplaceFilter';
import {
  FREE_LISTING_QUOTA,
  LISTING_PLANS,
  normalizeListingPlanId,
  validateMonetizationCoupon,
  XU_TO_VND_RATE,
} from '../lib/monetizationCatalog';

export type { BlockedUserRecord, HiddenItemRecord };

export const SUBSCRIPTION_PLANS: SubscriptionPlan[] = [
  {
    id: 'free',
    name: 'Gói Miễn Phí',
    price: 0,
    priceXu: 0,
    billingType: 'free',
    period: 'Vĩnh viễn',
    roomLimit: FREE_LISTING_QUOTA,
    badge: 'Khởi đầu',
    features: [
      `Đăng miễn phí tối đa 0${FREE_LISTING_QUOTA} phòng trọ đầu tiên`,
      'Được kiểm duyệt 100% PCCC & an ninh',
      'Hộp thư tin nhắn trực tiếp với khách thuê',
      'Quản lý trạng thái phòng cơ bản',
    ],
    description: `Mỗi tài khoản chủ trọ được đăng miễn phí ${FREE_LISTING_QUOTA} phòng đầu tiên trước khi cần chọn gói.`,
  },
  ...LISTING_PLANS.map((plan) => ({
    id: plan.id as SubscriptionPlanId,
    name: plan.name,
    price: plan.priceXu * XU_TO_VND_RATE,
    priceXu: plan.priceXu,
    yearlyPriceXu: plan.yearlyPriceXu,
    billingType: plan.billingType,
    durationDays: plan.durationDays,
    freeRepostsGranted: plan.freeRepostsGranted,
    period: plan.periodLabel,
    roomLimit: plan.roomLimit === -1 ? 999 : plan.roomLimit,
    badge: plan.badge,
    popular: plan.popular,
    features: plan.features,
    description: plan.description,
  })),
];

export interface Toast {
  id: string;
  title: string;
  description?: string;
  type: 'success' | 'error' | 'info' | 'warning';
}

interface AppState {
  currentUser: User | null;
  ownerApplications: OwnerApplication[];
  rooms: Room[];
  buildings: Building[];
  roommates: RoommatePost[];
  marketplaceItems: MarketplaceItem[];
  notifications: NotificationItem[];
  savedRoomIds: string[];
  savedRoommateIds: string[];
  savedItemIds: string[];
  bookings: BookingRequest[];
  reports: ReportItem[];
  toasts: Toast[];

  // Payment & Subscription
  ownerSubscription: OwnerSubscription;
  paymentTransactions: PaymentTransaction[];
  plans: SubscriptionPlan[];
  upgradeSubscription: (planId: SubscriptionPlanId, method: PaymentMethod, amount: number) => PaymentTransaction;
  cancelSubscription: () => void;
  boostRoom: (roomId: string, days: number, boostTitle: string, amount: number, method: PaymentMethod) => PaymentTransaction;
  validateCoupon: (code: string) => { valid: boolean; discountPercent: number; message: string };

  // Auth & Permissions
  setCurrentUser: (user: User | null) => void;
  loginAsRole: (role: UserRole) => void;
  loginWithPhone: (phone: string, roleHint?: UserRole, nameHint?: string, emailHint?: string) => boolean;
  loginWithSocialUser: (userData: {
    id: string;
    firebaseUid?: string;
    name: string;
    email?: string;
    phone?: string;
    role?: UserRole;
    avatarUrl?: string;
    isDemoAccount?: boolean;
    emailVerified?: boolean;
    phoneVerified?: boolean;
  }) => void;
  registerUser: (data: { name: string; phone: string; email?: string; id?: string; role?: UserRole }) => User;
  logout: () => Promise<void>;

  // Local persistence for newly created items (to survive reloads before cloud sync)
  localCreatedRooms: Room[];
  localCreatedBuildings: Building[];
  localCreatedRoommates: RoommatePost[];

  // Owner Upgrade Applications
  submitOwnerApplication: (data: {
    fullName?: string;
    organizationType?: 'personal' | 'business';
    taxOrCccdNumber?: string;
    cccdNumber: string;
    cccdIssueDate?: string;
    cccdIssuePlace?: string;
    phoneVerified?: boolean;
    permanentAddress?: string;
    phone?: string;
    email?: string;
    cccdFrontUrl?: string;
    cccdBackUrl?: string;
    portraitWithCccdUrl?: string;
    businessDocUrl?: string;
    bankName?: string;
    bankAccountNumber?: string;
    bankAccountName?: string;
    buildingName: string;
    address: string;
    district: string;
    totalRooms: number;
    legalDocsNote?: string;
  }) => string;
  approveOwnerApplication: (applicationId: string) => void;
  rejectOwnerApplication: (applicationId: string, reason: string) => void;
  requestInfoOwnerApplication: (applicationId: string, reason: string) => void;

  // Saved toggles
  toggleSaveRoom: (roomId: string) => Promise<boolean>;
  toggleSaveRoommate: (id: string) => Promise<boolean>;
  toggleSaveItem: (id: string) => Promise<boolean>;
  syncSavedRooms: (userId: string) => Promise<void>;

  // User Blocking & Hidden Items
  blockedUserIds: string[];
  hiddenItemIds: string[];
  blockedUsersDetailed: BlockedUserRecord[];
  hiddenItemsDetailed: HiddenItemRecord[];
  blockUser: (targetUserId: string, targetUserName?: string) => Promise<void>;
  unblockUser: (targetUserId: string) => Promise<void>;
  isUserBlocked: (targetUserId: string) => boolean;
  hideItem: (targetItemId: string, targetItemTitle?: string) => Promise<void>;
  unhideItem: (targetItemId: string) => Promise<void>;
  isItemHidden: (targetItemId: string) => boolean;
  syncBlocksAndHides: (userId: string) => Promise<void>;

  // Room & Building management
  addBuilding: (building: Omit<Building, 'id'> & { id?: string }) => string;
  updateBuilding: (buildingId: string, updates: Partial<Building>) => void;
  removeBuilding: (id: string) => void;
  addRoom: (room: Omit<Room, 'id' | 'views' | 'savedCount' | 'createdAt'>) => string;
  removeRoom: (id: string) => void;
  updateRoom: (roomId: string, updates: Partial<Room>) => void;
  updateRoomStatus: (roomId: string, status: Room['status']) => void;
  approveRoom: (roomId: string) => void;
  rejectRoom: (roomId: string, reason: string) => void;

  // Community & Marketplace
  addRoommatePost: (
    post: Omit<RoommatePost, 'id' | 'createdAt'> & { id?: string },
    options?: { skipRemoteSync?: boolean }
  ) => string;
  removeRoommatePost: (id: string) => void;
  // Bộ nhớ đệm hiển thị: chỉ cập nhật bằng dữ liệu máy chủ đã xác nhận
  upsertMarketplaceItem: (item: MarketplaceItem) => void;
  removeMarketplaceItem: (id: string) => void;
  approveMarketplaceItem: (itemId: string) => void;
  rejectMarketplaceItem: (itemId: string, reason: string) => void;
  autoModerateMarketplaceItem: (itemId: string, ownerId?: string) => void;
  marketplaceLoadError: string | null;
  refreshMarketplaceItems: () => Promise<void>;

  // Bookings
  createBooking: (booking: Omit<BookingRequest, 'id' | 'createdAt' | 'status'>) => string;
  updateBookingStatus: (bookingId: string, status: BookingRequest['status'], note?: string) => void;

  // Reports
  addReport: (report: Omit<ReportItem, 'id' | 'createdAt' | 'status'>) => string;
  resolveReport: (reportId: string, action: 'hide_listing' | 'dismiss') => void;

  // Notifications
  markNotificationRead: (id: string) => void;
  markChatNotificationsRead: (conversationIdOrUrl: string) => void;
  markAllNotificationsRead: () => void;

  // Toast
  showToast: (title: string, description?: string, type?: Toast['type']) => void;
  removeToast: (id: string) => void;

  // Trọ Xinh Xu & Ví Chủ Trọ
  wallet: K23Wallet;
  walletTransactions: K23WalletTransaction[];
  fetchWallet: (ownerId?: string) => Promise<void>;
  syncWalletFromServer: (wallet: K23Wallet, transactions?: K23WalletTransaction[]) => void;
  depositXu: (amountVnd: number, gateway?: string) => Promise<{ success: boolean; realXu: number; bonusXu: number }>;
  spendXu: (amountXu: number, reason: string, referenceId?: string) => Promise<boolean>;
  grantDemoXu: (amountXu?: number) => void;

  // Supabase Cloud Sync
  roomLoadState: 'loading' | 'ready' | 'error';
  fetchInitialCloudData: () => Promise<void>;

  // Debug & Reset
  resetAllData: () => void;
}

const isDev = Boolean(import.meta.env?.DEV);

let logoutInFlight: Promise<void> | null = null;

async function toggleListing(kind: 'roommate' | 'marketplace', id: string): Promise<boolean> {
  const {currentUser, showToast} = useAppStore.getState();
  if (!currentUser) {
    showToast('Vui lòng đăng nhập', 'Bạn cần đăng nhập để lưu bài đăng', 'warning');
    return false;
  }
  const field = kind === 'roommate' ? 'savedRoommateIds' : 'savedItemIds';
  const key = currentUser.id + ':' + kind + ':' + id;
  const saved = useAppStore.getState()[field].includes(id);
  if (pendingSaves.has(key)) return saved;
  pendingSaves.add(key);
  try {
    const user_id = await resolveUserIdToUuid(currentUser.id);
    if (!user_id) throw new Error('Không tìm thấy hồ sơ');
    const row = { user_id, kind, listing_id: id };
    const table = supabase.from('saved_listings');
    const {error} = await (saved ? table.delete().match(row) : table.insert(row)).select('listing_id').single();
    if (error) throw error;
    if (useAppStore.getState().currentUser?.id !== currentUser.id) return false;
    const rest = useAppStore.getState()[field].filter(item => item !== id);
    useAppStore.setState({ [field]: saved ? rest : [id, ...rest] });
    showToast(saved ? 'Đã bỏ lưu' : 'Đã lưu bài đăng', '', 'success');
    return !saved;
  } catch {
    if (useAppStore.getState().currentUser?.id === currentUser.id) showToast('Không thể lưu bài đăng', 'Vui lòng thử lại.', 'error');
    return saved;
  } finally {
    pendingSaves.delete(key);
  }
}

const pendingSaves = new Set<string>();

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      currentUser: null, // Default guest unauthenticated state
      ownerApplications: [],
      rooms: [],
      buildings: [],
      roommates: [],
      marketplaceItems: [],
      notifications: [],
      savedRoomIds: [],
      savedRoommateIds: [],
      savedItemIds: [],
      blockedUserIds: [],
      hiddenItemIds: [],
      blockedUsersDetailed: [],
      hiddenItemsDetailed: [],
      bookings: [],
      localCreatedRooms: [],
      localCreatedBuildings: [],
      localCreatedRoommates: [],
      marketplaceLoadError: null,
      reports: [
        {
          id: 'rep_1',
          targetId: 'room_1',
          targetTitle: 'Phòng Studio Full Đồ Ban Công Thoáng Mát',
          targetType: 'room',
          reporterName: 'Nguyễn Thùy Linh',
          reporterPhone: '0977112233',
          reason: 'Chủ nhà thu phụ phí trái quy định',
          detail: 'Chủ nhà yêu cầu đóng thêm 300k tiền dọn vệ sinh hành lang mà không báo trước trong tin đăng.',
          status: 'pending',
          createdAt: new Date(Date.now() - 2 * 86400000).toISOString(),
        },
      ],
      toasts: [],

      // Payment & Subscription Initial State
      plans: SUBSCRIPTION_PLANS,
      ownerSubscription: {
        planId: 'free',
        status: 'active',
        expiresAt: new Date(Date.now() + 365 * 86400000).toISOString(),
        autoRenew: true,
        startedAt: new Date().toISOString(),
      },
      paymentTransactions: [],

      // State Ví Xu Trọ Xinh mặc định 0 Xu (Demo Sandbox được cấp 5.500 Xu riêng khi rehydrate)
      wallet: {
        id: 'wallet_default',
        owner_id: '',
        balance_real_xu: 0,
        balance_bonus_xu: 0,
        total_xu: 0,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
      walletTransactions: [],

      fetchWallet: async (ownerIdParam?: string) => {
        const { currentUser } = get();
        const targetId = ownerIdParam || currentUser?.id;
        if (!targetId) return;
        try {
          const [w, txs] = await Promise.all([
            getWallet(targetId),
            getWalletTransactions(targetId),
          ]);
          set({
            wallet: {
              ...w,
              total_xu: (w.balance_real_xu || 0) + (w.balance_bonus_xu || 0),
            },
            walletTransactions: txs,
          });
        } catch (err) {
          console.warn('[useAppStore] fetchWallet fallback:', err);
        }
      },

      syncWalletFromServer: (wallet, transactions) => {
        set((state) => ({
          wallet: {
            ...wallet,
            total_xu: (wallet.balance_real_xu || 0) + (wallet.balance_bonus_xu || 0),
          },
          walletTransactions: transactions !== undefined ? transactions : state.walletTransactions,
        }));
      },

      depositXu: async (amountVnd: number, gateway = 'VietQR') => {
        const { currentUser, wallet, showToast } = get();
        const targetId = currentUser?.id || 'user_owner_1';
        const res = await depositWalletXu({
          ownerId: targetId,
          amountVnd,
          gateway,
        });

        const newReal = (wallet.balance_real_xu || 0) + res.realXu;
        const newBonus = (wallet.balance_bonus_xu || 0) + res.bonusXu;
        const newTotal = newReal + newBonus;

        const newTx: K23WalletTransaction = {
          id: `wtx_${Date.now()}`,
          owner_id: targetId,
          amount_real_xu: res.realXu,
          amount_bonus_xu: res.bonusXu,
          total_amount_xu: res.realXu + res.bonusXu,
          transaction_type: 'deposit',
          reason: `Nạp ${res.realXu} Xu qua ${gateway}${res.bonusXu > 0 ? ` (Tặng thêm ${res.bonusXu} Xu)` : ''}`,
          reference_id: `TX_XU_${Date.now().toString().slice(-6)}`,
          created_at: new Date().toISOString(),
        };

        set((state) => ({
          wallet: {
            ...state.wallet,
            balance_real_xu: newReal,
            balance_bonus_xu: newBonus,
            total_xu: newTotal,
            updated_at: new Date().toISOString(),
          },
          walletTransactions: [newTx, ...state.walletTransactions],
        }));

        showToast(
          'Nạp Xu thành công! 🪙',
          `Đã cộng +${res.realXu} Xu thật${res.bonusXu > 0 ? ` và +${res.bonusXu} Xu thưởng` : ''} vào ví.`,
          'success'
        );

        return res;
      },

      spendXu: async (amountXu: number, reason: string, referenceId?: string) => {
        const { currentUser, wallet, showToast } = get();
        const targetId = currentUser?.id || 'user_owner_1';

        if (wallet.total_xu < amountXu) {
          showToast(
            'Số dư Xu không đủ',
            `Bạn có ${wallet.total_xu} Xu, cần ${amountXu} Xu. Vui lòng nạp thêm Xu.`,
            'error'
          );
          return false;
        }

        // Trừ Xu thưởng trước, Xu thật sau theo quy tắc chuẩn
        let bonusDeduct = Math.min(wallet.balance_bonus_xu || 0, amountXu);
        let realDeduct = amountXu - bonusDeduct;

        const newBonus = (wallet.balance_bonus_xu || 0) - bonusDeduct;
        const newReal = (wallet.balance_real_xu || 0) - realDeduct;
        const newTotal = newReal + newBonus;

        const newTx: K23WalletTransaction = {
          id: `wtx_${Date.now()}`,
          owner_id: targetId,
          amount_real_xu: -realDeduct,
          amount_bonus_xu: -bonusDeduct,
          total_amount_xu: -amountXu,
          transaction_type: 'spend',
          reason,
          reference_id: referenceId || `TX_PAY_${Date.now().toString().slice(-6)}`,
          created_at: new Date().toISOString(),
        };

        // Đồng bộ lên Supabase nếu có
        spendWalletXu({
          ownerId: targetId,
          amountXu,
          reason,
          referenceId,
        }).catch(() => {});

        set((state) => ({
          wallet: {
            ...state.wallet,
            balance_real_xu: newReal,
            balance_bonus_xu: newBonus,
            total_xu: newTotal,
            updated_at: new Date().toISOString(),
          },
          walletTransactions: [newTx, ...state.walletTransactions],
        }));

        showToast(
          'Thanh toán bằng Xu thành công! ✨',
          `Đã trừ -${amountXu} Xu cho dịch vụ: ${reason}. Số dư còn lại: ${newTotal} Xu.`,
          'success'
        );

        return true;
      },

      grantDemoXu: (amountXu = 500) => {
        const { wallet, showToast } = get();
        const newReal = (wallet.balance_real_xu || 0) + amountXu;
        const newTotal = newReal + (wallet.balance_bonus_xu || 0);

        set((state) => ({
          wallet: {
            ...state.wallet,
            balance_real_xu: newReal,
            total_xu: newTotal,
            updated_at: new Date().toISOString(),
          },
          walletTransactions: [
            {
              id: `wtx_grant_${Date.now()}`,
              owner_id: 'user_owner_1',
              amount_real_xu: amountXu,
              amount_bonus_xu: 0,
              total_amount_xu: amountXu,
              transaction_type: 'reward',
              reason: `Cộng ${amountXu} Xu trải nghiệm hệ thống Trọ Xinh`,
              created_at: new Date().toISOString(),
            },
            ...state.walletTransactions,
          ],
        }));

        showToast('Cập nhật Xu thành công! 🎉', `Đã nạp thêm +${amountXu} Xu vào ví của bạn. Tổng số dư: ${newTotal} Xu.`, 'success');
      },

      upgradeSubscription: (planId, method, amount) => {
        const { currentUser, showToast } = get();
        const canonicalId = planId === 'free' ? 'free' : normalizeListingPlanId(planId);
        const plan = SUBSCRIPTION_PLANS.find((p) => p.id === canonicalId) || SUBSCRIPTION_PLANS[1];
        const durationDays = plan.durationDays || 30;
        const newExpiry = new Date(Date.now() + durationDays * 86400000).toISOString();

        const newTx: PaymentTransaction = {
          id: `tx_${Date.now()}`,
          userId: currentUser?.id || 'user_owner_1',
          userName: currentUser?.name || 'Chủ Trọ',
          orderId: `TRX_${Date.now().toString().slice(-6)}`,
          orderInfo: `Nâng cấp ${plan.name}`,
          amount,
          amountXu: plan.priceXu,
          method,
          status: 'success',
          planId: canonicalId as SubscriptionPlanId,
          createdAt: new Date().toISOString(),
        };

        set((state) => ({
          ownerSubscription: {
            planId: canonicalId as SubscriptionPlanId,
            status: 'active',
            expiresAt: newExpiry,
            autoRenew: plan.billingType !== 'one_time',
            startedAt: new Date().toISOString(),
          },
          paymentTransactions: [newTx, ...state.paymentTransactions],
          notifications: [
            {
              id: `notif_${Date.now()}`,
              userId: currentUser?.id || 'user_owner_1',
              title: `Kích hoạt ${plan.name} thành công! 🎉`,
              body: `Tài khoản của bạn đã sẵn sàng với hạn mức ${plan.roomLimit === 999 ? 'không giới hạn' : plan.roomLimit} phòng trọ.`,
              type: 'upgrade',
              read: false,
              ctaUrl: '/chu-tro/quan-ly-goi',
              ctaLabel: 'Quản lý gói',
              createdAt: new Date().toISOString(),
            },
            ...state.notifications,
          ],
        }));

        showToast(`Thanh toán thành công! 🎉`, `Bạn đã kích hoạt thành công ${plan.name}`, 'success');
        return newTx;
      },

      cancelSubscription: () => {
        set((state) => ({
          ownerSubscription: {
            ...state.ownerSubscription,
            autoRenew: false,
          },
        }));
        get().showToast('Đã tắt tính năng tự động gia hạn', 'Gói hiện tại sẽ duy trì đến hết chu kỳ.', 'info');
      },

      boostRoom: (roomId, days, boostTitle, amount, method) => {
        const { currentUser, rooms, showToast } = get();
        const room = rooms.find((r) => r.id === roomId);
        const boostExpiry = new Date(Date.now() + days * 86400000).toISOString();

        const newTx: PaymentTransaction = {
          id: `tx_boost_${Date.now()}`,
          userId: currentUser?.id || 'user_owner_1',
          userName: currentUser?.name || 'Chủ Trọ',
          orderId: `BST_${Date.now().toString().slice(-6)}`,
          orderInfo: `Đẩy tin "${room?.title || 'Phòng'}" (${days} ngày)`,
          amount,
          method,
          status: 'success',
          roomId,
          createdAt: new Date().toISOString(),
        };

        set((state) => ({
          rooms: state.rooms.map((r) =>
            r.id === roomId
              ? {
                  ...r,
                  isBoosted: true,
                  boostExpiresAt: boostExpiry,
                  boostBadge: 'Tin Nổi Bật',
                }
              : r
          ),
          paymentTransactions: [newTx, ...state.paymentTransactions],
          notifications: [
            {
              id: `notif_${Date.now()}`,
              userId: currentUser?.id || 'user_owner_1',
              title: `Đẩy tin phòng trọ thành công! 🚀`,
              body: `Tin đăng "${room?.title}" sẽ được ưu tiên hiển thị đầu tiên trên trang tìm kiếm trong ${days} ngày.`,
              type: 'system',
              read: false,
              ctaUrl: `/phong/${roomId}`,
              ctaLabel: 'Xem tin phòng',
              createdAt: new Date().toISOString(),
            },
            ...state.notifications,
          ],
        }));

        showToast('Đẩy tin thành công! 🚀', `Tin đăng của bạn đã được đưa lên vị trí nổi bật`, 'success');
        return newTx;
      },

      validateCoupon: (code: string) => {
        return validateMonetizationCoupon(code);
      },

      setCurrentUser: (user) => {
        if (user) {
          const isSuperAdmin = isAdminIdentifier(user.email, user.phone);
          const isLandlord = user.email?.toLowerCase() === 'phuonglinh832005@gmail.com';
          if (isSuperAdmin) {
            user.role = 'admin';
          } else if (isLandlord) {
            user.role = 'owner';
            user.ownerApplicationStatus = 'approved';
          }
        }
        set({ currentUser: user, ownerApplications: user && user.id === get().currentUser?.id ? get().ownerApplications : [] });
      },

      loginAsRole: (role) => {
        if (role === 'guest') {
          set({ currentUser: null });
          get().showToast('Đã chuyển sang chế độ Khách (chưa đăng nhập)', '', 'info');
          return;
        }
        const normalizedRole = role === 'renter' ? 'user' : role;
        const user = initialUsers.find((u) => u.role === normalizedRole) || initialUsers[0];
        set({ currentUser: { ...user, role: normalizedRole } });
        get().showToast(
          `Đăng nhập thành công với vai trò ${normalizedRole.toUpperCase()}`,
          `Chào mừng ${user.name}!`,
          'success'
        );
      },

      loginWithPhone: (phone, roleHint, nameHint, emailHint) => {
        const found = initialUsers.find((u) => u.phone === phone);
        if (found) {
          set({ currentUser: found });
          syncUserToSupabase({
            id: found.id,
            name: found.name,
            phone: found.phone,
            email: found.email,
            role: found.role as any,
            avatar_url: found.avatarUrl,
          });
          get().syncSavedRooms(found.id);
          get().syncBlocksAndHides(found.id);
          get().showToast(`Đăng nhập thành công`, `Chào mừng trở lại, ${found.name}!`, 'success');
          return true;
        }
        const targetRole: 'user' | 'owner' | 'admin' = roleHint === 'owner' ? 'owner' : roleHint === 'admin' ? 'admin' : 'user';
        const newUser: User = {
          id: `user_${Date.now()}`,
          name: nameHint || 'Người Dùng Trọ Xinh',
          phone,
          email: emailHint,
          role: targetRole,
          avatarUrl: '/images/user-avatar.jpg',
          verified: true,
          ownerApplicationStatus: targetRole === 'owner' ? 'approved' : 'none',
          createdAt: new Date().toISOString(),
        };
        set({ currentUser: newUser });
        syncUserToSupabase({
          id: newUser.id,
          name: newUser.name,
          phone: newUser.phone,
          email: newUser.email,
          role: newUser.role as any,
          avatar_url: newUser.avatarUrl,
        });
        get().syncSavedRooms(newUser.id);
        get().syncBlocksAndHides(newUser.id);
        get().showToast(`Đăng nhập thành công`, `Chào mừng bạn đến với Trọ Xinh!`, 'success');
        return true;
      },

      loginWithSocialUser: (userData) => {
        // Demo identities keep their assigned role even if profile contact fields change.
        const demoOwner = userData.firebaseUid === 'demo_owner_troxinh';
        const demoRenter = userData.firebaseUid === 'demo_renter_troxinh';
        const isSuperAdmin = !demoOwner && !demoRenter && isAdminIdentifier(userData.email, userData.phone);
        const isLandlord = userData.email?.toLowerCase() === 'phuonglinh832005@gmail.com';
        const userRole: 'user' | 'owner' | 'admin' = demoOwner ? 'owner' : demoRenter ? 'user' : isSuperAdmin ? 'admin' : (isLandlord || userData.role === 'owner' ? 'owner' : userData.role === 'admin' ? 'admin' : 'user');
        const userObj: User = {
          id: userData.id,
          firebaseUid: userData.firebaseUid,
          isDemoAccount: userData.isDemoAccount,
          name: isSuperAdmin ? (userData.name && userData.name !== 'Người dùng Trọ Xinh' ? userData.name : 'Quản Trị Viên (Quân)') : (userData.name || 'Người Dùng Trọ Xinh'),
          email: userData.email,
          phone: userData.phone,
          role: userRole,
          avatarUrl: userData.avatarUrl || '/images/user-avatar.jpg',
          verified: true,
          emailVerified: userData.emailVerified,
          phoneVerified: userData.phoneVerified,
          ownerApplicationStatus: (isLandlord || userRole === 'owner') ? 'approved' : 'none',
          createdAt: new Date().toISOString(),
        };
        const sameSession = get().currentUser?.id === userObj.id;
        set(state => state.currentUser?.id === userObj.id ? { currentUser: userObj } :
          { currentUser: userObj, savedRoomIds: [], savedRoommateIds: [], savedItemIds: [], notifications: [] });
        get().syncSavedRooms(userObj.id);
        get().syncBlocksAndHides(userObj.id);
        if (!sameSession) get().showToast('Đăng nhập thành công! ✨', `Chào mừng ${userObj.name} quay lại.`, 'success');
      },

      registerUser: ({ name, phone, email, id, role }) => {
        const targetRole: 'user' | 'owner' | 'admin' = role === 'owner' ? 'owner' : role === 'admin' ? 'admin' : 'user';
        const newUser: User = {
          id: id || `user_${Date.now()}`,
          name,
          phone,
          email,
          role: targetRole,
          avatarUrl: '/images/user-avatar.jpg',
          verified: true,
          ownerApplicationStatus: targetRole === 'owner' ? 'pending' : 'none',
          createdAt: new Date().toISOString(),
        };
        set({ currentUser: newUser });
        syncUserToSupabase({
          id: newUser.id,
          name: newUser.name,
          phone: newUser.phone,
          email: newUser.email,
          role: targetRole,
          avatar_url: newUser.avatarUrl,
        });
        get().syncSavedRooms(newUser.id);
        get().syncBlocksAndHides(newUser.id);
        get().showToast(
          'Đăng ký tài khoản thành công! 🎉',
          `Chào mừng ${name} gia nhập cộng đồng Trọ Xinh.`,
          'success'
        );
        return newUser;
      },

      logout: async () => {
        if (logoutInFlight) {
          return logoutInFlight;
        }

        logoutInFlight = (async () => {
          set({
            currentUser: null,
            ownerApplications: [],
            savedRoomIds: [],
            savedRoommateIds: [],
            savedItemIds: [],
            bookings: [],
          });

          try {
            await Promise.allSettled([
              logoutAuth(),
              signOut().catch(() => {}),
            ]);
          } finally {
            set({
              currentUser: null,
              savedRoomIds: [],
              savedRoommateIds: [],
              savedItemIds: [],
              bookings: [],
            });
            logoutInFlight = null;
            if (typeof window !== 'undefined') {
              window.location.href = '/';
            }
          }
        })();

        return logoutInFlight;
      },

      // OWNER UPGRADE WORKFLOW
      submitOwnerApplication: (data) => {
        const { currentUser } = get();
        const existingApp = get().ownerApplications.find(
          (a) => a.userId === currentUser?.id || (currentUser?.id && a.id === `app_${currentUser.id}`)
        );
        const appId = existingApp ? existingApp.id : `app_${Date.now()}`;
        const newApp: OwnerApplication = {
          id: appId,
          userId: currentUser?.id || 'user_guest',
          userName: data.fullName || currentUser?.name || 'Khách',
          userPhone: data.phone || currentUser?.phone || '0987654321',
          userEmail: data.email || currentUser?.email,
          fullName: data.fullName || currentUser?.name,
          organizationType: data.organizationType || 'personal',
          taxOrCccdNumber: data.taxOrCccdNumber || data.cccdNumber,
          cccdNumber: data.cccdNumber,
          cccdIssueDate: data.cccdIssueDate,
          cccdIssuePlace: data.cccdIssuePlace,
          phoneVerified: data.phoneVerified ?? true,
          permanentAddress: data.permanentAddress || data.address,
          cccdFrontUrl: data.cccdFrontUrl,
          cccdBackUrl: data.cccdBackUrl,
          portraitWithCccdUrl: data.portraitWithCccdUrl,
          businessDocUrl: data.businessDocUrl,
          bankName: data.bankName,
          bankAccountNumber: data.bankAccountNumber,
          bankAccountName: data.bankAccountName,
          buildingName: data.buildingName,
          address: data.address,
          district: data.district,
          totalRooms: data.totalRooms,
          legalDocsNote: data.legalDocsNote,
          status: 'pending',
          createdAt: new Date().toISOString(),
        };

        const applicantNotif = {
          id: `notif_${Date.now()}_applicant`,
          userId: currentUser?.id || 'user_guest',
          type: 'upgrade' as const,
          title: 'Hồ sơ nâng cấp Chủ Trọ đã được gửi! ⏳',
          body: `Hồ sơ đăng ký cơ sở "${data.buildingName}" (${data.totalRooms || 1} phòng) đã được gửi đến Ban Quản Trị để thẩm định trong 24h.`,
          read: false,
          actionLink: '/nang-cap-chu-tro/trang-thai',
          createdAt: new Date().toISOString(),
        };

        const adminNotif = {
          id: `notif_${Date.now()}_admin`,
          userId: 'admin',
          type: 'system' as const,
          title: 'Hồ sơ đăng ký Chủ Trọ mới cần duyệt! 🏢',
          body: `Khách thuê ${data.fullName || currentUser?.name || 'Khách'} vừa gửi đơn đăng ký làm Chủ trọ cơ sở "${data.buildingName}" (${data.totalRooms || 1} phòng).`,
          read: false,
          actionLink: '/quan-tri/duyet-chu-tro',
          createdAt: new Date().toISOString(),
        };

        set((state) => {
          const filtered = state.ownerApplications.filter((a) => a.id !== appId && a.userId !== (currentUser?.id || ''));
          return {
            ownerApplications: [newApp, ...filtered],
            currentUser: state.currentUser
              ? { ...state.currentUser, ownerApplicationStatus: 'pending', ownerApplicationReason: undefined }
              : null,
            notifications: [applicantNotif, adminNotif, ...state.notifications],
          };
        });

        get().showToast(
          'Đã gửi hồ sơ nâng cấp thành công!',
          'Hồ sơ đã chuyển đến Admin web. Ban Quản Trị sẽ thẩm định trong vòng 24h.',
          'success'
        );
        return appId;
      },

      approveOwnerApplication: (applicationId) => {
        set((state) => {
          const app = state.ownerApplications.find((a) => a.id === applicationId);
          const updatedApps = state.ownerApplications.map((a) =>
            a.id === applicationId ? { ...a, status: 'approved' as const, reviewedAt: new Date().toISOString() } : a
          );

          // Update current user if matching
          let updatedUser = state.currentUser;
          if (updatedUser && app && (updatedUser.id === app.userId || updatedUser.id === 'user_renter_1' || updatedUser.role !== 'admin')) {
            updatedUser = { ...updatedUser, role: 'owner', ownerApplicationStatus: 'approved' };
          }

          const renterNotif = {
            id: `notif_${Date.now()}_approved_renter`,
            userId: app?.userId || 'user_renter_1',
            type: 'owner_approved' as const,
            title: 'Hồ sơ Chủ trọ đã được duyệt! 🎉',
            body: `Chúc mừng bạn đã được duyệt trở thành Đối Tác Chủ Trọ của Trọ Xinh. Nhấn bên dưới để chuyển sang giao diện Chủ trọ.`,
            read: false,
            actionLink: '/chu-tro',
            ctaLabel: 'Chuyển sang giao diện Chủ trọ',
            ctaUrl: '/chu-tro',
            actionType: 'switch_to_owner',
            createdAt: new Date().toISOString(),
          };

          const adminNotif = {
            id: `notif_${Date.now()}_approved_admin`,
            userId: 'admin',
            type: 'system' as const,
            title: 'Đã phê duyệt Đối Tác Chủ Trọ thành công 🏢',
            body: `Hồ sơ đăng ký của ${app?.userName || 'người dùng'} đã được phê duyệt và cấp quyền Chủ Trọ chính thức.`,
            read: false,
            actionLink: '/quan-tri/duyet-chu-tro',
            createdAt: new Date().toISOString(),
          };

          let updatedBuildings = state.buildings;
          if (app && app.buildingName) {
            const hasBuilding = state.buildings.some(
              (b) => b.ownerId === app.userId || b.name.toLowerCase() === app.buildingName.toLowerCase()
            );
            if (!hasBuilding) {
              const newBuilding: Building = {
                id: `bld_${app.userId || Date.now()}`,
                ownerId: app.userId || 'user_owner_1',
                ownerName: app.fullName || app.userName || 'Chủ Trọ',
                ownerPhone: app.userPhone || '0987654321',
                ownerAvatar: '/images/user-avatar.jpg',
                name: app.buildingName,
                address: app.address || 'Số 18 Ngõ 165 Cầu Giấy, P. Dịch Vọng',
                district: app.district || 'Quận Cầu Giấy',
                city: 'Hà Nội',
                totalRooms: app.totalRooms || 12,
                availableRooms: app.totalRooms || 12,
                amenities: [
                  'Wifi tốc độ cao',
                  'Bảo vệ 24/7',
                  'Khóa vân tay',
                  'Thang máy',
                  'Nhà để xe rộng',
                  'Camera an ninh',
                ],
                images: [
                  'https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?w=800&auto=format&fit=crop&q=80',
                  'https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?w=800&auto=format&fit=crop&q=80',
                ],
                verifiedBadge: true,
                rating: 5.0,
                reviewCount: 0,
                description:
                  app.legalDocsNote || 'Tòa nhà quản lý chính chủ trên Trọ Xinh.',
                geo: { lat: 21.0333, lng: 105.7937 },
                nearbyUniversities: [
                  { name: 'ĐH Quốc Gia Hà Nội', distanceKm: 0.5 },
                  { name: 'ĐH Sư Phạm Hà Nội', distanceKm: 0.6 },
                ],
              };
              updatedBuildings = [newBuilding, ...state.buildings];
            }
          }

          return {
            ownerApplications: updatedApps,
            currentUser: updatedUser,
            buildings: updatedBuildings,
            notifications: [renterNotif, adminNotif, ...state.notifications],
          };
        });

        get().showToast(
          'Phê duyệt nâng cấp thành công! 🏢',
          'Người dùng đã được cấp quyền Chủ Trọ chính thức và nhận thông báo.',
          'success'
        );
      },

      rejectOwnerApplication: (applicationId, reason) => {
        set((state) => {
          const app = state.ownerApplications.find((a) => a.id === applicationId);
          const updatedApps = state.ownerApplications.map((a) =>
            a.id === applicationId
              ? {
                  ...a,
                  status: 'rejected' as const,
                  rejectionReason: reason,
                  reviewedAt: new Date().toISOString(),
                }
              : a
          );

          let updatedUser = state.currentUser;
          if (updatedUser && app && updatedUser.id === app.userId) {
            updatedUser = { ...updatedUser, ownerApplicationStatus: 'rejected', ownerApplicationReason: reason };
          }

          const renterNotif = {
            id: `notif_${Date.now()}_rejected_renter`,
            userId: app?.userId || 'user_renter_1',
            type: 'owner_rejected' as const,
            title: 'Hồ sơ nâng cấp Chủ Trọ chưa được duyệt ❌',
            body: `Lý do: ${reason}. Vui lòng cập nhật lại thông tin và gửi lại hồ sơ.`,
            read: false,
            actionLink: '/dang-ky-chu-tro',
            ctaLabel: 'Cập nhật ngay',
            ctaUrl: '/dang-ky-chu-tro',
            createdAt: new Date().toISOString(),
          };

          const adminNotif = {
            id: `notif_${Date.now()}_rejected_admin`,
            userId: 'admin',
            type: 'system' as const,
            title: 'Đã từ chối đơn đăng ký Chủ Trọ',
            body: `Bạn đã từ chối đơn của ${app?.userName || 'người dùng'}. Lý do: ${reason}`,
            read: false,
            actionLink: '/quan-tri/duyet-chu-tro',
            createdAt: new Date().toISOString(),
          };

          return {
            ownerApplications: updatedApps,
            currentUser: updatedUser,
            notifications: [renterNotif, adminNotif, ...state.notifications],
          };
        });

        get().showToast('Đã từ chối hồ sơ nâng cấp', `Lý do: ${reason}`, 'warning');
      },

      requestInfoOwnerApplication: (applicationId, reason) => {
        set((state) => {
          const app = state.ownerApplications.find((a) => a.id === applicationId);
          const updatedApps = state.ownerApplications.map((a) =>
            a.id === applicationId
              ? {
                  ...a,
                  status: 'needs_info' as const,
                  rejectionReason: reason,
                  reviewedAt: new Date().toISOString(),
                }
              : a
          );

          let updatedUser = state.currentUser;
          if (updatedUser && app && (updatedUser.id === app.userId || updatedUser.id === 'user_renter_1' || updatedUser.role !== 'admin')) {
            updatedUser = { ...updatedUser, ownerApplicationStatus: 'needs_info', ownerApplicationReason: reason };
          }

          const renterNotif = {
            id: `notif_${Date.now()}_needs_info_renter`,
            userId: app?.userId || 'user_renter_1',
            type: 'needs_info' as const,
            title: 'Cần bổ sung thông tin',
            body: `Ban Quản Trị Trọ Xinh yêu cầu bạn bổ sung thông tin hồ sơ Chủ trọ: "${reason}". Vui lòng cập nhật để tiếp tục xét duyệt.`,
            read: false,
            actionLink: '/dang-ky-chu-tro',
            ctaLabel: 'Cập nhật ngay',
            ctaUrl: '/dang-ky-chu-tro',
            actionType: 'update_owner_application',
            createdAt: new Date().toISOString(),
          };

          const adminNotif = {
            id: `notif_${Date.now()}_needs_info_admin`,
            userId: 'admin',
            type: 'system' as const,
            title: 'Đã gửi yêu cầu bổ sung thông tin Chủ trọ ⚠️',
            body: `Đã gửi yêu cầu bổ sung thông tin cho ${app?.userName || 'người dùng'}. Lý do: ${reason}`,
            read: false,
            actionLink: '/quan-tri/duyet-chu-tro',
            createdAt: new Date().toISOString(),
          };

          return {
            ownerApplications: updatedApps,
            currentUser: updatedUser,
            notifications: [renterNotif, adminNotif, ...state.notifications],
          };
        });

        get().showToast('Đã gửi yêu cầu bổ sung thông tin', `Thông báo đã được đẩy về phía người đăng ký.`, 'info');
      },

      toggleSaveRoom: async (roomId) => {
        const { currentUser, showToast } = get();
        if (!currentUser) {
          showToast('Vui lòng đăng nhập', 'Bạn cần đăng nhập để lưu phòng trọ yêu thích', 'warning');
          return false;
        }
        const key = currentUser.id + ':' + roomId;
        if (pendingSaves.has(key)) return get().savedRoomIds.includes(roomId);
        pendingSaves.add(key);
        try {
          const saved = await apiToggleSaveRoom(currentUser.id, roomId);
          if (get().currentUser?.id !== currentUser.id) return false;
          const rest = get().savedRoomIds.filter(id => id !== roomId);
          set({ savedRoomIds: saved ? [roomId, ...rest] : rest });
          showToast(saved ? 'Đã lưu phòng thành công ❤️' : 'Đã xóa khỏi danh sách lưu', '', 'success');
          return saved;
        } catch {
          if (get().currentUser?.id === currentUser.id) showToast('Không thể lưu phòng', 'Vui lòng thử lại.', 'error');
          return get().savedRoomIds.includes(roomId);
        } finally {
          pendingSaves.delete(key);
        }
      },

      toggleSaveRoommate: id => toggleListing('roommate', id),
      toggleSaveItem: id => toggleListing('marketplace', id),

      syncSavedRooms: async (userId) => {
        const profileId = await resolveUserIdToUuid(userId);
        if (!profileId || get().currentUser?.id !== userId) return;
        const listings = supabase.from('saved_listings').select('kind,listing_id').eq('user_id', profileId)
          .then(({data, error}) => {
            if (error || !data || get().currentUser?.id !== userId) return;
            set({
              savedRoommateIds: data.filter(row => row.kind === 'roommate').map(row => row.listing_id),
              savedItemIds: data.filter(row => row.kind === 'marketplace').map(row => row.listing_id),
            });
          });

        try {
          const rooms = await getSavedRooms(userId);
          const ids = rooms.filter(Boolean).map((r: any) => r.id);
          if (get().currentUser?.id === userId) set({ savedRoomIds: ids });
        } catch (err) {
          console.warn('[syncSavedRooms] Lỗi tải phòng đã lưu:', err);
        }
        await listings;
      },

      blockUser: async (targetUserId, targetUserName) => {
        const { blockedUserIds, showToast, currentUser } = get();
        if (!targetUserId) return;
        if (blockedUserIds.includes(targetUserId)) {
          showToast('Người dùng này đã nằm trong danh sách chặn', '', 'info');
          return;
        }

        // Cập nhật lạc quan (optimistic) trên state
        set({ blockedUserIds: [...blockedUserIds, targetUserId] });
        showToast(
          'Đã chặn liên hệ thành công',
          `Bạn và ${targetUserName || 'người dùng này'} sẽ không thể gửi tin nhắn cho nhau.`,
          'warning'
        );

        // Lưu bền vững vào Supabase
        try {
          const res = await apiBlockUser(targetUserId);
          if (!res.success && res.error) {
            console.warn('[blockUser] Lưu Supabase:', res.error);
          }
          if (currentUser?.id) {
            const list = await apiFetchBlockedUsers(currentUser.id);
            set({ blockedUsersDetailed: list });
          }
        } catch (err) {
          console.warn('[blockUser] Lỗi khi đồng bộ Supabase:', err);
        }
      },

      unblockUser: async (targetUserId) => {
        const { blockedUserIds, blockedUsersDetailed, showToast } = get();
        if (!targetUserId) return;

        set({
          blockedUserIds: blockedUserIds.filter((id) => id !== targetUserId),
          blockedUsersDetailed: blockedUsersDetailed.filter((u) => u.blocked_id !== targetUserId),
        });
        showToast('Đã bỏ chặn người dùng', 'Bạn có thể tiếp tục liên hệ bình thường.', 'success');

        try {
          await apiUnblockUser(targetUserId);
        } catch (err) {
          console.warn('[unblockUser] Lỗi khi đồng bộ Supabase:', err);
        }
      },

      isUserBlocked: (targetUserId) => {
        if (!targetUserId) return false;
        return get().blockedUserIds.includes(targetUserId);
      },

      hideItem: async (targetItemId, targetItemTitle) => {
        const { hiddenItemIds, showToast, currentUser } = get();
        if (!targetItemId) return;
        if (hiddenItemIds.includes(targetItemId)) {
          showToast('Tin này đã được ẩn khỏi danh sách của bạn', '', 'info');
          return;
        }

        // Cập nhật lạc quan (optimistic) trên state
        set({ hiddenItemIds: [...hiddenItemIds, targetItemId] });
        showToast(
          'Đã ẩn tin đăng',
          `"${targetItemTitle || 'Tin đăng'}" sẽ không còn xuất hiện trong danh sách của bạn.`,
          'info'
        );

        try {
          const res = await apiHideMarketplaceItem(targetItemId);
          if (!res.success && res.error) {
            console.warn('[hideItem] Lưu Supabase:', res.error);
          }
          if (currentUser?.id) {
            const list = await apiFetchHiddenItems(currentUser.id);
            set({ hiddenItemsDetailed: list });
          }
        } catch (err) {
          console.warn('[hideItem] Lỗi khi đồng bộ Supabase:', err);
        }
      },

      unhideItem: async (targetItemId) => {
        const { hiddenItemIds, hiddenItemsDetailed, showToast } = get();
        if (!targetItemId) return;

        set({
          hiddenItemIds: hiddenItemIds.filter((id) => id !== targetItemId),
          hiddenItemsDetailed: hiddenItemsDetailed.filter((i) => i.item_id !== targetItemId),
        });
        showToast('Đã bỏ ẩn tin đăng', 'Tin đăng sẽ xuất hiện trở lại trong danh sách.', 'success');

        try {
          await apiUnhideMarketplaceItem(targetItemId);
        } catch (err) {
          console.warn('[unhideItem] Lỗi khi đồng bộ Supabase:', err);
        }
      },

      isItemHidden: (targetItemId) => {
        if (!targetItemId) return false;
        return get().hiddenItemIds.includes(targetItemId);
      },

      syncBlocksAndHides: async (userId) => {
        if (!userId) return;
        try {
          const [blockedUsers, hiddenIds, hiddenItems] = await Promise.all([
            apiFetchBlockedUsers(userId),
            apiFetchHiddenItemIds(userId),
            apiFetchHiddenItems(userId),
          ]);

          const blockedIds = blockedUsers.map((b) => b.blocked_id);
          set({
            blockedUserIds: Array.from(new Set([...get().blockedUserIds, ...blockedIds])),
            blockedUsersDetailed: blockedUsers,
            hiddenItemIds: Array.from(new Set([...get().hiddenItemIds, ...hiddenIds])),
            hiddenItemsDetailed: hiddenItems,
          });
        } catch (err) {
          console.warn('[syncBlocksAndHides] Lỗi đồng bộ Supabase:', err);
        }
      },

      addBuilding: (data) => {
        const newId = data.id || `bld_${Date.now()}`;
        const newBuilding: Building = {
          ...data,
          id: newId,
          rating: 5.0,
          reviewCount: 0,
          verifiedBadge: false,
          geo: data.geo || { lat: 21.0333, lng: 105.7937 },
        };
        set((state) => ({
          buildings: [newBuilding, ...state.buildings.filter((b) => b.id !== newId)],
          localCreatedBuildings: [newBuilding, ...state.localCreatedBuildings.filter((b) => b.id !== newId)],
        }));
        get().showToast('Tạo hồ sơ tòa nhà thành công!', 'Hồ sơ đã được gửi để kiểm duyệt', 'success');
        return newId;
      },

      updateBuilding: (buildingId, updates) => {
        set((state) => ({
          buildings: state.buildings.map((b) => (b.id === buildingId ? { ...b, ...updates } : b)),
          localCreatedBuildings: state.localCreatedBuildings.map((b) => (b.id === buildingId ? { ...b, ...updates } : b)),
        }));
        get().showToast('Cập nhật hồ sơ tòa nhà thành công!', 'Thông tin tòa nhà đã được lưu lại', 'success');
      },

      removeBuilding: (id) => {
        set((state) => ({
          buildings: state.buildings.filter((b) => b.id !== id),
          localCreatedBuildings: state.localCreatedBuildings.filter((b) => b.id !== id),
        }));
        // TODO: Call API to delete building if needed
        get().showToast('Đã xóa tòa nhà', 'Tòa nhà đã được xóa khỏi hệ thống', 'success');
      },

      addRoom: (data) => {
        const newId = `room_${Date.now()}`;
        const newRoom: Room = {
          ...data,
          id: newId,
          views: 1,
          savedCount: 0,
          status: 'Chờ duyệt',
          verified: false,
          createdAt: new Date().toISOString(),
        };
        const adminNotif: NotificationItem = {
          id: `notif_adm_${Date.now()}`,
          userId: 'user_admin_1',
          type: 'system',
          title: 'Phòng trọ mới cần duyệt 🏢',
          body: `Chủ trọ ${data.ownerName || 'Chủ trọ'} vừa đăng phòng "${data.title}" (${data.roomNumber || ''}). Vui lòng kiểm duyệt.`,
          read: false,
          actionLink: '/admin/kiem-duyet',
          createdAt: new Date().toISOString(),
        };

        const ownerNotif: NotificationItem = {
          id: `notif_own_${Date.now() + 1}`,
          userId: data.ownerId || 'user_owner_1',
          type: 'system',
          title: 'Tin đăng phòng trọ đang chờ kiểm duyệt ⏳',
          body: `Phòng "${data.title}" (${data.roomNumber || ''}) đã được gửi và đang chờ ban quản trị kiểm duyệt.`,
          read: false,
          actionLink: '/chu-tro',
          createdAt: new Date().toISOString(),
        };

        set((state) => ({
          rooms: [newRoom, ...state.rooms],
          localCreatedRooms: [newRoom, ...(state.localCreatedRooms || [])],
          notifications: [ownerNotif, adminNotif, ...state.notifications],
        }));
        // Sync lên Supabase Cloud trong background
        syncRoomToSupabase(newRoom).catch(console.warn);
        get().showToast('Đăng phòng thành công!', 'Tin đăng đang chờ kiểm duyệt (trong vòng 24h)', 'success');
        return newId;
      },

      removeRoom: (id) => {
        set((state) => ({
          rooms: state.rooms.filter((r) => r.id !== id),
          localCreatedRooms: state.localCreatedRooms.filter((r) => r.id !== id),
        }));
        // TODO: Call API to delete room if needed
        get().showToast('Đã xóa phòng', 'Phòng đã được xóa khỏi hệ thống', 'success');
      },

      updateRoom: (roomId, updates) => {
        set((state) => ({
          rooms: state.rooms.map((r) => (r.id === roomId ? { ...r, ...updates } : r)),
        }));
        get().showToast('Cập nhật phòng thành công!', 'Thông tin phòng đã được lưu lại', 'success');
      },

      updateRoomStatus: (roomId, status) => {
        set((state) => ({
          rooms: state.rooms.map((r) => (r.id === roomId ? { ...r, status } : r)),
        }));
        get().showToast('Cập nhật trạng thái thành công', `Phòng hiện có trạng thái: ${status}`, 'success');
      },

      approveRoom: (roomId) => {
        set((state) => ({
          rooms: state.rooms.map((r) =>
            r.id === roomId ? { ...r, status: 'Còn trống', verified: true, rejectionReason: undefined } : r
          ),
          notifications: [
            {
              id: `notif_${Date.now()}`,
              userId: 'user_owner_1',
              type: 'approval',
              title: 'Tin đăng phòng đã được duyệt thành công! ✅',
              body: `Phòng ID ${roomId} đã được phê duyệt và hiển thị công khai trên ứng dụng.`,
              createdAt: new Date().toISOString(),
              read: false,
              actionLink: `/chu-tro/phong/${roomId}`,
            },
            ...state.notifications,
          ],
        }));
        get().showToast('Phê duyệt tin thành công', 'Phòng đã được chuyển sang trạng thái Còn trống', 'success');
      },

      rejectRoom: (roomId, reason) => {
        set((state) => ({
          rooms: state.rooms.map((r) =>
            r.id === roomId ? { ...r, status: 'Bị từ chối', verified: false, rejectionReason: reason } : r
          ),
          notifications: [
            {
              id: `notif_${Date.now()}`,
              userId: 'user_owner_1',
              type: 'rejected',
              title: 'Tin đăng phòng bị từ chối ⚠️',
              body: `Lý do từ chối: ${reason}. Vui lòng cập nhật lại thông tin.`,
              createdAt: new Date().toISOString(),
              read: false,
              actionLink: `/chu-tro/phong/${roomId}`,
            },
            ...state.notifications,
          ],
        }));
        get().showToast('Đã từ chối tin đăng', `Lý do: ${reason}`, 'warning');
      },

      addRoommatePost: (data, options) => {
        const generateUUID = () => {
          if (typeof crypto !== 'undefined' && crypto.randomUUID) {
            return crypto.randomUUID();
          }
          return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
            const r = Math.random() * 16 | 0, v = c === 'x' ? r : (r & 0x3 | 0x8);
            return v.toString(16);
          });
        };
        const newId = data.id || generateUUID();
        const newPost: RoommatePost = {
          ...data,
          id: newId,
          createdAt: new Date().toISOString(),
        };
        set((state) => ({
          roommates: [newPost, ...state.roommates.filter((r) => r.id !== newId)],
          localCreatedRoommates: [newPost, ...state.localCreatedRoommates.filter((r) => r.id !== newId)],
        }));
        // Sync lên Supabase Cloud (bỏ qua nếu caller vừa gọi createRoommatePost trực tiếp)
        if (!options?.skipRemoteSync) {
          syncRoommatePostToSupabase(newPost).catch(console.warn);
        }
        return newId;
      },

      removeRoommatePost: (id) => {
        set((state) => ({
          roommates: state.roommates.filter((r) => r.id !== id),
          localCreatedRoommates: state.localCreatedRoommates.filter((r) => r.id !== id),
        }));
        
        import('../lib/api/roommates').then(({ deleteRoommatePost }) => {
          deleteRoommatePost(id).catch(console.warn);
        });

        get().showToast('Đã xóa bài viết', 'Bài viết tìm bạn cùng phòng của bạn đã được xóa thành công', 'success');
      },

      upsertMarketplaceItem: (item) => {
        set((state) => {
          const exists = state.marketplaceItems.some((m) => m.id === item.id);
          return {
            marketplaceItems: exists
              ? state.marketplaceItems.map((m) => (m.id === item.id ? item : m))
              : [item, ...state.marketplaceItems],
          };
        });
      },

      removeMarketplaceItem: (id) => {
        set((state) => ({
          marketplaceItems: state.marketplaceItems.filter((i) => i.id !== id),
        }));
      },

      refreshMarketplaceItems: async () => {
        if (!isSupabaseConfigured) return;
        try {
          const rawItems = await fetchMarketplaceItemsFromSupabase();
          const items = rawItems.filter((i) => !isTargetDeletedMarketplaceItem(i));
          set((state) => ({
            marketplaceItems: items.length > 0 ? items : (isDev ? state.marketplaceItems.filter((i) => !isTargetDeletedMarketplaceItem(i)) : []),
            marketplaceLoadError: null,
          }));
        } catch (err: any) {
          console.warn('[useAppStore] Không thể tải chợ đồ cũ:', err);
          set({ marketplaceLoadError: err?.message || 'Không thể tải danh sách chợ đồ cũ' });
        }
      },

      // Chỉ gọi sau khi máy chủ đã duyệt thành công; thông báo cho người bán do máy chủ tạo
      approveMarketplaceItem: (itemId) => {
        set((state) => ({
          marketplaceItems: state.marketplaceItems.map((m) =>
            m.id === itemId
              ? {
                  ...m,
                  status: 'Còn hàng',
                  moderationStatus: 'approved',
                  rejectionReason: undefined,
                  updatedAt: new Date().toISOString(),
                }
              : m
          ),
        }));
      },

      // Chỉ gọi sau khi máy chủ đã từ chối thành công; thông báo cho người bán do máy chủ tạo
      rejectMarketplaceItem: (itemId, reason) => {
        set((state) => ({
          marketplaceItems: state.marketplaceItems.map((m) =>
            m.id === itemId
              ? {
                  ...m,
                  status: 'Bị từ chối',
                  moderationStatus: 'rejected',
                  rejectionReason: reason,
                  updatedAt: new Date().toISOString(),
                }
              : m
          ),
        }));
      },


      autoModerateMarketplaceItem: (itemId, ownerId) => {
        set((state) => {
          const item = state.marketplaceItems.find((m) => m.id === itemId);
          // Nếu tin đã ở trạng thái chờ duyệt rồi thì không kích hoạt lại và không gửi thông báo trùng lặp
          if (item && (item.status === 'Chờ duyệt' || item.moderationStatus === 'pending')) {
            return state;
          }

          const targetOwner = ownerId || item?.userId || '';
          return {
            marketplaceItems: state.marketplaceItems.map((m) =>
              m.id === itemId
                ? {
                    ...m,
                    status: 'Chờ duyệt',
                    moderationStatus: 'pending',
                    rejectionReason: 'Tạm ẩn để xem xét lại do nhận nhiều phản ánh vi phạm',
                    updatedAt: new Date().toISOString(),
                  }
                : m
            ),
            notifications: targetOwner
              ? [
                  {
                    id: `notif_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
                    userId: targetOwner,
                    type: 'moderation',
                    title: 'Tin đăng đang được xem xét lại',
                    body: `Tin đăng "${item?.name || 'của bạn'}" của bạn đang được xem xét lại do nhận được nhiều phản ánh từ cộng đồng và đã tạm thời được ẩn khỏi chợ.`,
                    createdAt: new Date().toISOString(),
                    read: false,
                    ctaUrl: `/cho-do-cu/${itemId}?edit=true`,
                    ctaLabel: 'Sửa tin & gửi duyệt lại',
                  },
                  ...state.notifications,
                ]
              : state.notifications,
          };
        });
      },

      createBooking: (data) => {
        const newId = `bk_${Date.now()}`;
        const newBooking: BookingRequest = {
          ...data,
          id: newId,
          status: 'Chờ chủ trọ xác nhận',
          createdAt: new Date().toISOString(),
        };
        set((state) => ({
          bookings: [newBooking, ...state.bookings],
          notifications: [
            {
              id: `notif_${Date.now()}`,
              userId: data.renterId,
              type: 'booking',
              title: 'Đặt lịch xem phòng thành công 📅',
              body: `Yêu cầu xem phòng "${data.roomTitle}" vào ${data.date} (${data.timeSlot}) đã được gửi tới chủ trọ.`,
              createdAt: new Date().toISOString(),
              read: false,
              actionLink: '/toi',
            },
            ...state.notifications,
          ],
        }));
        get().showToast('Đặt lịch thành công!', 'Chủ trọ sẽ liên hệ sớm nhất để đón bạn', 'success');
        return newId;
      },

      updateBookingStatus: (bookingId, status, note) => {
        set((state) => {
          const target = state.bookings.find((b) => b.id === bookingId);
          return {
            bookings: state.bookings.map((b) =>
              b.id === bookingId ? { ...b, status, note: note || b.note } : b
            ),
            notifications: target
              ? [
                  {
                    id: `notif_${Date.now()}`,
                    userId: target.renterId,
                    type: 'booking',
                    title: `Lịch hẹn xem phòng: ${status} 📋`,
                    body: `Lịch hẹn xem phòng "${target.roomTitle}" vào ${target.date} (${target.timeSlot}) đã chuyển sang: ${status}.`,
                    createdAt: new Date().toISOString(),
                    read: false,
                    actionLink: '/toi',
                  },
                  ...state.notifications,
                ]
              : state.notifications,
          };
        });
        get().showToast('Đã cập nhật lịch hẹn!', `Trạng thái: ${status}`, 'success');
      },

      addReport: (data) => {
        const newId = `rep_${Date.now()}`;
        const newReport: ReportItem = {
          ...data,
          id: newId,
          status: 'pending',
          createdAt: new Date().toISOString(),
        };
        set((state) => ({
          reports: [newReport, ...state.reports],
        }));
        get().showToast('Đã gửi báo cáo vi phạm!', 'Ban quản trị sẽ kiểm tra và đối chiếu thực tế.', 'success');
        return newId;
      },

      resolveReport: (reportId, action) => {
        set((state) => {
          const report = state.reports.find((r) => r.id === reportId);
          if (action === 'hide_listing' && report) {
            let nextRooms = state.rooms;
            let nextRoommates = state.roommates;
            let nextMarketplace = state.marketplaceItems;

            if (report.targetType === 'room') {
              nextRooms = state.rooms.map((room) =>
                room.id === report.targetId ? { ...room, status: 'Bị từ chối' as const } : room
              );
            } else if (report.targetType === 'roommate') {
              nextRoommates = state.roommates.filter((rm) => rm.id !== report.targetId);
            } else if (report.targetType === 'marketplace') {
              nextMarketplace = state.marketplaceItems.map((item) =>
                item.id === report.targetId ? { ...item, status: 'Bị từ chối' as const } : item
              );
            }

            return {
              reports: state.reports.map((r) => (r.id === reportId ? { ...r, status: 'resolved' as const } : r)),
              rooms: nextRooms,
              roommates: nextRoommates,
              marketplaceItems: nextMarketplace,
            };
          }
          return {
            reports: state.reports.map((r) =>
              r.id === reportId ? { ...r, status: action === 'hide_listing' ? 'resolved' as const : 'dismissed' as const } : r
            ),
          };
        });
        get().showToast(
          action === 'hide_listing' ? 'Đã hạ nội dung vi phạm!' : 'Đã bỏ qua báo cáo',
          '',
          action === 'hide_listing' ? 'warning' : 'info'
        );
      },

      markNotificationRead: (id) => {
        set((state) => ({
          notifications: state.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)),
        }));
        if (isSupabaseConfigured && !id.startsWith('notif_')) {
          supabase.from('notifications').update({ is_read: true }).eq('id', id).then();
        }
      },

      markChatNotificationsRead: (conversationIdOrUrl) => {
        if (!conversationIdOrUrl) return;
        const cleanKey = conversationIdOrUrl.trim().toLowerCase();
        set((state) => ({
          notifications: state.notifications.map((n) => {
            const isChat = n.type === 'chat_message' || n.type === 'message';
            if (!isChat) return n;
            const cta = (n.ctaUrl || n.actionLink || '').toLowerCase();
            const id = (n.id || '').toLowerCase();
            if (cta.includes(cleanKey) || id.includes(cleanKey) || cleanKey.includes(id)) {
              return { ...n, read: true };
            }
            return n;
          }),
        }));
        if (isSupabaseConfigured) {
          const currentUser = get().currentUser;
          if (currentUser) {
            resolveUserIdToUuid(currentUser.id).then((cleanId) => {
              if (cleanId) {
                supabase
                  .from('notifications')
                  .update({ is_read: true })
                  .eq('user_id', cleanId)
                  .ilike('cta_url', `%${cleanKey}%`)
                  .then();
              }
            });
          }
        }
      },

      markAllNotificationsRead: () => {
        set((state) => ({
          notifications: state.notifications.map((n) => ({ ...n, read: true })),
        }));
        const currentUser = get().currentUser;
        if (isSupabaseConfigured && currentUser) {
          resolveUserIdToUuid(currentUser.id).then((cleanId) => {
            if (cleanId) supabase.from('notifications').update({ is_read: true }).eq('user_id', cleanId).eq('is_read', false).then();
          });
        }
        get().showToast('Đã đánh dấu đọc tất cả thông báo', '', 'info');
      },

      showToast: (title, description, type = 'info') => {
        const id = `toast_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`;
        set((state) => ({
          toasts: [...state.toasts, { id, title, description, type }],
        }));
        setTimeout(() => {
          get().removeToast(id);
        }, 3500);
      },

      removeToast: (id) => {
        set((state) => ({
          toasts: state.toasts.filter((t) => t.id !== id),
        }));
      },

      roomLoadState: 'loading',
      fetchInitialCloudData: async () => {
        set({ roomLoadState: 'loading' });
        try {
          const sessionUser = get().currentUser;
          const viewer = sessionUser?.role === 'admin' ? undefined : sessionUser?.id;
          const [roomResult, cloudBuildings, cloudRoommates, cloudItemsResult, cloudOwnerApps] = await Promise.all([
            fetchRoomsFromSupabase().then(rooms => ({ rooms, failed: false }))
              .catch(() => ({ rooms: get().rooms, failed: true })),
            fetchBuildingsFromSupabase(),
            fetchRoommatesFromSupabase(),
            // Lỗi chợ đồ cũ không được làm mất dữ liệu phòng; lỗi được hiển thị riêng trên trang chợ
            fetchMarketplaceItemsFromSupabase()
              .then((items) => ({ items, error: null as string | null }))
              .catch((err: any) => ({ items: [] as MarketplaceItem[], error: (err?.message || 'Không thể tải danh sách chợ đồ cũ') as string | null })),
            viewer ? getMyOwnerApplication(viewer) : null,
          ]);
          const cloudRooms = roomResult.rooms;
          set({ roomLoadState: roomResult.failed ? 'error' : 'ready' });
          const cloudItems = cloudItemsResult.items;

          set((state) => {
            const existingUserPosts = state.roommates.filter(
              (r) =>
                !cloudRoommates.some((cr) => cr.id === r.id) &&
                (r.id.startsWith('rm_') || (state.currentUser?.id && r.userId === state.currentUser.id))
            );

            // Gộp dữ liệu cloud với dữ liệu được tạo tại client nhưng chưa/không tải được từ cloud (vd: lỗi RLS demo user)
            const localRooms = (state.localCreatedRooms || []).filter((lr) => !isTargetDeletedRoom(lr));
            const validCloudRooms = cloudRooms.filter((cr) => !isTargetDeletedRoom(cr));
            const mergedRooms = [
              ...localRooms.filter((lr) => !validCloudRooms.some((cr) => cr.id === lr.id)),
              ...validCloudRooms,
            ];

            const localBuildings = (state.localCreatedBuildings || []).filter(
              (lb) =>
                !cloudBuildings.some(
                  (cb) =>
                    cb.id === lb.id ||
                    (cb.name === lb.name && cb.ownerId === lb.ownerId)
                )
            );
            const mergedBuildings = [
              ...cloudBuildings,
              ...localBuildings,
            ];

            const localRoommates = state.localCreatedRoommates || [];
            const mergedRoommates = [
              ...existingUserPosts,
              ...localRoommates.filter((lr) => !cloudRoommates.some((cr) => cr.id === lr.id) && !existingUserPosts.some((er) => er.id === lr.id)),
              ...cloudRoommates,
            ];

            const mergedOwnerApps = viewer && viewer === state.currentUser?.id && cloudOwnerApps
              ? [cloudOwnerApps] : [];

            return {
              rooms: mergedRooms,
              buildings: mergedBuildings,
              roommates: mergedRoommates,
              ownerApplications: mergedOwnerApps,
              marketplaceItems: (cloudItems || []).filter((i) => !isTargetDeletedMarketplaceItem(i)),
              marketplaceLoadError: cloudItemsResult.error,
            };
          });
        } catch (err) {
          console.warn('[useAppStore] Không thể tải dữ liệu cloud:', err);
          set({ roomLoadState: 'error' });
        }
      },

      resetAllData: async () => {
        const mock = await import('../data/mockData');
        set({
          currentUser: initialUsers[0],
          ownerApplications: mock.initialOwnerApplications,
          rooms: mock.initialRooms,
          buildings: mock.initialBuildings,
          roommates: mock.initialRoommates,
          marketplaceItems: mock.initialMarketplaceItems,
          notifications: mock.initialNotifications,
          savedRoomIds: ['room_1', 'room_2'],
          savedRoommateIds: ['rm_1'],
          savedItemIds: ['item_1'],
          bookings: [],
          toasts: [],
        });
        get().showToast('Đã khôi phục toàn bộ dữ liệu ban đầu', 'Hệ thống đã sẵn sàng kiểm thử!', 'success');
      },
    }),
    {
      name: 'troxinh_storage_v4',
      onRehydrateStorage: () => (state) => {
        if (state) {
          // Xóa dứt điểm phòng thử nghiệm được yêu cầu xóa khỏi localStorage và state
          if (state.localCreatedRooms) {
            state.localCreatedRooms = state.localCreatedRooms.filter((r) => !isTargetDeletedRoom(r));
          }
          if (state.rooms) {
            state.rooms = state.rooms.filter((r) => !isTargetDeletedRoom(r));
          }
          if (state.savedRoomIds && state.rooms) {
            const validIds = new Set(state.rooms.map((r) => r.id));
            state.savedRoomIds = state.savedRoomIds.filter((id) => validIds.has(id));
          }

          // Xóa dứt điểm tin chợ đồ cũ thử nghiệm khỏi state và danh sách đã lưu
          if (state.marketplaceItems) {
            state.marketplaceItems = state.marketplaceItems.filter((i) => !isTargetDeletedMarketplaceItem(i));
          }
          if (state.savedItemIds && state.marketplaceItems) {
            const validIds = new Set(state.marketplaceItems.map((i) => i.id));
            state.savedItemIds = state.savedItemIds.filter((id) => validIds.has(id));
          }

          // Chỉ áp dụng số dư trải nghiệm mặc định cho tài khoản Demo Sandbox
          if (state.currentUser?.isDemoAccount && (!state.wallet || (state.wallet.total_xu || 0) < 5500)) {
            state.wallet = {
              id: state.wallet?.id || 'wallet_owner_k23',
              owner_id: state.currentUser?.id || state.wallet?.owner_id || 'user_owner_1',
              balance_real_xu: Math.max(state.wallet?.balance_real_xu || 0, 5000),
              balance_bonus_xu: Math.max(state.wallet?.balance_bonus_xu || 0, 500),
              total_xu: Math.max(state.wallet?.total_xu || 0, 5500),
              created_at: state.wallet?.created_at || new Date().toISOString(),
              updated_at: new Date().toISOString(),
            };
          } else if (!state.currentUser?.isDemoAccount && state.wallet?.id === 'wallet_owner_k23') {
            state.wallet = {
              id: 'wallet_default',
              owner_id: state.currentUser?.id || '',
              balance_real_xu: 0,
              balance_bonus_xu: 0,
              total_xu: 0,
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
            };
            state.walletTransactions = [];
          }

          if (state.currentUser) {
            if (isPermittedAdmin(state.currentUser)) {
              state.currentUser.role = 'admin';
              if (state.currentUser.name === 'Người dùng Trọ Xinh' || !state.currentUser.name) {
                state.currentUser.name = 'Quản Trị Viên (Quân)';
              }
            } else {
              const email = state.currentUser.email?.toLowerCase();
              if (email === 'phuonglinh832005@gmail.com') {
                state.currentUser.role = 'owner';
                state.currentUser.ownerApplicationStatus = 'approved';
              } else if (state.currentUser.role === 'admin') {
                // ZERO-TRUST LOCALSTORAGE GUARD:
                // Nếu cố tình sửa role thành 'admin' trong LocalStorage nhưng không thỏa mãn bất kỳ điều kiện admin nào
                console.warn('[Security Guard] Phát hiện role admin giả mạo trong LocalStorage! Tự động hạ cấp về user an toàn.');
                state.currentUser.role = 'user';
              }
            }
          }
        }
      },
      partialize: (state) => ({
        currentUser: state.currentUser,
        savedRoomIds: state.savedRoomIds,
        savedRoommateIds: state.savedRoommateIds,
        savedItemIds: state.savedItemIds,
        blockedUserIds: state.blockedUserIds,
        hiddenItemIds: state.hiddenItemIds,
        bookings: state.bookings,
        ownerSubscription: state.ownerSubscription,
        wallet: state.wallet,
        walletTransactions: state.walletTransactions,
        localCreatedRooms: state.localCreatedRooms,
        localCreatedBuildings: state.localCreatedBuildings,
        localCreatedRoommates: state.localCreatedRoommates,
      }),
    }
  )
);

// Đăng ký listener tự động kiểm duyệt tin đăng khi có báo cáo đủ ngưỡng
onAutoModerationTriggered(({ targetId, targetOwnerId }) => {
  useAppStore.getState().autoModerateMarketplaceItem(targetId, targetOwnerId);
});
