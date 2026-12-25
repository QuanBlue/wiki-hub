# Quản trị & Triển khai (Tiếng Việt)

> Dành cho Quản trị viên hệ thống và DevOps: phân quyền RBAC, bảng điều khiển quản trị, sao lưu/di chuyển Confluence, Docker Compose và Helm Chart trên Kubernetes.

**Trên trang này:** [Phân quyền & Bảo mật](#phân-quyền--bảo-mật) · [Bảng điều khiển Quản trị](#bảng-điều-khiển-quản-trị) · [Sao lưu & Di chuyển Confluence](#sao-lưu--di-chuyển-confluence) · [Triển khai với Docker Compose](#triển-khai-với-docker-compose) · [Triển khai Kubernetes (Helm Chart / Artifact Hub)](#triển-khai-kubernetes-helm-chart--artifact-hub)

## Phân quyền & Bảo mật

<p align="center">
<img src="images/screenshot-permissions.png" alt="Phân quyền chi tiết tới từng trang" width="720"><br>
<em>Quản lý quyền kế thừa, chế độ Công khai/Hạn chế và danh sách cho phép theo nhóm/người dùng.</em>
</p>

- **Cấp Space & Trang**: Space hỗ trợ các quyền `View`, `Add/Edit`, `Delete`, `Delete own`, `Restrictions`, `Move`, `Admin`. Trang con mặc định kế thừa từ trang cha hoặc thiết lập danh sách cho phép riêng.
- **Quyền hiệu lực**: Kiểm tra chính xác một tài khoản cụ thể được làm gì trên từng Space/trang mà không cần tự đối chiếu thủ công qua từng nhóm.
- **Bảo mật hệ thống & 2FA**: Mật khẩu băm `Argon2id`, JWT xoay vòng refresh token, 2FA TOTP kèm **mã OTP email dự phòng qua SMTP** (giới hạn tần suất, audit log và nhật ký gửi mail), kiểm tra tệp tải lên theo MIME và magic bytes (chặn SVG), xem thay tài khoản hỗ trợ có gắn banner và ghi **Nhật ký kiểm toán (Audit logs)**.
- **Bảo mật đồng chỉnh sửa thời gian thực (WebSocket)**: Kiểm tra JWT, phiên làm việc (`SessionService.require_active`), trạng thái tài khoản, `collab_enabled`, quyền `can_edit_page` và trạng thái Space cả khi bắt tay lẫn mỗi 30 giây keepalive (tự chuyển về chỉ đọc nếu bị thu hồi quyền); chặn đồng chỉnh sửa khi admin đang xem thay tài khoản (`4403`); giới hạn tối đa **8 kết nối/người dùng**, **30 kết nối/trang** và kích thước frame **2 MB**.
- **Bảo mật nhắn tin nội bộ**: Tái xác thực JWT/phiên/`chat_enabled` định kỳ trên luồng SSE (gửi sự kiện `auth_revoked` ngắt kết nối cũ), giới hạn tối đa 8 luồng SSE/người dùng, giới hạn tệp chat **5 MB** kèm kiểm tra magic bytes & danh sách chặn tệp web chủ động (`.svg`, `.html`, `.js`, `.xml`, `.swf`) + header `nosniff` và `default-src 'none'; sandbox`, chống SSRF & DNS rebinding khi tải xem trước liên kết (`no-referrer`), kiểm tra `can_view_page` từng người xem khi chia sẻ/chuyển tiếp trang Wiki, và tự động tắt nhắn tin khi admin xem thay tài khoản.

## Bảng điều khiển Quản trị

Quản trị viên mở nhanh qua thanh bên hoặc lệnh `:` trong `Ctrl`/`⌘`+`K`:
- **Người dùng & Nhóm (`:users`, `:groups`)**: Tạo/vô hiệu hóa tài khoản, đặt lại mật khẩu, **Đặt lại 2FA** khi thành viên mất điện thoại. Tài khoản quản trị gốc (`WIKIHUB_ADMIN_USERNAME`) được bảo vệ khỏi thao tác xóa qua API.
- **Trợ lý AI (`:ai`)**: Quản lý các kết nối OpenAI-compatible, cấu hình tìm kiếm ngữ nghĩa (hoặc bật/tắt **Ollama tự host** ngay trên giao diện), bật tìm kiếm web (Tavily, Brave Search, Serper) và chỉnh sửa prompt kỹ năng.
- **Giao diện, Cài đặt, Trang đăng nhập & Lễ hội (`:settings`)**: Tùy biến bảng màu, tải lên logo riêng, bật/tắt **đồng chỉnh sửa thời gian thực (`collab_enabled`)** và **nhắn tin nội bộ (`chat_enabled`)**, cấu hình bắt buộc 2FA, sửa nội dung trang đăng nhập riêng cho EN/VI, đăng thông báo hệ thống có lịch hẹn giờ, và bật **Hiệu ứng lễ hội** tự động theo lịch 35+ ngày lễ Việt Nam & quốc tế (Tết, Trung Thu, 20/11, Giáng Sinh...).
- **Máy chủ, Thống kê, Mail & Lưu trữ (`:server`, `:stats`, `:mail`, `:storage`)**: Theo dõi CPU/RAM/ổ đĩa và log container (đã ẩn thông tin nhạy cảm), biểu đồ lượt xem và token AI 7/30/90 ngày, cấu hình SMTP và nhật ký gửi mail (gồm OTP 2FA), và quản lý đối tượng trên MinIO/S3 (gồm `chat_attachment` và `chat_avatar`).

## Sao lưu & Di chuyển Confluence

<p align="center">
<img src="images/screenshot-backup.png" alt="Sao lưu và di chuyển dữ liệu" width="720"><br>
<em>Xuất bản sao lưu toàn hệ thống, lên lịch tự động và nhập dữ liệu Confluence.</em>
</p>

- **Bản sao lưu đầy đủ (`.zip`)**: Gồm toàn bộ Spaces, trang, lịch sử phiên bản, mẫu trang, phân quyền, tệp đính kèm và ảnh đại diện (tùy chọn có kèm mật khẩu băm/2FA hay không; khóa API AI luôn được loại trừ).
- **Sao lưu tự động định kỳ**: Lập lịch chạy mỗi *N* ngày vào giờ/múi giờ cấu hình, tự giữ số bản gần nhất tại `/backups`.
- **Khôi phục an toàn**: Luôn **Xem trước (Preview)** trước khi khôi phục; hệ thống kiểm tra SHA-256, chống path traversal/symlink và mặc định bỏ qua Space đã tồn tại trừ khi chọn ghi đè có chủ đích.
- **Nhập từ Confluence**: Tải lên gói XML hoặc HTML Confluence bằng cơ chế phân mảnh **tiếp tục được khi gián đoạn (resumable)**, quét cấu trúc Space, chọn xử lý xung đột và theo dõi tiến độ chạy nền kèm báo cáo macro.

## Triển khai với Docker Compose

### Chạy từ mã nguồn

```bash
git clone https://github.com/QuanBlue/wikihub.git
cd wikihub
./scripts/run.sh --dev   # môi trường dev (hot reload)
./scripts/run.sh         # bản dựng production cục bộ
```

### Chạy từ image dựng sẵn (GHCR)

Tải [`docker-compose.release.yml`](https://github.com/QuanBlue/wikihub/blob/master/docker-compose.release.yml) và [`.env.example`](https://github.com/QuanBlue/wikihub/blob/master/.env.example):

```bash
cp .env.example .env
# Chỉnh .env: WIKIHUB_ENV=production, WIKIHUB_SECRET_KEY (>= 32 ký tự),
# WIKIHUB_ADMIN_PASSWORD (khác admin123), WIKIHUB_CORS_ORIGINS, WIKIHUB_PUBLIC_URL
# WIKIHUB_IMAGE_TAG=0.4.2   # `latest` theo release ổn định mới nhất; `edge` theo master
docker compose -f docker-compose.release.yml pull
docker compose -f docker-compose.release.yml up -d
```

## Triển khai Kubernetes (Helm Chart / Artifact Hub)

Chart chính thức được phát hành qua OCI trên GHCR và niêm yết trên [Artifact Hub](https://artifacthub.io/packages/helm/wiki-hub/wiki-hub), mặc định đóng gói sẵn Backend, Worker, Migrate Job, Frontend, PostgreSQL (`pgvector`), Redis và MinIO:

```bash
helm install wikihub oci://ghcr.io/quanblue/charts/wikihub \
  --version 0.4.2 \
  -n wikihub --create-namespace
```

Cài đặt kèm Ingress HTTPS:

```bash
helm install wikihub oci://ghcr.io/quanblue/charts/wikihub \
  --version 0.4.2 \
  -n wikihub --create-namespace \
  --set ingress.enabled=true \
  --set ingress.className=nginx \
  --set ingress.host=wiki.example.com \
  --set ingress.tls.enabled=true \
  --set ingress.tls.secretName=wikihub-tls
```

Lấy mật khẩu `admin` tự sinh lần đầu (khi không truyền `auth.adminPassword`):

```bash
kubectl -n wikihub get secret wikihub-secrets \
  -o jsonpath='{.data.WIKIHUB_ADMIN_PASSWORD}' | base64 -d && echo
```

Đến bản 0.4.0, chart có tên `wiki-hub`. Khi nâng cấp bản đã cài từ chart cũ, hãy giữ nguyên tên release và thêm `nameOverride=wiki-hub`. Nếu thiếu, tài nguyên Kubernetes sẽ mang tên mới và WikiHub khởi động với cơ sở dữ liệu trống (ổ dữ liệu cũ vẫn còn nhưng không được dùng):

```bash
helm upgrade wiki-hub oci://ghcr.io/quanblue/charts/wikihub \
  --version <phiên-bản-mới> -n wikihub -f values-prod.yaml \
  --set nameOverride=wiki-hub
```

Nếu dùng PostgreSQL, Redis hoặc S3 ngoài cụm, chỉ cần đặt `postgres.enabled=false`, `redis.enabled=false`, `minio.enabled=false` và điền thông số `externalDatabase.*`, `externalRedis.url`, `externalS3.*` (xem chi tiết trong [Installation](Installation) và [Configuration](Configuration)). Template Ingress đi kèm tự định tuyến `/api/v1` thẳng về dịch vụ backend cho kết nối WebSocket đồng chỉnh sửa và luồng SSE chat.

---

<div align="center">

[← Hướng dẫn sử dụng](VI-Huong-Dan-Su-Dung) &nbsp;|&nbsp; [Installation (EN) →](Installation)

</div>
