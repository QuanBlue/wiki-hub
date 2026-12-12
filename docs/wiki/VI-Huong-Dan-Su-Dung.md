# Hướng dẫn sử dụng WikiHub

> Hướng dẫn chi tiết cách dùng Spaces, trang, trình soạn thảo, tìm kiếm, trợ lý AI, nhập tài liệu và tài khoản cá nhân.

**Trên trang này:** [Bắt đầu & Tìm kiếm nhanh](#bắt-đầu--tìm-kiếm-nhanh) · [Spaces & Cộng tác trên trang](#spaces--cộng-tác-trên-trang) · [Nhắn tin trực tiếp & Nhóm chat](#nhắn-tin-trực-tiếp--nhóm-chat) · [Trợ lý AI](#trợ-lý-ai) · [Nhập tài liệu hàng loạt](#nhập-tài-liệu-hàng-loạt) · [Tài khoản, Bảo mật 2FA & Cá nhân hóa](#tài-khoản-bảo-mật-2fa--cá-nhân-hóa)

Tài liệu tương tự luôn sẵn có ngay bên trong ứng dụng tại mục **Trợ giúp** (`/help`, biểu tượng quyển sách trên thanh trên cùng hoặc gõ `:help` trong ô tìm kiếm).

## Bắt đầu & Tìm kiếm nhanh

- Đăng nhập bằng tên đăng nhập hoặc email và mật khẩu. Nếu tài khoản bị vô hiệu hóa, hãy liên hệ quản trị viên.
- Thanh trên cùng cho phép chuyển ngôn ngữ **EN / VI** tức thì không cần tải lại trang và không làm mất nội dung đang soạn dở.
- Nhấn `Ctrl`/`⌘`+`K` ở bất kỳ đâu để mở ô tìm kiếm đa năng (nhấn `?` để mở bảng tra cứu phím tắt, `:lệnh` và lệnh `/`):
  - **Tìm kiếm ưu tiên tiêu đề**: hiển thị trước nhóm người dùng, màn hình **Đi tới**, bài Trợ giúp, Space và trang khớp tiêu đề, xếp tách biệt lên trước nhóm **Tìm thấy trong nội dung trang**; bỏ qua dấu tiếng Việt và chữ hoa/thường, tự mở rộng từ đồng nghĩa Anh–Việt, và tìm cả nội dung bên trong tệp Word/PDF/Excel đính kèm.
  - **Đi tới (Go to)**: gõ tác vụ như *đổi mật khẩu*, *quản lý người dùng* để nhảy thẳng tới màn hình tương ứng.
  - **Lệnh nhanh (`:`)**: gõ `:` để mở danh sách lệnh như `:help`, `:account`, `:password`, `:messages`, `:present`, `:chat`, `:ask <câu hỏi>`, `:saved`, `:issues`, hay các lệnh quản trị (`:users`, `:backup`, `:server`, `:ai`).

<p align="center">
<img src="images/demo-search.gif" alt="Demo tìm kiếm Ctrl+K và lệnh nhanh" width="720"><br>
<em>Tìm kiếm không dấu, Go to và chạy :lệnh từ Ctrl/⌘+K.</em>
</p>

## Spaces & Cộng tác trên trang

- **Spaces**: Mỗi Space là ngôi nhà chung của một đội ngũ, dự án hoặc chủ đề; có thể ở trạng thái *Hoạt động* hoặc *Lưu trữ*, *Công khai* hoặc *Hạn chế*.
- **Đồng chỉnh sửa thời gian thực (Yjs CRDT)**: Khi quản trị viên bật chế độ đồng chỉnh sửa (`collab_enabled`), bấm **Sửa** (hoặc nhấn phím `E`) sẽ tham gia phiên cộng tác trực tuyến qua WebSockets — đồng bộ đồng thời cả tiêu đề trang lẫn nội dung trực quan trong khi người đọc vẫn xem phiên bản đã xuất bản gần nhất:
  - **Huy hiệu `Đang xem` & `Đang sửa` tách biệt + Con trỏ bền vững**: thanh hiện diện tách riêng người đang đọc (`Viewing`) và người đang sửa (`Editing`) để tránh nhầm lẫn; mỗi thành viên đang sửa có màu con trỏ và vùng chọn riêng kèm nhãn tên tự ẩn, giữ nguyên vị trí con trỏ gần nhất ngay cả khi đồng nghiệp chuyển tab; bấm ảnh đại diện trên thanh hiện diện để **Nhảy tới con trỏ** đồng nghiệp.
  - **Bản nháp dùng chung → Xuất bản & Hủy sửa đổi theo từng người dùng**: đóng trình soạn thảo giữ nguyên các thay đổi chưa xuất bản trong một bản nháp dùng chung (kèm biểu ngữ *Tiếp tục sửa* / *Hủy bản nháp*). Khi có từ 2 người cùng sửa, nút **Hủy sửa đổi của tôi** chỉ hoàn tác các thay đổi chưa xuất bản của riêng bạn (cả tiêu đề lẫn nội dung qua `Y.UndoManager`), giữ nguyên phần việc của đồng nghiệp và gửi thông báo đồng bộ. Bấm **Xuất bản** để lưu một phiên bản sạch vào Lịch sử phiên bản và tự động ghi nhận đồng tác giả (`RevisionCoAuthorsBadge`) mà không đẩy người khác ra khỏi trình soạn thảo.
  - **Chế độ nguồn Markdown/HTML & Đệm khi mất mạng**: vẫn chuyển sang nguồn Markdown/HTML khi sửa một mình và tự khóa khi có từ 2 người cùng sửa; mất mạng tạm thời vẫn cho gõ cục bộ và tự khóa nút Xuất bản cho tới khi đồng bộ lại.

<p align="center">
<img src="images/screenshot-collab.png" alt="Đồng chỉnh sửa thời gian thực với con trỏ phân màu và ảnh đại diện hiện diện" width="720"><br>
<em>Đồng chỉnh sửa thời gian thực nhiều người dùng với huy hiệu Đang xem/Đang sửa tách biệt, con trỏ bền vững và bản nháp dùng chung.</em>
</p>

- **Cây trang & Soạn thảo**: Tạo trang con lồng nhiều cấp, kéo thả di chuyển, soạn bằng trình soạn thảo trực quan (Tiptap, hỗ trợ gõ `/` mở menu chèn bảng, mã nguồn, callout, toggle, danh sách việc cần làm; bảng hỗ trợ chổi sao chép định dạng, tùy chỉnh viền, cố định hàng tiêu đề và menu chuột phải trên bảng/ảnh; thuộc tính trang và báo cáo trang con) hoặc chuyển sang **Markdown / HTML** khi sửa một mình. Nhấn `:present` trên trang bất kỳ để mở **Trình chiếu toàn màn hình**.
- **Mẫu trang (Templates)**: Chọn **Trang trống** hoặc một trong **18 mẫu trang song ngữ EN/VI dựng sẵn** (Biên bản họp, Runbook vận hành, ADR, Post-mortem sự cố, RFC, PRD, Checklist triển khai...), mẫu của Space/hệ thống, hoặc chọn **Lưu thành mẫu** từ menu `⋯` của trang bất kỳ.
- **Bản nháp & Lịch sử phiên bản**: Khi sửa một mình, bản nháp cá nhân tự lưu trên máy chủ với banner khôi phục; khi đồng chỉnh sửa, bản nháp dùng chung được giữ tới khi **Xuất bản**. Mỗi lần lưu/xuất bản tạo một phiên bản bất biến cho phép so sánh diff, ghi nhận đồng tác giả và khôi phục không mất lịch sử mới hơn.

<p align="center">
<img src="images/screenshot-draft.png" alt="Banner khôi phục bản nháp" width="720"><br>
<em>Khôi phục bản nháp tự động khi quay lại trang đang chỉnh sửa dở.</em>
</p>

## Nhắn tin trực tiếp & Nhóm chat

Thành viên đã đăng nhập có thể trao đổi thời gian thực ở bất kỳ đâu trong WikiHub mà không rời trang đang đọc:

- **Truy cập từ mọi nơi**: Mở hội thoại 1-1 hoặc nhóm từ biểu tượng tin nhắn trên thanh đầu trang (`MessageCircleMore`), khung chat nổi góc dưới bên phải (thu gọn thành bong bóng ảnh đại diện, tô sáng khung đang mở, menu cài đặt mở ra phía ngoài bên trái), nút **Nhắn tin** trên hồ sơ đồng nghiệp, lệnh `:messages` hoặc không gian 3 cột `/messages` (cột danh sách, khung chat và cột thông tin cố định bên phải với 3 nút tròn *Trang cá nhân*, *Tắt thông báo*, *Tìm kiếm* cùng liên kết bấm thẳng trang cá nhân ở tiêu đề chat 1-1).
- **Nhóm chat**: Tạo nhóm, tải lên và cắt ảnh đại diện nhóm, đổi tên nhóm, thêm/xóa thành viên và rời nhóm an toàn (tự động chuyển quyền trưởng nhóm nếu trưởng nhóm rời đi).
- **Markdown & Khối mã nguồn trong chat**: Hỗ trợ định dạng tiêu đề `#`/`##`/`###`, danh sách đánh số/gạch đầu dòng, trích dẫn (`blockquote`), mã nội dòng `` `code` ``, in đậm, in nghiêng (an toàn với định danh `snake_case`), gạch ngang, liên kết an toàn và khối mã nguồn tô màu cú pháp kèm nút **Sao chép** một chạm (tin nhắn chỉ gồm khối mã nguồn hiển thị gọn gàng ngoài bong bóng màu).
- **Bình chọn (Polls), Ảnh/Tệp, Tab Liên kết & Xem nhanh trang Wiki**: Mở menu `+` (*Thêm thao tác*) để **Tạo cuộc thăm dò ý kiến** (chọn 1 hoặc nhiều đáp án, cho phép thành viên thêm lựa chọn, xem avatar người đã bình chọn, đóng bình chọn); đính kèm nhiều ảnh/tệp tối đa **5 MB/tệp** (kẹp giấy, kéo-thả trên toàn cửa sổ chat hoặc dán `Ctrl+V`, hộp xem ảnh phóng to thu nhỏ); tra cứu tập trung theo 3 tab thẳng hàng **Ảnh**, **Tệp** và **Liên kết đã chia sẻ** (`Shared links`) trong cột thông tin phải; tự động tạo thẻ xem trước gọn cho đường dẫn web; và nhấn vào thẻ trang Wiki đã chia sẻ để mở **Xem nhanh trang** (`WikiPageQuickViewDialog`) ngay trong chat (luôn kiểm tra quyền xem cho từng người nhận).
- **Bộ chọn emoji đầy đủ, `@all` / `@everyone`, sửa nhanh bằng `ArrowUp` & tương tác**: Chọn emoji để soạn tin hoặc thả cảm xúc từ **bộ chọn emoji đầy đủ theo danh mục có tìm kiếm và lịch sử dùng gần đây** (`emojibase-data`); gõ `@` để nhắc tên thành viên hoặc dùng `@all` / `@everyone` trong nhóm chat (`@mention` xuyên chế độ tắt tiếng để phát chuông, tự mở khung chat và bật thông báo desktop; nhấn vào `@tên` để mở thẻ hồ sơ cá nhân); nhấn phím `ArrowUp` khi ô nhập liệu đang trống để sửa nhanh tin nhắn văn bản gần nhất của chính mình trong vòng 5 phút; bật thông báo desktop trình duyệt/OS ngay tại **Chuông thông báo** trên thanh đầu trang hoặc trong khung chat; gửi 1–3 emoji cỡ lớn không khung nền; trích dẫn trả lời và nhảy tới tin gốc; ghim tối đa 50 tin nhắn; chuyển tiếp tối đa 10 đích nhận; sửa/thu hồi tin nhắn; xem trạng thái trực tuyến, đang nhập và thời điểm `đã xem`.
- **26 chủ đề hội thoại đồng bộ & Biệt danh**: Chọn trong **26 chủ đề hội thoại đồng bộ** chia thành 4 nhóm (**Cổ điển**, **Thiên nhiên & Tâm trạng**, **Sống động & Pride**, **Lễ hội & Mùa**) kèm nền họa tiết SVG, emoji nhanh riêng theo chủ đề, thẻ xem trước trực tiếp ngay trong hộp thoại trước khi lưu và thanh nhập liệu phía dưới ăn khớp màu chủ đề trên cả `/messages` lẫn khung chat nổi (mặc định chat 1-1 thừa hưởng theme từ hiệu ứng chào mừng của đối phương); chỉnh biệt danh từng thành viên theo hàng gọn gàng và tắt tiếng linh hoạt theo khoảng thời gian.

<p align="center">
<img src="images/screenshot-messages.png" alt="Không gian nhắn tin 3 cột thời gian thực với bình chọn, thẻ trang Wiki và 26 chủ đề đồng bộ" width="720"><br>
<em>Không gian nhắn tin 3 cột /messages với 26 chủ đề hội thoại đồng bộ, thẻ trang Wiki, @mention, cảm xúc và bình chọn trực tiếp.</em>
</p>

## Trợ lý AI

Khi quản trị viên đã kết nối dịch vụ AI (tương thích OpenAI hoặc Ollama), toàn bộ tính năng AI sẽ hoạt động theo đúng quyền xem trang của bạn:

- **TL;DR**: Nút tóm tắt nhanh trang hiện tại bằng chính ngôn ngữ của trang hoặc sang Tiếng Việt / Tiếng Anh.
- **Tạo trang bằng AI**: Mô tả nội dung cần viết; AI tìm các trang liên quan, đặt vài câu hỏi trắc nghiệm làm rõ (*Grill-me*) và dựng bản nháp gắn nhãn *AI-written* để bạn kiểm tra trước khi lưu.
- **Ngay trong trình soạn thảo**: Nhấn `Ctrl`+`Space` trên dòng trống để nhờ AI viết tiếp, hoặc bôi đen đoạn văn bản để viết lại, sửa ngữ pháp, giải thích hay dịch thuật.
- **Hỏi AI từ tìm kiếm (`Ctrl`+`Enter`) & Bảng Chat (`:chat`)**: Trả lời có đánh số trích dẫn mở thẳng tới trang nguồn hoặc tệp đính kèm, che mật khẩu/token thành `[hidden]`, lưu lịch sử chat đã mã hóa ngay trên trình duyệt, tùy chỉnh mức độ chi tiết (*Ngắn gọn*, *Cân bằng*, *Chi tiết*) và thực thi thao tác (tạo Space, tạo trang, thêm thành viên...) sau khi bạn bấm **Xác nhận và chạy**.

## Nhập tài liệu hàng loạt

Mở menu **⋯ → Nhập từ tệp...** trên trang hoặc Trang chủ để nhập cùng lúc tối đa 20 tệp Word (`.docx`), PDF, Excel, CSV, HTML, Markdown, EPUB, ODT, RTF hoặc liên kết Google Docs/Sheets chia sẻ:

- **Rà soát bằng AI sau khi nhập**: So sánh lại trang vừa chuyển đổi với tệp gốc để sửa tiêu đề, danh sách lồng nhau, bảng bị vỡ, đầu/chân trang lặp lại và ghi lại *Nhật ký rà soát*.
- **Dịch bằng AI**: Dịch từng đoạn sang Tiếng Việt hoặc Tiếng Anh nhưng giữ nguyên định dạng bảng, hình ảnh, liên kết và khối mã nguồn. Bản gốc vừa nhập vẫn được giữ lại trong lịch sử phiên bản của trang.

## Tài khoản, Bảo mật 2FA & Cá nhân hóa

Trong mục **Tài khoản của bạn**:
- **Hồ sơ & Biểu đồ đóng góp**: Cập nhật ảnh đại diện, tiểu sử, liên kết và xem biểu đồ hoạt động trong năm.
- **Xác thực 2 bước (2FA) & Mã OTP Email dự phòng**: Hỗ trợ mọi ứng dụng TOTP chuẩn (Google Authenticator, Authy, 1Password, Bitwarden). Mã QR được tạo ngoại tuyến ngay trên trình duyệt, kèm **10 mã khôi phục dùng một lần** (`.txt`). Khi tài khoản có email hợp lệ và quản trị viên đã cấu hình SMTP, bạn có thể bấm **Gửi mã qua email** tại màn hình đăng nhập 2FA để nhận mã OTP 6 chữ số dự phòng.
- **Trạng thái cá nhân & Hiệu ứng chào mừng**: Đặt trạng thái nhanh (tự xóa sau 1h, 4h, 24h, 7 ngày hoặc giữ nguyên) và chọn 1 trong **26 hiệu ứng chào mừng** (cùng chú cú **Hubby**) phát khi đồng nghiệp ghé Trang chủ hồ sơ của bạn.

---

<div align="center">

[← Trang chủ (Tiếng Việt)](VI-Trang-Chu) &nbsp;|&nbsp; [Quản trị & Triển khai →](VI-Quan-Tri-va-Trien-Khai)

</div>
