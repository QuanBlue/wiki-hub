import { Code, Kbd, Quote, Screenshot, Callout, type HelpSection } from "./help-ui";

export const sectionsVi: HelpSection[] = [
  // ---------------------------------------------------------------------------
  // WORKSPACE CATEGORY
  // ---------------------------------------------------------------------------
  {
    id: "getting-started",
    title: "Bắt đầu & Điều hướng",
    category: "Workspace",
    description:
      "Đăng nhập, làm chủ thanh điều hướng, tìm kiếm toàn cục và các phím tắt của workspace.",
    keywords: ["login", "đăng nhập", "search", "tìm kiếm", "navigation", "điều hướng", "home", "trang chủ", "sidebar", "rail"],
    body: (
      <>
        <p>
          Chào mừng bạn đến với <strong>WikiHub</strong> - trung tâm tài liệu và tri
          thức nhóm. Để bắt đầu, hãy đăng nhập bằng tên đăng nhập hoặc địa chỉ email
          đã đăng ký của bạn.
        </p>

        <Screenshot
          src="/help/getting-started-home.png"
          alt="Bảng điều khiển Home, với thanh sidebar bên trái hiển thị Home, Spaces, Favorite spaces và Pinned pages"
          caption="Home, với thanh sidebar bên trái nằm ngay dưới thanh tìm kiếm."
        />

        <Callout variant="tip" title="PHÍM TẮT TÌM KIẾM NHANH">
          Nhấn <Kbd>Ctrl</Kbd> + <Kbd>K</Kbd> (hoặc <Kbd>⌘</Kbd> + <Kbd>K</Kbd> trên
          macOS) ở bất kỳ đâu trong ứng dụng để mở ngay <strong>Global Search</strong>.
          Gõ từ khoá, tên space, hoặc tiêu đề trang để chuyển thẳng đến bất kỳ tài
          liệu nào.
        </Callout>

        <Callout variant="note" title="TÌM KIẾM THỰC SỰ KHỚP VỚI NHỮNG GÌ">
          Tìm kiếm tìm các từ của bạn bên trong tên/khoá/mô tả của space và tiêu
          đề/nội dung trang, bỏ qua dấu và chữ hoa (<Code>giam sat</Code> tìm ra{" "}
          <Code>Giám sát</Code>) và chấp nhận gõ sai nhẹ ở tiêu đề. Một{" "}
          <strong>cái tên</strong> được tìm ra dù bạn gõ khoảng trắng, dấu chấm hay gạch dưới
          thế nào: với space tên <Code>dms1.0</Code>, gõ <Code>dms1</Code>, <Code>DMs1</Code>,{" "}
          <Code>dms 1</Code>, <Code>dms_1</Code> hay <Code>DMS10</Code> đều ra (space khớp nhất
          lên đầu, tối đa sáu), tiêu đề trang cũng vậy. Tìm kiếm còn liệt kê{" "}
          <strong>Mọi người</strong>: gõ một phần họ tên hoặc username, có dấu hay không dấu,
          theo thứ tự nào cũng được (<Code>quan nguyen</Code> tìm ra{" "}
          <Code>Nguyễn Văn Quân</Code>), rồi nhấn <Kbd>Enter</Kbd> để mở trang cá nhân của họ.
          Kết quả xếp <strong>theo tên trước</strong>: người, trang của ứng dụng, hướng dẫn Help,
          space và page có tiêu đề khớp, rồi mới đến các page chỉ nhắc tới từ bạn gõ ở mục{" "}
          <strong>Tìm thấy trong nội dung page</strong>. Bạn có thể gõ cả một câu
          hỏi, ví dụ <Code>ip của Kestrel Atlas là bao nhiêu?</Code> - các từ đệm sẽ bị bỏ
          qua. Từ càng hiếm càng quan trọng (trong <Code>tài khoản cloud của nord</Code> thì
          từ <Code>nord</Code> quyết định), khớp ở <strong>tiêu đề</strong> được cộng thêm
          điểm, và một trang chỉ được liệt kê nếu bao phủ phần lớn những gì bạn gõ. Các cặp
          từ Việt - Anh phổ biến được coi là một - <Code>tài khoản</Code> tìm ra{" "}
          <Code>Account</Code>, <Code>cài đặt</Code> tìm ra <Code>install</Code> - các từ tìm
          thấy được tô sáng trong kết quả, kèm đoạn chứa chúng dưới tiêu đề. Nếu quản trị
          viên đã đặt <strong>Tìm kiếm theo ý nghĩa</strong> (xem Trợ lý AI), tìm kiếm còn tìm trang
          theo <strong>ý nghĩa</strong>, kể cả khi không trùng từ nào với bạn gõ. Nó cũng tìm
          trong tên tệp đính kèm và nội dung tệp đính kèm (PDF, Word, Excel, PowerPoint, HTML, text),
          và chỉ hiển thị những kết quả bạn có quyền xem.
          Tìm kiếm cũng liệt kê <strong>các trang của ứng dụng</strong> ở mục <strong>Đi tới</strong> và các{" "}
          <strong>hướng dẫn trong Help</strong> gần nhất -
          gõ <Code>đổi mật khẩu</Code> để mở thẳng form mật khẩu trong tài khoản, hoặc{" "}
          <Code>quản lý user</Code> để tới Quản trị &gt; Users. Bắt đầu bằng <Code>:</Code> để dùng lệnh: <Code>:help</Code> mở trang hướng dẫn này (thêm chữ, như <Code>:help đổi mật khẩu</Code>, để tìm trong các hướng dẫn), <Code>:present</Code> biến trang đang xem thành bộ slide thuyết trình toàn màn hình, <Code>:account</Code>, <Code>:password</Code>, <Code>:users</Code>, <Code>:chat</Code>, và <Code>:ask câu hỏi</Code> để nhờ AI trả lời. Lối tắt Quản trị chỉ hiện khi tài khoản
          của bạn được phép mở.
        </Callout>

        <p className="mt-3">
          <strong>Các vùng giao diện chính:</strong>
        </p>
        <ul className="list-disc pl-5 space-y-2 text-sm">
          <li>
            <strong>Thanh điều hướng trên cùng</strong>: ô tìm kiếm (mở cùng một
            modal <Kbd>Ctrl</Kbd>+<Kbd>K</Kbd>), liên kết <strong>Help</strong>{" "}
            (biểu tượng quyển sách, đưa bạn đến đây: gõ để tìm hướng dẫn, hoặc đặt cả câu hỏi rồi
            nhấn <Kbd>Enter</Kbd> để trợ lý AI trả lời từ chính các hướng dẫn này, kèm hướng dẫn nên
            đọc tiếp), nút chuyển đổi giao diện
            Sáng/Tối, <strong>chuông thông báo</strong> (điều gì đã xảy ra với
            bạn - xem <em>Thông báo</em>), và menu người dùng của bạn.
          </li>
          <li>
            <strong>Thanh sidebar bên trái</strong>: <strong>Home</strong> và{" "}
            <strong>Spaces</strong> (kèm <strong>Yêu cầu</strong> cho tài khoản gắn với hộp
            thư quản trị), sau đó là danh sách <strong>Most visited</strong>{" "}
            của bạn - một danh sách tự động, xếp hạng theo server dựa trên những
            space bạn thực sự mở, không phải danh sách ghim thủ công - và, với
            admin, một mục <strong>Administration</strong>.
          </li>
          <li>
            <strong>Thu gọn Sidebar</strong>: nhấn nút thu gọn/mở rộng, hoặc kéo
            cạnh phải của sidebar qua khỏi độ rộng tối thiểu, để thu nhỏ về chỉ còn
            biểu tượng. Lựa chọn của bạn được ghi nhớ trên thiết bị này.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: "keyboard-shortcuts",
    title: "Tra cứu phím tắt bàn phím",
    category: "Workspace",
    description:
      "Mọi phím tắt bàn phím mà WikiHub thực sự nhận diện, ở một chỗ.",
    keywords: ["keyboard", "bàn phím", "shortcut", "phím tắt", "hotkey", "ctrl", "cmd", "escape"],
    body: (
      <>
        <p>
          Không có command palette nào ngoài Search - chỉ có bộ phím tắt này. Những
          phím được đánh dấu <strong>Rebindable</strong> là mặc định mà bạn có thể
          thay đổi; xem <em>Tuỳ chỉnh phím tắt bàn phím</em> trong mục{" "}
          <strong>Account</strong>.
        </p>

        <div className="border-border bg-surface mt-3 overflow-hidden rounded-lg border shadow-xs">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-border bg-surface-sunken border-b font-semibold">
                <th className="p-2.5 w-40">Phím tắt</th>
                <th className="p-2.5">Ở đâu & làm gì</th>
                <th className="p-2.5 w-24">Rebindable</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              <tr className="hover:bg-surface-hover">
                <td className="p-2.5"><Kbd>Ctrl</Kbd>/<Kbd>⌘</Kbd> + <Kbd>K</Kbd></td>
                <td className="p-2.5">Ở bất kỳ đâu - mở hoặc đóng Global Search. Sau đó dùng <Kbd>↑</Kbd>/<Kbd>↓</Kbd> để di chuyển lựa chọn, <Kbd>Enter</Kbd> để mở, <Kbd>Esc</Kbd> để đóng.</td>
                <td className="p-2.5">Có</td>
              </tr>
              <tr className="hover:bg-surface-hover">
                <td className="p-2.5"><Kbd>Ctrl</Kbd>/<Kbd>⌘</Kbd> + <Kbd>F</Kbd></td>
                <td className="p-2.5">Một cách khác để mở Global Search, thay cho thanh tìm kiếm của trình duyệt. Bên trong bản xem trước tệp văn bản hoặc code, nó sẽ lấy tiêu điểm vào ô <strong>Search content</strong> của bản xem trước đó, để bạn tìm trong chính tệp đang xem.</td>
                <td className="p-2.5">Có</td>
              </tr>
              <tr className="hover:bg-surface-hover">
                <td className="p-2.5"><Kbd>Ctrl</Kbd>/<Kbd>⌘</Kbd> + <Kbd>S</Kbd></td>
                <td className="p-2.5">Khi đang chỉnh sửa trang - lưu ngay lập tức, chặn hộp thoại Save-page mặc định của trình duyệt.</td>
                <td className="p-2.5">Có</td>
              </tr>
              <tr className="hover:bg-surface-hover">
                <td className="p-2.5"><Kbd>Ctrl</Kbd>/<Kbd>⌘</Kbd> + <Kbd>R</Kbd></td>
                <td className="p-2.5">Khi đang chỉnh sửa - được chặn lại để hỏi <em>&ldquo;Reload site?&rdquo;</em> thay vì âm thầm bỏ các thay đổi chưa lưu.</td>
                <td className="p-2.5">Có</td>
              </tr>
              <tr className="hover:bg-surface-hover">
                <td className="p-2.5"><Kbd>Ctrl</Kbd>/<Kbd>⌘</Kbd> + <Kbd>Alt</Kbd> + <Kbd>P</Kbd></td>
                <td className="p-2.5">Khi đang xem một trang hoặc tài liệu chia sẻ công khai - mở chế độ <strong>Trình chiếu Slide (Presentation Mode)</strong> toàn màn hình với bố cục tự động, con trỏ laser (<Kbd>L</Kbd>), bút vẽ (<Kbd>D</Kbd>), lưới tổng quan (<Kbd>G</Kbd>), hiện từng ý (<Kbd>B</Kbd>) và ghi chú diễn giả (<Kbd>N</Kbd>).</td>
                <td className="p-2.5">Có</td>
              </tr>
              <tr className="hover:bg-surface-hover">
                <td className="p-2.5"><Kbd>Space</Kbd></td>
                <td className="p-2.5">Trong bản xem trước video - phát hoặc tạm dừng, từ bất kỳ đâu trong bản xem trước chứ không chỉ khi trình phát đang được focus. Bị bỏ qua khi một nút hoặc ô nhập liệu đang được focus, nên không bao giờ chiếm phím của phần tử khác.</td>
                <td className="p-2.5">Có</td>
              </tr>
              <tr className="hover:bg-surface-hover">
                <td className="p-2.5"><Kbd>/</Kbd></td>
                <td className="p-2.5">Đầu một dòng trống trong trình soạn thảo - mở menu slash command (xem <em>Slash Commands</em>).</td>
                <td className="p-2.5">Không</td>
              </tr>
              <tr className="hover:bg-surface-hover">
                <td className="p-2.5"><Kbd>←</Kbd> / <Kbd>→</Kbd></td>
                <td className="p-2.5">Trong bản xem trước tệp PowerPoint - slide trước/tiếp theo (hoạt động cả bên trong lẫn bên ngoài chế độ Present toàn màn hình).</td>
                <td className="p-2.5">Không</td>
              </tr>
              <tr className="hover:bg-surface-hover">
                <td className="p-2.5"><Kbd>Esc</Kbd></td>
                <td className="p-2.5">Đóng lớp phủ (overlay) đang được focus - một dialog, ngăn kéo sidebar trên di động, hoặc (được kiểm tra trước) chỉ riêng slideshow PowerPoint mà không đóng cửa sổ tệp đính kèm chứa nó.</td>
                <td className="p-2.5">Không</td>
              </tr>
            </tbody>
          </table>
        </div>
      </>
    ),
  },
  {
    id: "spaces",
    title: "Spaces, Quyền truy cập & Vai trò",
    category: "Workspace",
    description:
      "Tạo space cho nhóm, gán vai trò, quản lý khả năng hiển thị và ghim mục yêu thích.",
    keywords: [
      "favourite",
      "favorite",
      "yêu thích",
      "members",
      "thành viên",
      "visibility",
      "hiển thị",
      "archive",
      "lưu trữ",
      "layers",
      "permissions",
      "quyền",
      "roles",
      "vai trò",
    ],
    body: (
      <>
        <p>
          Một <strong>Space</strong> là một khu vực tri thức riêng cho một nhóm,
          phòng ban hoặc dự án cụ thể. Mọi trang trong WikiHub đều thuộc về một
          space.
        </p>

        <Screenshot
          src="/help/spaces-directory.png"
          alt="Danh bạ Spaces, được lọc theo một truy vấn tìm kiếm, hiển thị chủ sở hữu, ngày tạo, khả năng hiển thị, số lượng thành viên/nhóm của từng space, và nút Edit"
          caption="Danh bạ Spaces - tìm kiếm, các tab All/Favorite/Own, và nút Edit trên mỗi dòng."
        />

        <Quote>
          &ldquo;Spaces giữ cho tài liệu của nhóm được tổ chức và tách biệt bằng các
          quy tắc truy cập riêng, quyền thành viên, và khoá space duy nhất.&rdquo;
        </Quote>

        <p className="mt-4 font-semibold text-foreground">
          Các khả năng quản lý Space:
        </p>
        <ol className="list-decimal pl-5 space-y-2 text-sm">
          <li>
            <strong>Tạo một Space</strong>: Người dùng có quyền tạo space có thể
            nhấn <strong>Create Space</strong> trong danh bạ Spaces. Chỉ định một{" "}
            <strong>Space Key</strong> duy nhất (vd: <Code>ENG</Code>,{" "}
            <Code>PRODUCT</Code>), tên space, mô tả, và emoji hoặc biểu tượng vector
            tuỳ chỉnh.
          </li>
          <li>
            <strong>Khả năng hiển thị của Space</strong> (đặt từ{" "}
            <strong>Edit space &gt; Access &amp; Permissions</strong>):
            <ul className="list-disc pl-5 mt-1 space-y-1">
              <li>
                <strong className="text-success">Open</strong>: mọi người dùng đã
                đăng nhập tự động có toàn quyền đọc <em>và</em> ghi -{" "}
                <Code>View</Code>, <Code>Add/Edit</Code>, <Code>Delete</Code>,{" "}
                <Code>Delete own</Code> và <Code>Move</Code> - không cần cấp riêng
                cho từng người. Hai quyền có thể cấu hình lại chính space,{" "}
                <Code>Admin</Code> và <Code>Restrictions</Code>, không bao giờ được
                cấp miễn phí ở chế độ nào - chỉ Owner của space hoặc người được
                thăng cấp rõ ràng mới có.
              </li>
              <li>
                <strong className="text-danger">Restricted</strong>: mặc định
                không ai có gì cả - các bảng quyền bên dưới trở thành nguồn duy
                nhất quyết định ai có thể xem, sửa, xoá hoặc di chuyển bất cứ thứ
                gì.
              </li>
            </ul>
            Chuyển đổi giữa hai chế độ diễn ra ngay lập tức và không phá huỷ dữ
            liệu: các bảng quyền của một space Restricted vẫn giữ nguyên cấu hình
            trong khi space ở chế độ Open, nên việc bật/tắt qua lại không bao giờ
            có nghĩa là phải xây dựng lại từ đầu.
          </li>
          <li>
            <strong>Space Owner</strong>: mỗi space luôn có ít nhất một Owner
            (mặc định là người tạo) - một Administrator được bảo vệ, không thể bị
            xoá xuống còn 0, để một space không bao giờ rơi vào tình trạng không
            ai quản lý được dù bảng quyền bên dưới thế nào. Quản lý danh sách này
            từ <strong>Edit space &gt; General</strong>; chỉ một Owner hiện có mới
            có thể thêm hoặc xoá Owner khác. Một space có thể có nhiều Owner cùng
            lúc, và mỗi Owner đều bỏ qua mọi giới hạn ở cấp trang giống như quyền{" "}
            <Code>Admin</Code>.
          </li>
          <li>
            <strong>Quyền theo từng user & từng nhóm</strong>: thay vì một danh
            sách vai trò cố định, WikiHub cấp trực tiếp các khả năng cụ thể cho
            một user hoặc một nhóm - <Code>View</Code>, <Code>Add/Edit</Code>,{" "}
            <Code>Delete</Code>, <Code>Delete own</Code>, <Code>Restrictions</Code>
            , <Code>Move</Code>, và <Code>Admin</Code> - từ tab{" "}
            <strong>Edit space &gt; Access &amp; Permissions</strong> của chính
            space đó, hoặc từ <strong>Administration &gt; Spaces</strong> (xem{" "}
            <em>Quyền truy cập Space & Quyền hiệu lực</em> để biết bức tranh đầy
            đủ, bao gồm cách kiểm tra quyền đã phân giải của bất kỳ ai). Xuất trang
            tự động theo <Code>View</Code>, không cần cấp riêng. Khi space đang ở
            chế độ Open, các bảng hiển thị <Code>All</Code> thay vì ô checkbox cho
            năm quyền mà Open đã cấp sẵn cho mọi người - <Code>Admin</Code> và{" "}
            <Code>Restrictions</Code> vẫn là checkbox sống bất kể chế độ nào, vì
            đó là cách duy nhất để ai đó trở thành Admin hoặc thu hẹp phạm vi ai
            được giới hạn một trang.
          </li>
          <li>
            <strong>Một quyền cấp trực tiếp ghi đè quyền của nhóm, chứ không cộng
            thêm</strong>: các nhóm bạn thuộc về vẫn kết hợp với nhau như bình
            thường, nhưng ngay khi một user có dòng quyền <em>riêng</em> của mình
            trên một space, dòng đó sẽ quyết định mọi thứ cho họ - tư cách thành
            viên nhóm không còn đóng góp gì thêm. Đây là cách một thành viên trong
            một nhóm rộng (ví dụ mọi người đều có <Code>Add/Edit</Code>) có thể bị
            thu hẹp chỉ còn <Code>View</Code>, bằng cách cấp cho người đó một dòng
            quyền riêng nhỏ hơn. <Code>Admin</Code> là ngoại lệ duy nhất: quyền{" "}
            <Code>Admin</Code> của một nhóm luôn được áp dụng, để một space không
            bao giờ bị khoá mà không có admin nào tiếp cận được.
          </li>
          <li>
            <strong>Chỉnh sửa một space</strong>: nhấn <strong>Edit space</strong>{" "}
            (biểu tượng bút chì ở chân sidebar của space, chỉ admin) để có ba tab:{" "}
            <strong>General</strong> (tên, Space Owner, và giới hạn kích thước tệp
            đính kèm tuỳ chọn theo space, ghi đè mặc định của workspace),{" "}
            <strong>Access &amp; Permissions</strong> (General access cộng các
            bảng ở trên), và <strong>Space settings &amp; Danger zone</strong> (Lưu
            trữ/Khôi phục space, hoặc Xoá vĩnh viễn - xoá vĩnh viễn chỉ khả dụng từ{" "}
            <strong>Administration &gt; Spaces</strong>, không phải ở đây).
          </li>
          <li>
            <strong>Đánh dấu yêu thích</strong>: Nhấn biểu tượng <Code>★ Star</Code>{" "}
            trên tiêu đề của space để thêm vào mục yêu thích. Các space đã đánh
            dấu yêu thích xuất hiện trong <strong>My favorite spaces</strong> ở
            trang Home, và trong tab <strong>Favorite</strong> của danh bạ Spaces (
            <Code>/spaces?tab=starred</Code>). Tab <strong>Own</strong> của danh
            bạ lại khác - nó liệt kê các space <em>bạn sở hữu</em> (xem Space Owner
            ở trên), không phải các space bạn đã đánh dấu sao.
            <br />
            Danh sách <strong>Most visited</strong> riêng của sidebar là tự động
            và độc lập - nó xếp hạng những space bạn thực sự mở nhiều nhất, không
            liên quan đến những gì bạn đã đánh dấu sao.
          </li>
        </ol>
      </>
    ),
  },
  {
    id: "search-modes-history",
    title: "Tìm chính xác, tìm theo regex và lịch sử tìm kiếm",
    category: "Workspace",
    description:
      "Chọn cách đọc từ khóa: Thông minh, Chính xác hoặc Regex; xem lại các lần tìm cũ kèm kết quả đã lưu.",
    keywords: [
      "tìm kiếm",
      "chính xác",
      "regex",
      "biểu thức chính quy",
      "phân biệt hoa thường",
      "nguyên từ",
      "lịch sử tìm kiếm",
      "ghim",
      "search history",
      "exact",
    ],
    body: (
      <>
        <p>
          Dưới ô tìm kiếm (<Kbd>Ctrl+K</Kbd>) và trên trang <Code>/search</Code> có ba chế độ:
        </p>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>
            <strong>Thông minh</strong> (mặc định): tìm theo ý của từ khóa - không cần đúng dấu, hoa thường
            hay thứ tự từ, có hiểu từ đồng nghĩa và tìm theo nghĩa.
          </li>
          <li>
            <strong>Chính xác</strong>: tìm đúng cụm từ như đã gõ, giữ nguyên dấu (<Code>tài khoản</Code>{" "}
            không khớp <Code>tai khoan</Code>), đúng thứ tự từ, ký tự đặc biệt như <Code>.</Code> hay{" "}
            <Code>*</Code> là chữ thường. Hợp để tìm mã lỗi, khóa cấu hình hay một câu trích dẫn.
          </li>
          <li>
            <strong>Regex</strong>: biểu thức chính quy, ví dụ <Code>INC-\d{"{5}"}</Code> tìm mọi mã sự cố
            năm chữ số, <Code>\bVPN\b</Code> tìm từ VPN đứng riêng. Hỗ trợ <Code>\d \w \s</Code>,{" "}
            <Code>[a-z]</Code>, <Code>(a|b)</Code>, <Code>{"{n,m}"}</Code>, <Code>^ $</Code> và lookahead. Biểu
            thức sai cú pháp hoặc khớp cả chuỗi rỗng sẽ được báo lỗi ngay; biểu thức quá nặng bị dừng sau
            vài giây.
          </li>
        </ul>
        <p className="mt-2">
          Với Chính xác và Regex có thêm hai nút: <Kbd>Aa</Kbd> phân biệt chữ hoa/thường và <Kbd>ab</Kbd> chỉ
          khớp nguyên từ (không khớp bên trong một từ dài hơn). Hai chế độ này tìm trong tiêu đề, nội dung
          trang (không tính mã HTML), chữ trong tệp đính kèm, tên space và tên thành viên; mỗi trang hiện số
          lần khớp và tô sáng đúng chỗ khớp. Chế độ bạn chọn được nhớ cho lần sau.
        </p>
        <p className="mt-2">
          <strong>Trang tìm kiếm</strong>: bấm <Code>Xem tất cả kết quả</Code> trong ô tìm kiếm (hoặc{" "}
          <Kbd>Alt+Enter</Kbd>) để mở <Code>/search</Code> - có bộ lọc theo space, hiển thị đến 100 trang
          và nút <Code>Hiển thị thêm</Code>.
        </p>
        <p className="mt-2">
          <strong>Lịch sử tìm kiếm</strong> được lưu theo tài khoản (máy nào cũng thấy) khi bạn thật sự
          tìm - nhấn Enter, mở một kết quả hoặc tìm trên trang <Code>/search</Code> - chứ không lưu từng
          phím gõ. Mỗi mục giữ từ khóa, chế độ, bộ lọc và kết quả tìm được lúc đó:
        </p>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>
            Bấm một mục ở cột <Code>Lịch sử tìm kiếm</Code> để xem lại kết quả đã lưu; <Code>Tìm lại</Code>{" "}
            chạy lại với dữ liệu hiện tại. Tìm lại đúng một tìm kiếm cũ sẽ cập nhật mục đó thay vì tạo mục
            mới.
          </li>
          <li>
            <strong>Ghim</strong> để giữ một tìm kiếm mãi; chỉ 100 lần tìm gần nhất chưa ghim được giữ lại.{" "}
            <Code>Xóa</Code> xóa mọi mục chưa ghim (có hỏi xác nhận).
          </li>
          <li>
            Lịch sử chỉ bạn thấy. Kết quả đã lưu vẫn tuân theo quyền hiện tại: trang đã bị xóa hoặc bạn
            không còn quyền xem sẽ bị ẩn khỏi bản lưu.
          </li>
          <li>Khi ô tìm kiếm trống, các lần tìm gần đây hiện ngay bên dưới để chọn lại nhanh.</li>
        </ul>
      </>
    ),
  },
  {
    id: "ask-ai-from-search",
    title: "Hỏi AI từ ô tìm kiếm",
    category: "Workspace",
    description: "Đặt câu hỏi trong ô tìm kiếm và nhận câu trả lời viết từ các trang wiki của bạn, kèm các trang đã dùng.",
    keywords: ["ai", "hỏi", "câu hỏi", "trả lời", "tìm kiếm", "nguồn", "trích dẫn", "trợ lý"],
    body: (
      <>
        <p>
          Tìm kiếm nhanh không chỉ liệt kê trang mà còn trả lời được câu hỏi. Mở tìm kiếm (<Kbd>Ctrl+K</Kbd>{" "}
          hoặc thanh tìm kiếm), gõ một câu hỏi như <Code>ip của hệ thống DMS SaaS là gì?</Code> rồi bấm{" "}
          <Code>Hỏi AI</Code> ở đầu kết quả, hoặc nhấn <Kbd>Ctrl+Enter</Kbd>. <Kbd>Enter</Kbd> thường vẫn
          mở kết quả đang chọn. Dòng này chỉ hiện khi quản trị viên đã kết nối AI và câu hỏi có ít nhất
          hai ký tự.
        </p>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>
            <strong>Câu trả lời</strong> ngắn, mỗi ý có một dấu số như <Code>1</Code>. Bấm dấu số để mở
            đúng trang nó lấy ra. Danh sách nhiều thứ (hệ thống kèm địa chỉ, tài khoản, máy chủ) được
            trả về dạng bảng. Bên dưới, <Code>Nguồn</Code> liệt kê các trang mà dấu số trỏ tới, mỗi trang
            một dòng - rê chuột vào để xem phần của trang đã được đọc. <Code>Cũng đã đọc</Code> được gập
            lại phía dưới và chỉ gồm các trang đã xem qua nhưng không được trích dẫn, nên không thể nhầm
            với nguồn.
          </li>
          <li>
            <strong>Quay lại</strong>: <Code>Kết quả</Code> hoặc <Kbd>Esc</Kbd> về kết quả thường (<Kbd>Esc</Kbd>{" "}
            lần nữa đóng tìm kiếm). Sửa câu hỏi sẽ thoát khỏi câu trả lời, vì nó thuộc về câu hỏi đã được
            viết cho.
          </li>
          <li>
            <strong>Nó đọc gì</strong>: chỉ các trang bạn mở được. Quyền trang và quyền space áp dụng đúng
            như tìm kiếm thường, nên trang bị hạn chế không bao giờ được đọc thay bạn. Mật khẩu, token và
            key được thay bằng <Code>[hidden]</Code> trước khi AI đọc và cả trong những gì nó viết - hãy mở
            trang nguồn để tự xem.
          </li>
          <li>
            <strong>Khi không có câu trả lời</strong>, nó nói rõ và gợi ý các trang có thể giúp ích. WikiHub
            không bao giờ hiện câu trả lời không dẫn được về trang nào: câu trả lời không có dấu trang
            hợp lệ sẽ bị bỏ.
          </li>
          <li>
            <strong>Chi phí</strong>: một câu hỏi dùng chung giới hạn theo giờ với các tính năng AI khác.
            Hỏi lại đúng điều đó trong vòng một giờ, khi các trang không đổi, được trả từ bản đã lưu và
            không tốn gì. Câu hỏi không khớp trang nào sẽ không tới mô hình. Quản trị viên thấy phần này
            ở mục <Code>Hỏi đáp có nguồn</Code> trong thống kê dùng AI.
          </li>
        </ul>
        <Callout>
          AI có thể đọc nhầm một trang. Hãy mở các nguồn trước khi dựa vào câu trả lời cho việc quan trọng.
        </Callout>
      </>
    ),
  },
  {
    id: "chat-with-ai",
    title: "Chat với trợ lý AI",
    category: "Workspace",
    description: "Khung chat ở mọi trang: hỏi, hỏi tiếp, và xem mỗi câu trả lời đến từ trang wiki hay trang web nào.",
    keywords: ["ai", "chat", "trợ lý", "câu hỏi", "hỏi tiếp", "nguồn", "tìm kiếm web", "kiến thức chung"],
    body: (
      <>
        <p>
          Khi quản trị viên đã kết nối AI, nút <Code>Chat với AI</Code> (biểu tượng tia sáng) xuất hiện trên
          thanh trên cùng của mọi trang, cạnh chuông thông báo. Nó mở một khung bên phải để bạn hỏi và hỏi tiếp: câu như{" "}
          <Code>còn địa chỉ của nó?</Code> được hiểu dựa trên các tin nhắn trước. Câu trả lời hiện dần
          từng chữ; <Kbd>Enter</Kbd> để gửi (<Kbd>Shift+Enter</Kbd> xuống dòng).
        </p>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>
            <strong>Kích thước</strong>: kéo cạnh trái của khung để rộng ra hoặc hẹp lại (bấm đúp vào
            cạnh để về mặc định), dùng nút mở rộng để chiếm cả trang, hoặc dùng phím mũi tên khi đang
            chọn cạnh. Khi khung rộng, danh sách đoạn chat cũng chỉnh rộng hẹp theo cách đó bằng cạnh
            phải của nó. Cả hai độ rộng được nhớ trong trình duyệt này. Bấm ra ngoài khung thì khung
            đóng lại; cuộc trò chuyện vẫn còn.
          </li>
          <li>
            <strong>Câu trả lời đến từ đâu</strong>: trước hết là wiki của bạn, với các dấu số như{" "}
            <Code>1</Code> mở trang tương ứng và danh sách <Code>Sources</Code>, giống như trong tìm
            kiếm. Thông tin về hệ thống, tài khoản, con người của bạn chỉ lấy từ wiki.
          </li>
          <li>
            <strong>Internet</strong>: nếu quản trị viên bật tìm kiếm web, chat có thể tra cứu câu hỏi
            công khai, kỹ thuật mà wiki chưa có. Bạn sẽ thấy <Code>Đang tìm trên web: ...</Code> kèm
            đúng câu truy vấn, và câu trả lời liệt kê các trang trong mục <Code>Từ web</Code> với dấu
            như <Code>w1</Code>, mở ở tab mới. Chỉ câu truy vấn ngắn đó rời khỏi WikiHub - không bao
            giờ là trang wiki - và địa chỉ, e-mail, tên máy chủ nội bộ được loại khỏi truy vấn trước.
            Nếu dịch vụ tìm kiếm không thấy gì, hoặc chỉ ra các trang về chuyện khác (loại miễn phí
            sau gateway đôi khi như vậy), WikiHub thử các nguồn miễn phí không cần khóa - web mở
            (Bing, DuckDuckGo), tiêu đề Google News và Wikipedia - rồi đọc nội dung các trang tìm được,
            vẫn chỉ gửi đi câu truy vấn ngắn đó.
          </li>
          <li>
            <strong>Hỏi tiếp và số liệu</strong>: các tin nhắn trước được dùng làm ngữ cảnh, nên{" "}
            <Code>tôi ở Cam Ranh</Code> sau câu <Code>thời tiết hôm nay thế nào?</Code> vẫn được hiểu.
            Khi câu hỏi thiếu điều nó phụ thuộc vào (một thành phố), trợ lý sẽ hỏi lại trước. Với thời
            tiết, nó đọc số đo thật (nhiệt độ, độ ẩm, gió, khả năng mưa) và nêu rõ nguồn; với các câu
            hỏi khác, nó còn đọc nội dung của vài trang web đầu tiên chứ không chỉ phần mô tả, nên có
            thể trích được số liệu trên đó. Chỉ tải trang từ địa chỉ công khai.
          </li>
          <li>
            <strong>Kiến thức chung</strong>: chỉ với lời chào, phép tính đơn giản hoặc định nghĩa
            của một khái niệm chung, AI mới có thể trả lời bằng kiến thức của nó. Câu trả lời như vậy
            luôn có nhãn <Code>Chưa được kiểm chứng với wiki hay trang web nào</Code>; hãy xem như gợi
            ý. AI không bao giờ trả lời theo trí nhớ về một công ty, con người, sản phẩm hay sự kiện
            cụ thể, cũng không đưa ra danh sách, tên, số liệu hay ngày tháng theo cách đó.
          </li>
          <li>
            <strong>Không bịa đặt</strong>: mọi thông tin, mục trong danh sách, con số và ví dụ trong
            câu trả lời phải có trong một nguồn được dẫn. Danh sách mà nguồn chỉ có một phần sẽ không
            được tự điền thêm: câu trả lời đưa ra các mục tìm thấy và nói rõ phần còn thiếu. Với trang
            web dài, trợ lý đọc phần liên quan đến câu hỏi trước, và đọc tiếp trang khi phần đó chưa
            đủ câu trả lời. Khi không có gì trả lời được câu hỏi, trợ lý nói thẳng là không tìm thấy
            và gợi ý nơi nên tìm (cách hỏi khác, loại trang hay nhóm có thể biết) thay vì đoán.
          </li>
          <li>
            <strong>Giải thích và dịch</strong>: bôi đen một từ, cụm từ hay câu trong câu hỏi hoặc câu
            trả lời, nút AI nhỏ sẽ hiện ở cuối đoạn chọn, giống như trong trang. Nó giải thích (mặc định
            bằng tiếng Việt) hoặc dịch; nút quả cầu đổi ngôn ngữ. Chỉ khi bạn chọn thì mới gửi đi, và hỏi
            lại cùng nội dung thì không tốn thêm.
          </li>
          <li>
            <strong>Chat biết tài khoản của bạn.</strong> Hỏi <Code>tôi có quyền truy cập những space nào?</Code>,{" "}
            <Code>vai trò của tôi trong OPS là gì?</Code>, <Code>đổi mật khẩu thế nào?</Code> hoặc{" "}
            <Code>sao tôi không xem được trang này?</Code> — chat trả lời từ space, vai trò và quyền
            của chính bạn cùng cách WikiHub hoạt động, kèm các nút dưới câu trả lời để mở nhanh trang cần
            đến (Space, tài khoản, hướng dẫn sử dụng; với quản trị viên còn có trang Quản trị tương ứng).
            Chat chỉ đọc tài khoản của bạn, và chỉ hiện nút Quản trị cho người được phép mở.
          </li>
          <li>
            <strong>Chat làm giúp bạn.</strong> Hỏi <Code>tạo space abc và viết trang hướng dẫn
            Prometheus trong đó</Code> và chat đưa ra một kế hoạch ngắn - ví dụ{" "}
            <Code>Tạo space &quot;abc&quot;</Code>, rồi <Code>Tạo trang &quot;Hướng dẫn
            Prometheus&quot;</Code> (nội dung do AI soạn) - kèm nút <Code>Xác nhận và thực hiện</Code>{" "}
            và <Code>Hủy</Code>. Chưa có gì thay đổi cho đến khi bạn xác nhận, và việc chạy bằng quyền
            của chính bạn: việc bạn không tự làm được thì chat cũng không làm, bước nào bạn không
            được phép sẽ được liệt kê là không thực hiện được. Chat tạo được space và trang, thêm
            người vào space kèm vai trò, và đánh dấu yêu thích space. Mỗi bước xong có liên kết{" "}
            <Code>Mở</Code>. Nếu một bước lỗi thì các bước sau không chạy.
          </li>
          <li>
            <strong>Chat đọc hướng dẫn này.</strong> Câu hỏi về cách WikiHub hoạt động (sao lưu, phân
            quyền, tải tệp, phím tắt...) được trả lời từ các mục của trang Trợ giúp. Nếu tính năng
            thuộc về quản trị viên mà bạn không phải, chat sẽ nói rõ và cho biết nên hỏi ai.
          </li>
          <li>
            <strong>Chat tự quyết định tìm ở đâu.</strong> Khi cho phép dùng internet, câu hỏi về
            thời điểm hiện tại hoặc tin tức (hôm nay, hôm qua, ngày tháng, giá cả, thời tiết) hay
            câu mà wiki của bạn không rõ ràng có sẽ được tìm trên web trước khi viết câu trả lời; câu
            về wiki và tài khoản của bạn thì trả lời từ đó. Câu trả lời không đi đến đâu được xem lại
            một lần, và lựa chọn cho một câu hỏi được nhớ 10 phút nên hỏi lại sẽ đi cùng đường.
          </li>
          <li>
            <strong>Dễ đọc hơn.</strong> Câu trả lời được trình bày để lướt nhanh: câu đầu in đậm
            nêu đáp án, các bước thành danh sách đánh số, bảng khi nhiều thứ có nhiều thông tin, <Code>code</Code>{" "}
            cho thứ cần gõ, <em>chữ nghiêng</em> cho thuật ngữ, khung trích dẫn cho lời lấy từ trang, hộp
            lưu ý có màu (Mẹo, Cảnh báo, Quan trọng, Ghi chú) cho điều không được bỏ sót, và tô nền cho
            giá trị quan trọng nhất. Màu chỉ dành cho những chỗ đó, phần còn lại để thường.
          </li>
          <li>
            <strong>Chat luôn mở.</strong> Khung chat vẫn mở khi bạn sang trang khác - kể cả qua các nút
            chat đưa ra - cùng cuộc trò chuyện bên trong. Chỉ đóng khi bạn bấm ra ngoài, bấm <Kbd>Esc</Kbd>{" "}
            trong khung hoặc bấm dấu X.
          </li>
          <li>
            <strong>Token.</strong> Dòng chữ mờ cuối câu trả lời cho biết AI đã đọc (<em>vào</em>)
            và viết (<em>ra</em>) bao nhiêu token cho câu đó, khi dịch vụ AI có báo về.
          </li>
          <li>
            <strong>Mức chi tiết.</strong> Dưới ô nhập, chọn <Code>Ngắn gọn</Code> (câu trả lời kèm
            các chi tiết chính trong vài ý), <Code>Vừa phải</Code> (trả lời đầy đủ: các bước, giá
            trị, lý do và điều kiện) hoặc <Code>Chi tiết</Code> (bài dài: bối cảnh, từng bước, ví dụ,
            giới hạn và cách xử lý khi lỗi). Câu trả lời chỉ dài đến mức các trang nguồn cho phép, và
            câu dài hơn thì viết lâu hơn. Lựa chọn được nhớ trong trình duyệt này và áp dụng cho câu
            hỏi tiếp theo; muốn xem câu trả lời cũ ở mức khác, đổi mức rồi bấm{" "}
            <Code>Trả lời lại</Code> ở câu hỏi.
          </li>
          <li>
            <strong>Câu hỏi trước đó.</strong> Trong ô nhập, bấm <Kbd>↑</Kbd> để nạp lại câu hỏi
            vừa hỏi, bấm tiếp để lùi thêm, và <Kbd>↓</Kbd> để đi lên các câu sau - tới cuối thì quay
            về phần bạn đang gõ dở. Con trỏ nằm ở cuối câu nên bạn sửa được rồi gửi. Với câu hỏi
            nhiều dòng, mũi tên di chuyển trong văn bản.
          </li>
          <li>
            <strong>Đoạn chat.</strong> Mỗi chủ đề có thể có một đoạn chat riêng. <Code>Chat mới</Code>{" "}
            tạo đoạn mới (<Kbd>Ctrl+Shift+O</Kbd> khi đang ở trong khung chat) và các đoạn cũ vẫn còn
            trong danh sách: nằm cạnh cuộc trò chuyện khi khung rộng, nếu không thì mở bằng nút ở góc
            trên bên trái, và các đoạn gần nhất nằm dưới tên đoạn chat. <Code>Ẩn danh sách chat</Code> thu
            danh sách cạnh cuộc trò chuyện thành một dải hẹp, từ đó vẫn tạo đoạn mới, tìm và mở lại
            danh sách được; trên khung hẹp, đóng danh sách hoặc vuốt nó sang trái. Đoạn chat được đặt
            tên theo câu hỏi đầu cho tới khi AI đặt cho một tên ngắn (tính vào hạn mức AI của bạn);
            bạn có thể tự đổi tên bằng cách bấm vào tên ở đầu khung rộng, bằng{" "}
            <Code>Đổi tên đoạn chat này</Code> dưới tên ở khung hẹp, hoặc bằng <Code>⋯</Code> hay{" "}
            <Kbd>F2</Kbd> trong danh sách, và tên bạn đặt không bao giờ bị thay. Ghim để giữ đoạn chat
            ở trên cùng. <Code>⋯</Code> còn có <Code>Xuất ra file</Code> cho riêng đoạn đó. Phần bạn
            đang gõ chưa gửi và các tệp đang chờ trong ô nhập đi theo đúng đoạn chat đã đưa vào.{" "}
            <Code>⋯</Code> hoặc <Kbd>Delete</Kbd> xóa đoạn chat
            cùng toàn bộ nội dung, sau khi bạn xác nhận. <Code>Tìm đoạn chat</Code>{" "}
            (<Kbd>Ctrl+K</Kbd> khi danh sách đang hiện) tìm trong tên và mọi nội dung, có dấu hay
            không dấu đều được, rồi mở đúng tin nhắn tìm thấy. Bạn có thể mở đoạn chat khác trong
            khi một câu trả lời đang được viết; dấu chấm cho biết đoạn nào có câu trả lời mới.
          </li>
          <li>
            <strong>Trí nhớ của đoạn chat dài.</strong> AI đọc các tin nhắn gần nhất cùng mỗi câu
            hỏi. Với đoạn chat dài, các tin cũ được tự động tóm tắt (cũng tính vào hạn mức AI), và
            dòng <Code>Đã tóm tắt … tin nhắn trước để AI ghi nhớ</Code> đánh dấu vị trí; bấm vào để
            xem AI đang nhớ gì.
          </li>
          <li>
            <strong>Hỏi nhiều câu liên tiếp.</strong> Không cần đợi trả lời xong: cứ gõ tiếp và
            bấm <Kbd>Enter</Kbd>. Khi ô nhập có chữ, nút <Code>Dừng</Code> trở thành nút gửi; xóa
            trống ô nhập nếu muốn dừng câu trả lời. Tối đa 10 câu chờ phía trên ô nhập và lần lượt
            được gửi khi có câu trả lời, đúng trong đoạn chat của chúng kể cả khi bạn mở đoạn khác.
            Dấu <Code>×</Code> bỏ một câu khỏi hàng. Sau khi bạn bấm <Code>Dừng</Code>, khi câu trả
            lời bị lỗi hoặc sau khi tải lại trang, các câu được giữ lại cho tới khi bạn bấm{" "}
            <Code>Gửi ngay</Code>. Mỗi câu tính vào hạn mức AI lúc được gửi.
          </li>
          <li>
            <strong>Đoạn chat được lưu ở đâu.</strong> Chỉ trong trình duyệt này, theo tài khoản của
            bạn - không lưu trên máy chủ, nên máy hoặc trình duyệt khác sẽ không thấy. Chúng được mã
            hóa bằng khóa chỉ cấp cho bạn khi đang đăng nhập: sau khi bạn đăng xuất, người mở dữ liệu
            trình duyệt không đọc được (kể cả tên file đính kèm và phần đang gõ dở). Với địa chỉ{" "}
            <Code>http</Code> thường thì đường truyền mạng không được bảo vệ, và file đã xuất ra không
            được mã hóa. Nếu quản trị viên đổi khóa của máy chủ, các đoạn đã lưu không đọc được cho tới
            khi khóa cũ được đặt lại; nếu không lấy được khóa thì có thông báo, và không gì được lưu
            thêm hay bị xóa cho tới khi bạn tải lại trang. Chúng vẫn còn sau khi bạn đăng xuất; xóa dữ liệu trình duyệt sẽ làm mất, và khi bộ nhớ trình duyệt đầy
            thì các đoạn cũ nhất không được ghim sẽ bị bỏ, kèm thông báo tên những đoạn của bạn đã bị
            bỏ (đoạn nào cần giữ lâu dài thì hãy xuất ra file). Trên máy dùng chung, hãy xóa những gì
            người khác không nên thấy. Quản trị viên xem với tư cách người khác không thấy đoạn chat
            của người đó và cũng không lưu lại gì.
          </li>
          <li>
            <strong>Cuộc trò chuyện.</strong> <Code>Dừng</Code> hủy câu trả lời: câu hỏi vẫn còn, kèm
            phần đã viết và ghi chú bạn đã hủy, và <Code>Thử lại</Code> hỏi lại lần nữa. Rê chuột vào một câu hỏi và bấm <Code>Trả lời lại</Code> để nhận câu trả lời
            mới; câu trả lời cũ vẫn còn, dùng mũi tên <Code>1 / 2</Code> để quay lại. Từ một câu trả lời trong tìm kiếm, <Code>Tiếp tục trong chat</Code> sẽ chuyển
            sang chat. Nút tải xuống ở đầu khung chat lưu cả cuộc trò chuyện thành file Markdown: mọi câu hỏi, câu trả lời kèm trang, tệp và trang web đã dùng - để lưu lại, hoặc gửi đi khi một câu trả lời sai. Câu trả lời quá dài phải dừng giữa chừng sẽ ghi rõ ở cuối; gõ <Code>tiếp tục</Code> (hoặc chỉ ra phần còn thiếu) để xem phần còn lại. Muốn hỏi nhiều câu một lúc - dán nguyên một bài kiểm tra hay biểu mẫu - hãy giữ số thứ tự (<Code>Câu hỏi 1</Code>, <Code>Câu 2</Code>...): mỗi câu được tìm riêng và trả lời lần lượt theo đúng số, với phương án đúng của câu trắc nghiệm. Mỗi câu hỏi dài tối đa 4.000 ký tự; gần tới giới hạn sẽ có bộ đếm. Muốn hỏi về tài liệu của riêng bạn, bấm biểu tượng kẹp giấy cạnh ô nhập (hoặc kéo-thả, dán file vào đó): tối đa 3 file mỗi cuộc trò chuyện, dạng Word, PDF, Excel, CSV, HTML, Markdown hoặc văn bản, mỗi file tối đa 20 MB. Trợ lý đọc file <em>cùng với</em> wiki - &ldquo;bản nháp của tôi có đúng quy định không?&rdquo; - và trích dẫn là <Code>[f1]</Code>, <Code>[f2]</Code>; bấm vào để xem đoạn đã đọc. File hiện ngay trên câu hỏi được gửi kèm, và mọi câu hỏi sau trong cuộc trò chuyện đều đọc lại nó, nên chỉ cần đính kèm một lần. File của bạn được ưu tiên: câu trả lời được tìm trong file trước, wiki chỉ dùng để bổ sung hoặc đối chiếu. Với file dài, trợ lý đọc phần đầu và các đoạn hoặc hàng bảng khớp với câu hỏi (mỗi hàng của bảng tính giữ tên dịch vụ hoặc mục mà nó thuộc về). Dán đoạn chữ dài hơn giới hạn của ô nhập thì đoạn đó tự được đính kèm thành file văn bản. Câu hỏi đếm hoặc liệt kê trên một bảng lớn trong trang (&ldquo;BinhNT phụ trách bao nhiêu tiêu chí?&rdquo;) sẽ đọc mọi hàng có nhắc tới điều bạn hỏi, nên con số đếm được tính trên cả bảng. Một cái tên được nhận ra dù bảng viết kiểu nào - <Code>BinhNT</Code>, <Code>BìnhNT</Code>, <Code>Binh NT</Code> hay <Code>Bình NT</Code> - và tính là một, câu trả lời cũng nêu các cách viết đã gặp. Chỉ phần chữ được giữ, riêng cho bạn và trong một ngày kể từ câu hỏi cuối, không bao giờ lưu vào wiki; sau đó hãy đính kèm lại. PDF ảnh quét không có chữ để đọc.
          </li>
          <li>
            <strong>Quản trị viên</strong> bật tại Quản trị, Trợ lý AI, <Code>Tìm kiếm web</Code>: chọn
            tìm kiếm của chính gateway AI (không cần key), Tavily, Brave Search hoặc Serper (dán key) và
            bấm <Code>Thử tìm kiếm</Code>, nút này chỉ thử dịch vụ bạn đã chọn. Mặc định tắt. Dịch vụ
            trả phí ổn định hơn loại miễn phí sau gateway.
          </li>
        </ul>
        <Callout>
          AI có thể sai, trang web cũng có thể sai. Hãy mở các nguồn trước khi dựa vào câu trả lời cho
          việc quan trọng.
        </Callout>
      </>
    ),
  },
  {
    id: "user-messages",
    title: "Nhắn tin trực tiếp & Nhóm chat",
    category: "Workspace",
    description:
      "Trò chuyện thời gian thực 1-1 và theo nhóm từ thanh đầu trang, khung chat nổi góc phải hoặc không gian /messages.",
    keywords: [
      "messages",
      "tin nhắn",
      "chat",
      "messenger",
      "nhóm chat",
      "cảm xúc",
      "đính kèm",
      "chia sẻ trang",
      "đã xem",
      "đang nhập",
      "bình chọn",
      "poll",
      "mention",
      "thông báo desktop",
      "chủ đề",
      "biệt danh",
      "ghim",
      "chuyển tiếp",
    ],
    body: (
      <>
        <p>
          Thành viên đã đăng nhập có thể nhắn tin trực tiếp cho nhau theo thời gian thực ở bất kỳ
          đâu trong WikiHub mà không cần rời trang đang đọc:
        </p>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>
            <strong>Nút Tin nhắn &amp; khung chat nổi</strong>: bấm biểu tượng tin nhắn cạnh chuông
            thông báo trên thanh đầu trang để xem các cuộc trò chuyện gần đây, lọc theo{" "}
            <Code>Tất cả</Code>, <Code>Chưa đọc</Code> hoặc <Code>Nhóm</Code>, tìm đồng nghiệp,
            bật/tắt âm thanh chuông báo, thông báo desktop hoặc tạo hội thoại mới. Mở một cuộc trò
            chuyện sẽ bật khung chat nổi ở góc dưới bên phải (có thể thu gọn thành bong bóng ảnh đại
            diện; menu cài đặt mở ra phía ngoài bên trái khung chat).
          </li>
          <li>
            <strong>Không gian /messages đầy đủ</strong>: mở mục <strong>Tin nhắn</strong> ở thanh
            bên trái, bấm <strong>Mở toàn bộ Messenger</strong>, hoặc gõ <Kbd>:messages</Kbd> trong
            Tìm kiếm nhanh để dùng giao diện 3 thẻ cân đối (danh sách hội thoại, dòng tin nhắn với
            tiêu đề bấm thẳng tới trang cá nhân, và cột thông tin cố định bên phải kèm 3 nút tròn{" "}
            <strong>Trang cá nhân</strong>, <strong>Tắt thông báo</strong>,{" "}
            <strong>Tìm kiếm</strong>, kho ảnh/tệp và quản lý nhóm).
          </li>
          <li>
            <strong>Hồ sơ người dùng</strong>: bấm nút <strong>Nhắn tin</strong> ngay trên thẻ xem
            nhanh hoặc trang cá nhân của đồng nghiệp để mở đoạn chat 1-1 lập tức.
          </li>
          <li>
            <strong>Nhóm chat</strong>: tạo cuộc trò chuyện nhóm, đổi tên và tải ảnh đại diện nhóm,
            thêm hoặc xóa thành viên, và rời nhóm an toàn (quyền trưởng nhóm tự động chuyển giao nếu
            trưởng nhóm rời đi).
          </li>
          <li>
            <strong>Bình chọn (Polls), ảnh, tệp đính kèm, liên kết &amp; trang Wiki</strong>: bấm nút{" "}
            <Code>+</Code> ở ô nhập để <strong>Tạo cuộc thăm dò ý kiến</strong> (chọn 1 hoặc nhiều
            đáp án, cho phép thành viên thêm lựa chọn, xem avatar người bình chọn và đóng bình
            chọn); đính kèm nhiều ảnh/tệp (tối đa 5 MB mỗi tệp) bằng nút kẹp giấy, kéo-thả hoặc dán{" "}
            <Kbd>Ctrl+V</Kbd>; xem ảnh phóng to; hiển thị thẻ xem trước liên kết gọn cho đường dẫn
            web; và chia sẻ thẻ trang Wiki (quyền xem trang luôn được kiểm tra theo từng người nhận
            để bảo mật nội dung riêng tư).
          </li>
          <li>
            <strong>@mention, cảm xúc, trả lời, ghim, chuyển tiếp, sửa &amp; thu hồi</strong>: gõ{" "}
            <Code>@</Code> để nhắc tên thành viên (thông báo nhắc tên xuyên qua tắt tiếng để đổ
            chuông, tự bật khung chat và thông báo desktop; nhấn vào <Code>@tên</Code> để mở thẻ hồ
            sơ cá nhân), thả cảm xúc gọn ở góc bong bóng với <Code>👍 ❤️ 😂 😮 😢 😡</Code>, trích
            dẫn trả lời và nhảy tới tin gốc, ghim tin nhắn quan trọng lên đầu đoạn chat, chuyển tiếp
            tin nhắn sang người dùng hoặc nhóm khác, chỉnh sửa tin đã gửi hoặc thu hồi tin nhắn (xóa
            luôn tệp đã tải lên). Trạng thái trực tuyến, đang nhập và ảnh đại diện đã xem kèm thời
            điểm đọc cập nhật theo thời gian thực.
          </li>
          <li>
            <strong>Chủ đề SVG phẳng, biệt danh, tắt thông báo &amp; quyền bật/tắt</strong>: tùy
            chỉnh hội thoại với 14 chủ đề màu phẳng kèm nền họa tiết SVG vẽ vector không dùng gradient
            (mặc định chat 1-1 thừa hưởng theme hiệu ứng chào mừng của đối phương), chỉnh sửa biệt
            danh thành viên trực tiếp theo từng dòng, hoặc tắt tiếng thông báo theo 15 phút, 1 giờ,
            8 giờ, 24 giờ hoặc cho tới khi bật lại. Quản trị viên có thể bật/tắt tính năng nhắn tin
            trong <em>Quản trị &rarr; Cài đặt</em>, và nhắn tin bị chặn khi đang giả lập tài khoản
            khác.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: "my-work",
    title: "Tìm các trang bạn đã ghé thăm, chỉnh sửa hoặc lưu",
    category: "Workspace",
    description:
      "Ba màn hình hoạt động cá nhân cho lịch sử của riêng bạn - chưa có trong sidebar, nhưng chỉ cách một URL.",
    keywords: [
      "recently visited",
      "recently worked on",
      "history",
      "lịch sử",
      "my work",
      "saved",
      "đã lưu",
      "activity",
      "hoạt động",
    ],
    body: (
      <>
        <p>
          Ngoài luồng hoạt động toàn workspace trên <strong>Home</strong>, WikiHub
          còn giữ ba màn hình lịch sử cá nhân của riêng bạn:
        </p>

        <Callout variant="note" title="CHƯA ĐƯỢC LIÊN KẾT TỪ SIDEBAR">
          Các trang này đã tồn tại và hoạt động ngay hôm nay, nhưng chưa có mục
          menu nào trỏ đến chúng - hãy đánh dấu (bookmark) trang nào bạn dùng.
        </Callout>

        <ul className="list-disc pl-5 space-y-2 text-sm">
          <li>
            <strong>
              Recently visited <Code>/recent/visited</Code>
            </strong>
            : các trang bạn đã mở trên thiết bị này, mới nhất trước. Chỉ lưu trong
            trình duyệt này, giống <Code>Save for later</Code> bên dưới.
          </li>
          <li>
            <strong>
              Recently worked on <Code>/recent/worked-on</Code>
            </strong>
            : các trang bạn đã tự tạo hoặc chỉnh sửa. Danh sách này được lấy từ
            server, nên giống nhau trên mọi thiết bị bạn đăng nhập.
          </li>
          <li>
            <strong>
              Saved for later <Code>/saved</Code>
            </strong>
            : mọi thứ bạn đã đánh dấu bằng nút <Code>Save for later</Code> (xem{" "}
            <em>Thích, lưu & chia sẻ một trang</em> bên dưới).
          </li>
        </ul>

        <p className="mt-3 text-sm">
          Bản thân <strong>Home</strong> (logo, hoặc <strong>Home</strong> trong
          sidebar) hiển thị một góc nhìn khác, cho toàn workspace:{" "}
          <strong>All updates</strong> - mọi trang mà bất kỳ ai đã chỉnh sửa, được
          nhóm theo tác giả - cùng với các space yêu thích của bạn ở bảng bên
          phải.
        </p>
      </>
    ),
  },
  {
    id: "page-engagement",
    title: "Thích, lưu & chia sẻ một trang",
    category: "Workspace",
    description:
      "Đánh dấu các trang hữu ích, lưu những trang bạn sẽ cần lại, và khoá riêng một trang nhạy cảm.",
    keywords: [
      "like",
      "thích",
      "save for later",
      "share",
      "chia sẻ",
      "bookmark",
      "page access",
      "restrict",
      "restriction",
      "giới hạn",
    ],
    body: (
      <>
        <p>
          Bên trên tiêu đề của một trang, thanh công cụ của trang mang theo một số
          thao tác nhỏ, tách biệt với việc chỉnh sửa:
        </p>

        <Screenshot
          src="/help/page-engagement-row.png"
          alt="Đầu một trang: breadcrumb, các nút Create, Edit, TL;DR, Save for later, Pin page và Share, rồi tiêu đề cùng thông tin trang và nhãn trên cùng một dòng"
          caption="Create, Edit, TL;DR, Save for later, Pin page và Share ở trên cùng; Like nằm phía trên phần bình luận."
        />

        <ul className="list-disc pl-5 space-y-2 text-sm">
          <li>
            <strong>Like</strong>: nhấn biểu tượng ngón tay cái phía trên phần bình luận,
            cạnh số bình luận, để đánh dấu một trang là hữu ích. Số lượt thích hiển thị cho
            mọi người và biểu tượng tô xanh khi bạn đã thích - một tín hiệu nhẹ nhàng cho biết
            nội dung nào thực sự được đọc, không phải công cụ kiểm duyệt. Nhấn vào{" "}
            <strong>con số</strong> cạnh ngón tay cái để xem ai đã thích trang. Nhấn vào số bình
            luận bên cạnh để nhảy tới ô viết bình luận - ô này luôn dính ở đáy màn hình khi bạn
            đọc, nên có thể bình luận từ bất kỳ đâu trên trang.
          </li>
          <li>
            <strong>Save for later</strong>: nhấn nút ngôi sao{" "}
            <Code>Save for later</Code> để đánh dấu một trang.
            <Callout variant="important" title="CHỈ TRÊN THIẾT BỊ NÀY">
              Trạng thái Saved-for-later được lưu trong trình duyệt này, không
              phải tài khoản của bạn - lưu trên laptop sẽ không hiện trên điện
              thoại, và xoá dữ liệu trình duyệt cũng xoá luôn. Mọi thứ bạn đã lưu
              được liệt kê tại <Code>/saved</Code>.
            </Callout>
          </li>
          <li>
            <strong>Share</strong>: nhấn <Code>Share</Code> rồi chọn một tuỳ chọn.{" "}
            <Code>Sao chép liên kết trang</Code> đưa liên kết trực tiếp của trang vào clipboard, sẵn
            sàng dán vào chat hoặc email. <Code>Chia sẻ nội bộ…</Code> mở bảng chọn: tìm
            theo tên hoặc username, chọn một hoặc nhiều đồng nghiệp, nhập lời nhắn tùy chọn rồi nhấn{" "}
            <Code>Chia sẻ</Code> — mỗi người nhận được thông báo và (khi bật nhắn tin) tin nhắn
            trực tiếp tự động kèm thẻ trang này. <Code>Chia sẻ công khai…</Code> tạo liên kết chỉ-đọc có thời hạn
            và mật khẩu cho đối tác bên ngoài mà không cần tài khoản WikiHub. Chia sẻ không cấp thêm quyền: với space hoặc trang bị giới hạn,
            người không mở được trang vẫn hiện trong danh sách nhưng bị làm mờ, có ổ khoá và dòng{" "}
            <em>Không có quyền truy cập trang hoặc space này</em>, và không chọn được. Mỗi người
            được chia sẻ cộng một vào số lượt chia sẻ cạnh số like và bình luận dưới trang; bấm vào
            con số đó để chia sẻ tiếp. Trang tổng quan của space chỉ có <Code>Share</Code> để sao
            chép liên kết. Xem <em>Chia sẻ trang</em> để biết đầy đủ về liên kết công khai.
          </li>
          <li>
            <strong>Theo dõi</strong> (Watch): nhấn <Code>Watch</Code> để được báo khi trang thay đổi - cho riêng
            trang này, cho nó và các trang con, hoặc cho cả space. Xem{" "}
            <em>Theo dõi trang &amp; ai đang ở trang</em>.
          </li>
          <li>
            <strong>TL;DR</strong>: nhấn <Code>TL;DR</Code> trên thanh công cụ để xem bản tóm tắt
            ngắn do AI viết, dạng Markdown (từ khoá in đậm, mã, danh sách), viết bằng cùng ngôn ngữ
            với trang. Bản tóm tắt được lưu cho đến khi trang thay đổi nên mở lại là có ngay; <Code>Tóm tắt lại</Code> yêu cầu
            một bản mới. Bản tóm tắt viết bằng ngôn ngữ của chính trang; nút chuyển ở phía trên đổi
            sang <Code>English</Code> hoặc <Code>Tiếng Việt</Code> (và <Code>Ngôn ngữ trang</Code>{" "}
            để quay lại). Chuyển ngôn ngữ chỉ dịch bản tóm tắt bạn đã có, nên nhanh và nhẹ cho AI;
            chỉ khi nhấn <Code>Tóm tắt lại</Code> thì AI mới đọc lại trang và viết bản mới. Địa chỉ web trong bản tóm tắt là link bấm được, và tên một tệp đính kèm
            của trang sẽ mở tệp đó - để xem, và để sửa nếu bạn có quyền sửa trang. Nút{" "}
            <Code>i</Code> cạnh tiêu đề nhắc rằng AI có thể bỏ sót chi tiết.
            AI chỉ đọc các trang bạn vốn đã mở được, và mỗi người chỉ được tạo một số bản tóm tắt
            mới giới hạn mỗi giờ. Khi quản trị viên chưa kết nối endpoint, hộp thoại sẽ cho biết
            trợ lý AI chưa được thiết lập.
          </li>
          <li>
            <strong>Page access</strong>: trên một trang bạn có thể quản lý, nhấn{" "}
            <Code>Page access</Code> để mở cài đặt <strong>General access</strong>{" "}
            - <Code>Open</Code> hoặc <Code>Restricted</Code> - cùng bảng bên dưới,
            trông khác nhau tuỳ vào lựa chọn:
            <ul className="mt-1.5 list-disc space-y-1.5 pl-5">
              <li>
                <strong>Open</strong> (mặc định) liệt kê mọi người và mọi nhóm mà
                space đã cấp quyền truy cập, với quyền View/Edit hiện tại của họ
                đối với trang này được đánh dấu sẵn - không cần tìm kiếm hay thêm
                gì. Bỏ đánh dấu một ô chỉ chặn riêng người hoặc nhóm đó; mọi người
                khác không bị ảnh hưởng. Edit bị làm mờ với bất kỳ ai mà vai trò
                trong space của họ không bao gồm quyền đó, vì một giới hạn trang
                chỉ thu hẹp ai được sửa trong số những người space đã cho phép sửa
                - nó không bao giờ cấp thêm quyền sửa ngoài phạm vi đó. Cả View và
                Edit đều bị làm mờ (và đánh dấu sẵn) đối với một Admin của space,
                vì Admin bỏ qua mọi giới hạn ở cấp trang - chặn ở đây sẽ không có
                tác dụng gì, nên ô đó bị khoá thay vì đưa ra một điều khiển vô
                nghĩa.
              </li>
              <li>
                <strong>Restricted</strong> thay vào đó bắt đầu từ một danh sách
                cho phép trống, bạn tự xây dựng bằng cách tìm và thêm người hoặc
                nhóm cụ thể - bất kỳ ai không được thêm vào sẽ không thể thấy
                trang này, bất kể vai trò của họ trong space.
              </li>
            </ul>
            <Callout variant="tip" title="Trang con kế thừa quyền của trang cha">
              Giới hạn View và Edit áp dụng xuống mọi trang con. Trang con không có
              giới hạn riêng sẽ đi theo trang cha: ai xem hoặc sửa được trang cha thì
              cũng xem hoặc sửa được trang con, ngoài ra không ai khác. Mở{" "}
              <em>Page access</em> trên trang con như vậy sẽ thấy General access là{" "}
              <Code>Kế thừa page cha</Code>, kèm tên trang cha, và chỉ liệt kê những người
              trang cha cho phép, chỉ để xem - quyền Xem và Sửa đều theo trang cha.
              Chọn <Code>Hạn chế (danh sách riêng)</Code> để cho page này danh sách của
              riêng nó - lần đầu sẽ mở bảng nháp điền sẵn từ trang cha, chỉ áp dụng khi bạn
              bấm <Code>Lưu danh sách</Code>. Từ đó danh sách này quyết định cho page (và các
              trang con của nó): người có trong đó xem và sửa được dù trang cha chưa từng cho
              họ vào, còn người chỉ có trong danh sách của trang cha thì không vào được. Các
              chặn riêng đặt trên các trang phía trên vẫn áp dụng.
            </Callout>
            <Callout variant="tip" title="Tắt kế thừa để tùy chỉnh trang con">
              Mọi trang con đều có công tắc <strong>Kế thừa phân quyền từ page cha</strong>,
              mặc định bật. Tắt đi thì trang sẽ sao chép quyền của trang cha trước - lúc
              đó không ai được thêm hay mất quyền - rồi giữ thiết lập riêng: thêm người mà
              trang cha chưa cho phép, hoặc bớt người. Các trang con của nó sẽ theo nó,
              không theo các trang phía trên. Bật lại công tắc (có xác nhận) sẽ xóa thiết
              lập riêng và theo lại trang cha.
            </Callout>
            <Callout variant="tip" title="Ai đọc được page này?">
              Dòng ở cuối mỗi page trả lời câu hỏi đó, ví dụ{" "}
              <Code>11 người dùng và 1 nhóm xem được page này</Code>, đã tính cả giới hạn
              riêng của page lẫn phần kế thừa. Khi space Open và không có gì giới hạn, dòng
              này hiện <Code>Tất cả người dùng và tất cả nhóm xem được page này</Code>. Trang
              tổng quan của space hiện thông tin tương tự cho cả space.
            </Callout>
            <Callout variant="tip" title="Cả hai bảng đều mở ở chế độ chỉ đọc">
              Không bảng nào có thể nhấn được checkbox cho đến khi bạn nhấn nút{" "}
              <Code>Edit</Code> riêng của bảng đó - một cú nhấn nhầm không thể thay
              đổi quyền của ai. Nhấn <Code>Done</Code> khi bạn hoàn tất với bảng đó
              để khoá lại.
            </Callout>
            <Callout variant="tip" title="Chuyển chế độ không bao giờ xoá thiết lập của chế độ kia">
              Bật/tắt General access bao nhiêu lần tuỳ thích - danh sách cho phép
              Restricted hoặc các chặn Open bạn đã cấu hình sẽ luôn quay lại y
              nguyên mỗi lần, thay vì phải xây dựng lại từ đầu. <Code>Reset to
              default</Code> (có xác nhận trước) là cách chủ động để thực sự xoá
              chế độ đang hoạt động: Restricted đặt lại về danh sách cho phép
              trống, Open xoá mọi chặn.
            </Callout>
            <Callout variant="important" title="Bộ chọn của Restricted chỉ hiện người đã có trong space">
              Nó chỉ cho phép bạn tìm và chọn người hoặc nhóm mà space đã cấp
              quyền truy cập - giới hạn một trang cho ai đó còn bị chặn ngay từ
              cửa space sẽ chẳng làm được gì ngoài gây nhầm lẫn. Bất kỳ ai khác bạn
              tìm vẫn hiện ra, bị làm mờ và đánh dấu <Code>Not added to space</Code>
              ; hãy thêm họ vào <em>Access &amp; Permissions</em> của space trước,
              rồi quay lại đây. Trong space <strong>Open</strong>, mọi người đều đã
              có quyền truy cập nên mọi người dùng và nhóm đều chọn được ngay. Nếu ai đó sau này bị xoá khỏi space hoàn toàn, mọi
              giới hạn hoặc chặn ở cấp trang nhắc đến họ sẽ được dọn dẹp tự động.
            </Callout>
          </li>
        </ul>

        <p className="mt-3 text-sm text-muted-foreground">
          Trường hợp thực tế: một space vẫn mở cho cả nhóm, nhưng riêng trang ghi
          lại phân tích sự cố (postmortem) hoặc chính sách lương thưởng được
          chuyển sang <Code>Restricted</Code> và giới hạn chỉ cho những người cần.
          Hoặc ngược lại - một trang vẫn <Code>Open</Code>, nhưng một người không
          nên thấy nó (một quản lý đang xem phản hồi về chính họ) - nên chỉ cần bỏ
          đánh dấu View của riêng người đó.
        </p>
      </>
    ),
  },
  {
    id: "page-comments",
    title: "Bình luận, phản hồi & lượt thích",
    category: "Workspace",
    description:
      "Thảo luận ngay dưới nội dung trang: phản hồi theo chuỗi, thích một bình luận và nhắc đến đồng nghiệp.",
    keywords: [
      "comment",
      "bình luận",
      "reply",
      "phản hồi",
      "trả lời",
      "like",
      "thích",
      "mention",
      "nhắc",
      "@",
      "thảo luận",
    ],
    body: (
      <>
        <p>
          Mỗi trang có phần <strong>Bình luận</strong> bên dưới nội dung (phần này ẩn khi bạn đang
          chỉnh sửa trang). Bất kỳ ai <em>xem được</em> trang đều có thể bình luận, phản hồi và
          thích - bạn không cần quyền chỉnh sửa.
        </p>

        <p className="mt-3 font-semibold text-foreground">Viết và phản hồi:</p>
        <ul className="list-disc pl-5 space-y-1 text-sm">
          <li>
            Gõ vào ô rồi nhấn <Kbd>Enter</Kbd> (hoặc bấm <strong>Bình luận</strong>) để gửi;{" "}
            <Kbd>Shift</Kbd>+<Kbd>Enter</Kbd> để xuống dòng. Văn bản thường dùng được, <code>**đậm**</code>, <code>_nghiêng_</code>,{" "}
            <code>`code`</code> và liên kết cũng vậy.
          </li>
          <li>
            Chọn <strong>Phản hồi</strong> dưới một bình luận để trả lời nó. Các phản hồi nằm dưới
            bình luận mà chúng trả lời, theo dạng cây; bình luận có phản hồi hiện nút{" "}
            <strong>Xem N phản hồi</strong> để mở và <strong>Ẩn phản hồi</strong> để gập lại. Chuỗi
            quá sâu sẽ ngừng thụt vào sau vài cấp để vẫn dễ đọc. Bình luận dài (ví dụ một đoạn log)
            chỉ hiện vài dòng đầu kèm nút <strong>Xem thêm</strong> màu xanh để mở toàn bộ.
          </li>
          <li>
            Gõ <strong>@</strong> và một cái tên để <strong>nhắc đến</strong> ai đó: chọn bằng phím
            mũi tên và <Kbd>Enter</Kbd>, hoặc bấm chuột. Người được nhắc nhận được thông báo. Với
            space hoặc trang bị giới hạn, người không có quyền xem vẫn hiện trong danh sách nhưng bị
            làm mờ, có biểu tượng ổ khoá và dòng <em>Không có quyền xem trang này</em> - không chọn
            được cho đến khi họ được cấp quyền.
          </li>
        </ul>

        <p className="mt-3 font-semibold text-foreground">Thích, sửa và xoá:</p>
        <ul className="list-disc pl-5 space-y-1 text-sm">
          <li>
            Bấm <strong>Thích</strong> dưới bình luận để thích (chữ chuyển xanh); bấm lại để rút
            lượt thích. Khi bình luận đã có lượt thích, một huy hiệu ngón tay cái màu xanh kèm con số
            hiện ở cuối hàng - bấm vào để xem ai đã thích. Tác giả bình luận được báo một lần.
          </li>
          <li>
            Rê chuột vào bình luận rồi mở menu <strong>⋯</strong> (luôn hiện trên màn hình cảm ứng) để{" "}
            <strong>Sửa</strong> bình luận của mình - sau đó bình luận hiện <em>đã chỉnh sửa</em>.
          </li>
          <li>
            Cũng trong menu đó có <strong>Xoá</strong> cho bình luận của bạn. Chủ sở hữu space, quản trị viên
            space và quản trị viên hệ thống xoá được bình luận của bất kỳ ai. Xoá một bình luận
            cũng xoá toàn bộ phản hồi của nó, và WikiHub sẽ hỏi xác nhận trước.
          </li>
        </ul>

        <p className="mt-3 font-semibold text-foreground">Sắp xếp và lọc:</p>
        <ul className="list-disc pl-5 space-y-1 text-sm">
          <li>
            Khi page có từ hai bình luận trở lên, một menu ở cuối hàng like / bình luận (ban đầu
            hiện <strong>Cũ nhất</strong>) cho sắp xếp theo <strong>Cũ nhất</strong>,{" "}
            <strong>Mới nhất</strong> hoặc <strong>Nhiều like nhất</strong> - số like tính trên cả
            luồng. Mỗi lựa chọn có mô tả ngắn.
          </li>
          <li>
            Cũng menu đó cho lọc theo <strong>Nhắc tới tôi</strong> hoặc{" "}
            <strong>Bình luận của tôi</strong>, kèm số lượng. Luồng được giữ nguyên khi có bất kỳ
            bình luận nào khớp, và các phản hồi khớp tự mở ra. Chọn lại một kiểu sắp xếp để hiện tất cả.
          </li>
        </ul>

        <p className="mt-3 text-sm">
          Bạn được thông báo khi có người phản hồi bình luận của bạn, nhắc đến bạn, thích bình luận
          của bạn, hoặc bình luận trong một trang do bạn tạo - bấm vào thông báo trong{" "}
          <strong>chuông thông báo</strong>, WikiHub sẽ mở trang, tự mở luồng nếu đó là một phản
          hồi, cuộn bình luận vào giữa màn hình và làm nổi bật nó trong giây lát. Cách này vẫn hoạt
          động khi bạn đang ở sẵn trang đó. Bình luận được đưa vào sao lưu và khôi phục.
        </p>

        <h4 className="mt-4 text-sm font-semibold">
          Thuộc tính trang, tổng hợp trang con &amp; khối Editor nâng cao
        </h4>
        <ul className="mt-1.5 list-disc space-y-1.5 pl-5 text-sm">
          <li>
            <strong>Thuộc tính trang (Page Properties)</strong>: Người có quyền sửa có thể bấm vào
            nhãn trạng thái hoặc biểu tượng thông tin cạnh tiêu đề để gắn{" "}
            <strong>Trạng thái</strong> (Nháp, Đang cập nhật, Chính thức, Lỗi thời, Lưu trữ),{" "}
            <strong>Người phụ trách</strong> và các trường tùy chỉnh.
          </li>
          <li>
            <strong>Khối tổng hợp trang con (<code>/child-pages</code>)</strong>: Chèn bảng tổng hợp
            thuộc tính hoặc cây danh sách các trang con tự động, hỗ trợ lọc trạng thái và sắp xếp.
          </li>
          <li>
            <strong>Phím tắt &amp; khối nâng cao</strong>: Gõ <code>@</code> trong trình soạn thảo
            để nhắc tên đồng đội (tự gửi thông báo khi lưu) hoặc chèn ngày (<code>@today</code>);
            gõ <code>[[</code> để tìm và chèn nhanh link trang; dùng <code>/status</code> cho nhãn
            trạng thái nhiều màu, <code>/math</code> hoặc <code>$...$</code> cho công thức KaTeX,
            và <code>/whiteboard</code> cho bảng vẽ vector SVG tích hợp sẵn.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: "page-actions-menu",
    title: "Menu “⋯”: di chuyển, độ rộng xem, xuất & xoá",
    category: "Workspace",
    description:
      "Mọi thao tác trên trang ngoài việc chỉnh sửa văn bản đều nằm sau nút ⋯ cạnh tiêu đề trang.",
    keywords: [
      "move page",
      "di chuyển trang",
      "full width",
      "delete page",
      "xoá trang",
      "page tree",
      "reorganize",
      "more actions",
    ],
    body: (
      <>
        <p>
          Nhấn biểu tượng <Code>⋯</Code> (<strong>More page actions</strong>) cạnh{" "}
          <strong>Edit</strong> để thấy mọi thứ không phải chỉnh sửa trực tiếp:
        </p>

        <Screenshot
          src="/help/page-actions-menu.png"
          alt="Menu More page actions đang mở, liệt kê Move page, Page history, Page access, Labels, Attachments, View, Export, và Delete page"
          caption="Move page, Page history, Page access, Labels, Attachments, View, Export, Delete page."
        />

        <ul className="list-disc pl-5 space-y-1.5 text-sm">
          <li>
            <strong>Move page</strong>: chọn một <strong>Space</strong> đích và một{" "}
            <strong>Parent page</strong> (có thể tìm kiếm, hoặc{" "}
            <Code>Top-level page</Code>) để chuyển một trang đến bất kỳ đâu - kể
            cả sang một space khác. Các trang con di chuyển theo, và bộ chọn sẽ
            không cho bạn thả một trang vào bên trong một trang con cháu của chính
            nó.
          </li>
          <li>
            <strong>Page history</strong>: mở dòng thời gian các phiên bản (xem{" "}
            <em>Lịch sử phiên bản, So sánh trực quan & Xuất tệp</em>).
          </li>
          <li>
            <strong>Import from file…</strong>: chuyển tài liệu thành các trang
            con mới (xem <em>Nhập tài liệu thành trang mới</em> trong Attachments
            &amp; Media).
          </li>
          <li>
            <strong>View</strong> → <strong>Full width</strong> /{" "}
            <strong>Normal width</strong>: mở rộng cột đọc, hữu ích cho các trang
            dày đặc bảng biểu hoặc ảnh chụp màn hình.
          </li>
          <li>
            <strong>Export</strong> → <strong>HTML</strong> / <strong>PDF</strong>{" "}
            / <strong>Word</strong>: xem <em>Lịch sử phiên bản, So sánh trực quan &
            Xuất tệp</em> để biết chính xác mỗi định dạng giữ lại những gì.
          </li>
          <li>
            <strong className="text-danger">Delete page</strong>: chuyển trang vào thùng
            rác của space, có thể khôi phục trong 30 ngày (xem{" "}
            <em>Thùng rác</em>).
          </li>
        </ul>

        <Callout variant="warning" title="XOÁ KHÔNG BAO GIỜ LÀM MỒ CÔI TRANG CON">
          Xoá một trang sẽ đưa các trang con của nó lên một cấp thay vì xoá luôn
          chúng - nội dung của các trang con luôn được giữ và có thể truy cập.
        </Callout>
      </>
    ),
  },

  {
    id: "trash",
    title: "Thùng rác",
    category: "Workspace",
    description:
      "Trang bị xoá nằm 30 ngày trong thùng rác của space, rồi mới bị xoá hẳn.",
    keywords: [
      "trash",
      "thùng rác",
      "recycle bin",
      "trang đã xoá",
      "khôi phục",
      "restore",
      "hoàn tác xoá",
      "dọn thùng rác",
      "xoá vĩnh viễn",
    ],
    body: (
      <>
        <p>
          Xoá một trang không xoá nó ngay. Trang được chuyển vào <strong>thùng rác</strong>{" "}
          của space, giữ nguyên lịch sử phiên bản, bình luận, lượt thích và tệp đính kèm, và
          nằm đó mặc định <strong>30 ngày</strong> (quản trị viên đổi khoảng này tại{" "}
          <strong>Quản trị → Cài đặt → Cấu hình chung &amp; Phiên</strong>). Sau đó trang tự
          động bị xoá vĩnh viễn.
        </p>
        <ul className="list-disc pl-5 space-y-2 text-sm">
          <li>
            <strong>Hoàn tác ngay</strong>: thông báo hiện ra sau khi xoá có nút{" "}
            <strong>Hoàn tác</strong>, đưa trang trở lại và mở nó.
          </li>
          <li>
            <strong>Mở thùng rác</strong>: mục <strong>Thùng rác</strong> ở cuối sidebar của
            space, hoặc gõ <Code>:trash</Code> trong ô tìm kiếm (<Kbd>Ctrl+K</Kbd>) khi đang ở
            trong space. Mỗi trang hiện người xoá, ngày xoá, trang cha cũ và số ngày còn lại.
          </li>
          <li>
            <strong>Khôi phục</strong> đưa trang về dưới trang cha cũ. Nếu trang cha cũng đã bị
            xoá, trang sẽ về cấp cao nhất của space. Trang giữ nguyên địa chỉ nên các link cũ
            dùng lại được. Các trang con trước đây không bị dời về - chúng đã được đưa lên một
            cấp khi xoá và giữ nguyên vị trí.
          </li>
          <li>
            <strong>Xoá vĩnh viễn</strong> và <strong>Dọn sạch thùng rác</strong> xoá hẳn trang,
            kể cả lịch sử và tệp đính kèm. Chỉ <strong>admin của space</strong> thấy hai nút này.
          </li>
        </ul>
        <Callout variant="note" title="AI THẤY GÌ">
          Người có quyền <strong>Delete</strong> trong space thấy mọi trang trong thùng rác;
          người chỉ có <strong>Delete own</strong> thấy các trang do mình tạo. Không ai thấy
          trang mà trước khi xoá họ không được đọc. Trang trong thùng rác không xuất hiện trong
          tìm kiếm, cây trang, hoạt động gần đây và câu trả lời của AI. Bản sao lưu có kèm thùng
          rác, nên khôi phục bản sao lưu vẫn còn nguyên thùng rác.
        </Callout>
      </>
    ),
  },

  {
    id: "watch-and-presence",
    title: "Theo dõi trang & ai đang ở trang",
    category: "Workspace",
    description:
      "Nhận thông báo khi trang thay đổi, xem ai đang đọc hoặc đang sửa, và chuyện gì xảy ra khi hai người lưu cùng lúc.",
    keywords: [
      "watch",
      "theo dõi",
      "watching",
      "đăng ký",
      "thông báo",
      "presence",
      "đang xem",
      "đang sửa",
      "ai đang ở đây",
      "xung đột",
      "ghi đè",
    ],
    body: (
      <>
        <p>
          Những trang bạn phụ thuộc, như runbook hay quy định, đổi mà bạn không hay biết.{" "}
          <strong>Theo dõi</strong> (Watch) báo cho bạn khi điều đó xảy ra. Nút nằm trên thanh công
          cụ của trang, giữa <strong>Ghim</strong> và <strong>Chia sẻ</strong>.
        </p>
        <Screenshot
          src="/feature-discovery/watch.png"
          alt="Menu Watch mở từ thanh công cụ của trang, với ba lựa chọn theo dõi"
          caption="Ba mức theo dõi, từ một trang đến cả space."
        />
        <ul className="list-disc pl-5 space-y-2 text-sm">
          <li>
            <strong>Watch this page</strong>: báo khi trang này được cập nhật.
          </li>
          <li>
            <strong>Watch page and children</strong>: báo cả khi một trang bên dưới đổi, hoặc có
            trang con mới.
          </li>
          <li>
            <strong>Watch entire space</strong>: mọi trang được tạo hoặc cập nhật trong space.
          </li>
        </ul>
        <p>
          Khi một mức đang bật, nút hiện <strong>Watching</strong>. Bấm lại để đổi mức hoặc dừng
          theo dõi.
        </p>
        <Callout variant="note" title="AI ĐƯỢC BÁO">
          Người theo dõi nhận thông báo trên chuông (xem <em>Thông báo</em>) khi trang được tạo hoặc
          cập nhật, kèm liên kết mở trang. Bạn không bao giờ nhận thông báo về chính chỉnh sửa của
          mình, và chỉ người đọc được trang mới được báo: theo dõi không bao giờ mở một trang hạn
          chế.
        </Callout>

        <h3 className="mt-6 text-base font-semibold">Ai đang ở trang</h3>
        <p>
          Khi một trang đang mở, các ảnh đại diện nhỏ dưới thanh công cụ cho biết ai khác đang mở nó,
          gắn nhãn <strong>Viewing</strong> (đang xem) hoặc <strong>Editing</strong> (đang sửa). Một
          người biến mất khoảng 40 giây sau khi rời đi. Nếu đã có người đang sửa, lúc bạn bắt đầu sẽ
          có thông báo <em>{"{tên}"} cũng đang sửa trang này</em>.
        </p>

        <h3 className="mt-6 text-base font-semibold">Nếu người khác lưu trước</h3>
        <p>
          Nếu người khác lưu một phiên bản mới trong lúc bạn đang sửa, WikiHub không âm thầm ghi đè họ.
          Khi bạn lưu, hộp thoại <strong>Concurrent edit conflict</strong> cho biết ai đã lưu và lúc
          nào, rồi đưa ra ba cách đi tiếp:
        </p>
        <ul className="list-disc pl-5 space-y-2 text-sm">
          <li>
            <strong>View latest version</strong>: xem họ đã đổi gì trước.
          </li>
          <li>
            <strong>Copy draft text</strong>: chép bản nháp của bạn vào clipboard để không mất gì.
          </li>
          <li>
            <strong>Overwrite &amp; Save</strong>: thay chỉnh sửa của họ bằng của bạn, sau một lần xác
            nhận nữa. Phiên bản của họ vẫn nằm trong lịch sử trang trong cả hai trường hợp.
          </li>
        </ul>
      </>
    ),
  },

  {
    id: "public-sharing",
    title: "Chia sẻ trang: liên kết, đồng nghiệp và liên kết công khai",
    category: "Workspace",
    description:
      "Sao chép liên kết trang, báo cho đồng nghiệp về một trang, hoặc tạo liên kết chỉ-đọc có thời hạn cho người chưa có tài khoản.",
    keywords: [
      "share",
      "chia sẻ",
      "liên kết công khai",
      "public link",
      "bên ngoài",
      "khách",
      "đối tác",
      "hết hạn",
      "mật khẩu",
      "thu hồi",
      "chỉ đọc",
    ],
    body: (
      <>
        <p>
          <strong>Chia sẻ</strong> (Share) trên thanh công cụ của trang có ba lựa chọn.
        </p>
        <Screenshot
          src="/feature-discovery/share.png"
          alt="Menu Share trên thanh công cụ của trang: Copy page link, Share internally và Share publicly"
          caption="Copy page link, Share internally, Share publicly."
        />
        <ul className="list-disc pl-5 space-y-2 text-sm">
          <li>
            <strong>Copy page link</strong>: địa chỉ trực tiếp của trang, để dán vào chat hay e-mail.
            Người mở vẫn cần có quyền vào space hoặc trang.
          </li>
          <li>
            <strong>Share internally…</strong>: chọn đồng nghiệp theo tên hoặc tên đăng nhập (kèm
            lời nhắn tùy chọn), mỗi người nhận một thông báo và một tin nhắn trực tiếp tự động kèm
            thẻ trang khi bật nhắn tin nội bộ. Chia sẻ không bao giờ cấp quyền: người không mở được
            trang sẽ bị làm mờ kèm ổ khoá và không chọn được.
          </li>
          <li>
            <strong>Share publicly…</strong>: liên kết cho người ngoài WikiHub, như khách hàng hay
            đối tác, không cần tài khoản.
          </li>
        </ul>

        <h3 className="mt-6 text-base font-semibold">Tạo liên kết công khai</h3>
        <p>
          Ở tab <strong>Public link</strong>, chọn liên kết tồn tại bao lâu: <strong>1 ngày</strong>,{" "}
          <strong>7 ngày</strong> (mặc định), <strong>30 ngày</strong>, <strong>90 ngày</strong> hoặc{" "}
          <strong>Không hết hạn</strong>. Có thể đặt thêm <strong>mật khẩu</strong>. Bấm{" "}
          <strong>Create link</strong> rồi sao chép.
        </p>
        <p>
          Tab này cũng liệt kê <strong>Active public links</strong> của trang, mỗi liên kết có số lượt
          xem và cho biết nó <em>có mật khẩu</em> hay <em>mở tự do</em>. Từ đó bạn có thể:
        </p>
        <ul className="list-disc pl-5 space-y-2 text-sm">
          <li>
            <strong>Copy link</strong> lại.
          </li>
          <li>
            <strong>Edit link</strong>: giữ hoặc đổi thời hạn, giữ, đổi, thêm hoặc bỏ mật khẩu.
          </li>
          <li>
            <strong>Revoke</strong>: ai đang giữ liên kết mất quyền ngay lập tức. Không hoàn tác
            được; hãy tạo liên kết mới.
          </li>
        </ul>

        <h3 className="mt-6 text-base font-semibold">Khách nhìn thấy gì</h3>
        <p>
          Một bản sao gọn, chỉ-đọc của trang, có nhãn <em>Read-only shared document</em>, ngày hết hạn
          và số lượt xem, cùng nút <strong>Copy link</strong> và <strong>Print / Export</strong>.
          Liên kết có mật khẩu sẽ hỏi mật khẩu trước. Liên kết hết hạn hay đã thu hồi sẽ báo rõ, còn
          liên kết tới trang không còn tồn tại hiện <em>Document not found</em>.
        </p>
        <Callout variant="warning" title="AI CÓ LIÊN KẾT LÀ ĐỌC ĐƯỢC">
          Liên kết công khai bỏ qua quyền của space và trang: ai giữ nó đều đọc được trang cho đến khi
          hết hạn hoặc bạn thu hồi. Hãy đặt mật khẩu cho nội dung nhạy cảm, để thời hạn ngắn, và thu
          hồi liên kết không còn dùng.
        </Callout>
        <Callout variant="note" title="DÀNH CHO QUẢN TRỊ VIÊN">
          Có thể tắt liên kết công khai cho cả hệ thống bằng{" "}
          <strong>Enable public and external share links</strong> tại{" "}
          <strong>Quản trị → Cài đặt</strong>. Khi tắt, không ai tạo được liên kết và các liên kết cũ
          ngừng hoạt động (khách thấy <em>Public sharing disabled</em>).
        </Callout>
      </>
    ),
  },

  {
    id: "nas-sharing",
    title: "Chia sẻ tệp từ NAS của bạn",
    category: "Workspace",
    description:
      "Kết nối NAS qua SMB rồi chia sẻ tệp và thư mục với người dùng, nhóm, nhóm chat hoặc qua liên kết, chỉ xem hoặc cho tải xuống.",
    keywords: [
      "nas",
      "smb",
      "cifs",
      "synology",
      "qnap",
      "ổ mạng",
      "máy chủ tệp",
      "chia sẻ thư mục",
      "tải xuống",
      "chỉ xem",
      "liên kết",
    ],
    body: (
      <>
        <p>
          <strong>Tệp NAS</strong> ở thanh bên cho phép bạn chia sẻ tệp và thư mục nằm trên NAS của
          mình (bất kỳ thiết bị nào có share SMB, như Synology, QNAP hay máy chủ tệp Windows) mà
          không cần tải lên. Tệp vẫn nằm trên NAS; mỗi lần có người mở, WikiHub kiểm tra họ còn quyền
          hay không rồi truyền tệp tới họ.
        </p>
        <Callout variant="note" title="TRƯỚC KHI BẮT ĐẦU">
          Quản trị viên cần bật <strong>Chia sẻ NAS</strong>, thêm địa chỉ NAS của bạn vào{" "}
          <strong>Địa chỉ NAS được phép</strong> và cấp cho bạn quyền <strong>Chia sẻ NAS</strong>{" "}
          (quản trị viên luôn có quyền này). Ai cũng mở được tệp người khác chia sẻ với mình.
        </Callout>

        <h3 className="mt-6 text-base font-semibold">1. Kết nối NAS</h3>
        <p>
          Mở <strong>Tài khoản → Kết nối NAS</strong> và bấm <strong>Thêm kết nối</strong>. Nhập
          địa chỉ NAS (ví dụ <Code>192.168.1.20</Code> hoặc <Code>nas.local</Code>),{" "}
          <strong>thư mục chia sẻ</strong> (tên share SMB), thư mục bắt đầu nếu muốn, cùng tài khoản
          và mật khẩu NAS. WikiHub kiểm tra kết nối trước khi lưu; mật khẩu được mã hóa và không bao
          giờ hiển thị lại. Máy chủ WikiHub phải kết nối được tới NAS qua mạng LAN hoặc VPN.
        </p>
        <p>
          Trong danh sách, bạn có thể <strong>Kiểm tra ngay</strong>, <strong>Sửa</strong>,{" "}
          <strong>Tạm dừng</strong> hoặc <strong>Xóa</strong> kết nối. Tạm dừng hay xóa sẽ dừng ngay
          mọi chia sẻ từ kết nối đó; tệp trên NAS không bị ảnh hưởng.
        </p>

        <h3 className="mt-6 text-base font-semibold">2. Chia sẻ tệp hoặc thư mục</h3>
        <p>
          Trong <strong>Tệp NAS → NAS của tôi</strong>, duyệt tới mục cần chia sẻ và bấm{" "}
          <strong>Chia sẻ</strong>. Trong hộp thoại chia sẻ:
        </p>
        <ul className="list-disc pl-5 space-y-2 text-sm">
          <li>
            <strong>Thêm người, nhóm hoặc cuộc trò chuyện</strong>: tìm theo tên. Chia sẻ cho nhóm
            là cho mọi thành viên hiện tại; cho nhóm chat là cho mọi người trong cuộc trò chuyện. Mỗi
            người nhận được thông báo và một tin nhắn trực tiếp kèm mục được chia sẻ.
          </li>
          <li>
            <strong>Quyền</strong>: <em>Chỉ xem</em> (chỉ xem trước trên trình duyệt) hoặc{" "}
            <em>Xem và tải xuống</em>. Người xem vẫn có thể chụp màn hình, nên đừng dựa vào chế độ
            chỉ xem cho nội dung bí mật.
          </li>
          <li>
            <strong>Hết hạn</strong>: không bao giờ, hoặc sau 1, 7, 30, 90 hay 365 ngày.
          </li>
          <li>
            <strong>Liên kết</strong>: <em>Mọi người trong WikiHub có liên kết</em> (ai đã đăng nhập
            và có liên kết) hoặc <em>Bất kỳ ai có liên kết</em> (không cần tài khoản, có thể đặt mật
            khẩu, thời hạn tối đa do quản trị viên quy định). Liên kết được sao chép ngay khi tạo.
          </li>
        </ul>
        <p>
          Chia sẻ một thư mục là cấp quyền chỉ đọc cho mọi thứ bên trong, kể cả thư mục con. Người
          nhận không thể chia sẻ tiếp.
        </p>

        <h3 className="mt-6 text-base font-semibold">3. Quản lý quyền truy cập</h3>
        <p>
          Cùng hộp thoại đó có mục <strong>Ai có quyền truy cập</strong>. Với từng người, nhóm, cuộc
          trò chuyện hay liên kết, bạn có thể đổi quyền, đổi thời hạn, đặt hoặc bỏ mật khẩu liên kết,
          sao chép liên kết, hoặc <strong>Gỡ quyền truy cập</strong>. <strong>Ngừng chia sẻ</strong>{" "}
          gỡ mọi người và mọi liên kết cùng lúc. <strong>Tệp NAS → Tôi đã chia sẻ</strong> liệt kê
          mọi thứ bạn đang chia sẻ.
        </p>

        <h3 className="mt-6 text-base font-semibold">Chia sẻ trong Messenger</h3>
        <p>
          Trong một cuộc trò chuyện, mở menu <strong>+</strong> cạnh ô nhập tin nhắn và chọn{" "}
          <strong>Từ NAS</strong>. Chọn tệp hoặc thư mục, quyền và thời hạn rồi gửi. Mọi người trong
          cuộc trò chuyện mở được thẻ đó; ai rời cuộc trò chuyện sẽ mất quyền, và thu hồi tin nhắn sẽ
          chấm dứt quyền của cuộc trò chuyện. Chỉ chủ sở hữu mới chuyển tiếp được thẻ NAS.
        </p>

        <h3 className="mt-6 text-base font-semibold">Mở mục được chia sẻ với bạn</h3>
        <p>
          <strong>Tệp NAS → Được chia sẻ với tôi</strong> liệt kê những gì người khác chia sẻ với
          bạn, trực tiếp hoặc qua nhóm hay cuộc trò chuyện. Ảnh, video, âm thanh, PDF và tệp văn bản
          xem trước được trên trình duyệt; tệp Word, Excel và PowerPoint xem trước được khi bạn có
          quyền tải xuống, các loại khác cần quyền tải xuống. Nếu NAS của chủ sở hữu
          đang tắt, tệp đã bị di chuyển hoặc mật khẩu NAS của họ đã đổi, bạn sẽ thấy lý do tệp hiện
          không truy cập được.
        </p>
        <Callout variant="warning" title="QUYỀN PHỤ THUỘC VÀO CHỦ SỞ HỮU">
          Chia sẻ ngừng hoạt động khi chủ sở hữu xóa hoặc tạm dừng kết nối, mất quyền Chia sẻ NAS,
          tài khoản bị vô hiệu hóa, hoặc khi quản trị viên tắt Chia sẻ NAS.
        </Callout>
      </>
    ),
  },
  {
    id: "quick-guide",
    title: "Hướng dẫn nhanh (?) & điểm qua tính năng",
    category: "Workspace",
    description:
      "Một phím mở bảng tóm tắt phím tắt, cú pháp tìm kiếm và lệnh trình soạn thảo; Trang chủ gợi ý các tính năng nên thử.",
    keywords: [
      "quick guide",
      "hướng dẫn nhanh",
      "phím tắt",
      "dấu hỏi",
      "cheat sheet",
      "mẹo",
      "khám phá tính năng",
      "explore features",
    ],
    body: (
      <>
        <p>
          Nhấn <Kbd>?</Kbd> ở bất kỳ đâu (khi bạn không đang gõ trong một ô) để mở{" "}
          <strong>Quick Guide &amp; Shortcuts</strong>. Cũng mở được từ menu tài khoản (
          <strong>Quick shortcuts &amp; tips</strong>) hoặc từ chân hộp tìm kiếm.
        </p>
        <Screenshot
          src="/feature-discovery/quick-shortcuts.png"
          alt="Cửa sổ Quick Guide and Shortcuts với các tab"
          caption="Quick Guide: phím tắt, cú pháp tìm kiếm, lệnh soạn thảo và điểm nổi bật."
        />
        <ul className="list-disc pl-5 space-y-2 text-sm">
          <li>
            <strong>Keyboard shortcuts</strong>: mọi phím tắt, đúng như bạn đã đặt.
          </li>
          <li>
            <strong>Search syntax</strong>: các lệnh gõ được trong hộp tìm kiếm, như{" "}
            <Code>:ask</Code> hay <Code>:help</Code>, kèm nút <strong>Try now</strong> để chạy thử
            một lệnh.
          </li>
          <li>
            <strong>Editor commands (/)</strong>: menu dấu gạch chéo chèn được những gì.
          </li>
          <li>
            <strong>Highlights</strong>: những tính năng đáng biết.
          </li>
        </ul>
        <p>
          <strong>View full documentation in Help</strong> ở cuối mở hướng dẫn tương ứng.
        </p>

        <h3 className="mt-6 text-base font-semibold">Khám phá tính năng WikiHub trên Trang chủ</h3>
        <p>
          Trang chủ có thẻ <strong>Explore WikiHub Features</strong>: một chuyến điểm qua ngắn, tự
          chuyển slide, về những gì workspace làm được, từ tìm trong tệp và bản đồ trang đến sơ đồ,
          chia sẻ và theo dõi. Mỗi slide kết thúc bằng <strong>See how it works</strong>, mở hướng
          dẫn của tính năng đó. Dùng mũi tên để tự chuyển, <strong>Collapse guide</strong> để thu
          nhỏ, hoặc <strong>Dismiss guide</strong> để ẩn.
        </p>
      </>
    ),
  },

  {
    id: "related-pages",
    title: "Trang liên quan và bản đồ trang",
    category: "Workspace",
    description:
      "WikiHub tự tìm những trang thuộc về nhau - từ liên kết, tên trang và nội dung gần nghĩa - rồi hiện dưới mỗi trang và trên bản đồ của space.",
    keywords: [
      "trang liên quan",
      "related pages",
      "backlinks",
      "bản đồ trang",
      "page map",
      "knowledge graph",
      "liên kết",
      "trang mồ côi",
    ],
    body: (
      <>
        <p>
          Không ai cần chèn link thì WikiHub mới biết các trang thuộc về nhau. Ở nền, khoảng một
          phút sau khi một trang thay đổi, WikiHub tìm xem mỗi trang gắn với các trang khác thế nào:
          một <strong>liên kết</strong> tới trang khác, một trang <strong>nhắc đúng tiêu đề</strong>{" "}
          của trang khác, các trang có <strong>nội dung gần nghĩa</strong> (khi bật semantic search),
          và cây trang. Việc này không bao giờ sửa nội dung trang.
        </p>
        <ul className="list-disc pl-5 space-y-2 text-sm">
          <li>
            <strong>Trang liên quan</strong> không hiện trong trang. Mở menu <strong>⋯</strong> phía
            trên trang và chọn <strong>Trang liên quan</strong> (kèm số lượng), mỗi trang được liệt
            kê cùng lý do: trang này liên kết tới, liên kết tới trang này, được nhắc trong trang
            này, nhắc tới trang này, hoặc nội dung gần nghĩa. Trang ở space khác ghi rõ thuộc space
            nào. WikiHub tự tìm chúng, dựa trên liên kết, tiêu đề trang được nhắc tới và nội dung gần
            nghĩa; bản đồ trang dùng chúng, còn tìm kiếm và trợ lý AI lần theo chúng. Để trang dễ được
            tìm thấy hơn, hãy liên kết tới nó từ các trang liên quan hoặc nhắc các trang khác bằng
            đúng tiêu đề của chúng.
          </li>
          <li>
            <strong>Bản đồ trang</strong>, ở cuối sidebar của space, vẽ các trang của space và liên kết
            giữa chúng. Rê chuột lên một trang để làm nổi các trang kề, bấm để xem nó gắn với những
            trang nào và mở nó, hoặc bấm đúp để mở ngay. Tô màu theo <strong>Nhóm</strong> (các trang
            gắn với nhau) hoặc <strong>Nhánh</strong> (vị trí trong cây trang), bật/tắt từng loại liên
            kết, tìm trang theo tên, phóng to bằng con lăn hoặc các nút và kéo để di chuyển. Phần chú
            thích ghi tên mọi nhóm; bấm vào một nhóm để chỉ hiện các trang của nhóm đó.{" "}
            <strong>Các trang trên bản đồ</strong> liệt kê tất cả cho người dùng bàn phím và trình
            đọc màn hình.
          </li>
          <li>
            <strong>Tất cả space</strong>: chuyển bản đồ từ <strong>Space này</strong> sang{" "}
            <strong>Tất cả space</strong>, hoặc bấm <strong>Bản đồ trang</strong> trên trang{" "}
            <strong>Spaces</strong>, để xem mọi space bạn được mở trên cùng một bản đồ - kèm liên kết
            giữa các space, ví dụ hai bài hướng dẫn ở hai space khác nhau về cùng một công cụ. Bản đồ
            tô màu theo <strong>Space</strong>, các trang của cùng một space nằm gần nhau, và ô tìm
            kiếm khớp cả tên space. Trang mở ra trong đúng space của nó.
          </li>
          <li>
            <strong>Gợi ý</strong>, cạnh bản đồ, liệt kê các trang không gắn với trang nào (nên thêm
            liên kết hoặc chuyển vào dưới một trang liên quan), các trang nối những nhóm vốn tách rời
            nhau, và các nhóm gắn kết lỏng - những trang chỉ nối với nhau qua một chuỗi liên kết đơn
            lẻ; bấm vào để chỉ hiện nhóm đó. Khi chọn một trang, phần đầu nội dung của nó hiện ra để
            bạn biết trang nói gì trước khi mở.
          </li>
        </ul>
        <Callout variant="note" title="AI THẤY GÌ">
          Trang liên quan và bản đồ chỉ hiện trang bạn được phép xem: trang bị hạn chế không bao giờ
          xuất hiện, kể cả như một liên kết giữa hai trang bạn xem được. Các bản sao của cùng một
          trang (ví dụ <Code>Tên trang (1)</Code>) chỉ tính một lần. Trợ lý AI dùng chính các liên kết
          này để đọc thêm vài trang liên quan khi trả lời - xem <em>Trợ lý AI</em>.
        </Callout>
      </>
    ),
  },

  {
    id: "content-health",
    title: "Sức khỏe nội dung của space",
    category: "Workspace",
    description:
      "Dành cho admin của space: nội dung có thể đã cũ, link hỏng, bài không ai trỏ tới và bản trùng - kèm nút để AI so sánh với bài mới hơn.",
    keywords: [
      "sức khỏe nội dung",
      "suc khoe noi dung",
      "lỗi thời",
      "loi thoi",
      "cũ",
      "link hỏng",
      "link hong",
      "mồ côi",
      "mo coi",
      "trùng lặp",
      "trung lap",
      "mâu thuẫn",
      "mau thuan",
      "đối chiếu mâu thuẫn",
      "vẫn còn đúng",
      "kiểm tra bằng ai",
      "content health",
      "stale",
      "broken links",
      "orphan",
      "duplicate",
      "conflict",
    ],
    body: (
      <>
        <p>
          <strong>Owner và Admin</strong> của space thấy nút <strong>Sức khỏe</strong> ở cuối thanh bên
          của space. Nút này mở báo cáo những gì trong space có thể cần xem lại, chia thành bốn danh
          sách. Bốn mục kiểm tra nằm ở cột trái, mỗi mục có một dòng mô tả và số mục tìm thấy, bên
          dưới ô tổng số cần xem lại (hoặc <em>Không có gì cần xem lại</em>); danh sách đang chọn hiện
          ở cột phải, và báo cáo mở ở danh sách đầu tiên có mục. Cửa sổ giữ nguyên kích thước dù đang
          xem danh sách nào - danh sách dài thì cuộn bên trong. Trên màn hình hẹp, các mục kiểm tra
          thành một hàng tab phía trên danh sách. Báo cáo được tính lúc
          bạn mở, từ những gì các trang đang viết - không trang nào bị sửa và không gọi mô hình AI nào.
        </p>
        <ul className="list-disc pl-5 space-y-2 text-sm">
          <li>
            <strong>Có thể lỗi thời</strong>: các trang đã <strong>6 tháng</strong> trở lên không được
            sửa (chọn <strong>12</strong> hoặc <strong>24 tháng</strong> để xem xa hơn) trong khi các
            trang gắn với chúng - trang link tới hoặc được link từ chúng, nhắc tên hoặc được nhắc tên,
            có nội dung giống, trang cha hoặc trang con - vừa được sửa trong 3 tháng gần đây. Nội dung
            của chúng có thể đã bị thay thế. Mỗi mục liệt kê các trang mới hơn.
          </li>
          <li>
            <strong>Kiểm tra bằng AI</strong> (khi trợ lý AI đang bật) nhờ AI so trang với tối đa ba
            trang mới hơn và trích ra những chỗ bị mâu thuẫn hoặc thay thế - một con số, địa chỉ,
            phiên bản, bước làm hay quy định khác đi - hoặc nói rằng không có chỗ nào. Mỗi lần tính là
            một lượt gọi AI; cùng các trang đó sẽ cho lại kết quả cũ mà không gọi lại. Hãy coi đây là
            gợi ý, không phải kết luận: kiểm tra lại trước khi sửa.
          </li>
          <li>
            <strong>Bỏ qua: nội dung vẫn đúng</strong>: khi bạn đã đọc một trang bị đánh dấu và thấy nó vẫn đúng, hãy
            bấm nút này. Trang sẽ rời danh sách cho tới khi một trang liên quan được sửa lại; nội dung trang không bị đổi. Bấm tên bất kỳ trang nào trong báo cáo để đọc nó trong cửa sổ nổi ngay trên báo cáo (có nút Mở trang) thay vì rời khỏi báo cáo.
          </li>
          <li>
            <strong>Link hỏng</strong>: link trên các trang của space tới một trang không còn ở đó -
            chưa từng có hoặc đã đổi địa chỉ (<em>Không tìm thấy trang</em>), đang ở Thùng rác, hoặc
            space của nó đã được lưu trữ. Mở trang chứa link để sửa hoặc bỏ link.
          </li>
          <li>
            <strong>Trang mồ côi</strong>: các trang không được trang nào khác link tới hoặc nhắc tên;
            người đọc chỉ tìm thấy chúng qua cây trang. Trang cấp cao nhất và trang trống không được tính.
            Dưới mỗi trang, <strong>Có thể link từ</strong> gợi ý những trang nên đặt link tới nó: các
            trang gần nội dung nhất (kèm mức giống) và trang cha. Bấm <strong>Copy link</strong>, mở một
            trang được gợi ý, sửa và dán link vào chỗ phù hợp (hoặc ghi đúng tiêu đề của trang mồ côi);
            lưu xong là trang không còn mồ côi.
          </li>
          <li>
            <strong>Trùng lặp</strong>: bản sao của cùng một trang (cùng tiêu đề, chỉ khác số, ví dụ{" "}
            <Code>Checklist (2)</Code>) và, khi bật tìm kiếm ngữ nghĩa, các trang có nội dung gần như
            giống nhau, kèm phần trăm giống nhau. Bấm <strong>So sánh</strong> ở một nhóm để đặt hai trang đầu cạnh nhau.{" "}
            <strong>Xem như trang</strong> (mặc định) hiện mỗi trang giữ nguyên định dạng, giống cách lịch sử
            trang so sánh phiên bản; <strong>So từng dòng</strong> hiện các dòng đánh số, thẳng hàng: phần chỉ
            trang trái có tô đỏ, phần chỉ trang phải có tô xanh, các từ khác nhau được đánh dấu. Nên gộp lại và chuyển bản thừa vào Thùng rác.
          </li>
          <li>
            <strong>Có thể mâu thuẫn</strong>: các cặp trang cùng chủ đề (kết nối bởi độ tương đồng cao trong
            Knowledge Graph hoặc có liên kết, nhắc tên nhau). Bấm <strong>Đối chiếu mâu thuẫn</strong> để AI
            đối chiếu các thông số kỹ thuật, cổng mạng, quy định, phiên bản và ngày tháng giữa hai trang,
            chỉ ra điểm vênh nhau để Admin sửa. Khi có điểm vênh, bấm <strong>Xem chi tiết</strong> để mở bảng: điểm khác nhau, mỗi trang ghi gì và việc cần chốt. Có trong danh sách chưa có nghĩa là mâu thuẫn: đây là các cặp nên đối chiếu, chưa đối chiếu thì biểu tượng màu xám; AI kết luận <strong>Không mâu thuẫn</strong> thì biểu tượng chuyển xanh, có điểm vênh thì chuyển vàng. Khi hai trang không vênh nhau nhưng lặp lại nội dung của nhau, AI kết luận <strong>Trùng nội dung, không phải mâu thuẫn</strong> (màu xanh dương) và có nút <strong>So sánh</strong>: nên gộp lại chứ không có gì cần chốt. Cặp đã nằm trong Trùng lặp sẽ không hiện lại ở đây. Mỗi kết quả AI có nút <strong>Thu gọn</strong> để thu về chỉ còn dòng kết luận.
          </li>
        </ul>
        <Callout variant="note" title="AI THẤY GÌ">
          Chỉ Owner và Admin của space mở được báo cáo. Trang của space khác chỉ hiện nếu bạn có quyền
          đọc - trang mới hơn hay trang trùng mà bạn không mở được sẽ bị bỏ qua. Danh sách dài hiện 200
          mục đầu kèm tổng số.
        </Callout>
      </>
    ),
  },

  {
    id: "unanswered-questions",
    title: "Câu hỏi chưa được giải đáp: wiki đang thiếu gì",
    category: "Administration",
    description:
      "Những câu hỏi trợ lý AI chưa giải đáp được bằng wiki, hoặc bị đánh dấu Không hữu ích, gom theo từng câu để bạn biết cần viết thêm tài liệu nào.",
    keywords: [
      "câu hỏi chưa trả lời",
      "cau hoi chua tra loi",
      "không hữu ích",
      "khong huu ich",
      "phản hồi",
      "thiếu tài liệu",
      "thieu tai lieu",
      "unanswered questions",
      "not helpful",
      "feedback",
      "knowledge gaps",
    ],
    body: (
      <>
        <p>
          Những trang mọi người cần mà chưa ai viết sẽ hiện ra dưới dạng câu hỏi trợ lý không trả lời
          được. <strong>Quản trị → Trợ lý AI → Câu hỏi chưa trả lời</strong> gom chúng lại, câu được
          hỏi nhiều nhất ở trên cùng, để bạn biết nên viết trang nào. Chỉ quản trị viên hệ thống xem
          được.
        </p>
        <ul className="list-disc pl-5 space-y-2 text-sm">
          <li>
            <strong>Những gì được ghi</strong>: câu hỏi trong chat hoặc ô tìm kiếm khi không có trang nào
            khớp, các trang tìm được không nói tới, câu trả lời không dẫn trang nào, hoặc câu trả lời đến
            từ internet hay kiến thức của AI thay vì wiki - và mọi câu trả lời bị đánh dấu{" "}
            <strong>Không hữu ích</strong>. Câu hỏi về chính ứng dụng, về một tệp đính kèm, hoặc gửi
            thẳng lên internet (tin tức, thời tiết) không được ghi. Câu hỏi gửi kèm file đính kèm
            trong chat vẫn được ghi như mọi câu khác khi wiki không trả lời được.
          </li>
          <li>
            <strong>Không hữu ích</strong> nằm dưới mỗi câu trả lời trong chat và ô tìm kiếm. Nút này gửi
            câu hỏi và phần đầu câu trả lời về đây; mỗi câu trả lời chỉ bấm được một lần.
          </li>
          <li>
            <strong>Mỗi câu hỏi một mục</strong>: cùng một câu gõ khác nhau (chữ hoa, dấu, dấu câu) là
            một mục, kèm số lần được hỏi, người hỏi, các cách hỏi khác, lý do chưa trả lời được và các
            trang gần đúng. Câu hỏi nối tiếp như <em>còn bao lâu?</em> được hiện theo nghĩa đã hiểu.
          </li>
          <li>
            <strong>Đánh dấu đã trả lời</strong> khi đã có trang trả lời: tìm và chọn trang đó, mọi
            người đã hỏi sẽ nhận thông báo kèm link - nếu họ được đọc trang. Không chọn trang thì mục chỉ
            được đóng lại. <strong>Bỏ qua</strong> đóng câu hỏi không đáng viết trang;{" "}
            <strong>Mở lại</strong> (trong <strong>Đã xử lý</strong>) đưa nó về danh sách chưa xử lý, và{" "}
            <strong>Xóa</strong> bỏ hẳn mục đó. Nếu sau này có người hỏi tiếp, câu hỏi sẽ thành một mục mới.
          </li>
        </ul>
        <Callout variant="note" title="QUYỀN RIÊNG TƯ">
          Mỗi câu hỏi được lưu kèm tên người hỏi, để báo cho họ khi đã có câu trả lời, và tự động xóa
          sau <strong>90 ngày</strong>. Chỉ quản trị viên hệ thống xem được. Tắt{" "}
          <strong>Ghi lại câu hỏi</strong> để ngừng thu thập; những gì đã thu sẽ còn tới khi hết hạn
          hoặc bị bỏ đi.
        </Callout>
      </>
    ),
  },

  // ---------------------------------------------------------------------------
  // WRITING CATEGORY
  // ---------------------------------------------------------------------------
  {
    id: "pages",
    title: "Trang, Thanh công cụ dính & Chỉnh sửa mã nguồn",
    category: "Writing",
    description:
      "Làm chủ trình soạn thảo rich-text, thanh công cụ dính (sticky toolbar), trình sửa mã nguồn, và bản nháp.",
    keywords: [
      "editor",
      "trình soạn thảo",
      "toolbar",
      "sticky",
      "markdown",
      "html",
      "source",
      "mã nguồn",
      "draft",
      "bản nháp",
      "autosave",
      "rename",
      "rename page",
      "title",
      "đổi tên",
    ],
    body: (
      <>
        <p>
          WikiHub có một trình soạn thảo tài liệu hiện đại, được thiết kế để viết
          nhanh và không xao nhãng.
        </p>

        <Screenshot
          src="/help/page-view.png"
          alt="Một trang có tiêu đề, danh sách gạch đầu dòng, bảng, và khối code có tô màu cú pháp, cùng sidebar cây trang bên trái"
          caption="Một trang khi đã có nội dung thực - tiêu đề, danh sách, bảng, và khối code."
        />

        <Callout variant="important" title="THANH CÔNG CỤ CUỘN DÍNH">
          Khi bạn cuộn xuống các tài liệu dài ở chế độ chỉnh sửa, thanh công cụ
          của trình soạn thảo vẫn cố định ở đầu màn hình. Bạn có thể định dạng
          văn bản, chèn phần tử, hoặc chuyển chế độ bất cứ lúc nào mà không cần
          cuộn lên lại.
        </Callout>

        <p className="mt-4 font-semibold text-foreground">Chế độ chỉnh sửa & Công cụ:</p>
        <ul className="list-disc pl-5 space-y-2 text-sm">
          <li>
            <strong>Đổi tên một trang</strong>: nhấn <strong>Edit</strong>, sau đó
            nhấn vào chính tiêu đề ở đầu trang - nó trở nên chỉnh sửa được ngay
            tại đó, không cần hộp thoại riêng. Trang giữ nguyên liên kết hiện có
            khi bạn lưu, nên bất cứ gì đã trỏ đến nó vẫn hoạt động.
          </li>
          <li>
            <strong>Chế độ Rich-Text</strong>: chỉnh sửa WYSIWYG với đầy đủ công cụ
            định dạng nội tuyến:
            <div className="mt-1 flex flex-wrap gap-1">
              <Kbd>Bold (Ctrl+B)</Kbd>
              <Kbd>Italic (Ctrl+I)</Kbd>
              <Kbd>Underline (Ctrl+U)</Kbd>
              <Kbd>Strikethrough</Kbd>
              <Kbd>Inline Code</Kbd>
              <Kbd>Link (Ctrl+K)</Kbd>
            </div>
          </li>
          <li>
            <strong>Chế độ Mã nguồn Markdown & HTML</strong>: Nhấn{" "}
            <Code>&lt;Source /&gt;</Code> trong tiêu đề trình soạn thảo để chuyển
            sang xem mã Markdown hoặc HTML thô. Rất phù hợp để dán tài liệu kỹ
            thuật, kiểm tra markup, hoặc tinh chỉnh chính xác các phần tử HTML.
          </li>
          <li>
            <strong>Bản nháp tự động (cục bộ & server)</strong>: Mỗi lần gõ phím
            đều tự động được lưu vào bộ nhớ cục bộ của trình duyệt và đồng bộ với
            server. Nếu bạn vô tình đóng trình duyệt, bản nháp của bạn được khôi
            phục liền mạch khi quay lại.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: "slash-commands",
    title: "Tra cứu nhanh Slash Commands (/)",
    category: "Writing",
    description:
      "Danh sách tương tác đầy đủ các lệnh / để chèn khối nội dung tức thì.",
    keywords: [
      "slash",
      "shortcut",
      "phím tắt",
      "heading",
      "tiêu đề",
      "callout",
      "table",
      "bảng",
      "code",
      "image",
      "hình ảnh",
      "todo",
      "toggle",
    ],
    body: (
      <>
        <p>
          Gõ <Code>/</Code> ở đầu một đoạn văn trống để mở{" "}
          <strong>Slash Command Popup Menu</strong>. Tiếp tục gõ để lọc lệnh, hoặc
          nhấn <Kbd>Enter</Kbd> để chèn.
        </p>

        <div className="border-border bg-surface mt-4 overflow-hidden rounded-lg border shadow-xs">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-border bg-surface-sunken border-b font-semibold">
                <th className="p-2.5 w-32">Lệnh</th>
                <th className="p-2.5 w-40">Tên</th>
                <th className="p-2.5">Mô tả & Hành vi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              <tr className="hover:bg-surface-hover">
                <td className="p-2.5"><Code>/h1</Code>, <Code>/h2</Code>, <Code>/h3</Code></td>
                <td className="p-2.5 font-medium">Tiêu đề</td>
                <td className="p-2.5">Chèn Tiêu đề mục 1, 2, hoặc 3.</td>
              </tr>
              <tr className="hover:bg-surface-hover">
                <td className="p-2.5"><Code>/bullet</Code></td>
                <td className="p-2.5 font-medium">Danh sách gạch đầu dòng</td>
                <td className="p-2.5">Tạo một mục danh sách không có thứ tự.</td>
              </tr>
              <tr className="hover:bg-surface-hover">
                <td className="p-2.5"><Code>/numbered</Code></td>
                <td className="p-2.5 font-medium">Danh sách đánh số</td>
                <td className="p-2.5">Tạo một mục danh sách có thứ tự tuần tự.</td>
              </tr>
              <tr className="hover:bg-surface-hover">
                <td className="p-2.5"><Code>/todo</Code></td>
                <td className="p-2.5 font-medium">Danh sách To-Do</td>
                <td className="p-2.5">Mục checkbox tương tác; trạng thái được giữ lại khi lưu.</td>
              </tr>
              <tr className="hover:bg-surface-hover">
                <td className="p-2.5"><Code>/quote</Code></td>
                <td className="p-2.5 font-medium">Trích dẫn (Blockquote)</td>
                <td className="p-2.5">Khối trích dẫn có viền nhấn.</td>
              </tr>
              <tr className="hover:bg-surface-hover">
                <td className="p-2.5"><Code>/callout</Code></td>
                <td className="p-2.5 font-medium">Callout cảnh báo</td>
                <td className="p-2.5">Khối cảnh báo nổi bật kèm biểu tượng.</td>
              </tr>
              <tr className="hover:bg-surface-hover">
                <td className="p-2.5"><Code>/toggle</Code></td>
                <td className="p-2.5 font-medium">Toggle thu gọn</td>
                <td className="p-2.5">Khối accordion có thể mở rộng/thu gọn.</td>
              </tr>
              <tr className="hover:bg-surface-hover">
                <td className="p-2.5"><Code>/table</Code></td>
                <td className="p-2.5 font-medium">Bảng dữ liệu</td>
                <td className="p-2.5">Chèn một ma trận bảng dữ liệu nhiều cột.</td>
              </tr>
              <tr className="hover:bg-surface-hover">
                <td className="p-2.5"><Code>/diagram</Code></td>
                <td className="p-2.5 font-medium">Diagram / Mermaid</td>
                <td className="p-2.5">Lưu đồ, sơ đồ tuần tự và ER vẽ từ văn bản, có kiểu vẽ tay và tải PNG/SVG. Xem <em>Sơ đồ bằng Mermaid</em>.</td>
              </tr>
              <tr className="hover:bg-surface-hover">
                <td className="p-2.5"><Code>/code</Code></td>
                <td className="p-2.5 font-medium">Khối code</td>
                <td className="p-2.5">Khối code tô màu cú pháp kèm bộ chọn ngôn ngữ có ô lọc (dùng mũi tên lên/xuống để chọn) và mười giao diện màu sáng/tối, chọn riêng cho từng khối trong tùy chọn của khối. Trong trình soạn thảo, nút <strong>Lưu nháp</strong> giữ chỉnh sửa thành bản nháp riêng mà không thêm phiên bản vào lịch sử trang. Trong khối code, Tab / Shift+Tab thụt vào / thụt ra các dòng đang chọn. Ngoài khối code, Tab / Shift+Tab thụt lề đoạn văn và tiêu đề.</td>
              </tr>
              <tr className="hover:bg-surface-hover">
                <td className="p-2.5"><Code>/image</Code></td>
                <td className="p-2.5 font-medium">Tải ảnh lên</td>
                <td className="p-2.5">Tải ảnh lên với tay cầm chỉnh cỡ ở góc & chú thích. Bạn cũng có thể dán ảnh chụp màn hình hoặc ảnh đã sao chép trực tiếp vào trang bằng Ctrl+V.</td>
              </tr>
              <tr className="hover:bg-surface-hover">
                <td className="p-2.5"><Code>/attachment</Code></td>
                <td className="p-2.5 font-medium">Tệp đính kèm</td>
                <td className="p-2.5">Tải tệp lên với modal chi tiết & xem trước code.</td>
              </tr>
              <tr className="hover:bg-surface-hover">
                <td className="p-2.5"><Code>/divider</Code></td>
                <td className="p-2.5 font-medium">Đường phân cách</td>
                <td className="p-2.5">Đường kẻ ngang phân cách (<Code>---</Code>).</td>
              </tr>
              <tr className="hover:bg-surface-hover">
                <td className="p-2.5"><Code>/link-to-page</Code></td>
                <td className="p-2.5 font-medium">Liên kết chọn trang</td>
                <td className="p-2.5">Tìm và chèn một liên kết nội tuyến đến trang wiki khác.</td>
              </tr>
              <tr className="hover:bg-surface-hover">
                <td className="p-2.5"><Code>/subpage</Code></td>
                <td className="p-2.5 font-medium">Tạo trang con</td>
                <td className="p-2.5">Tạo một trang con mới bên dưới trang hiện tại, không cần rời trình soạn thảo.</td>
              </tr>
            </tbody>
          </table>
        </div>
      </>
    ),
  },
  {
    id: "images-and-attachments",
    title: "Hình ảnh, Chỉnh cỡ & Tệp đính kèm",
    category: "Writing",
    description:
      "Tải ảnh lên, kéo tay cầm chỉnh cỡ, canh lề, thêm chú thích, và xem trước tệp.",
    keywords: ["image", "hình ảnh", "attachment", "tệp đính kèm", "resize", "chỉnh cỡ", "align", "canh lề", "caption", "chú thích", "preview", "xem trước", "modal", "zoom", "lightbox", "expand"],
    body: (
      <>
        <p>
          WikiHub giúp việc tích hợp media trở nên liền mạch cho tài liệu kỹ
          thuật.
        </p>

        <Callout variant="tip" title="TẢI LÊN BẰNG KÉO-THẢ">
          Bạn có thể kéo ảnh trực tiếp từ máy tính vào bề mặt trình soạn thảo để
          tải lên ngay lập tức.
        </Callout>

        <p className="mt-3 font-semibold text-foreground">Tính năng hình ảnh:</p>
        <ul className="list-disc pl-5 space-y-2 text-sm">
          <li>
            <strong>Tay cầm chỉnh cỡ ở góc</strong>: Nhấn vào một ảnh ở chế độ
            chỉnh sửa để hiện các tay cầm ở góc. Nhấn và kéo tay cầm để thay đổi độ
            rộng theo pixel một cách linh hoạt.
          </li>
          <li>
            <strong>Thanh công cụ ảnh nổi</strong>: Di chuột qua bất kỳ ảnh nào để
            truy cập các điều khiển vị trí nhanh: <Code>Align Left</Code>,{" "}
            <Code>Center</Code>, <Code>Align Right</Code>, và{" "}
            <Code>Edit Caption</Code>.
          </li>
          <li>
            <strong>Chú thích</strong>: Thêm chú thích mô tả bên dưới ảnh; chú
            thích được định dạng bằng văn bản nhẹ để trình bày gọn gàng.
          </li>
          <li>
            <strong>Nhấn để phóng to</strong>: Trên một trang đã xuất bản (không
            phải khi đang chỉnh sửa), nhấn vào bất kỳ ảnh nào để mở toàn màn hình.
            Cuộn hoặc nhấn đúp để phóng to/thu nhỏ, kéo để di chuyển khi đã phóng
            to, và dùng nút <Code>+</Code>/<Code>-</Code> trên thanh công cụ hoặc
            biểu tượng đặt lại để điều khiển chính xác. Nhấn bên ngoài ảnh, nhấn{" "}
            <Code>Esc</Code>, hoặc dùng nút <Code>X</Code> để đóng.
          </li>
        </ul>

        <p className="mt-4 font-semibold text-foreground">Tệp đính kèm:</p>
        <p className="text-sm">
          Tải lên tài liệu PDF, kho nén (<Code>.zip</Code>, <Code>.tar.gz</Code>),
          tệp code, video, hoặc tài liệu Office theo cách tương tự. Nhấn vào bất
          kỳ tệp đính kèm nào sẽ mở cùng một modal xem trước tương tác - xem hướng
          dẫn <strong>Attachments &amp; Media</strong> để biết mỗi loại tệp có thể
          làm gì sau khi tải lên, bao gồm chỉnh sửa Office tại chỗ, trình chiếu
          PowerPoint, và Picture-in-Picture cho video.
        </p>
      </>
    ),
  },
  {
    id: "tables-and-codeblocks",
    title: "Bảng, Khối code & Các thành phần tương tác",
    category: "Writing",
    description:
      "Quản lý bảng nhiều cột, tô màu cú pháp, sao chép 1-chạm, và tác vụ có thể đánh dấu.",
    keywords: [
      "table",
      "bảng",
      "codeblock",
      "syntax",
      "toggle",
      "collapsible",
      "todo",
      "copy",
      "sao chép",
    ],
    body: (
      <>
        <p>Trình bày thông tin có cấu trúc bằng các khối tương tác nâng cao.</p>

        <p className="mt-3 font-semibold text-foreground">1. Bảng dữ liệu:</p>
        <Screenshot
          src="/help/table-crop.png"
          alt="Một bảng đã hiển thị với dòng tiêu đề và bốn dòng dữ liệu"
          caption="Một bảng, được hiển thị trong một trang."
        />
        <ul className="list-disc pl-5 space-y-1 text-sm">
          <li>
            Di chuột qua các ô của bảng để hiện các mũi tên thao tác chèn/xoá dòng
            và cột.
          </li>
          <li>Bật/tắt định dạng dòng tiêu đề để làm nổi bật tên cột.</li>
          <li>Các ô hỗ trợ định dạng nội tuyến phong phú (liên kết, in đậm, code nội tuyến).</li>
        </ul>

        <p className="mt-4 font-semibold text-foreground">
          2. Khối code có tô màu cú pháp:
        </p>
        <Screenshot
          src="/help/codeblock-crop.png"
          alt="Một khối code TypeScript được tô màu cú pháp kèm nhãn ngôn ngữ"
          caption="Một khối code, được tô màu cú pháp theo ngôn ngữ."
        />
        <ul className="list-disc pl-5 space-y-1.5 text-sm">
          <li>
            Tự động tô màu cú pháp bởi Prism/HLJS cho hơn 40 ngôn ngữ (Python,
            TypeScript, Go, Rust, SQL, Bash, Dockerfile, v.v.).
          </li>
          <li>
            <strong>Thanh tuỳ chọn</strong>: Nhấn biểu tượng tuỳ chọn ở góc trên
            bên phải của bất kỳ khối code nào để mở{" "}
            <strong>Code Block Details Modal</strong> để đặt ngôn ngữ, tiêu đề,
            hoặc số dòng.
          </li>
          <li>
            <strong>Sao chép 1-chạm</strong>: Người đọc có thể nhấn nút{" "}
            <Code>Copy</Code> để sao chép mã nguồn thô vào clipboard ngay lập tức.
          </li>
        </ul>

        <p className="mt-4 font-semibold text-foreground">
          3. Toggle thu gọn & Danh sách To-Do:
        </p>
        <ul className="list-disc pl-5 space-y-1 text-sm">
          <li>
            <strong>Khối Toggle</strong>: Thu gọn nội dung phụ dài (như changelog
            hoặc payload thô) dưới một chevron có thể mở rộng.
          </li>
          <li>
            <strong>Danh sách To-Do có thể đánh dấu</strong>: Tạo danh sách công
            việc. Nhấn vào checkbox sẽ chuyển đổi trạng thái hoàn thành và được
            giữ lại khi lưu.
          </li>
        </ul>
      </>
    ),
  },

  {
    id: "diagrams",
    title: "Sơ đồ bằng Mermaid",
    category: "Writing",
    description:
      "Vẽ lưu đồ, sơ đồ tuần tự và ER từ vài dòng văn bản, và sửa lại sau mà không phải vẽ lại.",
    keywords: [
      "sơ đồ",
      "diagram",
      "mermaid",
      "lưu đồ",
      "flowchart",
      "sequence",
      "er diagram",
      "class diagram",
      "state diagram",
      "git graph",
      "vẽ tay",
      "svg",
      "png",
    ],
    body: (
      <>
        <p>
          Sơ đồ là văn bản, nên ai cũng sửa được sau này mà không phải vẽ lại một bức ảnh. Gõ{" "}
          <Code>/diagram</Code> (hoặc <Code>/mermaid</Code>) trên một dòng trống rồi chọn{" "}
          <strong>Diagram / Mermaid</strong>.
        </p>
        <Screenshot
          src="/feature-discovery/diagrams.png"
          alt="Một trang có lưu đồ: Browser, Gateway, API service, Database, Job queue, Worker và Object storage"
          caption="Lưu đồ luôn sắc nét ở mọi mức phóng."
        />
        <ul className="list-disc pl-5 space-y-2 text-sm">
          <li>
            <strong>Mẫu có sẵn</strong>: bắt đầu từ Flowchart, Sequence diagram, Class diagram, State
            diagram, Entity Relationship (ER), Git graph hoặc Architecture flow.
          </li>
          <li>
            <strong>Edit diagram</strong> mở trình sửa; <strong>Done</strong> đóng lại. Xem ở dạng{" "}
            <strong>Preview</strong>, <strong>Split</strong> (mã và kết quả cạnh nhau) hoặc{" "}
            <strong>Code</strong>.
          </li>
          <li>
            <strong>Kiểu vẽ</strong>: <strong>Classic</strong> hoặc <strong>Hand-drawn</strong> (vẽ
            tay), căn trái, giữa hoặc phải, kèm chú thích tuỳ chọn bên dưới.
          </li>
          <li>
            <strong>Zoom diagram</strong> mở sơ đồ lớn hơn để xem bức tranh toàn cảnh.
          </li>
          <li>
            <strong>Sao chép và tải về</strong>: chép ảnh PNG, chép mã Mermaid, hoặc tải PNG, SVG
            hay tệp <Code>.mmd</Code>.
          </li>
        </ul>
        <Callout variant="tip" title="KHI SƠ ĐỒ KHÔNG VẼ ĐƯỢC">
          Nếu văn bản không phải Mermaid hợp lệ, sơ đồ báo <em>Syntax error in diagram</em> và giữ
          nguyên mã để bạn sửa. Một sơ đồ được tính là một dòng trong lịch sử trang, nên thêm hay
          đổi sơ đồ đều hiện trong so sánh phiên bản.
        </Callout>
      </>
    ),
  },
  {
    id: "history-and-export",
    title: "Lịch sử phiên bản, So sánh trực quan & Xuất tệp",
    category: "Writing",
    description:
      "So sánh các phiên bản tài liệu, khôi phục phiên bản cũ an toàn, và xuất sang PDF, HTML, hoặc Word.",
    keywords: [
      "revision",
      "phiên bản",
      "history",
      "lịch sử",
      "compare",
      "so sánh",
      "diff",
      "restore",
      "khôi phục",
      "pdf",
      "html",
      "word",
      "docx",
      "export",
      "xuất",
    ],
    body: (
      <>
        <p>
          WikiHub giữ lại một nhật ký kiểm toán đầy đủ, không thể thay đổi, cho
          mỗi thay đổi được lưu vào một trang.
        </p>

        <Screenshot
          src="/help/history-timeline.png"
          alt="Bảng Revision History: danh sách các phiên bản bên trái, và bản so sánh song song hai phiên bản bên phải với phần thêm mới được tô sáng"
          caption="Revision History - danh sách phiên bản, và bản so sánh song song của hai phiên bản bất kỳ."
        />

        <Callout variant="tip" title="AN TOÀN KHI KHÔI PHỤC PHIÊN BẢN">
          Khôi phục một phiên bản cũ không bao giờ xoá lịch sử! Việc khôi phục tạo
          ra một phiên bản mới hoàn toàn với nội dung cũ, nên mọi phiên bản trung
          gian vẫn được giữ nguyên vẹn mãi mãi.
        </Callout>

        <p className="mt-3 font-semibold text-foreground">Tính năng lịch sử:</p>
        <ol className="list-decimal pl-5 space-y-2 text-sm">
          <li>
            <strong>Dòng thời gian lịch sử trang</strong>: Nhấn{" "}
            <strong>History</strong> trên thanh hành động của trang để xem danh
            sách theo thời gian các phiên bản kèm tác giả, thời gian, và tóm tắt
            thay đổi.
          </li>
          <li>
            <strong>So sánh trực quan</strong>: Chọn hai phiên bản bất kỳ để so
            sánh thay đổi song song hoặc theo dòng. Phần thêm mới được tô sáng
            màu xanh, phần bị xoá được tô sáng màu đỏ. <strong>Xem như trang</strong> (mặc định) hiện mỗi
            phiên bản nguyên dạng, sơ đồ, khối code, callout, trích dẫn, bảng hay ảnh đã thay đổi được phủ màu
            đỏ/xanh. <strong>So từng dòng</strong> đặt hai phiên bản thành các dòng đánh số, thẳng hàng, đánh
            dấu từ thay đổi; sơ đồ hay ảnh cũng tính là một dòng, nên thêm một sơ đồ sẽ hiện là một dòng thêm
            mới. Khi chữ giống hệt mà vẫn có
            phiên bản mới, một ghi chú cho biết phần đã đổi: độ rộng cột bảng, kiểu hiển thị, liên kết, ảnh
            hay định dạng. Phiên bản đầu tiên (v1) chưa có bản trước để so, nên chỉ hiện nguyên nội dung.
          </li>
          <li>
            <strong>Xem thay đổi ở Trang chủ</strong>: <strong>(xem thay đổi)</strong> cạnh
            một hoạt động chỉ hiện điều thay đổi đó đã làm - phiên bản đó so với phiên bản
            ngay trước, từng dòng - kèm nút <strong>Toàn bộ lịch sử</strong>. Hoạt động tạo
            trang được gắn nhãn <strong>Trang mới</strong> thay vì nút này, vì chưa có phiên
            bản trước để so sánh - kể cả trang import giữ ngày tạo cũ.
          </li>
          <li>
            <strong>Xuất tệp</strong>: Mở <strong>Export</strong> trong các hành
            động của trang để tải trang về dạng PDF, HTML, hoặc Word. PDF và HTML
            được render từ đúng trang bạn thấy trên màn hình, nên màu sắc, font
            chữ, tô màu cú pháp code, callout, và bảng biểu ra kết quả giống hệt
            trang thực - không phải một bản xấp xỉ được định dạng lại.
          </li>
        </ol>

        <Callout variant="note" title="ĐIỀU GÌ TRÔNG KHÁC ĐI KHI XUẤT TỆP">
          Một mục toggle đang thu gọn sẽ xuất ra ở trạng thái mở rộng hoàn toàn,
          vì một tệp tĩnh không có cách nào để nhấn mở nó. Word là định dạng duy
          nhất có giới hạn thực sự: định dạng .docx của nó không có gì tương đương
          với góc bo tròn CSS, đổ bóng, hay gradient, nên một callout hay khối
          code sẽ ra thành một đoạn văn bản vuông có tô nền - trung thực về màu
          sắc và nội dung, nhưng không đúng hình dạng. PDF và HTML không có giới
          hạn này.
        </Callout>
        <h3 className="mt-6 text-base font-semibold">Xem một thay đổi</h3>
        <p>
          Ở nguồn cấp hoạt động trên Trang chủ, một lần cập nhật có dòng <em>(view change)</em>. Bấm
          vào để xem riêng thay đổi đó đã làm gì: phiên bản trước so với phiên bản sau, từng dòng một.
        </p>
        <ul className="list-disc pl-5 space-y-2 text-sm">
          <li>
            <strong>View</strong> chuyển giữa <strong>Line by line</strong> (từng dòng) và{" "}
            <strong>Page view</strong> (dạng trang). Phiên bản đầu tiên được so với tài liệu trống,
            vì không có gì trước đó.
          </li>
          <li>
            Khi chỉ có bố cục đổi, chữ vẫn y nguyên và WikiHub nói rõ như vậy, kèm cái gì đã đổi:
            độ rộng cột, kiểu và màu, địa chỉ liên kết, hình ảnh hoặc định dạng.
          </li>
          <li>
            <strong>Full history</strong> và <strong>Open page</strong> đưa bạn từ thay đổi sang toàn
            bộ dòng thời gian hoặc sang trang.
          </li>
        </ul>
        <p>
          Khi đã thiết lập trợ lý AI, <strong>AI Summary</strong> giải thích thay đổi bằng lời. Các câu
          hỏi bấm-một-lần hỏi <em>what rules changed</em>, <em>summarize key changes</em> hay{" "}
          <em>what was removed</em>, bạn cũng có thể gõ câu hỏi riêng về phần khác biệt này, và{" "}
          <strong>Suggest commit message</strong> đề xuất một dòng tóm tắt để chép.
        </p>
        <p>
          Khi lưu một chỉnh sửa, ô <strong>Change note</strong> là nơi bạn ghi đã đổi gì;{" "}
          <strong>Suggest with AI</strong> soạn sẵn từ chính chỉnh sửa đó. Ghi chú hiện cạnh phiên bản
          trong lịch sử.
        </p>

      </>
    ),
  },
  {
    id: "drafts-and-autosave",
    title: "Tự động lưu & Khôi phục bản nháp",
    category: "Writing",
    description:
      "Mỗi lần chỉnh sửa được bảo vệ bởi một bản nháp đồng bộ với server, kèm một banner khôi phục nếu bạn chưa thực sự xuất bản nó.",
    keywords: [
      "draft",
      "bản nháp",
      "autosave",
      "auto-save",
      "recovery",
      "khôi phục",
      "discard",
      "unsaved",
      "conflict",
      "xung đột",
    ],
    body: (
      <>
        <p>
          Xuất bản một trang (nhấn <Code>Save</Code>) và chỉ đơn thuần có thay đổi
          chưa lưu là hai việc khác nhau trong WikiHub - một hệ thống bản nháp
          riêng nằm giữa hai việc đó, để một tab bị đóng hay trình duyệt bị treo
          không bao giờ khiến bạn mất công sức thực sự.
        </p>

        <ul className="list-disc pl-5 space-y-2 text-sm">
          <li>
            <strong>Bật/tắt tự động lưu</strong>: khi đang chỉnh sửa, bật{" "}
            <Code>Auto-save</Code> (trong thanh công cụ trình soạn thảo) để lưu
            bản chỉnh sửa đang dở lên server mỗi 30 giây - tách biệt với việc thực
            sự xuất bản trang. Một bản sao cục bộ cũng được giữ trong trình duyệt
            của bạn như một phương án dự phòng.
          </li>
          <li>
            <strong>Khôi phục một bản nháp</strong>: nếu bạn rời trang (hoặc trình
            duyệt đóng) trong khi còn một bản nháp chưa xuất bản, quay lại trang
            đó sẽ hiện một banner <Code>Draft not released</Code> - &ldquo;This
            draft was last saved on {"{date}"} and has not been saved to the
            page.&rdquo; Nhấn <strong>Open editor</strong> để tiếp tục đúng chỗ
            bạn đã dừng lại, hoặc <strong>Discard draft</strong> để bỏ nó đi.
          </li>
          <li>
            <strong>Cảnh báo xung đột</strong>: nếu ai đó khác đã xuất bản thay
            đổi cho trang sau khi bản nháp của bạn được tạo, banner sẽ thêm{" "}
            <em>&ldquo;The page has changed since this draft was created.&rdquo;</em>{" "}
            để bạn biết cần kiểm tra chồng chéo trước khi tiếp tục.
          </li>
        </ul>

        <Callout variant="tip" title="BỎ BẢN NHÁP LÀ AN TOÀN, KHÔNG ÂM THẦM">
          <strong>Discard draft</strong> sẽ hỏi &ldquo;Discard unreleased
          draft?&rdquo; trước khi làm bất cứ điều gì - nó chỉ xoá bản nháp đã lưu
          và khôi phục trang về nội dung hiện tại, đã xuất bản.
        </Callout>
      </>
    ),
  },
  {
    id: "realtime-collaboration",
    title: "Đồng soạn thảo thời gian thực",
    category: "Writing",
    description:
      "Cùng đồng nghiệp chỉnh sửa một trang wiki đồng thời với con trỏ trực tiếp, bản nháp chung và tự động ghi nhận đồng tác giả.",
    keywords: [
      "đồng soạn thảo",
      "collaborative editing",
      "thời gian thực",
      "bản nháp chung",
      "con trỏ",
      "xuất bản",
      "đồng tác giả",
      "yjs",
    ],
    body: (
      <>
        <p>
          Khi quản trị viên bật tính năng đồng soạn thảo, việc nhấn{" "}
          <strong>Chỉnh sửa</strong> sẽ đưa bạn vào phiên làm việc chung theo thời
          gian thực của trang. Cả tiêu đề và nội dung trình soạn thảo trực quan
          được đồng bộ tức thì giữa mọi người đang sửa, trong khi người đọc vẫn xem
          bản đã xuất bản ổn định.
        </p>

        <ul className="mt-3 list-disc pl-5 space-y-2 text-sm">
          <li>
            <strong>Con trỏ trực tiếp &amp; Nhảy tới con trỏ</strong>: mỗi người đang
            sửa được gán một màu riêng cho con trỏ và vùng chọn. Nhấn vào ảnh đại
            diện của đồng nghiệp trên thanh hiện diện để cuộn ngay tới vị trí con trỏ
            của họ.
          </li>
          <li>
            <strong>Bản nháp chung (Shared Live Draft)</strong>: thay đổi vẫn được
            giữ trong bản nháp chung chưa xuất bản kể cả khi bạn nhấn{" "}
            <Code>Đóng</Code>. Khi còn chỉnh sửa chưa xuất bản, người có quyền sửa
            xem trang sẽ thấy banner <em>Có bản nháp đồng soạn thảo chưa xuất bản</em>{" "}
            kèm nút <strong>Tiếp tục sửa</strong> và <strong>Hủy bản nháp</strong>.
          </li>
          <li>
            <strong>Xuất bản &amp; Đồng tác giả</strong>: nhấn <Code>Xuất bản</Code>{" "}
            tạo một phiên bản sạch trong <strong>Lịch sử phiên bản</strong> và tự
            động ghi nhận mọi đồng nghiệp đã góp công sửa kể từ lần xuất bản trước mà
            không đá người khác khỏi trình soạn thảo.
          </li>
          <li>
            <strong>Chế độ nguồn Markdown &amp; HTML</strong>: bạn có thể chuyển sang{" "}
            <Code>Markdown</Code> hoặc <Code>HTML</Code> khi chỉ có một mình sửa; các
            chế độ nguồn tạm khóa khi có từ hai người trở lên đang sửa cùng lúc.
          </li>
          <li>
            <strong>Ổn định mạng &amp; bảo mật</strong>: khi rớt mạng ngắn, huy hiệu{" "}
            <em>Đang kết nối lại...</em> xuất hiện và bạn vẫn gõ tiếp cục bộ để tự
            động gộp khi nối lại (nút Xuất bản tạm khóa tới khi đồng bộ xong). Nếu
            bị thu hồi quyền sửa, hết phiên hoặc quản trị viên tắt đồng soạn thảo,
            trình soạn thảo sẽ chuyển sang chỉ đọc an toàn. Đồng bộ đồng soạn thảo
            cũng được tắt khi quản trị viên đang mạo danh tài khoản khác.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: "page-templates",
    title: "Mẫu trang (Page Templates)",
    category: "Writing",
    description:
      "Tạo trang mới từ mẫu dựng sẵn, mẫu toàn hệ thống hoặc mẫu riêng của Space, hoặc lưu trang hiện có làm mẫu dùng lại.",
    keywords: [
      "mẫu trang",
      "template",
      "page templates",
      "biên bản họp",
      "runbook",
      "adr",
      "post-mortem",
      "onboarding",
      "rfc",
      "lưu làm mẫu",
    ],
    body: (
      <>
        <p className="text-sm">
          Khi tạo trang mới, bạn có thể chọn <strong>Trang trống</strong> hoặc bắt đầu
          từ một mẫu có sẵn. Mọi Space đều có sẵn 18 mẫu dựng sẵn (Biên bản cuộc họp,
          Sổ tay vận hành / Runbook, ADR, Báo cáo sau sự cố / Post-mortem, Hướng dẫn
          hội nhập / Onboarding, Đề xuất kỹ thuật / RFC, PRD, Họp cải tiến Sprint,
          Kế hoạch dự án, Ghi chú phát hành, Đặc tả API, Kiến trúc hệ thống, Checklist
          triển khai, Đánh giá bảo mật, Báo cáo tuần, Họp 1:1, Quy trình SOP, Xử lý
          sự cố &amp; FAQ) cùng các mẫu toàn hệ thống và mẫu riêng của Space.
        </p>
        <ul className="mt-3 list-disc pl-5 space-y-1 text-sm">
          <li>
            <strong>Dùng mẫu khi tạo trang</strong>: mở <strong>Tạo trang</strong>, lọc
            theo Space, Toàn hệ thống hoặc Dựng sẵn, xem trước nội dung rồi tạo trang.
          </li>
          <li>
            <strong>Lưu trang hiện có làm mẫu</strong>: mở menu <strong>Thêm</strong>{" "}
            của trang và chọn <strong>Lưu làm mẫu</strong> (dành cho Chủ Space, Quản
            trị Space và Quản trị hệ thống).
          </li>
          <li>
            <strong>Quản lý mẫu</strong>: Chủ/Quản trị Space quản lý mẫu của Space tại
            mục <strong>Mẫu trang</strong> ở chân thanh bên; Quản trị hệ thống quản lý
            mẫu toàn hệ thống tại <strong>Quản trị → Mẫu trang</strong>. Các mẫu trang
            được bao gồm trong sao lưu và khôi phục.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: "format-conversion",
    title: "Chuyển đổi giữa Rich Text, Markdown & HTML",
    category: "Writing",
    description:
      "Chuyển đổi định dạng gốc của một trang ngay tức thì, kèm cảnh báo rõ ràng về những gì một phép chuyển đổi mất mát sẽ thay đổi.",
    keywords: [
      "markdown",
      "html",
      "convert",
      "chuyển đổi",
      "live preview",
      "split",
      "source",
      "lossy",
    ],
    body: (
      <>
        <p>
          Chuyển chế độ chỉnh sửa của một trang giữa <strong>Rich text</strong> và
          mã nguồn <strong>Markdown</strong> không chỉ là một cách xem khác của
          cùng dữ liệu - định dạng nội dung gốc thực sự thay đổi, nên WikiHub sẽ
          xác nhận trước.
        </p>

        <Callout variant="warning" title="CHUYỂN SANG MARKDOWN CÓ THỂ MẤT MÁT ĐỊNH DẠNG">
          Markdown không thể biểu diễn mọi tính năng rich-text - màu chữ, màu nền
          ô, và các ô bảng đã gộp không có cú pháp Markdown tương ứng. Để vẫn giữ
          lại chúng, WikiHub nhúng trực tiếp HTML thô của chúng vào bên trong mã
          nguồn Markdown thay vì âm thầm bỏ đi. Chuyển ngược lại HTML luôn không
          mất mát.
        </Callout>

        <p className="mt-3 font-semibold text-foreground">
          Khi đang chỉnh sửa ở chế độ mã nguồn Markdown:
        </p>
        <ul className="list-disc pl-5 space-y-1.5 text-sm">
          <li>
            <strong>Xem trước trực tiếp</strong>: bật/tắt bản xem trước đã hiển
            thị của Markdown cùng với mã nguồn thô.
          </li>
          <li>
            <strong>Bố cục Split / Full</strong>: chọn xem song song mã
            nguồn-và-xem trước, hoặc chỉ xem trước để rà soát trước khi lưu.
          </li>
        </ul>
      </>
    ),
  },

  // ---------------------------------------------------------------------------
  // ATTACHMENTS & MEDIA CATEGORY
  // ---------------------------------------------------------------------------
  {
    id: "attachment-previews",
    title: "Xem trước tệp mà không rời trang",
    category: "Attachments & Media",
    description:
      "Mở bất kỳ tệp đã tải lên nào - ảnh, PDF, video, code, hoặc tài liệu Office - trong một modal xem trước trực tiếp, không cần tải về.",
    keywords: [
      "attachment",
      "tệp đính kèm",
      "preview",
      "xem trước",
      "modal",
      "pdf",
      "zoom",
      "rotate",
      "xoay",
      "download",
      "tải về",
      "code",
      "search",
      "tìm kiếm",
    ],
    body: (
      <>
        <p>
          Nhấn vào bất kỳ tệp đính kèm nào trong một trang để mở modal{" "}
          <strong>Attachment details</strong> - cùng một modal cho mọi loại tệp,
          với một khung xem trước thích ứng theo loại tệp thực tế:
        </p>

        <Screenshot
          src="/help/attachment-preview.png"
          alt="Modal Attachment details, hiển thị bản xem trước ảnh và nút Download"
          caption="Attachment details - khung xem trước ở trên, Download luôn sẵn có."
        />

        <ul className="list-disc pl-5 space-y-2 text-sm">
          <li>
            <strong>Ảnh</strong>: phóng to và di chuyển (pan).
          </li>
          <li>
            <strong>PDF</strong>: trình xem nhiều trang liên tục với zoom out /
            actual size / zoom in, nút <strong>Rotate pages</strong> (xoay từng
            90°), và một nút chuyển sang kích thước đầy đủ.
          </li>
          <li>
            <strong>Video</strong>: đầy đủ điều khiển phát cộng phụ đề, chuyển đổi
            track âm thanh, và Picture-in-Picture - xem{" "}
            <em>Video: Phụ đề, Track âm thanh & Picture-in-Picture</em> bên dưới.
          </li>
          <li>
            <strong>Word, Excel &amp; PowerPoint</strong>: một bản xem trước được
            render trung thực (với các điều khiển zoom riêng) và, khi bạn đang
            chỉnh sửa trang, một nút <strong>Edit</strong> - xem{" "}
            <em>Chỉnh sửa Word, Excel & PowerPoint tại chỗ</em> bên dưới.
          </li>
          <li>
            <strong>Tệp code & văn bản</strong> (<Code>.py</Code>, <Code>.ts</Code>
            , <Code>.json</Code>, <Code>.md</Code>, <Code>.log</Code>, v.v.): tô
            màu cú pháp kèm số dòng, một ô <strong>Search content…</strong> có bộ
            đếm số khớp và điều hướng khớp trước/sau (<Kbd>Enter</Kbd> /{" "}
            <Kbd>Shift</Kbd>+<Kbd>Enter</Kbd> để xoay vòng các kết quả), và một
            nút bật/tắt word-wrap.
          </li>
          <li>
            <strong>Mọi loại khác</strong> (kho nén, tệp nhị phân, loại không
            nhận diện được): thông tin tệp và một nút <strong>Download</strong>.
          </li>
        </ul>

        <Callout variant="tip" title="THÔNG TIN TỆP TRONG NHÁY MẮT">
          Di chuột vào biểu tượng <Code>ⓘ</Code> cạnh tiêu đề &ldquo;Attachment
          details&rdquo; để xem tên tệp, kích thước, loại MIME, và ngày tải lên -
          mà không cần mở Download.
        </Callout>

        <p className="mt-3 text-sm text-muted-foreground">
          Trường hợp thực tế: kiểm tra nội dung chính xác của tệp{" "}
          <Code>config.json</Code> của đồng nghiệp, xem lại một hợp đồng PDF đã ký,
          hoặc lướt qua một ảnh thiết kế PNG - tất cả mà không bao giờ rời khỏi
          trang wiki mà nó được đính kèm.
        </p>
      </>
    ),
  },
  {
    id: "ask-about-attachments",
    title: "Tìm kiếm và hỏi đáp trên tệp đính kèm",
    category: "Attachments & Media",
    description:
      "Chữ bên trong tệp Word, Excel, PDF, HTML đính kèm đều tìm được, và trợ lý AI trả lời được từ chúng - hoặc chỉ từ một tệp.",
    keywords: [
      "đính kèm",
      "tệp",
      "file",
      "pdf",
      "word",
      "excel",
      "tìm kiếm",
      "hỏi",
      "trợ lý",
      "notebook",
      "scan",
      "attachment",
    ],
    body: (
      <>
        <p>
          Không cần import tài liệu mới tìm được nội dung của nó. Khi tệp Word, Excel, CSV, PDF,
          HTML, Markdown, OpenDocument, RTF, EPUB hoặc tệp văn bản được đính kèm vào trang,
          WikiHub tự đọc chữ bên trong ở nền (thường trong một hai phút) và không bao giờ sửa tệp.
        </p>
        <ul className="list-disc pl-5 space-y-2 text-sm">
          <li>
            <strong>Tìm kiếm</strong> tìm ra trang theo chữ trong các tệp của nó. Khi chữ chỉ có
            trong tệp, kết quả ghi <Code>Trong tệp đính kèm ...</Code> và hiện đoạn khớp trong tệp.
          </li>
          <li>
            <strong>Trợ lý AI</strong> trả lời từ tệp đính kèm như từ trang. Dưới mỗi trang nguồn
            có tên các tệp đã dùng để trả lời; bấm vào để mở tệp.
          </li>
          <li>
            <strong>Hỏi về một tệp</strong>: mở danh sách <Code>Tệp đính kèm</Code> của trang và bấm{" "}
            <Code>Hỏi về tệp này</Code>. Khung chat khi đó chỉ trả lời dựa trên tệp đó (giống một
            notebook có một nguồn) - không lấy từ phần còn lại của wiki hay internet - và hiện{" "}
            <Code>Đang hỏi về ...</Code> phía trên ô nhập. Thử <Code>Tóm tắt tệp này</Code>. Bấm{" "}
            <Code>×</Code> trên nhãn đó để quay lại hỏi toàn bộ wiki.
          </li>
          <li>
            Mỗi tệp trong danh sách <Code>Tệp đính kèm</Code> cho biết chữ của nó đã đọc được chưa:{" "}
            <Code>Đã đọc nội dung</Code>, <Code>Đang đọc…</Code>, <Code>PDF scan</Code> (ảnh chụp
            trang, không có chữ chọn được; WikiHub không nhận dạng chữ trong ảnh),{" "}
            <Code>Quá lớn để đọc</Code> (trên 50 MB), <Code>Không đọc được</Code> (tệp hỏng hoặc có
            mật khẩu) hoặc <Code>Không có chữ</Code>. Ảnh, video và tệp nén không được đọc.
          </li>
          <li>
            Chỉ tính các tệp trang vẫn còn liên kết: gỡ tệp khỏi trang thì chữ của nó cũng ra khỏi
            tìm kiếm. Tệp sửa trong trình soạn thảo văn phòng hoặc được thay sẽ được đọc lại.
          </li>
          <li>
            Không ai tìm thấy hay nghe được gì từ một tệp họ không mở được: tệp chỉ có tác dụng với
            người được xem trang chứa nó.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: "office-editing",
    title: "Chỉnh sửa Word, Excel & PowerPoint tại chỗ",
    category: "Attachments & Media",
    description:
      "Mở trình soạn thảo tài liệu tích hợp sẵn ngay từ bản xem trước tệp đính kèm - không cần tải về, sửa, rồi tải lên lại.",
    keywords: [
      "onlyoffice",
      "word",
      "excel",
      "powerpoint",
      "docx",
      "xlsx",
      "pptx",
      "edit",
      "chỉnh sửa",
      "autosave",
    ],
    body: (
      <>
        <p>
          WikiHub có thể nhúng một trình soạn thảo tài liệu <strong>ONLYOFFICE</strong>{" "}
          đầy đủ ngay bên trong modal xem trước tệp đính kèm cho các tệp{" "}
          <Code>.docx</Code>, <Code>.xlsx</Code>, và <Code>.pptx</Code> - cùng
          ribbon, công thức, định dạng, và bố cục slide như ứng dụng desktop, chạy
          ngay trong trình duyệt.
        </p>

        <ol className="list-decimal pl-5 space-y-2 text-sm">
          <li>
            Trong khi <strong>đang chỉnh sửa</strong> trang (nút Edit chỉ xuất
            hiện ở chế độ chỉnh sửa, không phải với người chỉ đang đọc trang), mở
            tệp đính kèm và nhấn <strong>Edit</strong> (biểu tượng bút chì) cạnh
            Download.
          </li>
          <li>
            Thay đổi <strong>tự động lưu</strong> khi bạn gõ - không có nút Save
            thủ công, và thanh công cụ hiển thị <Code>Saving changes…</Code> hoặc{" "}
            <Code>{"{filename}"} · Changes save automatically</Code>. Mỗi lần lưu
            tăng phiên bản của tệp đính kèm, nên nó luôn được tính vào hoạt động
            của trang.
          </li>
          <li>
            Nhấn <strong>Back to preview</strong> để quay lại bản xem chỉ đọc bất
            cứ lúc nào.
          </li>
        </ol>

        <Callout variant="note" title="CHỈ .DOCX / .XLSX / .PPTX MỚI CHỈNH SỬA ĐƯỢC">
          Các định dạng Office khác - <Code>.doc</Code>, <Code>.ppt</Code>,{" "}
          <Code>.xls</Code>, <Code>.odp</Code>, <Code>.ods</Code>, và các biến thể
          template như <Code>.dotx</Code>/<Code>.potx</Code>/<Code>.xltx</Code> -
          xem trước đúng nhưng phải chỉnh sửa ở nơi khác rồi tải lên lại.
        </Callout>

        <Callout variant="warning" title="CẦN CÓ DOCUMENT SERVER ĐÃ ĐƯỢC ADMIN KẾT NỐI">
          Nút Edit chỉ xuất hiện khi một quản trị viên đã cấu hình và kết nối một
          ONLYOFFICE Document Server. Nếu nó hoàn toàn không có, hoặc hiện
          &ldquo;The workspace document editor is not configured,&rdquo; hãy hỏi
          quản trị viên của bạn.
        </Callout>

        <p className="mt-3 text-sm text-muted-foreground">
          Trường hợp thực tế: sửa một lỗi chính tả trong tệp đặc tả kỹ thuật{" "}
          <Code>.docx</Code> dùng chung, hoặc cập nhật một tệp ngân sách{" "}
          <Code>.xlsx</Code> mà không cần rời wiki hay gửi qua lại một bản sao
          mới qua email.
        </p>
      </>
    ),
  },
  {
    id: "video-playback",
    title: "Video: Phụ đề, Track âm thanh & Picture-in-Picture",
    category: "Attachments & Media",
    description:
      "Phát video đã tải lên với khả năng chuyển đổi phụ đề và track âm thanh, và tiếp tục xem trong một cửa sổ nổi trong khi bạn làm việc ở nơi khác.",
    keywords: [
      "video",
      "subtitle",
      "phụ đề",
      "caption",
      "audio track",
      "track âm thanh",
      "picture-in-picture",
      "pip",
      "mp4",
    ],
    body: (
      <>
        <p>
          Nhấn vào một tệp video đính kèm để mở trình phát HTML5 chuẩn với
          play/pause, tua, âm lượng, và toàn màn hình.
        </p>

        <ul className="list-disc pl-5 space-y-2 text-sm">
          <li>
            <strong>Phụ đề</strong>: nếu video có track phụ đề, một nút{" "}
            <strong>Subtitles</strong> xuất hiện trên thanh công cụ xem trước -
            chọn một track, hoặc <Code>Off</Code>.
          </li>
          <li>
            <strong>Track âm thanh</strong>: với video có nhiều hơn một track âm
            thanh, một bộ chọn <strong>Audio track</strong> cho phép chuyển đổi
            giữa chúng (chỉ khi chính trình duyệt hiển thị nhiều track - không
            phải mọi định dạng đều hỗ trợ điều này).
          </li>
          <li>
            <strong>Picture-in-Picture</strong>: dùng biểu tượng PiP trong các
            điều khiển của trình phát (hoặc nhấn chuột phải → <em>Picture in
            Picture</em>) để đưa video vào một cửa sổ nổi nhỏ luôn nằm trên mọi
            cửa sổ và tab khác.
          </li>
        </ul>

        <Callout variant="tip" title="PIP TIẾP TỤC PHÁT KHI MODAL BỊ ĐÓNG">
          Đóng bản xem trước tệp đính kèm trong khi video đang nổi ở chế độ
          Picture-in-Picture sẽ <strong>không</strong> dừng nó lại - giống hệt
          việc đóng một tab trình duyệt không dừng một video PiP ở nơi khác trên
          web. Rời khỏi PiP (nút &ldquo;back to tab&rdquo; hoặc đóng của chính
          nó) sẽ tự động mở lại bản xem trước, tiếp tục đúng chỗ bạn đã dừng. Chỉ
          đóng bản xem trước vừa mở lại đó mới thực sự dừng phát.
        </Callout>

        <p className="mt-3 text-sm text-muted-foreground">
          Trường hợp thực tế: xem một bản demo hoặc video đào tạo đã ghi ở góc màn
          hình trong khi bạn ghi chú hoặc trả lời chat ở một tab khác.
        </p>
      </>
    ),
  },
  {
    id: "pptx-slideshow",
    title: "Trình chiếu PowerPoint: Slideshow toàn màn hình",
    category: "Attachments & Media",
    description:
      "Chạy một tệp PowerPoint đính kèm như một slideshow toàn màn hình thực sự, ngay từ bản xem trước của nó.",
    keywords: [
      "powerpoint",
      "pptx",
      "slideshow",
      "trình chiếu",
      "present",
      "presentation",
      "fullscreen",
      "toàn màn hình",
    ],
    body: (
      <>
        <p>
          Mở bất kỳ tệp <Code>.pptx</Code> nào - nó hiển thị như một tập slide
          phân trang với dải thumbnail bên trái và slide hiện tại bên phải. Dùng
          mũi tên <Code>‹ ›</Code> trên màn hình, hoặc <Kbd>←</Kbd>/<Kbd>→</Kbd>,
          để chuyển giữa các slide bất cứ lúc nào.
        </p>

        <ol className="list-decimal pl-5 space-y-2 text-sm">
          <li>
            Nhấn <strong>Present</strong> (biểu tượng màn hình nhỏ trên thanh công
            cụ) để bắt đầu một slideshow toàn màn hình: tập slide lấp đầy toàn bộ
            màn hình, có viền đen theo đúng tỷ lệ khung hình của slide, không có
            giao diện trình duyệt hay dải thumbnail nào cản trở.
          </li>
          <li>
            Nhấn <Kbd>Esc</Kbd>, hoặc nhấn <Code>✕</Code> ở góc trên bên phải, để
            thoát - quay về bản xem trước bình thường, không phải toàn bộ cửa sổ
            tệp đính kèm.
          </li>
        </ol>

        <p className="mt-3 text-sm text-muted-foreground">
          Trường hợp thực tế: trình chiếu một bộ slide ngay từ trang wiki mà nó
          được đính kèm trong một cuộc họp, không cần phần mềm phụ và không cần
          tải tệp về trước.
        </p>
      </>
    ),
  },
  {
    id: "importing-documents",
    title: "Nhập tài liệu thành trang mới",
    category: "Attachments & Media",
    description:
      "Biến các tài liệu Word, PDF, Excel, Markdown và các loại khác đã có - hoặc một link Google Sheets hay Docs - thành trang wiki hàng loạt, không cần copy-paste.",
    keywords: [
      "import",
      "nhập",
      "docx",
      "pdf",
      "excel",
      "xlsx",
      "csv",
      "google sheets",
      "google docs",
      "bảng tính",
      "markdown",
      "epub",
      "convert",
      "chuyển đổi",
      "bulk",
      "hàng loạt",
      "drag and drop",
      "kéo thả",
    ],
    body: (
      <>
        <p>
          Từ bất kỳ trang nào, mở menu <Code>⋯</Code> và chọn{" "}
          <strong>Import from file…</strong>.
        </p>

        <Screenshot
          src="/help/import-dialog.png"
          alt="Hộp thoại Import pages from files, với vùng thả tệp ghi 'Drop Word, PDF, HTML or Markdown files here' và nút Choose files"
          caption="Import pages from files - kéo thả, hoặc duyệt tệp, tối đa 20 tệp mỗi lần."
        />

        <ul className="list-disc pl-5 space-y-2 text-sm">
          <li>
            Kéo thả, hoặc duyệt tìm, tối đa <strong>20 tệp</strong> mỗi lần. Định
            dạng được hỗ trợ: Word (<Code>.docx</Code>), OpenDocument Text (
            <Code>.odt</Code>), Rich Text (<Code>.rtf</Code>), EPUB (
            <Code>.epub</Code>), HTML (<Code>.html</Code>/<Code>.htm</Code>),
            Markdown (<Code>.md</Code>/<Code>.markdown</Code>), PDF (
            <Code>.pdf</Code>), Excel (<Code>.xlsx</Code>) và CSV (<Code>.csv</Code>).
          </li>
          <li>
            <strong>Excel và CSV</strong>: mỗi sheet thành một <strong>bảng</strong>, dòng đầu tiên
            là dòng tiêu đề. Workbook một sheet thành một trang; workbook nhiều sheet thành một trang
            mang tên tệp, liệt kê các sheet, và mỗi sheet là một trang con bên dưới (nhập lại với{" "}
            <strong>Thay thế page hiện có</strong> sẽ cập nhật các trang sheet đó thay vì tạo bản
            sao). Ô gộp, in đậm / nghiêng / gạch chân / gạch ngang, màu chữ và màu
            nền, căn lề, xuống dòng trong ô và liên kết đều được giữ; số và ngày hiển thị như trong
            sheet (<Code>1,234.50</Code>, <Code>12.5%</Code>, <Code>31/01/2026</Code>).{" "}
            <strong>Độ rộng cột được tính theo nội dung</strong>, không chép từ sheet: cột chứa đoạn
            văn được rộng (không bao giờ hẹp hơn một dòng dễ đọc), cột số hoặc mã giữ hẹp, tiêu đề
            dài thì xuống dòng thay vì làm cột rộng ra, nhờ vậy chiều cao hàng hợp lý. Độ rộng cột
            theo độ dài thường gặp của các ô, không theo ô dài nhất: vài ô dài lẻ loi (như phần ghi chú
            phía trên bảng) sẽ xuống dòng thay vì kéo rộng cả cột mã ngắn. Bảng có nhiều
            cột chữ sẽ cuộn ngang thay vì bị ép hẹp. Sau đó vẫn có thể kéo chỉnh độ rộng trong
            trình soạn thảo. Công thức được nhập bằng giá trị đã tính gần nhất. Sheet ẩn,
            biểu đồ, hình ảnh và ghi chú không được nhập (sheet ẩn được nêu tên trong phần ghi chú
            của tệp), và sheet quá lớn được cắt bớt cho vừa một trang, kèm ghi chú số dòng đã nhập.
            Tệp CSV có thể dùng dấu phẩy, chấm phẩy hoặc tab.
          </li>
          <li>
            <strong>Link Google Sheets hoặc Docs</strong>: dán địa chỉ của file (
            <Code>https://docs.google.com/spreadsheets/d/…</Code> hoặc{" "}
            <Code>https://docs.google.com/document/d/…</Code>) vào ô{" "}
            <em>Link Google Sheets hoặc Docs</em> bên dưới vùng thả tệp, riêng lẻ hoặc cùng với các
            tệp khác. WikiHub tải file về - sheet gồm mọi tab, nhập như một tệp Excel; doc nhập như
            một tệp Word, nên cũng được review và dịch như Word - và trang được đặt tên theo file. File
            phải được chia sẻ ở chế độ <strong>Bất kỳ ai có đường liên kết</strong> (Chia sẻ → Quyền
            truy cập chung) - WikiHub không đăng nhập Google, nên file riêng tư sẽ bị từ chối kèm
            thông báo hướng dẫn chia sẻ. Trang là một bản sao: sửa trong Google sau đó không tự cập
            nhật vào trang; hãy nhập lại và chọn <strong>Thay thế page hiện có</strong> để làm mới.
          </li>
          <li>
            Mỗi tệp trở thành một <strong>trang con</strong> mới bên dưới trang
            bạn bắt đầu (hoặc ở cấp cao nhất của space, nếu bắt đầu từ Home) -
            tiêu đề, định dạng, và hình ảnh được chuyển sang tự động.
          </li>
          <li>
            Trang mới được đặt tên theo <strong>tên tệp</strong>, bỏ phần mở rộng
            (<Code>Runbook-v2.docx</Code> trở thành trang tên{" "}
            <Code>Runbook-v2</Code>) - không theo tiêu đề hay heading bên trong
            tài liệu.
          </li>
          <li>
            Nhập chạy như một tác vụ nền với thanh tiến trình trực tiếp cho từng
            tệp (queued / running / complete / failed), mỗi tệp hoàn tất liên kết
            thẳng đến trang mới của nó, nên bạn có thể tiếp tục làm việc trong khi
            một lô lớn đang được chuyển đổi.
          </li>
          <li>
            <strong>Review với AI sau khi nhập</strong> (mặc định bật; lựa chọn được nhớ). Khi page đã
            được tạo, WikiHub đọc lại file gốc một cách độc lập và so sánh với page: đoạn bị mất, tiêu đề
            sai cấp, danh sách / code / trích dẫn bị biến thành đoạn thường, bảng bị vỡ, đầu trang và chân
            trang lặp lại, các khối sai thứ tự, và cả giao diện (dòng thụt lề trong ô bảng bị biến thành trích dẫn,
            chữ khó đọc trên ô có màu, màu đen bị ép cứng). Chỗ chắc chắn được sửa ngay; nếu trợ lý AI đã được thiết
            lập, AI sửa phần còn lại, từng nhóm vài khối, dùng đúng các định dạng của trình soạn thảo
            (danh sách, bảng, khối code, trích dẫn, callout). Thay đổi chỉ được giữ nếu page khớp file hơn và
            không mất chữ nào. Kết quả của từng file hiện trong thẻ tiến trình (<Code>Đã xem lại: sửa 3 chỗ,
            giờ đã khớp với bản gốc</Code> hoặc còn bao nhiêu chỗ lệch, kèm ghi chú), và bản vừa chuyển đổi
            vẫn còn trong lịch sử page để khôi phục. Word, HTML và PDF được xem lại; các loại khác nhập như
            trước. File không có gì lệch không tốn lượt AI nào, và xem lại lỗi không bao giờ làm hỏng việc
            nhập. Trong khi một file đang được xem lại, thẻ của nó hiện nhật ký trực tiếp
            (<Code>Đọc lại file gốc... So sánh 439 khối với 314: 14 chỗ lệch... Hỏi trợ lý AI về 12 chỗ...
            đề xuất 3 thay đổi, giữ 2</Code>), và nhật ký đó vẫn nằm dưới file với tên <em>Review log</em> khi đã xong. Danh sách cũng giữ
            đúng cấp lồng nhau: Word thụt lề theo vị trí của đoạn, điều mà bộ chuyển đổi bỏ qua, nên
            review đọc lại các mức thụt lề đó và lồng danh sách đúng như file gốc.
          </li>
          <li>
            <strong>Dịch bằng AI</strong> chuyển mỗi page sang <em>English</em> hoặc <em>Tiếng Việt</em>{" "}
            sau khi page được tạo (mặc định giữ ngôn ngữ gốc của tài liệu). Trợ lý AI dịch từng đoạn
            chữ &mdash; mỗi đoạn văn, mục danh sách, ô bảng và tiêu đề &mdash; và mỗi đoạn chỉ được đặt lại
            khi thẻ, liên kết, nguồn ảnh và code vẫn y nguyên, nên bảng, danh sách, hình ảnh, màu sắc
            và độ rộng của page không đổi; khối code và code trong dòng không bao giờ bị dịch, tên sản
            phẩm và từ viết tắt được giữ. Việc dịch chạy sau bước review, hiện <em>Translation log</em>{" "}
            trực tiếp trên thẻ của file, và bản ngôn ngữ gốc vẫn nằm trong lịch sử page. Đoạn nào model
            dịch sai được giữ nguyên ngôn ngữ gốc và được đếm lại. Cần trợ lý AI đã được thiết lập; tài
            liệu vốn đã ở ngôn ngữ bạn chọn thì không dịch, và tài liệu quá lớn bị bỏ qua. Cả hai tùy chọn nằm
            trong mục <em>Tùy chọn AI</em> của hộp thoại nhập, mỗi cái có một dòng tóm tắt và nút <strong>i</strong>{" "}
            giải thích đầy đủ khi rê chuột; <em>Ngôn ngữ gốc</em> giữ nguyên văn bản. Dịch là rất nhiều
            lượt gọi nhỏ nên có hạn mức theo giờ riêng, và tiêu đề page vẫn là tên file. Nếu việc dịch báo
            không hoàn tất, hãy nhập lại file.
          </li>
        </ul>

        <Callout variant="note" title="KHÔNG GIỐNG CONFLUENCE IMPORT">
          Tính năng này khác với <strong>Confluence Archive Import</strong> trong{" "}
          <strong>Administration &gt; Backup</strong>: tính năng đó khôi phục toàn
          bộ một <em>space</em> Confluence đã xuất, bao gồm cả quyền và lịch sử,
          và chỉ dành cho admin. <strong>Import from file…</strong> chuyển đổi
          từng tài liệu riêng lẻ thành trang mới, và khả dụng cho bất kỳ ai có
          quyền chỉnh sửa space.
        </Callout>

        <p className="mt-3 text-sm text-muted-foreground">
          Trường hợp thực tế: di chuyển một thư mục các runbook Word hoặc PDF hiện
          có vào wiki thành một cây trang được tổ chức gọn gàng, trong một lần.
        </p>
      </>
    ),
  },

  // ---------------------------------------------------------------------------
  // ACCOUNT CATEGORY
  // ---------------------------------------------------------------------------
  {
    id: "your-account",
    title: "Hồ sơ, Bảo mật mật khẩu & Phiên đang hoạt động",
    category: "Account",
    description:
      "Cập nhật thông tin hồ sơ, bảo mật mật khẩu, và quản lý các phiên đang hoạt động.",
    keywords: ["avatar", "change password", "đổi mật khẩu", "authentication", "session", "phiên", "profile", "hồ sơ", "logout", "đăng xuất"],
    body: (
      <>
        <p>
          Quản lý tuỳ chọn tài khoản cá nhân của bạn trong <strong>Your
          account</strong> từ menu hồ sơ.
        </p>

        <Screenshot
          src="/help/account-profile.png"
          alt="Trang Your account: menu bên trái cho Profile, Password & authentication, Sessions, và Keyboard shortcuts, với tab Profile đang mở hiển thị tên, email, và vai trò workspace"
          caption="Your account - Profile, Password & authentication, Sessions, Keyboard shortcuts."
        />

        <p className="mt-3 text-sm">
          <strong>Hồ sơ</strong> của một thành viên mở đầu bằng biểu đồ đóng góp: mỗi ô là một ngày
          trong năm qua, càng đậm khi ngày đó sửa nhiều trang. Rê chuột vào ô để xem ngày và số lượng,
          chọn năm ở bên phải để xem các năm trước.
        </p>
        <p className="mt-3 text-sm">
          Trong dòng hoạt động, một trang bạn sửa nhiều lần liên tiếp chỉ hiện một dòng,
          <strong> Cập nhật 6 lần</strong>. Bấm vào dòng đó để xem từng lần sửa kèm liên kết{" "}
          <strong>xem thay đổi</strong>.
        </p>
        <p className="mt-3 font-semibold text-foreground">Trạng thái cá nhân:</p>
        <p className="mt-1 text-sm">
          Mở menu tài khoản và chọn <strong>Đặt trạng thái</strong> (<strong>Cập nhật trạng thái</strong>{" "}
          khi đã có) để chia sẻ một dòng ngắn với mọi người trong workspace: chọn biểu tượng, gõ tối đa
          140 ký tự hoặc bắt đầu từ mẫu có sẵn (<em>Rảnh rỗi trò chuyện</em>, <em>Phản hồi chậm</em>,
          <em> Đang đi du lịch</em>...), rồi chọn <strong>Xoá trạng thái sau</strong> 1 giờ, 4 giờ, 24 giờ,
          7 ngày hoặc không tự xoá. Trạng thái hiện thành bóng suy nghĩ trên hồ sơ và cạnh ảnh đại
          diện, tooltip cho biết thời điểm hết hạn. Nó tự biến mất khi hết hạn, hoặc bấm{" "}
          <strong>Xoá trạng thái</strong>.
        </p>
        <p className="mt-3 font-semibold text-foreground">Hiệu ứng chào khách:</p>
        <p className="mt-1 text-sm">
          Trên trang Home của bạn, bấm nút <strong>bảng màu</strong> trên ảnh bìa, hoặc dùng dòng
          <strong> Welcome effect</strong> trong <strong>Tài khoản → Chỉnh sửa hồ sơ</strong>, để chọn hiệu ứng
          chào mừng phát cho khách khi họ ghé thăm (khoảng 5 giây). Có 26 theme chia thành bốn
          nhóm: <strong>Cổ điển</strong>, <strong>Trò chơi</strong> (Block Craft, Phiêu lưu 2D,
          Đua xe), <strong>Phiêu lưu</strong> (Cướp biển, Ninja, Tên lửa, Rừng nhiệt đới) và{" "}
          <strong>Phong cách</strong> (Cyberpunk, Steampunk, Kẹo ngọt, Kawaii). Cảnh các ngày lễ
          không nằm trong danh sách này mà đến từ chủ đề lễ hội (xem bên dưới).
        </p>
        <ul className="mt-1 list-disc space-y-1 pl-5 text-sm">
          <li>
            Mọi theme đều theo cùng một kịch bản: cảnh mở ra, <strong>Hubby</strong> (chú cú linh vật
            WikiHub, mặc trang phục theo theme) chạy tới cạnh avatar và giới thiệu avatar, vòng
            sáng cùng các tia lấp lánh làm avatar nổi bật, rồi Hubby vẫy tay và mọi thứ mờ dần.
            Hiệu ứng không bao giờ che avatar của bạn.
          </li>
          <li>
            Bấm nút <strong>phát</strong> tròn trên mỗi thẻ để xem thử trong Home giả, sau đó bấm{" "}
            <strong>Use this theme</strong> để chọn và lưu ngay. Bạn cũng có thể bấm vào thẻ rồi chọn <strong>Save effect</strong>.
          </li>
          <li>
            <strong>Lời chào tuỳ chỉnh</strong> (tuỳ chọn, tối đa 140 ký tự) hiện thành bóng thoại
            của Hubby. Để trống thì không có bóng thoại. Khách có thể bấm <strong>Skip</strong> bất
            cứ lúc nào; nếu hệ thống của họ bật giảm chuyển động, hiệu ứng được thay bằng lời chào
            tĩnh.
          </li>
          <li>
            <strong>Hiệu ứng lễ hội trên Home:</strong> khi một chủ đề lễ hội đang chạy (Tết,
            Valentine, 20/11, Thiếu nhi, Quốc khánh, Halloween, Giáng sinh và các dịp khác), trang
            Home của bạn phát cảnh riêng của dịp lễ đó kèm lời chúc mỗi lần bạn quay về Home, Hubby
            mặc trang phục theo dịp (ví dụ áo dài cho Tết). Bấm <strong>Skip</strong> để tắt trong
            phần còn lại của phiên; nút <strong>phát</strong> trên ảnh bìa vẫn phát lại được. Hiệu
            ứng lễ được ưu tiên hơn hiệu ứng chào mừng của bạn trên Home (hiệu ứng riêng chỉ phát
            một lần mỗi phiên). Khi vào trang cá nhân của người
            khác, bạn vẫn thấy hiệu ứng riêng của họ. Cảnh lễ hội không nằm trong danh sách theme để
            chọn.
          </li>
          <li>Quản trị viên có thể đặt hiệu ứng cho thành viên khác từ trang hồ sơ của họ.</li>
        </ul>
        <p className="mt-3 font-semibold text-foreground">1. Cài đặt hồ sơ người dùng:</p>
        <ul className="list-disc pl-5 space-y-1 text-sm">
          <li>
            Nhấn <strong>Edit profile</strong> để cập nhật tên hiển thị, email,
            ảnh đại diện, tiểu sử, đại từ nhân xưng, công ty, và liên kết mạng xã
            hội.
          </li>
          <li>
            Nhấn vào ảnh đại diện hoặc ảnh bìa để chọn <strong>Tải ảnh mới lên</strong> hoặc{" "}
            <strong>Chỉnh vị trí</strong>. Chỉnh vị trí mở lại ảnh bạn đã tải lên để kéo hoặc
            thu phóng lại mà không cần tải ảnh lần nữa. Ảnh lưu từ trước đó, hoặc khôi phục từ
            bản sao lưu, sẽ chỉnh vị trí trên ảnh đã cắt.
          </li>
          <li>Kiểm tra trường dữ liệu đưa phản hồi tức thì về lỗi định dạng hay yêu cầu.</li>
          <li>
            Nếu có thay đổi chưa lưu mà bạn rời đi (nhấn <strong>Cancel</strong>, chuyển sang tab
            cài đặt khác, hoặc bấm liên kết sang trang khác), WikiHub sẽ hỏi bạn muốn làm gì:{" "}
            <strong>Lưu và rời đi</strong>, <strong>Rời đi mà không lưu</strong> hoặc{" "}
            <strong>Tiếp tục chỉnh sửa</strong>. Nếu lưu không thành công, bạn ở lại biểu mẫu để
            sửa lỗi.
          </li>
        </ul>

        <p className="mt-4 font-semibold text-foreground">
          2. Bảo mật & Quy tắc mật khẩu:
        </p>
        <ul className="list-disc pl-5 space-y-1 text-sm">
          <li>
            Cập nhật mật khẩu của bạn trong <strong>Password &amp;
            authentication</strong>.
          </li>
          <li>
            Thanh đo độ mạnh mật khẩu kiểm tra độ dài, số, ký tự đặc biệt, và quy
            tắc chữ hoa. Nhấn <strong>Generate password</strong> để tạo một mật
            khẩu ngẫu nhiên mạnh.
          </li>
        </ul>

        <p className="mt-4 font-semibold text-foreground">3. Quản lý phiên đang hoạt động:</p>
        <p className="text-sm">
          Trong <strong>Sessions</strong>, xem các trình duyệt đang hoạt động và
          đăng xuất mọi phiên khác nếu bạn thấy hoạt động không nhận ra. Bạn có
          thể thu hồi các thiết bị cụ thể hoặc nhấn <strong>Revoke all
          sessions</strong> để vô hiệu hoá ngay lập tức mọi token từ xa.
        </p>
      </>
    ),
  },
  {
    id: "two-factor-auth",
    title: "Xác thực hai yếu tố (2FA)",
    category: "Account",
    description:
      "Bảo vệ tài khoản bằng ứng dụng Authenticator (TOTP), mã dự phòng dùng một lần và chính sách bắt buộc 2FA của quản trị viên.",
    keywords: [
      "2fa",
      "xác thực hai yếu tố",
      "totp",
      "authenticator",
      "mã qr",
      "mã dự phòng",
      "otp qua email",
      "bảo mật",
      "đặt lại 2fa",
    ],
    body: (
      <>
        <p className="text-sm">
          Thêm bước xác minh thứ hai bằng ứng dụng TOTP chuẩn (Google Authenticator,
          Authy, 1Password, Bitwarden). Mã QR được tạo hoàn toàn offline trên trình
          duyệt để khóa bí mật không bao giờ rời khỏi WikiHub.
        </p>
        <ul className="mt-3 list-disc pl-5 space-y-1 text-sm">
          <li>
            <strong>Bật 2FA</strong>: vào <strong>Tài khoản của bạn → Bảo mật</strong>,
            bấm <strong>Bật 2FA</strong>, quét mã QR (hoặc sao chép khóa thủ công) và
            nhập đủ 6 chữ số (hệ thống tự động xác minh ngay khi điền đủ 6 ô).
          </li>
          <li>
            <strong>Mã dự phòng &amp; đổi thiết bị</strong>: WikiHub cấp 10 mã dự phòng
            dùng một lần và chỉ hiển thị một lần duy nhất — bạn cần bấm tải tệp{" "}
            <code>.txt</code> trước khi tiếp tục và lưu ở nơi an toàn phòng khi mất
            điện thoại. Bạn có thể tạo lại bộ mã dự phòng hoặc bấm{" "}
            <strong>Tạo mã QR mới</strong> để chuyển sang điện thoại mới bất cứ lúc
            nào trong <strong>Tài khoản → Bảo mật</strong> (mã 2FA cũ vẫn hoạt động cho
            tới khi bạn xác nhận mã mới).
          </li>
          <li>
            <strong>Nhận mã OTP dự phòng qua email khi đăng nhập</strong>: nếu không mang
            theo điện thoại, bạn có thể bấm <strong>Gửi mã OTP qua email</strong> tại màn
            hình xác thực 2FA khi đăng nhập để nhận mã 6 chữ số dùng một lần có hiệu lực
            trong 5 phút. Tùy chọn này tự động hiển thị khi tài khoản đã thiết lập email
            hợp lệ trong <strong>Tài khoản → Hồ sơ</strong> và workspace có hộp thư SMTP
            đang hoạt động.
          </li>
          <li>
            <strong>Chính sách &amp; đặt lại bởi quản trị viên</strong>: Quản trị hệ
            thống có thể bật bắt buộc 2FA cho nhóm Quản trị viên hoặc toàn bộ người
            dùng tại <strong>Quản trị → Cài đặt</strong> (tài khoản quản trị khởi tạo
            được bảo vệ luôn được miễn bắt buộc để tránh tự khóa hệ thống), và có thể
            đặt lại 2FA của người dùng tại <strong>Quản trị → Người dùng</strong> (mọi
            thao tác đặt lại đều ghi nhật ký kiểm toán).
          </li>
        </ul>
      </>
    ),
  },
  {
    id: "notifications",
    title: "Thông báo: chuông và cửa sổ nhắc",
    category: "Account",
    description:
      "Biết ngay điều gì xảy ra với tài khoản của bạn - quyền truy cập, nhóm, đặt lại mật khẩu - mà không cần tải lại trang.",
    keywords: ["thông báo", "chuông", "toast", "notification", "chưa đọc"],
    body: (
      <>
        <p>
          <strong>Chuông</strong> trên thanh trên cùng cho bạn biết điều gì đã xảy ra <em>với
          bạn</em>. Ai cũng có, không chỉ quản trị viên. Số đỏ trên chuông là số thông báo bạn
          chưa đọc.
        </p>

        <p className="mt-3 font-semibold text-foreground">Bạn được báo về:</p>
        <ul className="list-disc pl-5 space-y-1 text-sm">
          <li>Được thêm vào, bị gỡ khỏi, hoặc được đổi vai trò trong một space.</li>
          <li>Được cấp hoặc bị thu hồi một quyền cụ thể trên space, hoặc trở thành (hay thôi là) chủ sở hữu space.</li>
          <li>Được thêm vào hoặc bị gỡ khỏi một nhóm.</li>
          <li>Quản trị viên đặt lại mật khẩu của bạn.</li>
          <li>
            Quản trị viên xem wiki dưới danh nghĩa của bạn (<em>Switch account</em>). Trong lúc dùng
            tài khoản của bạn, họ không thể xem hay xoá thông báo này.
          </li>
          <li>Vai trò hoặc quyền trên workspace của bạn bị thay đổi, hoặc tài khoản được bật lại.</li>
          <li>Một trang bạn <strong>theo dõi</strong> được tạo hoặc cập nhật (xem <em>Theo dõi trang</em>).</li>
          <li>Một đồng nghiệp chia sẻ một trang cho bạn.</li>
          <li>Với Quản trị hệ thống: mọi yêu cầu mới từ trang đăng nhập.</li>
        </ul>
        <p className="mt-2 text-sm">
          Việc chính bạn làm không tạo thông báo cho bạn. Thông báo hiển thị bằng ngôn ngữ của
          bạn và chỉ mình bạn thấy được của mình.
        </p>

        <p className="mt-3 font-semibold text-foreground">Dùng chuông:</p>
        <ul className="list-disc pl-5 space-y-1 text-sm">
          <li>
            Mở ra để xem những thông báo mới nhất, mới nhất ở trên. Mỗi thông báo có biểu tượng
            màu - xanh lá cho tin tốt (được thêm vào, được cấp quyền), xanh dương cho thay đổi,
            vàng cam cho điều bị lấy đi hoặc mật khẩu bị đặt lại - và cho biết xảy ra cách đây bao
            lâu.
          </li>
          <li>
            Bấm vào một thông báo để đọc: nếu nó dẫn tới đâu đó (một space, trang Yêu cầu) bạn sẽ
            được đưa tới đó, và nó không còn tính là chưa đọc.{" "}
            <strong>Đánh dấu tất cả đã đọc</strong> xử lý toàn bộ.
          </li>
        </ul>

        <p className="mt-3 font-semibold text-foreground">Cửa sổ nhắc:</p>
        <p className="text-sm">
          Thông báo mới cũng hiện thành một cửa sổ nhỏ ở góc dưới bên phải trong vài giây - bạn
          không cần tải lại trang. Mọi thông điệp của ứng dụng (đã lưu, thất bại, ...) đều dùng
          cùng kiểu này, tô màu theo nội dung: xanh lá là thành công, xanh dương là thông tin,
          vàng cam là cảnh báo, đỏ là lỗi. Nhiều thông báo cùng lúc sẽ gộp thành một chồng gọn; rê
          chuột vào là chúng xếp dọc, không chồng lên nhau, để bạn đọc trọn vẹn từng cái. Mỗi
          thông báo có đồng hồ mười giây riêng, hiển thị bằng thanh dưới nội dung: rê chuột vào
          thông báo nào thì chỉ thông báo đó tạm dừng, và đồng hồ chạy tiếp từ chỗ đã dừng khi bạn
          rời chuột đi. Hết giờ, thông báo trượt sang phải rồi biến mất. Bấm dấu{" "}
          <strong>x</strong> nhỏ để đóng sớm hơn.
        </p>
      </>
    ),
  },
  {
    id: "personal-data",
    title: "Thông báo xử lý dữ liệu cá nhân",
    category: "Account",
    description:
      "WikiHub lưu gì về bạn, vì sao, trong bao lâu, ai khác nhận được, và cách yêu cầu bản sao, chỉnh sửa hoặc xoá.",
    keywords: ["privacy", "quyền riêng tư", "dữ liệu cá nhân", "bảo vệ dữ liệu", "xoá dữ liệu", "chính sách", "cookie"],
    body: (
      <>
        <p>
          <strong>Thông báo xử lý dữ liệu cá nhân</strong> giải thích những dữ liệu được thu thập về
          bạn (tài khoản, hồ sơ, phiên đăng nhập kèm địa chỉ IP và trình duyệt, nhật ký hoạt động,
          thống kê sử dụng, câu hỏi AI), mục đích, thời gian lưu và các bên nhận dữ liệu. Mở thông
          báo từ đường link dưới form đăng nhập, hoặc vào <Code>/privacy</Code>. Không cần đăng
          nhập vẫn đọc được.
        </p>
        <p className="mt-3 font-semibold text-foreground">Đồng ý thông báo khi đăng nhập lần đầu:</p>
        <ul className="list-disc pl-5 space-y-1 text-sm">
          <li>
            Lần đăng nhập đầu tiên, WikiHub hiển thị thông báo trong một cửa sổ. Hãy cuộn đến cuối
            cùng; nút <strong>Đồng ý và đăng nhập</strong> chỉ bật sau khi bạn đã cuộn hết.
          </li>
          <li>
            Nếu chọn <strong>Không đồng ý</strong>, bạn sẽ không được đăng nhập. Lần sau bạn sẽ
            được hỏi lại, vì tài khoản phải đồng ý thông báo mới sử dụng được.
          </li>
          <li>
            Quản trị viên xem được ai đã đồng ý và vào lúc nào ở cột{" "}
            <strong>Chính sách DLCN</strong> trong <strong>Quản trị → Người dùng</strong>.
          </li>
        </ul>
        <p className="mt-3 font-semibold text-foreground">Thực hiện quyền của bạn:</p>
        <ul className="list-disc pl-5 space-y-1 text-sm">
          <li>
            Tự sửa hồ sơ, đổi mật khẩu và quản lý phiên đăng nhập trong{" "}
            <strong>Tài khoản</strong>.
          </li>
          <li>
            Để nhận bản sao dữ liệu, sửa thông tin bạn không tự sửa được, yêu cầu xoá hoặc phản đối
            việc xử lý, dùng nút <strong>Liên hệ quản trị viên</strong> ở cuối thông báo.
          </li>
        </ul>
        <Callout variant="note" title="DÀNH CHO QUẢN TRỊ VIÊN">
          Tổ chức của bạn chịu trách nhiệm về dữ liệu cá nhân trong wiki này. Thông báo mô tả cách
          WikiHub hoạt động. Nếu bạn kết nối dịch vụ AI bên ngoài hoặc đặt WikiHub ở ngoài Việt
          Nam, dữ liệu cá nhân sẽ ra khỏi lãnh thổ: hãy kiểm tra nghĩa vụ chuyển dữ liệu xuyên biên
          giới áp dụng cho bạn, và phản hồi yêu cầu trong thời hạn pháp luật (phản hồi đầu tiên
          trong 2 ngày làm việc).
        </Callout>
      </>
    ),
  },
  {
    id: "report-issues",
    title: "Báo lỗi (Issue)",
    category: "Account",
    description:
      "Báo cho quản trị viên một vấn đề, đính kèm ảnh chụp màn hình và theo dõi tiến trình xử lý.",
    keywords: ["issue", "lỗi", "báo lỗi", "vấn đề", "ảnh chụp", "góp ý", "manage issues"],
    body: (
      <>
        <p>
          WikiHub còn mới nên bạn có thể gặp lỗi. Mở <strong>menu tài khoản</strong> (tên bạn, góc
          trên bên phải) và chọn <strong>Báo lỗi</strong>. Nhập tiêu đề, mô tả bạn đang làm gì và
          điều gì đã sai, kèm ảnh chụp màn hình nếu có: bấm <strong>Thêm ảnh</strong> hoặc dán ảnh
          trực tiếp bằng <strong>Ctrl+V</strong>. Tối đa năm ảnh PNG, JPEG, GIF hoặc WebP, mỗi ảnh
          5 MB. Dùng <strong>Nhãn</strong> để gắn <em>bug</em>, <em>question</em>,{" "}
          <em>enhancement</em>... giúp tìm lại dễ hơn.
        </p>

        <p className="mt-3 font-semibold text-foreground">Theo dõi báo cáo của bạn:</p>
        <ul className="list-disc pl-5 space-y-1 text-sm">
          <li>
            <strong>Issue của tôi</strong> (cũng nằm trong menu tài khoản) liệt kê mọi issue bạn đã
            báo, kèm trạng thái - <em>Mới</em>, <em>Đang xử lý</em> hoặc <em>Hoàn thành</em> - và
            người đã tiếp nhận.
          </li>
          <li>
            Bạn nhận thông báo khi có quản trị viên tiếp nhận hoặc được giao issue, và khi issue
            được đóng - kèm một <strong>email</strong> khi đóng. Nếu quản trị viên để lại ghi chú
            khi đóng, bạn đọc được ngay dưới issue và nó được trích trong email. Chỉ bạn và những
            người quản lý issue mới xem được issue của bạn.
          </li>
        </ul>

        <p className="mt-3 font-semibold text-foreground">Dành cho người quản lý issue:</p>
        <ul className="list-disc pl-5 space-y-1 text-sm">
          <li>
            Superuser, system administrator và người được cấp quyền <strong>Manage issues</strong>{" "}
            (Quản trị &gt; Nhóm, hoặc Global access của từng người dùng) thấy mục{" "}
            <strong>Quản trị &gt; Issue</strong> và được báo khi có issue mới.
          </li>
          <li>
            Mỗi khi có người báo issue, tất cả những ai quản lý issue đều được báo qua thông báo
            và email.
          </li>
          <li>
            Tick một hoặc nhiều issue trong danh sách (ô trên cùng tick cả trang) để đổi cùng lúc:{" "}
            <strong>Đánh dấu là</strong> mở, mở lại hoặc hoàn thành, và <strong>Giao cho</strong>{" "}
            giao cho ai đó - chỉ superuser mới giao issue cho người khác được. Issue nào bạn không
            được đổi sẽ bị bỏ qua và được đếm, không làm dừng phần còn lại.
          </li>
          <li>
            Chọn chế độ xem ở bên trái - <strong>Issue</strong>, <strong>Giao cho tôi</strong> hoặc{" "}
            <strong>Tôi tạo</strong> - chuyển giữa <strong>Đang mở</strong> và{" "}
            <strong>Đã đóng</strong>, và lọc theo người báo, người tiếp nhận, <strong>nhãn</strong> (chọn nhiều nhãn thì issue phải
            có đủ; hoặc chọn <em>Không có nhãn</em>) hoặc thứ tự. Ô tìm
            kiếm chỉ tìm trong tiêu đề và mô tả, và bôi xanh phần khớp.
          </li>
          <li>
            Mở một issue rồi chọn <strong>Tiếp nhận</strong> để gắn tên bạn vào. Issue sẽ chuyển
            sang đang xử lý. Dùng <strong>Thêm ghi chú</strong> cho ghi chú chỉ quản lý thấy. Khi bấm{" "}
            <strong>Hoàn thành</strong>, ô <strong>ghi chú khi đóng</strong> hiện ra cho nội dung
            người báo sẽ đọc; xác nhận để đóng issue.
          </li>
          <li>
            Chỉ người đã tiếp nhận issue, hoặc <strong>superuser</strong>, mới đánh dấu{" "}
            <strong>hoàn thành</strong>, mở lại hay đổi trạng thái. System administrator chưa tiếp
            nhận chỉ xem được, không đóng được.
          </li>
          <li>
            Để gửi issue cho người ngoài WikiHub, nhấn <strong>Xuất Word</strong> - trong cửa sổ
            issue, hoặc cạnh mỗi issue ở trang <em>Issue của tôi</em>. File <Code>.docx</Code> gồm
            tiêu đề, bảng thông tin (trạng thái, nhãn, người báo, người xử lý, ngày tháng, link
            trang), mô tả, toàn bộ ảnh chụp màn hình nhúng sẵn trong file, và các ghi chú đã chia
            sẻ với người báo. Ghi chú nội bộ không bao giờ được đưa vào. Nhãn trong tài liệu theo
            ngôn ngữ giao diện của bạn. Muốn gửi nhiều issue cùng lúc, tick chọn chúng trong danh
            sách rồi nhấn <strong>Xuất Word</strong> trên thanh chọn: bạn nhận một file gồm bảng
            tổng quan, sau đó mỗi issue một chương được đánh số.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: "language-switching",
    title: "Chuyển đổi ngôn ngữ giao diện",
    category: "Account",
    description:
      "Chuyển toàn bộ giao diện giữa tiếng Anh và tiếng Việt từ thanh trên cùng, áp dụng ngay lập tức.",
    keywords: [
      "language",
      "ngôn ngữ",
      "locale",
      "translation",
      "chuyển ngữ",
      "vietnamese",
      "tiếng việt",
      "english",
      "i18n",
    ],
    body: (
      <>
        <p>
          Nhấn huy hiệu <strong>EN</strong>/<strong>VI</strong> trên thanh trên
          cùng để mở menu ngôn ngữ, sau đó chọn <strong>English</strong> hoặc{" "}
          <strong>Tiếng Việt</strong>. Huy hiệu luôn hiển thị ngôn ngữ đang hoạt
          động.
        </p>

        <Screenshot
          src="/help/language-toggle.png"
          alt="Menu thả xuống ngôn ngữ đang mở trên thanh trên cùng, hiển thị English (đã chọn) và Tiếng Việt"
          caption="Thanh trên cùng - huy hiệu EN/VI mở menu ngôn ngữ."
        />

        <ul className="list-disc pl-5 space-y-1 text-sm">
          <li>
            Mọi nhãn, nút, thông báo, và thông điệp kiểm tra dữ liệu trên khắp
            WikiHub đều theo ngôn ngữ đã chọn - không có màn hình nào chuyển ngữ
            nửa vời.
          </li>
          <li>
            Thay đổi được áp dụng ngay lập tức, không cần tải lại trang, nên bất
            cứ gì bạn đang chỉnh sửa dở trong trình soạn thảo vẫn được giữ nguyên
            như cũ.
          </li>
          <li>
            Lựa chọn được ghi nhớ theo từng trình duyệt (không gắn với tài khoản
            của bạn), nên chuyển sang máy khác hoặc đăng nhập ở nơi khác sẽ bắt
            đầu lại bằng tiếng Anh cho đến khi bạn chọn tiếng Việt ở đó nữa.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: "keyboard-shortcut-settings",
    title: "Tuỳ chỉnh phím tắt bàn phím",
    category: "Account",
    description:
      "Gán lại phím tắt của WikiHub theo ý bạn, thêm tổ hợp phím thứ hai, và đặt lại về mặc định.",
    keywords: [
      "keyboard",
      "bàn phím",
      "shortcut",
      "phím tắt",
      "hotkey",
      "rebind",
      "remap",
      "gán lại",
      "customize",
      "customise",
      "tuỳ chỉnh",
      "keybinding",
      "ctrl",
      "cmd",
    ],
    body: (
      <>
        <p>
          Phím tắt của WikiHub là mặc định, không phải quy tắc cố định. Mở{" "}
          <strong>Tài khoản</strong> từ menu hồ sơ và chọn{" "}
          <strong>Keyboard shortcuts</strong> để thay đổi bất kỳ phím nào.
        </p>

        <p className="mt-3 font-semibold text-foreground">1. Gán lại một phím tắt:</p>
        <p className="text-sm">
          Danh sách chỉ để xem cho đến khi bạn bấm <strong>Edit shortcuts</strong>. Ở chế độ chỉnh
          sửa, bạn bấm vào một phím tắt để gán lại, <Code>✕</Code> để xoá, hoặc <Code>+</Code> để
          thêm một tổ hợp khác.
        </p>
        <ul className="list-disc pl-5 space-y-1 text-sm">
          <li>
            Nhấn huy hiệu phím cạnh hành động bạn muốn thay đổi - nó chuyển sang{" "}
            <em>Press keys…</em>
          </li>
          <li>
            Nhấn tổ hợp phím bạn muốn. Nó được ghi vào bản nháp của bạn; chưa có gì được lưu.
          </li>
          <li>
            Bấm <strong>Save changes</strong> để giữ các thay đổi (có thông báo xác nhận), hoặc{" "}
            <strong>Cancel</strong> để bỏ hết.
          </li>
          <li>
            Nhấn <Kbd>Esc</Kbd> khi đang ghi để thoát khỏi riêng phím đó mà không đổi gì.
          </li>
        </ul>

        <p className="mt-4 font-semibold text-foreground">
          2. Nhiều phím cho một hành động:
        </p>
        <p className="text-sm">
          Nhấn <Code>+</Code> để gán cho một hành động một tổ hợp thứ hai (hoặc
          thứ ba) - hữu ích khi bạn muốn cả thói quen cũ lẫn thói quen mới đều
          hoạt động. Global search mặc định đã như vậy, đáp ứng cả{" "}
          <Kbd>Ctrl</Kbd>+<Kbd>K</Kbd> lẫn <Kbd>Ctrl</Kbd>+<Kbd>F</Kbd>. Xoá một
          tổ hợp bằng nút <Code>✕</Code> cạnh nó. Bạn có thể xoá bất kỳ tổ hợp nào
          (kể cả phím cuối cùng) nếu không muốn dùng phím tắt cho tính năng đó,
          giúp giải phóng các tổ hợp như <Kbd>Ctrl</Kbd>+<Kbd>F</Kbd> cho tính năng
          tìm kiếm từ khóa trong trang của trình duyệt.
        </p>

        <p className="mt-4 font-semibold text-foreground">3. Quay về bình thường:</p>
        <p className="text-sm">
          Một mũi tên tròn xuất hiện cạnh bất kỳ hành động nào bạn đã thay đổi -
          nhấn vào đó để khôi phục riêng hành động đó. <strong>Reset all to
          defaults</strong> khôi phục mọi phím tắt cùng lúc; ở chế độ chỉnh sửa nó đặt lại bản nháp
          của bạn, và thay đổi chỉ có hiệu lực khi bạn bấm <strong>Save changes</strong>.
        </p>

        <p className="mt-4 font-semibold text-foreground">4. Phạm vi áp dụng của từng phím tắt:</p>
        <p className="text-sm">
          Mỗi hành động liệt kê ngữ cảnh mà nó hoạt động - bất kỳ đâu trong ứng
          dụng, khi đang chỉnh sửa một trang, hoặc khi một bản xem trước tệp đính
          kèm đang mở. Hai hành động trong <em>ngữ cảnh khác nhau</em> có thể an
          toàn dùng chung một tổ hợp, và hành động ở ngữ cảnh hẹp hơn sẽ thắng khi
          nó đang hoạt động. Đó chính xác là cách <Kbd>Ctrl</Kbd>+<Kbd>F</Kbd>{" "}
          hoạt động theo mặc định: bình thường nó mở tìm kiếm toàn cục, nhưng khi
          bạn đang mở bản xem trước một tệp văn bản, nó sẽ tìm bên trong tệp đó
          thay vào đó.
        </p>

        <p className="mt-4 font-semibold text-foreground">5. Những gì bạn có thể gán lại:</p>
        <p className="text-sm">
          Ngoài tìm kiếm và các phím điều hướng khác, bạn có thể đặt phím cho{" "}
          <strong>Toggle sidebar</strong> (bật/tắt thanh bên), <strong>Copy page link</strong>,{" "}
          <strong>Open help documentation</strong> và <strong>Edit page</strong> (bắt đầu sửa trang
          bạn đang đọc). Nhấn <Kbd>?</Kbd> bất cứ lúc nào để xem danh sách hiện tại trong{" "}
          <em>Quick Guide</em>.
        </p>

        <Callout variant="warning" title="CTRL+F VÀ TRÌNH DUYỆT">
          <p>
            <Kbd>Ctrl</Kbd>+<Kbd>F</Kbd> là phím trình duyệt dùng để tìm trong trang. Khi nó đang
            gán cho một hành động của WikiHub, thanh tìm của trình duyệt không mở được, và một
            thông báo ở trên cùng nói rõ điều đó. Ở chế độ chỉnh sửa, bấm <Code>✕</Code> trên tổ
            hợp đó để bỏ nó và lấy lại tìm kiếm gốc của trình duyệt.
          </p>
        </Callout>

        <Callout variant="note" title="CẢNH BÁO XUNG ĐỘT">
          <p>
            Nếu bạn gán cùng một tổ hợp cho hai hành động trong <em>cùng</em> một
            ngữ cảnh, một cảnh báo sẽ xuất hiện ở trên cùng và cả hai huy hiệu
            chuyển sang màu hổ phách. Hành động nào xử lý phím trước sẽ thắng, nên
            hành động còn lại có thể không kích hoạt. Không có gì ngăn bạn lưu nó
            lại - cảnh báo tồn tại để một phím tắt âm thầm ngừng hoạt động không
            bao giờ trở thành một bí ẩn.
          </p>
        </Callout>

        <Callout variant="tip" title="GỢI Ý PHÍM TẮT LUÔN CẬP NHẬT">
          <p>
            Gợi ý trên thanh tìm kiếm ở thanh trên cùng luôn theo đúng những gì
            bạn đã gán, nên nó luôn hiển thị tổ hợp thực sự đang hoạt động.
          </p>
        </Callout>

        <Callout variant="warning" title="NHỮNG GÌ KHÔNG THỂ GÁN LẠI">
          <p>
            Một số tổ hợp được trình duyệt giữ riêng - <Kbd>Ctrl</Kbd>+
            <Kbd>W</Kbd>, <Kbd>Ctrl</Kbd>+<Kbd>T</Kbd>, <Kbd>Ctrl</Kbd>+
            <Kbd>N</Kbd> và tương tự. Chúng không bao giờ đến được trang, nên
            WikiHub không thể bắt được chúng.
          </p>
          <p>
            Các phím định dạng văn bản bên trong trình soạn thảo (<Kbd>Ctrl</Kbd>
            +<Kbd>B</Kbd> cho in đậm và tương tự), <Kbd>/</Kbd> cho menu slash, và{" "}
            <Kbd>Esc</Kbd> để đóng overlay cũng cố định và không xuất hiện trong
            danh sách này.
          </p>
          <p>
            Phím tắt của bạn được lưu trong trình duyệt bạn đã đặt chúng, nên
            chúng không theo bạn sang máy khác hoặc tồn tại qua việc xoá dữ liệu
            trang.
          </p>
        </Callout>
      </>
    ),
  },

  // ---------------------------------------------------------------------------
  // ADMINISTRATION CATEGORY
  // ---------------------------------------------------------------------------
  {
    id: "theme-and-branding",
    title: "Tuỳ chỉnh giao diện & Thương hiệu",
    category: "Administration",
    description:
      "Tuỳ chỉnh màu thương hiệu, biểu tượng logo dựng sẵn & tuỳ chỉnh, chế độ tối, và favicon động trên tab.",
    keywords: [
      "theme",
      "giao diện",
      "color",
      "màu",
      "hex",
      "palette",
      "icon",
      "logo",
      "favicon",
      "preview",
      "xem trước",
      "branding",
      "thương hiệu",
      "ssr",
    ],
    body: (
      <>
        <p>
          Quản trị viên có thể tuỳ chỉnh hoàn toàn nhận diện trực quan của
          WikiHub trong <strong>Administration &gt; Settings &gt; Theme &amp;
          Branding</strong>.
        </p>
        <p className="mt-2 text-sm">
          Danh sách <strong>Page Typography &amp; Font Family</strong> xếp các phông gần giống nhau
          vào cùng nhóm. Lọc theo loại - <em>Tất cả</em>, <em>Sans-Serif</em>,{" "}
          <em>Geometric Sans</em> hoặc <em>Serif</em> - và bấm <strong>Hiện thêm</strong> để xem
          toàn bộ phông trong nhóm (<strong>Thu gọn</strong> đưa về ba dòng).
        </p>

        <Screenshot
          src="/help/theme-branding.png"
          alt="Trang cài đặt Theme & Branding: các mẫu màu thương hiệu, ô nhập hex tuỳ chỉnh, và lưới các biểu tượng logo dựng sẵn"
          caption="Theme & Branding - mẫu màu dựng sẵn, hex tuỳ chỉnh, và mẫu biểu tượng logo."
        />

        <Callout variant="important" title="CHẾ ĐỘ NHÁP & MODAL XEM TRƯỚC">
          Các thay đổi giao diện ở chế độ nháp cho đến khi bạn nhấn rõ ràng{" "}
          <strong>Save settings</strong>! Nhấn <strong>Preview Theme</strong> để
          mở một modal sandbox tương tác, nơi bạn có thể thử màu sắc, tìm kiếm,
          các tab điều hướng, nút bấm, và chế độ Sáng/Tối.
        </Callout>

        <div className="border-border bg-surface mt-4 overflow-hidden rounded-lg border shadow-xs">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-border bg-surface-sunken border-b font-semibold">
                <th className="p-2.5 w-44">Cài đặt</th>
                <th className="p-2.5">Mô tả & Tuỳ chọn</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              <tr className="hover:bg-surface-hover">
                <td className="p-2.5 font-semibold">Mẫu màu thương hiệu</td>
                <td className="p-2.5">
                  Chọn từ 8 bảng màu được tuyển chọn: <Code>Blue</Code>,{" "}
                  <Code>Emerald</Code>, <Code>Indigo</Code>, <Code>Violet</Code>,{" "}
                  <Code>Rose</Code>, <Code>Amber</Code>, <Code>Teal</Code>,{" "}
                  <Code>Slate</Code>.
                </td>
              </tr>
              <tr className="hover:bg-surface-hover">
                <td className="p-2.5 font-semibold">Bộ chọn Hex tuỳ chỉnh</td>
                <td className="p-2.5">
                  Nhập bất kỳ mã màu hex chính tuỳ chỉnh nào (vd: <Code>#216fc0</Code>
                  ). Tự động tạo một bảng màu HSL đầy đủ 10 sắc độ.
                </td>
              </tr>
              <tr className="hover:bg-surface-hover">
                <td className="p-2.5 font-semibold">Mẫu biểu tượng Logo</td>
                <td className="p-2.5">
                  Chọn từ 9 biểu tượng vector dựng sẵn: <Code>Hub</Code>,{" "}
                  <Code>Book</Code>, <Code>Layers</Code>, <Code>Compass</Code>,{" "}
                  <Code>Sparkles</Code>, <Code>Feather</Code>,{" "}
                  <Code>Graduation</Code>, <Code>CPU</Code>, <Code>Shield</Code>.
                </td>
              </tr>
              <tr className="hover:bg-surface-hover">
                <td className="p-2.5 font-semibold">Tải logo tuỳ chỉnh</td>
                <td className="p-2.5">
                  Tải lên ảnh PNG hoặc SVG tuỳ chỉnh của tổ chức bạn (dưới 2MB). Tự
                  động điều chỉnh tỷ lệ và hiển thị trên header và favicon.
                </td>
              </tr>
              <tr className="hover:bg-surface-hover">
                <td className="p-2.5 font-semibold">Favicon động trên tab</td>
                <td className="p-2.5">
                  HTML5 Canvas chuyển các SVG dựng sẵn hoặc logo đã tải lên thành
                  PNG data URL kích thước 64x64, cập nhật ngay dải tab trình duyệt.
                </td>
              </tr>
              <tr className="hover:bg-surface-hover">
                <td className="p-2.5 font-semibold">SSR không nhấp nháy</td>
                <td className="p-2.5">
                  Các biến CSS theme được tải trước trong <Code>&lt;head&gt;</Code>{" "}
                  ngay từ khung hình đầu tiên, ngăn hiện tượng nhấp nháy trắng/xanh
                  khi tải lại trang.
                </td>
              </tr>
              <tr className="hover:bg-surface-hover">
                <td className="p-2.5 font-semibold">Bộ chọn font chữ</td>
                <td className="p-2.5">
                  Nhấn vào một font trong danh sách sẽ mở modal{" "}
                  <strong>Font Specimen</strong> - một bộ kiểm tra kiểu chữ tương
                  tác với ô nhập mẫu tự do, bốn câu mẫu dựng sẵn, năm mức kích cỡ
                  dựng sẵn (14–36px), một bản mô phỏng cấu trúc tài liệu đầy đủ, và
                  một ma trận ký tự/glyph - trước khi bạn xác nhận bằng{" "}
                  <strong>Apply This Font</strong>.
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <Callout variant="tip" title="XEM TRƯỚC SÁNG/TỐI MÀ KHÔNG CẦN LƯU">
          Sandbox <strong>Preview Theme</strong> có công tắc{" "}
          <strong>Light Preview</strong> / <strong>Dark Preview</strong> riêng, để
          bạn có thể kiểm tra một màu thương hiệu trên một tài liệu mẫu ở cả hai
          chế độ trước khi một người dùng thật nào thấy nó.
        </Callout>
      </>
    ),
  },
  {
    id: "admin-statistics",
    title: "Thống kê",
    category: "Administration",
    description:
      "Xem WikiHub được dùng thế nào: người dùng, chỉnh sửa, lượt xem page, token AI, và các page, space được xem, gắn sao, lưu nhiều nhất.",
    keywords: [
      "statistics",
      "thống kê",
      "stats",
      "analytics",
      "dashboard",
      "biểu đồ",
      "chart",
      "views",
      "lượt xem",
      "tokens",
      "ai usage",
      "xem nhiều nhất",
      "sao",
      "lưu",
      "người dùng hoạt động",
      "người hoạt động mỗi ngày",
      "thời gian hoạt động",
      "thời gian sử dụng",
    ],
    body: (
      <>
        <p>
          Quản trị viên mở <strong>Administration &gt; Thống kê</strong> để xem workspace
          đang được sử dụng thế nào. Chọn <strong>7, 30 hoặc 90 ngày</strong> ở góc trên
          bên phải; mọi số liệu và biểu đồ trên trang đều theo khoảng này.
        </p>

        <p className="mt-3 font-semibold text-foreground">Tổng quan</p>
        <ul className="mt-1 list-disc space-y-1 pl-5">
          <li>
            Thẻ số liệu chính: người dùng, người hoạt động trong khoảng, người dùng mới,
            page, space, lượt chỉnh sửa và lượt xem page, mỗi thẻ có thêm một số suy ra
            bên dưới (người dùng mới trong khoảng, tỷ lệ người hoạt động, trung bình mỗi
            ngày, số page mỗi space).
          </li>
          <li>
            <strong>Thời gian hoạt động TB</strong>: một người hoạt động dùng WikiHub bao
            lâu trong một ngày, kèm số người hoạt động trung bình mỗi ngày bên dưới.
          </li>
          <li>
            Hai biểu đồ hoạt động: <strong>Người hoạt động mỗi ngày</strong> và{" "}
            <strong>Thời gian hoạt động mỗi người mỗi ngày</strong>. Số lớn ở đầu là
            trung bình trong khoảng, không phải tổng. Thời gian chỉ được tính khi WikiHub
            đang mở ở tab hiển thị và người đó đang đọc (cuộn trang), gõ phím hoặc bấm
            chuột: tab để mở ở nền, hoặc một phút không thao tác, không được tính. Thời
            gian quản trị viên đăng nhập dưới danh nghĩa người khác cũng không được tính.
            Cả hai được ghi nhận từ ngày tính năng này được cài đặt; dòng ghi chú dưới
            biểu đồ cho biết ngày đó.
          </li>
          <li>
            Biểu đồ theo ngày cho lượt xem page, chỉnh sửa và người dùng mới, kèm tổng,
            mức thay đổi từ nửa đầu sang nửa sau của khoảng, trung bình mỗi ngày và ngày
            cao nhất. Rê chuột vào biểu đồ, hoặc focus rồi dùng phím <Kbd>←</Kbd> và{" "}
            <Kbd>→</Kbd>, để đọc từng ngày.
          </li>
          <li>Hoạt động gần đây: các dòng mới nhất của audit log.</li>
        </ul>

        <p className="mt-3 font-semibold text-foreground">Sử dụng AI</p>
        <p>
          Số token trợ lý AI đã dùng, theo số liệu gateway AI trả về: tổng, token đầu
          vào, token đầu ra, số yêu cầu, biểu đồ theo ngày, và phân tích{" "}
          <strong>theo người dùng</strong> và <strong>theo tính năng</strong> (tóm tắt
          page, tạo page, trợ lý viết, label và page liên quan, giải thích hoặc dịch đoạn
          chọn).
        </p>

        <p className="mt-3 font-semibold text-foreground">Page và Space</p>
        <p>
          Bảng xếp hạng các mục được <strong>xem</strong>, <strong>gắn sao</strong> và
          (với page) <strong>lưu</strong> nhiều nhất. Dùng <strong>Xếp theo</strong> để
          chuyển. Lượt xem theo khoảng thời gian đã chọn; sao và lượt lưu là tổng từ
          trước đến nay. Page được tính là gắn sao khi có người thích, và là đã lưu khi
          có người ghim.
        </p>

        <Callout>
          Lượt xem page và token AI được tính từ ngày bật tính năng này; hoạt động trước
          đó chưa từng được ghi lại nên lúc đầu có thể thấy số 0. Số token còn phụ thuộc
          việc gateway AI có trả về số liệu sử dụng. Chỉ quản trị viên hệ thống mới mở
          được trang này.
        </Callout>
      </>
    ),
  },
  {
    id: "admin-server-monitor",
    title: "Giám sát máy chủ",
    category: "Administration",
    description:
      "Xem máy chủ và các container Docker của WikiHub, kèm log.",
    keywords: ["máy chủ", "giám sát", "docker", "cpu", "bộ nhớ", "log", "container", "uptime"],
    body: (
      <>
        <p>
          System administrator mở <strong>Administration &gt; Máy chủ</strong> để xem máy đang
          chạy WikiHub và các container Docker của chính WikiHub. Dịch vụ khác trên cùng máy
          không bao giờ được liệt kê và không mở được log của chúng - máy chủ từ chối yêu cầu
          chứ không chỉ ẩn trên trang. Trang tự làm mới mỗi năm giây khi đang mở (và không làm
          mới khi tab bị ẩn).
        </p>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>
            <strong>Các thẻ máy chủ</strong>: tải CPU so với số nhân (kèm trung bình 5 và 15
            phút), bộ nhớ (kèm swap và phần còn trống), ổ đĩa chứa WikiHub cùng dung lượng còn
            trống, và thời gian máy chủ đã chạy cùng số container đang chạy. Mỗi thanh ghi phần
            trăm ở đầu bên phải; các thanh đo mức dùng chuyển sang vàng ở 70% và đỏ ở 90%.
          </li>
          <li>
            <strong>Mức dùng theo container</strong>: hai biểu đồ tròn, một cho RAM và một cho CPU,
            cho thấy mỗi container chiếm bao nhiêu so với toàn bộ máy chủ. Các phần còn gồm{" "}
            <Code>Hệ thống và khác</Code> (phần máy chủ dùng ngoài các container của WikiHub) và{" "}
            <Code>Còn trống</Code>, nên mỗi phần đều được đọc so với cả máy. Sáu container lớn nhất
            mỗi cái một màu, phần còn lại gộp thành một phần xám; container giữ nguyên màu khi
            container khác vượt lên. Rê chuột hoặc chọn một dòng trong danh sách để xem phần của nó
            ở giữa vòng tròn. CPU tính bằng nhân so với tổng số nhân của máy. Khi các container chỉ
            chiếm một phần nhỏ của máy, chuyển biểu đồ sang <strong>Chỉ các container</strong> để so
            sánh chúng với nhau.
          </li>
          <li>
            <strong>Container</strong>: tên, id ngắn và image, trạng thái (<Code>Khoẻ</Code>,{" "}
            <Code>Không khoẻ</Code>, <Code>Đang chạy</Code> hoặc trạng thái khi dừng, cùng số lần
            Docker khởi động lại), thời gian chạy, CPU và bộ nhớ. CPU tính theo một nhân nên 100%
            là đầy một nhân; container bận trên máy 12 nhân có thể hiện hơn thế. Bấm tiêu đề cột để
            sắp xếp (cột số bắt đầu từ giá trị lớn nhất; bấm lần nữa để đảo chiều).
          </li>
          <li>
            Nút <strong>Log</strong> mở 100 đến 1.000 dòng gần nhất của container. Có thể lọc dòng,
            màu cho biết lỗi và cảnh báo, <Code>Theo dõi</Code> làm mới sau vài giây, nút sao chép
            chép các dòng đang hiện. Mật khẩu, key, token và thông tin xác thực trong URL được ẩn
            trước khi rời máy chủ - chỉ ở mức cố gắng, nên vẫn cần cẩn thận với log.
          </li>
        </ul>
        <Callout>
          Trang này chỉ để xem: không thể dừng, khởi động hay thay đổi gì. Dữ liệu do dịch vụ nhỏ{" "}
          <Code>ollama-controller</Code> cung cấp - thành phần duy nhất của WikiHub có quyền truy cập
          Docker - nên dịch vụ này phải đang chạy (<Code>./scripts/run.sh --dev</Code>). Container
          cứ khởi động lại liên tục, hoặc dùng CPU hay bộ nhớ nhiều bất thường, là thứ đầu tiên cần
          tìm khi WikiHub chậm.
        </Callout>
      </>
    ),
  },
  {
    id: "settings-and-storage",
    title: "Cài đặt hệ thống & Trình duyệt Object Storage",
    category: "Administration",
    description:
      "Cấu hình tham số toàn site, giới hạn tải lên, ma trận vai trò, và object storage S3.",
    keywords: [
      "settings",
      "cài đặt",
      "storage",
      "lưu trữ",
      "objects",
      "attachment",
      "limits",
      "giới hạn",
      "matrix",
      "download",
      "s3",
      "office",
      "preview",
      "word",
      "excel",
      "powerpoint",
      "pdf",
      "docx",
      "xlsx",
      "pptx",
      "onlyoffice",
      "video",
      "audio",
      "syntax highlighting",
      "code preview",
      "quota",
      "quotas",
      "hạn mức",
      "browse files",
    ],
    body: (
      <>
        <p>
          Quản trị viên cấu hình hành vi toàn workspace trong{" "}
          <strong>Administration &gt; Settings</strong>, và mọi thứ về bucket S3
          - duyệt nó và đặt giới hạn cho nó - trong{" "}
          <strong>Administration &gt; Storage</strong>.
        </p>

        <p className="mt-3 font-semibold text-foreground">1. Cài đặt hệ thống toàn cục:</p>
        <Screenshot
          src="/help/admin-settings-general.png"
          alt="Cài đặt General & Sessions: Workspace identity (tên workspace và cách hiển thị trên top bar) và các mức Session lifetime, mỗi mục đánh dấu kế thừa từ môi trường cho đến khi được ghi đè"
          caption="General & Sessions - tên workspace và thời hạn phiên, kế thừa cho đến khi bị ghi đè."
        />
        <ul className="list-disc pl-5 space-y-1.5 text-sm">
          <li>
            <strong>Site Name</strong>: Tiêu đề site tuỳ chỉnh hiển thị trên tab
            trình duyệt và thanh trên cùng.
          </li>
          <li>
            <strong>Session Lifetime (Hours)</strong>: Cấu hình thời gian hết hạn
            phiên JWT (vd: 24h, 72h, 168h).
          </li>
          <li>
            <strong>Sidebar Access Matrix</strong>: Chọn mục điều hướng nào hiển
            thị theo từng vai trò người dùng (<Code>member</Code>,{" "}
            <Code>admin</Code>).
          </li>
          <li>
            <strong>Đồng soạn thảo thời gian thực</strong>: Bật/tắt chế độ nhiều
            người cùng sửa trang Wiki theo thời gian thực, bản nháp chung và ghi nhận
            đồng tác giả toàn hệ thống (khi tắt sẽ chuyển về chế độ một người sửa).
          </li>
        </ul>

        <p className="mt-4 font-semibold text-foreground">2. Storage: Duyệt tệp & Hạn mức:</p>
        <p className="text-sm">
          <strong>Administration &gt; Storage</strong> chia thành hai phần, chọn
          từ danh sách bên trái của riêng nó:
        </p>
        <ul className="list-disc pl-5 space-y-1 text-sm mt-1">
          <li>
            <strong>Browse files</strong>: một trình duyệt cây bucket S3 gọn gàng.
            Lọc đối tượng theo truy vấn tìm kiếm, loại tệp, space, hoặc ID trang;
            tạo URL tải xuống ký sẵn (pre-signed) an toàn; xem trước ảnh, video và
            tệp âm thanh, tệp code/văn bản (tô màu theo phần mở rộng của tệp), và
            tài liệu Word, Excel, PowerPoint và PDF (mở ở chế độ chỉ đọc qua cùng
            trình xem tài liệu mà các trang dùng để chỉnh sửa tệp đính kèm - xem
            nó, tải nó về, không có gì được lưu lại từ đây, và mỗi bản xem trước
            cuộn ở một chỗ thay vì cả trong hộp thoại lẫn nội dung bên dưới nó); và
            xoá các đối tượng mồ côi, việc này cũng tự động xoá bản ghi tệp đính
            kèm và hash lưu trữ tương ứng trong cơ sở dữ liệu.
          </li>
          <li>
            <strong>Quotas</strong>: <strong>Max single attachment size</strong>,{" "}
            <strong>Max backup import size</strong>, và{" "}
            <strong>Allowed attachment extensions</strong> (một danh sách cho
            phép, vd: <Code>png, pdf, zip, docx, *</Code>) - mỗi mục hiển thị{" "}
            <Code>(inherited from environment)</Code> cho đến khi bạn thực sự ghi
            đè nó ở đây.
          </li>
        </ul>
      </>
    ),
  },

  {
    id: "admin-audit-logs",
    title: "Nhật ký kiểm toán",
    category: "Administration",
    description:
      "Dấu vết chỉ-thêm của các thao tác đặc quyền: ai làm gì, với đối tượng nào, và thay đổi những gì.",
    keywords: [
      "audit",
      "nhật ký kiểm toán",
      "audit log",
      "dấu vết bảo mật",
      "lịch sử",
      "impersonation",
      "xuất",
      "csv",
      "json",
      "thao tác quản trị",
    ],
    body: (
      <>
        <p>
          <strong>Quản trị → Audit logs</strong> là bản ghi các thao tác đặc quyền trên người dùng,
          space, nhóm, cài đặt, bản sao lưu và hộp thư. Nó chỉ dài thêm: không sửa hay xoá được mục
          nào từ màn hình này.
        </p>
        <ul className="list-disc pl-5 space-y-2 text-sm">
          <li>
            <strong>Phần tổng quan</strong> đếm tổng số sự kiện và các sự kiện về người dùng, space,
            nhóm và impersonation.
          </li>
          <li>
            <strong>Bảng</strong> liệt kê <strong>Time</strong>, <strong>Actor</strong>,{" "}
            <strong>Action</strong>, <strong>Target</strong> và <strong>Details</strong>. Thao tác
            được viết bằng lời dễ hiểu, như <em>User role changed</em>, <em>Space deleted</em>,{" "}
            <em>Backup exported</em> hay <em>System announcement updated</em>.
          </li>
          <li>
            <strong>Tìm và lọc</strong> theo chữ của người thực hiện hoặc đối tượng,{" "}
            <strong>Actor</strong>, <strong>Target type</strong>, <strong>Action</strong> và ngày{" "}
            <strong>From</strong>, <strong>To</strong>. <strong>Clear filters</strong> để bắt đầu lại.
          </li>
          <li>
            <strong>Inspect</strong> mở một mục: thời điểm ghi, người thực hiện, đối tượng và ID của
            nó, địa chỉ IP, và bảng Before / After của mọi trường thay đổi, cùng JSON gốc cách một
            cú bấm.
          </li>
          <li>
            <strong>Export CSV</strong> hoặc <strong>Export JSON</strong> tải về đúng những gì bộ lọc
            hiện tại đang hiển thị, để đưa kiểm toán viên.
          </li>
        </ul>
        <Callout variant="important" title="KHI XEM DƯỚI TƯ CÁCH NGƯỜI KHÁC">
          Khi quản trị viên thao tác lúc đang xem WikiHub như một người dùng khác, mục ghi{" "}
          <em>via {"{admin}"}</em>: dấu vết nêu tên quản trị viên chứ không chỉ người mà họ đang xem
          thay. Xem <em>Chuyển tài khoản</em>.
        </Callout>
      </>
    ),
  },

  {
    id: "system-announcements",
    title: "Thông báo hệ thống",
    category: "Administration",
    description:
      "Hiện một biểu ngữ cho mọi người: lịch bảo trì, sự cố, tin vui, có thể hẹn giờ.",
    keywords: [
      "thông báo hệ thống",
      "announcement",
      "banner",
      "biểu ngữ",
      "bảo trì",
      "maintenance",
      "thông báo chung",
      "hẹn giờ",
      "đóng",
    ],
    body: (
      <>
        <p>
          Thông báo hệ thống là một biểu ngữ hiện cho mọi người dùng đã đăng nhập, hữu ích khi có bảo
          trì theo kế hoạch hay một sự cố. Thiết lập tại{" "}
          <strong>Quản trị → Cài đặt → System Announcement</strong>.
        </p>
        <ul className="list-disc pl-5 space-y-2 text-sm">
          <li>
            <strong>Mức độ</strong> quyết định màu và độ khẩn: <strong>Information</strong> (thông
            tin), <strong>Warning</strong> (cảnh báo), <strong>Critical / Urgent</strong> (khẩn cấp)
            hoặc <strong>Completed / Resolved</strong> (đã xong).
          </li>
          <li>
            <strong>Tiêu đề và nội dung</strong>: một tiêu đề ngắn và nội dung có định dạng, có xem
            trước biểu ngữ ngay lúc soạn.
          </li>
          <li>
            <strong>Lịch</strong>: bắt đầu khi nào, và kết thúc khi nào: sau 1 giờ, 4 giờ, 1 ngày, 3
            ngày, 7 ngày, hoặc không giới hạn.
          </li>
          <li>
            <strong>Có thể đóng</strong>: cho phép mỗi người tự đóng biểu ngữ cho mình. Nó không hiện
            lại với họ cho đến khi bạn đăng một thông báo khác.
          </li>
        </ul>
        <Callout variant="note" title="TẮT THÔNG BÁO">
          Tắt thông báo để gỡ biểu ngữ cho mọi người cùng lúc. Mỗi thay đổi được ghi vào{" "}
          <em>Nhật ký kiểm toán</em> dưới tên <em>System announcement updated</em>.
        </Callout>
      </>
    ),
  },
  {
    id: "login-page-panel",
    title: "Tuỳ chỉnh trang đăng nhập",
    category: "Administration",
    description:
      "Đổi chữ, ba ô tính năng, dòng chân trang và ảnh minh hoạ ở bên trái trang đăng nhập, riêng cho tiếng Anh và tiếng Việt.",
    keywords: [
      "trang đăng nhập",
      "login",
      "panel bên trái",
      "tiêu đề",
      "ảnh minh hoạ",
      "hình ảnh",
      "thương hiệu",
      "tuỳ chỉnh",
    ],
    body: (
      <>
        <p>
          Phần bên trái của trang đăng nhập có thể hiển thị nội dung của riêng bạn thay cho nội
          dung mặc định. Vào <strong>Quản trị → Cài đặt → Trang đăng nhập</strong>.
        </p>
        <ul className="list-disc pl-5 space-y-2 text-sm">
          <li>
            <strong>Ngôn ngữ</strong>: chuyển giữa <strong>English</strong> và{" "}
            <strong>Tiếng Việt</strong> và chỉnh riêng từng ngôn ngữ. Ô để trống sẽ dùng chữ mặc
            định của ngôn ngữ đó, nên không ai thấy chữ của ngôn ngữ khác.
          </li>
          <li>
            <strong>Chữ</strong>: dòng nhỏ phía trên tiêu đề, tiêu đề, mô tả và dòng chân trang.
            Bộ đếm cho biết còn bao nhiêu ký tự.
          </li>
          <li>
            <strong>Ba ô tính năng</strong>: ba ô bên dưới ảnh, mỗi ô có tiêu đề và mô tả, và có
            thể tắt từng ô. Phải giữ bật ít nhất một ô.
          </li>
          <li>
            <strong>Ảnh minh hoạ</strong>: tải ảnh của bạn lên (JPEG, PNG hoặc WebP, tối đa 5 MB;
            ảnh ngang khoảng 16:9 hiển thị đẹp nhất), quay về ảnh mặc định, hoặc tắt ảnh. Ảnh áp
            dụng ngay; phần chữ cần bấm <strong>Lưu</strong>.
          </li>
          <li>
            <strong>Xem trước trực tiếp</strong> ở bên phải hiển thị panel khi bạn gõ, theo ngôn
            ngữ đang chỉnh.
          </li>
        </ul>
        <Callout variant="note" title="LÀM LẠI TỪ ĐẦU">
          <strong>Đặt lại ngôn ngữ này</strong> đưa toàn bộ chữ của ngôn ngữ đang chỉnh về mặc định
          (sau khi bạn xác nhận và lưu). Màu của panel luôn theo màu chủ đề trong{" "}
          <em>Giao diện &amp; Thương hiệu</em>.
        </Callout>
      </>
    ),
  },
  {
    id: "permissions-overview",
    title: "Tra cứu Quyền & Vai trò",
    category: "Administration",
    description:
      "Toàn bộ mô hình quyền ở một chỗ: vai trò tài khoản, bốn quyền toàn cục, bảy quyền theo từng space, và cách chúng kết hợp.",
    keywords: [
      "permissions",
      "quyền",
      "roles",
      "vai trò",
      "administrator",
      "member",
      "global access",
      "global permission",
      "space permission",
      "owner",
      "open",
      "restricted",
      "system administrator",
      "effective permissions",
      "quyền hiệu lực",
      "access control",
    ],
    body: (
      <>
        <p>
          Ba lớp độc lập quyết định những gì một người có thể làm:{" "}
          <strong>Vai trò tài khoản</strong> (Member hoặc Administrator),{" "}
          <strong>Quyền toàn cục</strong> (khả năng toàn workspace như tạo space
          hoặc quản lý người dùng), và <strong>Quyền theo Space</strong> (những gì
          ai đó có thể làm bên trong một space cụ thể). Các mục bên dưới nói rõ
          từng lớp; <em>Quản lý người dùng & Nhóm</em> và{" "}
          <em>Quyền truy cập Space & Quyền hiệu lực</em> (xa hơn phía dưới) mô tả
          các màn hình thực sự thiết lập chúng.
        </p>

        <Screenshot
          src="/help/permissions-global-access.png"
          alt="Tab Global access của Edit user: tóm tắt Currently granted, sau đó System administrator cùng Create spaces, Manage users, Manage groups và Manage issues bên dưới, mỗi dòng có huy hiệu Active/Disabled và menu thả xuống Inherit from groups"
          caption="Global access override của một tài khoản - mỗi quyền Active hoặc Disabled, theo từng tài khoản."
        />

        <p className="mt-4 font-semibold text-foreground">1. Vai trò tài khoản:</p>
        <div className="border-border bg-surface mt-2 overflow-hidden rounded-lg border shadow-xs">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-border bg-surface-sunken border-b font-semibold">
                <th className="p-2.5 w-40">Vai trò</th>
                <th className="p-2.5">Ý nghĩa</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              <tr className="hover:bg-surface-hover">
                <td className="p-2.5"><Code>Member</Code></td>
                <td className="p-2.5">
                  Vai trò mặc định. Những gì một Member thực sự có thể làm ngoài
                  việc xem/sửa các space họ có quyền truy cập hoàn toàn đến từ các
                  quyền Global và Space bên dưới - một Member có thể giữ bất kỳ
                  quyền nào trong bốn quyền toàn cục, hoặc là Space Owner/Admin,
                  giống như bất kỳ ai khác.
                </td>
              </tr>
              <tr className="hover:bg-surface-hover">
                <td className="p-2.5"><Code>Administrator</Code></td>
                <td className="p-2.5">
                  Vô điều kiện giữ cả bốn quyền toàn cục - <Code>Create
                  spaces</Code>, <Code>Manage users</Code>, <Code>Manage
                  groups</Code>, <Code>System administrator</Code> - bất kể tư
                  cách thành viên nhóm hay bất kỳ override nào. Một Administrator
                  thông thường không thể Edit, Delete, Demote, hoặc đặt lại mật
                  khẩu của một tài khoản Administrator khác, hay thay đổi Role
                  hoặc Global access override của chính mình - xem{" "}
                  <em>bảo vệ giữa các admin ngang cấp</em> bên dưới.
                </td>
              </tr>
              <tr className="hover:bg-surface-hover">
                <td className="p-2.5">Admin khởi tạo được bảo vệ</td>
                <td className="p-2.5">
                  Tài khoản mà WikiHub được thiết lập ban đầu (hoặc một tài khoản
                  được đánh dấu bảo vệ rõ ràng). Nó luôn là Administrator, không
                  bao giờ bị chỉnh sửa, vô hiệu hoá, hay xoá bởi bất kỳ ai khác, và
                  là tài khoản <strong>duy nhất</strong> có thể Edit, Delete,
                  Demote, hoặc đặt lại mật khẩu của một Administrator khác.
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <p className="mt-4 font-semibold text-foreground">
          2. Bốn quyền Global:
        </p>
        <div className="border-border bg-surface mt-2 overflow-hidden rounded-lg border shadow-xs">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-border bg-surface-sunken border-b font-semibold">
                <th className="p-2.5 w-44">Quyền</th>
                <th className="p-2.5">Mở khoá điều gì</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              <tr className="hover:bg-surface-hover">
                <td className="p-2.5"><Code>Create spaces</Code></td>
                <td className="p-2.5">
                  Cho phép tạo space tài liệu mới từ danh bạ{" "}
                  <strong>Spaces</strong> thông thường. Nó <strong>không</strong>{" "}
                  mở <strong>Administration &gt; Spaces</strong>, vốn vẫn chỉ dành
                  cho <Code>System administrator</Code>.
                </td>
              </tr>
              <tr className="hover:bg-surface-hover">
                <td className="p-2.5"><Code>Manage users</Code></td>
                <td className="p-2.5">
                  Mở khoá <strong>Administration &gt; Users</strong>: tạo, sửa,
                  đặt lại mật khẩu, và vô hiệu hoá tài khoản <Code>Member</Code>,
                  và quản lý tư cách thành viên nhóm của họ. Nó không bao giờ
                  thăng cấp/hạ cấp ai, đụng đến một tài khoản Administrator hiện
                  có, hoặc mở tab <strong>Global access</strong> - những việc đó
                  luôn cần thực sự là một <Code>System administrator</Code>.
                </td>
              </tr>
              <tr className="hover:bg-surface-hover">
                <td className="p-2.5"><Code>Manage groups</Code></td>
                <td className="p-2.5">
                  Mở khoá <strong>Administration &gt; Groups</strong>: tạo, cập
                  nhật, gán thành viên vào, và quản lý các nhóm người dùng.
                </td>
              </tr>
              <tr className="hover:bg-surface-hover">
                <td className="p-2.5"><Code>System administrator</Code></td>
                <td className="p-2.5">
                  Toàn quyền quản trị - mọi phần Administration khác (Users,
                  Groups, Spaces, Settings, Backup, Storage), cộng với mọi quyền{" "}
                  <Code>Admin</Code> theo từng space trên mọi space bất kể cài đặt
                  Owner/Access riêng của space đó. Tương đương vai trò{" "}
                  <Code>Administrator</Code> cho mọi mục đích quan trọng.
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <Callout variant="note" title="CÁCH MỘT QUYỀN GLOBAL ĐƯỢC PHÂN GIẢI">
          Mỗi trong bốn quyền được kiểm tra theo thứ tự: Role đã là{" "}
          <Code>Administrator</Code> chưa? Nếu có, được cấp ngay lập tức. Nếu
          không, một override <strong>Global access</strong> theo từng user có ép
          nó <Code>enabled</Code> hoặc <Code>disabled</Code> không? Một override
          luôn thắng. Nếu không, có nhóm nào người đó thuộc về cấp quyền này
          không? Nếu không có điều nào ở trên, nó không được cấp. Xem{" "}
          <em>Quản lý người dùng & Nhóm</em> bên dưới để biết mỗi cái này thực sự
          được đặt ở đâu.
        </Callout>

        <p className="mt-4 font-semibold text-foreground">
          3. Bảy quyền theo từng Space:
        </p>
        <div className="border-border bg-surface mt-2 overflow-hidden rounded-lg border shadow-xs">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-border bg-surface-sunken border-b font-semibold">
                <th className="p-2.5 w-32">Quyền</th>
                <th className="p-2.5">Cấp quyền gì</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              <tr className="hover:bg-surface-hover">
                <td className="p-2.5"><Code>View</Code></td>
                <td className="p-2.5">Xem space này và mở các trang của nó. Xuất
                  trang tự động theo <Code>View</Code> - không phải một quyền cấp
                  riêng.</td>
              </tr>
              <tr className="hover:bg-surface-hover">
                <td className="p-2.5"><Code>Add/Edit</Code></td>
                <td className="p-2.5">Tạo trang mới và sửa bất kỳ trang hiện có
                  nào trong space này.</td>
              </tr>
              <tr className="hover:bg-surface-hover">
                <td className="p-2.5"><Code>Delete</Code></td>
                <td className="p-2.5">Xoá bất kỳ trang nào trong space này, kể cả
                  trang do người khác tạo.</td>
              </tr>
              <tr className="hover:bg-surface-hover">
                <td className="p-2.5"><Code>Delete own</Code></td>
                <td className="p-2.5">Chỉ xoá các trang do chính người hoặc nhóm
                  này tạo.</td>
              </tr>
              <tr className="hover:bg-surface-hover">
                <td className="p-2.5"><Code>Restrictions</Code></td>
                <td className="p-2.5">Giới hạn từng trang riêng lẻ cho những
                  người hoặc nhóm cụ thể.</td>
              </tr>
              <tr className="hover:bg-surface-hover">
                <td className="p-2.5"><Code>Move</Code></td>
                <td className="p-2.5">Di chuyển hoặc sắp xếp lại trang trong cây
                  phân cấp của space này.</td>
              </tr>
              <tr className="hover:bg-surface-hover">
                <td className="p-2.5"><Code>Admin</Code></td>
                <td className="p-2.5">Toàn quyền kiểm soát cài đặt và quyền của
                  space này - bao hàm mọi quyền khác trong bảng này.</td>
              </tr>
            </tbody>
          </table>
        </div>

        <p className="mt-4 font-semibold text-foreground">
          4. Space Owner, Open vs Restricted, và quyền hiệu lực:
        </p>
        <ul className="list-disc pl-5 space-y-1.5 text-sm">
          <li>
            <strong>Space Owner</strong> là một tầng riêng, được bảo vệ, nằm trên
            bảng trên - một space luôn giữ ít nhất một Owner, và chỉ một Owner
            (không chỉ đơn thuần có quyền <Code>Admin</Code>) mới có thể chuyển
            một space giữa <Code>Open</Code> và <Code>Restricted</Code>, hoặc
            thay đổi ai là Owner.
          </li>
          <li>
            <strong>Space <Code>Open</Code></strong> tự động cấp cho mọi người
            dùng đã đăng nhập <Code>View</Code>, <Code>Add/Edit</Code>,{" "}
            <Code>Delete</Code>, <Code>Delete own</Code>, và <Code>Move</Code> -
            chỉ <Code>Admin</Code> và <Code>Restrictions</Code> vẫn cần được cấp
            rõ ràng. <strong>Space <Code>Restricted</Code></strong> không tự động
            cấp gì cả - mọi quyền cho mọi người hoặc nhóm đến từ các bảng trong
            bảng <strong>Access</strong> của space đó.
          </li>
          <li>
            Với một người và một space cho trước, thứ tự phân giải là: Owner (mọi
            thứ, luôn luôn) → một quyền cấp trực tiếp theo user nếu có (điều này
            ghi đè mọi nhóm họ thuộc về cho space đó, trừ <Code>Admin</Code>) →
            nếu không, mọi nhóm họ thuộc về, kết hợp lại → nếu không, bất cứ gì{" "}
            <Code>Open</Code> tự động cấp. Bộ chọn <strong>Effective
            permissions</strong> trong bảng Access của một space phân giải tất cả
            điều này cho bạn thay vì phải đối chiếu thủ công - xem{" "}
            <em>Quyền truy cập Space & Quyền hiệu lực</em> bên dưới.
          </li>
        </ul>

        <Callout variant="important" title="BẢO VỆ GIỮA CÁC ADMIN NGANG CẤP">
          Một Administrator thông thường có thể quản lý toàn bộ mọi tài khoản{" "}
          <Code>Member</Code> - bao gồm thăng cấp một người lên Administrator -
          nhưng không thể Edit, Delete, Demote, hoặc đặt lại mật khẩu của{" "}
          <strong>một</strong> tài khoản Administrator khác. Chỉ tài khoản admin
          khởi tạo được bảo vệ mới có thể đụng đến một Administrator khác. Điều
          này giữ cho không một admin nào có thể khoá, hạ cấp, hoặc xoá mọi admin
          khác.
        </Callout>
      </>
    ),
  },
  {
    id: "admin-users-groups",
    title: "Quản lý người dùng & Nhóm",
    category: "Administration",
    description:
      "Tạo tài khoản trực tiếp (không có luồng mời qua e-mail), gán vai trò, và gộp người dùng vào các nhóm để cấp quyền tái sử dụng.",
    keywords: [
      "users",
      "người dùng",
      "groups",
      "nhóm",
      "create user",
      "tạo người dùng",
      "invite",
      "mời",
      "password",
      "mật khẩu",
      "deactivate",
      "vô hiệu hoá",
      "delete user",
      "xoá người dùng",
      "role",
      "vai trò",
      "global permission override",
      "administrators tab",
      "permission overrides",
      "permission overrides tab",
      "group directory",
      "global access tab",
      "bulk delete",
      "select multiple",
    ],
    body: (
      <>
        <Callout variant="important" title="KHÔNG CÓ LUỒNG MỜI QUA E-MAIL">
          WikiHub không tự gửi e-mail mời. Một quản trị viên tạo mọi tài khoản trực
          tiếp trong <strong>Administration &gt; Users &gt; Create user</strong>{" "}
          và chia sẻ mật khẩu tạm thời cho người đó ngoài hệ thống (chat, gặp
          trực tiếp, v.v.) - trừ khi quản trị viên đó có hộp thư đang hoạt động
          (xem <em>Hộp thư quản trị & Yêu cầu</em>), thì WikiHub tự động gửi
          thông tin đăng nhập qua email, không cần thêm thao tác nào (form Tạo
          người dùng sẽ báo trước khi việc này xảy ra; đặt mật khẩu mới cho tài
          khoản đã có, thăng cấp ai đó lên Quản trị viên trong Edit user, hay
          thêm/gỡ ai đó khỏi tab Access của một space cũng vậy). Yêu cầu gửi từ
          trang đăng nhập cũng hoạt động tương tự: quản trị viên có hộp thư có
          thể tạo tài khoản ngay từ trang Yêu cầu và để WikiHub gửi mail tên
          đăng nhập và mật khẩu cho người đó.
        </Callout>

        <Screenshot
          src="/help/admin-users-directory.png"
          alt="Danh bạ People: các ô tổng quan Total/Administrators/Members/Active/Disabled, ô tìm kiếm, và bảng tài khoản với thao tác Edit và Delete"
          caption="Danh bạ People - tìm kiếm, bộ lọc, và cặp Edit/Delete trên mỗi dòng."
        />

        <p className="mt-3 font-semibold text-foreground">1. Danh bạ People:</p>
        <ul className="list-disc pl-5 space-y-1.5 text-sm">
          <li>
            Danh bạ hiển thị các ô tổng quan (Total / Administrators / Members /
            Active / Disabled), cùng tìm kiếm và bộ lọc Status/Role.
          </li>
          <li>
            Cột <strong>Đăng nhập lần cuối</strong> cho biết mỗi người đăng nhập lần cuối
            khi nào, kèm trạng thái: <Code>Đang online</Code> (có hoạt động trong 5 phút
            gần nhất), <Code>Offline</Code> hoặc <Code>Chưa từng đăng nhập</Code>. Bấm vào
            tiêu đề cột để sắp xếp theo lần đăng nhập cuối (mới nhất trước, bấm lần nữa để
            đảo ngược); tài khoản chưa từng đăng nhập luôn nằm cuối danh sách.
          </li>
          <li>
            <strong>Create user</strong>: tên/họ, tên đăng nhập (kiểm tra tính khả
            dụng khi gõ), e-mail, mật khẩu với danh sách kiểm tra độ mạnh trực
            tiếp (8+ ký tự, chữ hoa & chữ thường, một số hoặc ký hiệu), và vai trò{" "}
            <Code>Member</Code> hoặc <Code>Administrator</Code>.
          </li>
          <li>
            Mỗi dòng có một nút <strong>Edit</strong> mở một hộp thoại cho mọi thứ
            về tài khoản đó, qua ba tab: <strong>General</strong> (<Code>Role</Code>{" "}
            Member/Administrator, <Code>Status</Code> Active/Disabled dưới dạng
            công tắc, một mật khẩu mới tuỳ chọn với danh sách yêu cầu trực tiếp -
            để trống cả hai ô mật khẩu để giữ mật khẩu hiện tại), <strong>
            Groups</strong> (bên dưới), và <strong>Global access</strong> (các
            override <strong>Workspace Global Access</strong> của nó - xem bên
            dưới). Một nút <strong>Delete</strong> riêng, chỉ có biểu tượng, xoá
            hoàn toàn tài khoản. Tài khoản của chính bạn và tài khoản admin khởi
            tạo được bảo vệ không bao giờ hiện các điều khiển này, nên bạn không
            bao giờ có thể tự khoá mình. Hộp thoại luôn lấy dữ liệu mới nhất của
            tài khoản này mỗi lần mở, thay vì dùng lại dòng trong danh bạ - mở lại
            ngay sau khi lưu một override luôn hiển thị đúng những gì đã được
            lưu, không phải những gì dòng đó tình cờ đang hiển thị.
          </li>
          <li>
            Tab <strong>Groups</strong> liệt kê mọi nhóm tài khoản này thuộc về,
            mỗi nhóm có nút <strong>Leave</strong> một-chạm - và cùng kiểu mẫu{" "}
            <strong>Select</strong> / chọn-tất-cả như chính danh bạ, để rời nhiều
            nhóm cùng lúc. Rời nhóm có hiệu lực ngay lập tức, không phải một phần
            của thao tác Save của hộp thoại.
          </li>
          <li>
            Một <Code>Administrator</Code> thông thường không thể Edit hoặc Delete
            một tài khoản <Code>Administrator</Code> khác, hay đặt lại mật khẩu
            của nó - chỉ admin khởi tạo được bảo vệ mới có thể. Điều này giữ cho
            một admin không thể hạ cấp, vô hiệu hoá hoặc khoá một admin khác; một
            Administrator thông thường vẫn có thể quản lý toàn bộ mọi tài khoản{" "}
            <Code>Member</Code>, bao gồm thăng cấp một người lên{" "}
            <Code>Administrator</Code>.
          </li>
          <li>
            Giữ <Code>Manage users</Code> mà không tự bản thân là một{" "}
            <Code>System administrator</Code> (dù <Code>Role</Code> của tài khoản
            đã là như vậy, hay một nhóm/override cấp <Code>System
            administrator</Code>) cố ý bị thu hẹp hơn: nó tạo, sửa, đặt lại mật
            khẩu và vô hiệu hoá tài khoản <Code>Member</Code>, và quản lý tư cách
            thành viên nhóm của họ, nhưng trường <strong>Role</strong> và toàn bộ
            tab <strong>Global access</strong> bị vô hiệu hoá - nó không bao giờ
            có thể thăng cấp hay hạ cấp ai, cấp một Global Access override (một
            override có thể cấp <Code>System administrator</Code> chắc chắn không
            kém gì Role), hay đụng đến một tài khoản <Code>Administrator</Code>{" "}
            hiện có. Cách duy nhất để có được bất kỳ điều đó là thực sự trở thành
            một <Code>System administrator</Code>.
          </li>
          <li>
            <strong>Select</strong> (cạnh ô tìm kiếm) bật một checkbox trên mỗi
            dòng và một thanh <strong>Delete selected</strong> để xoá nhiều tài
            khoản cùng lúc. Dòng của một tài khoản được bảo vệ, tài khoản của
            chính bạn, hoặc (trừ khi bạn là admin khởi tạo được bảo vệ) một tài
            khoản <Code>Administrator</Code> khác có checkbox bị vô hiệu hoá hoàn
            toàn thay vì để nó thất bại giữa chừng một lô.
          </li>
        </ul>

        <p className="mt-4 font-semibold text-foreground">2. Override Workspace Global Access:</p>
        <ul className="list-disc pl-5 space-y-1.5 text-sm">
          <li>
            Một tóm tắt <strong>Currently granted</strong> nằm phía trên bốn dòng
            quyền, liệt kê chính xác những gì tài khoản này đang có (hoặc{" "}
            <Code>All permissions (Administrator role)</Code> khi Role của nó đã
            bao trọn mọi thứ) - nơi duy nhất cần kiểm tra trước khi quyết định có
            cần thay đổi gì bên dưới không. Nó, cùng huy hiệu{" "}
            <Code>Active</Code>/<Code>Disabled</Code> riêng của mỗi dòng, cập nhật
            ngay khi bạn đổi Role hoặc một menu thả xuống override - không cần
            Save rồi mở lại hộp thoại chỉ để xem một lựa chọn có thực sự có hiệu
            lực không.
          </li>
          <li>
            Bốn quyền toàn cục (<Code>Create spaces</Code>, <Code>Manage
            users</Code>, <Code>Manage groups</Code>, <Code>System
            administrator</Code>) thường đến từ các nhóm của một người dùng. Hộp
            thoại Edit cho phép bạn đặt một trong ba trạng thái cho mỗi quyền,
            theo từng người: <Code>Inherit from groups</Code> (mặc định),{" "}
            <Code>Force enabled</Code>, hoặc <Code>Force disabled</Code> - override
            luôn thắng bất kể các nhóm của người đó nói gì về quyền đó.
          </li>
          <li>
            Điều này không ảnh hưởng đến một tài khoản có <Code>Role</Code> đã là{" "}
            <Code>Administrator</Code>: vai trò đó vô điều kiện cấp mọi quyền,
            giống như luôn vậy.
          </li>
          <li>
            <Code>Manage users</Code> mở khoá <strong>Administration &gt;
            Users</strong> và <Code>Manage groups</Code> mở khoá{" "}
            <strong>Administration &gt; Groups</strong> cho tài khoản đó, dù
            quyền đến từ một nhóm hay một override ở đây - mỗi quyền chỉ mở đúng
            phần tương ứng của nó, không phải toàn bộ Administration.{" "}
            <Code>Create spaces</Code> chỉ mở khoá nút <strong>Create space</strong>{" "}
            trên danh bạ Spaces thông thường (xem &ldquo;Tạo một Space&rdquo; ở
            trên); nó không mở <strong>Administration &gt; Spaces</strong>, vốn
            vẫn là một góc nhìn giám sát chỉ dành cho <Code>System
            administrator</Code> (lưu trữ hoặc xoá vĩnh viễn bất kỳ space nào) -
            giống như Settings, Backup và Storage.
          </li>
        </ul>

        <p className="mt-4 font-semibold text-foreground">3. Tab Administrators:</p>
        <ul className="list-disc pl-5 space-y-1.5 text-sm">
          <li>
            Liệt kê mọi tài khoản hiện đang có quyền truy cập{" "}
            <Code>System administrator</Code> bất kể có được bằng cách nào - công
            tắc <Code>Role</Code>, một quyền toàn cục của nhóm, hay một override
            theo từng user - với một cột <strong>Granted via</strong> nói rõ là
            cách nào. Bộ lọc Role trên danh bạ People chỉ hiển thị cái đầu tiên
            trong ba cách này.
          </li>
          <li>
            Dưới <strong>Granted via</strong>, một cấp quyền qua Role hoặc
            override cũng nêu tên <strong>ai</strong> đã làm việc đó - tài khoản
            đã bật công tắc hoặc thêm override, đọc từ nhật ký kiểm toán. Một cấp
            quyền qua nhóm thay vào đó nêu tên <strong>nhóm nào</strong>: tư cách
            thành viên nhóm và quyền cấp riêng của một nhóm không được theo dõi
            theo từng thành viên, nên không có một người cụ thể để chỉ ra ở đó.
            Cả hai có thể hiện là không xác định được nguồn với một tài khoản đã
            có quyền này từ trước khi việc theo dõi này tồn tại.
          </li>
          <li>
            <strong>Thêm quản trị viên</strong>: Quản trị viên hệ thống có thể bấm{" "}
            <strong>Thêm quản trị viên</strong> để nâng cấp một thành viên hiện có hoặc tạo tài khoản
            quản trị viên mới trực tiếp, kèm theo tuỳ chọn nhận email thông báo.
          </li>
          <li>
            <strong>Nhận email thông báo</strong>: mỗi quản trị viên có một công
            tắc bật/tắt (Enable/Disable) nhận email thông báo khi có yêu cầu trợ giúp hoặc báo cáo
            sự cố mới (mặc định mở cho admin được thêm mới). Tắt tính năng này giúp
            tránh spam hộp thư cho cấp trên hoặc tài khoản sếp trong khi vẫn giữ
            nguyên quyền quản trị đầy đủ và thông báo trong ứng dụng.
          </li>
          <li>
            <strong>Demote to Member</strong> hoàn tác lại đúng cách nó đã được
            cấp: nó chuyển <Code>Role</Code> về lại Member với một Administrator
            trực tiếp, hoặc thêm một override force-disabled với một tài khoản
            được cấp qua nhóm hoặc một override có sẵn. Bị vô hiệu hoá với admin
            được bảo vệ, tài khoản của chính bạn, hoặc quản trị viên cuối cùng còn
            lại trong danh sách - và, với một Administrator trực tiếp (Granted
            via: <Code>Administrator role</Code>), bị vô hiệu hoá với bất kỳ ai
            ngoại trừ admin khởi tạo được bảo vệ, giống như Edit/Delete trong danh
            bạ People.
          </li>
        </ul>

        <p className="mt-4 font-semibold text-foreground">4. Tab Permission overrides:</p>
        <ul className="list-disc pl-5 space-y-1.5 text-sm">
          <li>
            Liệt kê mọi tài khoản có ít nhất một override <strong>Global
            access</strong> - <Code>Create spaces</Code>, <Code>Manage
            users</Code>, <Code>Manage groups</Code>, hoặc <Code>System
            administrator</Code>, bị ép <Code>Enabled</Code> hoặc{" "}
            <Code>Disabled</Code> riêng cho tài khoản đó. Trước khi tab này tồn
            tại, cách duy nhất để tìm ra ai có một quyền tuỳ chỉnh là mở hộp thoại
            Edit của từng tài khoản một và kiểm tra tab Global access của nó -
            tab này tồn tại chính xác để việc đó không bao giờ cần thiết nữa.
          </li>
          <li>
            Cột <strong>Overrides</strong> của mỗi dòng nêu tên chính xác những
            quyền nào bị override và thành giá trị nào - một tài khoản kế thừa
            mọi thứ bình thường từ Role hoặc nhóm của nó sẽ không bao giờ xuất
            hiện ở đây.
          </li>
          <li>
            Cùng các hành động <strong>Edit</strong>/<strong>Delete</strong> như
            danh bạ People có ngay trên dòng đó, nên hành động dựa trên những gì
            bạn thấy - sửa hoặc xoá một override - không bao giờ có nghĩa là phải
            chuyển sang tab khác trước.
          </li>
        </ul>

        <p className="mt-4 font-semibold text-foreground">5. Groups:</p>
        <Screenshot
          src="/help/admin-groups-directory.png"
          alt="Danh bạ Groups: số lượng nhóm và tổng thành viên được gán, ô tìm kiếm, và một bảng liệt kê chủ sở hữu, số thành viên, global access, và các quyền truy cập của từng nhóm"
          caption="Danh bạ Groups - chủ sở hữu, thành viên, global access, và quyền truy cập trong nháy mắt."
        />
        <ul className="list-disc pl-5 space-y-1.5 text-sm">
          <li>
            Groups gộp người dùng lại để cấp quyền theo space có thể tái sử dụng -
            gán một nhóm một lần trong bảng <strong>Access</strong> của một space
            thay vì thêm từng thành viên riêng lẻ.
          </li>
          <li>
            Mỗi nhóm cũng có thể mang <strong>quyền toàn cục</strong>: Create
            spaces, Manage users, Manage groups, System admin.
          </li>
          <li>
            <strong>Group directory</strong> và <strong>Global access</strong> là
            hai tab riêng phía trên bảng, cùng kiểu chia như Administration &gt;
            Users. Group directory liệt kê mọi nhóm; Global access thu hẹp xuống
            chỉ những nhóm (thường không nhiều) thực sự cấp một trong bốn quyền
            toàn cục ở trên - những nhóm đáng để kiểm tra lại trước khi thêm ai
            đó vào, trong số một danh sách nhóm dài hơn nhiều tồn tại thuần tuý
            cho quyền truy cập Space/Page.
          </li>
          <li>
            Các nhóm hệ thống mặc định (<Code>administrators</Code>,{" "}
            <Code>users</Code>, <Code>confluence-administrators</Code>,{" "}
            <Code>confluence-users</Code>) không thể bị xoá, chỉ có thể chỉnh sửa.
          </li>
          <li>
            Một nhóm vẫn đang cấp quyền truy cập cho bất kỳ Space nào hoặc có giới
            hạn trên bất kỳ Page nào không thể bị xoá -{" "}
            <strong>&quot;Remove this group&apos;s permission assignments
            before deleting it&quot;</strong> nghĩa chính xác như vậy, và cả hai
            phải được xoá trước (quyền toàn cục của nó, trong Edit &gt; Global
            access, không tính - chỉ các cấp quyền Space/Page mới tính).
          </li>
          <li>
            Cột <strong>Access grants</strong> của bảng Directory nêu số lượng
            Space và Page mà một nhóm được cấp quyền truy cập - <Code>Not
            used</Code> nghĩa là nó có thể bị xoá ngay. Nhấn vào số lượng sẽ mở
            một danh sách xem nhanh liệt kê từng cái theo tên, mỗi cái liên kết
            thẳng đến Space hoặc Page đó, kèm nút <strong>Remove</strong> riêng
            ngay tại chỗ để xoá quyền cấp ngay lập tức - không cần lục qua từng
            bảng Access của từng Space trước. Cùng danh sách đó, với cùng nút
            Remove, cũng là một tab riêng (<strong>Access grants</strong>) bên
            trong hộp thoại Edit Group đầy đủ, ngay cạnh Members.
          </li>
          <li>
            Cùng điều khiển <strong>Select</strong> / xoá hàng loạt như danh bạ
            People có sẵn cạnh ô tìm kiếm nhóm; một nhóm hệ thống mặc định vẫn bị
            loại trừ ngay cả khi được chọn.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: "admin-spaces-access",
    title: "Quyền truy cập Space & Quyền hiệu lực",
    category: "Administration",
    description:
      "Cấp quyền theo space cho người dùng hoặc nhóm, và kiểm tra chính xác những gì một người có thể làm trong một space.",
    keywords: [
      "space access",
      "quyền truy cập space",
      "permissions",
      "quyền",
      "effective permissions",
      "quyền hiệu lực",
      "groups",
      "nhóm",
      "restrict",
      "giới hạn",
      "archived spaces",
      "archived spaces tab",
      "space directory",
    ],
    body: (
      <>
        <p>
          <strong>Administration &gt; Spaces</strong> liệt kê mọi space với các ô
          Total / Active / Archived, và với mỗi space có số <strong>Pages</strong> (không tính
          Thùng rác) và <strong>Graph links</strong> - các liên kết, nhắc tên và trang gần nghĩa
          bắt đầu từ space đó (xem <em>Trang liên quan và bản đồ trang</em>). Xoá space vĩnh viễn chỉ khả dụng ở đây (cài
          đặt riêng của một space chỉ có tuỳ chọn Archive). Mở bảng{" "}
          <strong>Access</strong> của một space để quản lý chính xác ai được làm
          gì:
        </p>

        <Screenshot
          src="/help/admin-spaces-directory.png"
          alt="Danh bạ Administration Spaces: các ô Total/Active/Archived/Member assignments, ô tìm kiếm, và bảng các space với khả năng hiển thị, số lượng người dùng có bản quyền, trạng thái, và thao tác Edit/Delete"
          caption="Administration > Spaces - góc nhìn giám sát đầy đủ, với xoá vĩnh viễn chỉ khả dụng ở đây."
        />

        <Callout variant="note" title="SPACE DIRECTORY SO VỚI ARCHIVED SPACES">
          Hai tab phía trên bảng, cùng kiểu chia như Administration &gt; Users và
          Groups: <strong>Space directory</strong> liệt kê mọi space đang hoạt
          động, <strong>Archived spaces</strong> chỉ liệt kê những space bị ẩn
          khỏi điều hướng thông thường - khôi phục một space từ chính{" "}
          <em>Edit space &gt; Space settings &amp; Danger zone</em> của nó, hoặc
          xoá vĩnh viễn ngay từ một trong hai tab.
        </Callout>

        <Screenshot
          src="/help/admin-spaces-access.png"
          alt="Tab Access & Permissions của Edit space: General access đặt là Restricted, một bảng quyền theo nhóm, và một bảng quyền theo người dùng với các cột View/Add-Edit/Delete/Delete own/Restrictions/Move/Admin"
          caption="Access & Permissions - General access, một bảng Group, và một bảng Individual user."
        />

        <ul className="list-disc pl-5 space-y-2 text-sm">
          <li>
            <strong>General access</strong>: <Code>Open</Code> tự động cấp cho
            mọi người dùng đã đăng nhập toàn quyền đọc/ghi (mọi thứ trừ{" "}
            <Code>Admin</Code>/<Code>Restrictions</Code>) - một banner cảnh báo
            nói rõ điều này ngay phía trên các bảng. <Code>Restricted</Code> rút
            lại điều đó, nên chỉ những người được cấp rõ ràng bên dưới mới có thể
            làm bất cứ điều gì.
          </li>
          <li>
            <strong>Space Owner</strong> (đặt từ tab <strong>Edit space &gt;
            General</strong> của chính space, không phải ở đây): một
            Administrator được bảo vệ mà một space luôn giữ ít nhất một, để nó
            không bao giờ trở nên không thể quản lý bất kể chuyện gì xảy ra với
            các bảng bên dưới.
          </li>
          <li>
            Một bảng quyền <strong>Groups</strong> và một bảng quyền{" "}
            <strong>Individual users</strong>, mỗi bảng có checkbox cho{" "}
            <Code>View</Code>, <Code>Add/Edit</Code>, <Code>Delete</Code>,{" "}
            <Code>Delete own</Code>, <Code>Restrictions</Code>, <Code>Move</Code>,
            và <Code>Admin</Code>. <Code>View</Code> chỉ cấp quyền đọc - chỉnh sửa
            cần thêm <Code>Add/Edit</Code>, và di chuyển một trang cần thêm{" "}
            <Code>Move</Code>. Xuất tệp tự động theo <Code>View</Code> và không
            phải một checkbox riêng. Khi space đang ở chế độ <Code>Open</Code>,
            năm cột đầu hiển thị <Code>All</Code> thay vào đó - Open đã cấp sẵn
            cho mọi người, nên một checkbox ở đó sẽ không thực sự thay đổi gì;{" "}
            <Code>Restrictions</Code>/<Code>Admin</Code> vẫn hoạt động bất kể chế
            độ nào. Thay đổi diễn ra rõ ràng - Edit, rồi Save hoặc Cancel - kèm
            cảnh báo thay đổi chưa lưu nếu bạn rời đi giữa chừng.
          </li>
          <li>
            <strong>Effective permissions</strong>: chọn một người dùng bất kỳ và
            xem tập quyền đã được phân giải đầy đủ của họ cho space đó - quyền
            truy cập Open, một quyền cấp trực tiếp (ghi đè mọi nhóm họ thuộc về
            một khi đã có, trừ Admin), hoặc nếu không thì mọi nhóm họ thuộc về
            kết hợp lại - thay vì phải đối chiếu thủ công ba nguồn khác nhau.
          </li>
        </ul>

        <p className="mt-3 text-sm text-muted-foreground">
          Trường hợp thực tế: trước khi chuyển một space sang Restricted, dùng{" "}
          <strong>Effective permissions</strong> để xác nhận tài khoản nhà thầu
          duy nhất vẫn cần quyền đọc thực sự vẫn còn giữ được quyền đó.
        </p>
      </>
    ),
  },
  {
    id: "switch-account",
    title: "Switch Account (Giả lập tài khoản)",
    category: "Administration",
    description:
      "Superuser có thể xem WikiHub đúng như cách một người dùng khác thấy, để gỡ lỗi vấn đề quyền hoặc tái hiện báo cáo lỗi.",
    keywords: ["impersonate", "giả lập", "switch account", "debug", "gỡ lỗi", "superuser", "view as"],
    body: (
      <>
        <p>
          Superuser khi chưa giả lập ai sẽ thấy một điều khiển{" "}
          <strong>Switch account</strong> (biểu tượng người) trong menu tài
          khoản, liệt kê các tài khoản đang hoạt động khác. Chọn một tài khoản sẽ
          đăng nhập bạn dưới danh nghĩa họ mà không cần trao đổi mật khẩu - hữu
          ích để xác nhận &ldquo;tại sao người này không thấy trang kia&rdquo; mà
          không cần yêu cầu họ chia sẻ màn hình.
        </p>

        <Screenshot
          src="/help/switch-account.png"
          alt="Menu tài khoản, hiển thị tên tài khoản đang đăng nhập và một nút biểu tượng Switch account cạnh nó"
          caption="Điều khiển Switch account, cạnh tên của chính bạn trong menu tài khoản."
        />

        <Callout variant="warning" title="MỌI HÀNH ĐỘNG ĐỀU ĐƯỢC GHI NHẬN VÀ HIỂN THỊ">
          Trong khi giả lập, một banner cố định được ghim ở đáy mọi màn hình:
          &ldquo;Viewing WikiHub as <strong>{"{name}"}</strong>. Your actions are
          recorded against {"{impersonator}"}.&rdquo; Menu tài khoản cũng hiển
          thị <Code>Signed in as {"{impersonator}"}</Code>. Nhấn{" "}
          <strong>Return to my account</strong> (trong banner hoặc menu) để kết
          thúc phiên.
        </Callout>

        <p className="mt-3 text-sm">
          Người bạn chuyển sang sẽ nhận thông báo trong chuông thông báo, có ghi tên bạn. Trong lúc
          bạn dùng tài khoản của họ, thông báo đó bị ẩn với bạn, nên bạn không thể xoá trước khi họ
          thấy.
        </p>

        <p className="mt-3 text-sm text-muted-foreground">
          Tài khoản admin khởi tạo được bảo vệ và tài khoản của chính bạn bị loại
          khỏi danh sách chuyển đổi. Các quản trị viên khác cũng bị loại, trừ khi bạn
          đang đăng nhập bằng admin khởi tạo.
        </p>
      </>
    ),
  },
  {
    id: "backup-and-restore",
    title: "Sao lưu, Nhập Confluence & Xuất DC",
    category: "Administration",
    description:
      "Hai định dạng xuất riêng biệt, tải lên nhiều gigabyte có thể tiếp tục, một lịch trình định kỳ, và các kiểm tra an toàn ngăn sai kho lưu trữ rơi vào sai chỗ.",
    keywords: [
      "backup",
      "sao lưu",
      "zip",
      "restore",
      "khôi phục",
      "confluence",
      "import",
      "nhập",
      "export",
      "xuất",
      "xml",
      "datacenter",
      "resume",
      "tiếp tục",
      "sha-256",
      "automatic",
      "automated",
      "scheduled",
      "schedule",
      "lịch trình",
      "retention",
      "cron",
    ],
    body: (
      <>
        <p>
          <strong>Administration &gt; Backup</strong> có hai phần:{" "}
          <strong>Export / Backup</strong> và <strong>Import / Restore</strong>.
        </p>

        <Screenshot
          src="/help/backup-panel.png"
          alt="Bảng Export & Backup: Export WikiHub Backup và Export Confluence Backup cạnh nhau, và một phần Automatic backups với lịch trình định kỳ"
          caption="Export & Backup - hai định dạng xuất, và lịch trình sao lưu tự động bên dưới."
        />

        <p className="mt-3 font-semibold text-foreground">
          1. Hai định dạng xuất - không thể thay thế cho nhau:
        </p>
        <ul className="list-disc pl-5 space-y-2 text-sm">
          <li>
            <strong>Export WikiHub Backup</strong>: một tệp <Code>.zip</Code> gốc,
            có thể khôi phục, gồm space, trang, phiên bản, tệp đính kèm, người
            dùng, và nhóm - giới hạn theo <strong>All spaces</strong> hoặc một
            tập con đã chọn qua <strong>Select spaces to export</strong>. Bản sao
            lưu cũng mang theo mọi <strong>issue</strong> đã báo - nhãn, trạng thái,
            người tiếp nhận, ghi chú và ảnh chụp màn hình - và khi khôi phục sẽ đưa
            lại đúng ngày giờ cũ; issue đã có sẵn thì được bỏ qua, không bị nhân đôi.
            Issue thuộc về cả workspace nên bản sao lưu giới hạn theo space sẽ không
            có chúng.
          </li>
          <li>
            Phân quyền và thảo luận được khôi phục y nguyên: chế độ Open/Restricted, owner và
            mọi quyền theo người dùng / nhóm của space; nhóm cùng toàn bộ owner, thành viên và
            quyền hệ thống, cùng quyền hệ thống ép bật/tắt riêng của từng người; chế độ
            Open/Restricted của từng page, việc page có kế thừa page cha hay không, danh sách
            cho phép và các lượt chặn; mọi bình luận, phản hồi kèm lượt thích, và lượt thích
            page. Dữ liệu đã có sẵn ở nơi khôi phục được bỏ qua, không bị ghi đè.
          </li>
          <li>
            <strong>Export Confluence Backup</strong>: một kho lưu trữ XML cho
            công cụ khôi phục riêng của Atlassian Confluence Data Center, nhắm
            đến <strong>Data Center 8.x</strong> hoặc <strong>9.x</strong>. Đây
            là một sự chuyển giao một chiều - nó không thể dùng để khôi phục lại
            chính WikiHub. <strong>Sắp ra mắt:</strong> tính năng export này tạm
            thời bị tắt (thẻ hiển thị &ldquo;Coming soon&rdquo;) cho đến khi hoàn thiện.
          </li>
        </ul>

        <Callout variant="warning" title="INCLUDE PASSWORD HASHES = CẨN THẬN KHI DÙNG">
          Checkbox <strong>Include password hashes</strong> của bản sao lưu
          WikiHub mặc định tắt và được cảnh báo rõ ràng là cho phép dò mật khẩu
          ngoại tuyến nếu kho lưu trữ bị rò rỉ - chỉ bật nó cho một cuộc di
          chuyển thực sự, và lưu tệp ở nơi an toàn.
        </Callout>

        <p className="mt-4 font-semibold text-foreground">2. Khôi phục / Nhập:</p>
        <ul className="list-disc pl-5 space-y-2 text-sm">
          <li>
            Cả khôi phục bản sao lưu WikiHub lẫn <strong>Confluence Archive
            Import</strong> đều tải lên dưới dạng truyền tải nhiều gigabyte,
            chia theo phần, có thể tiếp tục, với các điều khiển{" "}
            <strong>Pause upload</strong> / <strong>Resume upload</strong> - an
            toàn để bắt đầu, tạm dừng, và tiếp tục sau mà không cần gửi lại những
            gì đã tải thành công.
          </li>
          <li>
            Nhập Confluence quét kho lưu trữ để tìm space, đánh dấu xung đột
            khoá, cho bạn chọn space nào để mang vào, và chạy như một tác vụ nền
            với log trực tiếp. Bình luận của trang cũng được mang sang - trả lời vẫn là trả
            lời, giữ người viết và ngày giờ, tệp hoặc ảnh trong bình luận thành link mở được
            tệp đó - cùng lượt thích của trang và của bình luận. Bình luận và lượt thích của
            trang đã xoá trong Confluence thì bỏ qua; không ai nhận thông báo về chúng.
          </li>
          <li>
            Một kho lưu trữ Confluence lớn có thể mất hàng giờ để tải lên. Trang
            này tự động gia hạn phiên trình duyệt của bạn miễn là tab đó vẫn mở -
            bạn không cần giữ đăng nhập thủ công, và các tab khác vẫn hoạt động
            bình thường trong suốt quá trình.
          </li>
          <li>
            Khôi phục vào một instance đã có sẵn space sẽ kích hoạt một bước xung
            đột <strong>Replace existing spaces?</strong> cho bất cứ thứ gì có
            thể va chạm.
          </li>
          <li>
            Cả hai đường tải lên đều từ chối tệp vượt quá giới hạn dung lượng đã
            cấu hình (hiển thị ngay trên mỗi thẻ, mặc định 1024 MB) trước khi bắt
            đầu tải. Quản trị viên hệ thống có thể tăng giới hạn này tại{" "}
            <strong>Administration &gt; Object storage &gt; Quotas &gt;
            &ldquo;Max Confluence / Backup Archive (MB)&rdquo;</strong>.
          </li>
        </ul>

        <Callout variant="tip" title="HAI LỚP AN TOÀN CHỐNG SAI TỆP">
          Một kiểm tra phía client bắt lỗi tải lên rõ ràng sai ngay lập tức - vd.
          chọn một bản xuất Confluence dưới mục khôi phục WikiHub sẽ hiện{" "}
          <em>
            &ldquo;This is a Confluence export, not a WikiHub backup. Upload it
            under &lsquo;Import Confluence Backup&rsquo; instead.&rdquo;
          </em>{" "}
          trước khi bất cứ điều gì bắt đầu tải lên. Riêng biệt, tiếp tục một lần
          tải lên bị gián đoạn với một tệp <em>khác</em> so với tệp đã tải một
          phần sẽ hiện hộp thoại{" "}
          <strong>&ldquo;That is a different file&rdquo;</strong>, so sánh tệp
          đang được tải với tệp bạn vừa chọn (tên, kích thước, đã lưu được bao
          nhiêu) và hỏi bạn <strong>Discard and upload this</strong> hoặc{" "}
          <strong>Choose the original</strong>.
        </Callout>

        <p className="mt-4 font-semibold text-foreground">3. Sao lưu tự động (theo lịch):</p>
        <p>
          Bảng <strong>Automatic backups</strong>, phía trên{" "}
          <strong>Export / Backup</strong>, chạy một <strong>Export WikiHub
          Backup</strong> định kỳ theo lịch mà không ai cần nhấn gì cả.
        </p>
        <ul className="list-disc pl-5 space-y-2 text-sm mt-2">
          <li>
            Nó ghi mỗi bản sao lưu vào một thư mục được mount vào chính server (
            <Code>WIKIHUB_AUTOMATED_BACKUP_HOST_DIRECTORY</Code> trong môi trường
            triển khai) thay vì object storage - một bản sao riêng trên hạ tầng
            riêng, để một sự cố với storage chính không làm mất luôn cả bản sao
            lưu của nó. <strong>Enabled</strong> vẫn bị làm mờ, và{" "}
            <strong>Run now</strong> vẫn bị vô hiệu hoá, cho đến khi một người
            vận hành thực sự đã mount thư mục đó.
          </li>
          <li>
            <strong>Subfolder (optional)</strong> giới hạn sao lưu vào một thư
            mục con bên dưới volume đã mount, vd. <Code>team-a</Code> ghi vào{" "}
            <Code>&lt;mounted volume&gt;/team-a</Code> thay vì gốc của volume -
            hữu ích để giữ đầu ra của nhiều lịch trình tách biệt nhau. Thư mục
            phải đã tồn tại trên host: <strong>Save schedule</strong> kiểm tra nó
            với hệ thống tệp thực và từ chối một đường dẫn không tồn tại hoặc sẽ
            phân giải ra ngoài volume đã mount, kèm lý do hiển thị ngay dưới
            trường đó.
          </li>
          <li>
            Cấu hình <strong>Every N hours/days</strong>, một{" "}
            <strong>Start time</strong> và <strong>Timezone</strong> (một tên
            múi giờ IANA, vd. <Code>Asia/Ho_Chi_Minh</Code>), và số bản sao lưu
            hoàn tất cần <strong>Keep</strong> - các bản cũ hơn số đó bị xoá tự
            động khi bản mới xuất hiện. Nhấn <strong>Save schedule</strong> để áp
            dụng; bảng sau đó hiển thị thời gian <strong>Last run</strong> và{" "}
            <strong>Next run</strong> đã tính toán.
          </li>
          <li>
            <strong>Run now</strong> xếp hàng một bản ngay lập tức mà không cần
            chờ lịch trình hay làm gián đoạn nó. Danh sách bên dưới hiển thị các
            bản sao lưu theo lịch gần đây với <strong>Download</strong> và{" "}
            <strong>Delete</strong> cho mỗi bản.
          </li>
        </ul>

        <Callout variant="warning" title="LUÔN BAO GỒM PASSWORD HASHES">
          Không giống <strong>Export WikiHub Backup</strong> thủ công, một bản
          sao lưu theo lịch luôn bao gồm password hashes - không có công tắc cho
          việc này, vì không có ai hiện diện để chọn mỗi lần. Hạn chế quyền truy
          cập vào thư mục đã mount giống như bất kỳ kho lưu trữ thông tin đăng
          nhập nào khác.
        </Callout>

        <p className="mt-4 font-semibold text-foreground">4. Lịch sử import và log:</p>
        <ul className="list-disc pl-5 space-y-2 text-sm">
          <li>
            Trong <strong>Import / Restore</strong>, thẻ <strong>Lịch sử import</strong>{" "}
            liệt kê mọi lần import Confluence và khôi phục WikiHub - lần đang chạy và tất
            cả các lần trước - kèm trạng thái, thời gian chạy và số cảnh báo/lỗi đã ghi.
          </li>
          <li>
            Bảng được phân trang (10, 20 hoặc 50 dòng mỗi trang). Bấm vào tiêu đề cột
            để sắp xếp, bấm lần nữa để đảo chiều, và dùng bộ lọc trạng thái để chỉ hiện
            các lần <strong>Thất bại</strong>, <strong>Đang chạy</strong>,...
          </li>
          <li>
            Bấm <strong>Xem chi tiết</strong> ở một lần chạy để đọc toàn bộ log, dòng cũ nhất trước. Có thể lọc{" "}
            <strong>Cảnh báo</strong> hoặc <strong>Lỗi</strong>, <strong>Sao chép</strong>{" "}
            các dòng, hoặc dùng <strong>Tải .txt</strong> để lưu toàn bộ log.
          </li>
          <li>
            Log được lưu trên máy chủ nên một lần import chạy lâu khi bạn đã đóng hoặc
            treo trình duyệt vẫn xem lại được. Các file mà bản export Confluence liệt kê
            nhưng không thực sự chứa được gộp thành một dòng tổng kết, chỉ 100 file đầu
            được nêu tên riêng.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: "admin-ai",
    title: "Trợ lý AI",
    category: "Administration",
    description:
      "Kết nối một endpoint tương thích OpenAI, rồi tóm tắt, soạn, giải thích và sắp xếp page bằng AI.",
    keywords: ["ai", "trợ lý", "tóm tắt", "tldr", "dịch", "giải thích", "soạn", "ngữ pháp", "nhãn", "liên quan", "ctrl+space", "openai", "llm", "model", "endpoint", "api key"],
    body: (
      <>
        <p>
          <strong>Với mọi người:</strong> mỗi trang có nút <strong>TL;DR</strong> trên thanh công
          cụ, cạnh Save for later. Nhấn vào để xem bản tóm tắt ngắn dạng Markdown, viết bằng cùng
          ngôn ngữ với trang. Nút chuyển ở phía trên đổi sang <Code>English</Code> hoặc{" "}
          <Code>Tiếng Việt</Code>: việc này dịch bản tóm tắt đã viết thay vì đọc lại cả trang nên
          nhanh và rẻ. Địa chỉ web trong đó là link, và tên tệp đính kèm mở tệp đó phía trên bản
          tóm tắt. Bản tóm tắt được lưu cho đến khi trang thay đổi nên mở lại là có ngay;{" "}
          <Code>Tóm tắt lại</Code> đọc lại trang và viết bản mới. AI chỉ đọc các trang bạn vốn đã
          mở được, và mỗi người chỉ được gửi một số yêu cầu AI giới hạn mỗi giờ (60 nếu quản trị
          viên không đặt giới hạn khác).
        </p>
        <Screenshot
          src="/help/ai-tldr.png"
          alt="Hộp thoại Page summary: nút chuyển ngôn ngữ phía trên và bản tóm tắt Markdown ngắn kèm ghi chú cuối"
          caption="Hộp thoại TL;DR: bản tóm tắt ngắn, có nút chuyển ngôn ngữ và nút Tóm tắt lại."
        />
        <p className="mt-3">
          <strong>AI trong trình soạn thảo</strong>: khi đang sửa page, đặt con trỏ ở một dòng
          trống, dòng gợi ý <em>Nhấn Ctrl+Space để dùng AI hoặc &apos;/&apos; để chọn lệnh</em> sẽ hiện
          ra. Nhấn <Kbd>Ctrl</Kbd> + <Kbd>Space</Kbd> để mở hộp AI, mô tả điều bạn muốn - một
          checklist, bảng các lựa chọn, đoạn mở đầu - rồi nhấn <Kbd>Enter</Kbd>. AI viết nội dung,
          có tính đến văn bản quanh con trỏ, và hiển thị bản đã định dạng trước khi thêm gì vào
          page. Sau đó <Code>Chèn bên dưới</Code> đưa nội dung vào page (thay cho dòng trống), hoặc{" "}
          <Code>Chỉnh sửa</Code> để yêu cầu thay đổi - ví dụ <em>ngắn hơn</em> hay{" "}
          <em>thêm một bảng</em> - bao nhiêu lần tuỳ ý. Mọi phiên bản đều được giữ: các mũi tên ở
          đầu hộp lùi và tiến giữa chúng, và <Code>Chèn bên dưới</Code> dùng phiên bản đang hiện.
          Nếu chưa kết nối AI, phím tắt chỉ hiện một thông báo nhỏ và nó biến mất ngay khi bạn gõ
          tiếp.
        </p>
        <Screenshot
          src="/help/ai-writing-placeholder.png"
          alt="Một dòng trống trong trình soạn thảo với gợi ý xám Nhấn Ctrl+Space để dùng AI hoặc / để chọn lệnh"
          caption="Ở dòng trống, trình soạn thảo gợi ý phím tắt AI và menu /."
        />
        <Screenshot
          src="/help/ai-writing-result.png"
          alt="Checklist do AI tạo hiển thị đã định dạng, với nút Chèn bên dưới và Chỉnh sửa ở dưới"
          caption="Nội dung AI tạo được hiển thị trước. Chèn bên dưới để thêm vào page; Chỉnh sửa để yêu cầu thay đổi."
        />
        <p className="mt-3">
          <strong>Cải thiện đoạn văn bạn đã viết</strong>: bôi đen chữ trong một đoạn văn, một{" "}
          <strong>nút AI</strong> nhỏ hiện ở cuối phần bôi đen (hoặc nhấn <Kbd>Ctrl</Kbd> +{" "}
          <Kbd>Space</Kbd>). Mô tả thay đổi - <em>viết trang trọng hơn</em>,{" "}
          <em>dịch sang tiếng Anh</em> - hoặc chọn một thao tác nhanh: <Code>Sửa ngữ pháp</Code>{" "}
          (chính tả, dấu câu và ngữ pháp, giữ nguyên cách diễn đạt), <Code>Thuật ngữ nhất quán</Code>{" "}
          (dùng đúng thuật ngữ của các page liên quan đã có trong wiki, và dùng một từ cho một khái
          niệm trong chính đoạn văn) hoặc <Code>Viết tiếp</Code> (hoàn thiện câu; <Code>/</Code> →{" "}
          <Code>Viết tiếp bằng AI</Code> làm điều tương tự tại con trỏ). Kết quả chỉ là gợi ý: chưa
          có gì thay đổi cho đến khi bạn bấm <Code>Thay thế</Code> (hoặc <Code>Chèn</Code>), và gợi
          ý không được áp dụng nếu văn bản đã thay đổi trong lúc chờ. <Code>Chỉnh sửa</Code> xin
          một phiên bản khác. Chỉ người sửa được space mới dùng được, và gợi ý là văn bản thuần
          thay cho phần đã bôi đen nên định dạng bên trong (in đậm, liên kết) không được giữ - hãy
          bôi đen phần nhỏ hơn để giữ định dạng. Quản trị viên chỉnh văn phong chung, như giọng
          văn hay bảng thuật ngữ, ở <strong>Quản lý skill → Trợ lý soạn thảo</strong>.
        </p>
        <Screenshot
          src="/help/ai-writing-assistant.png"
          alt="Trình soạn thảo với một câu được bôi đen và hộp AI mở: ô nhập yêu cầu phía trên các thao tác Sửa ngữ pháp, Viết tiếp và Thuật ngữ nhất quán"
          caption="Bôi đen chữ: mô tả thay đổi, hoặc dùng Sửa ngữ pháp, Viết tiếp, Thuật ngữ nhất quán."
        />
        <p className="mt-3">
          <strong>Giải thích hoặc dịch phần đã chọn</strong>: bôi đen một từ, cụm từ hoặc câu
          trong page đang đọc, một <strong>nút AI</strong> nhỏ sẽ hiện ở cuối phần bôi đen. Bấm vào
          là phần đó được <strong>giải thích ngay, mặc định bằng tiếng Việt</strong>, dựa trên
          tiêu đề page và văn bản xung quanh để hiểu đúng nghĩa. Chọn <Code>Dịch</Code> để dịch
          thay vì giải thích, và dùng menu quả địa cầu trên thẻ để đổi ngôn ngữ giữa{" "}
          <Code>English</Code> và <Code>Tiếng Việt</Code> - đổi ngôn ngữ sẽ làm lại thao tác đang
          xem. Câu trả lời được nhớ nên hỏi lại là có ngay, và mỗi lần chọn được tối đa 2.000 ký
          tự. Nhấn Escape hoặc nút đóng để tắt thẻ.
        </p>
        <Screenshot
          src="/help/ai-selection-button.png"
          alt="Một câu có vài từ được bôi đen và nút AI tròn nhỏ ở cuối phần bôi đen"
          caption="Bôi đen chữ, một nút AI nhỏ hiện ở cuối phần bôi đen."
        />
        <Screenshot
          src="/help/ai-selection-explain.png"
          alt="Thẻ giải thích mở cạnh phần bôi đen, có nút Explain và Translate, menu ngôn ngữ và câu trả lời ngắn"
          caption="Bấm vào để được giải thích ngay; chuyển sang Dịch hoặc đổi ngôn ngữ ngay trên thẻ này."
        />
        <p className="mt-3">
          <strong>Tạo page bằng AI</strong>: trong <Code>Create page</Code>, bấm{" "}
          <Code>Viết bằng AI</Code> (hoặc sau khi gõ vài chữ ở tab <Code>Tự viết</Code>, bấm{" "}
          <Code>Nhờ AI soạn</Code> để dùng chúng làm mô tả), chọn <Code>Chế độ hỏi</Code> (mặc định{" "}
          <Code>Đào sâu</Code> để hỏi từng câu theo nhánh, hoặc <Code>Nhanh</Code> để viết thẳng
          ngay) và <Code>Độ chi tiết</Code> (<Code>Gọn</Code>, <Code>Tiêu chuẩn</Code> hoặc{" "}
          <Code>Chi tiết</Code>), rồi mô tả page và bấm <Code>Tạo nội dung</Code>. Ở chế độ{" "}
          <Code>Đào sâu</Code>, AI tìm các page liên quan trong wiki rồi phỏng vấn từng câu một
          theo từng nhánh thiết kế, gắn nhãn gợi ý <Code>Khuyến nghị</Code> và tổng hợp{" "}
          <Code>Các ý đã chốt</Code> ở cột phải để bạn có thể sửa lại bất kỳ câu nào hoặc bấm{" "}
          <Code>Đủ rồi, viết ngay</Code> lúc nào cũng được. WikiHub soạn page đầy đủ theo đúng bộ
          định dạng của trình soạn thảo - mục lục tự động, tiêu đề, callout màu, khối toggle thu
          gọn, status badge, sơ đồ Mermaid, checklist, bảng và khối mã - tự điền tiêu đề nếu đang
          trống và cho phép bạn nhập yêu cầu <Code>Chỉnh sửa</Code> ngay dưới khung xem trước. Dòng
          ghi chú ở trên cùng cho biết page do AI tạo để người đọc biết cần kiểm tra lại. Chưa có
          gì được lưu cho đến khi bạn bấm <Code>Create page</Code>; dùng <Code>Tạo lại</Code> hoặc{" "}
          <Code>Chỉnh sửa</Code> để tinh chỉnh, <Code>Bỏ bản nháp</Code> để làm lại, và sau đó vẫn
          chỉnh sửa page thoải mái. Chỉ người được phép tạo page trong space mới dùng được. Khi chưa
          kết nối AI, tab này giải thích còn thiếu gì.
        </p>
        <Screenshot
          src="/help/ai-create-describe.png"
          alt="Hộp thoại Create page ở tab Write with AI, mô tả nhập bên trái và khung xem trước còn trống bên phải"
          caption="Create page, tab Write with AI: mô tả page ở bên trái; khung xem trước chờ ở bên phải."
        />
        <Screenshot
          src="/help/ai-create-questions.png"
          alt="AI hỏi một câu trắc nghiệm ở bên trái, các page tìm thấy trong wiki được liệt kê bên phải"
          caption="AI tìm trong wiki rồi hỏi vài câu, mỗi lần một câu. Rê chuột vào nút i của lựa chọn để xem chi tiết."
        />
        <Screenshot
          src="/help/ai-create-draft.png"
          alt="Bản nháp hoàn chỉnh trong khung xem trước, mở đầu bằng ghi chú page do AI tạo, câu trả lời đã được thêm vào mô tả"
          caption="Bản nháp hiện trong khung xem trước, kèm ghi chú AI ở trên cùng. Câu trả lời được thêm vào mô tả để bạn sửa và Tạo lại."
        />
        <p className="mt-3">
          <strong>Kết nối</strong> (System Administrator): mở{" "}
          <strong>Administration → Trợ lý AI</strong>. Trang là bảng các kết nối đã lưu - lưu được
          nhiều kết nối nhưng <strong>mỗi lúc chỉ một kết nối được bật</strong>.
        </p>
        <ul>
          <li>
            <strong>Thêm OpenAI Compatible</strong> mở một biểu mẫu: <Code>Tên</Code>,{" "}
            <Code>Địa chỉ endpoint</Code> của dịch vụ tương thích OpenAI bất kỳ, gồm cả đường dẫn
            phiên bản (ví dụ <Code>https://host/v1</Code>) và <Code>API key</Code>. Khi bạn bấm ra
            khỏi ô địa chỉ hoặc key, WikiHub tự kiểm tra kết nối và liệt kê các model dịch vụ cung
            cấp - hoặc bấm <Code>Fetch models</Code>. Chọn model sẽ dùng trong danh sách - model luôn
            được chọn từ những gì dịch vụ cung cấp, và nút <Code>Lưu</Code> chỉ bật khi kết nối
            kiểm tra thành công và đã chọn model. Chọn <Code>Đặt làm kết nối đang dùng</Code> để
            bật ngay.
          </li>
          <li>
            <strong>Tìm kiếm theo ý nghĩa</strong> (một mục riêng cạnh Quản lý key) tìm trang theo{" "}
            <strong>ý nghĩa</strong>, không chỉ theo từ. Đây là một thiết lập chung cho cả wiki, tách khỏi
            các provider chat, nên đổi provider đang dùng không bao giờ làm lập lại chỉ mục. Chọn nơi nội
            dung trang được chuyển thành vector: <Code>Provider AI đang dùng</Code> (nếu nó có model
            embedding), <Code>Endpoint khác</Code> (một địa chỉ tương thích OpenAI kèm key chỉ dùng cho
            embedding, dành cho provider không có) hoặc <Code>Tự host (Ollama)</Code>. Chỉ các model có thể
            tạo embedding mới được liệt kê, và <Code>Lưu</Code> kiểm tra nguồn thật sự tạo được embedding với
            model bạn chọn. WikiHub sẽ lập chỉ mục mọi trang ở nền, từng ít một, giữ chỉ mục cập nhật khi
            trang thay đổi và hiện tiến độ ngay trong mục này, kèm thời gian còn lại ước tính theo tốc độ
            của 15 phút gần nhất. Đổi model sẽ lập lại chỉ mục.{" "}
            <Code>Tạm dừng</Code>, cạnh thanh tiến độ, ngừng lập chỉ mục một lúc để giải phóng máy chủ (model
            tự host cũng được gỡ khỏi bộ nhớ); các trang đã lập chỉ mục vẫn tìm được theo ý nghĩa, và{" "}
            <Code>Tiếp tục</Code> chạy tiếp từ chỗ đã dừng. Để model ở{" "}
            <Code>Tắt</Code> thì chỉ dùng tìm kiếm từ khoá. Kết quả luôn theo quyền của người tìm. Chữ
            bên trong tệp đính kèm trang (Word, Excel, PDF, HTML...) cũng được đọc và lập chỉ mục; mục
            này hiện <Code>Tệp đính kèm: đã đọc ..., đang chờ ...</Code>, và <Code>Tạm dừng</Code> cũng
            dừng việc đọc tệp.
          </li>
          <li>
            <strong>Giới hạn sử dụng</strong> đặt mỗi người được gọi AI bao nhiêu lần một giờ, để một
            người dùng nhiều hay một script không dùng hết hạn mức của nhà cung cấp cho mọi người:{" "}
            <Code>Lượt gọi AI mỗi người</Code> (câu hỏi, chat, tóm tắt, trợ giúp viết; tra web có bộ
            đếm riêng cùng mức) và <Code>Lượt gọi khi dịch tài liệu mỗi người</Code> (dịch một tài liệu
            import cần nhiều lượt gọi nhỏ nên có hạn mức riêng). Để trống để dùng mặc định của máy chủ
            (60 và 1500 lượt mỗi giờ, trừ khi <Code>WIKIHUB_AI_RATE_LIMIT</Code> /{" "}
            <Code>WIKIHUB_AI_TRANSLATE_RATE_LIMIT</Code> đặt khác). Thay đổi có hiệu lực trong khoảng
            nửa phút; ai vượt giới hạn sẽ được báo chờ một lát.
          </li>
          <li>
            <strong>Câu hỏi chưa trả lời</strong> liệt kê những câu mọi người hỏi mà wiki chưa trả lời
            được, hoặc câu trả lời bị đánh dấu <Code>Không hữu ích</Code>, câu hỏi nhiều nhất ở trên,
            kèm người hỏi - xem <em>Câu hỏi chưa trả lời</em>.
          </li>
          <li>
            <strong>Trang liên quan (knowledge graph)</strong> giúp trợ lý trả lời đầy đủ hơn những câu
            hỏi cần nhiều trang. WikiHub tự tìm xem trang nào gắn với trang nào: trang liên kết tới trang
            khác, trang nhắc đúng tiêu đề của trang khác (không ai cần chèn link), trang có nội dung gần
            nghĩa (từ chỉ mục semantic search, không gọi thêm model nào), và vị trí trong cây trang. Việc này
            chạy ở nền mỗi phút và không bao giờ sửa nội dung trang. Trong <strong>Semantic search</strong>{" "}
            › phần chỉnh thông số, <Code>Số trang liên quan đưa vào câu trả lời</Code> cho trợ lý đọc thêm
            tối đa chừng ấy trang gắn với các trang tìm được (mặc định 2; đặt <Code>0</Code> để tắt). Các trang
            này chỉ dùng phần chỗ còn trống, nên không đẩy kết quả tìm kiếm ra, và chỉ lấy trang người hỏi
            được phép xem. <Code>Ngưỡng trang gần nghĩa</Code> quyết định hai trang phải giống nhau đến mức nào
            mới tính là gần nghĩa. Các bản sao của cùng một trang (ví dụ <Code>Tên trang (1)</Code>) chỉ được
            tính một lần, cả trong trang liên quan lẫn trong các trang tìm kiếm đưa cho trợ lý, nên một trang
            bị sao chép nhiều lần không chiếm hết chỗ của các trang khác.
          </li>
          <li>
            <strong>Ollama tự host</strong> chạy model embedding ngay trên máy chủ này khi provider của bạn
            không có. Mở <strong>Tìm kiếm theo ý nghĩa</strong>, chọn <Code>Tự host (Ollama)</Code>, chọn một
            model (<Code>bge-m3</Code> đa ngôn ngữ, hợp với tiếng Việt) rồi bấm{" "}
            <Code>Bật và tải về</Code>. Một card hiện từng bước - tải Ollama (khoảng 4 GB), khởi động, chờ
            nó phản hồi, tải model - kèm thanh tiến độ; bạn có thể rời trang và việc cài vẫn tiếp tục.
            Không có gì được cài hay chạy cho tới khi bạn bật, và <Code>Tắt</Code> sẽ dừng và gỡ nó nên
            giải phóng toàn bộ bộ nhớ (khoảng 1-2 GB khi lập chỉ mục, 0,8 GB lúc rảnh; giới hạn bởi{" "}
            <Code>WIKIHUB_OLLAMA_MEMORY_LIMIT</Code>, mặc định 3 GB). Danh sách model là một dropdown: mỗi model có thẻ <Code>đã tải</Code> hoặc{" "}
            <Code>chưa tải</Code>, dấu <Code>i</Code> bên cạnh cho biết model giỏi việc gì và nên chọn khi
            nào - chọn model chưa tải thì nút Save thành <Code>Download &amp; use</Code>. <Code>Cancel</Code>{" "}
            dừng việc tải và thẻ báo là đã huỷ cho tới khi bạn đóng ghi chú. Model đã tải nằm lại trên đĩa cho tới
            khi bạn chọn <Code>Xoá các model đã tải</Code>. Việc này cần dịch vụ{" "}
            <Code>ollama-controller</Code> nhỏ của WikiHub, thành phần duy nhất có quyền truy cập Docker: nó
            chỉ có thể bật và tắt đúng container này, không làm gì khác.
          </li>
          <li>
            Trong bảng, key luôn được che (ví dụ <Code>sk-adc2****297a</Code>). Key được lưu mã
            hoá, không hiển thị lại và không nằm trong bản sao lưu. <Code>Sửa</Code> để đổi một
            kết nối - để trống ô key để giữ key cũ.
            Cột <Code>Trạng thái</Code> hiện <Code>Working</Code> hoặc <Code>Failing</Code> theo lần
            kiểm tra gần nhất; WikiHub kiểm tra ngay khi lưu hoặc khi đổi địa chỉ/key, rồi kiểm tra
            lại mọi kết nối mỗi năm phút (<Code>Chưa kiểm tra</Code> chỉ tới lần kiểm tra đầu). Bấm tiêu đề cột để sắp xếp
            (bấm lần nữa để đảo chiều, lần thứ ba để về thứ tự đã lưu), gõ vào ô dưới tiêu đề để
            lọc theo tên, endpoint hoặc model, và dùng danh sách trạng thái để chỉ xem kết nối
            đang dùng, hoạt động, lỗi hoặc chưa kiểm tra. Bảng hiện mười kết nối mỗi trang.
          </li>
          <li>
            <strong>Khi lập chỉ mục theo ý nghĩa gặp sự cố</strong>, đọc log của worker:{" "}
            <Code>docker compose logs worker | grep search_index</Code>. Mỗi phút có xử lý đều
            kết thúc bằng một dòng <Code>search_index_pass</Code> - số trang và đoạn đã xong,{" "}
            <Code>embed_seconds</Code> (thời gian chờ dịch vụ AI), <Code>backlog_remaining</Code>{" "}
            (còn lại) và <Code>stopped</Code> (lý do kết thúc). Sự cố là một cảnh báo:{" "}
            <Code>search_index_paused</Code> kèm <Code>status</Code> HTTP và nội dung phản hồi của
            dịch vụ, <Code>ai_embedding_failed</Code> cho từng yêu cầu lỗi,{" "}
            <Code>ai_embedding_slow</Code> khi quá 10 giây, và <Code>search_slow</Code> (trong log
            backend) khi một lần tìm kiếm quá một giây. Nội dung trang, key và từ khoá người dùng
            tìm không bao giờ bị ghi log. Đặt <Code>WIKIHUB_LOG_LEVEL=DEBUG</Code> để xem thêm
            từng trang và từng yêu cầu.
          </li>
          <li>
            Nút nguồn đặt một kết nối thành <strong>Đang dùng</strong>; việc này tắt kết nối trước
            đó. Tắt kết nối đang dùng thì các thao tác AI tắt với mọi người.{" "}
            <Code>Kiểm tra ngay</Code> thử một kết nối đã lưu và ghi lại là{" "}
            <strong>Hoạt động</strong> hay <strong>Lỗi</strong>; <Code>Xoá</Code> xoá kết nối sau
            khi bạn xác nhận.
          </li>
        </ul>
        <p className="mt-3">
          <strong>Nhãn và page liên quan</strong>: mở <strong>Nhãn của page</strong> (nút thẻ dưới
          tiêu đề) rồi bấm <Code>Gợi ý nhãn và page liên quan</Code>. AI đọc page và đề xuất vài
          nhãn - ưu tiên các nhãn bạn đã dùng ở page khác, có đánh dấu - cùng danh sách các page
          cùng chủ đề đã có. Bấm một nhãn để thêm; bấm một page liên quan để mở ở tab mới. Sau khi
          lưu một lần sửa, một thông báo nhỏ cũng đề nghị việc này. Nhãn vẫn là riêng của tài khoản
          bạn, AI chỉ thấy các page bạn vốn đọc được, và câu trả lời được nhớ đến khi page thay
          đổi nên mở lại là có ngay.
        </p>
        <p className="mt-3">
          <strong>Skill</strong>: mở <strong>Quản lý skill</strong> để thấy mỗi skill AI một thẻ -{" "}
          <strong>Tóm tắt trang (TL;DR)</strong>, <strong>Tạo page bằng AI</strong>,{" "}
          <strong>Giải thích phần đã chọn</strong>, <strong>Dịch phần đã chọn</strong>,{" "}
          <strong>Trợ lý soạn thảo</strong> và <strong>Nhãn và page liên quan</strong>. Thẻ chỉ hiện
          tên, mô tả ngắn và cho biết skill đang dùng nội dung <strong>Mặc định</strong> hay{" "}
          <strong>Tuỳ chỉnh</strong>; bấm vào thẻ để đọc đầy đủ hướng dẫn, rồi <Code>Sửa</Code>{" "}
          để chỉnh, bắt đầu từ nội dung hiện tại thay vì viết lại từ đầu. Dùng{" "}
          <Code>Lưu skill</Code> để áp dụng hoặc <Code>Dùng mặc định</Code> để quay về nội dung có
          sẵn. Đây là nơi đặt giọng văn, bảng thuật ngữ hay quy ước đặt tên nhãn. WikiHub luôn tự
          thêm các phần cố định - định dạng câu trả lời, ngôn ngữ đích, quy tắc an toàn và, với
          page, định dạng trình soạn thảo hiểu được - nên sửa skill không làm hỏng tính năng. Nội
          dung tóm tắt có sẵn được viết cho người chưa từng xem page (phong cách chuyển thể từ
          skill mã nguồn mở tldr-skill, Apache-2.0). Hướng dẫn mới áp dụng cho câu trả lời kế
          tiếp, các bản đã lưu theo hướng dẫn cũ không được dùng lại.
        </p>
        <Screenshot
          src="/help/ai-admin-skills.png"
          alt="Quản lý skill với sáu thẻ: Tóm tắt trang, Tạo page bằng AI, Giải thích phần đã chọn, Dịch phần đã chọn, Trợ lý soạn thảo, và Nhãn và page liên quan"
          caption="Quản lý skill: mỗi tính năng AI một thẻ. Bấm vào thẻ để xem hoặc sửa hướng dẫn."
        />
        <Callout variant="tip" title="Nhẹ cho máy chủ">
          Mô hình chạy ở dịch vụ bạn kết nối, nên WikiHub chỉ gửi yêu cầu khi có người nhấn.
        </Callout>
      </>
    ),
  },
  {
    id: "admin-mail",
    title: "Hộp thư quản trị & Yêu cầu",
    category: "Administration",
    description:
      "Cho phép người không đăng nhập được xin tài khoản hoặc đặt lại mật khẩu từ quản trị viên, và đọc các yêu cầu đó ngay trong ứng dụng.",
    keywords: [
      "mail",
      "email",
      "smtp",
      "inbox",
      "hộp thư",
      "thông báo",
      "chuông",
      "yêu cầu",
      "mật khẩu",
      "hết hạn",
      "tài khoản",
      "liên hệ",
    ],
    body: (
      <>
        <p>
          Người chưa có tài khoản, hoặc quên mật khẩu, không thể đăng nhập để nhờ giúp đỡ.
          Liên kết <strong>Liên hệ quản trị viên</strong> trên trang đăng nhập cho họ một biểu
          mẫu ngắn (các ô có dấu * đỏ là bắt buộc: tên và email; nội dung không bắt buộc).
          WikiHub lưu yêu cầu, báo trên chuông cho <strong>mọi Quản trị hệ thống</strong>,
          hiển thị ở trang <strong>Yêu cầu</strong> của tất cả họ, và gửi mail tới các hộp thư
          quản trị.
        </p>
        <Callout variant="tip" title="Dùng chung cho mọi quản trị viên">
          Mọi Quản trị hệ thống đều thấy mọi yêu cầu và ai cũng có thể xử lý - ai thấy trước
          thì xử lý trước. Không cần hộp thư để xem hay xử lý yêu cầu: hộp thư chỉ quyết định
          email được gửi đi đâu. Khi một người đã xử lý xong, yêu cầu được đánh dấu đã giải
          quyết với tất cả, và thông báo trên chuông của những người khác tự tắt. Nếu chưa có
          hộp thư nào, yêu cầu vẫn đến trong app với nhãn <em>Chỉ trong app</em>; thông tin
          đăng nhập từ <em>Tạo tài khoản</em> / <em>Đặt lại mật khẩu</em> khi đó được hiện trên
          màn hình để bạn tự chuyển cho người dùng.
        </Callout>

        <p className="mt-3">
          <strong>Thiết lập hộp thư</strong> (Quản trị viên hệ thống): mở{" "}
          <strong>Administration → Hộp thư quản trị</strong> và chọn{" "}
          <strong>Thêm hộp thư</strong>.
        </p>
        <ul className="list-disc pl-5 space-y-2 text-sm">
          <li>
            <strong>Tài khoản quản trị</strong>: tài khoản sở hữu hộp thư này - email yêu cầu
            được gửi tới địa chỉ của nó và nó ký tên trên mail tài khoản đó gửi đi. Chỉ có thể
            gắn với Quản trị viên hệ thống, và mỗi tài khoản có một hộp thư. Nếu tài khoản đó bị
            vô hiệu hóa, hộp thư của nó tự động ngừng nhận yêu cầu. (Dù vậy mọi Quản trị hệ thống
            vẫn thấy các yêu cầu trong app.)
          </li>
          <li>
            <strong>Địa chỉ hộp thư</strong>, <strong>Tên người gửi</strong> và{" "}
            <strong>Nhà cung cấp</strong>: tên người gửi là tùy chọn, là tên hiển thị làm người
            gửi của các email yêu cầu trong ứng dụng thư của bạn (để trống sẽ hiện địa chỉ). Chọn
            Gmail hoặc Outlook để điền sẵn máy chủ, hoặc chọn <em>Khác</em> rồi tự nhập{" "}
            <strong>Máy chủ SMTP</strong>, <strong>Cổng</strong> và <strong>Bảo mật</strong>{" "}
            (STARTTLS thường là cổng 587, SSL/TLS là cổng 465). Mỗi hộp thư có cấu hình riêng.
          </li>
          <li>
            <strong>Tên đăng nhập</strong> và <strong>Mật khẩu</strong>: để trống tên đăng nhập
            để dùng địa chỉ hộp thư. Mật khẩu được lưu mã hóa và không bao giờ hiển thị lại. Khi
            bấm <strong>Lưu</strong>, WikiHub đăng nhập thử vào máy chủ mail bằng các thông tin
            này và chỉ lưu nếu thành công. Nếu không, sẽ không lưu gì và hộp thoại giải thích lỗi
            bằng lời dễ hiểu (câu trả lời gốc của máy chủ nằm trong <em>Chi tiết kỹ thuật</em>) để
            bạn sửa lại rồi thử tiếp. Gmail cần mật khẩu ứng dụng chứ không phải mật khẩu Google
            thông thường.
          </li>
        </ul>
        <p className="mt-2">
          Mỗi hộp thư tự gửi mail cho chính nó, nên với ba hộp thư, một yêu cầu đến sẽ tạo ba
          mail. Người gửi yêu cầu chỉ được báo có sự cố gửi mail khi <em>không hộp thư nào</em>{" "}
          liên lạc được.
        </p>
        <p className="mt-2 text-sm">
          Chỉ chính chủ hộp thư, hoặc quản trị viên cấp cao (built-in), mới có quyền sửa cấu
          hình, kiểm tra kết nối, đổi mật khẩu hay xoá hộp thư đó - một Quản trị viên hệ thống
          khác nhìn thấy nó trong danh sách nhưng các nút thao tác đều bị mờ đi (disabled), nên
          không xảy ra chuyện sửa nhầm hay cố tình phá hộp thư của người khác.
        </p>

        <p className="mt-3">
          <strong>Trạng thái</strong> trên trang Hộp thư quản trị:
        </p>
        <ul className="list-disc pl-5 space-y-2 text-sm">
          <li>
            <strong>Hoạt động</strong>: lần đăng nhập hoặc gửi gần nhất thành công.
          </li>
          <li>
            <strong>Cần mật khẩu mới</strong>: máy chủ mail từ chối mật khẩu, thường vì đã hết
            hạn.
          </li>
          <li>
            <strong>Không kết nối được</strong> / <strong>Lỗi máy chủ</strong>: không liên lạc
            được với máy chủ hoặc máy chủ từ chối thư. Không phải vấn đề mật khẩu.
          </li>
          <li>
            <strong>Đã tắt</strong> / <strong>Tài khoản bị vô hiệu</strong>: không nhận yêu
            cầu. Dùng nút nguồn để bật hoặc tắt một hộp thư.
          </li>
        </ul>

        <p className="mt-3">
          <strong>Khi mật khẩu hộp thư hết hạn.</strong> Nhiều nhà cung cấp mail bắt đổi mật
          khẩu vài tháng một lần. WikiHub đăng nhập vào mọi hộp thư đang bật mỗi giờ một lần.
          Khi máy chủ từ chối mật khẩu, chủ hộp thư sẽ thấy một thanh cảnh báo đỏ ở đầu mọi
          trang với nút <strong>Cập nhật mật khẩu</strong> (cũng có ở biểu tượng chìa khóa trên
          trang Hộp thư quản trị). Mật khẩu mới được thử với máy chủ mail trước khi lưu. Các
          quản trị viên khác không thấy thanh này - việc sửa là của chủ hộp thư.
        </p>

        <p className="mt-3">
          <strong>Pool hộp thư.</strong> Mọi hộp thư còn hoạt động trên trang này - được đánh dấu{" "}
          <strong>Trong pool</strong> bên cạnh trạng thái - đều có thể gửi thay cho quản trị viên
          chưa có hộp thư riêng. Các mail tự động nói ở trang này, cũng như ở{" "}
          <em>Người dùng</em> và tab <strong>Access</strong> của một space, vẫn được gửi dù người
          thực hiện thao tác chưa từng cấu hình hộp thư riêng (hoặc hộp thư của họ đang mất kết
          nối): WikiHub sẽ chuyển tiếp mail qua một hộp thư trong pool, được chọn tự động. Mail
          vẫn ký tên đúng người thực hiện thao tác, và khi ai đó bấm trả lời thì mail sẽ đến đúng
          người đó, không phải chủ hộp thư vừa chuyển tiếp hộ. Chỉ khi pool rỗng - không còn hộp
          thư nào trong hệ thống đang kết nối - thì mail mới thực sự không gửi được.
        </p>

        <p className="mt-3">
          <strong>Trang Yêu cầu và chuông thông báo.</strong> Tài khoản gắn với một hộp thư đang
          bật có mục <strong>Yêu cầu</strong> ngay dưới Trang chủ và Spaces trên thanh bên, kèm số yêu cầu chưa
          đọc. Mỗi yêu cầu mới cũng đến <strong>chuông</strong> trên thanh trên cùng như mọi
          thông báo khác (xem <em>Thông báo</em>).
        </p>
        <ul className="list-disc pl-5 space-y-2 text-sm">
          <li>
            Lọc theo <strong>Tất cả</strong>, <strong>Chưa đọc</strong>,{" "}
            <strong>Đang mở</strong> hoặc <strong>Đã xử lý</strong>; mỗi tab cho biết có bao nhiêu
            yêu cầu. Danh sách <strong>Loại yêu cầu</strong> thu hẹp về yêu cầu tạo tài khoản, đặt
            lại mật khẩu hoặc yêu cầu khác, và số trên các tab đổi theo. Dùng <strong>Số dòng</strong>{" "}
            và các mũi tên dưới bảng để chuyển trang. Mở một yêu cầu bằng{" "}
            <strong>Xem chi tiết</strong> sẽ đánh dấu đã đọc; <strong>Đánh dấu chưa đọc</strong>{" "}
            hoàn tác, và <strong>Đánh dấu tất cả đã đọc</strong> xử lý toàn bộ. Trạng thái đã
            đọc là của riêng bạn.
          </li>
          <li>
            <strong>Đánh dấu đã xử lý</strong> đóng yêu cầu cho tất cả những người nhận nó, để
            hai quản trị viên không trả lời cùng một người. <strong>Mở lại</strong> hoàn tác.
          </li>
          <li>
            Mỗi yêu cầu cho biết mail gửi tới hộp thư <em>của bạn</em> đã gửi được chưa. Yêu
            cầu luôn được lưu ở trang Yêu cầu, kể cả khi không gửi được mail.
          </li>
        </ul>

        <p className="mt-3">
          <strong>Xử lý yêu cầu.</strong> Với yêu cầu tạo tài khoản hoặc đặt lại mật khẩu, cửa sổ
          chi tiết có khung <strong>Xử lý yêu cầu này</strong> với hai cách làm:
        </p>
        <ul className="list-disc pl-5 space-y-2 text-sm">
          <li>
            <strong>Tự động.</strong> <em>Tự động tạo tài khoản</em> tạo tài khoản từ yêu cầu (vai
            trò Member, tên đăng nhập lấy từ địa chỉ email, mật khẩu tự sinh) và gửi tên đăng nhập
            cùng mật khẩu tới người gửi từ hộp thư của bạn. <em>Tự động đặt lại mật khẩu</em> đặt
            một mật khẩu tự sinh cho tài khoản mà yêu cầu nêu tên và gửi mail cho họ. Bạn được hỏi
            xác nhận trước, và yêu cầu được đánh dấu đã xử lý sau đó. Dù thế nào, kết quả cũng nằm
            sau nút <strong>Hiện thông tin</strong> với nút <strong>Sao chép</strong> cho tên đăng
            nhập và địa chỉ email - và nếu không gửi được mail thì có cả mật khẩu, chỉ hiện đúng
            một lần đó và không được lưu lại - để bạn chuyển cho họ bằng cách khác.
          </li>
          <li>
            <strong>Thủ công.</strong> <em>Tạo tài khoản thủ công</em> mở form Tạo người dùng quen
            thuộc với thông tin của người gửi đã điền sẵn; <em>Đặt mật khẩu thủ công</em> cho bạn
            tự chọn (hoặc tạo ngẫu nhiên) mật khẩu mới. WikiHub không gửi mail trong trường hợp
            này, và yêu cầu được đánh dấu đã xử lý khi bạn lưu.
          </li>
        </ul>
        <p className="mt-2 text-sm">
          Đặt lại tự động chỉ được đề nghị khi email trong yêu cầu đúng là email đang có trên tài
          khoản, để mật khẩu không bao giờ gửi tới một địa chỉ ai đó chỉ gõ vào. Nếu địa chỉ khác,
          tài khoản bị vô hiệu hóa, hoặc là quản trị viên bạn không quản lý được, khung sẽ nói lý
          do và chỉ còn cách thủ công. Yêu cầu đã xử lý thì không còn được đề nghị gì, nên không
          thể làm hai lần. Cả hai thao tác cần quyền <strong>Manage users</strong> và được ghi vào
          nhật ký kiểm toán của Người dùng.
        </p>

        <Callout variant="note" title="ĐỊA CHỈ MAIL CỦA NGƯỜI GỬI CHƯA ĐƯỢC XÁC MINH">
          Ai cũng có thể nhập bất kỳ địa chỉ mail nào vào biểu mẫu. Hãy coi nó là cách để trả
          lời, không phải bằng chứng về danh tính - hãy xác nhận danh tính trước khi tạo tài
          khoản hoặc đặt lại mật khẩu cho ai đó. Mật khẩu gửi qua mail chỉ là tạm thời: hãy nhắc
          họ đổi sau khi đăng nhập.
        </Callout>

        <p className="mt-3 text-sm">
          <strong>Giao diện của các email.</strong> Thông báo mà hộp thư của bạn gửi cho chính
          nó, và các thư cấp tài khoản hoặc mật khẩu cho người dùng, được trình bày theo màu và
          tên của workspace, có bản văn bản thuần cho các ứng dụng thư không hiển thị được, và
          kết thúc bằng chữ ký (với thư tài khoản và mật khẩu là tên và địa chỉ của chính bạn).
          Hãy đặt <Code>WIKIHUB_PUBLIC_URL</Code> (ví dụ <Code>https://wiki.example.com</Code>)
          để thư có nút <em>Mở Yêu cầu</em> hoặc <em>Đăng nhập</em>; để trống thì các nút
          đó đơn giản là không có.
        </p>

        <Callout variant="tip" title="GIỮ KHÓA MÃ HÓA ỔN ĐỊNH">
          Mật khẩu hộp thư được mã hóa bằng <Code>WIKIHUB_MAIL_ENCRYPTION_KEY</Code>, hoặc, khi
          để trống, bằng khóa suy ra từ <Code>WIKIHUB_SECRET_KEY</Code>. Nếu giá trị đó đổi,
          các mật khẩu đã lưu không đọc được nữa: các hộp thư sẽ hiện{" "}
          <strong>Cần mật khẩu mới</strong> và mỗi chủ hộp thư nhập lại mật khẩu của mình.
          Backend và worker phải dùng cùng một giá trị.
        </Callout>
      </>
    ),
  },
  {
    id: "seasonal-effects",
    title: "Hiệu ứng lễ hội & lịch ngày lễ",
    category: "Administration",
    description:
      "Trang trí thanh trên, sidebar và nền theo các ngày lễ Việt Nam và quốc tế - tự động hoặc bật tay.",
    keywords: [
      "hiệu ứng lễ hội",
      "seasonal",
      "ngày lễ",
      "tết",
      "giáng sinh",
      "halloween",
      "valentine",
      "phục sinh",
      "lễ tạ ơn",
      "trung thu",
      "trang trí",
      "lịch",
    ],
    body: (
      <>
        <p>
          <strong>Quản trị → Cài đặt → Hiệu ứng lễ hội</strong> thêm hoạ tiết vẽ tay lên thanh
          trên, hai bên lề trang và cả trang đăng nhập. Thanh trên có hoa văn chìm của dịp lễ,
          còn lời chúc cạnh logo được trang trí như một doodle ngày lễ: mỗi bên một hình nhỏ
          (hoa đào và hoa mai cho Tết, sao vàng cho Quốc khánh, bí ngô và dơi cho Halloween...).
          Khi bạn chuyển sang trang khác, một vệt sáng màu lễ quét ngang thanh trên, dẫn đầu là đường sáng,
          chuỗi đốm sao và chính hình trang trí đó. Sidebar giữ gọn, chỉ tô màu lễ cho mục
          trang đang mở. Hiệu ứng không che chữ hay nút bấm và tự tắt
          với người đã bật chế độ giảm chuyển động trên thiết bị.
        </p>
        <ul className="list-disc pl-5 space-y-2 text-sm">
          <li>
            <strong>Chế độ</strong>: <em>Tắt</em>, <em>Tự động</em> (bật theo ngày, xem bên
            dưới) hoặc <em>Thủ công</em> (giữ một gói hiệu ứng luôn bật). Ở chế độ Thủ công, bấm
            vào một gói để bật nó. Tab này không có nút Lưu: mọi thay đổi, kể cả các công tắc
            trong lịch ngày lễ và phần nhắc nhở, được lưu ngay khi bạn thực hiện.
          </li>
          <li>
            Bấm <strong>Xem thử</strong> trên thẻ của gói (hoặc trong khung{" "}
            <strong>Đang hiển thị</strong>) để mở cửa sổ có bản thu nhỏ của Trang chủ với đầy
            đủ hiệu ứng của gói mà không cần lưu; chuyển sang tab <strong>Trang đăng nhập</strong>{" "}
            để xem màn hình đăng nhập sẽ trông thế nào. Hỗ trợ cả giao diện Sáng và Tối.
          </li>
          <li>
            <strong>Lịch ngày lễ</strong>: hơn 35 ngày lễ Việt Nam và quốc tế có sẵn, gồm cả
            Dương lịch và Âm lịch (Tết, Giỗ Tổ, Trung Thu, Vu Lan...) cùng Lễ Phục sinh, Ngày
            của Mẹ, Ngày của Cha, Lễ Tạ ơn được tự tính mỗi năm. Mỗi ngày lễ có khung thời gian
            hiệu ứng, nhắc nhở và có thể tắt riêng. Bạn cũng thêm được sự kiện của riêng mình.
          </li>
          <li>
            <strong>Trùng thời gian</strong>: khi hai khung thời gian trùng nhau, ngày lễ nằm
            trên trong danh sách được ưu tiên.
          </li>
          <li>
            <strong>Nhắc nhở</strong>: quản trị viên nhận thông báo (và email nếu bật) trước
            ngày lễ vài ngày. Trong khoảng đó, lịch ngày lễ ở Trang chủ hiện ngày lễ kèm nút{" "}
            <strong>Bật ngay</strong> để bật hiệu ứng sớm.
          </li>
        </ul>
        <Callout variant="note" title="NGƯỜI DÙNG THẤY GÌ">
          Thay đổi hiện ra mà không cần tải lại trang: các trang đang mở cập nhật khi người dùng
          chuyển sang trang khác hoặc quay lại tab, còn các tab khác của bạn đổi ngay lập tức.
          Mọi người đều thấy hiệu ứng đang bật, kể cả ở trang đăng nhập trước khi đăng nhập:
          hạt rơi, dải trang trí trên thẻ đăng nhập, cảnh trang trí ở chân khung thương hiệu và
          lời chào ngày lễ. Trang chủ liệt kê các ngày lễ sắp tới kèm
          đôi nét về nguồn gốc của từng ngày.
        </Callout>
      </>
    ),
  },

  {
    id: "safe-operation",
    title: "Vận hành an toàn & Xử lý sự cố hệ thống",
    category: "Administration",
    description:
      "Ngăn mất dữ liệu, xử lý lỗi tải lên, và theo dõi các worker chạy nền.",
    keywords: ["security", "bảo mật", "troubleshooting", "xử lý sự cố", "failed", "upload", "tải lên", "access", "redis", "minio"],
    body: (
      <>
        <p>
          Các thực hành tốt nhất để duy trì sự ổn định của workspace và giải
          quyết các vấn đề kỹ thuật:
        </p>

        <ul className="list-disc pl-5 space-y-2 text-sm mt-2">
          <li>
            <strong>Vấn đề quyền truy cập & Quyền hạn</strong>: Nếu một người
            dùng không thể thấy một trang hoặc space, hãy kiểm tra{" "}
            <em>Space access</em>, giới hạn <em>Page access</em>, và tư cách
            thành viên nhóm - hoặc chỉ cần mở <strong>Effective
            permissions</strong> trong bảng Access của space cho người dùng đó và
            xem câu trả lời đã phân giải trực tiếp thay vì đối chiếu cả ba nguồn
            bằng tay.
          </li>
          <li>
            <strong>Lỗi tải lên</strong>: Kiểm tra giới hạn kích thước tệp và
            phần mở rộng được phép trong <strong>Settings</strong>. Đảm bảo
            object storage MinIO/S3 đang hoạt động khoẻ mạnh và phản hồi tốt.
          </li>
          <li>
            <strong>Lỗi Import Worker</strong>: Kiểm tra log tác vụ worker chạy
            nền, kết nối hàng đợi Redis, và dung lượng đĩa còn trống. Các kho lưu
            trữ đã quét có thể được tiếp tục từ bảng Backup.
          </li>
          <li>
            <strong>Tài liệu API</strong>: Quản trị viên có thể truy cập tài
            liệu OpenAPI / Swagger tương tác tại <Code>/docs</Code> và ReDoc tại{" "}
            <Code>/redoc</Code>.
          </li>
        </ul>

        <Callout variant="note" title="ĐẶT KỲ VỌNG ĐÚNG: NHỮNG GÌ WIKIHUB CHƯA LÀM">
          Ba thứ mọi người thường đi tìm nhưng chưa tồn tại trong bản build này,
          nên đáng để biết trước khi bạn đi tìm: không có mail mời tự động
          (tài khoản được tạo trực tiếp - xem <em>Quản lý người dùng & Nhóm</em>;
          người không đăng nhập được có thể gửi yêu cầu từ trang đăng nhập, và quản trị viên có
          thể trả lời từ trang Yêu cầu bằng cách tạo tài khoản và gửi mail thông tin đăng nhập, xem{" "}
          <em>Hộp thư quản trị & Yêu cầu</em>), không có cảnh báo theo dõi
          trang/@-mention (chuông báo về thay đổi quyền truy cập và tài khoản của chính bạn - với
          hoạt động của trang, thứ gần nhất là luồng hoạt động trên Home và Recently
          visited/worked on), và không có trình xem nhật ký kiểm
          toán trong ứng dụng (hành động của admin và việc giả lập tài khoản
          được ghi log phía server, nhưng chưa có nơi nào trong giao diện để
          duyệt log đó).
        </Callout>
      </>
    ),
  },
];
