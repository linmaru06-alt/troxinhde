// Reuse the owner menu URLs. Only exact matches display the sample portfolio.
export const demoViews = new Map([
  ['/chu-tro', 'Phòng'],
  ['/chu-tro/tong-quan', 'Phòng'],
  ['/chu-tro/toa-nha', 'Tòa nhà'],
  ['/chu-tro/so-khach', 'Thành viên'],
  ['/chu-tro/hop-dong', 'Hợp đồng'],
  ['/chu-tro/khach-thue-hop-dong', 'Hợp đồng'],
  ['/chu-tro/chot-so', 'Điện nước'],
  ['/chu-tro/hoa-don', 'Hóa đơn'],
  ['/chu-tro/van-hanh', 'Vận hành'],
  ['/chu-tro/lich-hen', 'Lịch hẹn'],
]);

export function isDemoOwner(user?: { firebaseUid?: string; isDemoAccount?: boolean } | null) {
  return user?.firebaseUid === 'demo_owner_troxinh' || !!user?.isDemoAccount;
}
