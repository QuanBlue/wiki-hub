import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  ChatUserAvatar,
  ConversationAvatar,
} from "@/components/messages/conversation-avatar";
import { MessageImageLightbox } from "@/components/messages/message-image-lightbox";
import { MessagesProvider } from "@/components/messages/messages-provider";
import { MessengerTopBarButton } from "@/components/messages/messenger-top-bar-button";
import { WikiPageCard } from "@/components/messages/wiki-page-card";
import { WikiPagePicker } from "@/components/messages/wiki-page-picker";
import { LocaleProvider } from "@/lib/i18n/context";
import type {
  ChatAttachment,
  ChatConversation,
  ChatSummary,
  ChatUser,
  Me,
} from "@/types/api";

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({ push: vi.fn() }),
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    onClick,
    children,
    ...rest
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a
      href={href}
      onClick={(e) => {
        e.preventDefault();
        onClick?.(e);
      }}
      {...rest}
    >
      {children}
    </a>
  ),
}));

vi.mock("@/components/messages/new-chat-dialog", () => ({
  NewChatDialog: ({
    open,
    initialTab,
  }: {
    open: boolean;
    initialTab?: string;
  }) => (open ? <div data-testid="new-chat-dialog">{initialTab}</div> : null),
}));

class FakeEventSource {
  listeners = new Map<string, Set<(ev: MessageEvent<string>) => void>>();
  onerror: ((ev: Event) => void) | null = null;
  addEventListener(type: string, cb: (ev: MessageEvent<string>) => void) {
    let set = this.listeners.get(type);
    if (!set) {
      set = new Set();
      this.listeners.set(type, set);
    }
    set.add(cb);
  }
  close() {}
}

class FakeBroadcastChannel {
  onmessage: ((ev: MessageEvent) => void) | null = null;
  postMessage() {}
  close() {}
}

function jsonRes(data: unknown, status = 200): Response {
  return new Response(status === 204 ? null : JSON.stringify(data), {
    status,
    headers: status === 204 ? undefined : { "content-type": "application/json" },
  });
}

function makeUser(id: string, overrides: Partial<ChatUser> = {}): ChatUser {
  return {
    id,
    username: `user-${id}`,
    full_name: `User ${id}`,
    avatar_url: null,
    is_online: true,
    last_active_at: null,
    ...overrides,
  };
}

function makeConv(id: string, overrides: Partial<ChatConversation> = {}): ChatConversation {
  return {
    id,
    kind: "direct",
    title: null,
    avatar_url: null,
    avatar_updated_at: null,
    is_muted: false,
    muted_until: null,
    unread_count: 0,
    last_message_at: "2026-12-10T04:00:00Z",
    created_at: "2026-12-10T03:00:00Z",
    last_message: null,
    participants: [
      {
        user: makeUser("u-me", { username: "alice", full_name: "Alice Nguyen" }),
        role: "member",
        joined_at: "2026-12-10T03:00:00Z",
        last_read_message_id: null,
        last_read_at: null,
      },
      {
        user: makeUser("u-bob", { username: "bob", full_name: "Bob Tran" }),
        role: "member",
        joined_at: "2026-12-10T03:00:00Z",
        last_read_message_id: null,
        last_read_at: null,
      },
    ],
    ...overrides,
  };
}

const ME = {
  id: "u-me",
  username: "alice",
  full_name: "Alice Nguyen",
  email: "alice@example.com",
  is_superuser: false,
  is_active: true,
  avatar_url: null,
  global_permissions: [],
  impersonator: null,
} as unknown as Me;

describe("WikiPageCard and WikiPagePicker", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("renders WikiPageCard with/without excerpt, fallback space_key, isMine, and restricted notice", () => {
    const { rerender } = render(
      <LocaleProvider initialLocale="en">
        <WikiPageCard
          isMine
          page={{
            id: "p1",
            accessible: true,
            title: "Ops Runbook",
            slug: "ops-runbook",
            space_key: "OPS",
            space_name: null,
            excerpt: null,
          }}
        />
      </LocaleProvider>,
    );

    expect(screen.getByText("OPS")).toBeInTheDocument();
    expect(screen.getByText("Ops Runbook")).toBeInTheDocument();

    rerender(
      <LocaleProvider initialLocale="en">
        <WikiPageCard
          page={{
            id: "p2",
            accessible: true,
            title: "Design Doc",
            slug: "design-doc",
            space_key: "ENG",
            space_name: "Engineering",
            excerpt: "System overview",
          }}
        />
      </LocaleProvider>,
    );
    expect(screen.getByText("Engineering")).toBeInTheDocument();
    expect(screen.getByText("System overview")).toBeInTheDocument();

    rerender(
      <LocaleProvider initialLocale="en">
        <WikiPageCard
          page={{
            id: "p3",
            accessible: false,
            title: null,
            slug: null,
            space_key: null,
            space_name: null,
            excerpt: null,
          }}
        />
      </LocaleProvider>,
    );
    expect(
      screen.getByText("Restricted page — request access to view"),
    ).toBeInTheDocument();
  });

  it("renders WikiPagePicker loading state, error fallback, empty pages, and selection", async () => {
    let resolveFetch!: (res: Response) => void;
    let rejectFetch!: (err: Error) => void;
    let mode: "resolve" | "reject" | "empty-undef" = "reject";

    const fetchMock = vi.fn(
      () =>
        new Promise<Response>((resolve, reject) => {
          if (mode === "reject") rejectFetch = reject;
          else resolveFetch = resolve;
        }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const onOpenChange = vi.fn();
    const onSelect = vi.fn();
    const user = userEvent.setup();

    const { unmount } = render(
      <LocaleProvider initialLocale="en">
        <WikiPagePicker
          open
          onOpenChange={onOpenChange}
          onSelect={onSelect}
          trigger={<button type="button">Pick</button>}
        />
      </LocaleProvider>,
    );

    // Wait for debounce timer to start loading state
    expect(await screen.findByText("Loading...")).toBeInTheDocument();
    await act(async () => {
      rejectFetch(new Error("search failed"));
    });
    expect(
      await screen.findByText("No accessible Wiki pages found"),
    ).toBeInTheDocument();

    // Search with undefined pages field
    mode = "empty-undef";
    await user.type(
      screen.getByPlaceholderText("Search Wiki pages to share..."),
      "a",
    );
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    await act(async () => {
      resolveFetch(jsonRes({}));
    });
    expect(
      await screen.findByText("No accessible Wiki pages found"),
    ).toBeInTheDocument();

    // Search with valid result and select it
    mode = "resolve";
    await user.type(
      screen.getByPlaceholderText("Search Wiki pages to share..."),
      "b",
    );
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3));
    await act(async () => {
      resolveFetch(
        jsonRes({
          pages: [
            {
              id: "p9",
              title: "Architecture",
              slug: "arch",
              space_key: "ENG",
              space_name: "Engineering",
              excerpt: "",
              highlights: {},
            },
          ],
        }),
      );
    });
    await user.click(await screen.findByText("Architecture"));
    expect(onSelect).toHaveBeenCalledWith(
      expect.objectContaining({ id: "p9", title: "Architecture" }),
    );
    expect(onOpenChange).toHaveBeenCalledWith(false);
    unmount();
  });
});

describe("MessageImageLightbox", () => {
  const images: ChatAttachment[] = [
    {
      id: "img1",
      message_id: "m1",
      filename: "first.png",
      content_type: "image/png",
      size_bytes: 120,
      is_image: true,
      content_url: "/img1.png",
      created_at: "2026-12-10T04:00:00Z",
    },
    {
      id: "img2",
      message_id: "m1",
      filename: "second.png",
      content_type: "image/png",
      size_bytes: 240,
      is_image: true,
      content_url: "/img2.png",
      created_at: "2026-12-10T04:01:00Z",
    },
  ];

  it("navigates via buttons and keyboard arrows and closes cleanly", async () => {
    const onChangeIndex = vi.fn();
    const onClose = vi.fn();
    const user = userEvent.setup();

    const { rerender } = render(
      <LocaleProvider initialLocale="en">
        <MessageImageLightbox
          images={images}
          activeIndex={null}
          onChangeIndex={onChangeIndex}
          onClose={onClose}
        />
      </LocaleProvider>,
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    rerender(
      <LocaleProvider initialLocale="en">
        <MessageImageLightbox
          images={images}
          activeIndex={0}
          onChangeIndex={onChangeIndex}
          onClose={onClose}
        />
      </LocaleProvider>,
    );

    expect(screen.getByText("first.png (1/2)")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Previous image" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Next image" }));
    expect(onChangeIndex).toHaveBeenCalledWith(1);

    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(onChangeIndex).toHaveBeenCalledTimes(2);
    fireEvent.keyDown(window, { key: "Enter" });

    rerender(
      <LocaleProvider initialLocale="en">
        <MessageImageLightbox
          images={images}
          activeIndex={1}
          onChangeIndex={onChangeIndex}
          onClose={onClose}
        />
      </LocaleProvider>,
    );

    expect(screen.getByText("second.png (2/2)")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Next image" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Previous image" }));
    expect(onChangeIndex).toHaveBeenCalledWith(0);

    fireEvent.keyDown(window, { key: "ArrowLeft" });
    expect(onChangeIndex).toHaveBeenCalledWith(0);

    await user.click(screen.getByRole("button", { name: "Close" }));
    expect(onClose).toHaveBeenCalled();

    // Single image renders without pagination suffix, closes on backdrop click (not image click), and upscales small images naturally
    rerender(
      <LocaleProvider initialLocale="en">
        <MessageImageLightbox
          images={[images[0]!]}
          activeIndex={0}
          onChangeIndex={onChangeIndex}
          onClose={onClose}
        />
      </LocaleProvider>,
    );
    expect(screen.getAllByText("first.png").length).toBeGreaterThanOrEqual(2);

    const previewImg = screen.getByRole("img", { name: "first.png" }) as HTMLImageElement;
    Object.defineProperty(previewImg, "naturalWidth", { configurable: true, value: 275 });
    Object.defineProperty(previewImg, "naturalHeight", { configurable: true, value: 210 });
    fireEvent.load(previewImg);
    expect(previewImg.style.width).toBe("550px");
    expect(previewImg.className).toContain("max-h-[82vh]");
    expect(previewImg.className).toContain("max-w-[84vw]");

    // Clicking the image does NOT close the lightbox
    onClose.mockClear();
    await user.click(previewImg);
    expect(onClose).not.toHaveBeenCalled();

    // Zoom controls, wheel zoom, double-click zoom toggle, drag-to-pan, and reset
    await user.click(screen.getByRole("button", { name: "Zoom in" }));
    expect(screen.getByText("150%")).toBeInTheDocument();

    class FakePointerEvent extends MouseEvent {
      pointerId: number;
      constructor(type: string, params: PointerEventInit = {}) {
        super(type, params);
        this.pointerId = params.pointerId ?? 0;
      }
    }
    vi.stubGlobal("PointerEvent", FakePointerEvent);
    try {
      fireEvent.pointerDown(previewImg, { pointerId: 1, clientX: 100, clientY: 100 });
      fireEvent.pointerMove(previewImg, { pointerId: 99, clientX: 140, clientY: 140 });
      fireEvent.pointerMove(previewImg, { pointerId: 1, clientX: 120, clientY: 130 });
      expect(previewImg.style.transform).toContain("translate(20px, 30px) scale(1.5)");
      fireEvent.pointerUp(previewImg, { pointerId: 99 });
      fireEvent.pointerUp(previewImg, { pointerId: 1 });
      previewImg.setPointerCapture = vi.fn();
      fireEvent.pointerDown(previewImg, { pointerId: 3, clientX: 100, clientY: 100 });
      expect(previewImg.setPointerCapture).toHaveBeenCalledWith(3);
      fireEvent.pointerCancel(previewImg, { pointerId: 3 });

      await user.click(screen.getByRole("button", { name: "Zoom out" }));
      expect(screen.getByText("100%")).toBeInTheDocument();
      // Clicking pointerDown while 1x does not start drag
      fireEvent.pointerDown(previewImg, { pointerId: 2, clientX: 50, clientY: 50 });
    } finally {
      vi.unstubAllGlobals();
    }

    const stage = screen.getByTestId("lightbox-backdrop");
    fireEvent.wheel(stage, { deltaY: -200 });
    expect(screen.queryByText("100%")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Reset zoom" }));
    expect(screen.getByText("100%")).toBeInTheDocument();

    fireEvent.doubleClick(previewImg);
    expect(screen.getByText("200%")).toBeInTheDocument();
    fireEvent.doubleClick(previewImg);
    expect(screen.getByText("100%")).toBeInTheDocument();

    // Large natural image keeps 1:1 natural sizing (no forced width override)
    rerender(
      <LocaleProvider initialLocale="en">
        <MessageImageLightbox
          images={images}
          activeIndex={1}
          onChangeIndex={onChangeIndex}
          onClose={onClose}
        />
      </LocaleProvider>,
    );
    const largeImg = screen.getByRole("img", { name: "second.png" }) as HTMLImageElement;
    Object.defineProperty(largeImg, "naturalWidth", { configurable: true, value: 1600 });
    Object.defineProperty(largeImg, "naturalHeight", { configurable: true, value: 1000 });
    fireEvent.load(largeImg);
    expect(largeImg.style.width).toBe("");

    // Clicking dark area outside image closes preview
    await user.click(screen.getByTestId("lightbox-backdrop"));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe("ConversationAvatar and ChatUserAvatar", () => {
  it("renders all user sizes, online dots, direct fallback, group photo, stacked group, and solo group", () => {
    const uOnline = makeUser("u1", { full_name: "Alice", is_online: true });
    const uOffline = makeUser("u2", { full_name: "Bob", is_online: false });

    const { container, rerender } = render(
      <div>
        <ChatUserAvatar user={uOnline} size="sm" />
        <ChatUserAvatar user={uOnline} size="xl" />
        <ChatUserAvatar user={uOffline} size="lg" showOnline={false} />
        <ConversationAvatar
          conversation={makeConv("d-empty", { title: null, participants: [] })}
          currentUserId="u-me"
        />
        <ConversationAvatar
          conversation={makeConv("d-title", { title: "DM", participants: [] })}
          currentUserId="u-me"
        />
        <ConversationAvatar
          conversation={makeConv("d-normal")}
          currentUserId="u-me"
        />
        <ConversationAvatar
          conversation={makeConv("g-photo", {
            kind: "group",
            title: null,
            avatar_url: "/group.png",
          })}
          currentUserId="u-me"
        />
        <ConversationAvatar
          conversation={makeConv("g-stacked", {
            kind: "group",
            title: "Team",
            participants: [
              {
                user: makeUser("u-me"),
                role: "owner",
                joined_at: "2026-12-10T03:00:00Z",
                last_read_message_id: null,
                last_read_at: null,
              },
              {
                user: uOnline,
                role: "member",
                joined_at: "2026-12-10T03:00:00Z",
                last_read_message_id: null,
                last_read_at: null,
              },
              {
                user: uOffline,
                role: "member",
                joined_at: "2026-12-10T03:00:00Z",
                last_read_message_id: null,
                last_read_at: null,
              },
            ],
          })}
          currentUserId="u-me"
        />
        <ConversationAvatar
          conversation={makeConv("g-solo", {
            kind: "group",
            title: null,
            participants: [
              {
                user: makeUser("u-me", { is_online: false }),
                role: "owner",
                joined_at: "2026-12-10T03:00:00Z",
                last_read_message_id: null,
                last_read_at: null,
              },
            ],
          })}
          currentUserId="u-me"
        />
      </div>,
    );

    expect(container.querySelectorAll("span").length).toBeGreaterThan(5);
    rerender(<div />);
  });
});

describe("MessengerTopBarButton integrated with real MessagesProvider", () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.stubGlobal("EventSource", FakeEventSource);
    vi.stubGlobal("BroadcastChannel", FakeBroadcastChannel);
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 1280 });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("covers empty state, zero unread, participant search, user search failure, sound off, new-chat triggers, and dropdown actions", async () => {
    let convs: ChatConversation[] = [];
    let failUsers = false;

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes("/messages/conversations?")) {
        return jsonRes(convs);
      }
      if (url.includes("/messages/users")) {
        if (failUsers) throw new Error("user search err");
        return jsonRes([
          makeUser("u-chi", { username: "chi", full_name: "" }),
        ]);
      }
      if (url.endsWith("/read")) {
        return jsonRes(null, 204);
      }
      if (url.endsWith("/mute")) {
        const body = JSON.parse(String(init?.body)) as { muted_until: string | null };
        const id = url.split("/conversations/")[1]!.split("/")[0]!;
        const found = convs.find((c) => c.id === id)!;
        const updated = {
          ...found,
          is_muted: body.muted_until !== null,
          muted_until: body.muted_until,
        };
        convs = convs.map((c) => (c.id === id ? updated : c));
        return jsonRes(updated);
      }
      if (url.endsWith("/conversations/direct")) {
        return jsonRes(makeConv("c-direct-new"));
      }
      if (url.includes("/messages/conversations/")) {
        const id = url.split("/conversations/")[1]!.split("?")[0]!;
        return jsonRes(convs.find((c) => c.id === id) ?? makeConv(id));
      }
      return jsonRes([]);
    });
    vi.stubGlobal("fetch", fetchMock);

    const summaryZero: ChatSummary = {
      chat_enabled: true,
      unread_conversations: 0,
      unread_messages: 0,
    };
    const user = userEvent.setup();

    render(
      <LocaleProvider initialLocale="en">
        <MessagesProvider user={ME} initial={summaryZero}>
          <MessengerTopBarButton />
        </MessagesProvider>
      </LocaleProvider>,
    );

    const trigger = await screen.findByRole("button", { name: "Messages" });
    await user.click(trigger);

    // Empty state shown
    expect(await screen.findByText("No conversations yet")).toBeInTheDocument();

    // Search users failing clears people results
    failUsers = true;
    const searchBox = screen.getByPlaceholderText(
      "Search conversations and people...",
    );
    await user.type(searchBox, "chi");
    await waitFor(() =>
      expect(
        fetchMock.mock.calls.some(([u]) => String(u).includes("/messages/users")),
      ).toBe(true),
    );
    failUsers = false;

    // Search users succeeding with empty full_name shows username fallback
    await user.clear(searchBox);
    await user.type(searchBox, "chi");
    const chiBtn = await screen.findByRole("button", { name: /@chi/ });
    await user.click(chiBtn);
    await waitFor(() =>
      expect(
        fetchMock.mock.calls.some(([u]) =>
          String(u).endsWith("/conversations/direct"),
        ),
      ).toBe(true),
    );

    // Re-open with populated conversations (unread + muted + no last_message_at + participant match)
    convs = [
      makeConv("c-unread", {
        unread_count: 2,
        is_muted: false,
        last_message_at: null,
      }),
      makeConv("c-muted-group", {
        kind: "group",
        title: "Design",
        unread_count: 0,
        is_muted: true,
        participants: [
          {
            user: makeUser("u-me"),
            role: "owner",
            joined_at: "2026-12-10T03:00:00Z",
            last_read_message_id: null,
            last_read_at: null,
          },
          {
            user: makeUser("u-charlie", {
              username: "charlie",
              full_name: "Charlie Vu",
            }),
            role: "member",
            joined_at: "2026-12-10T03:00:00Z",
            last_read_message_id: null,
            last_read_at: null,
          },
        ],
      }),
    ];

    await user.click(screen.getByRole("button", { name: /Messages/i }));
    const search2 = screen.getByPlaceholderText(
      "Search conversations and people...",
    );
    await user.clear(search2);
    await waitFor(() =>
      expect(screen.getByText("Design")).toBeInTheDocument(),
    );
    expect(screen.getByLabelText("Muted")).toBeInTheDocument();

    // Filter by participant username ("charlie") even though group title is "Design"
    await user.type(search2, "charlie");
    expect(screen.getByText("Design")).toBeInTheDocument();
    await user.clear(search2);

    // Sound toggle off -> on (inside header More actions dropdown)
    await user.click(screen.getByRole("button", { name: "More actions" }));
    await user.click(
      await screen.findByRole("menuitem", { name: "Message sound on" }),
    );
    await user.click(screen.getByRole("button", { name: "More actions" }));
    await user.click(
      await screen.findByRole("menuitem", { name: "Message sound off" }),
    );

    const unreadRow = screen.getByText("Bob Tran").closest("li")!;
    const mutedRow = screen.getByText("Design").closest("li")!;

    // Dropdown actions on unread conv: Mark as read, Mute notifications
    await user.click(
      unreadRow.querySelector('button[aria-label="Conversation actions"]')!,
    );
    await user.click(await screen.findByText("Mark as read"));
    await waitFor(() =>
      expect(
        fetchMock.mock.calls.some(([u]) => String(u).endsWith("/c-unread/read")),
      ).toBe(true),
    );

    const unreadRow2 = screen.getByText("Bob Tran").closest("li")!;
    await user.click(
      unreadRow2.querySelector('button[aria-label="Conversation actions"]')!,
    );
    await user.click(await screen.findByText("For 8 hours"));
    await waitFor(() =>
      expect(
        fetchMock.mock.calls.some(([u]) => String(u).endsWith("/c-unread/mute")),
      ).toBe(true),
    );

    // Dropdown actions on muted conv: Unmute + Open in Messages link
    await user.click(
      mutedRow.querySelector('button[aria-label="Conversation actions"]')!,
    );
    await user.click(await screen.findByText("Unmute notifications"));

    const mutedRow2 = screen.getByText("Design").closest("li")!;
    await user.click(
      mutedRow2.querySelector('button[aria-label="Conversation actions"]')!,
    );
    await user.click(await screen.findByText("Open in Messages"));

    // Open popover and click Open full Messenger link
    await user.click(screen.getByRole("button", { name: /Messages/i }));
    await user.click(screen.getByRole("link", { name: "Open full Messenger" }));

    // Open popover and click New group chat (inside More actions) & New message buttons
    await user.click(screen.getByRole("button", { name: /Messages/i }));
    await user.click(screen.getByRole("button", { name: "More actions" }));
    await user.click(
      await screen.findByRole("menuitem", { name: "New group chat" }),
    );
    expect(screen.getByTestId("new-chat-dialog")).toHaveTextContent("group");

    await user.click(screen.getByRole("button", { name: /Messages/i }));
    await user.click(screen.getByRole("button", { name: "New message" }));
    expect(screen.getByTestId("new-chat-dialog")).toHaveTextContent("direct");
  });
});
