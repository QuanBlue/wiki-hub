import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import viEmoji from "emojibase-data/vi/compact.json";
import { useRef, useState, type ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ChatThemeHeaderDecor } from "@/components/messages/chat-canvas-backdrop";
import {
  ChatEmojiPicker,
  getRecentEmojis,
  recordRecentEmoji,
} from "@/components/messages/chat-emoji-picker";
import {
  ChatHeaderWelcomeDecor,
  getChatHeaderTheme,
  type HeaderMotifVariant,
} from "@/components/messages/chat-header-theme";
import { ChatNicknamesDialog } from "@/components/messages/chat-nicknames-dialog";
import { ChatPollCard } from "@/components/messages/chat-poll-card";
import { CreatePollDialog } from "@/components/messages/create-poll-dialog";
import { FloatingChatDock } from "@/components/messages/floating-chat-dock";
import { ForwardMessageDialog } from "@/components/messages/forward-message-dialog";
import {
  GroupMembersRosterDialog,
  GroupRenameDialog,
} from "@/components/messages/group-manage-dialogs";
import { MessengerTopBarButton } from "@/components/messages/messenger-top-bar-button";
import { PinnedMessagesBar } from "@/components/messages/pinned-messages-bar";
import { PinnedMessagesDialog } from "@/components/messages/pinned-messages-dialog";
import { WikiPageCard } from "@/components/messages/wiki-page-card";
import { WikiPagePicker } from "@/components/messages/wiki-page-picker";
import { WikiPageQuickViewDialog } from "@/components/messages/wiki-page-quick-view-dialog";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ApiError } from "@/lib/api-client";
import { LocaleProvider } from "@/lib/i18n/context";
import type {
  ChatConversation,
  ChatMessage,
  ChatPinnedMessage,
  ChatPoll,
  ChatUser,
  Me,
} from "@/types/api";

const m = vi.hoisted(() => ({
  apiGet: vi.fn(),
  toast: { error: vi.fn(), success: vi.fn(), info: vi.fn() },
  updateParticipantNickname: vi.fn(),
  createPoll: vi.fn(),
  forwardMessage: vi.fn(),
  getConversation: vi.fn(),
  renameGroup: vi.fn(),
  searchChatUsers: vi.fn(),
  upsertConversation: vi.fn(),
  openConversation: vi.fn(),
  toggleDesktopNotify: vi.fn(),
  requestDesktopNotify: vi.fn(),
  state: {} as Record<string, unknown>,
}));

vi.mock("next/navigation", () => ({
  usePathname: () => "/spaces/ENG",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

vi.mock("sonner", () => ({ toast: m.toast }));

vi.mock("@/lib/api-client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api-client")>();
  return { ...actual, api: { ...actual.api, get: m.apiGet } };
});

vi.mock("@/lib/messages/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/messages/api")>()),
  updateParticipantNickname: m.updateParticipantNickname,
  createPoll: m.createPoll,
  forwardMessage: m.forwardMessage,
  getConversation: m.getConversation,
  renameGroup: m.renameGroup,
  searchChatUsers: m.searchChatUsers,
}));

vi.mock("@/components/messages/messages-provider", async (importOriginal) => ({
  ...(await importOriginal<
    typeof import("@/components/messages/messages-provider")
  >()),
  useMessages: () => ({
    chatEnabled: true,
    summary: { unread_messages: 0, unread_conversations: 0 },
    conversations: [],
    openWindowIds: [],
    minimizedIds: [],
    soundEnabled: true,
    setSoundEnabled: vi.fn(),
    desktopNotifyEnabled: true,
    desktopNotifyPermission: "granted",
    toggleDesktopNotify: m.toggleDesktopNotify,
    requestDesktopNotify: m.requestDesktopNotify,
    openConversation: m.openConversation,
    openDirectChat: vi.fn(),
    closeWindow: vi.fn(),
    minimizeWindow: vi.fn(),
    markConversationRead: vi.fn(),
    toggleMute: vi.fn(),
    refreshConversations: vi.fn(),
    upsertConversation: m.upsertConversation,
    ...m.state,
  }),
}));

function person(id: string, full_name: string): ChatUser {
  return {
    id,
    username: id,
    full_name,
    avatar_url: null,
    is_online: true,
    last_active_at: null,
  };
}
const ALICE = person("alice", "Alice Nguyen");
const BOB = person("bob", "Bob Tran");
const CHARLIE = person("charlie", "");

function conv(overrides: Partial<ChatConversation> = {}): ChatConversation {
  return {
    id: "c-group",
    kind: "group",
    title: "Design Guild",
    avatar_url: null,
    avatar_updated_at: null,
    theme_key: null,
    is_muted: false,
    muted_until: null,
    unread_count: 0,
    last_message_at: "2026-12-10T10:00:00Z",
    created_at: "2026-12-01T00:00:00Z",
    last_message: null,
    participants: [ALICE, BOB].map((user, i) => ({
      user,
      role: i === 0 ? "owner" : "member",
      nickname: null,
      joined_at: "2026-12-01T00:00:00Z",
      last_read_message_id: null,
      last_read_at: null,
    })),
    ...overrides,
  };
}

function message(overrides: Partial<ChatMessage> = {}): ChatMessage {
  return {
    id: "m-1",
    conversation_id: "c-group",
    sender_id: BOB.id,
    sender: BOB,
    kind: "text",
    body: "Hello team",
    system_event: null,
    reply_to_id: null,
    reply_to: null,
    shared_page: null,
    attachments: [],
    reactions: [],
    edited_at: null,
    deleted_at: null,
    created_at: "2026-12-10T10:00:00Z",
    ...overrides,
  };
}

const ATTACHMENT = {
  id: "a1",
  message_id: "m-1",
  filename: "a.txt",
  content_type: "text/plain",
  size_bytes: 1,
  is_image: false,
  content_url: "/a.txt",
  created_at: "2026-12-10T10:00:00Z",
};
const NAS = { name: "plans.pdf" } as ChatMessage["nas_share"];
const PAGE = {
  id: "p1",
  accessible: true,
  title: "Runbook",
  slug: "run book",
  space_key: "OPS",
  space_name: "Operations",
  excerpt: null,
};

/** What a message without text is summed up as, in pins and forwards. */
const TEXTLESS: [string, Partial<ChatMessage>, string][] = [
  ["a NAS file", { nas_share: NAS }, "plans.pdf"],
  ["a shared page", { shared_page: PAGE }, "Runbook"],
  [
    "a page without a title",
    { shared_page: { ...PAGE, title: null } },
    "Shared a Wiki page",
  ],
];

function show(ui: ReactNode, locale: "en" | "vi" = "en") {
  return render(
    <LocaleProvider initialLocale={locale}>
      <TooltipProvider>{ui}</TooltipProvider>
    </LocaleProvider>,
  );
}

/** Open dialogs through a toggle, so closing and opening again is covered. */
function Toggled({
  children,
}: {
  children: (open: boolean, setOpen: (open: boolean) => void) => ReactNode;
}) {
  const [open, setOpen] = useState(true);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        reopen
      </button>
      {children(open, setOpen)}
    </>
  );
}

async function closeAndReopen() {
  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );
  fireEvent.click(screen.getByText("reopen"));
  return screen.findByRole("dialog");
}

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  m.state = { currentUser: { ...ALICE } as unknown as Me };
  m.searchChatUsers.mockResolvedValue([]);
});

describe("welcome header decor", () => {
  it.each<[HeaderMotifVariant, string, number]>([
    ["petals", "ellipse", 3],
    ["hearts", "path", 2],
    ["waves", "path[stroke='currentColor']", 2],
    ["snow", "g[stroke-linecap='round'] path", 2],
    ["matrix", "path[stroke-width='0.7']", 1],
    ["grid", "path[stroke-width='0.7']", 1],
    ["leaves", "circle[cx='264']", 1],
    ["embers", "circle", 2],
    ["stars", "circle", 2],
  ])(
    "draws the %s motif as hidden decoration",
    (motifVariant, shape, count) => {
      const theme = { ...getChatHeaderTheme("rocket")!, motifVariant };
      const { container } = show(<ChatHeaderWelcomeDecor theme={theme} />);
      expect(container.querySelectorAll(`svg ${shape}`)).toHaveLength(count);
      expect(container.firstElementChild).toHaveAttribute(
        "aria-hidden",
        "true",
      );
      expect(container.firstElementChild).toHaveClass("text-white");
    },
  );

  it("uses dark ink on light headers and ignores unknown effects", () => {
    const kawaii = getChatHeaderTheme("kawaii")!;
    expect(kawaii.isLight).toBe(true);
    const { container } = show(<ChatHeaderWelcomeDecor theme={kawaii} />);
    expect(container.firstElementChild).toHaveClass("text-rose-900");
    expect(getChatHeaderTheme("no-such-effect")).toBeNull();
    expect(getChatHeaderTheme(null)).toBeNull();
  });
});

it("draws nothing in the header for a theme that no longer exists", () => {
  const { container } = render(<ChatThemeHeaderDecor themeKey="retired" />);
  expect(container).toBeEmptyDOMElement();
});

describe("ChatEmojiPicker", () => {
  const RECENT_KEY = "wikihub:chat-recent-emojis";

  it("names and searches emojis in Vietnamese, and previews the hovered one", async () => {
    const onSelect = vi.fn();
    const pizza = viEmoji.find((e) => e.unicode === "🍕")!;
    show(<ChatEmojiPicker onSelect={onSelect} />, "vi");

    fireEvent.change(screen.getByRole("textbox"), {
      target: { value: pizza.label },
    });
    const hit = await screen.findByRole("button", { name: pizza.label });
    fireEvent.mouseEnter(hit);
    expect(screen.getByText(pizza.label)).toBeInTheDocument();
    fireEvent.mouseLeave(hit);
    expect(screen.queryByText(pizza.label)).not.toBeInTheDocument();
    fireEvent.click(hit);
    expect(onSelect).toHaveBeenCalledWith("🍕");
  });

  it("says when nothing matches", () => {
    show(<ChatEmojiPicker onSelect={vi.fn()} />);
    fireEvent.change(screen.getByRole("textbox"), {
      target: { value: "zzzz-nothing" },
    });
    expect(screen.getByText("No matching emojis")).toBeInTheDocument();
  });

  it("lists recent emojis the catalogue does not know, under their own text", () => {
    window.localStorage.setItem(RECENT_KEY, JSON.stringify(["(custom)", 7]));
    const onSelect = vi.fn();
    show(<ChatEmojiPicker onSelect={onSelect} />);
    fireEvent.click(screen.getByRole("button", { name: "(custom)" }));
    expect(onSelect).toHaveBeenCalledWith("(custom)");
  });

  it("starts over from unreadable recents", () => {
    window.localStorage.setItem(RECENT_KEY, "{broken");
    show(<ChatEmojiPicker onSelect={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "thumbs up" }));
    expect(JSON.parse(window.localStorage.getItem(RECENT_KEY)!)).toEqual([
      "👍",
    ]);
  });

  it("still picks an emoji when recents cannot be saved", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("quota");
    });
    const onSelect = vi.fn();
    show(<ChatEmojiPicker onSelect={onSelect} />);
    fireEvent.click(screen.getByRole("button", { name: "thumbs up" }));
    expect(onSelect).toHaveBeenCalledWith("👍");
  });
});

describe("ChatEmojiPicker search and recents", () => {
  it("finds an emoji pasted into the search, and goes back to all of them when cleared", () => {
    show(<ChatEmojiPicker onSelect={vi.fn()} />);
    const box = screen.getByRole("textbox");
    fireEvent.change(box, { target: { value: "🍕" } });
    expect(screen.getByRole("button", { name: "pizza" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "thumbs up" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(box).toHaveValue("");
    expect(
      screen.getByRole("button", { name: "thumbs up" }),
    ).toBeInTheDocument();
  });

  it("starts over from recents of another shape, and records no empty pick", () => {
    const key = "wikihub:chat-recent-emojis";
    window.localStorage.setItem(key, JSON.stringify({ first: "👍" }));
    expect(getRecentEmojis()).toEqual([]);

    recordRecentEmoji("🎉");
    expect(recordRecentEmoji("")).toEqual([]);
    expect(getRecentEmojis()).toEqual(["🎉"]);
  });
});

describe("ChatNicknamesDialog", () => {
  function open(conversation = conv()) {
    show(
      <Toggled>
        {(isOpen, setOpen) => (
          <ChatNicknamesDialog
            conversation={conversation}
            open={isOpen}
            onOpenChange={setOpen}
          />
        )}
      </Toggled>,
    );
  }

  it("does not save an unchanged nickname, and forgets the draft when closed", async () => {
    open();
    fireEvent.click(
      screen.getByRole("button", { name: "Edit nickname for Bob Tran" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(m.updateParticipantNickname).not.toHaveBeenCalled();
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: "Edit nickname for Bob Tran" }),
    );
    fireEvent.change(screen.getByRole("textbox"), {
      target: { value: "Bobby" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    await closeAndReopen();
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  });

  it("starts editing from the person's row, with the nickname they have", () => {
    const base = conv();
    base.participants[1]!.nickname = "Bobby";
    open(base);
    fireEvent.click(screen.getByRole("button", { name: /Bobby.*Bob Tran/ }));
    expect(
      screen.getByRole("textbox", { name: /Bob Tran/ }),
    ).toHaveValue("Bobby");
  });

  it("keeps the draft and explains a failed save", async () => {
    m.updateParticipantNickname.mockRejectedValue(new Error("offline"));
    open();
    fireEvent.click(
      screen.getByRole("button", { name: "Edit nickname for Bob Tran" }),
    );
    fireEvent.change(screen.getByRole("textbox"), {
      target: { value: "Bobby" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(m.toast.error).toHaveBeenCalledTimes(1));
    expect(screen.getByRole("textbox")).toHaveValue("Bobby");
    expect(m.upsertConversation).not.toHaveBeenCalled();
  });
});

function poll(overrides: Partial<ChatPoll> = {}): ChatPoll {
  return {
    id: "poll-1",
    question: "Lunch?",
    allow_multiple: false,
    allow_add_options: true,
    is_closed: false,
    closed_at: null,
    total_votes: 0,
    total_voters: 0,
    options: [
      { id: "o1", text: "Pho", vote_count: 0, voted_by_me: false, voters: [] },
      {
        id: "o2",
        text: "Pizza",
        vote_count: 0,
        voted_by_me: false,
        voters: [],
      },
    ],
    ...overrides,
  } as ChatPoll;
}

describe("ChatPollCard", () => {
  it("shows a closed poll read-only", () => {
    const { container } = show(
      <ChatPollCard
        poll={poll({ is_closed: true })}
        canClose
        onVote={vi.fn()}
        onAddOption={vi.fn()}
        onClosePoll={vi.fn()}
      />,
    );
    expect(screen.getByText("Poll closed")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Pho/ })).toBeDisabled();
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Close poll" })).toBeNull();
    // Without votes no option gets a bar.
    expect(container.querySelector('[style*="width: 0%"]')).not.toBeNull();
  });

  it("counts a single vote in the singular", () => {
    show(<ChatPollCard poll={poll({ total_votes: 1 })} />);
    expect(screen.getByText("1 vote")).toBeInTheDocument();
  });
});

describe("ChatPollCard details", () => {
  it("does not add a blank option", () => {
    const onAddOption = vi.fn();
    show(<ChatPollCard poll={poll()} onAddOption={onAddOption} />);
    const box = screen.getByRole("textbox");
    fireEvent.change(box, { target: { value: "   " } });
    fireEvent.submit(box.closest("form")!);
    expect(onAddOption).not.toHaveBeenCalled();
    fireEvent.change(box, { target: { value: " Bun cha " } });
    fireEvent.submit(box.closest("form")!);
    expect(onAddOption).toHaveBeenCalledExactlyOnceWith("poll-1", "Bun cha");
  });

  it("names a voter without a full name by username", async () => {
    const user = userEvent.setup();
    const base = poll({ total_votes: 1 });
    base.options[0] = {
      ...base.options[0]!,
      vote_count: 1,
      voters: [{ ...CHARLIE, user_id: CHARLIE.id }],
    };
    show(<ChatPollCard poll={base} isHighlighted onVote={vi.fn()} />);
    const face = screen
      .getByRole("button", { name: /Pho/ })
      .querySelector<HTMLElement>(".ring-surface")!;
    await user.hover(face);
    expect(await screen.findByRole("tooltip")).toHaveTextContent("charlie");
    expect(document.querySelector('[data-poll-card="poll-1"]')).toHaveClass(
      "ring-ring",
    );
  });
});

describe("CreatePollDialog", () => {
  it("creates a poll of one choice with fixed options", async () => {
    const created = message({ poll: poll() });
    m.createPoll.mockResolvedValue(created);
    const onCreated = vi.fn();
    const onOpenChange = vi.fn();
    show(
      <CreatePollDialog
        conversationId="c1"
        open
        onOpenChange={onOpenChange}
        onCreated={onCreated}
      />,
    );
    for (const [label, value] of [
      ["Question", "Lunch?"],
      ["Option 1", "Pho"],
      ["Option 2", "Pizza"],
    ] as const) {
      fireEvent.change(screen.getByLabelText(label), { target: { value } });
    }
    fireEvent.click(screen.getByLabelText("Allow multiple choices"));
    fireEvent.click(screen.getByLabelText("Allow members to add options"));
    fireEvent.click(screen.getByRole("button", { name: "Create poll" }));

    await waitFor(() => expect(onCreated).toHaveBeenCalledWith(created));
    expect(m.createPoll).toHaveBeenCalledWith("c1", {
      question: "Lunch?",
      options: ["Pho", "Pizza"],
      allowMultiple: false,
      allowAddOptions: false,
    });
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("adds and removes options up to the limit, and stays open when creating fails", async () => {
    m.createPoll.mockRejectedValue(new Error("offline"));
    const onCreated = vi.fn();
    show(
      <Toggled>
        {(isOpen, setOpen) => (
          <CreatePollDialog
            conversationId="c1"
            open={isOpen}
            onOpenChange={setOpen}
            onCreated={onCreated}
          />
        )}
      </Toggled>,
    );
    const type = (label: string, value: string) =>
      fireEvent.change(screen.getByLabelText(label), { target: { value } });

    type("Question", "Lunch?");
    type("Option 1", "Pho");
    type("Option 2", "Wrong");
    fireEvent.click(screen.getByRole("button", { name: "Add option" }));
    type("Option 3", "Pizza");
    fireEvent.click(
      screen.getAllByRole("button", { name: "Remove option" })[1]!,
    );
    expect(screen.getByLabelText("Option 2")).toHaveValue("Pizza");
    expect(screen.queryByRole("button", { name: "Remove option" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Create poll" }));
    await waitFor(() => expect(m.toast.error).toHaveBeenCalledTimes(1));
    expect(m.createPoll).toHaveBeenCalledWith("c1", {
      question: "Lunch?",
      options: ["Pho", "Pizza"],
      allowMultiple: true,
      allowAddOptions: true,
    });
    expect(onCreated).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Question")).toHaveValue("Lunch?");

    let add: HTMLElement | null;
    let guard = 0;
    while (
      (add = screen.queryByRole("button", { name: "Add option" })) &&
      guard++ < 50
    ) {
      fireEvent.click(add);
    }
    expect(screen.queryByRole("button", { name: "Add option" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await closeAndReopen();
    expect(screen.getByLabelText("Question")).toHaveValue("");
  });
});

describe("ForwardMessageDialog", () => {
  function open(msg: ChatMessage) {
    return show(
      <Toggled>
        {(isOpen, setOpen) => (
          <ForwardMessageDialog
            message={msg}
            open={isOpen}
            onOpenChange={setOpen}
          />
        )}
      </Toggled>,
    );
  }

  it.each([
    ...TEXTLESS,
    ["attachments", { attachments: [ATTACHMENT] }, "1 attachment(s)"] as const,
  ])("describes %s", (_name, overrides, text) => {
    open(message({ body: "", ...(overrides as Partial<ChatMessage>) }));
    expect(
      screen.getByText(new RegExp(text.replace(/[()]/g, "\\$&"))),
    ).toBeInTheDocument();
  });

  it("offers only people without a direct chat, survives failures and resets when reopened", async () => {
    m.state.conversations = [conv({ id: "c-dm", kind: "direct", title: null })];
    m.searchChatUsers.mockResolvedValue([BOB, CHARLIE]);
    m.forwardMessage.mockRejectedValue(new Error("offline"));
    open(message());

    // The existing direct chat.
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    await waitFor(() => expect(m.toast.error).toHaveBeenCalledTimes(1));
    expect(m.forwardMessage).toHaveBeenLastCalledWith("m-1", {
      conversationIds: ["c-dm"],
    });
    expect(m.upsertConversation).not.toHaveBeenCalled();
    expect(screen.queryByText("Sent")).not.toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText("Search people..."), {
      target: { value: "b" },
    });
    expect(await screen.findByText("@charlie")).toBeInTheDocument();
    expect(screen.queryByText("@bob")).not.toBeInTheDocument();
    const row = screen.getByText("@charlie").parentElement!.parentElement!;
    fireEvent.click(within(row).getByRole("button", { name: "Send" }));
    await waitFor(() => expect(m.toast.error).toHaveBeenCalledTimes(2));
    expect(m.forwardMessage).toHaveBeenLastCalledWith("m-1", {
      userIds: ["charlie"],
    });

    fireEvent.click(screen.getAllByRole("button", { name: "Close" })[0]!);
    await closeAndReopen();
    expect(screen.getByPlaceholderText("Search people...")).toHaveValue("");
    expect(screen.queryByText("@charlie")).not.toBeInTheDocument();
  });

  it("finds nobody when the people search fails", async () => {
    m.searchChatUsers.mockRejectedValue(new Error("offline"));
    open(message());
    fireEvent.change(screen.getByPlaceholderText("Search people..."), {
      target: { value: "zed" },
    });
    await waitFor(() => expect(m.searchChatUsers).toHaveBeenCalled());
    expect(
      await screen.findByText("No matching people found"),
    ).toBeInTheDocument();
  });
});

describe("group dialogs", () => {
  it("renames with Enter, keeps the dialog on failure and restores the title when reopened", async () => {
    m.renameGroup.mockRejectedValueOnce(new Error("offline"));
    show(
      <Toggled>
        {(isOpen, setOpen) => (
          <GroupRenameDialog
            conversation={conv()}
            open={isOpen}
            onOpenChange={setOpen}
          />
        )}
      </Toggled>,
    );
    const input = screen.getByPlaceholderText("Group name (optional)");
    fireEvent.change(input, { target: { value: "  New name " } });
    fireEvent.keyDown(input, { key: "a" });
    expect(m.renameGroup).not.toHaveBeenCalled();
    fireEvent.keyDown(input, { key: "Enter" });
    await waitFor(() => expect(m.toast.error).toHaveBeenCalledTimes(1));
    expect(m.renameGroup).toHaveBeenCalledWith("c-group", "New name");
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await closeAndReopen();
    expect(screen.getByPlaceholderText("Group name (optional)")).toHaveValue(
      "Design Guild",
    );
  });

  it("names an unnamed group from an empty box", () => {
    show(
      <GroupRenameDialog
        conversation={conv({ title: null })}
        open
        onOpenChange={vi.fn()}
      />,
    );
    expect(screen.getByPlaceholderText("Group name (optional)")).toHaveValue("");
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
  });

  it("lists nicknames and roles, and lets an admin remove only plain members", () => {
    const base = conv();
    const [owner, member] = base.participants;
    const onOpenChange = vi.fn();
    const onRemoveMember = vi.fn();
    show(
      <GroupMembersRosterDialog
        conversation={conv({
          participants: [
            owner!,
            { ...member!, role: "admin" },
            { ...member!, user: person("dana", "Dana"), role: "admin" },
            { ...member!, user: CHARLIE, nickname: "Chuck" },
          ],
        })}
        currentUserId={BOB.id}
        open
        onOpenChange={onOpenChange}
        onRemoveMember={onRemoveMember}
      />,
    );
    const rows = screen.getAllByRole("listitem");
    expect(rows.map((row) => row.querySelector("p")!.textContent)).toEqual([
      "@alice · Owner",
      "@bob · Admin",
      "@dana · Admin",
      "charlie · @charlie",
    ]);
    fireEvent.click(screen.getByRole("button", { name: "Remove member" }));
    expect(onRemoveMember).toHaveBeenCalledExactlyOnceWith({
      id: "charlie",
      name: "Chuck",
    });

    const profile = screen.getByRole("link", { name: "Chuck" });
    expect(profile).toHaveAttribute("href", "/users/charlie");
    profile.addEventListener("click", (e) => e.preventDefault());
    fireEvent.click(profile);
    expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false);
    fireEvent.click(screen.getByText("Close"));
    expect(onOpenChange).toHaveBeenCalledTimes(2);
  });

  it("moves from the member list to adding people", () => {
    const onOpenChange = vi.fn();
    const onOpenAddMembers = vi.fn();
    show(
      <GroupMembersRosterDialog
        conversation={conv()}
        currentUserId={ALICE.id}
        open
        onOpenChange={onOpenChange}
        onOpenAddMembers={onOpenAddMembers}
      />,
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Add people to group" }),
    );
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(onOpenAddMembers).toHaveBeenCalledTimes(1);
  });
});

describe("pinned messages without text", () => {
  function pin(overrides: Partial<ChatMessage>): ChatPinnedMessage {
    return {
      id: "pin-1",
      conversation_id: "c-group",
      message_id: "m-1",
      message: message({ body: "", ...overrides }),
      pinned_by: ALICE,
      pinned_at: "2026-12-10T10:10:00Z",
    };
  }

  it.each([
    ...TEXTLESS,
    ["attachments", { attachments: [ATTACHMENT] }, "Attachment"] as const,
  ])("sums up %s in the bar", (_name, overrides, text) => {
    show(
      <PinnedMessagesBar
        pins={[pin(overrides as Partial<ChatMessage>)]}
        onJumpToMessage={vi.fn()}
        onOpenAll={vi.fn()}
      />,
    );
    expect(screen.getByText(new RegExp(text))).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Unpin" })).toBeNull();
  });

  it.each([
    ...TEXTLESS,
    ["attachments", { attachments: [ATTACHMENT] }, "1 attachment"] as const,
  ])(
    "sums up %s in the dialog, also when its sender is gone",
    (_n, overrides, text) => {
      show(
        <PinnedMessagesDialog
          conversation={conv()}
          pins={[
            pin({
              ...(overrides as Partial<ChatMessage>),
              sender: null,
              sender_id: null,
            }),
          ]}
          open
          onOpenChange={vi.fn()}
          onJumpToMessage={vi.fn()}
          onUnpin={vi.fn()}
        />,
      );
      expect(screen.getByText(new RegExp(text))).toBeInTheDocument();
      expect(screen.queryByText("Bob Tran")).not.toBeInTheDocument();
    },
  );

  it("names a sender who left by username", () => {
    show(
      <PinnedMessagesDialog
        conversation={conv()}
        pins={[pin({ body: "Bye", sender: CHARLIE, sender_id: "charlie" })]}
        open
        onOpenChange={vi.fn()}
        onJumpToMessage={vi.fn()}
        onUnpin={vi.fn()}
      />,
    );
    expect(screen.getByText("charlie")).toBeInTheDocument();
  });

  it("calls the sender by nickname, and closes from the footer", () => {
    const onOpenChange = vi.fn();
    const group = conv();
    group.participants[1]!.nickname = " Bobby ";
    show(
      <PinnedMessagesDialog
        conversation={group}
        pins={[pin({ body: "Hi" })]}
        open
        onOpenChange={onOpenChange}
        onJumpToMessage={vi.fn()}
        onUnpin={vi.fn()}
      />,
    );
    expect(screen.getByText("Bobby")).toBeInTheDocument();
    expect(screen.queryByText("Bob Tran")).not.toBeInTheDocument();
    for (const button of screen.getAllByRole("button", { name: "Close" })) {
      fireEvent.click(button);
      expect(onOpenChange).toHaveBeenLastCalledWith(false);
    }
    expect(onOpenChange).toHaveBeenCalledTimes(2);
  });
});

describe("WikiPageCard quick view", () => {
  const openCard = () => {
    show(<WikiPageCard page={PAGE} />);
    fireEvent.click(screen.getByRole("link", { name: /Runbook/ }));
  };

  it("leaves modified clicks to the browser", () => {
    show(<WikiPageCard page={PAGE} />);
    const link = screen.getByRole("link", { name: /Runbook/ });
    link.addEventListener("click", (e) => e.preventDefault());
    fireEvent.click(link, { ctrlKey: true });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(m.apiGet).not.toHaveBeenCalled();
  });

  it("shows a loading state, then Markdown rendered as HTML", async () => {
    let finish!: (page: unknown) => void;
    m.apiGet.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    openCard();
    expect(
      await screen.findByText("Loading page preview..."),
    ).toBeInTheDocument();
    finish({
      title: "Runbook v2",
      content: "# Restart\n\nUse **care**",
      content_format: "markdown",
      created_by_username: "bob",
    });
    expect(
      await screen.findByRole("heading", { name: "Restart" }),
    ).toBeInTheDocument();
    expect(screen.getByText("care").tagName).toBe("STRONG");
    expect(screen.getByText("Updated by bob")).toBeInTheDocument();
    expect(m.apiGet).toHaveBeenCalledWith(
      "/api/v1/spaces/OPS/pages/run%20book",
    );
  });

  it.each([
    [new ApiError(403, "forbidden", "No"), /Restricted page/],
    [new ApiError(404, "not_found", "No"), /Restricted page/],
    [new ApiError(500, "error", "No"), "Could not load this page preview."],
    [new Error("offline"), "Could not load this page preview."],
  ])("explains %s", async (error, text) => {
    m.apiGet.mockRejectedValue(error);
    openCard();
    expect(await screen.findByText(text)).toBeInTheDocument();
  });

  it("says when the page is empty, and closes", async () => {
    m.apiGet.mockResolvedValue({ title: "Runbook", content: "" });
    openCard();
    expect(
      await screen.findByText("This page does not have any content yet."),
    ).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole("button", { name: "Close" })[0]!);
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
  });
});

describe("WikiPageQuickViewDialog", () => {
  const view = (
    page: Partial<typeof PAGE> | Record<string, unknown> = {},
    open = true,
  ) => (
    <LocaleProvider initialLocale="en">
      <WikiPageQuickViewDialog
        open={open}
        onOpenChange={onOpenChange}
        page={{ ...PAGE, ...page } as never}
        href="#page"
      />
    </LocaleProvider>
  );
  const onOpenChange = vi.fn();

  it("still opens for a page the message says too little about", async () => {
    render(view({ title: "", slug: null, space_name: null }));
    const dialog = screen.getByRole("dialog", { name: "Quick view page" });
    expect(within(dialog).getByText("OPS")).toBeInTheDocument();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(m.apiGet).not.toHaveBeenCalled();
    fireEvent.click(
      within(dialog).getByRole("link", { name: "Open original page" }),
    );
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
  });

  it.each(["arrives", "fails"])(
    "shows the page it was switched to even if the one before %s later",
    async (end) => {
      let resolve!: (page: unknown) => void;
      let reject!: (error: Error) => void;
      m.apiGet
        .mockReturnValueOnce(
          new Promise((ok, fail) => {
            resolve = ok;
            reject = fail;
          }),
        )
        .mockResolvedValueOnce({ title: "Second", content: "<p>Two</p>" });
      const { rerender } = render(view());
      await waitFor(() => expect(m.apiGet).toHaveBeenCalledTimes(1));
      rerender(view({ slug: "second" }));
      expect(await screen.findByText("Two")).toBeInTheDocument();
      await act(async () =>
        end === "arrives"
          ? resolve({ title: "First", content: "<p>One</p>" })
          : reject(new Error("offline")),
      );
      expect(screen.getByRole("dialog", { name: "Second" })).toBeInTheDocument();
      expect(screen.getByText("Two")).toBeInTheDocument();
    },
  );
});

describe("WikiPagePicker anchors", () => {
  function Picker({
    mode,
    onSelect,
  }: {
    mode: "tooltip" | "trigger" | "anchor" | "none";
    onSelect: (id: string) => void;
  }) {
    const [open, setOpen] = useState(mode === "anchor" || mode === "none");
    const anchorRef = useRef<HTMLDivElement>(null);
    return (
      <div ref={anchorRef}>
        <WikiPagePicker
          open={open}
          onOpenChange={setOpen}
          onSelect={(page) => onSelect(page.id)}
          trigger={
            mode === "tooltip" || mode === "trigger" ? (
              <button type="button">Pick</button>
            ) : undefined
          }
          tooltip={mode === "tooltip" ? "Share a page" : undefined}
          anchorRef={mode === "anchor" ? anchorRef : undefined}
        />
      </div>
    );
  }

  it.each(["tooltip", "trigger", "anchor", "none"] as const)(
    "picks a page and closes (%s)",
    async (mode) => {
      m.apiGet.mockResolvedValue({
        pages: [{ id: "p1", title: "Runbook", space_name: "Operations" }],
      });
      const onSelect = vi.fn();
      const user = userEvent.setup();
      show(<Picker mode={mode} onSelect={onSelect} />);
      if (mode === "tooltip" || mode === "trigger") {
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
        await user.click(screen.getByRole("button", { name: "Pick" }));
      }
      await user.click(await screen.findByRole("button", { name: /Runbook/ }));
      expect(onSelect).toHaveBeenCalledWith("p1");
      await waitFor(() =>
        expect(screen.queryByRole("button", { name: /Runbook/ })).toBeNull(),
      );
    },
  );
});

describe("FloatingChatDock bubbles", () => {
  it("marks a bubble with the other person's welcome effect unless the chat has a theme", () => {
    const direct = (id: string, theme_key: string | null) =>
      conv({
        id,
        kind: "direct",
        title: null,
        theme_key,
        participants: conv().participants.map((p) =>
          p.user.id === BOB.id
            ? {
                ...p,
                nickname: `Bob ${id}`,
                user: { ...BOB, welcome_effect: "rocket" } as ChatUser,
              }
            : p,
        ),
      });
    m.state.conversations = [direct("plain", null), direct("themed", "ocean")];
    m.state.minimizedIds = ["plain", "themed"];
    show(<FloatingChatDock />);

    const Icon = getChatHeaderTheme("rocket")!.Icon;
    const { container: icon } = render(<Icon />);
    const iconClass = [...icon.querySelector("svg")!.classList].find((c) =>
      c.startsWith("lucide-"),
    )!;
    const plain = screen.getByRole("button", { name: "Bob plain" });
    const themed = screen.getByRole("button", { name: "Bob themed" });
    expect(plain.querySelector(`.${iconClass}`)).not.toBeNull();
    expect(themed.querySelector(`.${iconClass}`)).toBeNull();
    fireEvent.click(plain);
    expect(m.openConversation).toHaveBeenCalledWith("plain");
  });
});

describe("MessengerTopBarButton desktop notifications", () => {
  const BLOCKED = "Desktop notifications are blocked in browser settings";
  const UNSUPPORTED = "Desktop notifications require HTTPS or localhost";

  async function openPopover() {
    const user = userEvent.setup();
    show(<MessengerTopBarButton />);
    await user.click(screen.getAllByRole("button")[0]!);
    await screen.findByPlaceholderText("Search conversations and people...");
    return user;
  }

  it.each([
    ["denied", BLOCKED],
    ["unsupported", UNSUPPORTED],
  ])("explains why toggling is %s", async (result, text) => {
    m.state.desktopNotifyEnabled = false;
    m.toggleDesktopNotify.mockResolvedValue(result);
    const user = await openPopover();
    await user.click(screen.getByRole("button", { name: "More actions" }));
    await user.click(
      await screen.findByRole("menuitem", {
        name: "Desktop notifications off",
      }),
    );
    await waitFor(() => expect(m.toast.info).toHaveBeenCalledWith(text));
  });

  it.each([
    ["granted", "success", undefined],
    ["denied", "info", BLOCKED],
    ["unsupported", "info", UNSUPPORTED],
  ] as const)("reports a request that ends %s", async (result, kind, text) => {
    m.state.desktopNotifyPermission = "default";
    m.requestDesktopNotify.mockResolvedValue(result);
    const user = await openPopover();
    await user.click(screen.getByRole("button", { name: "Allow" }));
    await waitFor(() => expect(m.toast[kind]).toHaveBeenCalledTimes(1));
    if (text) expect(m.toast[kind]).toHaveBeenCalledWith(text);
  });

  it("shows a dismissible hint when notifications are blocked", async () => {
    m.state.desktopNotifyPermission = "denied";
    const user = await openPopover();
    const hint = screen.getByText(BLOCKED);
    await user.click(
      within(hint.parentElement!).getByRole("button", { name: "Close" }),
    );
    expect(screen.queryByText(BLOCKED)).not.toBeInTheDocument();
  });

  it("points at HTTPS on an insecure address", async () => {
    const original = Object.getOwnPropertyDescriptor(window, "isSecureContext");
    Object.defineProperty(window, "isSecureContext", {
      configurable: true,
      value: false,
    });
    try {
      m.state.desktopNotifyPermission = "unsupported";
      await openPopover();
      expect(await screen.findByText(UNSUPPORTED)).toBeInTheDocument();
    } finally {
      if (original) Object.defineProperty(window, "isSecureContext", original);
      else delete (window as { isSecureContext?: boolean }).isSecureContext;
    }
  });
});
