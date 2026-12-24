"use client";

import {
  CheckCircle2,
  FolderOpen,
  HardDrive,
  Loader2,
  MoreHorizontal,
  Pause,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Trash2,
  TriangleAlert,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog, DialogContent, DialogFooter } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/ui/password-input";
import { Switch } from "@/components/ui/switch";
import { useTranslation } from "@/lib/i18n/context";
import { formatDateTime } from "@/lib/i18n/format";
import { nasApi, type NasConnection, type NasConnectionInput, type NasStatus } from "@/lib/nas";

const EMPTY_FORM: Required<NasConnectionInput> = {
  name: "",
  host: "",
  port: 445,
  share_name: "",
  base_path: "",
  domain: "",
  username: "",
  password: "",
  require_encryption: false,
};

/** Account › NAS connections (and inline modal in `/nas`): add, check, pause and remove NAS connections. */
export function NasConnectionsPanel({
  embedded = false,
  onConnectionsChange,
  onSelectConnection,
}: {
  embedded?: boolean;
  onConnectionsChange?: (connections: NasConnection[]) => void;
  onSelectConnection?: (connectionId: string) => void;
} = {}) {
  const { t, locale, apiErrorText } = useTranslation();
  const [status, setStatus] = useState<NasStatus | null>(null);
  const [connections, setConnections] = useState<NasConnection[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<NasConnection | "new" | null>(null);
  const [deleting, setDeleting] = useState<NasConnection | null>(null);
  const [deletePending, setDeletePending] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const nextStatus = await nasApi.status();
      setStatus(nextStatus);
      const found = nextStatus.enabled && nextStatus.can_use ? await nasApi.connections() : [];
      setConnections(found);
      onConnectionsChange?.(found);
    } catch (err) {
      setError(apiErrorText(err, "nas.loadError"));
    } finally {
      setLoading(false);
    }
  }, [apiErrorText, onConnectionsChange]);

  useEffect(() => {
    const id = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(id);
  }, [load]);

  function replace(updated: NasConnection) {
    setConnections((current) => {
      const exists = current.some((item) => item.id === updated.id);
      const next = exists
        ? current.map((item) => (item.id === updated.id ? updated : item))
        : [...current, updated].sort((a, b) => a.name.localeCompare(b.name));
      onConnectionsChange?.(next);
      return next;
    });
  }

  async function check(connection: NasConnection) {
    setBusyId(connection.id);
    try {
      const result = await nasApi.checkConnection(connection.id);
      if (result.ok) toast.success(t("nas.connections.checkOk"));
      else
        toast.error(
          t("nas.connections.checkFailed", { message: result.message ?? result.code ?? "" }),
        );
      await load();
    } catch (err) {
      toast.error(apiErrorText(err, "nas.connections.error"));
    } finally {
      setBusyId(null);
    }
  }

  async function toggleActive(connection: NasConnection) {
    setBusyId(connection.id);
    try {
      replace(await nasApi.updateConnection(connection.id, { is_active: !connection.is_active }));
    } catch (err) {
      toast.error(apiErrorText(err, "nas.connections.error"));
    } finally {
      setBusyId(null);
    }
  }

  async function confirmDelete(connection: NasConnection) {
    setDeletePending(true);
    try {
      await nasApi.deleteConnection(connection.id);
      setConnections((current) => {
        const next = current.filter((item) => item.id !== connection.id);
        onConnectionsChange?.(next);
        return next;
      });
      toast.success(t("nas.connections.deleted"));
      setDeleting(null);
    } catch (err) {
      toast.error(apiErrorText(err, "nas.connections.error"));
    } finally {
      setDeletePending(false);
    }
  }

  const unusable = status && (!status.enabled || !status.can_use);

  return (
    <section className={embedded ? "mt-4" : "max-w-4xl"}>
      {!embedded ? (
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-xl font-semibold tracking-tight">{t("nas.connections.title")}</h2>
            <p className="text-muted-foreground mt-1 max-w-2xl text-sm">
              {t("nas.connections.description")}
            </p>
          </div>
          {!unusable && !loading ? (
            <Button onClick={() => setEditing("new")}>
              <Plus />
              {t("nas.connections.add")}
            </Button>
          ) : null}
        </div>
      ) : !unusable && !loading && connections.length > 0 ? (
        <div className="flex justify-end">
          <Button size="sm" onClick={() => setEditing("new")}>
            <Plus />
            {t("nas.connections.add")}
          </Button>
        </div>
      ) : null}

      {loading ? (
        <div className="text-muted-foreground mt-6 flex items-center gap-2 text-sm">
          <Loader2 className="size-4 animate-spin" aria-hidden />
          {t("nas.loading")}
        </div>
      ) : error ? (
        <div
          role="alert"
          className="border-danger/30 bg-danger-bg text-danger mt-6 flex flex-wrap items-center justify-between gap-3 rounded-md border px-3 py-2 text-sm"
        >
          {error}
          <Button variant="secondary" size="sm" onClick={() => void load()}>
            {t("nas.retry")}
          </Button>
        </div>
      ) : unusable ? (
        <div className="border-border bg-surface-sunken mt-6 rounded-lg border p-5 text-sm">
          <p className="font-semibold">
            {!status.enabled ? t("nas.disabledTitle") : t("nas.connections.title")}
          </p>
          <p className="text-muted-foreground mt-1">
            {!status.enabled ? t("nas.disabledHint") : t("nas.notPermittedHint")}
          </p>
        </div>
      ) : (
        <>
          {status && !status.has_allowed_hosts ? (
            <p className="border-warning/30 bg-warning-bg text-warning mt-6 flex items-start gap-2 rounded-md border px-3 py-2 text-sm">
              <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
              {t("nas.noHostsHint")}
            </p>
          ) : null}
          {connections.length === 0 ? (
            <div className="border-border mt-6 rounded-lg border border-dashed p-8 text-center">
              <HardDrive className="text-muted-foreground mx-auto size-6" aria-hidden />
              <p className="mt-3 font-semibold">{t("nas.noConnectionsTitle")}</p>
              <p className="text-muted-foreground mx-auto mt-1 max-w-md text-sm">
                {t("nas.noConnectionsHint")}
              </p>
              <Button className="mt-4" onClick={() => setEditing("new")}>
                <Plus />
                {t("nas.connections.add")}
              </Button>
            </div>
          ) : (
            <ul className="border-border divide-border mt-6 divide-y overflow-hidden rounded-lg border">
              {connections.map((connection) => (
                <li
                  key={connection.id}
                  className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center"
                >
                  <span className="bg-surface-sunken text-muted-foreground flex size-10 shrink-0 items-center justify-center rounded-md">
                    <HardDrive className="size-5" aria-hidden />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="truncate font-semibold">{connection.name}</h3>
                      {!connection.is_active ? (
                        <Badge variant="neutral">{t("nas.connections.paused")}</Badge>
                      ) : connection.last_error ? (
                        <Badge variant="danger" title={connection.last_error}>
                          <TriangleAlert className="size-3" aria-hidden />
                          {t("nas.connections.failing")}
                        </Badge>
                      ) : connection.last_checked_at ? (
                        <Badge variant="success">
                          <CheckCircle2 className="size-3" aria-hidden />
                          {t("nas.connections.ok")}
                        </Badge>
                      ) : null}
                      {connection.shared_item_count > 0 ? (
                        <Badge variant="info">
                          {t("nas.connections.sharedCount", { count: connection.shared_item_count })}
                        </Badge>
                      ) : null}
                    </div>
                    <p className="text-muted-foreground mt-0.5 truncate font-mono text-xs">
                      \\{connection.host}
                      {connection.port !== 445 ? `:${connection.port}` : ""}\{connection.share_name}
                      {connection.base_path ? `\\${connection.base_path.replaceAll("/", "\\")}` : ""}
                      {" · "}
                      {connection.domain ? `${connection.domain}\\` : ""}
                      {connection.username}
                    </p>
                    <p className="text-muted-foreground mt-0.5 text-xs">
                      {connection.last_checked_at
                        ? t("nas.connections.lastChecked", {
                            date: formatDateTime(connection.last_checked_at, locale),
                          })
                        : t("nas.connections.neverChecked")}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {onSelectConnection ? (
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={!connection.is_active}
                        onClick={() => onSelectConnection(connection.id)}
                      >
                        <FolderOpen />
                        {t("nas.connections.browse")}
                      </Button>
                    ) : (
                      <Button variant="secondary" size="sm" asChild>
                        <Link href={`/nas?tab=mine&connection=${connection.id}`}>
                          <FolderOpen />
                          {t("nas.connections.browse")}
                        </Link>
                      </Button>
                    )}
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={t("nas.moreActions")}
                          disabled={busyId === connection.id}
                        >
                          {busyId === connection.id ? (
                            <Loader2 className="animate-spin" />
                          ) : (
                            <MoreHorizontal />
                          )}
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onSelect={() => void check(connection)}>
                          <RefreshCw className="size-4" aria-hidden />
                          {t("nas.connections.check")}
                        </DropdownMenuItem>
                        <DropdownMenuItem onSelect={() => setEditing(connection)}>
                          <Pencil className="size-4" aria-hidden />
                          {t("nas.connections.edit")}
                        </DropdownMenuItem>
                        <DropdownMenuItem onSelect={() => void toggleActive(connection)}>
                          {connection.is_active ? (
                            <Pause className="size-4" aria-hidden />
                          ) : (
                            <Play className="size-4" aria-hidden />
                          )}
                          {connection.is_active
                            ? t("nas.connections.pause")
                            : t("nas.connections.resume")}
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          destructive
                          onSelect={() => setDeleting(connection)}
                        >
                          <Trash2 className="size-4" aria-hidden />
                          {t("nas.connections.delete")}
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      <NasConnectionDialog
        connection={editing}
        onOpenChange={(open) => !open && setEditing(null)}
        onSaved={(saved) => {
          replace(saved);
          setEditing(null);
          toast.success(t("nas.connections.saved"));
        }}
      />

      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
        title={t("nas.connections.deleteTitle", { name: deleting?.name ?? "" })}
        description={t("nas.connections.deleteDescription")}
        confirmLabel={t("nas.connections.delete")}
        cancelLabel={t("common.cancel")}
        destructive
        pending={deletePending}
        onConfirm={() => deleting && void confirmDelete(deleting)}
      />
    </section>
  );
}

export function NasConnectionDialog({
  connection,
  onOpenChange,
  onSaved,
}: {
  connection: NasConnection | "new" | null;
  onOpenChange: (open: boolean) => void;
  onSaved: (connection: NasConnection) => void;
}) {
  const { t } = useTranslation();
  const open = connection !== null;
  const existing = connection && connection !== "new" ? connection : null;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open ? (
        <DialogContent
          className="max-w-lg"
          title={existing ? t("nas.connections.edit") : t("nas.connections.add")}
          description={t("nas.connections.description")}
        >
          <ConnectionForm
            key={existing?.id ?? "new"}
            existing={existing}
            onCancel={() => onOpenChange(false)}
            onSaved={onSaved}
          />
        </DialogContent>
      ) : null}
    </Dialog>
  );
}

function ConnectionForm({
  existing,
  onCancel,
  onSaved,
}: {
  existing: NasConnection | null;
  onCancel: () => void;
  onSaved: (connection: NasConnection) => void;
}) {
  const { t, apiErrorText } = useTranslation();
  const [form, setForm] = useState<Required<NasConnectionInput>>(
    existing
      ? {
          name: existing.name,
          host: existing.host,
          port: existing.port,
          share_name: existing.share_name,
          base_path: existing.base_path,
          domain: existing.domain,
          username: existing.username,
          password: "",
          require_encryption: existing.require_encryption,
        }
      : EMPTY_FORM,
  );
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function set<K extends keyof NasConnectionInput>(key: K, value: Required<NasConnectionInput>[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    const body: NasConnectionInput = {
      ...form,
      name: form.name.trim(),
      host: form.host.trim(),
      share_name: form.share_name.trim(),
      base_path: form.base_path.trim(),
      domain: form.domain.trim(),
      username: form.username.trim(),
    };
    if (existing && !body.password) delete body.password;
    try {
      onSaved(
        existing
          ? await nasApi.updateConnection(existing.id, body)
          : await nasApi.createConnection(body),
      );
    } catch (err) {
      setError(apiErrorText(err, "nas.connections.error"));
    } finally {
      setPending(false);
    }
  }

  const id = (name: string) => `nas-connection-${name}`;

  return (
    <form onSubmit={(event) => void submit(event)} className="mt-4 space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor={id("name")}>{t("nas.connections.name")}</Label>
        <Input
          id={id("name")}
          value={form.name}
          onChange={(event) => set("name", event.target.value)}
          placeholder={t("nas.connections.namePlaceholder")}
          maxLength={80}
          required
          autoFocus
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_6rem]">
        <div className="space-y-1.5">
          <Label htmlFor={id("host")}>{t("nas.connections.host")}</Label>
          <Input
            id={id("host")}
            value={form.host}
            onChange={(event) => set("host", event.target.value)}
            placeholder="192.168.1.20"
            autoComplete="off"
            spellCheck={false}
            maxLength={253}
            required
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={id("port")}>{t("nas.connections.port")}</Label>
          <Input
            id={id("port")}
            type="number"
            min={1}
            max={65535}
            value={form.port}
            onChange={(event) => set("port", Number(event.target.value) || 445)}
            required
          />
        </div>
      </div>
      <p className="text-muted-foreground -mt-2 text-xs">{t("nas.connections.hostHint")}</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor={id("share")}>{t("nas.connections.share")}</Label>
          <Input
            id={id("share")}
            value={form.share_name}
            onChange={(event) => set("share_name", event.target.value)}
            placeholder="Public"
            spellCheck={false}
            maxLength={80}
            required
          />
          <p className="text-muted-foreground text-xs">{t("nas.connections.shareHint")}</p>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={id("base")}>{t("nas.connections.basePath")}</Label>
          <Input
            id={id("base")}
            value={form.base_path}
            onChange={(event) => set("base_path", event.target.value)}
            placeholder="Team/Shared"
            spellCheck={false}
            maxLength={1024}
          />
          <p className="text-muted-foreground text-xs">{t("nas.connections.basePathHint")}</p>
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor={id("username")}>{t("nas.connections.username")}</Label>
          <Input
            id={id("username")}
            value={form.username}
            onChange={(event) => set("username", event.target.value)}
            autoComplete="off"
            spellCheck={false}
            maxLength={256}
            required
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={id("domain")}>{t("nas.connections.domain")}</Label>
          <Input
            id={id("domain")}
            value={form.domain}
            onChange={(event) => set("domain", event.target.value)}
            autoComplete="off"
            spellCheck={false}
            maxLength={256}
          />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={id("password")}>{t("nas.connections.password")}</Label>
        <PasswordInput
          id={id("password")}
          value={form.password}
          onChange={(event) => set("password", event.target.value)}
          autoComplete="new-password"
          placeholder={existing ? t("nas.connections.passwordKeep") : undefined}
          maxLength={512}
          required={!existing}
        />
      </div>
      <div className="border-border flex items-start justify-between gap-4 rounded-md border p-3">
        <div className="min-w-0">
          <p id={id("encrypt")} className="text-sm font-medium">
            {t("nas.connections.encrypt")}
          </p>
          <p className="text-muted-foreground mt-0.5 text-xs">{t("nas.connections.encryptHint")}</p>
        </div>
        <Switch
          aria-labelledby={id("encrypt")}
          checked={form.require_encryption}
          onCheckedChange={(checked) => set("require_encryption", checked)}
        />
      </div>

      {error ? (
        <p
          role="alert"
          className="border-danger/30 bg-danger-bg text-danger rounded-md border px-3 py-2 text-sm"
        >
          {error}
        </p>
      ) : null}

      <DialogFooter>
        <Button type="button" variant="secondary" onClick={onCancel} disabled={pending}>
          {t("common.cancel")}
        </Button>
        <Button type="submit" disabled={pending}>
          {pending ? <Loader2 className="animate-spin" aria-hidden /> : null}
          {pending ? t("nas.connections.saving") : t("nas.connections.save")}
        </Button>
      </DialogFooter>
    </form>
  );
}
