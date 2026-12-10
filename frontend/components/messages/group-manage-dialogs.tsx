"use client";

import { Loader2, Trash2, UserPlus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";

import { ChatUserAvatar } from "@/components/messages/conversation-avatar";
import {
  getParticipantDisplayName,
  useMessages,
} from "@/components/messages/messages-provider";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { describeApiError } from "@/lib/api-client";
import { useTranslation } from "@/lib/i18n/context";
import { renameGroup } from "@/lib/messages/api";
import type { ChatConversation } from "@/types/api";

export function GroupRenameDialog({
  conversation,
  open,
  onOpenChange,
  onUpdated,
}: {
  conversation: ChatConversation;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onUpdated?: (updated: ChatConversation) => void;
}) {
  const { t } = useTranslation();
  const { upsertConversation } = useMessages();
  const [title, setTitle] = useState(conversation.title ?? "");
  const [saving, setSaving] = useState(false);
  const [prevOpen, setPrevOpen] = useState(false);

  if (open && !prevOpen) {
    setPrevOpen(true);
    setTitle(conversation.title ?? "");
  } else if (!open && prevOpen) {
    setPrevOpen(false);
  }

  async function handleSave() {
    const clean = title.trim();
    if (!clean || saving) return;
    setSaving(true);
    try {
      const updated = await renameGroup(conversation.id, clean);
      upsertConversation(updated);
      onUpdated?.(updated);
      onOpenChange(false);
    } catch (err) {
      toast.error(describeApiError(err, t("messages.renameError")));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={t("messages.renameGroup")} className="max-w-sm">
        <Input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={120}
          placeholder={t("messages.groupNamePlaceholder")}
          className="focus-visible:border-border focus-visible:ring-0"
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              void handleSave();
            }
          }}
          autoFocus
        />
        <DialogFooter className="mt-4">
          <Button
            type="button"
            variant="secondary"
            onClick={() => onOpenChange(false)}
          >
            {t("messages.cancel")}
          </Button>
          <Button
            type="button"
            variant="primary"
            disabled={!title.trim() || saving}
            onClick={() => void handleSave()}
          >
            {saving ? (
              <Loader2 className="size-4 animate-spin" aria-hidden />
            ) : null}
            {t("messages.save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function GroupMembersRosterDialog({
  conversation,
  currentUserId,
  open,
  onOpenChange,
  onOpenAddMembers,
  onRemoveMember,
}: {
  conversation: ChatConversation;
  currentUserId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onOpenAddMembers?: () => void;
  onRemoveMember?: (target: { id: string; name: string }) => void;
}) {
  const { t } = useTranslation();
  const myPart = conversation.participants.find(
    (p) => p.user.id === currentUserId,
  );
  const canManage = myPart?.role === "owner" || myPart?.role === "admin";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title={t("messages.membersHeading", {
          count: conversation.participants.length,
        })}
        className="max-w-md"
      >
        <TooltipProvider delayDuration={250}>
          <ul className="max-h-72 space-y-1 overflow-y-auto pr-0.5">
            {conversation.participants.map((part) => {
              const display = getParticipantDisplayName(part);
              const realName =
                part.user.full_name.trim() || part.user.username;
              const canKick =
                Boolean(onRemoveMember) &&
                part.user.id !== currentUserId &&
                (myPart?.role === "owner" ||
                  (myPart?.role === "admin" && part.role === "member"));
              return (
                <li
                  key={part.user.id}
                  className="flex items-center gap-2.5 rounded-lg py-1.5"
                >
                  <ChatUserAvatar user={part.user} size="sm" />
                  <div className="min-w-0 flex-1">
                    <Link
                      href={`/users/${encodeURIComponent(part.user.username)}`}
                      onClick={() => onOpenChange(false)}
                      className="hover:text-primary block truncate text-sm font-medium"
                    >
                      {display}
                    </Link>
                    <p className="text-muted-foreground truncate text-[11px]">
                      {part.nickname?.trim() ? `${realName} · ` : ""}
                      @{part.user.username}
                      {part.role !== "member"
                        ? ` · ${part.role === "owner" ? t("messages.roleOwner") : t("messages.roleAdmin")}`
                        : ""}
                    </p>
                  </div>
                  {canKick ? (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <button
                          type="button"
                          onClick={() =>
                            onRemoveMember?.({
                              id: part.user.id,
                              name: display,
                            })
                          }
                          aria-label={t("messages.removeMember")}
                          className="text-muted-foreground hover:bg-danger-bg hover:text-danger focus-visible:ring-ring cursor-pointer rounded p-1.5 transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none"
                        >
                          <Trash2 className="size-3.5" aria-hidden />
                        </button>
                      </TooltipTrigger>
                      <TooltipContent>
                        {t("messages.removeMember")}
                      </TooltipContent>
                    </Tooltip>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </TooltipProvider>

        <DialogFooter className="mt-4">
          {canManage && onOpenAddMembers ? (
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                onOpenChange(false);
                onOpenAddMembers();
              }}
            >
              <UserPlus className="size-4" aria-hidden />
              {t("messages.addMembersTitle")}
            </Button>
          ) : null}
          <Button
            type="button"
            variant="secondary"
            onClick={() => onOpenChange(false)}
          >
            {t("messages.close")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
