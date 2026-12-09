# AI Smart Parking — W6 Backend SRS: đối chiếu yêu cầu và trạng thái triển khai

**Task:** 7.4.1 — Cập nhật SRS theo chức năng Backend thực tế.  
**Phạm vi:** Backend FastAPI + PostgreSQL + tích hợp AI; không khẳng định tính năng Frontend đã hoàn thành.  
**Nguồn đối chiếu:** `docs/requirements/SRS-draft.md`, `docs/requirements/backend-use-cases-test-matrix.md`, `backend/app/`, các báo cáo `backend/reports/w6_7_3_1_api_regression.md` và `backend/reports/w6_7_3_2_e2e_integration.md`.

> Đây là **phụ lục as-built** phục vụ cập nhật bản SRS chung, không thay thế hoặc tự ý chỉnh sửa bản SRS chính thức của nhóm.

## 1. Bối cảnh và phạm vi MVP

- Camera cố định có ảnh tham chiếu; Admin thiết lập polygon vùng ô đỗ, Operator theo dõi, upload ảnh và xác minh kết quả.
- AI phân loại ảnh từng vùng thành `empty`, `occupied` hoặc `unknown` (khi độ tin cậy dưới ngưỡng); **AI không phát hiện vị trí ô**, không quản lý dữ liệu trong PostgreSQL.
- Backend chịu trách nhiệm xác thực, cấu hình, lưu ảnh/snapshot/prediction, lịch sử, review, thống kê `FULL` và độ cũ `STALE` của snapshot.
- MVP kiểm chứng một camera; schema hỗ trợ nhiều bãi/camera. Không bao gồm thanh toán, biển số, đặt chỗ hoặc livestream RTSP.

## 2. Ma trận yêu cầu chức năng SRS → Backend hiện thực

| FR | Nội dung trong SRS | Backend W6 thực tế | Minh chứng / giới hạn |
|---|---|---|---|
| FR-01 | Đăng nhập, Admin/Operator | **Đã có** | `/auth/login`, `/auth/me`; JWT; kiểm tra role tại API; `backend/tests/test_auth.py` |
| FR-02 | Bãi xe, camera, ảnh tham chiếu | **Đã có Backend** | CRUD bãi/camera, PUT/GET ảnh tham chiếu; ảnh lưu file private |
| FR-03 | Thêm/sửa/vô hiệu hóa polygon | **Đã có Backend** | API spot; soft-deactivate; tăng camera `config_version`; UI là phần việc riêng |
| FR-04 | Kiểm tra hình học polygon | **Đã có Backend** | Tọa độ chuẩn hóa [0,1]; reject polygon sai/đụng/tự giao/quá nhỏ |
| FR-05 | Upload snapshot JPEG/PNG | **Đã có** | `POST /snapshots` → 202; kiểm tra MIME, nội dung, kích thước trùng ảnh tham chiếu |
| FR-06 | AI empty/occupied/unknown | **Đã tích hợp** | Backend gọi AI service `POST /v1/infer`, kiểm tra map spot/threshold; E2E thật W6 7.3.2 PASS |
| FR-07 | Hiển thị nhãn, confidence, polygon | **API đã hỗ trợ** | `GET /snapshots/{id}` trả prediction, confidence, polygon; việc hiển thị UI cần đánh giá FE riêng |
| FR-08 | Tổng ô và phân loại | **Đã có** | `total = empty + occupied + unknown` theo `effective_label` của snapshot hoàn thành |
| FR-09 | FULL khi tất cả occupied | **Đã có** | `FULL` chỉ khi có ô và tất cả `occupied`; `unknown` không tính là trống |
| FR-10 | Lưu snapshot và model version | **Đã có** | Snapshot lưu time/config/job_status; prediction giữ nhãn gốc, điểm và model version |
| FR-11 | Xác minh/sửa nhãn, giữ AI gốc | **Đã có** | POST/GET reviews, revision optimistic conflict, review append-only, audit |
| FR-12 | Lọc lịch sử, báo cáo, CSV | **Đã có theo phạm vi SRS** | `GET /snapshots` lọc theo camera/status/thời gian và phân trang; Frontend xuất CSV từng snapshot completed |
| FR-13 | Cảnh báo STALE | **Đã có theo từng snapshot** | `GET /snapshots/{id}` tính `is_stale` cho ảnh hoàn tất theo `captured_at`; giá trị null là độ mới chưa rõ. Dashboard lấy kết quả completed mới nhất của camera được chọn. Chưa có API freshness tập trung |
| FR-14 | Audit thao tác | **Đã có Backend** | `AuditLog` cho cấu hình, ảnh tham chiếu UC-03 (`camera.reference_image_updated`), snapshot được nhận và review |
| FR-15 | Trích frame MP4 thủ công/theo chu kỳ | **Đã có Frontend** | Trình duyệt gửi JPEG qua API snapshot. Backend không nhận MP4 |
| FR-16 | RTSP/video trực tiếp | **Chưa triển khai** | Ngoài phạm vi MVP |

## 3. Luồng nghiệp vụ được xác nhận

1. Admin tạo bãi/camera, upload ảnh tham chiếu, tạo polygon hợp lệ.
2. Admin hoặc Operator upload snapshot (multipart `camera_id`, `captured_at` timezone-aware, `image`). Backend kiểm tra dữ liệu, snapshot hóa `spots_at_capture` và trả **202** cùng UUID.
3. BackgroundTasks chuyển `queued` → `processing`, gọi AI rc2 `POST /v1/infer`; trên thành công lưu predictions và `completed` trong một DB transaction; lỗi ghi `failed/error_code`.
4. GET snapshot trả `predicted_label` (AI nguyên bản) và `effective_label` (review mới nhất nếu có), summary, `is_stale`.
5. Admin/Operator có thể `accept` hoặc `correct`, cần `expected_revision`, correction cần lý do; revision cũ trả **409**.
6. GET lịch sử review sắp theo revision tăng dần, có người review và thời điểm.

## 4. Tiêu chí nghiệm thu và bằng chứng W6

- **7.3.1 API regression:** người thực hiện báo `SUCCESS: W6 7.3.1 API regression test suite passed`; chi tiết trong `backend/reports/w6_7_3_1_api_regression.md`.
- **7.3.2 E2E với AI thật:** người thực hiện báo AI rc2 CPU READY; JWT login; POST snapshot 202; 1 prediction; PostgreSQL lưu snapshot/prediction/audit; GET ảnh và lịch sử đúng; chi tiết trong `backend/reports/w6_7_3_2_e2e_integration.md`.
- **Giới hạn bằng chứng:** kiểm thử E2E ở trên dùng ảnh tham chiếu 724×738, 1 polygon; **không** xác nhận độ chính xác trên ảnh mới hay tải 100 ô, không chứng minh hệ thống đã sẵn sàng production.
- **7.3.3:** người thực hiện cho biết đã chạy kiểm thử cuối; cần lưu đầu ra pytest/bug log riêng nếu sử dụng làm minh chứng nộp bài.

## 5. Đối chiếu nghiệm thu toàn hệ thống

- Phạm vi FR/UC/AT trong [SRS hiệu chỉnh](SRS-draft.md).
- Kết quả Docker/PostgreSQL, 37 polygon thật, UNKNOWN, lỗi AI, rollback và kiểm thử UI trong [báo cáo nghiệm thu](../reviews/final-acceptance.md).
- Khôi phục job khi Backend dừng đột ngột và freshness tập trung vẫn ngoài phạm vi hiện thực.

## 6. Các giới hạn kỹ thuật đã biết

- Worker hiện dùng FastAPI `BackgroundTasks` trong tiến trình; không có durable queue, tự hồi phục job sau crash, retry/backoff bền vững.
- Review history hiện suy luận trường `action` từ `verified_label == predicted_label`; schema `spot_reviews` chưa có cột lưu `action` độc lập. Cần cân nhắc migration nếu nghiệp vụ đòi giữ lịch sử hành động chính xác trong mọi trường hợp.
- AI service là nội bộ, không tự xác thực; bind loopback/mạng riêng trong demo. Không commit `.env`, khóa JWT, password, ảnh thật hoặc checkpoint lên Git.
