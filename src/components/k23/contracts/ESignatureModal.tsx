import { useState, useRef, useEffect, type PointerEvent } from "react";
import { createPortal } from "react-dom";
import { useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import type { K23Contract } from "../../../types/k23Tenants";
import { useAppStore } from "../../../store/useAppStore";
import {
  signApi,
  useSign,
  state,
  when,
  makePdf,
  sha,
  demoUser,
  type Doc,
} from "../../../lib/sign060";
import { generateCT01Document } from "../../../utils/k23Ct01Generator";
const primary =
  "rounded-xl px-4 py-2 text-xs font-bold bg-emerald-700 text-white disabled:opacity-50";
const secondary =
  "rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-700 font-bold bg-white disabled:opacity-50";
const input = "w-full rounded-lg border p-2 text-sm text-slate-900 bg-white";
const title = (d: Doc) =>
  (d.kind === "lease" ? "Hợp đồng " : "Thanh lý ") +
  d.code +
  " · Bản " +
  d.version;
function useTask() {
  const [busy, setBusy] = useState(false),
    [message, tell] = useState("");
  const client = useQueryClient();
  async function run(fn: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    tell("");
    try {
      await fn();
      await client.invalidateQueries({ queryKey: ["sign060"] });
      await client.invalidateQueries({queryKey:["rental069"]});
    } catch (e) {
      tell(
        e instanceof Error ? e.message : "Không lưu được. Vui lòng thử lại.",
      );
    } finally {
      setBusy(false);
    }
  }
  return {
    busy,
    run,
    tell,
    notice: (
      <p
        role="status"
        className="text-sm font-medium text-amber-800 break-words"
      >
        {busy ? "Đang xử lý…" : message}
      </p>
    ),
  };
}
function Pad({
  change,
  template = true,
}: {
  change: (v: string) => void;
  template?: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const active = useRef<number | null>(null);
  const saved = useSign<string>("mark", {}, template);
  const [reuse, set] = useState(false);
  function point(e: PointerEvent<HTMLCanvasElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    return [
      ((e.clientX - r.left) * 800) / r.width,
      ((e.clientY - r.top) * 240) / r.height,
    ] as const;
  }
  function clear() {
    ref.current?.getContext("2d")?.clearRect(0, 0, 800, 240);
    set(false);
    change("");
  }
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <b>Ký bằng tay</b>
        {saved.data && (
          <button
            type="button"
            className={secondary}
            onClick={() => {
              set(true);
              change(saved.data!);
            }}
          >
            Dùng chữ ký đã lưu
          </button>
        )}
        <button type="button" className={secondary} onClick={clear}>
          Ký lại
        </button>
      </div>
      {reuse ? (
        <img className="h-24" src={saved.data} alt="Mẫu chữ ký" />
      ) : (
        <canvas
          aria-label="Vùng ký tên"
          className="w-full touch-none bg-white border border-dashed border-emerald-500 rounded-xl"
          width={800}
          height={240}
          ref={ref}
          onPointerDown={(e) => {
            if (!e.isPrimary) return;
            const c = e.currentTarget;
            c.setPointerCapture(e.pointerId);
            active.current = e.pointerId;
            const g = c.getContext("2d")!;
            g.strokeStyle = "#153983";
            g.lineCap = "round";
            g.lineJoin = "round";
            g.lineWidth = 4;
            g.beginPath();
            g.moveTo(...point(e));
          }}
          onPointerMove={(e) => {
            if (active.current !== e.pointerId) return;
            const g = e.currentTarget.getContext("2d")!;
            g.lineTo(...point(e));
            g.stroke();
          }}
          onLostPointerCapture={(e) => {
            if (active.current === e.pointerId) {
              active.current = null;
              const c = e.currentTarget;
              const px = c.getContext("2d")!.getImageData(0, 0, 800, 240).data;
              let n = 0;
              for (let i = 3; i < px.length; i += 4) if (px[i]) n++;
              change(n > 120 ? c.toDataURL() : "");
            }
          }}
        />
      )}
    </div>
  );
}
export function Consent({
  label,
  onSign,
  busy,
  template = true,
}: {
  label: string;
  onSign: (ink: string) => void;
  busy: boolean;
  template?: boolean;
}) {
  const [ink, set] = useState(""),
    [ok, agree] = useState(false);
  return (
    <div className="space-y-3">
      <Pad change={set} template={template} />
      <label className="block">
        <input
          type="checkbox"
          checked={ok}
          onChange={(e) => agree(e.target.checked)}
        />{" "}
        Tôi đã đọc và đồng ý ký điện tử vào nội dung trên.
      </label>
      <button
        type="button"
        disabled={!ink || !ok || busy}
        className={primary}
        onClick={() => onSign(ink)}
      >
        {label}
      </button>
    </div>
  );
}
function Archive({ d, demo }: { d: Doc; demo: boolean }) {
  const { run, busy, notice, tell } = useTask();
  return (
    <div>
      <button
        type="button"
        className={secondary}
        disabled={busy}
        onClick={() =>
          run(async () => {
            const pdf = await makePdf(d, demo);
            pdf.save("TroXinh-" + d.id + ".pdf");
            if (d.state === "signed" && !d.archived) {
              await archive(d, demo);
              tell("Đã lưu PDF riêng tư.");
            }
          })
        }
      >
        {d.state === "signed" ? "Tải PDF đã ký" : "Tải PDF xem trước"}
      </button>
      {d.archived && (
        <span className="ml-2 text-xs">
          Đã lưu PDF {demo ? "trong phiên demo" : "riêng tư"}
        </span>
      )}
      {notice}
    </div>
  );
}
async function archive(d: Doc, demo: boolean) {
  const pdf = await makePdf(d, demo);
  await signApi("archive", {
    id: d.id,
    pdf: pdf.output("datauristring").split(",")[1],
  });
}
export function SignProfile() {
  const [open, toggle] = useState(false),
    [ink, set] = useState("");
  const { run, busy, notice, tell } = useTask();
  const mark = useSign<string>("mark", {}, open);
  return (
    <details
      className="bg-white rounded-xl border p-4 text-sm text-slate-800"
      onToggle={(e) => toggle(e.currentTarget.open)}
    >
      <summary className="cursor-pointer font-bold text-emerald-800">
        Chữ ký điện tử của tôi
      </summary>
      {open && (
        <div className="space-y-3 mt-3">
          {mark.error && <p>{mark.error.message}</p>}
          {mark.data && (
            <img className="h-20" src={mark.data} alt="Chữ ký đã lưu" />
          )}
          <p>Mẫu riêng tư. Chỉ dùng khi bạn chọn trong từng tài liệu.</p>
          <Pad change={set} template={false} />
          <button
            type="button"
            disabled={busy || !ink}
            className={primary}
            onClick={() =>
              run(async () => {
                await signApi("save_mark", { ink });
                tell("Đã lưu mẫu chữ ký.");
              })
            }
          >
            Lưu mẫu chữ ký
          </button>
          {mark.data && (
            <button
              type="button"
              className={secondary}
              disabled={busy}
              onClick={() =>
                run(async () => {
                  await signApi("clear_mark");
                  tell("Đã bỏ mẫu. Bản đã ký được giữ nguyên.");
                })
              }
            >
              Bỏ mẫu
            </button>
          )}
          {notice}
        </div>
      )}
    </details>
  );
}
export function InvoiceMark() {
  const [show, set] = useState(false);
  const mark = useSign<string>("mark", {});
  return mark.data ? (
    <div>
      <label
        data-html2canvas-ignore="true"
        className="print:hidden text-xs cursor-pointer"
      >
        <input
          type="checkbox"
          checked={show}
          onChange={(e) => set(e.target.checked)}
        />{" "}
        Chèn chữ ký
      </label>
      {show && <img src={mark.data} alt="Chữ ký người lập" className="w-32" />}
    </div>
  ) : null;
}
export function View({ id, remote = false }: { id: string; remote?: boolean }) {
  const user = useAppStore((s) => s.currentUser);
  const q = useSign<Doc>("get", { id });
  const { run, busy, tell, notice } = useTask();
  const d = q.data;
  if (q.error) return <p role="alert">{q.error.message}</p>;
  if (!d) return <p>Đang tải văn bản…</p>;
  const demo = demoUser(user);
  const owner = d.is_landlord ?? (user?.id === d.owner_id && !(demo && remote));
  const pending = d.state === "pending" && Date.parse(d.expires) > Date.now();
  const link = location.origin + "/tra-cuu-phong?ky=" + d.id;
  function decide(op: string, ink = "") {
    const doc = d!;
    run(async () => {
      if (op === "signed" && doc.digest !== await sha(doc.body)) throw Error("Nội dung không khớp mã kiểm tra.");
      const updated = await signApi<Doc>(op, { id, digest: doc.digest, ink });
      if (op === "signed") {
        await q.refetch();
        try {
          await archive(updated, demo);
          tell("Đã ký và lưu PDF.");
        } catch {
          tell("Đã ký. Chưa lưu được PDF, bấm Tải PDF đã ký để thử lại.");
        }
      }
    });
  }
  return (
    <article className="space-y-3 text-sm text-slate-800 break-words">
      <h3 className="font-bold text-emerald-800">
        {title(d)} · {state(d)}
      </h3>
      {demo && <strong>DEMO · Chỉ dùng thử trong phiên này</strong>}
      <pre className="whitespace-pre-wrap font-sans rounded-xl bg-slate-50 p-4">
        {d.body}
      </pre>
      <p>Chủ trọ đã ký lúc {when(d.created_at)}</p>
      <img className="h-16 max-w-full" src={d.owner_ink} alt="Chữ ký chủ trọ" />
      <p>Người thuê · {d.email}</p>
      {d.decision_at && (
        <p>
          {state(d)} · {when(d.decision_at)}
        </p>
      )}
      {d.tenant_ink && (
        <img
          className="h-16 max-w-full"
          src={d.tenant_ink}
          alt="Chữ ký người thuê"
        />
      )}
      <small className="break-all">SHA-256 nội dung · {d.digest}</small>
      <Archive d={d} demo={demo} />
      {pending && <p>Hạn ký {when(d.expires)} (giờ Việt Nam)</p>}
      {pending && owner && (
        <div className="space-y-2">
          <input
            aria-label="Liên kết ký"
            className={input}
            readOnly
            value={link}
            onFocus={(e) => e.target.select()}
          />
          <button
            type="button"
            className={primary}
            onClick={() =>
              run(async () => {
                await navigator.clipboard.writeText(link);
                tell("Đã sao chép. Gửi liên kết cho người thuê qua Zalo.");
              })
            }
          >
            Sao chép link ký
          </button>
          {!demo && navigator.share && (
            <button
              type="button"
              className={secondary}
              onClick={() =>
                run(() => navigator.share({ title: "Trọ Xinh", url: link }))
              }
            >
              Chia sẻ
            </button>
          )}
          {demo && (
            <Link
              className="block text-emerald-700 font-bold"
              to={"/tra-cuu-phong?ky=" + id}
            >
              Ký thử với vai trò người thuê
            </Link>
          )}
          <button
            type="button"
            disabled={busy}
            className={secondary}
            onClick={() => {
              if (confirm("Thu hồi yêu cầu ký này?")) decide("cancelled");
            }}
          >
            Thu hồi yêu cầu
          </button>
        </div>
      )}
      {pending && !owner && (
        <>
          <Consent
            template={!demo}
            busy={busy}
            label="Xác nhận ký với tư cách người thuê"
            onSign={(ink) => decide("signed", ink)}
          />
          <button
            type="button"
            disabled={busy}
            className={secondary}
            onClick={() => {
              if (confirm("Từ chối ký phiên bản này?")) decide("declined");
            }}
          >
            Từ chối ký
          </button>
        </>
      )}
      {notice}
    </article>
  );
}
export function SignatureInbox({ admin = false }: { admin?: boolean }) {
  const user = useAppStore((s) => s.currentUser);
  const id = new URLSearchParams(location.search).get("ky");
  const [open, setOpen] = useState(false);
  const q = useSign<Doc[]>(admin ? "audit" : "list", {}, open);
  if (id && !admin)
    return (
      <div className="rounded-xl bg-white border p-4 mb-4">
        {user ? (
          <View id={id} key={id} remote />
        ) : (
          <Link
            className={primary}
            to={
              "/dang-nhap?returnUrl=" +
              encodeURIComponent(location.pathname + location.search)
            }
          >
            Đăng nhập bằng email nhận lời mời để ký
          </Link>
        )}
      </div>
    );
  if (!user) return null;
  return (
    <details
      className="rounded-xl bg-white p-4 border mb-3 text-sm"
      onToggle={(e) => setOpen(e.currentTarget.open)}
    >
      <summary className="font-bold text-emerald-800 cursor-pointer">
        {admin ? "Lịch sử ký điện tử" : "Tài liệu ký điện tử"}
      </summary>
      {q.error?.message}
      {q.data?.length === 0 && <p>Chưa có tài liệu.</p>}
      {q.data?.map((d) => (
        <div className="border-t py-2 break-words" key={d.id}>
          {admin ? (
            <>
              {title(d)} · {when(d.created_at)} · {state(d)}{" "}
              {d.decision_at && when(d.decision_at)}
              <small className="block break-all">{d.digest}</small>
            </>
          ) : (
            <Link to={"/tra-cuu-phong?ky=" + d.id}>
              {title(d)} · {state(d)}
            </Link>
          )}
        </div>
      ))}
    </details>
  );
}
import { useOwnerData } from "../../../demo/ownerData";
export function SignStatus({ id }: { id: string }) {
  const q = useSign<Doc[]>("list", { contract_id: id });
  const d = q.data?.find((x) => x.kind === "lease");
  return (
    <>{d ? state(d) : q.data ? "Chưa ký" : q.error ? "Chưa kết nối" : "…"}</>
  );
}
function OwnerSigning({
  c,
  settlement,
}: {
  c: K23Contract;
  settlement?: string;
}) {
  const { currentUser: u, rooms } = useOwnerData();
  const demo = demoUser(u),
    t = c.tenant,
    r = rooms.find((x) => x.id === c.room_id);
  const room = [
    c.room?.building_name,
    r?.address,
    c.room?.room_number || r?.roomNumber || c.room?.title,
  ]
    .filter(Boolean)
    .join(" · ");
  const kind = settlement ? "settlement" : "lease";
  const q = useSign<Doc[]>("list", { contract_id: c.id });
  const [selected, set] = useState(""),
    [email, mail] = useState(
      t?.email?.trim() || (demo ? "khach@example.test" : ""),
    ),
    [terms, edit] = useState(c.notes || "");
  const { run, busy, notice } = useTask();
  const latest = q.data?.find((x) => x.kind === kind);
  const id = selected || latest?.id;
  const body = [
    (settlement ? "BIÊN BẢN THANH LÝ" : "HỢP ĐỒNG THUÊ PHÒNG") +
      " " +
      c.contract_code,
    "Chủ trọ: " + u?.name,
    "Người thuê: " + t?.full_name + " · " + email.trim(),
    "Phòng: " + room,
    "Thời hạn: " + c.start_date + " đến " + c.end_date,
    "Giá thuê (đồng/tháng): " + c.rent_amount,
    "Tiền cọc (đồng): " + c.deposit_amount,
    settlement ||
      "Thanh toán mỗi " +
        c.payment_cycle_months +
        " tháng, ngày " +
        c.payment_due_day,
    terms.trim(),
  ].join("\n");
  return (
    <div className="space-y-3 text-sm break-words">
      {q.error?.message}
      {q.data?.map((d) => (
        <button
          key={d.id}
          type="button"
          className={secondary}
          onClick={() => set(d.id)}
        >
          {title(d)} · {state(d)}
        </button>
      ))}
      {q.data && id && id !== "new" && (
        <>
          <View key={id} id={id} />
          {(!latest ||
            latest.state !== "pending" ||
            Date.parse(latest.expires) <= Date.now()) && (
            <button
              type="button"
              className={secondary}
              onClick={() => set("new")}
            >
              Tạo bản mới
            </button>
          )}
        </>
      )}
      {q.data && (!id || id === "new") && (
        <>
          <label>
            Email đăng nhập đã xác minh của người thuê
            <input
              type="email"
              className={input}
              value={email}
              readOnly={!demo && !!t?.email?.trim()}
              onChange={(e) => mail(e.target.value)}
            />
          </label>
          <label>
            Điều khoản bổ sung
            <textarea
              className={input}
              value={terms}
              onChange={(e) => edit(e.target.value)}
            />
          </label>
          <pre className="whitespace-pre-wrap bg-slate-50 p-3">{body}</pre>
          {t?.full_name &&
          room &&
          /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ? (
            <Consent
              key={body}
              label="Ký và tạo liên kết"
              busy={busy}
              onSign={(ink) =>
                run(async () => {
                  const d = await signApi<Doc>("create", {
                    contract_id: c.id,
                    kind,
                    body,
                    email: email.trim(),
                    ink,
                    code: c.contract_code,
                  });
                  set(d.id);
                })
              }
            />
          ) : (
            <p>Kiểm tra tên khách, phòng và email trước khi ký.</p>
          )}
          {notice}
        </>
      )}
      {!settlement && (
        <details>
          <summary>Mẫu CT01 tham khảo</summary>
          <pre className="whitespace-pre-wrap select-all">
            {generateCT01Document({
              fullName: t?.full_name || "",
              dateOfBirth: t?.birth_date || "",
              gender: "",
              idCardNumber: t?.id_card_number || "",
              idCardDate: t?.id_card_date || "",
              idCardPlace: t?.id_card_place || "",
              phone: t?.phone || "",
              permanentAddress: t?.hometown || "",
              temporaryAddress: room,
              landlordName: u?.name || "",
              landlordPhone: u?.phone || "",
              leaseStartDate: c.start_date,
              leaseEndDate: c.end_date,
            })}
          </pre>
        </details>
      )}
    </div>
  );
}
export function ESignatureModal({
  isOpen,
  onClose,
  contract,
  settlement,
}: {
  isOpen: boolean;
  onClose: () => void;
  contract?: K23Contract | null;
  settlement?: string;
}) {
  if (!isOpen || !contract) return null;
  return createPortal(
    <div
      role="dialog"
      aria-label="Ký điện tử"
      className="sign-sheet fixed inset-0 z-[99999] bg-black/50 flex items-center justify-center p-3"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white p-5 text-slate-900">
        <div className="flex justify-between items-center mb-4 sticky top-0 bg-white">
          <strong>Ký điện tử · {settlement ? "Thanh lý" : "Hợp đồng"}</strong>
          <button type="button" className={secondary} onClick={onClose}>
            Đóng
          </button>
        </div>
        <OwnerSigning c={contract} settlement={settlement} />
      </div>
    </div>,
    document.body,
  );
}
export function SettlementSign({
  contract,
  text,
}: {
  contract: K23Contract;
  text: string;
}) {
  const [open, set] = useState(false);
  return (
    <div className="text-xs p-2">
      <button type="button" className={secondary} onClick={() => set(true)}>
        Ký biên bản thanh lý
      </button>{" "}
      Kiểm tra số liệu trước khi ký. Sau khi hai bên ký, xác nhận trả phòng
      riêng.
      <ESignatureModal
        contract={contract}
        isOpen={open}
        onClose={() => set(false)}
        settlement={text}
      />
    </div>
  );
}
