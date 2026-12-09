# WBS sơ bộ v0.1 — kế hoạch nhóm 3 người

**Đề tài hiện hành:** Xây dựng hệ thống giám sát tình trạng chỗ đỗ xe thông minh ứng dụng Computer Vision và AI.

**W0:** chuẩn bị trước review 18/10/2026. **W1–W6:** lịch 6 tuần dự kiến sau khi được giảng viên góp ý.

## Phân công
| Thành viên | Vai trò | Trách nhiệm |
|---|---|---|
| Nguyễn Duy Khang | AI/Data, nhóm trưởng | Dataset, splits, baseline, model, AI service, metrics |
| Nguyễn Hoài Nam | Backend/BA | SRS, Use Case, ERD/API, database, auth, CRUD, kết nối AI |
| Nguyễn Hoàng Minh Khôi | Frontend/DevOps | UI/UX, polygon editor, dashboard, Docker, CI, demo |

## Mốc
| Mốc | Deliverable |
|---|---|
| W0 | Scope, SRS/WBS, repo, khảo sát dataset mẫu |
| W1 | SRS cập nhật, thiết kế UI, ERD/API, dataset split |
| W2 | Khung backend/frontend, auth/CRUD, baseline AI |
| W3 | Polygon editor, inference API, mô hình ứng viên |
| W4 | Ảnh → inference → hiển thị ô đỗ & sức chứa |
| W5 | Lịch sử, xác minh, báo cáo, test AI |
| W6 | Docker/CI, regression test, báo cáo, demo |

## Gói công việc ưu tiên để tạo Issue
- **W0 / AI:** tải mẫu PKLot/MetaPKLot, kiểm tra ảnh, polygon, nhãn và giấy phép.
- **W0 / Backend–BA:** đồng bộ SRS FR/NFR, Use Case, sơ đồ dữ liệu sơ bộ.
- **W0 / Frontend–DevOps:** wireframe, cấu trúc repo, workflow cộng tác.
- **W1 / AI:** dataset manifest và chia tập không rò rỉ.
- **W1 / Backend:** ERD và API contract.
- **W1 / Frontend:** wireframe quản lý bãi/ô đỗ và polygon editor.

## Definition of Done
Sản phẩm chạy được theo README, test các luồng chính, tài liệu khớp sản phẩm, số đo AI từ inference thật, không lưu secret/dataset lớn vào repo.

## Hiệu chỉnh ngày 20/11/2026

WBS Word hiệu chỉnh giữ W0–W6 ở 229 giờ kế hoạch; bổ sung 55 giờ cho gói 8.x, tổng 284 giờ dự kiến. Đây là ước tính kế hoạch, không phải công sức đã chấm.

| Gói | Nội dung và truy vết |
|---|---|
| 8.1–8.3 | Chốt phạm vi, đặc tả 11 Use Case, FR/NFR và cập nhật SAD/API/ERD tám bảng. |
| 8.4–8.7 | MP4 trình duyệt, trích JPEG thủ công/theo chu kỳ, kiểm tra timestamp, Dừng và xử lý lỗi. UC-11 và AT-11 trong SRS. |
| 8.8–8.10 | Truy vết UC-01–UC-11, đánh giá sai số AI và FULL/UNKNOWN/STALE, thu minh chứng demo. |

Chi tiết đầu việc trong WBS Word hiệu chỉnh. Xem [SRS](../requirements/SRS-draft.md) và [báo cáo nghiệm thu](../reviews/final-acceptance.md) để phân biệt đầu ra đã kiểm với phần cần xác nhận.
