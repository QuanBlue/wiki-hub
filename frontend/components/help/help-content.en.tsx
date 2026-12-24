import { Code, Kbd, Quote, Screenshot, Callout, type HelpSection } from "./help-ui";

export const sectionsEn: HelpSection[] = [
  // ---------------------------------------------------------------------------
  // WORKSPACE CATEGORY
  // ---------------------------------------------------------------------------
  {
    id: "getting-started",
    title: "Getting started & Navigation",
    category: "Workspace",
    description:
      "Sign in, master navigation rails, global search, and workspace shortcuts.",
    keywords: ["login", "search", "navigation", "home", "sidebar", "rail"],
    body: (
      <>
        <p>
          Welcome to <strong>WikiHub</strong> — the central documentation and team
          knowledge hub. To get started, sign in with your registered username or
          email address.
        </p>

        <Screenshot
          src="/help/getting-started-home.png"
          alt="The Home dashboard, with the left sidebar rail showing Home, Spaces, Favorite spaces, and Pinned pages"
          caption="Home, with the left sidebar rail underneath the search bar."
        />

        <Callout variant="tip" title="QUICK SEARCH SHORTCUT">
          Press <Kbd>Ctrl</Kbd> + <Kbd>K</Kbd> (or <Kbd>⌘</Kbd> + <Kbd>K</Kbd> on
          macOS) anywhere in the application to instantly open <strong>Global Search</strong>.
          Type keywords, space names, or page titles to jump directly to any document.
        </Callout>

        <Callout variant="note" title="WHAT SEARCH ACTUALLY MATCHES">
          Search looks for your words inside space names/keys/descriptions and page
          titles/content, ignores accents and capitals (<Code>giam sat</Code> finds{" "}
          <Code>Giám sát</Code>) and forgives small typos in titles. A{" "}
          <strong>name</strong> is found however you type its spacing and punctuation: for a
          space called <Code>dms1.0</Code>, any of <Code>dms1</Code>, <Code>DMs1</Code>,{" "}
          <Code>dms 1</Code>, <Code>dms_1</Code> or <Code>DMS10</Code> lists it (the closest
          spaces first, at most six), and the same goes for page titles. Search also lists{" "}
          <strong>People</strong>: type part of someone&apos;s name or username, with or
          without accents and in any order (<Code>quan nguyen</Code> finds{" "}
          <Code>Nguyễn Văn Quân</Code>), and press <Kbd>Enter</Kbd> to open their profile.
          Results are listed by <strong>name first</strong>: people, app pages, Help guides,
          spaces and pages whose title matches, then the pages that only mention your words
          under <strong>Found in page content</strong>. You can type a whole question, such as <Code>ip của Kestrel Atlas là bao nhiêu?</Code> - filler words
          are ignored. Rarer words count for more (in <Code>tài khoản cloud của nord</Code>{" "}
          the word <Code>nord</Code> decides), a match in the <strong>title</strong> counts
          extra, and a page is only listed if it covers most of what you typed. Common
          Vietnamese and English pairs are treated as the same word - <Code>tài khoản</Code>{" "}
          finds <Code>Account</Code>, <Code>cài đặt</Code> finds <Code>install</Code> - and
          the words found are highlighted in the results, with the passage that has them
          shown under the title. If an administrator has set an{" "}
          <strong>Semantic search</strong> (see AI assistant), search also finds pages by{" "}
          <strong>meaning</strong>, even when they share none of your words. It also searches
          attachment filenames and attachment text (PDF, Word, Excel, PowerPoint, HTML, text),
          and only ever shows results you have permission to see.
          Search also lists <strong>app pages</strong> under <strong>Go to</strong> and the closest <strong>Help guides</strong> - type{" "}
          <Code>change password</Code> to jump to your account&apos;s password form, or{" "}
          <Code>manage users</Code> for Administration &gt; Users. Start with <Code>:</Code> for commands: <Code>:help</Code> opens this guide (add words, as in <Code>:help change password</Code>, to search the guides), <Code>:present</Code> turns the current page into a full-screen slide presentation, <Code>:account</Code>, <Code>:password</Code>, <Code>:users</Code>, <Code>:chat</Code>, and <Code>:ask your question</Code> for an AI answer. Administration shortcuts
          only appear if your account may open them.
        </Callout>

        <p className="mt-3">
          <strong>Key Interface Regions:</strong>
        </p>
        <ul className="list-disc pl-5 space-y-2 text-sm">
          <li>
            <strong>Top Navigation Bar</strong>: the search pill (opens the same{" "}
            <Kbd>Ctrl</Kbd>+<Kbd>K</Kbd> modal), a <strong>Help</strong> link (book
            icon, takes you here: type to find a guide, or ask a whole question and press{" "}
            <Kbd>Enter</Kbd> for an answer from these guides by the AI assistant, with the guides
            to read next), a <strong>notification bell</strong> (what has
            happened to you - see <em>Notifications</em>), the Light/Dark theme toggle, and
            your user menu.
          </li>
          <li>
            <strong>Left Sidebar Rail</strong>: <strong>Home</strong> and{" "}
            <strong>Spaces</strong> (plus <strong>Requests</strong> for accounts linked to an
            admin mailbox), then your <strong>Most visited</strong> spaces -
            an automatic, server-ranked list based on which spaces you actually open,
            not a manually pinned one - and, for admins, an{" "}
            <strong>Administration</strong> section.
          </li>
          <li>
            <strong>Sidebar Collapse</strong>: click the collapse/expand button, or
            drag the sidebar&apos;s right edge past its minimum width, to shrink it to
            icons-only. Your preference is remembered on this device.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: "keyboard-shortcuts",
    title: "Keyboard Shortcuts Reference",
    category: "Workspace",
    description:
      "Every keyboard shortcut WikiHub actually recognises, in one place.",
    keywords: ["keyboard", "shortcut", "hotkey", "ctrl", "cmd", "escape"],
    body: (
      <>
        <p>
          There is no command palette beyond Search - just this set. The ones marked{" "}
          <strong>Rebindable</strong> are defaults you can change; see{" "}
          <em>Customising Keyboard Shortcuts</em> under <strong>Account</strong>.
        </p>

        <div className="border-border bg-surface mt-3 overflow-hidden rounded-lg border shadow-xs">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-border bg-surface-sunken border-b font-semibold">
                <th className="p-2.5 w-40">Shortcut</th>
                <th className="p-2.5">Where &amp; what it does</th>
                <th className="p-2.5 w-24">Rebindable</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              <tr className="hover:bg-surface-hover">
                <td className="p-2.5"><Kbd>Ctrl</Kbd>/<Kbd>⌘</Kbd> + <Kbd>K</Kbd></td>
                <td className="p-2.5">Anywhere - opens or closes Global Search. Then <Kbd>↑</Kbd>/<Kbd>↓</Kbd> to move the selection, <Kbd>Enter</Kbd> to open it, <Kbd>Esc</Kbd> to close.</td>
                <td className="p-2.5">Yes</td>
              </tr>
              <tr className="hover:bg-surface-hover">
                <td className="p-2.5"><Kbd>Ctrl</Kbd>/<Kbd>⌘</Kbd> + <Kbd>F</Kbd></td>
                <td className="p-2.5">A second way to open Global Search, in place of the browser&apos;s own find bar. Inside a text or code attachment preview it focuses that preview&apos;s own <strong>Search content</strong> box instead, so you can search the file you are looking at.</td>
                <td className="p-2.5">Yes</td>
              </tr>
              <tr className="hover:bg-surface-hover">
                <td className="p-2.5"><Kbd>Ctrl</Kbd>/<Kbd>⌘</Kbd> + <Kbd>S</Kbd></td>
                <td className="p-2.5">While editing a page - saves immediately, intercepting the browser&apos;s own Save-page dialog.</td>
                <td className="p-2.5">Yes</td>
              </tr>
              <tr className="hover:bg-surface-hover">
                <td className="p-2.5"><Kbd>Ctrl</Kbd>/<Kbd>⌘</Kbd> + <Kbd>R</Kbd></td>
                <td className="p-2.5">While editing - intercepted to ask <em>&ldquo;Reload site?&rdquo;</em> instead of silently discarding unsaved changes.</td>
                <td className="p-2.5">Yes</td>
              </tr>
              <tr className="hover:bg-surface-hover">
                <td className="p-2.5"><Kbd>Ctrl</Kbd>/<Kbd>⌘</Kbd> + <Kbd>Alt</Kbd> + <Kbd>P</Kbd></td>
                <td className="p-2.5">While viewing a page or a public shared document - opens <strong>Slide Presentation Mode</strong> with automatic layouts, laser pointer (<Kbd>L</Kbd>), annotation pen (<Kbd>D</Kbd>), overview grid (<Kbd>G</Kbd>), step-by-step bullet reveal (<Kbd>B</Kbd>), and speaker notes (<Kbd>N</Kbd>).</td>
                <td className="p-2.5">Yes</td>
              </tr>
              <tr className="hover:bg-surface-hover">
                <td className="p-2.5"><Kbd>Space</Kbd></td>
                <td className="p-2.5">In a video attachment preview - plays or pauses, from anywhere in the preview rather than only while the player itself has focus. Ignored while a button or text field is focused, so it never steals the key from something else.</td>
                <td className="p-2.5">Yes</td>
              </tr>
              <tr className="hover:bg-surface-hover">
                <td className="p-2.5"><Kbd>/</Kbd></td>
                <td className="p-2.5">Start of an empty line in the editor - opens the slash command menu (see <em>Slash Commands</em>).</td>
                <td className="p-2.5">No</td>
              </tr>
              <tr className="hover:bg-surface-hover">
                <td className="p-2.5"><Kbd>←</Kbd> / <Kbd>→</Kbd></td>
                <td className="p-2.5">In a PowerPoint attachment preview - previous/next slide (works both inside and outside fullscreen Present mode).</td>
                <td className="p-2.5">No</td>
              </tr>
              <tr className="hover:bg-surface-hover">
                <td className="p-2.5"><Kbd>Esc</Kbd></td>
                <td className="p-2.5">Closes the currently focused overlay - a dialog, the mobile sidebar drawer, or (checked first) just the PowerPoint slideshow without closing its parent attachment window.</td>
                <td className="p-2.5">No</td>
              </tr>
            </tbody>
          </table>
        </div>
      </>
    ),
  },
  {
    id: "spaces",
    title: "Spaces, Access Rights & Roles",
    category: "Workspace",
    description:
      "Create team spaces, assign roles, manage visibility, and pin favorites.",
    keywords: [
      "favourite",
      "favorite",
      "members",
      "visibility",
      "archive",
      "layers",
      "permissions",
      "roles",
    ],
    body: (
      <>
        <p>
          A <strong>Space</strong> is a dedicated knowledge container for a specific
          team, department, or project. Every page in WikiHub belongs to a space.
        </p>

        <Screenshot
          src="/help/spaces-directory.png"
          alt="The Spaces directory, filtered by a search query, showing each space's owner, creation date, visibility, member and group counts, and an Edit button"
          caption="The Spaces directory - search, tabs for All/Favorite/Own, and an Edit button per row."
        />

        <Quote>
          &ldquo;Spaces keep team documentation organized and isolated with custom
          access rules, member permissions, and unique space keys.&rdquo;
        </Quote>

        <p className="mt-4 font-semibold text-foreground">
          Space Management Capabilities:
        </p>
        <ol className="list-decimal pl-5 space-y-2 text-sm">
          <li>
            <strong>Creating a Space</strong>: Users with space-creation rights can
            click <strong>Create Space</strong> in the Spaces directory. Specify a
            unique <strong>Space Key</strong> (e.g., <Code>ENG</Code>,{" "}
            <Code>PRODUCT</Code>), space name, description, and custom emoji or
            vector icon.
          </li>
          <li>
            <strong>Space Visibility</strong> (set from{" "}
            <strong>Edit space &gt; Access &amp; Permissions</strong>):
            <ul className="list-disc pl-5 mt-1 space-y-1">
              <li>
                <strong className="text-success">Open</strong>: every signed-in user
                gets full read <em>and</em> write access automatically -{" "}
                <Code>View</Code>, <Code>Add/Edit</Code>, <Code>Delete</Code>,{" "}
                <Code>Delete own</Code> and <Code>Move</Code> - with no need to grant
                anyone anything individually. The two permissions that could
                reconfigure the space itself, <Code>Admin</Code> and{" "}
                <Code>Restrictions</Code>, are never handed out for free in either
                mode - only a space Owner or someone explicitly promoted holds them.
              </li>
              <li>
                <strong className="text-danger">Restricted</strong>: nobody has
                anything by default - the permission tables below become the sole
                source of who can view, edit, delete, or move anything.
              </li>
            </ul>
            Switching between the two is immediate and non-destructive: a
            Restricted space&apos;s permission tables stay exactly as configured while
            the space is Open, so flipping back and forth never means rebuilding
            them from scratch.
          </li>
          <li>
            <strong>Space Owner</strong>: every space always has at least one Owner
            (the creator, by default) - a protected Administrator that cannot be
            removed down to zero, so a space can never end up with nobody able to
            manage it no matter what happens to the permission tables below. Manage
            the list from <strong>Edit space &gt; General</strong>; only an existing
            Owner can add or remove another one. A space can have several Owners at
            once, and each one bypasses every page-level restriction the same way a{" "}
            <Code>Admin</Code> grant does.
          </li>
          <li>
            <strong>Per-user &amp; per-group permissions</strong>: instead of a fixed
            list of named roles, WikiHub grants specific capabilities directly to a
            user or a group - <Code>View</Code>, <Code>Add/Edit</Code>,{" "}
            <Code>Delete</Code>, <Code>Delete own</Code>, <Code>Restrictions</Code>,{" "}
            <Code>Move</Code>, and <Code>Admin</Code> - from a space&apos;s own{" "}
            <strong>Edit space &gt; Access &amp; Permissions</strong> tab, or from{" "}
            <strong>Administration &gt; Spaces</strong> (see{" "}
            <em>Space Access &amp; Effective Permissions</em> for the full picture,
            including how to check any one person&apos;s resolved access). Exporting a
            page follows <Code>View</Code> automatically, with no separate grant to
            hand out. While the space is Open, the tables show <Code>All</Code>{" "}
            instead of a checkbox for the five permissions Open already grants
            everyone - <Code>Admin</Code> and <Code>Restrictions</Code> stay live
            checkboxes regardless of mode, since those are the only way anyone
            becomes an Admin or narrows who can restrict a page.
          </li>
          <li>
            <strong>A direct grant overrides a group&apos;s, not adds to it</strong>:
            groups you belong to combine with each other as usual, but the moment a
            user has their <em>own</em> row on a space, that row alone decides
            everything for them - group membership stops contributing anything
            beyond it. This is how one member of an otherwise broad group (say,
            everyone with <Code>Add/Edit</Code>) can be narrowed to{" "}
            <Code>View</Code> only, by giving that person their own smaller row.
            <Code>Admin</Code> is the one exception: a group&apos;s{" "}
            <Code>Admin</Code> grant always still applies, so a space can never
            end up locked with no administrator reachable.
          </li>
          <li>
            <strong>Editing a space</strong>: click <strong>Edit space</strong>{" "}
            (pencil icon in the space sidebar footer, admins only) for three tabs:{" "}
            <strong>General</strong> (name, Space Owner, and an optional per-space
            attachment-size limit that overrides the workspace default),{" "}
            <strong>Access &amp; Permissions</strong> (General access plus the
            tables above), and <strong>Space settings &amp; Danger zone</strong>{" "}
            (Archive/Restore the space, or permanently Delete it - permanent
            deletion is only available from <strong>Administration &gt; Spaces</strong>,
            not here).
          </li>
          <li>
            <strong>Favouriting</strong>: Click the <Code>★ Star</Code> icon on a
            space&apos;s header to add it to your favourites. Favourited spaces show up
            under <strong>My favorite spaces</strong> on the Home page, and under the{" "}
            <strong>Favorite</strong> tab of the Spaces directory (
            <Code>/spaces?tab=starred</Code>). The directory&apos;s own{" "}
            <strong>Own</strong> tab is different - it lists spaces
            <em> you own</em> (see Space Owner above), not ones you have starred.
            <br />
            The sidebar&apos;s own <strong>Most visited</strong> list is separate and
            automatic - it ranks whichever spaces you actually open most, independent of
            what you&apos;ve starred.
          </li>
        </ol>
      </>
    ),
  },
  {
    id: "search-modes-history",
    title: "Exact search, regex search and your search history",
    category: "Workspace",
    description:
      "Choose how a search reads what you type - Smart, Exact or Regex - and go back to past searches with the results they found.",
    keywords: [
      "search",
      "exact",
      "phrase",
      "regex",
      "regular expression",
      "match case",
      "whole word",
      "search history",
      "pin",
      "tìm kiếm",
    ],
    body: (
      <>
        <p>
          Under the search box (<Kbd>Ctrl+K</Kbd>) and on the <Code>/search</Code> page there are three
          modes:
        </p>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>
            <strong>Smart</strong> (the default): finds the ideas in what you type - accents, capitals and
            word order don&apos;t matter, synonyms and meaning count.
          </li>
          <li>
            <strong>Exact</strong>: finds the phrase exactly as typed, accents included (
            <Code>tài khoản</Code> does not match <Code>tai khoan</Code>), words in that order, and special
            characters such as <Code>.</Code> or <Code>*</Code> are plain text. Use it for error codes,
            config keys or a quote.
          </li>
          <li>
            <strong>Regex</strong>: a regular expression, e.g. <Code>INC-\d{"{5}"}</Code> for every
            five-digit incident number, or <Code>\bVPN\b</Code> for the word VPN on its own.{" "}
            <Code>\d \w \s</Code>, <Code>[a-z]</Code>, <Code>(a|b)</Code>, <Code>{"{n,m}"}</Code>,{" "}
            <Code>^ $</Code> and lookahead work. An invalid expression, or one that matches empty text, is
            reported straight away; a very heavy one is stopped after a few seconds.
          </li>
        </ul>
        <p className="mt-2">
          Exact and Regex add two switches: <Kbd>Aa</Kbd> makes capitals matter and <Kbd>ab</Kbd> matches
          whole words only (not inside a longer word). Both modes search page titles, page text (not its
          HTML), the text of attached files, space names and member names; each page shows how many times
          it matches, with the matches highlighted. The mode you pick is remembered.
        </p>
        <p className="mt-2">
          <strong>The search page</strong>: choose <Code>All results</Code> in the search box (or press{" "}
          <Kbd>Alt+Enter</Kbd>) to open <Code>/search</Code>, with a space filter, up to 100 pages and{" "}
          <Code>Show more</Code>.
        </p>
        <p className="mt-2">
          <strong>Search history</strong> is kept with your account (it follows you to any device) when you
          actually search - press Enter, open a result or search on the <Code>/search</Code> page - not on
          every keystroke. Each entry keeps the query, mode, filter and the results found at the time:
        </p>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>
            Click an entry in the <Code>Search history</Code> column to read its saved results;{" "}
            <Code>Run again</Code> searches today&apos;s content. Running the same search again updates its
            entry instead of adding a new one.
          </li>
          <li>
            <strong>Pin</strong> a search to keep it; only the latest 100 unpinned searches are kept.{" "}
            <Code>Clear</Code> removes every unpinned entry (after asking).
          </li>
          <li>
            Only you see your history. Saved results still follow today&apos;s permissions: a page since
            deleted, or that you can no longer open, is hidden from the snapshot.
          </li>
          <li>With the search box empty, your recent searches are listed below it to pick again.</li>
        </ul>
      </>
    ),
  },
  {
    id: "ask-ai-from-search",
    title: "Ask AI from search",
    category: "Workspace",
    description: "Ask a question in the search box and get an answer written from your wiki pages, with the pages it used.",
    keywords: ["ai", "ask", "question", "answer", "search", "sources", "citation", "assistant"],
    body: (
      <>
        <p>
          Quick search can answer a question, not only list pages. Open search (<Kbd>Ctrl+K</Kbd> or
          the search bar), type a question such as <Code>what is the IP of the DMS SaaS system?</Code>
          and click <Code>Ask AI</Code> at the top of the results, or press <Kbd>Ctrl+Enter</Kbd>.
          Plain <Kbd>Enter</Kbd> still opens the highlighted result. The row only appears when an
          administrator has connected an AI endpoint and the question is at least two characters.
        </p>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>
            <strong>The answer</strong> is short and every statement carries a numbered mark such as{" "}
            <Code>1</Code>. Click a mark to open the page it came from. A list of several things
            (systems with their addresses, accounts, servers) comes back as a table. Under the
            answer, <Code>Sources</Code> lists the pages the marks stand for, one line each - hover a
            row to see the part of the page that was read. <Code>Also read</Code> is folded away
            below it and lists pages that were only looked at, never cited, so they cannot be taken
            for sources.
          </li>
          <li>
            <strong>Going back</strong>: <Code>Results</Code> or <Kbd>Esc</Kbd> returns to the normal
            results (a second <Kbd>Esc</Kbd> closes search). Changing the question leaves the answer,
            because it belongs to the question it was written for.
          </li>
          <li>
            <strong>What it reads</strong>: only pages you can open. Page and space permissions apply
            exactly as in normal search, so a restricted page is never read on your behalf.
            Passwords, tokens and keys are replaced with <Code>[hidden]</Code> before the AI reads
            them and again in what it writes - open the source page to see them yourself.
          </li>
          <li>
            <strong>When there is no answer</strong>, it says so and offers the pages that may help.
            WikiHub never shows an answer it cannot tie to a page: a reply with no valid page mark is
            discarded.
          </li>
          <li>
            <strong>Cost</strong>: a question uses the same hourly limit as the other AI features.
            Asking the same thing again within an hour, while the pages are unchanged, is served from a
            saved copy and costs nothing. A question that matches no page never reaches the model.
            Administrators see these under <Code>Questions answered</Code> in the AI usage statistics.
          </li>
        </ul>
        <Callout>
          The AI can misread a page. Open the sources before you rely on an answer for something that
          matters.
        </Callout>
      </>
    ),
  },
  {
    id: "chat-with-ai",
    title: "Chat with the AI assistant",
    category: "Workspace",
    description: "A chat panel on every page: ask, follow up, and see which wiki pages or web pages each answer comes from.",
    keywords: ["ai", "chat", "assistant", "question", "follow-up", "sources", "web search", "general knowledge"],
    body: (
      <>
        <p>
          When an administrator has connected an AI endpoint, a <Code>Chat with AI</Code> button (a
          sparkle icon) appears in the top bar of every page, next to the notifications. It opens a panel on the right where you
          can ask a question and keep asking: a follow-up such as <Code>and its address?</Code> is
          understood from the earlier messages. The reply appears word by word, and{" "}
          <Kbd>Enter</Kbd> sends (<Kbd>Shift+Enter</Kbd> starts a new line).
        </p>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>
            <strong>Sizing</strong>: drag the left edge of the panel to make it wider or narrower
            (double-click the edge to reset it), use the expand button for the whole page, or use the
            arrow keys on the edge. In a wide panel the list of chats can be made wider or narrower
            the same way, by its right edge. Both widths are remembered in this browser. Clicking
            outside the panel puts it away; your conversation stays.
          </li>
          <li>
            <strong>Where answers come from</strong>: first your wiki, with numbered marks such as{" "}
            <Code>1</Code> that open the page and a <Code>Sources</Code> list, exactly as in search.
            Facts about your own systems, accounts and people come from the wiki only.
          </li>
          <li>
            <strong>The internet</strong>: if an administrator turned on web search, the chat may look up
            a public, technical question the wiki does not cover. You see{" "}
            <Code>Searching the web for ...</Code> with the exact query, and the answer lists the pages
            under <Code>From the web</Code> with marks such as <Code>w1</Code>, which open in a new tab.
            Only that short query leaves WikiHub - never a wiki page - and addresses, e-mails and
            internal host names are removed from it first. If the search service finds nothing, or
            only pages about something else (the free one behind a gateway sometimes does), WikiHub
            tries free sources that need no key - the open web (Bing, DuckDuckGo), Google News
            headlines and Wikipedia - and reads the text of the pages it finds, again sending only
            that short query.
          </li>
          <li>
            <strong>Follow-ups and numbers</strong>: earlier messages count as context, so{" "}
            <Code>I am in Cam Ranh</Code> after <Code>what is the weather today?</Code> is understood.
            When a question lacks something it depends on (a city), the assistant asks first. For the
            weather it reads real measurements (temperature, humidity, wind, chance of rain) and
            names the source; for other questions it also reads the text of the top web pages, not
            only their descriptions, so figures on them can be quoted. Pages are only fetched from
            public addresses.
          </li>
          <li>
            <strong>General knowledge</strong>: only for a greeting, simple arithmetic or the
            definition of a general concept, the AI may answer from its own knowledge. Such an answer
            is always marked <Code>Not checked against your wiki or any web page</Code>; treat it as a
            hint. It never answers from memory about a particular company, person, product or event,
            nor gives a list, name, figure or date that way.
          </li>
          <li>
            <strong>Nothing made up</strong>: every fact, list item, number and example in an answer
            must be written in a cited source. A list the sources give only part of is not completed:
            the answer gives the items found and says the rest are missing. When a web page is long,
            the assistant reads the part that bears on the question first and reads on through the
            page when that part does not hold the whole answer. When nothing answers the question,
            it says plainly that it could not find it and suggests where to look (other words to ask
            with, the kind of page or team that would know) instead of guessing.
          </li>
          <li>
            <strong>Explain or translate</strong>: select a word, phrase or sentence in a question or
            an answer and the small AI button appears at the end of it, as on a page. It explains the
            words (in Vietnamese by default) or translates them; the globe button switches the
            language. Nothing is sent until you choose, and asking again is free.
          </li>
          <li>
            <strong>It knows your account.</strong> Ask <Code>which spaces can I open?</Code>,{" "}
            <Code>what is my role in OPS?</Code>, <Code>how do I change my password?</Code> or{" "}
            <Code>why can&apos;t I see a page?</Code> and it answers from your own spaces,
            roles and permissions and from how WikiHub works, with buttons under the answer that
            open the page you need (Spaces, your account, the user guide - and, for
            administrators, the matching Administration page). It only ever reads your own
            account, and shows administration buttons only to people who may open them.
          </li>
          <li>
            <strong>It can do things for you.</strong> Ask <Code>create a space called abc and
            write a Prometheus guide in it</Code> and it shows a short plan - for example{" "}
            <Code>Create space &quot;abc&quot;</Code>, then <Code>Write the page &quot;Prometheus
            guide&quot;</Code> (the page is drafted by AI) - with <Code>Confirm and run</Code> and{" "}
            <Code>Cancel</Code>. Nothing changes until you confirm, and it runs with your own
            permissions: what you could not do by hand it will not do, and a step you are not
            allowed to take is listed as not offered. It can create spaces and pages, add someone
            to a space with a role, and star a space. Each finished step has an{" "}
            <Code>Open</Code> link. If a step fails, the ones after it are not run.
          </li>
          <li>
            <strong>It reads this guide.</strong> Questions about how WikiHub works (backups,
            permissions, uploads, shortcuts...) are answered from the sections of this Help page.
            If the feature belongs to administrators and you are not one, it says so and who to
            ask.
          </li>
          <li>
            <strong>It decides where to look.</strong> When the internet is allowed, a question
            about now or the news (today, yesterday, a date, prices, weather) or one your wiki does
            not clearly hold is sent to the web before an answer is written; questions about your
            own wiki and your account are answered from them. A reply that came to nothing gets a
            second look, and the choice for a question is kept for ten minutes, so asking again goes
            the same way.
          </li>
          <li>
            <strong>Tokens.</strong> The faint line at the end of an answer says how many tokens
            the AI read (<em>in</em>) and wrote (<em>out</em>) for it, when the AI service reports
            them.
          </li>
          <li>
            <strong>How much detail.</strong> Under the box, choose <Code>Brief</Code> (the answer
            and its key details in a few points), <Code>Balanced</Code> (a full answer with steps,
            values, reasons and conditions) or <Code>Detailed</Code> (a long write-up: background,
            every step, examples, limits and what to do when it fails). An answer is only as long as
            the pages it comes from allow, and a longer one takes longer to write. The choice is kept
            in this browser and applies to the next question; to see an earlier answer at another
            level, change it and press <Code>Answer again</Code> on the question.
          </li>
          <li>
            <strong>Easier to read.</strong> Answers are laid out to be scanned: the answer in a bold
            first sentence, steps as a numbered list, a table when several things have several facts
            each, <Code>code</Code> for what to type, <em>italics</em> for a term, a quote for words
            taken from a page, coloured notes (Tip, Warning, Important, Note) for what must not be
            missed, and a highlighter on the one value that matters. Colour is kept for those; the
            rest is plain.
          </li>
          <li>
            <strong>It stays open.</strong> The panel stays open when you go to another page - also
            through the buttons it shows - and with your conversation in it. It closes only when you
            click outside it, press <Kbd>Esc</Kbd> in it or use the X.
          </li>
          <li>
            <strong>Earlier questions.</strong> In the box, press <Kbd>↑</Kbd> to bring back the
            question you asked before, again for the one before that, and <Kbd>↓</Kbd> to come
            forward - back to what you were typing. The cursor goes to the end, so you can change
            it and send it. In a question of several lines the arrows move inside the text.
          </li>
          <li>
            <strong>Chats.</strong> Each subject can have a chat of its own. <Code>New chat</Code>{" "}
            starts one (<Kbd>Ctrl+Shift+O</Kbd> inside the panel) and the earlier ones stay in the
            list: beside the conversation in a wide panel, otherwise behind the button at the top
            left, with the latest ones under the chat&apos;s name. <Code>Hide chats</Code> folds the
            list beside the conversation into a narrow strip that still starts, searches and shows
            chats; on a narrow panel, close the list or swipe it to the left. A chat is named after
            its first question until the AI gives it a short name (this counts against your AI
            limit); rename it yourself by clicking its name at the top of a wide panel, with{" "}
            <Code>Rename this chat</Code> under the name in a narrow one, or with <Code>⋯</Code> or{" "}
            <Kbd>F2</Kbd> in the list, and your name is never replaced. Pin a chat to keep it at the
            top. <Code>⋯</Code> also has <Code>Export to a file</Code> for that chat. What you have
            typed but not sent, and the files waiting in the box, stay with the chat they were put
            in. <Code>⋯</Code> or <Kbd>Delete</Kbd> removes a chat and
            everything in it, after you confirm. <Code>Search chats</Code> (<Kbd>Ctrl+K</Kbd> while
            the list is shown) looks through names and everything said, with or without accents,
            and opens the chat at the message found. You can open another chat while an answer is
            being written; a dot marks the one with a new answer.
          </li>
          <li>
            <strong>Memory of a long chat.</strong> The AI reads the latest messages with each
            question. In a long chat the older ones are summarized automatically (this also counts
            against your AI limit), and a line <Code>Earlier messages summarized for context</Code>{" "}
            marks where; press it to read what is remembered.
          </li>
          <li>
            <strong>Several questions in a row.</strong> You need not wait for a reply: keep typing
            and press <Kbd>Enter</Kbd>. While there are words in the box, the <Code>Stop</Code>{" "}
            button is a send button; empty the box to stop the reply. Up to 10 questions wait above
            the box and go one by one as the replies arrive, in their own chat even if you open
            another. The <Code>×</Code> takes one out. After you press <Code>Stop</Code>, after a
            failed reply or after reloading the page they are held until you press{" "}
            <Code>Send now</Code>. Each one counts against your AI limit when it is sent.
          </li>
          <li>
            <strong>Where chats are kept.</strong> Only in this browser, for your account - not on
            the server, so another computer or browser does not show them. They are stored encrypted
            with a key that is given only to you while you are signed in: after you sign out, someone
            looking into the browser cannot read them (names of attached files and unsent words
            included). On a plain <Code>http</Code> address the network itself is not protected, and
            an exported file is not encrypted. If an administrator changes the server&apos;s key, saved
            chats cannot be read until it is put back; if the key cannot be fetched, a note says so
            and nothing is saved or removed until you reload. They stay after you sign out; clearing the browser&apos;s data removes them, and when its storage is full the
            oldest chats that are not pinned are dropped, with a notice naming yours that were
            removed (export a chat you want to keep for good). On a shared computer, delete what others
            should not find. An administrator viewing as another person neither sees that
            person&apos;s chats nor keeps any.
          </li>
          <li>
            <strong>Your conversation.</strong> <Code>Stop</Code> cancels a reply: the question stays,
            with what was written and a note that you cancelled it, and <Code>Try again</Code> asks
            it once more. Hover a question and press <Code>Answer again</Code> to get a
            fresh answer; the earlier one stays under the <Code>1 / 2</Code> arrows to go back to. From a search answer, <Code>Continue in chat</Code> carries it on. The download button at the top of the panel saves the whole conversation as a Markdown file: every question and answer with the pages, files and web pages it was read from - handy to keep, or to share when an answer was wrong. A very long answer that had to stop says so at its end; type <Code>continue</Code> (or point out what is missing) and the rest follows. To ask several things at once - a test or a form pasted whole - keep them numbered (<Code>Question 1</Code>, <Code>Câu 2</Code>...): each is looked up on its own and answered in order under its number, with the right option of a multiple-choice question. A question can be up to 4,000 characters; a counter shows near the end. To ask about a document of your own, attach it with the paper clip next to the box (or drop or paste it there): up to 3 files per conversation, in Word, PDF, Excel, CSV, HTML, Markdown or text, 20 MB each. The assistant reads them <em>together with</em> the wiki - &ldquo;does my draft follow the policy?&rdquo; - and cites them as <Code>[f1]</Code>, <Code>[f2]</Code>; click a mark to see what was read. A file shows on the question it was sent with, and every later question of the conversation reads it too, so you attach it once. Your files come first: the answer is looked for in them before the wiki, which only completes or checks them. In a long file the assistant reads its opening and the paragraphs or table rows that match the question (a spreadsheet row keeps the service or item it belongs to). Pasting more words than the box takes attaches them as a text file instead. A count or a list over a large table on a page (&ldquo;how many criteria is BinhNT responsible for?&rdquo;) reads every row that names what you asked about, so the count covers the whole table. A name is found however the table writes it - <Code>BinhNT</Code>, <Code>BìnhNT</Code>, <Code>Binh NT</Code> or <Code>Bình NT</Code> - and counted as one, and the answer says which spellings it found. Only the words are kept, for you alone and for a day after your last question, never in the wiki; after that, attach the file again. A scanned PDF has no text to read.
          </li>
          <li>
            <strong>Administrators</strong> find the switch under Administration, AI assistant,{" "}
            <Code>Web search</Code>: choose the AI gateway&apos;s own search (no key), Tavily, Brave
            Search or Serper (paste the key) and use <Code>Test search</Code>, which tries the
            service you chose on its own. It is off by default. A paid service is more reliable than
            the free one behind a gateway.
          </li>
        </ul>
        <Callout>
          The AI can be wrong, and web pages can be wrong too. Open the sources before you rely on an
          answer for something that matters.
        </Callout>
      </>
    ),
  },
  {
    id: "user-messages",
    title: "Direct and group messaging",
    category: "Workspace",
    description:
      "Real-time 1-on-1 and group chat in the top bar popover, floating mini dock, or full /messages workspace.",
    keywords: [
      "messages",
      "chat",
      "messenger",
      "dm",
      "direct message",
      "group chat",
      "reactions",
      "attachments",
      "share page",
      "seen",
      "typing",
      "poll",
      "vote",
      "mention",
      "desktop notifications",
      "theme",
      "nickname",
      "pin",
      "forward",
    ],
    body: (
      <>
        <p>
          Signed-in members can message one another in real time from anywhere in WikiHub without
          leaving the page they are reading:
        </p>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>
            <strong>Top bar Messenger &amp; floating dock</strong>: click the chat bubble icon next
            to notifications in the top bar to browse recent conversations, filter by{" "}
            <Code>All</Code>, <Code>Unread</Code>, or <Code>Groups</Code>, search people, toggle
            chime sounds or desktop pop-up notifications, or start a new conversation. Opening a
            chat launches a floating mini window at the bottom right (minimizable to avatar bubbles,
            with its conversation settings menu opening outside to the left of the frame).
          </li>
          <li>
            <strong>Full /messages workspace</strong>: open <strong>Messages</strong> in the left
            sidebar, click <strong>Open full Messenger</strong> in the popover, or run{" "}
            <Kbd>:messages</Kbd> in Quick Search for a balanced three-card view (conversation list,
            chat timeline with clickable teammate profile headers, and a docked right info panel
            featuring circular <strong>Profile</strong>, <strong>Mute</strong>, and{" "}
            <strong>Search</strong> actions plus shared media/files and group controls).
          </li>
          <li>
            <strong>Profile cards</strong>: click <strong>Message</strong> on any teammate&apos;s
            hover card or profile page to open a direct conversation straight away.
          </li>
          <li>
            <strong>Groups</strong>: create group conversations, set or upload a custom group photo,
            rename the group, add or remove participants, and leave safely (group ownership promotes
            automatically if the owner leaves).
          </li>
          <li>
            <strong>Polls, files, images, links &amp; Wiki pages</strong>: open the{" "}
            <Code>+</Code> menu in the composer to <strong>Create a poll</strong> (single- or
            multi-choice voting, optional member-added choices, voter avatar stacks, and closing a
            poll); attach multiple images or files (up to 5 MB each) via the paperclip,
            drag-and-drop, or <Kbd>Ctrl+V</Kbd> clipboard paste; view photos in a full-screen
            lightbox; unfurl compact link previews for web URLs; and share rich WikiHub page cards
            (access checks are enforced per viewer so private pages stay protected).
          </li>
          <li>
            <strong>@mentions, reactions, replies, pins, forwarding, edit &amp; unsend</strong>:
            type <Code>@</Code> to mention members (mentions bypass conversation mute to trigger
            sound, auto-open floating chat, and native desktop alerts, and clicking any{" "}
            <Code>@username</Code> opens their profile card), react inside compact corner capsules
            with <Code>👍 ❤️ 😂 😮 😢 😡</Code>, quote any message to reply and jump to it later,
            pin important messages, forward messages to other teammates or groups, edit your own
            messages, or unsend a message (deleting uploaded attachments as well). Live online
            presence, typing indicators, and seen avatars with read timestamps update over a shared
            real-time stream.
          </li>
          <li>
            <strong>Flat SVG themes, nicknames, muting &amp; availability</strong>: customize any
            conversation with 14 flat solid themes paired with drawn SVG vector backdrops (or
            inherit a direct partner&apos;s welcome effect by default) and manage member nicknames
            inline, or mute noisy threads for 15 minutes, 1 hour, 8 hours, 24 hours, or until
            unmuted. Administrators can enable or disable user messaging under{" "}
            <em>Administration &rarr; Settings</em>, and messaging is disabled while impersonating
            another user.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: "my-work",
    title: "Finding pages you've visited, edited, or saved",
    category: "Workspace",
    description:
      "Three personal activity views for your own history - not in the sidebar yet, but one URL away.",
    keywords: [
      "recently visited",
      "recently worked on",
      "history",
      "my work",
      "saved",
      "activity",
    ],
    body: (
      <>
        <p>
          Beyond the workspace-wide activity feed on <strong>Home</strong>, WikiHub keeps
          three personal views of your own history:
        </p>

        <Callout variant="note" title="NOT LINKED FROM THE SIDEBAR YET">
          These pages exist and work today, but there is no menu item pointing at them
          yet - bookmark whichever ones you use.
        </Callout>

        <ul className="list-disc pl-5 space-y-2 text-sm">
          <li>
            <strong>
              Recently visited <Code>/recent/visited</Code>
            </strong>
            : pages you&apos;ve opened on this device, most recent first. Stored in this
            browser only, like <Code>Save for later</Code> below.
          </li>
          <li>
            <strong>
              Recently worked on <Code>/recent/worked-on</Code>
            </strong>
            : pages you personally created or edited. This one is pulled from the
            server, so it is the same list on every device you sign in from.
          </li>
          <li>
            <strong>
              Saved for later <Code>/saved</Code>
            </strong>
            : everything you&apos;ve bookmarked with the <Code>Save for later</Code>{" "}
            button (see <em>Liking, saving &amp; sharing a page</em> below).
          </li>
        </ul>

        <p className="mt-3 text-sm">
          <strong>Home</strong> itself (the logo, or <strong>Home</strong> in the
          sidebar) shows a different, workspace-wide view: <strong>All updates</strong> -
          every page anyone has edited, grouped by author - alongside your favourite
          spaces in the right-hand panel.
        </p>
      </>
    ),
  },
  {
    id: "page-engagement",
    title: "Liking, saving & sharing a page",
    category: "Workspace",
    description:
      "Flag useful pages, bookmark ones you'll need again, and lock down a single sensitive page.",
    keywords: [
      "like",
      "save for later",
      "share",
      "bookmark",
      "page access",
      "restrict",
      "restriction",
    ],
    body: (
      <>
        <p>
          Above a page&apos;s title, the page toolbar carries a small set of actions
          separate from editing:
        </p>

        <Screenshot
          src="/help/page-engagement-row.png"
          alt="The top of a page: breadcrumb, the Create, Edit, TL;DR, Save for later, Pin page and Share buttons, then the title and page metadata with labels on the same line"
          caption="Create, Edit, TL;DR, Save for later, Pin page and Share along the top; Like sits above the comments."
        />

        <ul className="list-disc pl-5 space-y-2 text-sm">
          <li>
            <strong>Like</strong>: click the thumbs-up above the comments, beside the
            comment count, to flag a page as useful. The count is visible to everyone and
            the icon fills in blue once you have liked it - a lightweight signal for what
            actually gets read, not a moderation tool. Click the <strong>number</strong> beside
            the thumb to see who liked the page. Clicking the speech-bubble count next to it
            jumps to the comment box, which stays pinned to the bottom of the screen while you
            read so you can comment from anywhere on the page.
          </li>
          <li>
            <strong>Save for later</strong>: click the star{" "}
            <Code>Save for later</Code> button to bookmark a page.
            <Callout variant="important" title="THIS DEVICE ONLY">
              Saved-for-later status lives in this browser, not your account - saving on
              your laptop will not show up on your phone, and clearing browser data
              clears it too. Everything you&apos;ve saved is listed at{" "}
              <Code>/saved</Code>.
            </Callout>
          </li>
          <li>
            <strong>Share</strong>: click <Code>Share</Code> and pick an option.{" "}
            <Code>Copy page link</Code> puts the page&apos;s direct link on your clipboard, ready to
            paste into chat or email. <Code>Share internally…</Code> opens a picker: search by
            name or username, pick one or more colleagues, add an optional note, then click{" "}
            <Code>Share</Code> — each of them gets a notification and, when messaging is enabled, an
            automatic direct chat message with the page card.{" "}
            <Code>Share publicly…</Code> creates an expiring read-only link (with optional password)
            for external partners without a WikiHub account.
            Sharing never grants access: on a restricted space or page, people who can&apos;t
            open it are listed greyed out with a lock and{" "}
            <em>No access to this page or space</em>, and can&apos;t be picked. Every person you
            share with adds one to the share count beside the like and comment counts under the
            page; click that count to share again. A space overview only has{" "}
            <Code>Share</Code> to copy its link. See <em>Sharing a page</em> for public links in full.
          </li>
          <li>
            <strong>Watch</strong>: click <Code>Watch</Code> to be notified when the page changes - for
            this page, for it and its children, or for the whole space. See{" "}
            <em>Watching pages &amp; who is on a page</em>.
          </li>
          <li>
            <strong>TL;DR</strong>: click <Code>TL;DR</Code> in the toolbar for a short AI
            summary of the page, written in Markdown (bold key terms, code, lists). The summary is
            saved until the page changes, so reopening it is instant; <Code>Summarize again</Code>{" "}
            asks for a fresh one. The summary is in the page&apos;s own language; the switch at the
            top changes it to <Code>English</Code> or <Code>Tiếng Việt</Code> (and{" "}
            <Code>Page language</Code> goes back). Switching only translates the summary you already
            have, which is quick and light on the AI; only <Code>Summarize again</Code> reads the
            page and writes a new one. Web addresses in the summary are links, and the name of a file
            attached to the page opens that file - to view it, or to edit it too if you can edit
            the page. The <Code>i</Code> beside the title says the summary can miss
            details. It only reads pages you can already open, and each person gets a limited
            number of new summaries per hour. Until an administrator connects an endpoint it
            explains that the assistant isn&apos;t set up yet.
          </li>
          <li>
            <strong>Page access</strong>: on a page you can manage, click{" "}
            <Code>Page access</Code> to open its <strong>General access</strong> setting -{" "}
            <Code>Open</Code> or <Code>Restricted</Code> - plus the table underneath it,
            which looks different depending on which one is picked:
            <ul className="mt-1.5 list-disc space-y-1.5 pl-5">
              <li>
                <strong>Open</strong> (the default) lists every person and group the
                space already grants access to, with their current View/Edit access to
                this page pre-checked - nothing to search for or add. Unchecking a box
                blocks just that person or group; everyone else is unaffected. Edit is
                greyed out for anyone whose space role does not include it, since a
                page restriction only ever narrows who edits among people the space
                already lets edit - it never grants editing beyond that. Both View and
                Edit are greyed out (and pre-checked) for a space Admin, since Admins
                bypass every page-level restriction - blocking one here would not
                actually do anything, so the box is locked instead of offering a
                control with no effect.
              </li>
              <li>
                <strong>Restricted</strong> instead starts from an empty allow-list you
                build up by searching and adding specific people or groups - anyone
                not added cannot see the page at all, regardless of their space role.
              </li>
            </ul>
            <Callout variant="tip" title="Child pages inherit their parent's access">
              View and Edit restrictions flow down to every child page. A child with no
              restrictions of its own follows its parent: whoever can view or edit the
              parent can do the same on the child, and nobody else can. Opening{" "}
              <em>Page access</em> on such a child shows General access as{" "}
              <Code>Inherit parent</Code>, names the parent, and lists only the
              people the parent lets in, read-only - View and Edit both follow the parent.
              Pick <Code>Restricted (own list)</Code> to give this page a list of its own - the
              first time, a draft table pre-filled from the parent opens, and nothing applies
              until you press <Code>Save list</Code>. From then on that list decides for the page
              (and its children): people on it can view and edit it even if the parent never let
              them in, and people only on the parent&apos;s list do not get in. Blocks set on
              pages above still apply.
            </Callout>
            <Callout variant="tip" title="Stop inheriting to customise a child page">
              Every child page has an <strong>Inherit permissions from parent page</strong>{" "}
              switch, on by default. Turn it off and the page copies its parent&apos;s
              access first - nobody gains or loses anything at that moment - then keeps
              its own settings: add people the parent never allowed, or remove some. Its
              own children follow it, not the pages above it. Turning the switch back on
              (confirmed first) clears the page&apos;s own settings and follows the parent
              again.
            </Callout>
            <Callout variant="tip" title="Who can read this page?">
              The line at the very bottom of every page answers it: for example{" "}
              <Code>11 users and 1 group can view this page</Code>, counted after the
              page&apos;s own restrictions and everything it inherits. When nothing narrows
              an Open space it reads <Code>All users and all groups can view this page</Code>.
              The Space overview shows the same for the space itself.
            </Callout>
            <Callout variant="tip" title="Both tables open read-only">
              Neither table&apos;s checkboxes can be clicked until you press its own{" "}
              <Code>Edit</Code> button - a stray click cannot change anyone&apos;s
              access. Press <Code>Done</Code> when you are finished with that table to
              lock it again.
            </Callout>
            <Callout variant="tip" title="Switching modes never discards the other one's setup">
              Flip General access back and forth as much as you like - whatever
              Restricted allow-list or Open blocks you had configured comes right back
              each time, instead of being rebuilt from scratch. <Code>Reset to default</Code>{" "}
              (with a confirmation first) is the deliberate way to actually clear
              whichever mode is currently active: Restricted resets to an empty
              allow-list, Open clears every block.
            </Callout>
            <Callout variant="important" title="Restricted's picker only offers people already in the space">
              It only lets you search and pick people or groups the space itself has
              already granted access to - restricting a page to someone still locked
              out at the space door would do nothing but confuse. Anyone else you
              search for still shows up, greyed out and marked{" "}
              <Code>Not added to space</Code>; add them under the space&apos;s own{" "}
              <em>Access &amp; Permissions</em> first, then come back here. In an{" "}
              <strong>Open</strong> space everyone already has access, so every user and
              group can be picked straight away. If someone
              is later removed from the space entirely, any page-level restriction or
              block naming them is cleaned up automatically.
            </Callout>
          </li>
        </ul>

        <p className="mt-3 text-sm text-muted-foreground">
          Real-world use cases: a space stays open to the whole team, but the one page
          documenting an incident postmortem or a compensation policy gets switched to{" "}
          <Code>Restricted</Code> and limited to just the people who need it. Or the
          opposite - a page stays <Code>Open</Code>, but one person should not see it
          (a manager reviewing feedback about themselves) - so just their own View is
          unchecked instead.
        </p>
      </>
    ),
  },
  {
    id: "page-comments",
    title: "Comments, replies & likes",
    category: "Workspace",
    description:
      "Discuss a page under its content: reply in a thread, like a comment, and mention a teammate.",
    keywords: [
      "comment",
      "comments",
      "reply",
      "thread",
      "like",
      "mention",
      "@",
      "discussion",
      "feedback",
    ],
    body: (
      <>
        <p>
          Every page has a <strong>Comments</strong> section below its content (it is hidden
          while you edit the page). Anyone who can <em>view</em> the page can comment, reply and
          like - you do not need edit access.
        </p>

        <p className="mt-3 font-semibold text-foreground">Writing and replying:</p>
        <ul className="list-disc pl-5 space-y-1 text-sm">
          <li>
            Type in the box and press <Kbd>Enter</Kbd> (or <strong>Comment</strong>) to send;{" "}
            <Kbd>Shift</Kbd>+<Kbd>Enter</Kbd> starts a new line. Plain text works, and so do <code>**bold**</code>,{" "}
            <code>_italic_</code>, <code>`code`</code> and links.
          </li>
          <li>
            Choose <strong>Reply</strong> under a comment to answer it. Replies sit under the
            comment they answer, as a tree; a comment with replies shows{" "}
            <strong>View N replies</strong> to open them and <strong>Hide replies</strong> to fold
            them again. Deep threads stop indenting after a few levels so they stay readable. A long
            comment (a pasted log, say) shows its first few lines with a blue <strong>See more</strong>{" "}
            that opens the rest.
          </li>
          <li>
            Type <strong>@</strong> and a name to <strong>mention</strong> someone: pick them with
            the arrow keys and <Kbd>Enter</Kbd>, or click. They get a notification. On a
            restricted space or page, people who can&apos;t open it are still listed but greyed out
            with a lock and <em>No access to this page</em> - they can&apos;t be picked until someone
            grants them access.
          </li>
        </ul>

        <p className="mt-3 font-semibold text-foreground">Liking, editing and deleting:</p>
        <ul className="list-disc pl-5 space-y-1 text-sm">
          <li>
            Click <strong>Like</strong> under a comment to like it (it turns blue); click it again
            to take the like back. Once a comment has likes, a blue thumbs-up badge with the count
            sits at the end of that row - click it to see who liked it. The comment&apos;s author is
            notified once.
          </li>
          <li>
            Hover a comment and open its <strong>⋯</strong> menu (always visible on touch screens)
            to <strong>Edit</strong> your own comment - it then shows <em>edited</em>.
          </li>
          <li>
            The same menu has <strong>Delete</strong> for your own comments. Space owners, space administrators
            and system administrators can delete anyone&apos;s. Deleting a comment also deletes
            all of its replies, and WikiHub asks you to confirm first.
          </li>
        </ul>

        <p className="mt-3 font-semibold text-foreground">Sorting and filtering:</p>
        <ul className="list-disc pl-5 space-y-1 text-sm">
          <li>
            Once a page has more than one comment, a menu at the end of the like / comment row
            (it reads <strong>Oldest</strong> to start with) orders the discussion by{" "}
            <strong>Oldest</strong>, <strong>Newest</strong> or <strong>Most liked</strong> - likes
            count across the whole thread. Each choice says what it shows.
          </li>
          <li>
            The same menu narrows to <strong>Mentions me</strong> or <strong>My comments</strong>,
            each with its count. A thread is kept whole when any comment in it matches, and the
            matching replies open automatically. Pick an order again to see everything.
          </li>
        </ul>

        <p className="mt-3 text-sm">
          You are notified when someone replies to your comment, mentions you, likes your comment,
          or comments on a page you created - click it in the <strong>notification bell</strong>{" "}
          and WikiHub opens the page, expands the thread if the comment is a reply, scrolls it into
          the middle of the screen and highlights it for a moment. This works even if you are
          already on that page. Comments are included in backups and restores.
        </p>

        <h4 className="mt-4 text-sm font-semibold">
          Page properties, child pages &amp; editor power blocks
        </h4>
        <ul className="mt-1.5 list-disc space-y-1.5 pl-5 text-sm">
          <li>
            <strong>Page properties</strong>: Editors can click the status badge or info icon
            beside a page title to set a shared <strong>Status</strong> (Draft, In Progress,
            Verified, Outdated, Archived), <strong>Owner</strong>, and custom key-value fields.
          </li>
          <li>
            <strong>Child pages report (<code>/child-pages</code>)</strong>: Insert a live table or
            hierarchical tree of sub-pages with their properties, status filter, and sorting.
          </li>
          <li>
            <strong>Inline triggers &amp; blocks</strong>: Type <code>@</code> in the editor to
            mention a teammate (sends a notification on save) or insert a date chip (
            <code>@today</code>); type <code>[[</code> to quickly link another page; use{" "}
            <code>/status</code> for colored inline status badges, <code>/math</code> or{" "}
            <code>$...$</code> for KaTeX formulas, and <code>/whiteboard</code> for an interactive
            SVG drawing canvas.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: "page-actions-menu",
    title: "The “⋯” menu: move, view width, export & delete",
    category: "Workspace",
    description:
      "Every page action beyond editing text lives behind the ⋯ button next to a page's title.",
    keywords: [
      "move page",
      "full width",
      "delete page",
      "page tree",
      "reorganize",
      "more actions",
    ],
    body: (
      <>
        <p>
          Click the <Code>⋯</Code> (<strong>More page actions</strong>) icon next to{" "}
          <strong>Edit</strong> for everything that isn&apos;t inline editing:
        </p>

        <Screenshot
          src="/help/page-actions-menu.png"
          alt="The More page actions menu open, listing Move page, Page history, Page access, Labels, Attachments, View, Export, and Delete page"
          caption="Move page, Page history, Page access, Labels, Attachments, View, Export, Delete page."
        />

        <ul className="list-disc pl-5 space-y-1.5 text-sm">
          <li>
            <strong>Move page</strong>: pick a destination <strong>Space</strong> and a{" "}
            <strong>Parent page</strong> (searchable, or <Code>Top-level page</Code>) to
            relocate a page anywhere - even into a different space. Its child pages
            move with it, and the picker won&apos;t let you drop a page inside one of
            its own descendants.
          </li>
          <li>
            <strong>Page history</strong>: opens the revision timeline (see{" "}
            <em>Revision History, Visual Diff &amp; Export</em>).
          </li>
          <li>
            <strong>Import from file…</strong>: convert documents into new child pages
            (see <em>Importing documents as new pages</em> in Attachments &amp; Media).
          </li>
          <li>
            <strong>View</strong> → <strong>Full width</strong> /{" "}
            <strong>Normal width</strong>: widen the reading column, useful for pages
            dense with tables or screenshots.
          </li>
          <li>
            <strong>Export</strong> → <strong>HTML</strong> / <strong>PDF</strong> /{" "}
            <strong>Word</strong>: see <em>Revision History, Visual Diff &amp; Export</em>{" "}
            for exactly what each format preserves.
          </li>
          <li>
            <strong className="text-danger">Delete page</strong>: moves the page to the
            space&apos;s Trash, where it can be restored for 30 days (see{" "}
            <em>Trash: restoring deleted pages</em>).
          </li>
        </ul>

        <Callout variant="warning" title="DELETING NEVER ORPHANS CHILD PAGES">
          Deleting a page moves any of its child pages up one level rather than deleting
          them too - their content always stays reachable.
        </Callout>
      </>
    ),
  },

  {
    id: "trash",
    title: "Trash: restoring deleted pages",
    category: "Workspace",
    description:
      "A deleted page waits in its space's Trash for 30 days, where it can be restored whole.",
    keywords: [
      "trash",
      "recycle bin",
      "deleted page",
      "restore",
      "undo delete",
      "recover",
      "empty trash",
      "delete permanently",
    ],
    body: (
      <>
        <p>
          Deleting a page does not remove it straight away. It moves to the{" "}
          <strong>Trash</strong> of its space, with its revisions, comments, likes and
          attachments intact, and stays there for <strong>30 days</strong> by default (an administrator
          can change the period under <strong>Administration → Settings → General &amp;
          Sessions</strong>). After that it is removed for good, automatically.
        </p>
        <ul className="list-disc pl-5 space-y-2 text-sm">
          <li>
            <strong>Undo straight away</strong>: the confirmation shown after deleting has an{" "}
            <strong>Undo</strong> button that brings the page back and opens it.
          </li>
          <li>
            <strong>Open the Trash</strong>: <strong>Trash</strong> at the bottom of the
            space&apos;s sidebar, or type <Code>:trash</Code> in search (<Kbd>Ctrl+K</Kbd>)
            while you are in the space. Each page shows who deleted it, when, the page it was
            under, and how many days it has left.
          </li>
          <li>
            <strong>Restore</strong> puts the page back under the page it was under. If that page
            has been deleted too, it comes back at the top of the space instead. It keeps its
            address, so old links work again. Its former child pages are not moved back - they
            were moved up a level when it was deleted and stay where they are.
          </li>
          <li>
            <strong>Delete permanently</strong> and <strong>Empty Trash</strong> remove pages for
            good, history and attachments included. Only <strong>space admins</strong> see them.
          </li>
        </ul>
        <Callout variant="note" title="WHO SEES WHAT">
          People with <strong>Delete</strong> in a space see every page in its Trash; people
          with only <strong>Delete own</strong> see the pages they created. Nobody sees a page
          they could not read before it was deleted. A page in the Trash is left out of search,
          the page tree, recent activity and AI answers. Backups include the Trash, so a
          restored backup still has it.
        </Callout>
      </>
    ),
  },

  {
    id: "watch-and-presence",
    title: "Watching pages & who is on a page",
    category: "Workspace",
    description:
      "Get notified when pages change, see who else is reading or editing, and what happens when two people save at once.",
    keywords: [
      "watch",
      "watching",
      "follow",
      "subscribe",
      "notification",
      "presence",
      "viewing",
      "editing",
      "who is here",
      "concurrent",
      "conflict",
      "overwrite",
    ],
    body: (
      <>
        <p>
          Pages you depend on, such as a runbook or a policy, change without you noticing.{" "}
          <strong>Watch</strong> tells you when they do. It sits in the page toolbar, between{" "}
          <strong>Pin</strong> and <strong>Share</strong>.
        </p>
        <Screenshot
          src="/feature-discovery/watch.png"
          alt="The Watch menu opened from a page toolbar, with Watch this page, Watch page and children, and Watch entire space"
          caption="Three levels of watching, from one page to a whole space."
        />
        <ul className="list-disc pl-5 space-y-2 text-sm">
          <li>
            <strong>Watch this page</strong>: you are notified when it is updated.
          </li>
          <li>
            <strong>Watch page and children</strong>: also when a page below it changes, or a new
            child page is added.
          </li>
          <li>
            <strong>Watch entire space</strong>: every page created or updated in the space.
          </li>
        </ul>
        <p>
          Once any of these is on, the button reads <strong>Watching</strong>. Click it again to
          change the level or to stop.
        </p>
        <Callout variant="note" title="WHO IS TOLD">
          Watchers get a notification in the bell (see <em>Notifications</em>) when a page is
          created or updated, with a link to it. You are never notified about your own edits, and
          only people who can read a page hear about it: watching never opens a restricted page.
        </Callout>

        <h3 className="mt-6 text-base font-semibold">Who is on the page</h3>
        <p>
          While a page is open, small avatars under its toolbar show who else has it open, marked{" "}
          <strong>Viewing</strong> or <strong>Editing</strong>. Someone drops off about 40 seconds
          after they leave. If another person is already editing, a notice tells you{" "}
          <em>{"{name}"} is also editing this page</em> as you start.
        </p>

        <h3 className="mt-6 text-base font-semibold">If someone saves first</h3>
        <p>
          If another person saves a new version while you are editing, WikiHub does not silently
          overwrite them. When you save, a <strong>Concurrent edit conflict</strong> dialog says who
          saved and when, and offers three ways on:
        </p>
        <ul className="list-disc pl-5 space-y-2 text-sm">
          <li>
            <strong>View latest version</strong>: read what they changed first.
          </li>
          <li>
            <strong>Copy draft text</strong>: put your draft on the clipboard so nothing is lost.
          </li>
          <li>
            <strong>Overwrite &amp; Save</strong>: replace their edits with yours, after a second
            confirmation. Their version stays in the page history either way.
          </li>
        </ul>
      </>
    ),
  },

  {
    id: "public-sharing",
    title: "Sharing a page: link, colleagues and public links",
    category: "Workspace",
    description:
      "Copy a page link, tell colleagues about a page, or create an expiring read-only link for people without an account.",
    keywords: [
      "share",
      "public link",
      "external",
      "guest",
      "partner",
      "expire",
      "password",
      "revoke",
      "read-only",
      "link",
    ],
    body: (
      <>
        <p>
          <strong>Share</strong> in the page toolbar has three options.
        </p>
        <Screenshot
          src="/feature-discovery/share.png"
          alt="The Share menu from a page toolbar: Copy page link, Share internally and Share publicly"
          caption="Copy page link, Share internally, Share publicly."
        />
        <ul className="list-disc pl-5 space-y-2 text-sm">
          <li>
            <strong>Copy page link</strong>: the page&apos;s direct address, for chat or e-mail.
            Whoever opens it still needs access to the space or page.
          </li>
          <li>
            <strong>Share internally…</strong>: pick colleagues by name or username (with an
            optional note) and each gets a notification plus an automatic direct chat message with
            the page card when messaging is enabled. Sharing never grants access: people who cannot
            open the page are shown greyed out with a lock and cannot be picked.
          </li>
          <li>
            <strong>Share publicly…</strong>: a link for someone outside WikiHub, such as a client
            or partner, who needs no account.
          </li>
        </ul>

        <h3 className="mt-6 text-base font-semibold">Creating a public link</h3>
        <p>
          In the <strong>Public link</strong> tab choose how long the link lasts:{" "}
          <strong>1 day</strong>, <strong>7 days</strong> (the default), <strong>30 days</strong>,{" "}
          <strong>90 days</strong> or <strong>No expiration</strong>. Optionally set a{" "}
          <strong>password</strong>. Click <strong>Create link</strong> and copy it.
        </p>
        <p>
          The tab also lists the page&apos;s <strong>Active public links</strong>, each with how many
          times it was viewed and whether it is <em>Password protected</em> or <em>Open access</em>.
          From there you can:
        </p>
        <ul className="list-disc pl-5 space-y-2 text-sm">
          <li>
            <strong>Copy link</strong> again.
          </li>
          <li>
            <strong>Edit link</strong>: keep or change the expiration, and keep, change, add or
            remove the password.
          </li>
          <li>
            <strong>Revoke</strong>: anyone holding the link loses access at once. This cannot be
            undone; create a new link instead.
          </li>
        </ul>

        <h3 className="mt-6 text-base font-semibold">What the guest sees</h3>
        <p>
          A clean, read-only copy of the page with a <em>Read-only shared document</em> badge, its
          expiry date and its view count, and <strong>Copy link</strong> and{" "}
          <strong>Print / Export</strong> buttons. A password-protected link asks for the password
          first. An expired or revoked link says so, and a link to a page that no longer exists
          reads <em>Document not found</em>.
        </p>
        <Callout variant="warning" title="ANYONE WITH THE LINK CAN READ">
          A public link ignores space and page permissions: whoever holds it can read the page until
          it expires or you revoke it. Use a password for anything sensitive, keep the expiry short,
          and revoke links you no longer need.
        </Callout>
        <Callout variant="note" title="FOR ADMINISTRATORS">
          Public links can be switched off for the whole instance with{" "}
          <strong>Enable public and external share links</strong> under{" "}
          <strong>Administration → Settings</strong>. While off, nobody can create a link and the
          existing ones stop working (the guest sees <em>Public sharing disabled</em>).
        </Callout>
      </>
    ),
  },

  {
    id: "nas-sharing",
    title: "Sharing files from your own NAS",
    category: "Workspace",
    description:
      "Connect your NAS over SMB, then share files and folders with people, groups, group chats or by link, view-only or with download.",
    keywords: [
      "nas",
      "smb",
      "cifs",
      "synology",
      "qnap",
      "network drive",
      "file server",
      "share folder",
      "download",
      "view only",
      "link",
    ],
    body: (
      <>
        <p>
          <strong>NAS files</strong> in the sidebar lets you share files and folders that live on
          your own NAS (any device that offers SMB shares, such as a Synology, QNAP or Windows file
          server) without uploading them. The file stays on the NAS; every time someone opens it,
          WikiHub checks they still have access and streams it to them.
        </p>
        <Callout variant="note" title="BEFORE YOU START">
          An administrator must turn on <strong>NAS sharing</strong>, list your NAS&apos;s address
          among the <strong>allowed NAS addresses</strong>, and give you the{" "}
          <strong>NAS sharing</strong> permission (administrators always have it). Anyone can open
          files others share with them.
        </Callout>

        <h3 className="mt-6 text-base font-semibold">1. Connect your NAS</h3>
        <p>
          Open <strong>Account → NAS connections</strong> and click <strong>Add connection</strong>.
          Enter the NAS address (for example <Code>192.168.1.20</Code> or <Code>nas.local</Code>),
          the <strong>shared folder</strong> (the SMB share name), optionally a folder to start in,
          and your NAS username and password. WikiHub checks the connection before saving it; the
          password is stored encrypted and never shown again. The NAS must be reachable from the
          WikiHub server on your LAN or VPN.
        </p>
        <p>
          From the list you can <strong>Check now</strong>, <strong>Edit</strong>,{" "}
          <strong>Pause</strong> or <strong>Remove</strong> a connection. Pausing or removing it
          stops everything you shared from it at once; the files on the NAS are not touched.
        </p>

        <h3 className="mt-6 text-base font-semibold">2. Share a file or folder</h3>
        <p>
          In <strong>NAS files → My NAS</strong>, browse to the item and click{" "}
          <strong>Share</strong>. In the share dialog:
        </p>
        <ul className="list-disc pl-5 space-y-2 text-sm">
          <li>
            <strong>Add people, groups or chats</strong>: search by name. A group shares with all of
            its current members; a group chat with everyone in that chat. Each person gets a
            notification and a direct message with the item.
          </li>
          <li>
            <strong>Permission</strong>: <em>Can view</em> (preview in the browser only) or{" "}
            <em>Can view and download</em>. Viewers can still take screenshots, so do not rely on
            view-only for secrets.
          </li>
          <li>
            <strong>Expires</strong>: never, or after 1, 7, 30, 90 or 365 days.
          </li>
          <li>
            <strong>Links</strong>: <em>People in WikiHub with the link</em> (anyone signed in who
            has it) or <em>Anyone with the link</em> (no account needed, optional password, length
            capped by your administrator). The link is copied when created.
          </li>
        </ul>
        <p>
          A shared folder gives read-only access to everything inside it, including sub-folders.
          Recipients cannot share it further.
        </p>

        <h3 className="mt-6 text-base font-semibold">3. Manage who has access</h3>
        <p>
          The same dialog lists <strong>Who has access</strong>. For each person, group, chat or link
          you can change the permission, change the expiry, set or remove a link password, copy a
          link, or <strong>Remove access</strong>. <strong>Stop sharing</strong> removes everyone
          and every link at once. <strong>NAS files → Shared by me</strong> lists everything you
          share.
        </p>

        <h3 className="mt-6 text-base font-semibold">Sharing in Messenger</h3>
        <p>
          In a chat, open the <strong>+</strong> menu beside the message box and choose{" "}
          <strong>From NAS</strong>. Pick a file or folder, the permission and expiry, and send it.
          Everyone in the chat can open the card; people who leave the chat lose access, and
          unsending the message ends the chat&apos;s access. Only the owner can forward a NAS card.
        </p>

        <h3 className="mt-6 text-base font-semibold">Opening something shared with you</h3>
        <p>
          <strong>NAS files → Shared with me</strong> lists what others share with you, by person,
          group or chat. Images, video, audio, PDFs and text files preview in the browser; Word,
          Excel and PowerPoint files preview when you may download them, and other types need the
          download permission. If the owner&apos;s NAS is offline, the file was moved,
          or their NAS password changed, you see why the file cannot be reached right now.
        </p>
        <Callout variant="warning" title="ACCESS ENDS WITH THE OWNER">
          Shares stop working when the owner removes or pauses the connection, loses the NAS
          sharing permission, or their account is deactivated, and when an administrator turns NAS
          sharing off.
        </Callout>
      </>
    ),
  },
  {
    id: "quick-guide",
    title: "Quick guide (?) & the feature tour",
    category: "Workspace",
    description:
      "One key opens a cheat sheet of shortcuts, search syntax and editor commands; Home suggests features to try.",
    keywords: [
      "quick guide",
      "cheat sheet",
      "shortcuts",
      "question mark",
      "help",
      "tips",
      "explore features",
      "discovery",
      "tour",
    ],
    body: (
      <>
        <p>
          Press <Kbd>?</Kbd> anywhere (when you are not typing in a field) to open the{" "}
          <strong>Quick Guide &amp; Shortcuts</strong>. You can also open it from the account menu
          (<strong>Quick shortcuts &amp; tips</strong>) or from the footer of the search box.
        </p>
        <Screenshot
          src="/feature-discovery/quick-shortcuts.png"
          alt="The Quick Guide and Shortcuts window with its tabs"
          caption="The Quick Guide: shortcuts, search syntax, editor commands and highlights."
        />
        <ul className="list-disc pl-5 space-y-2 text-sm">
          <li>
            <strong>Keyboard shortcuts</strong>: every shortcut, as you have set them.
          </li>
          <li>
            <strong>Search syntax</strong>: the commands you can type in the search box, such as{" "}
            <Code>:ask</Code> or <Code>:help</Code>, with a <strong>Try now</strong> button that
            runs one.
          </li>
          <li>
            <strong>Editor commands (/)</strong>: what the slash menu can insert.
          </li>
          <li>
            <strong>Highlights</strong>: features worth knowing about.
          </li>
        </ul>
        <p>
          <strong>View full documentation in Help</strong> at the bottom opens the matching guide.
        </p>

        <h3 className="mt-6 text-base font-semibold">Explore WikiHub features on Home</h3>
        <p>
          Home shows an <strong>Explore WikiHub Features</strong> card: a short rotating tour of
          what the workspace can do, from search inside files and the page map to diagrams,
          sharing and watching. Each slide ends in <strong>See how it works</strong>, which opens
          the guide for it. Use the arrows to move on yourself, <strong>Collapse guide</strong> to
          shrink it, or <strong>Dismiss guide</strong> to hide it.
        </p>
      </>
    ),
  },

  {
    id: "related-pages",
    title: "Related pages and the page map",
    category: "Workspace",
    description:
      "WikiHub works out which pages belong together - from links, names and similar content - and shows it under each page and on a map of the space.",
    keywords: [
      "related pages",
      "backlinks",
      "page map",
      "knowledge graph",
      "graph",
      "links",
      "mentions",
      "orphan pages",
    ],
    body: (
      <>
        <p>
          Nobody has to link pages for WikiHub to know they belong together. In the background,
          about a minute after a page changes, it works out how each page ties to the others:
          a <strong>link</strong> to another page, a page that <strong>names</strong> another by
          its exact title, pages with <strong>similar content</strong> (when semantic search is on),
          and the page tree. Pages are never changed by this.
        </p>
        <ul className="list-disc pl-5 space-y-2 text-sm">
          <li>
            <strong>Related pages</strong> stay out of the page itself. Open the{" "}
            <strong>⋯</strong> menu above the page and choose <strong>Related pages</strong> (it
            shows how many there are), and each is listed with why: linked from this page, links
            to this page, named on this page, names this page, or similar content. Pages from other
            spaces say which space they are in. WikiHub finds them on its own, from links, page
            titles named on a page and similar content; the page map uses them, and search and the
            AI assistant follow them. To make a page easier to find, link it from related pages or
            name other pages by their exact title.
          </li>
          <li>
            <strong>Page map</strong>, at the bottom of the space&apos;s sidebar, draws the
            space&apos;s pages and their ties. Hover a page to light up its neighbours, click it to
            see what it is tied to and open it, or double-click to open it straight away. Colour the
            map by <strong>Group</strong> (pages that tie together) or <strong>Branch</strong> (where
            they sit in the page tree), turn kinds of tie on and off, find a page by name, zoom with
            the wheel or the buttons and drag to move around. The legend names every group; click
            one to show only its pages. <strong>Pages on the map</strong> lists them all for the
            keyboard and screen readers.
          </li>
          <li>
            <strong>All spaces</strong>: switch the map from <strong>This space</strong> to{" "}
            <strong>All spaces</strong>, or click <strong>Page map</strong> on the{" "}
            <strong>Spaces</strong> page, to see every space you can open on one map - with the ties
            between spaces, such as two guides in different spaces about the same tool. It is
            coloured by <strong>Space</strong>, pages of one space sit together, and the search also
            matches space names. A page opens in its own space.
          </li>
          <li>
            <strong>Insights</strong>, beside the map, lists pages tied to nothing (worth linking
            or moving under a related page), pages that join groups otherwise apart, and loosely
            tied groups - pages held together by a chain of single ties; click one to show only
            that group. Picking a page shows the start of its text, so you can tell what it is
            before opening it.
          </li>
        </ul>
        <Callout variant="note" title="WHO SEES WHAT">
          Related pages and the map only ever show pages you may read: a restricted page never
          appears, not even as a tie between two pages you can see. Copies of one page (such as{" "}
          <Code>Page title (1)</Code>) count once. The AI assistant uses the same ties to read a
          few related pages when it answers - see <em>AI assistant</em>.
        </Callout>
      </>
    ),
  },

  {
    id: "content-health",
    title: "Content health: stale pages, broken links, orphans and duplicates",
    category: "Workspace",
    description:
      "For space admins: pages that may be out of date, links that lead nowhere, pages nothing points to and pages that repeat each other - with an AI check of a stale page.",
    keywords: [
      "content health",
      "stale",
      "out of date",
      "outdated",
      "broken links",
      "dead links",
      "orphan pages",
      "duplicates",
      "duplicate pages",
      "conflicts",
      "contradictions",
      "contradiction detector",
      "still correct",
      "review",
      "check with ai",
    ],
    body: (
      <>
        <p>
          Space <strong>Owners and Admins</strong> see <strong>Health</strong> at the bottom of the
          space&apos;s sidebar. It opens a report of what in the space may need attention, in four
          lists. The four checks are listed on the left, each with a line on what it looks for and
          how many it found, under the total of things to look at (or <em>Nothing needs
          attention</em>); the list chosen is shown on the right, and the report opens on the first
          one with something in it. The window keeps one size whichever list is shown - a long list
          scrolls inside it. On a narrow screen the checks become a row of tabs above the list. It
          is worked out when you open it, from what the pages already say - nothing is changed and
          no AI model is called.
        </p>
        <ul className="list-disc pl-5 space-y-2 text-sm">
          <li>
            <strong>Out of date</strong>: pages not edited for <strong>6 months</strong> or more (choose{" "}
            <strong>12</strong> or <strong>24 months</strong> to look further back) although pages tied
            to them - pages linking to them or linked from them, naming them or named by them, with
            similar content, their parent or a child page - were edited in the last 3 months. What they
            say may have been overtaken. Each one lists the newer pages.
          </li>
          <li>
            <strong>Check with AI</strong> (when the AI assistant is on) asks the AI to compare the page
            with up to three of the newer pages and quote what in it they contradict or replace - a
            different number, address, version, step or rule - or to say that nothing does. It counts as
            one AI call; the same pages give the same answer without asking again. Read it as a pointer,
            not a verdict: check before you change anything.
          </li>
          <li>
            <strong>Dismiss: still accurate</strong>: when you read a flagged page and it is still right, Dismiss it and it leaves the list until a related page is edited again; the page itself is not changed. Click any page title in the report to read it in a window over the report (with an Open page button), instead of leaving it.
            It leaves the list until it has gone that long again without an edit.
          </li>
          <li>
            <strong>Broken links</strong>: links on the space&apos;s pages to a page that is not there -
            it never existed or its address changed (<em>Page not found</em>), it is in the Trash, or its
            space is archived. Open the page holding the link to fix or remove it.
          </li>
          <li>
            <strong>Orphans</strong>: pages no other page links to or names; readers find them only
            through the page tree. Top-level and empty pages are left out. Under each one,{" "}
            <strong>Could be linked from</strong> names the pages a link to it would fit in: the closest
            in content (with how similar) and its parent page. Click <strong>Copy link</strong>, open one
            of them, edit it and paste the link where it fits (or write the orphan&apos;s exact title
            there); once saved, the page is no longer an orphan.
          </li>
          <li>
            <strong>Duplicates</strong>: copies of one page (the same title but for a number, such as{" "}
            <Code>Checklist (2)</Code>) and, when semantic search is on, pages saying nearly the same
            thing, with how alike they are in percent. Click <strong>Compare</strong> on a group to set the first two pages side by side.{" "}
            <strong>Page view</strong> (the default) shows each page as it reads, the way the page history
            compares versions; <strong>Line by line</strong> shows numbered, aligned lines: what only the left
            page says is red, what only the right page says green, and the differing words are marked. Consider merging them and moving the copy to the Trash.
          </li>
          <li>
            <strong>Possible conflicts</strong>: pairs of related pages on the same topic (connected by high
            similarity in the Knowledge Graph or by direct links and mentions). Clicking{" "}
            <strong>Detect conflicts</strong> asks the AI to compare technical parameters, network ports,
            rules, versions, and dates between them, pinpointing discrepancies so administrators can resolve them. When it finds some, click <strong>View details</strong> for a table: what differs, what each page says, and what to settle. Being listed does not mean two pages disagree: these are pairs worth checking, shown with a grey icon until checked. When the AI answers <strong>No conflict</strong> the icon turns green; when it finds a discrepancy, amber. When the two pages agree but repeat each other, the AI says <strong>Duplicate content, not a conflict</strong> (blue) and offers <strong>Compare</strong>: merge them rather than settle anything. A pair already listed under Duplicates is not listed here again. Each AI answer has a <strong>Collapse</strong> button that folds it down to its verdict line.
          </li>
        </ul>
        <Callout variant="note" title="WHO SEES WHAT">
          Only the space&apos;s Owners and Admins can open the report. A page from another space is
          listed only if you may read it - a newer page or a duplicate you cannot open is left out.
          Long lists show their first 200 entries with the total.
        </Callout>
      </>
    ),
  },

  {
    id: "unanswered-questions",
    title: "Unanswered questions: what the wiki is missing",
    category: "Administration",
    description:
      "Questions the AI assistant could not answer from the pages, or whose answer was marked Not helpful, grouped so you can write the pages people need.",
    keywords: [
      "unanswered questions",
      "not helpful",
      "thumbs down",
      "feedback",
      "missing documentation",
      "knowledge gaps",
      "questions",
      "ai assistant",
    ],
    body: (
      <>
        <p>
          The pages people need but nobody has written show up as questions the assistant cannot
          answer. <strong>Administration → AI assistant → Unanswered questions</strong> collects them,
          most asked first, so you know which pages to write. System administrators only.
        </p>
        <ul className="list-disc pl-5 space-y-2 text-sm">
          <li>
            <strong>What is collected</strong>: a question asked in the chat or the search box when
            nothing in the pages matched, the pages found did not say, the reply cited no page, or the
            answer came from the internet or the AI&apos;s own knowledge instead of the wiki - and any
            answer someone marked <strong>Not helpful</strong>. Questions about the application itself,
            about one attached file, or sent to the internet from the start (the news, the weather) are
            not. A question asked with files attached in the chat is collected like any other when
            the wiki did not answer it.
          </li>
          <li>
            <strong>Not helpful</strong> sits under each answer in the chat and in the search box. It
            sends the question and the start of the answer here; it can be pressed once per answer.
          </li>
          <li>
            <strong>One entry per question</strong>: the same question typed differently (capitals,
            accents, punctuation) is one entry, with how many times it was asked, who asked, the other
            wordings, why it went unanswered, and the pages that came close. A follow-up such as{" "}
            <em>and how long?</em> is shown as it was understood.
          </li>
          <li>
            <strong>Mark answered</strong> once a page answers it: search for the page and pick it, and
            everyone who asked gets a notification with a link to it - if they may read it. Without a
            page the entry is just closed. <strong>Dismiss</strong> closes a question not worth a page;{" "}
            <strong>Reopen</strong> (under <strong>Resolved</strong>) brings it back, and{" "}
            <strong>Delete</strong> removes it for good. Asked again later, it comes back as a new entry.
          </li>
        </ul>
        <Callout variant="note" title="PRIVACY">
          Each question is kept with the name of whoever asked it, so they can be told when it is
          answered, and removed automatically after <strong>90 days</strong>. Only system administrators
          see them. Switch <strong>Record questions</strong> off to stop collecting; what was collected
          stays until it expires or is deleted.
        </Callout>
      </>
    ),
  },

  // ---------------------------------------------------------------------------
  // WRITING CATEGORY
  // ---------------------------------------------------------------------------
  {
    id: "pages",
    title: "Pages, Sticky Toolbar & Source Editing",
    category: "Writing",
    description:
      "Master the rich-text editor, sticky toolbar, source code editor, and drafts.",
    keywords: [
      "editor",
      "toolbar",
      "sticky",
      "markdown",
      "html",
      "source",
      "draft",
      "autosave",
      "rename",
      "rename page",
      "title",
    ],
    body: (
      <>
        <p>
          WikiHub features a state-of-the-art document editor designed for fast,
          distraction-free writing.
        </p>

        <Screenshot
          src="/help/page-view.png"
          alt="A page with a heading, a bulleted list, a table, and a syntax-highlighted code block, with a page tree sidebar on the left"
          caption="A page once it has real content - headings, a list, a table, and a code block."
        />

        <Callout variant="important" title="STICKY SCROLL TOOLBAR">
          As you scroll down long documents in edit mode, the editor toolbar
          remains fixed at the top of your screen. You can format text, insert
          elements, or switch modes at any time without scrolling back up.
        </Callout>

        <p className="mt-4 font-semibold text-foreground">Editing Modes & Tools:</p>
        <ul className="list-disc pl-5 space-y-2 text-sm">
          <li>
            <strong>Rename a page</strong>: click <strong>Edit</strong>, then click the
            title itself at the top of the page - it becomes editable right there,
            no separate dialog. The page keeps its existing link when you save, so
            anything that already points to it keeps working.
          </li>
          <li>
            <strong>Rich-Text Mode</strong>: WYSIWYG editing with full inline
            formatting tools:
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
            <strong>Markdown &amp; HTML Source Mode</strong>: Click{" "}
            <Code>&lt;Source /&gt;</Code> in the editor header to toggle into raw
            Markdown or HTML code view. Perfect for pasting technical documents,
            inspecting markup, or fine-tuning exact HTML elements.
          </li>
          <li>
            <strong>Automatic Local &amp; Server Drafts</strong>: Every keystroke
            is automatically saved to your browser&apos;s local storage and synced with
            the server. If you accidentally close your browser, your draft is
            restored seamlessly when you return.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: "slash-commands",
    title: "Slash Commands (/) Quick Reference",
    category: "Writing",
    description:
      "Full interactive list of / slash commands for instant block insertion.",
    keywords: [
      "slash",
      "shortcut",
      "heading",
      "callout",
      "table",
      "code",
      "image",
      "todo",
      "toggle",
    ],
    body: (
      <>
        <p>
          Type <Code>/</Code> at the beginning of any empty paragraph to open the{" "}
          <strong>Slash Command Popup Menu</strong>. Keep typing to filter
          commands, or press <Kbd>Enter</Kbd> to insert.
        </p>

        <div className="border-border bg-surface mt-4 overflow-hidden rounded-lg border shadow-xs">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-border bg-surface-sunken border-b font-semibold">
                <th className="p-2.5 w-32">Command</th>
                <th className="p-2.5 w-40">Name</th>
                <th className="p-2.5">Description &amp; Behavior</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              <tr className="hover:bg-surface-hover">
                <td className="p-2.5"><Code>/h1</Code>, <Code>/h2</Code>, <Code>/h3</Code></td>
                <td className="p-2.5 font-medium">Headings</td>
                <td className="p-2.5">Insert Section Heading 1, 2, or 3.</td>
              </tr>
              <tr className="hover:bg-surface-hover">
                <td className="p-2.5"><Code>/bullet</Code></td>
                <td className="p-2.5 font-medium">Bulleted List</td>
                <td className="p-2.5">Create an unordered bulleted list item.</td>
              </tr>
              <tr className="hover:bg-surface-hover">
                <td className="p-2.5"><Code>/numbered</Code></td>
                <td className="p-2.5 font-medium">Numbered List</td>
                <td className="p-2.5">Create a ordered sequential list item.</td>
              </tr>
              <tr className="hover:bg-surface-hover">
                <td className="p-2.5"><Code>/todo</Code></td>
                <td className="p-2.5 font-medium">To-Do List</td>
                <td className="p-2.5">Interactive checkbox item; state persists on save.</td>
              </tr>
              <tr className="hover:bg-surface-hover">
                <td className="p-2.5"><Code>/quote</Code></td>
                <td className="p-2.5 font-medium">Blockquote</td>
                <td className="p-2.5">Border-accented blockquote container.</td>
              </tr>
              <tr className="hover:bg-surface-hover">
                <td className="p-2.5"><Code>/callout</Code></td>
                <td className="p-2.5 font-medium">Callout Alert</td>
                <td className="p-2.5">Highlighted alert callout box with icon.</td>
              </tr>
              <tr className="hover:bg-surface-hover">
                <td className="p-2.5"><Code>/toggle</Code></td>
                <td className="p-2.5 font-medium">Toggle Collapsible</td>
                <td className="p-2.5">Accordion container with expandable/collapsible body.</td>
              </tr>
              <tr className="hover:bg-surface-hover">
                <td className="p-2.5"><Code>/table</Code></td>
                <td className="p-2.5 font-medium">Data Table</td>
                <td className="p-2.5">Insert a multi-column data table matrix.</td>
              </tr>
              <tr className="hover:bg-surface-hover">
                <td className="p-2.5"><Code>/diagram</Code></td>
                <td className="p-2.5 font-medium">Diagram / Mermaid</td>
                <td className="p-2.5">Flowcharts, sequence and ER diagrams drawn from text, with a hand-drawn look and PNG/SVG download. See <em>Diagrams with Mermaid</em>.</td>
              </tr>
              <tr className="hover:bg-surface-hover">
                <td className="p-2.5"><Code>/code</Code></td>
                <td className="p-2.5 font-medium">Code Block</td>
                <td className="p-2.5">Syntax-highlighted code block with a filterable language picker (use the up/down arrow keys to choose) and ten colour themes, light and dark, set per block from the block&apos;s options. In the editor, <strong>Save draft</strong> keeps your edits as a private draft without adding a version to the page history. Inside a code block, Tab / Shift+Tab indent / outdent the selected lines. Outside one, Tab / Shift+Tab indent paragraphs and headings.</td>
              </tr>
              <tr className="hover:bg-surface-hover">
                <td className="p-2.5"><Code>/image</Code></td>
                <td className="p-2.5 font-medium">Image Upload</td>
                <td className="p-2.5">Upload image with corner resize handles &amp; captions. You can also paste a screenshot or copied image straight into the page with Ctrl+V.</td>
              </tr>
              <tr className="hover:bg-surface-hover">
                <td className="p-2.5"><Code>/attachment</Code></td>
                <td className="p-2.5 font-medium">File Attachment</td>
                <td className="p-2.5">Upload file with detail modal &amp; code preview.</td>
              </tr>
              <tr className="hover:bg-surface-hover">
                <td className="p-2.5"><Code>/divider</Code></td>
                <td className="p-2.5 font-medium">Divider Rule</td>
                <td className="p-2.5">Horizontal line separator (<Code>---</Code>).</td>
              </tr>
              <tr className="hover:bg-surface-hover">
                <td className="p-2.5"><Code>/link-to-page</Code></td>
                <td className="p-2.5 font-medium">Page Picker Link</td>
                <td className="p-2.5">Search and insert an inline link to another wiki page.</td>
              </tr>
              <tr className="hover:bg-surface-hover">
                <td className="p-2.5"><Code>/subpage</Code></td>
                <td className="p-2.5 font-medium">Create Sub-page</td>
                <td className="p-2.5">Spawn a new child page under this one, without leaving the editor.</td>
              </tr>
            </tbody>
          </table>
        </div>
      </>
    ),
  },
  {
    id: "images-and-attachments",
    title: "Images, Resizing & File Attachments",
    category: "Writing",
    description:
      "Upload images, drag resize handles, set alignment, captions, and preview files.",
    keywords: ["image", "attachment", "resize", "align", "caption", "preview", "modal", "zoom", "lightbox", "expand"],
    body: (
      <>
        <p>
          WikiHub makes media integration seamless for technical documentation.
        </p>

        <Callout variant="tip" title="DRAG-AND-DROP UPLOADS">
          You can drag images directly from your computer into the editor surface to upload them instantly.
        </Callout>

        <p className="mt-3 font-semibold text-foreground">Image Features:</p>
        <ul className="list-disc pl-5 space-y-2 text-sm">
          <li>
            <strong>Corner Resize Handles</strong>: Click any image in edit mode to
            display visual corner handles. Click and drag the handle to resize the
            pixel width dynamically.
          </li>
          <li>
            <strong>Floating Image Toolbar</strong>: Hover over any image to access
            quick positioning controls: <Code>Align Left</Code>, <Code>Center</Code>,{" "}
            <Code>Align Right</Code>, and <Code>Edit Caption</Code>.
          </li>
          <li>
            <strong>Captions</strong>: Add descriptive captions below images; captions
            are formatted with subtle text for clean presentation.
          </li>
          <li>
            <strong>Click to Zoom</strong>: On a published page (not while editing),
            click any image to open it full-screen. Scroll or double-click to zoom in
            and out, drag to pan around once zoomed, and use the toolbar&apos;s{" "}
            <Code>+</Code>/<Code>-</Code> buttons or the reset icon for precise control.
            Click anywhere outside the image, press <Code>Esc</Code>, or use the{" "}
            <Code>X</Code> button to close it.
          </li>
        </ul>

        <p className="mt-4 font-semibold text-foreground">File Attachments:</p>
        <p className="text-sm">
          Upload PDF documents, archives (<Code>.zip</Code>, <Code>.tar.gz</Code>), code
          files, video, or Office documents the same way. Clicking any attachment opens
          the same interactive preview modal - see the{" "}
          <strong>Attachments &amp; Media</strong> guide for what each file type can do
          once it&apos;s uploaded, including in-place Office editing, PowerPoint
          slideshows, and video Picture-in-Picture.
        </p>
      </>
    ),
  },
  {
    id: "tables-and-codeblocks",
    title: "Tables, Code Blocks & Interactive Components",
    category: "Writing",
    description:
      "Manage multi-column tables, syntax highlighting, 1-click copy, and checkable tasks.",
    keywords: [
      "table",
      "codeblock",
      "syntax",
      "toggle",
      "collapsible",
      "todo",
      "copy",
    ],
    body: (
      <>
        <p>
          Present structured information using advanced interactive blocks.
        </p>

        <p className="mt-3 font-semibold text-foreground">1. Data Tables:</p>
        <Screenshot
          src="/help/table-crop.png"
          alt="A rendered table with a header row and four data rows"
          caption="A table, rendered in a page."
        />
        <ul className="list-disc pl-5 space-y-1 text-sm">
          <li>
            Hover over table cells to reveal action chevrons for inserting/deleting
            rows and columns.
          </li>
          <li>Toggle header row formatting to highlight column titles.</li>
          <li>Cells support rich inline formatting (links, bold, inline code).</li>
        </ul>

        <p className="mt-4 font-semibold text-foreground">
          2. Syntax-Highlighted Code Blocks:
        </p>
        <Screenshot
          src="/help/codeblock-crop.png"
          alt="A syntax-highlighted TypeScript code block with a language label"
          caption="A code block, syntax-highlighted by language."
        />
        <ul className="list-disc pl-5 space-y-1.5 text-sm">
          <li>
            Automatic syntax highlighting powered by Prism/HLJS for over 40
            languages (Python, TypeScript, Go, Rust, SQL, Bash, Dockerfile, etc.).
          </li>
          <li>
            <strong>Options Bar</strong>: Click the top-right options icon on any code
            block to open the <strong>Code Block Details Modal</strong> to set a language,
            title, or line numbers.
          </li>
          <li>
            <strong>1-Click Copy</strong>: Readers can click the <Code>Copy</Code>{" "}
            button to copy raw code to their clipboard instantly.
          </li>
        </ul>

        <p className="mt-4 font-semibold text-foreground">
          3. Collapsible Toggles &amp; To-Do Lists:
        </p>
        <ul className="list-disc pl-5 space-y-1 text-sm">
          <li>
            <strong>Toggle Blocks</strong>: Collapse lengthy secondary content (such as
            changelogs or raw payloads) under an expandable chevron.
          </li>
          <li>
            <strong>Checkable To-Do Lists</strong>: Create task checklists. Clicking a
            checkbox toggles its completed state and persists when saved.
          </li>
        </ul>
      </>
    ),
  },

  {
    id: "diagrams",
    title: "Diagrams with Mermaid",
    category: "Writing",
    description:
      "Draw flowcharts, sequence and ER diagrams from a few lines of text, and edit them later without redrawing.",
    keywords: [
      "diagram",
      "mermaid",
      "flowchart",
      "sequence",
      "er diagram",
      "class diagram",
      "state diagram",
      "git graph",
      "hand-drawn",
      "svg",
      "png",
    ],
    body: (
      <>
        <p>
          A diagram is text, so anyone can change it later without redrawing a picture. Type{" "}
          <Code>/diagram</Code> (or <Code>/mermaid</Code>) on an empty line and choose{" "}
          <strong>Diagram / Mermaid</strong>.
        </p>
        <Screenshot
          src="/feature-discovery/diagrams.png"
          alt="A page with a flowchart: Browser, Gateway, API service, Database, Job queue, Worker and Object storage"
          caption="A flowchart that stays sharp at any zoom."
        />
        <ul className="list-disc pl-5 space-y-2 text-sm">
          <li>
            <strong>Templates</strong>: start from Flowchart, Sequence diagram, Class diagram,
            State diagram, Entity Relationship (ER), Git graph or Architecture flow.
          </li>
          <li>
            <strong>Edit diagram</strong> opens the editor; <strong>Done</strong> closes it. View it
            as <strong>Preview</strong>, <strong>Split</strong> (code and result side by side) or{" "}
            <strong>Code</strong>.
          </li>
          <li>
            <strong>Look</strong>: <strong>Classic</strong> or <strong>Hand-drawn</strong>, and left,
            centre or right alignment, with an optional caption underneath.
          </li>
          <li>
            <strong>Zoom diagram</strong> opens it larger for a big picture.
          </li>
          <li>
            <strong>Copy and download</strong>: copy the image as PNG, copy the Mermaid code, or
            download PNG, SVG or a <Code>.mmd</Code> file.
          </li>
        </ul>
        <Callout variant="tip" title="WHEN IT DOES NOT DRAW">
          If the text is not valid Mermaid, the diagram says <em>Syntax error in diagram</em> and
          keeps your code so you can fix it. A diagram counts as one line in the page&apos;s history,
          so adding or changing one shows up in a revision comparison.
        </Callout>
      </>
    ),
  },
  {
    id: "history-and-export",
    title: "Revision History, Visual Diff & Export",
    category: "Writing",
    description:
      "Compare document revisions, restore past versions safely, and export to PDF, HTML, or Word.",
    keywords: [
      "revision",
      "history",
      "compare",
      "diff",
      "restore",
      "pdf",
      "html",
      "word",
      "docx",
      "export",
    ],
    body: (
      <>
        <p>
          WikiHub keeps a complete, immutable audit trail of every change saved to a
          page.
        </p>

        <Screenshot
          src="/help/history-timeline.png"
          alt="The Revision History panel: a list of versions on the left, and a side-by-side diff comparing two revisions on the right with additions highlighted"
          caption="Revision History - a version list, and a side-by-side diff of any two revisions."
        />

        <Callout variant="tip" title="REVISION RESTORE SAFETY">
          Restoring an old revision never deletes history! Restoring creates a brand
          new revision with the older content, so all intermediate revisions remain
          intact forever.
        </Callout>

        <p className="mt-3 font-semibold text-foreground">History Features:</p>
        <ol className="list-decimal pl-5 space-y-2 text-sm">
          <li>
            <strong>Page History Timeline</strong>: Click <strong>History</strong> in the
            page action bar to view a chronological list of revisions with author,
            timestamp, and change summary.
          </li>
          <li>
            <strong>Visual Diff Comparison</strong>: Select any two revisions to compare
            changes side-by-side or inline. Additions are highlighted in green,
            and deletions are highlighted in red. <strong>Page view</strong> (the default) shows each
            version as it reads, with any diagram, code block, callout, quote, table or image that changed
            tinted red or green. <strong>Line by line</strong> sets the two versions out as numbered,
            aligned lines with the changed words marked; a diagram or an image counts as a line, so adding
            one shows as an addition. When the
            words are the same but a version was still saved, a note says what changed instead - table
            column widths, styles, links, images or formatting. The first version (v1) has nothing earlier to
            compare with, so it is simply shown as it is.
          </li>
          <li>
            <strong>View change on Home</strong>: <strong>(view change)</strong> beside an
            activity shows only what that change did - that version against the one
            before it, line by line - with <strong>Full history</strong> a click away. The
            entry that created a page is marked <strong>New page</strong> instead, as
            there is no earlier version to compare with - also for an imported page that keeps an older
            creation date.
          </li>
          <li>
            <strong>Export</strong>: Open <strong>Export</strong> in page actions to
            download the page as PDF, HTML, or Word. PDF and HTML are rendered from
            the exact page you see on screen, so colors, fonts, code highlighting,
            callouts, and tables come out looking identical to the live page - not a
            re-formatted approximation of it.
          </li>
        </ol>

        <Callout variant="note" title="WHAT LOOKS DIFFERENT IN AN EXPORT">
          A collapsed toggle section exports fully expanded, since a static file has
          no way to click it open. Word is the one format with a real ceiling: its
          .docx format has no equivalent of a CSS rounded corner, shadow, or
          gradient, so a callout or code block comes out as a square shaded
          paragraph - faithful in color and text, not in exact shape. PDF and HTML
          have no such limit.
        </Callout>
        <h3 className="mt-6 text-base font-semibold">Looking at one change</h3>
        <p>
          In the activity feed on Home, an update reads <em>(view change)</em>. Click it to open what
          that one change did: the version before against the version after, line by line.
        </p>
        <ul className="list-disc pl-5 space-y-2 text-sm">
          <li>
            <strong>View</strong> switches between <strong>Line by line</strong> and{" "}
            <strong>Page view</strong>. The first version is compared with an empty document,
            because there is nothing earlier.
          </li>
          <li>
            When only the layout changed, the words are the same and WikiHub says so, naming what
            moved: column widths, styles and colours, link addresses, images or formatting.
          </li>
          <li>
            <strong>Full history</strong> and <strong>Open page</strong> take you from the change
            to the whole timeline or to the page.
          </li>
        </ul>
        <p>
          With the AI assistant set up, <strong>AI Summary</strong> explains the change in words.
          One-click questions ask <em>what rules changed</em>, <em>summarize key changes</em> or{" "}
          <em>what was removed</em>, you can type your own question about the diff, and{" "}
          <strong>Suggest commit message</strong> proposes a one-line summary to copy.
        </p>
        <p>
          When you save an edit, the <strong>Change note</strong> box is where you say what you
          changed; <strong>Suggest with AI</strong> drafts it from the edit. The note shows beside
          the version in the history.
        </p>

      </>
    ),
  },
  {
    id: "drafts-and-autosave",
    title: "Draft Auto-save & Recovery",
    category: "Writing",
    description:
      "Every edit is safeguarded by a server-synced draft, with a recovery banner if you never actually published it.",
    keywords: [
      "draft",
      "autosave",
      "auto-save",
      "recovery",
      "discard",
      "unsaved",
      "conflict",
    ],
    body: (
      <>
        <p>
          Publishing a page (clicking <Code>Save</Code>) and merely having unsaved
          changes are two different things in WikiHub - a dedicated draft system sits
          between them so a closed tab or a crashed browser never costs you real work.
        </p>

        <ul className="list-disc pl-5 space-y-2 text-sm">
          <li>
            <strong>Auto-save toggle</strong>: while editing, switch on{" "}
            <Code>Auto-save</Code> (in the editor toolbar) to save your in-progress edit
            to the server every 30 seconds - separately from actually publishing the
            page. A local copy is also kept in your browser as a fallback.
          </li>
          <li>
            <strong>Recovering a draft</strong>: if you navigate away (or your browser
            closes) with an unpublished draft still pending, coming back to that page
            shows a <Code>Draft not released</Code> banner - &ldquo;This draft was last
            saved on {"{date}"} and has not been saved to the page.&rdquo; Click{" "}
            <strong>Open editor</strong> to resume exactly where you left off, or{" "}
            <strong>Discard draft</strong> to throw it away.
          </li>
          <li>
            <strong>Conflict warning</strong>: if someone else published changes to the
            page after your draft was created, the banner adds{" "}
            <em>&ldquo;The page has changed since this draft was created.&rdquo;</em> so
            you know to check for overlap before resuming.
          </li>
        </ul>

        <Callout variant="tip" title="DISCARDING IS SAFE, NOT SILENT">
          <strong>Discard draft</strong> asks &ldquo;Discard unreleased draft?&rdquo;
          before doing anything - it only ever removes the saved draft and restores the
          page to its current, already-published content.
        </Callout>
      </>
    ),
  },
  {
    id: "realtime-collaboration",
    title: "Real-Time Collaborative Editing",
    category: "Writing",
    description:
      "Edit any wiki page simultaneously with teammates using live cursors, a shared live draft, and automatic co-author attribution.",
    keywords: [
      "collaborative editing",
      "real-time",
      "co-edit",
      "shared draft",
      "cursors",
      "jump to cursor",
      "publish",
      "co-authors",
      "yjs",
    ],
    body: (
      <>
        <p>
          When collaborative editing is enabled by your administrator, clicking{" "}
          <strong>Edit</strong> joins a shared real-time session for that page. Both the
          page title and rich-text body sync automatically across every active editor
          while readers continue seeing the last published version.
        </p>

        <ul className="mt-3 list-disc pl-5 space-y-2 text-sm">
          <li>
            <strong>Live cursors &amp; Jump to cursor</strong>: each active teammate is
            assigned a distinct colour for their caret and selection. Click an editing
            teammate&apos;s avatar in the presence bar to jump directly to their cursor.
          </li>
          <li>
            <strong>Shared Live Draft</strong>: edits stay in one shared unpublished
            draft even after you click <Code>Close</Code>. While unpublished edits exist,
            editors viewing the page see an <em>Unpublished collaborative draft</em> banner
            with <strong>Continue editing</strong> and <strong>Discard draft</strong>{" "}
            actions.
          </li>
          <li>
            <strong>Publish &amp; Co-authors</strong>: clicking <Code>Publish</Code>{" "}
            saves one clean revision to <strong>Revision History</strong> and credits all
            teammates who contributed since the previous publish as co-authors, without
            kicking other active editors out of the editor.
          </li>
          <li>
            <strong>Markdown &amp; HTML source modes</strong>: you can switch to{" "}
            <Code>Markdown</Code> or <Code>HTML</Code> when editing alone, but source modes
            are temporarily locked while two or more people are editing together.
          </li>
          <li>
            <strong>Resilience &amp; security</strong>: brief network drops show a{" "}
            <em>Reconnecting...</em> status and let you keep typing locally until
            reconnected (publishing pauses until synced). If edit permission is revoked,
            your session expires, or an admin disables collaborative editing, the editor
            switches safely to read-only. Collaborative sync is also disabled while an
            administrator is impersonating another account.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: "page-templates",
    title: "Page Templates",
    category: "Writing",
    description:
      "Start new pages from built-in, global, or space templates, or save any existing page as a reusable template.",
    keywords: [
      "template",
      "page templates",
      "meeting notes",
      "runbook",
      "adr",
      "post-mortem",
      "onboarding",
      "rfc",
      "save as template",
    ],
    body: (
      <>
        <p className="text-sm">
          When creating a page, pick <strong>Blank page</strong> or start from a
          ready-made template. Every space includes 18 built-in templates (Meeting
          Notes, Operations Runbook, ADR, Incident Post-mortem, Team Onboarding
          Guide, Technical Proposal / RFC, PRD, Sprint Retrospective, Project Plan,
          Release Notes, API Specification, System Architecture, Deployment
          Checklist, Security Review, Weekly Status Update, 1:1 Notes, SOP, and
          Troubleshooting &amp; FAQ) alongside any global or space templates your
          team has created.
        </p>
        <ul className="mt-3 list-disc pl-5 space-y-1 text-sm">
          <li>
            <strong>Use a template</strong>: open <strong>Create page</strong>, filter
            by Space, Global, or Built-in, preview the structure, and create the page.
          </li>
          <li>
            <strong>Save an existing page as a template</strong>: open a page&apos;s
            <strong>More</strong> menu and choose <strong>Save as template</strong>{" "}
            (available to Space Owners, Space Admins, and System Administrators).
          </li>
          <li>
            <strong>Manage templates</strong>: Space Owners and Admins manage space
            templates from <strong>Templates</strong> at the bottom of the space
            sidebar; System Administrators manage global templates under{" "}
            <strong>Administration → Templates</strong>. Templates are included in
            full backups and restores.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: "format-conversion",
    title: "Switching Between Rich Text, Markdown & HTML",
    category: "Writing",
    description:
      "Convert a page's underlying format on the fly, with an explicit warning about what a lossy conversion changes.",
    keywords: [
      "markdown",
      "html",
      "convert",
      "live preview",
      "split",
      "source",
      "lossy",
    ],
    body: (
      <>
        <p>
          Switching a page&apos;s edit mode between <strong>Rich text</strong> and{" "}
          <strong>Markdown</strong> source is not just a different view of the same
          data - the underlying content format actually changes, so WikiHub confirms it
          first.
        </p>

        <Callout variant="warning" title="CONVERT TO MARKDOWN IS LOSSY-AWARE">
          Markdown cannot represent every rich-text feature - text colors, cell
          backgrounds, and merged table cells have no Markdown syntax. To preserve them
          anyway, WikiHub embeds their raw HTML directly inside the Markdown source
          rather than silently dropping them. Converting back to HTML is always
          lossless.
        </Callout>

        <p className="mt-3 font-semibold text-foreground">
          While editing in Markdown source:
        </p>
        <ul className="list-disc pl-5 space-y-1.5 text-sm">
          <li>
            <strong>Live preview</strong>: toggle a rendered preview of your Markdown
            alongside the raw source.
          </li>
          <li>
            <strong>Split / Full layout</strong>: choose side-by-side source-and-preview,
            or a preview-only view for proofreading before you save.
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
    title: "Previewing Files Without Leaving the Page",
    category: "Attachments & Media",
    description:
      "Open any uploaded file - image, PDF, video, code, or Office document - in a live preview modal, no download required.",
    keywords: [
      "attachment",
      "preview",
      "modal",
      "pdf",
      "zoom",
      "rotate",
      "download",
      "code",
      "search",
    ],
    body: (
      <>
        <p>
          Click any attachment in a page to open the <strong>Attachment details</strong>{" "}
          modal - the same modal for every file type, with a preview panel that adapts
          to what the file actually is:
        </p>

        <Screenshot
          src="/help/attachment-preview.png"
          alt="The Attachment details modal, showing an image preview and a Download button"
          caption="Attachment details - preview panel on top, Download always available."
        />

        <ul className="list-disc pl-5 space-y-2 text-sm">
          <li>
            <strong>Images</strong>: zoom and pan.
          </li>
          <li>
            <strong>PDFs</strong>: continuous multi-page viewer with zoom out / actual
            size / zoom in, a <strong>Rotate pages</strong> button (90° steps), and an
            expand-to-full-size toggle.
          </li>
          <li>
            <strong>Video</strong>: full playback controls plus subtitles, audio-track
            switching, and Picture-in-Picture - see{" "}
            <em>Video: Subtitles, Audio Tracks &amp; Picture-in-Picture</em> below.
          </li>
          <li>
            <strong>Word, Excel &amp; PowerPoint</strong>: a faithful rendered preview
            (with its own zoom controls) and, while you are editing the page, an{" "}
            <strong>Edit</strong> button - see <em>Editing Word, Excel &amp; PowerPoint
            in Place</em> below.
          </li>
          <li>
            <strong>Code &amp; text files</strong> (<Code>.py</Code>, <Code>.ts</Code>,{" "}
            <Code>.json</Code>, <Code>.md</Code>, <Code>.log</Code>, etc.):
            syntax-highlighted with line numbers, a <strong>Search content…</strong> box
            with a match counter and Previous/Next-match navigation (
            <Kbd>Enter</Kbd> / <Kbd>Shift</Kbd>+<Kbd>Enter</Kbd> to cycle matches), and a
            word-wrap toggle.
          </li>
          <li>
            <strong>Everything else</strong> (archives, binaries, unrecognized types):
            file details and a <strong>Download</strong> button.
          </li>
        </ul>

        <Callout variant="tip" title="FILE DETAILS AT A GLANCE">
          Hover the <Code>ⓘ</Code> icon next to the &ldquo;Attachment details&rdquo;
          title for filename, size, MIME type, and upload date - without opening
          Download.
        </Callout>

        <p className="mt-3 text-sm text-muted-foreground">
          Real-world use case: checking the exact contents of a teammate&apos;s{" "}
          <Code>config.json</Code>, reviewing a signed PDF contract, or eyeballing a
          design PNG - all without ever leaving the wiki page it&apos;s attached to.
        </p>
      </>
    ),
  },
  {
    id: "ask-about-attachments",
    title: "Searching and Asking About Attached Files",
    category: "Attachments & Media",
    description:
      "The words inside attached Word, Excel, PDF and HTML files are searchable, and the AI assistant can answer from them - or from one file alone.",
    keywords: [
      "attachment",
      "file",
      "pdf",
      "word",
      "excel",
      "search",
      "ask",
      "assistant",
      "notebook",
      "scanned",
      "đính kèm",
    ],
    body: (
      <>
        <p>
          You do not have to import a document to make it findable. When a Word, Excel, CSV,
          PDF, HTML, Markdown, OpenDocument, RTF, EPUB or text file is attached to a page,
          WikiHub reads the words inside it in the background (usually within a minute or two)
          and never changes the file.
        </p>
        <ul className="list-disc pl-5 space-y-2 text-sm">
          <li>
            <strong>Search</strong> finds the page by the words in its files. When the words are
            only in a file, the result says <Code>In the attached file ...</Code> and shows the
            matching text from it.
          </li>
          <li>
            <strong>The AI assistant</strong> answers from attached files as it does from pages.
            Under each source page it names the files the answer was read from; click one to
            open it.
          </li>
          <li>
            <strong>Ask about one file</strong>: open the page&apos;s <Code>Attachments</Code> list
            and click <Code>Ask about this file</Code>. The chat then answers from that file only
            (like a notebook with one source) - not from the rest of the wiki or the internet -
            and shows <Code>Asking about ...</Code> above the box. Try{" "}
            <Code>Summarise this file</Code>. Click the <Code>×</Code> on that label to ask the
            whole wiki again.
          </li>
          <li>
            Each file in the <Code>Attachments</Code> list says whether its words could be read:{" "}
            <Code>Content read</Code>, <Code>Reading…</Code>, <Code>Scanned PDF</Code> (page
            images with no selectable text; WikiHub does not run text recognition on them),{" "}
            <Code>Too large to read</Code> (over 50 MB), <Code>Could not read</Code> (damaged or
            password-protected) or <Code>No text</Code>. Images, videos and archives are not read.
          </li>
          <li>
            Only files the page still links to count: remove a file from the page and its words
            leave search too. A file edited in the office editor, or replaced, is read again.
          </li>
          <li>
            Nobody finds or hears anything from a file they could not open: a file counts only
            for people who may read the page it is attached to.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: "office-editing",
    title: "Editing Word, Excel & PowerPoint in Place",
    category: "Attachments & Media",
    description:
      "Open the built-in document editor directly from an attachment preview - no download, edit, and re-upload cycle.",
    keywords: [
      "onlyoffice",
      "word",
      "excel",
      "powerpoint",
      "docx",
      "xlsx",
      "pptx",
      "edit",
      "autosave",
    ],
    body: (
      <>
        <p>
          WikiHub can embed a full <strong>ONLYOFFICE</strong> document editor directly
          inside the attachment preview modal for <Code>.docx</Code>,{" "}
          <Code>.xlsx</Code>, and <Code>.pptx</Code> files - the same ribbon, formulas,
          formatting, and slide layouts as the desktop apps, running in the browser.
        </p>

        <ol className="list-decimal pl-5 space-y-2 text-sm">
          <li>
            While <strong>editing</strong> the page (the Edit button only appears in
            edit mode, not for someone just reading the page), open the attachment and
            click <strong>Edit</strong> (pencil icon) next to Download.
          </li>
          <li>
            Changes <strong>autosave</strong> as you type - there is no manual Save
            button, and the toolbar shows <Code>Saving changes…</Code> or{" "}
            <Code>{"{filename}"} · Changes save automatically</Code>. Every save bumps
            the attachment&apos;s revision, so it stays accounted for in the page&apos;s
            activity.
          </li>
          <li>
            Click <strong>Back to preview</strong> to return to the read-only render at
            any time.
          </li>
        </ol>

        <Callout variant="note" title="ONLY .DOCX / .XLSX / .PPTX ARE EDITABLE">
          Other Office formats - <Code>.doc</Code>, <Code>.ppt</Code>,{" "}
          <Code>.xls</Code>, <Code>.odp</Code>, <Code>.ods</Code>, and template variants
          like <Code>.dotx</Code>/<Code>.potx</Code>/<Code>.xltx</Code> - preview
          correctly but must be edited elsewhere and re-uploaded.
        </Callout>

        <Callout variant="warning" title="REQUIRES AN ADMIN-CONNECTED DOCUMENT SERVER">
          The Edit button only appears when an administrator has configured and
          connected an ONLYOFFICE Document Server. If it&apos;s missing entirely, or
          shows &ldquo;The workspace document editor is not configured,&rdquo; ask your
          administrator.
        </Callout>

        <p className="mt-3 text-sm text-muted-foreground">
          Real-world use case: fixing a typo in a shared spec <Code>.docx</Code> or
          updating a budget <Code>.xlsx</Code> without leaving the wiki or e-mailing a
          new copy back and forth.
        </p>
      </>
    ),
  },
  {
    id: "video-playback",
    title: "Video: Subtitles, Audio Tracks & Picture-in-Picture",
    category: "Attachments & Media",
    description:
      "Play uploaded videos with subtitle and audio-track switching, and keep watching in a floating window while you work elsewhere.",
    keywords: [
      "video",
      "subtitle",
      "caption",
      "audio track",
      "picture-in-picture",
      "pip",
      "mp4",
    ],
    body: (
      <>
        <p>
          Click a video attachment to open the standard HTML5 player with play/pause,
          seek, volume, and fullscreen.
        </p>

        <ul className="list-disc pl-5 space-y-2 text-sm">
          <li>
            <strong>Subtitles</strong>: if the video has caption tracks, a{" "}
            <strong>Subtitles</strong> button appears in the preview toolbar - pick a
            track, or <Code>Off</Code>.
          </li>
          <li>
            <strong>Audio tracks</strong>: for videos with more than one audio track, an{" "}
            <strong>Audio track</strong> picker lets you switch between them (only where
            the browser itself exposes multiple tracks - not every format supports
            this).
          </li>
          <li>
            <strong>Picture-in-Picture</strong>: use the PiP icon in the player&apos;s
            own controls (or right-click → <em>Picture in Picture</em>) to pop the video
            into a small floating window that stays on top of every other window and
            tab.
          </li>
        </ul>

        <Callout variant="tip" title="PIP KEEPS PLAYING THROUGH A CLOSED MODAL">
          Closing the attachment preview while a video is floating in Picture-in-Picture
          does <strong>not</strong> stop it - exactly like closing a browser tab
          doesn&apos;t stop a PiP video elsewhere on the web. Leaving PiP (its own
          &ldquo;back to tab&rdquo; or close control) reopens the preview automatically,
          resuming right where you left off. Only closing that reopened preview actually
          stops playback.
        </Callout>

        <p className="mt-3 text-sm text-muted-foreground">
          Real-world use case: watching a recorded demo or training clip in the corner
          of your screen while you take notes or reply in chat in another tab.
        </p>
      </>
    ),
  },
  {
    id: "pptx-slideshow",
    title: "Presenting a PowerPoint Deck: Fullscreen Slideshow",
    category: "Attachments & Media",
    description:
      "Run a PowerPoint attachment as a real fullscreen slideshow, straight from its preview.",
    keywords: [
      "powerpoint",
      "pptx",
      "slideshow",
      "present",
      "presentation",
      "fullscreen",
    ],
    body: (
      <>
        <p>
          Open any <Code>.pptx</Code> attachment - it renders as a paginated deck with a
          thumbnail rail on the left and the current slide on the right. Use the
          on-screen <Code>‹ ›</Code> arrows, or <Kbd>←</Kbd>/<Kbd>→</Kbd>, to move
          between slides at any time.
        </p>

        <ol className="list-decimal pl-5 space-y-2 text-sm">
          <li>
            Click <strong>Present</strong> (the small monitor icon in the toolbar) to
            start a fullscreen slideshow: the deck fills the entire screen,
            letterboxed to the slide&apos;s own aspect ratio, with no browser chrome or
            thumbnail rail in the way.
          </li>
          <li>
            Press <Kbd>Esc</Kbd>, or click the <Code>✕</Code> in the top-right corner,
            to exit - back to the normal preview, not the whole attachment window.
          </li>
        </ol>

        <p className="mt-3 text-sm text-muted-foreground">
          Real-world use case: presenting a slide deck straight from the wiki page
          it&apos;s attached to during a meeting, with no extra software and no
          re-downloading the file first.
        </p>
      </>
    ),
  },
  {
    id: "importing-documents",
    title: "Importing Documents as New Pages",
    category: "Attachments & Media",
    description:
      "Turn existing Word, PDF, Excel, Markdown, and other documents - or a Google Sheets or Docs link - into wiki pages in bulk, no copy-pasting.",
    keywords: [
      "import",
      "docx",
      "pdf",
      "excel",
      "xlsx",
      "csv",
      "google sheets",
      "google docs",
      "spreadsheet",
      "markdown",
      "epub",
      "convert",
      "bulk",
      "drag and drop",
    ],
    body: (
      <>
        <p>
          From any page, open the <Code>⋯</Code> menu and choose{" "}
          <strong>Import from file…</strong>.
        </p>

        <Screenshot
          src="/help/import-dialog.png"
          alt="The Import pages from files dialog, with a drop zone reading 'Drop Word, PDF, HTML or Markdown files here' and a Choose files button"
          caption="Import pages from files - drag and drop, or browse, up to 20 at once."
        />

        <ul className="list-disc pl-5 space-y-2 text-sm">
          <li>
            Drag and drop, or browse for, up to <strong>20 files</strong> at once.
            Supported formats: Word (<Code>.docx</Code>), OpenDocument Text (
            <Code>.odt</Code>), Rich Text (<Code>.rtf</Code>), EPUB (
            <Code>.epub</Code>), HTML (<Code>.html</Code>/<Code>.htm</Code>), Markdown (
            <Code>.md</Code>/<Code>.markdown</Code>), PDF (<Code>.pdf</Code>), Excel (
            <Code>.xlsx</Code>) and CSV (<Code>.csv</Code>).
          </li>
          <li>
            <strong>Excel and CSV</strong>: each sheet becomes a <strong>table</strong>, its first
            row the header row. A workbook with one sheet is one page; one with several becomes a
            page named after the file, listing its sheets, with each sheet as a child page under it
            (re-importing it with <strong>Replace existing</strong> updates those sheet pages
            rather than adding copies). Merged cells, bold / italic / underline / strike-through, text and fill
            colours, alignment, line breaks and links carry over, and numbers and dates read as the
            sheet shows them (<Code>1,234.50</Code>, <Code>12.5%</Code>,{" "}
            <Code>31/01/2026</Code>). <strong>Column widths are fitted to the content</strong>, not
            copied from the sheet: a column of paragraphs gets the room (never narrower than a
            readable line), a column of numbers or codes stays narrow, and a long header wraps
            rather than widening its column, so rows stay a sensible height. A column follows the
            length most of its cells have, not its longest: a few long cells (notes above the
            table) wrap rather than widening a whole column of short codes. A table with many
            columns of text scrolls sideways instead of squeezing them. Widths can still be dragged
            in the editor afterwards. A formula comes in as the value it last calculated. Hidden
            sheets, charts, pictures and comments are left out (a hidden sheet is named in the
            file&apos;s notes), and a very large sheet is cut to what one page can hold, with a note
            saying how many rows came in. A CSV file may use commas, semicolons or tabs.
          </li>
          <li>
            <strong>Google Sheets or Docs link</strong>: paste the file&apos;s address (
            <Code>https://docs.google.com/spreadsheets/d/…</Code> or{" "}
            <Code>https://docs.google.com/document/d/…</Code>) into the{" "}
            <em>Google Sheets or Docs link</em> box under the drop zone, on its own or together with
            files. WikiHub downloads it - a sheet with every tab, imported like an Excel file; a doc
            as a Word file, so it can be reviewed and translated like one - and the page is named
            after the file. It must be shared with <strong>Anyone with the link</strong> (Share →
            General access) - WikiHub does not sign in to Google, so a private file is refused with a
            message saying to share it. The page is a copy: later edits in Google do not reach it;
            import again and choose <strong>Replace existing</strong> to refresh it.
          </li>
          <li>
            Each file becomes a new <strong>child page</strong> under the page you
            started from (or at the top level of the space, from Home) - headings,
            formatting, and images carry over automatically.
          </li>
          <li>
            The new page is named after the <strong>file name</strong>, extension
            dropped (<Code>Runbook-v2.docx</Code> becomes a page titled{" "}
            <Code>Runbook-v2</Code>) - not after a heading or title inside the
            document.
          </li>
          <li>
            Import runs as a background job with a live per-file progress indicator
            (queued / running / complete / failed), each finished file linking straight
            to its new page, so you can keep working while a large batch converts.
          </li>
          <li>
            <strong>Review with AI after importing</strong> (on by default; the choice is
            remembered). Once a page is made, WikiHub reads the original file again, on its own, and
            compares it with the page: text that went missing, a heading of another level, a list
            or code or quote that became plain paragraphs, a table that fell apart, repeated page
            headers and footers, blocks in another order, and how it looks (an indented line in a table cell turned into a quote, unreadable text on a coloured cell, black forced on every run). What is certain is mended at once; if
            the AI assistant is set up, it mends the rest, a few blocks at a time and using the
            editor&apos;s own formats (lists, tables, code blocks, quotes, callouts). A change is
            kept only if the page then matches the file better and lost no text. Each file shows
            the result in the progress card (<Code>Reviewed: 3 fixes, now it matches the original</Code>
            or how many differences are left, with notes), and the page as it was converted stays in
            its history, so you can restore it. Word, HTML and PDF files are reviewed; the other
            types are imported as before. A clean file costs no AI call, and a review that fails
            never costs the import. While a file is being reviewed its card shows a live log
            (<Code>Reading the original file again... Compared 439 blocks with 314: 14 differences...
            Asking the AI assistant about 12 differences... 3 changes proposed, 2 kept</Code>), and the
            same log stays under the file as <em>Review log</em> once it is done. Lists keep their
            nesting too: Word indents by how far in a paragraph sits, which the converter ignores, so
            the review reads those indents again and nests the list as the file does.
          </li>
          <li>
            <strong>Translate with AI</strong> turns each page into <em>English</em> or{" "}
            <em>Tiếng Việt</em> once it has been made (the default keeps the document&apos;s own
            language). The AI assistant translates the text piece by piece &mdash; every paragraph,
            list item, table cell and heading &mdash; and each piece goes back only if its tags, links,
            image sources and code are exactly as they were, so tables, lists, images, colours and
            widths of the page do not change; code blocks and inline code are never translated, and
            product names and abbreviations are kept. It runs after the review, shows a live
            <em> Translation log</em> on the file&apos;s card, and the page in its own language stays
            in its history. A piece the model got wrong is left in its own language and counted. It
            needs the AI assistant to be set up; a document already in the language you chose is not
            translated, and a very large one is skipped. Both options sit under <em>AI options</em> in
            the import dialog, each with a one-line summary and an <strong>i</strong> button that
            explains it in full on hover; <em>Original language</em> keeps the text as it is.
            Translating is many small calls, so it has its own hourly allowance, and the page title
            stays the file&apos;s name. If a translation says it could not finish, import the file
            again.
          </li>
        </ul>

        <Callout variant="note" title="NOT THE SAME AS CONFLUENCE IMPORT">
          This is different from <strong>Confluence Archive Import</strong> under{" "}
          <strong>Administration &gt; Backup</strong>: that one restores a whole
          exported Confluence <em>space</em>, including permissions and history, and is
          admin-only. <strong>Import from file…</strong> converts individual documents
          into fresh pages, and is available to anyone who can edit the space.
        </Callout>

        <p className="mt-3 text-sm text-muted-foreground">
          Real-world use case: migrating a folder of existing Word or PDF runbooks into
          the wiki as a properly organized page tree, in one pass.
        </p>
      </>
    ),
  },

  // ---------------------------------------------------------------------------
  // ACCOUNT CATEGORY
  // ---------------------------------------------------------------------------
  {
    id: "your-account",
    title: "Profile, Password Security & Active Sessions",
    category: "Account",
    description:
      "Update profile identity, enforce password security, and manage active sessions.",
    keywords: ["avatar", "change password", "authentication", "session", "profile", "logout"],
    body: (
      <>
        <p>
          Manage your personal account preferences under <strong>Account</strong>{" "}
          from the profile menu.
        </p>

        <Screenshot
          src="/help/account-profile.png"
          alt="The Your account page: a left menu for Profile, Password & authentication, Sessions, and Keyboard shortcuts, with the Profile tab open showing name, email, and workspace role"
          caption="Your account - Profile, Password & authentication, Sessions, Keyboard shortcuts."
        />

        <p className="mt-3 text-sm">
          A member's <strong>profile</strong> opens with a contribution chart: one square per day
          over the last year, darker on days with more page edits. Hover a square for its date and
          count, and pick another year on the right to look further back.
        </p>
        <p className="mt-3 text-sm">
          In the activity feed, a page you edited several times in a row appears as one row,
          <strong> Updated 6 times</strong>. Click it to see every edit with its own{" "}
          <strong>view change</strong> link.
        </p>
        <p className="mt-3 font-semibold text-foreground">Personal status:</p>
        <p className="mt-1 text-sm">
          Open the account menu and choose <strong>Set status</strong> (<strong>Update status</strong>{" "}
          once one is set) to share a short note with everyone in the workspace: pick an icon,
          type up to 140 characters or start from a preset (<em>Free to chat</em>, <em>Slow to
          respond</em>, <em>Travelling</em>...), and choose <strong>Clear status after</strong> 1
          hour, 4 hours, 24 hours, 7 days or never. The status shows as a thought bubble on your
          profile and next to your avatar, with the time it lasts in its tooltip. It disappears
          by itself when it expires, or press <strong>Clear status</strong>.
        </p>
        <p className="mt-3 font-semibold text-foreground">Guest welcome effect:</p>
        <p className="mt-1 text-sm">
          On your own Home, click the <strong>palette</strong> button over the cover, or use the
          <strong> Welcome effect</strong> row in <strong>Your account → Edit profile</strong>, to pick a
          welcome effect that plays for visitors for about 5 seconds. There are 26 themes in four
          groups: <strong>Classic</strong>, <strong>Games</strong> (Block Craft, Platformer,
          Racing), <strong>Adventure</strong> (Pirate, Ninja, Rocket, Jungle) and{" "}
          <strong>Styles</strong> (Cyberpunk, Steampunk, Candy, Kawaii). Holiday scenes are not in
          this list: they come from the seasonal theme (see below).
        </p>
        <ul className="mt-1 list-disc space-y-1 pl-5 text-sm">
          <li>
            Every theme follows the same script: the scene opens, <strong>Hubby</strong> (the
            WikiHub owl mascot, dressed for the theme) arrives beside your avatar and presents it, a
            halo and sparkles light the avatar up, then Hubby waves and everything fades. The
            effects never cover your avatar.
          </li>
          <li>
            Press the round <strong>play</strong> button on a card to preview it in a mock Home,
            then <strong>Use this theme</strong> to choose and save it in one step. You can also click a card and press <strong>Save effect</strong>.
          </li>
          <li>
            The optional <strong>Custom greeting</strong> (up to 140 characters) appears as
            the speech bubble of Hubby. Leave it empty for no bubble. Visitors can press{" "}
            <strong>Skip</strong> at any time, and the effect is replaced by a still greeting if
            their system asks to reduce motion.
          </li>
          <li>
            <strong>Festival effects on Home:</strong> while a seasonal theme is running (Tết,
            Valentine, Teachers&apos; Day, Children&apos;s Day, National Day, Halloween, Christmas and
            the other holidays), your Home plays that holiday&apos;s own scene with a festive
            greeting every time you come back to Home, with Hubby dressed for the occasion (an áo
            dài for Tết, for example). Press <strong>Skip</strong> to stop it for the rest of the
            session; the <strong>play</strong> button on the cover still replays it. It takes
            priority over your own welcome effect on Home, which plays once per session. On someone
            else&apos;s profile you still see that person&apos;s own effect. Holiday scenes are not
            selectable themes.
          </li>
          <li>Administrators can set the effect for other members from their profile.</li>
        </ul>
        <p className="mt-3 font-semibold text-foreground">1. User Profile Settings:</p>
        <ul className="list-disc pl-5 space-y-1 text-sm">
          <li>
            Click <strong>Edit profile</strong> to update display name, email, avatar
            image, bio, pronouns, company, and social links.
          </li>
          <li>
            Click your profile picture or cover image to choose{" "}
            <strong>Upload new picture</strong> or <strong>Reposition</strong>. Reposition
            reopens the picture you uploaded, so you can drag or zoom it again without
            uploading it a second time. Pictures saved before this existed, or restored from a
            backup, reposition from the cropped image instead.
          </li>
          <li>Field validation provides instant feedback on format or requirement errors.</li>
          <li>
            If you have changes you have not saved and try to leave (<strong>Cancel</strong>,
            another settings tab, or a link to another page), WikiHub asks what to do:{" "}
            <strong>Save and leave</strong>, <strong>Leave without saving</strong>, or{" "}
            <strong>Keep editing</strong>. If saving fails, you stay on the form so you can fix it.
          </li>
        </ul>

        <p className="mt-4 font-semibold text-foreground">
          2. Password Security &amp; Rules:
        </p>
        <ul className="list-disc pl-5 space-y-1 text-sm">
          <li>
            Update your password in <strong>Password &amp; authentication</strong>.
          </li>
          <li>
            Password strength meters check length, numbers, symbols, and uppercase
            character rules. Click <strong>Generate password</strong> to create a strong
            random password.
          </li>
        </ul>

        <p className="mt-4 font-semibold text-foreground">3. Active Sessions Management:</p>
        <p className="text-sm">
          In <strong>Sessions</strong>, view active browsers and sign out all other
          sessions if you see activity you do not recognise. You can revoke specific
          devices or click <strong>Revoke all sessions</strong> to invalidate
          all remote tokens immediately.
        </p>
      </>
    ),
  },
  {
    id: "two-factor-auth",
    title: "Two-Factor Authentication (2FA)",
    category: "Account",
    description:
      "Protect your account with an authenticator app (TOTP), one-time recovery codes, and workspace enforcement policies.",
    keywords: [
      "2fa",
      "two-factor",
      "totp",
      "authenticator",
      "qr",
      "recovery codes",
      "email otp",
      "security",
      "reset 2fa",
    ],
    body: (
      <>
        <p className="text-sm">
          Add a second sign-in step using any standard TOTP authenticator app (Google
          Authenticator, Authy, 1Password, Bitwarden). QR codes are generated locally
          in your browser so your secret never leaves WikiHub.
        </p>
        <ul className="mt-3 list-disc pl-5 space-y-1 text-sm">
          <li>
            <strong>Enable 2FA</strong>: open <strong>Your account → Security</strong>,
            click <strong>Enable 2FA</strong>, scan the QR code (or copy the manual
            key), and enter the 6-digit code (it verifies automatically as soon as all
            6 boxes are filled).
          </li>
          <li>
            <strong>Recovery codes</strong>: WikiHub issues 10 one-time recovery codes
            shown once — download the <code>.txt</code> file to continue and keep it
            somewhere safe in case you lose your phone. You can regenerate a fresh set
            or switch devices with <strong>New QR code</strong> anytime from{" "}
            <strong>Account → Security</strong> (your current authenticator stays
            active until you confirm the new one).
          </li>
          <li>
            <strong>Email OTP fallback at sign-in</strong>: if you do not have your phone
            with you, you can click <strong>Send code via email</strong> on the
            two-factor sign-in prompt to receive a one-time 6-digit code valid for 5
            minutes. This option appears automatically when your account has a valid
            email address in <strong>Account → Profile</strong> and the workspace has an
            active SMTP mailbox configured.
          </li>
          <li>
            <strong>Administrator policy &amp; resets</strong>: System Administrators
            can require 2FA for administrators or for everyone under{" "}
            <strong>Administration → Settings</strong> (the protected bootstrap
            administrator is always exempt so the instance cannot be locked out), and
            can reset a user&apos;s 2FA under <strong>Administration → Users</strong>{" "}
            (every reset is recorded in the audit log).
          </li>
        </ul>
      </>
    ),
  },
  {
    id: "notifications",
    title: "Notifications: the Bell and Pop-ups",
    category: "Account",
    description:
      "Hear about what happens to your account - access, groups, password resets - without reloading the page.",
    keywords: ["notification", "bell", "toast", "alert", "unread", "popup"],
    body: (
      <>
        <p>
          The <strong>bell</strong> in the top bar tells you what has happened{" "}
          <em>to you</em>. It is there for everyone, not only administrators. A red number on
          it counts what you have not read yet.
        </p>

        <p className="mt-3 font-semibold text-foreground">What you are told about:</p>
        <ul className="list-disc pl-5 space-y-1 text-sm">
          <li>Being added to, removed from, or given a different role in a space.</li>
          <li>Being given or losing a specific permission on a space, or becoming (or ceasing to be) a space owner.</li>
          <li>Being added to or removed from a group.</li>
          <li>An administrator resetting your password.</li>
          <li>
            An administrator viewing the wiki as you (<em>Switch account</em>). They cannot see or
            clear this notification while they are using your account.
          </li>
          <li>Your workspace role or permissions being changed, or your account being switched back on.</li>
          <li>A page you <strong>watch</strong> being created or updated (see <em>Watching pages</em>).</li>
          <li>A colleague sharing a page with you.</li>
          <li>For System Administrators: every new request from the sign-in page.</li>
        </ul>
        <p className="mt-2 text-sm">
          Something you do yourself does not notify you. Notifications are shown in your own
          language and only you can see yours.
        </p>

        <p className="mt-3 font-semibold text-foreground">Using the bell:</p>
        <ul className="list-disc pl-5 space-y-1 text-sm">
          <li>
            Open it to see the latest, newest first. Each has a coloured icon - green for good
            news (you were added or given access), blue for a change, amber for something taken
            away or a password reset - and how long ago it happened.
          </li>
          <li>
            Click one to read it: if it leads somewhere (a space, Requests) you go there, and it
            stops counting as unread. <strong>Mark all as read</strong> clears the lot.
          </li>
        </ul>

        <p className="mt-3 font-semibold text-foreground">Pop-ups:</p>
        <p className="text-sm">
          A new notification also appears as a pop-up in the bottom-right corner within a few
          seconds - you do not need to reload. Every message the app shows (saved, failed, and so
          on) uses the same style, coloured for what it says: green for success, blue for
          information, amber for a warning, red for an error. Several at once form a compact
          stack; hover over it and they line up in a column, none overlapping, so you can read
          each in full. Each pop-up has its own ten-second timer, shown by the bar under its
          text: hovering a pop-up pauses that one only, and the timer carries on from where it
          stopped when you move away. When it runs out, the pop-up slides off to the right. Use the small <strong>x</strong> to close one sooner.
        </p>
      </>
    ),
  },
  {
    id: "personal-data",
    title: "Personal Data Notice",
    category: "Account",
    description:
      "What WikiHub stores about you, why, for how long, who else receives it, and how to ask for a copy, a correction or deletion.",
    keywords: ["privacy", "personal data", "gdpr", "data protection", "delete my data", "policy", "cookies"],
    body: (
      <>
        <p>
          The <strong>personal data notice</strong> explains what is collected about you (account,
          profile, sign-in sessions with IP address and browser, the activity log, usage
          statistics, AI questions), why, how long it is kept, and who else receives it. Open it
          from the link under the sign-in form, or go to <Code>/privacy</Code>. It can be read
          without signing in.
        </p>
        <p className="mt-3 font-semibold text-foreground">Accepting the notice at first sign-in:</p>
        <ul className="list-disc pl-5 space-y-1 text-sm">
          <li>
            The first time you sign in, WikiHub shows the notice in a window. Scroll to the very
            end; <strong>Accept and sign in</strong> only becomes available once you have.
          </li>
          <li>
            If you choose <strong>Decline</strong>, you are not signed in. You will be asked
            again the next time you try, because an account must accept the notice before it can
            be used.
          </li>
          <li>
            Administrators can see who has accepted, and when, in the{" "}
            <strong>Personal data policy</strong> column of <strong>Admin → Users</strong>.
          </li>
        </ul>
        <p className="mt-3 font-semibold text-foreground">Exercising your rights:</p>
        <ul className="list-disc pl-5 space-y-1 text-sm">
          <li>
            Change your profile, your password and your sign-in sessions yourself in{" "}
            <strong>Account</strong>.
          </li>
          <li>
            For a copy of your data, a correction you cannot make yourself, deletion, or an
            objection, use <strong>Contact an administrator</strong> at the end of the notice.
          </li>
        </ul>
        <Callout variant="note" title="FOR ADMINISTRATORS">
          Your organisation is responsible for the personal data in this wiki. The notice
          describes how WikiHub itself behaves. If you connect an external AI service or host
          WikiHub outside Vietnam, personal data leaves the country: check the cross-border
          transfer obligations that apply to you, and answer requests within the legal time limits
          (a first reply within 2 working days).
        </Callout>
      </>
    ),
  },
  {
    id: "report-issues",
    title: "Reporting Issues",
    category: "Account",
    description:
      "Tell the administrators about a problem, attach screenshots, and follow what happens to it.",
    keywords: ["issue", "bug", "report", "problem", "screenshot", "feedback", "manage issues"],
    body: (
      <>
        <p>
          WikiHub is new, so you may hit a problem. Open your <strong>account menu</strong> (your
          name, top right) and choose <strong>Report issue</strong>. Give it a title, say what
          you were doing and what went wrong, and add screenshots if you can: use{" "}
          <strong>Add image</strong>, or simply paste a screenshot with <strong>Ctrl+V</strong>.
          Up to five PNG, JPEG, GIF or WebP images of 5 MB each. Use <strong>Labels</strong> to
          tag it - <em>bug</em>, <em>question</em>, <em>enhancement</em> and so on - so it is easy
          to find later.
        </p>

        <p className="mt-3 font-semibold text-foreground">Following your report:</p>
        <ul className="list-disc pl-5 space-y-1 text-sm">
          <li>
            <strong>My issues</strong> (also in the account menu) lists everything you reported,
            with its status - <em>Open</em>, <em>In progress</em> or <em>Done</em> - and who took it.
          </li>
          <li>
            You get a notification when an administrator takes or is given your issue, and when it
            is closed - and an <strong>email</strong> too when it is closed. If the administrator
            left a closing note, you can read it under the issue and it is quoted in the email.
            Only you and the people who manage issues can see your issue.
          </li>
        </ul>

        <p className="mt-3 font-semibold text-foreground">For people who manage issues:</p>
        <ul className="list-disc pl-5 space-y-1 text-sm">
          <li>
            Superusers, system administrators and anyone given the{" "}
            <strong>Manage issues</strong> permission (Administration &gt; Groups, or a user&apos;s
            Global access) see <strong>Administration &gt; Issues</strong> and are told when a new
            one arrives.
          </li>
          <li>
            Whenever someone reports an issue, everyone who can manage issues is told by
            notification and by email.
          </li>
          <li>
            Tick one or more issues in the list (the box at the top ticks the whole page) to
            change them together: <strong>Mark as</strong> opens, reopens or completes them, and{" "}
            <strong>Assign</strong> hands them to someone - only a superuser can give an issue to
            another person. Anything you are not allowed to change is skipped and counted, not a
            reason to stop the rest.
          </li>
          <li>
            Pick a view on the left - <strong>Issues</strong>, <strong>Assigned to me</strong> or{" "}
            <strong>Created by me</strong> - switch between <strong>Open</strong> and{" "}
            <strong>Closed</strong>, and narrow by author, assignee, <strong>label</strong> (tick
            several to require all of them, or pick <em>No labels</em>) or order. The search box
            looks in titles and descriptions only, and marks in blue what matched.
          </li>
          <li>
            Open an issue and choose <strong>Take it</strong> to put your name on it. It then
            counts as in progress. Use <strong>Add note</strong> for notes only managers see. When you press{" "}
            <strong>Mark done</strong>, a <strong>closing note</strong> box appears for what the
            reporter should read; confirm to close the issue.
          </li>
          <li>
            Only the person who took an issue, or a <strong>superuser</strong>, can mark it{" "}
            <strong>done</strong>, reopen it or otherwise change its status. A system
            administrator who has not taken it can read it, not close it.
          </li>
          <li>
            To hand an issue to someone outside WikiHub, press <strong>Export Word</strong> - in
            the issue window, or next to each issue on <em>My issues</em>. The <Code>.docx</Code>{" "}
            holds the title, a details table (status, labels, reporter, assignee, dates, page
            link), the description, every screenshot embedded in the file, and the notes shared
            with the reporter. Internal notes are never included. The document&apos;s labels follow
            your interface language. To send several at once, tick them in the list and press{" "}
            <strong>Export Word</strong> in the selection bar: you get one file with a summary
            table first, then a numbered chapter per issue.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: "language-switching",
    title: "Switching the Interface Language",
    category: "Account",
    description:
      "Switch the whole interface between English and Vietnamese from the top bar, applied instantly.",
    keywords: [
      "language",
      "locale",
      "translation",
      "vietnamese",
      "tiếng việt",
      "english",
      "i18n",
    ],
    body: (
      <>
        <p>
          Click the <strong>EN</strong>/<strong>VI</strong> badge in the top bar
          to open the language menu, then pick <strong>English</strong> or{" "}
          <strong>Tiếng Việt</strong>. The badge always shows the language
          currently active.
        </p>

        <Screenshot
          src="/help/language-toggle.png"
          alt="The language dropdown open in the top bar, showing English (checked) and Tiếng Việt"
          caption="Top bar - the EN/VI badge opens the language menu."
        />

        <ul className="list-disc pl-5 space-y-1 text-sm">
          <li>
            Every label, button, toast, and validation message across WikiHub comes
            from the chosen language - there is no partially-translated screen.
          </li>
          <li>
            The change applies immediately, with no page reload, so anything you
            were mid-edit in the page editor is left exactly as it was.
          </li>
          <li>
            The choice is remembered per browser (not tied to your account), so
            switching computers or signing in elsewhere starts from English again
            until you pick Vietnamese there too.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: "keyboard-shortcut-settings",
    title: "Customising Keyboard Shortcuts",
    category: "Account",
    description:
      "Rebind WikiHub's shortcuts to keys that suit you, add second bindings, and reset to defaults.",
    keywords: [
      "keyboard",
      "shortcut",
      "hotkey",
      "rebind",
      "remap",
      "customize",
      "customise",
      "keybinding",
      "ctrl",
      "cmd",
    ],
    body: (
      <>
        <p>
          WikiHub&apos;s shortcuts are defaults, not fixed rules. Open{" "}
          <strong>Account</strong> from the profile menu and choose{" "}
          <strong>Keyboard shortcuts</strong> to change any of them.
        </p>

        <p className="mt-3 font-semibold text-foreground">1. Rebinding a shortcut:</p>
        <p className="text-sm">
          The list is read-only until you click <strong>Edit shortcuts</strong>. In editing mode
          you click a shortcut to rebind it, <Code>✕</Code> to remove it, or <Code>+</Code> to add
          another combination.
        </p>
        <ul className="list-disc pl-5 space-y-1 text-sm">
          <li>
            Click the key badge next to the action you want to change - it switches to{" "}
            <em>Press keys…</em>
          </li>
          <li>
            Press the combination you want. It is captured into your draft; nothing is stored
            yet.
          </li>
          <li>
            Click <strong>Save changes</strong> to keep your edits (a toast confirms it), or{" "}
            <strong>Cancel</strong> to throw them away.
          </li>
          <li>
            Press <Kbd>Esc</Kbd> while recording to back out of that one key without changing
            anything.
          </li>
        </ul>

        <p className="mt-4 font-semibold text-foreground">
          2. Several keys for one action:
        </p>
        <p className="text-sm">
          Click <Code>+</Code> to give an action a second (or third) combination - handy
          when you want both an old habit and a new one to work. Global search ships this
          way, answering to both <Kbd>Ctrl</Kbd>+<Kbd>K</Kbd> and <Kbd>Ctrl</Kbd>+
          <Kbd>F</Kbd>. Remove one with the <Code>✕</Code> beside it. You can remove
          any binding (even the last one) if you want an action to have no shortcut,
          freeing up combinations like <Kbd>Ctrl</Kbd>+<Kbd>F</Kbd> for browser in-page search.
        </p>

        <p className="mt-4 font-semibold text-foreground">3. Getting back to normal:</p>
        <p className="text-sm">
          A circular arrow appears beside any action you have changed - click it to
          restore just that one. <strong>Reset all to defaults</strong> restores every
          shortcut at once; in editing mode it resets your draft, and the change only
          counts once you click <strong>Save changes</strong>.
        </p>

        <p className="mt-4 font-semibold text-foreground">4. Where each shortcut applies:</p>
        <p className="text-sm">
          Each action lists the context it works in - anywhere in the app, while editing a
          page, or while an attachment preview is open. Two actions in{" "}
          <em>different</em> contexts may safely share a combination, and the narrower one
          wins while it is active. That is exactly how <Kbd>Ctrl</Kbd>+<Kbd>F</Kbd> works
          by default: normally it opens global search, but while you have a text file
          preview open it searches inside that file instead.
        </p>

        <p className="mt-4 font-semibold text-foreground">5. What you can rebind:</p>
        <p className="text-sm">
          Besides search and the other navigation shortcuts, you can set keys for{" "}
          <strong>Toggle sidebar</strong>, <strong>Copy page link</strong>,{" "}
          <strong>Open help documentation</strong> and <strong>Edit page</strong> (which starts
          editing the page you are reading). Press <Kbd>?</Kbd> any time to see the current list in
          the <em>Quick Guide</em>.
        </p>

        <Callout variant="warning" title="CTRL+F AND THE BROWSER">
          <p>
            <Kbd>Ctrl</Kbd>+<Kbd>F</Kbd> is what browsers use to search inside a page. While it
            is bound to a WikiHub action, the browser&apos;s find bar cannot open, and a notice
            at the top says so. In editing mode, click <Code>✕</Code> on that combination to
            remove it and get the browser&apos;s own search back.
          </p>
        </Callout>

        <Callout variant="note" title="CONFLICT WARNINGS">
          <p>
            If you assign one combination to two actions in the <em>same</em> context, a
            warning appears at the top and both badges turn amber. Whichever action
            handles the key first wins, so the other may not fire. Nothing stops you
            saving it - the warning is there so a shortcut that has quietly stopped
            working is never a mystery.
          </p>
        </Callout>

        <Callout variant="tip" title="PRO TIP">
          <p>
            The hint on the search bar in the top bar follows whatever you have bound, so
            it always shows the combination that actually works.
          </p>
        </Callout>

        <Callout variant="warning" title="WHAT CANNOT BE REBOUND">
          <p>
            Some combinations are reserved by the browser itself - <Kbd>Ctrl</Kbd>+
            <Kbd>W</Kbd>, <Kbd>Ctrl</Kbd>+<Kbd>T</Kbd>, <Kbd>Ctrl</Kbd>+<Kbd>N</Kbd> and
            similar. They never reach the page, so WikiHub cannot capture them.
          </p>
          <p>
            Text formatting keys inside the editor (<Kbd>Ctrl</Kbd>+<Kbd>B</Kbd> for bold
            and friends), <Kbd>/</Kbd> for the slash menu, and <Kbd>Esc</Kbd> for closing
            overlays are also fixed and do not appear in this list.
          </p>
          <p>
            Your shortcuts are stored in the browser you set them in, so they do not
            follow you to another computer or survive clearing site data.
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
    title: "Theme & Branding Customization",
    category: "Administration",
    description:
      "Customize brand colors, preset & custom logo icons, dark mode, and dynamic tab favicons.",
    keywords: [
      "theme",
      "color",
      "hex",
      "palette",
      "icon",
      "logo",
      "favicon",
      "preview",
      "branding",
      "ssr",
    ],
    body: (
      <>
        <p>
          Administrators can fully customize WikiHub&apos;s visual identity under{" "}
          <strong>Administration &gt; Settings &gt; Theme &amp; Branding</strong>.
        </p>
        <p className="mt-2 text-sm">
          The <strong>Page Typography &amp; Font Family</strong> list keeps similar typefaces
          together. Filter it by type - <em>All</em>, <em>Sans-Serif</em>,{" "}
          <em>Geometric Sans</em> or <em>Serif</em> - and use <strong>Show more</strong> to see
          every font in the group (<strong>Show less</strong> folds it back to three rows).
        </p>

        <Screenshot
          src="/help/theme-branding.png"
          alt="The Theme & Branding settings page: brand color swatches, a custom hex input, and a grid of logo mark presets"
          caption="Theme & Branding - color presets, custom hex, and logo mark presets."
        />

        <Callout variant="important" title="DRAFT MODE & PREVIEW MODAL">
          Theme modifications stay in draft mode until you explicitly click{" "}
          <strong>Save settings</strong>! Click <strong>Preview Theme</strong> to open an
          interactive sandbox modal where you can test colors, search, navigation tabs,
          buttons, and Light/Dark mode.
        </Callout>

        <div className="border-border bg-surface mt-4 overflow-hidden rounded-lg border shadow-xs">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-border bg-surface-sunken border-b font-semibold">
                <th className="p-2.5 w-44">Setting</th>
                <th className="p-2.5">Description &amp; Options</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              <tr className="hover:bg-surface-hover">
                <td className="p-2.5 font-semibold">Brand Color Presets</td>
                <td className="p-2.5">
                  Choose from 8 curated palettes: <Code>Blue</Code>, <Code>Emerald</Code>,{" "}
                  <Code>Indigo</Code>, <Code>Violet</Code>, <Code>Rose</Code>,{" "}
                  <Code>Amber</Code>, <Code>Teal</Code>, <Code>Slate</Code>.
                </td>
              </tr>
              <tr className="hover:bg-surface-hover">
                <td className="p-2.5 font-semibold">Custom Hex Picker</td>
                <td className="p-2.5">
                  Enter any custom primary hex color code (e.g., <Code>#216fc0</Code>).
                  Generates a full 10-shade HSL palette automatically.
                </td>
              </tr>
              <tr className="hover:bg-surface-hover">
                <td className="p-2.5 font-semibold">Logo Mark Presets</td>
                <td className="p-2.5">
                  Select from 9 built-in vector icons: <Code>Hub</Code>, <Code>Book</Code>,{" "}
                  <Code>Layers</Code>, <Code>Compass</Code>, <Code>Sparkles</Code>,{" "}
                  <Code>Feather</Code>, <Code>Graduation</Code>, <Code>CPU</Code>,{" "}
                  <Code>Shield</Code>.
                </td>
              </tr>
              <tr className="hover:bg-surface-hover">
                <td className="p-2.5 font-semibold">Custom Logo Upload</td>
                <td className="p-2.5">
                  Upload your organization&apos;s custom PNG or SVG image (under 2MB).
                  Automatically scales and renders across header and favicon.
                </td>
              </tr>
              <tr className="hover:bg-surface-hover">
                <td className="p-2.5 font-semibold">Dynamic Tab Favicon</td>
                <td className="p-2.5">
                  HTML5 Canvas converts preset SVGs or uploaded logos into rasterized
                  64x64 PNG data URLs, updating the browser tab strip instantly.
                </td>
              </tr>
              <tr className="hover:bg-surface-hover">
                <td className="p-2.5 font-semibold">Zero-Flicker SSR</td>
                <td className="p-2.5">
                  CSS theme variables are preloaded in <Code>&lt;head&gt;</Code> on frame 0,
                  preventing white/blue flash during page refreshes.
                </td>
              </tr>
              <tr className="hover:bg-surface-hover">
                <td className="p-2.5 font-semibold">Font Picker</td>
                <td className="p-2.5">
                  Clicking a font in the list opens a <strong>Font Specimen</strong>{" "}
                  modal - an interactive type tester with a free-text sample input, four
                  preset sample sentences, five size presets (14–36px), a full
                  document-hierarchy mockup, and a glyph/character-set matrix - before
                  you commit with <strong>Apply This Font</strong>.
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <Callout variant="tip" title="LIGHT/DARK PREVIEW WITHOUT SAVING">
          The <strong>Preview Theme</strong> sandbox has its own{" "}
          <strong>Light Preview</strong> / <strong>Dark Preview</strong> toggle, so you
          can check a brand color against a mock document in both modes before a single
          real user sees it.
        </Callout>
      </>
    ),
  },
  {
    id: "admin-statistics",
    title: "Statistics",
    category: "Administration",
    description:
      "See how WikiHub is used: people, edits, page views, AI token usage, and the most viewed, starred and saved pages and spaces.",
    keywords: [
      "statistics",
      "stats",
      "analytics",
      "dashboard",
      "chart",
      "views",
      "visits",
      "tokens",
      "ai usage",
      "most viewed",
      "stars",
      "saves",
      "active users",
      "daily active users",
      "active time",
      "time spent",
    ],
    body: (
      <>
        <p>
          Administrators open <strong>Administration &gt; Statistics</strong> to see how
          the workspace is being used. Pick <strong>7, 30 or 90 days</strong> at the top
          right; every number and chart on the page follows that range.
        </p>

        <p className="mt-3 font-semibold text-foreground">Overview</p>
        <ul className="mt-1 list-disc space-y-1 pl-5">
          <li>
            Headline cards: users, people active in the range, new users, pages, spaces,
            edits and page views, each with a derived figure underneath (new users in the
            range, share of people who were active, average per day, pages per space).
          </li>
          <li>
            <strong>Avg. active time</strong>: how long one active person spends using
            WikiHub on a typical day, with the average number of people active each day
            underneath.
          </li>
          <li>
            Two activity charts: <strong>Active people per day</strong> and{" "}
            <strong>Active time per person per day</strong>. Their headline is the
            average over the range rather than a total. Time counts only while WikiHub is
            open in a visible tab and the person is reading (scrolling), typing or
            clicking: a tab left open in the background, or a minute without any input,
            adds nothing. Time spent by an administrator acting as someone else is not
            counted. Both are recorded from the day this feature was installed; the note
            under the charts gives that date.
          </li>
          <li>
            Daily charts of page views, edits and new users, each with its total, the
            change from the first half of the range to the second, the daily average and
            the busiest day. Hover a chart, or focus it and use the <Kbd>←</Kbd> and{" "}
            <Kbd>→</Kbd> keys, to read each day.
          </li>
          <li>Recent activity: the latest entries from the audit log.</li>
        </ul>

        <p className="mt-3 font-semibold text-foreground">AI usage</p>
        <p>
          Tokens spent by the AI assistant, as reported by the AI gateway: total, prompt
          and completion tokens, requests, a daily chart, and a breakdown{" "}
          <strong>by person</strong> and <strong>by feature</strong> (page summaries,
          creating a page, the writing assistant, labels and related pages, explaining or
          translating a selection).
        </p>

        <p className="mt-3 font-semibold text-foreground">Pages and Spaces</p>
        <p>
          Ranked tables of the most <strong>viewed</strong>, <strong>starred</strong> and
          (for pages) <strong>saved</strong> items. Use <strong>Rank by</strong> to switch.
          Views follow the selected range; stars and saves are all-time totals. A page
          counts as starred when people like it, and as saved when people pin it.
        </p>

        <Callout>
          Page views and AI tokens are counted from the day this feature was switched on;
          earlier activity was never recorded, so a new range can show zeros at first.
          Token counts also depend on the AI gateway reporting its usage. Only system
          administrators can open this page.
        </Callout>
      </>
    ),
  },
  {
    id: "admin-server-monitor",
    title: "Server monitor",
    category: "Administration",
    description:
      "See the server and WikiHub's own Docker containers, with their logs.",
    keywords: ["server", "monitor", "docker", "cpu", "memory", "logs", "container", "uptime"],
    body: (
      <>
        <p>
          System administrators open <strong>Administration &gt; Server</strong> to see the
          machine WikiHub runs on and WikiHub's own Docker containers. Other services on the
          same host are never listed, and their logs cannot be opened - the server refuses the
          request, not just the page. The page refreshes every five seconds while it is open
          (and not while the tab is hidden).
        </p>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>
            <strong>Server cards</strong>: CPU load against the number of cores (with the 5
            and 15 minute averages), memory (with swap and what is still available), the disk
            holding WikiHub and how much is free, and how long the server has been up with
            how many containers are running. Every bar shows its percentage at the right end;
            the ones that measure use turn amber at 70% and red at 90%.
          </li>
          <li>
            <strong>Usage by container</strong>: two donut charts, one for memory and one for CPU,
            show how much of the whole server each container takes. The slices also include{" "}
            <Code>System and other</Code> (what the server uses outside WikiHub&apos;s containers)
            and <Code>Free</Code>, so every slice is read against the whole machine. The six biggest
            containers each get a colour and the rest are one grey slice; a container keeps its
            colour as others overtake it. Hover or focus a row in the list to see its slice in the
            middle of the ring. CPU is shown in cores against all the server&apos;s cores. When the
            containers take only a small part of the server, switch a chart to{" "}
            <strong>Containers only</strong> to compare them with each other.
          </li>
          <li>
            <strong>Containers</strong>: name, short id and image, status (<Code>Healthy</Code>,{" "}
            <Code>Unhealthy</Code>, <Code>Running</Code> or the state it stopped in, plus how
            often Docker restarted it), uptime, CPU and memory. CPU is a share of one core, so
            100% is one full core and a busy container on a 12-core server can show more.
            Click a column header to sort by it (a number column starts with the biggest;
            click again to reverse).
          </li>
          <li>
            The <strong>Logs</strong> button opens the last 100 to 1,000 lines of a container.
            Filter them, colour shows errors and warnings, <Code>Follow</Code> refreshes every few
            seconds, and the copy button copies what is shown. Passwords, keys, tokens and
            credentials in URLs are hidden before the lines leave the server - a best effort,
            so still treat logs with care.
          </li>
        </ul>
        <Callout>
          This page is read-only: it cannot stop, start or change anything. It is served by
          the small <Code>ollama-controller</Code> service, the only part of WikiHub with access
          to Docker, so that service has to be running (<Code>./scripts/run.sh --dev</Code>).
          A container that keeps restarting, or one using far more CPU or memory than expected,
          is the first thing to look for when WikiHub feels slow.
        </Callout>
      </>
    ),
  },
  {
    id: "settings-and-storage",
    title: "Instance Settings & Object Storage Explorer",
    category: "Administration",
    description:
      "Configure global site parameters, upload limits, role matrix, and S3 object storage.",
    keywords: [
      "settings",
      "storage",
      "objects",
      "attachment",
      "limits",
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
      "browse files",
    ],
    body: (
      <>
        <p>
          Administrators configure global workspace behavior under{" "}
          <strong>Administration &gt; Settings</strong>, and everything about the S3
          bucket - browsing it and setting its limits - under{" "}
          <strong>Administration &gt; Storage</strong>.
        </p>

        <p className="mt-3 font-semibold text-foreground">1. Global Instance Settings:</p>
        <Screenshot
          src="/help/admin-settings-general.png"
          alt="The General & Sessions settings: Workspace identity (workspace name and how it looks in the top bar) and Session lifetime presets, each marked inherited from environment until overridden"
          caption="General & Sessions - workspace name and session lifetime, inherited until overridden."
        />
        <ul className="list-disc pl-5 space-y-1.5 text-sm">
          <li>
            <strong>Site Name</strong>: Custom site title displayed in browser tab and top bar.
          </li>
          <li>
            <strong>Session Lifetime (Hours)</strong>: Configure JWT session expiration (e.g. 24h, 72h, 168h).
          </li>
          <li>
            <strong>Sidebar Access Matrix</strong>: Select which navigation sections are visible per user role (<Code>member</Code>, <Code>admin</Code>).
          </li>
          <li>
            <strong>Real-time Collaborative Editing</strong>: Toggle multi-user Yjs co-editing, shared live drafts, and co-author tracking across the workspace (disabling it immediately returns active sessions to single-editor mode).
          </li>
        </ul>

        <p className="mt-4 font-semibold text-foreground">2. Storage: Browse files & Quotas:</p>
        <p className="text-sm">
          <strong>Administration &gt; Storage</strong> splits into two sections, picked from
          its own left-hand list:
        </p>
        <ul className="list-disc pl-5 space-y-1 text-sm mt-1">
          <li>
            <strong>Browse files</strong>: a clean S3 bucket tree browser. Filter objects by
            search query, file type, space, or page ID; generate secure pre-signed download
            URLs; preview images, video and audio files, code/text files (syntax-coloured by
            the file&apos;s extension), and Word, Excel, PowerPoint and PDF documents (opened
            read-only through the same document viewer pages use to edit attachments - see
            it, download it, nothing is ever saved back from here, and each preview scrolls
            in one place rather than in both the dialog and the content underneath it); and
            delete orphan objects, which also clears the matching database attachment and
            archive hash records automatically.
          </li>
          <li>
            <strong>Quotas</strong>: <strong>Max single attachment size</strong>,{" "}
            <strong>Max backup import size</strong>, and{" "}
            <strong>Allowed attachment extensions</strong> (a whitelist, e.g.{" "}
            <Code>png, pdf, zip, docx, *</Code>) - each shown as{" "}
            <Code>(inherited from environment)</Code> until you actually override it here.
          </li>
        </ul>
      </>
    ),
  },

  {
    id: "admin-audit-logs",
    title: "Audit logs",
    category: "Administration",
    description:
      "An append-only trail of privileged actions: who did what, to which target, and what changed.",
    keywords: [
      "audit",
      "audit log",
      "security trail",
      "history",
      "impersonation",
      "export",
      "csv",
      "json",
      "administrator actions",
    ],
    body: (
      <>
        <p>
          <strong>Administration → Audit logs</strong> is the record of privileged actions across
          users, spaces, groups, settings, backups and mailboxes. It only ever grows: entries cannot
          be edited or deleted from the screen.
        </p>
        <ul className="list-disc pl-5 space-y-2 text-sm">
          <li>
            <strong>The overview</strong> counts total events and the user, space, group and
            impersonation events.
          </li>
          <li>
            <strong>The table</strong> lists <strong>Time</strong>, <strong>Actor</strong>,{" "}
            <strong>Action</strong>, <strong>Target</strong> and <strong>Details</strong>. Actions
            read in plain words, such as <em>User role changed</em>, <em>Space deleted</em>,{" "}
            <em>Backup exported</em> or <em>System announcement updated</em>.
          </li>
          <li>
            <strong>Search and filter</strong> by actor or target text, <strong>Actor</strong>,{" "}
            <strong>Target type</strong>, <strong>Action</strong> and a <strong>From</strong> and{" "}
            <strong>To</strong> date. <strong>Clear filters</strong> starts over.
          </li>
          <li>
            <strong>Inspect</strong> opens one entry: when it was recorded, the actor, the target and
            its ID, the IP address, and a Before / After table of every changed field, with the raw
            JSON one click away.
          </li>
          <li>
            <strong>Export CSV</strong> or <strong>Export JSON</strong> downloads what the current
            filters show, for an auditor.
          </li>
        </ul>
        <Callout variant="important" title="VIEWING AS SOMEONE ELSE">
          When an administrator acts while viewing WikiHub as another user, the entry shows{" "}
          <em>via {"{admin}"}</em>: the trail names the administrator, not only the person they were
          viewing as. See <em>Switch account</em>.
        </Callout>
      </>
    ),
  },

  {
    id: "system-announcements",
    title: "System announcements",
    category: "Administration",
    description:
      "Show a banner to everyone: maintenance windows, incidents, good news, with a schedule.",
    keywords: [
      "announcement",
      "banner",
      "maintenance",
      "notice",
      "broadcast",
      "system message",
      "schedule",
      "dismiss",
    ],
    body: (
      <>
        <p>
          A system announcement is a banner shown to every signed-in user, useful for planned
          maintenance or an incident. Set it under{" "}
          <strong>Administration → Settings → System Announcement</strong>.
        </p>
        <ul className="list-disc pl-5 space-y-2 text-sm">
          <li>
            <strong>Level</strong> sets the colour and urgency: <strong>Information</strong>,{" "}
            <strong>Warning</strong>, <strong>Critical / Urgent</strong> or{" "}
            <strong>Completed / Resolved</strong>.
          </li>
          <li>
            <strong>Title and message</strong>: a short title and a formatted message, with a live
            preview of the banner.
          </li>
          <li>
            <strong>Schedule</strong>: when it starts, and when it ends: after 1 hour, 4 hours, 1
            day, 3 days, 7 days, or no expiry.
          </li>
          <li>
            <strong>Dismissible</strong>: lets each person close it for themselves. It does not
            come back for them until you publish a different announcement.
          </li>
        </ul>
        <Callout variant="note" title="TURN IT OFF">
          Switch the announcement off to remove the banner for everyone at once. Each change is
          recorded in the <em>Audit logs</em> as <em>System announcement updated</em>.
        </Callout>
      </>
    ),
  },
  {
    id: "login-page-panel",
    title: "Customize the sign-in page",
    category: "Administration",
    description:
      "Change the text, feature blurbs, footer and illustration on the left of the sign-in page, separately for English and Vietnamese.",
    keywords: [
      "sign-in page",
      "login page",
      "login panel",
      "welcome",
      "headline",
      "tagline",
      "illustration",
      "image",
      "branding",
      "customize",
    ],
    body: (
      <>
        <p>
          The left side of the sign-in page can show your own message instead of the default one.
          Open <strong>Administration → Settings → Sign-in page</strong>.
        </p>
        <ul className="list-disc pl-5 space-y-2 text-sm">
          <li>
            <strong>Language</strong>: switch between <strong>English</strong> and{" "}
            <strong>Tiếng Việt</strong> and edit each one separately. A field you leave empty keeps
            the default text for that language, so people never see text meant for another one.
          </li>
          <li>
            <strong>Text</strong>: the small line above the headline, the headline, the
            description and the footer line. A counter shows how much room is left.
          </li>
          <li>
            <strong>Feature blurbs</strong>: the three boxes under the picture each have a title
            and a description, and can be switched off. At least one must stay on.
          </li>
          <li>
            <strong>Illustration</strong>: upload your own image (JPEG, PNG or WebP, up to 5 MB;
            wide images around 16:9 fit best), go back to the default image, or turn the
            illustration off. Uploads apply straight away; text changes need <strong>Save</strong>.
          </li>
          <li>
            <strong>Live preview</strong> on the right shows the panel as you type, in the
            language you are editing.
          </li>
        </ul>
        <Callout variant="note" title="START OVER">
          <strong>Reset this language</strong> sends all the text of the language you are editing
          back to the default (after you confirm and save). The panel colour always follows your
          theme colour under <em>Theme &amp; Branding</em>.
        </Callout>
      </>
    ),
  },
  {
    id: "permissions-overview",
    title: "Permissions & Roles Reference",
    category: "Administration",
    description:
      "The full permission model in one place: account roles, the four global permissions, the seven per-space permissions, and how they combine.",
    keywords: [
      "permissions",
      "roles",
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
      "access control",
    ],
    body: (
      <>
        <p>
          Three independent layers decide what any one person can do:{" "}
          <strong>Account role</strong> (Member or Administrator),{" "}
          <strong>Global permissions</strong> (workspace-wide abilities like
          creating spaces or managing users), and <strong>Space permissions</strong>{" "}
          (what someone can do inside one specific space). The sections below spell
          out each layer; <em>Managing Users &amp; Groups</em> and{" "}
          <em>Space Access &amp; Effective Permissions</em> (further down) cover the
          screens that actually set them.
        </p>

        <Screenshot
          src="/help/permissions-global-access.png"
          alt="The Global access tab of Edit user: a Currently granted summary, then System administrator with Create spaces, Manage users, Manage groups and Manage issues beneath it, each with an Active/Disabled badge and an Inherit from groups dropdown"
          caption="One account's Global access overrides - each permission Active or Disabled, per account."
        />

        <p className="mt-4 font-semibold text-foreground">1. Account roles:</p>
        <div className="border-border bg-surface mt-2 overflow-hidden rounded-lg border shadow-xs">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-border bg-surface-sunken border-b font-semibold">
                <th className="p-2.5 w-40">Role</th>
                <th className="p-2.5">What it means</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              <tr className="hover:bg-surface-hover">
                <td className="p-2.5"><Code>Member</Code></td>
                <td className="p-2.5">
                  The default role. What a Member can actually do beyond viewing/editing
                  the spaces they have access to comes entirely from the Global and Space
                  permissions below - a Member can hold any of the four global
                  permissions, or be a Space Owner/Admin, the same as anyone else.
                </td>
              </tr>
              <tr className="hover:bg-surface-hover">
                <td className="p-2.5"><Code>Administrator</Code></td>
                <td className="p-2.5">
                  Unconditionally holds all four global permissions - <Code>Create
                  spaces</Code>, <Code>Manage users</Code>, <Code>Manage groups</Code>,{" "}
                  <Code>System administrator</Code> - regardless of group membership or
                  any override. An ordinary Administrator cannot Edit, Delete, Demote, or
                  reset the password of another Administrator account, or change anyone&apos;s
                  Role or Global access overrides for themselves - see{" "}
                  <em>peer-admin protection</em> below.
                </td>
              </tr>
              <tr className="hover:bg-surface-hover">
                <td className="p-2.5">Protected bootstrap admin</td>
                <td className="p-2.5">
                  The one account WikiHub is initially set up with (or one explicitly
                  marked protected). It is always an Administrator, can never be edited,
                  deactivated, or deleted by anyone else, and is the <strong>only</strong>{" "}
                  account that can Edit, Delete, Demote, or reset the password of another
                  Administrator.
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <p className="mt-4 font-semibold text-foreground">
          2. The four Global permissions:
        </p>
        <div className="border-border bg-surface mt-2 overflow-hidden rounded-lg border shadow-xs">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-border bg-surface-sunken border-b font-semibold">
                <th className="p-2.5 w-44">Permission</th>
                <th className="p-2.5">What it unlocks</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              <tr className="hover:bg-surface-hover">
                <td className="p-2.5"><Code>Create spaces</Code></td>
                <td className="p-2.5">
                  Allows creating new documentation spaces from the regular{" "}
                  <strong>Spaces</strong> directory. It does <strong>not</strong> open{" "}
                  <strong>Administration &gt; Spaces</strong>, which stays{" "}
                  <Code>System administrator</Code>-only.
                </td>
              </tr>
              <tr className="hover:bg-surface-hover">
                <td className="p-2.5"><Code>Manage users</Code></td>
                <td className="p-2.5">
                  Unlocks <strong>Administration &gt; Users</strong>: create, edit, reset
                  the password of, and deactivate <Code>Member</Code> accounts, and manage
                  their group memberships. It never promotes/demotes anyone, touches an
                  existing Administrator account, or opens the <strong>Global access</strong>{" "}
                  tab - those always require actually being a{" "}
                  <Code>System administrator</Code>.
                </td>
              </tr>
              <tr className="hover:bg-surface-hover">
                <td className="p-2.5"><Code>Manage groups</Code></td>
                <td className="p-2.5">
                  Unlocks <strong>Administration &gt; Groups</strong>: create, update,
                  assign members to, and manage user groups.
                </td>
              </tr>
              <tr className="hover:bg-surface-hover">
                <td className="p-2.5"><Code>System administrator</Code></td>
                <td className="p-2.5">
                  Full administrative control - every other Administration section
                  (Users, Groups, Spaces, Statistics, Settings, Backup, Storage), plus every
                  per-space <Code>Admin</Code> permission on every space regardless of
                  that space&apos;s own Owner/Access settings. Equivalent to the{" "}
                  <Code>Administrator</Code> role for every purpose that matters.
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <Callout variant="note" title="HOW A GLOBAL PERMISSION IS RESOLVED">
          Each of the four checks, in order: is the Role already{" "}
          <Code>Administrator</Code>? If so, granted outright. Otherwise, does a
          per-user <strong>Global access</strong> override force it{" "}
          <Code>enabled</Code> or <Code>disabled</Code>? An override always wins.
          Otherwise, does any group this person belongs to grant it? If none of the
          above, it is not granted. See <em>Managing Users &amp; Groups</em> below
          for where each of these is actually set.
        </Callout>

        <p className="mt-4 font-semibold text-foreground">
          3. The seven per-Space permissions:
        </p>
        <div className="border-border bg-surface mt-2 overflow-hidden rounded-lg border shadow-xs">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-border bg-surface-sunken border-b font-semibold">
                <th className="p-2.5 w-32">Permission</th>
                <th className="p-2.5">What it grants</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              <tr className="hover:bg-surface-hover">
                <td className="p-2.5"><Code>View</Code></td>
                <td className="p-2.5">See this space and open its pages. Exporting pages
                  follows <Code>View</Code> automatically - it is not a separate grant.</td>
              </tr>
              <tr className="hover:bg-surface-hover">
                <td className="p-2.5"><Code>Add/Edit</Code></td>
                <td className="p-2.5">Create new pages and edit any existing page in this space.</td>
              </tr>
              <tr className="hover:bg-surface-hover">
                <td className="p-2.5"><Code>Delete</Code></td>
                <td className="p-2.5">Delete any page in this space, including ones created by others.</td>
              </tr>
              <tr className="hover:bg-surface-hover">
                <td className="p-2.5"><Code>Delete own</Code></td>
                <td className="p-2.5">Delete only pages this person or group created themselves.</td>
              </tr>
              <tr className="hover:bg-surface-hover">
                <td className="p-2.5"><Code>Restrictions</Code></td>
                <td className="p-2.5">Restrict individual pages to specific people or groups.</td>
              </tr>
              <tr className="hover:bg-surface-hover">
                <td className="p-2.5"><Code>Move</Code></td>
                <td className="p-2.5">Move or reorder pages within this space&apos;s hierarchy.</td>
              </tr>
              <tr className="hover:bg-surface-hover">
                <td className="p-2.5"><Code>Admin</Code></td>
                <td className="p-2.5">Full control of this space&apos;s settings and permissions -
                  implies every other permission in this table.</td>
              </tr>
            </tbody>
          </table>
        </div>

        <p className="mt-4 font-semibold text-foreground">
          4. Space Owner, Open vs Restricted, and effective access:
        </p>
        <ul className="list-disc pl-5 space-y-1.5 text-sm">
          <li>
            <strong>Space Owner</strong> is a separate, protected tier above the table
            above - a space always keeps at least one, and only an Owner (not merely
            someone with the <Code>Admin</Code> permission) can flip a space between{" "}
            <Code>Open</Code> and <Code>Restricted</Code>, or change who the Owners are.
          </li>
          <li>
            <strong><Code>Open</Code> spaces</strong> grant every signed-in user{" "}
            <Code>View</Code>, <Code>Add/Edit</Code>, <Code>Delete</Code>,{" "}
            <Code>Delete own</Code>, and <Code>Move</Code> automatically - only{" "}
            <Code>Admin</Code> and <Code>Restrictions</Code> still need an explicit grant.{" "}
            <strong><Code>Restricted</Code> spaces</strong> grant nothing automatically -
            every permission for every person or group comes from the tables in that
            space&apos;s <strong>Access</strong> panel.
          </li>
          <li>
            For a given person and space, the resolution order is: Owner (everything,
            always) → a direct per-user grant if one exists (which overrides every
            group they belong to for that space, <Code>Admin</Code> aside) → otherwise
            every group they belong to, combined → otherwise whatever <Code>Open</Code>{" "}
            hands out automatically. The <strong>Effective permissions</strong> picker
            in a space&apos;s Access panel resolves all of this for you instead of
            cross-referencing it by hand - see <em>Space Access &amp; Effective
            Permissions</em> below.
          </li>
        </ul>

        <Callout variant="important" title="PEER-ADMIN PROTECTION">
          An ordinary Administrator can fully manage every <Code>Member</Code> account
          - including promoting one to Administrator - but cannot Edit, Delete,
          Demote, or reset the password of <strong>another</strong> Administrator
          account. Only the protected bootstrap admin account can touch another
          Administrator. This keeps any one administrator from locking out, demoting,
          or deleting every other administrator.
        </Callout>
      </>
    ),
  },
  {
    id: "admin-users-groups",
    title: "Managing Users & Groups",
    category: "Administration",
    description:
      "Create accounts directly (there is no e-mail invite flow), assign roles, and bundle people into groups for reusable permission grants.",
    keywords: [
      "users",
      "groups",
      "create user",
      "invite",
      "password",
      "deactivate",
      "delete user",
      "role",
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
        <Callout variant="important" title="THERE IS NO E-MAIL INVITE FLOW">
          WikiHub does not send invitation e-mails on its own. An administrator creates every
          account directly under <strong>Administration &gt; Users &gt; Create
          user</strong> and shares the temporary password with that person out of band
          (chat, in person, etc.) - unless the administrator has a working mailbox (see{" "}
          <em>Administrator Mail &amp; Requests</em>), in which case WikiHub
          e-mails the sign-in details automatically, no extra step needed
          (the Create user form says so when it is about to happen; the same
          applies when setting a new password for an existing account,
          promoting someone to Administrator in Edit user, and adding or
          removing someone in a space Access tab). A request sent from the
          sign-in page works the same way: an administrator with a mailbox
          can create the account from their Requests page and have WikiHub
          e-mail the username and password to the person.
        </Callout>

        <Screenshot
          src="/help/admin-users-directory.png"
          alt="The People directory: summary tiles for Total/Administrators/Members/Active/Disabled, a search box, and a table of accounts with Edit and Delete actions"
          caption="The People directory - search, filters, and an Edit/Delete pair per row."
        />

        <p className="mt-3 font-semibold text-foreground">1. People directory:</p>
        <ul className="list-disc pl-5 space-y-1.5 text-sm">
          <li>
            The directory shows summary tiles (Total / Administrators / Members /
            Active / Disabled), with search and Status/Role filters.
          </li>
          <li>
            The <strong>Last sign-in</strong> column shows when each person last signed
            in, with a presence marker: <Code>Online</Code> (active in the last 5
            minutes), <Code>Offline</Code>, or <Code>Never signed in</Code>. Click the
            column header to sort by last sign-in (newest first, click again for oldest
            first); accounts that never signed in always stay at the bottom.
          </li>
          <li>
            <strong>Create user</strong>: first/last name, username (checked for
            availability as you type), e-mail, a password with a live strength
            checklist (8+ characters, upper &amp; lower case, a number or symbol), and a
            role of <Code>Member</Code> or <Code>Administrator</Code>.
          </li>
          <li>
            Each row has an <strong>Edit</strong> button opening one dialog for
            everything about that account, across three tabs:{" "}
            <strong>General</strong> (<Code>Role</Code> Member/Administrator,{" "}
            <Code>Status</Code> Active/Disabled as a switch, an optional new password
            with a live requirements checklist - leave both password fields blank to
            keep the current one), <strong>Groups</strong> (below), and{" "}
            <strong>Global access</strong> (its <strong>Workspace Global Access</strong>{" "}
            overrides - see below). A separate, icon-only <strong>Delete</strong> button
            removes the account entirely. Your own account and the protected bootstrap
            admin account never show these controls, so you can never lock yourself out.
            The dialog fetches this account&apos;s current data fresh each time it
            opens, rather than reusing the directory row - reopening right after saving
            an override always shows what was actually saved, not what the row still
            happened to be showing.
          </li>
          <li>
            The <strong>Groups</strong> tab lists every group this account belongs to,
            each with a one-click <strong>Leave</strong> button - and the same{" "}
            <strong>Select</strong> / select-all pattern as the directory itself, for
            leaving several groups at once. Leaving takes effect immediately, it is not
            part of the dialog&apos;s own Save.
          </li>
          <li>
            An ordinary <Code>Administrator</Code> cannot Edit or Delete another{" "}
            <Code>Administrator</Code> account, or reset its password - only the
            protected bootstrap admin can. This keeps one administrator from
            demoting, deactivating or locking out another; an ordinary
            Administrator can still fully manage every <Code>Member</Code> account,
            including promoting one to <Code>Administrator</Code>.
          </li>
          <li>
            Holding <Code>Manage users</Code> without being a{" "}
            <Code>System administrator</Code> yourself (whether the account&apos;s{" "}
            <Code>Role</Code> already is one, or a group/override grants{" "}
            <Code>System administrator</Code>) is deliberately narrower: it creates,
            edits, resets the password of and deactivates <Code>Member</Code>{" "}
            accounts, and manages their group memberships, but the{" "}
            <strong>Role</strong> field and the entire <strong>Global access</strong>{" "}
            tab are disabled - it can never promote or demote anyone, grant a Global
            Access override (an override can hand out{" "}
            <Code>System administrator</Code> just as surely as Role can), or touch
            an existing <Code>Administrator</Code> account at all. The only way to
            gain any of that is to actually become a{" "}
            <Code>System administrator</Code>.
          </li>
          <li>
            <strong>Select</strong> (next to the search box) turns on a checkbox per
            row and a <strong>Delete selected</strong> bar for removing several
            accounts at once. A protected, your-own-account, or (unless you are
            the protected bootstrap admin) another <Code>Administrator</Code>&apos;s
            row has its checkbox disabled outright rather than left to fail
            partway through a batch.
          </li>
        </ul>

        <p className="mt-4 font-semibold text-foreground">2. Workspace Global Access overrides:</p>
        <ul className="list-disc pl-5 space-y-1.5 text-sm">
          <li>
            A <strong>Currently granted</strong> summary sits above the four
            permission rows, listing exactly what this account has right now (or{" "}
            <Code>All permissions (Administrator role)</Code> when its Role already
            covers everything) - the one place to check before deciding what, if
            anything, needs changing below. It, and each row&apos;s own{" "}
            <Code>Active</Code>/<Code>Disabled</Code> badge, update the instant you
            change Role or an override dropdown - no need to Save and reopen the
            dialog just to see whether a choice actually took effect.
          </li>
          <li>
            The four global permissions (<Code>Create spaces</Code>,{" "}
            <Code>Manage users</Code>, <Code>Manage groups</Code>,{" "}
            <Code>System administrator</Code>) normally come from a user&apos;s groups.
            The Edit dialog lets you set one of three states per permission, per
            person: <Code>Inherit from groups</Code> (the default), <Code>Force
            enabled</Code>, or <Code>Force disabled</Code> - the override always wins
            over whatever that person&apos;s groups say for that one permission.
          </li>
          <li>
            This has no effect on an account whose <Code>Role</Code> is already{" "}
            <Code>Administrator</Code>: that role unconditionally grants every
            permission, the same way it always has.
          </li>
          <li>
            <Code>Manage users</Code> unlocks <strong>Administration &gt; Users</strong>{" "}
            and <Code>Manage groups</Code> unlocks <strong>Administration &gt;
            Groups</strong> for that account, whether the permission came from a
            group or an override here - each opens only its own matching section,
            not the rest of Administration. <Code>Create spaces</Code> only unlocks
            the <strong>Create space</strong> button on the regular Spaces directory
            (see &ldquo;Creating a Space&rdquo; above); it does not open{" "}
            <strong>Administration &gt; Spaces</strong>, which stays a{" "}
            <Code>System administrator</Code>-only oversight view (archive or
            permanently delete any space) — same as Settings, Backup and Storage.
          </li>
        </ul>

        <p className="mt-4 font-semibold text-foreground">3. Administrators tab:</p>
        <ul className="list-disc pl-5 space-y-1.5 text-sm">
          <li>
            Lists every account that currently holds <Code>System administrator</Code>{" "}
            access however it got there - the <Code>Role</Code> switch, a group&apos;s
            global permission, or a per-user override - with a{" "}
            <strong>Granted via</strong> column saying which. The Role filter on the
            People directory only ever shows the first of these three.
          </li>
          <li>
            Under <strong>Granted via</strong>, a Role or override grant also names{" "}
            <strong>who</strong> did it - the account that flipped the switch or added
            the override, read off the audit log. A group grant instead names{" "}
            <strong>which group</strong>: group membership and a group&apos;s own
            permission grants aren&apos;t tracked per member, so there is no individual
            person to point to there. Either can read as unattributed for an account
            that has held its access since before this tracking existed.
          </li>
          <li>
            <strong>Add administrator</strong>: System administrators can click{" "}
            <strong>Add administrator</strong> to promote an existing workspace member or
            create a new administrator account directly, with the option to set their
            email notification preference.
          </li>
          <li>
            <strong>Email notifications</strong>: each administrator has an Enable/Disable toggle
            controlling whether they receive email notifications for incoming user
            requests and issue reports (enabled by default for newly added
            administrators). Turning it off avoids inbox spam for executive or
            supervisor accounts while preserving full administrative access and
            in-app notifications.
          </li>
          <li>
            <strong>Demote to Member</strong> undoes whichever of those it was: it
            flips <Code>Role</Code> back to Member for a direct Administrator, or adds
            a force-disabled override for one granted through a group or an existing
            override. Disabled for the protected admin, your own account, or the last
            remaining administrator on the list - and, for a direct Administrator
            (Granted via: <Code>Administrator role</Code>), disabled for anyone except
            the protected bootstrap admin, same as Edit/Delete in the People directory.
          </li>
        </ul>

        <p className="mt-4 font-semibold text-foreground">4. Permission overrides tab:</p>
        <ul className="list-disc pl-5 space-y-1.5 text-sm">
          <li>
            Lists every account that has at least one <strong>Global access</strong>{" "}
            override set - <Code>Create spaces</Code>, <Code>Manage users</Code>,{" "}
            <Code>Manage groups</Code>, or <Code>System administrator</Code>, force
            <Code>Enabled</Code> or <Code>Disabled</Code> for that one account
            specifically. Before this tab existed, the only way to find out who had a
            customized permission was opening every single account&apos;s Edit dialog
            and checking its Global access tab one at a time - this tab exists
            precisely so that is never necessary.
          </li>
          <li>
            Each row&apos;s <strong>Overrides</strong> column names exactly which
            permissions are overridden and to what value - an account inheriting
            everything normally from its Role or groups never shows up here at all.
          </li>
          <li>
            The same <strong>Edit</strong>/<strong>Delete</strong> actions as the People
            directory are right there in the row, so acting on what you see - fixing or
            removing an override - never means switching back to a different tab first.
          </li>
        </ul>

        <p className="mt-4 font-semibold text-foreground">5. Groups:</p>
        <Screenshot
          src="/help/admin-groups-directory.png"
          alt="The Groups directory: group count and total members assigned, a search box, and a table listing each group's owner, member count, global access, and access grants"
          caption="The Groups directory - owner, members, global access, and access grants at a glance."
        />
        <ul className="list-disc pl-5 space-y-1.5 text-sm">
          <li>
            Groups bundle users for reusable space-permission grants - assign a group
            once in a space&apos;s <strong>Access</strong> panel instead of adding every
            member individually.
          </li>
          <li>
            Each group can also carry <strong>global permissions</strong>: Create
            spaces, Manage users, Manage groups, System admin.
          </li>
          <li>
            <strong>Group directory</strong> and <strong>Global access</strong> are two
            separate tabs above the table, the same split as Administration &gt; Users.
            Group directory lists every group; Global access narrows that down to only
            the (usually few) groups that actually grant one of the four global
            permissions above - the ones worth double-checking before adding someone to
            them, out of what is otherwise a much longer list of groups that exist
            purely for Space/Page access.
          </li>
          <li>
            The default system groups (<Code>administrators</Code>, <Code>users</Code>,{" "}
            <Code>confluence-administrators</Code>, <Code>confluence-users</Code>)
            cannot be deleted, only edited.
          </li>
          <li>
            A group still granting access to any Space or with a restriction on any
            Page cannot be deleted - <strong>&quot;Remove this group&apos;s permission
            assignments before deleting it&quot;</strong> means exactly that, and both
            have to be cleared first (its global permissions, under Edit &gt; Global
            access, don&apos;t count - only Space/Page grants do).
          </li>
          <li>
            The Directory table&apos;s <strong>Access grants</strong> column names how
            many Spaces and Pages a group is granted access to - <Code>Not used</Code>{" "}
            means it can be deleted outright. Clicking the count opens a quick-view
            listing every one of them by name, each linking straight to that Space or
            Page, with its own <strong>Remove</strong> button right there to clear the
            grant on the spot - no need to hunt through every Space&apos;s Access panel
            first. The same list, with the same Remove buttons, is also its own tab
            (<strong>Access grants</strong>) inside the full Edit Group dialog, right
            next to Members.
          </li>
          <li>
            The same <strong>Select</strong> / bulk-delete control as the People
            directory is available next to the group search box; a default system group
            stays excluded even when selected.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: "admin-spaces-access",
    title: "Space Access & Effective Permissions",
    category: "Administration",
    description:
      "Grant per-space permissions to users or groups, and check exactly what any one person can do in a space.",
    keywords: [
      "space access",
      "permissions",
      "effective permissions",
      "groups",
      "restrict",
      "archived spaces",
      "archived spaces tab",
      "space directory",
    ],
    body: (
      <>
        <p>
          <strong>Administration &gt; Spaces</strong> lists every space with Total /
          Active / Archived tiles, and for each space its live <strong>Pages</strong> (the Trash
          not counted) and <strong>Graph links</strong> - the links, mentions and similar pages
          that start in it (see <em>Related pages and the page map</em>). Permanent space deletion is only available here (an
          individual space&apos;s own settings only offer Archive). Open a space&apos;s{" "}
          <strong>Access</strong> panel to manage exactly who can do what:
        </p>

        <Screenshot
          src="/help/admin-spaces-directory.png"
          alt="The Administration Spaces directory: Total/Active/Archived/Member assignments tiles, a search box, and a table of spaces with visibility, licensed user counts, status, and Edit/Delete actions"
          caption="Administration > Spaces - the full oversight view, with permanent deletion available only here."
        />

        <Callout variant="note" title="SPACE DIRECTORY VS. ARCHIVED SPACES">
          Two tabs above the table, the same split as Administration &gt; Users and
          Groups: <strong>Space directory</strong> lists every active space,{" "}
          <strong>Archived spaces</strong> lists only the ones hidden from normal
          navigation - restore one from its own <em>Edit space &gt; Space settings
          &amp; Danger zone</em>, or delete it permanently right from either tab.
        </Callout>

        <Screenshot
          src="/help/admin-spaces-access.png"
          alt="The Access & Permissions tab of Edit space: General access set to Restricted, a group permission table, and an individual user permission table with View/Add-Edit/Delete/Delete own/Restrictions/Move/Admin columns"
          caption="Access & Permissions - General access, a Group table, and an Individual user table."
        />

        <ul className="list-disc pl-5 space-y-2 text-sm">
          <li>
            <strong>General access</strong>: <Code>Open</Code> gives every signed-in
            user full read/write access automatically (everything except{" "}
            <Code>Admin</Code>/<Code>Restrictions</Code>) - a warning banner says so
            right above the tables. <Code>Restricted</Code> withdraws that, so only
            people explicitly granted access below can do anything.
          </li>
          <li>
            <strong>Space Owner</strong> (set from the space&apos;s own{" "}
            <strong>Edit space &gt; General</strong> tab, not here): a protected
            Administrator a space always keeps at least one of, so it can never end
            up unmanageable regardless of what happens to the tables below.
          </li>
          <li>
            A <strong>Groups</strong> permission table and an{" "}
            <strong>Individual users</strong> permission table, each with checkboxes for{" "}
            <Code>View</Code>, <Code>Add/Edit</Code>, <Code>Delete</Code>,{" "}
            <Code>Delete own</Code>, <Code>Restrictions</Code>, <Code>Move</Code>, and{" "}
            <Code>Admin</Code>. <Code>View</Code> grants reading only - editing needs{" "}
            <Code>Add/Edit</Code> too, and relocating a page needs{" "}
            <Code>Move</Code> as well. Exporting follows <Code>View</Code>{" "}
            automatically and isn&apos;t a separate checkbox. While the space is{" "}
            <Code>Open</Code>, the first five columns show <Code>All</Code> instead -
            Open already grants them to everyone, so a checkbox there would not
            actually change anything; <Code>Restrictions</Code>/<Code>Admin</Code>{" "}
            stay live regardless of mode. Changes are explicit - Edit, then Save or
            Cancel - with an unsaved-changes guard if you navigate away mid-edit.
          </li>
          <li>
            <strong>Effective permissions</strong>: pick any user and see their fully
            resolved permission set for that space - Open access, any direct grant
            (which overrides every group they belong to once they have one, Admin
            aside), or otherwise every group they belong to combined - instead of
            manually cross-referencing three sources by hand.
          </li>
        </ul>

        <p className="mt-3 text-sm text-muted-foreground">
          Real-world use case: before turning a space Restricted, use{" "}
          <strong>Effective permissions</strong> to confirm the one contractor account
          that still needs read access actually keeps it.
        </p>
      </>
    ),
  },
  {
    id: "switch-account",
    title: "Switch Account (Impersonation)",
    category: "Administration",
    description:
      "Superusers can view WikiHub exactly as another user sees it, to debug a permission problem or reproduce a bug report.",
    keywords: ["impersonate", "switch account", "debug", "superuser", "view as"],
    body: (
      <>
        <p>
          Superusers who are not already impersonating someone see a{" "}
          <strong>Switch account</strong> control (people icon) in the account menu,
          listing other active accounts. Picking one signs you in as them with no
          password exchange - useful for confirming &ldquo;why can&apos;t this person
          see that page&rdquo; without asking them to screen-share.
        </p>

        <Screenshot
          src="/help/switch-account.png"
          alt="The account menu, showing the signed-in account's name and a Switch account icon button next to it"
          caption="The Switch account control, next to your own name in the account menu."
        />

        <Callout variant="warning" title="EVERY ACTION IS ATTRIBUTED AND VISIBLE">
          While impersonating, a permanent banner is pinned to the bottom of every
          screen: &ldquo;Viewing WikiHub as <strong>{"{name}"}</strong>. Your actions
          are recorded against {"{impersonator}"}.&rdquo; The account menu also shows{" "}
          <Code>Signed in as {"{impersonator}"}</Code>. Click{" "}
          <strong>Return to my account</strong> (in the banner or the menu) to end the
          session.
        </Callout>

        <p className="mt-3 text-sm">
          The person you switch to is told in their notification bell, by name. While you are
          using their account that notification is hidden from you, so you cannot clear it before
          they see it.
        </p>

        <p className="mt-3 text-sm text-muted-foreground">
          The protected bootstrap admin account and your own account are excluded from
          the switch list. Other administrators are excluded too, unless you are signed
          in as the protected admin.
        </p>
      </>
    ),
  },
  {
    id: "backup-and-restore",
    title: "Backup, Confluence Import & DC Export",
    category: "Administration",
    description:
      "Two distinct export formats, resumable multi-gigabyte uploads, a recurring schedule, and the safety checks that stop the wrong archive from landing in the wrong place.",
    keywords: [
      "backup",
      "zip",
      "restore",
      "confluence",
      "import",
      "export",
      "xml",
      "datacenter",
      "resume",
      "sha-256",
      "automatic",
      "automated",
      "scheduled",
      "schedule",
      "retention",
      "cron",
    ],
    body: (
      <>
        <p>
          <strong>Administration &gt; Backup</strong> has two sections:{" "}
          <strong>Export / Backup</strong> and <strong>Import / Restore</strong>.
        </p>

        <Screenshot
          src="/help/backup-panel.png"
          alt="The Export & Backup panel: Export WikiHub Backup and Export Confluence Backup side by side, and an Automatic backups section with a recurring schedule"
          caption="Export & Backup - the two export formats, and the automatic backup schedule below them."
        />

        <p className="mt-3 font-semibold text-foreground">
          1. Two export formats - not interchangeable:
        </p>
        <ul className="list-disc pl-5 space-y-2 text-sm">
          <li>
            <strong>Export WikiHub Backup</strong>: a native, restorable{" "}
            <Code>.zip</Code> of spaces, pages, revisions, attachments, users, and
            groups - scoped to <strong>All spaces</strong> or a picked subset via{" "}
            <strong>Select spaces to export</strong>. It also carries every reported{" "}
            <strong>issue</strong> - its labels, status, assignee, notes and screenshots - and
            restoring puts them back with the same dates; an issue that already exists is
            skipped, never duplicated. Issues belong to the whole workspace, so a backup scoped
            to some spaces leaves them out.
          </li>
          <li>
            Access and discussion come back exactly as they were: space visibility, owners and
            every per-user / per-group permission; groups with all their owners, members and
            global permissions, and each person&apos;s own global-permission overrides; each
            page&apos;s Open/Restricted setting, whether it inherits from its parent, its
            allow-list and its blocks; and every comment and reply with its likes, plus page
            likes. Rows that already exist on the target are skipped, never overwritten.
          </li>
          <li>
            <strong>Export Confluence Backup</strong>: an XML archive for Atlassian
            Confluence Data Center&apos;s own restore tooling, targeting{" "}
            <strong>Data Center 8.x</strong> or <strong>9.x</strong>. This one is a
            one-way hand-off - it cannot be used to restore WikiHub itself.{" "}
            <strong>Incoming:</strong> this export is switched off for now (the card reads
            &ldquo;Coming soon&rdquo;) while it is finished.
          </li>
        </ul>

        <Callout variant="warning" title="INCLUDE PASSWORD HASHES = HANDLE WITH CARE">
          The WikiHub backup&apos;s <strong>Include password hashes</strong> checkbox is
          off by default and explicitly warned as enabling offline password cracking if
          the archive leaks - only enable it for an actual migration, and store the file
          securely.
        </Callout>

        <p className="mt-4 font-semibold text-foreground">2. Restoring / importing:</p>
        <ul className="list-disc pl-5 space-y-2 text-sm">
          <li>
            Both a WikiHub backup restore and a <strong>Confluence Archive
            Import</strong> upload as resumable, chunked, multi-gigabyte transfers with{" "}
            <strong>Pause upload</strong> / <strong>Resume upload</strong> controls -
            safe to start, pause, and pick back up later without re-sending what already
            made it through.
          </li>
          <li>
            Confluence import scans the archive for spaces, flags key conflicts, lets
            you pick which spaces to bring in, and runs as a background job with live
            log output. Page comments come along too - replies stay replies, with their
            authors and dates, and a file or image a comment showed becomes a link that opens
            it - as do the likes on pages and on comments. Comments and likes on pages that
            were deleted in Confluence are left out; no one is notified about them.
          </li>
          <li>
            A large Confluence archive can take hours to upload. The page keeps your
            browser session renewed automatically for as long as that tab stays open -
            you do not need to stay logged in manually, and other tabs keep working
            normally throughout.
          </li>
          <li>
            Restoring into an instance that already has spaces triggers a{" "}
            <strong>Replace existing spaces?</strong> conflict step for anything that
            would collide.
          </li>
          <li>
            Both upload paths reject a file above a configured size limit (shown on
            each card, 1024 MB by default) before uploading starts. A system
            administrator can raise it under{" "}
            <strong>Administration &gt; Object storage &gt; Quotas &gt; &ldquo;Max
            Confluence / Backup Archive (MB)&rdquo;</strong>.
          </li>
        </ul>

        <Callout variant="tip" title="TWO SAFETY NETS AGAINST THE WRONG FILE">
          A client-side check catches an obviously wrong upload immediately - e.g.
          picking a Confluence export under WikiHub restore surfaces{" "}
          <em>
            &ldquo;This is a Confluence export, not a WikiHub backup. Upload it under
            &lsquo;Import Confluence Backup&rsquo; instead.&rdquo;
          </em>{" "}
          before anything even starts uploading. Separately, resuming an interrupted
          upload with a <em>different</em> file than the one partially uploaded shows a{" "}
          <strong>&ldquo;That is a different file&rdquo;</strong> dialog, comparing what
          was being uploaded against what you just chose (name, size, how much is
          already stored) and asking you to either{" "}
          <strong>Discard and upload this</strong> or <strong>Choose the original</strong>.
        </Callout>

        <p className="mt-4 font-semibold text-foreground">3. Automatic backups (scheduled):</p>
        <p>
          The <strong>Automatic backups</strong> panel, above{" "}
          <strong>Export / Backup</strong>, runs a recurring{" "}
          <strong>Export WikiHub Backup</strong> on a schedule with no one needing to
          click anything.
        </p>
        <ul className="list-disc pl-5 space-y-2 text-sm mt-2">
          <li>
            It writes each backup to a directory mounted into the server itself
            (<Code>WIKIHUB_AUTOMATED_BACKUP_HOST_DIRECTORY</Code> in the deployment&apos;s
            environment) rather than object storage - a separate copy on separate
            infrastructure, so a problem with the primary storage does not also take
            out its own backups. <strong>Enabled</strong> stays greyed out, and{" "}
            <strong>Run now</strong> stays disabled, until an operator has actually
            mounted that directory.
          </li>
          <li>
            <strong>Subfolder (optional)</strong> scopes backups to a folder under that
            mounted volume, e.g. <Code>team-a</Code> writes into <Code>&lt;mounted
            volume&gt;/team-a</Code> instead of the volume&apos;s root - useful for keeping
            more than one schedule&apos;s output apart. The folder must already exist on
            the host: <strong>Save schedule</strong> checks it against the real
            filesystem and refuses a path that is missing or that would resolve outside
            the mounted volume, with the reason shown right under the field.
          </li>
          <li>
            Configure <strong>Every N hours/days</strong>, a <strong>Start time</strong>{" "}
            and <strong>Timezone</strong> (an IANA zone name, e.g.{" "}
            <Code>Asia/Ho_Chi_Minh</Code>), and how many completed backups to{" "}
            <strong>Keep</strong> - older ones past that count are deleted automatically
            as newer ones land. Click <strong>Save schedule</strong> to apply; the panel
            then shows the computed <strong>Last run</strong> and{" "}
            <strong>Next run</strong> times.
          </li>
          <li>
            <strong>Run now</strong> queues one immediately without waiting for the
            schedule or disturbing it. The list below shows recent scheduled backups
            with <strong>Download</strong> and <strong>Delete</strong> for each.
          </li>
        </ul>

        <Callout variant="warning" title="ALWAYS INCLUDES PASSWORD HASHES">
          Unlike a manual <strong>Export WikiHub Backup</strong>, a scheduled backup
          always includes password hashes - there is no toggle for it, since nobody is
          present to opt in each time. Restrict access to the mounted directory the
          same way you would any other credential store.
        </Callout>

        <p className="mt-4 font-semibold text-foreground">4. Import history and logs:</p>
        <ul className="list-disc pl-5 space-y-2 text-sm">
          <li>
            Under <strong>Import / Restore</strong>, the <strong>Import history</strong>{" "}
            card lists every Confluence import and WikiHub restore - the current one and
            all earlier runs - with its status, how long it took, and how many warnings
            and errors it logged.
          </li>
          <li>
            The table is paged (10, 20 or 50 rows per page). Click a column heading
            to sort by it, click again to reverse the order, and use the status
            filter to show only <strong>Failed</strong>, <strong>Running</strong> and
            so on.
          </li>
          <li>
            Click <strong>View details</strong> on a run to read its full log, oldest line first. Filter to{" "}
            <strong>Warnings</strong> or <strong>Errors</strong>, <strong>Copy</strong> the
            lines, or use <strong>Download .txt</strong> to save the whole log.
          </li>
          <li>
            Logs are stored on the server, so a long import that ran while your browser
            was closed or asleep can still be explained afterwards. Files that a Confluence
            export lists but does not actually contain are counted in a summary line, with
            only the first 100 named individually.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: "admin-ai",
    title: "AI assistant",
    category: "Administration",
    description:
      "Connect an OpenAI-compatible endpoint, then summarize, write, explain and organize pages with AI.",
    keywords: ["ai", "assistant", "summary", "summarize", "tldr", "translate", "explain", "write", "draft", "grammar", "label", "related", "ctrl+space", "openai", "llm", "model", "endpoint", "api key"],
    body: (
      <>
        <p>
          <strong>For everyone:</strong> every page has a <strong>TL;DR</strong> button in its
          toolbar, next to Save for later. Click it for a short summary written in Markdown, in the
          page&apos;s own language. The switch at the top changes it to <Code>English</Code> or{" "}
          <Code>Tiếng Việt</Code>: that translates the summary already written instead of reading
          the page again, so it is quick and cheap. Web addresses in it are links, and a file&apos;s
          name opens that file on top of the summary. The summary is saved until the page changes, so
          reopening it is instant; <Code>Summarize again</Code> reads the page again and writes a
          fresh one. It only reads pages you can already open, and each person gets a limited
          number of AI requests per hour (60 unless an administrator sets another limit).
        </p>
        <Screenshot
          src="/help/ai-tldr.png"
          alt="The Page summary dialog: a language switch above a short Markdown summary with a closing note"
          caption="The TL;DR dialog: a short summary, with a switch for its language and a Summarize again button."
        />
        <p className="mt-3">
          <strong>AI in the editor</strong>: while you edit a page, put the caret on an empty line
          and the hint <em>Press Ctrl+Space for AI or &apos;/&apos; for commands</em> appears. Press{" "}
          <Kbd>Ctrl</Kbd> + <Kbd>Space</Kbd> to open the AI box, describe what you want - a
          checklist, a table of options, an introduction - and press <Kbd>Enter</Kbd>. The AI
          writes it, taking the text around the caret into account, and shows it formatted before
          anything is added. Then <Code>Insert below</Code> puts it into the page (replacing the
          empty line), or <Code>Edit</Code> lets you ask for changes - for example{" "}
          <em>shorter</em> or <em>add a table</em> - as many times as you like. Every version is
          kept: the arrows at the top of the box step back and forward between them, and{" "}
          <Code>Insert below</Code> uses the one on screen. If AI is not connected yet, the shortcut
          shows a small notice that disappears as soon as you carry on typing.
        </p>
        <Screenshot
          src="/help/ai-writing-placeholder.png"
          alt="An empty line in the editor with the grey hint Press Ctrl+Space for AI or / for commands"
          caption="On an empty line the editor hints at the AI shortcut and the / menu."
        />
        <Screenshot
          src="/help/ai-writing-result.png"
          alt="The generated checklist shown formatted, with the Insert below and Edit buttons underneath"
          caption="The generated content is shown first. Insert below adds it to the page; Edit asks for changes."
        />
        <p className="mt-3">
          <strong>Improve text you already wrote</strong>: select text inside one paragraph and a
          small <strong>AI button</strong> appears at the end of the selection (or press{" "}
          <Kbd>Ctrl</Kbd> + <Kbd>Space</Kbd>). Describe the change - <em>make it more formal</em>,{" "}
          <em>translate to English</em> - or pick a one-click action: <Code>Fix grammar</Code>{" "}
          (spelling, punctuation and grammar, keeping your wording), <Code>Consistent terms</Code>{" "}
          (uses the same terms as the related pages already in the wiki, and the same word for the
          same thing within your text) or <Code>Continue writing</Code> (finishes the sentence;{" "}
          <Code>/</Code> → <Code>Continue writing with AI</Code> does the same at the caret). The
          answer is only a suggestion: nothing changes until you click <Code>Replace</Code> (or{" "}
          <Code>Insert</Code>), and it is not applied if the text changed in the meantime.{" "}
          <Code>Edit</Code> asks for another version. Only people who can edit the space can use
          it, and a plain-text suggestion replaces the selected words, so formatting inside the
          selection (bold, links) is not kept - select a smaller part to protect it.
          Administrators can set the house style, such as a tone or a glossary, in{" "}
          <strong>Skill management → Writing assistant</strong>.
        </p>
        <Screenshot
          src="/help/ai-writing-assistant.png"
          alt="The editor with a sentence selected and the AI box open: a prompt field above the Fix grammar, Continue writing and Consistent terms actions"
          caption="Select text: describe a change, or use Fix grammar, Continue writing or Consistent terms."
        />
        <p className="mt-3">
          <strong>Explain or translate a selection</strong>: select a word, phrase or sentence in
          a page you are reading and a small <strong>AI button</strong> appears at the end of the
          selection. Click it and the words are <strong>explained straight away, in Vietnamese by
          default</strong>, using the page title and the surrounding text to pick the right
          meaning. Use <Code>Translate</Code> instead to translate the words, and the globe menu
          on the card to switch the language between <Code>English</Code> and{" "}
          <Code>Tiếng Việt</Code> - changing it redoes the current action. Answers are remembered
          so asking again is instant, and up to 2,000 characters can be selected at a time.
          Press Escape or the close button to dismiss the card.
        </p>
        <Screenshot
          src="/help/ai-selection-button.png"
          alt="A sentence with some words highlighted and a small round AI button at the end of the selection"
          caption="Select words and a small AI button appears at the end of the selection."
        />
        <Screenshot
          src="/help/ai-selection-explain.png"
          alt="The explanation card open beside the selection, with Explain and Translate buttons, a language menu and a short answer"
          caption="Click it to get an explanation straight away; switch to Translate or change the language from the same card."
        />
        <p className="mt-3">
          <strong>Create a page with AI</strong>: in <Code>Create page</Code>, click{" "}
          <Code>Write with AI</Code> (or, after typing a few words in <Code>Write</Code>,{" "}
          <Code>Draft it with AI</Code> to use them as the description), pick the{" "}
          <Code>Interview</Code> mode (<Code>Deep (Grill-me)</Code> by default to clarify
          branches one question at a time, or <Code>Quick</Code> to draft immediately) and{" "}
          <Code>Detail</Code> level (<Code>Brief</Code>, <Code>Standard</Code> or{" "}
          <Code>Detailed</Code>), then describe the page and click <Code>Generate</Code>. In{" "}
          <Code>Deep (Grill-me)</Code> mode, the AI searches the wiki for related pages and walks
          through the decision tree one question per turn, marking recommended options and
          recording settled decisions on the right so you can rewind any answer or click{" "}
          <Code>Enough, write now</Code> at any time. WikiHub drafts the full page using its native
          blocks - a table of contents, headings, callouts, collapsible toggles, status badges,
          Mermaid workflow diagrams, checklists, tables and code blocks - fills in the title if
          blank, and lets you ask for quick adjustments directly below the preview. A notice at the
          very top says the page was written by AI, so readers know to check it. Nothing is saved
          until you click <Code>Create page</Code>; use <Code>Regenerate</Code> or{" "}
          <Code>Refine</Code> to iterate, <Code>Discard</Code> to start over, and edit the page
          freely afterwards. Only people who may create pages in the space can use it. Until AI is
          connected, the tab explains what is missing instead.
        </p>
        <Screenshot
          src="/help/ai-create-describe.png"
          alt="The Create page dialog on the Write with AI tab, with a description typed on the left and an empty preview on the right"
          caption="Create page, Write with AI: describe the page on the left; the preview waits on the right."
        />
        <Screenshot
          src="/help/ai-create-questions.png"
          alt="The AI asking a multiple-choice question on the left while the wiki pages it found are listed on the right"
          caption="The AI searches the wiki and asks a few questions, one at a time. Hover the i button of an option for the detail."
        />
        <Screenshot
          src="/help/ai-create-draft.png"
          alt="The finished draft in the preview, starting with a notice that the page was drafted by AI, with the answers added to the description"
          caption="The draft appears in the preview with an AI notice on top. Your answers are added to the description, so you can edit them and Regenerate."
        />
        <p className="mt-3">
          <strong>Connect it</strong> (System Administrators): open{" "}
          <strong>Administration → AI assistant</strong>. The page is a table of saved
          connections - any number can be saved, but <strong>only one is active at a time</strong>.
        </p>
        <ul>
          <li>
            <strong>Add OpenAI Compatible</strong> opens a form: a <Code>Name</Code>, the{" "}
            <Code>Endpoint address</Code> of any OpenAI-compatible service including the version
            path (for example <Code>https://host/v1</Code>) and its <Code>API key</Code>. When you
            click out of the address or key field WikiHub checks the connection and lists the
            models the service offers - or click <Code>Fetch models</Code>. Pick the model to use
            from the list - the model is always chosen from what the service offers, and{" "}
            <Code>Save</Code> stays off until the connection checks out and a model is picked.
            Tick <Code>Make this the active connection</Code> to switch it on straight away.
          </li>
          <li>
            <strong>Semantic search</strong> (its own section next to Key management) finds pages by{" "}
            <strong>meaning</strong>, not only by words. It is one setting for the whole wiki, separate
            from the chat providers, so switching the active provider never rebuilds the index. Choose
            where page text is turned into vectors: <Code>Active AI provider</Code> (if it offers an
            embedding model), <Code>Another endpoint</Code> (an OpenAI-compatible address and key used only
            for embeddings, for providers that offer none) or <Code>Self-hosted (Ollama)</Code>. Only
            models that can create embeddings are listed, and <Code>Save</Code> checks that the source
            really embeds with the model you pick. WikiHub then indexes every page in the background, a
            few at a time, keeps the index current as pages change, and shows progress in the section,
            with roughly how long the rest will take at the pace of the last 15 minutes.
            Changing the model rebuilds the index. <Code>Pause</Code>, beside the progress, stops indexing
            for a while to free the server (a self-hosted model is unloaded from memory too); pages
            already indexed are still found by meaning, and <Code>Resume</Code> carries on from where it
            stopped. Leave the model on <Code>Off</Code> to keep plain
            keyword search. Results always respect the permissions of whoever searches. The words
            inside files attached to pages (Word, Excel, PDF, HTML...) are read and indexed too;
            the section shows <Code>Attached files: ... read, ... waiting</Code>, and{" "}
            <Code>Pause</Code> pauses reading them as well.
          </li>
          <li>
            <strong>Usage limits</strong> set how many AI calls one person may make an hour, so a busy
            user or a script cannot use up the provider&apos;s quota for everyone:{" "}
            <Code>AI requests per person</Code> (questions, chat, summaries, writing help; a web
            look-up has its own count of the same size) and{" "}
            <Code>Document translation calls per person</Code> (translating an imported document
            takes many small calls, so it has its own allowance). Leave a box empty for the
            server&apos;s default (60 and 1500 an hour unless <Code>WIKIHUB_AI_RATE_LIMIT</Code> /{" "}
            <Code>WIKIHUB_AI_TRANSLATE_RATE_LIMIT</Code> say otherwise). A change applies within half
            a minute; someone over the limit is told to wait a moment.
          </li>
          <li>
            <strong>Unanswered questions</strong> lists what people asked that the wiki did not answer,
            or whose answer they marked <Code>Not helpful</Code>, most asked first, with who asked - see{" "}
            <em>Unanswered questions</em>.
          </li>
          <li>
            <strong>Related pages (knowledge graph)</strong> help the assistant answer questions that
            need more than one page. WikiHub works out which pages belong together: pages that link to
            each other, pages that name another page by its exact title (nobody has to insert a link),
            pages with similar content (from the semantic search index, without calling any model), and
            their place in the page tree. This runs in the background every minute and never changes a
            page. In <strong>Semantic search</strong> › the tuning settings,{" "}
            <Code>Related pages added to answers</Code> lets the assistant also read up to that many pages
            tied to the ones search found (2 by default; <Code>0</Code> turns it off). They only use what
            room is left, so they never push out what search found, and only pages the person asking may
            read are used. <Code>Similar-page threshold</Code> sets how alike two pages must be to count
            as similar. Copies of one page (such as <Code>Page title (1)</Code>) count once, both among
            related pages and among the pages search hands the assistant, so a page copied many times
            never crowds out the others.
          </li>
          <li>
            <strong>Self-hosted Ollama</strong> runs the embedding model on this server when your provider
            has none. Open <strong>Semantic search</strong>, choose <Code>Self-hosted (Ollama)</Code>, pick a
            model (<Code>bge-m3</Code> is multilingual and a good fit for Vietnamese) and click{" "}
            <Code>Enable and download</Code>. A card shows each step - download Ollama (about 4 GB), start
            it, wait until it answers, download the model - with a progress bar; you can leave the page and
            it continues. Nothing is installed or running until you enable it, and{" "}
            <Code>Disable</Code> stops and removes it so it frees all its memory (about 1-2 GB while
            indexing, 0.8 GB idle; capped at <Code>WIKIHUB_OLLAMA_MEMORY_LIMIT</Code>, 3 GB by default).
            The model list is one dropdown: each model is tagged <Code>downloaded</Code> or <Code>not
            downloaded</Code>, and the <Code>i</Code> beside it says what the model is good at and when to
            pick it - choosing one that is not downloaded turns Save into <Code>Download &amp; use</Code>.{" "}
            <Code>Cancel</Code> stops a download and the card says it was cancelled until you dismiss
            the note. Downloaded models stay on disk until you choose <Code>Delete downloaded models</Code>. This
            needs WikiHub&apos;s small <Code>ollama-controller</Code> service, which is the only part with access
            to Docker: it can start and stop this one container and nothing else.
          </li>
          <li>
            In the table, the key is always masked (for example <Code>sk-adc2****297a</Code>). It
            is stored encrypted, never shown again and not included in backups. <Code>Edit</Code>{" "}
            changes a connection - leave the key blank to keep it. The <Code>Status</Code> column
            shows <Code>Working</Code> or <Code>Failing</Code> from the last check; WikiHub checks
            a connection when it is saved or its address or key changes, then re-checks all of
            them every five minutes (<Code>Not checked</Code> only until the first check). Click a column header to sort
            (click again to reverse, a third time to go back to the saved order), type in the
            boxes under the headers to filter by name, endpoint or model, and use the status
            list to show only active, working, failing or not-checked connections. The table
            shows ten connections per page.
          </li>
          <li>
            <strong>If semantic indexing misbehaves</strong>, read the worker log:{" "}
            <Code>docker compose logs worker | grep search_index</Code>. Each minute that
            indexed something ends with a <Code>search_index_pass</Code> line - pages and
            chunks done, <Code>embed_seconds</Code> (time waiting on the AI service),{" "}
            <Code>backlog_remaining</Code> and <Code>stopped</Code> (why it ended). A problem is
            a warning: <Code>search_index_paused</Code> with the service&apos;s HTTP{" "}
            <Code>status</Code> and reply, <Code>ai_embedding_failed</Code> for each failed
            request, <Code>ai_embedding_slow</Code> past 10 seconds, and{" "}
            <Code>search_slow</Code> (in the backend log) for a search over a second. Page text,
            keys and what people searched for are never logged. Set{" "}
            <Code>WIKIHUB_LOG_LEVEL=DEBUG</Code> to also see every page and request.
          </li>
          <li>
            The power button makes a connection <strong>Active</strong>; doing so switches the
            previous one off. Switch the active one off and the AI actions are off for everyone.{" "}
            <Code>Check now</Code> tests a saved connection and records whether it is{" "}
            <strong>Working</strong> or <strong>Failing</strong>; <Code>Remove</Code> deletes it
            after you confirm.
          </li>
        </ul>
        <p className="mt-3">
          <strong>Labels and related pages</strong>: open a page&apos;s <strong>Page labels</strong>{" "}
          (the tag button under its title) and click <Code>Suggest labels and related pages</Code>.
          The AI reads the page and proposes a few labels - preferring ones you already use on
          other pages, which are marked - and lists existing pages that cover the same ground.
          Click a label to add it; click a related page to open it in a new tab. After you save an
          edit, a small notice offers the same. Labels stay private to your account, the AI only
          sees pages you can already read, and the answer is remembered until the page changes, so
          opening it again is free.
        </p>
        <p className="mt-3">
          <strong>Skills</strong>: open <strong>Skill management</strong> for one card per AI
          skill - <strong>Page summary (TL;DR)</strong>, <strong>Create page with AI</strong>,{" "}
          <strong>Explain a selection</strong>, <strong>Translate a selection</strong>,{" "}
          <strong>Writing assistant</strong> and <strong>Labels and related pages</strong>. A card
          shows only the name and a short description plus whether the skill uses the{" "}
          <strong>Default</strong> wording or a <strong>Custom</strong> one; click it to read the
          instructions in full, then <Code>Edit</Code> to change them, starting from the current
          wording rather than from scratch. Use <Code>Save skill</Code> to apply a change or{" "}
          <Code>Use default</Code> to go back to the built-in wording. This is where to put a tone
          of voice, a glossary of terms or label naming conventions. WikiHub always adds the fixed
          parts itself - the answer format, the target language, the safety rules and, for pages,
          the format the editor understands - so editing a skill cannot break a feature. The
          built-in summary wording is written for someone who has never seen the page (its style
          is adapted from the open-source tldr-skill, Apache-2.0). A new instruction applies to the
          next answer; answers saved under the old one are not reused.
        </p>
        <Screenshot
          src="/help/ai-admin-skills.png"
          alt="Skill management with six cards: Page summary, Create page with AI, Explain a selection, Translate a selection, Writing assistant, and Labels and related pages"
          caption="Skill management: one card per AI feature. Click a card to read or edit its instructions."
        />
        <Callout variant="tip" title="Light on this server">
          The model runs on the service you connect, so WikiHub only sends a request when
          someone clicks.
        </Callout>
      </>
    ),
  },
  {
    id: "admin-mail",
    title: "Administrator Mail & Requests",
    category: "Administration",
    description:
      "Let people who can't sign in ask an administrator for an account or a password reset, and read those requests in the app.",
    keywords: [
      "mail",
      "email",
      "smtp",
      "inbox",
      "notification",
      "bell",
      "request",
      "password",
      "expired",
      "account",
      "contact",
    ],
    body: (
      <>
        <p>
          Someone who has no account yet, or has forgotten their password, cannot sign in to
          ask for help. The <strong>Contact an administrator</strong> link on the sign-in page
          gives them a short form (fields marked with a red * are required: name and email; the
          message is optional). WikiHub saves the request, tells{" "}
          <strong>every System Administrator</strong> in the bell, shows it on everyone&apos;s{" "}
          <strong>Requests</strong> page, and e-mails it to your administrator mailboxes.
        </p>
        <Callout variant="tip" title="Shared by all administrators">
          Every System Administrator sees every request and any of them can handle it -
          whoever gets there first. A mailbox is not needed to see or act on requests: it only
          decides where the email goes. Once someone resolves a request it is resolved for
          everyone, and the others&apos; bell notifications about it clear. With no mailbox set
          up, requests still arrive in the app, marked <em>In app only</em>; the sign-in
          details from <em>Create account</em> / <em>Reset password</em> are then handed back
          on screen to pass on yourself.
        </Callout>

        <p className="mt-3">
          <strong>Set up a mailbox</strong> (System Administrators): open{" "}
          <strong>Administration → Mailboxes</strong> and choose <strong>Add mailbox</strong>.
        </p>
        <ul className="list-disc pl-5 space-y-2 text-sm">
          <li>
            <strong>Administrator account</strong>: the account this mailbox belongs to - the
            request emails go to its address and it signs the mail that account sends. Only
            System Administrators can be linked, and each account has one mailbox. If that
            account is disabled, its mailbox stops receiving requests automatically. (Every
            System Administrator sees the requests in the app either way.)
          </li>
          <li>
            <strong>Mailbox address</strong>, <strong>Sender name</strong> and{" "}
            <strong>Provider</strong>: the sender name is optional and is the name shown as the
            sender of the request emails in your mail client (leave it blank to show the
            address). Pick Gmail or Outlook to fill in the server, or choose <em>Other</em> and
            enter the{" "}
            <strong>SMTP server</strong>, <strong>Port</strong> and <strong>Security</strong>{" "}
            (STARTTLS is usually port 587, SSL/TLS port 465) yourself. Each mailbox has its own
            settings.
          </li>
          <li>
            <strong>Username</strong> and <strong>Password</strong>: leave the username blank to
            use the address. The password is stored encrypted and is never shown again. When you
            press <strong>Save</strong>, WikiHub first signs in to the mail server with these
            settings, and only saves if that works. If it does not, nothing is saved and the
            dialog explains what went wrong in plain words (with the server&apos;s own reply under{" "}
            <em>Technical details</em>), so you can correct the details and try again. Gmail
            needs an app password rather than your normal Google password.
          </li>
        </ul>
        <p className="mt-2">
          Each mailbox e-mails a request to itself, so with three mailboxes an incoming request
          produces three e-mails. The requester is only told about a delivery problem when{" "}
          <em>none</em> of them could be reached.
        </p>
        <p className="mt-2 text-sm">
          Only a mailbox&apos;s own account, or the built-in super administrator, can edit its
          settings, test it, change its password or remove it - another System Administrator
          seeing it in this list has those buttons greyed out, so a mistake (or a deliberate one)
          on someone else&apos;s mailbox is not possible.
        </p>

        <p className="mt-3">
          <strong>Status</strong> on the Mailboxes page:
        </p>
        <ul className="list-disc pl-5 space-y-2 text-sm">
          <li>
            <strong>Working</strong>: the last sign-in or send succeeded.
          </li>
          <li>
            <strong>Needs new password</strong>: the mail server rejected the password, usually
            because it expired.
          </li>
          <li>
            <strong>Can&apos;t connect</strong> / <strong>Server error</strong>: the server was
            unreachable or refused the message. Not a password problem.
          </li>
          <li>
            <strong>Switched off</strong> / <strong>Account disabled</strong>: not receiving
            requests. Use the power button to switch a mailbox on or off.
          </li>
        </ul>

        <p className="mt-3">
          <strong>When a mailbox password expires.</strong> Many mail providers require a new
          password every few months. WikiHub signs in to every active mailbox once an hour. When
          the server rejects a password, the mailbox&apos;s owner sees a red banner across the
          top of every page with an <strong>Update password</strong> button (also available as
          the key icon on the Mailboxes page). The new password is tested with the mail server
          before it is saved. Other administrators do not see the banner - it is the owner&apos;s
          to fix.
        </p>

        <p className="mt-3">
          <strong>The mailbox pool.</strong> Every working mailbox on this page - marked{" "}
          <strong>In pool</strong> next to its status - also stands in for administrators who have
          none of their own. The automatic e-mails this page describes, and the ones in{" "}
          <em>Users</em> and a space&apos;s <strong>Access</strong> tab, still go out even when the
          administrator making the change has never set up a mailbox (or theirs is not connected
          right now): WikiHub relays the message through one mailbox from the pool instead, chosen
          automatically. The message is still signed with the acting administrator&apos;s own
          name, and a reply reaches them, not whoever&apos;s mailbox happened to relay it. Nothing
          goes out at all only when the pool is empty, too - no mailbox in the workspace is
          currently connected.
        </p>

        <p className="mt-3">
          <strong>Requests page and notification bell.</strong> An account linked to an active
          mailbox gets a <strong>Requests</strong> entry under Home and Spaces in the sidebar, with a
          count of unread requests. Each new request also arrives in the <strong>bell</strong> in the top
          bar, like any other notification (see <em>Notifications</em>).
        </p>
        <ul className="list-disc pl-5 space-y-2 text-sm">
          <li>
            Filter by <strong>All</strong>, <strong>Unread</strong>, <strong>Open</strong> or{" "}
            <strong>Resolved</strong>; each tab shows how many requests it holds. The{" "}
            <strong>Request type</strong> list narrows everything to account requests, password
            resets or other requests, and the tab numbers follow it. Use <strong>Rows</strong> and
            the arrows under the table to page through. Opening a request with{" "}
            <strong>View details</strong> marks
            it read; <strong>Mark as unread</strong> undoes that, and{" "}
            <strong>Mark all as read</strong> clears the lot. Read state is your own.
          </li>
          <li>
            <strong>Mark resolved</strong> closes a request for everyone who received it, so two
            administrators do not answer the same person. <strong>Reopen</strong> undoes it.
          </li>
          <li>
            Each request shows whether the e-mail to <em>your</em> mailbox was sent. A request is
            always saved on the Requests page, even when the e-mail could not be delivered.
          </li>
        </ul>

        <p className="mt-3">
          <strong>Handle a request.</strong> For an account or password-reset request, the
          details window has a <strong>Handle this request</strong> box with two ways to do it:
        </p>
        <ul className="list-disc pl-5 space-y-2 text-sm">
          <li>
            <strong>Automatically.</strong> <em>Create account automatically</em> creates the
            account from the request (a Member, with a username taken from the e-mail address, and
            a generated password) and e-mails the username and password to the requester from your
            mailbox. <em>Reset password automatically</em> sets a generated password on the
            account the request names and e-mails it. You are asked to confirm first, and the
            request is marked resolved afterwards. Either way, the result sits behind a{" "}
            <strong>Show details</strong> toggle with a <strong>Copy</strong> button for the
            username and address - and, if the e-mail could not be sent, the password too, shown
            only that once and never stored - so you can pass any of them on another way.
          </li>
          <li>
            <strong>Manually.</strong> <em>Create account manually</em> opens the usual Create user
            form with the requester&apos;s details already filled in; <em>Set password manually</em>{" "}
            lets you choose (or generate) the new password yourself. WikiHub does not e-mail
            anything in this case, and the request is marked resolved once you save.
          </li>
        </ul>
        <p className="mt-2 text-sm">
          The automatic reset is only offered when the e-mail in the request is the one already on
          the account, so a password is never sent to an address someone merely typed. If the
          address differs, the account is disabled, or it is an administrator you cannot manage,
          the box says why and only the manual route is left. Nothing is offered for a request
          that is already resolved, so it cannot be done twice. Both actions need the{" "}
          <strong>Manage users</strong> permission and appear in the Users audit trail.
        </p>

        <Callout variant="note" title="THE REQUESTER'S ADDRESS ISN'T VERIFIED">
          Anyone can type any e-mail address into the form. Treat it as a way to reply, not as
          proof of who they are - confirm identity before creating an account or resetting a
          password for someone. Emailed passwords are temporary: ask people to change them after
          signing in.
        </Callout>

        <p className="mt-3 text-sm">
          <strong>What the e-mails look like.</strong> The notification your mailbox sends
          itself, and the messages that give someone their new account or password, are styled
          in the workspace&apos;s colours and name, with a plain-text version for clients that
          cannot show it, and end with a signature (for account and password e-mails, your
          own name and address). Set <Code>WIKIHUB_PUBLIC_URL</Code> (for example{" "}
          <Code>https://wiki.example.com</Code>) so they can include an{" "}
          <em>Open Requests</em> or <em>Sign in</em> button; left blank, those buttons are
          simply left out.
        </p>

        <Callout variant="tip" title="KEEP THE ENCRYPTION KEY STABLE">
          Mailbox passwords are encrypted with <Code>WIKIHUB_MAIL_ENCRYPTION_KEY</Code>, or,
          when that is blank, with a key derived from <Code>WIKIHUB_SECRET_KEY</Code>. If that
          value changes, the stored passwords cannot be read: the mailboxes then show{" "}
          <strong>Needs new password</strong> and each owner enters theirs again. The backend
          and the worker must use the same value.
        </Callout>
      </>
    ),
  },
  {
    id: "seasonal-effects",
    title: "Seasonal effects & holiday calendar",
    category: "Administration",
    description:
      "Decorate the top bar, sidebars and background for Vietnamese and international holidays - automatically or by hand.",
    keywords: [
      "seasonal",
      "holiday",
      "theme",
      "tet",
      "lunar new year",
      "christmas",
      "halloween",
      "valentine",
      "easter",
      "thanksgiving",
      "mid-autumn",
      "effects",
      "decoration",
      "calendar",
    ],
    body: (
      <>
        <p>
          <strong>Administration → Settings → Seasonal Effects</strong> adds hand-drawn
          decoration to the top bar and the page margins, and to the sign-in page. The top
          bar carries a faint line-art watermark of the holiday, and the holiday greeting next
          to the logo is dressed like a holiday doodle: a small motif on each side (peach and
          apricot blossoms for Tết, a gold star for National Day, a pumpkin and a bat for
          Halloween...). While you switch to another page, a soft glow in the holiday colours sweeps across
          the top bar, led by a bright line, a trail of sparkles and the same motif. The sidebars stay
          plain; only the page you are on is highlighted in the holiday colour. It never covers
          text or buttons and switches itself off for people who ask their device to reduce
          motion.
        </p>
        <ul className="list-disc pl-5 space-y-2 text-sm">
          <li>
            <strong>Mode</strong>: <em>Off</em>, <em>Auto</em> (turns on by date, see below)
            or <em>Manual</em> (keeps one effect pack on). In Manual, click a pack to turn it
            on. There is no Save button on this tab: every change here, including switches in
            the holiday calendar and the reminders, is saved the moment you make it.
          </li>
          <li>
            Click <strong>Preview</strong> on a pack&apos;s card (or in the{" "}
            <strong>Showing now</strong> box) to open a window with a scaled copy of the Home
            page and every effect of the pack, without saving anything; switch its tab to{" "}
            <strong>Sign-in page</strong> to see how the sign-in screen will look. Light and
            Dark themes are both supported.
          </li>
          <li>
            <strong>Holiday calendar</strong>: more than 35 built-in Vietnamese and major
            international holidays, solar and lunar (including Tết, Giỗ Tổ, Trung Thu, Vu
            Lan) plus Easter, Mother&apos;s Day, Father&apos;s Day and Thanksgiving, which are
            worked out each year. Each has an effect window, a reminder, and can be turned
            off. You can add your own events too.
          </li>
          <li>
            <strong>Overlaps</strong>: when two windows overlap, the one higher in the list
            wins.
          </li>
          <li>
            <strong>Reminders</strong>: administrators get a notification (and optionally an
            e-mail) a few days before a holiday starts. During that window the Home holiday
            calendar shows the holiday with an <strong>Activate now</strong> button, so you can
            switch the effect on early.
          </li>
        </ul>
        <Callout variant="note" title="WHAT PEOPLE SEE">
          A change shows up without refreshing: open pages pick it up when the person moves to
          another page or comes back to the tab, and your other tabs update straight away.
          Everyone sees the active effect, including on the sign-in page before they sign
          in: falling particles, a band on top of the sign-in card, a scene at the foot of the
          brand panel and the holiday greeting. The Home page lists the upcoming holidays, with a
          short history of each one.
        </Callout>
      </>
    ),
  },

  {
    id: "safe-operation",
    title: "Safe Operation & System Troubleshooting",
    category: "Administration",
    description:
      "Prevent data loss, troubleshoot upload errors, and monitor background workers.",
    keywords: ["security", "troubleshooting", "failed", "upload", "access", "redis", "minio"],
    body: (
      <>
        <p>
          Best practices for maintaining workspace stability and resolving technical issues:
        </p>

        <ul className="list-disc pl-5 space-y-2 text-sm mt-2">
          <li>
            <strong>Access &amp; Permission Issues</strong>: If a user cannot see a page
            or space, check <em>Space access</em>, <em>Page access</em> restrictions,
            and group membership - or just open <strong>Effective permissions</strong>{" "}
            in the space&apos;s Access panel for that user and see the resolved answer
            directly instead of cross-referencing all three by hand.
          </li>
          <li>
            <strong>Upload Failures</strong>: Verify file size limits and allowed extensions under
            <strong>Settings</strong>. Ensure MinIO/S3 object storage is healthy and responsive.
          </li>
          <li>
            <strong>Import Worker Failures</strong>: Check background worker task logs, Redis queue
            connectivity, and available disk space. Scanned archives can be resumed from the Backup panel.
          </li>
          <li>
            <strong>API Documentation</strong>: Administrators can access interactive OpenAPI / Swagger
            documentation at <Code>/docs</Code> and ReDoc at <Code>/redoc</Code>.
          </li>
        </ul>

        <Callout variant="note" title="SET EXPECTATIONS: WHAT WIKIHUB DOESN'T DO YET">
          Three things people often go looking for don&apos;t exist in this build, so
          it&apos;s worth knowing before you go hunting: there is no automatic invite
          e-mail (accounts are created directly - see <em>Managing Users &amp; Groups</em>;
          someone who can&apos;t sign in can send a request from the sign-in page instead,
          and an administrator can answer it from Requests by creating the account and
          e-mailing the sign-in details, see <em>Administrator Mail &amp; Requests</em>), no page-watch or @-mention alerts
          (the bell tells you about changes to your own access and account - for page
          activity the closest things are the Home activity feed and Recently
          visited/worked on), and no in-app audit-log viewer (admin actions and impersonation are logged
          server-side, but there is nowhere in the UI to browse that log yet).
        </Callout>
      </>
    ),
  },
];
