import { useState, useEffect } from "react";
import { DashboardSidebar } from "../components/layout/DashboardSidebar";
import { demoViews } from "./navigation";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  seed,
  active,
  dayVN,
  period,
  buildings,
  member,
  bill,
  collect,
  type Portfolio,
  type Lease,
  type Room,
} from "./portfolio";
import "./demo.css";
const key = "tx-owner-sandbox-v1",
  ttl = 86400000;
const money = (v: number) => v.toLocaleString("vi-VN") + " ₫";
function load(): Portfolio {
  try {
    const value = JSON.parse(sessionStorage.getItem(key) || "null");
    if (value?.rooms?.length === 37 && Date.now() - value.created < ttl)
      return value;
  } catch {}
  return seed();
}
const paths = new Map<string, string>();
for (const [path, view] of demoViews)
  if (!paths.has(view)) paths.set(view, path);
const sections = Array.from(paths.keys());
export default function DemoPortfolio({ view }: { view: string }) {
  const navigate = useNavigate();
  const [data, set] = useState(load),
    [error, warn] = useState("");
  const [params, go] = useSearchParams();
  const [filter, select] = useState(-1),
    [query, search] = useState("");
  const room = data.rooms.find((r) => r.id === params.get("room"));
  const section =
    view === "Phòng" && paths.has(params.get("view") || "")
      ? params.get("view")!
      : view;
  useEffect(() => {
    if (!room) return;
    const target =
      params.get("person") ||
      params.get("focus") ||
      (section === "Điện nước" ? "meters" : "");
    const frame = requestAnimationFrame(() => {
      const el = target && document.getElementById("sample-" + target);
      if (el) el.scrollIntoView({ block: "center" });
      else window.scrollTo(0, 0);
    });
    return () => cancelAnimationFrame(frame);
  }, [params, room?.id, section]);
  const today = dayVN(),
    current = period(today, 0);
  useEffect(() => {
    try {
      sessionStorage.setItem(key, JSON.stringify(data));
      warn("");
    } catch {
      warn("Trình duyệt không lưu được thay đổi. F5 có thể khôi phục mẫu.");
    }
    const timer = setTimeout(
      () => set(seed()),
      Math.max(0, data.created + ttl - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [data]);
  function change(fn: (copy: Portfolio, r: Room) => void) {
    try {
      const copy = structuredClone(data);
      fn(
        copy,
        copy.rooms.find((r) => r.id === room?.id)!,
      );
      set(copy);
    } catch (e) {
      warn((e as Error).message);
    }
  }
  const rooms = data.rooms.filter((r) => filter < 0 || filter === r.building);
  const invoices = data.bills.filter((i) => rooms.some((r) => r.id === i.room));
  const occupied = rooms.filter(active);
  const people = occupied.flatMap((r) => active(r)!.people);
  const visible = rooms.filter((r) =>
    [
      r.id,
      buildings[r.building].name,
      ...r.leases.flatMap((l) => [
        l.id,
        ...l.people.flatMap((p) => [p.name, p.id]),
      ]),
    ]
      .join(" ")
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  const due = invoices.reduce((s, i) => s + i.total - i.paid, 0);
  const collected = invoices.reduce((s, i) => s + i.paid, 0);
  const open = (r: Room, view = section) => go({ room: r.id, view });
  const nav = (view: string) => navigate(paths.get(view)!);
  const building = room && buildings[room.building];
  const lease = room && active(room);
  const history = data.bills.filter((i) => i.room === room?.id).reverse();
  const last = history.find((i) => i.lease === lease?.id);
  const previous = last?.next || lease?.initial || [0, 0];
  function card(l: Lease, r: Room) {
    const b = buildings[r.building];
    return (
      <article id={"sample-" + l.id} key={l.id} className="tx-contract">
        <small>
          {l.closed ? "Đã thanh lý • " + l.closed : "Đang hiệu lực"} · {l.id}
        </small>
        <h2>Hợp đồng thuê phòng {r.number}</h2>
        <p>
          Bên cho thuê • Trần Quốc Tuấn (mẫu) · {b.address}, {b.name}
        </p>
        <p>
          Bên thuê • {l.people[0].name} · {l.people[0].id}
        </p>
        <p>
          {l.start} → {l.end} · Tiền thuê {money(l.rent)}/tháng · Cọc{" "}
          {money(l.rent)}
        </p>
        <p>
          Thu ngày 05 hàng tháng. Điện {money(b.power)}/kWh · Nước{" "}
          {money(b.water)}/m³ · Internet {money(b.internet)} · Dịch vụ{" "}
          {money(b.service)}
        </p>
        <p>
          Bàn giao 1 giường, 1 tủ, 2 chìa khóa. Điện {l.initial[0]} kWh · Nước{" "}
          {l.initial[1]} m³. Báo trước 30 ngày khi trả phòng. Đối soát công nợ
          trước khi hoàn cọc.
        </p>
        <p>Chữ ký mẫu • Tuấn / {l.people[0].name.split(" ").pop()}</p>
        {l.history.map((s, i) => (
          <p key={i}>{s}</p>
        ))}
        <div className="flex flex-wrap gap-2">
          <button
            onClick={(e) => {
              const el = e.currentTarget.closest("article")!;
              el.classList.add("tx-print");
              try {
                window.print();
              } finally {
                el.classList.remove("tx-print");
              }
            }}
          >
            In / Lưu PDF
          </button>
          {!l.closed && (
            <>
              <button
                onClick={() =>
                  change((_, r) => {
                    const a = active(r)!;
                    a.history.push(
                      "Gia hạn 12 tháng ngày " + today + " • Hạn cũ " + a.end,
                    );
                    a.end = period(a.end, 12) + a.end.slice(7);
                  })
                }
              >
                Gia hạn 12 tháng
              </button>
              <button
                disabled={l.people.length >= 4}
                onClick={() =>
                  change((d, r) =>
                    active(r)!.people.push(member(d.serial++, today)),
                  )
                }
              >
                Thêm người mẫu
              </button>
              <button
                onClick={() =>
                  confirm(
                    "Thanh lý hợp đồng mẫu? Công nợ cũ vẫn được giữ lại.",
                  ) &&
                  change((_, r) => {
                    const a = active(r)!;
                    a.closed = today;
                    a.history.push(
                      "Thanh lý ngày " + today + " • Chờ đối soát cọc",
                    );
                  })
                }
              >
                Thanh lý
              </button>
            </>
          )}
        </div>
        <h3>{l.people.length} thành viên · Bấm để xem hồ sơ</h3>
        {l.people.map((p, i) => (
          <details
            id={"sample-" + p.id}
            key={p.id}
            open={params.get("person") === p.id}
          >
            <summary>
              <span className="tx-avatar">
                {p.name
                  .split(" ")
                  .map((n) => n[0])
                  .join("")}
              </span>{" "}
              {p.name} · {i ? "Ở cùng" : "Đại diện"} · {p.id}
            </summary>
            <div className="grid gap-3 mt-3 sm:grid-cols-2">
              <div>
                <p>
                  {p.birth} · {p.sex} · {p.job}
                </p>
                <p>
                  {p.phone} · {p.email}
                </p>
                <p>
                  Quê quán • {p.address.split(", ")[1]} · Thường trú •{" "}
                  {p.address}
                </p>
                <p>Khẩn cấp • {p.emergency}</p>
                <p>{p.vehicle}</p>
                <p>
                  Vào {p.joined} {l.closed && " • Rời " + l.closed}
                </p>
                <p>Tạm trú • {p.registered ? "Đã đăng ký" : "Chờ đăng ký"}</p>
                {!p.registered && !l.closed && (
                  <button
                    onClick={() =>
                      change((_, r) => {
                        active(r)!.people[i].registered = true;
                      })
                    }
                  >
                    Ghi nhận tạm trú mẫu
                  </button>
                )}
              </div>
              <div>
                {["Mặt trước", "Mặt sau"].map((face, index) => (
                  <div className="tx-id" key={face}>
                    <b>CCCD minh họa · {face}</b>
                    <p>
                      {index
                        ? "Cấp 01/06/2023 • Nơi cấp giả lập • Hết hạn 01/06/2033"
                        : p.id + " • " + p.name + " • " + p.birth}
                    </p>
                    <strong>DEMO • KHÔNG CÓ GIÁ TRỊ PHÁP LÝ</strong>
                  </div>
                ))}
              </div>
            </div>
          </details>
        ))}
      </article>
    );
  }
  return (
    <div className="flex bg-gray-50 min-h-[calc(100vh-4rem)]">
      <DashboardSidebar
        role="owner"
        demoBookings={data.rooms.filter((r) => r.appointment).length}
      />
      <main className="tx-demo flex-1 min-w-0">
        <header>
          <div className="flex flex-wrap gap-3 justify-between items-center">
            <div>
              <small>TRỌ XINH / CHỦ TRỌ DEMO</small>
              <h1>
                {room
                  ? "Phòng " + room.id
                  : section === "Phòng"
                    ? "Sổ quản lý nhà trọ"
                    : section === "Tòa nhà"
                      ? "Tòa nhà & Biểu phí"
                      : section}
              </h1>
            </div>
            <button
              onClick={() => {
                if (confirm("Khôi phục toàn bộ dữ liệu mẫu trong tab này?")) {
                  set(seed());
                  select(-1);
                  search("");
                  nav("Phòng");
                }
              }}
            >
              Khôi phục mẫu
            </button>
          </div>
          <p>
            Dữ liệu hư cấu riêng trong tab • Tự đặt lại sau 24 giờ • Không thu
            tiền thật
          </p>
        </header>
        {error && <p role="alert">{error}</p>}
        {room && building ? (
          <div>
            <button onClick={() => nav(section)}>
              ← Danh sách · {section}
            </button>
            <article>
              <small>
                TRỌ XINH {building.name} · {building.address}
              </small>
              <h2>
                {money(room.rent)}/tháng ·{" "}
                {lease ? "Đang thuê" : room.issue ? "Đang sửa" : "Còn trống"}
              </h2>
              <p>
                32 m² · {lease?.people.length || 0}/4 người · Quản lý{" "}
                {building.staff}
              </p>
              {room.issue && (
                <button
                  onClick={() =>
                    change((_, r) => {
                      r.issue = "";
                      r.cost += 150000;
                    })
                  }
                >
                  Xử lý {room.issue} · 150.000 ₫
                </button>
              )}
              {room.appointment && <p>Lịch xem • {room.appointment}</p>}
              {!lease && !room.issue && (
                <button
                  onClick={() =>
                    change((d, r) => {
                      r.appointment = "";
                      r.leases.unshift({
                        id: "HD-DEMO-" + r.id + "-" + (d.serial + 1),
                        people: [member(d.serial++, today)],
                        start: today,
                        end: period(today, 12) + "-01",
                        closed: "",
                        history: [],
                        initial: history[0]?.next || [0, 0],
                        rent: r.rent,
                      });
                    })
                  }
                >
                  Tạo hợp đồng mẫu
                </button>
              )}
            </article>
            {lease && card(lease, room)}
            {lease && last?.month !== current && (
              <article>
                <h2>Chốt điện nước · {current}</h2>
                <p>
                  Chỉ số đầu kỳ từ {last?.month || "bàn giao"} · {previous[0]}{" "}
                  kWh / {previous[1]} m³
                </p>
                <form
                  id="sample-meters"
                  key={lease.id}
                  onSubmit={(e) => {
                    e.preventDefault();
                    const values = new FormData(e.currentTarget);
                    change((d) =>
                      d.bills.push(
                        bill(room, lease, current, previous, [
                          Number(values.get("power")),
                          Number(values.get("water")),
                        ]),
                      ),
                    );
                  }}
                >
                  <label>
                    Điện mới (kWh){" "}
                    <input
                      name="power"
                      type="number"
                      required
                      min={previous[0]}
                      max={999999}
                      defaultValue={previous[0] + 100}
                    />
                  </label>
                  <label>
                    Nước mới (m³){" "}
                    <input
                      name="water"
                      type="number"
                      required
                      min={previous[1]}
                      max={999999}
                      defaultValue={previous[1] + 8}
                    />
                  </label>
                  <button className="selected">Tạo hóa đơn mẫu</button>
                </form>
              </article>
            )}
            <h2>Hóa đơn · {history.length}</h2>
            {history.map((i) => {
              const debt = i.total - i.paid;
              return (
                <article
                  id={"sample-" + i.lease + i.month}
                  key={i.lease + i.month}
                >
                  <small>
                    {i.lease} / {i.month}
                  </small>
                  <h3>
                    {money(i.total)} ·{" "}
                    {debt
                      ? i.paid
                        ? "Đã thu một phần"
                        : today > i.month + "-05"
                          ? "Quá hạn"
                          : "Chưa thu"
                      : "Đã thu đủ"}
                  </h3>
                  <p>
                    Điện {i.previous[0]} → {i.next[0]} kWh · {money(i.power)} /
                    Nước {i.previous[1]} → {i.next[1]} m³ · {money(i.water)}
                  </p>
                  <p>
                    Tiền phòng{" "}
                    {money(
                      i.total -
                        i.power -
                        i.water -
                        building.internet -
                        building.service,
                    )}{" "}
                    · Internet {money(building.internet)} · Dịch vụ{" "}
                    {money(building.service)}
                  </p>
                  {i.receipts.map((x, k) => (
                    <p key={k}>
                      Đã thu {x.date} · {money(x.amount)}
                    </p>
                  ))}
                  {debt > 0 && (
                    <button
                      onClick={() =>
                        change((d) =>
                          collect(d.bills[data.bills.indexOf(i)], debt, today),
                        )
                      }
                    >
                      Thu mẫu {money(debt)}
                    </button>
                  )}
                </article>
              );
            })}
            {room.leases.filter((l) => l.closed).map((l) => card(l, room))}
          </div>
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-4">
              {["Tất cả", ...buildings.map((b) => b.name)].map((n, i) => (
                <button
                  key={n}
                  className={filter === i - 1 ? "selected" : ""}
                  onClick={() => select(i - 1)}
                >
                  {n}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              {[
                ["Đã thuê", occupied.length + "/" + rooms.length + " phòng"],
                ["Đang ở", people.length + " người"],
                ["Đã thu các kỳ", money(collected)],
                ["Còn phải thu", money(due)],
              ].map(([label, value]) => (
                <article key={label}>
                  <small>{label}</small>
                  <h3>{value}</h3>
                </article>
              ))}
            </div>
            <details>
              <summary>Doanh thu theo kỳ · {invoices.length} hóa đơn</summary>
              {[...new Set(invoices.map((i) => i.month))].sort().map((m) => {
                const list = invoices.filter((i) => i.month === m),
                  paid = list.reduce((s, i) => s + i.paid, 0),
                  sum = list.reduce((s, i) => s + i.total, 0);
                return (
                  <p key={m}>
                    {m} · {money(paid)} / {money(sum)}{" "}
                    <progress value={paid} max={sum} />
                  </p>
                );
              })}
            </details>
            <nav className="flex gap-2 flex-wrap my-4 md:hidden">
              {sections.map((s) => (
                <button
                  key={s}
                  className={section === s ? "selected" : ""}
                  onClick={() => nav(s)}
                >
                  {s}
                </button>
              ))}
            </nav>
            <input
              className="w-full"
              placeholder="Tìm phòng, tên thành viên, mã CCCD mẫu hoặc hợp đồng"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
            {section === "Hóa đơn" ? (
              <div className="tx-list">
                {invoices
                  .filter((i) => visible.some((r) => r.id === i.room))
                  .sort((a, b) => b.month.localeCompare(a.month))
                  .map((i) => (
                    <button
                      key={i.lease + i.month}
                      onClick={() =>
                        go({
                          room: i.room,
                          view: section,
                          focus: i.lease + i.month,
                        })
                      }
                    >
                      {i.month} · {i.room} · {money(i.total)} ·{" "}
                      {i.paid === i.total
                        ? "Đã thu đủ"
                        : "Còn " + money(i.total - i.paid)}
                    </button>
                  ))}
              </div>
            ) : (
              buildings.map((b, index) => {
                const list = visible.filter((r) => r.building === index);
                if (!list.length) return null;
                return (
                  <section key={b.code}>
                    <h2>Trọ Xinh {b.name}</h2>
                    <p>
                      {b.address} · Quản lý {b.staff} · Điện {money(b.power)} ·
                      Nước {money(b.water)} · Internet {money(b.internet)} ·
                      Dịch vụ {money(b.service)}
                    </p>
                    <div className="tx-list">
                      {list.map((r) => {
                        const l = active(r);
                        if (section === "Thành viên")
                          return l?.people.map((p, i) => (
                            <button
                              key={p.id}
                              onClick={() =>
                                go({ room: r.id, view: section, person: p.id })
                              }
                            >
                              {p.name} · {r.id}
                              <p>
                                {p.id} · {i ? "Ở cùng" : "Đại diện"} ·{" "}
                                {p.registered ? "Đã tạm trú" : "Chờ tạm trú"}
                              </p>
                            </button>
                          ));
                        if (section === "Hợp đồng")
                          return r.leases.map((a) => (
                            <button
                              key={a.id}
                              onClick={() =>
                                go({ room: r.id, view: section, focus: a.id })
                              }
                            >
                              {a.id}
                              <p>
                                {a.people[0].name} ·{" "}
                                {a.closed
                                  ? "Đã thanh lý"
                                  : a.end <= period(today, 1) + "-01"
                                    ? "Sắp hết hạn"
                                    : "Hiệu lực đến " + a.end}
                              </p>
                            </button>
                          ));
                        if (section === "Lịch hẹn" && !r.appointment)
                          return null;
                        if (section === "Điện nước" && !l) return null;
                        if (
                          section === "Vận hành" &&
                          !r.issue &&
                          !r.cost &&
                          !r.appointment
                        )
                          return null;
                        return (
                          <button key={r.id} onClick={() => open(r)}>
                            <small>
                              {l
                                ? "Đang thuê"
                                : r.issue
                                  ? "Đang sửa"
                                  : "Còn trống"}{" "}
                              · {money(r.rent)}
                            </small>
                            <h3>Phòng {r.id}</h3>
                            <p>
                              {section === "Vận hành"
                                ? [
                                    r.issue,
                                    r.appointment,
                                    r.cost ? "Chi phí " + money(r.cost) : "",
                                  ]
                                    .filter(Boolean)
                                    .join(" · ")
                                : section === "Điện nước"
                                  ? invoices.some(
                                      (i) =>
                                        i.lease === l?.id &&
                                        i.month === current,
                                    )
                                    ? "Đã chốt"
                                    : "Chưa chốt " + current
                                  : l
                                    ? l.people[0].name +
                                      " · " +
                                      l.people.length +
                                      " người"
                                    : r.appointment ||
                                      r.issue ||
                                      "Sẵn sàng cho thuê"}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  </section>
                );
              })
            )}
            {!visible.length && <p>Không có phòng phù hợp.</p>}
          </>
        )}
      </main>
    </div>
  );
}
