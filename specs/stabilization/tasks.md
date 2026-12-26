# Danh sách triển khai và theo dõi

Đánh dấu hoàn thành khi có thay đổi, test hồi quy và bằng chứng trên môi trường phù hợp. Xem [kết quả thực hiện và giới hạn](results.md). Ô trống bao gồm việc đã làm một phần hoặc còn thiếu kiểm chứng. Xem [kế hoạch kỹ thuật](plan.md) và [mã ca nghiệm thu](spec.md).

## 0 • Chuẩn bị

- [x] T01 · Kỹ sư triển khai đối chiếu commit, phiên bản Node, lockfile, cấu hình Vercel và lịch sử migration. Lưu mốc build, lint, audit, test.
- [ ] T02 · Kỹ sư dữ liệu dựng môi trường thử riêng. Xác minh không có đường ghi sang dữ liệu thật. Chuẩn bị tài khoản và bộ dữ liệu A01–A11.
- [ ] T03 · QA đưa các ca từng lỗi vào bộ test chạy lại được. Lưu trace khi lỗi, loại bí mật và dữ liệu cá nhân. Ưu tiên A01, A03, A04 và A08.

## 1–3 • Sửa theo nhóm và kiểm tra kiểu

Số lỗi lấy từ lần audit 279f8c2. Thư mục gốc là src. Mỗi dòng nên là một thay đổi có thể kiểm tra riêng.

| Việc | Tệp | Lỗi TS | Cách đóng việc |
|---|---|---:|---|
| T04 | pages/RoomDetailPage.tsx | 2 | Sửa thứ tự hook, tên phòng và props thẻ tương tự. A01 |
| T05 | pages/OwnerContractsPage.tsx | 12 | Sửa ID và trường phòng, kiểm tra 9 URL. A08 |
| T06 | components/profile/EditProfileForm.tsx | 1 | Dùng auth đúng nguồn, thử tài khoản thiếu UID. A03 |
| T07 | lib/supabaseAuthSync.ts | 4 | Sửa nhận diện demo, đồng bộ trạng thái needs_info. A02, A03, A07 |
| T08 | pages/OwnerApplicationStatusPage.tsx | 1 | Hiện yêu cầu bổ sung, gửi lại và nhận kết quả. A07 |
| T09 | pages/BookingPage.tsx | 1 | Sửa trường tên phòng, chỉ xác nhận sau khi lưu. A04 |
| T10 | pages/OwnerBookingsPage.tsx | 2 | Sửa cách gọi useThrottleAction, thử nhấp đúp. A04 |
| T11 | store/useAppStore.ts | 3 | Đồng bộ kiểu Promise cho ba loại lưu và xử lý lỗi API. A03 |
| T12 | hooks/useRealtimeNotifications.ts | 1 | Ánh xạ mức ưu tiên hợp lệ và quản lý đăng ký. A05 |
| T13 | pages/ChatPage.tsx | 2 | Chuẩn hóa thông tin hai người tham gia khi trường hồ sơ rỗng. A05 |
| T14 | pages/OwnerDashboardPage.tsx | 6 | Chuẩn hóa trạng thái phòng và lịch, đối chiếu số đếm. A04, A07 |
| T15 | pages/OwnerInvoiceListPage.tsx | 1 | Xác minh trường notes và dữ liệu xuất hóa đơn. A08 |
| T16 | pages/PricingPage.tsx | 2 | Đối chiếu days và popular. Gói Đẩy Lẻ phải hiện 1 ngày. A09 |
| T17 | pages/PaymentCancelPage.tsx | 1 | Dùng biến thể trạng thái hợp lệ, hủy đơn không cộng tiền. A09 |
| T18 | pages/AdminDashboardPage.tsx | 1 | Khớp kiểu cấu hình hộp thoại, thử xác nhận và hủy. A10 |
| T19 | pages/AdminModerationPage.tsx | 1 | Khớp cấu hình hộp thoại và kiểm tra quyết định duyệt. A10 |

- [ ] T20 · Sau T03 sửa App.tsx và LoginPage.tsx. Thử returnUrl có query, F5 và tài khoản thiếu quyền. A02.
- [ ] T21 · Cùng T09–T10 kiểm tra RPC và ghi dự phòng. Thử hai tài khoản đặt cùng giờ, lỗi 409, mất phản hồi và thử lại. A04.
- [ ] T22 · Cùng T11–T15 lập hồ sơ từng lỗi 400/404 trong plan.md. Đối chiếu dữ liệu máy chủ với giao diện bằng tài khoản thử. A03, A06–A08.
- [ ] T23 · Sau T02 kiểm tra quyền trên profiles, phòng, tin, chat, lịch, hợp đồng, hóa đơn và ví. Thử với hai chủ sở hữu khác nhau. Xác minh tài khoản demo có nhãn và nhật ký.
- [ ] T24 · Sau T16–T17 kiểm tra PayOS, MoMo và chuyển khoản theo phương thức đang bật. Đối soát thanh toán, Xu, mua gói, đẩy tin và lịch sử. A09.

## 4 • Năm bài test chưa đạt và CI

- [x] T25 · test-role-system thay tham chiếu LoginGateModal đã mất bằng hành vi đăng nhập và kiểm tra quyền hiện tại. A02, A10.
- [x] T26 · test-xss-zerotrust bỏ phụ thuộc đường dẫn sanitizer.ts cũ, kiểm tra nội dung do người dùng nhập được hiển thị an toàn tại thành phần thật. Không kết luận có lỗi bảo mật chỉ từ ENOENT.
- [ ] T27 · test-mobile-responsive-flow kiểm tra nhập, cuộn, gửi và đóng bàn phím tại 360 px. Xác minh viewportHeight được dùng đúng. Thay điều kiện tìm chuỗi 100dvh. A05, A11.
- [ ] T28 · test-v8-cleanup đổi bộ lọc bản đồ nhiều lần, đo số khóa và tham chiếu còn giữ. Chỉ sửa callback ref khi có bằng chứng tích lũy. A01.
- [x] T29 · test-wallet-topup-3step loại URL cố định. Dùng handler thật với phản hồi mạng cô lập để thử lỗi. Tách kiểm thử sandbox ra riêng. A09.
- [ ] T30 · scripts/run-all-tests.mjs trả mã lỗi khi bất kỳ suite nào lỗi. Phân loại cả 37 script mjs, kể cả 10 script chưa chạy trước đây. Chuyển test cũ ghi users sang luồng profiles phù hợp trong môi trường riêng.
- [ ] T31 · package.json, tsconfig và .github/workflows/deploy.yml kiểm tra type, hook, build và test như plan.md. Khai báo esbuild trực tiếp nếu bốn script vẫn import. Phân biệt lỗi, bỏ qua và bị chặn.
- [ ] T32 · Kiểm tra lại 120 cảnh báo npm, ghi kết quả theo nhóm phụ thuộc. Rà Knip với 6 tệp, 144 export, 47 kiểu có thể không dùng. Không xóa mã chỉ theo số đếm.

## 5 • Quyết định phát hành

- [ ] T33 · QA chạy lại npm ci, npm run lint, npm test, npm run build, bộ hồi quy, kiểm tra API, Edge Functions, worker và E2E. Yêu cầu 0 lỗi TypeScript và 0 suite bắt buộc thất bại. So sánh với mốc audit.
- [ ] T34 · Chạy lại 128 mẫu URL và trang 404, kiểm tra A01–A11 trên bản thử, lưu kết quả từng vai trò, luồng hỏng và luồng còn bị chặn.
- [ ] T35 · Chốt kết quả đo tải và diễn tập hoàn tác. Ghi nhận bản ổn định, người chịu trách nhiệm, rủi ro còn lại và quyết định phát hành riêng. Không tự động phát hành theo kế hoạch này.
