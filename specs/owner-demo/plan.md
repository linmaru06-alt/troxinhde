# Dữ liệu mẫu trong màn hình chủ trọ hiện có

Giữ nguyên router, DashboardSidebar và các trang nghiệp vụ. useOwnerData cung cấp danh sách tòa và phòng theo phiên demo. ownerApi chuyển đổi dữ liệu theo kiểu của API hiện có và chuyển tiếp tới API thật cho người dùng thường. Lưu trạng thái mô phỏng trong sessionStorage theo tab tối đa 24 giờ. Không thay đổi DB hay RLS.

Hợp đồng có một người đại diện. Danh sách phòng mở rộng từng thành viên để xem hồ sơ, không cộng thêm hợp đồng hay tiền cọc. Sổ nợ và tổng quan đọc cùng hóa đơn theo kỳ. Tài khoản demo không tạo thanh toán thật.
