import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRef, type ComponentProps } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  MessageComposer,
  type MessageComposerHandle,
} from "@/components/messages/message-composer";
import {
  isEmojiOnlyMessage,
  MessageTimeline,
} from "@/components/messages/message-timeline";
import { ChatMessageMarkdown } from "@/components/messages/chat-message-markdown";
import { LocaleProvider } from "@/lib/i18n/context";
import { CHAT_THEMES } from "@/lib/messages/chat-themes";
import type { ChatConversation, ChatMessage, ChatUser } from "@/types/api";

const m = vi.hoisted(() => ({
  nasStatus: null as { enabled: boolean; can_use: boolean } | null,
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("sonner", () => ({
  toast: { success: m.toastSuccess, error: m.toastError },
}));

vi.mock("@/components/nas/nas-common", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/components/nas/nas-common")>()),
  useNasStatus: () => m.nasStatus,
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

function message(overrides: Partial<ChatMessage> = {}): ChatMessage {
  return {
    id: "m-1",
    conversation_id: "c1",
    sender_id: BOB.id,
    sender: BOB,
    kind: "text",
    body: "Hello",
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

const PAGE = {
  id: "p1",
  accessible: true,
  title: "Runbook",
  slug: "runbook",
  space_key: "OPS",
  space_name: "Operations",
  excerpt: null,
};
const NAS: NonNullable<ChatMessage["nas_share"]> = {
  grant_id: "g1",
  item_id: "i1",
  accessible: true,
  state: "ok",
  name: "plans.pdf",
  is_dir: false,
  size_bytes: 10,
  content_type: "application/pdf",
  owner_name: "Bob Tran",
  permission: "view",
  expires_at: null,
  is_owner: false,
};
function attachment(id: string, is_image: boolean) {
  return {
    id,
    message_id: "m-1",
    filename: is_image ? `${id}.png` : `${id}.txt`,
    content_type: is_image ? "image/png" : "text/plain",
    size_bytes: 10,
    is_image,
    content_url: `/files/${id}`,
    created_at: "2026-12-10T10:00:00Z",
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  m.nasStatus = null;
});

describe("MessageComposer", () => {
  function compose(
    props: Partial<ComponentProps<typeof MessageComposer>> = {},
  ) {
    const handlers = {
      onSend: vi.fn().mockResolvedValue(undefined),
      onSaveEdit: vi.fn().mockResolvedValue(undefined),
      onCancelReplyOrEdit: vi.fn(),
      onShareFromNas: vi.fn(),
    };
    const ref = createRef<MessageComposerHandle>();
    const view = render(
      <LocaleProvider initialLocale="en">
        <MessageComposer
          ref={ref}
          participants={[ALICE, BOB, CHARLIE]}
          currentUserId={ALICE.id}
          conversationKind="group"
          {...handlers}
          {...props}
        />
      </LocaleProvider>,
    );
    const box = screen.getByRole("textbox", {
      name: "Aa",
    }) as HTMLTextAreaElement;
    return {
      ...handlers,
      ...view,
      ref,
      box,
      root: view.container.firstElementChild!,
    };
  }
  const type = (box: HTMLTextAreaElement, value: string) =>
    fireEvent.change(box, {
      target: {
        value,
        selectionStart: value.length,
        selectionEnd: value.length,
      },
    });
  const chosen = () =>
    screen
      .getAllByRole("option")
      .filter((o) => o.getAttribute("aria-selected") === "true")
      .map((o) => o.textContent);

  it("walks the mention list with the arrow keys, wrapping at both ends", () => {
    const { box } = compose();
    type(box, "hi @");
    expect(chosen()).toEqual([expect.stringContaining("All members")]);
    fireEvent.keyDown(box, { key: "ArrowUp" });
    expect(chosen()).toEqual([expect.stringContaining("@charlie")]);
    fireEvent.keyDown(box, { key: "ArrowDown" });
    expect(chosen()).toEqual([expect.stringContaining("All members")]);
    fireEvent.keyDown(box, { key: "ArrowDown" });
    expect(chosen()).toEqual([expect.stringContaining("Bob Tran")]);
    fireEvent.keyDown(box, { key: "Tab" });
    expect(box).toHaveValue("hi @bob ");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  it("closes the mention list with Escape without losing the reply", () => {
    const { box, onCancelReplyOrEdit } = compose({ replyTo: message() });
    type(box, "@");
    fireEvent.keyDown(box, { key: "Escape" });
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(onCancelReplyOrEdit).not.toHaveBeenCalled();
    fireEvent.keyDown(box, { key: "Escape" });
    expect(onCancelReplyOrEdit).toHaveBeenCalledTimes(1);
  });

  it("reopens the mention list when the caret moves back into the name", () => {
    const { box } = compose();
    type(box, "@bo there");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    box.setSelectionRange(3, 3);
    fireEvent.keyUp(box, { key: "ArrowLeft" });
    expect(chosen()).toEqual([expect.stringContaining("Bob Tran")]);
  });

  it.each([
    ["a NAS file", { nas_share: NAS }, /plans\.pdf/],
    ["a shared page", { shared_page: PAGE }, "Runbook"],
    [
      "a page without a title",
      { shared_page: { ...PAGE, title: null } },
      "Shared a Wiki page",
    ],
    ["an attachment", { attachments: [attachment("a", false)] }, "Attachment"],
  ])("quotes %s when replying to it", (_name, overrides, text) => {
    compose({ replyTo: message({ body: "", ...overrides }) });
    expect(screen.getByText("Replying to Bob Tran")).toBeInTheDocument();
    expect(screen.getByText(text)).toBeInTheDocument();
  });

  it("offers the NAS picker only to people who may share from a NAS", async () => {
    const user = userEvent.setup();
    m.nasStatus = { enabled: true, can_use: false };
    const first = compose();
    await user.click(screen.getByRole("button", { name: "More actions" }));
    expect(
      await screen.findByRole("button", { name: "Share a Wiki page" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /NAS/ })).toBeNull();
    first.unmount();

    m.nasStatus = { enabled: true, can_use: true };
    const { onShareFromNas } = compose();
    await user.click(screen.getByRole("button", { name: "More actions" }));
    await user.click(await screen.findByRole("button", { name: /NAS/ }));
    expect(onShareFromNas).toHaveBeenCalledTimes(1);
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: /NAS/ })).toBeNull(),
    );
  });

  it("opens the file chooser from the + menu while text is typed", async () => {
    const user = userEvent.setup();
    const { box, container } = compose();
    type(box, "see file");
    const chooser = vi.spyOn(
      container.querySelector<HTMLInputElement>('input[type="file"]')!,
      "click",
    );
    await user.click(screen.getByRole("button", { name: "More actions" }));
    const menu = await screen.findByRole("dialog");
    await user.click(
      within(menu).getByRole("button", { name: "Attach files or images" }),
    );
    expect(chooser).toHaveBeenCalledTimes(1);
  });

  it("puts an emoji at the caret and returns the caret behind it", async () => {
    const user = userEvent.setup();
    const { box } = compose();
    await user.type(box, "ab");
    box.setSelectionRange(1, 1);
    fireEvent.keyUp(box, { key: "Home" });
    await user.click(screen.getByRole("button", { name: "Insert emoji" }));
    await user.click(await screen.findByRole("button", { name: "thumbs up" }));
    expect(box).toHaveValue("a👍b");
    await waitFor(() => expect(box).toHaveFocus());
    await waitFor(() => expect(box.selectionStart).toBe(3));
  });

  it("appends an emoji when the box was never focused", async () => {
    const { box } = compose();
    fireEvent.click(screen.getByRole("button", { name: "Insert emoji" }));
    fireEvent.click(await screen.findByRole("button", { name: "thumbs up" }));
    expect(box).toHaveValue("👍");
  });

  it("does not take focus back when the + menu replaces the emoji picker", async () => {
    const user = userEvent.setup();
    const { box } = compose();
    await user.click(screen.getByRole("button", { name: "Insert emoji" }));
    await screen.findByRole("button", { name: "thumbs up" });
    await user.click(screen.getByRole("button", { name: "More actions" }));
    expect(
      await screen.findByRole("button", { name: "Share a Wiki page" }),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "thumbs up" })).toBeNull(),
    );
    expect(box).not.toHaveFocus();
  });

  it("takes dropped files but ignores dragged text", () => {
    const { root } = compose();
    const HINT = "Drop files to attach";
    fireEvent.dragEnter(root, {
      dataTransfer: { files: [], types: ["text/plain"] },
    });
    fireEvent.dragOver(root, {
      dataTransfer: { files: [], types: ["text/plain"] },
    });
    expect(screen.queryByText(HINT)).not.toBeInTheDocument();

    fireEvent.dragEnter(root, {
      dataTransfer: { files: [], types: ["Files"] },
    });
    fireEvent.dragEnter(root, {
      dataTransfer: { files: [], types: ["Files"] },
    });
    fireEvent.dragLeave(root);
    expect(screen.getByText(HINT)).toBeInTheDocument();
    fireEvent.dragLeave(root);
    expect(screen.queryByText(HINT)).not.toBeInTheDocument();

    fireEvent.dragOver(root, { dataTransfer: { files: [], types: ["Files"] } });
    fireEvent.drop(root, {
      dataTransfer: { files: [new File(["x"], "notes.txt")], types: ["Files"] },
    });
    expect(screen.queryByText(HINT)).not.toBeInTheDocument();
    expect(screen.getByText("notes.txt")).toBeInTheDocument();
  });

  it("leaves drops to the window when its own drop zone is off", () => {
    const { root, ref, box } = compose({ disableDropZone: true });
    const files = [new File(["x"], "notes.txt")];
    fireEvent.dragEnter(root, { dataTransfer: { files, types: ["Files"] } });
    fireEvent.dragLeave(root);
    fireEvent.drop(root, { dataTransfer: { files, types: ["Files"] } });
    expect(screen.queryByText("notes.txt")).not.toBeInTheDocument();
    act(() => ref.current!.addFiles(files));
    expect(screen.getByText("notes.txt")).toBeInTheDocument();
    act(() => ref.current!.focus());
    expect(box).toHaveFocus();
  });
});

describe("MessageComposer edge cases", () => {
  const handlers = () => ({
    onSend: vi.fn().mockResolvedValue(undefined),
    onSaveEdit: vi.fn().mockResolvedValue(undefined),
    onCancelReplyOrEdit: vi.fn(),
  });
  const ui = (props: ComponentProps<typeof MessageComposer>) => (
    <LocaleProvider initialLocale="en">
      <MessageComposer participants={[ALICE, BOB]} {...props} />
    </LocaleProvider>
  );
  const box = () => screen.getByRole<HTMLTextAreaElement>("textbox");
  afterEach(() => vi.unstubAllGlobals());

  it.each([
    ["nothing about what is dragged", undefined],
    ["no kinds of data", { files: [] }],
    ["the files", { files: [new File(["x"], "a.txt")], types: [] }],
  ])("offers to take a drag of which the browser tells %s", (_name, dataTransfer) => {
    const { container } = render(ui(handlers()));
    fireEvent.dragEnter(container.firstElementChild!, { dataTransfer });
    expect(screen.getByText("Drop files to attach")).toBeInTheDocument();
  });

  it("fits its box to the chat, and is not troubled by a size reported after it has gone", () => {
    const reports: (() => void)[] = [];
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(report: () => void) {
          reports.push(report);
        }
        observe() {}
        disconnect() {}
      },
    );
    const { container, unmount } = render(ui(handlers()));
    const input = box();
    Object.defineProperty(container, "clientHeight", { value: 200 });
    Object.defineProperty(input, "scrollHeight", { value: 500 });
    act(() => reports.forEach((report) => report()));
    expect(input.style.height).toBe("112px");

    unmount();
    expect(() => reports.forEach((report) => report())).not.toThrow();
    expect(input.style.height).toBe("112px");
  });

  it("still grows with the text in a browser that reports no sizes", () => {
    vi.stubGlobal("ResizeObserver", undefined);
    render(ui(handlers()));
    Object.defineProperty(box(), "scrollHeight", { value: 60 });
    fireEvent.change(box(), { target: { value: "one\ntwo" } });
    expect(box().style.height).toBe("60px");
  });

  it("sends once however often Enter is pressed", async () => {
    let sent!: () => void;
    const props = handlers();
    props.onSend.mockReturnValue(new Promise<void>((r) => (sent = r)));
    render(ui(props));
    fireEvent.change(box(), { target: { value: "hello" } });
    fireEvent.keyDown(box(), { key: "Enter" });
    fireEvent.keyDown(box(), { key: "Enter" });
    expect(props.onSend).toHaveBeenCalledTimes(1);
    await act(async () => sent());
    expect(box()).toHaveValue("");
  });

  it("does not save an edit that leaves nothing, even with files waiting", () => {
    const ref = createRef<MessageComposerHandle>();
    const props = { ...handlers(), ref };
    const { rerender } = render(ui(props));
    act(() => ref.current!.addFiles([new File(["x"], "notes.txt")]));
    rerender(ui({ ...props, editingMessage: message() }));
    expect(box()).toHaveValue("Hello");
    fireEvent.change(box(), { target: { value: "  " } });
    fireEvent.keyDown(box(), { key: "Enter" });
    expect(props.onSaveEdit).not.toHaveBeenCalled();
    expect(props.onSend).not.toHaveBeenCalled();
    expect(box()).toHaveValue("  ");
  });

  it.each<[string, Partial<ChatMessage>, string]>([
    ["nickname", {}, "Replying to Bobby"],
    [
      "username without a full name",
      { sender_id: CHARLIE.id, sender: CHARLIE },
      "Replying to charlie",
    ],
    ["nothing once gone", { sender_id: null, sender: null }, "Replying to"],
  ])("calls the person replied to by %s", (_name, overrides, banner) => {
    render(
      ui({
        ...handlers(),
        replyTo: message(overrides),
        participantNicknames: { bob: " Bobby " },
      }),
    );
    expect(screen.getByText(/^Replying to/).textContent!.trim()).toBe(banner);
  });

  it("lists people to mention by nickname, in a compact window too", () => {
    render(
      ui({
        ...handlers(),
        compact: true,
        currentUserId: ALICE.id,
        participants: [ALICE, BOB, CHARLIE],
        participantNicknames: { bob: "Bobby" },
      }),
    );
    fireEvent.change(box(), { target: { value: "@" } });
    expect(
      screen.getAllByRole("option").map((o) => o.textContent),
    ).toEqual([
      expect.stringContaining("Bobby@bob"),
      expect.stringContaining("charlie@charlie"),
    ]);
    expect(screen.getByRole("listbox")).toHaveClass("left-2");
  });
});

describe("ChatMessageMarkdown", () => {
  const show = (body: string, mentions?: string[]) =>
    render(
      <LocaleProvider initialLocale="en">
        <ChatMessageMarkdown body={body} mentions={mentions} isMine={false} />
      </LocaleProvider>,
    ).container;

  it("marks a mention of someone who has left, and nothing that only looks like one", () => {
    const left = show("ask @zoe. or @nobody", ["zoe"]);
    expect(left).toHaveTextContent("ask @zoe. or @nobody");
    const marked = left.querySelectorAll("[data-mention]");
    expect([...marked].map((el) => el.textContent)).toEqual(["@zoe"]);

    const none = show("mail me @ home", ["zoe"]);
    expect(none.innerHTML).toBe("mail me @ home");
  });

  it("leaves an address that cannot be opened as text", () => {
    const view = show("see http://[oops and https://example.com/a");
    expect(view).toHaveTextContent("see http://[oops and https://example.com/a");
    expect(
      [...view.querySelectorAll("a")].map((a) => a.getAttribute("href")),
    ).toEqual(["https://example.com/a"]);
  });
});

describe("MessageTimeline", () => {
  function conversation(
    overrides: Partial<ChatConversation> = {},
  ): ChatConversation {
    return {
      id: "c1",
      kind: "group",
      title: "Engineering",
      avatar_url: null,
      avatar_updated_at: null,
      is_muted: false,
      muted_until: null,
      unread_count: 0,
      last_message_at: null,
      created_at: "2026-12-01T00:00:00Z",
      last_message: null,
      participants: [ALICE, BOB].map((user) => ({
        user,
        role: "member" as const,
        joined_at: "2026-12-01T00:00:00Z",
        last_read_message_id: null,
        last_read_at: null,
      })),
      ...overrides,
    };
  }

  function timeline(
    messages: ChatMessage[],
    props: Partial<ComponentProps<typeof MessageTimeline>> = {},
  ) {
    const handlers = {
      onReply: vi.fn(),
      onEdit: vi.fn(),
      onUnsend: vi.fn(),
      onToggleReaction: vi.fn(),
      onTogglePin: vi.fn(),
      onForward: vi.fn(),
      onAttachmentOpen: vi.fn(),
    };
    const view = render(
      <LocaleProvider initialLocale="en">
        <MessageTimeline
          conversation={conversation()}
          messages={messages}
          currentUserId={ALICE.id}
          {...handlers}
          {...props}
        />
      </LocaleProvider>,
    );
    const row = (id: string) =>
      view.container.querySelector<HTMLElement>(`[data-message-id="${id}"]`)!;
    return { ...handlers, ...view, row };
  }

  afterEach(() => vi.useRealTimers());

  it("counts emojis without Intl.Segmenter too", () => {
    const original = Object.getOwnPropertyDescriptor(Intl, "Segmenter")!;
    delete (Intl as { Segmenter?: unknown }).Segmenter;
    try {
      expect(isEmojiOnlyMessage("👍 🎉")).toBe(true);
      expect(isEmojiOnlyMessage("👍 ok")).toBe(false);
      expect(isEmojiOnlyMessage("👍👍👍👍")).toBe(false);
    } finally {
      Object.defineProperty(Intl, "Segmenter", original);
    }
  });

  it("does not take a blank message for emojis", () => {
    expect(isEmojiOnlyMessage("  ")).toBe(false);
  });

  it("dates a message seen some days ago in Vietnamese", () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date(2026, 5, 15, 12, 0) });
    const seenAt = new Date(2026, 5, 3, 9, 5);
    render(
      <LocaleProvider initialLocale="vi">
        <MessageTimeline
          conversation={conversation({
            participants: [
              {
                user: BOB,
                role: "member",
                joined_at: "2026-01-01T00:00:00Z",
                last_read_message_id: "m-1",
                last_read_at: seenAt.toISOString(),
                seen_at: seenAt.toISOString(),
              },
            ],
          })}
          messages={[message()]}
          currentUserId={ALICE.id}
          onReply={vi.fn()}
          onEdit={vi.fn()}
          onUnsend={vi.fn()}
          onToggleReaction={vi.fn()}
        />
      </LocaleProvider>,
    );
    const day = seenAt.toLocaleDateString("vi-VN", {
      month: "short",
      day: "numeric",
    });
    expect(
      screen.getByLabelText(`Đã xem bởi Bob Tran lúc ${day} 09:05`),
    ).toBeInTheDocument();
  });

  it("names senders who have left by what the message still says of them", () => {
    const { row } = timeline([
      message({ id: "full", sender_id: "zoe", sender: person("zoe", " Zoe ") }),
      message({ id: "user", sender_id: "yan", sender: person("yan", "") }),
      message({ id: "gone", sender_id: null, sender: null }),
    ]);
    const label = (id: string) =>
      row(id).querySelector("p.font-medium")?.textContent;
    expect(label("full")).toBe("Zoe");
    expect(label("user")).toBe("yan");
    expect(label("gone")).toBeUndefined();
    expect(within(row("gone")).getByText("Hello")).toBeInTheDocument();
  });

  it("shows the theme of the chat, not a welcome motif, while it loads", () => {
    const drawn = (theme_key: string | null) => {
      const view = timeline([], {
        loading: true,
        welcomeMotif: "hearts",
        conversation: conversation({ theme_key }),
      });
      const name = view.container
        .querySelector("[data-chat-backdrop]")!
        .getAttribute("data-chat-backdrop");
      view.unmount();
      return name;
    };
    const theme = CHAT_THEMES[0]!;
    expect(drawn(theme.key)).toBe(theme.key);
    expect(drawn(null)).not.toBe(theme.key);
  });

  it.each<[string, Partial<ChatMessage>]>([
    ["an unsent message", { deleted_at: "2026-12-10T10:01:00Z" }],
    ["emojis", { body: "🎉" }],
  ])("highlights %s when jumped to", (_name, overrides) => {
    const { row } = timeline([message(overrides)], {
      highlightedMessageId: "m-1",
    });
    expect(row("m-1").querySelector(".ring-ring")).not.toBeNull();
  });

  it("lets a group admin, not a member, close someone else's poll", () => {
    const poll: ChatMessage["poll"] = {
      id: "poll-1",
      question: "Lunch?",
      allow_multiple: false,
      allow_add_options: false,
      is_closed: false,
      closed_at: null,
      total_votes: 0,
      total_voters: 0,
      options: [],
    };
    const props = { onClosePoll: vi.fn() };
    const asMember = timeline([message({ body: "", poll })], props);
    expect(screen.queryByRole("button", { name: "Close poll" })).toBeNull();
    asMember.unmount();

    const base = conversation();
    base.participants[0]!.role = "admin";
    timeline([message({ body: "", poll })], { ...props, conversation: base });
    fireEvent.click(screen.getByRole("button", { name: "Close poll" }));
    expect(props.onClosePoll).toHaveBeenCalledExactlyOnceWith("poll-1");
  });

  it("tells when each person saw the message, by distance in time", () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date(2026, 5, 15, 12, 0) });
    const seen = (user: ChatUser, seen_at: Date | null) => ({
      user,
      role: "member" as const,
      joined_at: "2026-01-01T00:00:00Z",
      last_read_message_id: "m-1",
      last_read_at: "2026-06-15T00:00:00Z",
      seen_at: seen_at?.toISOString() ?? null,
    });
    timeline([message()], {
      conversation: conversation({
        participants: [
          seen(ALICE, null),
          seen(BOB, new Date(2026, 5, 15, 9, 5)),
          seen(CHARLIE, new Date(2026, 5, 14, 9, 5)),
          seen(person("dana", "Dana"), new Date(2026, 5, 3, 9, 5)),
          seen(person("eve", "Eve"), null),
        ],
      }),
    });
    for (const label of [
      "Seen by Bob Tran at 09:05",
      "Seen by charlie at Yesterday at 09:05",
      "Seen by Dana at Jun 3 09:05",
      "Seen by Eve",
    ]) {
      expect(screen.getByLabelText(label)).toBeInTheDocument();
    }
    expect(screen.queryByLabelText(/Seen by Alice/)).not.toBeInTheDocument();
  });

  const LINK = {
    url: "https://www.example.com/guide",
    title: "Guide",
    description: "How to",
    image_url: "https://example.com/og.png",
    site_name: null,
    favicon_url: "https://example.com/icon.png",
  };

  it("drops link images that fail to load but keeps the link", () => {
    const { container } = timeline([
      message({
        body: "https://www.example.com/guide",
        link_preview: LINK,
        edited_at: "2026-12-10T10:01:00Z",
      }),
    ]);
    const card = container.querySelector<HTMLElement>(
      "[data-link-preview-card]",
    )!;
    expect(within(card).getByText("example.com")).toBeInTheDocument();
    expect(within(card).getByText("Edited")).toBeInTheDocument();
    const icon = card.querySelector(`img[src="${LINK.favicon_url}"]`)!;
    const image = card.querySelector(`img[src="${LINK.image_url}"]`)!;
    fireEvent.error(icon);
    fireEvent.error(image);
    expect(card.querySelector("img")).toBeNull();
    expect(within(card).getByText("Guide").closest("a")).toHaveAttribute(
      "href",
      LINK.url,
    );
  });

  it("highlights a link when jumped to, and describes its image by the site when untitled", () => {
    const { container } = timeline(
      [message({ link_preview: { ...LINK, title: null } })],
      { highlightedMessageId: "m-1" },
    );
    expect(
      container.querySelector("[data-link-preview-card]"),
    ).toHaveClass("ring-ring");
    expect(screen.getByAltText("example.com")).toHaveAttribute(
      "src",
      LINK.image_url,
    );
  });

  it("leaves the image of a link undescribed when neither title nor site is known", () => {
    const { container } = timeline([
      message({
        link_preview: { ...LINK, url: "https://www./guide", title: null },
      }),
    ]);
    expect(
      container.querySelector(`img[src="${LINK.image_url}"]`),
    ).toHaveAttribute("alt", "");
  });

  it("omits missing titles and descriptions, and links that are not http", () => {
    const { row } = timeline([
      message({ id: "title", link_preview: { ...LINK, description: null } }),
      message({ id: "text", link_preview: { ...LINK, title: null } }),
      message({
        id: "bare",
        link_preview: { ...LINK, title: null, description: null },
      }),
      message({
        id: "no-site",
        link_preview: { ...LINK, url: "https://www./guide" },
      }),
      message({
        id: "unsafe",
        link_preview: { ...LINK, url: "javascript:alert(1)" },
      }),
    ]);
    const link = (id: string) =>
      row(id).querySelector<HTMLElement>(`a[href="${LINK.url}"]`);
    expect(link("title")!.textContent).toBe("example.comGuide");
    expect(link("text")!.textContent).toBe("example.comHow to");
    expect(link("bare")!.textContent).toBe("example.com");
    // No site name and no host left to show: just the preview itself.
    expect(
      row("no-site").querySelector('a[href="https://www./guide"]')!.textContent,
    ).toBe("GuideHow to");
    expect(row("unsafe").querySelector('a[target="_blank"]')).toBeNull();
    expect(within(row("unsafe")).getByText("Hello")).toBeInTheDocument();
  });

  it("marks forwarded, pinned and edited messages", () => {
    const { row } = timeline([
      message({ id: "fwd", is_forwarded: true }),
      message({ id: "pin", is_pinned: true }),
      message({ id: "emoji", body: "🎉", edited_at: "2026-12-10T10:01:00Z" }),
      message({
        id: "mine",
        body: "🎉🎉",
        sender_id: ALICE.id,
        sender: ALICE,
        edited_at: "2026-12-10T10:01:00Z",
      }),
    ]);
    expect(within(row("fwd")).getByText("Forwarded")).toBeInTheDocument();
    expect(within(row("fwd")).queryByText("Pinned")).toBeNull();
    expect(within(row("pin")).getByText("Pinned")).toBeInTheDocument();
    expect(within(row("emoji")).getByText("Edited")).toHaveClass("text-left");
    expect(within(row("mine")).getByText("Edited")).toHaveClass("text-right");
  });

  it("offers copy, forward and pin only where they apply", async () => {
    const user = userEvent.setup();
    const pinned = message({ id: "pinned", is_pinned: true });
    const nas = message({ id: "nas", body: "", nas_share: NAS });
    const { row, onTogglePin, onForward } = timeline([pinned, nas]);
    const menu = async (id: string) => {
      await user.click(
        within(row(id)).getByRole("button", { name: "More actions" }),
      );
      return screen.findByRole("menu");
    };

    await menu("pinned");
    await user.click(screen.getByRole("menuitem", { name: "Unpin" }));
    expect(onTogglePin).toHaveBeenCalledWith(pinned);
    await menu("pinned");
    await user.click(screen.getByRole("menuitem", { name: "Forward" }));
    expect(onForward).toHaveBeenCalledWith(pinned);

    // Someone else's NAS file: nothing to copy, and not theirs to pass on.
    const items = within(await menu("nas")).getAllByRole("menuitem");
    expect(items.map((i) => i.textContent)).toEqual(["Pin message"]);
  });

  it("copies the text, and stays quiet when the clipboard is blocked", async () => {
    const user = userEvent.setup();
    const { row } = timeline([message()]);
    const write = vi.spyOn(navigator.clipboard, "writeText");
    const copy = async () => {
      await user.click(
        within(row("m-1")).getByRole("button", { name: "More actions" }),
      );
      await user.click(await screen.findByRole("menuitem", { name: "Copy" }));
    };
    write.mockRejectedValueOnce(new Error("denied"));
    await copy();
    expect(write).toHaveBeenCalledWith("Hello");
    expect(m.toastSuccess).not.toHaveBeenCalled();
    write.mockResolvedValueOnce(undefined);
    await copy();
    await waitFor(() =>
      expect(m.toastSuccess).toHaveBeenCalledWith("Copied to clipboard"),
    );
  });

  it.each<[string, Partial<ChatMessage>, () => HTMLElement]>([
    [
      "images",
      { attachments: [attachment("a", true), attachment("b", true)] },
      () => screen.getByAltText("a.png"),
    ],
    [
      "files",
      { attachments: [attachment("a", false)] },
      () => screen.getByText("a.txt"),
    ],
    ["a shared page", { shared_page: PAGE }, () => screen.getByText("Runbook")],
    ["a NAS file", { nas_share: NAS }, () => screen.getByText("plans.pdf")],
  ])(
    "highlights %s sent without text when jumped to",
    (_name, overrides, content) => {
      timeline([message({ body: "", ...overrides })], {
        highlightedMessageId: "m-1",
      });
      expect(content().closest(".ring-ring")).not.toBeNull();
    },
  );

  it("shows the note above a NAS file", () => {
    const { row } = timeline([
      message({ body: "Latest plans", nas_share: NAS }),
    ]);
    expect(within(row("m-1")).getByText("Latest plans")).toBeInTheDocument();
    const card = within(row("m-1")).getByRole("link", { name: /plans\.pdf/ });
    expect(card).toHaveAttribute("href", "/nas/shared/i1");
    expect(card.closest(".max-w-72")).toHaveClass("mt-1");
  });

  it("shows who is typing even when they are not a known member", () => {
    timeline([message()], {
      typingUsers: [
        {
          user_id: "zoe",
          username: "zoe",
          full_name: "Zoe Pham",
          expiresAt: Number.MAX_SAFE_INTEGER,
        },
      ],
    });
    expect(screen.getByText("Zoe Pham typing...")).toBeInTheDocument();
    expect(screen.getByText("ZP")).toBeInTheDocument();
  });
});
