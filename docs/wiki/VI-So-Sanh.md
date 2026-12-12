# So sánh WikiHub với Confluence, Notion, Outline và BookStack

> Đánh giá khách quan, toàn diện giữa **WikiHub** (nền tảng **wiki nội bộ mã nguồn mở** tự host) với **Atlassian Confluence**, **Notion**, **Outline** và **BookStack** về chi phí, bảo mật on-premise, đồng chỉnh sửa thời gian thực, nhập dữ liệu Confluence, tích hợp Office, chat nội bộ, trợ lý AI/Ollama và vận hành Docker/Kubernetes.

**Ngôn ngữ:** [English (Comparison)](Comparison) · **Tiếng Việt** · **Trang web:** [wikihub.thanhquan.dev/vi](https://wikihub.thanhquan.dev/vi/) · [Bảng so sánh web](https://wikihub.thanhquan.dev/vi/so-sanh/) · [Thay thế Confluence](https://wikihub.thanhquan.dev/vi/thay-the-confluence/) · [Thay thế Notion](https://wikihub.thanhquan.dev/vi/thay-the-notion/)

**Trên trang này:** [Bảng so sánh nhanh](#bảng-so-sánh-nhanh) · [Phân tích chuyên sâu theo tiêu chí](#phân-tích-chuyên-sâu-theo-tiêu-chí) · [Khi nào nên chọn công cụ nào?](#khi-nào-nên-chọn-công-cụ-nào) · [Lộ trình chuyển sang WikiHub](#lộ-trình-chuyển-sang-wikihub)

---

## Bảng so sánh nhanh

| Tiêu chí | **WikiHub** | **Confluence** | **Notion** | **Outline** | **BookStack** |
|---|---|---|---|---|---|
| **Giấy phép & Chi phí** | **Apache-2.0** (miễn phí, không giới hạn người dùng) | Thương mại (tính phí theo seat Cloud / Data Center) | Độc quyền SaaS (tính phí theo seat) | BSL 1.1 (source-available, Cloud có phí) | **MIT** (miễn phí, mã nguồn mở) |
| **Tự host & Bảo mật on-premise** | **Ưu tiên hàng đầu** (Docker Compose & Helm, hỗ trợ air-gapped) | Chỉ Data Center (mức sàn chi phí doanh nghiệp cao) | Không (chỉ Cloud SaaS) | Có (bắt buộc cấu hình OIDC/SSO ngoài) | Có (PHP/MySQL gọn nhẹ) |
| **Đồng chỉnh sửa thời gian thực** | **Yjs CRDT** (`pycrdt` + WebSockets, con trỏ màu, Hủy sửa đổi theo từng người, bản nháp chung → Xuất bản) | Có sẵn | Có sẵn (theo block) | Có sẵn (Yjs) | Khóa từng người sửa (không CRDT đồng thời) |
| **Nhập dữ liệu Confluence** | **Hỗ trợ gốc XML/HTML phân mảnh tiếp tục được**, báo cáo macro + xuất Confluence DC 8.x/9.x XML | Gốc | Công cụ nhập Cloud (hạn chế macro) | Hạn chế / thiên về Markdown | Không có trình nhập XML Confluence gốc |
| **Chỉnh sửa ONLYOFFICE (`.docx`/`.xlsx`/`.pptx`)** | **Tích hợp sẵn (tùy chọn)** sửa trực tiếp trên trình duyệt | Cần add-on Marketplace trả phí | Xem trước / nhúng liên kết | Chỉ đính kèm / xem trước | Chỉ đính kèm |
| **Nhắn tin nội bộ thời gian thực** | **Tích hợp sẵn chat 1-1 & nhóm** (Markdown/code block, bình chọn, tab Liên kết, `@all`, 26 chủ đề, Xem nhanh Wiki) | Không (dùng kèm Slack/Teams) | Không (chỉ bình luận) | Không (bình luận + Slack) | Không (chỉ bình luận) |
| **Phân quyền RBAC & Quyền hiệu lực** | Space Công khai/Hạn chế, kế thừa theo trang, màn hình **Quyền hiệu lực**, Argon2id, 2FA TOTP + email OTP | Phân quyền sâu (gói doanh nghiệp) | Chia sẻ theo trang (RBAC gói cao) | Phân quyền Collection/Group (SSO ngoài) | Phân quyền theo Role (Shelf/Book/Chapter/Page) |
| **Trợ lý AI & Ollama nội bộ** | **Tùy chọn** OpenAI-compatible hoặc **Ollama tự host** + RAG `pgvector` & Đồ thị tri thức (0 tải khi tắt) | Atlassian Intelligence trả phí (Cloud) | Notion AI trả phí (Cloud) | Không tích hợp gốc | Không tích hợp gốc |
| **Giao diện Tiếng Việt & Tìm kiếm không dấu** | **Chuyển EN/VI tức thì**, tìm không dấu tiếng Việt, 18 mẫu trang EN/VI, 35+ gói lễ hội | Giao diện thiên tiếng Anh | Chưa hỗ trợ giao diện tiếng Việt gốc | Bản dịch cộng đồng | Bản dịch cộng đồng |
| **Triển khai Docker & Kubernetes** | **Docker Compose**, ảnh GHCR, **Helm Chart ký Cosign** trên Artifact Hub | Cloud SaaS / Cụm Data Center | Chỉ Cloud SaaS | Docker / Kubernetes (cần S3 + OIDC) | Docker / PHP + MySQL truyền thống |

---

## Phân tích chuyên sâu theo tiêu chí

### 1. Giải pháp tự host thay thế Confluence & thay thế Notion cho doanh nghiệp

- **Không chi phí theo đầu người**: Với giấy phép **Apache-2.0**, WikiHub loại bỏ hoàn toàn áp lực gia hạn bản quyền theo từng nhân sự khi đội ngũ mở rộng từ 20 lên 500+ thành viên — không khóa tính năng bảo mật hay đồng chỉnh sửa sau gói Enterprise.
- **Bảo mật on-premise & chủ quyền dữ liệu**: Toàn bộ tài liệu, lịch sử phiên bản, tệp đính kèm và tin nhắn nội bộ nằm trọn trong PostgreSQL, Redis và S3/MinIO do doanh nghiệp quản lý, đáp ứng yêu cầu kiểm toán, hạ tầng nội bộ (intranet) hoặc mạng tách biệt (air-gapped) mà Notion Cloud không thể đáp ứng.

### 2. Nhập dữ liệu Confluence trọn vẹn, không khóa chặt vào nhà cung cấp

Khó khăn lớn nhất khi chuyển khỏi Confluence là khối lượng trang lồng nhau và tệp đính kèm lớn. WikiHub xây dựng quy trình chuyển đổi chuyên biệt ([Backup and Migration](Backup-and-Migration)):
- **Tải lên phân mảnh tiếp tục được (Resumable Upload)**: Nhập bản xuất **Confluence XML hoặc HTML** dung lượng lớn với cảnh báo khi tải lại trang và khả năng khôi phục phiên quét nếu gián đoạn.
- **Kiểm tra xung đột & Báo cáo macro**: Rà soát trùng khóa Space trước khi ghi, xử lý chạy nền qua `arq` và liệt kê rõ các macro không tương thích.
- **Đường thoát mở (Zero Lock-in)**: Xuất ngược Space ra **Confluence Data Center 8.x / 9.x XML**, Markdown/HTML ZIP, PDF (headless Chromium) hoặc Word (`.docx` qua Pandoc), đồng thời hỗ trợ **nhập hàng loạt tới 20 tệp** Word, PDF, Excel, Markdown hoặc liên kết Google Docs/Sheets.

### 3. Đồng chỉnh sửa thời gian thực (Yjs CRDT) an toàn cho đội nhóm

WikiHub sử dụng **Yjs CRDT** (`yjs` + `pycrdt`) trên FastAPI WebSockets và Redis Pub/Sub:
- Tách bạch huy hiệu hiện diện **`Đang xem` (`Viewing`)** và **`Đang sửa` (`Editing`)**, kết hợp con trỏ đồng nghiệp bền vững ngay cả khi chuyển tab và nút **Nhảy tới con trỏ**.
- Cơ chế **Bản nháp dùng chung → Xuất bản** đảm bảo người đọc luôn thấy bản phát hành sạch mới nhất, còn mỗi lần **Xuất bản** tạo một phiên bản bất biến ghi nhận đủ đồng tác giả (`RevisionCoAuthorsBadge`).
- Nút **Hủy sửa đổi của tôi** (`Y.UndoManager`) cho phép từng thành viên hoàn tác riêng phần sửa chưa xuất bản của mình khi có nhiều người cùng chỉnh sửa mà không làm mất công đồng nghiệp.

### 4. Nhắn tin nội bộ tích hợp & Chỉnh sửa Office trực tiếp

- **Chat 1-1 & Nhóm ngay trong Wiki**: Trao đổi qua khung chat nổi hoặc không gian 3 cột `/messages` với Markdown & khối mã nguồn có nút sao chép, tab **Ảnh / Tệp / Liên kết đã chia sẻ**, bình chọn trực tiếp, `@all` / `@everyone`, sửa nhanh bằng `ArrowUp` (trong 5 phút), **Xem nhanh trang Wiki** ngay trong hội thoại và **26 chủ đề hội thoại đồng bộ**. Quản trị viên có thể bật/tắt bằng `chat_enabled`.
- **Tích hợp ONLYOFFICE tùy chọn**: Mở và chỉnh sửa trực tiếp tệp đính kèm `.docx`, `.xlsx`, `.pptx` ngay trên trình duyệt mà không cần tải về rồi tải lên lại.

### 5. Bảo mật on-premise, Phân quyền RBAC & Trợ lý AI / Ollama nội bộ

- **Kiểm soát truy cập minh bạch**: Space Công khai/Hạn chế, kế thừa quyền theo cây trang, màn hình **Quyền hiệu lực** để tra cứu tức thì quyền thực tế của từng tài khoản, mật khẩu `Argon2id`, **2FA TOTP kèm mã OTP email dự phòng**, kiểm tra tệp bằng magic bytes và nhật ký kiểm toán ([VI: Quản trị & Triển khai](VI-Quan-Tri-va-Trien-Khai)).
- **AI tùy chọn tôn trọng quyền riêng tư**: Mặc định tắt hoàn toàn (không gọi ra ngoài, không tốn tài nguyên). Khi cần, kết nối endpoint tương thích OpenAI hoặc chạy **Ollama tự host** hoàn toàn nội bộ kết hợp tìm kiếm ngữ nghĩa `pgvector`, RAG luôn kiểm tra quyền `can_view_page` và Đồ thị tri thức ([AI Assistant and RAG](AI-Assistant-and-RAG)).

### 6. Trải nghiệm Tiếng Việt tự nhiên & Triển khai chuẩn DevOps

- **Bản địa hóa đầy đủ EN/VI**: Chuyển ngôn ngữ tức thì không tải lại trang, tìm kiếm không phân biệt dấu tiếng Việt (`tai khoan` tìm ra *tài khoản*) ưu tiên tiêu đề, 18 mẫu trang song ngữ dựng sẵn và 35+ gói hiệu ứng lễ hội (Tết, Trung Thu, 20/11, Giáng Sinh...).
- **Đóng gói sẵn sàng cho Production**: Cài nhanh qua Docker Compose với ảnh GHCR hoặc triển khai cụm Kubernetes bằng **Helm Chart ký Cosign** trên [Artifact Hub](https://artifacthub.io/packages/helm/wiki-hub/wiki-hub).

---

## Khi nào nên chọn công cụ nào?

Mỗi nền tảng đều có thế mạnh riêng tùy theo nhu cầu thực tế của tổ chức:

- **Chọn WikiHub** khi bạn cần một **wiki nội bộ mã nguồn mở (Apache-2.0)**, **tự host thay thế Confluence** hoặc **thay thế Notion cho doanh nghiệp** không giới hạn người dùng, cần nhập dữ liệu Confluence, đồng chỉnh sửa Yjs, chat nội bộ tích hợp, phân quyền RBAC chi tiết, tùy chọn ONLYOFFICE & Ollama nội bộ, hỗ trợ xuất sắc tiếng Việt và triển khai chuẩn Docker/Kubernetes.
- **Chọn Confluence** khi doanh nghiệp đã mua trọn hệ sinh thái **Atlassian Cloud** (gắn chặt với Jira Software, Jira Service Management và nhiều plugin Marketplace trả phí) và không có ràng buộc tự lưu trữ dữ liệu.
- **Chọn Notion** khi đội ngũ ưu tiên mô hình **Cloud SaaS đa năng** xoay quanh cơ sở dữ liệu quan hệ (databases), bảng Kanban/lịch trình no-code và không yêu cầu tự host hay bảo mật on-premise.
- **Chọn Outline** khi bạn cần một kho tài liệu **tối giản thiên về Markdown**, đã có sẵn hạ tầng SSO doanh nghiệp (Google Workspace, Slack, Okta/OIDC) và không cần chat nội bộ, nhập XML Confluence hay chỉnh sửa ONLYOFFICE.
- **Chọn BookStack** khi bạn thích cấu trúc cố định **Sách → Chương → Trang** trên máy chủ PHP/MySQL cực nhẹ, ít RAM và không cần đồng chỉnh sửa thời gian thực (CRDT), nhắn tin tích hợp hay trợ lý AI RAG.

---

## Lộ trình chuyển sang WikiHub

1. **Dùng thử cục bộ trong 2 phút**: Khởi chạy Docker Compose theo [Getting Started](Getting-Started) hoặc xem [Hướng dẫn sử dụng](VI-Huong-Dan-Su-Dung).
2. **Chuyển dữ liệu sẵn có**: Nhập bản xuất XML/HTML Confluence tại **Quản trị → Sao lưu** hoặc nhập hàng loạt tệp Word, PDF, Excel, Markdown, Google Docs ([VI: Quản trị & Triển khai](VI-Quan-Tri-va-Trien-Khai)).
3. **Giải đáp thắc mắc kỹ thuật**: Xem thêm [Câu hỏi thường gặp](VI-Cau-Hoi-Thuong-Gap) trước khi triển khai chính thức.

---

<div align="center">

[← Trang chủ (Tiếng Việt)](VI-Trang-Chu) &nbsp;|&nbsp; [Câu hỏi thường gặp →](VI-Cau-Hoi-Thuong-Gap) &nbsp;|&nbsp; [Comparison (English)](Comparison)

</div>
