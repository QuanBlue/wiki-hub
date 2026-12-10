import { ChatWidget } from "@/components/chat/chat-widget";
import { ActivityHeartbeat } from "@/components/layout/activity-heartbeat";
import { AppMain } from "@/components/layout/app-main";
import { ImpersonationBanner } from "@/components/layout/impersonation-banner";
import { MailboxPasswordBanner } from "@/components/layout/mailbox-password-banner";
import { MailSummaryProvider } from "@/components/layout/mail-summary-provider";
import { NavigationProgressProvider } from "@/components/layout/navigation-progress";
import { NotificationsProvider } from "@/components/layout/notifications-provider";
import { Sidebar } from "@/components/layout/sidebar";
import { SidebarProvider } from "@/components/layout/sidebar-context";
import { SystemAnnouncementBanner } from "@/components/layout/system-announcement-banner";
import { SystemAnnouncementProvider } from "@/components/layout/system-announcement-provider";
import { FloatingChatDock } from "@/components/messages/floating-chat-dock";
import { MessagesProvider } from "@/components/messages/messages-provider";
import { TopBar } from "@/components/layout/top-bar";
import { SeasonalAmbientLayer } from "@/components/seasonal/seasonal-ambient-layer";
import { getMailSummary, NO_MAILBOX } from "@/lib/admin-mail";
import { getChatSummary } from "@/lib/messages/server";
import { getNotificationSummary } from "@/lib/notifications";
import { getSidebarPermissions, getSystemAnnouncement } from "@/lib/navigation";
import { getSidebarPreferences } from "@/lib/sidebar-preferences";
import { listFavoriteSpaces } from "@/lib/spaces";
import { listOwnPinnedPages } from "@/lib/pages";
import type { Me } from "@/types/api";

/**
 * The documentation layout: fixed top bar, collapsible navigation rail on the
 * left and a fluid content column. The page tree and per-page table of contents
 * slot into the sidebar and content area in Phase 4.
 *
 * Only rendered for a signed-in user — the middleware redirects everyone else
 * to /login before a page using this shell is reached.
 */
export async function AppShell({
  siteName,
  user,
  children,
  contentClassName,
  hideSidebar = false,
  fullWidth = false,
  lockViewport = false,
}: {
  siteName: string;
  user: Me;
  children: React.ReactNode;
  contentClassName?: string;
  hideSidebar?: boolean;
  fullWidth?: boolean;
  lockViewport?: boolean;
}) {
  // Only an administrator can be linked to a mailbox, so anyone else skips the
  // request now and never polls for it.
  const isSystemAdmin =
    user.is_superuser || user.global_permissions.includes("system_admin");
  const [
    sidebarPermissions,
    sidebarPreferences,
    favoriteSpaces,
    pinnedPages,
    mailSummary,
    chatSummary,
    notificationSummary,
    systemAnnouncement,
  ] = await Promise.all([
    getSidebarPermissions(),
    getSidebarPreferences(),
    hideSidebar ? Promise.resolve([]) : listFavoriteSpaces(),
    // Pins are an optional personal feature. Keep the navigation usable during
    // a rolling deployment before its migration has reached the database.
    hideSidebar ? Promise.resolve([]) : listOwnPinnedPages().catch(() => []),
    isSystemAdmin ? getMailSummary() : Promise.resolve(NO_MAILBOX),
    user.impersonator
      ? Promise.resolve({
          chat_enabled: false,
          unread_conversations: 0,
          unread_messages: 0,
        })
      : getChatSummary(),
    getNotificationSummary(),
    getSystemAnnouncement(),
  ]);
  return (
    <SidebarProvider
      initialCollapsed={sidebarPreferences.collapsed}
      initialSidebarWidth={sidebarPreferences.appWidth}
    >
      <NotificationsProvider initial={notificationSummary}>
      <MessagesProvider
        user={user}
        initial={chatSummary}
        disabled={Boolean(user.impersonator)}
      >
      <MailSummaryProvider initial={mailSummary} poll={isSystemAdmin}>
      <SystemAnnouncementProvider
        announcement={systemAnnouncement}
        isAdmin={isSystemAdmin}
      >
      <NavigationProgressProvider>
      <div
        className={
          lockViewport
            ? "bg-background h-dvh overflow-hidden"
            : "bg-background min-h-screen"
        }
      >
        <SeasonalAmbientLayer />
        <TopBar siteName={siteName} user={user} />
        {hideSidebar ? null : (
          <Sidebar
            user={user}
            permissions={sidebarPermissions}
            favoriteSpaces={favoriteSpaces}
            pinnedPages={pinnedPages}
          />
        )}
        <AppMain
          hasBanner={user.impersonator !== null}
          banner={
            hideSidebar ? null : (
              <>
                <SystemAnnouncementBanner
                  announcement={systemAnnouncement}
                  isAdmin={isSystemAdmin}
                />
                <MailboxPasswordBanner />
              </>
            )
          }
          contentClassName={contentClassName}
          disableSidebarOffset={hideSidebar}
          fullWidth={fullWidth}
          lockViewport={lockViewport}
        >
          {children}
        </AppMain>
        <ChatWidget userId={user.id} persist={!user.impersonator} />
        {user.impersonator ? null : <FloatingChatDock />}
        {/* An administrator acting as someone is not that person using the app. */}
        {user.impersonator ? null : <ActivityHeartbeat />}
        {user.impersonator ? (
          <ImpersonationBanner
            viewingAs={user}
            impersonator={user.impersonator}
          />
        ) : null}
      </div>
      </NavigationProgressProvider>
      </SystemAnnouncementProvider>
      </MailSummaryProvider>
      </MessagesProvider>
      </NotificationsProvider>
    </SidebarProvider>
  );
}
