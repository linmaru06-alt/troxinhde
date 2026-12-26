/**
 * src/lib/security/sessionIntegrity.ts
 * Cơ chế bảo vệ tính toàn vẹn phiên và chống can thiệp LocalStorage (Zero-Trust LocalStorage)
 * Dựa trên giáo trình Qiangu Web (Chương 16: LocalStorage 防篡改与权限校验)
 */

export const ADMIN_WHITELIST_EMAILS = [
  'quannguyen66934@gmail.com',
  'quan66934@gmail.com',
  'admin@troxinh.vn',
];

export const ADMIN_WHITELIST_PHONES = [
  '0876817699',
  '0888110789',
  '84876817699',
  '84888110789',
];

const SESSION_SALT = 'TROXINH_SECURE_SALT_2026_QIANGU';

/**
 * Tạo chữ ký băm kiểm tra tính toàn vẹn của phiên người dùng
 * Băm chuỗi DJB2 kết hợp Salt bảo mật
 */
export function generateSessionSignature(user: any): string {
  if (!user || !user.id) return '';
  const phone = (user.phone || '').replace(/\D/g, '');
  const raw = `${user.id}::${user.firebaseUid || ''}::${(user.email || '').toLowerCase()}::${phone}::${user.role || 'user'}`;
  const str = raw + SESSION_SALT;
  let hash = 5381;
  for (let i = 0; i < str.length; i++) {
    hash = ((hash << 5) + hash) + str.charCodeAt(i);
  }
  return (hash >>> 0).toString(16);
}

/**
 * Kiểm tra tính hợp lệ của chữ ký phiên
 */
export function verifySessionSignature(user: any, signature?: string | null): boolean {
  if (!user) return true; // Chưa đăng nhập coi như không cần chữ ký
  if (!signature) return false; // Có user nhưng thiếu chữ ký -> nghi vấn giả mạo
  const expected = generateSessionSignature(user);
  return expected === signature;
}

export function isAdminIdentifier(email?: string | null, phone?: string | null): boolean {
  if (email) {
    const cleanEmail = email.trim().toLowerCase();
    if (ADMIN_WHITELIST_EMAILS.includes(cleanEmail)) return true;
  }
  const rawPhone = (phone || '').replace(/\D/g, '');
  if (rawPhone) {
    const normalizedPhone = rawPhone.startsWith('84') && rawPhone.length >= 11
      ? '0' + rawPhone.slice(2)
      : rawPhone;
    if (['0876817699', '0888110789'].includes(normalizedPhone)) {
      return true;
    }
  }
  return false;
}

export const ADMIN_WHITELIST_IDS = [
  'usr_admin_quan66934',
  '00000000-0000-0000-0000-000000000001',
  'demo_admin_troxinh',
  'demo_admin_uuid',
  'demo_admin_001',
  'user_admin_1',
];

/**
 * Kiểm tra phân quyền kép Quản trị viên (Admin Whitelist Check)
 * Hỗ trợ xác thực cả Email, Số điện thoại và ID tài khoản Quản trị viên chính chủ
 * Chống việc hacker mở F12 Console sửa role: "admin"
 */
export function isPermittedAdmin(user: any): boolean {
  if (!user || (user.role ?? user.app_role) !== 'admin') return false;
  if (user.isDemoAccount) return ADMIN_WHITELIST_IDS.includes(user.id);
  return isAdminIdentifier(user.email, user.phone || user.phoneNumber) ||
    ADMIN_WHITELIST_IDS.includes(user.id) || ADMIN_WHITELIST_IDS.includes(user.firebaseUid);
}
