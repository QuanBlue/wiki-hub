<div align="center">

<img src="images/logo.svg" alt="WikiHub logo" width="96">

<h1>WikiHub (Tiếng Việt)</h1>

<p><b>Giải pháp mã nguồn mở, tự host thay thế Confluence và Notion.</b></p>

<p><a href="Home"><b>English</b></a> &nbsp;·&nbsp; <b>Tiếng Việt</b> &nbsp;·&nbsp; <a href="https://wikihub.thanhquan.dev/vi/"><b>Trang web chính thức</b></a></p>

<p><a href="VI-Huong-Dan-Su-Dung"><b>Hướng dẫn sử dụng</b></a> &nbsp;·&nbsp; <a href="VI-So-Sanh"><b>So sánh đối thủ</b></a> &nbsp;·&nbsp; <a href="VI-Cau-Hoi-Thuong-Gap"><b>Câu hỏi thường gặp</b></a> &nbsp;·&nbsp; <a href="VI-Quan-Tri-va-Trien-Khai"><b>Quản trị &amp; Triển khai</b></a> &nbsp;·&nbsp; <a href="Installation"><b>Cài đặt Docker &amp; Helm</b></a> &nbsp;·&nbsp; <a href="Releases"><b>Phiên bản</b></a></p>

<img src="images/demo-editor.gif" alt="Demo WikiHub: đăng nhập, mở Space và trang, chỉnh sửa bằng slash menu và lưu" width="800">

</div>

**WikiHub** là nền tảng tài liệu nội bộ tự host dành cho đội ngũ kỹ thuật và doanh nghiệp — không tính phí theo người dùng, toàn bộ dữ liệu và tri thức nằm trên hạ tầng do bạn kiểm soát. Xem thêm tổng quan sản phẩm tại [wikihub.thanhquan.dev/vi](https://wikihub.thanhquan.dev/vi/), [So sánh 5 nền tảng](https://wikihub.thanhquan.dev/vi/so-sanh/), [Thay thế Confluence](https://wikihub.thanhquan.dev/vi/thay-the-confluence/) và [Thay thế Notion](https://wikihub.thanhquan.dev/vi/thay-the-notion/).

## Điểm nổi bật

- **Tổ chức theo Spaces & Cây trang**: Space Công khai hoặc Hạn chế, cây trang đa cấp kéo thả di chuyển, 18 mẫu trang song ngữ EN/VI có sẵn, ghim trang, yêu thích, chế độ trình chiếu `:present`, và Thùng rác khôi phục được.
- **Đồng chỉnh sửa thời gian thực (Yjs CRDT)**: Nhiều người cùng sửa một trang đồng thời qua WebSockets (`pycrdt`, Redis Pub/Sub) với tiêu đề và nội dung trực quan đồng bộ, huy hiệu hiện diện tách biệt `Đang xem` (`Viewing`) và `Đang sửa` (`Editing`), con trỏ phân màu bền vững theo vị trí gần nhất của đồng nghiệp, nhảy nhanh tới con trỏ, nút **Hủy sửa đổi của tôi** theo từng người dùng (hoàn tác qua `Y.UndoManager` mà không mất công của đồng nghiệp kèm thông báo đồng bộ), bản nháp dùng chung → **Xuất bản** ghi nhận đồng tác giả (`RevisionCoAuthorsBadge`) và công tắc `collab_enabled` cho quản trị viên.
- **Trình soạn thảo phong phú & Lịch sử bất biến**: Tiptap 3 WYSIWYG với lệnh `/`, bảng nâng cao (chổi sao chép định dạng, viền bảng, cố định tiêu đề bảng, menu chuột phải), menu chuột phải trên ảnh, khối mã nguồn tô màu cú pháp, sơ đồ Mermaid, chế độ nguồn Markdown/HTML khi sửa một mình, tự động lưu bản nháp cá nhân và lưu toàn bộ lịch sử phiên bản kèm so sánh trực quan.
- **Nhắn tin nội bộ thời gian thực (Direct & Group Chat)**: Trò chuyện 1-1 và theo nhóm từ biểu tượng thanh đầu trang, khung chat nổi góc phải hoặc không gian 3 cột `/messages` — hỗ trợ định dạng Markdown & khối mã nguồn có nút sao chép (an toàn với định danh `snake_case`), bình chọn (polls), tab **Liên kết đã chia sẻ** (`Shared links`) cạnh Ảnh và Tệp trong bảng thông tin, bộ chọn emoji đầy đủ có tìm kiếm, xem nhanh trang Wiki ngay trong chat, `@mention` cá nhân và `@all` / `@everyone` cho nhóm xuyên tắt tiếng, nhấn `ArrowUp` trong ô soạn thảo trống để sửa nhanh tin nhắn gần nhất trong 5 phút, thông báo desktop OS, ghim/chuyển tiếp tin nhắn, biệt danh và **26 chủ đề hội thoại đồng bộ** thuộc 4 nhóm (Cổ điển, Thiên nhiên & Tâm trạng, Sống động & Pride, Lễ hội & Mùa) có xem trước trực tiếp ngay trong hộp thoại và thanh nhập liệu đồng bộ màu chủ đề.
- **Tìm kiếm & Nhập/Xuất mạnh mẽ**: `Ctrl`/`⌘`+`K` tìm không phân biệt dấu (`tai khoan` tìm được *tài khoản*) ưu tiên xếp người dùng, màn hình Đi tới, Trợ giúp, Space và trang khớp tiêu đề lên trước *Tìm thấy trong nội dung trang*; nhập trực tiếp bản xuất XML/HTML từ Confluence, nhập hàng loạt Word/PDF/Excel/Markdown/Google Docs, và xuất ngoại tuyến ra ZIP, PDF hoặc Word (`.docx`).
- **Trợ lý AI tùy chọn & Đồ thị tri thức**: Kết nối endpoint tương thích OpenAI hoặc Ollama tự host để hỏi đáp có trích dẫn theo đúng quyền người dùng, trò chuyện streaming, tóm tắt TL;DR, viết tiếp trong trình soạn thảo (`Ctrl`+`Space`) và tìm kiếm ngữ nghĩa kết hợp (`pgvector`).
- **Bảo mật & Triển khai linh hoạt**: Mật khẩu Argon2id, JWT xoay vòng, TOTP 2FA kèm mã OTP email dự phòng, phân quyền chi tiết đến từng trang kèm màn hình *Quyền hiệu lực*, triển khai nhanh bằng Docker Compose hoặc Helm Chart trên Kubernetes (Artifact Hub).

## Điều hướng tài liệu Tiếng Việt

| Chủ đề | Trang Wiki |
|---|---|
| Hướng dẫn sử dụng cho thành viên (Spaces, soạn thảo, nhắn tin nội bộ, AI, nhập tài liệu, 2FA) | [VI: Hướng dẫn sử dụng](VI-Huong-Dan-Su-Dung) |
| So sánh WikiHub với Confluence, Notion, Outline và BookStack | [VI: So sánh đối thủ](VI-So-Sanh) |
| Giải đáp thắc mắc về bản quyền, phần cứng, di chuyển Confluence, AI/Ollama & bảo mật | [VI: Câu hỏi thường gặp](VI-Cau-Hoi-Thuong-Gap) |
| Quản trị hệ thống, phân quyền, sao lưu/di chuyển Confluence & triển khai Docker/Helm | [VI: Quản trị & Triển khai](VI-Quan-Tri-va-Trien-Khai) |
| Cài đặt Kubernetes Helm Chart & biến môi trường chi tiết (tiếng Anh) | [Installation](Installation) · [Configuration](Configuration) |

---

<div align="center">

[← Home (English)](Home) &nbsp;|&nbsp; [Hướng dẫn sử dụng →](VI-Huong-Dan-Su-Dung)

</div>
