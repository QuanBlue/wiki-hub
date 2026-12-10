"use client";

import { Avatar, versionedAvatarUrl } from "@/components/ui/avatar";
import { getOtherDirectParticipant } from "@/components/messages/messages-provider";
import { cn } from "@/lib/utils";
import type { ChatConversation, ChatUser } from "@/types/api";

const SIZE_CLASSES = {
  sm: "size-8",
  md: "size-10",
  lg: "size-12",
  xl: "size-16",
  "2xl": "size-20",
} as const;

export function ChatUserAvatar({
  user,
  size = "md",
  showOnline = true,
  className,
}: {
  user: ChatUser;
  size?: keyof typeof SIZE_CLASSES;
  showOnline?: boolean;
  className?: string;
}) {
  const dotSize =
    size === "sm"
      ? "size-2"
      : size === "2xl"
        ? "size-4"
        : size === "xl"
          ? "size-3.5"
          : "size-2.5";

  return (
    <span className={cn("relative inline-flex shrink-0", className)}>
      <Avatar
        name={user.full_name}
        username={user.username}
        src={versionedAvatarUrl(user.avatar_url, user.avatar_updated_at)}
        crop={user.avatar_crop}
        contentType={user.avatar_content_type}
        className={SIZE_CLASSES[size]}
      />
      {showOnline && user.is_online ? (
        <span
          aria-hidden
          className={cn(
            "bg-success ring-surface absolute right-0 bottom-0 rounded-full ring-2",
            dotSize,
          )}
        />
      ) : null}
    </span>
  );
}

export function ConversationAvatar({
  conversation,
  currentUserId,
  size = "md",
  className,
}: {
  conversation: ChatConversation;
  currentUserId: string | null | undefined;
  size?: keyof typeof SIZE_CLASSES;
  className?: string;
}) {
  if (conversation.kind === "direct") {
    const other = getOtherDirectParticipant(conversation, currentUserId);
    if (!other) {
      return (
        <Avatar
          name={conversation.title ?? "?"}
          className={cn(SIZE_CLASSES[size], className)}
        />
      );
    }
    return (
      <ChatUserAvatar
        user={other.user}
        size={size}
        showOnline
        className={className}
      />
    );
  }

  if (conversation.avatar_url) {
    return (
      <Avatar
        name={conversation.title ?? "Group"}
        src={conversation.avatar_url}
        className={cn(SIZE_CLASSES[size], className)}
      />
    );
  }

  const others = conversation.participants.filter(
    (p) => p.user.id !== currentUserId,
  );
  const first = others[0]?.user ?? conversation.participants[0]?.user;
  const second = others[1]?.user ?? conversation.participants[1]?.user;
  const anyOnline = others.some((p) => p.user.is_online);

  return (
    <span
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center",
        SIZE_CLASSES[size],
        className,
      )}
    >
      {first && second && first.id !== second.id ? (
        <>
          <Avatar
            name={second.full_name}
            username={second.username}
            src={versionedAvatarUrl(second.avatar_url, second.avatar_updated_at)}
            crop={second.avatar_crop}
            contentType={second.avatar_content_type}
            className="ring-surface absolute top-0 right-0 size-[68%] ring-2"
          />
          <Avatar
            name={first.full_name}
            username={first.username}
            src={versionedAvatarUrl(first.avatar_url, first.avatar_updated_at)}
            crop={first.avatar_crop}
            contentType={first.avatar_content_type}
            className="ring-surface absolute bottom-0 left-0 size-[68%] ring-2"
          />
        </>
      ) : (
        <Avatar
          name={conversation.title ?? "Group"}
          className={SIZE_CLASSES[size]}
        />
      )}
      {anyOnline ? (
        <span
          aria-hidden
          className={cn(
            "bg-success ring-surface absolute right-0 bottom-0 rounded-full ring-2",
            size === "2xl" ? "size-3.5" : "size-2.5",
          )}
        />
      ) : null}
    </span>
  );
}
