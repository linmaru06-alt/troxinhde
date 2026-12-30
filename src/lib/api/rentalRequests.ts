import { supabase, isSupabaseConfigured } from '../supabase';
import { resolveUserIdToUuid } from './messages';

export async function createRentalRequest(params: {
  roomId: string; renterId: string; ownerId: string;
  renterName: string; ownerName: string; roomTitle: string;
  price: number; deposit: number;
}) {
  if (!isSupabaseConfigured) throw new Error('Chưa kết nối Supabase');
  const renterUuid = await resolveUserIdToUuid(params.renterId);
  const ownerUuid = await resolveUserIdToUuid(params.ownerId);
  const { data, error } = await supabase.from('rental_requests').insert({
    room_id: params.roomId, renter_id: renterUuid, owner_id: ownerUuid,
    renter_name: params.renterName, owner_name: params.ownerName,
    room_title: params.roomTitle, price: params.price, deposit: params.deposit,
    status: 'tenant_signed', tenant_signed_at: new Date().toISOString(),
  }).select().single();
  if (error) throw error;
  try {
    await supabase.from('notifications').insert({
      user_id: ownerUuid, type: 'rental_request_signed',
      title: 'Người thuê đã ký hợp đồng thuê phòng',
      body: `${params.renterName} đã ký hợp đồng phòng ${params.roomTitle}, chờ bạn ký xác nhận.`,
      cta_url: '/chu-tro/hop-dong', cta_label: 'Xem hợp đồng', is_read: false,
    });
  } catch {}
  return data;
}

export async function ownerSignRentalRequest(id: string, renterId: string, roomTitle: string) {
  const { data, error } = await supabase.from('rental_requests')
    .update({ status: 'active', owner_signed_at: new Date().toISOString() })
    .eq('id', id).select().single();
  if (error) throw error;
  try {
    await supabase.from('notifications').insert({
      user_id: renterId, type: 'rental_contract_active',
      title: 'Chủ trọ đã ký xác nhận hợp đồng',
      body: `Hợp đồng phòng ${roomTitle} đã có hiệu lực hai phía.`,
      cta_url: '/toi', cta_label: 'Xem hợp đồng', is_read: false,
    });
  } catch {}
  return data;
}
