import { resolveUserIdToUuid } from './messages';
import { createBuilding } from './buildings';
import { resolveSessionProfileId } from '../authService';
import { auth } from '../firebase';
import { supabase, isSupabaseConfigured, getFirebaseIdToken } from '../supabase';

const ROOM_UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Xác định đúng owner_id mà policy room_insert_guard_066 sẽ chấp nhận.
 * currentUser trong trình duyệt có thể còn id cũ, còn resolveUserIdToUuid có
 * fallback sinh UUID xác định không thuộc hồ sơ nào; cả hai đều làm RLS chặn.
 * Vì vậy luôn đồng bộ hồ sơ theo Firebase UID của phiên thật, làm mới token,
 * rồi hỏi thẳng hàm room_owner_066() trên máy chủ trước khi tạo tòa nhà/phòng.
 */
export async function resolveRoomOwnerId(storedOwnerId?: string | null): Promise<string> {
  await auth?.authStateReady();
  if (!auth?.currentUser) {
    throw new Error('Phiên đăng nhập Firebase đã hết hạn. Vui lòng đăng xuất, đăng nhập lại rồi gửi tin.');
  }

  await getFirebaseIdToken(true);
  const sessionProfileId = await resolveSessionProfileId(storedOwnerId);

  const { data: policyOwnerId, error: policyError } = await supabase.rpc('room_owner_066');
  if (!policyError && typeof policyOwnerId === 'string' && ROOM_UUID_RE.test(policyOwnerId)) {
    return policyOwnerId;
  }

  if (!policyError && !policyOwnerId) {
    const { data: profile } = await supabase
      .from('profiles')
      .select('*')
      .eq('firebase_uid', auth.currentUser.uid)
      .maybeSingle();
    const roleText = profile
      ? `app_role=${profile.app_role || 'trống'}, role=${profile.role || 'trống'}, hồ sơ chủ trọ=${profile.owner_application_status || 'none'}`
      : 'không tìm thấy hồ sơ gắn với Firebase UID hiện tại';
    throw new Error(
      `Máy chủ chưa công nhận tài khoản này là chủ trọ nên chưa thể đăng phòng (${roleText}). ` +
      'Nếu hồ sơ chủ trọ đã được duyệt, quản trị viên cần chạy SQL 072 trong Supabase để đồng bộ quyền đăng phòng, sau đó tải lại trang và gửi lại.'
    );
  }

  if (policyError && !/could not find the function|PGRST202/i.test(`${policyError.code || ''} ${policyError.message || ''}`)) {
    console.warn('[RoomsAPI] Không kiểm tra được room_owner_066, dùng hồ sơ phiên hiện tại:', policyError);
  }
  return sessionProfileId;
}

export async function resolveRoomSessionProfileId(storedOwnerId?: string | null): Promise<string> {
  await auth?.authStateReady();
  if (!auth?.currentUser) {
    throw new Error('Phiên đăng nhập Firebase đã hết hạn. Vui lòng đăng xuất, đăng nhập lại rồi gửi tin.');
  }
  await getFirebaseIdToken(true);
  return resolveSessionProfileId(storedOwnerId);
}

export interface RoomFilters {
  district?: string;
  minPrice?: number;
  maxPrice?: number;
  roomType?: string;
  amenities?: string[];
  searchQuery?: string;
  status?: string;
}

export async function getRooms(filters?: RoomFilters) {
  if (!isSupabaseConfigured) {
    return [];
  }

  let query = supabase
    .from('rooms')
    .select(`
      *,
      buildings(id, name, district, address, lat, lng, electricity_price, water_price)
    `)
    .eq('moderation_status', 'approved')
    .neq('availability_status', 'rented');

  if (filters?.district && filters.district !== 'Tất cả quận') {
    query = query.eq('buildings.district', filters.district);
  }
  if (filters?.minPrice) {
    query = query.gte('price', filters.minPrice);
  }
  if (filters?.maxPrice) {
    query = query.lte('price', filters.maxPrice);
  }
  if (filters?.roomType && filters.roomType !== 'Tất cả') {
    query = query.eq('room_type', filters.roomType);
  }

  const { data, error } = await query.order('created_at', { ascending: false });
  if (error) throw error;
  
  return (data || []).map((r: any) => {
    const b = r.buildings || {};
    const lat = Number(r.lat) || Number(b.lat) || undefined;
    const lng = Number(r.lng) || Number(b.lng) || undefined;
    return {
      ...r,
      buildingId: r.building_id || b.id || r.buildingId,
      buildingName: b.name || r.building_name || r.buildingName,
      title: r.title || r.name || 'Phòng trọ Trọ Xinh',
      maxOccupants: r.max_occupants ?? r.maxOccupants,
      roomNumber: r.room_number || r.roomNumber || '',
      type: r.type || r.room_type || 'Phòng đơn',
      address: r.address || b.address || '',
      district: r.district || b.district || '',
      lat,
      lng,
      nearestSchool: r.nearest_school || r.nearestSchool || '',
      distanceToSchoolKm: Number(r.distance_to_school_km || r.distanceToSchoolKm) || 0.8,
      profiles: {
        id: r.owner_id,
        full_name: r.owner_name || 'Chủ trọ',
        avatar_url: r.owner_avatar || '/images/user-avatar.jpg',
        phone: r.owner_phone || '',
        app_role: 'owner',
      },
    };
  });
}

export async function getRoomById(id: string) {
  if (!isSupabaseConfigured) return null;

  const { data, error } = await supabase
    .from('rooms')
    .select(`
      *,
      buildings(*)
    `)
    .eq('id', id)
    .maybeSingle();

  if (error) throw error;
  if (!data) return null;

  return {
    ...data,
    profiles: {
      id: data.owner_id,
      full_name: data.owner_name || data.profiles?.full_name || 'Chủ trọ',
      avatar_url: data.owner_avatar || data.profiles?.avatar_url || '/images/user-avatar.jpg',
      phone: data.owner_phone || data.profiles?.phone || '',
      app_role: 'owner',
    },
  };
}

export async function createRoom(roomData: {
  building_id?: string;
  building_name?: string;
  owner_id: string;
  title: string;
  name?: string;
  room_number?: string;
  price: number;
  deposit?: number;
  electricity_price?: number;
  water_price?: number;
  area: number;
  room_type: string;
  amenities?: string[];
  description?: string;
  images?: string[];
  address?: string;
  district?: string;
  lat?: number;
  lng?: number;
  show_phone?: boolean;
}) {
  if (!isSupabaseConfigured) {
    throw new Error('Chưa kết nối Supabase, chưa thể gửi duyệt phòng.');
  }

  const roomTitle = roomData.title || roomData.name || 'Phòng trọ mới';
  const sessionProfileId = await resolveRoomSessionProfileId(roomData.owner_id);
  const imagesList = roomData.images && roomData.images.length > 0
    ? roomData.images
    : ['https://images.unsplash.com/photo-1522771739844-6a9f6d5f14af?w=800'];

  // Ưu tiên RPC 072: máy chủ tự xác định chủ trọ từ Firebase token, tự
  // tạo/tái dùng hồ sơ địa chỉ và lưu phòng pending trong một giao dịch.
  // Cách này không phụ thuộc owner_id lưu trong trình duyệt và không bị
  // policy insert trực tiếp chặn khi role/app_role của hồ sơ bị lệch.
  const rpcPayload = {
    building_id: roomData.building_id || null,
    building_name: roomData.building_name || null,
    title: roomTitle,
    room_number: roomData.room_number || '101',
    price: roomData.price,
    deposit: roomData.deposit || 0,
    electricity_price: roomData.electricity_price || 3500,
    water_price: roomData.water_price || 100000,
    area: roomData.area,
    room_type: roomData.room_type,
    amenities: roomData.amenities || [],
    description: roomData.description || '',
    images: imagesList,
    address: roomData.address || '',
    district: roomData.district || '',
    lat: typeof roomData.lat === 'number' ? roomData.lat : null,
    lng: typeof roomData.lng === 'number' ? roomData.lng : null,
  };
  const { data: rpcRoom, error: rpcError } = await supabase.rpc('create_room_listing_072', {
    p: rpcPayload,
  });
  if (!rpcError && rpcRoom?.id) {
    return rpcRoom;
  }
  if (rpcError && !/could not find the function|PGRST202/i.test(`${rpcError.code || ''} ${rpcError.message || ''}`)) {
    throw new Error(rpcError.message || 'Máy chủ chưa lưu được phòng. Vui lòng thử lại.');
  }

  // Chưa chạy SQL 072: quay về insert trực tiếp với owner_id đúng policy.
  const cleanOwnerId = await resolveRoomOwnerId(sessionProfileId);
  let cleanBuildingId = roomData.building_id?.trim() || '';
  if (!ROOM_UUID_RE.test(cleanBuildingId)) {
    if (!roomData.address?.trim() || !roomData.district?.trim()) {
      throw new Error('Chưa tạo được hồ sơ địa chỉ cho phòng. Vui lòng thử gửi lại.');
    }
    const createdBuilding = await createBuilding({
      owner_id: cleanOwnerId,
      name: roomData.building_name || `Nhà trọ ${roomData.address.trim()}`,
      address: roomData.address.trim(),
      district: roomData.district.trim(),
      city: 'Hà Nội',
      lat: roomData.lat,
      lng: roomData.lng,
      amenities: roomData.amenities || [],
      cover_image_url: imagesList[0],
    });
    cleanBuildingId = createdBuilding?.id || '';
    if (!ROOM_UUID_RE.test(cleanBuildingId)) {
      throw new Error('Chưa tạo được hồ sơ địa chỉ cho phòng. Vui lòng thử gửi lại.');
    }
  }

  const basePayload = {
    building_id: cleanBuildingId,
    owner_id: cleanOwnerId,
    title: roomTitle,
    name: roomTitle,
    room_number: roomData.room_number || '101',
    price: roomData.price,
    deposit: roomData.deposit || 0,
    electricity_price: roomData.electricity_price || 3500,
    water_price: roomData.water_price || 100000,
    area: roomData.area,
    room_type: roomData.room_type,
    amenities: roomData.amenities || [],
    description: roomData.description || '',
    images: imagesList,
    moderation_status: 'pending',
    status: 'pending',
    availability_status: 'available',
  };

  const geoPayload = {
    ...basePayload,
    ...(roomData.address ? { address: roomData.address } : {}),
    ...(roomData.district ? { district: roomData.district } : {}),
    ...(typeof roomData.lat === 'number' ? { lat: roomData.lat } : {}),
    ...(typeof roomData.lng === 'number' ? { lng: roomData.lng } : {}),
  };

  const payload: Record<string, unknown> = { ...geoPayload };
  const requiredColumns = new Set(['building_id', 'owner_id', 'title', 'price', 'area']);
  let room: any = null;
  let error: any = null;
  let rlsRetried = false;

  for (let attempt = 0; attempt < 8; attempt++) {
    const result = await supabase
      .from('rooms')
      .insert(payload)
      .select()
      .single();
    room = result.data;
    error = result.error;
    if (!error) break;

    const message = error.message || '';
    const missingColumn =
      message.match(/Could not find the '([^']+)' column/i)?.[1] ||
      message.match(/column "([^"]+)" .* does not exist/i)?.[1];
    if (missingColumn && missingColumn in payload && !requiredColumns.has(missingColumn)) {
      delete payload[missingColumn];
      continue;
    }

    // Token có thể vừa được làm mới ở phía Firebase nhưng PostgREST còn giữ
    // phiên cũ: làm mới token, hỏi lại owner_id theo policy rồi thử đúng 1 lần.
    if (!rlsRetried && /row-level security|room_insert_guard_066/i.test(message)) {
      rlsRetried = true;
      payload.owner_id = await resolveRoomOwnerId(String(payload.owner_id || cleanOwnerId));
      continue;
    }

    break;
  }

  if (error) {
    console.error('[RoomsAPI] Lỗi khi tạo phòng trên Supabase:', error);
    if (/row-level security|room_insert_guard_066/i.test(error.message || '')) {
      throw new Error(
        'Máy chủ vẫn chưa công nhận quyền chủ trọ của tài khoản này. ' +
        'Quản trị viên cần chạy SQL 072 trong Supabase, sau đó bạn tải lại trang và gửi lại tin.'
      );
    }
    throw error;
  }

  // Tự động đồng bộ vào bảng room_images
  if (room?.id && imagesList.length > 0) {
    try {
      const imageRecords = imagesList.map((url, idx) => ({
        room_id: room.id,
        url,
        order_index: idx,
        is_cover: idx === 0,
      }));
      await supabase.from('room_images').insert(imageRecords);
    } catch (imgErr) {
      console.warn('[RoomsAPI] Lỗi sync room_images (không ảnh hưởng bài đăng phòng):', imgErr);
    }
  }

  return room;
}

export async function updateRoom(id: string, updates: Record<string, any>) {
  if (!isSupabaseConfigured) return updates;

  let { data, error } = await supabase
    .from('rooms')
    .update({ ...updates, updated_at: new Date().toISOString() })
    .eq('id', id)
    .select()
    .single();

  if (error && /column .* does not exist|schema cache/i.test(error.message || '')) {
    const { address, district, lat, lng, ...legacyUpdates } = updates;
    const retry = await supabase
      .from('rooms')
      .update({ ...legacyUpdates, updated_at: new Date().toISOString() })
      .eq('id', id)
      .select()
      .single();
    data = retry.data;
    error = retry.error;
  }

  if (error) throw error;
  return data;
}

export async function deleteRoom(id: string) {
  if (!isSupabaseConfigured) return true;

  const { error } = await supabase.from('rooms').delete().eq('id', id);
  if (error) throw error;
  return true;
}

export async function toggleSaveRoom(userId: string, roomId: string) {
  if (!isSupabaseConfigured) throw new Error('Chưa cấu hình Supabase');
  const profileId = await resolveUserIdToUuid(userId);
  if (!profileId) throw new Error('Không tìm thấy hồ sơ');
  const { data: existing, error } = await supabase.from('saved_rooms')
    .select('room_id').eq('user_id', profileId).eq('room_id', roomId).maybeSingle();
  if (error) throw error;
  const query = existing
    ? supabase.from('saved_rooms').delete().eq('user_id', profileId).eq('room_id', roomId)
    : supabase.from('saved_rooms').insert({ user_id: profileId, room_id: roomId });
  const result = await query.select('room_id').single();
  if (result.error) throw result.error;
  return !existing;
}

export async function getSavedRooms(userId: string) {
  if (!isSupabaseConfigured) throw new Error('Chưa cấu hình Supabase');
  const profileId = await resolveUserIdToUuid(userId);
  if (!profileId) throw new Error('Không tìm thấy hồ sơ');
  const { data, error } = await supabase.from('saved_rooms').select('room_id').eq('user_id', profileId);
  if (error) throw error;
  return (data ?? []).map(row => ({ id: row.room_id }));
}

export async function incrementRoomView(roomId: string, userId?: string) {
  if (!isSupabaseConfigured) return;

  try {
    await supabase.from('view_history').insert({
      room_id: roomId,
      user_id: userId || null,
      duration_seconds: 10,
    });
  } catch {
    // view history logging failure should not break the UI
  }
}

export async function findRoomsNearLocation(targetLat: number, targetLng: number, radiusKm: number = 2.0) {
  if (!isSupabaseConfigured) return [];

  const { data, error } = await supabase.rpc('find_rooms_near_location', {
    target_lat: targetLat,
    target_lng: targetLng,
    radius_km: radiusKm,
  });

  if (error) throw error;
  return data || [];
}
