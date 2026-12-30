import { leaseTerms as terms } from "../components/contract/leaseTerms";
import { supabase } from "./supabase";
import { useAppStore } from "../store/useAppStore";
import type { Room } from "../types";
import { demoUser, signApi, type Doc } from "./sign060";
import {
  sample,
  ownerSampleKey,
  resetSampleCache,
  type Data,
} from "../demo/ownerData";
import { dayVN } from "../demo/portfolio";

export type Rental = {
  id: string;
  room_id: string;
  name: string;
  email: string;
  phone: string;
  title: string;
  starts: string;
  ends: string;
  rent: number;
  deposit: number;
  code: string;
  state: string;
  doc_id?: string;
  expires?: string;
  body: string;
  mine: boolean;
  renter_id: string;
  owner_id: string;
};
type Input = Partial<Rental> & { ink?: string };
const key = "tx-rent-069-demo";
type Example = Rental & { room: Room };
const read = (): Example[] => JSON.parse(sessionStorage.getItem(key) || "[]");
const store = (rows: Example[]) =>
  sessionStorage.setItem(key, JSON.stringify(rows));
export function rentalState(x: Rental) {
  if (
    (x.state === "requested" && x.starts < dayVN()) ||
    (x.state === "pending" && x.expires && Date.parse(x.expires) <= Date.now())
  )
    return "expired";
  return x.state;
}

export async function rental(
  op: string,
  p: Input = {},
  room?: Room,
): Promise<Rental[]> {
  const u = useAppStore.getState().currentUser;
  if (!u) throw Error("Vui lòng đăng nhập");
  if (!demoUser(u)) {
    const { data, error } = await supabase.rpc("rental_069", { op, p });
    if (error)
      throw Error(
        error.code === "PGRST202"
          ? "Chưa cài SQL 069 trên Supabase."
          : error.message,
      );
    return op === "list" ? data : [];
  }
  const rows = read();
  const owner = u.role === "owner";
  if (op === "list")
    return rows
      .filter(
        (x) =>
          (owner || x.renter_id === u.id) &&
          (!p.room_id || p.room_id === x.room_id),
      )
      .map((x) => ({ ...x, mine: x.renter_id === u.id }));
  if (op === "request" && room && !owner) {
    if (
      rows.some(
        (x) =>
          x.room_id === room.id &&
          ["requested", "pending", "signed"].includes(rentalState(x)),
      )
    )
      throw Error("Đã có yêu cầu hoặc hợp đồng cho phòng này.");
    const id = crypto.randomUUID(),
      code = "HD-" + id.slice(0, 8),
      email = u.email || "demo@example.test";
    const title = room.title + " · " + room.address;
    rows.unshift({
      id,
      room_id: room.id,
      owner_id: room.ownerId,
      renter_id: u.id,
      mine: true,
      room,
      title,
      code,
      email,
      name: p.name!,
      phone: p.phone!,
      starts: p.starts!,
      ends: p.ends!,
      rent: room.price,
      deposit: room.deposit ?? 0,
      state: "requested",
      body: [
        "HỢP ĐỒNG THUÊ PHÒNG " + code,
        "Bên A (Chủ trọ): " + room.ownerName,
        "Bên B (Người thuê): " + p.name + " · " + email,
        terms[0],
        title,
        terms[1],
        p.starts + " đến " + p.ends,
        terms[2],
        terms[3],
        "Giá thuê (đồng/tháng): " + room.price,
        "Thanh toán mỗi 1 tháng, ngày 5",
        terms[4],
        "Tiền cọc (đồng): " + (room.deposit ?? 0),
        ...terms.slice(5),
      ].join("\n"),
    });
  } else {
    const x = rows.find((x) => x.id === p.id);
    if (!x || rentalState(x) !== "requested")
      throw Error("Yêu cầu không còn hiệu lực");
    if (owner && op === "approve" && p.ink && p.body === x.body) {
      if (!sample()) throw Error("Cần phiên chủ trọ demo");
      if (
        sample()?.contracts.some(
          (c) => c.room_id === x.room_id && c.status !== "terminated",
        )
      )
        throw Error("Phòng đã thuê");
      const doc = await signApi<Doc>("create", {
        contract_id: x.id,
        code: x.code,
        kind: "lease",
        email: x.email,
        body: x.body,
        ink: p.ink,
      });
      x.owner_id = u.id;
      x.doc_id = doc.id;
      x.expires = doc.expires;
      x.state = "pending";
    } else if (owner && op === "reject") x.state = "rejected";
    else if (!owner && x.renter_id === u.id && op === "withdraw")
      x.state = "withdrawn";
    else throw Error("Không có quyền");
  }
  store(rows);
  return [];
}

// Called only by the local signing simulator. Never write to the cloud here.
export function finishDemoLease(doc: Doc, op: string) {
  const rows = read(),
    x = rows.find((r) => r.doc_id === doc.id);
  if (!x) return;
  const user = useAppStore.getState().currentUser;
  if (
    !demoUser(user) ||
    !user ||
    rentalState(x) !== "pending" ||
    (op === "cancelled" ? x.owner_id : x.renter_id) !== user.id
  )
    throw Error("Đăng nhập đúng vai trò demo để xác nhận");
  if (op === "signed") {
    const raw = sessionStorage.getItem(ownerSampleKey);
    if (!raw) throw Error("Phiên chủ trọ demo đã kết thúc");
    const d: Data = JSON.parse(raw);
    if (
      d.owner !== x.owner_id ||
      d.contracts.some(
        (c) => c.room_id === x.room_id && c.status !== "terminated",
      )
    )
      throw Error("Phòng không còn trống");
    let r = d.rooms.find((r) => r.id === x.room_id);
    if (!r) {
      r = { ...x.room, ownerId: d.owner, status: "Đã cho thuê" };
      d.rooms.push(r);
      if (!d.blocks.some((b) => b.id === r!.buildingId)) {
        d.blocks.push({
          ...d.blocks[0],
          id: r.buildingId,
          name: r.buildingName,
          address: r.address,
          district: r.district,
          totalRooms: 1,
          availableRooms: 0,
          images: r.images,
        });
      }
    }
    r.status = "Đã cho thuê";
    const tenant = {
      id: crypto.randomUUID(),
      owner_id: d.owner,
      full_name: x.name,
      email: x.email,
      phone: x.phone,
    };
    d.contracts.unshift({
      id: x.id,
      contract_code: x.code,
      owner_id: d.owner,
      room_id: r.id,
      room: {
        id: r.id,
        room_number: r.roomNumber,
        title: r.title,
        building_id: r.buildingId,
        building_name: r.buildingName,
      },
      tenant,
      tenant_id: tenant.id,
      members: [tenant],
      status: "active",
      rent_amount: x.rent,
      deposit_amount: x.deposit,
      start_date: x.starts,
      end_date: x.ends,
      payment_cycle_months: 1,
      payment_due_day: 5,
    });
    sessionStorage.setItem(ownerSampleKey, JSON.stringify(d));
    resetSampleCache();
  }
  x.state = op;
  store(rows);
}
