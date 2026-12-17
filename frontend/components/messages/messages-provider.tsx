"use client";

import { usePathname, useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import {
  fetchChatSummary,
  getConversation,
  listConversations,
  markConversationRead as apiMarkRead,
  muteConversation as apiMuteConversation,
  openOrCreateDirect,
  sendPresenceHeartbeat,
  sendTyping as apiSendTyping,
} from "@/lib/messages/api";
import {
  getChatSoundEnabled,
  playMessageSound,
  setChatSoundEnabled,
} from "@/lib/messages/sound";
import { useNotifications } from "@/components/layout/notifications-provider";
import { useTranslation } from "@/lib/i18n/context";
import {
  DESKTOP_NOTIFY_CHANGE_EVENT,
  getDesktopNotificationEnabled,
  getDesktopNotificationPermission,
  requestDesktopNotificationPermission,
  setDesktopNotificationEnabled,
  showMessageDesktopNotification,
  type DesktopNotificationPermission,
} from "@/lib/messages/desktop-notify";
import {
  connectMessagesStream,
  type MessagesStreamClient,
  type StreamEnvelope,
} from "@/lib/messages/stream";
import type {
  ChatConversation,
  ChatParticipant,
  ChatStreamEvent,
  ChatSummary,
  ChatUser,
  Me,
  WelcomeEffect,
} from "@/types/api";

export interface TypingUserInfo {
  user_id: string;
  username: string;
  full_name: string;
  expiresAt: number;
}

export interface PresenceEntry {
  is_online: boolean;
  last_active_at: string | null;
}

export type StreamEventListener = (
  event: ChatStreamEvent | { type: "resync" },
) => void;

export interface MessagesContextValue {
  chatEnabled: boolean;
  currentUser: Me | null;
  summary: ChatSummary;
  conversations: ChatConversation[];
  conversationsLoaded: boolean;
  typingByConversation: Record<string, TypingUserInfo[]>;
  presenceByUser: Record<string, PresenceEntry>;
  openWindowIds: string[];
  minimizedIds: string[];
  soundEnabled: boolean;
  desktopNotifyEnabled: boolean;
  desktopNotifyPermission: DesktopNotificationPermission;
  activeWorkspaceConversationId: string | null;
  setActiveWorkspaceConversationId: (id: string | null) => void;
  setSoundEnabled: (enabled: boolean) => void;
  toggleDesktopNotify: () => Promise<DesktopNotificationPermission>;
  requestDesktopNotify: () => Promise<DesktopNotificationPermission>;
  openDirectChat: (userId: string) => Promise<ChatConversation | null>;
  openConversation: (conversationId: string) => void;
  minimizeWindow: (conversationId: string) => void;
  closeWindow: (conversationId: string) => void;
  markConversationRead: (
    conversationId: string,
    messageId?: string | null,
  ) => Promise<void>;
  toggleMute: (
    conversationId: string,
    mutedUntil: string | null,
  ) => Promise<ChatConversation | null>;
  sendTyping: (conversationId: string, isTyping: boolean) => void;
  refreshConversations: () => Promise<void>;
  refreshSummary: () => Promise<void>;
  upsertConversation: (conv: ChatConversation) => void;
  removeConversation: (conversationId: string) => void;
  subscribeEvents: (listener: StreamEventListener) => () => void;
}

const EMPTY_SUMMARY: ChatSummary = {
  chat_enabled: false,
  unread_conversations: 0,
  unread_messages: 0,
};

const MessagesContext = createContext<MessagesContextValue>({
  chatEnabled: false,
  currentUser: null,
  summary: EMPTY_SUMMARY,
  conversations: [],
  conversationsLoaded: false,
  typingByConversation: {},
  presenceByUser: {},
  openWindowIds: [],
  minimizedIds: [],
  soundEnabled: true,
  desktopNotifyEnabled: true,
  desktopNotifyPermission: "default",
  activeWorkspaceConversationId: null,
  setActiveWorkspaceConversationId: () => {},
  setSoundEnabled: () => {},
  toggleDesktopNotify: async () => "default",
  requestDesktopNotify: async () => "default",
  openDirectChat: async () => null,
  openConversation: () => {},
  minimizeWindow: () => {},
  closeWindow: () => {},
  markConversationRead: async () => {},
  toggleMute: async () => null,
  sendTyping: () => {},
  refreshConversations: async () => {},
  refreshSummary: async () => {},
  upsertConversation: () => {},
  removeConversation: () => {},
  subscribeEvents: () => () => {},
});

export function useMessages(): MessagesContextValue {
  return useContext(MessagesContext);
}

export function getOtherDirectParticipant(
  conv: ChatConversation,
  currentUserId: string | null | undefined,
): ChatParticipant | null {
  if (conv.kind !== "direct") return null;
  return (
    conv.participants.find((p) => p.user.id !== currentUserId) ??
    conv.participants[0] ??
    null
  );
}

export function getParticipantDisplayName(
  part: ChatParticipant | null | undefined,
): string {
  if (!part) return "";
  return (
    part.nickname?.trim() ||
    part.user.full_name.trim() ||
    part.user.username
  );
}

export function getConversationDisplayName(
  conv: ChatConversation,
  currentUserId: string | null | undefined,
): string {
  if (conv.kind === "group") {
    return conv.title?.trim() || "Group chat";
  }
  const other = getOtherDirectParticipant(conv, currentUserId);
  if (!other) return "Conversation";
  return getParticipantDisplayName(other);
}

export function formatSystemEvent(
  t: (key: string, vars?: Record<string, string | number>) => string,
  event: Record<string, unknown> | null | undefined,
): string {
  if (!event) return "";
  const action = String(event.action ?? "");
  const actor = String(event.actor_name ?? "");
  switch (action) {
    case "group_created":
      return t("messages.sysGroupCreated", {
        actor,
        title: String(event.title ?? ""),
      });
    case "title_changed":
      return t("messages.sysTitleChanged", {
        actor,
        title: String(event.title ?? ""),
      });
    case "member_added": {
      const names = Array.isArray(event.target_names)
        ? event.target_names.join(", ")
        : "";
      return t("messages.sysMemberAdded", { actor, names });
    }
    case "member_removed":
      return t("messages.sysMemberRemoved", {
        actor,
        name: String(event.target_name ?? ""),
      });
    case "member_left":
      return t("messages.sysMemberLeft", { actor });
    case "theme_changed": {
      const themeKey =
        typeof event.theme_key === "string" && event.theme_key
          ? event.theme_key
          : "";
      if (!themeKey) {
        return t("messages.sysThemeReset", { actor });
      }
      return t("messages.sysThemeChanged", {
        actor,
        theme: t(`messages.theme_${themeKey}`),
      });
    }
    case "nickname_changed":
      return t("messages.sysNicknameChanged", {
        actor,
        target: String(event.target_name ?? ""),
        nickname: String(event.nickname ?? ""),
      });
    case "nickname_cleared":
      return t("messages.sysNicknameCleared", {
        actor,
        target: String(event.target_name ?? ""),
      });
    case "message_pinned":
      return t("messages.sysMessagePinned", { actor });
    case "message_unpinned":
      return t("messages.sysMessageUnpinned", { actor });
    default:
      return "";
  }
}

function dockStorageKey(userId: string): string {
  return `wikihub:chat-dock:${userId}`;
}

function loadDockState(userId: string): {
  openIds: string[];
  minimizedIds: string[];
} {
  if (typeof window === "undefined") return { openIds: [], minimizedIds: [] };
  try {
    const raw = window.localStorage.getItem(dockStorageKey(userId));
    if (!raw) return { openIds: [], minimizedIds: [] };
    const parsed = JSON.parse(raw) as {
      openIds?: unknown;
      minimizedIds?: unknown;
    };
    return {
      openIds: Array.isArray(parsed.openIds)
        ? parsed.openIds.filter((v): v is string => typeof v === "string")
        : [],
      minimizedIds: Array.isArray(parsed.minimizedIds)
        ? parsed.minimizedIds.filter((v): v is string => typeof v === "string")
        : [],
    };
  } catch {
    return { openIds: [], minimizedIds: [] };
  }
}

function saveDockState(
  userId: string,
  openIds: string[],
  minimizedIds: string[],
): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      dockStorageKey(userId),
      JSON.stringify({ openIds, minimizedIds }),
    );
  } catch {
    // ignore storage errors
  }
}

function sortConversations(list: ChatConversation[]): ChatConversation[] {
  return [...list].sort((a, b) => {
    const ta = new Date(a.last_message_at ?? a.created_at).getTime();
    const tb = new Date(b.last_message_at ?? b.created_at).getTime();
    return tb - ta;
  });
}

function computeSummaryFromList(
  conversations: ChatConversation[],
  chatEnabled: boolean,
): ChatSummary {
  let unreadConversations = 0;
  let unreadMessages = 0;
  for (const conv of conversations) {
    if (!conv.is_muted && conv.unread_count > 0) {
      unreadConversations += 1;
      unreadMessages += conv.unread_count;
    }
  }
  return {
    chat_enabled: chatEnabled,
    unread_conversations: unreadConversations,
    unread_messages: unreadMessages,
  };
}

export function MessagesProvider({
  user,
  initial,
  disabled = false,
  children,
}: {
  user: Me;
  initial: ChatSummary;
  disabled?: boolean;
  children: ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const { t } = useTranslation();
  const { refresh: refreshNotifications } = useNotifications();

  const chatEnabled = !disabled && initial.chat_enabled !== false;
  const [summary, setSummary] = useState<ChatSummary>(() =>
    disabled ? EMPTY_SUMMARY : initial,
  );
  const [conversations, setConversations] = useState<ChatConversation[]>([]);
  const [conversationsLoaded, setConversationsLoaded] = useState(false);
  const [typingByConversation, setTypingByConversation] = useState<
    Record<string, TypingUserInfo[]>
  >({});
  const [presenceByUser, setPresenceByUser] = useState<
    Record<string, PresenceEntry>
  >({});
  const [openWindowIds, setOpenWindowIds] = useState<string[]>([]);
  const [minimizedIds, setMinimizedIds] = useState<string[]>([]);
  const [soundEnabled, setSoundEnabledState] = useState<boolean>(true);
  const [desktopNotifyEnabled, setDesktopNotifyEnabledState] =
    useState<boolean>(true);
  const [desktopNotifyPermission, setDesktopNotifyPermission] =
    useState<DesktopNotificationPermission>("default");
  const [activeWorkspaceConversationId, setActiveWorkspaceConversationId] =
    useState<string | null>(null);

  const listenersRef = useRef<Set<StreamEventListener>>(new Set());
  const streamRef = useRef<MessagesStreamClient | null>(null);
  const conversationsRef = useRef(conversations);
  const openIdsRef = useRef(openWindowIds);
  const minimizedIdsRef = useRef(minimizedIds);
  const activeWorkspaceRef = useRef(activeWorkspaceConversationId);
  const pathnameRef = useRef(pathname);
  const soundEnabledRef = useRef(soundEnabled);
  const desktopNotifyEnabledRef = useRef(desktopNotifyEnabled);
  const tRef = useRef(t);
  const refreshNotificationsRef = useRef(refreshNotifications);

  useEffect(() => {
    conversationsRef.current = conversations;
    openIdsRef.current = openWindowIds;
    minimizedIdsRef.current = minimizedIds;
    activeWorkspaceRef.current = activeWorkspaceConversationId;
    pathnameRef.current = pathname;
    soundEnabledRef.current = soundEnabled;
    desktopNotifyEnabledRef.current = desktopNotifyEnabled;
    tRef.current = t;
    refreshNotificationsRef.current = refreshNotifications;
  });

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      setSummary(disabled ? EMPTY_SUMMARY : initial);
      setSoundEnabledState(getChatSoundEnabled());
      setDesktopNotifyEnabledState(getDesktopNotificationEnabled());
      setDesktopNotifyPermission(getDesktopNotificationPermission());
      if (chatEnabled) {
        const saved = loadDockState(user.id);
        setOpenWindowIds(saved.openIds);
        setMinimizedIds(saved.minimizedIds);
      }
    });
    const syncPermission = () => {
      setDesktopNotifyPermission(getDesktopNotificationPermission());
      setDesktopNotifyEnabledState(getDesktopNotificationEnabled());
    };
    window.addEventListener("focus", syncPermission);
    document.addEventListener("visibilitychange", syncPermission);
    window.addEventListener(DESKTOP_NOTIFY_CHANGE_EVENT, syncPermission);
    return () => {
      active = false;
      window.removeEventListener("focus", syncPermission);
      document.removeEventListener("visibilitychange", syncPermission);
      window.removeEventListener(DESKTOP_NOTIFY_CHANGE_EVENT, syncPermission);
    };
  }, [
    chatEnabled,
    disabled,
    initial,
    initial.chat_enabled,
    initial.unread_conversations,
    initial.unread_messages,
    user.id,
  ]);

  const persistDock = useCallback(
    (nextOpen: string[], nextMin: string[], broadcast = true) => {
      saveDockState(user.id, nextOpen, nextMin);
      if (broadcast) {
        streamRef.current?.broadcastDockSync(nextOpen, nextMin);
      }
    },
    [user.id],
  );

  const setSoundEnabled = useCallback((enabled: boolean) => {
    setSoundEnabledState(enabled);
    setChatSoundEnabled(enabled);
  }, []);

  const requestDesktopNotify =
    useCallback(async (): Promise<DesktopNotificationPermission> => {
      const nextPerm = await requestDesktopNotificationPermission();
      setDesktopNotifyPermission(nextPerm);
      if (nextPerm === "granted") {
        setDesktopNotifyEnabledState(true);
        setDesktopNotificationEnabled(true);
      }
      return nextPerm;
    }, []);

  const toggleDesktopNotify =
    useCallback(async (): Promise<DesktopNotificationPermission> => {
      const perm = getDesktopNotificationPermission();
      setDesktopNotifyPermission(perm);
      if (perm === "default") {
        return requestDesktopNotify();
      }
      if (perm === "granted") {
        const next = !desktopNotifyEnabledRef.current;
        setDesktopNotifyEnabledState(next);
        setDesktopNotificationEnabled(next);
      }
      return perm;
    }, [requestDesktopNotify]);

  const seedPresenceFromConversations = useCallback(
    (items: ChatConversation[]) => {
      setPresenceByUser((prev) => {
        const next = { ...prev };
        for (const conv of items) {
          for (const part of conv.participants) {
            next[part.user.id] = {
              is_online: part.user.is_online,
              last_active_at: part.user.last_active_at,
            };
          }
        }
        return next;
      });
    },
    [],
  );

  const refreshSummary = useCallback(async () => {
    if (!chatEnabled) return;
    try {
      const next = await fetchChatSummary();
      setSummary(next);
    } catch {
      // ignore transient errors
    }
  }, [chatEnabled]);

  const refreshConversations = useCallback(async () => {
    if (!chatEnabled) return;
    try {
      const list = await listConversations({ limit: 50 });
      const sorted = sortConversations(list);
      setConversations(sorted);
      setConversationsLoaded(true);
      seedPresenceFromConversations(sorted);
      setSummary(computeSummaryFromList(sorted, true));
    } catch {
      // ignore transient errors
    }
  }, [chatEnabled, seedPresenceFromConversations]);

  useEffect(() => {
    if (!chatEnabled) return;
    const onWelcomeChanged = (e: Event) => {
      const detail = (
        e as CustomEvent<{ username?: string; welcome_effect?: WelcomeEffect }>
      ).detail;
      const targetUsername = detail?.username?.trim().toLowerCase();
      if (!targetUsername) return;
      setConversations((prev) =>
        prev.map((conv) => ({
          ...conv,
          participants: conv.participants.map((p) =>
            p.user.username.toLowerCase() === targetUsername
              ? {
                  ...p,
                  user: {
                    ...p.user,
                    welcome_effect: detail.welcome_effect ?? "",
                  },
                }
              : p,
          ),
        })),
      );
    };
    window.addEventListener("wikihub:user-welcome-changed", onWelcomeChanged);
    return () => {
      window.removeEventListener(
        "wikihub:user-welcome-changed",
        onWelcomeChanged,
      );
    };
  }, [chatEnabled]);

  useEffect(() => {
    if (!chatEnabled) return;
    let active = true;
    void Promise.resolve().then(() => {
      if (active) void refreshConversations();
    });
    return () => {
      active = false;
    };
  }, [chatEnabled, refreshConversations]);

  // Keep global presence alive while the tab is open and visible.
  useEffect(() => {
    if (!chatEnabled) return;
    const onWelcomeChanged = (e: Event) => {
      const detail = (
        e as CustomEvent<{ username?: string; welcome_effect?: WelcomeEffect }>
      ).detail;
      const targetUsername = detail?.username?.trim().toLowerCase();
      if (!targetUsername) return;
      setConversations((prev) =>
        prev.map((conv) => ({
          ...conv,
          participants: conv.participants.map((p) =>
            p.user.username.toLowerCase() === targetUsername
              ? {
                  ...p,
                  user: {
                    ...p.user,
                    welcome_effect: detail.welcome_effect ?? "",
                  },
                }
              : p,
          ),
        })),
      );
    };
    window.addEventListener("wikihub:user-welcome-changed", onWelcomeChanged);
    return () => {
      window.removeEventListener(
        "wikihub:user-welcome-changed",
        onWelcomeChanged,
      );
    };
  }, [chatEnabled]);

  useEffect(() => {
    if (!chatEnabled) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void sendPresenceHeartbeat(true).catch(() => undefined);
      }
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [chatEnabled]);

  // Prune expired typing indicators every second.
  useEffect(() => {
    if (!chatEnabled) return;
    const onWelcomeChanged = (e: Event) => {
      const detail = (
        e as CustomEvent<{ username?: string; welcome_effect?: WelcomeEffect }>
      ).detail;
      const targetUsername = detail?.username?.trim().toLowerCase();
      if (!targetUsername) return;
      setConversations((prev) =>
        prev.map((conv) => ({
          ...conv,
          participants: conv.participants.map((p) =>
            p.user.username.toLowerCase() === targetUsername
              ? {
                  ...p,
                  user: {
                    ...p.user,
                    welcome_effect: detail.welcome_effect ?? "",
                  },
                }
              : p,
          ),
        })),
      );
    };
    window.addEventListener("wikihub:user-welcome-changed", onWelcomeChanged);
    return () => {
      window.removeEventListener(
        "wikihub:user-welcome-changed",
        onWelcomeChanged,
      );
    };
  }, [chatEnabled]);

  useEffect(() => {
    if (!chatEnabled) return;
    const timer = window.setInterval(() => {
      const now = Date.now();
      setTypingByConversation((prev) => {
        let changed = false;
        const next: Record<string, TypingUserInfo[]> = {};
        for (const [convId, items] of Object.entries(prev)) {
          const valid = items.filter((u) => u.expiresAt > now);
          if (valid.length !== items.length) changed = true;
          if (valid.length > 0) next[convId] = valid;
        }
        return changed ? next : prev;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [chatEnabled]);

  const upsertConversation = useCallback((conv: ChatConversation) => {
    setConversations((prev) => {
      const idx = prev.findIndex((c) => c.id === conv.id);
      const next =
        idx === -1
          ? [conv, ...prev]
          : prev.map((c) => (c.id === conv.id ? conv : c));
      const sorted = sortConversations(next);
      setSummary(computeSummaryFromList(sorted, true));
      return sorted;
    });
    seedPresenceFromConversations([conv]);
  }, [seedPresenceFromConversations]);

  const removeConversation = useCallback(
    (conversationId: string) => {
      setConversations((prev) => {
        const next = prev.filter((c) => c.id !== conversationId);
        setSummary(computeSummaryFromList(next, true));
        return next;
      });
      setOpenWindowIds((prev) => {
        const nextOpen = prev.filter((id) => id !== conversationId);
        const nextMin = minimizedIdsRef.current.filter(
          (id) => id !== conversationId,
        );
        setMinimizedIds(nextMin);
        persistDock(nextOpen, nextMin);
        return nextOpen;
      });
    },
    [persistDock],
  );

  const openConversation = useCallback(
    (conversationId: string) => {
      if (!chatEnabled) return;
      if (
        typeof window !== "undefined" &&
        (window.innerWidth < 640 || pathnameRef.current.startsWith("/messages"))
      ) {
        router.push(`/messages?c=${encodeURIComponent(conversationId)}`);
        return;
      }

      const nextOpen = [
        ...openIdsRef.current.filter((id) => id !== conversationId),
        conversationId,
      ];
      const nextMin = minimizedIdsRef.current.filter(
        (id) => id !== conversationId,
      );
      setOpenWindowIds(nextOpen);
      setMinimizedIds(nextMin);
      persistDock(nextOpen, nextMin);

      if (!conversationsRef.current.some((c) => c.id === conversationId)) {
        void getConversation(conversationId)
          .then(upsertConversation)
          .catch(() => undefined);
      }
    },
    [chatEnabled, persistDock, router, upsertConversation],
  );

  const openDirectChat = useCallback(
    async (userId: string): Promise<ChatConversation | null> => {
      if (!chatEnabled) return null;
      const conv = await openOrCreateDirect(userId);
      upsertConversation(conv);
      openConversation(conv.id);
      return conv;
    },
    [chatEnabled, openConversation, upsertConversation],
  );

  const minimizeWindow = useCallback(
    (conversationId: string) => {
      const nextOpen = openIdsRef.current.filter((id) => id !== conversationId);
      const nextMin = [
        ...minimizedIdsRef.current.filter((id) => id !== conversationId),
        conversationId,
      ];
      setOpenWindowIds(nextOpen);
      setMinimizedIds(nextMin);
      persistDock(nextOpen, nextMin);
    },
    [persistDock],
  );

  const closeWindow = useCallback(
    (conversationId: string) => {
      const nextOpen = openIdsRef.current.filter((id) => id !== conversationId);
      const nextMin = minimizedIdsRef.current.filter(
        (id) => id !== conversationId,
      );
      setOpenWindowIds(nextOpen);
      setMinimizedIds(nextMin);
      persistDock(nextOpen, nextMin);
    },
    [persistDock],
  );

  const markConversationRead = useCallback(
    async (conversationId: string, messageId?: string | null) => {
      if (!chatEnabled) return;
      const target = conversationsRef.current.find((c) => c.id === conversationId);
      const effectiveMessageId = messageId ?? target?.last_message?.id ?? null;

      setConversations((prev) => {
        const next = prev.map((conv) => {
          if (conv.id !== conversationId) return conv;
          return {
            ...conv,
            unread_count: 0,
            participants: conv.participants.map((p) =>
              p.user.id === user.id && effectiveMessageId
                ? {
                    ...p,
                    last_read_message_id: effectiveMessageId,
                    last_read_at: new Date().toISOString(),
                    seen_at: new Date().toISOString(),
                  }
                : p,
            ),
          };
        });
        setSummary(computeSummaryFromList(next, true));
        return next;
      });

      try {
        await apiMarkRead(conversationId, effectiveMessageId);
      } catch {
        void refreshSummary();
      }
    },
    [chatEnabled, refreshSummary, user.id],
  );

  const toggleMute = useCallback(
    async (
      conversationId: string,
      mutedUntil: string | null,
    ): Promise<ChatConversation | null> => {
      if (!chatEnabled) return null;
      const updated = await apiMuteConversation(conversationId, mutedUntil);
      upsertConversation(updated);
      return updated;
    },
    [chatEnabled, upsertConversation],
  );

  const sendTyping = useCallback(
    (conversationId: string, isTyping: boolean) => {
      if (!chatEnabled) return;
      void apiSendTyping(conversationId, isTyping).catch(() => undefined);
    },
    [chatEnabled],
  );

  const subscribeEvents = useCallback((listener: StreamEventListener) => {
    listenersRef.current.add(listener);
    return () => {
      listenersRef.current.delete(listener);
    };
  }, []);

  useEffect(() => {
    if (!chatEnabled) return;
    const onWelcomeChanged = (e: Event) => {
      const detail = (
        e as CustomEvent<{ username?: string; welcome_effect?: WelcomeEffect }>
      ).detail;
      const targetUsername = detail?.username?.trim().toLowerCase();
      if (!targetUsername) return;
      setConversations((prev) =>
        prev.map((conv) => ({
          ...conv,
          participants: conv.participants.map((p) =>
            p.user.username.toLowerCase() === targetUsername
              ? {
                  ...p,
                  user: {
                    ...p.user,
                    welcome_effect: detail.welcome_effect ?? "",
                  },
                }
              : p,
          ),
        })),
      );
    };
    window.addEventListener("wikihub:user-welcome-changed", onWelcomeChanged);
    return () => {
      window.removeEventListener(
        "wikihub:user-welcome-changed",
        onWelcomeChanged,
      );
    };
  }, [chatEnabled]);

  useEffect(() => {
    if (!chatEnabled) return;

    const handleStreamEvent = (event: ChatStreamEvent) => {
      switch (event.type) {
        case "presence": {
          setPresenceByUser((prev) => ({
            ...prev,
            [event.user_id]: {
              is_online: event.is_online,
              last_active_at: event.last_active_at,
            },
          }));
          setConversations((prev) =>
            prev.map((conv) => ({
              ...conv,
              participants: conv.participants.map((p) =>
                p.user.id === event.user_id
                  ? {
                      ...p,
                      user: {
                        ...p.user,
                        is_online: event.is_online,
                        last_active_at: event.last_active_at,
                      },
                    }
                  : p,
              ),
            })),
          );
          break;
        }
        case "typing": {
          if (event.user_id === user.id) break;
          setTypingByConversation((prev) => {
            const current = prev[event.conversation_id] ?? [];
            const filtered = current.filter((u) => u.user_id !== event.user_id);
            const nextList = event.is_typing
              ? [
                  ...filtered,
                  {
                    user_id: event.user_id,
                    username: event.username,
                    full_name: event.full_name,
                    expiresAt: Date.now() + 5000,
                  },
                ]
              : filtered;
            const next = { ...prev };
            if (nextList.length > 0) {
              next[event.conversation_id] = nextList;
            } else {
              delete next[event.conversation_id];
            }
            return next;
          });
          break;
        }
        case "read_receipt": {
          setConversations((prev) =>
            prev.map((conv) =>
              conv.id === event.conversation_id
                ? {
                    ...conv,
                    participants: conv.participants.map((p) =>
                      p.user.id === event.user_id
                        ? {
                            ...p,
                            last_read_message_id: event.last_read_message_id,
                            last_read_at: event.last_read_at,
                            seen_at: event.seen_at ?? event.last_read_at,
                          }
                        : p,
                    ),
                  }
                : conv,
            ),
          );
          break;
        }
        case "pin.updated": {
          setConversations((prev) =>
            prev.map((conv) => {
              if (conv.id !== event.conversation_id) return conv;
              const cur = conv.pinned_count ?? 0;
              return {
                ...conv,
                pinned_count: event.is_pinned
                  ? cur + 1
                  : Math.max(0, cur - 1),
              };
            }),
          );
          break;
        }
        case "conversation.updated": {
          if (event.removed) {
            removeConversation(event.conversation_id);
          } else {
            if ("theme_key" in event && event.theme_key !== undefined) {
              setConversations((prev) =>
                prev.map((conv) =>
                  conv.id === event.conversation_id
                    ? { ...conv, theme_key: event.theme_key ?? null }
                    : conv,
                ),
              );
            }
            void getConversation(event.conversation_id)
              .then(upsertConversation)
              .catch(() => undefined);
          }
          break;
        }
        case "message.new": {
          const msg = event.message;
          const isFromOther =
            msg.sender_id !== null && msg.sender_id !== user.id;

          // Clear sender's typing indicator immediately on new message.
          if (msg.sender_id) {
            setTypingByConversation((prev) => {
              const cur = prev[event.conversation_id];
              if (!cur) return prev;
              const filtered = cur.filter((u) => u.user_id !== msg.sender_id);
              const next = { ...prev };
              if (filtered.length > 0) next[event.conversation_id] = filtered;
              else delete next[event.conversation_id];
              return next;
            });
          }

          const viewingInWorkspace =
            pathnameRef.current.startsWith("/messages") &&
            activeWorkspaceRef.current === event.conversation_id;
          const viewingInOpenDock = openIdsRef.current.includes(
            event.conversation_id,
          );
          const tabVisible =
            typeof document === "undefined" ||
            document.visibilityState === "visible";
          const windowFocused =
            tabVisible &&
            (typeof document === "undefined" ||
              typeof document.hasFocus !== "function" ||
              document.hasFocus());
          const activelyViewing =
            windowFocused && (viewingInWorkspace || viewingInOpenDock);

          const mentionList = msg.mentions ?? [];
          const myUsernameLower = user.username.toLowerCase();
          const directlyMentionedMe =
            isFromOther &&
            msg.kind === "text" &&
            mentionList.some((name) => name.toLowerCase() === myUsernameLower);
          const allMentionedInMsg =
            isFromOther &&
            msg.kind === "text" &&
            mentionList.some((name) => {
              const lower = name.toLowerCase();
              return lower === "all" || lower === "everyone";
            });
          const mentionedMe = directlyMentionedMe || allMentionedInMsg;

          const notifyAndAutoOpen = (conv: ChatConversation | undefined) => {
            if (!isFromOther || msg.kind !== "text") return;
            if (mentionedMe) {
              refreshNotificationsRef.current();
            }
            const muted = conv?.is_muted ?? false;
            if ((muted && !mentionedMe) || activelyViewing) return;

            if (soundEnabledRef.current) {
              playMessageSound();
            }

            if (
              typeof window !== "undefined" &&
              window.innerWidth >= 640 &&
              !pathnameRef.current.startsWith("/messages")
            ) {
              const nextOpen = [
                ...openIdsRef.current.filter(
                  (id) => id !== event.conversation_id,
                ),
                event.conversation_id,
              ];
              const nextMin = minimizedIdsRef.current.filter(
                (id) => id !== event.conversation_id,
              );
              setOpenWindowIds(nextOpen);
              setMinimizedIds(nextMin);
              saveDockState(user.id, nextOpen, nextMin);
            }

            if (desktopNotifyEnabledRef.current) {
              const senderName =
                msg.sender?.full_name.trim() ||
                msg.sender?.username ||
                (conv
                  ? getConversationDisplayName(conv, user.id)
                  : "WikiHub");
              const title = mentionedMe
                ? conv?.kind === "group" && conv.title
                  ? tRef.current(
                      allMentionedInMsg && !directlyMentionedMe
                        ? "messages.mentionedAllInGroup"
                        : "messages.mentionedYouInGroup",
                      {
                        sender: senderName,
                        group: conv.title,
                      },
                    )
                  : tRef.current("messages.mentionedYouTitle", {
                      sender: senderName,
                    })
                : conv?.kind === "group" && conv.title
                  ? `${senderName} · ${conv.title}`
                  : senderName;
              const bodyText =
                msg.poll?.question ||
                msg.body.trim() ||
                (msg.attachments.length > 0
                  ? `[${msg.attachments.length}]`
                  : msg.nas_share?.name || msg.shared_page?.title || "WikiHub");
              showMessageDesktopNotification({
                messageId: msg.id,
                title,
                body: bodyText,
                icon: msg.sender?.avatar_url,
                onClick: () => openConversation(event.conversation_id),
              });
            }
          };

          const existing = conversationsRef.current.find(
            (c) => c.id === event.conversation_id,
          );
          if (!existing) {
            void getConversation(event.conversation_id)
              .then((conv) => {
                upsertConversation(conv);
                notifyAndAutoOpen(conv);
              })
              .catch(() => {
                void refreshConversations();
              });
          } else {
            setConversations((prev) => {
              const next = prev.map((c) => {
                if (c.id !== event.conversation_id) return c;
                const increment =
                  isFromOther && msg.kind === "text" && !activelyViewing
                    ? 1
                    : 0;
                return {
                  ...c,
                  last_message: msg,
                  last_message_at: msg.created_at,
                  unread_count:
                    isFromOther && activelyViewing
                      ? 0
                      : c.unread_count + increment,
                };
              });
              const sorted = sortConversations(next);
              setSummary(computeSummaryFromList(sorted, true));
              return sorted;
            });
            notifyAndAutoOpen(existing);
          }
          break;
        }
        case "message.updated":
        case "message.deleted": {
          if (
            event.type === "message.updated" &&
            event.message.sender_id !== user.id &&
            (event.message.mentions ?? []).some((name) => {
              const lower = name.toLowerCase();
              return (
                lower === user.username.toLowerCase() ||
                lower === "all" ||
                lower === "everyone"
              );
            })
          ) {
            refreshNotificationsRef.current();
          }
          setConversations((prev) =>
            prev.map((c) =>
              c.id === event.conversation_id &&
              c.last_message?.id === event.message.id
                ? { ...c, last_message: event.message }
                : c,
            ),
          );
          break;
        }
        default:
          break;
      }

      for (const listener of listenersRef.current) {
        listener(event);
      }
    };

    const client = connectMessagesStream((envelope: StreamEnvelope) => {
      if (envelope.kind === "event") {
        handleStreamEvent(envelope.event);
      } else if (envelope.kind === "resync") {
        void refreshConversations();
        for (const listener of listenersRef.current) {
          listener({ type: "resync" });
        }
      } else if (envelope.kind === "dock-sync") {
        setOpenWindowIds(envelope.openIds);
        setMinimizedIds(envelope.minimizedIds);
        saveDockState(user.id, envelope.openIds, envelope.minimizedIds);
      }
    });
    streamRef.current = client;

    return () => {
      client.close();
      streamRef.current = null;
    };
  }, [
    chatEnabled,
    openConversation,
    refreshConversations,
    removeConversation,
    upsertConversation,
    user.id,
    user.username,
  ]);

  const value = useMemo<MessagesContextValue>(
    () => ({
      chatEnabled,
      currentUser: user,
      summary,
      conversations,
      conversationsLoaded,
      typingByConversation,
      presenceByUser,
      openWindowIds,
      minimizedIds,
      soundEnabled,
      desktopNotifyEnabled,
      desktopNotifyPermission,
      activeWorkspaceConversationId,
      setActiveWorkspaceConversationId,
      setSoundEnabled,
      toggleDesktopNotify,
      requestDesktopNotify,
      openDirectChat,
      openConversation,
      minimizeWindow,
      closeWindow,
      markConversationRead,
      toggleMute,
      sendTyping,
      refreshConversations,
      refreshSummary,
      upsertConversation,
      removeConversation,
      subscribeEvents,
    }),
    [
      chatEnabled,
      user,
      summary,
      conversations,
      conversationsLoaded,
      typingByConversation,
      presenceByUser,
      openWindowIds,
      minimizedIds,
      soundEnabled,
      desktopNotifyEnabled,
      desktopNotifyPermission,
      activeWorkspaceConversationId,
      setSoundEnabled,
      toggleDesktopNotify,
      requestDesktopNotify,
      openDirectChat,
      openConversation,
      minimizeWindow,
      closeWindow,
      markConversationRead,
      toggleMute,
      sendTyping,
      refreshConversations,
      refreshSummary,
      upsertConversation,
      removeConversation,
      subscribeEvents,
    ],
  );

  return (
    <MessagesContext.Provider value={value}>
      {children}
    </MessagesContext.Provider>
  );
}

export function getParticipantReadSummary(
  conv: ChatConversation,
  messageId: string,
  currentUserId: string,
): ChatUser[] {
  return conv.participants
    .filter(
      (p) =>
        p.user.id !== currentUserId && p.last_read_message_id === messageId,
    )
    .map((p) => p.user);
}
