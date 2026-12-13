# Triển khai AI Smart Parking RC2

Bản Local và Docker dùng hệ thống tệp và AI service như trước. Khi chạy trên Vercel, FastAPI xử lý từng ảnh ngay trong request, dùng model RC2 trên CPU và lưu ảnh ở bucket riêng tư. Frontend lấy chi tiết snapshot sau khi xử lý xong. Mỗi frame tạo một bản ghi thật.

## 1. Chuẩn bị

Dùng bản checkout sạch, Python 3.12, Docker và Node.js 22.13 trở lên. Lấy gói RC2 từ nhóm AI qua kênh riêng. Đặt thư mục release ngoài repo. Chạy từ thư mục gốc trên Windows CMD, thay đường dẫn release nếu cần.

    python cloud/build.py "D:\DATT\v0.1.0-rc2"
    docker build -t parking-rc2:check -f cloud/out/verify/Dockerfile cloud/out
    docker run --rm --network none --cpus=1 --memory=2g parking-rc2:check

Script kiểm tra SHA-256 của model và dừng khi cloud/out đã có dữ liệu. Để dựng lại, chuyển bản cũ ra ngoài repo trước. Bài thử dùng dữ liệu tổng hợp, không xác minh độ chính xác AI hoặc tài khoản cloud. Chỉ dùng model từ nguồn tin cậy. Không đưa model, dữ liệu thật, URL có mật khẩu hoặc khóa vào Git.

## 2. Supabase

Dùng một project riêng cho ứng dụng. Với database mới, chạy migration Alembic của backend theo hướng dẫn dự án qua session pooler, rồi tạo tài khoản admin theo quy trình của nhóm. Không dùng tài khoản demo mặc định. Trên Supabase SQL Editor, kiểm tra chủ sở hữu bảng và quyền của role backend trước khi chạy cloud/restrict.sql. Script dành cho backend kết nối trực tiếp với quyền chủ sở hữu như bản demo, thu hồi quyền Data API của anon và authenticated trên chín bảng. Không chạy trên dự án có client cần đọc trực tiếp các bảng. Kiểm tra lại sau mỗi migration.

Tạo bucket private parking-images cho JPEG và PNG. Backend tự thêm tiền tố reference-images/ và snapshots/. Nếu chuyển từ local cần chuyển cả ảnh theo đúng đường dẫn trong DB. Tránh dùng chung DB giữa hai môi trường có kho ảnh khác nhau.

## 3. Backend Vercel

Tạo project FastAPI từ cloud/out/deploy bằng npx vercel@latest link. Cấu hình các biến Production trên dashboard trước khi deploy.

| Biến | Cấu hình |
| --- | --- |
| DATABASE_URL | Secret. URI PostgreSQL transaction pooler cổng 6543, mật khẩu mã hóa URL, sslmode=require |
| JWT_SECRET_KEY | Secret ngẫu nhiên ít nhất 32 byte |
| SUPABASE_SECRET_KEY | Secret của project, chỉ cấp cho backend |
| SUPABASE_URL | URL project HTTPS |
| SUPABASE_BUCKET | parking-images |
| CORS_ORIGINS | Origin HTTPS của frontend, không thêm dấu / cuối |
| VERCEL_SUPPORT_LARGE_FUNCTIONS | 1 như cấu hình demo |

Dùng npx vercel@latest --prod trong cloud/out/deploy sau khi kiểm tra đúng team và project. Kiểm tra /api/v1/health rồi đăng nhập để kiểm tra DB. Không cấp khóa Production cho branch preview.

## 4. Frontend Vercel

Từ thư mục gốc, chạy các lệnh sau trên CMD.

    copy cloud\vercel.frontend.json frontend\vercel.json
    cd frontend
    notepad vercel.json

Thay YOUR-BACKEND.vercel.app bằng domain backend đúng của nhóm. Kiểm tra đích trước khi gửi thông tin đăng nhập. Cấu hình project Vite riêng với VITE_API_BASE_URL=/api/v1 trên Vercel. Với bản local, giữ cấu hình local hiện có.

    npm ci
    npm test
    npm run build
    npx vercel@latest link
    npx vercel@latest --prod

## 5. Nghiệm thu

Đăng nhập, mở ảnh cũ, tải ảnh mới và xác nhận Dashboard tự cập nhật. Chọn camera khớp kích thước và góc quay. Với video 28 giây, đặt chu kỳ 5 giây, tối đa 6 frame. Kiểm tra Lịch sử ở giây 0, 5, 10, 15, 20 và 25. Đối chiếu tổng số ô trên Báo cáo với CSV. Nếu mất kết nối, kiểm tra Lịch sử trước khi gửi lại để tránh trùng snapshot. Khi cần quay lại phiên bản cũ, chọn deployment trước đó của từng project trên Vercel. Việc này không khôi phục dữ liệu Supabase.
