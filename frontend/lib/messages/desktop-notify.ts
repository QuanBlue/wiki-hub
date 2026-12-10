export type DesktopNotificationPermission =
  | NotificationPermission
  | "unsupported";

const DESKTOP_NOTIFY_KEY = "wikihub:chat-desktop-notify";
const LAST_NOTIFIED_MSG_KEY = "wikihub:chat-last-notified-msg";

export function isDesktopNotificationSupported(): boolean {
  return typeof window !== "undefined" && "Notification" in window;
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
}

export async function requestDesktopNotificationPermission(): Promise<DesktopNotificationPermission> {
  if (!isDesktopNotificationSupported()) return "unsupported";
  try {
    return await window.Notification.requestPermission();
  } catch {
    return getDesktopNotificationPermission();
  }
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
