import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Camera } from "lucide-react";
import { readPhoto, type Kind, type Fields } from "../../lib/ai/readPhoto";
const labels: Fields = {
  name: "Họ và tên",
  id: "Số CCCD",
  dob: "Ngày sinh",
  address: "Địa chỉ thường trú",
  title: "Nhà cung cấp / nội dung",
  amount: "Tổng tiền (đ)",
  day: "Ngày chi",
  reading: "Chỉ số mới",
};
export function Proof({
  src,
  label = "Ảnh chứng từ",
}: {
  src?: string;
  label?: string;
}) {
  return src?.startsWith("data:image/jpeg;base64,") ? (
    <details className="text-sm text-teal-700">
      <summary className="cursor-pointer">{label}</summary>
      <img className="max-h-96 max-w-full" src={src} alt={label} />
    </details>
  ) : null;
}
export function Scan({
  kind,
  old = 0,
  apply,
}: {
  kind: Kind;
  old?: number;
  apply: (fields: Fields, image: string) => void;
}) {
  const [open, set] = useState(false);
  const name = {
    water: "Quét nước",
    electricity: "Quét điện",
    expense: "Quét hóa đơn",
    card: "Quét CCCD",
  }[kind];
  return (
    <>
      <button
        type="button"
        title={name}
        aria-label={name}
        className="scan-trigger inline-flex items-center justify-center gap-1 p-2 text-sm text-teal-700 font-bold"
        onClick={() => set(true)}
      >
        <Camera size={18} />
        {["card", "expense"].includes(kind) && name}
      </button>
      {open &&
        createPortal(
          <Reader
            {...{ name, kind, old }}
            close={() => set(false)}
            done={(f, img) => {
              apply(f, img);
              set(false);
            }}
          />,
          document.body,
        )}
    </>
  );
}
function Reader({
  kind,
  name,
  old,
  close,
  done,
}: {
  kind: Kind;
  name: string;
  old: number;
  close: () => void;
  done: (f: Fields, img: string) => void;
}) {
  const [msg, setMessage] = useState(""),
    [busy, setBusy] = useState(false),
    [url, setPreview] = useState(""),
    [photo, setPhoto] = useState(""),
    [values, setValues] = useState<Fields>({}),
    [live, setLive] = useState(false);
  const video = useRef<HTMLVideoElement>(null),
    stream = useRef<MediaStream | null>(null),
    mounted = useRef(true);
  const stop = () => {
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
  };
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      stop();
    };
  }, []);
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url);
    },
    [url],
  );
  async function camera() {
    setBusy(true);
    setMessage("");
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 } },
        audio: false,
      });
      if (!mounted.current) return stop();
      video.current!.srcObject = stream.current;
      setLive(true);
      setPreview("");
      setValues({});
    } catch {
      setMessage("Không mở được camera. Hãy cho phép camera hoặc chọn ảnh.");
    } finally {
      setBusy(false);
    }
  }
  async function process(file: Blob) {
    stop();
    setLive(false);
    setBusy(true);
    setPreview(URL.createObjectURL(file));
    setValues({});
    setMessage("Đang đọc ảnh trên thiết bị…");
    try {
      const result = await Promise.race([
        readPhoto(file, kind),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(Error("OCR timeout")), 60000),
        ),
      ]);
      setPhoto(result.photo);
      setValues(result.fields);
      setMessage(
        result.confidence < 70 || !Object.values(result.fields).some(Boolean)
          ? "Ảnh khó đọc. Hãy sửa số liệu hoặc chụp lại."
          : "Kiểm tra thông tin trước khi áp dụng.",
      );
    } catch {
      setMessage(
        "Không đọc được ảnh. Thử lại với ảnh JPG/PNG rõ nét hoặc nhập tay.",
      );
    } finally {
      setBusy(false);
    }
  }
  function capture() {
    const v = video.current!,
      c = document.createElement("canvas");
    if (!v.videoWidth) return setMessage("Chờ camera sẵn sàng.");
    c.width = v.videoWidth;
    c.height = v.videoHeight;
    c.getContext("2d")!.drawImage(v, 0, 0);
    c.toBlob((b) => b && process(b), "image/jpeg", 0.95);
  }
  const invalid =
    values.reading !== undefined &&
    (!values.reading ||
      !Number.isFinite(+values.reading) ||
      +values.reading < old);
  return (
    <div
      role="dialog"
      aria-label={name}
      className="scan-sheet fixed inset-0 z-[99999] bg-black/60 grid place-items-center p-3 text-slate-900"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="bg-white p-5 rounded-2xl max-h-[92vh] overflow-auto w-full max-w-md space-y-3 text-sm">
        <button className="float-right" type="button" onClick={close}>
          Đóng
        </button>
        <strong>{name}</strong>
        <p>
          {kind === "card"
            ? "Quét QR hoặc lần lượt chọn từng mặt. Ảnh quét không tự lưu."
            : kind === "expense"
              ? "Chụp rõ tên, ngày và tổng tiền."
              : "Chụp sát một dòng số, tránh lẫn mã công tơ."}
        </p>
        <div className={live ? "relative overflow-hidden" : "hidden"}>
        <video
          ref={video}
          playsInline
          autoPlay
          muted
          className={live ? "w-full max-h-60" : "hidden"}
        />
        <div aria-hidden="true" className={`lg:hidden pointer-events-none absolute inset-x-[8%] border-2 border-white rounded-lg shadow-[0_0_0_100vmax_rgba(0,0,0,.3)] ${kind==="water"||kind==="electricity"?"inset-y-[35%]":"inset-y-[10%]"}`} />
        </div>
        {url && (
          <img src={url} alt="Ảnh đang đọc" className="max-h-52 mx-auto" />
        )}
        <div className="flex gap-3">
          <button
            className="text-teal-800 font-bold"
            type="button"
            disabled={busy}
            onClick={live ? capture : camera}
          >
            {live ? "Chụp ảnh" : "Mở camera"}
          </button>
          <label className="cursor-pointer text-blue-700 p-2">
            Chọn ảnh
            <input
              type="file"
              className="sr-only"
              disabled={busy}
              accept="image/*"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) process(f);
                e.target.value = "";
              }}
            />
          </label>
        </div>
        <p role="status">{msg}</p>
        {Object.entries(values).map(([k, v]) => (
          <label className="block" key={k}>
            {labels[k]}
            <input
              className="block border rounded p-2 w-full"
              type={
                ["dob", "day"].includes(k)
                  ? "date"
                  : ["reading", "amount"].includes(k)
                    ? "number"
                    : "text"
              }
              value={v}
              onChange={(e) => setValues({ ...values, [k]: e.target.value })}
            />
          </label>
        ))}
        {invalid ? (
          <p className="text-red-700">Nhập chỉ số không thấp hơn {old}.</p>
        ) : (
          +values.reading - old > (kind === "water" ? 50 : 500) && (
            <p className="text-red-700">
              Tiêu thụ cao bất thường. Vui lòng kiểm tra lại.
            </p>
          )
        )}
        {!!values.id && !/^\d{12}$/.test(values.id) && (
          <p>CCCD cần đủ 12 số.</p>
        )}
        {Object.keys(values).length > 0 && (
          <button
            type="button"
            className="bg-emerald-700 text-white p-3 rounded-xl disabled:opacity-40"
            disabled={
              invalid ||
              (!!values.id && !/^\d{12}$/.test(values.id)) ||
              !Object.values(values).some(Boolean)
            }
            onClick={() => done(values, photo)}
          >
            Xác nhận kết quả
          </button>
        )}
      </div>
    </div>
  );
}
export function ScanForm({ kind }: { kind: "card" | "expense" }) {
  const root = useRef<HTMLDivElement>(null);
  const [proof, set] = useState("");
  return (
    <div ref={root}>
      <Scan
        kind={kind}
        apply={(fields, img) => {
          const names: Fields = {
            name: "tenant_name",
            id: "tenant_id_card",
            address: "tenant_hometown",
            dob: "tenant_birth_date",
            day: "expense_date",
          };
          for (const [k, v] of Object.entries(fields)) {
            const input = root.current
              ?.closest("form")
              ?.elements.namedItem(names[k] || k);
            if (input instanceof HTMLInputElement && v) {
              input.value = v;
              input.dispatchEvent(new Event("input", { bubbles: true }));
            }
          }
          set(img);
        }}
      />
      {kind === "card" ? (
        <>
          <label>
            CCCD
            <input name="tenant_id_card" pattern="[0-9]{12}" />
          </label>
          <label>
            Ngày sinh
            <input type="date" name="tenant_birth_date" />
          </label>
          <label>
            Địa chỉ
            <input name="tenant_hometown" />
          </label>
        </>
      ) : (
        <>
          <input type="hidden" name="image" value={proof} />
          <Proof src={proof} />
        </>
      )}
    </div>
  );
}
