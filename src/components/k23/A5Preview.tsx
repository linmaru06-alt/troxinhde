import {MeterProofs} from "./MeterProofs";
import { useState, useRef, useEffect } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import type { Invoice } from "../../types/k23";
import type { TenantPortalInvoiceResult } from "../../lib/api/k23Invoices";
import { useOwnerData } from "../../demo/ownerData";
import { getBuildingBankAccount } from "../../demo/ownerApi";
import { useInvoices } from "../../hooks/queries/useK23";
import { InvoiceBillView } from "./InvoiceBillView";
import { ExportPdfButton } from "./billing/ExportPdfButton";
import { ShareBillButton } from "./ShareBillButton";
import { ZaloReminderButton } from "./zalo/ZaloReminderButton";

const money = (n: number) => n.toLocaleString("vi-VN") + " đ";
const status = (i: Invoice) =>
  (
    ({
      paid: "Đã thu",
      partial: "Thu một phần",
      draft: "Nháp",
      overdue: "Quá hạn",
      sent: "Chờ đóng",
      cancelled: "Đã hủy",
    }) as Record<string, string>
  )[i.status] || i.status;

export function A5Preview({
  invoice,
  portal = false,
}: {
  invoice: TenantPortalInvoiceResult;
  portal?: boolean;
}) {
  const preview = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(false);
  useEffect(() => {
    const host = preview.current;
    if (!host) return;
    const observer = new ResizeObserver(([entry]) => {
      host.style.setProperty("--bill-scale", String(Math.min(1, entry.contentRect.width / 600)));
    });
    observer.observe(host);
    return () => observer.disconnect();
  }, []);
  const ref = useRef<HTMLDivElement>(null);
  const { currentUser, buildings } = useOwnerData();
  const id = invoice.room?.building_id;
  const building = portal
    ? invoice.building_info
    : buildings.find((b) => b.id === id);
  const { data: account, isLoading } = useQuery({
    queryKey: ["a5-bank", currentUser?.id, id],
    queryFn: () => getBuildingBankAccount(id!),
    enabled: !portal && !!id && !!currentUser,
  });
  const bank = portal
    ? {
        bankId: invoice.building_info?.bank_id || "",
        accountNo: invoice.building_info?.bank_account_no || "",
        accountName: invoice.building_info?.bank_account_name || "",
      }
    : account;
  const actions = {
    targetRef: ref,
    invoiceCode: invoice.invoice_code,
    roomTitle: invoice.room?.room_number || invoice.room?.title,
  };
  return (
    <section className="min-w-0 space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {!portal && (
          <Link
            className="text-emerald-700 font-bold text-xs"
            to={"/chu-tro/hoa-don/" + invoice.id}
          >
            Chi tiết hóa đơn
          </Link>
        )}
        {(portal || !isLoading) && (
          <>
            <ExportPdfButton {...actions} />
            <ShareBillButton {...actions} />
          </>
        )}
      </div>
      {!portal&&<MeterProofs invoice={invoice}/>}
      <button type="button" aria-pressed={zoom} className="lg:hidden min-h-11 text-sm font-semibold text-emerald-700"
        onClick={() => setZoom(value => !value)}>
        {zoom ? "Vừa màn hình" : "Phóng to hóa đơn"}
      </button>
      <div ref={preview} className="overflow-x-auto">
        <div className="bill-preview min-w-[540px]" data-enlarged={zoom}>
          <InvoiceBillView
            showOwnerMark={!portal}
            ref={ref}
            invoice={invoice}
            buildingName={building?.name}
            buildingAddress={building?.address}
            ownerName={portal ? undefined : currentUser?.name}
            ownerPhone={portal ? undefined : currentUser?.phone}
            bankId={bank?.bankId}
            bankAccountNo={bank?.accountNo}
            bankAccountName={bank?.accountName}
          />
        </div>
      </div>
    </section>
  );
}

export function A5List({
  invoices,
  onPay,
}: {
  invoices: Invoice[];
  onPay: (i: Invoice) => void;
}) {
  const [id, select] = useState("");
  const selected = invoices.find((i) => i.id === id) || invoices[0];
  if (!selected) return null;
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(245px,1fr)_minmax(0,2fr)]">
      <div className="max-h-72 lg:max-h-[880px] overflow-auto space-y-2">
        {invoices.map((i) => (
          <div
            key={i.id}
            className={
              "rounded-xl border bg-white p-3 text-xs text-slate-800 " +
              (selected.id === i.id ? "border-emerald-500" : "border-slate-200")
            }
          >
            <button
              className="w-full text-left space-y-2"
              aria-pressed={selected.id === i.id}
              onClick={() => select(i.id)}
            >
              <span className="float-right text-emerald-700">{status(i)}</span>
              <b>{i.room?.room_number || i.room?.title}</b>{" "}
              {i.tenant?.full_name}
              <span className="block">
                {i.invoice_code}{" "}
                <b className="float-right">{money(i.total_amount)}</b>
              </span>
            </button>
            {["sent", "partial", "overdue"].includes(i.status) &&
              i.total_amount > i.paid_amount && (
                <div className="flex items-center gap-2 mt-2">
                  <ZaloReminderButton invoice={i} size="sm" variant="subtle" />
                  <button
                    className="bg-emerald-600 text-white px-2 py-1 rounded-lg"
                    onClick={() => onPay(i)}
                  >
                    Đã nhận tiền
                  </button>
                </div>
              )}
          </div>
        ))}
      </div>
      <A5Preview key={selected.id} invoice={selected} />
    </div>
  );
}

type Lease = {
  id: string;
  tenant_id?: string | null;
  start_date: string;
  end_date?: string | null;
};
export function useRoomBills(roomId?: string, lease?: Lease | null) {
  const { currentUser } = useOwnerData();
  const {
    data = [],
    isLoading,
    isError,
  } = useInvoices({ roomId, ownerId: roomId ? currentUser?.id || "" : "" });
  const bills = data.filter((i) => {
    if (i.room_id !== roomId) return false;
    if (!lease) return true;
    if (i.contract_id) return i.contract_id === lease.id.split("~")[0];
    const period =
      i.billing_year + "-" + String(i.billing_month).padStart(2, "0");
    return (
      !!i.tenant_id &&
      i.tenant_id === lease.tenant_id &&
      period >= lease.start_date.slice(0, 7) &&
      (!lease.end_date || period <= lease.end_date.slice(0, 7))
    );
  });
  return { bills, isLoading, isError };
}
export function InvoiceHistory({
  roomId,
  lease,
}: {
  roomId: string;
  lease?: Lease;
}) {
  const { bills, isLoading, isError } = useRoomBills(roomId, lease);
  if (isLoading || isError)
    return <p>{isError ? "Không tải được hóa đơn" : "Đang tải hóa đơn…"}</p>;
  return (
    <details className="rounded-xl border p-3 text-sm">
      <summary className="cursor-pointer font-bold">
        Lịch sử hóa đơn A5 ({bills.length})
      </summary>
      {bills.map((i) => (
        <Link
          key={i.id}
          className="block py-2 border-t text-emerald-700"
          to={"/chu-tro/hoa-don/" + i.id}
        >
          {i.billing_month}/{i.billing_year} · {i.invoice_code} ·{" "}
          {money(i.total_amount)} · {status(i)}
        </Link>
      ))}
    </details>
  );
}
