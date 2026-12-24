import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import * as chat from "@/lib/messages/api";
import {
  DESKTOP_NOTIFY_CHANGE_EVENT,
  getDesktopNotificationReason,
  getDesktopNotificationEnabled,
  getDesktopNotificationPermission,
  requestDesktopNotificationPermission,
  setDesktopNotificationEnabled,
  showAppDesktopNotification,
  showMessageDesktopNotification,
} from "@/lib/messages/desktop-notify";
import { formatConversationPreview } from "@/lib/messages/format";
import type { ChatConversation, ChatMessage } from "@/types/api";

const BASE = "/api/v1/messages";

describe("chat REST client: themes, nicknames, pins, forwarding and polls", () => {
  const calls: { path: string; method: string; body: unknown }[] = [];

  beforeEach(() => {
    calls.length = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = new URL(String(input), "http://wiki.test");
        calls.push({
          path: url.pathname,
          method: init?.method ?? "GET",
          body: init?.body ? JSON.parse(String(init.body)) : undefined,
        });
        return new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }),
    );
  });

  afterEach(() => vi.unstubAllGlobals());

  it.each<[string, () => Promise<unknown>, string, string, unknown]>([
    [
      "sets a theme",
      () => chat.updateConversationTheme("c/1", "ocean"),
      "PATCH",
      "/conversations/c%2F1/theme",
      { theme_key: "ocean" },
    ],
    [
      "resets a theme",
      () => chat.updateConversationTheme("c1", null),
      "PATCH",
      "/conversations/c1/theme",
      { theme_key: null },
    ],
    [
      "sets a nickname",
      () => chat.updateParticipantNickname("c/1", "u/2", "Bobby"),
      "PATCH",
      "/conversations/c%2F1/participants/u%2F2/nickname",
      { nickname: "Bobby" },
    ],
    [
      "lists pins",
      () => chat.listPinnedMessages("c/1"),
      "GET",
      "/conversations/c%2F1/pins",
      undefined,
    ],
    ["pins", () => chat.pinMessage("m/1"), "POST", "/messages/m%2F1/pin", {}],
    [
      "unpins",
      () => chat.unpinMessage("m/1"),
      "DELETE",
      "/messages/m%2F1/pin",
      undefined,
    ],
    [
      "forwards to conversations",
      () => chat.forwardMessage("m/1", { conversationIds: ["c1"] }),
      "POST",
      "/messages/m%2F1/forward",
      { conversation_ids: ["c1"], user_ids: [] },
    ],
    [
      "forwards to people",
      () => chat.forwardMessage("m1", { userIds: ["u2"] }),
      "POST",
      "/messages/m1/forward",
      { conversation_ids: [], user_ids: ["u2"] },
    ],
    [
      "creates a poll that is open by default",
      () => chat.createPoll("c/1", { question: "Lunch?", options: ["A", "B"] }),
      "POST",
      "/conversations/c%2F1/polls",
      {
        question: "Lunch?",
        options: ["A", "B"],
        allow_multiple: true,
        allow_add_options: true,
      },
    ],
    [
      "creates a restricted poll",
      () =>
        chat.createPoll("c1", {
          question: "Lunch?",
          options: ["A", "B"],
          allowMultiple: false,
          allowAddOptions: false,
        }),
      "POST",
      "/conversations/c1/polls",
      {
        question: "Lunch?",
        options: ["A", "B"],
        allow_multiple: false,
        allow_add_options: false,
      },
    ],
    [
      "votes",
      () => chat.togglePollVote("p/1", "o1"),
      "POST",
      "/polls/p%2F1/vote",
      { option_id: "o1" },
    ],
    [
      "adds a poll option",
      () => chat.addPollOption("p/1", "Pho"),
      "POST",
      "/polls/p%2F1/options",
      { text: "Pho" },
    ],
    [
      "closes a poll",
      () => chat.closePoll("p/1"),
      "POST",
      "/polls/p%2F1/close",
      {},
    ],
  ])("%s", async (_name, run, method, path, body) => {
    await run();
    expect(calls).toEqual([{ method, path: `${BASE}${path}`, body }]);
  });
});

describe("desktop notifications", () => {
  const originals = {
    notification: Object.getOwnPropertyDescriptor(window, "Notification"),
    secure: Object.getOwnPropertyDescriptor(window, "isSecureContext"),
  };
  let shown: {
    title: string;
    options?: NotificationOptions;
    onclick: (() => void) | null;
    close: ReturnType<typeof vi.fn>;
  }[] = [];
  let permission: () => NotificationPermission;
  let failToShow = false;
  const requestPermission = vi.fn();

  function restore(
    name: "Notification" | "isSecureContext",
    d?: PropertyDescriptor,
  ) {
    if (d) Object.defineProperty(window, name, d);
    else delete (window as unknown as Record<string, unknown>)[name];
  }

  beforeEach(() => {
    window.localStorage.clear();
    shown = [];
    permission = () => "granted";
    failToShow = false;
    requestPermission.mockReset().mockResolvedValue("granted");
    class FakeNotification {
      static get permission() {
        return permission();
      }
      static requestPermission = requestPermission;
      onclick: (() => void) | null = null;
      close = vi.fn();
      constructor(
        public title: string,
        public options?: NotificationOptions,
      ) {
        if (failToShow) throw new TypeError("Illegal constructor");
        shown.push(this);
      }
    }
    Object.defineProperty(window, "Notification", {
      configurable: true,
      value: FakeNotification,
    });
    Object.defineProperty(window, "isSecureContext", {
      configurable: true,
      value: true,
    });
  });

  afterEach(() => {
    restore("Notification", originals.notification);
    restore("isSecureContext", originals.secure);
  });

  const surfaces = [
    {
      name: "chat message",
      show: (id: string, onClick?: () => void, icon?: string) =>
        showMessageDesktopNotification({
          messageId: id,
          title: "Bob",
          body: "Hello",
          icon,
          onClick,
        }),
      tag: "wikihub-msg-1",
    },
    {
      name: "app notification",
      show: (id: string, onClick?: () => void, icon?: string) =>
        showAppDesktopNotification({
          notificationId: id,
          title: "Bob",
          body: "Hello",
          icon,
          onClick,
        }),
      tag: "wikihub-notif-1",
    },
  ];

  describe.each(surfaces)("$name", ({ show, tag }) => {
    it("shows once per id, and focuses the tab, runs the action and closes on click", () => {
      const focus = vi.spyOn(window, "focus").mockImplementation(() => {});
      const onClick = vi.fn();

      expect(show("1", onClick, "/bob.png")).toBe(true);
      expect(show("1", onClick)).toBe(false);
      expect(show("2")).toBe(true);

      expect(shown).toHaveLength(2);
      expect(shown[0]).toMatchObject({
        title: "Bob",
        options: { body: "Hello", icon: "/bob.png", tag, silent: false },
      });
      expect(shown[1]!.options!.icon).toBeUndefined();

      shown[0]!.onclick!();
      expect(focus).toHaveBeenCalledTimes(1);
      expect(onClick).toHaveBeenCalledTimes(1);
      expect(shown[0]!.close).toHaveBeenCalledTimes(1);
    });

    it("still runs the click action when the browser refuses focus", () => {
      vi.spyOn(window, "focus").mockImplementation(() => {
        throw new Error("denied");
      });
      const onClick = vi.fn();
      show("1", onClick);
      shown[0]!.onclick!();
      expect(onClick).toHaveBeenCalledTimes(1);
      expect(shown[0]!.close).toHaveBeenCalledTimes(1);
    });

    it("stays silent when unsupported, not permitted or switched off", () => {
      permission = () => "denied";
      expect(show("1")).toBe(false);

      permission = () => "granted";
      setDesktopNotificationEnabled(false);
      expect(show("1")).toBe(false);

      setDesktopNotificationEnabled(true);
      Object.defineProperty(window, "isSecureContext", {
        configurable: true,
        value: false,
      });
      expect(show("1")).toBe(false);
      expect(shown).toEqual([]);
    });

    it("still shows when storage is blocked, and reports a constructor failure", () => {
      vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
        throw new Error("blocked");
      });
      expect(show("1")).toBe(true);
      failToShow = true;
      expect(show("2")).toBe(false);
      expect(shown).toHaveLength(1);
    });
  });

  it("reports itself unavailable while rendering on the server", () => {
    vi.stubGlobal("window", undefined);
    try {
      expect(getDesktopNotificationReason()).toBe("no_api");
      expect(getDesktopNotificationEnabled()).toBe(true);
      expect(() => setDesktopNotificationEnabled(false)).not.toThrow();
    } finally {
      vi.unstubAllGlobals();
    }
    expect(getDesktopNotificationEnabled()).toBe(true);
  });

  it("ignores a malformed list of already shown app notifications", () => {
    window.localStorage.setItem("wikihub:app-notified-ids", '{"not":"a list"}');
    expect(surfaces[1]!.show("1")).toBe(true);
    expect(surfaces[1]!.show("1")).toBe(false);
  });

  it("defaults to enabled and announces changes even when storage is blocked", () => {
    const changed = vi.fn();
    window.addEventListener(DESKTOP_NOTIFY_CHANGE_EVENT, changed);
    setDesktopNotificationEnabled(false);
    expect(getDesktopNotificationEnabled()).toBe(false);

    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(() => setDesktopNotificationEnabled(false)).not.toThrow();
    expect(getDesktopNotificationEnabled()).toBe(true);
    expect(changed).toHaveBeenCalledTimes(2);
    window.removeEventListener(DESKTOP_NOTIFY_CHANGE_EVENT, changed);
  });

  it("saves the choice even when the change event cannot be dispatched", () => {
    vi.spyOn(window, "dispatchEvent").mockImplementation(() => {
      throw new Error("no events");
    });
    expect(() => setDesktopNotificationEnabled(false)).not.toThrow();
    expect(getDesktopNotificationEnabled()).toBe(false);
  });

  it("asks the browser for permission and falls back to the current one on failure", async () => {
    const changed = vi.fn();
    window.addEventListener(DESKTOP_NOTIFY_CHANGE_EVENT, changed);
    await expect(requestDesktopNotificationPermission()).resolves.toBe(
      "granted",
    );
    expect(changed).toHaveBeenCalledTimes(1);

    permission = () => "denied";
    requestPermission.mockRejectedValueOnce(new Error("no gesture"));
    await expect(requestDesktopNotificationPermission()).resolves.toBe(
      "denied",
    );
    window.removeEventListener(DESKTOP_NOTIFY_CHANGE_EVENT, changed);

    permission = () => {
      throw new Error("blocked");
    };
    expect(getDesktopNotificationPermission()).toBe("unsupported");

    Object.defineProperty(window, "isSecureContext", {
      configurable: true,
      value: false,
    });
    requestPermission.mockClear();
    await expect(requestDesktopNotificationPermission()).resolves.toBe(
      "unsupported",
    );
    expect(requestPermission).not.toHaveBeenCalled();
  });
});

describe("conversation preview of polls and NAS files", () => {
  const t = (key: string, vars?: Record<string, string | number>) =>
    vars ? `${key}(${Object.values(vars).join()})` : key;

  it.each<[Partial<ChatMessage>, string]>([
    [
      { poll: { question: "Lunch?" } as ChatMessage["poll"] },
      "messages.pollPreview(Lunch?)",
    ],
    [
      { nas_share: { name: "plans.pdf" } as ChatMessage["nas_share"] },
      "nas.chat.preview(plans.pdf)",
    ],
  ])("previews %o", (message, expected) => {
    const conversation = {
      kind: "direct",
      participants: [],
      last_message: {
        kind: "text",
        body: "",
        sender_id: "u-bob",
        attachments: [],
        deleted_at: null,
        ...message,
      },
    } as unknown as ChatConversation;
    expect(formatConversationPreview(conversation, "u-me", t)).toBe(expected);
  });

  it.each([
    ["the nickname", " Captain Bob ", "Captain"],
    ["the real name when the nickname is blank", " ", "Robert"],
  ])("names the sender in a group by %s", (_what, nickname, expected) => {
    const sender = { id: "u-bob", username: "bob", full_name: "Robert Tran" };
    const conversation = {
      kind: "group",
      participants: [{ user: sender, nickname }],
      last_message: {
        kind: "text",
        body: "Hi",
        sender_id: "u-bob",
        sender,
        attachments: [],
        deleted_at: null,
      },
    } as unknown as ChatConversation;
    expect(formatConversationPreview(conversation, "u-me", t)).toBe(
      `${expected}: Hi`,
    );
  });
});
