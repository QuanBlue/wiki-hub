import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { MailSummaryProvider } from "@/components/layout/mail-summary-provider";
import { NotificationBell } from "@/components/layout/notification-bell";
import { NotificationsProvider } from "@/components/layout/notifications-provider";
import { api, ApiError } from "@/lib/api-client";
import { translate } from "@/lib/i18n/core";
import { describeNotification, notificationMeta } from "@/lib/notification-meta";
import { formatRelative } from "@/lib/relative-time";
import type { AppNotification, MailSummary, NotificationSummary } from "@/types/api";

const { routerPush } = vi.hoisted(() => ({ routerPush: vi.fn() }));
vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), {
    success: vi.fn(),
    info: vi.fn(),
    warning: vi.fn(),
    error: vi.fn(),
  }),
}));
vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({ refresh: vi.fn(), push: routerPush }),
}));
vi.mock("@/lib/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api-client")>()),
  api: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn(), delete: vi.fn() },
}));

const t = (key: string, vars?: Record<string, string | number>) => translate("en", key, vars);

function note(overrides: Partial<AppNotification> = {}): AppNotification {
  return {
    id: "n-1",
    kind: "space_member_added",
    params: { space: "Docs", role: "editor" },
    link: "/spaces/docs",
    actor_name: "Ada Admin",
    created_at: new Date(Date.now() - 5 * 60_000).toISOString(),
    read_at: null,
    ...overrides,
  };
}

const NONE: NotificationSummary = { unread_count: 0, latest_at: null };

const NO_MAILBOX: MailSummary = {
  has_mailbox: false,
  mailbox_id: null,
  mailbox_email: null,
  health_status: null,
  health_error: null,
  unread_count: 0,
  can_send_account_mail: false,
};

function mount(
  items: AppNotification[],
  { unread = items.filter((n) => !n.read_at).length, mail = NO_MAILBOX } = {},
) {
  const summary: NotificationSummary = {
    unread_count: unread,
    latest_at: items[0]?.created_at ?? null,
  };
  vi.mocked(api.get).mockImplementation(async (path: string) =>
    path.includes("/notifications/summary")
      ? summary
      : { items, total: items.length, limit: 20, offset: 0 },
  );
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <NotificationsProvider initial={summary}>
        <MailSummaryProvider initial={mail} poll={false}>
          <NotificationBell />
        </MailSummaryProvider>
      </NotificationsProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.mocked(api.get).mockReset();
  vi.mocked(api.post).mockReset();
  vi.mocked(api.patch).mockReset();
  routerPush.mockReset();
  vi.mocked(toast.warning).mockReset();
});

describe("the bell", () => {
  it("is there for everyone, not only administrators", () => {
    mount([]);

    expect(screen.getByRole("button", { name: "Notifications" })).toBeInTheDocument();
  });

  it("shows the unread count on the badge and in its accessible name", () => {
    mount([note(), note({ id: "n-2" })]);

    const bell = screen.getByRole("button", { name: "Notifications (2 unread)" });
    expect(bell).toHaveTextContent("2");
  });

  it("has no badge once everything is read", () => {
    mount([note({ read_at: new Date().toISOString() })]);

    expect(screen.getByRole("button", { name: "Notifications" })).not.toHaveTextContent(/\d/);
  });

  it("lists what happened in words, newest first, each leading where it belongs", async () => {
    mount([
      note(),
      note({
        id: "n-2",
        kind: "password_reset_by_admin",
        params: {},
        link: null,
        read_at: new Date().toISOString(),
      }),
    ]);
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: /Notifications/ }));

    const added = await screen.findByRole("link", { name: /added you to the space Docs as editor/ });
    expect(added).toHaveAttribute("href", "/spaces/docs");
    // Markers are parsed away, not shown literally - the actor's name and the
    // space's name are emphasised (bold, code) rather than surrounded by them.
    expect(added).toHaveTextContent("Ada Admin added you to the space Docs as editor.");
    expect(added.querySelector("strong")).toHaveTextContent("Ada Admin");
    expect(added.querySelector("code")).toHaveTextContent("Docs");
    expect(added.querySelector("em")).toHaveTextContent("editor");
    expect(added).toHaveTextContent("5 minutes ago");
    // Unread ones say so; read ones do not.
    expect(within(added).getByRole("img", { name: "Unread" })).toBeInTheDocument();
    const reset = screen.getByRole("button", { name: /reset your password/ });
    expect(within(reset).queryByRole("img", { name: "Unread" })).toBeNull();
  });

  it("marks a notification read when it is opened, then goes to it", async () => {
    mount([note()]);
    vi.mocked(api.post).mockResolvedValue(note({ read_at: new Date().toISOString() }));
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /Notifications/ }));

    await user.click(await screen.findByRole("link", { name: /added you to the space/ }));

    expect(api.post).toHaveBeenCalledWith("/api/v1/notifications/n-1/open");
    await waitFor(() => expect(routerPush).toHaveBeenCalledWith("/spaces/docs"));
  });

  it("says the target is gone, drops the row and does not navigate when it was deleted", async () => {
    mount([note(), note({ id: "n-2", link: "/spaces/other" })]);
    vi.mocked(api.post).mockRejectedValue(
      new ApiError(404, "notification_target_gone", "This item no longer exists."),
    );
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /Notifications/ }));
    const links = await screen.findAllByRole("link", { name: /added you to the space/ });
    expect(links).toHaveLength(2);

    await user.click(links[0]);

    await waitFor(() =>
      expect(toast.warning).toHaveBeenCalledWith(
        "That comment, page or request no longer exists, so the notification was removed.",
      ),
    );
    expect(routerPush).not.toHaveBeenCalled();
  });

  it("still navigates when confirming the target fails for another reason", async () => {
    mount([note()]);
    vi.mocked(api.post).mockRejectedValue(new ApiError(500, "boom", "boom"));
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /Notifications/ }));

    await user.click(await screen.findByRole("link", { name: /added you to the space/ }));

    await waitFor(() => expect(routerPush).toHaveBeenCalledWith("/spaces/docs"));
    expect(toast.warning).not.toHaveBeenCalled();
  });

  it("marks everything read in one go, and offers that only while something is unread", async () => {
    mount([note(), note({ id: "n-2" })]);
    // Once the server has been told, it reports nothing unread any more.
    vi.mocked(api.post).mockImplementation(async () => {
      vi.mocked(api.get).mockImplementation(async (path: string) =>
        path.includes("/notifications/summary")
          ? NONE
          : { items: [], total: 0, limit: 20, offset: 0 },
      );
    });
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /Notifications/ }));

    await user.click(await screen.findByRole("button", { name: /Mark all as read/ }));

    expect(api.post).toHaveBeenCalledWith("/api/v1/notifications/read-all");
    expect(screen.queryByRole("img", { name: "Unread" })).toBeNull();
    await waitFor(() =>
      expect(screen.getByRole("button", { name: /Mark all as read/ })).toBeDisabled(),
    );
  });

  it("is calm when there is nothing to show", async () => {
    mount([]);
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: "Notifications" }));

    expect(await screen.findByText("You're all caught up")).toBeInTheDocument();
  });

  it("only offers Requests to someone who has the Requests inbox", async () => {
    const user = userEvent.setup();
    const { unmount } = mount([note()]);
    await user.click(screen.getByRole("button", { name: /Notifications/ }));
    await screen.findByRole("link", { name: /added you/ });
    expect(screen.queryByRole("link", { name: "Open Requests" })).toBeNull();
    unmount();

    mount([note()], {
      // Any system administrator - a mailbox of their own is not needed.
      mail: { ...NO_MAILBOX, has_inbox: true },
    });
    await user.click(screen.getByRole("button", { name: /Notifications/ }));
    expect(await screen.findByRole("link", { name: "Open Requests" })).toHaveAttribute(
      "href",
      "/admin/inbox",
    );
  });

  it("copes with a kind it has never heard of", async () => {
    mount([note({ kind: "something_new", params: {}, link: null })]);
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: /Notifications/ }));

    expect(await screen.findByText("Something changed on your account.")).toBeInTheDocument();
  });

  it("says so if the list cannot be loaded", async () => {
    vi.mocked(api.get).mockImplementation(async (path: string) => {
      if (path.includes("/summary")) return NONE;
      throw new Error("down");
    });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <NotificationsProvider initial={NONE}>
          <NotificationBell />
        </NotificationsProvider>
      </QueryClientProvider>,
    );
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: "Notifications" }));

    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent("Could not load your notifications."),
    );
  });
});

describe("how each kind is worded and coloured", () => {
  // `describeNotification` itself returns the raw dictionary string, markers
  // and all - it is whoever displays it (the bell, a toast) that parses them
  // with `richText`, so the expected strings here keep the ** / ` / * marks.
  it.each([
    [
      "space_role_changed",
      { space: "Docs", role: "admin" },
      "**Ada** changed your role in `Docs` to *administrator*.",
    ],
    [
      "space_permission_granted",
      { space: "Docs", permission: "export" },
      "**Ada** gave you *export* access to `Docs`.",
    ],
    ["space_owner_added", { space: "Docs" }, "**Ada** made you an owner of `Docs`."],
    [
      "group_member_removed",
      { group: "Ops" },
      "**Ada** removed you from the group `Ops`.",
    ],
    ["role_changed", { role: "member" }, "**Ada** changed your role to *member*."],
    [
      "admin_request",
      { name: "Quân", type: "account" },
      "New *account request* from `Quân`.",
    ],
    [
      "chat_mention",
      { conversation: "Ops", preview: "check @ada" },
      "**Ada** mentioned you in *Ops*: check @ada",
    ],
    [
      "chat_mention_direct",
      { preview: "hello @ada" },
      "**Ada** mentioned you in a message: hello @ada",
    ],
  ])("%s", (kind, params, sentence) => {
    expect(
      describeNotification(t, note({ kind, params, actor_name: "Ada" })),
    ).toBe(sentence);
  });

  it("falls back to 'An administrator' when nobody in particular did it", () => {
    expect(
      describeNotification(t, note({ kind: "account_enabled", params: {}, actor_name: null })),
    ).toBe("**An administrator** switched your account back on.");
  });

  it("colours good news, changes and removals differently", () => {
    expect(notificationMeta("space_member_added").tone).toBe("success");
    expect(notificationMeta("role_changed").tone).toBe("info");
    expect(notificationMeta("space_member_removed").tone).toBe("warning");
    expect(notificationMeta("password_reset_by_admin").tone).toBe("warning");
    expect(notificationMeta("chat_mention").tone).toBe("info");
    expect(notificationMeta("chat_mention_direct").tone).toBe("info");
    expect(notificationMeta("who_knows").tone).toBe("info");
  });
});

describe("formatRelative", () => {
  const now = Date.parse("2026-09-28T12:00:00Z");

  it.each([
    ["2026-09-28T11:59:40Z", "now"],
    ["2026-09-28T11:55:00Z", "5 minutes ago"],
    ["2026-09-28T09:00:00Z", "3 hours ago"],
    ["2026-09-27T11:00:00Z", "yesterday"],
    ["2026-09-21T12:00:00Z", "7 days ago"],
  ])("%s reads as %s", (iso, expected) => {
    expect(formatRelative(iso, "en", now)).toBe(expected);
  });
});

describe("the bell - links on the page already open", () => {
  const open = async (items: AppNotification[]) => {
    mount(items);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /Notifications/ }));
    return user;
  };

  it("reveals a comment on the open page without navigating, once per hash", async () => {
    const seen = vi.fn();
    window.addEventListener("hashchange", seen);
    const push = vi.spyOn(window.history, "pushState");
    const user = await open([note({ link: `${window.location.pathname}#comment-9` })]);

    const link = await screen.findByRole("link", { name: /added you to the space/ });
    await user.click(link);
    await waitFor(() => expect(push).toHaveBeenCalledTimes(1));
    expect(window.location.hash).toBe("#comment-9");
    expect(seen).toHaveBeenCalledTimes(1);

    await waitFor(() => expect(screen.queryByRole("link", { name: /added you to the space/ })).not.toBeInTheDocument());
    await user.click(screen.getByRole("button", { name: /Notifications/ }));
    await user.click(await screen.findByRole("link", { name: /added you to the space/ }));
    await waitFor(() => expect(seen).toHaveBeenCalledTimes(2));
    expect(push).toHaveBeenCalledTimes(1);
    window.removeEventListener("hashchange", seen);
    window.history.replaceState(null, "", window.location.pathname);
  });

  it("lets modified clicks and other pages navigate normally", async () => {
    const push = vi.spyOn(window.history, "pushState").mockImplementation(() => {});
    const user = await open([
      note({ id: "a", link: `${window.location.pathname}#comment-1` }),
      note({ id: "b", link: "/elsewhere#x" }),
      note({ id: "c", link: `${window.location.pathname}` }),
    ]);
    const links = await screen.findAllByRole("link");
    await user.keyboard("{Control>}");
    await user.click(links[0]);
    await user.keyboard("{/Control}");
    await user.click(links[1]);
    await user.click(links[2]);
    expect(push).not.toHaveBeenCalled();
  });

  it("caps a long list at a few rows' height", async () => {
    const rect = (top: number, bottom: number) => ({ top, bottom }) as DOMRect;
    const original = Element.prototype.getBoundingClientRect;
    Element.prototype.getBoundingClientRect = function () {
      return this.tagName === "UL" || this.getAttribute("role") === "list" ? rect(0, 10) : rect(0, 40);
    };
    try {
      await open(Array.from({ length: 12 }, (_, i) => note({ id: `n-${i}` })));
      await screen.findAllByRole("link");
    } finally {
      Element.prototype.getBoundingClientRect = original;
    }
  });

  describe("desktop alerts", () => {
    const secure = Object.getOwnPropertyDescriptor(window, "isSecureContext");

    /** A browser whose permission is still open, and answers the request with `answer`. */
    function browser(answer: () => Promise<NotificationPermission>) {
      const fake = {
        permission: "default" as NotificationPermission,
        requestPermission: vi.fn(async () => (fake.permission = await answer())),
      };
      vi.stubGlobal("Notification", fake);
      return fake;
    }

    beforeEach(() => {
      Object.defineProperty(window, "isSecureContext", { configurable: true, value: true });
      vi.mocked(toast.success).mockReset();
      vi.mocked(toast.info).mockReset();
    });
    afterEach(() => {
      vi.unstubAllGlobals();
      window.localStorage.clear();
      if (secure) Object.defineProperty(window, "isSecureContext", secure);
      else Reflect.deleteProperty(window, "isSecureContext");
    });

    it("turns alerts on once the browser allows them, and stops offering", async () => {
      browser(async () => "granted");
      const user = await open([]);
      await user.click(await screen.findByRole("button", { name: "Allow" }));

      await waitFor(() =>
        expect(toast.success).toHaveBeenCalledWith("Desktop notifications enabled"),
      );
      expect(window.localStorage.getItem("wikihub:chat-desktop-notify")).toBe("1");
      expect(screen.queryByRole("button", { name: "Allow" })).toBeNull();
    });

    it("says the browser blocks them when refused, until that is dismissed", async () => {
      browser(async () => "denied");
      const user = await open([]);
      await user.click(await screen.findByRole("button", { name: "Allow" }));

      const blocked = "Desktop notifications are blocked in browser settings";
      expect(await screen.findByText(blocked)).toBeInTheDocument();
      expect(toast.info).toHaveBeenCalledWith(blocked);
      expect(toast.success).not.toHaveBeenCalled();

      await user.click(screen.getByRole("button", { name: "Close" }));
      expect(screen.queryByText(blocked)).toBeNull();
    });

    it("explains that they need HTTPS when the page turns out not to be secure", async () => {
      browser(async () => "granted");
      const user = await open([]);
      const allow = await screen.findByRole("button", { name: "Allow" });
      Object.defineProperty(window, "isSecureContext", { configurable: true, value: false });
      await user.click(allow);

      const needsHttps = "Desktop notifications require HTTPS or localhost";
      expect(await screen.findByText(needsHttps)).toBeInTheDocument();
      expect(toast.info).toHaveBeenCalledWith(needsHttps);
      expect(window.localStorage.getItem("wikihub:chat-desktop-notify")).toBeNull();
    });
  });
});

describe("the bell's menu, opened and left", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    Reflect.deleteProperty(window, "isSecureContext");
  });

  it("drops a list that arrives after the menu was closed", async () => {
    mount([note()]);
    const lists: ((page: unknown) => void)[] = [];
    vi.mocked(api.get).mockImplementation(
      (path: string) =>
        (path.includes("/summary")
          ? Promise.resolve({ unread_count: 1, latest_at: null })
          : new Promise((resolve) => lists.push(resolve))) as never,
    );
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /Notifications/ }));
    await waitFor(() => expect(lists).toHaveLength(1));
    await user.keyboard("{Escape}");
    const calls = vi.mocked(api.get).mock.calls.length;

    await act(async () =>
      lists[0]({ items: [note({ params: { space: "Late", role: "editor" } })], total: 1, limit: 20, offset: 0 }),
    );

    // Not kept, and the count is not read again for it.
    expect(vi.mocked(api.get).mock.calls).toHaveLength(calls);
    await user.click(screen.getByRole("button", { name: /Notifications/ }));
    expect(screen.queryByText("Late")).toBeNull();
  });

  it("is not troubled by a change of height reported after the list has gone", async () => {
    // An empty list of entries: the popover library observes sizes too, and reads it.
    const reports: ((entries: unknown[]) => void)[] = [];
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(report: (entries: unknown[]) => void) {
          reports.push(report);
        }
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    );
    mount([note()]);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /Notifications/ }));
    await screen.findByRole("link", { name: /added you/ });
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("link", { name: /added you/ })).toBeNull());

    expect(reports.length).toBeGreaterThan(0);
    expect(() => act(() => reports.forEach((report) => report([])))).not.toThrow();
  });

  it("puts the offer of desktop alerts away when it is dismissed", async () => {
    Object.defineProperty(window, "isSecureContext", { configurable: true, value: true });
    vi.stubGlobal("Notification", { permission: "default", requestPermission: vi.fn() });
    mount([]);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /Notifications/ }));
    expect(await screen.findByRole("button", { name: "Allow" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Close" }));

    expect(screen.queryByRole("button", { name: "Allow" })).toBeNull();
    expect(Notification.requestPermission).not.toHaveBeenCalled();
  });

  it("closes when it leads to the Requests", async () => {
    mount([note()], { mail: { ...NO_MAILBOX, has_inbox: true } });
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /Notifications/ }));
    const stay = (event: Event) => event.preventDefault();
    document.addEventListener("click", stay, true);
    try {
      await user.click(await screen.findByRole("link", { name: "Open Requests" }));
    } finally {
      document.removeEventListener("click", stay, true);
    }
    await waitFor(() => expect(screen.queryByRole("link", { name: "Open Requests" })).toBeNull());
  });
});
