import { useQuery } from "@tanstack/react-query";
import { supabase } from "../lib/supabase";
import { useAppStore } from "../store/useAppStore";
import { demoAdmin, sandbox } from "../demo/admin";
type Row = {
  id: string;
  kind: string;
  label: string;
  amount: number | null;
  unit: string;
  status: string;
  at: string;
};
type Summary = {
  revenue: number;
  deposits: number;
  spent: number;
  plans: number;
  rows: Row[];
};

async function loadFinance(): Promise<Summary> {
  if (demoAdmin()) {
    const { owner, created } = demoFinanceSource();
    const at = new Date(created).toISOString();
    const rows: Row[] = [
      {
        id: "demo-vip",
        kind: "Đơn hàng",
        label: "Đẩy tin VIP mẫu",
        amount: 15000,
        unit: "đ",
        status: "paid",
        at,
      },
      {
        id: "demo-k23",
        kind: "K23",
        label: "Gói Chuỗi",
        amount: null,
        unit: "",
        status: "active",
        at,
      },
      {
        id: "demo-spend",
        kind: "Ví Xu",
        label: "Gói Chuỗi",
        amount: -299,
        unit: "Xu",
        status: "spend",
        at,
      },
      {
        id: "demo-deposit",
        kind: "Ví Xu",
        label: "Nạp ví mẫu",
        amount: 500,
        unit: "Xu",
        status: "deposit",
        at,
      },
      ...useAppStore
        .getState()
        .walletTransactions.filter(
          (t) => t.owner_id === owner && t.id.startsWith("wtx_"),
        )
        .map((t) => ({
          id: t.id,
          kind: "Ví Xu",
          label: t.reason,
          amount: t.amount_real_xu,
          unit: "Xu",
          status: t.transaction_type,
          at: t.created_at,
        })),
    ];
    return {
      revenue: rows
        .filter((r) => r.kind === "Đơn hàng" && r.status === "paid")
        .reduce((sum, r) => sum + Number(r.amount), 0),
      deposits: rows
        .filter((r) => r.status === "deposit")
        .reduce((a, r) => a + Number(r.amount), 0),
      spent: rows
        .filter((r) => r.status === "spend")
        .reduce((a, r) => a + Math.abs(Number(r.amount)), 0),
      plans: 1,
      rows,
    };
  }
  let result = await supabase.rpc("admin_finance_062");
  if (result.error?.code === "42501") {
    result = await supabase.rpc("admin_finance_063");
  }
  const { data, error } = result;
  if (error) throw Error(error.message);
  if (!Array.isArray(data?.rows))
    throw Error("Phản hồi tài chính không hợp lệ");
  return data;
}
function demoFinanceSource() {
  const d = sandbox();
  return { owner: d.users[1].id, created: d.created };
}
const number = (v: number) => Number(v).toLocaleString("vi-VN");
import React from "react";
import { DashboardSidebar } from "../components/layout/DashboardSidebar";
import { CreditCard } from "lucide-react";

export const AdminFinancePage: React.FC = () => {
  const demo = demoAdmin(),
    id = useAppStore((s) => s.currentUser?.id);
  const [term, setTerm] = React.useState(""),
    [kind, setKind] = React.useState("Tất cả");
  const q = useQuery({
    queryKey: ["admin-finance", demo, id],
    queryFn: loadFinance,
    retry: false,
    gcTime: 0,
  });
  const data = q.data;
  const rows =
    data?.rows.filter(
      (r) =>
        (kind === "Tất cả" || r.kind === kind) &&
        [r.label, r.id, r.status]
          .join(" ")
          .toLowerCase()
          .includes(term.trim().toLowerCase()),
    ) || [];
  return (
    <div className="flex bg-gray-50 min-h-[calc(100vh-4rem)]">
      <DashboardSidebar role="admin" />

      <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6 overflow-y-auto">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-gray-900 tracking-tight flex items-center gap-2">
            <CreditCard className="w-7 h-7 text-[#006d37]" />
            Quản Lý Doanh Thu & Tài Chính
          </h1>
        </div>

        <p className="text-sm text-gray-600">
          {demo ? "DEMO • Số liệu mô phỏng. " : ""}Đối soát chỉ đọc. Doanh thu
          trực tiếp chỉ tính đơn dịch vụ đã thanh toán, loại trừ nạp ví. Xu đã
          chi không gồm Xu thưởng. Thời gian của gói K23 là ngày hết hạn.
        </p>
        <div className="flex flex-wrap gap-3">
          <select
            aria-label="Loại giao dịch"
            className="rounded-xl border p-2"
            value={kind}
            onChange={(e) => setKind(e.target.value)}
          >
            {["Tất cả", "Đơn hàng", "Ví Xu", "K23"].map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
          <input
            className="border rounded-xl px-3"
            placeholder="Tìm mã, gói hoặc trạng thái"
            value={term}
            onChange={(e) => setTerm(e.target.value)}
          />
          <button
            className="bg-[#006d37] rounded-xl text-white p-2"
            disabled={q.isFetching}
            onClick={() => q.refetch()}
          >
            {q.isFetching ? "Đang tải…" : "Làm mới"}
          </button>
        </div>
        {q.isError ? (
          <p role="alert">
            Không tải được đối soát. Kiểm tra quyền Admin và SQL 062, 063.{" "}
            {q.error.message}
          </p>
        ) : (
          data && (
            <>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  ["Doanh thu trực tiếp", number(data.revenue) + " đ"],
                  ["Nạp ví", number(data.deposits) + " Xu"],
                  ["Đã chi", number(data.spent) + " Xu"],
                  ["Gói K23 còn hạn", data.plans],
                ].map(([label, value]) => (
                  <div key={label} className="bg-white border rounded-2xl p-4">
                    {label}
                    <div className="font-bold text-xl text-[#006d37]">
                      {value}
                    </div>
                  </div>
                ))}
              </div>
              <div className="bg-white rounded-2xl border overflow-auto p-4">
                <p>Tổng toàn kỳ ở trên • Lọc trong 500 bản ghi gần nhất</p>
                <table data-mobile-cards="true" className="text-sm w-full text-left">
                  <thead>
                    <tr>
                      {[
                        "Thời gian",
                        "Loại",
                        "Nội dung / Mã",
                        "Giá trị",
                        "Trạng thái",
                      ].map((l) => (
                        <th key={l} className="p-3">
                          {l}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={r.kind + r.id} className="border-t">
                        <td data-label="Thời gian" className="p-3">
                          {new Date(r.at).toLocaleString("vi-VN")}
                        </td>
                        <td data-label="Loại">{r.kind}</td>
                        <td data-label="Nội dung / Mã">
                          {r.label}
                          <small className="block">{r.id}</small>
                        </td>
                        <td data-label="Giá trị">
                          {r.amount === null
                            ? "—"
                            : number(r.amount) + " " + r.unit}
                        </td>
                        <td data-label="Trạng thái">{r.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!rows.length && <p>Không có bản ghi phù hợp.</p>}
              </div>
            </>
          )
        )}
      </main>
    </div>
  );
};
