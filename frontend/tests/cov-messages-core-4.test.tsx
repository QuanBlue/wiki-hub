import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { MessageComposer } from "@/components/messages/message-composer";
import { MessageTimeline } from "@/components/messages/message-timeline";
import { LocaleProvider } from "@/lib/i18n/context";
import type { ChatConversation, ChatMessage } from "@/types/api";

const ALICE = {
  id: "u-me",
  username: "alice",
  full_name: "Alice Nguyen",
  avatar_url: null,
  is_online: true,
  last_active_at: null,
};

const BOB = {
  id: "u-bob",
  username: "bob",
  full_name: "Bob Tran",
  avatar_url: null,
  is_online: true,
  last_active_at: null,
};

function makeMsg(id: string, overrides: Partial<ChatMessage> = {}): ChatMessage {
  return {
    id,
    conversation_id: "c1",
    sender_id: "u-bob",
    sender: BOB,
    kind: "text",
    body: `Message ${id}`,
    system_event: null,
    reply_to_id: null,
    reply_to: null,
    shared_page: null,
    attachments: [],
    reactions: [],
    created_at: new Date().toISOString(),
    edited_at: null,
    deleted_at: null,
    ...overrides,
  };
}

function makeConv(overrides: Partial<ChatConversation> = {}): ChatConversation {
  return {
    id: "c1",
    kind: "group",
    title: "Engineering",
    avatar_url: null,
    avatar_updated_at: null,
    is_muted: false,
    muted_until: null,
    unread_count: 0,
    last_message_at: new Date().toISOString(),
    created_at: "2026-12-01T00:00:00Z",
    last_message: null,
    participants: [
      {
        user: ALICE,
        role: "owner",
        joined_at: "2026-12-01T00:00:00Z",
        last_read_message_id: null,
        last_read_at: null,
      },
      {
        user: { ...BOB, full_name: "" },
        role: "member",
        joined_at: "2026-12-01T00:00:00Z",
        last_read_message_id: "missing-msg-id",
        last_read_at: new Date().toISOString(),
      },
    ],
    ...overrides,
  };
}

describe("MessageComposer full branch coverage", () => {
  beforeEach(() => {
    URL.createObjectURL = vi.fn(() => "blob:mock-preview");
    URL.revokeObjectURL = vi.fn();
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              query: "doc",
              pages: [
                {
                  id: "p1",
                  title: "Runbook",
                  slug: "runbook",
                  space_key: "OPS",
                  space_name: "Ops",
                  excerpt: "Steps",
                  highlights: {},
                },
              ],
              spaces: [],
            }),
            { status: 200, headers: { "content-type": "application/json" } },
          ),
      ),
    );
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("handles typing debounce, emoji picker, paste, drag/drop, image previews, shared page removal, and unmount cleanup", async () => {
    vi.useFakeTimers();
    let resolvePendingSend!: () => void;
    const onSend = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolvePendingSend = resolve;
        }),
    );
    const onSaveEdit = vi.fn().mockResolvedValue(undefined);
    const onCancel = vi.fn();
    const onTypingChange = vi.fn();

    const { rerender, unmount } = render(
      <LocaleProvider initialLocale="en">
        <MessageComposer
          compact
          onSend={onSend}
          onSaveEdit={onSaveEdit}
          onCancelReplyOrEdit={onCancel}
          onTypingChange={onTypingChange}
        />
      </LocaleProvider>,
    );

    const textarea = screen.getByLabelText("Aa");
    // Enter on empty composer does not submit
    fireEvent.keyDown(textarea, { key: "Enter", shiftKey: false });
    expect(onSend).not.toHaveBeenCalled();

    // Typing twice resets timer, then advancing 2600ms fires typing=false
    fireEvent.change(textarea, { target: { value: "H" } });
    fireEvent.change(textarea, { target: { value: "Hi" } });
    expect(onTypingChange).toHaveBeenCalledWith(true);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2600);
    });
    expect(onTypingChange).toHaveBeenCalledWith(false);

    // Emoji popover
    fireEvent.click(screen.getByRole("button", { name: "Insert emoji" }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    fireEvent.click(screen.getByText("🎉"));
    expect(textarea).toHaveValue("Hi🎉");

    // Paste: ignores non-file item and attaches file item (image/png)
    const pastedPng = new File(["png"], "pasted.png", { type: "image/png" });
    fireEvent.paste(textarea, {
      clipboardData: {
        items: [
          { kind: "string", getAsFile: () => null },
          { kind: "file", getAsFile: () => pastedPng },
        ],
      },
    });
    expect(screen.getByAltText("pasted.png")).toBeInTheDocument();

    // Remove queued image revokes previewUrl
    fireEvent.click(screen.getByRole("button", { name: "Remove attachment" }));
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:mock-preview");

    // DragOver -> DragLeave -> Drop (including svg which has previewUrl: null)
    const root = textarea.closest("div.border-t")!;
    fireEvent.dragOver(root);
    expect(screen.getByText("Drop files to attach")).toBeInTheDocument();
    fireEvent.dragLeave(root);
    expect(screen.queryByText("Drop files to attach")).not.toBeInTheDocument();

    const svgFile = new File(["<svg/>"], "icon.svg", { type: "image/svg+xml" });
    const imgFile = new File(["img"], "photo.jpg", { type: "image/jpeg" });
    fireEvent.drop(root, { dataTransfer: { files: [svgFile, imgFile] } });
    expect(screen.getByText("icon.svg")).toBeInTheDocument();
    expect(screen.getByAltText("photo.jpg")).toBeInTheDocument();

    // Empty file change & Attach button click
    fireEvent.click(screen.getByRole("button", { name: "Attach files or images" }));
    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(fileInput, { target: { files: [] } });

    // Share Wiki page via + menu then remove shared page pill
    fireEvent.click(screen.getByRole("button", { name: "More actions" }));
    fireEvent.click(screen.getByRole("button", { name: "Share a Wiki page" }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(250);
    });
    await act(async () => {
      await Promise.resolve();
    });
    fireEvent.click(screen.getByText("Runbook"));
    expect(screen.getByText("Runbook")).toBeInTheDocument();
    const removeBtns = screen.getAllByRole("button", { name: "Remove attachment" });
    fireEvent.click(removeBtns.at(-1)!);
    expect(screen.queryByText("Runbook")).not.toBeInTheDocument();

    // Reply banner with null sender & attachments-only reply body + Escape cancel
    const replyTarget = makeMsg("m-rep", {
      sender: null,
      body: "",
      attachments: [
        {
          id: "a1",
          message_id: "m-rep",
          filename: "f1.txt",
          content_type: "text/plain",
          size_bytes: 10,
          is_image: false,
          content_url: "/a1",
          created_at: "2026-12-10T00:00:00Z",
        },
      ],
    });
    rerender(
      <LocaleProvider initialLocale="en">
        <MessageComposer
          replyTo={replyTarget}
          onSend={onSend}
          onSaveEdit={onSaveEdit}
          onCancelReplyOrEdit={onCancel}
          onTypingChange={onTypingChange}
        />
      </LocaleProvider>,
    );
    expect(screen.getByText("Attachment")).toBeInTheDocument();

    // Send with pending promise: second click is ignored by `if (sending) return`
    const sendBtn = screen.getByRole("button", { name: "Send" });
    fireEvent.click(sendBtn);
    fireEvent.click(sendBtn);
    expect(onSend).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolvePendingSend();
      await Promise.resolve();
    });
    expect(onCancel).toHaveBeenCalled();

    // Escape on replyTo cancels without clearing body
    fireEvent.change(textarea, { target: { value: "Draft" } });
    fireEvent.keyDown(textarea, { key: "Escape" });
    expect(textarea).toHaveValue("Draft");

    // File-only send (empty body, non-empty files -> hits `files.length === 0` false branch)
    fireEvent.drop(root, { dataTransfer: { files: [svgFile] } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    await act(async () => {
      resolvePendingSend();
      await Promise.resolve();
    });

    // Shared-page-only send (empty body, no files, sharedPage set -> hits `sharedPage === null` false branch)
    fireEvent.click(screen.getByRole("button", { name: "More actions" }));
    fireEvent.click(screen.getByRole("button", { name: "Share a Wiki page" }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(250);
    });
    await act(async () => {
      await Promise.resolve();
    });
    fireEvent.click(screen.getByText("Runbook"));
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    await act(async () => {
      resolvePendingSend();
      await Promise.resolve();
    });

    // Defensive empty-body submit guard in submitMessage (lines 257-258)
    fireEvent.change(textarea, { target: { value: "guard-test" } });
    const origTrim = String.prototype.trim;
    const trimSpy = vi
      .spyOn(String.prototype, "trim")
      .mockImplementation(function (this: string) {
        return this === "guard-test" ? "" : origTrim.call(this);
      });
    try {
      fireEvent.click(screen.getByRole("button", { name: "Send" }));
    } finally {
      trimSpy.mockRestore();
    }

    // Start typing timer + queue image, then unmount to hit cleanup
    fireEvent.change(textarea, { target: { value: "Typing before unmount" } });
    fireEvent.drop(root, { dataTransfer: { files: [imgFile] } });
    unmount();
    expect(URL.revokeObjectURL).toHaveBeenCalled();
  });

  it("handles edit mode transitions (unchanged vs modified body), banner cancel, and guards", async () => {
    const onSend = vi.fn().mockResolvedValue(undefined);
    const onSaveEdit = vi.fn().mockResolvedValue(undefined);
    const onCancel = vi.fn();
    const user = userEvent.setup();

    const editMsg = makeMsg("m-edit", { body: "Original text" });

    const { rerender } = render(
      <LocaleProvider initialLocale="en">
        <MessageComposer
          onSend={onSend}
          onSaveEdit={onSaveEdit}
          onCancelReplyOrEdit={onCancel}
        />
      </LocaleProvider>,
    );

    // Enter edit mode -> sets body to "Original text"
    rerender(
      <LocaleProvider initialLocale="en">
        <MessageComposer
          editingMessage={editMsg}
          onSend={onSend}
          onSaveEdit={onSaveEdit}
          onCancelReplyOrEdit={onCancel}
        />
      </LocaleProvider>,
    );
    const box = screen.getByLabelText("Aa");
    expect(box).toHaveValue("Original text");

    // Drag/paste/typing do nothing while editingMessage is active
    const root = box.closest("div.border-t")!;
    fireEvent.dragOver(root);
    fireEvent.drop(root);
    fireEvent.paste(box);

    // Modify body and exit edit mode -> preserves modified body
    await user.clear(box);
    await user.type(box, "Draft keep");
    rerender(
      <LocaleProvider initialLocale="en">
        <MessageComposer
          editingMessage={null}
          onSend={onSend}
          onSaveEdit={onSaveEdit}
          onCancelReplyOrEdit={onCancel}
        />
      </LocaleProvider>,
    );
    expect(box).toHaveValue("Draft keep");

    // Enter edit mode again, keep unchanged, exit edit mode -> resets body to ""
    rerender(
      <LocaleProvider initialLocale="en">
        <MessageComposer
          editingMessage={editMsg}
          onSend={onSend}
          onSaveEdit={onSaveEdit}
          onCancelReplyOrEdit={onCancel}
        />
      </LocaleProvider>,
    );
    expect(box).toHaveValue("Original text");
    rerender(
      <LocaleProvider initialLocale="en">
        <MessageComposer
          editingMessage={null}
          onSend={onSend}
          onSaveEdit={onSaveEdit}
          onCancelReplyOrEdit={onCancel}
        />
      </LocaleProvider>,
    );
    expect(box).toHaveValue("");

    // Re-enter edit mode, click banner Cancel button
    rerender(
      <LocaleProvider initialLocale="en">
        <MessageComposer
          editingMessage={editMsg}
          onSend={onSend}
          onSaveEdit={onSaveEdit}
          onCancelReplyOrEdit={onCancel}
        />
      </LocaleProvider>,
    );
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onCancel).toHaveBeenCalled();
  });
});

describe("MessageTimeline full branch coverage", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders loading and empty states", () => {
    const noop = vi.fn();
    const { rerender } = render(
      <LocaleProvider initialLocale="en">
        <MessageTimeline
          conversation={makeConv()}
          messages={[]}
          currentUserId="u-me"
          loading
          onReply={noop}
          onEdit={noop}
          onUnsend={noop}
          onToggleReaction={noop}
        />
      </LocaleProvider>,
    );
    expect(document.querySelector(".animate-spin")).toBeInTheDocument();

    rerender(
      <LocaleProvider initialLocale="en">
        <MessageTimeline
          conversation={makeConv()}
          messages={[]}
          currentUserId="u-me"
          loading={false}
          loadingOlder
          onReply={noop}
          onEdit={noop}
          onUnsend={noop}
          onToggleReaction={noop}
        />
      </LocaleProvider>,
    );
    expect(screen.getByText("Say hello!")).toBeInTheDocument();
  });

  it("covers date dividers, grouping, attachments, reactions, lightbox navigation, scroll, jump-to-bottom, and cancel unsend", async () => {
    const onLoadOlder = vi.fn();
    const onReply = vi.fn();
    const onEdit = vi.fn();
    const onUnsend = vi.fn();
    const onToggleReaction = vi.fn();
    const user = userEvent.setup();

    const now = new Date();
    const yesterday = new Date(now);
    yesterday.setDate(now.getDate() - 1);
    const oldDate = "2025-01-15T10:00:00Z";
    const t0 = now.toISOString();
    const t1 = new Date(now.getTime() + 10_000).toISOString();

    const msgs: ChatMessage[] = [
      makeMsg("m-old", {
        created_at: oldDate,
        kind: "system",
        system_event: null,
      }),
      makeMsg("m-yest", {
        created_at: yesterday.toISOString(),
        sender_id: "u-me",
        sender: ALICE,
        body: "Yesterday message",
        deleted_at: yesterday.toISOString(),
        attachments: [
          {
            id: "del-img",
            message_id: "m-yest",
            filename: "gone.png",
            content_type: "image/png",
            size_bytes: 500,
            is_image: true,
            content_url: "/gone.png",
            created_at: yesterday.toISOString(),
          },
        ],
      }),
      makeMsg("m-bob-1", {
        created_at: t0,
        sender_id: "u-bob",
        sender: BOB,
        body: "First from Bob",
        reply_to: {
          id: "m-yest",
          sender_id: "u-me",
          sender_name: "Alice Nguyen",
          body: "",
          is_deleted: true,
          attachment_count: 0,
        },
        attachments: [
          {
            id: "img-1",
            message_id: "m-bob-1",
            filename: "one.png",
            content_type: "image/png",
            size_bytes: 500,
            is_image: true,
            content_url: "/one.png",
            created_at: t0,
          },
          {
            id: "img-2",
            message_id: "m-bob-1",
            filename: "two.png",
            content_type: "image/png",
            size_bytes: 500,
            is_image: true,
            content_url: "/two.png",
            created_at: t0,
          },
          {
            id: "f-bytes",
            message_id: "m-bob-1",
            filename: "tiny.txt",
            content_type: "text/plain",
            size_bytes: 512,
            is_image: false,
            content_url: "/tiny.txt",
            created_at: t0,
          },
          {
            id: "f-kb",
            message_id: "m-bob-1",
            filename: "mid.pdf",
            content_type: "application/pdf",
            size_bytes: 2048,
            is_image: false,
            content_url: "/mid.pdf",
            created_at: t0,
          },
          {
            id: "f-mb",
            message_id: "m-bob-1",
            filename: "big.zip",
            content_type: "application/zip",
            size_bytes: 2 * 1024 * 1024,
            is_image: false,
            content_url: "/big.zip",
            created_at: t0,
          },
        ],
        reactions: [
          {
            emoji: "❤️",
            count: 1,
            reacted_by_me: false,
            users: [],
          },
        ],
      }),
      makeMsg("m-bob-2", {
        created_at: t1,
        sender_id: "u-bob",
        sender: BOB,
        body: "Grouped second from Bob",
        edited_at: t1,
        reply_to: {
          id: "m-bob-1",
          sender_id: "u-bob",
          sender_name: "Bob Tran",
          body: "",
          is_deleted: false,
          attachment_count: 2,
        },
      }),
      makeMsg("m-sys-same-day", {
        created_at: t1,
        kind: "system",
        system_event: { action: "member_left", actor_name: "Bob Tran" },
      }),
      makeMsg("m-img-only", {
        created_at: t1,
        sender_id: "u-me",
        sender: ALICE,
        body: "",
        attachments: [
          {
            id: "img-only-1",
            message_id: "m-img-only",
            filename: "solo.png",
            content_type: "image/png",
            size_bytes: 120,
            is_image: true,
            content_url: "/solo.png",
            created_at: t1,
          },
        ],
      }),
      makeMsg("m-me-1", {
        created_at: t0,
        sender_id: "u-me",
        sender: ALICE,
        body: "First mine",
      }),
      makeMsg("m-me-2", {
        created_at: t1,
        sender_id: "u-me",
        sender: ALICE,
        body: "Second mine",
      }),
    ];

    const viView = render(
      <LocaleProvider initialLocale="vi">
        <MessageTimeline
          conversation={makeConv()}
          messages={msgs}
          currentUserId="u-me"
          highlightedMessageId="m-bob-2"
          compact
          hasMoreBefore
          onLoadOlder={onLoadOlder}
          onReply={onReply}
          onEdit={onEdit}
          onUnsend={onUnsend}
          onToggleReaction={onToggleReaction}
        />
      </LocaleProvider>,
    );

    expect(screen.getByText("512 B")).toBeInTheDocument();
    expect(screen.getByText("2.0 KB")).toBeInTheDocument();
    expect(screen.getByText("2.0 MB")).toBeInTheDocument();
    viView.unmount();

    // Render in en locale and check Today / Yesterday dividers and attachments label
    const { rerender } = render(
      <LocaleProvider initialLocale="en">
        <MessageTimeline
          conversation={makeConv()}
          messages={msgs}
          currentUserId="u-me"
          highlightedMessageId="m-bob-2"
          hasMoreBefore
          onLoadOlder={onLoadOlder}
          onReply={onReply}
          onEdit={onEdit}
          onUnsend={onUnsend}
          onToggleReaction={onToggleReaction}
        />
      </LocaleProvider>,
    );
    expect(screen.getByText("2 attachment(s)")).toBeInTheDocument();
    expect(screen.getByText("Today")).toBeInTheDocument();
    expect(screen.getByText("Yesterday")).toBeInTheDocument();

    // Open reaction popover and select an emoji
    const reactBtns = screen.getAllByRole("button", { name: "React" });
    await user.click(reactBtns[0]!);
    const fireEmoji = await screen.findByRole("button", { name: "😂" });
    await user.click(fireEmoji);
    expect(onToggleReaction).toHaveBeenCalledWith("m-bob-1", "😂");

    // Reply button
    const replyBtns = screen.getAllByRole("button", { name: "Reply" });
    await user.click(replyBtns[0]!);
    expect(onReply).toHaveBeenCalledWith(msgs[2]);

    // Open lightbox on one.png and navigate via Next image -> onChangeIndex -> Close
    await user.click(screen.getByAltText("one.png").closest("button")!);
    await user.click(screen.getByRole("button", { name: "Next image" }));
    expect(screen.getByText("two.png (2/3)")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Close" }));

    // Open unsend dialog via More actions menu then cancel it (hits ConfirmDialog onOpenChange false branch)
    const moreBtns = screen.getAllByRole("button", { name: "More actions" });
    await user.click(moreBtns.at(-1)!);
    await user.click(await screen.findByRole("menuitem", { name: "Unsend" }));
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onUnsend).not.toHaveBeenCalled();

    // Scroll mechanics: scroll to top triggers onLoadOlder, scroll away from bottom + new msg shows jump button
    const scrollEl = document.querySelector(".overflow-y-auto") as HTMLDivElement;
    scrollEl.scrollTo = vi.fn();
    Object.defineProperty(scrollEl, "scrollHeight", { configurable: true, value: 1000 });
    Object.defineProperty(scrollEl, "clientHeight", { configurable: true, value: 300 });
    Object.defineProperty(scrollEl, "scrollTop", { configurable: true, writable: true, value: 10 });
    fireEvent.scroll(scrollEl);
    expect(onLoadOlder).toHaveBeenCalledTimes(1);

    // Prepend older message -> hits scroll preservation branch
    const prepended = makeMsg("m-prepended", { created_at: "2024-12-01T00:00:00Z" });
    Object.defineProperty(scrollEl, "scrollHeight", { configurable: true, value: 1200 });
    rerender(
      <LocaleProvider initialLocale="en">
        <MessageTimeline
          conversation={makeConv()}
          messages={[prepended, ...msgs]}
          currentUserId="u-me"
          hasMoreBefore
          onLoadOlder={onLoadOlder}
          onReply={onReply}
          onEdit={onEdit}
          onUnsend={onUnsend}
          onToggleReaction={onToggleReaction}
        />
      </LocaleProvider>,
    );

    // Append new message from Bob while scrolled away from bottom -> shows "New messages" button
    const newest = makeMsg("m-newest", { created_at: new Date(now.getTime() + 20_000).toISOString() });
    rerender(
      <LocaleProvider initialLocale="en">
        <MessageTimeline
          conversation={makeConv()}
          messages={[prepended, ...msgs, newest]}
          currentUserId="u-me"
          hasMoreBefore
          onLoadOlder={onLoadOlder}
          onReply={onReply}
          onEdit={onEdit}
          onUnsend={onUnsend}
          onToggleReaction={onToggleReaction}
        />
      </LocaleProvider>,
    );
    const jumpBtn = screen.getByRole("button", { name: "New messages" });
    await user.click(jumpBtn);
    expect(scrollEl.scrollTo).toHaveBeenCalled();

    // Scroll back near bottom, then trigger typingUsers update with same messages + hasMoreBefore=false
    Object.defineProperty(scrollEl, "scrollTop", { configurable: true, writable: true, value: 950 });
    fireEvent.scroll(scrollEl);
    rerender(
      <LocaleProvider initialLocale="en">
        <MessageTimeline
          conversation={makeConv()}
          messages={[prepended, ...msgs, newest]}
          currentUserId="u-me"
          hasMoreBefore={false}
          typingUsers={[
            {
              user_id: "u-bob",
              username: "bob",
              full_name: "",
              expiresAt: Date.now() + 5000,
            },
          ]}
          onLoadOlder={onLoadOlder}
          onReply={onReply}
          onEdit={onEdit}
          onUnsend={onUnsend}
          onToggleReaction={onToggleReaction}
        />
      </LocaleProvider>,
    );
    expect(screen.getByText("bob typing...")).toBeInTheDocument();
  });
});
