import { formatSystemEvent } from "@/components/messages/messages-provider";
import { formatRelative } from "@/lib/relative-time";
import type { ChatConversation, ChatUser } from "@/types/api";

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
