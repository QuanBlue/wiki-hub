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

import {
  ChatMessageMarkdown,
  isCodeOnlyMarkdown,
  safeHttpUrl,
} from "@/components/messages/chat-message-markdown";
import { MessageComposer } from "@/components/messages/message-composer";
import { MessageTimeline } from "@/components/messages/message-timeline";
import { api } from "@/lib/api-client";
import { LocaleProvider } from "@/lib/i18n/context";
import type { ChatConversation, ChatMessage, ChatUser } from "@/types/api";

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
  it("folds the attach button while typing, keeps attach in the + menu, and caps height at 3/5 of the chat", async () => {
    const user = userEvent.setup();
    render(
      <LocaleProvider initialLocale="en">
        <div data-testid="chat-surface">
          <MessageComposer
            onSend={vi.fn().mockResolvedValue(undefined)}
            onSaveEdit={vi.fn().mockResolvedValue(undefined)}
            onCancelReplyOrEdit={vi.fn()}
          />
        </div>
      </LocaleProvider>,
    );

    const attach = screen.getByRole("button", { name: "Attach files or images" });
    const slot = attach.closest("[data-collapsed]") as HTMLElement;
    expect(slot).toHaveAttribute("data-collapsed", "false");

    const box = screen.getByLabelText("Aa") as HTMLTextAreaElement;
    const surface = screen.getByTestId("chat-surface");
    Object.defineProperty(surface, "clientHeight", { configurable: true, value: 400 });
    Object.defineProperty(box, "scrollHeight", { configurable: true, value: 600 });
    await user.type(box, "hello");

    expect(slot).toHaveAttribute("data-collapsed", "true");
    expect(slot).toHaveAttribute("inert");
    // 3/5 of 400px minus the box's 8px vertical padding.
    expect(box.style.height).toBe("232px");
    expect(box.style.overflowY).toBe("auto");

    await user.click(screen.getByRole("button", { name: "More actions" }));
    // jsdom ignores `inert`, so the folded button still counts alongside the menu item.
    expect(
      await screen.findAllByRole("button", { name: "Attach files or images" }),
    ).toHaveLength(2);

    await user.keyboard("{Escape}");
    await user.clear(box);
    expect(slot).toHaveAttribute("data-collapsed", "false");
    expect(slot).not.toHaveAttribute("inert");
  });

  it("reports attachment downloads and image opens so the chat is marked read", () => {
    const onAttachmentOpen = vi.fn();
    const withFile: ChatMessage = {
      ...MESSAGES[1]!,
      id: "m-file",
      attachments: [
        {
          id: "att-doc",
          message_id: "m-file",
          filename: "runbook.pdf",
          content_type: "application/pdf",
          size_bytes: 4096,
          is_image: false,
          content_url: "/api/v1/messages/attachments/att-doc",
          created_at: "2026-12-10T04:12:00Z",
        },
      ],
      reactions: [],
      shared_page: null,
      created_at: "2026-12-10T04:12:00Z",
    };
    render(
      <LocaleProvider initialLocale="en">
        <MessageTimeline
          conversation={CONV}
          messages={[...MESSAGES, withFile]}
          currentUserId="u-me"
          onReply={vi.fn()}
          onEdit={vi.fn()}
          onUnsend={vi.fn()}
          onToggleReaction={vi.fn()}
          onAttachmentOpen={onAttachmentOpen}
        />
      </LocaleProvider>,
    );

    const fileLink = screen.getByText("runbook.pdf").closest("a")!;
    fileLink.addEventListener("click", (event) => event.preventDefault());
    fireEvent.click(fileLink);
    expect(onAttachmentOpen).toHaveBeenLastCalledWith(
      expect.objectContaining({ id: "m-file" }),
    );

    fireEvent.click(screen.getByAltText("architecture.png").closest("button")!);
    expect(onAttachmentOpen).toHaveBeenLastCalledWith(
      expect.objectContaining({ id: "m-1" }),
    );
    expect(onAttachmentOpen).toHaveBeenCalledTimes(2);
  });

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

    // Share a Wiki page via + menu -> WikiPagePicker
    await user.click(screen.getByRole("button", { name: "More actions" }));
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
    const mentionBtn = aliceMention.closest("button") as HTMLButtonElement;
    expect(mentionBtn).not.toBeNull();
    expect(mentionBtn.className).toContain("cursor-pointer");
    expect(mentionBtn.className).toContain("hover:underline");

    const capsuleBtns = within(capsule).getAllByRole("button");
    expect(capsuleBtns.every((b) => !b.className.includes("bg-primary-subtle"))).toBe(true);
    expect(document.querySelector('[data-mention="bob"]')).toHaveTextContent(
      "@bob",
    );
    expect(screen.getByText("Bob Tran typing...")).toHaveClass("sr-only");
  });

  it("opens profile menu on clicking @mention, renders flat SVG backdrop & compact link preview, and supports Poll interactions", async () => {
    const user = userEvent.setup();
    vi.mocked(api.get).mockResolvedValue({
      username: "bob",
      full_name: "Bob Tran",
      avatar_url: null,
      avatar_content_type: null,
      avatar_crop: null,
      cover_url: null,
      cover_updated_at: null,
      bio: "Platform lead",
      pronouns: "",
      profile_url: "",
      social_links: [],
      company: "WikiHub",
      status_emoji: null,
      status_text: null,
      status_expires_at: null,
      welcome_effect: "",
      welcome_message: "",
      is_workspace_admin: false,
    });

    const onVotePoll = vi.fn().mockResolvedValue(undefined);
    const onAddPollOption = vi.fn().mockResolvedValue(undefined);
    const onClosePoll = vi.fn().mockResolvedValue(undefined);
    const onCreatePoll = vi.fn();

    const themedConv: ChatConversation = { ...CONV, theme_key: "ocean" };
    const richMsg: ChatMessage = {
      ...MESSAGES[2]!,
      id: "m-rich",
      sender_id: ALICE.id,
      reply_to_id: null,
      reply_to: null,
      shared_page: null,
      body: "Check @bob https://instagram.com/reel/123",
      mentions: ["bob"],
      link_preview: {
        url: "https://instagram.com/reel/123",
        title: "Reel preview",
        description: "Compact portrait preview",
        image_url: "https://cdn.example.com/reel.jpg",
        site_name: "Instagram",
        favicon_url: null,
      },
    };
    const pollMsg: ChatMessage = {
      ...MESSAGES[1]!,
      id: "m-poll",
      sender_id: ALICE.id,
      body: "Lunch spot?",
      poll: {
        id: "poll-1",
        question: "Lunch spot?",
        allow_multiple: true,
        allow_add_options: true,
        is_closed: false,
        closed_at: null,
        total_votes: 1,
        total_voters: 1,
        options: [
          {
            id: "opt-1",
            text: "Pho",
            position: 0,
            vote_count: 1,
            voted_by_me: true,
            voters: [
              {
                user_id: ALICE.id,
                username: ALICE.username,
                full_name: ALICE.full_name,
              },
            ],
          },
          {
            id: "opt-2",
            text: "Banh mi",
            position: 1,
            vote_count: 0,
            voted_by_me: false,
            voters: [],
          },
        ],
      },
    };

    const { container } = render(
      <LocaleProvider initialLocale="en">
        <MessageTimeline
          conversation={themedConv}
          messages={[richMsg, pollMsg]}
          currentUserId={ALICE.id}
          onReply={vi.fn()}
          onEdit={vi.fn()}
          onUnsend={vi.fn()}
          onToggleReaction={vi.fn()}
          onVotePoll={onVotePoll}
          onAddPollOption={onAddPollOption}
          onClosePoll={onClosePoll}
        />
        <MessageComposer
          onSend={vi.fn().mockResolvedValue(undefined)}
          onSaveEdit={vi.fn().mockResolvedValue(undefined)}
          onCancelReplyOrEdit={vi.fn()}
          onCreatePoll={onCreatePoll}
        />
      </LocaleProvider>,
    );

    // Drawn SVG backdrop renders with zero gradients
    const backdrop = container.querySelector('[data-chat-backdrop="ocean"]') as HTMLElement;
    expect(backdrop).not.toBeNull();
    expect(backdrop.querySelector("linearGradient, radialGradient")).toBeNull();

    // Compact Facebook-style link preview sizing & natural image aspect
    const linkCard = container.querySelector('[data-link-preview-card="true"]') as HTMLElement;
    expect(linkCard.className).toContain("w-[272px]");
    const previewImg = linkCard.querySelector("img") as HTMLImageElement;
    expect(previewImg.className).toContain("h-auto");

    // Clicking @bob opens UserProfileTrigger popover card
    const bobMention = container.querySelector('[data-mention="bob"]') as HTMLElement;
    await user.click(bobMention.closest("button")!);
    await waitFor(() =>
      expect(api.get).toHaveBeenCalledWith("/api/v1/users/bob/profile"),
    );
    expect(await screen.findByText("Platform lead")).toBeInTheDocument();

    // Poll voting, add option, and close actions
    await user.click(screen.getByRole("button", { name: /Banh mi/ }));
    await waitFor(() =>
      expect(onVotePoll).toHaveBeenCalledWith("poll-1", "opt-2"),
    );
    await user.type(
      screen.getByLabelText("Add an option..."),
      "Bun cha{Enter}",
    );
    await waitFor(() =>
      expect(onAddPollOption).toHaveBeenCalledWith("poll-1", "Bun cha"),
    );
    await user.click(screen.getByRole("button", { name: "Close poll" }));
    await waitFor(() => expect(onClosePoll).toHaveBeenCalledWith("poll-1"));

    // Composer + menu opens Create a poll
    await user.click(
      screen.getAllByRole("button", { name: "More actions" }).at(-1)!,
    );
    await user.click(screen.getByRole("button", { name: "Create a poll" }));
    expect(onCreatePoll).toHaveBeenCalledTimes(1);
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

  it("renders compact queued image thumbnails with top-left remove button and clears on click", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <LocaleProvider initialLocale="en">
        <MessageComposer
          onSend={vi.fn().mockResolvedValue(undefined)}
          onSaveEdit={vi.fn().mockResolvedValue(undefined)}
          onCancelReplyOrEdit={vi.fn()}
        />
      </LocaleProvider>,
    );

    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    const imgFile = new File(["img"], "shot.png", { type: "image/png" });
    fireEvent.change(fileInput, { target: { files: [imgFile] } });

    const previewImg = await screen.findByAltText("shot.png");
    expect(previewImg.className).toContain("size-12");
    expect(previewImg.className).toContain("rounded-xl");

    const removeBtn = previewImg.parentElement?.querySelector("button") as HTMLButtonElement;
    expect(removeBtn).not.toBeNull();
    expect(removeBtn.className).toContain("-top-1.5");
    expect(removeBtn.className).toContain("-left-1.5");

    await user.click(removeBtn);
    expect(screen.queryByAltText("shot.png")).not.toBeInTheDocument();
  });

  it("renders ChatMessageMarkdown blocks, inline styles, code copy timer, snake_case preservation, and safe URLs", async () => {
    expect(safeHttpUrl(null)).toBeNull();
    expect(safeHttpUrl("javascript:alert(1)")).toBeNull();
    expect(safeHttpUrl("https://")).toBeNull();
    expect(safeHttpUrl("https://example.com/a")).toBe("https://example.com/a");

    const emptyView = render(
      <LocaleProvider initialLocale="en">
        <ChatMessageMarkdown body="" isMine={false} />
      </LocaleProvider>,
    );
    expect(emptyView.container).toBeEmptyDOMElement();

    const participants = new Map<string, ChatUser>([
      [ALICE.username, ALICE],
      [BOB.username, BOB],
    ]);

    const body = [
      "# Main heading",
      "## Section heading",
      "### Subheading",
      "",
      "> Quote @bob. first line",
      "> Quote second line",
      ">",
      "",
      "- bullet **bold** item",
      "* bullet _italic_ item",
      "",
      "1. first *star* step",
      "2. second ~~old~~ step",
      "",
      "Check `inline_code` and **nested ~~_deep_~~ text** plus /tmp/app_feature_binlog.txt",
      "Visit [Docs](https://example.com/docs) or [Unsafe](javascript:alert(1)) or https://example.com/a(b). or (https://example.com/foo) or https://",
      "Ping @all and @alice and @unknown and user@example.com",
      "",
      "```ts",
      "const x = 1;",
      "```",
      "",
      "```",
      "plain block",
      "```",
      "",
      "```",
      "unclosed fence stays paragraph",
    ].join("\n");

    const onBubbleClick = vi.fn();
    const { container, rerender } = render(
      <LocaleProvider initialLocale="en">
        <div onClick={onBubbleClick}>
          <ChatMessageMarkdown
            body={body}
            mentions={["all", "everyone", "alice", "bob"]}
            currentUsername="alice"
            participantsByUsername={participants}
            isMine={false}
          />
        </div>
      </LocaleProvider>,
    );

    expect(screen.getByText("Main heading")).toHaveClass("text-[15px]");
    expect(screen.getByText("Section heading")).toHaveClass("text-sm");
    expect(screen.getByText("Subheading")).toHaveClass("text-[13.5px]");
    expect(container.querySelector("blockquote")).not.toBeNull();
    expect(container.querySelector("ul")).not.toBeNull();
    expect(container.querySelector("ol")).not.toBeNull();
    expect(screen.getByText("inline_code").tagName).toBe("CODE");
    expect(container.querySelector("strong")?.textContent).toContain("bold");
    expect(container.querySelector("del")?.textContent).toContain("old");
    expect(
      [...container.querySelectorAll("em")].some((el) =>
        el.textContent?.includes("feature"),
      ),
    ).toBe(false);

    const docsLink = screen.getByRole("link", { name: "Docs" });
    expect(docsLink).toHaveAttribute("href", "https://example.com/docs");
    fireEvent.click(docsLink);
    expect(onBubbleClick).not.toHaveBeenCalled();

    const bareBalancedUrl = screen.getByRole("link", {
      name: "https://example.com/a(b)",
    });
    expect(bareBalancedUrl).toHaveAttribute("href", "https://example.com/a(b)");
    fireEvent.click(bareBalancedUrl);
    expect(onBubbleClick).not.toHaveBeenCalled();

    expect(
      screen.getByRole("link", { name: "https://example.com/foo" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Unsafe" })).toBeNull();
    expect(screen.getByText(/Unsafe/)).toBeInTheDocument();

    expect(container.querySelector('[data-mention="all"]')).toHaveTextContent(
      "@all",
    );
    expect(screen.getByText("ts")).toBeInTheDocument();
    expect(screen.getByText("Code")).toBeInTheDocument();
    expect(
      screen.getByText(/unclosed fence stays paragraph/),
    ).toBeInTheDocument();

    const copyBtn = screen.getAllByRole("button", { name: "Copy" })[0]!;
    const writeText = vi
      .spyOn(navigator.clipboard, "writeText")
      .mockRejectedValueOnce(new Error("clipboard denied"))
      .mockResolvedValue(undefined);

    // Rejected clipboard write returns without flipping to Copied
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(screen.queryByText("Copied")).not.toBeInTheDocument();

    // Successful clipboard copy switches to Copied and resets after 1800ms
    vi.useFakeTimers();
    try {
      await act(async () => {
        fireEvent.click(copyBtn);
        await Promise.resolve();
      });
      expect(writeText).toHaveBeenLastCalledWith("const x = 1;");
      expect(screen.getByText("Copied")).toBeInTheDocument();

      act(() => {
        vi.advanceTimersByTime(1850);
      });
      expect(screen.queryByText("Copied")).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }

    // Outgoing (isMine: true) styling variant across mentions, links, quotes, inline code, and code blocks
    rerender(
      <LocaleProvider initialLocale="en">
        <ChatMessageMarkdown
          body={[
            "> Outgoing quote",
            "",
            "Ping @everyone & [Site](https://example.com) https://example.com/bare `cmd`",
            "",
            "```sh",
            "ls -la",
            "```",
          ].join("\n")}
          mentions={["everyone"]}
          isMine
        />
      </LocaleProvider>,
    );
    expect(
      container.querySelector('[data-mention="everyone"]')?.className,
    ).toContain("bg-white/20");
    expect(screen.getByRole("link", { name: "Site" }).className).toContain(
      "text-inherit",
    );
    expect(screen.getByText("cmd").className).toContain("bg-black/20");
    const codeCard = container.querySelector(".wikihub-code") as HTMLElement;
    expect(codeCard).not.toBeNull();
    expect(codeCard.className).toContain("bg-code-bg");
    expect(codeCard.className).toContain("text-code-fg");
    expect(codeCard.className).toContain("min-w-0");
    expect(codeCard.className).toContain("max-w-full");
    expect(codeCard.className).not.toContain("min-w-[210px]");
    expect(codeCard.className).not.toContain("sm:min-w-[260px]");
  });

  it("renders standalone code-only messages outside colored bubbles and keeps mixed text+code inside bubbles", () => {
    const codeOnlyOut: ChatMessage = {
      ...MESSAGES[2]!,
      id: "m-code-only",
      sender_id: ALICE.id,
      reply_to_id: null,
      reply_to: null,
      shared_page: null,
      attachments: [],
      reactions: [],
      body: "```python\nprint('hi')\n```",
      edited_at: "2026-12-10T04:15:00Z",
    };
    const mixedOut: ChatMessage = {
      ...MESSAGES[2]!,
      id: "m-code-mixed",
      sender_id: ALICE.id,
      reply_to_id: null,
      reply_to: null,
      shared_page: null,
      attachments: [],
      reactions: [],
      body: "Here is output:\n```sh\nls -la\n```",
      edited_at: null,
    };
    const codeOnlyIn: ChatMessage = {
      ...MESSAGES[1]!,
      id: "m-code-in",
      sender_id: BOB.id,
      reply_to_id: null,
      reply_to: null,
      shared_page: null,
      attachments: [],
      reactions: [],
      body: "```\nplain\n```",
      edited_at: "2026-12-10T04:16:00Z",
    };
    const codeOnlyUnedited: ChatMessage = {
      ...MESSAGES[2]!,
      id: "m-code-unedited",
      sender_id: ALICE.id,
      reply_to_id: null,
      reply_to: null,
      shared_page: null,
      attachments: [],
      reactions: [],
      body: "```ts\nconst x = 1;\n```",
      edited_at: null,
    };

    expect(isCodeOnlyMarkdown("")).toBe(false);

    const { container } = render(
      <LocaleProvider initialLocale="en">
        <MessageTimeline
          conversation={CONV}
          messages={[codeOnlyOut, mixedOut, codeOnlyIn, codeOnlyUnedited]}
          currentUserId={ALICE.id}
          highlightedMessageId="m-code-only"
          onReply={vi.fn()}
          onEdit={vi.fn()}
          onUnsend={vi.fn()}
          onToggleReaction={vi.fn()}
        />
      </LocaleProvider>,
    );

    const codeOnlyNode = container.querySelector(
      '[data-message-id="m-code-only"] [data-code-only-message="true"]',
    ) as HTMLElement;
    expect(codeOnlyNode).not.toBeNull();
    expect(codeOnlyNode.className).toContain("min-w-0");
    expect(codeOnlyNode.className).toContain("ring-2");
    expect(
      container.querySelector(
        '[data-message-id="m-code-only"] .wh-chat-bubble-mine',
      ),
    ).toBeNull();
    expect(codeOnlyNode.querySelector(".wikihub-code")?.className).toContain(
      "rounded-2xl",
    );

    const mixedNode = container.querySelector(
      '[data-message-id="m-code-mixed"]',
    ) as HTMLElement;
    expect(mixedNode.querySelector(".wh-chat-bubble-mine")).not.toBeNull();
    expect(mixedNode.querySelector(".wikihub-code")?.className).toContain(
      "rounded-xl",
    );

    const codeInNode = container.querySelector(
      '[data-message-id="m-code-in"] [data-code-only-message="true"]',
    ) as HTMLElement;
    expect(codeInNode).not.toBeNull();
    expect(screen.getAllByText("Edited")).toHaveLength(2);
  });

  it("supports @all mentions in group chats, continuous themed composer, quick emoji, hideBackdrop, and non-blocking seen tooltips", async () => {
    const onSend = vi.fn().mockResolvedValue(undefined);
    const user = userEvent.setup();

    const carol: ChatUser = {
      id: "u-carol",
      username: "carol",
      full_name: "Carol Le",
      avatar_url: null,
      is_online: true,
      last_active_at: null,
    };

    const groupConv: ChatConversation = {
      ...CONV,
      kind: "group",
      title: "SysDevOps",
      theme_key: "pride",
      participants: [
        {
          user: ALICE,
          role: "owner",
          joined_at: "2026-01-01T00:00:00Z",
          nickname: null,
          last_read_message_id: null,
          last_read_at: null,
          seen_at: null,
        },
        {
          user: BOB,
          role: "member",
          joined_at: "2026-01-01T00:00:00Z",
          nickname: null,
          last_read_message_id: "m-all-in",
          last_read_at: "2026-02-01T10:05:00Z",
          seen_at: "2026-02-01T10:05:00Z",
        },
        {
          user: carol,
          role: "member",
          joined_at: "2026-01-01T00:00:00Z",
          nickname: null,
          last_read_message_id: "m-all-in",
          last_read_at: "2026-02-01T10:06:00Z",
          seen_at: "2026-02-01T10:06:00Z",
        },
      ],
    };

    const allOutMsg: ChatMessage = {
      ...MESSAGES[2]!,
      id: "m-all-out",
      sender_id: ALICE.id,
      reply_to_id: null,
      reply_to: null,
      shared_page: null,
      attachments: [],
      reactions: [],
      body: "Notice @all today",
      mentions: ["all"],
    };
    const allInMsg: ChatMessage = {
      ...MESSAGES[1]!,
      id: "m-all-in",
      sender_id: BOB.id,
      shared_page: null,
      attachments: [],
      reactions: [],
      body: "Ping @everyone too",
      mentions: ["everyone"],
    };

    const { container, rerender } = render(
      <LocaleProvider initialLocale="en">
        <MessageTimeline
          conversation={groupConv}
          messages={[]}
          currentUserId={ALICE.id}
          loading
          hideBackdrop
          onReply={vi.fn()}
          onEdit={vi.fn()}
          onUnsend={vi.fn()}
          onToggleReaction={vi.fn()}
        />
        <MessageComposer
          conversationKind="group"
          themed
          quickEmoji="🏳️‍🌈"
          participants={[ALICE, BOB, carol]}
          currentUserId={ALICE.id}
          onSend={onSend}
          onSaveEdit={vi.fn()}
          onCancelReplyOrEdit={vi.fn()}
        />
      </LocaleProvider>,
    );

    expect(container.querySelector('[data-chat-backdrop]')).toBeNull();
    expect(container.querySelector(".wh-chat-composer")).not.toBeNull();
    expect(container.querySelector(".wh-chat-composer-input")).not.toBeNull();

    // Quick-send button uses theme quickEmoji
    const quickBtn = screen.getByRole("button", { name: "Send 🏳️‍🌈" });
    await user.click(quickBtn);
    await waitFor(() =>
      expect(onSend).toHaveBeenCalledWith({
        body: "🏳️‍🌈",
        replyToId: null,
        sharedPageId: null,
        files: [],
      }),
    );

    // Group composer autocompletes @all first and inserts @all cleanly
    const input = screen.getByLabelText("Aa");
    await user.type(input, "Hi @al");
    const listbox = screen.getByRole("listbox", { name: "Mention a member" });
    expect(within(listbox).getByText("All members")).toBeInTheDocument();
    expect(within(listbox).getByText("@all · 2")).toBeInTheDocument();
    await user.keyboard("{Enter}");
    expect(input).toHaveValue("Hi @all ");

    await user.type(input, "{Shift>}{Enter}{/Shift}check this");
    expect(
      input.closest(".wh-chat-composer-input")?.className,
    ).toContain("rounded-[18px]");

    // Re-render loaded timeline with hideBackdrop + @all/@everyone + seen avatars
    rerender(
      <LocaleProvider initialLocale="en">
        <MessageTimeline
          conversation={groupConv}
          messages={[allOutMsg, allInMsg]}
          currentUserId={ALICE.id}
          hideBackdrop
          onReply={vi.fn()}
          onEdit={vi.fn()}
          onUnsend={vi.fn()}
          onToggleReaction={vi.fn()}
        />
        <MessageComposer
          conversationKind="direct"
          participants={[ALICE, BOB]}
          currentUserId={ALICE.id}
          onSend={onSend}
          onSaveEdit={vi.fn()}
          onCancelReplyOrEdit={vi.fn()}
        />
      </LocaleProvider>,
    );

    const allBadge = document.querySelector('[data-mention="all"]') as HTMLElement;
    expect(allBadge).toHaveTextContent("@all");
    expect(allBadge.closest("button")).toBeNull();
    const everyoneBadge = document.querySelector('[data-mention="everyone"]') as HTMLElement;
    expect(everyoneBadge).toHaveTextContent("@everyone");
    expect(everyoneBadge.className).toContain("wh-chat-accent-tint");

    // Direct message must not suggest @all
    const dmInput = screen.getByLabelText("Aa");
    await user.type(dmInput, "Hi @al");
    const dmListbox = screen.getByRole("listbox", { name: "Mention a member" });
    expect(within(dmListbox).queryByText("All members")).toBeNull();
    expect(within(dmListbox).getByText("No matching member")).toBeInTheDocument();
  });

  it("triggers onEditLastMessage on empty ArrowUp and places caret at end when editing", async () => {
    const user = userEvent.setup();
    const onEditLastMessage = vi.fn();

    const { rerender } = render(
      <LocaleProvider initialLocale="en">
        <MessageComposer
          onSend={vi.fn().mockResolvedValue(undefined)}
          onSaveEdit={vi.fn().mockResolvedValue(undefined)}
          onCancelReplyOrEdit={vi.fn()}
          onEditLastMessage={onEditLastMessage}
        />
      </LocaleProvider>,
    );

    const input = screen.getByLabelText("Aa") as HTMLTextAreaElement;
    input.focus();

    // Modified ArrowUp does not trigger
    fireEvent.keyDown(input, { key: "ArrowUp", shiftKey: true });
    expect(onEditLastMessage).not.toHaveBeenCalled();

    // Bare ArrowUp when empty triggers quick-edit
    fireEvent.keyDown(input, { key: "ArrowUp" });
    expect(onEditLastMessage).toHaveBeenCalledTimes(1);

    // Non-empty composer does not trigger
    await user.type(input, "Draft line");
    fireEvent.keyDown(input, { key: "ArrowUp" });
    expect(onEditLastMessage).toHaveBeenCalledTimes(1);

    // Entering edit mode puts caret at the end of the text
    const editMsg: ChatMessage = {
      ...MESSAGES[2]!,
      id: "m-edit-caret",
      body: "Hello world",
    };
    rerender(
      <LocaleProvider initialLocale="en">
        <MessageComposer
          editingMessage={editMsg}
          onSend={vi.fn().mockResolvedValue(undefined)}
          onSaveEdit={vi.fn().mockResolvedValue(undefined)}
          onCancelReplyOrEdit={vi.fn()}
          onEditLastMessage={onEditLastMessage}
        />
      </LocaleProvider>,
    );
    const editInput = screen.getByLabelText("Aa") as HTMLTextAreaElement;
    expect(editInput).toHaveValue("Hello world");
    expect(editInput.selectionStart).toBe("Hello world".length);
    expect(editInput.selectionEnd).toBe("Hello world".length);
    fireEvent.keyDown(editInput, { key: "ArrowUp" });
    expect(onEditLastMessage).toHaveBeenCalledTimes(1);
  });
});
