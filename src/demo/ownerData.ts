import { useSyncExternalStore } from "react";
import { useAppStore } from "../store/useAppStore";
import { seed, buildings, dayVN } from "./portfolio";
import type { Building, Room, User } from "../types";
import type { Invoice, BuildingService, MeterReading } from "../types/k23";
import type { K23Contract, K23Tenant } from "../types/k23Tenants";
import type { K23StaffAssignment } from "../types/k23Staff";
import type { K23Issue, K23Expense } from "../types/k23Operations";
import type { ViewingRequestItem } from "../lib/api/bookings";

export function isSample(u: User | null | undefined) {
  return (
    u?.role === "owner" &&
    (u.isDemoAccount || u.firebaseUid === "demo_owner_troxinh")
  );
}
function illustration(id: string, side: string) {
  return (
    "data:image/svg+xml," +
    encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 440 230"><rect width="440" height="230" fill="#e0f2fe"/><g font-family="sans-serif" text-anchor="middle" fill="#164e63"><text x="220" y="60" font-size="22">CCCD MINH HỌA • ' +
        side +
        '</text><text x="220" y="128" font-size="34">' +
        id +
        '</text><text x="220" y="190">DEMO • KHÔNG CÓ GIÁ TRỊ PHÁP LÝ</text></g></svg>',
    )
  );
}
export type SampleContract = K23Contract & { members?: K23Tenant[] };
export function generate(u: User) {
  const raw = seed(),
    owner = u.id,
    created_at = new Date().toISOString();
  const base = {
    ownerId: owner,
    ownerName: u.name,
    ownerPhone: u.phone || "",
    ownerAvatar: u.avatarUrl || "",
    amenities: ["Điều hòa", "WiFi"],
    images: ["/images/hero-banner.webp"],
    description: "Phòng mẫu • Trọ Xinh",
  };
  const blocks: Building[] = buildings.map((b) => ({
    ...base,
    id: "demo-" + b.code,
    name: "Trọ Xinh " + b.name,
    address: b.address,
    district: b.name,
    city: "Hà Nội",
    totalRooms: b.count,
    availableRooms: b.count - b.leased,
    verifiedBadge: false,
    rating: 0,
    reviewCount: 0,
    geo: { lat: 21.02, lng: 105.81 },
    nearbyUniversities: [],
  }));
  const services: BuildingService[] = buildings.flatMap((b, i) =>
    [b.power, b.water, b.internet, b.service].map((price, k) => {
      const service_id = "demo-fee-" + k,
        building_id = blocks[i].id;
      return {
        id: building_id + "-" + k,
        building_id,
        service_id,
        custom_price: price,
        is_active: true,
        owner_id: owner,
        service: {
          id: service_id,
          name: ["Điện", "Nước", "Internet", "Dịch vụ"][k],
          unit: ["kWh", "m³", "tháng", "tháng"][k],
          charge_type:
            k < 2 ? ("per_unit" as const) : ("flat_monthly" as const),
          icon: ["zap", "droplets", "wifi", "home"][k],
          default_price: price,
        },
      };
    }),
  );
  const rooms: Room[] = [],
    contracts: SampleContract[] = [],
    readings: MeterReading[] = [],
    bookings: ViewingRequestItem[] = [],
    issues: K23Issue[] = [],
    expenses: K23Expense[] = [];
  const staff: K23StaffAssignment[] = buildings.map((b, i) => ({
    id: "demo-staff-" + i,
    staff_user_id: "demo-user-" + i,
    owner_id: owner,
    building_id: blocks[i].id,
    building_name: blocks[i].name,
    staff_name: b.staff,
    staff_phone: "DEMO-0" + i,
    role_type: "manager",
    can_record_meter: true,
    can_manage_issues: true,
    can_collect_cash: false,
    can_view_revenue: false,
    created_at,
  }));
  for (const r of raw.rooms) {
    const b = blocks[r.building],
      rate = buildings[r.building],
      id = r.id;
    const room = {
      id,
      room_number: id,
      title: "Phòng " + id,
      building_id: b.id,
      building_name: b.name,
      price: r.rent,
    };
    rooms.push({
      ...base,
      id,
      buildingId: b.id,
      buildingName: b.name,
      title: room.title,
      roomNumber: id,
      price: r.rent,
      deposit: r.rent,
      electricityPrice: rate.power,
      waterPrice: rate.water,
      area: 32,
      type: "Studio",
      maxOccupants: 4,
      status: r.leases.some((l) => !l.closed) ? "Đã cho thuê" : "Còn trống",
      verified: false,
      distanceToSchoolKm: 1,
      nearestSchool: "Đại học mẫu",
      address: b.address,
      district: b.district,
      views: 0,
      savedCount: 0,
      createdAt: created_at,
    });
    for (const l of r.leases) {
      const members = l.people.map((p) => ({
        id: p.id,
        owner_id: owner,
        full_name: p.name,
        phone: p.phone,
        email: p.email,
        id_card_number: p.id,
        id_card_date: "2023-06-01",
        id_card_place: "Nơi cấp mẫu",
        hometown: p.address,
        vehicle_plate: p.vehicle,
        id_card_front_url: illustration(p.id, "MẶT TRƯỚC"),
        id_card_back_url: illustration(p.id, "MẶT SAU"),
        notes: [
          p.birth,
          p.sex,
          p.job,
          p.emergency,
          p.registered ? "Đã tạm trú" : "Chờ tạm trú",
        ].join(" • "),
        created_at: p.joined,
      }));
      contracts.push({
        id: l.id,
        contract_code: l.id,
        room,
        room_id: id,
        tenant: members[0],
        tenant_id: members[0].id,
        members,
        owner_id: owner,
        start_date: l.start,
        end_date: l.end,
        rent_amount: l.rent,
        deposit_amount: l.rent,
        payment_cycle_months: 1,
        payment_due_day: 5,
        status: l.closed
          ? "terminated"
          : Date.parse(l.end) - Date.now() <= 31 * 86400000
            ? "expiring_soon"
            : "active",
        created_at: l.start,
        notes: l.history.join(" "),
      });
    }
    const common = {
      building_id: b.id,
      building_name: b.name,
      owner_id: owner,
      created_at,
    };
    if (r.issue)
      issues.push({
        ...common,
        id: "demo-issue-" + id,
        room_id: id,
        room_number: id,
        title: r.issue,
        status: "pending",
        priority: "medium",
        repair_cost: 0,
      });
    if (r.cost)
      expenses.push({
        ...common,
        id: "demo-cost-" + id,
        title: "Bảo trì " + id,
        category: "repair",
        amount: r.cost,
        expense_date: dayVN(),
      });
    if (r.appointment)
      bookings.push({
        id: "demo-visit-" + id,
        roomId: id,
        roomTitle: room.title,
        roomNumber: id,
        renterId: bookings.length ? "demo-guest-" + id : "00000000-0000-0000-0000-000000000003",
        renterName: bookings.length===0 ? "Nguyễn Văn An" : ["Mai Anh", "Thu Hà", "Ngọc Linh"][r.building],
        renterPhone: "DEMO-" + id,
        ownerId: owner,
        date: dayVN(Date.now() + 86400000),
        timeSlot: "15:30 - 16:30 (Chiều)",
        status: "Chờ chủ trọ xác nhận",
        rawStatus: "pending",
        note: r.appointment,
        createdAt: created_at,
      });
  }
  const invoices: Invoice[] = raw.bills.map((i) => {
    const c = contracts.find((c) => c.id === i.lease)!,
      room = c.room!;
    const [billing_year, billing_month] = i.month.split("-").map(Number);
    const code = "DEMO-" + i.room + "-" + i.month;
    const lines = services
      .filter((s) => s.building_id === room.building_id)
      .map((s, k) => {
        const quantity = k < 2 ? i.next[k] - i.previous[k] : 1;
        if (k < 2)
          readings.push({
            id: code + "-" + k,
            room_id: i.room,
            owner_id: owner,
            building_service_id: s.id,
            billing_month,
            billing_year,
            previous_reading: i.previous[k],
            current_reading: i.next[k],
            usage: quantity,
            room,
            building_service: s,
          });
        return {
          item_type: "service" as const,
          description:
            s.service!.name +
            (k < 2 ? " (" + i.previous[k] + " → " + i.next[k] + ")" : ""),
          quantity,
          unit_price: s.custom_price,
          amount: quantity * s.custom_price,
        };
      });
    return {
      id: code,
      invoice_code: code,
      room,
      room_id: i.room,
      owner_id: owner,
      contract_id: c.id,
      tenant: c.tenant,
      tenant_id: c.tenant_id,
      billing_month,
      billing_year,
      total_amount: i.total,
      paid_amount: i.paid,
      remaining: i.total - i.paid,
      status: i.paid === i.total ? "paid" : i.paid ? "partial" : "overdue",
      due_date: i.month + "-05",
      created_at: i.month + "-01",
      paid_at: i.receipts[0]?.date,
      items: [
        {
          item_type: "rent",
          description: "Tiền phòng",
          quantity: 1,
          unit_price: c.rent_amount,
          amount: c.rent_amount,
        },
        ...lines,
      ],
    };
  });
  return {
    owner,
    created: raw.created,
    rooms,
    blocks,
    contracts,
    services,
    readings,
    invoices,
    issues,
    expenses,
    staff,
    bookings,
  };
}
export type Data = ReturnType<typeof generate>;
export const ownerSampleKey = "tx-owner-native-v1";
const key = ownerSampleKey;
let current: Data | undefined;
const listeners = new Set<() => void>();
export function resetSampleCache() { current = undefined; }
function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
export function sample() {
  const u = useAppStore.getState().currentUser;
  if (!u || !isSample(u)) return;
  if (current?.owner !== u.id) {
    try {
      current = JSON.parse(sessionStorage.getItem(key) || "null");
    } catch {
      current = undefined;
    }
  }
  if (
    !current ||
    current.owner !== u.id ||
    Date.now() - current.created >= 86400000
  ) {
    current = generate(u);
    try {
      sessionStorage.setItem(key, JSON.stringify(current));
    } catch {
      /* Read-only demo if browser storage is unavailable. */
    }
  }
  return current;
}
export function write<T>(fn: (d: Data) => T) {
  const d = sample();
  if (!d) throw Error("Phiên demo đã kết thúc");
  const copy = structuredClone(d),
    result = fn(copy);
  for (const b of copy.blocks) {
    const rooms = copy.rooms.filter((r) => r.buildingId === b.id);
    if (rooms.length) {
      b.totalRooms = rooms.length;
      b.availableRooms = rooms.filter((r) => r.status === "Còn trống").length;
      for (const r of rooms) r.buildingName = b.name;
    }
  }
  sessionStorage.setItem(key, JSON.stringify(copy));
  current = copy;
  listeners.forEach((f) => f());
  return result;
}
export function useOwnerData() {
  const state = useAppStore();
  const d = useSyncExternalStore(subscribe, sample);
  if (!d) return { ...state, portfolio: undefined };
  return {
    ...state,
    portfolio: d,
    rooms: d.rooms,
    buildings: d.blocks,
    addBuilding: (input: Parameters<typeof state.addBuilding>[0]) =>
      write((x) => {
        const id = "demo-" + crypto.randomUUID();
        x.blocks.push({ ...input, id });
        const defaults = x.services.slice(0, 4);
        defaults.forEach((s, i) =>
          x.services.push({ ...s, building_id: id, id: id + "-" + i }),
        );
        return id;
      }),
    addRoom: (input: Parameters<typeof state.addRoom>[0]) =>
      write((x) => {
        const id = "demo-" + crypto.randomUUID();
        x.rooms.push({
          ...input, status: "Chờ duyệt",
          id,
          views: 0,
          savedCount: 0,
          verified: false,
          createdAt: new Date().toISOString(),
        });
        return id;
      }),
    updateRoom: (id: string, values: Partial<Room>) =>
      write((x) => {
        Object.assign(
          x.rooms.find((r) => r.id === id)!,
          values,
        );
      }),
    updateRoomStatus: (id: string, status: Room["status"]) =>
      write((x) => {
        x.rooms.find((r) => r.id === id)!.status = status;
      }),
    updateBuilding: (id: string, values: Partial<Building>) =>
      write((x) => {
        Object.assign(
          x.blocks.find((b) => b.id === id)!,
          values,
        );
      }),
    removeBuilding: (id: string) =>
      write((x) => {
        x.blocks = x.blocks.filter((b) => b.id !== id);
      }),
  };
}
