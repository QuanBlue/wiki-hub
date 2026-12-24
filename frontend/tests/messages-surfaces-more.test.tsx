import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { FloatingChatWindow } from "@/components/messages/floating-chat-window";
import type { StreamEventListener } from "@/components/messages/messages-provider";
import { MessagesWorkspace } from "@/components/messages/messages-workspace";
import { LocaleProvider } from "@/lib/i18n/context";
import { CHAT_THEMES } from "@/lib/messages/chat-themes";
import type {
  ChatConversation,
  ChatMessage,
  ChatPinnedMessage,
  ChatPoll,
  ChatUser,
  Me,
} from "@/types/api";

const m = vi.hoisted(() => ({
  toast: { error: vi.fn(), success: vi.fn(), info: vi.fn() },
  api: {
    listMessages: vi.fn(),
    listPinnedMessages: vi.fn(),
    listConversationMedia: vi.fn(),
    listConversationLinks: vi.fn(),
    getConversation: vi.fn(),
    pinMessage: vi.fn(),
    unpinMessage: vi.fn(),
    togglePollVote: vi.fn(),
    addPollOption: vi.fn(),
    closePoll: vi.fn(),
    createPoll: vi.fn(),
    uploadGroupAvatar: vi.fn(),
    removeOrLeaveGroupMember: vi.fn(),
    updateParticipantNickname: vi.fn(),
    searchMessages: vi.fn(),
    searchChatUsers: vi.fn(),
  },
  provider: {
    markConversationRead: vi.fn(),
    toggleMute: vi.fn(),
    upsertConversation: vi.fn(),
    removeConversation: vi.fn(),
    toggleDesktopNotify: vi.fn(),
    requestDesktopNotify: vi.fn(),
    openDirectChat: vi.fn(),
    openConversation: vi.fn(),
    sendTyping: vi.fn(),
    setSoundEnabled: vi.fn(),
    setActiveWorkspaceConversationId: vi.fn(),
  },
  state: {} as Record<string, unknown>,
  listeners: new Set<StreamEventListener>(),
  nasMessage: null as unknown,
}));

vi.mock("next/navigation", () => ({
  usePathname: () => "/messages",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

vi.mock("sonner", () => ({ toast: m.toast }));

vi.mock("@/lib/messages/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/messages/api")>()),
  ...m.api,
}));

vi.mock("@/components/nas/nas-common", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/components/nas/nas-common")>()),
  useNasStatus: () => ({ enabled: true, can_use: true }),
}));

// The picker has its own tests; here only what happens to the message it sent.
vi.mock("@/components/nas/nas-chat-picker-dialog", () => ({
  NasChatPickerDialog: ({
    open,
    onCreated,
  }: {
    open: boolean;
    onCreated: (message: unknown) => void;
  }) =>
    open ? (
      <button type="button" onClick={() => onCreated(m.nasMessage)}>
        send NAS file
      </button>
    ) : null,
}));

const subscribeEvents = (listener: StreamEventListener) => {
  m.listeners.add(listener);
  return () => m.listeners.delete(listener);
};

vi.mock("@/components/messages/messages-provider", async (importOriginal) => ({
  ...(await importOriginal<
    typeof import("@/components/messages/messages-provider")
  >()),
  useMessages: () => ({
    chatEnabled: true,
    conversationsLoaded: true,
    typingByConversation: {},
    soundEnabled: true,
    desktopNotifyEnabled: true,
    desktopNotifyPermission: "granted",
    subscribeEvents,
    ...m.provider,
    ...m.state,
  }),
}));

function person(id: string, full_name: string, welcome_effect = ""): ChatUser {
  return {
    id,
    username: id,
    full_name,
    avatar_url: null,
    is_online: true,
    last_active_at: null,
    welcome_effect,
  } as ChatUser;
}
const ALICE = person("alice", "Alice Nguyen");
const BOB = person("bob", "Bob Tran");

function participant(
  user: ChatUser,
  overrides: Partial<ChatConversation["participants"][number]> = {},
) {
  return {
    user,
    role: "member" as const,
    nickname: null,
    joined_at: "2026-12-01T00:00:00Z",
    last_read_message_id: null,
    last_read_at: null,
    ...overrides,
  };
}

function conv(overrides: Partial<ChatConversation> = {}): ChatConversation {
  return {
    id: "c1",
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
    participants: [participant(ALICE, { role: "owner" }), participant(BOB)],
    ...overrides,
  };
}
const direct = (overrides: Partial<ChatConversation> = {}, effect = "") =>
  conv({
    kind: "direct",
    title: null,
    participants: [
      participant(ALICE),
      participant(person("bob", "Bob Tran", effect)),
    ],
    ...overrides,
  });

function message(
  id: string,
  overrides: Partial<ChatMessage> = {},
): ChatMessage {
  return {
    id,
    conversation_id: "c1",
    sender_id: ALICE.id,
    sender: ALICE,
    kind: "text",
    body: `Text ${id}`,
    system_event: null,
    reply_to_id: null,
    reply_to: null,
    shared_page: null,
    attachments: [],
    reactions: [],
    created_at: "2026-12-10T10:00:00Z",
    edited_at: null,
    deleted_at: null,
    ...overrides,
  };
}

const pinOf = (msg: ChatMessage): ChatPinnedMessage => ({
  id: `pin-${msg.id}`,
  conversation_id: "c1",
  message_id: msg.id,
  message: msg,
  pinned_by: ALICE,
  pinned_at: "2026-12-10T10:10:00Z",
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
    ],
    ...overrides,
  } as ChatPoll;
}

const emit = (event: Parameters<StreamEventListener>[0]) =>
  act(async () => {
    for (const listener of m.listeners) listener(event);
  });

const row = (id: string) =>
  document.querySelector<HTMLElement>(`[data-message-id="${id}"]`)!;

function showWindow(conversation: ChatConversation) {
  const onClose = vi.fn();
  const onActivate = vi.fn();
  const view = render(
    <LocaleProvider initialLocale="en">
      <FloatingChatWindow
        conversation={conversation}
        currentUserId={ALICE.id}
        onActivate={onActivate}
        onMinimize={vi.fn()}
        onClose={onClose}
      />
    </LocaleProvider>,
  );
  return { ...view, onClose, onActivate };
}

function showWorkspace(...conversations: ChatConversation[]) {
  m.state.conversations = conversations;
  return render(
    <LocaleProvider initialLocale="en">
      <MessagesWorkspace initialConversationId={conversations[0]!.id} />
    </LocaleProvider>,
  );
}

const card = (name: "list" | "chat" | "info") =>
  within(
    document.querySelector<HTMLElement>(`[data-workspace-card="${name}"]`)!,
  );

const ATTACHMENT = {
  id: "a1",
  message_id: "m1",
  filename: "notes.txt",
  content_type: "text/plain",
  size_bytes: 10,
  is_image: false,
  content_url: "/files/a1",
  created_at: "2026-12-10T10:00:00Z",
};

beforeEach(() => {
  vi.clearAllMocks();
  m.listeners.clear();
  m.state = {
    currentUser: { ...ALICE } as unknown as Me,
    conversations: [],
  };
  for (const fn of Object.values(m.api)) fn.mockReset().mockResolvedValue([]);
  for (const fn of Object.values(m.provider)) fn.mockReset();
  m.provider.toggleMute.mockResolvedValue(null);
  m.api.listMessages.mockResolvedValue({
    items: [message("m1")],
    has_more_before: false,
  });
});

const surfaces = [
  {
    name: "floating window",
    show: (c: ChatConversation) => void showWindow(c),
    dropTarget: "[data-chat-window-id]",
  },
  {
    name: "workspace",
    show: (c: ChatConversation) => void showWorkspace(c),
    dropTarget: '[data-workspace-card="chat"]',
  },
];

describe.each(surfaces)("$name", ({ show, dropTarget }) => {
  async function pickMenu(id: string, item: string) {
    const user = userEvent.setup();
    await user.click(
      within(row(id)).getByRole("button", { name: "More actions" }),
    );
    await user.click(await screen.findByRole("menuitem", { name: item }));
  }

  it("pins and unpins, and explains a failure", async () => {
    show(conv());
    await screen.findByText("Text m1");
    m.api.listPinnedMessages.mockResolvedValue([pinOf(message("m1"))]);
    await pickMenu("m1", "Pin message");
    expect(m.api.pinMessage).toHaveBeenCalledWith("m1");
    expect(await within(row("m1")).findByText("Pinned")).toBeInTheDocument();
    expect(await screen.findByText("View all")).toBeInTheDocument();

    m.api.unpinMessage.mockRejectedValueOnce(new Error("offline"));
    await pickMenu("m1", "Unpin");
    await waitFor(() => expect(m.toast.error).toHaveBeenCalledTimes(1));
    expect(within(row("m1")).getByText("Pinned")).toBeInTheDocument();

    m.api.listPinnedMessages.mockResolvedValue([]);
    await pickMenu("m1", "Unpin");
    await waitFor(() =>
      expect(within(row("m1")).queryByText("Pinned")).toBeNull(),
    );
    await waitFor(() => expect(screen.queryByText("View all")).toBeNull());
  });

  it("follows pins made by others", async () => {
    m.api.listMessages.mockResolvedValue({
      items: [message("m1"), message("m2")],
      has_more_before: false,
    });
    show(conv());
    await screen.findByText("Text m1");
    m.api.listPinnedMessages.mockResolvedValue([pinOf(message("m1"))]);
    await emit({
      type: "pin.updated",
      conversation_id: "c1",
      message_id: "m1",
      is_pinned: true,
    } as Parameters<StreamEventListener>[0]);
    expect(within(row("m1")).getByText("Pinned")).toBeInTheDocument();
    expect(within(row("m2")).queryByText("Pinned")).toBeNull();
    expect(await screen.findByText("View all")).toBeInTheDocument();
  });

  it("votes, adds an option and closes a poll", async () => {
    const withPoll = (p: Partial<ChatPoll>) =>
      message("m1", { body: "", poll: poll(p) });
    m.api.listMessages.mockResolvedValue({
      items: [withPoll({}), message("m2")],
      has_more_before: false,
    });
    m.api.togglePollVote.mockResolvedValue(withPoll({ total_votes: 1 }));
    m.api.addPollOption.mockResolvedValue(withPoll({ total_votes: 2 }));
    m.api.closePoll.mockResolvedValue(withPoll({ is_closed: true }));
    show(conv());

    fireEvent.click(await screen.findByRole("button", { name: /Pho/ }));
    expect(await screen.findByText("1 vote")).toBeInTheDocument();
    expect(m.api.togglePollVote).toHaveBeenCalledWith("poll-1", "o1");

    fireEvent.change(screen.getByLabelText("Add an option..."), {
      target: { value: "Pizza" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Add option" }));
    expect(await screen.findByText("2 votes")).toBeInTheDocument();
    expect(m.api.addPollOption).toHaveBeenCalledWith("poll-1", "Pizza");

    fireEvent.click(screen.getByRole("button", { name: "Close poll" }));
    expect(await screen.findByText("Poll closed")).toBeInTheDocument();
    expect(screen.getByText("Text m2")).toBeInTheDocument();
    expect(m.toast.error).not.toHaveBeenCalled();
  });

  it("leaves the poll as it was when an update fails", async () => {
    m.api.listMessages.mockResolvedValue({
      items: [message("m1", { body: "", poll: poll() })],
      has_more_before: false,
    });
    for (const fn of [
      m.api.togglePollVote,
      m.api.addPollOption,
      m.api.closePoll,
    ]) {
      fn.mockRejectedValue(new Error("offline"));
    }
    show(conv());

    fireEvent.click(await screen.findByRole("button", { name: /Pho/ }));
    await waitFor(() => expect(m.toast.error).toHaveBeenCalledTimes(1));
    fireEvent.change(screen.getByLabelText("Add an option..."), {
      target: { value: "Pizza" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Add option" }));
    await waitFor(() => expect(m.toast.error).toHaveBeenCalledTimes(2));
    expect(screen.getByLabelText("Add an option...")).toHaveValue("Pizza");
    fireEvent.click(screen.getByRole("button", { name: "Close poll" }));
    await waitFor(() => expect(m.toast.error).toHaveBeenCalledTimes(3));
    expect(screen.getByText("0 votes")).toBeInTheDocument();
    expect(screen.queryByText("Poll closed")).toBeNull();
  });

  it("attaches files dropped anywhere on it, but not dragged text", async () => {
    show(conv());
    await screen.findByText("Text m1");
    const target = document.querySelector(dropTarget)!;
    const HINT = "Drop files to attach";
    const files = [new File(["x"], "notes.txt")];
    const text = { dataTransfer: { files: [], types: ["text/plain"] } };
    // A browser that does not say what is dragged gets the benefit of the doubt.
    const unknown = { dataTransfer: { files: [], types: [] } };
    const silent = { dataTransfer: { files: [] } };
    const drag = { dataTransfer: { files: [], types: ["Files"] } };

    fireEvent.dragEnter(target);
    fireEvent.dragEnter(target, text);
    fireEvent.dragOver(target, text);
    fireEvent.drop(target, text);
    expect(screen.queryByText(HINT)).toBeNull();

    fireEvent.dragEnter(target, silent);
    expect(screen.getByText(HINT)).toBeInTheDocument();
    fireEvent.dragLeave(target);
    fireEvent.dragEnter(target, unknown);
    fireEvent.dragEnter(target, drag);
    fireEvent.dragLeave(target);
    expect(screen.getByText(HINT)).toBeInTheDocument();
    expect(screen.getByText("Up to 5 MB per file")).toBeInTheDocument();
    fireEvent.dragLeave(target);
    expect(screen.queryByText(HINT)).toBeNull();

    fireEvent.dragOver(target, drag);
    expect(screen.getByText(HINT)).toBeInTheDocument();
    fireEvent.drop(target, { dataTransfer: { files, types: ["Files"] } });
    expect(screen.queryByText(HINT)).toBeNull();
    expect(screen.getByText("notes.txt")).toBeInTheDocument();
  });

  it("refuses files while a message is being edited", async () => {
    show(conv());
    await screen.findByText("Text m1");
    await pickMenu("m1", "Edit");
    expect(await screen.findByText("Editing message")).toBeInTheDocument();
    const target = document.querySelector(dropTarget)!;
    const data = {
      dataTransfer: { files: [new File(["x"], "notes.txt")], types: ["Files"] },
    };
    fireEvent.dragEnter(target, data);
    fireEvent.dragOver(target, data);
    expect(screen.queryByText("Drop files to attach")).toBeNull();
    fireEvent.drop(target, data);
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByText("notes.txt")).toBeNull();
  });

  it("shows a poll and a NAS file it sent once, even if the stream was faster", async () => {
    const user = userEvent.setup();
    show(conv());
    await screen.findByText("Text m1");
    const composerMenu = async (name: RegExp | string) => {
      const box = screen.getByRole("textbox", { name: "Aa" });
      const composer = box.closest<HTMLElement>(".relative.z-10")!;
      await user.click(
        within(composer).getByRole("button", { name: "More actions" }),
      );
      await user.click(await screen.findByRole("button", { name }));
    };

    const pollMessage = message("m-poll", { body: "", poll: poll() });
    let answer!: (message: ChatMessage) => void;
    m.api.createPoll.mockReturnValue(
      new Promise<ChatMessage>((resolve) => (answer = resolve)),
    );
    await composerMenu("Create a poll");
    fireEvent.change(await screen.findByLabelText("Question"), {
      target: { value: "Lunch?" },
    });
    fireEvent.change(screen.getByLabelText("Option 1"), {
      target: { value: "Pho" },
    });
    fireEvent.change(screen.getByLabelText("Option 2"), {
      target: { value: "Pie" },
    });
    await user.click(screen.getByRole("button", { name: "Create poll" }));
    await emit({
      type: "message.new",
      conversation_id: "c1",
      message: pollMessage,
    });
    await act(async () => answer(pollMessage));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.getAllByText("Lunch?")).toHaveLength(1);

    m.nasMessage = message("m-nas", { body: "From my NAS" });
    await composerMenu(/NAS/);
    const send = await screen.findByText("send NAS file");
    fireEvent.click(send);
    fireEvent.click(send);
    expect(screen.getAllByText("From my NAS")).toHaveLength(1);
  });

  it("opens and closes the forward dialog", async () => {
    show(conv());
    await screen.findByText("Text m1");
    await pickMenu("m1", "Forward");
    const dialog = await screen.findByRole("dialog", {
      name: "Forward message",
    });
    expect(within(dialog).getByText("Text m1")).toBeInTheDocument();
    fireEvent.click(
      within(dialog).getAllByRole("button", { name: "Close" })[0]!,
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("marks the chat read when an attachment is opened", async () => {
    m.api.listMessages.mockResolvedValue({
      items: [
        message("m1", {
          sender_id: "bob",
          sender: BOB,
          attachments: [ATTACHMENT],
        }),
      ],
      has_more_before: false,
    });
    show(conv());
    const link = await waitFor(() => within(row("m1")).getByText("notes.txt"));
    link.closest("a")!.addEventListener("click", (e) => e.preventDefault());
    m.provider.markConversationRead.mockClear();
    fireEvent.click(link);
    expect(m.provider.markConversationRead).toHaveBeenCalledWith("c1", "m1");
  });

  it("does not mark an already read chat again", async () => {
    m.api.listMessages.mockResolvedValue({
      items: [message("m1", { attachments: [ATTACHMENT] })],
      has_more_before: false,
    });
    show(
      conv({
        participants: [
          participant(ALICE, { role: "owner", last_read_message_id: "m1" }),
          participant(BOB),
        ],
      }),
    );
    const link = await waitFor(() => within(row("m1")).getByText("notes.txt"));
    link.closest("a")!.addEventListener("click", (e) => e.preventDefault());
    m.provider.markConversationRead.mockClear();
    fireEvent.click(link);
    expect(m.provider.markConversationRead).not.toHaveBeenCalled();
  });

  const lightTheme = CHAT_THEMES.find((t) => t.headerTextLight)!.key;
  const darkTheme = CHAT_THEMES.find((t) => !t.headerTextLight)!.key;
  it.each<[string, () => ChatConversation, RegExp]>([
    ["a light theme", () => direct({ theme_key: lightTheme }), /text-zinc-900/],
    ["a dark theme", () => direct({ theme_key: darkTheme }), /text-white/],
    ["a light welcome effect", () => direct({}, "kawaii"), /text-zinc-900/],
    ["a dark welcome effect", () => direct({}, "rocket"), /text-white/],
    [
      "a light theme on a group with a photo",
      () => conv({ theme_key: lightTheme, avatar_url: "/a.png" }),
      /text-zinc-900/,
    ],
    [
      "a dark theme on a group with a photo",
      () => conv({ theme_key: darkTheme, avatar_url: "/a.png" }),
      /text-white/,
    ],
    ["no theme", () => conv(), /wh-chat-accent-text/],
  ])("keeps header buttons readable on %s", async (_name, make, ink) => {
    show(make());
    await screen.findByText("Text m1");
    const search = screen.getByRole("button", {
      name: "Search in conversation",
    });
    expect(search.className).toMatch(ink);
    fireEvent.click(search);
    expect(
      screen.getByPlaceholderText("Search messages in this conversation..."),
    ).toBeInTheDocument();
    expect(search.className).toMatch(ink);
  });
});

describe("floating window settings menu", () => {
  async function menu(item: string | RegExp) {
    const user = userEvent.setup();
    await user.click(
      screen.getByRole("button", { name: "Conversation settings" }),
    );
    await user.click(await screen.findByRole("menuitem", { name: item }));
    return user;
  }

  it.each([
    ["Nicknames", "Nicknames"],
    ["Rename group", "Rename group"],
    ["Add people to group", "Add people to group"],
  ])("opens %s", async (item, title) => {
    showWindow(conv());
    await menu(item);
    expect(
      await screen.findByRole("dialog", { name: title }),
    ).toBeInTheDocument();
  });

  it("goes from the member list to adding people", async () => {
    showWindow(conv());
    const user = await menu("View members");
    await user.click(
      await screen.findByRole("button", { name: "Add people to group" }),
    );
    expect(
      await screen.findByRole("dialog", { name: "Add people to group" }),
    ).toBeInTheDocument();
  });

  it("goes to a pinned message and unpins, from the bar and from the list", async () => {
    const pinned = message("p1", { body: "Read me", is_pinned: true });
    m.api.listPinnedMessages.mockResolvedValue([pinOf(pinned)]);
    m.api.listMessages.mockImplementation(async (_id, page) => ({
      items: [page.around ? pinned : message("m1")],
      has_more_before: false,
    }));
    showWindow(conv());
    await screen.findByText("Text m1");
    fireEvent.click(await screen.findByRole("button", { name: "Read me" }));
    await waitFor(() => expect(row("p1")).toBeInTheDocument());
    expect(m.api.listMessages).toHaveBeenLastCalledWith("c1", {
      around: "p1",
      limit: 40,
    });
    fireEvent.click(screen.getAllByRole("button", { name: "Unpin" })[0]!);
    await waitFor(() =>
      expect(m.api.unpinMessage).toHaveBeenCalledExactlyOnceWith("p1"),
    );

    fireEvent.click(screen.getByRole("button", { name: "View all" }));
    const list = { name: /Pinned messages/ };
    const dialog = within(await screen.findByRole("dialog", list));
    fireEvent.click(dialog.getByRole("button", { name: "Unpin" }));
    await waitFor(() => expect(m.api.unpinMessage).toHaveBeenCalledTimes(2));
    fireEvent.click(dialog.getByRole("button", { name: /Read me/ }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(row("p1").querySelector(".ring-ring")).not.toBeNull();

    await menu(/Pinned messages/);
    expect(await screen.findByRole("dialog", list)).toBeInTheDocument();
  });

  it("sets its header in monospace under a terminal-style welcome effect", async () => {
    const { container } = showWindow(direct({}, "hacker"));
    await screen.findByText("Text m1");
    expect(container.querySelector("header")).toHaveClass("font-mono");
  });

  it("mutes for a while, for good, and unmutes", async () => {
    vi.spyOn(Date, "now").mockReturnValue(Date.UTC(2026, 11, 10, 10));
    const view = showWindow(conv());
    for (const [label, until] of [
      ["For 15 minutes", "2026-12-10T10:15:00.000Z"],
      ["For 1 hour", "2026-12-10T11:00:00.000Z"],
      ["For 8 hours", "2026-12-10T18:00:00.000Z"],
      ["For 24 hours", "2026-12-11T10:00:00.000Z"],
      ["Until I turn it back on", "9999-12-31T00:00:00.000Z"],
    ]) {
      await menu("Mute notifications");
      const item = await screen.findByRole("menuitem", { name: label });
      item.focus();
      fireEvent.keyDown(item, { key: "Enter" });
      await waitFor(() =>
        expect(m.provider.toggleMute).toHaveBeenLastCalledWith("c1", until),
      );
      await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
    }
    view.unmount();

    m.provider.toggleMute.mockRejectedValueOnce(new Error("offline"));
    showWindow(conv({ is_muted: true }));
    await menu("Unmute notifications");
    expect(m.provider.toggleMute).toHaveBeenLastCalledWith("c1", null);
    await waitFor(() => expect(m.toast.error).toHaveBeenCalledTimes(1));
  });

  it("changes the group photo", async () => {
    const updated = conv({ avatar_url: "/new.png" });
    m.api.uploadGroupAvatar.mockResolvedValueOnce(updated);
    const { container } = showWindow(conv());
    const input = container.querySelector<HTMLInputElement>(
      'input[accept^="image/jpeg"]',
    )!;
    const chooser = vi.spyOn(input, "click");
    await menu("Change group photo");
    expect(chooser).toHaveBeenCalledTimes(1);

    const file = new File(["x"], "a.png", { type: "image/png" });
    fireEvent.change(input, { target: { files: [file] } });
    await waitFor(() =>
      expect(m.provider.upsertConversation).toHaveBeenCalledWith(updated),
    );
    expect(m.api.uploadGroupAvatar).toHaveBeenCalledWith("c1", file);

    m.api.uploadGroupAvatar.mockRejectedValueOnce(new Error("offline"));
    fireEvent.change(input, { target: { files: [file] } });
    await waitFor(() => expect(m.toast.error).toHaveBeenCalledTimes(1));
    expect(m.provider.upsertConversation).toHaveBeenCalledTimes(1);
  });

  it("leaves the group only after confirmation, and stays when that fails", async () => {
    const { onClose } = showWindow(conv());
    const user = await menu("Leave group");
    let dialog = await screen.findByRole("alertdialog");
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(m.api.removeOrLeaveGroupMember).not.toHaveBeenCalled();

    m.api.removeOrLeaveGroupMember.mockRejectedValueOnce(new Error("offline"));
    await menu("Leave group");
    dialog = await screen.findByRole("alertdialog");
    await user.click(
      within(dialog).getByRole("button", { name: "Leave group" }),
    );
    await waitFor(() => expect(m.toast.error).toHaveBeenCalledTimes(1));
    expect(onClose).not.toHaveBeenCalled();

    await user.click(
      within(dialog).getByRole("button", { name: "Leave group" }),
    );
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(m.api.removeOrLeaveGroupMember).toHaveBeenLastCalledWith(
      "c1",
      "alice",
    );
    expect(m.provider.removeConversation).toHaveBeenCalledWith("c1");
  });

  it("removes a member from the member list after confirmation", async () => {
    showWindow(conv());
    const ask = async () => {
      const user = await menu("View members");
      await user.click(
        await screen.findByRole("button", { name: "Remove member" }),
      );
      await screen.findByText(/Remove Bob Tran from this group/);
      return user;
    };
    let user = await ask();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(m.api.removeOrLeaveGroupMember).not.toHaveBeenCalled();

    user = await ask();
    m.api.removeOrLeaveGroupMember.mockRejectedValueOnce(new Error("offline"));
    await user.click(screen.getByRole("button", { name: "Remove member" }));
    await waitFor(() => expect(m.toast.error).toHaveBeenCalledTimes(1));
    expect(m.provider.upsertConversation).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Remove member" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(m.api.removeOrLeaveGroupMember).toHaveBeenLastCalledWith(
      "c1",
      "bob",
    );
    const [updated] = m.provider.upsertConversation.mock.lastCall!;
    expect(
      (updated as ChatConversation).participants.map((p) => p.user.id),
    ).toEqual(["alice"]);
  });
});

describe("workspace", () => {
  const openInList = (name: string | RegExp) =>
    fireEvent.click(card("list").getByRole("button", { name }));

  it("shows nothing of a chat that answers after another one was opened", async () => {
    let answerMessages!: (page: unknown) => void;
    let answerMedia!: (items: unknown[]) => void;
    const lateMessages = new Promise((resolve) => (answerMessages = resolve));
    const lateMedia = new Promise((resolve) => (answerMedia = resolve));
    m.api.listMessages.mockImplementation((id) =>
      id === "c1"
        ? lateMessages
        : Promise.resolve({
            items: [message("m2", { conversation_id: "c2" })],
            has_more_before: false,
          }),
    );
    m.api.listConversationMedia.mockImplementation((id) =>
      id === "c1" ? lateMedia : Promise.resolve([]),
    );
    showWorkspace(conv(), conv({ id: "c2", title: "Ops" }));
    await waitFor(() => expect(m.api.listMessages).toHaveBeenCalled());
    fireEvent.click(card("info").getByRole("button", { name: "Files" }));
    openInList(/Ops/);
    expect(await screen.findByText("Text m2")).toBeInTheDocument();
    await act(async () => {
      answerMessages({ items: [message("m1")], has_more_before: true });
      answerMedia([ATTACHMENT]);
    });
    expect(screen.getByText("Text m2")).toBeInTheDocument();
    expect(screen.queryByText("Text m1")).toBeNull();
    expect(screen.queryByText("notes.txt")).toBeNull();
    expect(
      screen.queryByRole("button", { name: "Load older messages" }),
    ).toBeNull();
  });

  it("loads nothing when it is left at once", async () => {
    const { unmount } = showWorkspace(conv());
    unmount();
    await act(async () => {});
    expect(m.api.listMessages).not.toHaveBeenCalled();
  });

  it("ignores search results that arrive after the search changed", async () => {
    let answer!: (hits: unknown[]) => void;
    m.api.searchMessages.mockReturnValue(
      new Promise((resolve) => (answer = resolve)),
    );
    showWorkspace(conv());
    const box = card("list").getByRole("searchbox");
    fireEvent.change(box, { target: { value: "needle" } });
    await waitFor(() => expect(m.api.searchMessages).toHaveBeenCalled());
    fireEvent.change(box, { target: { value: "thread" } });
    await act(async () =>
      answer([
        {
          message: message("old", { body: "Old needle" }),
          conversation_id: "c1",
          conversation_title: "Design Guild",
        },
      ]),
    );
    expect(screen.queryByText("Old needle")).toBeNull();
  });

  it("finds a chat by a member's nickname", async () => {
    showWorkspace(
      conv({
        participants: [
          participant(ALICE),
          participant(BOB, { nickname: "Captain" }),
        ],
      }),
      conv({ id: "c2", title: "Ops" }),
    );
    fireEvent.change(card("list").getByRole("searchbox"), {
      target: { value: "captain" },
    });
    expect(
      card("list").getByRole("button", { name: /Design Guild/ }),
    ).toBeInTheDocument();
    expect(card("list").queryByRole("button", { name: /Ops/ })).toBeNull();
  });

  it("sets the name in monospace under a terminal-style welcome effect", async () => {
    showWorkspace(direct({}, "hacker"), direct({ id: "c2" }, "phoenix"));
    expect(
      await card("chat").findByRole("heading", { name: "Bob Tran" }),
    ).toHaveClass("font-mono");
  });

  it("starts renaming an unnamed group from an empty name", async () => {
    showWorkspace(conv({ title: null }));
    fireEvent.click(card("info").getByRole("button", { name: "Rename group" }));
    expect(
      card("info")
        .getByRole("button", { name: "Save" })
        .parentElement!.querySelector("input"),
    ).toHaveValue("");
  });

  it("opens the pinned messages, goes to one and unpins from the bar and the dialog", async () => {
    const pinned = message("p1", { body: "Read me", is_pinned: true });
    m.api.listPinnedMessages.mockResolvedValue([pinOf(pinned)]);
    m.api.listMessages.mockImplementation(async (_id, page) => ({
      items: [page.around ? pinned : message("m1")],
      has_more_before: false,
    }));
    showWorkspace(conv());
    const chat = card("chat");
    fireEvent.click(await chat.findByText("Read me"));
    await waitFor(() => expect(row("p1")).toBeInTheDocument());
    expect(m.api.listMessages).toHaveBeenLastCalledWith("c1", {
      around: "p1",
      limit: 40,
    });
    fireEvent.click(chat.getAllByRole("button", { name: "Unpin" })[0]!);
    await waitFor(() =>
      expect(m.api.unpinMessage).toHaveBeenCalledExactlyOnceWith("p1"),
    );

    fireEvent.click(chat.getByRole("button", { name: /View/ }));
    const openDialog = () =>
      screen.findByRole("dialog", { name: /Pinned messages/ });
    const dialog = within(await openDialog());
    fireEvent.click(dialog.getByRole("button", { name: "Unpin" }));
    await waitFor(() => expect(m.api.unpinMessage).toHaveBeenCalledTimes(2));
    fireEvent.click(dialog.getByRole("button", { name: /Read me/ }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(row("p1")).toBeInTheDocument();

    fireEvent.click(
      card("info").getByRole("button", { name: /Pinned messages/ }),
    );
    expect(await openDialog()).toBeInTheDocument();
  });

  it.each([
    ["default", "Get Windows/desktop popups for new messages"],
    ["denied", "Desktop notifications are blocked in browser settings"],
  ])("hides the %s notification hint once dismissed", (permission, text) => {
    m.state.desktopNotifyPermission = permission;
    showWorkspace(conv());
    const hint = card("list").getByText(text);
    fireEvent.click(
      within(hint.parentElement!).getByRole("button", { name: "Close" }),
    );
    expect(card("list").queryByText(text)).toBeNull();
  });

  describe("a search hit in another chat", () => {
    const OLD = message("old", { conversation_id: "c2", body: "Old needle" });
    const newest = (id: string) => ({
      items: [message("new", { conversation_id: id, body: `Newest in ${id}` })],
      has_more_before: false,
    });
    async function openHit() {
      m.api.searchMessages.mockResolvedValue([
        { message: OLD, conversation_id: "c2", conversation_title: "Ops" },
      ]);
      showWorkspace(conv(), conv({ id: "c2", title: "Ops" }));
      await screen.findByText("Newest in c1");
      fireEvent.change(card("list").getByRole("searchbox"), {
        target: { value: "needle" },
      });
      fireEvent.click(await card("list").findByText("Old needle"));
    }

    it("opens the chat at that message", async () => {
      m.api.listMessages.mockImplementation(async (id, page) =>
        page.around ? { items: [OLD], has_more_before: true } : newest(id),
      );
      await openHit();
      await waitFor(() => expect(row("old")).toBeInTheDocument());
      expect(m.api.listMessages).toHaveBeenLastCalledWith("c2", {
        around: "old",
        limit: 40,
      });
      expect(screen.queryByText("Newest in c2")).toBeNull();
      expect(m.provider.markConversationRead).toHaveBeenLastCalledWith("c2");
    });

    it("opens the chat at its end when the message is gone", async () => {
      m.api.listMessages.mockImplementation(async (id, page) => {
        if (page.around) throw new Error("not found");
        return newest(id);
      });
      await openHit();
      expect(await screen.findByText("Newest in c2")).toBeInTheDocument();
    });
  });

  it("says when notifications could not be muted", async () => {
    m.provider.toggleMute.mockRejectedValue(new Error("offline"));
    showWorkspace(conv({ is_muted: true }));
    const user = userEvent.setup();
    await user.click(card("info").getByRole("button", { name: "Unmute notifications" }));
    await user.click(await screen.findByRole("menuitem", { name: "Unmute notifications" }));
    await waitFor(() =>
      expect(m.toast.error).toHaveBeenCalledWith(
        "Could not update notification settings",
      ),
    );
  });

  const BLOCKED = "Desktop notifications are blocked in browser settings";
  const UNSUPPORTED = "Desktop notifications require HTTPS or localhost";

  it.each([
    ["denied", BLOCKED],
    ["unsupported", UNSUPPORTED],
  ])("explains why toggling notifications is %s", async (result, text) => {
    const user = userEvent.setup();
    m.state.desktopNotifyEnabled = false;
    m.provider.toggleDesktopNotify.mockResolvedValue(result);
    showWorkspace(conv());
    await user.click(
      card("list").getByRole("button", { name: "More actions" }),
    );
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
  ] as const)(
    "reports a permission request that ends %s",
    async (result, kind, text) => {
      m.state.desktopNotifyPermission = "default";
      m.provider.requestDesktopNotify.mockResolvedValue(result);
      showWorkspace(conv());
      fireEvent.click(screen.getByRole("button", { name: "Allow" }));
      await waitFor(() => expect(m.toast[kind]).toHaveBeenCalledTimes(1));
      if (text) expect(m.toast[kind]).toHaveBeenCalledWith(text);
    },
  );

  it("points at HTTPS on an insecure address", async () => {
    const original = Object.getOwnPropertyDescriptor(window, "isSecureContext");
    Object.defineProperty(window, "isSecureContext", {
      configurable: true,
      value: false,
    });
    try {
      m.state.desktopNotifyPermission = "unsupported";
      showWorkspace(conv());
      expect(await screen.findByText(UNSUPPORTED)).toBeInTheDocument();
    } finally {
      if (original) Object.defineProperty(window, "isSecureContext", original);
      else delete (window as { isSecureContext?: boolean }).isSecureContext;
    }
  });

  it("shows in the list who has read my last message", () => {
    const mine = (id: string, last_read_at: string | null) =>
      direct({
        id,
        last_message: message(`last-${id}`),
        participants: [
          participant(ALICE),
          participant(BOB, { nickname: `Bob ${id}`, last_read_at }),
        ],
      });
    showWorkspace(
      mine("read", "2026-12-10T10:00:00Z"),
      mine("unread", "2026-12-10T09:59:59Z"),
      mine("never", null),
    );
    const avatars = (id: string) =>
      within(
        card("list").getByRole("button", { name: new RegExp(`Bob ${id}`) }),
      ).getAllByText("BT").length;
    expect(avatars("unread")).toBe(1);
    expect(avatars("never")).toBe(1);
    expect(avatars("read")).toBe(2);
  });

  it("folds each section of the info panel", async () => {
    showWorkspace(conv({ pinned_count: 3 }));
    await screen.findByText("Text m1");
    const info = card("info");
    expect(
      info.getByRole("button", { name: /Pinned messages/ }),
    ).toHaveTextContent("3");
    for (const [heading, content] of [
      ["Chat info", /Pinned messages/],
      ["Customize chat", "Change theme"],
      ["Members (2)", "Leave group"],
      ["Media, files & links", "Files"],
    ] as const) {
      const toggle = info.getByRole("button", { name: heading });
      expect(info.getByRole("button", { name: content })).toBeInTheDocument();
      fireEvent.click(toggle);
      expect(info.queryByRole("button", { name: content })).toBeNull();
      fireEvent.click(toggle);
      expect(info.getByRole("button", { name: content })).toBeInTheDocument();
    }
  });

  it("starts a search in the chat from the info panel", async () => {
    showWorkspace(conv());
    fireEvent.click(
      card("chat").getByRole("button", { name: "Conversation info" }),
    );
    fireEvent.click(card("info").getByRole("button", { name: "Search" }));
    expect(
      card("chat").getByPlaceholderText(
        "Search messages in this conversation...",
      ),
    ).toBeInTheDocument();
    expect(
      document.querySelector('[data-workspace-card="chat"]'),
    ).not.toHaveClass("hidden");
  });

  it("keeps the files already listed when refreshing them fails", async () => {
    m.api.listConversationMedia.mockImplementation(async (_id, kind) =>
      kind === "files" ? [ATTACHMENT] : [],
    );
    showWorkspace(conv());
    await screen.findByText("Text m1");
    m.api.listConversationMedia
      .mockReset()
      .mockRejectedValue(new Error("offline"));
    fireEvent.click(card("info").getByRole("button", { name: "Files" }));
    expect(await card("info").findByText("notes.txt")).toBeInTheDocument();
    await act(async () => {});
    expect(m.api.listConversationMedia).toHaveBeenCalledWith(
      "c1",
      "files",
      40,
      0,
    );
    expect(card("info").getByText("notes.txt")).toBeInTheDocument();
  });

  it("saves a nickname", async () => {
    const updated = conv({ title: "Renamed" });
    m.api.updateParticipantNickname.mockResolvedValue(updated);
    showWorkspace(conv());
    fireEvent.click(card("info").getByRole("button", { name: "Nicknames" }));
    fireEvent.click(
      await screen.findByRole("button", { name: "Edit nickname for Bob Tran" }),
    );
    const input = screen.getByRole("textbox", {
      name: "Nickname for Bob Tran",
    });
    fireEvent.change(input, { target: { value: "Bobby" } });
    fireEvent.keyDown(input, { key: "Enter" });
    await waitFor(() =>
      expect(m.provider.upsertConversation).toHaveBeenCalledWith(updated),
    );
    expect(m.api.updateParticipantNickname).toHaveBeenCalledWith(
      "c1",
      "bob",
      "Bobby",
    );
  });
});
