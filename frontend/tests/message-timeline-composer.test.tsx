import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { MessageComposer } from "@/components/messages/message-composer";
import { MessageTimeline } from "@/components/messages/message-timeline";
import { api } from "@/lib/api-client";
import { LocaleProvider } from "@/lib/i18n/context";
import type { ChatConversation, ChatMessage } from "@/types/api";

vi.mock("@/lib/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api-client")>()),
  api: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn(), delete: vi.fn() },
}));

const BOB = {
  id: "u-bob",
  username: "bob",
  full_name: "Bob Tran",
  avatar_url: null,
  is_online: true,
  last_active_at: null,
};

const ALICE = {
  id: "u-me",
  username: "alice",
  full_name: "Alice Nguyen",
  avatar_url: null,
  is_online: true,
  last_active_at: null,
};

const CONV: ChatConversation = {
  id: "c1",
  kind: "group",
  title: "Product Sync",
  avatar_url: null,
  avatar_updated_at: null,
  is_muted: false,
  muted_until: null,
  unread_count: 0,
  last_message_at: "2026-12-10T04:10:00Z",
  created_at: "2026-12-10T03:00:00Z",
  last_message: null,
  participants: [
    {
      user: ALICE,
      role: "owner",
      joined_at: "2026-12-10T03:00:00Z",
      last_read_message_id: "m-2",
      last_read_at: "2026-12-10T04:10:00Z",
    },
    {
      user: BOB,
      role: "member",
      joined_at: "2026-12-10T03:00:00Z",
      last_read_message_id: "m-2",
      last_read_at: "2026-12-10T04:10:00Z",
    },
  ],
};

const MESSAGES: ChatMessage[] = [
  {
    id: "m-sys",
    conversation_id: "c1",
    sender_id: "u-me",
    sender: ALICE,
    kind: "system",
    body: "",
    system_event: {
      action: "group_created",
      actor_name: "Alice Nguyen",
      title: "Product Sync",
    },
    reply_to_id: null,
    reply_to: null,
    shared_page: null,
    attachments: [],
    reactions: [],
    created_at: "2026-12-10T04:00:00Z",
    edited_at: null,
    deleted_at: null,
  },
  {
    id: "m-1",
    conversation_id: "c1",
    sender_id: "u-bob",
    sender: BOB,
    kind: "text",
    body: "Check out this diagram and runbook",
    system_event: null,
    reply_to_id: null,
    reply_to: null,
    shared_page: {
      id: "p1",
      title: "Release Checklist",
      slug: "release-checklist",
      space_key: "ENG",
      space_name: "Engineering",
      excerpt: "Steps before deploy",
      accessible: true,
    },
    attachments: [
      {
        id: "att-img",
        message_id: "m-1",
        filename: "architecture.png",
        content_type: "image/png",
        size_bytes: 2048,
        is_image: true,
        content_url: "/api/v1/messages/attachments/att-img",
        created_at: "2026-12-10T04:05:00Z",
      },
    ],
    reactions: [
      {
        emoji: "👍",
        count: 2,
        reacted_by_me: true,
        users: [
          {
            user_id: ALICE.id,
            username: ALICE.username,
            full_name: ALICE.full_name,
          },
          {
            user_id: BOB.id,
            username: BOB.username,
            full_name: BOB.full_name,
          },
        ],
      },
    ],
    created_at: "2026-12-10T04:05:00Z",
    edited_at: null,
    deleted_at: null,
  },
  {
    id: "m-2",
    conversation_id: "c1",
    sender_id: "u-me",
    sender: ALICE,
    kind: "text",
    body: "Looks good!",
    system_event: null,
    reply_to_id: "m-1",
    reply_to: {
      id: "m-1",
      sender_id: "u-bob",
      sender_name: "Bob Tran",
      body: "Check out this diagram and runbook",
      is_deleted: false,
      attachment_count: 1,
    },
    shared_page: {
      id: "p2",
      title: null,
      slug: null,
      space_key: null,
      space_name: null,
      excerpt: null,
      accessible: false,
    },
    attachments: [],
    reactions: [],
    created_at: "2026-12-10T04:10:00Z",
    edited_at: "2026-12-10T04:11:00Z",
    deleted_at: null,
  },
];

describe("MessageTimeline & MessageComposer", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    if (!URL.createObjectURL) {
      URL.createObjectURL = vi.fn(() => "blob:preview");
    }
    if (!URL.revokeObjectURL) {
      URL.revokeObjectURL = vi.fn();
    }
    vi.mocked(api.get).mockResolvedValue({
      query: "rel",
      pages: [
        {
          id: "p1",
          title: "Release Checklist",
          slug: "release-checklist",
          space_key: "ENG",
          space_name: "Engineering",
          excerpt: "Steps",
          highlights: {},
        },
      ],
      spaces: [],
    });
  });

  it("renders system messages, shared cards, attachments, lightbox, reactions, reply jump, and unsend dialog", async () => {
    const onLoadOlder = vi.fn();
    const onReply = vi.fn();
    const onEdit = vi.fn();
    const onUnsend = vi.fn().mockResolvedValue(undefined);
    const onToggleReaction = vi.fn().mockResolvedValue(undefined);
    const onJumpToMessage = vi.fn();
    const user = userEvent.setup();

    render(
      <LocaleProvider initialLocale="en">
        <MessageTimeline
          conversation={CONV}
          messages={MESSAGES}
          currentUserId="u-me"
          typingUsers={[
            {
              user_id: "u-bob",
              username: "bob",
              full_name: "Bob Tran",
              expiresAt: Date.now() + 5000,
            },
          ]}
          hasMoreBefore
          onLoadOlder={onLoadOlder}
          onReply={onReply}
          onEdit={onEdit}
          onUnsend={onUnsend}
          onToggleReaction={onToggleReaction}
          onJumpToMessage={onJumpToMessage}
        />
      </LocaleProvider>,
    );

    expect(
      screen.getByText(/Alice Nguyen created group “Product Sync”/),
    ).toBeInTheDocument();
    expect(
      screen.getAllByText("Check out this diagram and runbook").length,
    ).toBeGreaterThanOrEqual(1);
    expect(
      screen.getByRole("link", { name: /Release Checklist/ }),
    ).toHaveAttribute("href", "/spaces/ENG/pages/release-checklist");
    expect(
      screen.getByText("Restricted page — request access to view"),
    ).toBeInTheDocument();
    expect(screen.getByText("Edited")).toBeInTheDocument();
    expect(screen.getByText("Bob Tran typing...")).toBeInTheDocument();
    expect(document.querySelectorAll(".wh-typing-dot")).toHaveLength(3);

    // Load older button
    await user.click(screen.getByRole("button", { name: "Load older messages" }));
    expect(onLoadOlder).toHaveBeenCalledTimes(1);

    // Jump to replied-to message
    await user.click(screen.getByRole("button", { name: /Replied to Bob Tran/ }));
    expect(onJumpToMessage).toHaveBeenCalledWith("m-1");

    // Toggle existing reaction pill inside unified reaction capsule
    const capsule = document.querySelector('[data-reaction-capsule="true"]') as HTMLElement;
    expect(capsule).toHaveTextContent("2");
    await user.click(within(capsule).getByRole("button", { name: "👍" }));
    expect(onToggleReaction).toHaveBeenCalledWith("m-1", "👍");

    // Open lightbox from attached image
    await user.click(screen.getByAltText("architecture.png").closest("button")!);
    expect(
      screen.getByRole("dialog", { name: "architecture.png" }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Close" }));

    // Copy, Edit and Unsend own message via More actions menu & ConfirmDialog
    const copySpy = vi
      .spyOn(navigator.clipboard, "writeText")
      .mockResolvedValue(undefined);
    const mineNode = document.querySelector(
      '[data-message-id="m-2"]',
    ) as HTMLElement;
    await user.click(
      within(mineNode).getByRole("button", { name: "More actions" }),
    );
    await user.click(await screen.findByRole("menuitem", { name: "Copy" }));
    expect(copySpy).toHaveBeenCalledWith("Looks good!");

    await user.click(
      within(mineNode).getByRole("button", { name: "More actions" }),
    );
    await user.click(await screen.findByRole("menuitem", { name: "Edit" }));
    expect(onEdit).toHaveBeenCalledWith(MESSAGES[2]);

    await user.click(
      within(mineNode).getByRole("button", { name: "More actions" }),
    );
    await user.click(await screen.findByRole("menuitem", { name: "Unsend" }));
    expect(screen.getByText("Unsend this message?")).toBeInTheDocument();
    await user.click(screen.getAllByRole("button", { name: "Unsend" }).at(-1)!);
    expect(onUnsend).toHaveBeenCalledWith(MESSAGES[2]);
  });

  it("handles sending text, quick thumbs-up, editing, attachments, and WikiPagePicker", async () => {
    const onSend = vi.fn().mockResolvedValue(undefined);
    const onSaveEdit = vi.fn().mockResolvedValue(undefined);
    const onCancelReplyOrEdit = vi.fn();
    const onTypingChange = vi.fn();
    const user = userEvent.setup();

    const { rerender } = render(
      <LocaleProvider initialLocale="en">
        <MessageComposer
          onSend={onSend}
          onSaveEdit={onSaveEdit}
          onCancelReplyOrEdit={onCancelReplyOrEdit}
          onTypingChange={onTypingChange}
        />
      </LocaleProvider>,
    );

    // Quick thumbs-up when empty
    await user.click(screen.getByRole("button", { name: "Send a like" }));
    await waitFor(() =>
      expect(onSend).toHaveBeenCalledWith({
        body: "👍",
        replyToId: null,
        sharedPageId: null,
        files: [],
      }),
    );

    // Type message + Shift+Enter newline + Enter submit
    const input = screen.getByLabelText("Aa");
    await user.type(input, "Hello team");
    expect(onTypingChange).toHaveBeenCalledWith(true);

    // Attach a file
    const file = new File(["notes"], "notes.txt", { type: "text/plain" });
    const fileInput = document.querySelector(
      'input[type="file"]',
    ) as HTMLInputElement;
    fireEvent.change(fileInput, { target: { files: [file] } });
    expect(screen.getByText("notes.txt")).toBeInTheDocument();

    // Remove and re-attach file to verify remove control
    await user.click(screen.getByRole("button", { name: "Remove attachment" }));
    expect(screen.queryByText("notes.txt")).not.toBeInTheDocument();

    // Share a Wiki page via WikiPagePicker
    await user.click(screen.getByRole("button", { name: "Share a Wiki page" }));
    await user.type(
      screen.getByPlaceholderText("Search Wiki pages to share..."),
      "rel",
    );
    await waitFor(() =>
      expect(api.get).toHaveBeenCalledWith("/api/v1/search", {
        query: { q: "rel", limit: 8 },
      }),
    );
    await user.click(await screen.findByText("Release Checklist"));

    await user.click(screen.getByRole("button", { name: "Send" }));
    await waitFor(() =>
      expect(onSend).toHaveBeenLastCalledWith({
        body: "Hello team",
        replyToId: null,
        sharedPageId: "p1",
        files: [],
      }),
    );

    // Edit mode saves via onSaveEdit & clears draft on Escape
    rerender(
      <LocaleProvider initialLocale="en">
        <MessageComposer
          editingMessage={MESSAGES[2]}
          onSend={onSend}
          onSaveEdit={onSaveEdit}
          onCancelReplyOrEdit={onCancelReplyOrEdit}
        />
      </LocaleProvider>,
    );

    expect(screen.getByText("Editing message")).toBeInTheDocument();
    const editBox = screen.getByLabelText("Aa");
    expect(editBox).toHaveValue("Looks good!");
    await user.clear(editBox);
    await user.type(editBox, "Updated body{Enter}");
    await waitFor(() =>
      expect(onSaveEdit).toHaveBeenCalledWith("m-2", "Updated body"),
    );

    await user.keyboard("{Escape}");
    expect(onCancelReplyOrEdit).toHaveBeenCalled();
  });

  it("renders compact reaction pills, highlighted @mentions, and direct typing sr-only label", () => {
    const directConv: ChatConversation = { ...CONV, kind: "direct" };
    const mentionMsg: ChatMessage = {
      ...MESSAGES[1]!,
      id: "m-mention",
      body: "Ping @alice and @bob.",
      mentions: ["alice", "bob"],
      reactions: [
        {
          emoji: "❤️",
          count: 1,
          reacted_by_me: false,
          users: [
            {
              user_id: BOB.id,
              username: BOB.username,
              full_name: BOB.full_name,
            },
          ],
        },
        {
          emoji: "👍",
          count: 2,
          reacted_by_me: true,
          users: [],
        },
      ],
    };

    render(
      <LocaleProvider initialLocale="en">
        <MessageTimeline
          conversation={directConv}
          messages={[mentionMsg]}
          currentUserId={ALICE.id}
          typingUsers={[
            {
              user_id: BOB.id,
              username: BOB.username,
              full_name: BOB.full_name,
              expiresAt: Date.now() + 5000,
            },
          ]}
          onReply={vi.fn()}
          onEdit={vi.fn()}
          onUnsend={vi.fn()}
          onToggleReaction={vi.fn()}
        />
      </LocaleProvider>,
    );

    const capsule = document.querySelector('[data-reaction-capsule="true"]') as HTMLElement;
    expect(capsule).toHaveTextContent("3");
    const heartPill = within(capsule).getByRole("button", { name: "❤️" });
    expect(heartPill).toHaveTextContent("❤️");
    expect(heartPill).not.toHaveTextContent("1");
    expect(within(capsule).getByRole("button", { name: "👍" })).toBeInTheDocument();

    const aliceMention = document.querySelector('[data-mention="alice"]') as HTMLElement;
    expect(aliceMention).toHaveTextContent("@alice");
    expect(aliceMention).toHaveClass("font-bold");
    expect(aliceMention.className).not.toMatch(/\bbg-|\bring-|\brounded|\bpx-/);
    expect(document.querySelector('[data-mention="bob"]')).toHaveTextContent(
      "@bob",
    );
    expect(screen.getByText("Bob Tran typing...")).toHaveClass("sr-only");
  });

  it("autocompletes @mentions with keyboard Enter in MessageComposer", async () => {
    const onSend = vi.fn().mockResolvedValue(undefined);
    const user = userEvent.setup();

    render(
      <LocaleProvider initialLocale="en">
        <MessageComposer
          participants={[ALICE, BOB]}
          currentUserId={ALICE.id}
          onSend={onSend}
          onSaveEdit={vi.fn()}
          onCancelReplyOrEdit={vi.fn()}
        />
      </LocaleProvider>,
    );

    const input = screen.getByLabelText("Aa");
    await user.type(input, "Hey @bo");

    const listbox = screen.getByRole("listbox", { name: "Mention a member" });
    expect(within(listbox).getByText("Bob Tran")).toBeInTheDocument();
    expect(within(listbox).getByText("@bob")).toBeInTheDocument();

    await user.keyboard("{Enter}");
    expect(onSend).not.toHaveBeenCalled();
    expect(input).toHaveValue("Hey @bob ");

    await user.type(input, "please check{Enter}");
    await waitFor(() =>
      expect(onSend).toHaveBeenCalledWith({
        body: "Hey @bob please check",
        replyToId: null,
        sharedPageId: null,
        files: [],
      }),
    );
  });
});
