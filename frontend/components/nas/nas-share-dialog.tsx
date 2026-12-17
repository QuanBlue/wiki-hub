"use client";

import {
  Building2,
  CalendarClock,
  Check,
  Copy,
  Globe,
  KeyRound,
  Link2,
  Loader2,
  MessagesSquare,
  MoreHorizontal,
  Search,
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
import { PasswordInput } from "@/components/ui/password-input";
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
 * Share a NAS file or folder: with people, groups and group chats, by link
 * inside WikiHub or by public link, each with its own permission and expiry -
 * plus the list of everyone who already has access, to change or remove it.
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
    if (selected.length === 0) return;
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
    } catch (err) {
      toast.error(apiErrorText(err, "nas.dialog.error"));
    } finally {
      setSending(false);
    }
  }

  async function stopSharing() {
    if (!access) return;
    setStopping(true);
    try {
      await nasApi.stopSharing(access.id);
      update(null);
      setStopOpen(false);
      toast.success(t("nas.dialog.stopped"));
    } catch (err) {
      toast.error(apiErrorText(err, "nas.dialog.updateError"));
    } finally {
      setStopping(false);
    }
  }

  const people = (access?.grants ?? []).filter(
    (grant) => grant.kind !== "organization" && grant.kind !== "public",
  );
  const links = (access?.grants ?? []).filter(
    (grant) => grant.kind === "organization" || grant.kind === "public",
  );
  const visibleCandidates = candidates.filter(
    (candidate) => !selected.some((item) => candidateKey(item) === candidateKey(candidate)),
  );

  return (
    <div className="mt-4 space-y-6">
      {/* Who to share with */}
      <section aria-labelledby="nas-share-people" className="space-y-3">
        <Label id="nas-share-people" htmlFor="nas-share-search">
          {t("nas.dialog.addPeople")}
        </Label>
        <div className="relative">
          <div className="border-border bg-surface hover:border-border-strong focus-within:ring-ring flex flex-wrap items-center gap-1.5 rounded-md border px-2 py-1.5 transition-colors duration-150 focus-within:ring-2">
            <Search className="text-muted-foreground size-4 shrink-0" aria-hidden />
            {selected.map((item) => (
              <span
                key={candidateKey(item)}
                className="bg-surface-sunken border-border inline-flex max-w-[14rem] items-center gap-1 rounded-full border py-0.5 pr-1 pl-2 text-xs"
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
                  event.stopPropagation();
                  setSearchOpen(false);
                } else if (event.key === "Enter") {
                  event.preventDefault();
                  if (visibleCandidates[0]) pick(visibleCandidates[0]);
                } else if (event.key === "Backspace" && !query && selected.length > 0) {
                  setSelected((current) => current.slice(0, -1));
                }
              }}
              placeholder={selected.length === 0 ? t("nas.dialog.searchPlaceholder") : ""}
              className="min-w-[8rem] flex-1 bg-transparent py-0.5 text-sm outline-none"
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
              className="border-border bg-surface-raised absolute inset-x-0 top-full z-10 mt-1 max-h-64 overflow-y-auto rounded-md border p-1 shadow-lg"
            >
              {searching && visibleCandidates.length === 0 ? (
                <li className="text-muted-foreground flex items-center gap-2 px-2.5 py-2 text-sm">
                  <Loader2 className="size-4 animate-spin" aria-hidden />
                  {t("nas.loading")}
                </li>
              ) : visibleCandidates.length === 0 ? (
                <li className="text-muted-foreground px-2.5 py-2 text-sm">{t("nas.dialog.noMatches")}</li>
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

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label>{t("nas.dialog.permission")}</Label>
            <NasPermissionSelect value={permission} onChange={setPermission} className="w-full" />
            <p className="text-muted-foreground text-xs">
              {permission === "view" ? t("nas.permViewHint") : t("nas.permDownloadHint")}
            </p>
          </div>
          <div className="space-y-1.5">
            <Label>{t("nas.dialog.expiry")}</Label>
            <NasExpirySelect value={expiry} onChange={setExpiry} className="w-full" />
          </div>
        </div>

        {selected.length > 0 ? (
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
        ) : null}

        <div className="flex justify-end">
          <Button onClick={() => void share()} disabled={sending || selected.length === 0}>
            {sending ? <Loader2 className="animate-spin" aria-hidden /> : null}
            {sending ? t("nas.dialog.sending") : t("nas.dialog.send")}
          </Button>
        </div>
      </section>

      {/* Links */}
      <section aria-labelledby="nas-share-links" className="space-y-2">
        <h3 id="nas-share-links" className="text-sm font-semibold">
          {t("nas.dialog.links")}
        </h3>
        <LinkCreator
          kind="organization"
          target={target}
          enabled={status.organization_links_enabled}
          maxDays={null}
          onCreated={update}
        />
        <LinkCreator
          kind="public"
          target={target}
          enabled={status.public_links_enabled}
          maxDays={status.max_public_link_days}
          onCreated={update}
        />
      </section>

      {/* Who has access */}
      <section aria-labelledby="nas-share-access" className="space-y-2">
        <h3 id="nas-share-access" className="text-sm font-semibold">
          {t("nas.dialog.access")}
        </h3>
        {loading ? (
          <p className="text-muted-foreground flex items-center gap-2 text-sm">
            <Loader2 className="size-4 animate-spin" aria-hidden />
            {t("nas.loading")}
          </p>
        ) : !access || access.grants.length === 0 ? (
          <p className="text-muted-foreground text-sm">{t("nas.dialog.noAccess")}</p>
        ) : (
          <ul className="border-border divide-border divide-y rounded-md border">
            {[...people, ...links].map((grant) => (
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

      <DialogFooter className="justify-between">
        {access && access.grants.length > 0 ? (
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
        onConfirm={() => void stopSharing()}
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

function LinkCreator({
  kind,
  target,
  enabled,
  maxDays,
  onCreated,
}: {
  kind: NasLinkKind;
  target: NasShareTarget;
  enabled: boolean;
  maxDays: number | null;
  onCreated: (access: NasItemAccess) => void;
}) {
  const { t, apiErrorText } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const [permission, setPermission] = useState<NasPermission>("view");
  const [expiry, setExpiry] = useState<number | null>(kind === "public" ? defaultExpiry(maxDays) : null);
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState(false);
  const Icon = kind === "public" ? Globe : Building2;
  const title = kind === "public" ? t("nas.dialog.publicLink") : t("nas.dialog.orgLink");
  const hint = kind === "public" ? t("nas.dialog.publicLinkHint") : t("nas.dialog.orgLinkHint");

  async function create() {
    setPending(true);
    try {
      const access = await nasApi.createLink({
        connection_id: target.connectionId,
        path: target.path,
        kind,
        permission,
        expires_in_days: expiry,
        password: kind === "public" && password ? password : undefined,
      });
      onCreated(access);
      const newest = access.grants
        .filter((grant) => grant.kind === kind)
        .sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
      const url = newest ? nasLinkUrl(newest) : null;
      if (url && (await copyText(url))) toast.success(t("nas.dialog.linkCreated"));
      else toast.success(t("nas.dialog.createLink"));
      setExpanded(false);
      setPassword("");
    } catch (err) {
      toast.error(apiErrorText(err, "nas.dialog.error"));
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="border-border rounded-md border">
      <div className="flex items-center gap-3 p-3">
        <span
          aria-hidden
          className="bg-surface-sunken text-muted-foreground flex size-8 shrink-0 items-center justify-center rounded-full"
        >
          <Icon className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium">{title}</p>
          <p className="text-muted-foreground text-xs">{enabled ? hint : t("nas.dialog.linksDisabled")}</p>
        </div>
        {enabled ? (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setExpanded((value) => !value)}
            aria-expanded={expanded}
          >
            <Link2 />
            {t("nas.dialog.createLink")}
          </Button>
        ) : null}
      </div>
      {enabled && expanded ? (
        <div className="border-border bg-surface-sunken/50 space-y-3 border-t p-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>{t("nas.dialog.permission")}</Label>
              <NasPermissionSelect value={permission} onChange={setPermission} className="w-full" />
            </div>
            <div className="space-y-1.5">
              <Label>{t("nas.dialog.expiry")}</Label>
              <NasExpirySelect value={expiry} onChange={setExpiry} maxDays={maxDays} className="w-full" />
              {kind === "public" && maxDays !== null ? (
                <p className="text-muted-foreground text-xs">{t("nas.dialog.maxDays", { days: maxDays })}</p>
              ) : null}
            </div>
          </div>
          {kind === "public" ? (
            <div className="space-y-1.5">
              <Label htmlFor={`nas-link-password-${kind}`}>{t("nas.dialog.linkPassword")}</Label>
              <PasswordInput
                id={`nas-link-password-${kind}`}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="new-password"
                maxLength={256}
              />
            </div>
          ) : null}
          <div className="flex justify-end gap-2">
            <Button variant="ghost" size="sm" onClick={() => setExpanded(false)} disabled={pending}>
              {t("common.cancel")}
            </Button>
            <Button size="sm" onClick={() => void create()} disabled={pending}>
              {pending ? <Loader2 className="animate-spin" aria-hidden /> : null}
              {t("nas.dialog.createLink")}
            </Button>
          </div>
        </div>
      ) : null}
    </div>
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
    setPending(true);
    try {
      onChanged(await nasApi.updateGrant(grant.id, body));
      return true;
    } catch (err) {
      toast.error(apiErrorText(err, "nas.dialog.updateError"));
      return false;
    } finally {
      setPending(false);
    }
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
          className="h-8 w-auto min-w-[7rem] text-xs"
        />
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" aria-label={t("nas.moreActions")} disabled={pending}>
              {pending ? <Loader2 className="animate-spin" /> : <MoreHorizontal />}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-[13rem]">
            <DropdownMenuLabel>{t("nas.dialog.expiry")}</DropdownMenuLabel>
            {maxDays === null ? (
              <DropdownMenuItem onSelect={() => void change({ clear_expiration: true })}>
                <CalendarClock aria-hidden />
                {t("nas.dialog.expiryNever")}
              </DropdownMenuItem>
            ) : null}
            {NAS_EXPIRY_CHOICES.filter((days) => maxDays === null || days <= maxDays).map((days) => (
              <DropdownMenuItem key={days} onSelect={() => void change({ expires_in_days: days })}>
                <CalendarClock aria-hidden />
                {t("nas.dialog.expiryDays", { days })}
              </DropdownMenuItem>
            ))}
            {grant.kind === "public" ? (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => setPasswordOpen(true)}>
                  <KeyRound aria-hidden />
                  {t("nas.dialog.changePassword")}
                </DropdownMenuItem>
                {grant.has_password ? (
                  <DropdownMenuItem onSelect={() => void change({ clear_password: true })}>
                    <KeyRound aria-hidden />
                    {t("nas.dialog.clearPassword")}
                  </DropdownMenuItem>
                ) : null}
              </>
            ) : null}
            <DropdownMenuSeparator />
            <DropdownMenuItem destructive onSelect={() => void revoke()}>
              <Trash2 aria-hidden />
              {t("nas.dialog.remove")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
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
