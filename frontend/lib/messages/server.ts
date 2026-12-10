import { serverGet } from "@/lib/server-api";
import type { ChatSummary } from "@/types/api";

export const DEFAULT_CHAT_SUMMARY: ChatSummary = {
  chat_enabled: true,
  unread_conversations: 0,
  unread_messages: 0,
};

/**
 * Server-side helper for AppShell: never throws so a rolling migration or
 * temporary backend outage never prevents the workspace shell from rendering.
 */
export async function getChatSummary(): Promise<ChatSummary> {
  try {
    return await serverGet<ChatSummary>("/api/v1/messages/summary");
  } catch {
    return DEFAULT_CHAT_SUMMARY;
  }
}
