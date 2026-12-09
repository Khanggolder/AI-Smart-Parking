# Tài liệu AI Smart Parking

| Nơi bắt đầu | Nội dung |
|---|---|
| [README gốc](../README.md) | Phạm vi, trạng thái và cách chạy demo |
| [Hướng dẫn Docker](DOCKER_GUIDE.md) | Cấu hình và khởi động bốn dịch vụ |
| [Hướng dẫn sử dụng](USER_GUIDE.md) | Các bước thao tác Admin/Operator |
| [SRS hiệu chỉnh](requirements/SRS-draft.md) | Phạm vi, 11 Use Case, FR/NFR và tiêu chí nghiệm thu |
| [SRS Backend as-built](requirements/w6_srs_backend_as_built.md) | Phụ lục đối chiếu với Backend |
| [SDS as-built](design/w6_sds_backend_as_built.md) | Kiến trúc Backend hiện tại |
| [ERD as-built](design/w6_erd_backend_as_built.md) | Tám bảng và các ràng buộc |
| [WBS](planning/WBS-draft.md) | Kế hoạch gốc và gói hiệu chỉnh |
| [Backend API contract](api/backend-api-contract-v1.md) | Endpoint và payload |
| [AI README](../ai-service/README.md) | Model, đánh giá và API AI |
| [Báo cáo nghiệm thu](reviews/final-acceptance.md) | Checklist Issue #2/#10 và kiểm thử 37 ô |

`frontend/` chứa React/Vite, `backend/` chứa FastAPI và migration, `ai-service/` chứa source inference, script huấn luyện/đánh giá và báo cáo. Các file W1 trong `docs/` ghi lại thiết kế ban đầu; khi cần trạng thái hiện thực, ưu tiên source và tài liệu W6 as-built. Dataset ảnh và checkpoint không lưu trên GitHub.
