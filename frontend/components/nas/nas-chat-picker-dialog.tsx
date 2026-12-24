"use client";

import { ChevronRight, FolderOpen, HardDrive, Loader2, Plus, Send } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { toast } from "sonner";

import { NasExpirySelect, NasPermissionSelect } from "@/components/nas/nas-common";
import { NasConnectionDialog } from "@/components/nas/nas-connections-panel";
import { NasListingTable } from "@/components/nas/nas-listing-table";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useTranslation } from "@/lib/i18n/context";
import {
  nasApi,
  nasCrumbs,
  type NasConnection,
  type NasEntry,
  type NasFolderView,
  type NasPermission,
} from "@/lib/nas";
import type { ChatMessage } from "@/types/api";

/**
 * Messenger › "From NAS": pick a file or folder on one of my NAS connections
 * and send it into this chat. Every member gets access through the chat, so
 * leaving the chat (or the owner unsending the message) ends their access.
 */
export function NasChatPickerDialog({
  conversationId,
  open,
  onOpenChange,
  onCreated,
  themeCssVars,
}: {
  conversationId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated?: (message: ChatMessage) => void;
  themeCssVars?: CSSProperties;
}) {
  const { t } = useTranslation();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open ? (
        <DialogContent
          style={themeCssVars}
          className="max-h-[calc(100dvh-2rem)] max-w-2xl overflow-y-auto"
          title={t("nas.chat.pickTitle")}
          description={t("nas.chat.pickHint")}
        >
          <PickerBody
            conversationId={conversationId}
            onClose={() => onOpenChange(false)}
            onCreated={onCreated}
          />
        </DialogContent>
      ) : null}
    </Dialog>
  );
}

function PickerBody({
  conversationId,
  onClose,
  onCreated,
}: {
  conversationId: string;
  onClose: () => void;
  onCreated?: (message: ChatMessage) => void;
}) {
  const { t, apiErrorText } = useTranslation();
  const [connections, setConnections] = useState<NasConnection[] | null>(null);
  // `null` only while loading or when there is no active connection at all.
  const [connection, setConnection] = useState<NasConnection | null>(null);
  const connectionId = connection?.id;
  const [view, setView] = useState<NasFolderView | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<NasEntry | null>(null);
  const [permission, setPermission] = useState<NasPermission>("view");
  const [expiry, setExpiry] = useState<number | null>(null);
  const [note, setNote] = useState("");
  const [sending, setSending] = useState(false);
  const [addingConnection, setAddingConnection] = useState(false);
  const latestBrowse = useRef(0);

  useEffect(() => {
    nasApi
      .connections()
      .then((found) => {
        const active = found.filter((item) => item.is_active);
        setConnections(active);
        setConnection(active[0] ?? null);
      })
      .catch((err: unknown) => {
        setConnections([]);
        setError(apiErrorText(err, "nas.loadError"));
      });
  }, [apiErrorText]);

  const browse = useCallback(
    async (connectionId: string, nextPath: string) => {
      const request = ++latestBrowse.current;
      setLoading(true);
      setError(null);
      try {
        const listing = await nasApi.browse(connectionId, nextPath);
        if (request !== latestBrowse.current) return;
        setView({ connectionId, path: nextPath, listing });
        setSelected(null);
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

  async function send(connectionId: string, entry: NasEntry) {
    setSending(true);
    try {
      const message = await nasApi.shareIntoConversation(conversationId, {
        connection_id: connectionId,
        path: entry.path,
        permission,
        expires_in_days: expiry,
        body: note.trim() || undefined,
      });
      onCreated?.(message);
      onClose();
    } catch (err) {
      toast.error(apiErrorText(err, "nas.chat.sendError"));
    } finally {
      setSending(false);
    }
  }

  if (connections === null) {
    return (
      <p className="text-muted-foreground mt-4 flex items-center gap-2 text-sm">
        <Loader2 className="size-4 animate-spin" aria-hidden />
        {t("nas.loading")}
      </p>
    );
  }

  if (!connection) {
    return (
      <>
        <div className="border-border mt-4 rounded-lg border border-dashed p-8 text-center">
          <HardDrive className="text-muted-foreground mx-auto size-6" aria-hidden />
          <p className="mt-3 font-semibold">{t("nas.noConnectionsTitle")}</p>
          <p className="text-muted-foreground mx-auto mt-1 max-w-md text-sm">
            {error ?? t("nas.noConnectionsHint")}
          </p>
          <Button className="mt-4" onClick={() => setAddingConnection(true)}>
            <Plus />
            {t("nas.addConnection")}
          </Button>
        </div>
        <NasConnectionDialog
          connection={addingConnection ? "new" : null}
          onOpenChange={(open) => !open && setAddingConnection(false)}
          onSaved={(saved) => {
            if (saved.is_active) {
              setConnections(
                (current) =>
                  current && [...current, saved].sort((a, b) => a.name.localeCompare(b.name)),
              );
              setConnection(saved);
              setError(null);
            }
            setAddingConnection(false);
            toast.success(t("nas.connections.saved"));
          }}
        />
      </>
    );
  }

  // A listing only counts for the connection it was read from: its paths mean
  // something else, or another file, on any other one.
  const current = view?.connectionId === connection.id ? view : null;
  const listing = current?.listing ?? null;
  const crumbs = nasCrumbs(current?.path ?? "");

  return (
    <div className="mt-4 space-y-4">
      {connections.length > 1 ? (
        <Select
          value={connection.id}
          onValueChange={(id) => {
            setConnection(connections.find((item) => item.id === id)!);
            setSelected(null);
          }}
        >
          <SelectTrigger aria-label={t("nas.chooseConnection")} className="w-full sm:w-64">
            <SelectValue>{connection.name}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            {connections.map((item) => (
              <SelectItem key={item.id} value={item.id}>
                {item.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : null}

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
        {loading ? <Loader2 className="text-muted-foreground ml-2 size-3.5 animate-spin" aria-hidden /> : null}
      </nav>

      {error ? (
        <p role="alert" className="border-danger/30 bg-danger-bg text-danger rounded-md border px-3 py-2 text-sm">
          {error}
        </p>
      ) : null}

      {listing ? (
        <div className="max-h-[40vh] overflow-y-auto">
          <NasListingTable
            listing={listing}
            compact
            onOpenFolder={(entryPath) => void browse(connection.id, entryPath)}
            selectedPath={selected?.path ?? null}
            onSelect={setSelected}
            actions={(entry) =>
              entry.is_dir ? (
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => void browse(connection.id, entry.path)}
                  aria-label={`${t("nas.open")}: ${entry.name}`}
                  title={t("nas.open")}
                >
                  <FolderOpen />
                </Button>
              ) : null
            }
          />
        </div>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label>{t("nas.dialog.permission")}</Label>
          <NasPermissionSelect value={permission} onChange={setPermission} className="w-full" />
        </div>
        <div className="space-y-1.5">
          <Label>{t("nas.dialog.expiry")}</Label>
          <NasExpirySelect value={expiry} onChange={setExpiry} className="w-full" />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="nas-chat-note">{t("nas.dialog.message")}</Label>
        <Input
          id="nas-chat-note"
          value={note}
          onChange={(event) => setNote(event.target.value)}
          placeholder={t("nas.dialog.messagePlaceholder")}
          maxLength={2000}
        />
      </div>

      <DialogFooter>
        <Button variant="secondary" onClick={onClose} disabled={sending}>
          {t("common.cancel")}
        </Button>
        <Button
          onClick={() => selected && void send(connection.id, selected)}
          disabled={!selected || sending}
        >
          {sending ? <Loader2 className="animate-spin" aria-hidden /> : <Send />}
          {sending ? t("nas.chat.sending") : t("nas.chat.pick")}
        </Button>
      </DialogFooter>
    </div>
  );
}
