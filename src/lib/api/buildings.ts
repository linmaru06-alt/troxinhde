import { supabase, isSupabaseConfigured } from '../supabase';
import { attachPublicProfiles } from './publicProfiles';

export async function getBuildings(ownerId?: string) {
  if (!isSupabaseConfigured) return [];

  let query = supabase
    .from('buildings')
    .select(`
      id,
      name,
      address,
      district,
      city,
      cover_image_url,
      total_rooms,
      available_rooms,
      status,
      created_at,
      rooms(id, title, price, status)
    `);

  if (ownerId) {
    query = query.eq('owner_id', ownerId);
  } else {
    query = query.eq('status', 'active');
  }

  const { data, error } = await query.order('created_at', { ascending: false });
  if (error) throw error;
  return data || [];
}

export async function getBuildingById(id: string) {
  if (!isSupabaseConfigured) return null;

  const { data, error } = await supabase
    .from('buildings')
    .select(`
      *,
      rooms(*, room_images(*)),
      profiles!owner_id(full_name, phone, avatar_url)
    `)
    .eq('id', id)
    .single();

  if (error) throw error;
  // Tên/ảnh chủ trọ lấy qua RPC công khai khi người xem không phải chủ tòa nhà
  const [building] = await attachPublicProfiles([data], 'owner_id', 'profiles');
  return building;
}

export async function createBuilding(buildingData: {
  owner_id: string;
  name: string;
  address: string;
  district: string;
  city?: string;
  lat?: number;
  lng?: number;
  description?: string;
  amenities?: string[];
  cover_image_url?: string;
}) {
  if (!isSupabaseConfigured) {
    return { id: `building_${Date.now()}`, ...buildingData };
  }

  // DB production hiện chưa có buildings.moderation_status (cột này đang thuộc
  // bảng rooms), nên không để một cột kiểm duyệt tùy chọn chặn việc đăng phòng.
  // Thử payload đầy đủ trước; nếu PostgREST báo thiếu cột thì bỏ đúng cột đó
  // và thử lại. SQL 070 bổ sung cột để khôi phục kiểm duyệt tòa nhà đầy đủ.
  const payload: Record<string, unknown> = {
    ...buildingData,
    city: buildingData.city || 'Hà Nội',
    amenities: buildingData.amenities || [],
    status: 'pending',
    moderation_status: 'pending',
  };
  const requiredColumns = new Set(['owner_id', 'name', 'address', 'district']);

  for (let attempt = 0; attempt < 8; attempt++) {
    const { data, error } = await supabase
      .from('buildings')
      .insert(payload)
      .select()
      .single();

    if (!error) return data;

    const message = error.message || '';
    const missingColumn =
      message.match(/Could not find the '([^']+)' column/i)?.[1] ||
      message.match(/column "([^"]+)" .* does not exist/i)?.[1];

    if (missingColumn && missingColumn in payload && !requiredColumns.has(missingColumn)) {
      delete payload[missingColumn];
      continue;
    }

    // Một số schema cũ chỉ cho buildings.status là active/inactive.
    if (/buildings_status_check|violates check constraint/i.test(message) && payload.status === 'pending') {
      payload.status = 'active';
      continue;
    }

    throw error;
  }

  throw new Error('Không thể tạo hồ sơ tòa nhà sau khi đã thử các cột tương thích với cơ sở dữ liệu.');
}

export async function updateBuilding(id: string, updates: Record<string, any>) {
  if (!isSupabaseConfigured) return updates;

  const payload: Record<string, unknown> = {
    ...updates,
    updated_at: new Date().toISOString(),
  };

  for (let attempt = 0; attempt < 8; attempt++) {
    const { data, error } = await supabase
      .from('buildings')
      .update(payload)
      .eq('id', id)
      .select()
      .single();

    if (!error) return data;

    const message = error.message || '';
    const missingColumn =
      message.match(/Could not find the '([^']+)' column/i)?.[1] ||
      message.match(/column "([^"]+)" .* does not exist/i)?.[1];

    if (missingColumn && missingColumn in payload) {
      delete payload[missingColumn];
      continue;
    }

    throw error;
  }

  throw new Error('Không thể cập nhật tòa nhà sau khi đã thử các cột tương thích với cơ sở dữ liệu.');
}
