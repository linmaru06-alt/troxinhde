import { supabase } from "./supabase";
import { useAppStore } from "../store/useAppStore";
import { useQuery } from "@tanstack/react-query";
export type Doc = {
  id: string;
  kind: "lease" | "settlement";
  code: string;
  contract_id: string;
  owner_id: string;
  is_landlord?: boolean;
  signer?: string;
  version: number;
  email: string;
  body: string;
  digest: string;
  owner_ink: string;
  tenant_ink?: string;
  created_at: string;
  expires: string;
  decision_at?: string;
  state: "pending" | "cancelled" | "signed" | "declined";
  archived?: boolean;
};
export function state(d: Doc) {
  return d.state === "pending" && Date.parse(d.expires) <= Date.now()
    ? "Hết hạn"
    : {
        pending: "Chờ người thuê ký",
        signed: "Đã ký hai bên",
        cancelled: "Đã thu hồi",
        declined: "Đã từ chối",
      }[d.state];
}
export const when = (date: string) =>
  new Date(date).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });
export async function sha(body: string) {
  return Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(body)),
    ),
    (v) => v.toString(16).padStart(2, "0"),
  ).join("");
}
export const demoUser = (
  u: { isDemoAccount?: boolean; firebaseUid?: string } | null | undefined,
) => !!(u?.isDemoAccount || u?.firebaseUid?.startsWith("demo_"));
export async function signApi<T>(
  op: string,
  p: Record<string, string> = {},
): Promise<T> {
  const u = useAppStore.getState().currentUser;
  if (!u) throw Error("Cần đăng nhập");
  if (!demoUser(u)) {
    const { data, error } = await supabase.rpc("sign_060", { op, p });
    if (error)
      throw Error(
        error.code === "PGRST202"
          ? "Chưa có SQL 060 trên Supabase."
          : error.message,
      );
    return data as T;
  }
  const key = "tx-sign-060-demo";
  const docs: Doc[] = JSON.parse(sessionStorage.getItem(key) || "[]");
  const markKey = key + u.id;
  if (op === "mark") return (sessionStorage.getItem(markKey) || "") as T;
  if (op === "save_mark" || op === "clear_mark") {
    sessionStorage.setItem(markKey, p.ink || "");
    return true as T;
  }
  if (op === "list" || op === "audit")
    return docs.filter(
      (d) => !p.contract_id || d.contract_id === p.contract_id,
    ) as T;
  let d = docs.find((x) => x.id === p.id);
  if (op === "create") {
    const history = docs.filter(
      (x) => x.contract_id === p.contract_id && x.kind === p.kind,
    );
    if (
      history.some(
        (x) => x.state === "pending" && Date.parse(x.expires) > Date.now(),
      )
    )
      throw Error("Đã có bản chờ ký");
    d = {
      id: crypto.randomUUID(),
      owner_id: u.id,
      version: history.length + 1,
      body: p.body,
      code: p.code,
      contract_id: p.contract_id,
      kind: p.kind as Doc["kind"],
      email: p.email,
      owner_ink: p.ink,
      created_at: new Date().toISOString(),
      expires: new Date(Date.now() + 604800000).toISOString(),
      state: "pending",
      digest: await sha(p.body),
    };
    docs.unshift(d);
  } else if (!d)
    throw Error("Không thấy bản mẫu. Mở liên kết trong cùng phiên demo.");
  else if (op === "get") return d as T;
  else if (op === "archive") {
    sessionStorage.setItem(key + d.id, p.pdf);
    d.archived = true;
  } else {
    if (
      d.state !== "pending" ||
      Date.parse(d.expires) <= Date.now() ||
      d.digest !== p.digest
    )
      throw Error("Yêu cầu không còn hiệu lực");
    const { finishDemoLease } = await import("./rental069");
    finishDemoLease(d,op);
    d.state = op as Doc["state"];
    d.decision_at = new Date().toISOString();
    if (op === "signed") d.tenant_ink = p.ink;
  }
  sessionStorage.setItem(key, JSON.stringify(docs));
  return d as T;
}
export function useSign<T>(
  op: string,
  p: Record<string, string>,
  enabled = true,
) {
  const u = useAppStore((s) => s.currentUser);
  return useQuery({
    queryKey: ["sign060", u?.id, demoUser(u), op, p],
    enabled: !!u && enabled,
    retry: false,
    queryFn: () => signApi<T>(op, p),
    refetchInterval: op === "get" ? 30000 : false,
  });
}
export async function makePdf(d: Doc, demo: boolean) {
  if (d.digest !== (await sha(d.body)))
    throw Error("Nội dung không khớp mã kiểm tra.");
  const { default: PDF } = await import("jspdf");
  const pdf = new PDF({ unit: "mm", format: "a4" });
  const c = document.createElement("canvas");
  c.width = 1240;
  c.height = 1754;
  const g = c.getContext("2d")!;
  let y = 0,
    page = 1;
  function start() {
    g.fillStyle = "white";
    g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = "#065f46";
    g.font = "bold 29px sans-serif";
    g.fillText(
      (demo ? "DEMO • " : "") +
        "TRỌ XINH   /   " +
        d.code +
        "   /   Bản " +
        d.version,
      80,
      85,
      1080,
    );
    g.fillStyle = "#172033";
    g.font = "25px sans-serif";
    y = 150;
  }
  function finish() {
    g.font = "18px monospace";
    g.fillText("SHA-256: " + d.digest, 80, 1660);
    g.fillText(d.id + "   •   " + page++, 80, 1694);
    pdf.addImage(c.toDataURL("image/jpeg", 0.9), "JPEG", 0, 0, 210, 297);
  }
  function next() {
    finish();
    pdf.addPage();
    start();
  }
  function line(s: string) {
    if (y > 1570) next();
    g.fillText(s, 80, y, 1080);
    y += 39;
  }
  start();
  for (const paragraph of d.body.split("\n")) {
    let text = "";
    for (const ch of paragraph) {
      if (g.measureText(text + ch).width > 1070) {
        line(text);
        text = "";
      }
      text += ch;
    }
    line(text);
  }
  if (y > 1220) next();
  for (const [title, time, ink] of [
    ["Chủ trọ", d.created_at, d.owner_ink],
    ["Người thuê", d.decision_at, d.tenant_ink],
  ]) {
    line(title + " • " + (time ? when(time) : "Chưa ký"));
    if (ink) {
      const img = new Image();
      img.src = ink;
      await img.decode();
      g.drawImage(img, 80, y - 14, 400, 120);
      y += 138;
    }
  }
  finish();
  return pdf;
}
