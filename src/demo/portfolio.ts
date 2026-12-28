export const buildings = [
  {
    code: "CG",
    name: "Cầu Giấy",
    address: "Ngõ Mẫu A • Dịch Vọng",
    staff: "Vũ Mai An",
    count: 15,
    leased: 12,
    rent: 3500000,
    power: 3500,
    water: 25000,
    internet: 100000,
    service: 100000,
  },
  {
    code: "TX",
    name: "Thanh Xuân",
    address: "Ngõ Mẫu B • Nhân Chính",
    staff: "Lê Nam Sơn",
    count: 12,
    leased: 10,
    rent: 3200000,
    power: 3600,
    water: 23000,
    internet: 80000,
    service: 120000,
  },
  {
    code: "HD",
    name: "Hà Đông",
    address: "Ngõ Mẫu C • Mộ Lao",
    staff: "Đỗ An Nhiên",
    count: 10,
    leased: 8,
    rent: 2900000,
    power: 3300,
    water: 20000,
    internet: 90000,
    service: 80000,
  },
];
export type Building = (typeof buildings)[number];
export function dayVN(now = Date.now()) {
  return new Date(now + 7 * 3600000).toISOString().slice(0, 10);
}
export function period(day: string, delta: number) {
  const [y, m] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + delta, 1)).toISOString().slice(0, 7);
}
export function member(i: number, joined: string) {
  const names = ["Nguyễn Minh Anh", "Trần Thu Hà", "Lê Ngọc Linh"];
  const family = "Phạm Võ Lý Bùi Đào Đặng Hoàng Vũ Cao Đỗ".split(" ");
  const given = [
    "Gia Bảo",
    "An Bình",
    "Thùy Dương",
    "Mạnh Hùng",
    "Thảo My",
    "Minh Tâm",
    "Hải Yến",
    "Hà Phương",
    "Đức Anh",
    "Quốc Việt",
  ];
  return {
    id: "DEMO-" + String(i + 1).padStart(4, "0"),
    name: names[i] || family[i % 10] + " " + given[Math.floor(i / 10) % 10],
    joined,
    birth:
      1995 +
      (i % 10) +
      "-" +
      String((i % 12) + 1).padStart(2, "0") +
      "-" +
      String((i % 27) + 1).padStart(2, "0"),
    sex: i < 3 || [2, 4, 6, 7].includes(Math.floor(i / 10) % 10) ? "Nữ" : "Nam",
    job: [
      "Sinh viên • Đại học Mẫu",
      "Kế toán • Công ty Mẫu",
      "Kỹ sư • Xưởng Mẫu",
    ][i % 3],
    address:
      "Nhà mẫu " +
      (i + 1) +
      ", " +
      ["Hà Nội", "Hải Phòng", "Nam Định", "Nghệ An"][i % 4],
    phone: "SĐT-DEMO-" + (i + 1),
    email: "khach" + (i + 1) + "@example.invalid",
    emergency: "Người thân • DEMO-LH-" + (i + 1),
    vehicle: (i % 2 ? "Xe máy" : "Xe điện") + " • DEMO-XE-" + (i + 1),
    registered: i % 5 !== 2,
  };
}
export type Lease = {
  id: string;
  start: string;
  end: string;
  closed: string;
  people: ReturnType<typeof member>[];
  history: string[];
  initial: number[];
  rent: number;
};
export type Room = {
  id: string;
  building: number;
  number: number;
  rent: number;
  leases: Lease[];
  issue: string;
  cost: number;
  appointment: string;
};
export function active(r: Room) {
  return r.leases.find((l) => !l.closed);
}
export function bill(
  r: Room,
  l: Lease,
  month: string,
  previous: number[],
  next: number[],
) {
  if (
    next.some(
      (v, i) => !Number.isSafeInteger(v) || v < previous[i] || v > 999999,
    )
  )
    throw Error("Chỉ số mới phải là số nguyên từ chỉ số cũ đến 999999.");
  const b = buildings[r.building];
  const power = (next[0] - previous[0]) * b.power,
    water = (next[1] - previous[1]) * b.water;
  return {
    room: r.id,
    lease: l.id,
    month,
    previous,
    next,
    power,
    water,
    total: power + water + l.rent + b.internet + b.service,
    paid: 0,
    receipts: [] as { date: string; amount: number }[],
  };
}
export type Bill = ReturnType<typeof bill>;
export function collect(invoice: Bill, amount: number, date: string) {
  if (
    !Number.isSafeInteger(amount) ||
    amount <= 0 ||
    amount > invoice.total - invoice.paid
  )
    throw Error("Số tiền vượt dư nợ hoặc không hợp lệ.");
  invoice.paid += amount;
  invoice.receipts.push({ date, amount });
}
export function seed(now = Date.now()) {
  const today = dayVN(now),
    month = (n: number) => period(today, n);
  const rooms: Room[] = [],
    bills: Bill[] = [];
  let serial = 0,
    occupied = 0;
  buildings.forEach((b, building) => {
    for (let i = 0; i < b.count; i++) {
      const number = 101 + Math.floor(i / 5) * 100 + (i % 5),
        id = b.code + "-" + number;
      const r: Room = {
        id,
        number,
        building,
        rent: b.rent + (i % 3) * 100000,
        leases: [],
        issue:
          i === 2
            ? "Vòi nước rò rỉ"
            : i === b.count - 1
              ? "Đang sửa phòng"
              : "",
        cost: i === 1 ? 250000 : 0,
        appointment: i === b.leased ? "Khách mẫu • 15:00 ngày mai" : "",
      };
      rooms.push(r);
      function lease(old: boolean) {
        const start = month(old ? -20 : -8) + "-01";
        const l: Lease = {
          id: "HD-DEMO-" + id + (old ? "-01" : "-02"),
          start,
          end: month(old ? -9 : occupied < 5 ? 1 : 4) + "-01",
          closed: old ? month(-9) + "-01" : "",
          history: old ? ["Đã thanh lý, hoàn cọc"] : [],
          people: Array.from(
            { length: old ? 1 : occupied % 3 === 0 ? 3 : 2 },
            () => member(serial++, start),
          ),
          initial: [100 + rooms.length * 40, 20 + rooms.length * 5],
          rent: r.rent,
        };
        r.leases.push(l);
        return l;
      }
      if (i < b.leased) {
        const l = lease(false);
        let last = [l.initial[0] + 500, l.initial[1] + 40];
        for (let k = -3; k < 0; k++) {
          const inv = bill(r, l, month(k), last, [
            last[0] + 100 + ((occupied * 7) % 40),
            last[1] + 8 + (occupied % 4),
          ]);
          last = inv.next;
          if (k !== -1 || occupied % 5 > 1)
            collect(inv, inv.total, month(k) + "-05");
          else if (occupied % 5 === 1) collect(inv, 1000000, month(k) + "-04");
          bills.push(inv);
        }
        occupied++;
      }
      if (i < [4, 3, 3][building]) lease(true);
    }
  });
  return { rooms, bills, created: now, serial };
}
export type Portfolio = ReturnType<typeof seed>;
