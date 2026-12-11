import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  ChatCanvasBackdrop,
  ChatThemeHeaderDecor,
  ChatThemeSwatchArtwork,
} from "@/components/messages/chat-canvas-backdrop";
import {
  CHAT_EMOJI_CATALOG,
  ChatEmojiPicker,
} from "@/components/messages/chat-emoji-picker";
import { getChatHeaderTheme } from "@/components/messages/chat-header-theme";
import { ConversationAvatar } from "@/components/messages/conversation-avatar";
import { FloatingChatDock } from "@/components/messages/floating-chat-dock";
import { FloatingChatWindow } from "@/components/messages/floating-chat-window";
import { MessageTimeline } from "@/components/messages/message-timeline";
import type { StreamEventListener } from "@/components/messages/messages-provider";
import { MessagesWorkspace } from "@/components/messages/messages-workspace";
import { WikiPageCard } from "@/components/messages/wiki-page-card";
import { LocaleProvider } from "@/lib/i18n/context";
import { MAX_CHAT_ATTACHMENT_BYTES } from "@/lib/messages/api";
import { getChatTheme, CHAT_THEMES } from "@/lib/messages/chat-themes";
import type {
  ChatConversation,
  ChatMessage,
  ChatSharedPage,
  ChatUser,
  Me,
  WikiPage,
} from "@/types/api";

const m = vi.hoisted(() => ({
  pathname: "/spaces/ENG",
  currentUser: null as Me | null,
  conversations: [] as ChatConversation[],
  openWindowIds: [] as string[],
  minimizedIds: [] as string[],
  listeners: new Set<StreamEventListener>(),
  routerPush: vi.fn(),
  routerReplace: vi.fn(),
  upsertConversation: vi.fn(),
  removeConversation: vi.fn(),
  markConversationRead: vi.fn().mockResolvedValue(undefined),
  toggleMute: vi.fn().mockResolvedValue(undefined),
  sendTyping: vi.fn(),
  openConversation: vi.fn(),
  minimizeWindow: vi.fn(),
  closeWindow: vi.fn(),
  toastError: vi.fn(),
  listMessages: vi.fn(),
  listConversationMedia: vi.fn(),
  listPinnedMessages: vi.fn(),
  searchMessages: vi.fn(),
  sendMessage: vi.fn(),
  editMessage: vi.fn(),
  unsendMessage: vi.fn(),
  toggleReaction: vi.fn(),
  apiGet: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => m.pathname,
  useRouter: () => ({ push: m.routerPush, replace: m.routerReplace }),
}));

vi.mock("sonner", () => ({
  toast: {
    error: m.toastError,
    success: vi.fn(),
    info: vi.fn(),
    warning: vi.fn(),
  },
}));

vi.mock("@/lib/api-client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api-client")>();
  return {
    ...actual,
    api: {
      ...actual.api,
      get: m.apiGet,
    },
  };
});

vi.mock("@/components/pages/rich-text-editor", () => ({
  RichTextContent: ({ content }: { content: string }) => (
    <div
      data-testid="rich-text-preview"
      dangerouslySetInnerHTML={{ __html: content }}
    />
  ),
}));

vi.mock("@/lib/messages/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/messages/api")>()),
  listMessages: m.listMessages,
  listConversationMedia: m.listConversationMedia,
  listPinnedMessages: m.listPinnedMessages,
  searchMessages: m.searchMessages,
  sendMessage: m.sendMessage,
  editMessage: m.editMessage,
  unsendMessage: m.unsendMessage,
  toggleReaction: m.toggleReaction,
}));

vi.mock("@/components/messages/messages-provider", async (importOriginal) => ({
  ...(await importOriginal<
    typeof import("@/components/messages/messages-provider")
  >()),
  useMessages: () => ({
    chatEnabled: true,
    isImpersonating: false,
    currentUser: m.currentUser,
    summary: { unread_messages: 0, unread_conversations: 0 },
    conversations: m.conversations,
    conversationsLoaded: true,
    presence: {},
    typingByConversation: {},
    openWindowIds: m.openWindowIds,
    minimizedIds: m.minimizedIds,
    activeWorkspaceConversationId: m.conversations[0]?.id ?? null,
    setActiveWorkspaceConversationId: vi.fn(),
    soundEnabled: true,
    setSoundEnabled: vi.fn(),
    desktopNotifyEnabled: false,
    desktopNotifyPermission: "default" as const,
    toggleDesktopNotify: vi.fn(),
    requestDesktopNotify: vi.fn(),
    openDirectChat: vi.fn(),
    openConversation: m.openConversation,
    minimizeWindow: m.minimizeWindow,
    closeWindow: m.closeWindow,
    markConversationRead: m.markConversationRead,
    toggleMute: m.toggleMute,
    sendTyping: m.sendTyping,
    refreshConversations: vi.fn().mockResolvedValue(undefined),
    refreshSummary: vi.fn().mockResolvedValue(undefined),
    upsertConversation: m.upsertConversation,
    removeConversation: m.removeConversation,
    subscribeEvents: (fn: StreamEventListener) => {
      m.listeners.add(fn);
      return () => {
        m.listeners.delete(fn);
      };
    },
  }),
}));

const ALICE: ChatUser = {
  id: "u-alice",
  username: "alice",
  full_name: "Alice Nguyen",
  avatar_url: null,
  is_online: true,
  last_active_at: null,
};

const BOB: ChatUser = {
  id: "u-bob",
  username: "bob",
  full_name: "Bob Tran",
  avatar_url: null,
  is_online: false,
  last_active_at: new Date().toISOString(),
};

const ME_USER: Me = {
  id: ALICE.id,
  username: ALICE.username,
  email: "alice@example.com",
  full_name: ALICE.full_name,
  avatar_url: null,
  bio: "",
  pronouns: "",
  profile_url: "",
  social_links: [],
  company: "",
  is_active: true,
  is_superuser: true,
  is_effective_admin: true,
  is_protected: false,
  receive_admin_emails: false,
  last_login_at: null,
  privacy_accepted_at: null,
  created_at: "2026-01-01T00:00:00Z",
  groups: [],
  group_memberships: [],
  global_permissions: [],
  global_permission_overrides: [],
  global_permissions_from_groups: [],
  impersonator: null,
};

function makeConversation(
  overrides: Partial<ChatConversation> = {},
): ChatConversation {
  return {
    id: "conv-1",
    kind: "direct",
    title: null,
    theme_key: "berry",
    pinned_count: 0,
    avatar_url: null,
    avatar_updated_at: null,
    participants: [
      {
        user: ALICE,
        role: "member",
        joined_at: "2026-01-01T00:00:00Z",
        nickname: null,
        last_read_message_id: null,
        last_read_at: null,
      },
      {
        user: BOB,
        role: "member",
        joined_at: "2026-01-01T00:00:00Z",
        nickname: null,
        last_read_message_id: null,
        last_read_at: null,
      },
    ],
    last_message: null,
    last_message_at: null,
    unread_count: 0,
    muted_until: null,
    is_muted: false,
    created_at: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

function makeMessage(overrides: Partial<ChatMessage> = {}): ChatMessage {
  return {
    id: "msg-1",
    conversation_id: "conv-1",
    sender_id: BOB.id,
    sender: BOB,
    kind: "text",
    body: "Hello team",
    system_event: null,
    reply_to_id: null,
    reply_to: null,
    shared_page: null,
    link_preview: null,
    poll: null,
    attachments: [],
    reactions: [],
    mentions: [],
    is_pinned: false,
    is_forwarded: false,
    edited_at: null,
    deleted_at: null,
    created_at: new Date().toISOString(),
    ...overrides,
  };
}

describe("Chatbox UI polish & interactive features", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    window.HTMLElement.prototype.scrollIntoView = vi.fn();
    window.URL.createObjectURL = vi.fn(() => "blob:mock-preview");
    window.URL.revokeObjectURL = vi.fn();
    Object.defineProperty(window, "innerWidth", {
      configurable: true,
      writable: true,
      value: 1440,
    });
    m.currentUser = ME_USER;
    m.conversations = [];
    m.openWindowIds = [];
    m.minimizedIds = [];
    m.listMessages.mockResolvedValue({
      items: [],
      has_more_before: false,
      has_more_after: false,
    });
    m.listConversationMedia.mockResolvedValue([]);
    m.listPinnedMessages.mockResolvedValue([]);
    m.toggleReaction.mockResolvedValue(undefined);
  });

  it("renders full ChatEmojiPicker catalog, filters by search, switches tabs, and persists recents", () => {
    expect(CHAT_EMOJI_CATALOG.length).toBeGreaterThan(1000);
    const onSelect = vi.fn();

    render(
      <LocaleProvider initialLocale="en">
        <ChatEmojiPicker onSelect={onSelect} />
      </LocaleProvider>,
    );

    const search = screen.getByRole("textbox", { name: "Search emoji..." });
    fireEvent.change(search, { target: { value: "rocket" } });

    const rocketBtn = screen.getByRole("button", { name: /rocket/i });
    expect(rocketBtn).toHaveTextContent("🚀");

    fireEvent.click(screen.getByRole("tab", { name: "Activities" }));
    expect(screen.getAllByText("Activities").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByRole("tab", { name: "Activities" })).toHaveAttribute(
      "aria-selected",
      "true",
    );

    fireEvent.change(search, { target: { value: "rocket" } });
    fireEvent.click(screen.getByRole("button", { name: /rocket/i }));
    expect(onSelect).toHaveBeenCalledWith("🚀");

    const recents = JSON.parse(
      window.localStorage.getItem("wikihub:chat-recent-emojis") ?? "[]",
    ) as string[];
    expect(recents[0]).toBe("🚀");
  });

  it("supports dark mode headers, swatches, and SVG backdrops across all 26 themes including Pride", () => {
    expect(CHAT_THEMES).toHaveLength(26);
    for (const theme of CHAT_THEMES) {
      expect(theme.headerBgClass).toMatch(/dark:bg-/);
      expect(theme.quickEmoji).toBeTruthy();
      expect(theme.category).toBeTruthy();
      const vars = theme.cssVars as Record<string, string>;
      expect(vars["--wh-chat-bubble-bg-dark"]).toBeTruthy();
      expect(theme.headerBgClass).not.toMatch(/gradient/i);

      const { unmount } = render(
        <div style={theme.cssVars}>
          <ChatCanvasBackdrop themeKey={theme.key} />
          <ChatThemeHeaderDecor
            themeKey={theme.key}
            isLightHeader={theme.headerTextLight}
          />
          <ChatThemeSwatchArtwork pattern={theme.pattern} />
        </div>,
      );
      expect(
        document.querySelector(`[data-chat-backdrop="${theme.pattern}"]`),
      ).not.toBeNull();
      unmount();
    }

    const pride = CHAT_THEMES.find((t) => t.key === "pride");
    expect(pride?.category).toBe("pride_festive");
    expect(pride?.quickEmoji).toBe("🏳️‍🌈");
    expect(pride?.swatchBackground).toContain("linear-gradient");
    expect(getChatTheme(null)).toBeNull();
    expect(getChatTheme("nonexistent-theme")).toBeNull();

    for (const motif of [
      "petals",
      "hearts",
      "waves",
      "snow",
      "stars",
      "leaves",
      "embers",
      "lanterns",
      "rays",
      "matrix",
      "grid",
      null,
    ] as const) {
      const { unmount } = render(<ChatCanvasBackdrop welcomeMotif={motif} />);
      unmount();
    }

    const kawaii = getChatHeaderTheme("kawaii");
    expect(kawaii?.headerBgClass).toContain("dark:bg-pink-950");
  });

  it("omits outer ghost ring on un-avatared stacked group avatars", () => {
    const carol: ChatUser = {
      id: "u-carol",
      username: "carol",
      full_name: "Carol Le",
      avatar_url: null,
      is_online: true,
      last_active_at: null,
    };
    const groupConv = makeConversation({
      id: "conv-group",
      kind: "group",
      title: "SysDevOps",
      avatar_url: null,
      participants: [
        ...makeConversation().participants,
        {
          user: carol,
          role: "member",
          joined_at: "2026-01-01T00:00:00Z",
          nickname: null,
          last_read_message_id: null,
          last_read_at: null,
        },
      ],
    });

    const { container } = render(
      <ConversationAvatar conversation={groupConv} currentUserId={ALICE.id} />,
    );
    const outer = container.firstElementChild as HTMLElement;
    expect(outer.className).not.toContain("ring-2");
    expect(outer.querySelectorAll(".ring-1, .ring-2").length).toBeGreaterThanOrEqual(2);
  });

  it("expands MessageTimeline reaction '+' button to full picker and blends Today date pill", () => {
    const conv = makeConversation();
    const msg = makeMessage({ id: "m-react", body: "Ship it" });
    const onToggleReaction = vi.fn();

    render(
      <LocaleProvider initialLocale="en">
        <MessageTimeline
          conversation={conv}
          messages={[msg]}
          currentUserId={ALICE.id}
          onReply={vi.fn()}
          onEdit={vi.fn()}
          onUnsend={vi.fn()}
          onToggleReaction={onToggleReaction}
        />
      </LocaleProvider>,
    );

    const todayPill = screen.getByText("Today");
    expect(todayPill.className).toContain("bg-foreground/[0.055]");

    fireEvent.click(screen.getByRole("button", { name: "React" }));
    fireEvent.click(screen.getByRole("button", { name: "More reactions" }));

    const emojiSearch = screen.getByRole("textbox", { name: "Search emoji..." });
    fireEvent.change(emojiSearch, { target: { value: "rocket" } });
    fireEvent.click(screen.getByRole("button", { name: /rocket/i }));
    expect(onToggleReaction).toHaveBeenCalledWith("m-react", "🚀");
  });

  it("uses WikiHub radii, tight header pill, larger avatar/title, theme vars on portaled +, and whole-window file drop", async () => {
    const conv = makeConversation({ id: "conv-berry", theme_key: "berry" });

    const { container } = render(
      <LocaleProvider initialLocale="en">
        <FloatingChatWindow
          conversation={conv}
          currentUserId={ALICE.id}
          isActive
          onActivate={vi.fn()}
          onMinimize={vi.fn()}
          onClose={vi.fn()}
        />
      </LocaleProvider>,
    );

    await waitFor(() => {
      expect(m.listMessages).toHaveBeenCalled();
    });

    const section = container.querySelector(
      'section[data-chat-window-id="conv-berry"]',
    ) as HTMLElement;
    expect(section).toHaveAttribute("data-active", "true");
    expect(section.className).toContain("rounded-t-2xl");

    const headerBtn = screen.getByRole("button", {
      name: "Conversation settings",
    });
    expect(headerBtn.className).toContain("w-fit");
    const titleEl = within(headerBtn).getByText("Bob Tran");
    expect(titleEl.className).toContain("text-[13px]");
    expect(titleEl.className).toContain("font-semibold");
    expect(headerBtn.querySelector(".size-8")).toBeInTheDocument();

    // Open portaled "+" popover and verify active chat theme accent CSS var
    fireEvent.click(screen.getByRole("button", { name: "More actions" }));
    const dialog = await screen.findByRole("dialog");
    expect(dialog.style.getPropertyValue("--wh-chat-accent")).toBe("#9333ea");

    // Drag and drop valid + oversized files anywhere on FloatingChatWindow
    const okFile = new File(["hello"], "notes.txt", { type: "text/plain" });
    const hugeFile = new File(["x"], "huge.bin", {
      type: "application/octet-stream",
    });
    Object.defineProperty(hugeFile, "size", {
      value: MAX_CHAT_ATTACHMENT_BYTES + 1024,
    });

    fireEvent.drop(section, {
      dataTransfer: {
        files: [okFile, hugeFile],
        types: ["Files"],
      },
    });

    expect(await screen.findByText("notes.txt")).toBeInTheDocument();
    expect(m.toastError).toHaveBeenCalledWith(
      "Each file must be 5 MB or smaller",
    );
  });

  it("highlights the clicked floating chat window inside FloatingChatDock", async () => {
    const conv1 = makeConversation({ id: "c-1" });
    const conv2 = makeConversation({
      id: "c-2",
      kind: "group",
      title: "Ops Room",
    });
    m.conversations = [conv1, conv2];
    m.openWindowIds = ["c-1", "c-2"];

    const { container } = render(
      <LocaleProvider initialLocale="en">
        <FloatingChatDock />
      </LocaleProvider>,
    );

    const win1 = container.querySelector(
      'section[data-chat-window-id="c-1"]',
    ) as HTMLElement;
    const win2 = container.querySelector(
      'section[data-chat-window-id="c-2"]',
    ) as HTMLElement;

    await waitFor(() => {
      expect(win2).toHaveAttribute("data-active", "true");
    });
    expect(win1).toHaveAttribute("data-active", "false");

    fireEvent.pointerDown(win1);
    expect(win1).toHaveAttribute("data-active", "true");
    expect(win2).toHaveAttribute("data-active", "false");
  });

  it("opens WikiPageQuickViewDialog on plain left-click of WikiPageCard with Open original page link", async () => {
    const pageData: WikiPage = {
      id: "page-1",
      space_id: "space-eng",
      parent_id: null,
      title: "Deployment Runbook",
      slug: "runbook",
      content: "<p>Step 1: Verify health endpoint</p>",
      content_format: "html",
      created_at: "2026-01-01T00:00:00Z",
      updated_at: "2026-02-01T10:00:00Z",
      created_by_username: "alice",
      updated_by_username: "bob",
    };
    m.apiGet.mockResolvedValue(pageData);

    const sharedPage: ChatSharedPage = {
      id: "page-1",
      accessible: true,
      title: "Deployment Runbook",
      slug: "runbook",
      space_key: "ENG",
      space_name: "Engineering",
      excerpt: "Deploy steps",
    };

    render(
      <LocaleProvider initialLocale="en">
        <WikiPageCard page={sharedPage} />
      </LocaleProvider>,
    );

    const cardLink = screen.getByRole("link", { name: /Deployment Runbook/i });
    expect(cardLink).toHaveAttribute("href", "/spaces/ENG/pages/runbook");

    fireEvent.click(cardLink);

    await waitFor(() => {
      expect(m.apiGet).toHaveBeenCalledWith("/api/v1/spaces/ENG/pages/runbook");
    });

    const modal = await screen.findByRole("dialog");
    expect(
      within(modal).getByText(/Step 1: Verify health endpoint/),
    ).toBeInTheDocument();

    const openOriginal = within(modal).getByRole("link", {
      name: /Open original page/i,
    });
    expect(openOriginal).toHaveAttribute("href", "/spaces/ENG/pages/runbook");
  });

  it("keeps the Right Panel neutral without theme styling in MessagesWorkspace", async () => {
    const oceanConv = makeConversation({
      id: "c-ocean-panel",
      theme_key: "ocean",
    });
    m.conversations = [oceanConv];

    const { container } = render(
      <LocaleProvider initialLocale="en">
        <MessagesWorkspace initialConversationId="c-ocean-panel" />
      </LocaleProvider>,
    );

    const infoAside = container.querySelector(
      'aside[data-workspace-card="info"]',
    ) as HTMLElement;
    expect(infoAside).not.toHaveAttribute("data-chat-theme");
    expect(infoAside.style.getPropertyValue("--wh-chat-accent")).toBe("");
    expect(infoAside.querySelector(".wh-chat-canvas")).toBeNull();
    expect(infoAside.className).toContain("bg-surface");

    const sharedImagesTab = within(infoAside).getByRole("button", {
      name: "Shared media",
    });
    expect(sharedImagesTab.className).not.toContain("wh-chat-accent-tint");
    expect(sharedImagesTab.className).not.toContain("wh-chat-accent-text");

    const searchAction = within(infoAside).getByRole("button", {
      name: "Search",
    });
    expect(searchAction.querySelector(".wh-chat-accent-tint")).toBeNull();
  });
});
