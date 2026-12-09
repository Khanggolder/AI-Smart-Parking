# Nghiệm thu kỹ thuật cuối kỳ — AI Smart Parking

Ngày 09/12/2026. Base `5d68cdd5f2b15e90e5d881526a89928b145da6c3` (`main`, đã merge [PR #30](https://github.com/Khanggolder/AI-Smart-Parking/pull/30)). PASS là đạt theo bằng chứng ghi bên cạnh. BLOCKED là cần xác nhận hoặc môi trường đích. DEFERRED là đề xuất hoãn chức năng chưa có, chờ nhóm quyết định.

## Issue #2 — SRS, phạm vi và tiêu chí

| Checklist [Issue #2](https://github.com/Khanggolder/AI-Smart-Parking/issues/2) | Trạng thái | Đối chiếu |
|---|---|---|
| FR-09 — FULL chỉ khi tổng ô hợp lệ > 0 và tất cả occupied | PASS | [SRS FR-09](../requirements/SRS-draft.md), `summary_from_predictions`, Backend tests và INT-03/04. |
| FR-14 — Audit log đồng bộ UC-03 | PASS | UC-03 là ảnh tham chiếu. `reference_images.py` ghi audit cùng giao dịch cấu hình; PostgreSQL xác nhận 2 action `camera.reference_image_updated` có camera, actor Admin và thời điểm. |
| UNKNOWN và STALE | PASS | UNKNOWN là trạng thái ô; STALE là tuổi snapshot completed vượt ngưỡng cấu hình; null trung tính. INT-03/04 và hồi quy Dashboard PR #30. |
| Xác nhận MVP và deliverables với các thành viên | BLOCKED | Đã chuẩn bị phạm vi, 11 UC, FR/NFR và AT, WBS, SAD/ERD và API. Khang, Nam và các thành viên cần xác nhận thực tế. |
| Đầu ra SRS Word, bảng FR/NFR và câu hỏi giảng viên | PASS | Đã đối chiếu Word hiệu chỉnh 20/11/2026, bộ SRS/SAD/ERD trong `SPGK` và WBS Word. Bản Word cập nhật giữ local, [bản Markdown và câu hỏi](../requirements/SRS-draft.md) ở repo. UC-11 ghi nhận MP4 theo triển khai, FR-16 ghi RTSP chưa có. |

## Issue #10 — Backend ↔ AI

| Checklist [Issue #10](https://github.com/Khanggolder/AI-Smart-Parking/issues/10) | Trạng thái | Đối chiếu |
|---|---|---|
| Thống nhất `/v1/infer` và cập nhật contract | PASS | Hợp đồng kỹ thuật đã merge qua [PR #22](https://github.com/Khanggolder/AI-Smart-Parking/pull/22) và [PR #27](https://github.com/Khanggolder/AI-Smart-Parking/pull/27). [Contract](../api/backend-api-contract-v1.md), INT-01/03. Xác nhận nghiệm thu cá nhân ghi riêng bên dưới. |
| Backend client gửi multipart | PASS | `ai_client.infer` gửi `image`, `camera_id`, `spots_json`; PR #22, INT-03. |
| Chuyển polygon giữ thứ tự và phiên bản | PASS | Adapter chuyển `{x,y}` thành `[x,y]`; `snapshots.py` giữ cấu hình chụp trong `spots_at_capture`. INT-03 đối chiếu 37/37 polygon ở version 39. |
| Ảnh với UUID spot ổn định, không ground truth | PASS | Danh sách xếp theo mã ô/UUID. Multipart không có nhãn dataset. INT-03 và test mapping. |
| Kiểm camera ID, spot ID/thứ tự/số lượng, nhãn, scores, threshold, version trước atomic write | PASS | `AIResponse` kiểm kiểu/phạm vi/tính nhất quán và model version khác rỗng. `infer` so camera và danh sách UUID chính xác. INT-03/07 và suite Backend. |
| Lưu thời điểm, polygon/version, nhãn cuối/gốc, confidence, scores, threshold/model version | PASS | ORM/migration PR #22, E2E [PR #24](https://github.com/Khanggolder/AI-Smart-Parking/pull/24), INT-03. |
| Giữ UNKNOWN riêng, không FULL khi có UNKNOWN | PASS | INT-04 dùng hai crop thực, 1 occupied + 1 UNKNOWN, 0 empty → UNDETERMINED. |
| Xử lý 422/413/415, 503, 500 và timeout; giữ bản hoàn tất cũ; không lưu giả/thiếu | PASS | INT-05–07 dùng Backend/AI thật và lỗi ghi có chủ đích. Backend regression dùng mock HTTP cho mã phản hồi 413/415/422/500/503 và response lỗi để kiểm tra mapping; tách biệt với suy luận thật. |
| Retry giới hạn và idempotent cho một snapshot job | DEFERRED | INT-08 phát hiện và sửa tranh chấp claim cùng UUID. Một job failed không chạy lại khi gọi lặp. INT-09 xác nhận hai POST trùng vẫn tạo hai UUID. Chưa có retry/backoff, idempotency key hoặc hàng đợi bền; đề xuất queue có lease/recovery và retry có giới hạn trên cùng snapshot UUID. |
| Tích hợp rc2 thật, 37 ô, UNKNOWN, polygon lỗi, AI offline, DB, History | PASS | [PR #9](https://github.com/Khanggolder/AI-Smart-Parking/pull/9) kiểm tra AI độc lập, PR #24 kiểm tra E2E một ô, PR #27 kiểm tra tích hợp ba ô tổng hợp. INT-01–07 bổ sung ảnh PKLot thật và Chrome. |
| Bàn giao ZIP nội bộ, SHA-256 của ZIP/checkpoint và `/ready` trên máy đích | BLOCKED | INT-01 PASS ở máy kiểm thử hiện tại. Khang/Nam cần xác nhận kênh, người nhận và lặp lại verifier/`/ready` trên máy nộp hoặc trình chiếu. |
| Nam và Khang xác nhận trước khi đóng | BLOCKED | Nam xác nhận contract/persistence và ranh giới retry. Khang xác nhận gói rc2, minh chứng và điều kiện bàn giao. Review PR trước đây không thay cho xác nhận Issue. |

## Kiểm thử bổ sung

Compose `parking-final-acceptance`, PostgreSQL 18 và volume ảnh riêng, AI CPU, Chrome headless tại `127.0.0.1:8082`. Dataset UFPR04 có sẵn trên máy, ảnh `Sunny/2012-12-21/2012-12-21_12_40_08.jpg`, MetaPKLot ID `12000002005`, 1280×720, thuộc tập test đã khai báo. Chuẩn hóa tọa độ annotation theo `width−1` và `height−1`; kiểm tra 37 polygon khác nhau. Thời điểm capture trong API do bài test cung cấp để kiểm tra freshness; tên tệp chỉ ngày ảnh gốc.

| ID | Thao tác và điều kiện mong đợi | Kết quả thực tế | Trạng thái |
|---|---|---|---|
| INT-01 | Kiểm SHA-256 ZIP/checkpoint và verifier; GET `/ready` | 21 file hợp lệ, `ready`, CPU, `mobilenetv3-small-w2-488ed38efe01`, threshold 0.90. | PASS |
| INT-02 | Admin tạo bãi/camera, upload ảnh tham chiếu và 37 polygon; Operator thử thêm ô | 37 polygon/version 39; GET ảnh khớp byte; Operator bị 403; audit đúng. | PASS |
| INT-03 | Upload qua API và Chrome → AI → DB → Dashboard/History | 202 → completed. PostgreSQL 37 prediction, 37 UUID/polygon/mã khớp. So phản hồi AI độc lập với thứ tự ID, nhãn gốc/cuối, confidence, hai scores, threshold và version. Chrome hiển thị 37 overlay và 37 dòng ở cả Dashboard và History. 25 occupied, 11 empty, 1 UNKNOWN, tỷ lệ 67,57%, AVAILABLE. | PASS |
| INT-04 | Suy luận UNKNOWN tự nhiên, rồi thử snapshot không có empty | rc2 trả P37 raw occupied nhưng confidence 0,83332 < 0,90 → UNKNOWN. Chạy lại với hai polygon nguồn, 1 occupied + 1 UNKNOWN → UNDETERMINED, `full=false`. Timestamp cũ 1 giờ → STALE, xác nhận trên Dashboard. | PASS |
| INT-05 | Gửi polygon thẳng hàng qua Backend và AI | Cả hai trả 422. Backend giữ nguyên số ô và version. | PASS |
| INT-06 | Dừng AI rồi thử riêng với AI bị pause và timeout test 3 giây | 202 → failed, lần lượt `AI_UNAVAILABLE` và `AI_TIMEOUT`. Mỗi job có 0 prediction, summary/STALE null, có trong History khi lọc failed. Dữ liệu và ảnh completed cũ khớp nguyên bản. | PASS |
| INT-07 | Dùng trigger PostgreSQL test từ chối insert P02 trong batch prediction thực | `SNAPSHOT_PROCESSING_ERROR`, 0/37 prediction lưu sau rollback, không có summary và bản hoàn tất cũ còn nguyên. Đã gỡ trigger. | PASS |
| INT-08 | Hai worker đồng thời nhận cùng UUID, rồi gọi lại sau failed | Trước sửa: cả hai tới khâu tải ảnh (FAIL). Sau claim nguyên tử: 1 worker, lần gọi lại không xử lý. Regression PostgreSQL có trong repo. | PASS |
| INT-09 | Lặp POST với cùng ảnh/camera và timestamp | 2 UUID, mỗi job completed có 37 prediction. Idempotency ở tầng POST và retry tự động chưa có. | DEFERRED |

SHA-256 ZIP `6073421790203b850f71e6b013ad49a2ae3b42417ec00ec08236483a1603b27a`; checkpoint `488ed38efe016ad9a6aea42973909b77372f7331b13da7cb9d4d81c23608dada`; ảnh nguồn `b6ad405633b3154cd1da587d2b72309a2817c5dfc63b37fbc728d402fef3b12d`.

- Frontend `npm run lint`, `npm test` (16/16), `npm run build` PASS. [Báo cáo PR #30](ui-ux-redesign/README.md) là minh chứng các luồng MP4, review, CSV và STALE null trước đó.
- Backend `python -m pytest -q` trong container với PostgreSQL test (93 PASS, không skip, 1 cảnh báo deprecation của Starlette TestClient). AI `python -m pytest -q ai-service/tests` (34 PASS).
- Chưa kiểm chứng 100 polygon thật, camera ngoài UFPR04, chỉ tiêu độ trễ toàn hệ thống trên máy trình chiếu hoặc khôi phục job sau crash. Không thay checkpoint, ngưỡng, schema hoặc kiến trúc.

## Minh chứng local và dọn dẹp

Ba ảnh Dashboard/UNKNOWN-STALE/History và bản sao SRS Word đã cập nhật nằm trong `docs/reviews/ui-ux-redesign/evidence-local/final-acceptance/` (đã ignore). Đã dừng và xóa 4 container, 1 network, 2 volume, 3 image test; xóa profile Chrome, build Frontend, gói render trong container và file trung gian. Không còn tiến trình hay cổng test 8082/18082/9224. Hai volume demo, cấu hình, dataset và checksum model đã được kiểm tra giữ nguyên. File tạm xóa được đo ở 62.162.578 byte; dung lượng trống ổ C tăng 63.680.512 byte ở lần đo ngay sau khi xóa project, so với ngay trước dọn.

Sau khi tắt Docker Desktop về trạng thái ban đầu, ổ C báo 204.497.342.464 byte trống (trước khi tạo project: 204.627.939.328 byte). Đây là số đo toàn ổ đĩa, gồm cả trạng thái lưu trữ nội bộ Docker; không quy toàn bộ mức chênh cho file test. Phép thử dùng CPU.
