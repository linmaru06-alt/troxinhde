# Kiểm tra 129 đường dẫn trên Chromium cục bộ

Mỗi mẫu dùng một vai trò, xem ở 1366 và 360 px. Dịch vụ ngoài bị chặn hoặc trả 400. Đường dẫn động dùng ID mẫu. “Đạt” chỉ xác nhận trang có chữ, không hiện màn hình sự cố, không phát hiện ngoại lệ JS trong thời gian quan sát và không tràn ngang. Trang có thể hiển thị yêu cầu đăng nhập, thông báo lỗi dữ liệu hoặc 404.

| Vai trò | Mẫu | URL sau điều hướng | Rộng thực tế | Kiểm tra hiển thị |
|---|---|---|---|---|
| Khách | `/` | `/` | 1366 / 360 | Đạt |
| Khách | `/tim-kiem` | `/tim-kiem` | 1366 / 360 | Đạt |
| Khách | `/tim-phong` | `/tim-phong` | 1366 / 360 | Đạt |
| Khách | `/ban-do` | `/ban-do` | 1366 / 360 | Đạt |
| Khách | `/phong/:id` | `/phong/c0000000-0000-0000-0000-000000000001` | 1366 / 360 | Đạt |
| Khách | `/phong-tro/:id` | `/phong-tro/c0000000-0000-0000-0000-000000000001` | 1366 / 360 | Đạt |
| Khách | `/phong-tro/:district/:id` | `/phong-tro/c0000000-0000-0000-0000-000000000001/c0000000-0000-0000-0000-000000000001` | 1366 / 360 | Đạt |
| Khách | `/toa-nha/:id` | `/toa-nha/c0000000-0000-0000-0000-000000000001` | 1366 / 360 | Đạt |
| Khách | `/roommate` | `/roommate` | 1366 / 360 | Đạt |
| Khách | `/roommate/:id` | `/roommate/c0000000-0000-0000-0000-000000000001` | 1366 / 360 | Đạt |
| Khách | `/o-ghep` | `/o-ghep` | 1366 / 360 | Đạt |
| Khách | `/o-ghep/:id` | `/o-ghep/c0000000-0000-0000-0000-000000000001` | 1366 / 360 | Đạt |
| Khách | `/tim-o-ghep` | `/tim-o-ghep` | 1366 / 360 | Đạt |
| Khách | `/tim-o-ghep/:id` | `/tim-o-ghep/c0000000-0000-0000-0000-000000000001` | 1366 / 360 | Đạt |
| Khách | `/tim-o-ghep/:district/:id` | `/tim-o-ghep/c0000000-0000-0000-0000-000000000001/c0000000-0000-0000-0000-000000000001` | 1366 / 360 | Đạt |
| Khách | `/tim-ban-cung-phong` | `/tim-ban-cung-phong` | 1366 / 360 | Đạt |
| Khách | `/tim-ban-cung-phong/:id` | `/tim-ban-cung-phong/c0000000-0000-0000-0000-000000000001` | 1366 / 360 | Đạt |
| Khách | `/cho-do-cu` | `/cho-do-cu` | 1366 / 360 | Đạt |
| Khách | `/cho-do-cu/:id` | `/cho-do-cu/c0000000-0000-0000-0000-000000000001` | 1366 / 360 | Đạt |
| Khách | `/cho-do-cu/:category/:id` | `/cho-do-cu/c0000000-0000-0000-0000-000000000001/c0000000-0000-0000-0000-000000000001` | 1366 / 360 | Đạt |
| Khách | `/ve-chung-toi/kiem-duyet` | `/ve-chung-toi/kiem-duyet` | 1366 / 360 | Đạt |
| Khách | `/trust/da-kiem-duyet` | `/trust/da-kiem-duyet` | 1366 / 360 | Đạt |
| Khách | `/hop-dong-mau` | `/hop-dong-mau` | 1366 / 360 | Đạt |
| Khách | `/bien-ban-dat-coc` | `/bien-ban-dat-coc` | 1366 / 360 | Đạt |
| Khách | `/dieu-khoan` | `/dieu-khoan` | 1366 / 360 | Đạt |
| Khách | `/terms` | `/terms` | 1366 / 360 | Đạt |
| Khách | `/privacy` | `/privacy` | 1366 / 360 | Đạt |
| Khách | `/chinh-sach-bao-mat` | `/chinh-sach-bao-mat` | 1366 / 360 | Đạt |
| Khách | `/help` | `/help` | 1366 / 360 | Đạt |
| Khách | `/tro-giup` | `/tro-giup` | 1366 / 360 | Đạt |
| Khách | `/help-center` | `/help-center` | 1366 / 360 | Đạt |
| Khách | `/dang-nhap` | `/dang-nhap` | 1366 / 360 | Đạt |
| Khách | `/dang-ky` | `/dang-ky` | 1366 / 360 | Đạt |
| Khách | `/quen-mat-khau` | `/quen-mat-khau` | 1366 / 360 | Đạt |
| Khách | `/xac-thuc-otp` | `/xac-thuc-otp` | 1366 / 360 | Đạt |
| Khách | `/nang-cap` | `/nang-cap` | 1366 / 360 | Đạt |
| Khách | `/bang-gia` | `/bang-gia` | 1366 / 360 | Đạt |
| Khách | `/tra-cuu-phong` | `/tra-cuu-phong` | 1366 / 360 | Đạt |
| Khách | `/cong-khach-thue` | `/cong-khach-thue` | 1366 / 360 | Đạt |
| Khách | `/portal` | `/portal` | 1366 / 360 | Đạt |
| Khách | `/demo-hoa-don` | `/demo-hoa-don` | 1366 / 360 | Đạt |
| Khách | `/debug` | `/` | 1366 / 360 | Đạt |
| Khách | `/404` | `/404` | 1366 / 360 | Đạt |
| Khách | `/khong-ton-tai-e2e` | `/khong-ton-tai-e2e` | 1366 / 360 | Đạt |
| Người thuê | `/onboarding` | `/onboarding` | 1366 / 360 | Đạt |
| Người thuê | `/onboarding/nguoi-thue` | `/onboarding/nguoi-thue` | 1366 / 360 | Đạt |
| Người thuê | `/toi` | `/toi` | 1366 / 360 | Đạt |
| Người thuê | `/ho-so` | `/ho-so` | 1366 / 360 | Đạt |
| Người thuê | `/profile` | `/profile` | 1366 / 360 | Đạt |
| Người thuê | `/profile/edit` | `/profile/edit` | 1366 / 360 | Đạt |
| Người thuê | `/ho-so/chinh-sua` | `/ho-so/chinh-sua` | 1366 / 360 | Đạt |
| Người thuê | `/vouchers` | `/` | 1366 / 360 | Đạt |
| Người thuê | `/offers` | `/` | 1366 / 360 | Đạt |
| Người thuê | `/uu-dai` | `/` | 1366 / 360 | Đạt |
| Người thuê | `/kho-voucher` | `/` | 1366 / 360 | Đạt |
| Người thuê | `/da-luu` | `/da-luu` | 1366 / 360 | Đạt |
| Người thuê | `/saved-items` | `/saved-items` | 1366 / 360 | Đạt |
| Người thuê | `/quan-ly-bai-viet` | `/quan-ly-bai-viet` | 1366 / 360 | Đạt |
| Người thuê | `/thong-bao` | `/thong-bao` | 1366 / 360 | Đạt |
| Người thuê | `/tin-nhan` | `/tin-nhan` | 1366 / 360 | Đạt |
| Người thuê | `/tin-nhan/:conversationId` | `/tin-nhan/c0000000-0000-0000-0000-000000000001` | 1366 / 360 | Đạt |
| Người thuê | `/dat-lich/:roomId` | `/dat-lich/c0000000-0000-0000-0000-000000000001` | 1366 / 360 | Đạt |
| Người thuê | `/lich-hen` | `/lich-hen` | 1366 / 360 | Đạt |
| Người thuê | `/landlord-registration` | `/landlord-registration` | 1366 / 360 | Đạt |
| Người thuê | `/landlord-registration/trang-thai` | `/landlord-registration/trang-thai` | 1366 / 360 | Đạt |
| Người thuê | `/landlord-registration/status` | `/landlord-registration/status` | 1366 / 360 | Đạt |
| Người thuê | `/nang-cap-chu-tro` | `/nang-cap-chu-tro` | 1366 / 360 | Đạt |
| Người thuê | `/dang-ky-chu-tro` | `/dang-ky-chu-tro` | 1366 / 360 | Đạt |
| Người thuê | `/dang-ky-cho-thue` | `/dang-ky-cho-thue` | 1366 / 360 | Đạt |
| Người thuê | `/nang-cap-chu-tro/trang-thai` | `/nang-cap-chu-tro/trang-thai` | 1366 / 360 | Đạt |
| Chủ trọ | `/thanh-toan/:planId` | `/thanh-toan/c0000000-0000-0000-0000-000000000001` | 1366 / 360 | Đạt |
| Chủ trọ | `/thanh-toan/ket-qua` | `/thanh-toan/ket-qua` | 1366 / 360 | Đạt |
| Chủ trọ | `/thanh-toan/thanh-cong` | `/thanh-toan/thanh-cong` | 1366 / 360 | Đạt |
| Chủ trọ | `/thanh-toan/da-huy` | `/thanh-toan/da-huy` | 1366 / 360 | Đạt |
| Chủ trọ | `/chu-tro/onboarding` | `/chu-tro/onboarding` | 1366 / 360 | Đạt |
| Chủ trọ | `/chu-tro` | `/chu-tro` | 1366 / 360 | Đạt |
| Chủ trọ | `/chu-tro/tong-quan` | `/chu-tro/tong-quan` | 1366 / 360 | Đạt |
| Chủ trọ | `/chu-tro/toa-nha` | `/chu-tro/toa-nha` | 1366 / 360 | Đạt |
| Chủ trọ | `/chu-tro/toa-nha/tao-moi` | `/chu-tro/toa-nha/tao-moi` | 1366 / 360 | Đạt |
| Chủ trọ | `/chu-tro/toa-nha/:id` | `/chu-tro/toa-nha/c0000000-0000-0000-0000-000000000001` | 1366 / 360 | Đạt |
| Chủ trọ | `/chu-tro/phong/tao-moi` | `/chu-tro/phong/tao-moi` | 1366 / 360 | Đạt |
| Chủ trọ | `/chu-tro/phong/tao-moi/:buildingId` | `/chu-tro/phong/tao-moi/c0000000-0000-0000-0000-000000000001` | 1366 / 360 | Đạt |
| Chủ trọ | `/chu-tro/phong/:id` | `/chu-tro/phong/c0000000-0000-0000-0000-000000000001` | 1366 / 360 | Đạt |
| Chủ trọ | `/chu-tro/phong/chinh-sua/:id` | `/chu-tro/phong/chinh-sua/c0000000-0000-0000-0000-000000000001` | 1366 / 360 | Đạt |
| Chủ trọ | `/chu-tro/tin-nhan` | `/chu-tro/tin-nhan` | 1366 / 360 | Đạt |
| Chủ trọ | `/chu-tro/tin-nhan/:conversationId` | `/chu-tro/tin-nhan/c0000000-0000-0000-0000-000000000001` | 1366 / 360 | Đạt |
| Chủ trọ | `/chu-tro/lich-hen` | `/chu-tro/lich-hen` | 1366 / 360 | Đạt |
| Chủ trọ | `/chu-tro/thong-bao` | `/chu-tro/thong-bao` | 1366 / 360 | Đạt |
| Chủ trọ | `/chu-tro/nang-cap-tin/:roomId` | `/chu-tro/nang-cap-tin/c0000000-0000-0000-0000-000000000001` | 1366 / 360 | Đạt |
| Chủ trọ | `/chu-tro/day-tin` | `/chu-tro/day-tin` | 1366 / 360 | Đạt |
| Chủ trọ | `/chu-tro/day-tin/:roomId` | `/chu-tro/day-tin/c0000000-0000-0000-0000-000000000001` | 1366 / 360 | Đạt |
| Chủ trọ | `/chu-tro/quan-ly-goi` | `/chu-tro/quan-ly-goi` | 1366 / 360 | Đạt |
| Chủ trọ | `/chu-tro/vi-xu` | `/chu-tro/vi-xu` | 1366 / 360 | Đạt |
| Chủ trọ | `/chu-tro/tro-xinh-xu` | `/chu-tro/tro-xinh-xu` | 1366 / 360 | Đạt |
| Chủ trọ | `/vi-xu` | `/vi-xu` | 1366 / 360 | Đạt |
| Chủ trọ | `/chu-tro/quan-ly-goi-archive` | `/chu-tro/quan-ly-goi-archive` | 1366 / 360 | Đạt |
| Chủ trọ | `/chu-tro/toi` | `/chu-tro/toi` | 1366 / 360 | Đạt |
| Chủ trọ | `/chu-tro/chot-so` | `/chu-tro/chot-so` | 1366 / 360 | Đạt |
| Chủ trọ | `/chu-tro/hoa-don` | `/chu-tro/hoa-don` | 1366 / 360 | Đạt |
| Chủ trọ | `/chu-tro/hop-dong` | `/chu-tro/hop-dong` | 1366 / 360 | Đạt |
| Chủ trọ | `/chu-tro/hop-dong/phong/:roomId` | `/chu-tro/hop-dong/phong/c0000000-0000-0000-0000-000000000001` | 1366 / 360 | Đạt |
| Chủ trọ | `/chu-tro/hop-dong/chi-tiet/:contractId` | `/chu-tro/hop-dong/chi-tiet/c0000000-0000-0000-0000-000000000001` | 1366 / 360 | Đạt |
| Chủ trọ | `/chu-tro/khach-thue-hop-dong` | `/chu-tro/khach-thue-hop-dong` | 1366 / 360 | Đạt |
| Chủ trọ | `/chu-tro/khach-thue-hop-dong/phong/:roomId` | `/chu-tro/khach-thue-hop-dong/phong/c0000000-0000-0000-0000-000000000001` | 1366 / 360 | Đạt |
| Chủ trọ | `/chu-tro/khach-thue-hop-dong/chi-tiet/:contractId` | `/chu-tro/khach-thue-hop-dong/chi-tiet/c0000000-0000-0000-0000-000000000001` | 1366 / 360 | Đạt |
| Chủ trọ | `/chu-tro/so-khach` | `/chu-tro/so-khach` | 1366 / 360 | Đạt |
| Chủ trọ | `/chu-tro/so-khach/phong/:roomId` | `/chu-tro/so-khach/phong/c0000000-0000-0000-0000-000000000001` | 1366 / 360 | Đạt |
| Chủ trọ | `/chu-tro/so-khach/chi-tiet/:contractId` | `/chu-tro/so-khach/chi-tiet/c0000000-0000-0000-0000-000000000001` | 1366 / 360 | Đạt |
| Chủ trọ | `/chu-tro/hoa-don/:id` | `/chu-tro/hoa-don/c0000000-0000-0000-0000-000000000001` | 1366 / 360 | Đạt |
| Chủ trọ | `/chu-tro/dich-vu` | `/chu-tro/toa-nha?tab=services` | 1366 / 360 | Đạt |
| Chủ trọ | `/chu-tro/goi-dich-vu` | `/chu-tro/goi-dich-vu` | 1366 / 360 | Đạt |
| Chủ trọ | `/chu-tro/thanh-toan-goi` | `/chu-tro/thanh-toan-goi` | 1366 / 360 | Đạt |
| Chủ trọ | `/chu-tro/quan-ly-goi-k23` | `/chu-tro/quan-ly-goi-k23` | 1366 / 360 | Đạt |
| Chủ trọ | `/chu-tro/demo-thang-tro` | `/chu-tro/demo-thang-tro` | 1366 / 360 | Đạt |
| Chủ trọ | `/chu-tro/demo-k23` | `/chu-tro/demo-k23` | 1366 / 360 | Đạt |
| Admin | `/admin` | `/admin` | 1366 / 360 | Đạt |
| Admin | `/admin/bao-cao` | `/admin/bao-cao` | 1366 / 360 | Đạt |
| Admin | `/admin/reports` | `/admin/reports` | 1366 / 360 | Đạt |
| Admin | `/admin/kiem-duyet` | `/admin/kiem-duyet` | 1366 / 360 | Đạt |
| Admin | `/admin/kiem-duyet/*` | `/admin/kiem-duyet/rooms` | 1366 / 360 | Đạt |
| Admin | `/admin/don-chu-tro` | `/admin/don-chu-tro` | 1366 / 360 | Đạt |
| Admin | `/admin/owner-applications` | `/admin/owner-applications` | 1366 / 360 | Đạt |
| Admin | `/quan-tri/duyet-chu-tro` | `/quan-tri/duyet-chu-tro` | 1366 / 360 | Đạt |
| Admin | `/admin/nguoi-dung` | `/admin/nguoi-dung` | 1366 / 360 | Đạt |
| Admin | `/admin/lich-hen` | `/admin/lich-hen` | 1366 / 360 | Đạt |
| Admin | `/admin/nhat-ky` | `/admin/nhat-ky` | 1366 / 360 | Đạt |
| Admin | `/admin/he-thong` | `/admin/he-thong` | 1366 / 360 | Đạt |
| Admin | `/admin/thong-ke` | `/admin/thong-ke` | 1366 / 360 | Đạt |
| Admin | `/admin/tai-chinh` | `/admin/tai-chinh` | 1366 / 360 | Đạt |
