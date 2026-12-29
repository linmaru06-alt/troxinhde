import { ownerSampleKey, resetSampleCache, type Data } from "./ownerData";
import type { User } from "../types";
import { futureVisit } from "../lib/viewingSlots";
export const sampleRenter = "00000000-0000-0000-0000-000000000003";
export function sharedVisit(u?: User | null) {
  if (
    !u?.isDemoAccount ||
    (u.firebaseUid !== "demo_renter_troxinh" && u.id !== sampleRenter)
  )
    return;
  const raw = sessionStorage.getItem(ownerSampleKey);
  if (!raw) return;
  const d: Data = JSON.parse(raw);
  if (Date.now() - d.created >= 86400000) return;
  const b = d.bookings.find((v) => v.renterId === sampleRenter);
  if (!b) return;
  return {
    row: {
      id: b.id,
      rooms: { title: "DEMO • " + b.roomTitle },
      requested_date: b.date,
      requested_time: b.timeSlot,
      owner_response_note: b.ownerResponseNote,
      status: visitStatus(b.status),
    },
    respond(accept: boolean) {
      const proposal = b.status === "Đổi giờ";
      if (
        (accept && !proposal) ||
        !["Chờ chủ trọ xác nhận", "Đã xác nhận", "Đổi giờ"].includes(
          b.status,
        ) ||
        !futureVisit(b.date, proposal ? b.ownerResponseNote || "" : b.timeSlot)
      )
        throw Error("Lịch mẫu đã thay đổi hoặc hết hạn");
      if (accept) b.timeSlot = b.ownerResponseNote!;
      b.status = accept ? "Đã xác nhận" : "Đã hủy";
      b.rawStatus = visitStatus(b.status);
      sessionStorage.setItem(ownerSampleKey, JSON.stringify(d));
      resetSampleCache();
      return { success: true, error: "" };
    },
  };
}
export function visitStatus(status: string) {
  return (
    (
      {
        "Đã xác nhận": "confirmed",
        "Đã hủy": "cancelled",
        "Đã hoàn thành": "completed",
        "Đổi giờ": "rescheduled",
        "Hết hạn": "expired",
      } as Record<string, string>
    )[status] || "pending"
  );
}
