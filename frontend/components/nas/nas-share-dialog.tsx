"use client";

import {
  Building2,
  CalendarClock,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Globe,
  KeyRound,
  Link2,
  Loader2,
  MessagesSquare,
  MoreHorizontal,
  Search,
  SlidersHorizontal,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import {
  NAS_EXPIRY_CHOICES,
  NasExpirySelect,
  NasPermissionSelect,
  defaultExpiry,
} from "@/components/nas/nas-common";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog, DialogContent, DialogFooter } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useTranslation } from "@/lib/i18n/context";
import { formatDate } from "@/lib/i18n/format";
import {
  nasApi,
  nasLinkUrl,
  type NasGrant,
  type NasItemAccess,
  type NasLinkKind,
  type NasPermission,
  type NasRecipientCandidate,
  type NasStatus,
} from "@/lib/nas";
import { cn } from "@/lib/utils";

export interface NasShareTarget {
  connectionId: string;
  path: string;
  name: string;
  isDir: boolean;
  contentType?: string | null;
}

const candidateKey = (candidate: { kind: string; id: string }) => `${candidate.kind}:${candidate.id}`;

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/**
 * Streamlined NAS share dialog:
 * 1. Quick-add people, groups or chats (with optional expiry/note collapsed by default).
 * 2. One-click link sharing (creates & copies on first click, copies/edits thereafter).
 * 3. Active access list with inline permission change and revocation.
 */
export function NasShareDialog({
  target,
  status,
  open,
  onOpenChange,
  onChanged,
}: {
  target: NasShareTarget | null;
  status: NasStatus;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** After any change; `null` once nothing is shared any more. */
  onChanged?: (access: NasItemAccess | null) => void;
}) {
  const { t } = useTranslation();
  return (
    <Dialog open={open && target !== null} onOpenChange={onOpenChange}>
      {open && target ? (
        <DialogContent
          className="max-h-[calc(100dvh-2rem)] max-w-xl overflow-y-auto"
          title={t("nas.dialog.title", { name: target.name })}
          description={target.isDir ? t("nas.dialog.folderNote") : undefined}
          onEscapeKeyDown={(event) => {
            // With the suggestions showing, Escape closes only them (the field
            // does that itself) and leaves the dialog open.
            if ((event.target as Element).matches('#nas-share-search[aria-expanded="true"]')) {
              event.preventDefault();
            }
          }}
        >
          <ShareBody
            key={`${target.connectionId}:${target.path}`}
            target={target}
            status={status}
            onClose={() => onOpenChange(false)}
            onChanged={onChanged}
          />
        </DialogContent>
      ) : null}
    </Dialog>
  );
}

function ShareBody({
  target,
  status,
  onClose,
  onChanged,
}: {
  target: NasShareTarget;
  status: NasStatus;
  onClose: () => void;
  onChanged?: (access: NasItemAccess | null) => void;
}) {
  const { t, apiErrorText } = useTranslation();
  const [access, setAccess] = useState<NasItemAccess | null>(null);
  const [loading, setLoading] = useState(true);

  // Recipients
  const [query, setQuery] = useState("");
  const [candidates, setCandidates] = useState<NasRecipientCandidate[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [selected, setSelected] = useState<NasRecipientCandidate[]>([]);
  const [permission, setPermission] = useState<NasPermission>("view");
  const [expiry, setExpiry] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  const [showOptions, setShowOptions] = useState(false);
  const [sending, setSending] = useState(false);
  const [stopOpen, setStopOpen] = useState(false);
  const [stopping, setStopping] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);

  const update = useCallback(
    (next: NasItemAccess | null) => {
      setAccess(next);
      onChanged?.(next);
    },
    [onChanged],
  );

  useEffect(() => {
    let active = true;
    nasApi
      .lookup(target.connectionId, target.path)
      .then((found) => active && setAccess(found))
      .catch(() => active && setAccess(null))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [target.connectionId, target.path]);

  useEffect(() => {
    if (!searchOpen) return;
    let active = true;
    const id = window.setTimeout(() => {
      setSearching(true);
      nasApi
        .candidates(query.trim())
        .then((found) => active && setCandidates(found))
        .catch(() => active && setCandidates([]))
        .finally(() => active && setSearching(false));
    }, 200);
    return () => {
      active = false;
      window.clearTimeout(id);
    };
  }, [query, searchOpen]);

  function pick(candidate: NasRecipientCandidate) {
    setSelected((current) =>
      current.some((item) => candidateKey(item) === candidateKey(candidate))
        ? current
        : [...current, candidate],
    );
    setQuery("");
    searchRef.current?.focus();
  }

  async function share() {
    setSending(true);
    try {
      const result = await nasApi.share({
        connection_id: target.connectionId,
        path: target.path,
        recipients: selected.map(({ kind, id }) => ({ kind, id })),
        permission,
        expires_in_days: expiry,
        message: message.trim() || undefined,
      });
      update(result.item);
      const sent = selected.length - result.skipped.length;
      toast.success(t("nas.dialog.sent", { count: sent }));
      if (result.skipped.length > 0) {
        toast.warning(t("nas.dialog.skipped", { count: result.skipped.length }));
      }
      setSelected([]);
      setMessage("");
      setShowOptions(false);
    } catch (err) {
      toast.error(apiErrorText(err, "nas.dialog.error"));
    } finally {
      setSending(false);
    }
  }

  async function stopSharing(itemId: string) {
    setStopping(true);
    try {
      await nasApi.stopSharing(itemId);
      update(null);
      setStopOpen(false);
      toast.success(t("nas.dialog.stopped"));
    } catch (err) {
      toast.error(apiErrorText(err, "nas.dialog.updateError"));
    } finally {
      setStopping(false);
    }
  }

  const allGrants = access?.grants ?? [];
  const people = allGrants.filter(
    (grant) => grant.kind !== "organization" && grant.kind !== "public",
  );
  const orgLinks = allGrants.filter((grant) => grant.kind === "organization");
  const publicLinks = allGrants.filter((grant) => grant.kind === "public");
  const primaryOrgLink = orgLinks.find((grant) => !grant.is_expired) ?? orgLinks[0] ?? null;
  const primaryPublicLink = publicLinks.find((grant) => !grant.is_expired) ?? publicLinks[0] ?? null;
  const extraLinks = allGrants.filter(
    (grant) =>
      (grant.kind === "organization" && grant.id !== primaryOrgLink?.id) ||
      (grant.kind === "public" && grant.id !== primaryPublicLink?.id),
  );

  const visibleCandidates = candidates.filter(
    (candidate) => !selected.some((item) => candidateKey(item) === candidateKey(candidate)),
  );

  return (
    <div className="mt-4 space-y-5">
      {/* 1. Quick-add people, groups or chats */}
      <section aria-labelledby="nas-share-people" className="space-y-2.5">
        <Label id="nas-share-people" htmlFor="nas-share-search">
          {t("nas.dialog.addPeople")}
        </Label>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
          <div className="relative min-w-0 flex-1">
            <div className="border-border bg-surface hover:border-border-strong focus-within:ring-ring flex min-h-9 flex-wrap items-center gap-1.5 rounded-md border px-2 py-1 transition-colors duration-150 focus-within:ring-2">
              <Search className="text-muted-foreground size-4 shrink-0" aria-hidden />
              {selected.map((item) => (
                <span
                  key={candidateKey(item)}
                  className="bg-surface-sunken border-border inline-flex max-w-[12rem] items-center gap-1 rounded-full border py-0.5 pr-1 pl-2 text-xs"
                >
                  <span className="truncate">{item.name}</span>
                  <button
                    type="button"
                    onClick={() =>
                      setSelected((current) =>
                        current.filter((other) => candidateKey(other) !== candidateKey(item)),
                      )
                    }
                    className="text-muted-foreground hover:bg-surface-hover hover:text-foreground focus-visible:ring-ring flex size-4 cursor-pointer items-center justify-center rounded-full transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none"
                    aria-label={`${t("nas.dialog.remove")}: ${item.name}`}
                  >
                    <X className="size-3" aria-hidden />
                  </button>
                </span>
              ))}
              <input
                ref={searchRef}
                id="nas-share-search"
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setSearchOpen(true);
                }}
                onFocus={() => setSearchOpen(true)}
                onBlur={() => window.setTimeout(() => setSearchOpen(false), 150)}
                onKeyDown={(event) => {
                  if (event.key === "Escape" && searchOpen) {
                    setSearchOpen(false);
                  } else if (event.key === "Enter") {
                    event.preventDefault();
                    if (visibleCandidates[0]) pick(visibleCandidates[0]);
                  } else if (event.key === "Backspace" && !query && selected.length > 0) {
                    setSelected((current) => current.slice(0, -1));
                  }
                }}
                placeholder={selected.length === 0 ? t("nas.dialog.searchPlaceholder") : ""}
                className="min-w-[6rem] flex-1 bg-transparent py-0.5 text-sm outline-none"
                autoComplete="off"
                role="combobox"
                aria-expanded={searchOpen}
                aria-controls="nas-share-candidates"
                aria-autocomplete="list"
              />
            </div>
            {searchOpen ? (
              <ul
                id="nas-share-candidates"
                role="listbox"
                className="border-border bg-surface-raised absolute inset-x-0 top-full z-10 mt-1 max-h-60 overflow-y-auto rounded-md border p-1 shadow-lg"
              >
                {searching && visibleCandidates.length === 0 ? (
                  <li className="text-muted-foreground flex items-center gap-2 px-2.5 py-2 text-sm">
                    <Loader2 className="size-4 animate-spin" aria-hidden />
                    {t("nas.loading")}
                  </li>
                ) : visibleCandidates.length === 0 ? (
                  <li className="text-muted-foreground px-2.5 py-2 text-sm">
                    {t("nas.dialog.noMatches")}
                  </li>
                ) : (
                  visibleCandidates.map((candidate) => (
                    <li key={candidateKey(candidate)} role="option" aria-selected={false}>
                      <button
                        type="button"
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={() => pick(candidate)}
                        className="hover:bg-surface-hover active:bg-surface-selected focus-visible:ring-ring flex w-full cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-1.5 text-left text-sm transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none"
                      >
                        <PrincipalAvatar
                          kind={candidate.kind}
                          name={candidate.name}
                          avatarUrl={candidate.avatar_url}
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium">{candidate.name}</span>
                          <span className="text-muted-foreground block truncate text-xs">
                            {candidate.kind === "user"
                              ? candidate.detail
                              : candidate.kind === "group"
                                ? t("nas.dialog.kindGroup", { count: candidate.detail || "0" })
                                : t("nas.dialog.kindConversation")}
                          </span>
                        </span>
                      </button>
                    </li>
                  ))
                )}
              </ul>
            ) : null}
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <NasPermissionSelect
              value={permission}
              onChange={setPermission}
              compact
              className="h-9 w-28 text-xs"
            />
            <Button onClick={() => void share()} disabled={sending || selected.length === 0}>
              {sending ? <Loader2 className="animate-spin" aria-hidden /> : null}
              {sending ? t("nas.dialog.sending") : t("nas.dialog.send")}
            </Button>
          </div>
        </div>

        <div>
          <button
            type="button"
            onClick={() => setShowOptions((value) => !value)}
            aria-expanded={showOptions}
            className="text-muted-foreground hover:text-foreground hover:bg-surface-hover focus-visible:ring-ring inline-flex cursor-pointer items-center gap-1.5 rounded px-1.5 py-1 text-xs transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none"
          >
            <SlidersHorizontal className="size-3.5" aria-hidden />
            {t("nas.dialog.moreOptions")}
            {showOptions ? (
              <ChevronUp className="size-3.5" aria-hidden />
            ) : (
              <ChevronDown className="size-3.5" aria-hidden />
            )}
          </button>
          {showOptions ? (
            <div className="border-border bg-surface-sunken/50 mt-2 space-y-3 rounded-md border p-3">
              <div className="space-y-1.5">
                <Label>{t("nas.dialog.expiry")}</Label>
                <NasExpirySelect value={expiry} onChange={setExpiry} className="w-full sm:w-52" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="nas-share-message">{t("nas.dialog.message")}</Label>
                <Textarea
                  id="nas-share-message"
                  value={message}
                  onChange={(event) => setMessage(event.target.value)}
                  placeholder={t("nas.dialog.messagePlaceholder")}
                  maxLength={2000}
                  rows={2}
                />
              </div>
            </div>
          ) : null}
        </div>
      </section>

      {/* 2. One-click link sharing */}
      <section aria-labelledby="nas-share-links" className="space-y-2">
        <h3 id="nas-share-links" className="text-sm font-semibold">
          {t("nas.dialog.links")}
        </h3>
        <div className="border-border divide-border divide-y rounded-md border">
          <QuickLinkRow
            kind="organization"
            target={target}
            grant={primaryOrgLink}
            enabled={status.organization_links_enabled}
            maxDays={null}
            onChanged={update}
          />
          <QuickLinkRow
            kind="public"
            target={target}
            grant={primaryPublicLink}
            enabled={status.public_links_enabled}
            maxDays={status.max_public_link_days}
            onChanged={update}
          />
        </div>
      </section>

      {/* 3. People & extra links with access */}
      {(loading || people.length > 0 || extraLinks.length > 0) ? (
        <section aria-labelledby="nas-share-access" className="space-y-2">
          <h3 id="nas-share-access" className="text-sm font-semibold">
            {t("nas.dialog.access")}
          </h3>
          {loading ? (
            <p className="text-muted-foreground flex items-center gap-2 text-sm">
              <Loader2 className="size-4 animate-spin" aria-hidden />
              {t("nas.loading")}
            </p>
          ) : (
            <ul className="border-border divide-border divide-y rounded-md border">
              {[...people, ...extraLinks].map((grant) => (
                <GrantRow
                  key={grant.id}
                  grant={grant}
                  maxPublicDays={status.max_public_link_days}
                  onChanged={update}
                />
              ))}
            </ul>
          )}
        </section>
      ) : null}

      <DialogFooter className="justify-between">
        {access && allGrants.length > 0 ? (
          <Button variant="ghost" className="text-danger" onClick={() => setStopOpen(true)}>
            {t("nas.dialog.stopSharing")}
          </Button>
        ) : (
          <span />
        )}
        <Button variant="secondary" onClick={onClose}>
          {t("nas.dialog.close")}
        </Button>
      </DialogFooter>

      <ConfirmDialog
        open={stopOpen}
        onOpenChange={setStopOpen}
        title={t("nas.dialog.stopTitle", { name: target.name })}
        description={t("nas.dialog.stopDescription")}
        confirmLabel={t("nas.dialog.stopSharing")}
        cancelLabel={t("common.cancel")}
        destructive
        pending={stopping}
        onConfirm={() => access && void stopSharing(access.id)}
      />
    </div>
  );
}

function PrincipalAvatar({
  kind,
  name,
  avatarUrl,
}: {
  kind: NasGrant["kind"];
  name: string;
  avatarUrl?: string | null;
}) {
  if (kind === "user") return <Avatar name={name} src={avatarUrl} className="size-8 text-xs" />;
  const Icon =
    kind === "group" ? Users : kind === "conversation" ? MessagesSquare : kind === "public" ? Globe : Building2;
  return (
    <span
      aria-hidden
      className="bg-surface-sunken text-muted-foreground flex size-8 shrink-0 items-center justify-center rounded-full"
    >
      <Icon className="size-4" />
    </span>
  );
}

/**
 * One-click link row:
 * - When no link exists yet: clicking "Copy link" creates it with sensible
 *   defaults and copies the URL immediately.
 * - Once active: shows Copy link, inline Permission select, and a `...` menu
 *   for expiry, password (public), or turning the link off.
 */
function QuickLinkRow({
  kind,
  target,
  grant,
  enabled,
  maxDays,
  onChanged,
}: {
  kind: NasLinkKind;
  target: NasShareTarget;
  grant: NasGrant | null;
  enabled: boolean;
  maxDays: number | null;
  onChanged: (access: NasItemAccess | null) => void;
}) {
  const { t, locale, apiErrorText } = useTranslation();
  const [pending, setPending] = useState(false);
  const [copied, setCopied] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [password, setPassword] = useState("");
  const Icon = kind === "public" ? Globe : Building2;
  const title = kind === "public" ? t("nas.dialog.publicLink") : t("nas.dialog.orgLink");
  const hint = kind === "public" ? t("nas.dialog.publicLinkHint") : t("nas.dialog.orgLinkHint");

  async function createAndCopy() {
    setPending(true);
    try {
      const access = await nasApi.createLink({
        connection_id: target.connectionId,
        path: target.path,
        kind,
        permission: "view",
        expires_in_days: kind === "public" ? defaultExpiry(maxDays) : null,
      });
      onChanged(access);
      const newest = access.grants
        .filter((item) => item.kind === kind)
        .sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
      const url = newest ? nasLinkUrl(newest) : null;
      if (url && (await copyText(url))) {
        setCopied(true);
        toast.success(t("nas.dialog.linkCreated"));
        window.setTimeout(() => setCopied(false), 1500);
      } else {
        toast.success(t("nas.dialog.createLink"));
      }
    } catch (err) {
      toast.error(apiErrorText(err, "nas.dialog.error"));
    } finally {
      setPending(false);
    }
  }

  async function copyExisting(grant: NasGrant) {
    const url = nasLinkUrl(grant);
    if (url && (await copyText(url))) {
      setCopied(true);
      toast.success(t("nas.dialog.copied"));
      window.setTimeout(() => setCopied(false), 1500);
    }
  }

  async function change(grant: NasGrant, body: Parameters<typeof nasApi.updateGrant>[1]) {
    let ok = true;
    setPending(true);
    try {
      onChanged(await nasApi.updateGrant(grant.id, body));
    } catch (err) {
      toast.error(apiErrorText(err, "nas.dialog.updateError"));
      ok = false;
    }
    setPending(false);
    return ok;
  }

  async function revoke(grant: NasGrant) {
    setPending(true);
    try {
      onChanged(await nasApi.revokeGrant(grant.id));
      toast.success(t("nas.dialog.removed"));
    } catch (err) {
      toast.error(apiErrorText(err, "nas.dialog.updateError"));
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="p-3">
      <div className="flex flex-wrap items-center gap-3">
        <span
          aria-hidden
          className={cn(
            "flex size-8 shrink-0 items-center justify-center rounded-full",
            grant && !grant.is_expired
              ? "bg-primary-subtle text-primary"
              : "bg-surface-sunken text-muted-foreground",
          )}
        >
          <Icon className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium">{title}</p>
          {grant ? (
            <p className="text-muted-foreground flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
              {grant.is_expired ? (
                <Badge variant="danger" className="py-0">
                  {t("nas.dialog.expired")}
                </Badge>
              ) : grant.expires_at ? (
                <span className="inline-flex items-center gap-1">
                  <CalendarClock className="size-3" aria-hidden />
                  {t("nas.expires", { date: formatDate(grant.expires_at, locale) })}
                </span>
              ) : (
                <span>{t("nas.noExpiry")}</span>
              )}
              {grant.has_password ? (
                <span className="inline-flex items-center gap-1">
                  <KeyRound className="size-3" aria-hidden />
                  {t("nas.dialog.passwordSet")}
                </span>
              ) : null}
              {grant.view_count > 0 ? (
                <span>{t("nas.dialog.views", { count: grant.view_count })}</span>
              ) : null}
            </p>
          ) : (
            <p className="text-muted-foreground text-xs">
              {enabled ? hint : t("nas.dialog.linksDisabled")}
            </p>
          )}
        </div>

        {grant ? (
          <div className="flex shrink-0 items-center gap-1.5">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void copyExisting(grant)}
              disabled={pending}
            >
              {copied ? <Check className="text-success" /> : <Copy />}
              {t("nas.dialog.copyLink")}
            </Button>
            <NasPermissionSelect
              value={grant.permission}
              onChange={(next) => void change(grant, { permission: next })}
              disabled={pending}
              compact
              className="h-8 w-auto min-w-[6.5rem] text-xs"
            />
            <GrantOverflowMenu
              grant={grant}
              maxDays={maxDays}
              pending={pending}
              onChange={(body) => change(grant, body)}
              onRevoke={() => revoke(grant)}
              onOpenPassword={() => setPasswordOpen(true)}
            />
          </div>
        ) : enabled ? (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void createAndCopy()}
            disabled={pending}
          >
            {pending ? (
              <Loader2 className="animate-spin" aria-hidden />
            ) : copied ? (
              <Check className="text-success" aria-hidden />
            ) : (
              <Link2 aria-hidden />
            )}
            {t("nas.dialog.copyLink")}
          </Button>
        ) : null}
      </div>

      {passwordOpen && grant ? (
        <form
          className="mt-3 flex items-center gap-2 pl-11"
          onSubmit={(event) => {
            event.preventDefault();
            if (!password) return;
            void change(grant, { password }).then((ok) => {
              if (ok) {
                setPassword("");
                setPasswordOpen(false);
              }
            });
          }}
        >
          <Input
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder={t("nas.dialog.linkPassword")}
            aria-label={t("nas.dialog.linkPassword")}
            autoComplete="new-password"
            className="h-8 flex-1"
            maxLength={256}
            autoFocus
          />
          <Button type="button" size="sm" variant="ghost" onClick={() => setPasswordOpen(false)}>
            {t("common.cancel")}
          </Button>
          <Button type="submit" size="sm" disabled={!password || pending}>
            {t("common.save")}
          </Button>
        </form>
      ) : null}
    </div>
  );
}

function GrantOverflowMenu({
  grant,
  maxDays,
  pending,
  onChange,
  onRevoke,
  onOpenPassword,
}: {
  grant: NasGrant;
  maxDays: number | null;
  pending: boolean;
  onChange: (body: Parameters<typeof nasApi.updateGrant>[1]) => Promise<boolean>;
  onRevoke: () => Promise<void>;
  onOpenPassword: () => void;
}) {
  const { t } = useTranslation();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={t("nas.moreActions")} disabled={pending}>
          {pending ? <Loader2 className="animate-spin" /> : <MoreHorizontal />}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-[13rem]">
        <DropdownMenuLabel>{t("nas.dialog.expiry")}</DropdownMenuLabel>
        {maxDays === null ? (
          <DropdownMenuItem onSelect={() => void onChange({ clear_expiration: true })}>
            <CalendarClock aria-hidden />
            {t("nas.dialog.expiryNever")}
          </DropdownMenuItem>
        ) : null}
        {NAS_EXPIRY_CHOICES.filter((days) => maxDays === null || days <= maxDays).map((days) => (
          <DropdownMenuItem key={days} onSelect={() => void onChange({ expires_in_days: days })}>
            <CalendarClock aria-hidden />
            {t("nas.dialog.expiryDays", { days })}
          </DropdownMenuItem>
        ))}
        {grant.kind === "public" ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={onOpenPassword}>
              <KeyRound aria-hidden />
              {t("nas.dialog.changePassword")}
            </DropdownMenuItem>
            {grant.has_password ? (
              <DropdownMenuItem onSelect={() => void onChange({ clear_password: true })}>
                <KeyRound aria-hidden />
                {t("nas.dialog.clearPassword")}
              </DropdownMenuItem>
            ) : null}
          </>
        ) : null}
        <DropdownMenuSeparator />
        <DropdownMenuItem destructive onSelect={() => void onRevoke()}>
          <Trash2 aria-hidden />
          {t("nas.dialog.remove")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function GrantRow({
  grant,
  maxPublicDays,
  onChanged,
}: {
  grant: NasGrant;
  maxPublicDays: number | null;
  onChanged: (access: NasItemAccess | null) => void;
}) {
  const { t, locale, apiErrorText } = useTranslation();
  const [pending, setPending] = useState(false);
  const [copied, setCopied] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [password, setPassword] = useState("");
  const isLink = grant.kind === "organization" || grant.kind === "public";
  const maxDays = grant.kind === "public" ? maxPublicDays : null;
  const name =
    grant.kind === "public"
      ? t("nas.dialog.publicLink")
      : grant.kind === "organization"
        ? t("nas.dialog.orgLink")
        : (grant.principal?.name ?? "—");
  const detail =
    grant.kind === "user"
      ? grant.principal?.detail
      : grant.kind === "group"
        ? t("nas.dialog.kindGroup", { count: grant.principal?.detail || "0" })
        : grant.kind === "conversation"
          ? t("nas.dialog.kindConversation")
          : null;

  async function change(body: Parameters<typeof nasApi.updateGrant>[1]) {
    let ok = true;
    setPending(true);
    try {
      onChanged(await nasApi.updateGrant(grant.id, body));
    } catch (err) {
      toast.error(apiErrorText(err, "nas.dialog.updateError"));
      ok = false;
    }
    setPending(false);
    return ok;
  }

  async function revoke() {
    setPending(true);
    try {
      const next = await nasApi.revokeGrant(grant.id);
      onChanged(next);
      toast.success(t("nas.dialog.removed"));
    } catch (err) {
      toast.error(apiErrorText(err, "nas.dialog.updateError"));
    } finally {
      setPending(false);
    }
  }

  async function copy() {
    const url = nasLinkUrl(grant);
    if (url && (await copyText(url))) {
      setCopied(true);
      toast.success(t("nas.dialog.copied"));
      window.setTimeout(() => setCopied(false), 1500);
    }
  }

  return (
    <li className="p-3">
      <div className="flex items-center gap-3">
        <PrincipalAvatar kind={grant.kind} name={name} avatarUrl={grant.principal?.avatar_url} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{name}</p>
          <p className="text-muted-foreground flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
            {detail ? <span className="truncate">{detail}</span> : null}
            {grant.is_expired ? (
              <Badge variant="danger" className="py-0">
                {t("nas.dialog.expired")}
              </Badge>
            ) : grant.expires_at ? (
              <span className="inline-flex items-center gap-1">
                <CalendarClock className="size-3" aria-hidden />
                {t("nas.expires", { date: formatDate(grant.expires_at, locale) })}
              </span>
            ) : null}
            {grant.has_password ? (
              <span className="inline-flex items-center gap-1">
                <KeyRound className="size-3" aria-hidden />
                {t("nas.dialog.passwordSet")}
              </span>
            ) : null}
            {isLink && grant.view_count > 0 ? (
              <span>{t("nas.dialog.views", { count: grant.view_count })}</span>
            ) : null}
          </p>
        </div>
        {isLink ? (
          <Button
            variant="ghost"
            size="icon"
            onClick={() => void copy()}
            aria-label={t("nas.dialog.copyLink")}
            title={t("nas.dialog.copyLink")}
          >
            {copied ? <Check className="text-success" /> : <Copy />}
          </Button>
        ) : null}
        <NasPermissionSelect
          value={grant.permission}
          onChange={(next) => void change({ permission: next })}
          disabled={pending}
          compact
          className="h-8 w-auto min-w-[6.5rem] text-xs"
        />
        <GrantOverflowMenu
          grant={grant}
          maxDays={maxDays}
          pending={pending}
          onChange={change}
          onRevoke={revoke}
          onOpenPassword={() => setPasswordOpen(true)}
        />
      </div>
      {passwordOpen ? (
        <form
          className={cn("mt-3 flex items-center gap-2 pl-11")}
          onSubmit={(event) => {
            event.preventDefault();
            if (!password) return;
            void change({ password }).then((ok) => {
              if (ok) {
                setPassword("");
                setPasswordOpen(false);
              }
            });
          }}
        >
          <Input
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder={t("nas.dialog.linkPassword")}
            aria-label={t("nas.dialog.linkPassword")}
            autoComplete="new-password"
            className="h-8 flex-1"
            maxLength={256}
            autoFocus
          />
          <Button type="button" size="sm" variant="ghost" onClick={() => setPasswordOpen(false)}>
            {t("common.cancel")}
          </Button>
          <Button type="submit" size="sm" disabled={!password || pending}>
            {t("common.save")}
          </Button>
        </form>
      ) : null}
    </li>
  );
}
