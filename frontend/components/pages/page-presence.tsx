"use client";

import { Crosshair, Eye, Pencil, Users } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { UserProfileTrigger } from "@/components/users/user-profile-trigger";
import { useTranslation } from "@/lib/i18n/context";
import { cn } from "@/lib/utils";
import type { PresenceUser } from "@/types/api";

interface PagePresenceProps {
  users: PresenceUser[];
  className?: string;
  maxVisible?: number;
  showLabel?: boolean;
  onJumpToUser?: (userId: string, displayName: string) => void;
  userSlots?: Record<string, number>;
}

function PresenceStatusBadge({
  isEditing,
  editingLabel,
  viewingLabel,
}: {
  isEditing: boolean;
  editingLabel: string;
  viewingLabel: string;
}) {
  return (
    <span
      className={cn(
        "shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium leading-none",
        isEditing
          ? "bg-warning-bg text-warning border border-warning/25"
          : "bg-muted text-muted-foreground",
      )}
    >
      {isEditing ? editingLabel : viewingLabel}
    </span>
  );
}

function PresenceOverflowPopover({
  users,
  headerLabel,
  triggerAriaLabel,
  editingLabel,
  viewingLabel,
  onJumpToUser,
  getJumpLabel,
}: {
  users: PresenceUser[];
  headerLabel: string;
  triggerAriaLabel: string;
  editingLabel: string;
  viewingLabel: string;
  onJumpToUser?: (userId: string, displayName: string) => void;
  getJumpLabel: (displayName: string) => string;
}) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="ring-2 ring-background bg-surface-sunken hover:bg-surface-hover text-muted-foreground hover:text-foreground flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-full text-xs font-semibold transition-transform duration-150 hover:z-30 hover:scale-110 focus-visible:z-30 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          title={triggerAriaLabel}
          aria-label={triggerAriaLabel}
        >
          +{users.length}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-64 p-2 text-sm shadow-lg">
        <div className="text-muted-foreground border-b border-border/50 mb-1 flex items-center justify-between px-2 pb-2 text-xs font-semibold">
          <div className="flex items-center gap-1.5">
            <Users className="size-3.5" aria-hidden />
            <span>{headerLabel}</span>
          </div>
          <span className="text-muted-foreground text-[11px] font-normal">
            {users.length}
          </span>
        </div>
        <div className="max-h-60 space-y-1 overflow-y-auto">
          {users.map((u) => {
            const isEditing = u.state === "editing";
            const displayName = u.full_name || u.username;
            const jumpLabel = getJumpLabel(displayName);
            const badge = (
              <PresenceStatusBadge
                isEditing={isEditing}
                editingLabel={editingLabel}
                viewingLabel={viewingLabel}
              />
            );
            return (
              <div key={u.user_id} className="flex items-center gap-1">
                <UserProfileTrigger
                  username={u.username}
                  fullName={u.full_name}
                  variant="name"
                  openOnHover
                  popoverAlign="end"
                  statusBadge={badge}
                  className="min-w-0 flex-1 text-left no-underline hover:no-underline"
                >
                  <div className="hover:bg-accent flex w-full items-center justify-between rounded-md p-1.5 transition-colors">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <Avatar
                        name={u.full_name}
                        username={u.username}
                        src={u.avatar_url}
                        className="size-7 text-[10px] select-none"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-medium text-foreground">
                          {displayName}
                        </p>
                        <p className="text-muted-foreground truncate text-[11px]">
                          @{u.username}
                        </p>
                      </div>
                    </div>
                    {badge}
                  </div>
                </UserProfileTrigger>
                {isEditing && onJumpToUser ? (
                  <button
                    type="button"
                    onClick={() => onJumpToUser(u.user_id, displayName)}
                    aria-label={jumpLabel}
                    title={jumpLabel}
                    className="text-muted-foreground hover:bg-surface-hover hover:text-foreground active:bg-surface-selected focus-visible:ring-ring flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-md transition-colors focus-visible:ring-2 focus-visible:outline-none"
                  >
                    <Crosshair className="size-3.5" aria-hidden />
                  </button>
                ) : null}
              </div>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}

/**
 * Displays active collaborators grouped into clearly separated Editing and
 * Viewing pills so viewers never inflate the editor count.
 */
export function PagePresence({
  users,
  className,
  maxVisible = 4,
  showLabel = true,
  onJumpToUser,
  userSlots,
}: PagePresenceProps) {
  const { t } = useTranslation();

  if (!users || users.length === 0) {
    return null;
  }

  const editingUsers = users.filter((u) => u.state === "editing");
  const viewingUsers = users.filter((u) => u.state === "viewing");

  const renderAvatarItem = (user: PresenceUser) => {
    const isEditing = user.state === "editing";
    const displayName = user.full_name || user.username;
    const slot = userSlots?.[user.user_id];
    const statusBadge = (
      <PresenceStatusBadge
        isEditing={isEditing}
        editingLabel={t("workspace.presenceEditing")}
        viewingLabel={t("workspace.presenceViewing")}
      />
    );

    const avatarContent = (
      <div
        className="relative"
        data-collab-slot={isEditing && slot ? String(slot) : undefined}
      >
        <Avatar
          name={user.full_name}
          username={user.username}
          src={user.avatar_url}
          className={cn(
            "size-7 text-[10px] shadow-xs select-none",
            isEditing &&
              (slot
                ? "ring-2 ring-[var(--wh-collab-color)]"
                : "ring-1 ring-warning"),
          )}
        />
        {isEditing ? (
          <span
            className={cn(
              "absolute -bottom-0.5 -right-0.5 z-10 flex size-3.5 items-center justify-center rounded-full ring-1 ring-background shadow-xs",
              slot
                ? "bg-[var(--wh-collab-color)] text-white dark:text-slate-950"
                : "bg-warning text-white",
            )}
            title={t("workspace.presenceEditing")}
          >
            <Pencil className="size-2" aria-hidden />
          </span>
        ) : null}
      </div>
    );

    if (isEditing && onJumpToUser) {
      const jumpLabel = t("workspace.jumpToCursor", { name: displayName });
      return (
        <TooltipProvider key={user.user_id} delayDuration={200}>
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                data-collab-slot={slot ? String(slot) : undefined}
                onClick={() => onJumpToUser(user.user_id, displayName)}
                aria-label={jumpLabel}
                className="relative cursor-pointer overflow-visible rounded-full ring-2 ring-background transition-transform duration-150 hover:z-30 hover:scale-110 active:scale-95 focus-visible:z-30 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                {avatarContent}
              </button>
            </TooltipTrigger>
            <TooltipContent>{jumpLabel}</TooltipContent>
          </Tooltip>
        </TooltipProvider>
      );
    }

    return (
      <UserProfileTrigger
        key={user.user_id}
        username={user.username}
        fullName={user.full_name}
        variant="avatar"
        openOnHover
        popoverAlign="end"
        statusBadge={statusBadge}
        className="relative overflow-visible rounded-full ring-2 ring-background transition-transform duration-150 hover:z-30 hover:scale-110 focus-visible:z-30 focus-visible:ring-2 focus-visible:ring-ring"
      >
        {avatarContent}
      </UserProfileTrigger>
    );
  };

  return (
    <div
      className={cn("flex flex-wrap items-center gap-1.5", className)}
      role="group"
      title={t("workspace.activeUsers")}
      aria-label={t("workspace.activeUsers")}
    >
      {editingUsers.length > 0 ? (
        <div
          data-presence-group="editing"
          className="border-warning/35 bg-warning-bg/70 hover:border-warning/50 hover:bg-warning-bg flex items-center gap-2 rounded-full border py-0.5 pr-1 pl-2.5 text-xs shadow-xs transition-colors duration-150"
        >
          {showLabel ? (
            <div className="flex items-center gap-1.5 select-none pr-0.5">
              <Pencil className="text-warning size-3 shrink-0" aria-hidden />
              <span className="text-[11px] font-medium whitespace-nowrap text-foreground">
                {t("workspace.presenceEditing")}
              </span>
              <span className="text-warning text-[10px] font-semibold">
                ({editingUsers.length})
              </span>
            </div>
          ) : null}
          <div className="flex items-center -space-x-1.5 overflow-visible py-0.5">
            {editingUsers.slice(0, maxVisible).map(renderAvatarItem)}
            {editingUsers.length > maxVisible ? (
              <PresenceOverflowPopover
                users={editingUsers.slice(maxVisible)}
                headerLabel={t("workspace.presenceEditing")}
                triggerAriaLabel={`${t("workspace.presenceEditing")} (${editingUsers.length})`}
                editingLabel={t("workspace.presenceEditing")}
                viewingLabel={t("workspace.presenceViewing")}
                onJumpToUser={onJumpToUser}
                getJumpLabel={(name) => t("workspace.jumpToCursor", { name })}
              />
            ) : null}
          </div>
        </div>
      ) : null}

      {viewingUsers.length > 0 ? (
        <div
          data-presence-group="viewing"
          className="border-border/70 bg-surface-sunken/70 hover:border-border-strong hover:bg-surface-hover flex items-center gap-2 rounded-full border py-0.5 pr-1 pl-2.5 text-xs shadow-xs transition-colors duration-150"
        >
          {showLabel ? (
            <div className="flex items-center gap-1.5 select-none pr-0.5">
              <Eye className="text-muted-foreground size-3.5 shrink-0" aria-hidden />
              <span className="text-[11px] font-medium whitespace-nowrap text-foreground">
                {t("workspace.presenceViewingLabel")}
              </span>
              <span className="text-muted-foreground/80 text-[10px] font-semibold">
                ({viewingUsers.length})
              </span>
            </div>
          ) : null}
          <div className="flex items-center -space-x-1.5 overflow-visible py-0.5">
            {viewingUsers.slice(0, maxVisible).map(renderAvatarItem)}
            {viewingUsers.length > maxVisible ? (
              <PresenceOverflowPopover
                users={viewingUsers.slice(maxVisible)}
                headerLabel={t("workspace.presenceViewingLabel")}
                triggerAriaLabel={`${t("workspace.presenceViewingLabel")} (${viewingUsers.length})`}
                editingLabel={t("workspace.presenceEditing")}
                viewingLabel={t("workspace.presenceViewing")}
                getJumpLabel={(name) => t("workspace.jumpToCursor", { name })}
              />
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
