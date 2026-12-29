import { useEffect, useState } from "react";
import type { ViewingRequestItem } from "./api/bookings";
export const timeSlots = [
  { label: "08:30 - 09:30", period: "Sáng" },
  { label: "09:30 - 10:30", period: "Sáng" },
  { label: "10:30 - 11:30", period: "Trưa" },
  { label: "14:00 - 15:00", period: "Chiều" },
  { label: "15:30 - 16:30", period: "Chiều" },
  { label: "17:30 - 18:30", period: "Tối" },
  { label: "19:00 - 20:00", period: "Tối" },
];

// Việt Nam dùng UTC+7 quanh năm, độc lập với múi giờ máy khách.
export const vietnamDay = (now: number) =>
  new Date(now + 7 * 3600000).toISOString().slice(0, 10);

export function futureVisit(date: string, slot: string, now = Date.now()) {
  const start = slot?.match(/^(\d{2}:\d{2})/)?.[1];
  return !!start && Date.parse(date + "T" + start + ":00+07:00") > now;
}

export function useVisitClock() {
  const [now, setNow] = useState(() => Math.floor(Date.now() / 60000) * 60000);
  useEffect(() => {
    const refresh = () => setNow(Math.floor(Date.now() / 60000) * 60000);
    const timer = setInterval(refresh, 1000);
    window.addEventListener("focus", refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, []);
  return now;
}

export function expiredVisit(
  status: string,
  day: string,
  slot: string,
  proposal: string | undefined,
  now: number,
) {
  if (status === "pending" || status === "Chờ chủ trọ xác nhận")
    return !futureVisit(day, slot, now);
  if (status === "rescheduled" || status === "Đổi giờ")
    return !futureVisit(day, proposal || "", now);
  return false;
}

export function ownerVisit(
  b: ViewingRequestItem,
  now: number,
): ViewingRequestItem {
  return expiredVisit(b.status, b.date, b.timeSlot, b.ownerResponseNote, now)
    ? { ...b, status: "Hết hạn" }
    : b;
}
