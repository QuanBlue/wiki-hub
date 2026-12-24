import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { FloatingChatDock } from "@/components/messages/floating-chat-dock";
import { LocaleProvider } from "@/lib/i18n/context";
import type { ChatConversation, Me } from "@/types/api";

const m = vi.hoisted(() => ({
  pathname: "/spaces/ENG" as string | null,
  chatEnabled: true,
  openWindowIds: [] as string[],
  minimizedIds: [] as string[],
  conversations: [] as ChatConversation[],
  openConversation: vi.fn(),
  minimizeWindow: vi.fn(),
  closeWindow: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => m.pathname,
}));

vi.mock("@/components/messages/floating-chat-window", () => ({
  FloatingChatWindow: ({
    conversation,
    onMinimize,
    onClose,
  }: {
    conversation: ChatConversation;
    onMinimize: () => void;
    onClose: () => void;
  }) => (
    <div data-testid={`dock-win-${conversation.id}`}>
      <span>{conversation.title ?? conversation.id}</span>
      <button type="button" onClick={onMinimize}>
        min-{conversation.id}
      </button>
      <button type="button" onClick={onClose}>
        close-{conversation.id}
      </button>
    </div>
  ),
}));

vi.mock("@/components/messages/messages-provider", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/components/messages/messages-provider")>();
  return {
    ...actual,
    useMessages: () => ({
      chatEnabled: m.chatEnabled,
      currentUser: {
        id: "u-me",
        username: "alice",
        full_name: "Alice Nguyen",
        avatar_url: null,
      } as Me,
      conversations: m.conversations,
      openWindowIds: m.openWindowIds,
      minimizedIds: m.minimizedIds,
      openConversation: m.openConversation,
      minimizeWindow: m.minimizeWindow,
      closeWindow: m.closeWindow,
    }),
  };
});

function makeGroup(id: string, title: string, unread = 0): ChatConversation {
  return {
    id,
    kind: "group",
    title,
    avatar_url: null,
    avatar_updated_at: null,
    is_muted: false,
    muted_until: null,
    unread_count: unread,
    last_message_at: "2026-12-10T04:00:00Z",
    created_at: "2026-12-10T03:00:00Z",
    last_message: null,
    participants: [
      {
        user: {
          id: "u-me",
          username: "alice",
          full_name: "Alice Nguyen",
          avatar_url: null,
          is_online: true,
          last_active_at: null,
        },
        role: "owner",
        joined_at: "2026-12-10T03:00:00Z",
        last_read_message_id: null,
        last_read_at: null,
      },
    ],
  };
}

describe("FloatingChatDock", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    m.pathname = "/spaces/ENG";
    m.chatEnabled = true;
    Object.defineProperty(window, "innerWidth", {
      configurable: true,
      value: 1280,
    });
    m.conversations = [
      makeGroup("c1", "Alpha", 0),
      makeGroup("c2", "Beta", 0),
      makeGroup("c3", "Gamma", 3),
    ];
    m.openWindowIds = ["c1"];
    m.minimizedIds = ["c3"];
  });

  it("hides on /messages route and clears dock offset CSS variable", () => {
    m.pathname = "/messages";
    const { container } = render(
      <LocaleProvider initialLocale="en">
        <FloatingChatDock />
      </LocaleProvider>,
    );
    expect(container).toBeEmptyDOMElement();
    expect(
      document.documentElement.style.getPropertyValue(
        "--wh-messenger-dock-offset",
      ),
    ).toBe("");
  });

  it("shows the chats while the address is not known yet", () => {
    m.pathname = null;
    render(
      <LocaleProvider initialLocale="en">
        <FloatingChatDock />
      </LocaleProvider>,
    );
    expect(screen.getByTestId("dock-win-c1")).toBeInTheDocument();
  });

  it("renders open mini windows and minimized bubbles, handling actions and overflow", async () => {
    m.openWindowIds = ["c1", "c2", "c3"];
    m.minimizedIds = [];
    const user = userEvent.setup();

    const { unmount } = render(
      <LocaleProvider initialLocale="en">
        <FloatingChatDock />
      </LocaleProvider>,
    );

    // At 1280px, maxOpen = 2: c2 and c3 stay open while c1 overflows into bubbles.
    expect(screen.getByTestId("dock-win-c2")).toBeInTheDocument();
    expect(screen.getByTestId("dock-win-c3")).toBeInTheDocument();
    expect(screen.queryByTestId("dock-win-c1")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Alpha" })).toBeInTheDocument();
    expect(
      document.documentElement.style.getPropertyValue(
        "--wh-messenger-dock-offset",
      ),
    ).toBe("472px");

    await user.click(screen.getByRole("button", { name: "Alpha" }));
    expect(m.openConversation).toHaveBeenCalledWith("c1");

    await user.click(screen.getByRole("button", { name: "min-c2" }));
    expect(m.minimizeWindow).toHaveBeenCalledWith("c2");

    await user.click(screen.getByRole("button", { name: "close-c3" }));
    expect(m.closeWindow).toHaveBeenCalledWith("c3");

    unmount();
    expect(
      document.documentElement.style.getPropertyValue(
        "--wh-messenger-dock-offset",
      ),
    ).toBe("");
  });

  it("sets dynamic offset based on stacked minimized bubbles", () => {
    m.openWindowIds = [];
    m.minimizedIds = ["c3"];

    const { rerender } = render(
      <LocaleProvider initialLocale="en">
        <FloatingChatDock />
      </LocaleProvider>,
    );

    expect(screen.getByRole("button", { name: "Gamma" })).toHaveTextContent(
      "3",
    );
    expect(
      document.documentElement.style.getPropertyValue(
        "--wh-messenger-dock-offset",
      ),
    ).toBe("68px");

    m.minimizedIds = ["c2", "c3"];
    rerender(
      <LocaleProvider initialLocale="en">
        <FloatingChatDock />
      </LocaleProvider>,
    );
    expect(
      document.documentElement.style.getPropertyValue(
        "--wh-messenger-dock-offset",
      ),
    ).toBe("126px");
  });
});
