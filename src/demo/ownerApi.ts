import { sample, write, type Data, type SampleContract } from "./ownerData";
import * as fees from "../lib/api/k23Services";
import * as meter from "../lib/api/k23MeterReadings";
import * as inv from "../lib/api/k23Invoices";
import * as tenancy from "../lib/api/k23Tenants";
import * as ops from "../lib/api/k23Operations";
import * as team from "../lib/api/k23Staff";
import * as visits from "../lib/api/bookings";
import type { Invoice, InvoiceItem } from "../types/k23";
export { calculateNetProfit } from "../lib/api/k23Operations";
export type {
  ViewingRequestItem,
  OwnerBookingMetrics,
  BookingAuditEvent,
} from "../lib/api/bookings";
const uid = () => "demo-" + crypto.randomUUID();
const now = () => new Date().toISOString();
function route<A extends unknown[], R>(
  real: (...args: A) => Promise<R>,
  local: (d: Data, ...args: A) => R,
) {
  return async (...args: A): Promise<R> => {
    const d = sample();
    return d ? local(d, ...args) : real(...args);
  };
}
export const getServiceCatalog = route(fees.getServiceCatalog, (d) =>
  d.services.slice(0, 4).map((s) => s.service!),
);
export const getBuildingServices = route(fees.getBuildingServices, (d, id) =>
  d.services.filter((s) => s.building_id === id),
);
export const saveBuildingServices = route(
  fees.saveBuildingServices,
  (_, id, owner, list) =>
    write((d) => {
      for (const s of list)
        Object.assign(
          d.services.find(
            (x) => x.building_id === id && x.service_id === s.service_id,
          )!,
          s,
        );
    }),
);
export const getBuildingBankAccount = route(
  fees.getBuildingBankAccount,
  () => null,
);
export const getMeterReadings = route(meter.getMeterReadings, (d, p) =>
  d.readings.filter(
    (x) =>
      x.billing_month === p.month &&
      x.billing_year === p.year &&
      (!p.buildingId || x.building_service?.building_id === p.buildingId) &&
      (!p.roomId || x.room_id === p.roomId),
  ),
);
export const getPreviousMeterReadings: typeof meter.getPreviousMeterReadings = (
  p,
) =>
  sample()
    ? getMeterReadings({
        ...p,
        month: p.month === 1 ? 12 : p.month - 1,
        year: p.month === 1 ? p.year - 1 : p.year,
      })
    : meter.getPreviousMeterReadings(p);
function upsert(d: Data, r: Parameters<typeof meter.saveMeterReading>[0]) {
  const old = d.readings.find(
    (x) =>
      x.room_id === r.room_id &&
      x.building_service_id === r.building_service_id &&
      x.billing_month === r.billing_month &&
      x.billing_year === r.billing_year,
  );
  const row = {
    ...r,
    id: old?.id || uid(),
    usage: r.current_reading - r.previous_reading,
    building_service: d.services.find((s) => s.id === r.building_service_id),
  };
  if (row.usage < 0) throw Error("Chỉ số mới nhỏ hơn chỉ số cũ");
  if (old) Object.assign(old, row);
  else d.readings.push(row);
  return row;
}
export const saveMeterReading = route(meter.saveMeterReading, (_, r) =>
  write((d) => upsert(d, r)),
);
export const batchSaveMeterReadings = route(
  meter.batchSaveMeterReadings,
  (_, rows) =>
    write((d) => {
      rows.forEach((r) => upsert(d, r));
    }),
);
export const getInvoices = route(inv.getInvoices, (d, p) =>
  d.invoices.filter(
    (i) =>
      (!p.roomId || i.room_id === p.roomId) &&
      (!p.month || i.billing_month === p.month) &&
      (!p.year || i.billing_year === p.year) &&
      (!p.status || i.status === p.status) &&
      (!p.buildingId || i.room?.building_id === p.buildingId),
  ),
);
export const getInvoiceById = route(
  inv.getInvoiceById,
  (d, id) => d.invoices.find((i) => i.id === id) || null,
);
export const saveInvoiceWithItems = route(
  inv.saveInvoiceWithItems,
  (_, { invoice: x, items }) =>
    write((d) => {
      const old = d.invoices.find((i) =>
        x.id
          ? i.id === x.id
          : i.room_id === x.room_id &&
            i.billing_month === x.billing_month &&
            i.billing_year === x.billing_year,
      );
      const c = d.contracts.find(
        (a) =>
          a.room_id === (x.room_id || old?.room_id) &&
          a.status !== "terminated",
      );
      if (!c && !old) throw Error("Phòng chưa có hợp đồng");
      const total = items.reduce((a, b) => a + Number(b.amount || 0), 0),
        paid = x.paid_amount ?? old?.paid_amount ?? 0;
      if (paid > total) throw Error("Tổng tiền thấp hơn số đã thu");
      const next: Invoice = {
        id: old?.id || uid(),
        owner_id: d.owner,
        room_id: c?.room_id || "",
        room: c?.room,
        tenant: c?.tenant,
        tenant_id: c?.tenant_id,
        contract_id: c?.id,
        billing_month: x.billing_month!,
        billing_year: x.billing_year!,
        created_at: now(),
        ...old,
        ...x,
        invoice_code:
          old?.invoice_code ||
          "DEMO-" + x.room_id + "-" + x.billing_year + "-" + x.billing_month,
        items: items as InvoiceItem[],
        total_amount: total,
        paid_amount: paid,
        remaining: total - paid,
        status: paid === total ? "paid" : paid ? "partial" : x.status || "sent",
      };
      if (old) Object.assign(old, next);
      else d.invoices.unshift(next);
      return next;
    }),
);
export const updateInvoiceStatus = route(
  inv.updateInvoiceStatus,
  (_, id, status, amount, method, notes) =>
    write((d) => {
      const i = d.invoices.find((i) => i.id === id)!;
      const paid =
        status === "paid" ? i.total_amount : (amount ?? i.paid_amount);
      if (paid < 0 || paid > i.total_amount)
        throw Error("Số tiền không hợp lệ");
      Object.assign(i, {
        status,
        paid_amount: paid,
        remaining: i.total_amount - paid,
        payment_method: method,
        notes: notes ?? i.notes,
        paid_at: paid ? now() : null,
      });
    }),
);
export const deleteInvoice = route(inv.deleteInvoice, (_, id) =>
  write((d) => {
    d.invoices = d.invoices.filter((i) => i.id !== id);
  }),
);
export const getOwnerContracts = route(
  tenancy.getOwnerContracts,
  (d) => d.contracts,
);
export const getOwnerTenants = route(tenancy.getOwnerTenants, (d) =>
  d.contracts.flatMap((c) => c.members || []),
);
export const createK23Contract = route(tenancy.createK23Contract, (_, p) =>
  write((d) => {
    const r = d.rooms.find((r) => r.id === p.room_id)!;
    const tenant = {
      id: uid(),
      owner_id: d.owner,
      full_name: p.tenant_name,
      phone: p.tenant_phone,
      email: p.tenant_email,
      hometown: p.tenant_hometown,birth_date:p.tenant_birth_date,
      id_card_number: p.tenant_id_card,
      vehicle_plate: p.tenant_vehicle_plate,
    };
    const old = d.contracts.find(
      (c) => c.room_id === r.id && c.status !== "terminated",
    );
    if (old) {
      if (!p.is_roommate_member)
        return { success: false, error: "Phòng đã có hợp đồng" };
      old.members!.push(tenant);
      return { success: true, contract: old };
    }
    const contract: SampleContract = {
      id: uid(),
      contract_code: "HD-DEMO-" + r.id + "-" + d.contracts.length,
      room_id: r.id,
      owner_id: d.owner,
      start_date: p.start_date,
      end_date: p.end_date,
      deposit_amount: p.deposit_amount,
      rent_amount: p.rent_amount,
      payment_cycle_months: p.payment_cycle_months || 1,
      payment_due_day: p.payment_due_day || 5,
      status: "active",
      room: {
        id: r.id,
        room_number: r.roomNumber,
        title: r.title,
        building_id: r.buildingId,
        building_name: r.buildingName,
      },
      tenant,
      tenant_id: tenant.id,
      members: [tenant],
    };
    d.contracts.unshift(contract);
    r.status = "Đã cho thuê";
    r.price = p.rent_amount;
    return { success: true, contract };
  }),
);
export const renewK23Contract = route(
  tenancy.renewK23Contract,
  (_, id, months) =>
    write((d) => {
      const c = d.contracts.find((c) => c.id === id.split("~")[0])!;
      if (c.status === "terminated")
        return { success: false, error: "Hợp đồng đã thanh lý" };
      const end = new Date(c.end_date);
      end.setUTCMonth(end.getUTCMonth() + months);
      c.end_date = end.toISOString().slice(0, 10);
      c.status = "active";
      return { success: true, newEndDate: c.end_date };
    }),
);
export const terminateK23Contract = route(
  tenancy.terminateK23Contract,
  (_, id) =>
    write((d) => {
      const [key, member] = id.split("~"),
        c = d.contracts.find((c) => c.id === key)!;
      if (member) c.members = c.members?.filter((t) => t.id !== member);
      else {
        c.status = "terminated";
        d.rooms.find((r) => r.id === c.room_id)!.status = "Còn trống";
      }
      return { success: true };
    }),
);
export const getOwnerIssues = route(ops.getOwnerIssues, (d) => d.issues);
export const getOwnerExpenses = route(ops.getOwnerExpenses, (d) => d.expenses);
export const createK23Issue = route(ops.createK23Issue, (_, x) =>
  write((d) => {
    d.issues.unshift({ ...x, id: uid(), created_at: now() });
    return d.issues[0];
  }),
);
export const createK23Expense = route(ops.createK23Expense, (_, x) =>
  write((d) => {
    d.expenses.unshift({ ...x, id: uid(), created_at: now() });
    return d.expenses[0];
  }),
);
export const deleteK23Expense = route(ops.deleteK23Expense, (_, id) =>
  write((d) => {
    d.expenses = d.expenses.filter((e) => e.id !== id);
    return { success: true };
  }),
);
export const updateK23IssueStatus = route(
  ops.updateK23IssueStatus,
  (_, id, status, assigned_to, repair_cost) =>
    write((d) => {
      Object.assign(
        d.issues.find((i) => i.id === id)!,
        { status, assigned_to, repair_cost: repair_cost || 0 },
      );
      return { success: true };
    }),
);
export const getStaffAssignments = route(
  team.getStaffAssignments,
  (d) => d.staff,
);
export const createStaffAssignment = route(
  team.createStaffAssignment,
  (_, owner_id, p) =>
    write((d) => {
      d.staff.unshift({
        can_record_meter: false,
        can_manage_issues: false,
        can_collect_cash: false,
        can_view_revenue: false,
        ...p,
        owner_id,
        id: uid(),
        staff_user_id: uid(),
        created_at: now(),
      });
      return d.staff[0];
    }),
);
export const updateStaffPermissions = route(
  team.updateStaffPermissions,
  (_, id, p) =>
    write((d) => {
      Object.assign(
        d.staff.find((s) => s.id === id)!,
        p,
      );
      return true;
    }),
);
export const deleteStaffAssignment = route(
  team.deleteStaffAssignment,
  (_, id) =>
    write((d) => {
      d.staff = d.staff.filter((s) => s.id !== id);
      return true;
    }),
);
export const getOwnerViewingRequests = route(
  visits.getOwnerViewingRequests,
  (d, _owner?: string | null, _rooms?: string[]) => d.bookings,
);
export const getBookingAuditLogs = route(visits.getBookingAuditLogs, () => []);
export const transitionBookingStatus = route(
  visits.transitionBookingStatus,
  (_, p) =>
    write((d) => {
      Object.assign(
        d.bookings.find((b) => b.id === p.bookingId)!,
        { status: p.nextStatus, ownerResponseNote: p.note },
      );
      return { success: true };
    }),
);
export const getOwnerBookingMetrics = route(
  visits.getOwnerBookingMetrics,
  (d) => ({
    total: d.bookings.length,
    pending: d.bookings.filter((b) => b.status === "Chờ chủ trọ xác nhận")
      .length,
    confirmed: d.bookings.filter((b) => b.status === "Đã xác nhận").length,
    cancelled: d.bookings.filter((b) => b.status === "Đã hủy").length,
    completed: d.bookings.filter((b) => b.status === "Đã hoàn thành").length,
    upcomingToday: 0,
  }),
);
export const saveBuildingBankAccount = route(
  fees.saveBuildingBankAccount,
  () => {
    throw Error("Không lưu tài khoản ngân hàng trong bản demo");
  },
);
