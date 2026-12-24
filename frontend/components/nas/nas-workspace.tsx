"use client";

import {
  Check,
  ChevronRight,
  Copy,
  HardDrive,
  Inbox,
  Loader2,
  Plus,
  RefreshCw,
  Settings2,
  Share2,
  TriangleAlert,
  Users,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { toast } from "sonner";

import { NasItemIcon } from "@/components/nas/nas-common";
import { NasConnectionDialog, NasConnectionsPanel } from "@/components/nas/nas-connections-panel";
import { NasListingTable } from "@/components/nas/nas-listing-table";
import { NasFilePreview } from "@/components/nas/nas-preview";
import { NasShareDialog, type NasShareTarget } from "@/components/nas/nas-share-dialog";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatBytes } from "@/components/ui/job-progress";
import { useTranslation } from "@/lib/i18n/context";
import { formatDate } from "@/lib/i18n/format";
import {
  nasApi,
  nasConnectionContentUrl,
  nasConnectionMediaTracksPath,
  nasCrumbs,
  nasLinkUrl,
  type NasConnection,
  type NasEntry,
  type NasFolderView,
  type NasGrant,
  type NasItemAccess,
  type NasSharedWithMe,
  type NasStatus,
} from "@/lib/nas";
import { cn } from "@/lib/utils";

type Tab = "shared" | "mine" | "byme";

/** `/nas`: what others share with me, my own NAS, and what I share. */
export function NasWorkspace({
  initialTab,
  initialConnection,
}: {
  initialTab?: string;
  initialConnection?: string;
}) {
  const { t, apiErrorText } = useTranslation();
  const [status, setStatus] = useState<NasStatus | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>(
    initialTab === "mine" || initialTab === "byme" ? initialTab : "shared",
  );
  const tabRefs = useRef<Record<Tab, HTMLButtonElement | null>>({
    shared: null,
    mine: null,
    byme: null,
  });

  useEffect(() => {
    nasApi
      .status()
      .then(setStatus)
      .catch((err: unknown) => setStatusError(apiErrorText(err, "nas.loadError")));
  }, [apiErrorText]);

  const canShare = Boolean(status?.enabled && status.can_use);
  const tabs: { id: Tab; label: string; icon: typeof Inbox }[] = [
    { id: "shared", label: t("nas.tabShared"), icon: Inbox },
    ...(canShare
      ? ([
          { id: "mine", label: t("nas.tabMine"), icon: HardDrive },
          { id: "byme", label: t("nas.tabSharedByMe"), icon: Users },
        ] as const)
      : []),
  ];
  const activeTab: Tab = tabs.some((item) => item.id === tab) ? tab : "shared";

  function onTabKeyDown(event: KeyboardEvent<HTMLButtonElement>, current: Tab) {
    const index = tabs.findIndex((item) => item.id === current);
    const next =
      event.key === "ArrowRight"
        ? (index + 1) % tabs.length
        : event.key === "ArrowLeft"
          ? (index - 1 + tabs.length) % tabs.length
          : -1;
    if (next < 0) return;
    event.preventDefault();
    const id = tabs[next]!.id;
    setTab(id);
    tabRefs.current[id]?.focus();
  }

  if (statusError) {
    return (
      <p role="alert" className="border-danger/30 bg-danger-bg text-danger rounded-md border px-3 py-2 text-sm">
        {statusError}
      </p>
    );
  }
  if (!status) {
    return (
      <div className="text-muted-foreground flex items-center gap-2 py-10 text-sm">
        <Loader2 className="size-4 animate-spin" aria-hidden />
        {t("nas.loading")}
      </div>
    );
  }
  if (!status.enabled) {
    return (
      <div className="border-border bg-surface-sunken rounded-lg border p-6">
        <p className="font-semibold">{t("nas.disabledTitle")}</p>
        <p className="text-muted-foreground mt-1 text-sm">{t("nas.disabledHint")}</p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div
        role="tablist"
        aria-label={t("nas.pageTitle")}
        className="border-border flex flex-wrap gap-1 border-b"
      >
        {tabs.map((item) => {
          const Icon = item.icon;
          const selected = activeTab === item.id;
          return (
            <button
              key={item.id}
              ref={(node) => {
                tabRefs.current[item.id] = node;
              }}
              type="button"
              role="tab"
              id={`nas-tab-${item.id}`}
              aria-selected={selected}
              aria-controls={`nas-panel-${item.id}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => setTab(item.id)}
              onKeyDown={(event) => onTabKeyDown(event, item.id)}
              className={cn(
                "focus-visible:ring-ring -mb-px flex shrink-0 cursor-pointer items-center gap-2 border-b-2 px-3 py-2 text-sm transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none",
                selected
                  ? "border-primary text-primary font-semibold"
                  : "text-muted-foreground hover:text-foreground hover:bg-surface-hover border-transparent",
              )}
            >
              <Icon className="size-4" aria-hidden />
              {item.label}
            </button>
          );
        })}
      </div>

      {!canShare ? (
        <p className="text-muted-foreground text-sm">{t("nas.notPermittedHint")}</p>
      ) : null}

      <section
        id={`nas-panel-${activeTab}`}
        role="tabpanel"
        aria-labelledby={`nas-tab-${activeTab}`}
      >
        {activeTab === "shared" ? (
          <SharedWithMe />
        ) : activeTab === "mine" ? (
          <MyNas status={status} initialConnection={initialConnection} />
        ) : (
          <SharedByMe status={status} />
        )}
      </section>
    </div>
  );
}

function LoadingRow() {
  const { t } = useTranslation();
  return (
    <div className="text-muted-foreground flex items-center gap-2 py-6 text-sm">
      <Loader2 className="size-4 animate-spin" aria-hidden />
      {t("nas.loading")}
    </div>
  );
}

function ErrorRow({ message, onRetry }: { message: string; onRetry: () => void }) {
  const { t } = useTranslation();
  return (
    <div
      role="alert"
      className="border-danger/30 bg-danger-bg text-danger flex flex-wrap items-center justify-between gap-3 rounded-md border px-3 py-2 text-sm"
    >
      <span className="flex items-center gap-2">
        <TriangleAlert className="size-4 shrink-0" aria-hidden />
        {message}
      </span>
      <Button variant="secondary" size="sm" onClick={onRetry}>
        <RefreshCw />
        {t("nas.retry")}
      </Button>
    </div>
  );
}

function EmptyState({ icon: Icon, title, hint, action }: {
  icon: typeof Inbox;
  title: string;
  hint: string;
  action?: ReactNode;
}) {
  return (
    <div className="border-border rounded-lg border border-dashed p-10 text-center">
      <Icon className="text-muted-foreground mx-auto size-6" aria-hidden />
      <p className="mt-3 font-semibold">{title}</p>
      <p className="text-muted-foreground mx-auto mt-1 max-w-md text-sm">{hint}</p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

function SharedWithMe() {
  const { t, locale, apiErrorText } = useTranslation();
  const [items, setItems] = useState<NasSharedWithMe[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setItems(await nasApi.sharedWithMe());
    } catch (err) {
      setError(apiErrorText(err, "nas.loadError"));
    }
  }, [apiErrorText]);

  useEffect(() => {
    const id = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(id);
  }, [load]);

  if (error) return <ErrorRow message={error} onRetry={() => void load()} />;
  if (!items) return <LoadingRow />;
  if (items.length === 0) {
    return (
      <EmptyState icon={Inbox} title={t("nas.sharedEmptyTitle")} hint={t("nas.sharedEmptyHint")} />
    );
  }

  return (
    <ul className="border-border divide-border divide-y overflow-hidden rounded-lg border">
      {items.map((item) => {
        const owner = item.owner.full_name || item.owner.username;
        return (
          <li key={item.id}>
            <Link
              href={`/nas/shared/${item.id}`}
              className="hover:bg-surface-hover active:bg-surface-selected focus-visible:ring-ring flex items-center gap-3 px-4 py-3 transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none focus-visible:ring-inset"
            >
              <NasItemIcon name={item.name} isDir={item.is_dir} contentType={item.content_type} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{item.name}</p>
                <p className="text-muted-foreground mt-0.5 flex flex-wrap items-center gap-x-2 text-xs">
                  <span className="inline-flex items-center gap-1.5">
                    <Avatar
                      name={owner}
                      username={item.owner.username}
                      src={item.owner.avatar_url}
                      className="size-4 text-[8px]"
                    />
                    {owner}
                  </span>
                  <span aria-hidden>·</span>
                  <span>{formatDate(item.shared_at, locale)}</span>
                  {!item.is_dir ? (
                    <>
                      <span aria-hidden>·</span>
                      <span>{formatBytes(item.size_bytes)}</span>
                    </>
                  ) : null}
                  {item.expires_at ? (
                    <>
                      <span aria-hidden>·</span>
                      <span>{t("nas.expires", { date: formatDate(item.expires_at, locale) })}</span>
                    </>
                  ) : null}
                </p>
              </div>
              <Badge variant={item.permission === "download" ? "info" : "neutral"} className="shrink-0">
                {item.permission === "download" ? t("nas.permDownloadShort") : t("nas.permViewShort")}
              </Badge>
              <ChevronRight className="text-muted-foreground size-4 shrink-0" aria-hidden />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function MyNas({ status, initialConnection }: { status: NasStatus; initialConnection?: string }) {
  const { t, apiErrorText } = useTranslation();
  const [connections, setConnections] = useState<NasConnection[] | null>(null);
  const [connectionId, setConnectionId] = useState<string | null>(initialConnection ?? null);
  const [view, setView] = useState<NasFolderView | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shareTarget, setShareTarget] = useState<NasShareTarget | null>(null);
  const [previewEntry, setPreviewEntry] = useState<NasEntry | null>(null);
  const [addingConnection, setAddingConnection] = useState(false);
  const [managingConnections, setManagingConnections] = useState(false);
  const latestBrowse = useRef(0);

  const loadConnections = useCallback(async () => {
    setError(null);
    try {
      const found = await nasApi.connections();
      setConnections(found);
      setConnectionId((current) =>
        found.some((item) => item.id === current && item.is_active)
          ? current
          : (found.find((item) => item.is_active)?.id ?? null),
      );
    } catch (err) {
      setError(apiErrorText(err, "nas.loadError"));
    }
  }, [apiErrorText]);

  useEffect(() => {
    const id = window.setTimeout(() => void loadConnections(), 0);
    return () => window.clearTimeout(id);
  }, [loadConnections]);

  const browse = useCallback(
    async (connectionId: string, nextPath: string) => {
      const request = ++latestBrowse.current;
      setLoading(true);
      setError(null);
      try {
        const listing = await nasApi.browse(connectionId, nextPath);
        if (request === latestBrowse.current) setView({ connectionId, path: nextPath, listing });
      } catch (err) {
        if (request === latestBrowse.current) setError(apiErrorText(err, "nas.loadError"));
      } finally {
        if (request === latestBrowse.current) setLoading(false);
      }
    },
    [apiErrorText],
  );

  useEffect(() => {
    if (!connectionId) return;
    const id = window.setTimeout(() => void browse(connectionId, ""), 0);
    return () => window.clearTimeout(id);
  }, [browse, connectionId]);

  const handleConnectionSaved = useCallback(
    (saved: NasConnection) => {
      setConnections((current) => {
        const exists = current?.some((item) => item.id === saved.id);
        return (
          current &&
          (exists
            ? current.map((item) => (item.id === saved.id ? saved : item))
            : [...current, saved].sort((a, b) => a.name.localeCompare(b.name)))
        );
      });
      if (saved.is_active) setConnectionId(saved.id);
      setAddingConnection(false);
      toast.success(t("nas.connections.saved"));
    },
    [t],
  );

  const handleConnectionsChange = useCallback((next: NasConnection[]) => {
    setConnections(next);
    setConnectionId((current) =>
      next.some((item) => item.id === current && item.is_active)
        ? current
        : (next.find((item) => item.is_active)?.id ?? null),
    );
  }, []);

  if (connections === null) return error ? <ErrorRow message={error} onRetry={() => void loadConnections()} /> : <LoadingRow />;

  const active = connections.filter((item) => item.is_active);
  const connection = active.find((item) => item.id === connectionId);
  const connectionDialogs = (
    <>
      <NasConnectionDialog
        connection={addingConnection ? "new" : null}
        onOpenChange={(open) => !open && setAddingConnection(false)}
        onSaved={handleConnectionSaved}
      />
      <Dialog open={managingConnections} onOpenChange={setManagingConnections}>
        {managingConnections ? (
          <DialogContent
            className="max-h-[calc(100dvh-2rem)] max-w-2xl overflow-y-auto"
            title={t("nas.connections.title")}
            description={t("nas.connections.description")}
          >
            <NasConnectionsPanel
              embedded
              onConnectionsChange={handleConnectionsChange}
              onSelectConnection={(id) => {
                // Picking the open one again goes back to its top folder.
                if (id === connectionId) void browse(id, "");
                else setConnectionId(id);
                setManagingConnections(false);
              }}
            />
          </DialogContent>
        ) : null}
      </Dialog>
    </>
  );

  if (!connection) {
    return (
      <>
        <EmptyState
          icon={HardDrive}
          title={t("nas.noConnectionsTitle")}
          hint={!status.has_allowed_hosts ? t("nas.noHostsHint") : t("nas.noConnectionsHint")}
          action={
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Button onClick={() => setAddingConnection(true)}>
                <Plus />
                {t("nas.addConnection")}
              </Button>
              {connections.length > 0 ? (
                <Button variant="secondary" onClick={() => setManagingConnections(true)}>
                  <Settings2 />
                  {t("nas.manageConnections")}
                </Button>
              ) : null}
            </div>
          }
        />
        {connectionDialogs}
      </>
    );
  }

  // A listing only counts for the connection it was read from: its paths mean
  // something else, or another file, on any other one.
  const current = view?.connectionId === connection.id ? view : null;
  const listing = current?.listing ?? null;
  const path = current?.path ?? "";
  const crumbs = nasCrumbs(path);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="w-full sm:w-64">
          <Select
            value={connection.id}
            onValueChange={setConnectionId}
          >
            <SelectTrigger aria-label={t("nas.chooseConnection")} className="w-full">
              <SelectValue>{connection.name}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {active.map((item) => (
                <SelectItem key={item.id} value={item.id}>
                  {item.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <Button
          variant="ghost"
          size="icon"
          onClick={() => void browse(connection.id, path)}
          aria-label={t("nas.retry")}
          title={t("nas.retry")}
          disabled={loading}
        >
          <RefreshCw className={cn(loading && "motion-safe:animate-spin")} />
        </Button>
        <span className="flex-1" />
        <Button variant="secondary" size="sm" onClick={() => setAddingConnection(true)}>
          <Plus />
          {t("nas.addConnection")}
        </Button>
        <Button variant="ghost" size="sm" onClick={() => setManagingConnections(true)}>
          <Settings2 />
          {t("nas.manageConnections")}
        </Button>
      </div>

      <nav aria-label={t("nas.chooseConnection")} className="flex flex-wrap items-center gap-1 text-sm">
        <button
          type="button"
          onClick={() => void browse(connection.id, "")}
          className="hover:bg-surface-hover hover:text-foreground focus-visible:ring-ring text-muted-foreground inline-flex cursor-pointer items-center gap-1.5 rounded px-1.5 py-0.5 transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none"
        >
          <HardDrive className="size-3.5" aria-hidden />
          {connection.name}
        </button>
        {crumbs.map((crumb, index) => (
          <span key={crumb.path} className="flex items-center gap-1">
            <ChevronRight className="text-muted-foreground size-3.5" aria-hidden />
            <button
              type="button"
              onClick={() => void browse(connection.id, crumb.path)}
              aria-current={index === crumbs.length - 1 ? "page" : undefined}
              className="hover:bg-surface-hover hover:text-foreground focus-visible:ring-ring aria-[current=page]:text-foreground aria-[current=page]:font-medium text-muted-foreground cursor-pointer rounded px-1.5 py-0.5 transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none"
            >
              {crumb.name}
            </button>
          </span>
        ))}
      </nav>

      {error ? <ErrorRow message={error} onRetry={() => void browse(connection.id, path)} /> : null}
      {!listing && !error ? <LoadingRow /> : null}
      {listing ? (
        <NasListingTable
          listing={listing}
          onOpenFolder={(entryPath) => void browse(connection.id, entryPath)}
          onOpenFile={(entryPath) => {
            const entry = listing.entries.find((item) => item.path === entryPath);
            if (entry) setPreviewEntry(entry);
          }}
          actions={(entry) => (
            <Button
              variant="ghost"
              size="sm"
              className="opacity-85 group-hover:opacity-100"
              onClick={() =>
                setShareTarget({
                  connectionId: connection.id,
                  path: entry.path,
                  name: entry.name,
                  isDir: entry.is_dir,
                  contentType: entry.content_type,
                })
              }
              aria-label={`${t("nas.share")}: ${entry.name}`}
            >
              <Share2 />
              <span className="hidden lg:inline">{t("nas.share")}</span>
            </Button>
          )}
        />
      ) : null}

      <Dialog open={previewEntry !== null} onOpenChange={(open) => !open && setPreviewEntry(null)}>
        {previewEntry ? (
          <DialogContent
            className="max-h-[calc(100dvh-2rem)] max-w-4xl overflow-y-auto"
            title={previewEntry.name}
          >
            <div className="mt-3 space-y-3">
              <div className="flex justify-end">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    const current = previewEntry;
                    setPreviewEntry(null);
                    setShareTarget({
                      connectionId: connection.id,
                      path: current.path,
                      name: current.name,
                      isDir: false,
                      contentType: current.content_type,
                    });
                  }}
                >
                  <Share2 />
                  {t("nas.share")}
                </Button>
              </div>
              <NasFilePreview
                name={previewEntry.name}
                size={previewEntry.size}
                contentType={previewEntry.content_type}
                permission="download"
                contentUrl={nasConnectionContentUrl(connection.id, previewEntry.path)}
                downloadUrl={nasConnectionContentUrl(connection.id, previewEntry.path, { download: true })}
                mediaTracksUrl={nasConnectionMediaTracksPath(connection.id, previewEntry.path)}
                onEnterPictureInPicture={() => setPreviewEntry(null)}
              />
            </div>
          </DialogContent>
        ) : null}
      </Dialog>

      <NasShareDialog
        open={shareTarget !== null}
        onOpenChange={(open) => !open && setShareTarget(null)}
        target={shareTarget}
        status={status}
        onChanged={(access) => {
          // Keep the "Shared" marker in the listing current.
          setView((shown) =>
            shown && shareTarget && shown.connectionId === shareTarget.connectionId
              ? {
                  ...shown,
                  listing: {
                    ...shown.listing,
                    entries: shown.listing.entries.map((entry) =>
                      entry.path === shareTarget.path
                        ? { ...entry, shared_item_id: access && access.grants.length > 0 ? access.id : null }
                        : entry,
                    ),
                  },
                }
              : shown,
          );
        }}
      />

      {connectionDialogs}
    </div>
  );
}

function SharedByMe({ status }: { status: NasStatus }) {
  const { t, locale, apiErrorText } = useTranslation();
  const [items, setItems] = useState<NasItemAccess[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [shareTarget, setShareTarget] = useState<NasShareTarget | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setItems(await nasApi.sharedByMe());
    } catch (err) {
      setError(apiErrorText(err, "nas.loadError"));
    }
  }, [apiErrorText]);

  useEffect(() => {
    const id = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(id);
  }, [load]);

  async function copyItemLink(item: NasItemAccess, grant: NasGrant) {
    const url = nasLinkUrl(grant);
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(item.id);
      toast.success(t("nas.dialog.copied"));
      window.setTimeout(() => setCopiedId((cur) => (cur === item.id ? null : cur)), 1500);
    } catch {
      toast.error(t("nas.dialog.error"));
    }
  }

  if (error) return <ErrorRow message={error} onRetry={() => void load()} />;
  if (!items) return <LoadingRow />;
  if (items.length === 0) {
    return (
      <EmptyState
        icon={Share2}
        title={t("nas.sharedByMeEmptyTitle")}
        hint={t("nas.sharedByMeEmptyHint")}
      />
    );
  }

  return (
    <>
      <ul className="border-border divide-border divide-y overflow-hidden rounded-lg border">
        {items.map((item) => {
          const names = item.grants.map((grant) =>
            grant.kind === "public"
              ? t("nas.dialog.publicLink")
              : grant.kind === "organization"
                ? t("nas.dialog.orgLink")
                : (grant.principal?.name ?? "—"),
          );
          const activeLink = item.grants.find(
            (grant) => (grant.kind === "public" || grant.kind === "organization") && !grant.is_expired,
          );
          return (
            <li
              key={item.id}
              className="hover:bg-surface-hover flex items-center gap-3 px-4 py-3 transition-colors duration-150"
            >
              <NasItemIcon name={item.name} isDir={item.is_dir} contentType={item.content_type} />
              <div className="min-w-0 flex-1">
                <Link
                  href={`/nas/shared/${item.id}`}
                  className="focus-visible:ring-ring block truncate rounded text-sm font-medium hover:underline focus-visible:ring-2 focus-visible:outline-none"
                >
                  {item.name}
                </Link>
                <p className="text-muted-foreground mt-0.5 truncate text-xs">
                  {item.connection_name ? `${item.connection_name} · ` : ""}
                  {formatDate(item.created_at, locale)}
                  {" · "}
                  {t("nas.colPeople")}: {names.slice(0, 3).join(", ")}
                  {names.length > 3 ? ` +${names.length - 3}` : ""}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                {activeLink ? (
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => void copyItemLink(item, activeLink)}
                    aria-label={t("nas.dialog.copyLink")}
                    title={t("nas.dialog.copyLink")}
                  >
                    {copiedId === item.id ? <Check className="text-success" /> : <Copy />}
                  </Button>
                ) : null}
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() =>
                    setShareTarget({
                      connectionId: item.connection_id,
                      path: item.path,
                      name: item.name,
                      isDir: item.is_dir,
                      contentType: item.content_type,
                    })
                  }
                >
                  <Share2 />
                  <span className="hidden sm:inline">{t("nas.viewer.manageAccess")}</span>
                </Button>
              </div>
            </li>
          );
        })}
      </ul>
      <NasShareDialog
        open={shareTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setShareTarget(null);
            void load();
          }
        }}
        target={shareTarget}
        status={status}
      />
    </>
  );
}
