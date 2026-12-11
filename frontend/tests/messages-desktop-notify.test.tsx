import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { NotificationBell } from "@/components/layout/notification-bell";
import { NotificationsProvider } from "@/components/layout/notifications-provider";
import { MessengerTopBarButton } from "@/components/messages/messenger-top-bar-button";
import { LocaleProvider } from "@/lib/i18n/context";
import {
  getDesktopNotificationPermission,
  getDesktopNotificationReason,
  showAppDesktopNotification,
  stripRichTextMarkers,
} from "@/lib/messages/desktop-notify";
import type { AppNotification, NotificationSummary, Page } from "@/types/api";

const m = vi.hoisted(() => ({
  routerPush: vi.fn(),
  apiGet: vi.fn(),
  apiPatch: vi.fn(),
  apiPost: vi.fn(),
  toastSuccess: vi.fn(),
  toastInfo: vi.fn(),
  toastWarning: vi.fn(),
  requestDesktopNotify: vi.fn().mockResolvedValue("granted"),
  desktopNotifyPermission: "default" as NotificationPermission | "unsupported",
  notifSpy: vi.fn(),
  requestPermissionSpy: vi.fn().mockResolvedValue("granted"),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: m.routerPush }),
  usePathname: () => "/spaces/ENG",
}));

vi.mock("sonner", () => ({
  toast: {
    success: m.toastSuccess,
    info: m.toastInfo,
    warning: m.toastWarning,
    error: vi.fn(),
  },
}));

vi.mock("@/lib/api-client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api-client")>();
  return {
    ...actual,
    api: {
      ...actual.api,
      get: m.apiGet,
      patch: m.apiPatch,
      post: m.apiPost,
    },
  };
});

vi.mock("@/components/messages/messages-provider", async (importOriginal) => ({
  ...(await importOriginal<
    typeof import("@/components/messages/messages-provider")
  >()),
  useMessages: () => ({
    chatEnabled: true,
    isImpersonating: false,
    currentUser: {
      id: "u-1",
      username: "alice",
      email: "alice@example.com",
      full_name: "Alice",
      role: "admin",
      avatar_url: null,
      is_active: true,
      created_at: "2026-01-01T00:00:00Z",
    },
    summary: { unread_messages: 0, unread_conversations: 0 },
    conversations: [],
    conversationsLoaded: true,
    presence: {},
    typingByConversation: {},
    openWindowIds: [],
    minimizedIds: [],
    activeWorkspaceConversationId: null,
    setActiveWorkspaceConversationId: vi.fn(),
    soundEnabled: true,
    setSoundEnabled: vi.fn(),
    desktopNotifyEnabled: true,
    desktopNotifyPermission: m.desktopNotifyPermission,
    toggleDesktopNotify: vi.fn(),
    requestDesktopNotify: m.requestDesktopNotify,
    openDirectChat: vi.fn(),
    openConversation: vi.fn(),
    minimizeWindow: vi.fn(),
    closeWindow: vi.fn(),
    markConversationRead: vi.fn(),
    toggleMute: vi.fn(),
    sendTyping: vi.fn(),
    refreshConversations: vi.fn(),
    refreshSummary: vi.fn(),
    upsertConversation: vi.fn(),
    removeConversation: vi.fn(),
    subscribeEvents: () => () => {},
  }),
}));

const origNotification = window.Notification;
const origSecureDescriptor = Object.getOwnPropertyDescriptor(
  window,
  "isSecureContext",
);

function mockBrowserNotification(permission: NotificationPermission) {
  m.notifSpy.mockClear();
  m.requestPermissionSpy.mockClear();
  m.requestPermissionSpy.mockResolvedValue("granted");

  class MockNotification {
    static permission: NotificationPermission = permission;
    static requestPermission = m.requestPermissionSpy;
    onclick: ((this: Notification, ev: Event) => unknown) | null = null;
    close = vi.fn();
    constructor(title: string, options?: NotificationOptions) {
      m.notifSpy(title, options);
    }
  }

  Object.defineProperty(window, "Notification", {
    configurable: true,
    writable: true,
    value: MockNotification,
  });
}

function setSecureContext(secure: boolean) {
  Object.defineProperty(window, "isSecureContext", {
    configurable: true,
    value: secure,
  });
}

describe("OS / Windows desktop notification helpers, prompts, and dispatch", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    setSecureContext(true);
    mockBrowserNotification("granted");
    m.desktopNotifyPermission = "default";
    m.apiGet.mockResolvedValue({ items: [], total: 0 });
  });

  afterEach(() => {
    if (origNotification) {
      Object.defineProperty(window, "Notification", {
        configurable: true,
        writable: true,
        value: origNotification,
      });
    } else {
      delete (window as { Notification?: unknown }).Notification;
    }
    if (origSecureDescriptor) {
      Object.defineProperty(window, "isSecureContext", origSecureDescriptor);
    }
  });

  it("reports insecure_context / unsupported when isSecureContext is false and deduplicates app OS notifications", () => {
    setSecureContext(false);
    expect(getDesktopNotificationReason()).toBe("insecure_context");
    expect(getDesktopNotificationPermission()).toBe("unsupported");

    setSecureContext(true);
    expect(getDesktopNotificationReason()).toBe("supported");
    expect(getDesktopNotificationPermission()).toBe("granted");

    expect(stripRichTextMarkers("**Bob** mentioned you in `Runbook`")).toBe(
      "Bob mentioned you in Runbook",
    );

    const first = showAppDesktopNotification({
      notificationId: "n-1",
      title: "WikiHub",
      body: "Bob mentioned you in Runbook",
    });
    const dup = showAppDesktopNotification({
      notificationId: "n-1",
      title: "WikiHub",
      body: "Bob mentioned you in Runbook",
    });
    expect(first).toBe(true);
    expect(dup).toBe(false);
    expect(m.notifSpy).toHaveBeenCalledTimes(1);
    expect(m.notifSpy).toHaveBeenCalledWith(
      "WikiHub",
      expect.objectContaining({
        body: "Bob mentioned you in Runbook",
        tag: "wikihub-notif-n-1",
      }),
    );
  });

  it("keeps MessengerTopBarButton Allow button outside truncated prompt span and requests permission on click", async () => {
    mockBrowserNotification("default");
    m.desktopNotifyPermission = "default";

    render(
      <LocaleProvider initialLocale="en">
        <MessengerTopBarButton />
      </LocaleProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Messages" }));

    const allowBtn = await screen.findByRole("button", { name: "Allow" });
    expect(allowBtn.closest(".truncate")).toBeNull();

    fireEvent.click(allowBtn);
    await waitFor(() => {
      expect(m.requestDesktopNotify).toHaveBeenCalledTimes(1);
    });
  });

  it("shows NotificationBell Allow banner on default permission and HTTPS hint on insecure context", async () => {
    mockBrowserNotification("default");
    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    const { rerender } = render(
      <QueryClientProvider client={qc}>
        <LocaleProvider initialLocale="en">
          <NotificationBell />
        </LocaleProvider>
      </QueryClientProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Notifications" }));
    const allowBtn = await screen.findByRole("button", { name: "Allow" });
    fireEvent.click(allowBtn);
    await waitFor(() => {
      expect(m.requestPermissionSpy).toHaveBeenCalledTimes(1);
    });

    // Simulate insecure HTTP context (e.g. LAN HTTP origin)
    setSecureContext(false);
    rerender(
      <QueryClientProvider client={qc}>
        <LocaleProvider initialLocale="en">
          <NotificationBell />
        </LocaleProvider>
      </QueryClientProvider>,
    );
    fireEvent(window, new Event("focus"));

    expect(
      await screen.findByText("Desktop notifications require HTTPS or localhost"),
    ).toBeInTheDocument();
  });

  it("dispatches OS desktop notification for fresh non-chat notifications and skips chat mentions", async () => {
    mockBrowserNotification("granted");
    const initialSummary: NotificationSummary = {
      unread_count: 0,
      latest_at: null,
    };
    const nextSummary: NotificationSummary = {
      unread_count: 2,
      latest_at: "2026-12-11T05:00:00Z",
    };

    const pageItems: Page<AppNotification> = {
      items: [
        {
          id: "notif-comment-1",
          kind: "comment_mention",
          params: { page: "Runbook", space: "ENG" },
          link: "/spaces/ENG/pages/runbook#comment-1",
          actor_name: "Bob",
          created_at: "2026-12-11T05:00:00Z",
          read_at: null,
        },
        {
          id: "notif-chat-1",
          kind: "chat_mention",
          params: {},
          link: "/messages?c=c1",
          actor_name: "Bob",
          created_at: "2026-12-11T04:59:59Z",
          read_at: null,
        },
      ],
      total: 2,
      limit: 5,
      offset: 0,
    };

    m.apiGet.mockImplementation((url: string) => {
      if (url.includes("/notifications/summary")) {
        return Promise.resolve(nextSummary);
      }
      if (url.includes("/notifications?unread=true")) {
        return Promise.resolve(pageItems);
      }
      return Promise.resolve({ items: [], total: 0 });
    });

    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={qc}>
        <LocaleProvider initialLocale="en">
          <NotificationsProvider initial={initialSummary}>
            <div>child</div>
          </NotificationsProvider>
        </LocaleProvider>
      </QueryClientProvider>,
    );

    // Trigger summary query refetch so `latest` advances from null to 2026-12-11T05:00:00Z
    await qc.invalidateQueries({ queryKey: ["notifications", "summary"] });

    await waitFor(() => {
      expect(m.notifSpy).toHaveBeenCalledTimes(1);
    });
    expect(m.notifSpy).toHaveBeenCalledWith(
      "WikiHub",
      expect.objectContaining({
        tag: "wikihub-notif-notif-comment-1",
      }),
    );
  });
});
