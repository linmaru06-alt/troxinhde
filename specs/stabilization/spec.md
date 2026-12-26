# Trọ Xinh • Phạm vi sửa lỗi và tiêu chí nghiệm thu

**Đã triển khai một phần và kiểm tra cục bộ.** Xem [kết quả](results.md). Mốc đối chiếu là 279f8c2. Tệp JavaScript chính trên Vercel khác tên bản local. Trước khi so sánh lại phải ghi nhận commit, cấu hình và phiên bản dữ liệu của từng môi trường.

## Mục tiêu

Khách xem được phòng. Người thuê biết chắc yêu cầu nào đã được lưu. Chủ trọ quản lý được lịch, khách và hóa đơn. Admin kiểm duyệt đúng quyền. Không thay đổi bố cục trang chủ, giá dịch vụ hoặc quy tắc nghiệp vụ khi chưa xác minh.

## Bằng chứng và giới hạn

- Có 41 lỗi TypeScript tại 16 tệp. Build Vite vẫn thành công. Chín script mặc định đạt, trong 27 script chạy riêng có 22 đạt và 5 chưa đạt. Hai nhóm trùng nhau.
- Đã mở 128 mẫu URL ở hai chiều rộng và một URL lạ. Chín mẫu dùng chung trang hợp đồng bị sập, hai trang thông báo có ngoại lệ. Mỗi mẫu chỉ được thử với một vai trò. Đường dẫn động có thể dùng ID mẫu. Không quy đổi thành tỷ lệ nghiệp vụ đạt.
- Khách gặp React #310 trên ba liên kết phòng Vercel. Người thuê có lần mở được và có lần lỗi. Đặt lịch trực tiếp từng sập, cần lấy stack riêng. Lưu hồ sơ và hợp đồng có lỗi biến chưa khai báo.
- Lỗi đặt lịch báo thành công sớm và yêu thích hiện sai được quan sát khi cố ý chặn ghi. Chưa kết luận dữ liệu thật bị mất. HTTP 400/404 cần kiểm tra nội dung phản hồi. Đăng nhập bên thứ ba thất bại khi mất mạng và demo không tạo được mã nạp chưa chứng minh dịch vụ thật bị lỗi.

## Ma trận nghiệm thu trên bản thử có dữ liệu riêng

| Mã | Vai trò và hành trình | Điều kiện đạt |
|---|---|---|
| A01 | Khách tìm phòng, lọc quận và giá, mở bản đồ, xem chi tiết, F5, quay lại | Ba URL từng lỗi và các bí danh đều hiển thị đúng. Giữ bộ lọc. Phòng đã gỡ có thông báo riêng. |
| A02 | Khách mở trang con cần đăng nhập rồi đăng ký, xác thực, đăng nhập và đăng xuất | Email, SMS và nhà cung cấp được bật chạy với tài khoản thử. OTP sai, hết hạn, hủy OAuth và quên mật khẩu có phản hồi. Trở về đúng trang nếu đủ quyền. F5 giữ phiên hợp lệ. |
| A03 | Người thuê đổi tên, ảnh và trường học, lưu và bỏ lưu phòng, ở ghép, đồ cũ | Dữ liệu khớp ở phiên thứ hai. Lỗi ghi không báo thành công. Đổi tài khoản không giữ dữ liệu người trước. |
| A04 | Người thuê đặt lịch, chủ trọ xác nhận, đề nghị đổi giờ, người thuê trả lời, hủy hoặc hoàn tất | Từng nhánh dùng lịch riêng. Hai khách cùng chọn giờ chỉ một lịch hợp lệ. Hai bên và cơ sở dữ liệu đồng nhất sau tải lại. |
| A05 | Người thuê nhắn cho chủ trọ, gửi ảnh, đọc tin, ngắt mạng rồi kết nối lại | Mỗi tin xuất hiện một lần. Bộ đếm chưa đọc và trạng thái đã đọc khớp. Tệp lỗi cho thử lại. Không nhận thông báo của tài khoản đã thoát. |
| A06 | Người thuê đăng ở ghép và thanh lý, sửa, ẩn, đánh dấu đã bán, báo cáo và chặn | Trạng thái công khai đúng quy tắc của từng loại tin. Bản bị ẩn hoặc chặn không xuất hiện sai đối tượng. Kiểm tra lại bằng phiên khách. |
| A07 | Đăng ký chủ trọ, admin yêu cầu bổ sung, duyệt hoặc từ chối. Chủ trọ tạo tòa nhà, lưu nháp, đăng và sửa phòng | Quyền chỉ đổi khi máy chủ xác nhận. Tin hiển thị theo chính sách duyệt hiện hành. Tải lại không mất nháp hoặc sinh trùng. |
| A08 | Chủ trọ mở sổ khách, chọn phòng, lập hợp đồng, ghi chỉ số, lập hóa đơn, ghi nhận thu và xuất file | Cả chín đường dẫn hoạt động. Phòng, khách, kỳ, điện nước, tiền ngày lẻ và số dư khớp bảng tính tay. Gửi lại không tạo hai hóa đơn. |
| A09 | Chủ trọ nạp Xu, mua gói, đẩy tin và xem lịch sử | Thử thành công, hủy, hết hạn, số tiền sai và thông báo thanh toán lặp trong sandbox. Chỉ ghi có hoặc kích hoạt đúng một lần sau xác nhận hợp lệ. Demo tách khỏi số dư thật. |
| A10 | Admin lọc người dùng, duyệt tin, xử lý báo cáo, khóa và mở lại tài khoản thử, xem nhật ký và tài chính | Có nhật ký đúng người và thời điểm. Trạng thái khớp phía người dùng. Khách, người thuê và chủ trọ không có quyền quản trị. |
| A11 | Cả bốn vai trò dùng web ở 360 và 1366 px, trình duyệt di động, mạng chậm, mất mạng và mở lại bản PWA | Không sập, không che nút gửi khi mở bàn phím, không giữ dữ liệu riêng sau đăng xuất. URL lạ hiển thị 404. Bản cũ cập nhật được. |

Mỗi ca lưu môi trường, mã bản dựng, dữ liệu thử, bước tái hiện, kết quả mong đợi và thực tế, bằng chứng đã che thông tin cá nhân. Đánh dấu đạt, lỗi, bị chặn hoặc chưa chạy. Ca liên vai trò phải có đối chứng bên nhận và bản ghi máy chủ.
