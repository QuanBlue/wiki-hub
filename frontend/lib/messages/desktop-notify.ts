export type DesktopNotificationPermission =
  | NotificationPermission
  | "unsupported";

export type DesktopNotificationSupportReason =
  | "supported"
  | "insecure_context"
  | "no_api";

export const DESKTOP_NOTIFY_CHANGE_EVENT = "wikihub:desktop-notify-changed";

const DESKTOP_NOTIFY_KEY = "wikihub:chat-desktop-notify";
const LAST_NOTIFIED_MSG_KEY = "wikihub:chat-last-notified-msg";
const APP_NOTIFIED_IDS_KEY = "wikihub:app-notified-ids";

function dispatchDesktopNotifyChange(): void {
  if (typeof window === "undefined") return;
  try {
    window.dispatchEvent(new Event(DESKTOP_NOTIFY_CHANGE_EVENT));
  } catch {
    // ignore event dispatch errors
  }
}

export function getDesktopNotificationReason(): DesktopNotificationSupportReason {
  if (typeof window === "undefined") return "no_api";
  if (window.isSecureContext === false) return "insecure_context";
  if (!("Notification" in window)) return "no_api";
  return "supported";
}

export function isDesktopNotificationSupported(): boolean {
  return getDesktopNotificationReason() === "supported";
}

export function getDesktopNotificationPermission(): DesktopNotificationPermission {
  if (!isDesktopNotificationSupported()) return "unsupported";
  try {
    return window.Notification.permission;
  } catch {
    return "unsupported";
  }
}

export function getDesktopNotificationEnabled(): boolean {
  if (typeof window === "undefined") return true;
  try {
    const raw = window.localStorage.getItem(DESKTOP_NOTIFY_KEY);
    return raw !== "0";
  } catch {
    return true;
  }
}

export function setDesktopNotificationEnabled(enabled: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(DESKTOP_NOTIFY_KEY, enabled ? "1" : "0");
  } catch {
    // ignore storage errors
  }
  dispatchDesktopNotifyChange();
}

export async function requestDesktopNotificationPermission(): Promise<DesktopNotificationPermission> {
  if (!isDesktopNotificationSupported()) return "unsupported";
  try {
    const result = await window.Notification.requestPermission();
    dispatchDesktopNotifyChange();
    return result;
  } catch {
    return getDesktopNotificationPermission();
  }
}

export function stripRichTextMarkers(text: string): string {
  return text
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1");
}

export function showMessageDesktopNotification({
  messageId,
  title,
  body,
  icon,
  onClick,
}: {
  messageId: string;
  title: string;
  body: string;
  icon?: string | null;
  onClick?: () => void;
}): boolean {
  if (!isDesktopNotificationSupported()) return false;
  if (getDesktopNotificationPermission() !== "granted") return false;
  if (!getDesktopNotificationEnabled()) return false;

  // Deduplicate across multiple open tabs for the same incoming message ID.
  try {
    const prevId = window.localStorage.getItem(LAST_NOTIFIED_MSG_KEY);
    if (prevId === messageId) return false;
    window.localStorage.setItem(LAST_NOTIFIED_MSG_KEY, messageId);
  } catch {
    // ignore storage errors
  }

  try {
    const notif = new window.Notification(title, {
      body,
      icon: icon || undefined,
      tag: `wikihub-msg-${messageId}`,
      silent: false,
    });
    notif.onclick = () => {
      try {
        window.focus();
      } catch {
        // ignore focus errors
      }
      onClick?.();
      notif.close();
    };
    return true;
  } catch {
    return false;
  }
}

export function showAppDesktopNotification({
  notificationId,
  title,
  body,
  icon,
  onClick,
}: {
  notificationId: string;
  title: string;
  body: string;
  icon?: string | null;
  onClick?: () => void;
}): boolean {
  if (!isDesktopNotificationSupported()) return false;
  if (getDesktopNotificationPermission() !== "granted") return false;
  if (!getDesktopNotificationEnabled()) return false;

  try {
    const raw = window.localStorage.getItem(APP_NOTIFIED_IDS_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    const seen = Array.isArray(parsed)
      ? parsed.filter((v): v is string => typeof v === "string")
      : [];
    if (seen.includes(notificationId)) return false;
    const next = [...seen, notificationId].slice(-20);
    window.localStorage.setItem(APP_NOTIFIED_IDS_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }

  try {
    const notif = new window.Notification(title, {
      body,
      icon: icon || undefined,
      tag: `wikihub-notif-${notificationId}`,
      silent: false,
    });
    notif.onclick = () => {
      try {
        window.focus();
      } catch {
        // ignore focus errors
      }
      onClick?.();
      notif.close();
    };
    return true;
  } catch {
    return false;
  }
}
