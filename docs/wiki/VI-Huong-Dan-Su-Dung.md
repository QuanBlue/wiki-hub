# Hướng dẫn sử dụng WikiHub

> Hướng dẫn chi tiết cách dùng Spaces, trang, trình soạn thảo, tìm kiếm, trợ lý AI, nhập tài liệu và tài khoản cá nhân.

**Trên trang này:** [Bắt đầu & Tìm kiếm nhanh](#bắt-đầu--tìm-kiếm-nhanh) · [Spaces & Cộng tác trên trang](#spaces--cộng-tác-trên-trang) · [Trợ lý AI](#trợ-lý-ai) · [Nhập tài liệu hàng loạt](#nhập-tài-liệu-hàng-loạt) · [Tài khoản, Bảo mật 2FA & Cá nhân hóa](#tài-khoản-bảo-mật-2fa--cá-nhân-hóa)

Tài liệu tương tự luôn sẵn có ngay bên trong ứng dụng tại mục **Trợ giúp** (`/help`, biểu tượng quyển sách trên thanh trên cùng hoặc gõ `:help` trong ô tìm kiếm).

## Bắt đầu & Tìm kiếm nhanh

- Đăng nhập bằng tên đăng nhập hoặc email và mật khẩu. Nếu tài khoản bị vô hiệu hóa, hãy liên hệ quản trị viên.
- Thanh trên cùng cho phép chuyển ngôn ngữ **EN / VI** tức thì không cần tải lại trang và không làm mất nội dung đang soạn dở.
- Nhấn `Ctrl`/`⌘`+`K` ở bất kỳ đâu để mở ô tìm kiếm đa năng:
  - **Tìm Space và trang**: ưu tiên khớp tiêu đề, bỏ qua dấu tiếng Việt và chữ hoa/thường, tự mở rộng từ đồng nghĩa Anh–Việt, và tìm cả nội dung bên trong tệp Word/PDF/Excel đính kèm.
  - **Đi tới (Go to)**: gõ tác vụ như *đổi mật khẩu*, *quản lý người dùng* để nhảy thẳng tới màn hình tương ứng.
  - **Lệnh nhanh (`:`)**: gõ `:` để mở danh sách lệnh như `:help`, `:account`, `:password`, `:chat`, `:ask <câu hỏi>`, `:saved`, `:issues`, hay các lệnh quản trị (`:users`, `:backup`, `:server`, `:ai`).

<p align="center">
<img src="images/demo-search.gif" alt="Demo tìm kiếm Ctrl+K và lệnh nhanh" width="720"><br>
<em>Tìm kiếm không dấu, Go to và chạy :lệnh từ Ctrl/⌘+K.</em>
</p>

## Spaces & Cộng tác trên trang

- **Spaces**: Mỗi Space là ngôi nhà chung của một đội ngũ, dự án hoặc chủ đề; có thể ở trạng thái *Hoạt động* hoặc *Lưu trữ*, *Công khai* hoặc *Hạn chế*.
- **Cây trang & Soạn thảo**: Tạo trang con lồng nhiều cấp, kéo thả di chuyển, soạn bằng trình soạn thảo trực quan (Tiptap, hỗ trợ gõ `/` mở menu chèn bảng, mã nguồn, callout, toggle, danh sách việc cần làm) hoặc chuyển sang chế độ **Markdown / HTML**.
- **Mẫu trang (Templates)**: Chọn **Trang trống** hoặc một trong **18 mẫu trang song ngữ EN/VI dựng sẵn** (Biên bản họp, Runbook vận hành, ADR, Post-mortem sự cố, RFC, PRD, Checklist triển khai...), mẫu của Space/hệ thống, hoặc chọn **Lưu thành mẫu** từ menu `⋯` của trang bất kỳ.
- **Bản nháp & Lịch sử phiên bản**: Trong lúc sửa, bản nháp tự động lưu trên máy chủ; nếu lỡ đóng tab, mở lại trang sẽ thấy banner khôi phục bản nháp. Mỗi lần lưu chính thức sẽ tạo một phiên bản mới không thể sửa đè, cho phép so sánh diff và khôi phục về bản cũ mà không mất lịch sử mới hơn.

<p align="center">
<img src="images/screenshot-draft.png" alt="Banner khôi phục bản nháp" width="720"><br>
<em>Khôi phục bản nháp tự động khi quay lại trang đang chỉnh sửa dở.</em>
</p>

## Trợ lý AI

Khi quản trị viên đã kết nối dịch vụ AI (tương thích OpenAI hoặc Ollama), toàn bộ tính năng AI sẽ hoạt động theo đúng quyền xem trang của bạn:

- **TL;DR**: Nút tóm tắt nhanh trang hiện tại bằng chính ngôn ngữ của trang hoặc sang Tiếng Việt / Tiếng Anh.
- **Tạo trang bằng AI**: Mô tả nội dung cần viết; AI tìm các trang liên quan, đặt vài câu hỏi trắc nghiệm làm rõ và dựng bản nháp gắn nhãn *AI-written* để bạn kiểm tra trước khi lưu.
- **Ngay trong trình soạn thảo**: Nhấn `Ctrl`+`Space` trên dòng trống để nhờ AI viết tiếp, hoặc bôi đen đoạn văn bản để viết lại, sửa ngữ pháp, giải thích hay dịch thuật.
- **Hỏi AI từ tìm kiếm (`Ctrl`+`Enter`) & Bảng Chat (`:chat`)**: Trả lời có đánh số trích dẫn mở thẳng tới trang nguồn hoặc tệp đính kèm, che mật khẩu/token thành `[hidden]`, lưu lịch sử chat đã mã hóa ngay trên trình duyệt, tùy chỉnh mức độ chi tiết (*Ngắn gọn*, *Cân bằng*, *Chi tiết*) và thực thi thao tác (tạo Space, tạo trang, thêm thành viên...) sau khi bạn bấm **Xác nhận và chạy**.

## Nhập tài liệu hàng loạt

Mở menu **⋯ → Nhập từ tệp...** trên trang hoặc Trang chủ để nhập cùng lúc tối đa 20 tệp Word (`.docx`), PDF, Excel, CSV, HTML, Markdown, EPUB, ODT, RTF hoặc liên kết Google Docs/Sheets chia sẻ:

- **Rà soát bằng AI sau khi nhập**: So sánh lại trang vừa chuyển đổi với tệp gốc để sửa tiêu đề, danh sách lồng nhau, bảng bị vỡ, đầu/chân trang lặp lại và ghi lại *Nhật ký rà soát*.
- **Dịch bằng AI**: Dịch từng đoạn sang Tiếng Việt hoặc Tiếng Anh nhưng giữ nguyên định dạng bảng, hình ảnh, liên kết và khối mã nguồn. Bản gốc vừa nhập vẫn được giữ lại trong lịch sử phiên bản của trang.

## Tài khoản, Bảo mật 2FA & Cá nhân hóa

Trong mục **Tài khoản của bạn**:
- **Hồ sơ & Biểu đồ đóng góp**: Cập nhật ảnh đại diện, tiểu sử, liên kết và xem biểu đồ hoạt động trong năm.
- **Xác thực 2 bước (2FA)**: Hỗ trợ mọi ứng dụng TOTP chuẩn (Google Authenticator, Authy, 1Password, Bitwarden). Mã QR được tạo ngoại tuyến ngay trên trình duyệt, kèm **10 mã khôi phục dùng một lần** (`.txt`).
- **Trạng thái cá nhân & Hiệu ứng chào mừng**: Đặt trạng thái nhanh (tự xóa sau 1h, 4h, 24h, 7 ngày hoặc giữ nguyên) và chọn 1 trong **26 hiệu ứng chào mừng** (cùng chú cú **Hubby**) phát khi đồng nghiệp ghé Trang chủ hồ sơ của bạn.

---

<div align="center">

[← Trang chủ (Tiếng Việt)](VI-Trang-Chu) &nbsp;|&nbsp; [Quản trị & Triển khai →](VI-Quan-Tri-va-Trien-Khai)

</div>
