"use client";

import { HardDrive, Keyboard, KeyRound, Mail, ShieldCheck, UserRound } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react";

import { ChangePasswordForm } from "@/components/account/change-password-form";
import { ProfileForm } from "@/components/account/profile-form";
import { ProfileSummary } from "@/components/account/profile-summary";
import { SessionsPanel } from "@/components/account/sessions-panel";
import { ShortcutSettings } from "@/components/account/shortcut-settings";
import { TwoFactorPanel } from "@/components/account/two-factor-panel";
import { NasConnectionsPanel } from "@/components/nas/nas-connections-panel";
import { Button } from "@/components/ui/button";
import { useTranslation } from "@/lib/i18n/context";
import { cachedNasStatus } from "@/lib/nas";
import { useUnsavedChangesGuard } from "@/lib/use-unsaved-changes-guard";
import { cn } from "@/lib/utils";
import type { Me, User } from "@/types/api";

type AccountTab = "profile" | "security" | "sessions" | "shortcuts" | "nas";

const baseTabs: { id: AccountTab; labelKey: string; icon: typeof UserRound }[] = [
  { id: "profile", labelKey: "account.tabProfile", icon: UserRound },
  { id: "security", labelKey: "account.tabSecurity", icon: ShieldCheck },
  { id: "sessions", labelKey: "account.tabSessions", icon: KeyRound },
  { id: "shortcuts", labelKey: "account.tabShortcuts", icon: Keyboard },
];

/** Only for people who may connect a NAS (see `GET /nas/status`). */
const nasTab = { id: "nas" as const, labelKey: "nas.connections.tab", icon: HardDrive };

export function AccountSettings({
  user,
  initialTab,
  openChangePassword = false,
}: {
  user: Me;
  /** `?tab=` from a link (the search bar's shortcuts); anything unknown means Profile. */
  initialTab?: string;
  /** Opens the change-password form straight away, for the "Change password" shortcut. */
  openChangePassword?: boolean;
}) {
  // A `?tab=nas` link (from NAS files) opens the tab straight away; it stays
  // only if the status check below confirms this person may use NAS sharing.
  const [nasAllowed, setNasAllowed] = useState(initialTab === "nas");
  const tabs = nasAllowed ? [...baseTabs, nasTab] : baseTabs;
  const [activeTab, setActiveTab] = useState<AccountTab>(
    initialTab === "nas" ? "nas" : (baseTabs.find((tab) => tab.id === initialTab)?.id ?? "profile"),
  );

  useEffect(() => {
    let active = true;
    cachedNasStatus()
      .then((status) => {
        if (!active) return;
        const allowed = status.enabled && status.can_use;
        setNasAllowed(allowed);
        if (!allowed) setActiveTab((current) => (current === "nas" ? "profile" : current));
      })
      .catch(() => {
        if (active) setNasAllowed(false);
      });
    return () => {
      active = false;
    };
  }, []);
  const [profileEditing, setProfileEditing] = useState(false);
  const [savedUser, setSavedUser] = useState<{ source: Me; current: Me } | null>(null);
  const [avatarVersion, setAvatarVersion] = useState(0);
  const [coverVersion, setCoverVersion] = useState(0);
  const [passwordEditing, setPasswordEditing] = useState(
    openChangePassword && initialTab === "security",
  );
  const { t } = useTranslation();
  // The profile form reports its unsaved state and a way to save it, so leaving
  // it (Cancel, another tab, another page) can ask first.
  const [profileDirty, setProfileDirty] = useState(false);
  const profileSaveRef = useRef<(() => Promise<boolean>) | null>(null);
  const registerProfileSave = useCallback((save: (() => Promise<boolean>) | null) => {
    profileSaveRef.current = save;
  }, []);
  const guard = useUnsavedChangesGuard({
    dirty: profileEditing && profileDirty,
    save: async () => (await profileSaveRef.current?.()) ?? false,
  });
  const currentUser = savedUser?.source === user ? savedUser.current : user;
  const appendVersion = (url: string | null | undefined, version: number) =>
    version && url ? `${url}${url.includes("?") ? "&" : "?"}v=${version}` : (url ?? null);
  const profileUser: Me =
    (avatarVersion && currentUser.avatar_url) || (coverVersion && currentUser.cover_url)
      ? {
          ...currentUser,
          avatar_url: appendVersion(currentUser.avatar_url, avatarVersion),
          cover_url: appendVersion(currentUser.cover_url, coverVersion),
        }
      : currentUser;

  function handleProfileSaved(updated: User, avatarChanged: boolean, coverChanged = false) {
    setSavedUser({ source: user, current: { ...currentUser, ...updated } });
    if (avatarChanged) {
      setAvatarVersion((previous) => Math.max(Date.now(), previous + 1));
    }
    if (coverChanged) {
      setCoverVersion((previous) => Math.max(Date.now(), previous + 1));
    }
    setProfileEditing(false);
  }
  function handleWelcomeSaved(effect: User["welcome_effect"], message: string) {
    setSavedUser({
      source: user,
      current: { ...currentUser, welcome_effect: effect, welcome_message: message },
    });
  }
  const tabRefs = useRef<Record<AccountTab, HTMLButtonElement | null>>({
    profile: null,
    security: null,
    sessions: null,
    shortcuts: null,
    nas: null,
  });

  function selectTab(tab: AccountTab) {
    if (tab === activeTab) return;
    guard.attempt(() => setActiveTab(tab));
  }

  function handleTabKeyDown(event: KeyboardEvent<HTMLButtonElement>, currentTab: AccountTab) {
    const currentIndex = tabs.findIndex((tab) => tab.id === currentTab);
    const nextIndex = event.key === "ArrowDown" ? (currentIndex + 1) % tabs.length
      : event.key === "ArrowUp" ? (currentIndex - 1 + tabs.length) % tabs.length
        : -1;

    if (nextIndex === -1) return;
    event.preventDefault();
    const nextTab = tabs[nextIndex]!.id;
    guard.attempt(() => {
      setActiveTab(nextTab);
      tabRefs.current[nextTab]?.focus();
    });
  }

  return (
    <div className="grid items-start gap-8 lg:grid-cols-[15rem_minmax(0,1fr)]">
      <aside
        role="tablist"
        aria-label={t("account.settingsAria")}
        className="border-border border-r pr-5 lg:sticky lg:top-[calc(var(--wh-topbar-height)+var(--wh-banner-height,0px)+1.5rem)]"
      >
        <p className="text-muted-foreground px-2 text-[10px] font-semibold tracking-[0.08em] uppercase">
          {t("account.personalSettings")}
        </p>
        <div className="mt-3 space-y-1">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;

            return (
              <button
                key={tab.id}
                ref={(node) => {
                  tabRefs.current[tab.id] = node;
                }}
                type="button"
                role="tab"
                id={tab.id + "-tab"}
                aria-controls={tab.id + "-panel"}
                aria-selected={isActive}
                tabIndex={isActive ? 0 : -1}
                onClick={() => selectTab(tab.id)}
                onKeyDown={(event) => handleTabKeyDown(event, tab.id)}
                className={cn(
                  "flex w-full cursor-pointer items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none",
                  isActive
                    ? "bg-surface-selected text-primary font-semibold hover:bg-surface-hover focus-visible:ring-ring"
                    : "text-muted-foreground font-normal hover:text-foreground hover:bg-surface-hover focus-visible:ring-ring",
                )}
              >
                <Icon className="size-4" aria-hidden />
                {t(tab.labelKey)}
              </button>
            );
          })}
        </div>
        <p className="border-border text-muted-foreground mt-5 border-t px-2 pt-4 text-xs leading-relaxed">
          {t("account.settingsHint")}
        </p>
      </aside>

      <div className="min-w-0">
      {activeTab === "profile" ? (
        <section id="profile-panel" role="tabpanel" aria-labelledby="profile-tab">
          {profileEditing ? (
            <ProfileForm
              user={profileUser}
              onCancel={() => guard.attempt(() => setProfileEditing(false))}
              onSaved={handleProfileSaved}
              onWelcomeSaved={handleWelcomeSaved}
              onDirtyChange={setProfileDirty}
              registerSave={registerProfileSave}
            />
          ) : (
            <ProfileSummary user={profileUser} onEdit={() => setProfileEditing(true)} />
          )}
        </section>
      ) : activeTab === "security" ? (
        <section id="security-panel" role="tabpanel" aria-labelledby="security-tab">
          {passwordEditing ? (
            <div>
              <div className="mb-6">
                <h2 className="font-semibold">{t("account.changePasswordTitle")}</h2>
                <p className="text-muted-foreground mt-1 text-sm">{t("account.changePasswordHint")}</p>
              </div>
              <ChangePasswordForm
                onCancel={() => setPasswordEditing(false)}
                onSuccess={() => setPasswordEditing(false)}
              />
            </div>
          ) : (
            <div className="max-w-4xl">
              <h2 className="text-xl font-semibold tracking-tight">{t("account.signInMethods")}</h2>
              <div className="border-border mt-5 overflow-hidden rounded-lg border">
                <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center">
                  <span className="bg-surface-sunken text-muted-foreground flex size-10 shrink-0 items-center justify-center rounded-md">
                    <Mail className="size-5" aria-hidden />
                  </span>
                  <div className="min-w-0 flex-1">
                    <h3 className="font-semibold">{t("account.emailPassword")}</h3>
                    <p className="text-muted-foreground mt-1 text-sm">{t("account.emailPasswordHint", { email: user.email })}</p>
                  </div>
                  <Button variant="secondary" onClick={() => setPasswordEditing(true)}>
                    {t("account.changePassword")}
                  </Button>
                </div>

                <TwoFactorPanel />

                <div className="border-border flex flex-col gap-4 border-t p-5 sm:flex-row sm:items-center">
                  <span className="bg-surface-sunken text-muted-foreground flex size-10 shrink-0 items-center justify-center rounded-md">
                    <ShieldCheck className="size-5" aria-hidden />
                  </span>
                  <div className="min-w-0 flex-1">
                    <h3 className="font-semibold">{t("account.sso")}</h3>
                    <p className="text-muted-foreground mt-1 text-sm">{t("account.ssoHint")}</p>
                  </div>
                  <span className="border-primary/30 bg-primary-subtle text-primary rounded-md border px-2 py-1 text-xs font-medium">
                    {t("account.incomingFeature")}
                  </span>
                </div>
              </div>
            </div>
          )}
        </section>
      ) : activeTab === "sessions" ? (
        <section id="sessions-panel" role="tabpanel" aria-labelledby="sessions-tab">
          <SessionsPanel />
        </section>
      ) : activeTab === "nas" ? (
        <section id="nas-panel" role="tabpanel" aria-labelledby="nas-tab">
          <NasConnectionsPanel />
        </section>
      ) : (
        <section id="shortcuts-panel" role="tabpanel" aria-labelledby="shortcuts-tab">
          <div className="max-w-4xl">
            <ShortcutSettings />
          </div>
        </section>
      )}
      </div>
      {guard.dialog}
    </div>
  );
}
