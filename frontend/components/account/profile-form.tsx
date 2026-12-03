"use client";

import {
  Building2,
  Check,
  Globe,
  ImagePlus,
  Link2,
  Loader2,
  Move,
  PartyPopper,
  RotateCcw,
  Trash2,
  Upload,
  UserRound,
} from "lucide-react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState, type FormEvent, type ReactNode } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ImageCropDialog, type CropState } from "@/components/account/image-crop-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { CroppedAvatarImage, getUserAvatarColor, resolveAvatarUrl } from "@/components/ui/avatar";
import { api } from "@/lib/api-client";
import { useTranslation } from "@/lib/i18n/context";
import { cn } from "@/lib/utils";
import type { Me, User } from "@/types/api";

// Only needed once the picker opens; keeps the renderers out of the account page's bundle.
const WelcomeEffectDialog = dynamic(
  () => import("@/components/users/welcome-effect-dialog").then((m) => m.WelcomeEffectDialog),
  { ssr: false },
);

const MAX_AVATAR_BYTES = 10 * 1024 * 1024;
const MAX_COVER_BYTES = 10 * 1024 * 1024;
const AVATAR_TYPES = ["image/jpeg", "image/png", "image/gif", "image/webp"];
const SOCIAL_SLOTS = 2;

function initials(name: string, username: string): string {
  return (name.trim() || username)
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join("");
}

function normalizeSocialLinks(links: string[]) {
  return [...links.slice(0, SOCIAL_SLOTS), ...Array(SOCIAL_SLOTS).fill("")].slice(0, SOCIAL_SLOTS);
}

/**
 * A profile picture you can click: with a picture it opens "Upload new" /
 * "Reposition", without one it goes straight to the file picker.
 */
function ImageActions({
  label,
  uploadLabel,
  repositionLabel,
  canReposition,
  disabled,
  onUpload,
  onReposition,
  className,
  children,
}: {
  label: string;
  uploadLabel: string;
  repositionLabel: string;
  canReposition: boolean;
  disabled: boolean;
  onUpload: () => void;
  onReposition: () => void;
  className: string;
  children: ReactNode;
}) {
  const triggerClass = cn(
    className,
    "cursor-pointer transition-[filter] duration-150 hover:brightness-90 active:brightness-75 focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60",
  );
  if (!canReposition) {
    return (
      <button type="button" aria-label={uploadLabel} disabled={disabled} onClick={onUpload} className={triggerClass}>
        {children}
      </button>
    );
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" aria-label={label} disabled={disabled} className={triggerClass}>
          {children}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuItem onSelect={onUpload}>
          <Upload className="size-4" aria-hidden />
          {uploadLabel}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={onReposition}>
          <Move className="size-4" aria-hidden />
          {repositionLabel}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function ProfileForm({
  user,
  onCancel,
  onSaved,
  onWelcomeSaved,
  onDirtyChange,
  registerSave,
}: {
  user: Me;
  onCancel: () => void;
  onSaved: (user: User, avatarChanged: boolean, coverChanged?: boolean) => void;
  /** The welcome effect saves on its own (its own dialog), so the parent keeps the new value. */
  onWelcomeSaved?: (effect: User["welcome_effect"], message: string) => void;
  /** Told whenever the form gains or loses unsaved changes. */
  onDirtyChange?: (dirty: boolean) => void;
  /**
   * Hands the parent a function that validates and saves, resolving to whether
   * the changes were saved. Lets a "save and leave" prompt outside this form
   * save it. Called with `null` when the form goes away.
   */
  registerSave?: (save: (() => Promise<boolean>) | null) => void;
}) {
  const router = useRouter();
  const fileInputId = useId();
  const coverInputId = useId();
  const { t, apiErrorText } = useTranslation();
  const [welcomeOpen, setWelcomeOpen] = useState(false);
  const canEditWelcome =
    user.is_superuser ||
    user.global_permissions?.includes("system_admin") ||
    user.global_permissions?.includes("customize_profile_welcome");
  const welcomeEffect = user.welcome_effect ?? "";
  const welcomeMessage = user.welcome_message ?? "";
  const [fullName, setFullName] = useState(user.full_name);
  const [email, setEmail] = useState(user.email);
  const [bio, setBio] = useState(user.bio);
  const [pronouns, setPronouns] = useState(user.pronouns || "unspecified");
  const [profileUrl, setProfileUrl] = useState(user.profile_url);
  const [socialLinks, setSocialLinks] = useState(() => normalizeSocialLinks(user.social_links));
  const [company, setCompany] = useState(user.company);
  const [avatarUrl, setAvatarUrl] = useState(user.avatar_url ?? "");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [avatarRemoved, setAvatarRemoved] = useState(false);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreviewUrl, setCoverPreviewUrl] = useState<string | null>(null);
  const [coverRemoved, setCoverRemoved] = useState(false);
  // The uncropped picture behind a pending crop; null means "keep the one the server has".
  const [avatarOriginal, setAvatarOriginal] = useState<File | null>(null);
  const [avatarCrop, setAvatarCrop] = useState<CropState | null>(null);
  const [coverOriginal, setCoverOriginal] = useState<File | null>(null);
  const [coverCrop, setCoverCrop] = useState<CropState | null>(null);
  const [cropTarget, setCropTarget] = useState<{
    file: File;
    kind: "avatar" | "cover";
    /** True when `file` is a picture the server does not hold yet and must be saved as the original. */
    isNewOriginal: boolean;
    initialCrop: CropState | null;
  } | null>(null);
  const [imgError, setImgError] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [coverError, setCoverError] = useState<string | null>(null);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);

  const dirty =
    fullName !== user.full_name ||
    email !== user.email ||
    bio !== user.bio ||
    pronouns !== (user.pronouns || "unspecified") ||
    profileUrl !== user.profile_url ||
    company !== user.company ||
    JSON.stringify(socialLinks) !== JSON.stringify(normalizeSocialLinks(user.social_links)) ||
    selectedFile !== null ||
    avatarRemoved ||
    coverFile !== null ||
    coverRemoved;

  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);

  useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl); }, [previewUrl]);
  useEffect(() => () => { if (coverPreviewUrl) URL.revokeObjectURL(coverPreviewUrl); }, [coverPreviewUrl]);

  const displayAvatar = previewUrl || resolveAvatarUrl(!avatarRemoved ? avatarUrl : "");
  const displayCover = coverPreviewUrl || (!coverRemoved ? user.cover_url : null);
  const isGifAvatar = selectedFile
    ? selectedFile.type === "image/gif"
    : !avatarRemoved && user.avatar_content_type === "image/gif";
  const effectiveAvatarCrop = selectedFile ? avatarCrop : (!avatarRemoved ? user.avatar_crop : null);
  const canRepositionAvatar = Boolean(displayAvatar && !imgError);
  const isGifCover = coverFile
    ? coverFile.type === "image/gif"
    : !coverRemoved && user.cover_content_type === "image/gif";
  const effectiveCoverCrop = coverFile ? coverCrop : (!coverRemoved ? user.cover_crop : null);

  function chooseCover(file: File | undefined) {
    if (!file) return;
    if (!AVATAR_TYPES.includes(file.type)) {
      const msg = t("profile.invalidImageType");
      setCoverError(msg);
      toast.error(msg);
      return;
    }
    if (file.size > MAX_COVER_BYTES) {
      const msg = t("profile.coverTooLarge");
      setCoverError(msg);
      toast.error(msg);
      return;
    }
    setCoverError(null);
    setError(null);
    setCropTarget({ file, kind: "cover", isNewOriginal: true, initialCrop: null });
  }

  function removeCover() {
    setCoverFile(null);
    setCoverPreviewUrl(null);
    setCoverOriginal(null);
    setCoverCrop(null);
    setCoverError(null);
    setCoverRemoved(true);
  }

  function chooseFile(file: File | undefined) {
    if (!file) return;
    if (!AVATAR_TYPES.includes(file.type)) {
      const msg = t("profile.invalidImageType");
      setAvatarError(msg);
      toast.error(msg);
      return;
    }
    if (file.size > MAX_AVATAR_BYTES) {
      const msg = t("profile.avatarTooLarge");
      setAvatarError(msg);
      toast.error(msg);
      return;
    }
    setAvatarError(null);
    setError(null);
    setCropTarget({ file, kind: "avatar", isNewOriginal: true, initialCrop: null });
  }

  /** Reopen the current picture in the crop dialog, from its original when one is kept. */
  async function reposition(kind: "avatar" | "cover") {
    const isCover = kind === "cover";
    const pendingOriginal = isCover ? coverOriginal : avatarOriginal;
    const pendingCrop = isCover ? coverCrop : avatarCrop;
    const hasPending = isCover ? coverFile !== null : selectedFile !== null;
    const serverHasOriginal = isCover ? user.cover_has_original : user.avatar_has_original;
    const serverCrop = (isCover ? user.cover_crop : user.avatar_crop) ?? null;
    if (hasPending && pendingOriginal) {
      setCropTarget({ file: pendingOriginal, kind, isNewOriginal: true, initialCrop: pendingCrop });
      return;
    }
    if (isCover && coverFile?.type === "image/gif") {
      setCropTarget({ file: coverFile, kind, isNewOriginal: false, initialCrop: pendingCrop });
      return;
    }
    if (!isCover && selectedFile?.type === "image/gif") {
      setCropTarget({ file: selectedFile, kind, isNewOriginal: false, initialCrop: pendingCrop });
      return;
    }
    const keptOnServer = serverHasOriginal && !(isCover ? coverRemoved : avatarRemoved);
    const url = keptOnServer
      ? `/api/v1/users/me/${kind}/original`
      : isCover
        ? displayCover
        : displayAvatar;
    if (!url) return;
    try {
      const response = await fetch(url, { credentials: "same-origin", cache: "no-store" });
      if (!response.ok) throw new Error(String(response.status));
      const blob = await response.blob();
      const responseType = blob.type || response.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() || "";
      const fallbackType = isCover ? user.cover_content_type : user.avatar_content_type;
      const type = AVATAR_TYPES.includes(responseType)
        ? responseType
        : fallbackType && AVATAR_TYPES.includes(fallbackType)
          ? fallbackType
          : "image/png";
      const file = new File([blob], kind === "cover" ? "cover" : "avatar", { type });
      const isGif = type === "image/gif";
      setError(null);
      setCropTarget({
        file,
        kind,
        // Without a kept original, the picture being shown becomes the original (except GIFs, which stay uncropped).
        isNewOriginal: !keptOnServer && !isGif,
        initialCrop: keptOnServer || isGif ? (hasPending ? pendingCrop : serverCrop) : null,
      });
    } catch {
      setError(t("profile.repositionLoadError"));
    }
  }

  function applyCroppedImage(file: File, crop: CropState) {
    const isGifCrop = file.type === "image/gif";
    const original = cropTarget?.isNewOriginal && !isGifCrop ? cropTarget.file : null;
    if (cropTarget?.kind === "cover") {
      if (coverPreviewUrl) URL.revokeObjectURL(coverPreviewUrl);
      setCoverOriginal(original);
      setCoverCrop(crop);
      setCoverFile(file);
      setCoverPreviewUrl(URL.createObjectURL(file));
      setCoverRemoved(false);
    } else {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setAvatarOriginal(original);
      setAvatarCrop(crop);
      setSelectedFile(file);
      setPreviewUrl(URL.createObjectURL(file));
      setAvatarRemoved(false);
      setImgError(false);
    }
    setCropTarget(null);
  }

  function removeAvatar() {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
    setSelectedFile(null);
    setAvatarOriginal(null);
    setAvatarCrop(null);
    setAvatarError(null);
    setAvatarUrl("");
    setAvatarRemoved(true);
    setImgError(false);
  }

  function updateSocialLink(index: number, value: string) {
    setSocialLinks((links) => links.map((link, currentIndex) => currentIndex === index ? value : link));
  }

  function validateUrl(value: string, label: string): string | null {
    if (!value.trim()) return null;
    try {
      const url = new URL(value);
      return url.protocol === "http:" || url.protocol === "https:"
        ? null
        : t("profile.urlMustStartHttp", { label });
    } catch {
      return t("profile.invalidUrl", { label });
    }
  }

  function getValidationErrors(): Record<string, string> {
    const nextErrors: Record<string, string> = {};
    const name = fullName.trim();
    const normalizedEmail = email.trim();

    if (!name) nextErrors.fullName = t("profile.enterDisplayName");
    else if (name.length > 255) nextErrors.fullName = t("profile.displayNameTooLong");
    if (!normalizedEmail) nextErrors.email = t("profile.enterEmail");
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) nextErrors.email = t("profile.invalidEmail");
    if (bio.length > 500) nextErrors.bio = t("profile.bioTooLong");
    if (company.trim().length > 255) nextErrors.company = t("profile.companyTooLong");

    const websiteError = validateUrl(profileUrl, t("profile.websiteLabel"));
    if (websiteError) nextErrors.profileUrl = websiteError;
    socialLinks.forEach((link, index) => {
      const linkError = validateUrl(link, t("profile.socialLinkLabel", { index: index + 1 }));
      if (linkError) nextErrors[`social-${index}`] = linkError;
    });

    return nextErrors;
  }

  function validateField(field: string) {
    const nextErrors = getValidationErrors();
    setFieldErrors((current) => {
      const updated = { ...current };
      if (nextErrors[field]) updated[field] = nextErrors[field];
      else delete updated[field];
      return updated;
    });
  }

  function validateForm(): boolean {
    const nextErrors = getValidationErrors();
    setFieldErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void save();
  }

  /** Validate and save. Resolves to whether the changes were saved. */
  async function save(): Promise<boolean> {
    if (!validateForm()) return false;
    setPending(true);
    setError(null);
    setCoverError(null);
    setAvatarError(null);
    try {
      const profile = {
        full_name: fullName.trim(),
        email: email.trim(),
        bio: bio.trim(),
        pronouns: pronouns === "unspecified" ? "" : pronouns,
        profile_url: profileUrl.trim() || null,
        social_links: socialLinks.map((link) => link.trim()).filter(Boolean),
        company: company.trim(),
      };
      let updatedUser = await api.patch<User>("/api/v1/users/me", profile);
      if (selectedFile) {
        const body = new FormData();
        body.append("file", selectedFile);
        if (avatarOriginal) body.append("original", avatarOriginal);
        if (avatarCrop) body.append("crop", JSON.stringify(avatarCrop));
        updatedUser = await api.post<User>("/api/v1/users/me/avatar", undefined, { rawBody: body });
      } else if (avatarRemoved) {
        updatedUser = await api.delete<User>("/api/v1/users/me/avatar");
      }
      if (coverFile) {
        const body = new FormData();
        body.append("file", coverFile);
        if (coverOriginal) body.append("original", coverOriginal);
        if (coverCrop) body.append("crop", JSON.stringify(coverCrop));
        updatedUser = await api.post<User>("/api/v1/users/me/cover", undefined, { rawBody: body });
      } else if (coverRemoved && user.cover_url) {
        updatedUser = await api.delete<User>("/api/v1/users/me/cover");
      }
      toast.success(t("profile.profileUpdated"));
      onSaved(updatedUser, Boolean(selectedFile || avatarRemoved), Boolean(coverFile || coverRemoved));
      router.refresh();
      return true;
    } catch (err) {
      const msg = apiErrorText(err, "profile.couldNotUpdateProfile");
      setError(msg);
      toast.error(msg);
      return false;
    } finally {
      setPending(false);
    }
  }

  useEffect(() => {
    registerSave?.(save);
    return () => registerSave?.(null);
  });

  function resetForm() {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    if (coverPreviewUrl) URL.revokeObjectURL(coverPreviewUrl);
    setFullName(user.full_name);
    setEmail(user.email);
    setBio(user.bio);
    setPronouns(user.pronouns || "unspecified");
    setProfileUrl(user.profile_url);
    setSocialLinks(normalizeSocialLinks(user.social_links));
    setCompany(user.company);
    setAvatarUrl(user.avatar_url ?? "");
    setSelectedFile(null);
    setPreviewUrl(null);
    setAvatarRemoved(false);
    setCoverFile(null);
    setCoverPreviewUrl(null);
    setCoverRemoved(false);
    setAvatarOriginal(null);
    setAvatarCrop(null);
    setCoverOriginal(null);
    setCoverCrop(null);
    setImgError(false);
    setError(null);
    setCoverError(null);
    setAvatarError(null);
    setFieldErrors({});
  }

  const statusBadge = (customized: boolean) =>
    customized ? (
      <Badge variant="info" className="gap-1 text-[11px] font-medium shadow-2xs">
        <Check className="size-3" aria-hidden />
        {t("profile.statusCustom")}
      </Badge>
    ) : (
      <Badge variant="neutral" className="gap-1 text-[11px] font-medium shadow-2xs">
        <span className="bg-muted-foreground/60 size-1.5 rounded-full" aria-hidden />
        {t("profile.statusNotSet")}
      </Badge>
    );

  return (
    <>
    <form onSubmit={submit} className="w-full max-w-4xl" noValidate>
      {/* Sticky Header with Action & Save Buttons - Flush with TopBar (and any banner) */}
      <div className="border-border bg-background/95 sticky top-[calc(var(--wh-topbar-height)+var(--wh-banner-height,0px))] z-[25] -mx-1 flex flex-wrap items-center justify-between gap-3 border-b px-1 py-3.5 backdrop-blur-md transition-colors duration-150">
        <div className="flex items-center gap-2.5">
          <UserRound className="text-primary size-5 shrink-0" aria-hidden />
          <div>
            <h2 className="text-foreground text-sm font-semibold sm:text-base">
              {t("profile.profileTitle")}
            </h2>
            <p className="text-muted-foreground mt-0.5 hidden text-xs sm:block">
              {t("account.pageDescription")}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="h-8 text-xs"
            onClick={onCancel}
            disabled={pending}
          >
            {t("profile.cancel")}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-8 gap-1.5 text-xs"
            onClick={resetForm}
            disabled={pending || !dirty}
          >
            <RotateCcw className="size-3.5" aria-hidden />
            {t("profile.resetChanges")}
          </Button>
          <Button
            type="submit"
            variant="primary"
            size="sm"
            disabled={pending || !email.trim()}
            className="h-8 gap-1.5 text-xs font-semibold shadow-xs"
          >
            {pending ? (
              <Loader2 className="size-3.5 animate-spin" aria-hidden />
            ) : (
              <Check className="size-3.5" aria-hidden />
            )}
            {t("profile.saveChanges")}
          </Button>
        </div>
      </div>

      <div className="space-y-6 pt-6">
        {error ? (
          <p role="alert" className="border-danger/30 bg-danger/10 text-danger rounded-lg border px-3.5 py-2.5 text-sm">
            {error}
          </p>
        ) : null}

        {/* Profile Cover Section */}
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <Label className="text-foreground text-sm font-semibold">
              {t("profile.coverPicture")}
            </Label>
            {statusBadge(Boolean(displayCover))}
          </div>
          <p className="text-muted-foreground text-xs">{t("profile.coverTypes")}</p>

          <ImageActions
            label={t("profile.imageOptions")}
            uploadLabel={t("profile.uploadNew")}
            repositionLabel={t("profile.reposition")}
            canReposition={Boolean(displayCover)}
            disabled={pending}
            onUpload={() => document.getElementById(coverInputId)?.click()}
            onReposition={() => void reposition("cover")}
            className="bg-primary-subtle border-border relative block aspect-[15/4] w-full overflow-hidden rounded-lg border"
          >
            {displayCover ? (
              <CroppedAvatarImage
                src={displayCover}
                crop={effectiveCoverCrop}
                contentType={isGifCover ? "image/gif" : null}
                viewportRatio={15 / 4}
                className="absolute inset-0"
              />
            ) : (
              <span className="text-muted-foreground/70 absolute inset-0 flex items-center justify-center">
                <ImagePlus className="size-6" aria-hidden />
              </span>
            )}
          </ImageActions>

          <div className="border-border bg-surface-sunken/60 flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3.5">
            <div className="flex items-center gap-3">
              <div className="border-border bg-surface text-muted-foreground flex size-9 shrink-0 items-center justify-center rounded border border-dashed">
                <ImagePlus className="size-4" aria-hidden />
              </div>
              <div>
                <p className="text-foreground text-xs font-medium">
                  {displayCover ? t("profile.coverUploaded") : t("profile.coverPicture")}
                </p>
                <p className="text-muted-foreground text-[11px]">{t("profile.coverTypes")}</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={pending}
                onClick={() => document.getElementById(coverInputId)?.click()}
                className="gap-1.5"
                aria-label={t("profile.changeCover")}
              >
                <Upload className="size-3.5" aria-hidden />
                {t("profile.change")}
              </Button>
              {displayCover ? (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={pending}
                  onClick={() => void reposition("cover")}
                  className="gap-1.5"
                >
                  <Move className="size-3.5" aria-hidden />
                  {t("profile.reposition")}
                </Button>
              ) : null}
              {displayCover ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={pending}
                  onClick={removeCover}
                  className="text-danger hover:text-danger hover:bg-danger/10 gap-1.5"
                  aria-label={t("profile.removeCover")}
                >
                  <Trash2 className="size-3.5" aria-hidden />
                  {t("profile.remove")}
                </Button>
              ) : null}
              <input
                id={coverInputId}
                type="file"
                accept={AVATAR_TYPES.join(",")}
                className="sr-only"
                aria-label={t("profile.coverPicture")}
                disabled={pending}
                onChange={(event) => {
                  chooseCover(event.target.files?.[0]);
                  event.currentTarget.value = "";
                }}
              />
            </div>
          </div>
          {coverError ? (
            <p role="alert" className="border-danger/30 bg-danger/10 text-danger rounded-lg border px-3.5 py-2.5 text-sm">
              {coverError}
            </p>
          ) : null}
        </div>

        {/* Profile Picture Section */}
        <div className="border-border space-y-3 border-t pt-6">
          <div className="flex items-center justify-between gap-3">
            <Label className="text-foreground text-sm font-semibold">
              {t("profile.profilePicture")}
            </Label>
            {statusBadge(Boolean(displayAvatar && !imgError))}
          </div>
          <p className="text-muted-foreground text-xs">{t("profile.profilePictureHint")}</p>

          <div className="border-border bg-surface-sunken/60 flex flex-wrap items-center justify-between gap-4 rounded-lg border p-3.5">
            <div className="flex items-center gap-3.5">
              <ImageActions
                label={t("profile.imageOptions")}
                uploadLabel={t("profile.uploadNew")}
                repositionLabel={t("profile.reposition")}
                canReposition={canRepositionAvatar}
                disabled={pending}
                onUpload={() => document.getElementById(fileInputId)?.click()}
                onReposition={() => void reposition("avatar")}
                className={cn(
                  "ring-border relative flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-full text-xl font-bold shadow-xs ring-1 select-none sm:size-16 sm:text-2xl",
                  displayAvatar && !imgError
                    ? ""
                    : getUserAvatarColor(user.username || fullName || ""),
                )}
              >
                {displayAvatar && !imgError ? (
                  <CroppedAvatarImage
                    src={displayAvatar}
                    crop={effectiveAvatarCrop}
                    contentType={isGifAvatar ? "image/gif" : null}
                    onError={() => setImgError(true)}
                  />
                ) : (
                  initials(fullName, user.username) || <UserRound className="size-7" />
                )}
              </ImageActions>
              <div>
                <p className="text-foreground text-xs font-medium">{t("profile.profilePicture")}</p>
                <p className="text-muted-foreground mt-0.5 text-[11px]">{t("profile.avatarTypes")}</p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={pending}
                onClick={() => document.getElementById(fileInputId)?.click()}
                className="gap-1.5"
              >
                <Upload className="size-3.5" aria-hidden />
                {t("profile.change")}
              </Button>
              {canRepositionAvatar ? (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={pending}
                  onClick={() => void reposition("avatar")}
                  className="gap-1.5"
                >
                  <Move className="size-3.5" aria-hidden />
                  {t("profile.reposition")}
                </Button>
              ) : null}
              {displayAvatar ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={pending}
                  onClick={removeAvatar}
                  className="text-danger hover:text-danger hover:bg-danger/10 gap-1.5"
                >
                  <Trash2 className="size-3.5" aria-hidden />
                  {t("profile.remove")}
                </Button>
              ) : null}
              <input
                id={fileInputId}
                type="file"
                accept={AVATAR_TYPES.join(",")}
                className="sr-only"
                onChange={(event) => {
                  chooseFile(event.target.files?.[0]);
                  event.currentTarget.value = "";
                }}
                disabled={pending}
              />
            </div>
          </div>
          {avatarError ? (
            <p role="alert" className="border-danger/30 bg-danger/10 text-danger rounded-lg border px-3.5 py-2.5 text-sm">
              {avatarError}
            </p>
          ) : null}
        </div>

        {/* Basic Information Section */}
        <div className="border-border space-y-4 border-t pt-6">
          <div>
            <h3 className="text-foreground flex items-center gap-2 text-sm font-semibold">
              <UserRound className="text-primary size-4 shrink-0" aria-hidden />
              {t("profile.sectionBasicInfo")}
            </h3>
            <p className="text-muted-foreground mt-0.5 text-xs">
              {t("profile.sectionBasicInfoDesc")}
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="profile-name">{t("profile.displayName")}</Label>
              <Input
                id="profile-name"
                value={fullName}
                onChange={(event) => setFullName(event.target.value)}
                onBlur={() => validateField("fullName")}
                disabled={pending}
                aria-invalid={Boolean(fieldErrors.fullName)}
                maxLength={255}
              />
              <p className="text-muted-foreground text-xs">{t("profile.displayNameHint")}</p>
              {fieldErrors.fullName ? <p className="text-danger text-xs">{fieldErrors.fullName}</p> : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="profile-email">{t("profile.email")}</Label>
              <Input
                id="profile-email"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                onBlur={() => validateField("email")}
                disabled={pending}
                aria-invalid={Boolean(fieldErrors.email)}
                required
              />
              {fieldErrors.email ? <p className="text-danger text-xs">{fieldErrors.email}</p> : null}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="profile-bio">{t("profile.bio")}</Label>
              <span className="text-muted-foreground font-mono text-xs">{bio.length}/500</span>
            </div>
            <Textarea
              id="profile-bio"
              value={bio}
              onChange={(event) => setBio(event.target.value)}
              onBlur={() => validateField("bio")}
              disabled={pending}
              aria-invalid={Boolean(fieldErrors.bio)}
              maxLength={500}
              placeholder={t("profile.bioPlaceholder")}
              rows={3}
            />
            {fieldErrors.bio ? <p className="text-danger text-xs">{fieldErrors.bio}</p> : null}
          </div>
        </div>

        {/* Organization & Details Section */}
        <div className="border-border space-y-4 border-t pt-6">
          <div>
            <h3 className="text-foreground flex items-center gap-2 text-sm font-semibold">
              <Building2 className="text-primary size-4 shrink-0" aria-hidden />
              {t("profile.sectionWorkDetails")}
            </h3>
            <p className="text-muted-foreground mt-0.5 text-xs">
              {t("profile.sectionWorkDetailsDesc")}
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>{t("profile.pronouns")}</Label>
              <Select value={pronouns} onValueChange={setPronouns} disabled={pending}>
                <SelectTrigger aria-label={t("profile.pronounsAria")}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent align="start">
                  <SelectItem value="unspecified">{t("profile.pronounsUnspecified")}</SelectItem>
                  <SelectItem value="she/her">She/her</SelectItem>
                  <SelectItem value="he/him">He/him</SelectItem>
                  <SelectItem value="they/them">They/them</SelectItem>
                  <SelectItem value="he/they">He/they</SelectItem>
                  <SelectItem value="she/they">She/they</SelectItem>
                  <SelectItem value="any pronouns">Any pronouns</SelectItem>
                  <SelectItem value="all pronouns">All pronouns</SelectItem>
                  <SelectItem value="no pronouns">No pronouns</SelectItem>
                  <SelectItem value="ask me">Ask me</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="profile-company">{t("profile.company")}</Label>
              <Input
                id="profile-company"
                value={company}
                onChange={(event) => setCompany(event.target.value)}
                onBlur={() => validateField("company")}
                disabled={pending}
                aria-invalid={Boolean(fieldErrors.company)}
                maxLength={255}
                placeholder={t("profile.companyPlaceholder")}
              />
              {fieldErrors.company ? <p className="text-danger text-xs">{fieldErrors.company}</p> : null}
            </div>
          </div>
        </div>

        {/* Website & Social Links Section */}
        <div className="border-border space-y-4 border-t pt-6">
          <div>
            <h3 className="text-foreground flex items-center gap-2 text-sm font-semibold">
              <Globe className="text-primary size-4 shrink-0" aria-hidden />
              {t("profile.sectionLinks")}
            </h3>
            <p className="text-muted-foreground mt-0.5 text-xs">{t("profile.socialLinksHint")}</p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="profile-url">{t("profile.website")}</Label>
            <Input
              id="profile-url"
              type="url"
              value={profileUrl}
              onChange={(event) => setProfileUrl(event.target.value)}
              onBlur={() => validateField("profileUrl")}
              disabled={pending}
              aria-invalid={Boolean(fieldErrors.profileUrl)}
              placeholder="https://example.com"
            />
            {fieldErrors.profileUrl ? <p className="text-danger text-xs">{fieldErrors.profileUrl}</p> : null}
          </div>

          <div className="space-y-2">
            <Label>{t("profile.socialLinks")}</Label>
            <div className="grid gap-3 sm:grid-cols-2">
              {socialLinks.map((link, index) => (
                <div key={index} className="space-y-1">
                  <div className="flex items-center gap-2">
                    <div className="bg-surface-sunken border-border text-muted-foreground flex size-9 shrink-0 items-center justify-center rounded-md border">
                      <Link2 className="size-4" aria-hidden />
                    </div>
                    <Input
                      aria-label={t("profile.socialLinkLabel", { index: index + 1 })}
                      type="url"
                      value={link}
                      onChange={(event) => updateSocialLink(index, event.target.value)}
                      onBlur={() => validateField(`social-${index}`)}
                      disabled={pending}
                      aria-invalid={Boolean(fieldErrors[`social-${index}`])}
                      placeholder={t("profile.socialLinkPlaceholder", { index: index + 1 })}
                      className="min-w-0 flex-1"
                    />
                  </div>
                  {fieldErrors[`social-${index}`] ? (
                    <p className="text-danger pl-11 text-xs">{fieldErrors[`social-${index}`]}</p>
                  ) : null}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Guest welcome effect: saved on its own from its dialog */}
        {canEditWelcome ? (
          <div className="border-border space-y-3 border-t pt-6">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-foreground flex items-center gap-2 text-sm font-semibold">
                  <PartyPopper className="text-primary size-4 shrink-0" aria-hidden />
                  {t("welcomeEffect.configure")}
                </h3>
                <p className="text-muted-foreground mt-0.5 text-xs">{t("welcomeEffect.description")}</p>
              </div>
              {statusBadge(Boolean(welcomeEffect))}
            </div>

            <div className="border-border bg-surface-sunken/60 flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3.5">
              <div className="flex min-w-0 items-center gap-3">
                <span className="bg-surface border-border text-primary flex size-9 shrink-0 items-center justify-center rounded border">
                  <PartyPopper className="size-4" aria-hidden />
                </span>
                <div className="min-w-0">
                  <p className="text-foreground text-xs font-medium">{t("welcomeEffect.configure")}</p>
                  <p className="text-muted-foreground truncate text-[11px]">
                    {t(`welcomeEffect.presets.${welcomeEffect || "none"}.label`)}
                    {welcomeMessage ? ` · ${welcomeMessage}` : ""}
                  </p>
                </div>
              </div>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={pending}
                aria-label={t("welcomeEffect.configure")}
                onClick={() => setWelcomeOpen(true)}
              >
                {t("welcomeEffect.change")}
              </Button>
            </div>
          </div>
        ) : null}
      </div>
    </form>
    {welcomeOpen ? (
      <WelcomeEffectDialog
        open={welcomeOpen}
        onOpenChange={setWelcomeOpen}
        targetName={user.full_name || user.username}
        targetUsername={user.username}
        targetAvatarUrl={user.avatar_url}
        targetCoverUrl={user.cover_url}
        isOwner
        initialEffect={welcomeEffect}
        initialMessage={welcomeMessage}
        onSaved={(effect, message) => onWelcomeSaved?.(effect, message)}
      />
    ) : null}
    {cropTarget ? (
      <ImageCropDialog
        key={cropTarget.file.name + cropTarget.file.lastModified + cropTarget.kind}
        file={cropTarget.file}
        kind={cropTarget.kind}
        initialCrop={cropTarget.initialCrop}
        onApply={applyCroppedImage}
        onClose={() => setCropTarget(null)}
      />
    ) : null}
    </>
  );
}
