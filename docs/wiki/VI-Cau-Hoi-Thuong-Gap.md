# Câu hỏi thường gặp (FAQ)

> Giải đáp các thắc mắc phổ biến nhất về bản quyền WikiHub, cấu hình máy chủ, chuyển dữ liệu từ Confluence, đồng chỉnh sửa thời gian thực, chat nội bộ, trợ lý AI / Ollama nội bộ (air-gapped), bảo mật 2FA/RBAC và sao lưu nâng cấp.

**Ngôn ngữ:** [English (FAQ)](FAQ) · **Tiếng Việt** · **Trang web:** [wikihub.thanhquan.dev/vi](https://wikihub.thanhquan.dev/vi/) · [So sánh](https://wikihub.thanhquan.dev/vi/so-sanh/) · [Thay thế Confluence](https://wikihub.thanhquan.dev/vi/thay-the-confluence/) · [Thay thế Notion](https://wikihub.thanhquan.dev/vi/thay-the-notion/)

**Trên trang này:** [Giấy phép & Chi phí](#giấy-phép--chi-phí) · [Yêu cầu phần cứng & Hạ tầng](#yêu-cầu-phần-cứng--hạ-tầng) · [Chuyển dữ liệu từ Confluence, Office & Google Docs](#chuyển-dữ-liệu-từ-confluence-office--google-docs) · [Đồng chỉnh sửa thời gian thực](#đồng-chỉnh-sửa-thời-gian-thực) · [Nhắn tin nội bộ tích hợp](#nhắn-tin-nội-bộ-tích-hợp) · [Trợ lý AI tùy chọn & Ollama nội bộ (Air-Gapped)](#trợ-lý-ai-tùy-chọn--ollama-nội-bộ-air-gapped) · [Bảo mật, 2FA & Phân quyền RBAC](#bảo-mật-2fa--phân-quyền-rbac) · [Sao lưu, Khôi phục & Nâng cấp](#sao-lưu-khôi-phục--nâng-cấp)

---

## Giấy phép & Chi phí

### WikiHub có hoàn toàn miễn phí cho doanh nghiệp và mục đích thương mại không?
Có. WikiHub phát hành dưới giấy phép mã nguồn mở **Apache-2.0** ([LICENSE](https://github.com/QuanBlue/wiki-hub/blob/master/LICENSE)). Không có phí theo từng người dùng (per-seat), không giới hạn số lượng tài khoản hay Space, và không khóa tính năng nâng cao — toàn bộ đồng chỉnh sửa thời gian thực, phân quyền RBAC chi tiết, 2FA, nhập Confluence, chat nội bộ và AI/Ollama RAG đều có sẵn miễn phí.

### Doanh nghiệp có thể gắn logo, bảng màu và nội dung trang đăng nhập riêng không?
Có. Trong **Quản trị → Cài đặt**, quản trị viên có thể tải lên logo riêng, chọn bảng màu thương hiệu, chỉnh sửa lời giới thiệu trang đăng nhập riêng cho tiếng Anh và tiếng Việt, đăng thông báo hệ thống có lịch hẹn giờ và bật/tắt gói hiệu ứng lễ hội mà không cần sửa mã nguồn.

---

## Yêu cầu phần cứng & Hạ tầng

### Cấu hình máy chủ tối thiểu và khuyến nghị để chạy WikiHub là bao nhiêu?
Cho mô hình đóng gói đầy đủ bằng Docker Compose (FastAPI backend, worker `arq`, Next.js frontend, PostgreSQL 16 tích hợp `pgvector`, Redis 7 và MinIO):

| Quy mô / Nhu cầu sử dụng | CPU | RAM | Ổ cứng |
|---|---|---|---|
| **Dùng thử / Nhóm nhỏ** (~30 người dùng, chưa bật Ollama cục bộ) | 2 vCPU | 4 GB | 20 GB SSD |
| **Vận hành Production** (30–250 người dùng, đồng chỉnh sửa & chat thường xuyên) | 4 vCPU | 8 GB | 50+ GB SSD (cộng dung lượng tệp & sao lưu) |
| **Khi bật thêm ONLYOFFICE Document Server** | +2 vCPU | +2–4 GB | +10 GB |
| **Khi chạy Ollama tự host** (embedding `bge-m3` + mô hình LLM cục bộ) | +4 vCPU (hoặc GPU) | +8–16 GB | +10–30 GB lưu trọng số mô hình |

Yêu cầu **Docker 24+** và **Docker Compose v2**, hoặc cụm Kubernetes dùng **Helm 3.12+**. Xem chi tiết triển khai tại [VI: Quản trị & Triển khai](VI-Quan-Tri-va-Trien-Khai) và [Installation](Installation).

### Nên triển khai bằng Docker Compose hay Kubernetes Helm?
- Chọn **Docker Compose** (`docker-compose.release.yml` dùng ảnh dựng sẵn trên GHCR) nếu bạn vận hành trên một máy chủ/VM duy nhất, muốn triển khai nhanh và bảo trì đơn giản.
- Chọn **Kubernetes Helm Chart** (`oci://ghcr.io/quanblue/charts/wiki-hub`, niêm yết trên [Artifact Hub](https://artifacthub.io/packages/helm/wiki-hub/wiki-hub) và ký xác thực Cosign) nếu hệ thống đã chạy Kubernetes, cần cấu hình sẵn Ingress HTTPS (tự định tuyến `/api/v1` cho WebSocket và SSE) hoặc muốn nối sang PostgreSQL, Redis, S3 quản lý sẵn bên ngoài.

### Có thể dùng PostgreSQL, Redis và S3/MinIO có sẵn ngoài cụm thay cho container đi kèm không?
Hoàn toàn được. Cả Docker Compose lẫn Helm Chart đều cho phép tắt dịch vụ đi kèm (`postgres.enabled=false`, `redis.enabled=false`, `minio.enabled=false`) và kết nối tới hạ tầng sẵn có. Lưu ý PostgreSQL bên ngoài cần hỗ trợ tiện ích `unaccent` (tìm kiếm không dấu tiếng Việt) và `vector` (`pgvector`) nếu bạn bật Tìm kiếm ngữ nghĩa.

---

## Chuyển dữ liệu từ Confluence, Office & Google Docs

### Quy trình chuyển dữ liệu từ Confluence sang WikiHub hoạt động như thế nào?
Vào **Quản trị → Sao lưu** (`:backup`) và tải lên gói xuất **Confluence XML hoặc HTML**:
1. Hệ thống sử dụng cơ chế **tải lên phân mảnh có thể tiếp tục (resumable)** kèm cảnh báo khi rời hoặc tải lại trang — nếu quá trình tải/quét bị gián đoạn, bạn quay lại màn hình Sao lưu vẫn có thể khôi phục phiên đã quét để chọn Space mà không phải tải lại từ đầu.
2. WikiHub kiểm tra trùng khóa/tên Space, chuyển đổi cây trang cùng tệp đính kèm trên tiến trình nền `arq` và xuất báo cáo chi tiết những macro Confluence không tương thích.

WikiHub cũng hỗ trợ xuất Space ngược ra định dạng **Confluence Data Center 8.x / 9.x XML** để tránh phụ thuộc nhà cung cấp. Xem thêm tại [Backup and Migration](Backup-and-Migration).

### Có nhập được tệp Word, PDF, Excel, Markdown hoặc Google Docs không?
Có. Từ bất kỳ trang nào (hoặc Trang chủ), chọn **⋯ → Nhập từ tệp...** để nhập hàng loạt tối đa **20 tệp cùng lúc**: `.docx`, `.pdf`, `.xlsx`, `.csv`, `.html`, `.md`, `.epub`, `.odt`, `.rtf` hoặc liên kết chia sẻ Google Docs/Sheets. Nếu đã bật Trợ lý AI, bạn có thể chọn thêm **Rà soát bằng AI sau khi nhập** và **Dịch bằng AI** (`EN`/`VI`) trong khi bản chuyển đổi gốc vẫn được giữ trong lịch sử phiên bản.

### WikiHub hỗ trợ xuất ngoại tuyến những định dạng nào?
Bạn có thể xuất một trang, nhánh trang con, cả Space hoặc toàn hệ thống ra:
- **Gói ZIP Markdown hoặc HTML** kèm thư mục ảnh/tệp đính kèm tương đối
- **PDF** kết xuất sát giao diện hiển thị bằng headless Chromium
- **Word (`.docx`)** chuyển đổi qua Pandoc
- **Confluence Data Center 8.x / 9.x XML** (xuất Space)

---

## Đồng chỉnh sửa thời gian thực

### Cơ chế đồng chỉnh sửa thời gian thực trên WikiHub hoạt động ra sao?
WikiHub tích hợp **Yjs CRDT** (`yjs` + `pycrdt`) qua WebSocket (`/api/v1/spaces/{key}/pages/{slug}/collab/ws`) và đồng bộ đa worker bằng Redis Pub/Sub:
- Tiêu đề trang (`Y.Text`) và nội dung trực quan Tiptap 3 (`Y.XmlFragment`) đồng bộ tức thì cho mọi người đang sửa, trong khi người đọc vẫn thấy bản xuất bản gần nhất.
- Thanh hiện diện tách biệt rõ huy hiệu **`Đang xem` (`Viewing`)** và **`Đang sửa` (`Editing`)**.
- **Con trỏ đồng nghiệp bền vững** giữ nguyên vị trí gần nhất ngay cả khi đồng nghiệp chuyển tab; bấm vào ảnh đại diện để **Nhảy tới con trỏ**.
- Mọi thay đổi chưa xuất bản nằm trong **bản nháp dùng chung** (`page_collab_states`) cho tới khi bấm **Xuất bản**, tạo một phiên bản sạch ghi nhận đầy đủ đồng tác giả (`RevisionCoAuthorsBadge`) mà không đẩy người khác ra khỏi trang.

### Nếu nhiều người đang cùng sửa và tôi chỉ muốn hủy phần sửa của riêng mình thì sao?
Khi có từ 2 người trở lên đang cùng chỉnh sửa, bấm **Hủy sửa đổi của tôi**. WikiHub sử dụng `Y.UndoManager` trên cả tiêu đề và nội dung để chỉ hoàn tác phần thay đổi chưa xuất bản của riêng bạn, giữ nguyên công sức của đồng nghiệp và gửi thông báo nhẹ để cả nhóm nắm được.

### Quản trị viên có tắt được chế độ đồng chỉnh sửa không? Còn chế độ nguồn Markdown/HTML thì sao?
Quản trị viên có thể bật/tắt toàn cục bằng công tắc `collab_enabled` tại **Quản trị → Cài đặt** (hoặc biến môi trường `WIKIHUB_COLLAB_ENABLED`). Khi sửa một mình, bạn vẫn chuyển đổi tự do sang chế độ nguồn **Markdown / HTML**; tab nguồn chỉ tự động khóa khi có từ 2 người cùng sửa trang để bảo toàn trạng thái CRDT. Xem thêm tại [VI: Hướng dẫn sử dụng](VI-Huong-Dan-Su-Dung#spaces--cộng-tác-trên-trang).

---

## Nhắn tin nội bộ tích hợp

### Tính năng nhắn tin nội bộ hỗ trợ những gì và có tắt được không?
Thành viên đã đăng nhập có thể nhắn tin 1-1 và theo nhóm từ thanh đầu trang, khung chat nổi góc phải hoặc không gian 3 cột `/messages`:
- **Định dạng Markdown & Khối mã nguồn**: Tiêu đề `#`, danh sách, trích dẫn, in đậm/in nghiêng an toàn với `snake_case`, và khối mã nguồn tô màu cú pháp có nút **Sao chép**.
- **Tra cứu tập trung 3 tab**: Cột thông tin phải gom gọn **Ảnh**, **Tệp** và **Liên kết đã chia sẻ** (`Shared links`) trên cùng một hàng tab.
- **Tương tác nhóm nhanh**: Tạo **Bình chọn (Polls)** trực tiếp, chia sẻ thẻ trang Wiki có **Xem nhanh trang** ngay trong chat, nhắc `@tên` hoặc **`@all` / `@everyone`** trong nhóm (xuyên tắt tiếng), và nhấn **`ArrowUp`** trong ô nhập trống để sửa nhanh tin nhắn gần nhất của chính mình trong vòng 5 phút.
- **26 chủ đề hội thoại đồng bộ**: Gồm 4 nhóm (**Cổ điển**, **Thiên nhiên & Tâm trạng**, **Sống động & Pride**, **Lễ hội & Mùa**) có xem trước trực tiếp trong hộp thoại và thanh nhập liệu đồng bộ màu chủ đề.

Quản trị viên có thể bật/tắt tính năng chat trên toàn hệ thống thông qua tùy chọn `chat_enabled`.

---

## Trợ lý AI tùy chọn & Ollama nội bộ (Air-Gapped)

### Mặc định WikiHub có gửi dữ liệu tài liệu ra OpenAI hay bên thứ ba nào không?
**Không.** Trợ lý AI hoàn toàn tùy chọn và ở trạng thái tắt mặc định. Khi chưa cấu hình kết nối tại **Quản trị → Trợ lý AI**, hệ thống không gửi bất kỳ yêu cầu ra ngoài nào và không chạy lập chỉ mục nền.

### Có thể chạy Trợ lý AI trong mạng nội bộ không có Internet (air-gapped) không?
Có. WikiHub hỗ trợ **Ollama tự host** (tích hợp sẵn `ollama-controller` trong Docker Compose cùng mô hình embedding mặc định `bge-m3` trên PostgreSQL `pgvector`). Toàn bộ quá trình tạo vector, tìm kiếm ngữ nghĩa kết hợp, mở rộng Đồ thị tri thức và hỏi đáp RAG diễn ra 100% trên máy chủ nội bộ của doanh nghiệp.

### Trợ lý AI có làm lộ nội dung từ các Space hạn chế quyền không?
Không. Mọi đoạn văn bản, nội dung tệp đính kèm và trang liên quan từ Đồ thị tri thức đều được lọc ở tầng máy chủ bằng `PermissionService.can_view_page` theo đúng tài khoản đang đăng nhập trước khi đưa vào prompt. Mật khẩu/token trong câu trả lời được che thành `[hidden]`, lịch sử chat trình duyệt được mã hóa theo từng người dùng (`WIKIHUB_CHAT_STORAGE_KEY`), và tính năng Tìm kiếm Web tùy chọn (mặc định tắt) luôn loại bỏ email, IP và tên miền nội bộ trước khi gửi truy vấn ngắn ra ngoài. Xem chi tiết tại [AI Assistant and RAG](AI-Assistant-and-RAG).

---

## Bảo mật, 2FA & Phân quyền RBAC

### WikiHub bảo vệ dữ liệu và kiểm soát truy cập như thế nào?
- **Phân quyền RBAC chi tiết**: Space Công khai hoặc Hạn chế với các nhóm quyền `View`, `Add/Edit`, `Delete`, `Delete own`, `Restrictions`, `Move`, `Admin` cho từng người dùng hoặc nhóm. Trang con kế thừa quyền cha hoặc thu hẹp bằng danh sách cho phép riêng; màn hình **Quyền hiệu lực** giúp kiểm tra tức thì quyền thực tế của bất kỳ tài khoản nào.
- **Xác thực & 2FA**: Mật khẩu băm `Argon2id`, JWT xoay vòng refresh token, giới hạn tần suất đăng nhập, quản lý phiên đang hoạt động và **2FA TOTP** (tạo mã QR ngoại tuyến trên trình duyệt kèm 10 mã khôi phục) tích hợp **mã OTP email dự phòng qua SMTP**. Quản trị viên có thể bắt buộc 2FA cho Quản trị viên hoặc Toàn bộ người dùng.
- **Phòng thủ nhiều lớp**: Xác thực JSON Tiptap theo danh sách cho phép (lọc HTML bằng `nh3`), kiểm tra tệp tải lên theo MIME + magic bytes (chặn `.svg`, `.html`, `.js`), tái xác thực JWT/phiên định kỳ mỗi 30 giây trên luồng WebSocket & SSE, chống SSRF khi tải xem trước liên kết và ghi **Nhật ký kiểm toán (Audit logs)**. Xem thêm tại [VI: Quản trị & Triển khai](VI-Quan-Tri-va-Trien-Khai) và [Permissions and Security](Permissions-and-Security).

---

## Sao lưu, Khôi phục & Nâng cấp

### Cơ chế sao lưu và khôi phục an toàn hoạt động ra sao?
Trong **Quản trị → Sao lưu** (`:backup`), bạn có thể tải **Bản sao lưu đầy đủ (`.zip`)** chứa người dùng, nhóm, Spaces, trang, lịch sử phiên bản, mẫu trang, phân quyền, cài đặt, tệp đính kèm và ảnh đại diện (mặc định loại trừ mật khẩu băm/bí mật 2FA; không bao giờ xuất khóa API AI). Bạn cũng có thể hẹn lịch **Sao lưu tự động định kỳ** kèm giới hạn số bản lưu giữ. Khi khôi phục, bước **Xem trước (Preview)** luôn kiểm tra mã băm SHA-256, chống path traversal/symlink và cho xem trước xung đột Space trước khi áp dụng.

### Nâng cấp lên phiên bản WikiHub mới như thế nào?
Hãy tạo bản sao lưu trước khi nâng cấp, sau đó cập nhật phiên bản image hoặc Helm Chart:
- **Docker Compose**: Đổi `WIKIHUB_IMAGE_TAG` trong tệp `.env` rồi chạy `docker compose -f docker-compose.release.yml pull && docker compose -f docker-compose.release.yml up -d`. Container `migrate` sẽ tự động chạy `alembic upgrade head` trước khi khởi động `backend` và `worker`.
- **Kubernetes Helm**: Chạy `helm upgrade wiki-hub oci://ghcr.io/quanblue/charts/wiki-hub --version <phiên-bản-mới> -n wikihub -f values-prod.yaml`.

Bạn muốn đối chiếu WikiHub với các nền tảng khác? Xem ngay [So sánh đối thủ](VI-So-Sanh), [Hướng dẫn sử dụng](VI-Huong-Dan-Su-Dung) hoặc [Quản trị & Triển khai](VI-Quan-Tri-va-Trien-Khai).

---

<div align="center">

[← So sánh đối thủ](VI-So-Sanh) &nbsp;|&nbsp; [Quản trị & Triển khai →](VI-Quan-Tri-va-Trien-Khai) &nbsp;|&nbsp; [FAQ (English)](FAQ)

</div>
