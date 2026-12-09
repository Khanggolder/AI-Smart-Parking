# Kiểm thử UI/UX AI Smart Parking

Ngày 09/12/2026; nhánh `feature/frontend-ui-ux-redesign`. Kiểm thử bằng Chrome headless với Compose project `ui-redesign-e2e`, PostgreSQL và volume ảnh riêng, model thật `mobilenetv3-small-w2-488ed38efe01`. Ảnh minh chứng được giữ trên máy tại `docs/reviews/ui-ux-redesign/evidence-local/` (không đưa vào Git/PR). Dữ liệu demo chính không được sử dụng.

| ID | Bước thực hiện | Mong đợi | Thực tế | Kết quả | Ảnh local |
|---|---|---|---|---|---|
| UI-01 | Đăng nhập Admin/Operator; mở 8 màn hình ở 1920, 1366, 768, 390 px | Bố cục rõ, không tràn ngang trang | Điều hướng, bảng cuộn trong khung, trạng thái rỗng và responsive hoạt động | PASS | `before/`, `after/`, `operator/` |
| UI-02 | Admin tạo rồi sửa bãi xe | Danh sách phản ánh tên mới | Tạo và sửa thành công trong DB test | PASS | `e2e/01`–`02` |
| UI-03 | Admin tạo rồi sửa camera | Camera gắn bãi, tên mới hiển thị | Tạo và sửa thành công | PASS | `e2e/03`–`04` |
| UI-04 | Mở MP4 H.264, chụp frame 1100×720, dùng làm ảnh tham chiếu camera | Ảnh lưu, Polygon Editor tải đúng ảnh | Frame được upload và hiển thị trong editor | PASS | `e2e/05`–`06` |
| UI-05 | Vẽ bốn đỉnh, hoàn thành và lưu P01 | Polygon lưu trong PostgreSQL | Lưu thành công | PASS | `e2e/07`–`08` |
| UI-06 | Kéo một đỉnh, lưu; đổi cửa sổ 1366→768 px; tải lại | Tọa độ chuẩn hóa và overlay không trôi | Đỉnh x đổi 0,0296→0,0644; tỷ lệ bounding box sai khác dưới 0,000001 sau resize/reload; DB giữ nguyên tọa độ | PASS | `e2e/09`–`12` |
| UI-07 | Upload frame JPEG lên Dashboard, đợi AI thật | Job hoàn tất, overlay/thống kê hiển thị | Model trả P01 `occupied`, confidence 100, tổng 1, FULL; overlay hiện | PASS | `e2e/13` |
| UI-08 | Upload cùng ảnh với thời điểm chụp cũ hơn 1 giờ | Hiển thị STALE | Backend `is_stale=true`, Dashboard hiện STALE | PASS | `e2e/14` |
| UI-09 | Phân tích frame MP4 thủ công | Snapshot thật và overlay | Job hoàn tất; overlay và thống kê 1 ô hiển thị | PASS | `e2e/15` |
| UI-10 | Phát MP4, phân tích chu kỳ 5 giây, tối đa hai frame | Hai snapshot, không lặp frame cũ | Trạng thái `Đã phân tích 2/2 frame` | PASS | `e2e/16` |
| UI-11 | Mở lịch sử, xác minh dự đoán, rồi sửa nhãn thành `unknown` | Giữ nhãn AI gốc; nhãn hiệu lực và tổng hợp cập nhật | Hai revision review lưu; nhãn AI vẫn `occupied`, trạng thái hiệu lực UNDETERMINED | PASS | `e2e/17`–`20` |
| UI-12 | Lọc lịch sử theo `unknown`, mở báo cáo, tải CSV | Một snapshot phù hợp; CSV có P01 | Một bản ghi; CSV 408 byte có P01 | PASS | `e2e/21`–`22`, `e2e/downloads/` |
| UI-13 | Đăng nhập Operator; xem bãi/camera; mở editor trực tiếp; gọi GET, POST bãi và PATCH ô qua API | Chỉ đọc cấu hình, không sửa | Không có nút tạo; editor báo không có quyền; GET 200, POST/PATCH 403 | PASS | `e2e/23`–`25` |
| UI-14 | Ngừng kích hoạt polygon qua UI; đọc snapshot lịch sử | Ô ngừng hoạt động, lịch sử giữ nguyên | `is_active=false`; prediction cũ vẫn còn | PASS | `e2e/26` |
| UI-15 | Ngắt mạng ở tab lịch sử, áp dụng bộ lọc, nối lại và thử lại | Báo lỗi rồi phục hồi | Hiện lỗi kết nối; bảng tải lại sau phục hồi | PASS | `e2e/27`–`28` |
| UI-16 | Chạy chu kỳ 3 frame, nhấn Dừng sau frame 1 | Không gửi frame tiếp | Số snapshot 6→7 rồi giữ nguyên sau 6 giây | PASS | `e2e/29` |
| UI-17 | Chạy chu kỳ 3 frame, đóng tab sau frame 1 | Không gửi frame tiếp | Số snapshot 7→8 rồi giữ nguyên sau 7 giây | PASS | Không có ảnh sau đóng tab |
| UI-18 | Chạy chu kỳ 3 frame, tạm dừng phát MP4 sau frame 1 | Luồng phân tích dừng | Giao diện báo dừng vì video tạm dừng | PASS | `e2e/30` |

`UNDETERMINED` trong UI-11 là kết quả **sửa nhãn của người dùng trong DB test**, không phải dự đoán `unknown` tự nhiên của AI. Mẫu MP4 và polygon đã thử cho kết quả AI `occupied`; chưa có bằng chứng model tự phát sinh `unknown` với mẫu này. Kiểm thử UI-01 dùng DB rỗng trước các luồng ghi; UI-02 đến UI-18 dùng DB test có dữ liệu.

Sau kiểm thử: `npm run lint`, `npm test` (13/13), `npm run build` đều đạt. Đã xóa bốn container, một network, hai volume, ba image test, Chrome profile và `frontend/dist`; giữ ảnh/CSV minh chứng local. Ổ C tăng từ 204.378.554.368 lên 204.679.712.768 byte trống (chênh thực đo 301.158.400 byte); không còn tiến trình Chrome test, Docker Desktop hay listener ở 8081/9223. Hai volume demo chính và model release được giữ nguyên. Cách chạy dự án tiếp tục theo [README](../../../README.md) và [Docker guide](../../DOCKER_GUIDE.md).

## Hồi quy Dashboard cho PR #30

Ngày 09/12/2026. Dùng Compose project `dashboard-regression` với PostgreSQL test riêng và Chrome headless; dữ liệu A/B/C cùng hai snapshot là fixture test, không phải kết quả AI thật. Ảnh minh chứng lưu local trong `evidence-local/dashboard-regression-*.png`, không đưa vào PR.

| ID | Bước kiểm thử | Mong đợi | Thực tế | Kết quả |
|---|---|---|---|---|
| DB-01 | Tải Dashboard khi bãi đầu tiên A không có camera, B/C có camera và snapshot | A không chọn camera khác, không có snapshot/thống kê | Camera rỗng, thông báo bãi chưa có camera, không có snapshot/thống kê | PASS |
| DB-02 | Chọn B1 rồi B2 trong bãi B | B1 hiện snapshot occupied; B2 không kế thừa dữ liệu B1 | B1: 1 occupied, 0 empty; B2: không có snapshot/thống kê | PASS |
| DB-03 | Chuyển B → C → A, sau đó tải lại trang | Camera luôn thuộc bãi đang chọn; A không có dữ liệu B/C | C1: 1 empty, 0 occupied; A: không có snapshot/thống kê cả sau reload | PASS |
| DB-04 | Cho phản hồi snapshot B1 có `is_stale: null` qua Chrome CDP | Nhãn độ mới trung tính, không có class `status-fresh` | Hiện “Chưa rõ độ mới”, class chỉ là `status-pill` | PASS |

Regression test tự động `frontend/tests/dashboardSelection.test.js` kiểm tra cùng các trường hợp chọn camera và ba giá trị STALE. Sau bản sửa: `npm run lint` đạt, `npm test` 16/16 đạt, `npm run build` đạt. Đã dọn ba container, một network, hai volume, hai image, tám tiến trình Chrome test, profile, script tạm và build local; dung lượng trống tăng từ 204.533.440.512 lên 204.630.212.608 byte (96.772.096 byte). Hai volume demo chính và model release được giữ nguyên; không còn listener 8081/9223.
