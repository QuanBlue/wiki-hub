<div align="center">

<img src="assets/social-preview.png" alt="WikiHub: giải pháp mã nguồn mở tự host thay thế Confluence và Notion" width="100%">

# WikiHub

**Giải pháp mã nguồn mở, tự host thay thế Confluence và Notion.**<br>
Spaces, trang phân cấp, đồng chỉnh sửa thời gian thực, trình soạn thảo phong phú có lịch sử phiên bản, tệp đính kèm, nhập dữ liệu từ Confluence, xuất tài liệu ngoại tuyến, nhắn tin nội bộ thời gian thực và trợ lý AI tùy chọn — tất cả trên hạ tầng do bạn kiểm soát.<br>
Không tính phí theo người dùng. Không bị ràng buộc nhà cung cấp.

[![Stars](https://img.shields.io/github/stars/QuanBlue/wiki-hub?color=f6cf8f)](https://github.com/QuanBlue/wiki-hub/stargazers)
[![Forks](https://img.shields.io/github/forks/QuanBlue/wiki-hub)](https://github.com/QuanBlue/wiki-hub/network/members)
[![Release](https://img.shields.io/github/v/release/QuanBlue/wiki-hub)](https://github.com/QuanBlue/wiki-hub/releases/latest)
[![Last Commit](https://img.shields.io/github/last-commit/QuanBlue/wiki-hub)](https://github.com/QuanBlue/wiki-hub/commits/master)
[![License](https://img.shields.io/badge/license-Apache--2.0-0a64d8)](LICENSE)
[![Artifact Hub](https://img.shields.io/endpoint?url=https://artifacthub.io/badge/repository/wiki-hub)](https://artifacthub.io/packages/search?repo=wiki-hub)
![Python](https://img.shields.io/badge/Python-3.12-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-0.141-009688?logo=fastapi&logoColor=white)
![Next.js](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)

[English](README.md) · **Tiếng Việt** · **[Website](https://wikihub.thanhquan.dev/vi/)** · **[Wiki](https://github.com/QuanBlue/wiki-hub/wiki/VI-Trang-Chu)** · [Artifact Hub](https://artifacthub.io/packages/helm/wiki-hub/wiki-hub) · [Demo & Ảnh chụp](docs/demo) · [Hướng dẫn sử dụng](docs/user-guide.md) · [Issues](https://github.com/QuanBlue/wiki-hub/issues)<br>
[So sánh](https://wikihub.thanhquan.dev/vi/so-sanh/) · [Thay thế Confluence](https://wikihub.thanhquan.dev/vi/thay-the-confluence/) · [Thay thế Notion](https://wikihub.thanhquan.dev/vi/thay-the-notion/)

<p align="center">
  <img src="docs/demo/assets/demo-editor.gif" alt="Demo WikiHub: đăng nhập, mở Space và trang, chỉnh sửa bằng slash menu và lưu" width="800">
</p>

</div>

## Vì sao chọn WikiHub

- **Tự host & miễn phí.** Mã nguồn mở Apache-2.0, không tính phí theo từng tài khoản; toàn bộ tri thức của đội ngũ nằm trên hạ tầng của bạn.
- **Triển khai một lệnh với Docker.** `./scripts/run.sh` tự tạo `.env`, tự xử lý xung đột cổng, chạy migration, khởi tạo tài khoản admin và dựng toàn bộ hệ thống.
- **Đồng chỉnh sửa thời gian thực.** Nhiều người cùng sửa một trang qua Yjs CRDT trên WebSockets và Redis Pub/Sub — đồng bộ tiêu đề và nội dung trực quan, nhãn hiện diện `Đang xem` (`Viewing`) và `Đang sửa` (`Editing`) tách biệt, lưu vị trí con trỏ cuối cùng của đồng nghiệp, nhảy thẳng tới con trỏ, **Hủy chỉnh sửa của tôi** theo từng người, bản nháp dùng chung → **Xuất bản** ghi nhận đồng tác giả, cùng công tắc `collab_enabled` cho quản trị viên.
- **Di chuyển từ Confluence mượt mà.** Nhập trực tiếp bản xuất XML hoặc HTML từ Confluence thành Spaces và Pages có cấu trúc kèm báo cáo tiến độ, hoặc xuất ngược sang Confluence XML, Markdown, HTML, PDF hay Word.
- **Nhắn tin nội bộ tích hợp sẵn.** Trò chuyện 1-1 và theo nhóm theo thời gian thực ngay từ thanh đầu trang, khung chat nổi, thẻ hồ sơ hoặc màn hình `/messages` — hỗ trợ Markdown & khối mã tô màu cú pháp, bình chọn (polls), bộ chọn emoji đầy đủ có tìm kiếm, xem nhanh trang Wiki ngay trong chat, tab `Liên kết đã chia sẻ` cùng Ảnh & Tệp, `@mention` và nhắc nhóm `@all`/`@everyone`, phím `ArrowUp` sửa nhanh trong 5 phút, thông báo desktop, xem trước liên kết và 26 chủ đề hội thoại đồng bộ thuộc 4 nhóm.
- **Phân quyền chi tiết.** Space Công khai hoặc Hạn chế, phân quyền theo người dùng/nhóm, kế thừa quyền và danh sách cho phép tới từng trang, kèm màn hình *Quyền hiệu lực*.
- **Bảo mật tích hợp sẵn.** Mật khẩu Argon2id, JWT xoay vòng refresh token, xác thực 2 bước TOTP kèm mã khôi phục và mã OTP email dự phòng, chế độ admin xem thay tài khoản có ghi nhật ký kiểm toán, kiểm tra tệp tải lên theo MIME/magic bytes, bảo vệ nhắn tin chống SSRF và tái xác thực phiên/quyền liên tục trên WebSocket đồng chỉnh sửa.
- **Trợ lý AI tùy chọn (tự kết nối endpoint).** Kết nối bất kỳ API tương thích OpenAI nào để hỏi đáp có trích dẫn, trò chuyện nhiều lượt, tạo trang nháp, tóm tắt TL;DR, dịch thuật và tìm kiếm ngữ nghĩa kết hợp (hỗ trợ Ollama tự host). Không tốn tài nguyên khi tắt.
- **Song ngữ Anh & Việt.** Chuyển ngôn ngữ ngay trên thanh công cụ không cần tải lại trang, 18 mẫu trang EN/VI có sẵn và tìm kiếm không phân biệt dấu.

## Tính năng

**Tri thức & soạn thảo**

- [Spaces & trang phân cấp](docs/demo#a-page-rendered): cây trang đa cấp, kéo thả di chuyển, đánh dấu yêu thích và Thùng rác có thể khôi phục
- [Đồng chỉnh sửa thời gian thực](docs/demo#real-time-collaborative-editing): đồng bộ Yjs CRDT trên WebSockets (`pycrdt`) cho cả tiêu đề và nội dung trực quan, nhãn hiện diện `Đang xem` (`Viewing`) & `Đang sửa` (`Editing`) tách biệt, con trỏ phân màu theo thành viên lưu vị trí cuối cùng kèm nhãn tên tự ẩn, ảnh đại diện thanh hiện diện bấm **Nhảy tới con trỏ**, nút **Hủy chỉnh sửa của tôi** (`Discard my edits`) theo từng người khi đồng chỉnh sửa, đệm chỉnh sửa khi mất mạng kèm khóa an toàn trước khi đồng bộ xong, và tự khóa chế độ nguồn Markdown/HTML khi có nhiều người cùng sửa
- [Trình soạn thảo phong phú](docs/demo#editing-a-page): Tiptap WYSIWYG với lệnh `/`, bảng (chổi sao chép định dạng, viền bảng, cố định tiêu đề bảng, menu chuột phải), menu chuột phải trên ảnh, khối mã nguồn, callout, toggle, thuộc tính trang, báo cáo trang con và chế độ mã nguồn Markdown/HTML khi sửa một mình
- **Chế độ trình chiếu (Presentation)**: gõ `:present` để biến trang bất kỳ thành bộ slide toàn màn hình ngay trên wiki
- **Mẫu trang (Templates)**: 18 mẫu EN/VI dựng sẵn, mẫu toàn hệ thống & theo Space, lưu bất kỳ trang nào thành mẫu chỉ với một cú nhấp
- [Lịch sử phiên bản & bản nháp](docs/demo#drafts--recovery): bản chụp bất biến kèm so sánh trực quan và khôi phục không mất lịch sử mới hơn, ghi nhận đồng tác giả (`RevisionCoAuthorsBadge`), bản nháp cá nhân tự động lưu khi sửa một mình và bản nháp dùng chung được duy trì cho tới khi Xuất bản
- **Bình luận**: trả lời theo luồng, `@mention` có thông báo, lượt thích và bộ lọc thảo luận
- **Tệp đính kèm & chỉnh sửa Office**: ảnh, video (phụ đề & PiP), PDF và chỉnh sửa trực tiếp Word/Excel/PowerPoint qua ONLYOFFICE

**Nhắn tin nội bộ (thời gian thực)**

- [Trò chuyện 1-1 & nhóm](docs/demo#real-time-team-messaging): mở nhanh từ biểu tượng Messenger trên thanh đầu trang (`MessageCircleMore`), khung chat nổi góc phải (thu gọn thành bong bóng ảnh đại diện, tô sáng khung đang hoạt động, menu cài đặt mở ra bên trái), thẻ hồ sơ thành viên, lệnh `:messages` hoặc giao diện 3 cột `/messages` (tạo nhóm, ảnh đại diện nhóm, đổi tên, quản lý thành viên và chuyển trưởng nhóm an toàn khi rời nhóm)
- **Markdown, bình chọn (Polls), tệp, liên kết & xem nhanh trang Wiki**: hiển thị Markdown & khối mã tô màu cú pháp kèm nút sao chép trong chat, tạo bình chọn một hoặc nhiều lựa chọn với cập nhật tức thì (menu `+` → *Tạo cuộc thăm dò ý kiến*), đính kèm nhiều ảnh/tệp tối đa 5 MB (chọn tệp, kéo-thả trên toàn khung chat, dán `Ctrl+V`, xem ảnh phóng to/thu nhỏ, tab *Ảnh* / *Tệp* / *Liên kết* — `Shared links`), thẻ xem trước liên kết an toàn chống SSRF và thẻ trang Wiki kiểm tra quyền kèm **hộp thoại xem nhanh ngay trong chat** (`WikiPageQuickViewDialog`)
- **Bộ chọn emoji đầy đủ, `@mention`, `@all` & tương tác**: chọn emoji phân loại có ô tìm kiếm và mục dùng gần đây (`ChatEmojiPicker` dùng `emojibase-data`) cho cả soạn tin lẫn thả cảm xúc; `@mention` và nhắc nhóm `@all`/`@everyone` gợi ý thành viên kèm thông báo xuyên chế độ tắt tiếng và nhấn mở nhanh hồ sơ; nhấn `ArrowUp` khi khung soạn trống để sửa nhanh tin nhắn gần nhất trong vòng 5 phút; thông báo desktop OS trên cả chuông thông báo hệ thống lẫn chat; emoji lớn 1–3 ký tự; trả lời trích dẫn và nhảy tới tin gốc; ghim nhiều tin (tối đa 50); chuyển tiếp nhiều đích (tối đa 10); sửa/thu hồi; trạng thái trực tuyến, đang gõ và thời điểm `đã xem`
- **26 chủ đề hội thoại đồng bộ, biệt danh & kiểm soát quản trị**: 26 chủ đề hội thoại đồng bộ thuộc 4 nhóm (Classic, Nature & Mood, Vibrant & Pride, Festivals & Seasons) kèm xem trước trực tiếp trong hộp thoại và thanh soạn tin đồng bộ chủ đề ở cả chế độ sáng/tối, tiêu đề chat theo hiệu ứng chào mừng của đối phương, biệt danh riêng từng cuộc trò chuyện, tắt thông báo linh hoạt, công tắc `chat_enabled` và tăng cường bảo mật SSE/tải lên

**Tìm kiếm, nhập & xuất dữ liệu**

- [Tìm kiếm & lệnh nhanh](docs/demo#global-search-shortcuts--commands): `Ctrl`/`⌘`+`K` tìm không phân biệt dấu, ưu tiên xếp người dùng, màn hình **Đi tới**, bài Trợ giúp, Space và trang khớp tiêu đề lên trước nhóm *Tìm thấy trong nội dung trang*, cùng các `:lệnh` (`:help`, `:trash`, `:messages`, `:present`, `:chat`, `:ask`)
- **Nhập tài liệu hàng loạt**: nhập Word, PDF, Excel, CSV, HTML, Markdown, EPUB, ODT, RTF hoặc liên kết Google Docs/Sheets chia sẻ, tùy chọn rà soát & dịch bằng AI
- [Nhập & xuất Confluence](docs/demo#backup--migration): nhập Space XML/HTML kèm báo cáo macro chưa hỗ trợ; xuất định dạng XML Confluence Data Center
- **Xuất ngoại tuyến**: xuất một trang, nhánh trang, cả Space hoặc toàn bộ hệ thống ra gói ZIP Markdown/HTML, PDF hoặc Word (`.docx`)

**Trợ lý AI (tùy chọn)**

- [Hỏi đáp & trò chuyện có trích dẫn](docs/demo#ai-features): chat streaming nhiều lượt dựa trên trang bạn có quyền đọc và tệp đính kèm, tùy chọn tìm kiếm web và thực thi tác vụ sau khi xác nhận
- **Công cụ đọc & viết**: tóm tắt TL;DR một chạm, *Tạo trang bằng AI*, trợ lý `Ctrl`+`Space` ngay trong trình soạn thảo, giải thích/dịch đoạn bôi đen, gợi ý nhãn và trang liên quan
- **Đồ thị tri thức & sức khỏe nội dung**: bản đồ trang liên quan, phát hiện trang lỗi thời, liên kết hỏng, trang mồ côi, trùng lặp và danh sách câu hỏi chưa có lời giải
- **Tìm kiếm kết hợp & ngữ nghĩa**: kết hợp từ khóa và vector qua endpoint tương thích OpenAI hoặc Ollama tự host quản lý ngay trên giao diện

**Quản trị & không gian làm việc**

- [Phân quyền & xác thực](docs/demo#permissions--access-control): RBAC, Quyền hiệu lực, TOTP & email OTP 2FA, xem thay tài khoản có kiểm toán và nhật ký hệ thống
- [Sao lưu & vận hành](docs/demo#backup--migration): sao lưu định kỳ hỗ trợ tiếp tục khi gián đoạn, giám sát máy chủ/container chỉ đọc, thống kê sử dụng, gửi mail SMTP, theo dõi dung lượng file chat (`chat_attachment`, `chat_avatar`), bật/tắt đồng chỉnh sửa (`collab_enabled`) và nhắn tin (`chat_enabled`) toàn hệ thống, và trình theo dõi sự cố (hỗ trợ xuất Word)
- [Giao diện & cá nhân hóa](docs/demo#theme--branding): tùy biến bảng màu & logo, chỉnh sửa trang đăng nhập EN/VI, thông báo hệ thống, trạng thái cá nhân, hiệu ứng chào mừng và [hiệu ứng lễ hội](docs/demo#seasonal-effects--festivals)

<table>
  <tr>
    <td><img src="docs/demo/assets/screenshot-page.png" alt="Trang wiki hoàn chỉnh với mục lục và thanh điều hướng"></td>
    <td><img src="docs/demo/assets/screenshot-search.png" alt="Tìm kiếm toàn cục và lệnh nhanh Ctrl+K"></td>
  </tr>
  <tr>
    <td><img src="docs/demo/assets/screenshot-collab.png" alt="Đồng chỉnh sửa thời gian thực với con trỏ phân màu và thanh hiện diện"></td>
    <td><img src="docs/demo/assets/screenshot-messages.png" alt="Không gian nhắn tin 3 cột với bình chọn, thẻ trang Wiki và 26 chủ đề hội thoại đồng bộ"></td>
  </tr>
  <tr>
    <td><img src="docs/demo/assets/screenshot-permissions.png" alt="Phân quyền Space, trang và Quyền hiệu lực"></td>
    <td><img src="docs/demo/assets/screenshot-festival-home.png" alt="Trang chủ WikiHub với hiệu ứng lễ hội theo mùa"></td>
  </tr>
</table>

**[Xem chi tiết toàn bộ tính năng và ảnh chụp màn hình →](docs/demo)**

## So sánh nhanh

| Tiêu chí | WikiHub | Confluence | Notion | Outline | BookStack |
|---|---|---|---|---|---|
| Giấy phép & tự host | **Apache-2.0, tự host** | Độc quyền (Cloud / DC) | Độc quyền (chỉ Cloud) | BSL 1.1 (source-available) | MIT, tự host |
| Phí theo người dùng | **Miễn phí ($0)** | Trả phí theo seat | Trả phí theo seat | Trả phí cho Enterprise SSO/audit | Miễn phí ($0) |
| Đồng chỉnh sửa thời gian thực | **Có (Yjs CRDT)** | Có | Có | Có | Không (khóa chỉnh sửa) |
| Nhắn tin nội bộ tích hợp | **Có (1-1, nhóm, poll, chủ đề)** | Không | Không | Không | Không |
| Nhập/xuất Confluence XML/HTML | **Nhập + xuất DC XML** | Gốc | Nhập một phần | Nhập Markdown/Notion | Không |
| Xuất ngoại tuyến (PDF / Word / MD) | **Trang, nhánh, Space, toàn bộ** | PDF / Word / XML | PDF / HTML / MD | MD / HTML / PDF | PDF / HTML / MD |
| AI tùy chọn / Ollama nội bộ | **Có (không tốn tài nguyên khi tắt)** | Gói AI Cloud trả phí | Gói AI Cloud trả phí | Không tích hợp RAG | Không |
| Triển khai | **Docker Compose & K8s Helm** | Cloud / DC | Chỉ Cloud | Docker | Docker / PHP |

Xem bảng so sánh đầy đủ tại **[wikihub.thanhquan.dev/vi/so-sanh](https://wikihub.thanhquan.dev/vi/so-sanh/)**, trang **[Thay thế Confluence](https://wikihub.thanhquan.dev/vi/thay-the-confluence/)**, **[Thay thế Notion](https://wikihub.thanhquan.dev/vi/thay-the-notion/)**, hoặc **[So sánh trên GitHub Wiki](https://github.com/QuanBlue/wiki-hub/wiki/VI-So-Sanh)**.

## Câu hỏi thường gặp (FAQ)

<details>
<summary><strong>WikiHub có miễn phí hoàn toàn cho doanh nghiệp tự host không?</strong></summary>

Có. WikiHub phát hành theo [Giấy phép Apache-2.0](LICENSE), không giới hạn số lượng người dùng, không khóa tính năng trả phí và không thu thập dữ liệu telemetry. Bạn có thể tự host cho cá nhân, đội nhóm hoặc doanh nghiệp.
</details>

<details>
<summary><strong>Tôi có thể di chuyển dữ liệu từ Confluence XML/HTML sang WikiHub không?</strong></summary>

Có. WikiHub nhập trực tiếp gói xuất Space dạng XML và HTML từ Confluence thành cấu trúc Spaces/Pages kèm tệp đính kèm và báo cáo macro chưa hỗ trợ. Bạn cũng có thể xuất ngược sang Confluence Data Center XML, Markdown, HTML, PDF hoặc Word (`.docx`).
</details>

<details>
<summary><strong>Đồng chỉnh sửa thời gian thực hoạt động như thế nào?</strong></summary>

Nhiều thành viên có thể cùng chỉnh sửa một trang qua Yjs CRDT trên WebSockets (`pycrdt`) và Redis Pub/Sub. Hệ thống đồng bộ cả tiêu đề lẫn nội dung, tách riêng nhãn `Đang xem` và `Đang sửa`, giữ vị trí con trỏ cuối của đồng nghiệp, hỗ trợ **Hủy chỉnh sửa của tôi** và ghi nhận đầy đủ đồng tác giả khi Xuất bản.
</details>

<details>
<summary><strong>WikiHub có tích hợp sẵn nhắn tin nội bộ không?</strong></summary>

Có. Thành viên có thể trò chuyện 1-1 hoặc theo nhóm từ thanh đầu trang, khung chat nổi hoặc `/messages` với Markdown & khối mã, bình chọn, tab Ảnh/Tệp/Liên kết, xem nhanh trang Wiki trong chat, nhắc nhóm `@all`/`@everyone`, sửa nhanh bằng `ArrowUp` và 26 chủ đề hội thoại đồng bộ. Quản trị viên có thể bật/tắt bằng `chat_enabled`.
</details>

<details>
<summary><strong>Có thể chạy WikiHub hoàn toàn nội bộ (air-gapped) hoặc dùng Ollama không?</strong></summary>

Có. Trợ lý AI hoàn toàn tùy chọn và không tốn tài nguyên khi tắt. Khi bật, bạn có thể kết nối bất kỳ endpoint tương thích OpenAI nào hoặc chạy Ollama tự host trong mạng nội bộ để hỏi đáp có trích dẫn, tóm tắt, dịch thuật và tìm kiếm ngữ nghĩa.
</details>

<details>
<summary><strong>Triển khai WikiHub bằng Docker Compose hay Kubernetes Helm như thế nào?</strong></summary>

Chạy `./scripts/run.sh` (hoặc `docker compose -f docker-compose.release.yml up -d` với image dựng sẵn trên GHCR) trên một máy chủ, hoặc cài đặt trên Kubernetes bằng Helm chart đã ký số (`oci://ghcr.io/quanblue/charts/wiki-hub`) với PostgreSQL, Redis và S3/MinIO đi kèm hoặc dùng dịch vụ ngoài.
</details>

Xem thêm tại **[Câu hỏi thường gặp trên GitHub Wiki](https://github.com/QuanBlue/wiki-hub/wiki/VI-Cau-Hoi-Thuong-Gap)**.

## Bắt đầu nhanh

Yêu cầu **Docker 24+** và **Docker Compose v2**.

```bash
./scripts/run.sh --dev   # môi trường phát triển (hot reload)
./scripts/run.sh         # bản dựng tương đương production
```

Chạy `./scripts/run.sh --help` để xem toàn bộ cờ hỗ trợ (`--fresh`, `--rebuild`, `--no-build`, `--logs`, `--stop`).

| Dịch vụ | Địa chỉ mặc định |
|---|---|
| Giao diện web (Frontend) | http://localhost:3000 |
| Tài liệu API (Swagger / ReDoc) | http://localhost:8000/docs · `/redoc` |
| Kiểm tra trạng thái (Health / Ready) | http://localhost:8000/health · `/ready` |
| MinIO console | http://localhost:9001 |

### Triển khai bằng image dựng sẵn

Image `linux/amd64` được phát hành lên GHCR (`ghcr.io/quanblue/wiki-hub-backend` và `ghcr.io/quanblue/wiki-hub-frontend`): các tag release `vX.Y.Z` xuất bản các tag phiên bản cùng `latest` (chỉ bản ổn định), còn các commit lên `master` xuất bản `edge` và `sha-<short>`. Trên máy chủ không cần mã nguồn, chỉ cần sao chép [`docker-compose.release.yml`](docker-compose.release.yml) và `.env` (từ [`.env.example`](.env.example)), cấu hình các khóa bí mật, `WIKIHUB_ENV=production`, `WIKIHUB_CORS_ORIGINS` và `NEXT_PUBLIC_ONLYOFFICE_DOCUMENT_SERVER_URL`, rồi chạy:

```bash
docker compose -f docker-compose.release.yml pull
docker compose -f docker-compose.release.yml up -d
```

### Triển khai trên Kubernetes (Helm & Artifact Hub)

Helm chart đóng gói sẵn toàn bộ hệ thống (Backend, Worker, Migrate Job, Frontend, PostgreSQL `pgvector`, Redis, MinIO và hỗ trợ dùng DB/Redis/S3 ngoài) được phát hành lên GHCR và [Artifact Hub](https://artifacthub.io/packages/helm/wiki-hub/wiki-hub):

```bash
helm install wiki-hub oci://ghcr.io/quanblue/charts/wiki-hub \
  -n wikihub --create-namespace
```

Xem thêm hướng dẫn Ingress, TLS, ONLYOFFICE và DB ngoài tại [Wiki Tiếng Việt](https://github.com/QuanBlue/wiki-hub/wiki/VI-Quan-Tri-va-Trien-Khai) hoặc [`deploy/helm/wiki-hub/README.md`](deploy/helm/wiki-hub/README.md).

## Phát triển cục bộ

Chạy ứng dụng trực tiếp ngoài Docker (cần Python 3.12+ và Node.js 20+):

```bash
make deps              # chỉ chạy postgres + redis + minio trong Docker
make install           # tạo môi trường ảo cho backend
make install-frontend  # cài đặt thư viện frontend

make dev-backend       # http://localhost:8000
make dev-worker        # worker xử lý tác vụ nền
make dev-frontend      # http://localhost:3000
```

### Migration & kiểm thử

```bash
make migrate                        # áp dụng migration Alembic (trong Docker)
make migration m="add page labels"  # tạo file migration mới
make seed                           # khởi tạo tài khoản admin và dữ liệu mẫu

./scripts/test.sh                   # chạy toàn bộ test + báo cáo coverage
./scripts/test.sh --unit            # chạy nhanh unit test (không cần DB)
make check                          # lint, typecheck và test
make e2e                            # kiểm thử end-to-end với Playwright
```

## Tech Stack

| Tầng | Công nghệ |
|---|---|
| Backend | Python 3.12 · FastAPI · Pydantic v2 · SQLAlchemy 2 (async) · Alembic · `pycrdt` · SSE & WebSockets · structlog |
| Frontend | Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS v4 · Radix UI · TanStack Query · Yjs (`yjs`) |
| Trình soạn thảo & Tài liệu | Tiptap 3 · CodeMirror 6 · Yjs CRDT · Mermaid · ONLYOFFICE Document Server · Pandoc · PyMuPDF · openpyxl · python-docx |
| Dữ liệu & Lưu trữ | PostgreSQL 16 (full-text search) · Redis 7 (collab/chat pub/sub, cache) · arq (tác vụ nền) · MinIO / S3 |
| Xác thực & Bảo mật | Argon2id · JWT (xoay vòng refresh token) · TOTP & email OTP 2FA · bộ lọc HTML `nh3` |
| AI (tùy chọn) | Mọi endpoint chat & embedding tương thích OpenAI · Ollama tự host |
| Kiểm thử & Triển khai | pytest · Vitest · Playwright · Ruff · mypy · ESLint · Docker Compose · Kubernetes Helm |

## Tài liệu

| Tài liệu | Nội dung |
|---|---|
| [GitHub Wiki (EN & VI)](https://github.com/QuanBlue/wiki-hub/wiki/VI-Trang-Chu) | Bộ tài liệu Wiki đầy đủ (mã nguồn tại [`docs/wiki/`](docs/wiki/)) |
| [`deploy/helm/wiki-hub/`](deploy/helm/wiki-hub/README.md) | Helm chart Kubernetes & cấu hình Artifact Hub |
| [`docs/demo/`](docs/demo) | Tham quan toàn bộ tính năng qua ảnh chụp và GIF |
| [`docs/user-guide.md`](docs/user-guide.md) | Hướng dẫn sử dụng WikiHub chi tiết (Tiếng Việt) |
| [`docs/architecture.md`](docs/architecture.md) | Thiết kế hệ thống và cấu trúc module |
| [`docs/knowledge-graph-and-rag.md`](docs/knowledge-graph-and-rag.md) | Tìm kiếm, đồ thị tri thức và cơ chế truy xuất AI |
| [`docs/development.md`](docs/development.md) | Quy trình làm việc và quy ước phát triển |
| [`docs/design-system.md`](docs/design-system.md) | Hệ thống thiết kế và token giao diện |
| [`docs/licensing.md`](docs/licensing.md) | Thông tin bản quyền thư viện bên thứ ba |
| [`docs/adr/`](docs/adr/) | Ghi chép các quyết định kiến trúc (ADR) |

## Đóng góp & Bảo mật

Mọi đóng góp về báo lỗi, tài liệu, bản dịch và mã nguồn đều được chào đón:

- Đọc [`CONTRIBUTING.md`](CONTRIBUTING.md) để xem hướng dẫn cài đặt cục bộ, kiểm thử (`make check`, `./scripts/test.sh --unit`) và quy trình tạo Pull Request.
- Tuân thủ [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md) khi tham gia thảo luận trong cộng đồng.
- Phát hiện lỗ hổng bảo mật? Vui lòng báo cáo riêng tư theo hướng dẫn trong [`SECURITY.md`](SECURITY.md) thay vì mở issue công khai.

## Giấy phép

WikiHub là phần mềm mã nguồn mở phát hành theo [Giấy phép Apache-2.0](LICENSE).

WikiHub là dự án độc lập, không liên kết, không được tài trợ hay xác nhận bởi Atlassian hoặc Notion Labs, Inc. "Confluence" và "Notion" là nhãn hiệu của chủ sở hữu tương ứng và chỉ được nhắc tới nhằm mục đích so sánh và tương thích định dạng nhập/xuất.

Nếu WikiHub giúp ích cho đội ngũ của bạn, hãy tặng một ⭐ trên GitHub nhé!

## Star History

<a href="https://www.star-history.com/?repos=QuanBlue%2Fwiki-hub&type=date&legend=top-left">
 <picture>
   <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/chart?repos=QuanBlue/wiki-hub&type=date&theme=dark&legend=top-left" />
   <source media="(prefers-color-scheme: light)" srcset="https://api.star-history.com/chart?repos=QuanBlue/wiki-hub&type=date&legend=top-left" />
   <img alt="Star History Chart" src="https://api.star-history.com/chart?repos=QuanBlue/wiki-hub&type=date&legend=top-left" />
 </picture>
</a>

---

<div align="center">

GitHub [@QuanBlue](https://github.com/QuanBlue) · Email [quannguyenthanh558@gmail.com](mailto:quannguyenthanh558@gmail.com)

</div>
