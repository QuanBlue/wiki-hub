import { formatSystemEvent } from "@/components/messages/messages-provider";
import { formatRelative } from "@/lib/relative-time";
import type { ChatConversation, ChatMessage, ChatUser } from "@/types/api";

export const QUICK_EDIT_WINDOW_MS = 5 * 60 * 1000;

/**
 * Return the caller's newest non-deleted text message created within 5 minutes,
 * or null when no recent editable message exists.
 */
export function findRecentEditableMessage(
  messages: readonly ChatMessage[],
  currentUserId: string | null | undefined,
  nowMs = Date.now(),
): ChatMessage | null {
  if (!currentUserId) return null;
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const msg = messages[i]!;
    if (
      msg.sender_id !== currentUserId ||
      msg.kind !== "text" ||
      msg.deleted_at !== null ||
      msg.poll ||
      msg.body.trim().length === 0
    ) {
      continue;
    }
    const createdMs = new Date(msg.created_at).getTime();
    return Number.isFinite(createdMs) && nowMs - createdMs <= QUICK_EDIT_WINDOW_MS
      ? msg
      : null;
  }
  return null;
}

export function formatPresenceLabel(
  user: ChatUser | null | undefined,
  locale: string,
  t: (key: string, vars?: Record<string, string | number>) => string,
): string {
  if (!user) return "";
  if (user.is_online) return t("messages.activeNow");
  if (!user.last_active_at) return t("messages.offline");
  return t("messages.activeRelative", {
    relative: formatRelative(user.last_active_at, locale),
  });
}

export function formatConversationPreview(
  conv: ChatConversation,
  currentUserId: string | null | undefined,
  t: (key: string, vars?: Record<string, string | number>) => string,
): string {
  const msg = conv.last_message;
  if (!msg) return t("messages.noMessagesYet");
  if (msg.kind === "system") {
    return formatSystemEvent(t, msg.system_event) || t("messages.noMessagesYet");
  }
  if (msg.deleted_at) {
    return t("messages.unsentLabel");
  }

  let content = msg.body.trim();
  if (msg.poll) {
    content = t("messages.pollPreview", { question: msg.poll.question });
  } else if (!content && msg.attachments.length > 0) {
    const imgCount = msg.attachments.filter((a) => a.is_image).length;
    content =
      imgCount === msg.attachments.length
        ? t("messages.sentImagesPreview", { count: imgCount })
        : t("messages.sentFilesPreview", { count: msg.attachments.length });
  } else if (!content && msg.shared_page) {
    content = t("messages.sharedPagePreview");
  } else if (!content && msg.nas_share?.name) {
    content = t("nas.chat.preview", { name: msg.nas_share.name });
  }

  if (msg.sender_id === currentUserId) {
    return `${t("messages.youPrefix")}: ${content}`;
  }
  if (conv.kind === "group" && msg.sender) {
    const part = conv.participants.find((p) => p.user.id === msg.sender_id);
    const display =
      part?.nickname?.trim() ||
      msg.sender.full_name.trim() ||
      msg.sender.username;
    const first = display.split(/\s+/)[0] ?? msg.sender.username;
    return `${first}: ${content}`;
  }
  return content;
}
