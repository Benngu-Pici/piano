# Bật đồng bộ cho PianoEar

PianoEar lưu tiến độ trên thiết bị trước. Sau khi đăng nhập, app đồng bộ các phiên đã hoàn tất, câu trả lời trong phiên, trạng thái ôn tập và phút tập. Kho bài, nội dung ghi chú và lựa chọn thiết bị vẫn lưu riêng trên máy. Mỗi hồ sơ trình duyệt đã đồng bộ chỉ liên kết với một tài khoản để tránh trộn dữ liệu khi đổi người dùng.

1. Tạo project Supabase và mở **SQL Editor**. Chạy nội dung của migration `supabase/migrations/20261204000000_pianoear_progress.sql`. Migration giới hạn quyền đọc và ghi theo người dùng đã xác thực.
2. Trong **Authentication → URL Configuration**, đặt **Site URL** là `https://benngu-pici.github.io/piano/`. Thêm URL đó vào **Redirect URLs**. Nếu thử ở máy, thêm `http://localhost:5173/`. Bật phương thức email trong **Authentication**.
3. Trên GitHub, mở **Settings → Secrets and variables → Actions → Variables**. Tạo `VITE_SUPABASE_URL` bằng Project URL và `VITE_SUPABASE_ANON_KEY` bằng publishable key của project. Dùng key `anon` nếu project dùng bộ khóa cũ. Hai giá trị sẽ được đưa vào ứng dụng chạy trên trình duyệt.
4. Chạy lại workflow **Deploy GitHub Pages** để build với các biến vừa thêm. Thử **Cài đặt → Đồng bộ**. Mở liên kết trong email trên chính trình duyệt đã yêu cầu liên kết. Trên thiết bị thứ hai, lặp lại với cùng email.

Để xác minh, hoàn thành một phiên luyện trên thiết bị đầu tiên, bấm **Đồng bộ ngay**, sau đó đồng bộ thiết bị thứ hai và xem chuỗi ngày tập hoặc kết quả kiểm tra tuần. Mỗi lần đăng nhập ở thiết bị mới cần yêu cầu một liên kết riêng.

Hướng dẫn Supabase về [đăng nhập qua email](https://supabase.com/docs/reference/javascript/auth-signinwithotp), [khóa dùng trên trình duyệt](https://supabase.com/docs/guides/getting-started/api-keys) và [chính sách quyền truy cập theo dòng](https://supabase.com/docs/guides/database/postgres/row-level-security).
