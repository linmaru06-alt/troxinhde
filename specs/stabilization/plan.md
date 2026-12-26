# Kế hoạch sửa lỗi toàn dự án Trọ Xinh

[Phạm vi và 11 hành trình nghiệm thu](spec.md) · [Danh sách việc và phân bổ lỗi TypeScript](tasks.md)

**Đề xuất chia thành 6 đợt.** Ưu tiên khôi phục xem phòng, hợp đồng, hồ sơ và ngăn xác nhận sai. Bắt đầu chuẩn bị môi trường thử ngay từ đợt đầu để không phải chờ đến cuối mới kiểm tra liên vai trò.

## 1. Thứ tự và dự toán

| Đợt | Công việc | Ngày công dự kiến | Điều kiện chuyển bước |
|---|---|---:|---|
| 0 | Tái hiện lỗi, tách môi trường, ghi mốc kiểm thử | 1–2 | Có ca tái hiện và kiểm soát được đích ghi |
| 1 | Chi tiết phòng, 9 URL hợp đồng, hồ sơ và chuyển hướng | 2–3 | Không sập khi tải mới, lưu hồ sơ đúng, giữ đúng trang đích |
| 2 | Lịch hẹn, yêu thích, đồng bộ tin nhắn và thông báo | 3–5 | Không xác nhận sai, kiểm chứng được lỗi mạng và hai phiên |
| 3 | API, quyền dữ liệu, đăng tin, hóa đơn, ví và gói dịch vụ | 3–5 | Đối soát dữ liệu và tiền với máy chủ trên môi trường thử |
| 4 | Hoàn tất sửa kiểu, bộ test, CI và gói phụ thuộc | 2–4 | Không còn lỗi kiểu, CI phát hiện test hỏng, có kết luận rủi ro phụ thuộc |
| 5 | Kiểm thử hồi quy, diễn tập hoàn tác và phát hành | 2–3 | Đủ bằng chứng A01–A11, không còn lỗi chặn phát hành |

Tổng **13–22 ngày công** cho một kỹ sư toàn stack, giả định có sẵn tài khoản và dịch vụ thử. Đây là ước lượng ban đầu, chưa tính chờ nhà cung cấp, thay đổi schema lớn hoặc nâng phiên bản gây mất tương thích. Ước lượng lại sau đợt 0 và khi biết nguyên nhân các phản hồi API. Có thể chuẩn bị bộ test và rà soát thư viện ngay từ đầu. Mỗi đợt chia thành thay đổi nhỏ theo từng nguyên nhân, kèm test hồi quy.

## 2. Kiến trúc và quyết định kỹ thuật

### Đợt 0 • Cô lập dữ liệu và tạo mốc so sánh

- Ghi lại SHA của Vercel và repo, Node, lockfile, cấu hình biến môi trường theo tên và danh sách migration đã áp dụng. Đối chiếu với phiên bản đang chạy trước khi dùng số dòng trong báo cáo.
- Dựng Vercel Preview gắn Firebase thử, Supabase thử, email/SMS thử và cổng thanh toán sandbox. Xác minh URL đích thực tế vì ứng dụng có cấu hình mặc định. Chặn bài test có ghi nếu trỏ nhầm dự án thật.
- Chuẩn bị hai người thuê, hai chủ trọ, một admin, phiên khách, tòa nhà, phòng trống, phòng đã gỡ, tin chợ, lịch, hợp đồng, chỉ số và hóa đơn mẫu. Tách dữ liệu theo mã lần chạy. Chỉ dọn dữ liệu do lần chạy tạo.
- Lưu ca lỗi Playwright trước mỗi sửa. Thiếu dịch vụ nào thì tiếp tục kiểm tra phần độc lập và ghi rõ ca bị chặn. Demo dùng để kiểm tra giao diện, không thay thế tài khoản xác thực.

### Đợt 1 • Khôi phục các trang hỏng

- **Chi tiết phòng.** Kiểm tra nhánh trả về ở RoomDetailPage.tsx dòng 108 trước useEffect dòng 240. Giữ cùng thứ tự hook ở mọi lần render. Chặn truy vấn khi thiếu ID, tách đang tải, không tìm thấy và lỗi truy vấn. Hủy kết quả cũ khi đổi phòng. Test với cache rỗng, đã có dữ liệu và mạng chậm.
- **Hợp đồng.** Thống nhất ID phòng từ URL và lựa chọn trong hộp thoại. Kiểm tra quyền thuộc tòa nhà, hành vi khi chưa chọn phòng và khi đổi phòng. Sửa ba tham chiếu activeRoomId và ánh xạ trường Room ở biên API. Dùng một bộ test tham số hóa cho ba nhóm hợp đồng, khách thuê và sổ khách, mỗi nhóm có danh sách, phòng và chi tiết.
- **Hồ sơ.** Dùng Firebase hiện tại và hàm nhận diện demo chuẩn. Không tự coi tài khoản thiếu phiên là demo. Chỉ cập nhật profiles thuộc firebase_uid đã xác thực. Khi ghi thất bại giữ nội dung đang sửa, báo lỗi và cho thử lại. Đồng bộ lại hồ sơ, menu và ảnh sau khi ghi thành công.
- **Điều hướng.** Thay returnUrl cố định ở App.tsx bằng đường dẫn nội bộ gồm truy vấn và phần neo. Mã hóa và giải mã một lần. Loại đường dẫn ngoài ứng dụng, vòng lặp đăng nhập và trang sai quyền. Thử lại đường dẫn hợp đồng và đặt lịch.

### Đợt 2 • Bảo đảm dữ liệu ghi đúng

- **Đặt lịch.** BookingPage.tsx chỉ chuyển sang thành công khi máy chủ xác nhận lịch hợp lệ. Trong lúc gửi khóa nút và giữ biểu mẫu. Tách luồng danh sách và tạo lịch nếu kiểm tra thấy useThrottleAction bị bỏ qua sau nhánh trả về. Lấy stack riêng khi F5 trang đặt lịch.
- **Ghi đồng thời.** Ưu tiên book_viewing_slot_atomic. Không chuyển sang ghi trực tiếp khi gặp 409, lỗi quyền hoặc timeout. Khi chưa rõ kết quả, truy vấn lại theo mã yêu cầu trước khi thử lại. Kiểm tra ràng buộc chống đặt trùng trên dữ liệu hiện có. Xung đột hiển thị giờ đã kín. Gửi thông báo đúng một lần sau khi lịch đã ghi.
- **Chủ trọ xử lý lịch.** OwnerBookingsPage.tsx dòng 268 đang lấy execute và isThrottled từ hook trả về hàm. Thống nhất cách gọi với throttle.ts, quản lý trạng thái đang gửi theo lịch. Đồng bộ danh sách, chi tiết và dashboard sau đổi trạng thái.
- **Yêu thích.** Kiểm tra error từ các thao tác đọc, thêm và bỏ lưu trong api/rooms.ts. Kiểu trả về bất đồng bộ phải khớp ở store và nơi gọi. Xử lý nhấp liên tục theo từng mục. Chỉ thông báo thành công sau xác nhận, hoàn nguyên đúng mục nếu lỗi. Thử phòng, ở ghép và đồ cũ.
- **Realtime.** Dùng một nơi quản lý đăng ký thông báo theo tài khoản. Gắn callback trước subscribe, hủy khi đổi tài khoản hoặc unmount. Navbar và hai trang thông báo dùng chung dữ liệu. Khử trùng theo ID và lấy lại phần bị lỡ khi kết nối lại. TanStack Query giữ dữ liệu máy chủ, Zustand giữ trạng thái giao diện tạm thời.

### Đợt 3 • Dữ liệu Supabase, nghiệp vụ và thanh toán

| Phản hồi cần điều tra | Kiểm tra trước khi sửa | Bằng chứng hoàn thành |
|---|---|---|
| 400 saved_rooms, user_hidden_items | Trường chọn, khóa ngoại, ID profile, phép nối và bộ lọc | Lưu, bỏ lưu, ẩn và hiện lại đúng sau F5 |
| 400 marketplace_items | Đối chiếu cột trạng thái, chủ tin, quan hệ và migration | Tin hiển thị đúng trên chợ và trang phòng |
| 400 invoices | Kiểu dữ liệu, trường notes, kỳ thu, quyền theo tòa nhà | Có hóa đơn mẫu, lỗi tải khác với danh sách rỗng |
| 404 k23_staff_assignments | Xác minh tính năng được bật, đúng dự án, bảng hoặc view, migration và schema cache | Truy vấn đúng theo vai trò hoặc ẩn tính năng chưa triển khai có chủ đích |

Ghi mã lỗi PostgREST và thông báo đã lược dữ liệu cá nhân. Không suy đoán cần thêm bảng từ mã HTTP. Đối chiếu 53 migration với lịch sử thực tế. Chỉ tạo migration bổ sung khi có bằng chứng, chạy thử hai lần trên bản sao và kiểm tra số lượng bản ghi trước sau. Kiểm tra RLS đọc, tạo, sửa và xóa theo bốn vai trò, kể cả hai chủ trọ khác nhau. Không nới quyền để làm hết lỗi API.

Đối chiếu giá, số ngày và cờ phổ biến với monetizationCatalog.ts. Máy chủ xác định số tiền và mã đơn. Chỉ webhook hợp lệ mới được cộng Xu hoặc kích hoạt gói. Kiểm tra sự kiện trùng, đến muộn, sai số tiền, hủy và tải lại trang kết quả. Đối soát mã đơn, sổ giao dịch, số dư và ngày hết hạn. Không dùng tiền thật để kiểm thử.

### Đợt 4 • Ngăn lỗi tái diễn

Sửa lỗi TypeScript ngay trong nhóm liên quan. Đợt này đóng các mục còn lại theo tasks.md. Không hạ strict hoặc bỏ tệp để đạt kiểm tra. Bổ sung kiểm tra quy tắc hook. Tách kiểm tra API Vercel khỏi tsconfig chỉ bao gồm src, kiểm tra Edge Functions bằng môi trường Deno phù hợp.

CI chạy npm ci, npm run lint, kiểm tra API, npm test, các bài hồi quy độc lập và npm run build. Chạy E2E có ghi chỉ trên bản thử đã xác minh. Bắt buộc kiểm tra thành công trước khi đưa bản mới lên Vercel chính thức. Thử cố ý làm một test thất bại trên nhánh thử để xác minh quy trình trả mã khác 0.

Rà lại npm audit đầy đủ và phần chạy thực tế. Mốc cũ có 120 mục, gồm 5 critical, 26 high, 87 moderate và 2 low. Truy nguồn cross-spawn, foreground-child, glob, vite và websocket-driver. Nâng theo nhóm tương thích, kiểm tra PWA, build và chức năng sau từng nhóm. Ghi rõ rủi ro còn lại và người xử lý. Không tự động nâng cưỡng bức. Đánh giá Knip riêng trước khi bỏ mã.

### Đợt 5 • Phát hành và hoàn tác

1. Chạy lại toàn bộ URL ở cả hai chiều rộng, dùng ID hợp lệ và dữ liệu bị gỡ. Thử A01–A11 với hai phiên độc lập, Chromium và WebKit, thêm bàn phím điện thoại thật. Lưu trace, bằng chứng trước sau và danh sách ca bị chặn.
2. Chạy thử tải trên môi trường riêng theo lưu lượng dự kiến, đo thời gian tải, P95 API, tỷ lệ lỗi và trùng bản ghi. Không suy rộng từ 100 yêu cầu HTML local. Chốt ngưỡng với số liệu thực trước buổi thử.
3. Chưa phát hành toàn bộ nếu còn sập trang, sai quyền, sai tiền, mất dữ liệu, báo thành công sai hoặc thiếu xác nhận ở luồng trọng yếu. Lỗi phụ thuộc nghiêm trọng có ảnh hưởng phải được xử lý trước khi phát hành. Có thể tách bản sửa độc lập đã nghiệm thu nếu không kéo theo tính năng chưa kiểm chứng.
4. Lưu bản Vercel ổn định gần nhất, bản sao dữ liệu và quy trình khôi phục đã thử. Triển khai thay đổi dữ liệu tương thích ngược trước ứng dụng. Sau phát hành kiểm tra khách, đăng nhập, đọc danh sách và theo dõi lỗi JS, API, lịch trùng và sai lệch giao dịch trong 30 phút đầu và sau 24 giờ.
5. Nếu xuất hiện lỗi nghiêm trọng, dừng luồng ghi bị ảnh hưởng, quay lại bản ứng dụng ổn định, kiểm tra cache PWA và đối soát các đơn đang xử lý. Không ghi đè dữ liệu mới phát sinh. Sửa dữ liệu theo phương án đã diễn tập và chạy lại ca lỗi trước khi mở lại.
