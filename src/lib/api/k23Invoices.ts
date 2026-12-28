import { supabase, isSupabaseConfigured } from '../supabase';
import { Invoice, InvoiceItem, InvoiceStatus } from '../../types/k23';

// Không cần quan hệ PostgREST ngầm giữa hóa đơn và các bảng tra cứu.
async function attachInvoiceDetails(rows: Invoice[]): Promise<Invoice[]> {
  if (!rows.length) return [];
  const roomIds = [...new Set(rows.map(row => row.room_id).filter(Boolean))];
  const tenantIds = [...new Set(rows.flatMap(row => row.tenant_id ? [row.tenant_id] : []))];
  const [rooms, tenants, items] = await Promise.all([
    roomIds.length ? supabase.from('rooms').select('id, room_number, title, building_id, price').in('id', roomIds) : null,
    tenantIds.length ? supabase.from('k23_tenants').select('id, full_name, phone').in('id', tenantIds) : null,
    supabase.from('invoice_items').select('*').in('invoice_id', rows.map(row => row.id)),
  ]);
  for (const result of [rooms, tenants, items]) if (result?.error) throw result.error;
  return rows.map(row => ({
    ...row,
    room: rooms?.data?.find(room => room.id === row.room_id),
    tenant: tenants?.data?.find(tenant => tenant.id === row.tenant_id) ?? null,
    items: items.data?.filter(item => item.invoice_id === row.id) ?? [],
  }));
}

export async function getInvoices(params: {
  roomId?: string;
  ownerId: string;
  buildingId?: string;
  month?: number;
  year?: number;
  status?: string;
}): Promise<Invoice[]> {
  if (!isSupabaseConfigured || !params.ownerId) return [];

  let query = supabase
    .from('invoices')
    .select('*')
    .eq('owner_id', params.ownerId);

  if (params.roomId) query = query.eq('room_id', params.roomId);
  if (params.month) {
    query = query.eq('billing_month', params.month);
  }
  if (params.year) {
    query = query.eq('billing_year', params.year);
  }
  if (params.status && params.status !== 'all') {
    query = query.eq('status', params.status);
  }

  const { data, error } = await query.order('created_at', { ascending: false });
  if (error) {
    throw error;
  }

  const invoices = await attachInvoiceDetails(data ?? []);
  if (params.buildingId && data) {
    return invoices.filter((inv) => inv.room?.building_id === params.buildingId);
  }

  return invoices;
}

export async function getInvoiceById(id: string): Promise<Invoice | null> {
  if (!isSupabaseConfigured || !id) return null;

  const { data, error } = await supabase
    .from('invoices')
    .select('*')
    .eq('id', id)
    .single();

  if (error) throw error;
  return (await attachInvoiceDetails([data]))[0] ?? null;
}

export async function saveInvoiceWithItems(params: {
  invoice: Partial<Invoice>;
  items: Array<Partial<InvoiceItem>>;
}): Promise<Invoice | null> {
  if (!isSupabaseConfigured) return null;

  const { invoice, items } = params;

  // Only attach an unambiguous tenant at creation. Never infer a tenant on public reads.
  let tenantId = invoice.tenant_id;
  if (!invoice.id && !tenantId && invoice.room_id && invoice.billing_year && invoice.billing_month) {
    const year = invoice.billing_year, month = invoice.billing_month;
    const { data, error } = await supabase.from('k23_contracts').select('tenant_id')
      .eq('room_id', invoice.room_id).eq('owner_id', invoice.owner_id).eq('status','active')
      .lte('start_date', new Date(Date.UTC(year,month,0)).toISOString().slice(0,10))
      .gte('end_date', new Date(Date.UTC(year,month-1,1)).toISOString().slice(0,10)).limit(2);
    if (error) throw error;
    if (data?.length === 1) tenantId = data[0].tenant_id;
  }

  // Calculate total from items
  const totalAmount = items.reduce((sum, item) => sum + (item.amount || 0), 0);
  const paidAmount = invoice.paid_amount || 0;

  // 1. Upsert Invoice
  const invoicePayload = {
    ...invoice,
    ...(tenantId ? { tenant_id: tenantId } : {}),
    total_amount: Math.max(0, totalAmount),
    paid_amount: paidAmount,
    status:
      paidAmount >= totalAmount && totalAmount > 0
        ? 'paid'
        : paidAmount > 0
        ? 'partial'
        : invoice.status || 'sent',
  };

  let savedInvoice: Invoice | null = null;

  if (invoice.id) {
    const { data, error } = await supabase
      .from('invoices')
      .update(invoicePayload)
      .eq('id', invoice.id)
      .select()
      .single();
    if (error) throw error;
    savedInvoice = data;
  } else {
    // Generate invoice_code chuẩn HD... để Webhook tự động đối soát gạch nợ chính xác
    const code =
      invoice.invoice_code ||
      `HD${Date.now().toString().slice(-6)}P${(invoice.room_id || '0').replace(/[^A-Za-z0-9]/g, '').slice(0, 4).toUpperCase()}`;
    const { data, error } = await supabase
      .from('invoices')
      .insert({ ...invoicePayload, invoice_code: code })
      .select()
      .single();
    if (error) throw error;
    savedInvoice = data;
  }

  if (!savedInvoice) return null;

  // 2. Refresh invoice items: delete existing items and insert new ones
  if (invoice.id) {
    const { error } = await supabase.from('invoice_items').delete().eq('invoice_id', savedInvoice.id);
    if (error) throw error;
  }

  if (items.length > 0) {
    const itemsPayload = items.map((it) => ({
      invoice_id: savedInvoice!.id,
      item_type: it.item_type || 'service',
      description: it.description || '',
      quantity: it.quantity ?? 1,
      unit_price: it.unit_price || 0,
      amount: it.amount ?? (it.quantity ?? 1) * (it.unit_price || 0),
    }));

    const { error: itemsError } = await supabase
      .from('invoice_items')
      .insert(itemsPayload);

    if (itemsError) throw itemsError;
  }

  return getInvoiceById(savedInvoice.id);
}

export async function updateInvoiceStatus(
  id: string,
  status: InvoiceStatus,
  paidAmount?: number,
  paymentMethod?: string,
  notes?: string | null
): Promise<void> {
  if (!isSupabaseConfigured || !id) throw new Error("Không thể kết nối dữ liệu hóa đơn.");

  const updates: Record<string, any> = {
    status,
    updated_at: new Date().toISOString(),
  };

  if (typeof paidAmount === 'number') {
    updates.paid_amount = paidAmount;
  }
  if (status === 'paid') {
    updates.paid_at = new Date().toISOString();
  }
  if (paymentMethod) {
    updates.payment_method = paymentMethod;
  }

  if (notes !== undefined) updates.notes = notes;
  const { error } = await supabase.from('invoices').update(updates).eq('id', id).select('id').single();
  if (error) throw error;
}

export async function deleteInvoice(id: string): Promise<void> {
  if (!isSupabaseConfigured || !id) throw new Error("Không thể kết nối dữ liệu hóa đơn.");

  const { error } = await supabase.from('invoices').delete().eq('id', id);
  if (error) throw error;
}

export interface TenantPortalInvoiceResult extends Invoice {
  building_info?: {
    id?: string;
    name?: string;
    address?: string;
    bank_id?: string | null;
    bank_account_no?: string | null;
    bank_account_name?: string | null;
  } | null;
}

export async function searchTenantPortalInvoices(code: string, phone: string): Promise<TenantPortalInvoiceResult[]> {
  const { data, error } = await supabase.rpc('lookup_invoice_058', {
    p_code: code.trim(), p_phone: phone.trim(),
  });
  if (error) throw error;
  if (!Array.isArray(data)) throw new Error('Phản hồi hóa đơn không hợp lệ.');
  return data;
}
