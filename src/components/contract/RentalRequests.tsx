import { createPortal } from "react-dom";
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Modal } from "../ui/Modal";
import { Consent, View } from "../k23/contracts/ESignatureModal";
import { dayVN } from "../../demo/portfolio";
import { useAppStore } from "../../store/useAppStore";
import type { Room } from "../../types";
import { rental, rentalState, type Rental } from "../../lib/rental069";
import { demoUser, when } from "../../lib/sign060";

const btn =
  "rounded-xl bg-emerald-700 px-4 py-3 text-sm text-white font-bold hover:bg-emerald-800 disabled:opacity-50";
const input =
  "block mt-1 w-full min-w-0 rounded-xl border border-gray-300 p-3 font-normal";
const money = (n: number) => n.toLocaleString("vi-VN") + " đ";
const labels: Record<string, string> = {
  requested: "Chờ chủ trọ duyệt",
  pending: "Chờ người thuê ký",
  signed: "Đã ký hai bên",
  rejected: "Đã từ chối",
  declined: "Đã từ chối ký",
  withdrawn: "Đã rút",
  cancelled: "Đã thu hồi",
  expired: "Hết hạn",
};

export function RentButton({
  room,
  compact = false,
}: {
  room: Room;
  compact?: boolean;
}) {
  const u = useAppStore((s) => s.currentUser);
  const navigate = useNavigate();
  const [open, set] = useState(false);
  const reason = u && u.id === room.ownerId ? "Bạn không thể thuê phòng do chính mình đăng"
    : u && (u.role === "admin" || u.role === "owner") ? "Tài khoản hiện tại dùng để quản lý" : "";
  return (
    <>
      <button
        type="button"
        className={
          compact
            ? "h-11 flex-1 text-xs rounded-xl bg-emerald-700 text-white font-bold"
            : btn
        }
        onClick={() =>
          u
            ? set(true)
            : navigate(
                "/dang-nhap?returnUrl=" + encodeURIComponent(location.pathname),
              )
        }
      >
        Thuê phòng
      </button>
      {open &&
        u &&
        createPortal(
          <Modal
            isOpen
            onClose={() => set(false)}
            title="Đăng ký thuê phòng"
            maxWidth="lg"
          >
            {reason ? <p role="status">{reason}. Hãy đăng nhập bằng tài khoản người thuê khác với tài khoản đăng phòng.</p> : <Apply key={room.id + u.id} room={room} />}
          </Modal>,
          document.body,
        )}
    </>
  );
}

function Apply({ room }: { room: Room }) {
  const user = useAppStore((s) => s.currentUser)!;
  const [name, setName] = useState(user.name || ""),
    [phone, setPhone] = useState(user.phone || "");
  const [starts, start] = useState(""),
    [ends, end] = useState("");
  const [sent, done] = useState(false),
    [busy, wait] = useState(false),
    [error, fail] = useState("");
  const client = useQueryClient();
  if (sent)
    return (
      <div className="space-y-4 py-4">
        <p role="status">Đã gửi yêu cầu. Chủ trọ sẽ xem và ký trước.</p>
        <Link className="font-bold text-emerald-700" to="/lich-hen">
          Theo dõi yêu cầu và ký hợp đồng →
        </Link>
      </div>
    );
  return (
    <form
      className="space-y-4 text-sm"
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        wait(true);
        fail("");
        try {
          await rental(
            "request",
            {
              room_id: room.id,
              rent: room.price,
              deposit: room.deposit ?? 0,
              name: name.trim(),
              phone: phone.trim(),
              starts,
              ends,
            },
            room,
          );
          done(true);
          void client.invalidateQueries({ queryKey: ["rental069"] });
        } catch (e) {
          fail((e as Error).message);
        } finally {
          wait(false);
        }
      }}
    >
      <div className="bg-emerald-50 rounded-xl p-4 text-emerald-900">
        <strong>{room.title}</strong>
        <p>{room.address}</p>
        <p className="mt-2 font-bold">
          {money(room.price)}/tháng · Cọc {money(room.deposit ?? 0)}
        </p>
        <p>Thanh toán hằng tháng vào ngày 5.</p>
      </div>
      <label className="block font-semibold">
        Họ tên người thuê
        <input
          required
          minLength={2}
          maxLength={100}
          className={input}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      <label className="block font-semibold">
        Số điện thoại
        <input
          type="tel"
          required
          pattern="0[35789][0-9]{8}"
          className={input}
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
        />
      </label>
      <p>Email ký hợp đồng · {user.email || "Email đăng nhập đã xác minh"}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <label>
          Ngày nhận phòng
          <input
            type="date"
            className={input}
            required
            min={dayVN()}
            value={starts}
            onChange={(e) => start(e.target.value)}
          />
        </label>
        <label>
          Ngày kết thúc
          <input
            type="date"
            className={input}
            required
            min={starts || dayVN()}
            value={ends}
            onChange={(e) => end(e.target.value)}
          />
        </label>
      </div>
      <label className="block">
        <input type="checkbox" required /> Tôi xác nhận giá, cọc và thời hạn
        trên, đồng ý gửi thông tin liên hệ cho chủ trọ.
      </label>
      <p className="text-xs text-gray-600">
        Yêu cầu này chưa giữ phòng và chưa chuyển tiền cọc. Bạn sẽ ký sau khi
        chủ trọ duyệt.
      </p>
      {error && (
        <p role="alert" className="text-red-700">
          {error}
        </p>
      )}
      <button
        className={btn + " w-full"}
        disabled={busy || !starts || !ends || ends <= starts}
      >
        {busy ? "Đang gửi…" : "Gửi yêu cầu thuê"}
      </button>
      <Link className="block text-center text-emerald-700" to="/lich-hen">
        Xem yêu cầu đã gửi
      </Link>
    </form>
  );
}

export function RentalRequests({ owner = false }: { owner?: boolean }) {
  const u = useAppStore((s) => s.currentUser);
  const client = useQueryClient();
  const [selected, select] = useState("");
  const list = useQuery({
    queryKey: ["rental069", u?.id, demoUser(u)],
    queryFn: () => rental("list"),
    enabled: !!u,
    retry: false,
    refetchInterval: 15000,
  });
  const rows = list.data?.filter((x) => x.mine !== owner) ?? [];
  const active = rows.find((x) => x.id === selected);
  const signed = rows
    .filter((x) => x.state === "signed")
    .map((x) => x.id)
    .join(",");
  useEffect(() => {
    if (!signed) return;
    for (const key of ["k23_contracts", "k23_tenants"])
      void client.invalidateQueries({ queryKey: [key] });
    if (!demoUser(u)) void useAppStore.getState().fetchInitialCloudData();
  }, [signed, client, u?.id]);
  if (!u || u.role === "admin") return null;
  return (
    <section className="rounded-2xl border border-emerald-100 bg-white p-4 shadow-sm text-sm">
      <div className="flex flex-wrap justify-between gap-2">
        <h2 className="font-bold text-emerald-900">
          {owner ? "Yêu cầu thuê phòng" : "Đăng ký thuê & hợp đồng"} (
          {rows.length})
        </h2>
        <button
          type="button"
          className="text-xs font-semibold text-emerald-700"
          onClick={() => list.refetch()}
        >
          Làm mới
        </button>
      </div>
      {list.error && <p role="alert">{list.error.message}</p>}
      <div className="max-h-72 overflow-auto">
        {rows.map((x) => (
          <button
            type="button"
            key={x.id}
            onClick={() => select(x.id)}
            className="w-full text-left flex flex-wrap items-center justify-between gap-2 py-3 border-t mt-2 hover:bg-emerald-50"
          >
            <span className="min-w-0 break-words">
              <b>{x.title}</b>
              <span className="block text-xs text-gray-600">
                {owner ? x.name + " · " : ""}
                {x.starts} – {x.ends} · {money(x.rent)}/tháng
              </span>
            </span>
            <span className="text-xs font-bold text-emerald-700">
              {labels[rentalState(x)]} →
            </span>
          </button>
        ))}
      </div>
      {active &&
        createPortal(
          <Modal
            isOpen
            title={active.code}
            onClose={() => select("")}
            maxWidth="2xl"
          >
            <Decision key={active.id} x={active} close={() => select("")} />
          </Modal>,
          document.body,
        )}
    </section>
  );
}

function Decision({ x, close }: { x: Rental; close: () => void }) {
  const client = useQueryClient();
  const [busy, wait] = useState(false),
    [error, fail] = useState("");
  async function act(op: string, ink?: string) {
    if (busy) return;
    wait(true);
    fail("");
    try {
      await rental(op, { id: x.id, ink, body: x.body });
      await client.invalidateQueries({ queryKey: ["rental069"] });
      close();
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  return (
    <div className="space-y-4 text-sm">
      <p>
        {x.name} · {x.phone}
      </p>
      {x.expires && rentalState(x) === "pending" && (
        <p>Ký trước {when(x.expires)}</p>
      )}
      {x.doc_id && ["pending", "signed"].includes(rentalState(x)) ? (
        <View id={x.doc_id} />
      ) : (
        <pre className="whitespace-pre-wrap break-words bg-slate-50 p-4 rounded-xl text-sm">
          {x.body}
        </pre>
      )}
      {rentalState(x) === "requested" &&
        (x.mine ? (
          <button
            className={btn}
            disabled={busy}
            onClick={() => act("withdraw")}
          >
            Rút yêu cầu
          </button>
        ) : (
          <>
            <p>
              Duyệt và ký để gửi hợp đồng cho người thuê. Phòng chỉ chuyển sang
              đã thuê khi cả hai bên ký. Tiền cọc chưa được thu qua web.
            </p>
            <Consent
              label="Duyệt và ký hợp đồng"
              busy={busy}
              onSign={(ink) => act("approve", ink)}
            />
            <button
              className="text-rose-700 font-bold"
              disabled={busy}
              onClick={() => act("reject")}
            >
              Từ chối yêu cầu
            </button>
          </>
        ))}
      {error && (
        <p role="alert" className="text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
