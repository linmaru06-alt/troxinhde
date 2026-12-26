# Trọ Xinh • Kết quả sau sửa

**Đã kiểm tra cục bộ, chưa đủ bằng chứng để phát hành.** Mốc trước sửa là `279f8c2`. Bản kiểm tra dùng Node 24.22.3, Chromium, Vite preview tại 127.0.0.1:4173 và `index-CKRWU_lN.js`. Không đẩy mã, triển khai web hoặc chạy SQL trên Supabase thật.

## Kết quả theo vai trò

| Vai trò | Mẫu mở được | Đã kiểm tra thêm |
|---|---:|---|
| Khách | 44/44 | Xem chi tiết phòng có dữ liệu thử ở 360 px, giữ đường dẫn có query và hash khi chuyển sang đăng nhập, URL lạ hiện 404 |
| Người thuê | 26/26 | Chặn truy cập admin, lưu phòng bị từ chối rồi thử lại, đặt trùng giờ, đặt thành công và xem xác nhận từ chủ trọ trong phiên mới |
| Chủ trọ | 45/45 | Mở cả 9 URL hợp đồng, khách thuê và sổ khách, xác nhận lịch, kiểm tra số tiền và mã TEST-001 trong file Excel |
| Admin | 14/14 | Tìm người dùng, chuyển tab duyệt và báo cáo, đăng xuất rồi thử vào lại trang quản trị |

[Chi tiết từng URL](routes.md). Có 128 mẫu và một URL lạ, mỗi mẫu dùng một vai trò tại hai chiều rộng. Kiểm tra mở trang chặn WebSocket và mô phỏng lỗi mạng ngoài. Có thể gặp trang rỗng dữ liệu, chuyển hướng hoặc thông báo thiếu quyền. Các bài thao tác riêng dùng phản hồi HTTP mô phỏng có trạng thái. PostgreSQL chạy riêng bằng PGlite, chưa kết nối trực tiếp với trình duyệt.

## Đối chiếu tiêu chí

| Mã | Đã kiểm chứng | Còn thiếu trước khi nghiệm thu đầy đủ |
|---|---|---|
| A01 | Sửa thứ tự hook, chi tiết có dữ liệu mẫu, mở bản đồ và tìm kiếm | Ba liên kết Vercel cũ, giữ bộ lọc sau khi quay lại và phòng đã gỡ trên dữ liệu thật |
| A02 | Phiên demo sau tải lại, điều hướng theo quyền, đăng xuất, thử nhà cung cấp khi mất mạng | Firebase thật, OTP sai hoặc hết hạn, phục hồi mật khẩu và đăng nhập ngoài |
| A03 | Kiểm tra định danh, lỗi ghi yêu thích 403 rồi thành công, SQL cách ly dữ liệu đã lưu | Lưu ảnh, hồ sơ và ba loại yêu thích qua hai phiên Firebase |
| A04 | HTTP 409 không báo thành công, đặt và xác nhận qua hai vai trò. SQL thử đặt trùng, đổi giờ, xung đột khi đồng ý, hủy, thử lại, hoàn thành, nhật ký và thông báo | Hai kết nối đồng thời thực, mất phản hồi sau ghi và đồng bộ thiết bị. Đổi giờ chỉ trong cùng ngày. Đề xuất cũ dạng văn bản tự do cần đặt lại nếu không khớp khung giờ |
| A05 | Mở hai trang thông báo, kiểm tra logic hội thoại, chuẩn hóa dữ liệu và giảm đăng ký lặp | Gửi ảnh, kết nối lại, chưa đọc trên hai thiết bị và bàn phím thật |
| A06 | Form trống ở ghép và đồ cũ bị chặn, kiểm tra logic trạng thái, báo cáo, ẩn và chặn | Vòng đời tin qua nhiều phiên, lưu và hiển thị công khai |
| A07 | Đơn chủ trọ trống bị khóa, mở tạo phòng, sửa xử lý needs_info | Bổ sung hồ sơ, duyệt, đổi quyền và đăng phòng qua tài khoản thật |
| A08 | 9 URL không sập, kiểm tra tính tiền và file Excel, tách truy vấn hóa đơn | Lập, ký, thu tiền và chống trùng trên schema thật. Chưa xác nhận bảng k23_staff_assignments. Không tạo bảng nhân viên trong gói SQL |
| A09 | Kiểm thử handler với mạng giả. Khi chặn dịch vụ, PayOS, MoMo và chuyển khoản đều báo không tạo được đơn | Giao dịch thành công, hoàn tiền, webhook lặp, mua gói, đẩy tin và đối soát số dư |
| A10 | Admin mở kiểm duyệt, lọc, xem nhật ký, đăng xuất, kiểm tra quyền và logic báo cáo | Duyệt thật, khóa và mở lại tài khoản, kiểm chứng nhật ký và tài chính phía máy chủ |
| A11 | 129 lượt không phát hiện sập hoặc tràn ngang, kiểm tra file PWA | Safari, thiết bị thực, mạng chậm, nâng phiên bản PWA và kiểm tra bộ nhớ ngoại tuyến |

## Kỹ thuật và tiến độ

- T01–T03 đã lập mốc, cô lập dịch vụ và bổ sung hồi quy. Chưa có staging hay trace cho mọi ca.
- T04–T19 đã sửa 41 lỗi kiểu tại 16 tệp, còn 0. Các tiêu chí nghiệp vụ tương ứng vẫn phụ thuộc bảng trên.
- T20–T24 đã sửa điều hướng, bỏ ghi dự phòng khi RPC lịch lỗi, kiểm tra quyền lịch và mục đã lưu trên dữ liệu thử. Chưa kiểm tra toàn bộ quyền bảng khác hoặc cổng tiền thật.
- T25–T31 đã cập nhật 5 bộ test cũ, bổ sung PostgreSQL và CI. Chưa đo bộ nhớ bản đồ, bàn phím thật, chưa có bước lint hook riêng. CI trên GitHub chưa chạy.
- T32 đã nâng Firebase 13, React Router 7, thay xlsx bằng write-excel-file và ghi đè glob trong Workbox. npm audit từ 120 xuống 0 ở lần kiểm tra này. Knip trả mã 1, báo 7 tệp, 142 export, 47 kiểu có thể thừa và 9 export trùng. Giữ lại để rà thủ công.
- T33–T34 đã chạy npm ci, lint, check:api, npm test, test:all, build và Playwright. 28/28 bộ cục bộ đạt, có cả kiểm tra mã nguồn và hành vi. 9 bộ mặc định đã nằm trong 28. Worker qua kiểm tra cú pháp, 9 Edge Functions qua phân tích esbuild, chưa chạy Deno. Kiểm tra riêng 5 tham chiếu HTML và 133 tham chiếu PWA đạt. Chín script phụ thuộc dịch vụ ngoài không tính đạt, gồm admin thật, email, đăng ký trực tiếp, MoMo, webhook, chat và lịch thật, OTP đăng ký, kết nối Supabase và xác thực hợp nhất.
- T35 chưa đo tải hoặc diễn tập khôi phục. Giữ bản cũ, sao lưu dữ liệu và cấu hình quyền trước khi thay đổi. Không khôi phục riêng web cũ khi quyền ghi trực tiếp đã bị thu hồi.

## Gói SQL

[TroXinh-Supabase.sql](TroXinh-Supabase.sql) gộp 054 và 055 trong một giao dịch. Chỉ chạy bản gộp một lần, không cần chạy thêm hai tệp lẻ. Dùng SQL Editor trên đúng dự án đã sao lưu, đồng bộ thời điểm với bản web mới. Bản cũ ghi trực tiếp lịch hẹn có thể lỗi sau khi thay quyền. File không xóa bản ghi, có thay hàm, chính sách, quyền và ràng buộc trạng thái. Cần các hàm định danh 032 và bảng nghiệp vụ gốc. Gói tự bổ sung chỉ mục 045 và thành phần nhật ký 047 cần thiết nếu thiếu. Kiểm tra đầu file chỉ bao phủ một số điều kiện, chưa biết cấu trúc Supabase thật.

Kết quả thành công là `7/7 ĐẠT`. Nếu báo lỗi, dừng và giữ nguyên thông báo lỗi để đối chiếu, không bỏ qua điều kiện kiểm tra. Đã xác nhận trường hợp thiếu cấu hình bị chặn, chạy gói hai lần và giữ dòng đã lưu trên PostgreSQL cục bộ. Tạo lại bằng `node scripts/bundle-stabilization-sql.mjs`, thử bằng `node scripts/test-stabilization-db.mjs`.
