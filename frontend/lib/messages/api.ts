import { api } from "@/lib/api-client";
import type {
  ChatAttachment,
  ChatConversation,
  ChatMessage,
  ChatMessagePage,
  ChatPinnedMessage,
  ChatReactionSummary,
  ChatSearchHit,
  ChatSharedLink,
  ChatSummary,
  ChatUser,
} from "@/types/api";

export const MAX_CHAT_ATTACHMENT_MB = 5;
export const MAX_CHAT_ATTACHMENT_BYTES = MAX_CHAT_ATTACHMENT_MB * 1024 * 1024;

export type ConversationFilter = "all" | "unread" | "groups";

export async function fetchChatSummary(): Promise<ChatSummary> {
  return api.get<ChatSummary>("/api/v1/messages/summary");
}

export async function searchChatUsers(
  q = "",
  limit = 20,
): Promise<ChatUser[]> {
  return api.get<ChatUser[]>("/api/v1/messages/users", {
    query: { q, limit },
  });
}

export async function listConversations(params?: {
  q?: string;
  filter?: ConversationFilter;
  limit?: number;
  offset?: number;
}): Promise<ChatConversation[]> {
  return api.get<ChatConversation[]>("/api/v1/messages/conversations", {
    query: {
      q: params?.q,
      filter: params?.filter,
      limit: params?.limit,
      offset: params?.offset,
    },
  });
}

export async function getConversation(
  conversationId: string,
): Promise<ChatConversation> {
  return api.get<ChatConversation>(
    `/api/v1/messages/conversations/${encodeURIComponent(conversationId)}`,
  );
}

export async function openOrCreateDirect(
  userId: string,
): Promise<ChatConversation> {
  return api.post<ChatConversation>("/api/v1/messages/conversations/direct", {
    user_id: userId,
  });
}

export async function createGroupConversation(
  title: string,
  memberIds: string[],
): Promise<ChatConversation> {
  return api.post<ChatConversation>("/api/v1/messages/conversations/group", {
    title,
    member_ids: memberIds,
  });
}

export async function renameGroup(
  conversationId: string,
  title: string,
): Promise<ChatConversation> {
  return api.patch<ChatConversation>(
    `/api/v1/messages/conversations/${encodeURIComponent(conversationId)}`,
    { title },
  );
}

export async function uploadGroupAvatar(
  conversationId: string,
  file: File,
): Promise<ChatConversation> {
  const form = new FormData();
  form.append("file", file);
  return api.post<ChatConversation>(
    `/api/v1/messages/conversations/${encodeURIComponent(conversationId)}/avatar`,
    undefined,
    { rawBody: form },
  );
}

export async function addGroupMembers(
  conversationId: string,
  userIds: string[],
): Promise<ChatConversation> {
  return api.post<ChatConversation>(
    `/api/v1/messages/conversations/${encodeURIComponent(conversationId)}/members`,
    { user_ids: userIds },
  );
}

export async function removeOrLeaveGroupMember(
  conversationId: string,
  memberId: string,
): Promise<void> {
  return api.delete<void>(
    `/api/v1/messages/conversations/${encodeURIComponent(conversationId)}/members/${encodeURIComponent(memberId)}`,
  );
}

export async function muteConversation(
  conversationId: string,
  mutedUntil: string | null,
): Promise<ChatConversation> {
  return api.patch<ChatConversation>(
    `/api/v1/messages/conversations/${encodeURIComponent(conversationId)}/mute`,
    { muted_until: mutedUntil },
  );
}

export async function updateConversationTheme(
  conversationId: string,
  themeKey: string | null,
): Promise<ChatConversation> {
  return api.patch<ChatConversation>(
    `/api/v1/messages/conversations/${encodeURIComponent(conversationId)}/theme`,
    { theme_key: themeKey },
  );
}

export async function updateParticipantNickname(
  conversationId: string,
  memberId: string,
  nickname: string | null,
): Promise<ChatConversation> {
  return api.patch<ChatConversation>(
    `/api/v1/messages/conversations/${encodeURIComponent(conversationId)}/participants/${encodeURIComponent(memberId)}/nickname`,
    { nickname },
  );
}

export async function listPinnedMessages(
  conversationId: string,
): Promise<ChatPinnedMessage[]> {
  return api.get<ChatPinnedMessage[]>(
    `/api/v1/messages/conversations/${encodeURIComponent(conversationId)}/pins`,
  );
}

export async function pinMessage(
  messageId: string,
): Promise<ChatPinnedMessage> {
  return api.post<ChatPinnedMessage>(
    `/api/v1/messages/messages/${encodeURIComponent(messageId)}/pin`,
    {},
  );
}

export async function unpinMessage(messageId: string): Promise<void> {
  return api.delete<void>(
    `/api/v1/messages/messages/${encodeURIComponent(messageId)}/pin`,
  );
}

export async function forwardMessage(
  messageId: string,
  targets: { conversationIds?: string[]; userIds?: string[] },
): Promise<ChatMessage[]> {
  return api.post<ChatMessage[]>(
    `/api/v1/messages/messages/${encodeURIComponent(messageId)}/forward`,
    {
      conversation_ids: targets.conversationIds ?? [],
      user_ids: targets.userIds ?? [],
    },
  );
}

export async function listMessages(
  conversationId: string,
  params?: {
    before?: string;
    after?: string;
    around?: string;
    limit?: number;
  },
): Promise<ChatMessagePage> {
  return api.get<ChatMessagePage>(
    `/api/v1/messages/conversations/${encodeURIComponent(conversationId)}/messages`,
    {
      query: {
        before: params?.before,
        after: params?.after,
        around: params?.around,
        limit: params?.limit,
      },
    },
  );
}

export async function sendMessage(
  conversationId: string,
  payload: {
    body?: string;
    replyToId?: string | null;
    sharedPageId?: string | null;
    files?: File[];
  },
): Promise<ChatMessage> {
  const url = `/api/v1/messages/conversations/${encodeURIComponent(conversationId)}/messages`;
  if (payload.files && payload.files.length > 0) {
    const form = new FormData();
    if (payload.body) form.append("body", payload.body);
    if (payload.replyToId) form.append("reply_to_id", payload.replyToId);
    if (payload.sharedPageId) form.append("shared_page_id", payload.sharedPageId);
    for (const file of payload.files) {
      form.append("files", file);
    }
    return api.post<ChatMessage>(url, undefined, { rawBody: form });
  }
  return api.post<ChatMessage>(url, {
    body: payload.body ?? "",
    reply_to_id: payload.replyToId ?? null,
    shared_page_id: payload.sharedPageId ?? null,
  });
}

export async function editMessage(
  messageId: string,
  body: string,
): Promise<ChatMessage> {
  return api.patch<ChatMessage>(
    `/api/v1/messages/messages/${encodeURIComponent(messageId)}`,
    { body },
  );
}

export async function unsendMessage(messageId: string): Promise<ChatMessage> {
  return api.delete<ChatMessage>(
    `/api/v1/messages/messages/${encodeURIComponent(messageId)}`,
  );
}

export async function toggleReaction(
  messageId: string,
  emoji: string,
): Promise<ChatReactionSummary[]> {
  return api.put<ChatReactionSummary[]>(
    `/api/v1/messages/messages/${encodeURIComponent(messageId)}/reactions`,
    { emoji },
  );
}

export async function markConversationRead(
  conversationId: string,
  messageId?: string | null,
): Promise<void> {
  return api.post<void>(
    `/api/v1/messages/conversations/${encodeURIComponent(conversationId)}/read`,
    { message_id: messageId ?? null },
  );
}

export async function sendTyping(
  conversationId: string,
  isTyping: boolean,
): Promise<void> {
  return api.post<void>(
    `/api/v1/messages/conversations/${encodeURIComponent(conversationId)}/typing`,
    { is_typing: isTyping },
  );
}

export async function listConversationMedia(
  conversationId: string,
  kind: "images" | "files",
  limit = 40,
  offset = 0,
): Promise<ChatAttachment[]> {
  return api.get<ChatAttachment[]>(
    `/api/v1/messages/conversations/${encodeURIComponent(conversationId)}/media`,
    { query: { kind, limit, offset } },
  );
}

export async function listConversationLinks(
  conversationId: string,
  limit = 40,
  offset = 0,
): Promise<ChatSharedLink[]> {
  return api.get<ChatSharedLink[]>(
    `/api/v1/messages/conversations/${encodeURIComponent(conversationId)}/links`,
    { query: { limit, offset } },
  );
}

export async function searchMessages(
  q: string,
  conversationId?: string,
  limit = 25,
): Promise<ChatSearchHit[]> {
  return api.get<ChatSearchHit[]>("/api/v1/messages/search", {
    query: { q, conversation_id: conversationId, limit },
  });
}

export async function sendPresenceHeartbeat(active = true): Promise<void> {
  await api.post("/api/v1/messages/presence/heartbeat", { active });
}

export async function createPoll(
  conversationId: string,
  payload: {
    question: string;
    options: string[];
    allowMultiple?: boolean;
    allowAddOptions?: boolean;
  },
): Promise<ChatMessage> {
  return api.post<ChatMessage>(
    `/api/v1/messages/conversations/${encodeURIComponent(conversationId)}/polls`,
    {
      question: payload.question,
      options: payload.options,
      allow_multiple: payload.allowMultiple ?? true,
      allow_add_options: payload.allowAddOptions ?? true,
    },
  );
}

export async function togglePollVote(
  pollId: string,
  optionId: string,
): Promise<ChatMessage> {
  return api.post<ChatMessage>(
    `/api/v1/messages/polls/${encodeURIComponent(pollId)}/vote`,
    { option_id: optionId },
  );
}

export async function addPollOption(
  pollId: string,
  text: string,
): Promise<ChatMessage> {
  return api.post<ChatMessage>(
    `/api/v1/messages/polls/${encodeURIComponent(pollId)}/options`,
    { text },
  );
}

export async function closePoll(pollId: string): Promise<ChatMessage> {
  return api.post<ChatMessage>(
    `/api/v1/messages/polls/${encodeURIComponent(pollId)}/close`,
    {},
  );
}
