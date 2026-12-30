export * from './supabase';

export type UserRole = "guest" | "user" | "owner" | "admin" | "renter";
export type AdminRole = "super_admin" | "moderator" | "support" | "finance";

export interface User {
  id: string;
  firebaseUid?: string;
  isDemoAccount?: boolean;
  phone?: string;
  name: string;
  role: "user" | "owner" | "admin";
  app_role?: "user" | "owner" | "admin" | "renter";
  appRole?: string;
  avatarUrl: string;
  email?: string;
  school?: string;
  university?: string;
  year?: string;
  student_year?: string;
  studentYear?: string;
  bio?: string;
  address?: string;
  rating?: number;
  verified?: boolean; // Generic verification badge
  emailVerified?: boolean;
  phoneVerified?: boolean;
  isBanned?: boolean;
  bannedUntil?: string;
  bannedReason?: string;
  landlordVerified?: boolean;
  adminRole?: AdminRole;
  onboardingCompleted?: boolean;
  ownerOnboardingCompleted?: boolean;
  ownerApplicationStatus?: "none" | "pending" | "approved" | "rejected" | "needs_info";
  ownerApplicationDate?: string;
  ownerApplicationReason?: string;
  ownerApplicationRejectionReason?: string;
  studentCardUrl?: string;
  socialLink?: string;
  studentVerified?: boolean;
  createdAt: string;
}

export interface OwnerApplication {
  id: string;
  userId: string;
  userName: string;
  userPhone: string;
  userEmail?: string;
  // 1. Personal / Org info
  fullName?: string;
  organizationType?: 'personal' | 'business';
  taxOrCccdNumber?: string;
  cccdNumber: string;
  cccdIssueDate?: string;
  cccdIssuePlace?: string;
  phoneVerified?: boolean;
  permanentAddress?: string;
  // 2. KYC Verification
  cccdImageUrl?: string;
  cccdFrontUrl?: string;
  cccdBackUrl?: string;
  portraitWithCccdUrl?: string;
  businessDocUrl?: string;
  // 3. Payment Account
  bankName?: string;
  bankAccountNumber?: string;
  bankAccountName?: string;
  // Facility / Property info
  buildingName: string;
  address: string;
  district: string;
  lat?: number;
  lng?: number;
  totalRooms: number;
  legalDocsNote?: string;
  status: "pending" | "approved" | "rejected" | "needs_info";
  rejectionReason?: string;
  createdAt: string;
  reviewedAt?: string;
}

export interface Room {
  id: string;
  buildingId: string;
  buildingName: string;
  ownerId: string;
  ownerName: string;
  ownerPhone: string;
  ownerAvatar: string;
  title: string;
  roomNumber: string;
  maxOccupants?: number;
  price: number;
  deposit: number;
  electricityPrice: number;
  waterPrice: number;
  area: number;
  floor?: number;
  type: "Phòng đơn" | "Studio" | "Phòng ghép" | "Căn hộ mini";
  status: "Còn trống" | "Đã cho thuê" | "Chờ duyệt" | "Bị từ chối" | "Đã ẩn" | "Hết hạn";
  verified: boolean;
  rejectionReason?: string;
  amenities: string[];
  images: string[];
  distanceToSchoolKm: number;
  nearestSchool: string;
  address: string;
  district: string;
  lat?: number;
  lng?: number;
  description: string;
  views: number;
  savedCount: number;
  isBoosted?: boolean;
  boostExpiresAt?: string;
  boostBadge?: string;
  isGoldenHourBoosted?: boolean; // Tự đẩy giờ vàng 11h-13h & 19h-22h
  publishedAt?: string; // Ngày bắt đầu hiển thị 30 ngày
  expiresAt?: string; // Hạn chót 30 ngày
  archivedUntil?: string; // Hạn lưu trữ 60 ngày sau khi hết hạn
  repostCount?: number; // Số lần đã đăng lại (0: lần 1 miễn phí, >=1: tính phí)
  isVerifiedListing?: boolean; // Tick xanh chính chủ kiểu Batdongsan
  verifiedAt?: string;
  slug?: string;
  createdAt: string;
}

export interface Building {
  id: string;
  ownerId: string;
  ownerName: string;
  ownerPhone: string;
  ownerAvatar: string;
  name: string;
  address: string;
  district: string;
  lat?: number;
  lng?: number;
  city: string;
  totalRooms: number;
  availableRooms: number;
  amenities: string[];
  images: string[];
  verifiedBadge: boolean;
  rating: number;
  reviewCount: number;
  description: string;
  geo: {
    lat: number;
    lng: number;
  };
  nearbyUniversities: {
    name: string;
    distanceKm: number;
  }[];
  electricityPrice?: number;
  waterPrice?: number;
}

export interface RoommatePost {
  id: string;
  userId: string;
  userName: string;
  userAvatar: string;
  userGender: "Nam" | "Nữ" | "Khác";
  userAge: number;
  userSchool: string;
  address?: string;
  district: string;
  lat?: number;
  lng?: number;
  budgetShare: number;
  genderPreference: "Chỉ tìm Nữ" | "Chỉ tìm Nam" | "Tất cả";
  habits: string[];
  lifestyleTags?: string[];
  title?: string;
  verified?: boolean;
  intro: string;
  linkedRoomId?: string;
  linkedRoomTitle?: string;
  linkedRoomPrice?: number;
  linkedRoomArea?: number;
  linkedRoomImage?: string;
  status?: "Đang tìm" | "Đã ghép" | "Chờ duyệt";
  slug?: string;
  images?: string[];
  createdAt: string;
}

export type MarketplaceConditionCode = 'nhu_moi' | 'con_tot' | 'da_cu';
export type MarketplaceDeliveryMethodCode = 'tai_truong' | 'giao_tan_noi' | 'tu_den_lay';

export interface MarketplaceItem {
  id: string;
  seller_id?: string;
  sellerId?: string;
  userId?: string;
  user_id?: string;
  userName: string;
  userPhone?: string;
  userAvatar: string;
  name: string;
  title?: string;
  category: "Nội thất" | "Đồ điện tử" | "Sách vở" | "Đồ gia dụng";
  price: number;
  pricingType: "Miễn phí" | "Giá rẻ";
  condition: MarketplaceConditionCode;
  location: string;
  district: string;
  lat?: number;
  lng?: number;
  images: string[];
  image_urls?: string[];
  description: string;
  deliveryMethods?: MarketplaceDeliveryMethodCode[];
  isNegotiable?: boolean;
  status?: "Còn hàng" | "Đã bán" | "Đã đóng" | "Chờ duyệt" | "Bị từ chối" | "Đã ẩn" | "Đã duyệt";
  moderationStatus?: "pending" | "approved" | "rejected";
  rejectionReason?: string;
  isHidden?: boolean;
  slug?: string;
  showPhone?: boolean;
  closedAt?: string;
  // Liên kết phòng trọ & tòa nhà (USP 2: Vòng đời chuyển trọ khép kín)
  roomId?: string;
  room_id?: string;
  buildingId?: string;
  building_id?: string;
  isRoomTransfer?: boolean;
  is_room_transfer?: boolean;
  roomTitle?: string;
  roomAddress?: string;
  roomPrice?: number;
  // Trạng thái xác minh của người bán (lấy từ hồ sơ trên máy chủ)
  sellerStudentVerified?: boolean;
  sellerPhoneVerified?: boolean;
  createdAt: string;
  created_at?: string;
  updatedAt?: string;
  updated_at?: string;
}

export interface Message {
  id: string;
  conversation_id: string;
  sender_id?: string | null;
  content: string;
  type?: 'text' | 'item_context' | 'system';
  item_id?: string | null;
  is_read?: boolean;
  created_at: string;
  status?: "sending" | "sent" | "read" | "failed";
  sender?: {
    id: string;
    full_name?: string;
    name?: string;
    avatar_url?: string;
  };
}

export interface ConversationParticipant {
  id: string;
  full_name?: string;
  name?: string;
  avatar_url?: string;
  app_role?: string;
  phone?: string;
}

export interface Conversation {
  id: string;
  room_id?: string | null;
  item_id?: string | null;
  last_item_id?: string | null;
  participant_1: string;
  participant_2: string;
  last_message?: string | null;
  last_message_at?: string | null;
  unread_count_p1?: number;
  unread_count_p2?: number;
  unread_count?: number;
  created_at?: string;
  other_name?: string;
  other_avatar?: string;
  // Joined relations
  rooms?: {
    id: string;
    name?: string;
    title?: string;
    price?: number;
    images?: string[];
  } | null;
  p1?: ConversationParticipant | null;
  p2?: ConversationParticipant | null;
}

export interface NotificationItem {
  id: string;
  userId?: string;
  title: string;
  body: string;
  type:
    | "approval"
    | "message"
    | "chat_message"
    | "booking"
    | "system"
    | "rejected"
    | "rejection"
    | "moderation"
    | "upgrade"
    | "action_required"
    | "needs_info"
    | "supplement_required"
    | "owner_approved"
    | "owner_rejected"
    | "room_approved"
    | "marketplace_approved"
    | "marketplace_rejected"
    | "new_owner_application";
  read: boolean;
  ctaUrl?: string;
  ctaLabel?: string;
  actionLink?: string;
  actionType?: string;
  priority?: "normal" | "urgent";
  createdAt: string;
}

export interface BookingRequest {
  id: string;
  roomId: string;
  roomTitle: string;
  roomPrice: number;
  renterId: string;
  renterName: string;
  renterPhone: string;
  date: string;
  timeSlot: string;
  note?: string;
  status: "Chờ chủ trọ xác nhận" | "Đã xác nhận" | "Đã hủy" | "Đổi giờ" | "completed" | "Đã xem phòng";
  createdAt: string;
}

export * from './report';

export interface ReportItem {
  id: string;
  targetId: string;
  targetTitle: string;
  targetType: "room" | "roommate" | "marketplace" | "user";
  reporterId?: string;
  reporterName: string;
  reporterPhone?: string;
  reason: string;
  detail?: string;
  severity?: "low" | "medium" | "high" | "critical";
  status: "pending" | "resolved" | "dismissed";
  adminNotes?: string;
  resolvedBy?: string;
  createdAt: string;
  resolvedAt?: string;
}

export interface AuditLog {
  id: string;
  admin_id?: string | null;
  admin_email?: string;
  admin_role?: string;
  action: string;
  entity_type:
    | "room"
    | "user"
    | "report"
    | "owner_application"
    | "booking"
    | "system"
    | "marketplace_item"
    | "roommate";
  entity_id?: string;
  data_before?: Record<string, any> | null;
  data_after?: Record<string, any> | null;
  reason?: string | null;
  is_demo_admin?: boolean;
  created_at: string;
}

export interface AdminMetrics {
  unavailable?: Partial<Record<'rooms' | 'profiles' | 'applications' | 'reports', boolean>>;
  totalRooms: number;
  pendingRooms: number;
  approvedRooms: number;
  rejectedRooms: number;
  totalUsers: number;
  totalOwners: number;
  pendingOwnerApps: number;
  totalReports: number;
  pendingReports: number;
  bookingsUnavailable?: boolean;
  totalBookings: number;
  pendingBookings: number;
}

export interface Review {
  id: string;
  roomId: string;
  userId: string;
  userName: string;
  userAvatar: string;
  stars: number;
  criteria: {
    cleanliness: number;
    landlord: number;
    accuracy: number;
    location: number;
  };
  text: string;
  createdAt: string;
}

// Payment & Subscription Models
export type SubscriptionPlanId = "free" | "single_15d" | "single_30d" | "featured" | "pro" | "basic";

export interface SubscriptionPlan {
  id: SubscriptionPlanId;
  name: string;
  price: number;
  originalPrice?: number;
  priceXu?: number;
  originalPriceXu?: number;
  yearlyPriceXu?: number;
  billingType?: "free" | "one_time" | "subscription";
  durationDays?: number;
  freeRepostsGranted?: number;
  period: string;
  roomLimit: number;
  badge?: string;
  popular?: boolean;
  features: string[];
  description: string;
}

export type PaymentMethod = "wallet_xu" | "momo" | "vnpay" | "banking" | "vietqr" | "payos";

export interface PaymentTransaction {
  id: string;
  userId: string;
  userName: string;
  orderId: string;
  orderInfo: string;
  amount: number;
  amountXu?: number;
  method: PaymentMethod;
  status: "success" | "failed" | "pending";
  planId?: SubscriptionPlanId;
  boostType?: "single" | "3days" | "7days" | "30days";
  roomId?: string;
  createdAt: string;
}

export interface OwnerSubscription {
  planId: SubscriptionPlanId;
  status: "active" | "cancelled" | "expired";
  expiresAt: string;
  autoRenew: boolean;
  startedAt: string;
  billingCycle?: "one_time" | "monthly" | "yearly";
  freeUsedRooms?: number;
  freeQuotaTotal?: number;
  singleCreditsRemaining?: number;
  freeRepostsRemaining?: number;
}
