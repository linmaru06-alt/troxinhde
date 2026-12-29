import { visitStatus } from "./sharedVisit";
import { expiredVisit } from "../lib/viewingSlots";
import { useAppStore } from "../store/useAppStore";
import {
  generate,
  ownerSampleKey,
  resetSampleCache,
  type Data,
} from "./ownerData";
import { isPublicRoom } from "../lib/roomSearch";
import type { User, AuditLog } from "../types";

const key = "tx-admin-sandbox-62";
const ownerId = "00000000-0000-0000-0000-000000000002";
const renterId = "00000000-0000-0000-0000-000000000003";
const now = () => new Date().toISOString();
export function demoAdmin() {
  const u = useAppStore.getState().currentUser;
  return (
    !!u &&
    u.role === "admin" &&
    (u.isDemoAccount || u.firebaseUid === "demo_admin_troxinh")
  );
}
export function blockedDemo(role: "owner" | "renter" | "admin") {
  if (role === "admin" || typeof sessionStorage === "undefined") return false;
  const raw = sessionStorage.getItem(key);
  if (!raw) return false;
  const data: ReturnType<typeof seed> = JSON.parse(raw);
  return (
    Date.now() - data.created < 86400000 &&
    data.users.some(
      (u) =>
        u.isBanned &&
        (role === "owner" ? u.id === data.users[0].id : u.id === renterId),
    )
  );
}
function member(id: string, name: string, role: User["role"] = "user"): User {
  return {
    id,
    name,
    role,
    email: id.slice(-6) + "@example.invalid",
    phone: "DEMO-" + id.slice(-4),
    avatarUrl: "/images/user-avatar.jpg",
    createdAt: now(),
    verified: false,
    isDemoAccount: true,
  } as User;
}
function loadPortfolio(): Data {
  const raw = sessionStorage.getItem(ownerSampleKey);
  const saved: Data | null = raw && JSON.parse(raw);
  if (saved && Date.now() - saved.created < 86400000) return saved;
  const d = generate(member(ownerId, "Trần Quốc Tuấn", "owner"));
  sessionStorage.setItem(ownerSampleKey, JSON.stringify(d));
  return d;
}
function seed(d: Data) {
  const users = [
    member(d.owner, "Trần Quốc Tuấn", "owner"),
    member(renterId, "Nguyễn Văn An"),
    member("sample-applicant", "Lê Minh Hà"),
    ...d.bookings
      .filter((b) => b.renterId !== renterId)
      .map((b) => member(b.renterId, b.renterName)),
  ];
  const available = d.rooms.filter((r) => r.status === "Còn trống");
  const app = {
    id: "demo-application",
    user_id: users[2].id,
    userId: users[2].id,
    userName: users[2].name,
    userPhone: users[2].phone,
    buildingName: "Nhà mẫu Hà Nội",
    building_name: "Nhà mẫu Hà Nội",
    address: "Cầu Giấy, Hà Nội",
    district: "Cầu Giấy",
    total_rooms: 8,
    totalRooms: 8,
    status: "pending",
    created_at: now(),
    createdAt: now(),
    profiles: { full_name: users[2].name, phone: users[2].phone },
  };
  const reports = available.slice(2, 3).map((r) => ({
    id: "demo-report",
    target_type: "tin_dang",
    target_id: r.id,
    target_owner_id: d.owner,
    reporter_id: renterId,
    reason: "sai_mo_ta",
    description: "Kiểm tra lại giá thuê mẫu",
    content_snapshot: r.title,
    status: "pending",
    created_at: now(),
  }));
  return {
    created: d.created,
    users,
    apps: [app],
    reports,
    logs: [] as AuditLog[],
    states: Object.fromEntries(
      available.slice(0, 2).map((r) => [r.id, "pending"]),
    ) as Record<string, string>,
  };
}
export function sandbox() {
  if (!demoAdmin()) throw Error("Cần phiên quản trị demo");
  const d = loadPortfolio();
  const raw = sessionStorage.getItem(key);
  const saved: ReturnType<typeof seed> | null = raw && JSON.parse(raw);
  const s = saved?.created === d.created ? saved : seed(d);
  const admin = useAppStore.getState().currentUser!;
  const users = [admin, ...s.users];
  const rooms = d.rooms.map((r) => ({
    ...r,
    name: r.title,
    created_at: r.createdAt,
    moderation_status:
      s.states[r.id] ?? (r.status === "Chờ duyệt" ? "pending" : "approved"),
    buildings: d.blocks.find((b) => b.id === r.buildingId),
    profiles: { full_name: r.ownerName, phone: r.ownerPhone },
  }));
  const bookings = d.bookings.map((b) => ({
    ...b,
    requested_date: b.date,
    requested_time: b.timeSlot.slice(0, 5),
    created_at: b.createdAt,
    rooms: { name: b.roomTitle },
    renter: { full_name: b.renterName, phone: b.renterPhone },
    owner: { full_name: users[1].name },
    owner_response_note: b.ownerResponseNote,
    contact_phone: b.renterPhone,
    status: expiredVisit(
      b.status,
      b.date,
      b.timeSlot,
      b.ownerResponseNote,
      Date.now(),
    )
      ? "expired"
      : visitStatus(b.status),
  }));
  function log(
    action: string,
    entity_type: AuditLog["entity_type"],
    entity_id: string,
    reason = "",
  ) {
    s.logs.unshift({
      id: crypto.randomUUID(),
      admin_id: admin.id,
      admin_email: admin.email,
      action,
      entity_type,
      entity_id,
      reason,
      is_demo_admin: true,
      created_at: now(),
    } as AuditLog);
    s.logs.length = Math.min(s.logs.length, 250);
    sessionStorage.setItem(key, JSON.stringify(s));
    return true;
  }
  if (!saved || saved.created !== d.created)
    log("demo_login", "user", admin.id);
  function room(id: string, status: string, reason = "") {
    const r = d.rooms.find((x) => x.id === id);
    if (
      !r ||
      (!["hidden", "restored"].includes(status) &&
        rooms.find((x) => x.id === id)?.moderation_status !== "pending")
    )
      throw Error("Tin không còn chờ duyệt");
    s.states[id] = status === "restored" ? "approved" : status;
    r.status =
      status === "hidden"
        ? "Đã ẩn"
        : status === "rejected"
          ? "Bị từ chối"
          : "Còn trống";
    sessionStorage.setItem(ownerSampleKey, JSON.stringify(d));
    resetSampleCache();
    return log(status + "_room", "room", id, reason);
  }
  function user(id: string, banned: boolean, reason: string) {
    const u = s.users.find((x) => x.id === id);
    if (!u || u.role === "admin" || !reason.trim())
      throw Error("Kiểm tra tài khoản và lý do");
    u.isBanned = banned;
    u.bannedReason = banned ? reason : undefined;
    return log(banned ? "ban_user" : "unban_user", "user", id, reason);
  }
  function application(id: string, status: string, reason = "") {
    const a = s.apps.find(
      (x) => x.id === id && ["pending", "needs_info"].includes(x.status),
    );
    if (!a) throw Error("Đơn đã xử lý");
    a.status = status;
    Object.assign(a, { rejectionReason: reason, reviewedAt: now() });
    if (status === "approved")
      s.users.find((u) => u.id === a.userId)!.role = "owner";
    return log(status + "_owner_application", "owner_application", id, reason);
  }
  function report(id: string, action: string, reason: string) {
    const r = s.reports.find((x) => x.target_id === id || x.id === id);
    if (!r) throw Error("Không tìm thấy báo cáo mẫu");
    r.status = action === "dismiss" ? "dismissed" : "resolved";
    if (action === "hide_listing" || action === "restore")
      room(r.target_id, action === "restore" ? "restored" : "hidden", reason);
    return log(action, "report", r.id, reason);
  }
  return {
    ...s,
    users,
    rooms,
    bookings,
    blocks: d.blocks,
    log,
    room,
    user,
    application,
    report,
    metrics: (from: string | null) => {
      const recent = (t: string) => !from || t >= from;
      const list = rooms.filter((r) => recent(r.created_at)),
        visits = bookings.filter((b) => recent(b.created_at)),
        reports = s.reports.filter((r) => recent(r.created_at));
      return {
        totalRooms: list.length,
        pendingRooms: list.filter((r) => r.moderation_status === "pending")
          .length,
        approvedRooms: list.filter(isPublicRoom).length,
        rejectedRooms: list.filter((r) => r.moderation_status === "rejected")
          .length,
        totalUsers: users.length,
        totalOwners: users.filter((u) => u.role === "owner").length,
        pendingOwnerApps: s.apps.filter((a) => a.status === "pending").length,
        totalReports: reports.length,
        pendingReports: reports.filter((r) => r.status === "pending").length,
        totalBookings: visits.length,
        pendingBookings: visits.filter((b) => b.status === "pending").length,
        bookingsUnavailable: false,
      };
    },
  };
}
