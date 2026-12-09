# SRS hiệu chỉnh — AI Smart Parking

**Đề tài:** Xây dựng hệ thống giám sát tình trạng chỗ đỗ xe thông minh ứng dụng Computer Vision và AI.

Giảng viên hướng dẫn: Vũ Đình Long. Nhóm: Nguyễn Duy Khang, Nguyễn Hoài Nam, Nguyễn Hoàng Minh Khôi.

Bản truy vết Markdown dựa trên `SRS_so_bo_AI_Smart_Parking_hieu_chinh.docx` (20/11/2026), đối chiếu bộ SRS/SAD/ERD trong `SPGK`, WBS hiệu chỉnh và mã nguồn sau PR #30. Bảng AT bên dưới dùng số hiệu của SRS Word hiệu chỉnh 20/11; bộ `SPGK` dùng AT-01–15 với cách tách ca khác. Trạng thái nghiệm thu xem [báo cáo cuối kỳ](../reviews/final-acceptance.md).

## 1. Phạm vi và tác nhân

- **Admin** quản lý bãi, camera cố định, ảnh tham chiếu và polygon; có quyền giám sát, gửi snapshot và xác minh.
- **Operator** đọc cấu hình, giám sát, gửi snapshot/frame, tra cứu, xác minh và xuất CSV. Backend kiểm tra quyền cho mọi thao tác.
- Demo MVP kiểm chứng một camera cố định; dữ liệu hỗ trợ nhiều bãi và camera. Mỗi camera có tối đa 100 ô đang hoạt động. Ảnh chụp phải cùng góc nhìn và kích thước pixel với ảnh tham chiếu. AI suy luận theo vùng được cấu hình; nhãn dataset không đi vào request.
- Phần mở rộng hiện có là phân tích frame MP4 tại trình duyệt. RTSP, camera trực tiếp, PTZ, giám sát 24/7, quản lý xe vào/ra, vé, biển số, đặt chỗ, thu phí và barrier nằm ngoài phạm vi. Chưa có báo cáo tổng hợp CSV nhiều snapshot.

## 2. Yêu cầu chức năng

| ID | Ưu tiên | Điều kiện đáp ứng và giới hạn |
|---|---|---|
| FR-01 | MUST | Đăng nhập lấy JWT; phân quyền Admin/Operator tại API. |
| FR-02 | MUST | Admin tạo/sửa và tra cứu bãi/camera, upload/xem ảnh tham chiếu JPEG/PNG; chưa hỗ trợ xóa cứng bãi hoặc camera. |
| FR-03 | MUST | Admin tạo, sửa, ngừng kích hoạt polygon; tải lại đúng tọa độ. |
| FR-04 | MUST | Mỗi polygon có 3–50 đỉnh phân biệt, tọa độ chuẩn hóa, diện tích dương, không tự giao; mã ô duy nhất theo camera, tối đa 100 ô active, kiểm tra version. Backend chưa có quy tắc cấm chồng lấn giữa hai ô ở API tạo/sửa thông thường; tiện ích tạo hàng ô có kiểm tra chồng lấn. |
| FR-05 | MUST | Nhận JPEG/PNG hợp lệ cùng kích thước ảnh tham chiếu, có camera, ô active và `captured_at` có múi giờ. |
| FR-06 | MUST | AI cắt polygon, dự đoán `empty/occupied`, trả `unknown` khi confidence dưới threshold; khi AI lỗi, job thất bại có mã lỗi và không sinh prediction. |
| FR-07 | MUST | Hiện ảnh, polygon, mã ô, nhãn hiệu lực và confidence. Dashboard chỉ hiện dữ liệu camera thuộc bãi đang chọn. |
| FR-08 | MUST | Với snapshot completed, `total = empty + occupied + unknown`; API biểu diễn tỷ lệ `occupied / total × 100`, trả `null` nếu không có ô. |
| FR-09 | MUST | Chỉ FULL khi `total > 0` và mọi ô đều `occupied` theo nhãn hiệu lực. Có ô trống là AVAILABLE. Không có ô trống nhưng còn UNKNOWN là UNDETERMINED. Không có ô là NO_SPOTS. |
| FR-10 | MUST | Lưu ảnh, camera, thời điểm, trạng thái job và bản sao cấu hình lúc nhận ảnh; lưu nhãn gốc, confidence, scores, threshold, model version và polygon vào lịch sử. |
| FR-11 | MUST | Review append-only theo revision; accept/correct giữ dự đoán gốc, correction có lý do, người thực hiện và thời điểm; revision cũ trả 409. |
| FR-12 | MUST | Lọc lịch sử theo camera, khoảng thời gian và job; xuất CSV từng snapshot hoàn tất trên Frontend. Bộ lọc ô tại UI dùng nhãn hiệu lực; không có endpoint CSV Backend. |
| FR-13 | MUST | `is_stale` so tuổi `captured_at` của snapshot completed đang xem với `STALE_THRESHOLD_MINUTES` (mặc định 30 phút, lớn hơn ngưỡng mới stale). Job chưa completed trả `null`; UI hiện trung tính nếu độ mới chưa rõ. Dashboard lấy snapshot completed mới nhất của camera được chọn. Chưa có giám sát freshness tập trung toàn camera. |
| FR-14 | SHOULD | Ghi actor, hành động, đối tượng và thời điểm cho thao tác cấu hình, nhận snapshot và review. **UC-03** ghi `camera.reference_image_updated` cùng transaction cập nhật camera và version. Không có màn hình tra cứu audit riêng. |
| FR-15 | SHOULD | Phát MP4 cục bộ, trích JPEG thủ công hoặc theo chu kỳ và gửi API snapshot; Admin có thể lưu frame làm ảnh tham chiếu nếu camera không có ô active. |
| FR-16 | COULD | RTSP/camera trực tiếp chưa triển khai. |

UNKNOWN là nhãn của **ô đỗ**, không tính vào số ô trống. Ngưỡng rc2 là `0.90`; confidence đúng bằng ngưỡng giữ nhãn gốc. Quy tắc tổng hợp dùng `effective_label` của review mới nhất nếu có; bản ghi AI gốc vẫn bất biến. STALE là độ cũ của **ảnh**, độc lập với trạng thái bãi và job. Snapshot failed không tạo summary và không thay thế snapshot completed đang hiện trên Dashboard.

## 3. Use Case và nghiệm thu

| UC | Tác nhân và tiền điều kiện | Luồng chính và ngoại lệ | FR / tiêu chí nghiệm thu |
|---|---|---|---|
| UC-01 Đăng nhập và phân quyền | Admin/Operator có tài khoản | Login nhận JWT và role, vào Dashboard; sai mật khẩu/token bị từ chối. | FR-01, AT-01: đăng nhập đúng, token sai bị từ chối, Operator không ghi camera/ô. |
| UC-02 Quản lý bãi và camera | Admin đã đăng nhập; Operator xem | Tạo/sửa, tải lại danh sách; ID không tồn tại trả 404. | FR-02/14, AT-02: dữ liệu còn sau reload, ghi sai quyền bị chặn. |
| UC-03 Thiết lập ảnh tham chiếu | Admin có camera và version hiện tại | Kiểm tra và lưu ảnh, kích thước, version, audit; ảnh hỏng bị từ chối, có ô active hoặc version cũ trả 409. | FR-02/04/14, AT-03: GET đúng ảnh, audit đúng actor/action, ảnh lỗi không thay cấu hình. |
| UC-04 Cấu hình polygon | Admin, camera có ảnh tham chiếu để vẽ | Lưu tọa độ chuẩn hóa và mã ô, sửa hoặc ngừng kích hoạt; reject mã trùng, polygon tự giao, version lỗi. | FR-03/04/14, AT-04: lưu/tải ≥10 polygon và kiểm tra lỗi 409/422. |
| UC-05 Gửi snapshot và phân tích AI | Admin/Operator, camera đúng ảnh và có ô active | Upload → queued → processing → completed; AI hoặc ghi DB lỗi → failed, giữ ảnh hoàn tất cũ. | FR-05/06/10/14, AT-05: ảnh không kèm ground truth qua AI thật và lưu dự đoán đầy đủ. |
| UC-06 Xem Dashboard | Admin/Operator chọn bãi và camera | Hiện snapshot completed mới nhất, overlay, số ô và tỷ lệ; có trạng thái rỗng/lỗi khi thiếu ảnh. | FR-07/08, AT-06: overlay và tổng số khớp từng prediction. |
| UC-07 Cảnh báo FULL, UNKNOWN, STALE | Admin/Operator xem kết quả | Tính trạng thái theo FR-09 và độ cũ riêng theo FR-13; job chưa có kết quả không mang màu mới. | FR-08/09/13, AT-07: AVAILABLE, FULL, UNDETERMINED, NO_SPOTS và STALE. |
| UC-08 Tra cứu lịch sử | Admin/Operator có quyền xem | Lọc theo camera, thời gian, job, phân trang và xem chi tiết; có trạng thái rỗng/lỗi. | FR-10/12, AT-08: lọc và lấy đúng snapshot, ảnh, cấu hình đã lưu. |
| UC-09 Xác minh dự đoán | Admin/Operator xem snapshot completed | Accept/correct tạo revision và audit, API trả nhãn hiệu lực; lý do bắt buộc khi sửa, version cũ trả 409. | FR-11/14, AT-09: giữ AI gốc, truy được người xác minh, xung đột bị chặn. |
| UC-10 Lọc và xuất CSV | Admin/Operator chọn snapshot completed | Lọc và chọn một snapshot trong Báo cáo; Frontend tạo CSV gồm dự đoán và nhãn hiệu lực. | FR-12, AT-10: file đúng snapshot, đủ dòng/nhãn. |
| UC-11 Phân tích frame MP4 | Admin/Operator có MP4 tương thích và camera phù hợp | HTML5 Video/Canvas trích JPEG, lấy thời điểm ghi bắt đầu cộng vị trí frame; gửi một frame hoặc tối đa 10 frame/lần, 5–300 giây sau khi job trước hoàn tất. Dừng, pause, hết video hoặc rời trang ngừng gửi frame mới; ảnh đã gửi vẫn được xử lý. Lỗi mạng không rõ trạng thái yêu cầu đối chiếu History trước khi chạy lại. | FR-15/05/10, AT-11: MP4 H.264, thao tác thủ công, chu kỳ, Dừng và kiểm tra History. |

Admin có thể chọn frame đã trích làm ảnh tham chiếu rồi mở Polygon Editor. Camera có ô active phải ngừng kích hoạt trước khi thay ảnh. Trình duyệt phải hỗ trợ codec, người dùng phải nhập thời điểm ghi thật, và góc nhìn phải khớp cấu hình. Backend nhận từng JPEG; không nhận nguyên file MP4.

## 4. Yêu cầu phi chức năng

| ID | Tiêu chí và phạm vi chứng minh |
|---|---|
| NFR-01 | Occupied F1 ≥ 0,90 trên tập tách ngày của camera đánh giá; [W5 UFPR04](../../ai-service/reports/w5_evaluation_report.md) đạt 97,288% trên 740 crop ở hai lớp, có báo cáo UNKNOWN khi áp ngưỡng. Chưa kiểm chứng camera mới. |
| NFR-02 | Mục tiêu ≤15 giây/ảnh 1280×720 đến 100 ô trên thiết bị demo, đo p50/p95. [W5](../../ai-service/reports/w5_benchmark_report.md) đo 37 ô thật (HTTP CPU p95 148,3 ms); 100 polygon thật và độ trễ toàn luồng trên máy trình chiếu chưa xác nhận. |
| NFR-03 | Tổng/nhãn/FULL đúng; timestamp có múi giờ; review không ghi đè prediction. |
| NFR-04 | Lỗi AI/ảnh hiển thị rõ, bảo toàn snapshot hoàn tất. Job chưa phục hồi bền vững và chưa tự retry. |
| NFR-05 | Mật khẩu băm, JWT/RBAC ở Backend, ảnh qua API có xác thực, không đưa secret lên Git. |
| NFR-06 | Phân tách service, cấu hình môi trường, Docker, migration, tài liệu và regression tests. |
| NFR-07 | Có model version/threshold, dataset split, benchmark và quy trình kiểm tra release. |
| NFR-08 | Giao diện desktop có nhãn chữ và màu trạng thái; hiển thị thời điểm chụp. |

AT-12 đối chiếu NFR-01/02 theo tập, phần cứng và p50/p95 đã công bố. Bộ SRS `SPGK` bổ sung NFR-09 về timestamp MP4, giới hạn tải và Dừng; truy vết ở UC-11/AT-11 theo bản 20/11.

## 5. Thiết kế và bàn giao

React/Vite → FastAPI Backend → PostgreSQL; Backend gọi FastAPI/PyTorch qua `POST /v1/infer`. Tám bảng là `users`, `parking_lots`, `cameras`, `parking_spots`, `snapshots`, `spot_predictions`, `spot_reviews`, `audit_logs`. Ảnh lưu riêng, DB giữ storage key. Xem [SAD as-built](../design/w6_architecture_backend_as_built.md), [ERD](../design/w6_erd_backend_as_built.md), [API contract](../api/backend-api-contract-v1.md), [WBS](../planning/WBS-draft.md).

**Câu hỏi trình giảng viên:** Phần mở rộng MP4 được đánh giá như phụ lục hay tiêu chí bắt buộc? Máy demo, mẫu và quy mô nào dùng để xác nhận mục tiêu độ trễ? Freshness tập trung theo camera và thử ngoài UFPR04 có cần cho bản nộp hay giữ trong hướng phát triển?

**Xác nhận nhóm:** Nam review SRS, FR/NFR, audit và tiêu chí. Khang cùng các thành viên xác nhận phạm vi MVP, bộ tài liệu và deliverables. Các xác nhận này cần phản hồi thực tế trước khi đóng Issue #2.
