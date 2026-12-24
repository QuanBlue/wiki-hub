"use client";

import {
  AlertCircle,
  AlertTriangle,
  ArrowUpRight,
  Bell,
  BookOpen,
  Bookmark,
  Calendar,
  Check,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  Clock,
  Code2,
  Compass,
  Copy,
  Cpu,
  Database,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Feather,
  FilePlus,
  FileText,
  Folder,
  FolderOpen,
  Globe,
  HardDrive,
  GraduationCap,
  HelpCircle,
  Home,
  ImagePlus,
  Info,
  Layers,
  LayoutGrid,
  Loader2,
  Lock,
  Megaphone,
  MessageCircle,
  Moon,
  MoreHorizontal,
  Network,
  PartyPopper,
  Palette,
  PanelLeft,
  Pencil,
  Pin,
  Plus,
  RotateCcw,
  Search,
  Share2,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Star,
  Sun,
  Terminal,
  Trash2,
  Type,
  User,
  Users,
  LogIn,
  Volume2,
  X,
  type LucideIcon,
} from "lucide-react";
import { useRouter } from "next/navigation";
import {
  useState,
  useRef,
  useEffect,
  useMemo,
  type FormEvent,
  type ChangeEvent,
  type CSSProperties,
} from "react";
import { toast } from "sonner";

import { emptyLoginPanel } from "@/lib/login-panel";
import { LogoMark, Wordmark } from "@/components/brand/logo";
import { useThemeSettings } from "@/components/theme-color-provider";
import { useTranslation } from "@/lib/i18n/context";
import { Badge } from "@/components/ui/badge";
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
import { FontPicker } from "@/components/admin/font-picker";
import { FontSpecimenModal } from "@/components/admin/font-specimen-modal";
import { SystemAnnouncementBanner } from "@/components/layout/system-announcement-banner";
import { LoginPanelSettings } from "@/components/admin/login-panel-settings";
import { NasAdminSettings } from "@/components/admin/nas-admin-settings";
import { SeasonalThemeSettingsPanel } from "@/components/admin/seasonal-theme-settings";
import { RichTextEditor } from "@/components/pages/rich-text-editor";
import { api, ApiError } from "@/lib/api-client";
import {
  FONT_PRESETS,
  type FontPreset,
  getFontFamilyCss,
  getFontPreset,
} from "@/lib/font-presets";
import {
  LOGO_ICON_PRESETS,
  THEME_COLOR_PRESETS,
  getPresetOrCustomPalette,
} from "@/lib/theme-presets";
import { LogoTooLargeError, prepareLogoDataUrl } from "@/lib/logo-image";
import { cn } from "@/lib/utils";
import type {
  AnnouncementLevel,
  AppRole,
  InstanceInfo,
  LoginPanel,
  RequireTwoFactorMode,
  SeasonalThemeSettings,
  SidebarPermissions,
  SiteSettings,
  SystemAnnouncement,
} from "@/types/api";

/**
 * A 422 only says "the request payload is invalid"; name the fields the
 * server rejected so the admin knows what to change.
 */
function describeSaveError(err: unknown): string {
  if (!(err instanceof ApiError)) return "Could not save the settings.";
  const fields = Array.isArray(err.details.fields) ? err.details.fields : [];
  const reasons = fields
    .map((entry) => {
      if (!entry || typeof entry !== "object") return null;
      const { field, message } = entry as { field?: unknown; message?: unknown };
      if (typeof message !== "string" || !message) return null;
      return typeof field === "string" && field ? `${field}: ${message}` : message;
    })
    .filter((reason): reason is string => reason !== null);
  return reasons.length ? `${err.message} ${reasons.join("; ")}` : err.message;
}

const LOGO_ICON_MAP: Record<string, LucideIcon> = {
  default: Layers,
  book: BookOpen,
  layers: Layers,
  compass: Compass,
  sparkles: Sparkles,
  feather: Feather,
  hub: Network,
  graduation: GraduationCap,
  cpu: Cpu,
  shield: ShieldCheck,
};

interface NavigationItemConfig {
  key: keyof SidebarPermissions;
  labelEn: string;
  labelVi: string;
  descEn: string;
  descVi: string;
  icon: LucideIcon;
  fixed?: boolean;
  alwaysOn?: boolean;
}

interface NavigationGroupConfig {
  sectionEn: string;
  sectionVi: string;
  icon: LucideIcon;
  items: NavigationItemConfig[];
}

const NAVIGATION_GROUPS: NavigationGroupConfig[] = [
  {
    sectionEn: "Overview Navigation",
    sectionVi: "Điều hướng tổng quan",
    icon: Compass,
    items: [
      {
        key: "home",
        labelEn: "Home",
        labelVi: "Trang chủ",
        descEn: "Main dashboard, personalized shortcuts, and recent activity stream. Always visible to every user.",
        descVi: "Trang tổng quan chính, lối tắt cá nhân và dòng hoạt động gần đây. Luôn hiển thị với mọi người dùng.",
        icon: Home,
        alwaysOn: true,
      },
      {
        key: "spaces",
        labelEn: "Spaces",
        labelVi: "Không gian làm việc",
        descEn: "Browse all accessible team spaces and knowledge space directory",
        descVi: "Duyệt danh mục toàn bộ không gian tri thức nhóm và không gian cá nhân",
        icon: LayoutGrid,
      },
    ],
  },
  {
    sectionEn: "Personal Shortcuts & Collections",
    sectionVi: "Mục cá nhân & Truy cập nhanh",
    icon: Bookmark,
    items: [
      {
        key: "favorites",
        labelEn: "Favorite Spaces",
        labelVi: "Không gian yêu thích",
        descEn: "Quick-access section for starred spaces on the user's sidebar rail",
        descVi: "Phân vùng hiển thị các không gian đã gắn sao trên thanh bên để mở nhanh",
        icon: Star,
      },
      {
        key: "pinned",
        labelEn: "Pinned Pages",
        labelVi: "Trang đã ghim",
        descEn: "Quick-access section for user's pinned documents in the sidebar rail",
        descVi: "Phân vùng hiển thị các trang tài liệu quan trọng đã ghim trên thanh bên",
        icon: Pin,
      },
    ],
  },
  {
    sectionEn: "Administration & Tools",
    sectionVi: "Khu vực quản trị hệ thống",
    icon: Lock,
    items: [
      {
        key: "settings",
        labelEn: "Administration & Settings",
        labelVi: "Quản trị & Cài đặt hệ thống",
        descEn: "System settings, user & group management, and space oversight (Admin only)",
        descVi: "Cài đặt hệ thống, quản lý người dùng, phân quyền nhóm và quản trị không gian (Chỉ Admin)",
        icon: SlidersHorizontal,
        fixed: true,
      },
      {
        key: "backups",
        labelEn: "Backups & Restore",
        labelVi: "Sao lưu & Khôi phục dữ liệu",
        descEn: "Instance backup export, archive restore, and Confluence imports (Admin only)",
        descVi: "Xuất bản sao lưu dữ liệu, khôi phục bản lưu trữ và nhập dữ liệu từ Confluence (Chỉ Admin)",
        icon: Database,
        fixed: true,
      },
    ],
  },
];

const ROLE_OPTIONS: Array<{
  value: AppRole;
  labelEn: string;
  labelVi: string;
  badgeEn: string;
  badgeVi: string;
}> = [
  {
    value: "member",
    labelEn: "Member",
    labelVi: "Thành viên",
    badgeEn: "Standard user",
    badgeVi: "Người dùng tiêu chuẩn",
  },
  {
    value: "admin",
    labelEn: "Admin",
    labelVi: "Quản trị viên",
    badgeEn: "Administrator",
    badgeVi: "Quản trị hệ thống",
  },
];

type SettingsTabId =
  | "general"
  | "sidebar"
  | "announcement"
  | "appearance"
  | "login"
  | "seasonal"
  | "nas";

const SETTINGS_TABS: Array<{
  id: SettingsTabId;
  labelEn: string;
  labelVi: string;
  icon: LucideIcon;
}> = [
  { id: "general", labelEn: "General & Sessions", labelVi: "Cấu hình chung & Phiên", icon: SlidersHorizontal },
  { id: "sidebar", labelEn: "Sidebar access", labelVi: "Phân quyền thanh bên", icon: ShieldCheck },
  { id: "announcement", labelEn: "System Announcement", labelVi: "Thông báo hệ thống", icon: Volume2 },
  { id: "appearance", labelEn: "Theme & Branding", labelVi: "Giao diện & Thương hiệu", icon: Palette },
  { id: "login", labelEn: "Sign-in page", labelVi: "Trang đăng nhập", icon: LogIn },
  { id: "seasonal", labelEn: "Seasonal Effects", labelVi: "Hiệu ứng lễ hội", icon: PartyPopper },
  { id: "nas", labelEn: "NAS sharing", labelVi: "Chia sẻ NAS", icon: HardDrive },
];

const ANNOUNCEMENT_LEVEL_OPTIONS: Array<{
  value: AnnouncementLevel;
  labelEn: string;
  labelVi: string;
  descEn: string;
  descVi: string;
  icon: LucideIcon;
  toneClass: string;
  activeClass: string;
}> = [
  {
    value: "info",
    labelEn: "Information",
    labelVi: "Thông tin chung",
    descEn: "Release notes, admin contacts, general updates",
    descVi: "Lịch release, đầu mối liên hệ Admin, thông báo chung",
    icon: Volume2,
    toneClass: "text-info",
    activeClass: "border-info ring-2 ring-info/20 bg-info-bg/60",
  },
  {
    value: "warning",
    labelEn: "Warning",
    labelVi: "Cảnh báo / Lưu ý",
    descEn: "Scheduled maintenance, upcoming changes",
    descVi: "Bảo trì định kỳ, thay đổi hệ thống sắp tới",
    icon: AlertTriangle,
    toneClass: "text-warning",
    activeClass: "border-warning ring-2 ring-warning/20 bg-warning-bg/60",
  },
  {
    value: "danger",
    labelEn: "Critical / Urgent",
    labelVi: "Khẩn cấp / Quan trọng",
    descEn: "Service outage, urgent security action",
    descVi: "Sự cố dịch vụ, yêu cầu bảo mật khẩn cấp",
    icon: AlertCircle,
    toneClass: "text-danger",
    activeClass: "border-danger ring-2 ring-danger/20 bg-danger-bg/60",
  },
  {
    value: "success",
    labelEn: "Completed / Resolved",
    labelVi: "Hoàn tất / Thành công",
    descEn: "Release completed, issue resolved",
    descVi: "Đã hoàn tất nâng cấp, hệ thống hoạt động ổn định",
    icon: CheckCircle2,
    toneClass: "text-success",
    activeClass: "border-success ring-2 ring-success/20 bg-success-bg/60",
  },
];

const ANNOUNCEMENT_DURATION_PRESETS: Array<{
  hours: number | null;
  labelEn: string;
  labelVi: string;
}> = [
  { hours: 1, labelEn: "+1 hour", labelVi: "+1 giờ" },
  { hours: 4, labelEn: "+4 hours", labelVi: "+4 giờ" },
  { hours: 24, labelEn: "+24 hours (1 day)", labelVi: "+24 giờ (1 ngày)" },
  { hours: 72, labelEn: "+3 days", labelVi: "+3 ngày" },
  { hours: 168, labelEn: "+7 days (1 week)", labelVi: "+7 ngày (1 tuần)" },
  { hours: null, labelEn: "No expiry", labelVi: "Không giới hạn" },
];

function toLocalDatetimeInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function fromLocalDatetimeInput(val: string): string | null {
  const trimmed = val.trim();
  if (!trimmed) return null;
  const date = new Date(trimmed);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

/** Matches the backend's built-in default (`DEFAULT_TRASH_RETENTION_DAYS`). */
const DEFAULT_TRASH_RETENTION_DAYS = 30;
const TRASH_RETENTION_PRESETS = [7, 14, 30, 60, 90, 180];

const SESSION_TTL_PRESETS: Array<{
  hours: number;
  labelEn: string;
  labelVi: string;
  descEn: string;
  descVi: string;
}> = [
  { hours: 1, labelEn: "1 hour", labelVi: "1 giờ", descEn: "High security", descVi: "Bảo mật cao" },
  { hours: 4, labelEn: "4 hours", labelVi: "4 giờ", descEn: "Short session", descVi: "Phiên ngắn" },
  { hours: 8, labelEn: "8 hours", labelVi: "8 giờ", descEn: "Work shift", descVi: "Ca làm việc" },
  { hours: 12, labelEn: "12h (Default)", labelVi: "12h (Mặc định)", descEn: "Recommended", descVi: "Khuyến nghị" },
  { hours: 24, labelEn: "24 hours", labelVi: "24 giờ", descEn: "1 full day", descVi: "1 ngày trọn vẹn" },
  { hours: 72, labelEn: "3 days", labelVi: "3 ngày", descEn: "Extended access", descVi: "Truy cập mở rộng" },
  { hours: 168, labelEn: "7 days", labelVi: "7 ngày", descEn: "1 whole week", descVi: "1 tuần làm việc" },
  { hours: 720, labelEn: "30 days", labelVi: "30 ngày", descEn: "1 full month", descVi: "1 tháng tiện dụng" },
];

function formatSessionDuration(hours: number, locale: string): string {
  if (!Number.isFinite(hours) || hours <= 0) return "";
  const isVi = locale === "vi";
  if (hours < 24) {
    return isVi ? `${hours} giờ` : `${hours} hour${hours > 1 ? "s" : ""}`;
  }
  const days = Math.floor(hours / 24);
  const remainingHours = hours % 24;
  const dayStr = isVi ? `${days} ngày` : `${days} day${days > 1 ? "s" : ""}`;
  if (remainingHours === 0) {
    return `${dayStr} (${hours} ${isVi ? "giờ" : "hours"})`;
  }
  const hourStr = isVi
    ? `${remainingHours} giờ`
    : `${remainingHours} hour${remainingHours > 1 ? "s" : ""}`;
  return `${dayStr} ${hourStr} (${hours} ${isVi ? "giờ" : "hours"})`;
}

export function SiteSettingsForm({ settings }: { settings: SiteSettings }) {
  const router = useRouter();
  const themeContext = useThemeSettings();
  const { t, locale } = useTranslation();

  // Settings states
  const [siteName, setSiteName] = useState(settings.overrides.site_name ?? "");
  const [themeColor, setThemeColor] = useState(
    settings.overrides.theme_color ?? settings.effective.theme_color ?? "blue",
  );
  const [isCustomHex, setIsCustomHex] = useState(
    Boolean(
      (settings.overrides.theme_color || settings.effective.theme_color) &&
        (settings.overrides.theme_color || settings.effective.theme_color).startsWith("#"),
    ),
  );
  const [customHex, setCustomHex] = useState(
    (settings.overrides.theme_color || settings.effective.theme_color)?.startsWith("#")
      ? (settings.overrides.theme_color || settings.effective.theme_color)
      : "#216fc0",
  );

  const [defaultFont, setDefaultFont] = useState(
    settings.overrides.default_font ?? settings.effective.default_font ?? "inter",
  );
  const [logoIcon, setLogoIcon] = useState(
    settings.overrides.logo_icon ?? settings.effective.logo_icon ?? "default",
  );
  const [customLogoUrl, setCustomLogoUrl] = useState<string | null>(
    settings.overrides.custom_logo_url ?? settings.effective.custom_logo_url ?? null,
  );

  const [sessionTtlHours, setSessionTtlHours] = useState(
    settings.overrides.session_ttl_hours?.toString() ?? "",
  );
  const [trashDays, setTrashDays] = useState(
    settings.overrides.trash_retention_days?.toString() ?? "",
  );
  const [publicSharesEnabled, setPublicSharesEnabled] = useState<boolean>(
    settings.overrides.public_shares_enabled ?? settings.effective.public_shares_enabled ?? true,
  );
  const [chatEnabled, setChatEnabled] = useState<boolean>(
    settings.overrides.chat_enabled ?? settings.effective.chat_enabled ?? true,
  );
  const [collabEnabled, setCollabEnabled] = useState<boolean>(
    settings.overrides.collab_enabled ?? settings.effective.collab_enabled ?? true,
  );
  const [require2faMode, setRequire2faMode] = useState<RequireTwoFactorMode>(
    settings.overrides.require_2fa_mode ?? settings.effective.require_2fa_mode ?? "off",
  );
  const [sidebarPermissions, setSidebarPermissions] =
    useState<SidebarPermissions>(() => ({
      home: ["admin", "member"],
      spaces: settings.effective.sidebar_permissions?.spaces ?? ["admin", "member"],
      favorites: settings.effective.sidebar_permissions?.favorites ?? ["admin", "member"],
      pinned: settings.effective.sidebar_permissions?.pinned ?? ["admin", "member"],
      settings: settings.effective.sidebar_permissions?.settings ?? ["admin"],
      backups: settings.effective.sidebar_permissions?.backups ?? ["admin"],
    }));
  const initialAnnouncement: SystemAnnouncement =
    settings.overrides.announcement ??
    settings.effective.announcement ?? {
      enabled: false,
      level: "info",
      title: null,
      content_html: "",
      starts_at: null,
      expires_at: null,
      dismissible: true,
      show_on_login: true,
      updated_at: null,
    };

  const [announcementEnabled, setAnnouncementEnabled] = useState<boolean>(
    Boolean(initialAnnouncement.enabled),
  );
  const [announcementLevel, setAnnouncementLevel] = useState<AnnouncementLevel>(
    initialAnnouncement.level || "info",
  );
  const [announcementTitle, setAnnouncementTitle] = useState<string>(
    initialAnnouncement.title ?? "",
  );
  const [announcementContentHtml, setAnnouncementContentHtml] = useState<string>(
    initialAnnouncement.content_html ?? "",
  );
  const [announcementStartsAt, setAnnouncementStartsAt] = useState<string>(() =>
    toLocalDatetimeInput(initialAnnouncement.starts_at),
  );
  const [announcementExpiresAt, setAnnouncementExpiresAt] = useState<string>(() =>
    toLocalDatetimeInput(initialAnnouncement.expires_at),
  );
  const [announcementDismissible, setAnnouncementDismissible] = useState<boolean>(
    initialAnnouncement.dismissible ?? true,
  );
  const [announcementShowOnLogin, setAnnouncementShowOnLogin] = useState<boolean>(
    initialAnnouncement.show_on_login ?? true,
  );
  const [announcementEditorKey, setAnnouncementEditorKey] = useState(0);

  const initialLoginPanel = useMemo<LoginPanel>(
    () => settings.overrides.login_panel ?? settings.effective.login_panel ?? emptyLoginPanel(),
    [settings.overrides.login_panel, settings.effective.login_panel],
  );
  const [loginPanel, setLoginPanel] = useState<LoginPanel>(initialLoginPanel);
  const [loginImageUrl, setLoginImageUrl] = useState<string | null>(
    settings.effective.login_image_url ?? null,
  );
  const loginPanelChanged = JSON.stringify(loginPanel) !== JSON.stringify(initialLoginPanel);
  // After a save the server returns the normalised copy (trimmed, blanks to null).
  useEffect(() => {
    setLoginPanel(initialLoginPanel);
  }, [initialLoginPanel]);

  const initialSeasonalTheme = useMemo<SeasonalThemeSettings>(
    () =>
      settings.effective.seasonal_theme ?? {
        mode: "auto",
        manual_preset: "none",
        reminder_enabled: true,
        reminder_days_before: 7,
        reminder_send_email: true,
        events: [],
        notified_occurrences: {},
      },
    [settings.effective.seasonal_theme],
  );
  const [seasonalTheme, setSeasonalTheme] =
    useState<SeasonalThemeSettings>(initialSeasonalTheme);
  useEffect(() => {
    setSeasonalTheme(initialSeasonalTheme);
  }, [initialSeasonalTheme]);

  const [activeTab, setActiveTab] = useState<SettingsTabId>("general");

  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const tabParam = params.get("tab") || window.location.hash.replace("#", "");
      if (
        tabParam === "general" ||
        tabParam === "sidebar" ||
        tabParam === "announcement" ||
        tabParam === "appearance" ||
        tabParam === "login" ||
        tabParam === "seasonal"
      ) {
        setActiveTab(tabParam);
      }
    }
  }, []);

  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  // Interactive Modal Preview states
  const [previewModalOpen, setPreviewModalOpen] = useState(false);
  const [specimenModalFont, setSpecimenModalFont] = useState<FontPreset | null>(null);
  const [previewDarkMode, setPreviewDarkMode] = useState(false);
  const [mockNavTab, setMockNavTab] = useState<"spaces" | "recent" | "settings">("spaces");
  const [mockContentTab, setMockContentTab] = useState<"overview" | "spec" | "endpoints">("overview");
  const [mockSearch, setMockSearch] = useState("");
  const [mockStarred, setMockStarred] = useState(false);
  const [mockBookmarked, setMockBookmarked] = useState(true);
  const [mockChecked, setMockChecked] = useState(true);
  const [mockRadio, setMockRadio] = useState("option1");
  const [mockToggle, setMockToggle] = useState(true);
  const [mockActiveTag, setMockActiveTag] = useState("Engineering");
  const [copiedShade, setCopiedShade] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleColorPresetSelect = (id: string) => {
    setIsCustomHex(false);
    setThemeColor(id);
  };

  const handleCustomHexChange = (hex: string) => {
    setIsCustomHex(true);
    setCustomHex(hex);
    if (/^#[0-9A-Fa-f]{6}$/.test(hex)) {
      setThemeColor(hex);
    }
  };

  const handleIconSelect = (iconId: string) => {
    setLogoIcon(iconId);
    setCustomLogoUrl(null);
  };

  const handleLogoFileUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 2 * 1024 * 1024) {
      toast.error("Logo image size must be under 2MB.");
      return;
    }

    prepareLogoDataUrl(file)
      .then((dataUrl) => {
        setCustomLogoUrl(dataUrl);
        toast.success("Logo image loaded.");
      })
      .catch((err: unknown) => {
        toast.error(
          err instanceof LogoTooLargeError
            ? "This logo is too large to store. Use a smaller image or a simpler SVG."
            : "Could not read this image. Try a PNG, JPG, WebP or SVG file.",
        );
      })
      .finally(() => {
        // Lets the same file be picked again after an error.
        if (fileInputRef.current) fileInputRef.current.value = "";
      });
  };

  const handleRemoveCustomLogo = () => {
    setCustomLogoUrl(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  /** Seasonal edits save the moment they are made; a failed save rolls back. */
  async function commitSeasonal(next: SeasonalThemeSettings) {
    const previous = seasonalTheme;
    setSeasonalTheme(next);
    const ok = await save({ seasonal_theme: next });
    if (!ok) setSeasonalTheme(previous);
  }

  async function save(payload: Record<string, unknown>): Promise<boolean> {
    setPending(true);
    setError(null);
    try {
      const updated = await api.patch<SiteSettings>("/api/v1/settings", payload);
      if (updated?.effective) {
        themeContext.setSiteName(updated.effective.site_name || "WikiHub");
        themeContext.setThemeColor(updated.effective.theme_color || "blue");
        themeContext.setDefaultFont(updated.effective.default_font || "inter");
        themeContext.setLogoIcon(updated.effective.logo_icon || "default");
        themeContext.setCustomLogoUrl(updated.effective.custom_logo_url || null);
        if (updated.effective.seasonal_theme) {
          setSeasonalTheme(updated.effective.seasonal_theme);
        }
        themeContext.setPreviewSeasonalPreset?.(null);
        // Refresh resolved active seasonal effect from /api/v1/meta immediately.
        fetch("/api/v1/meta")
          .then((res) => (res.ok ? res.json() : null))
          .then((meta: InstanceInfo | null) => {
            if (meta?.seasonal_theme) {
              themeContext.setSeasonalTheme?.(meta.seasonal_theme);
            }
          })
          .catch(() => {});
      }
      toast.success("Settings saved successfully.");
      setPreviewModalOpen(false);
      router.refresh();
      return true;
    } catch (err) {
      setError(describeSaveError(err));
      return false;
    } finally {
      setPending(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const effectiveThemeColor = isCustomHex ? customHex.trim() : themeColor;
    const announcementPayload: SystemAnnouncement = {
      enabled: announcementEnabled,
      level: announcementLevel,
      title: announcementTitle.trim() || null,
      content_html: announcementContentHtml,
      starts_at: fromLocalDatetimeInput(announcementStartsAt),
      expires_at: fromLocalDatetimeInput(announcementExpiresAt),
      dismissible: announcementDismissible,
      show_on_login: announcementShowOnLogin,
      updated_at: initialAnnouncement.updated_at ?? null,
    };
    void save({
      site_name: siteName.trim() || null,
      theme_color:
        effectiveThemeColor === "blue" && !settings.overrides.theme_color
          ? null
          : effectiveThemeColor || null,
      default_font:
        defaultFont === "inter" && !settings.overrides.default_font
          ? null
          : defaultFont || null,
      logo_icon:
        logoIcon === "default" && !settings.overrides.logo_icon
          ? null
          : logoIcon || null,
      custom_logo_url: customLogoUrl || null,
      sidebar_permissions: sidebarPermissions,
      announcement: announcementPayload,
      seasonal_theme: seasonalTheme,
      login_panel: loginPanel,
      session_ttl_hours: sessionTtlHours.trim()
        ? Number(sessionTtlHours)
        : null,
      trash_retention_days: trashDays.trim() ? Number(trashDays) : null,
      public_shares_enabled: publicSharesEnabled,
      chat_enabled: chatEnabled,
      collab_enabled: collabEnabled,
      require_2fa_mode: require2faMode,
    });
  }

  function toggleNavigationRole(
    item: keyof SidebarPermissions,
    role: AppRole,
    checked: boolean,
  ) {
    setSidebarPermissions((current) => {
      const roles = current[item] || [];
      return {
        ...current,
        [item]: checked
          ? [...roles, role]
          : roles.filter((candidate) => candidate !== role),
      };
    });
  }

  const inheritedTag = (overridden: boolean) =>
    overridden ? (
      <Badge variant="info" className="text-[11px] font-medium gap-1 shadow-2xs">
        <Check className="size-3" />
        {locale === "vi" ? "Đã tùy chỉnh" : "Customized"}
      </Badge>
    ) : (
      <Badge variant="neutral" className="text-[11px] font-medium gap-1 shadow-2xs">
        <span className="size-1.5 rounded-full bg-muted-foreground/60" aria-hidden />
        {t("adminSettings.sessionInheritedBadge")}
      </Badge>
    );

  const initialThemeColor =
    settings.overrides.theme_color ?? settings.effective.theme_color ?? "blue";
  const initialDefaultFont =
    settings.overrides.default_font ?? settings.effective.default_font ?? "inter";
  const initialLogoIcon =
    settings.overrides.logo_icon ?? settings.effective.logo_icon ?? "default";
  const initialCustomLogoUrl =
    settings.overrides.custom_logo_url ?? settings.effective.custom_logo_url ?? null;

  const initialSiteName = settings.overrides.site_name ?? "";
  const initialSessionTtl = settings.overrides.session_ttl_hours?.toString() ?? "";
  const currentTtlHoursNum = sessionTtlHours.trim()
    ? Number(sessionTtlHours)
    : (settings.effective.session_ttl_hours || 12);

  const initialSidebarPermissions = settings.overrides.sidebar_permissions ?? settings.effective.sidebar_permissions;

  const effectiveDisplayName = siteName.trim() || settings.effective.site_name;
  const effectiveDraftColor = isCustomHex ? customHex.trim() : themeColor;
  const previewPalette = getPresetOrCustomPalette(effectiveDraftColor);

  const isThemeChanged =
    effectiveDraftColor !== initialThemeColor ||
    defaultFont !== initialDefaultFont ||
    logoIcon !== initialLogoIcon ||
    customLogoUrl !== initialCustomLogoUrl;

  const initialTrashDays = settings.overrides.trash_retention_days?.toString() ?? "";
  const initialPublicShares =
    settings.overrides.public_shares_enabled ?? settings.effective.public_shares_enabled ?? true;
  const initialChatEnabled =
    settings.overrides.chat_enabled ?? settings.effective.chat_enabled ?? true;
  const initialCollabEnabled =
    settings.overrides.collab_enabled ?? settings.effective.collab_enabled ?? true;
  const initialRequire2faMode: RequireTwoFactorMode =
    settings.overrides.require_2fa_mode ?? settings.effective.require_2fa_mode ?? "off";
  const effectiveTrashDays =
    settings.effective.trash_retention_days || DEFAULT_TRASH_RETENTION_DAYS;
  const trashDaysNum = trashDays.trim() ? Number(trashDays) : effectiveTrashDays;
  const trashDaysValid =
    !trashDays.trim() ||
    (Number.isInteger(trashDaysNum) && trashDaysNum >= 1 && trashDaysNum <= 3650);

  const isGeneralChanged =
    siteName.trim() !== initialSiteName.trim() ||
    sessionTtlHours.trim() !== initialSessionTtl.trim() ||
    trashDays.trim() !== initialTrashDays.trim() ||
    publicSharesEnabled !== initialPublicShares ||
    chatEnabled !== initialChatEnabled ||
    collabEnabled !== initialCollabEnabled ||
    require2faMode !== initialRequire2faMode;

  const normalizeSidebar = (perms?: SidebarPermissions | null) => ({
    home: [...(perms?.home ?? ["admin", "member"])].sort(),
    spaces: [...(perms?.spaces ?? ["admin", "member"])].sort(),
    favorites: [...(perms?.favorites ?? ["admin", "member"])].sort(),
    pinned: [...(perms?.pinned ?? ["admin", "member"])].sort(),
    settings: [...(perms?.settings ?? ["admin"])].sort(),
    backups: [...(perms?.backups ?? ["admin"])].sort(),
  });

  const isSidebarChanged =
    JSON.stringify(normalizeSidebar(sidebarPermissions)) !==
    JSON.stringify(normalizeSidebar(initialSidebarPermissions));

  const draftStartsIso = fromLocalDatetimeInput(announcementStartsAt);
  const draftExpiresIso = fromLocalDatetimeInput(announcementExpiresAt);
  const announcementScheduleValid =
    !draftStartsIso ||
    !draftExpiresIso ||
    new Date(draftExpiresIso).getTime() > new Date(draftStartsIso).getTime();

  const draftAnnouncement: SystemAnnouncement = {
    enabled: announcementEnabled,
    level: announcementLevel,
    title: announcementTitle.trim() || null,
    content_html: announcementContentHtml,
    starts_at: draftStartsIso,
    expires_at: draftExpiresIso,
    dismissible: announcementDismissible,
    show_on_login: announcementShowOnLogin,
    updated_at: initialAnnouncement.updated_at ?? null,
  };

  const isAnnouncementChanged =
    announcementEnabled !== Boolean(initialAnnouncement.enabled) ||
    announcementLevel !== (initialAnnouncement.level || "info") ||
    announcementTitle.trim() !== (initialAnnouncement.title ?? "").trim() ||
    announcementContentHtml.trim() !== (initialAnnouncement.content_html ?? "").trim() ||
    announcementStartsAt !== toLocalDatetimeInput(initialAnnouncement.starts_at) ||
    announcementExpiresAt !== toLocalDatetimeInput(initialAnnouncement.expires_at) ||
    announcementDismissible !== (initialAnnouncement.dismissible ?? true) ||
    announcementShowOnLogin !== (initialAnnouncement.show_on_login ?? true);

  function applyAnnouncementDurationPreset(hours: number | null) {
    if (hours === null) {
      setAnnouncementExpiresAt("");
      return;
    }
    const baseMs = draftStartsIso
      ? Math.max(Date.now(), new Date(draftStartsIso).getTime())
      : Date.now();
    const targetIso = new Date(baseMs + hours * 3600 * 1000).toISOString();
    setAnnouncementExpiresAt(toLocalDatetimeInput(targetIso));
  }

  return (
    <>
      <form onSubmit={handleSubmit}>
        <div className="grid items-start gap-8 lg:grid-cols-[15rem_minmax(0,1fr)]">
          <aside
            role="tablist"
            aria-label="Instance settings"
            className="border-border border-r pr-5 lg:sticky lg:top-[calc(var(--wh-topbar-height)+var(--wh-banner-height,0px)+1.5rem)]"
          >
            <p className="text-muted-foreground px-2 text-[10px] font-semibold tracking-[0.08em] uppercase">
              Settings sections
            </p>
            <div className="mt-3 space-y-1">
              {SETTINGS_TABS.map(({ id, labelEn, labelVi, icon: Icon }) => {
                const selected = activeTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setActiveTab(id)}
                    className={cn(
                      "flex w-full cursor-pointer items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none",
                      selected
                        ? "bg-surface-selected text-primary font-semibold hover:bg-surface-hover focus-visible:ring-ring"
                        : "text-muted-foreground font-normal hover:text-foreground hover:bg-surface-hover focus-visible:ring-ring",
                    )}
                  >
                    <Icon className="size-4" />
                    {locale === "vi" ? labelVi : labelEn}
                  </button>
                );
              })}
            </div>
            <p className="border-border text-muted-foreground mt-5 border-t px-2 pt-4 text-xs leading-relaxed">
              Changes apply immediately across the entire workspace after saving.
            </p>
          </aside>

          <div className="min-w-0 space-y-6">
            {/* Card 0: Theme & Branding Settings */}
            <section
              id="appearance-settings"
              role="tabpanel"
              className={cn(
                activeTab !== "appearance" && "hidden",
              )}
            >
              {/* Sticky Header with Action & Save Buttons - Flush with TopBar */}
              <div className="border-border bg-surface/98 backdrop-blur-md sticky top-[calc(var(--wh-topbar-height)+var(--wh-banner-height,0px))] z-20 flex flex-wrap items-center justify-between gap-3 border-b py-3.5 transition-all">
                <div className="flex items-center gap-2.5">
                  <Palette className="text-primary size-5 shrink-0" />
                  <div>
                    <h3 className="text-foreground font-semibold text-sm sm:text-base">
                      Theme &amp; Branding
                    </h3>
                    <p className="text-muted-foreground mt-0.5 text-xs hidden sm:block">
                      Customize brand theme color, application logo icon, and visual appearance.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    className="text-xs h-8"
                    onClick={() => setPreviewModalOpen(true)}
                  >
                    <Eye className="size-3.5" />
                    Preview Theme
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="text-xs h-8"
                    disabled={
                      pending ||
                      (!isThemeChanged &&
                        themeColor === "blue" &&
                        defaultFont === "inter" &&
                        logoIcon === "default" &&
                        !customLogoUrl)
                    }
                    onClick={() => {
                      handleColorPresetSelect("blue");
                      setDefaultFont("inter");
                      handleIconSelect("default");
                      handleRemoveCustomLogo();
                    }}
                  >
                    <RotateCcw className="size-3.5" />
                    Reset Theme
                  </Button>
                  <Button
                    type="submit"
                    variant="primary"
                    size="sm"
                    className="text-xs h-8 font-semibold shadow-xs gap-1.5"
                    disabled={pending || !isThemeChanged}
                  >
                    {pending ? (
                      <>
                        <Loader2 className="size-3.5 animate-spin" />
                        Saving...
                      </>
                    ) : (
                      <>
                        <Check className="size-3.5" />
                        Save Theme
                      </>
                    )}
                  </Button>
                </div>
              </div>

              <div className="pt-6 space-y-6">
                {/* Theme Color Palettes */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <Label className="text-sm font-semibold">
                      Brand Theme Color
                    </Label>
                    {inheritedTag(settings.overrides.theme_color !== null)}
                  </div>
                <p className="text-muted-foreground text-xs">
                  Select a curated color palette or specify a custom brand color.
                </p>

                <div className="grid grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))] gap-2">
                  {THEME_COLOR_PRESETS.map((preset) => {
                    const isSelected = !isCustomHex && themeColor === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => handleColorPresetSelect(preset.id)}
                        className={cn(
                          "hover:border-border-strong relative flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-2 text-left transition-all duration-150 focus-visible:ring-2 focus-visible:outline-none",
                          isSelected
                            ? "border-primary ring-primary/20 bg-surface-selected ring-2"
                            : "border-border bg-surface",
                        )}
                      >
                        <span
                          className="size-5 shrink-0 rounded-full shadow-xs"
                          style={{ backgroundColor: preset.primary }}
                        />
                        <div className="min-w-0 flex-1">
                          <p
                            className={cn(
                              "truncate text-xs",
                              isSelected
                                ? "font-semibold text-foreground"
                                : "font-normal text-muted-foreground",
                            )}
                          >
                            {preset.name}
                          </p>
                        </div>
                        {isSelected ? (
                          <Check className="text-primary size-4 shrink-0" />
                        ) : null}
                      </button>
                    );
                  })}
                </div>

                {/* Custom Hex Color Picker */}
                <div className="border-border bg-surface-sunken/60 mt-3 flex flex-wrap items-center gap-3 rounded-lg border p-3">
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      id="theme-hex-picker"
                      value={customHex.startsWith("#") ? customHex : "#216fc0"}
                      onChange={(e) => handleCustomHexChange(e.target.value)}
                      className="size-8 cursor-pointer rounded border border-border bg-transparent p-0.5"
                      title="Choose custom color"
                    />
                    <Label
                      htmlFor="theme-hex-input"
                      className="text-xs font-medium cursor-pointer"
                    >
                      Custom Hex Color:
                    </Label>
                  </div>
                  <Input
                    id="theme-hex-input"
                    value={customHex}
                    onChange={(e) => handleCustomHexChange(e.target.value)}
                    placeholder="#216fc0"
                    className="h-8 w-28 font-mono text-xs"
                    maxLength={7}
                  />
                  {isCustomHex ? (
                    <span className="text-primary text-xs font-medium">
                      (Custom hex active)
                    </span>
                  ) : null}
                </div>
              </div>

              {/* Application Logo & Icon Selection */}
              <div className="space-y-4 pt-2">
                <div className="flex items-center justify-between">
                  <Label className="text-sm font-semibold">
                    Application Logo &amp; Icon
                  </Label>
                  {inheritedTag(
                    settings.overrides.logo_icon !== null ||
                      settings.overrides.custom_logo_url !== null,
                  )}
                </div>
                <p className="text-muted-foreground text-xs">
                  Pick a built-in icon mark or upload your team&apos;s custom logo image / SVG.
                </p>

                {/* Preset Icons */}
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                  {LOGO_ICON_PRESETS.map((iconPreset) => {
                    const isSelected =
                      !customLogoUrl && logoIcon === iconPreset.id;
                    return (
                      <button
                        key={iconPreset.id}
                        type="button"
                        onClick={() => handleIconSelect(iconPreset.id)}
                        className={cn(
                          "hover:border-border-strong flex cursor-pointer flex-col items-center gap-2 rounded-lg border p-3 text-center transition-all duration-150 focus-visible:ring-2 focus-visible:outline-none",
                          isSelected
                            ? "border-primary ring-primary/20 bg-surface-selected ring-2"
                            : "border-border bg-surface",
                        )}
                      >
                        <LogoMark
                          icon={iconPreset.id}
                          customLogoUrl={null}
                          className="size-7"
                        />
                        <span
                          className={cn(
                            "truncate text-xs",
                            isSelected
                              ? "font-semibold text-foreground"
                              : "font-normal text-muted-foreground",
                          )}
                        >
                          {iconPreset.name}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Custom Image Upload */}
                <div className="border-border bg-surface-sunken/60 flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3.5">
                  <div className="flex items-center gap-3">
                    {customLogoUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={customLogoUrl}
                        alt="Custom logo preview"
                        className="size-9 rounded border border-border object-contain bg-surface p-0.5"
                      />
                    ) : (
                      <div className="flex size-9 items-center justify-center rounded border border-dashed border-border bg-surface text-muted-foreground">
                        <ImagePlus className="size-4" />
                      </div>
                    )}
                    <div>
                      <p className="text-xs font-medium text-foreground">
                        {customLogoUrl
                          ? "Custom Logo Uploaded"
                          : "Upload custom logo image / SVG"}
                      </p>
                      <p className="text-muted-foreground text-[11px]">
                        PNG, SVG, or JPG under 2MB. Replaces the icon mark across header and login.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/png,image/svg+xml,image/jpeg,image/webp"
                      className="sr-only"
                      onChange={handleLogoFileUpload}
                    />
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => fileInputRef.current?.click()}
                    >
                      <ImagePlus className="size-3.5" />
                      {customLogoUrl ? "Change logo" : "Upload image"}
                    </Button>
                    {customLogoUrl ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={handleRemoveCustomLogo}
                        className="text-danger hover:bg-danger/10 hover:text-danger"
                      >
                        <Trash2 className="size-3.5" />
                        Remove
                      </Button>
                    ) : null}
                  </div>
                </div>

                {/* Global Page Typography Selector */}
                <div className="space-y-3 pt-6 border-t border-border">
                  <div className="flex items-center justify-between">
                    <div>
                      <Label className="text-sm font-semibold flex items-center gap-2">
                        <Type className="size-4 text-primary" />
                        Page Typography & Font Family
                      </Label>
                      <p className="text-muted-foreground text-xs mt-0.5">
                        Choose the default typeface for pages across all spaces. Space owners can also override this per space.
                      </p>
                    </div>
                    {inheritedTag(settings.overrides.default_font !== null)}
                  </div>

                  <FontPicker
                    value={defaultFont}
                    onChange={setDefaultFont}
                    onInspect={setSpecimenModalFont}
                  />
                  <p className="text-muted-foreground text-[11px] flex items-center gap-1.5 pt-1">
                    <Info className="size-3.5 text-primary shrink-0" />
                    Code blocks, inline code, and syntax highlighting strictly retain monospace typography (JetBrains Mono).
                  </p>
                </div>
              </div>
            </div>
          </section>

            {/* Card 1: General Workspace Settings */}
            <section
              id="general-settings"
              role="tabpanel"
              className={cn(
                activeTab !== "general" && "hidden",
              )}
            >
              {/* Sticky Header with Action & Save Buttons */}
              <div className="border-border bg-surface/98 backdrop-blur-md sticky top-[calc(var(--wh-topbar-height)+var(--wh-banner-height,0px))] z-20 flex flex-wrap items-center justify-between gap-3 border-b py-3.5 transition-all">
                <div className="flex items-center gap-2.5">
                  <SlidersHorizontal className="text-primary size-5 shrink-0" />
                  <div>
                    <h3 className="text-foreground font-semibold text-sm sm:text-base">
                      {locale === "vi" ? "Cấu hình chung & Phiên làm việc" : "General Workspace & Sessions"}
                    </h3>
                    <p className="text-muted-foreground mt-0.5 text-xs hidden sm:block">
                      {locale === "vi"
                        ? "Tên workspace và thời hạn phiên đăng nhập (session lifetime) của hệ thống."
                        : "Identity and session behaviour for this instance."}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="text-xs h-8"
                    disabled={
                      pending || (!isGeneralChanged && !siteName && !sessionTtlHours && !trashDays)
                    }
                    onClick={() => {
                      setSiteName("");
                      setSessionTtlHours("");
                      setTrashDays("");
                      setPublicSharesEnabled(settings.effective.public_shares_enabled ?? true);
                      setChatEnabled(settings.effective.chat_enabled ?? true);
                      setCollabEnabled(settings.effective.collab_enabled ?? true);
                      setRequire2faMode(settings.effective.require_2fa_mode ?? "off");
                    }}
                  >
                    <RotateCcw className="size-3.5" />
                    Reset General
                  </Button>
                  <Button
                    type="submit"
                    variant="primary"
                    size="sm"
                    className="text-xs h-8 font-semibold shadow-xs gap-1.5"
                    disabled={pending || !isGeneralChanged || !trashDaysValid}
                  >
                    {pending ? (
                      <>
                        <Loader2 className="size-3.5 animate-spin" />
                        Saving...
                      </>
                    ) : (
                      <>
                        <Check className="size-3.5" />
                        Save General
                      </>
                    )}
                  </Button>
                </div>
              </div>

              <div className="pt-6 space-y-6">
                {/* Section 1: Workspace Identity */}
                <div className="border-border bg-surface-sunken/40 rounded-xl border p-5 sm:p-6 space-y-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <div className="border-primary/20 bg-primary-subtle text-primary flex size-9 items-center justify-center rounded-lg border shrink-0">
                        <Globe className="size-5" />
                      </div>
                      <div>
                        <h4 className="text-foreground text-sm sm:text-base font-semibold">
                          {t("adminSettings.workspaceIdentityTitle")}
                        </h4>
                        <p className="text-muted-foreground mt-0.5 text-xs">
                          {t("adminSettings.workspaceIdentityDescription")}
                        </p>
                      </div>
                    </div>
                    {inheritedTag(settings.overrides.site_name !== null)}
                  </div>

                  <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_18rem] items-start pt-1">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <Label htmlFor="site-name" className="text-foreground text-xs font-semibold">
                          {t("adminSettings.workspaceNameLabel")}
                        </Label>
                        {siteName.trim() !== "" && (
                          <button
                            type="button"
                            disabled={pending}
                            onClick={() => setSiteName("")}
                            className="text-primary hover:text-primary/80 text-xs font-medium cursor-pointer transition-colors"
                          >
                            {locale === "vi" ? "Đặt lại theo biến môi trường" : "Reset to default"}
                          </button>
                        )}
                      </div>
                      <Input
                        id="site-name"
                        value={siteName}
                        onChange={(e) => setSiteName(e.target.value)}
                        placeholder={settings.effective.site_name}
                        disabled={pending}
                        className="text-sm h-9"
                      />
                      <p className="text-muted-foreground text-xs leading-relaxed">
                        {t("adminSettings.workspaceNameHelp", { name: effectiveDisplayName })}
                      </p>
                    </div>

                    {/* Live Topbar Brand Preview */}
                    <div className="border-border bg-surface rounded-lg border p-3.5 space-y-2 shadow-2xs">
                      <div className="flex items-center justify-between">
                        <span className="text-muted-foreground text-[11px] font-semibold tracking-wider uppercase">
                          {t("adminSettings.workspacePreview")}
                        </span>
                        <span className="text-primary text-[10px] font-medium bg-primary-subtle px-1.5 py-0.5 rounded">
                          Live
                        </span>
                      </div>
                      <div className="border-border/60 bg-surface-raised flex items-center gap-2.5 rounded-md border px-3 py-2 shadow-xs">
                        <LogoMark
                          icon={logoIcon}
                          customLogoUrl={customLogoUrl}
                          className="size-5 shrink-0"
                        />
                        <span className="text-foreground font-semibold text-sm tracking-tight truncate">
                          {effectiveDisplayName}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Section 2: Session Lifetime & Security */}
                <div className="border-border bg-surface-sunken/40 rounded-xl border p-5 sm:p-6 space-y-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <div className="border-primary/20 bg-primary-subtle text-primary flex size-9 items-center justify-center rounded-lg border shrink-0">
                        <Clock className="size-5" />
                      </div>
                      <div>
                        <h4 className="text-foreground text-sm sm:text-base font-semibold">
                          {t("adminSettings.sessionLifetimeTitle")}
                        </h4>
                        <p className="text-muted-foreground mt-0.5 text-xs">
                          {t("adminSettings.sessionLifetimeDescription")}
                        </p>
                      </div>
                    </div>
                    {inheritedTag(settings.overrides.session_ttl_hours !== null)}
                  </div>

                  {/* Quick Presets Grid */}
                  <div className="space-y-2.5 pt-1">
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground text-[11px] font-semibold tracking-wider uppercase">
                        {t("adminSettings.sessionPresets")}
                      </span>
                      {sessionTtlHours.trim() !== "" && (
                        <button
                          type="button"
                          disabled={pending}
                          onClick={() => setSessionTtlHours("")}
                          className="text-primary hover:text-primary/80 text-xs font-medium cursor-pointer transition-colors"
                        >
                          {t("adminSettings.sessionResetDefault")}
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                      {SESSION_TTL_PRESETS.map((preset) => {
                        const isSelected =
                          sessionTtlHours.trim() === String(preset.hours) ||
                          (sessionTtlHours.trim() === "" &&
                            (settings.effective.session_ttl_hours || 12) === preset.hours);
                        return (
                          <button
                            key={preset.hours}
                            type="button"
                            disabled={pending}
                            onClick={() => setSessionTtlHours(String(preset.hours))}
                            className={cn(
                              "relative flex flex-col items-start justify-between rounded-lg border p-3 text-left transition-all duration-150 cursor-pointer focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                              isSelected
                                ? "border-primary ring-2 ring-primary/20 bg-surface-selected shadow-xs"
                                : "border-border bg-surface hover:border-border-strong hover:bg-surface-hover/80 text-foreground",
                            )}
                          >
                            <div className="flex w-full items-center justify-between gap-1.5">
                              <span
                                className={cn(
                                  "text-xs font-semibold",
                                  isSelected ? "text-primary" : "text-foreground",
                                )}
                              >
                                {locale === "vi" ? preset.labelVi : preset.labelEn}
                              </span>
                              {isSelected ? (
                                <Check className="size-3.5 text-primary shrink-0" />
                              ) : null}
                            </div>
                            <span className="text-muted-foreground mt-1 text-[11px] leading-tight">
                              {locale === "vi" ? preset.descVi : preset.descEn}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Custom Duration Input & Live Policy Status */}
                  <div className="grid gap-4 sm:grid-cols-2 items-stretch pt-2">
                    {/* Custom Hours Input with Quick Stepper */}
                    <div className="border-border bg-surface rounded-xl border p-4 space-y-3 flex flex-col justify-between">
                      <div>
                        <Label
                          htmlFor="session-ttl-hours"
                          className="text-foreground text-xs font-semibold"
                        >
                          {t("adminSettings.sessionCustomInputLabel")}
                        </Label>
                        <p className="text-muted-foreground text-[11px] mt-0.5">
                          {t("adminSettings.sessionCustomInputHelp")}
                        </p>
                      </div>

                      <div className="space-y-2.5">
                        <div className="relative flex items-center">
                          <Input
                            id="session-ttl-hours"
                            type="number"
                            min={1}
                            max={8760}
                            value={sessionTtlHours}
                            onChange={(e) => setSessionTtlHours(e.target.value)}
                            placeholder={
                              settings.effective.session_ttl_hours
                                ? String(settings.effective.session_ttl_hours)
                                : "12"
                            }
                            disabled={pending}
                            className="pr-16 text-sm h-9 font-medium"
                          />
                          <span className="text-muted-foreground pointer-events-none absolute right-3 text-xs font-medium">
                            {t("adminSettings.sessionUnitHours")}
                          </span>
                        </div>

                        {/* Quick Stepper Buttons */}
                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                          {[
                            { delta: -1, label: "-1h" },
                            { delta: 1, label: "+1h" },
                            { delta: -24, label: "-24h" },
                            { delta: 24, label: "+24h" },
                          ].map(({ delta, label }) => (
                            <Button
                              key={label}
                              type="button"
                              variant="subtle"
                              size="sm"
                              disabled={pending}
                              onClick={() => {
                                const current = currentTtlHoursNum;
                                const nextVal = Math.min(8760, Math.max(1, current + delta));
                                setSessionTtlHours(String(nextVal));
                              }}
                              className="h-6 px-2 text-[11px] font-mono text-muted-foreground hover:text-foreground hover:bg-surface-hover"
                            >
                              {label}
                            </Button>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Live Effective Duration Card */}
                    <div className="border-border bg-surface-raised rounded-xl border p-4 flex flex-col justify-between space-y-3 shadow-2xs">
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="text-muted-foreground text-[11px] font-semibold tracking-wider uppercase">
                            {t("adminSettings.sessionEffectiveInfo")}
                          </span>
                          <Badge variant={sessionTtlHours.trim() === "" ? "neutral" : "info"}>
                            {sessionTtlHours.trim() === ""
                              ? (locale === "vi" ? "Mặc định hệ thống" : "System default")
                              : (locale === "vi" ? "Tùy chỉnh admin" : "Admin override")}
                          </Badge>
                        </div>
                        <div className="text-foreground text-xl font-bold tracking-tight">
                          {formatSessionDuration(currentTtlHoursNum, locale)}
                        </div>
                        <p className="text-muted-foreground text-xs leading-relaxed">
                          {t("adminSettings.sessionPolicySummary", {
                            duration: formatSessionDuration(currentTtlHoursNum, locale),
                          })}
                        </p>
                      </div>

                      <div className="border-border/60 bg-surface-sunken/60 flex items-start gap-2.5 rounded-lg border p-2.5 text-xs text-muted-foreground">
                        <ShieldCheck className="size-4 text-success shrink-0 mt-0.5" />
                        <span className="text-[11px] leading-relaxed">
                          {t("adminSettings.sessionKeepAliveNote")}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="border-border/50 border-t pt-2">
                    <p className="text-muted-foreground text-[11px] leading-relaxed">
                      {t("adminSettings.sessionLifetimeHelp")}
                    </p>
                  </div>
                </div>

                {/* Section 3: how long deleted pages wait in the Trash */}
                <div
                  id="trash-retention-settings"
                  className="border-border bg-surface-sunken/40 rounded-xl border p-5 sm:p-6 space-y-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <div className="border-primary/20 bg-primary-subtle text-primary flex size-9 items-center justify-center rounded-lg border shrink-0">
                        <Trash2 className="size-5" />
                      </div>
                      <div>
                        <h4 className="text-foreground text-sm sm:text-base font-semibold">
                          {t("adminSettings.trashRetentionTitle")}
                        </h4>
                        <p className="text-muted-foreground mt-0.5 text-xs">
                          {t("adminSettings.trashRetentionDescription")}
                        </p>
                      </div>
                    </div>
                    <Badge
                      variant={trashDays.trim() === "" ? "neutral" : "info"}
                      className="text-[11px] font-medium shadow-2xs"
                    >
                      {trashDays.trim() === ""
                        ? t("adminSettings.trashDefaultBadge")
                        : t("adminSettings.trashCustomBadge")}
                    </Badge>
                  </div>

                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground text-[11px] font-semibold tracking-wider uppercase">
                        {t("adminSettings.sessionPresets")}
                      </span>
                      {trashDays.trim() !== "" && (
                        <button
                          type="button"
                          disabled={pending}
                          onClick={() => setTrashDays("")}
                          className="text-primary hover:text-primary/80 text-xs font-medium cursor-pointer transition-colors"
                        >
                          {t("adminSettings.sessionResetDefault")}
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-6">
                      {TRASH_RETENTION_PRESETS.map((days) => {
                        const isSelected =
                          trashDays.trim() === ""
                            ? effectiveTrashDays === days
                            : trashDays.trim() === String(days);
                        return (
                          <button
                            key={days}
                            type="button"
                            disabled={pending}
                            aria-pressed={isSelected}
                            onClick={() => setTrashDays(String(days))}
                            className={cn(
                              "flex items-center justify-between gap-1.5 rounded-lg border px-3 py-2 text-left text-xs font-semibold transition-all duration-150 cursor-pointer focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                              isSelected
                                ? "border-primary ring-2 ring-primary/20 bg-surface-selected text-primary shadow-xs"
                                : "border-border bg-surface hover:border-border-strong hover:bg-surface-hover/80 text-foreground",
                            )}
                          >
                            {t("adminSettings.trashDays", { days })}
                            {isSelected ? <Check className="size-3.5 shrink-0" /> : null}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="border-border bg-surface rounded-xl border p-4 space-y-2.5">
                    <Label
                      htmlFor="trash-retention-days"
                      className="text-foreground text-xs font-semibold"
                    >
                      {t("adminSettings.trashCustomLabel")}
                    </Label>
                    <div className="relative flex max-w-xs items-center">
                      <Input
                        id="trash-retention-days"
                        type="number"
                        min={1}
                        max={3650}
                        value={trashDays}
                        onChange={(e) => setTrashDays(e.target.value)}
                        placeholder={String(effectiveTrashDays)}
                        disabled={pending}
                        aria-invalid={!trashDaysValid}
                        className="pr-14 text-sm h-9 font-medium"
                      />
                      <span className="text-muted-foreground pointer-events-none absolute right-3 text-xs font-medium">
                        {t("adminSettings.trashUnitDays")}
                      </span>
                    </div>
                    {!trashDaysValid ? (
                      <p className="text-danger text-xs" role="alert">
                        {t("adminSettings.trashInvalid")}
                      </p>
                    ) : (
                      <p className="text-muted-foreground text-[11px] leading-relaxed">
                        {t("adminSettings.trashRetentionHelp", { days: trashDaysNum })}
                      </p>
                    )}
                  </div>
                </div>

                {/* Section 4: Public / External Share Links */}
                <div
                  id="public-share-settings"
                  className="border-border bg-surface-sunken/40 rounded-xl border p-5 sm:p-6 space-y-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <div className="border-primary/20 bg-primary-subtle text-primary flex size-9 items-center justify-center rounded-lg border shrink-0">
                        <Share2 className="size-5" />
                      </div>
                      <div>
                        <h4 className="text-foreground text-sm sm:text-base font-semibold">
                          {t("adminSettings.publicSharesTitle")}
                        </h4>
                        <p className="text-muted-foreground mt-0.5 text-xs max-w-xl">
                          {t("adminSettings.publicSharesDescription")}
                        </p>
                      </div>
                    </div>
                    <Badge
                      variant={publicSharesEnabled ? "success" : "neutral"}
                      className="text-[11px] font-medium shadow-2xs"
                    >
                      {publicSharesEnabled
                        ? t("adminSettings.publicSharesEnabledBadge")
                        : t("adminSettings.publicSharesDisabledBadge")}
                    </Badge>
                  </div>

                  <div className="border-border bg-surface rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-0.5">
                      <span className="text-foreground text-xs font-semibold">
                        {t("adminSettings.publicSharesEnableLabel")}
                      </span>
                      <p className="text-muted-foreground text-[11px]">
                        {t("adminSettings.publicSharesHelp")}
                      </p>
                    </div>

                    <label
                      className={cn(
                        "border-border bg-surface has-disabled:opacity-60 flex h-8 cursor-pointer items-center gap-2 rounded-md border px-2.5 text-xs font-medium transition-colors duration-150 select-none self-start sm:self-center shrink-0",
                        "has-disabled:cursor-not-allowed",
                        "has-not-disabled:hover:bg-surface-hover has-not-disabled:hover:border-border-strong",
                      )}
                    >
                      <input
                        type="checkbox"
                        role="switch"
                        aria-checked={publicSharesEnabled}
                        aria-label={t("adminSettings.publicSharesEnableLabel")}
                        checked={publicSharesEnabled}
                        disabled={pending}
                        onChange={(event) =>
                          setPublicSharesEnabled(event.target.checked)
                        }
                        className="peer sr-only"
                      />
                      <span
                        aria-hidden
                        className="bg-border-strong peer-checked:bg-success relative h-4 w-7 shrink-0 rounded-full transition-colors duration-150"
                      >
                        <span className="bg-surface absolute top-0.5 left-0.5 size-3 rounded-full shadow-sm transition-transform duration-150 peer-checked:translate-x-3" />
                      </span>
                      <span>
                        {publicSharesEnabled
                          ? t("adminSettings.publicSharesEnabledBadge")
                          : t("adminSettings.publicSharesDisabledBadge")}
                      </span>
                    </label>
                  </div>
                </div>

                {/* Section 5: User-to-user messaging */}
                <div
                  id="chat-feature-settings"
                  className="border-border bg-surface-sunken/40 rounded-xl border p-5 sm:p-6 space-y-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <div className="border-primary/20 bg-primary-subtle text-primary flex size-9 items-center justify-center rounded-lg border shrink-0">
                        <MessageCircle className="size-5" />
                      </div>
                      <div>
                        <h4 className="text-foreground text-sm sm:text-base font-semibold">
                          {t("adminSettings.chatTitle")}
                        </h4>
                        <p className="text-muted-foreground mt-0.5 text-xs max-w-xl">
                          {t("adminSettings.chatDescription")}
                        </p>
                      </div>
                    </div>
                    <Badge
                      variant={chatEnabled ? "success" : "neutral"}
                      className="text-[11px] font-medium shadow-2xs"
                    >
                      {chatEnabled
                        ? t("adminSettings.chatEnabledBadge")
                        : t("adminSettings.chatDisabledBadge")}
                    </Badge>
                  </div>

                  <div className="border-border bg-surface rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-0.5">
                      <span className="text-foreground text-xs font-semibold">
                        {t("adminSettings.chatEnableLabel")}
                      </span>
                      <p className="text-muted-foreground text-[11px]">
                        {t("adminSettings.chatHelp")}
                      </p>
                    </div>

                    <label
                      className={cn(
                        "border-border bg-surface has-disabled:opacity-60 flex h-8 cursor-pointer items-center gap-2 rounded-md border px-2.5 text-xs font-medium transition-colors duration-150 select-none self-start sm:self-center shrink-0",
                        "has-disabled:cursor-not-allowed",
                        "has-not-disabled:hover:bg-surface-hover has-not-disabled:hover:border-border-strong",
                      )}
                    >
                      <input
                        type="checkbox"
                        role="switch"
                        aria-checked={chatEnabled}
                        aria-label={t("adminSettings.chatEnableLabel")}
                        checked={chatEnabled}
                        disabled={pending}
                        onChange={(event) =>
                          setChatEnabled(event.target.checked)
                        }
                        className="peer sr-only"
                      />
                      <span
                        aria-hidden
                        className="bg-border-strong peer-checked:bg-success relative h-4 w-7 shrink-0 rounded-full transition-colors duration-150"
                      >
                        <span className="bg-surface absolute top-0.5 left-0.5 size-3 rounded-full shadow-sm transition-transform duration-150 peer-checked:translate-x-3" />
                      </span>
                      <span>
                        {chatEnabled
                          ? t("adminSettings.chatEnabledBadge")
                          : t("adminSettings.chatDisabledBadge")}
                      </span>
                    </label>
                  </div>
                </div>

                {/* Section 4b: Real-time Collaborative Editing */}
                <div
                  id="collab-editing-settings"
                  className="border-border bg-surface-sunken/40 rounded-xl border p-5 sm:p-6 space-y-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <div className="border-primary/20 bg-primary-subtle text-primary flex size-9 items-center justify-center rounded-lg border shrink-0">
                        <Users className="size-5" />
                      </div>
                      <div>
                        <h4 className="text-foreground text-sm sm:text-base font-semibold">
                          {t("adminSettings.collabTitle")}
                        </h4>
                        <p className="text-muted-foreground mt-0.5 text-xs max-w-xl">
                          {t("adminSettings.collabDescription")}
                        </p>
                      </div>
                    </div>
                    <Badge
                      variant={collabEnabled ? "success" : "neutral"}
                      className="text-[11px] font-medium shadow-2xs"
                    >
                      {collabEnabled
                        ? t("adminSettings.collabEnabledBadge")
                        : t("adminSettings.collabDisabledBadge")}
                    </Badge>
                  </div>

                  <div className="border-border bg-surface rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-0.5">
                      <span className="text-foreground text-xs font-semibold">
                        {t("adminSettings.collabEnableLabel")}
                      </span>
                      <p className="text-muted-foreground text-[11px]">
                        {t("adminSettings.collabHelp")}
                      </p>
                    </div>

                    <label
                      className={cn(
                        "border-border bg-surface has-disabled:opacity-60 flex h-8 cursor-pointer items-center gap-2 rounded-md border px-2.5 text-xs font-medium transition-colors duration-150 select-none self-start sm:self-center shrink-0",
                        "has-disabled:cursor-not-allowed",
                        "has-not-disabled:hover:bg-surface-hover has-not-disabled:hover:border-border-strong",
                      )}
                    >
                      <input
                        type="checkbox"
                        role="switch"
                        aria-checked={collabEnabled}
                        aria-label={t("adminSettings.collabEnableLabel")}
                        checked={collabEnabled}
                        disabled={pending}
                        onChange={(event) =>
                          setCollabEnabled(event.target.checked)
                        }
                        className="peer sr-only"
                      />
                      <span
                        aria-hidden
                        className="bg-border-strong peer-checked:bg-success relative h-4 w-7 shrink-0 rounded-full transition-colors duration-150"
                      >
                        <span className="bg-surface absolute top-0.5 left-0.5 size-3 rounded-full shadow-sm transition-transform duration-150 peer-checked:translate-x-3" />
                      </span>
                      <span>
                        {collabEnabled
                          ? t("adminSettings.collabEnabledBadge")
                          : t("adminSettings.collabDisabledBadge")}
                      </span>
                    </label>
                  </div>
                </div>

                {/* Section 5: Two-factor authentication policy */}
                <div
                  id="two-factor-policy-settings"
                  className="border-border bg-surface-sunken/40 rounded-xl border p-5 sm:p-6 space-y-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <div className="border-primary/20 bg-primary-subtle text-primary flex size-9 items-center justify-center rounded-lg border shrink-0">
                        <ShieldCheck className="size-5" />
                      </div>
                      <div>
                        <h4 className="text-foreground text-sm sm:text-base font-semibold">
                          {t("adminSettings.twoFactorPolicyTitle")}
                        </h4>
                        <p className="text-muted-foreground mt-0.5 text-xs max-w-xl">
                          {t("adminSettings.twoFactorPolicyDescription")}
                        </p>
                      </div>
                    </div>
                    <Badge
                      variant={require2faMode === "off" ? "neutral" : "info"}
                      className="text-[11px] font-medium shadow-2xs"
                    >
                      {require2faMode === "all"
                        ? t("adminSettings.twoFactorPolicyAllBadge")
                        : require2faMode === "admins"
                          ? t("adminSettings.twoFactorPolicyAdminsBadge")
                          : t("adminSettings.twoFactorPolicyOffBadge")}
                    </Badge>
                  </div>

                  <div
                    role="radiogroup"
                    aria-label={t("adminSettings.twoFactorPolicyTitle")}
                    className="grid gap-2.5 sm:grid-cols-3"
                  >
                    {(
                      [
                        {
                          value: "off",
                          title: t("adminSettings.twoFactorPolicyOffTitle"),
                          desc: t("adminSettings.twoFactorPolicyOffDesc"),
                        },
                        {
                          value: "admins",
                          title: t("adminSettings.twoFactorPolicyAdminsTitle"),
                          desc: t("adminSettings.twoFactorPolicyAdminsDesc"),
                        },
                        {
                          value: "all",
                          title: t("adminSettings.twoFactorPolicyAllTitle"),
                          desc: t("adminSettings.twoFactorPolicyAllDesc"),
                        },
                      ] as const
                    ).map((option) => {
                      const selected = require2faMode === option.value;
                      return (
                        <label
                          key={option.value}
                          className={cn(
                            "border-border bg-surface flex cursor-pointer items-start gap-2.5 rounded-xl border p-3.5 transition-colors duration-150",
                            "hover:border-border-strong hover:bg-surface-hover",
                            "has-focus-visible:ring-ring has-focus-visible:ring-2 has-focus-visible:ring-offset-2",
                            selected && "border-primary bg-primary-subtle/40 hover:bg-primary-subtle/60",
                            pending && "cursor-not-allowed opacity-60",
                          )}
                        >
                          <input
                            type="radio"
                            name="require_2fa_mode"
                            value={option.value}
                            checked={selected}
                            disabled={pending}
                            onChange={() => setRequire2faMode(option.value)}
                            className="accent-primary mt-0.5 size-4 shrink-0 cursor-pointer"
                          />
                          <div className="min-w-0 space-y-0.5">
                            <span className="text-foreground block text-xs font-semibold">
                              {option.title}
                            </span>
                            <span className="text-muted-foreground block text-[11px] leading-relaxed">
                              {option.desc}
                            </span>
                          </div>
                        </label>
                      );
                    })}
                  </div>

                  <div className="border-border bg-surface flex items-start gap-2 rounded-lg border px-3.5 py-2.5 text-xs text-muted-foreground">
                    <Info className="text-primary mt-0.5 size-3.5 shrink-0" aria-hidden />
                    <span>{t("adminSettings.twoFactorPolicyBootstrapNote")}</span>
                  </div>
                </div>
              </div>
            </section>

            {/* Card 3: Sidebar Access Matrix */}
            <section
              id="sidebar-settings"
              role="tabpanel"
              className={cn(
                activeTab !== "sidebar" && "hidden",
              )}
            >
              {/* Sticky Header with Action & Save Buttons */}
              <div className="border-border bg-surface/98 backdrop-blur-md sticky top-[calc(var(--wh-topbar-height)+var(--wh-banner-height,0px))] z-20 flex flex-wrap items-center justify-between gap-3 border-b py-3.5 transition-all">
                <div className="flex items-center gap-2.5">
                  <ShieldCheck className="text-primary size-5 shrink-0" />
                  <div>
                    <h3 className="text-foreground font-semibold text-sm sm:text-base">
                      {locale === "vi" ? "Ma trận phân quyền thanh bên" : "Sidebar Access Matrix"}
                    </h3>
                    <p className="text-muted-foreground mt-0.5 text-xs hidden sm:block">
                      {locale === "vi"
                        ? "Kiểm soát các mục và phân vùng điều hướng hiển thị trên thanh bên cho từng vai trò người dùng."
                        : "Determine which user roles see specific application navigation links and sidebar sections."}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="text-xs h-8"
                    disabled={pending || !isSidebarChanged}
                    onClick={() => {
                      setSidebarPermissions({
                        home: ["admin", "member"],
                        spaces: settings.effective.sidebar_permissions?.spaces ?? ["admin", "member"],
                        favorites: settings.effective.sidebar_permissions?.favorites ?? ["admin", "member"],
                        pinned: settings.effective.sidebar_permissions?.pinned ?? ["admin", "member"],
                        settings: settings.effective.sidebar_permissions?.settings ?? ["admin"],
                        backups: settings.effective.sidebar_permissions?.backups ?? ["admin"],
                      });
                    }}
                  >
                    <RotateCcw className="size-3.5" />
                    {locale === "vi" ? "Đặt lại phân quyền" : "Reset Sidebar"}
                  </Button>
                  <Button
                    type="submit"
                    variant="primary"
                    size="sm"
                    className="text-xs h-8 font-semibold shadow-xs gap-1.5"
                    disabled={pending || !isSidebarChanged}
                  >
                    {pending ? (
                      <>
                        <Loader2 className="size-3.5 animate-spin" />
                        {locale === "vi" ? "Đang lưu..." : "Saving..."}
                      </>
                    ) : (
                      <>
                        <Check className="size-3.5" />
                        {locale === "vi" ? "Lưu cấu hình thanh bên" : "Save Sidebar"}
                      </>
                    )}
                  </Button>
                </div>
              </div>

              <div className="pt-6 space-y-6">
                <div className="border-border bg-surface rounded-xl border divide-y divide-border overflow-hidden shadow-sm">
                  {/* Table Column Headers */}
                  <div className="bg-surface-sunken/80 px-4 sm:px-5 py-2.5 flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    <span>{locale === "vi" ? "Mục & Phân vùng điều hướng" : "Navigation Item & Section"}</span>
                    <div className="flex gap-8 sm:gap-12 pr-2 sm:pr-4">
                      {ROLE_OPTIONS.map((r) => (
                        <div key={r.value} className="w-20 sm:w-24 text-center">
                          <span className="block font-semibold text-foreground text-xs">
                            {locale === "vi" ? r.labelVi : r.labelEn}
                          </span>
                          <span className="block text-[10px] font-normal text-muted-foreground capitalize">
                            {locale === "vi" ? r.badgeVi : r.badgeEn}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Groups */}
                  {NAVIGATION_GROUPS.map((group) => {
                    const GroupIcon = group.icon;
                    return (
                      <div key={group.sectionEn} className="divide-y divide-border/60">
                        {/* Section Title Header */}
                        <div className="bg-surface-sunken/40 px-4 sm:px-5 py-2 flex items-center justify-between gap-3">
                          <span className="text-[11px] font-semibold tracking-wider uppercase text-primary/90 flex items-center gap-1.5">
                            <GroupIcon className="size-3.5" />
                            {locale === "vi" ? group.sectionVi : group.sectionEn}
                          </span>
                          <span className="text-[10px] text-muted-foreground shrink-0">
                            {group.items.length} {locale === "vi" ? "mục" : "items"}
                          </span>
                        </div>

                        {/* Items in Group */}
                        {group.items.map((item) => {
                          const allowedRoles = sidebarPermissions[item.key]!; // the state sets every item
                          const Icon = item.icon;
                          const isAllRoles = ROLE_OPTIONS.every((r) => allowedRoles.includes(r.value));
                          const isAdminOnly = allowedRoles.length === 1 && allowedRoles.includes("admin");
                          const isHidden = allowedRoles.length === 0;

                          return (
                            <div
                              key={item.key}
                              className="hover:bg-surface-hover/50 flex items-center justify-between px-4 sm:px-5 py-3 transition-colors gap-4"
                            >
                              <div className="flex items-start gap-3 min-w-0">
                                <div className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-border/80 bg-surface text-muted-foreground shadow-2xs mt-0.5">
                                  <Icon className="size-4" />
                                </div>
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <p className="text-foreground font-medium text-sm">
                                      {locale === "vi" ? item.labelVi : item.labelEn}
                                    </p>
                                    {item.fixed ? (
                                      <Badge variant="neutral" className="text-[10px] px-1.5 py-0 h-4.5 gap-1 font-normal">
                                        <Lock className="size-2.5" />
                                        {locale === "vi" ? "Chỉ Admin" : "Admin only"}
                                      </Badge>
                                    ) : item.alwaysOn ? (
                                      <Badge variant="neutral" className="text-[10px] px-1.5 py-0 h-4.5 gap-1 font-normal text-muted-foreground">
                                        <Lock className="size-2.5" />
                                        {locale === "vi" ? "Luôn hiển thị" : "Always visible"}
                                      </Badge>
                                    ) : isHidden ? (
                                      <Badge variant="danger" className="text-[10px] px-1.5 py-0 h-4.5 gap-1 font-normal">
                                        <EyeOff className="size-2.5" />
                                        {locale === "vi" ? "Ẩn với mọi vai trò" : "Hidden from everyone"}
                                      </Badge>
                                    ) : isAllRoles ? (
                                      <Badge variant="neutral" className="text-[10px] px-1.5 py-0 h-4.5 gap-1 font-normal text-muted-foreground">
                                        <Check className="size-2.5 text-success" />
                                        {locale === "vi" ? "Tất cả vai trò" : "All roles"}
                                      </Badge>
                                    ) : isAdminOnly ? (
                                      <Badge variant="neutral" className="text-[10px] px-1.5 py-0 h-4.5 gap-1 font-normal text-warning">
                                        <Lock className="size-2.5" />
                                        {locale === "vi" ? "Chỉ Admin" : "Admin only"}
                                      </Badge>
                                    ) : null}
                                  </div>
                                  <p className="text-muted-foreground text-xs line-clamp-1 mt-0.5">
                                    {locale === "vi" ? item.descVi : item.descEn}
                                  </p>
                                </div>
                              </div>

                              <div className="flex gap-8 sm:gap-12 pr-2 sm:pr-4 shrink-0">
                                {ROLE_OPTIONS.map((role) => {
                                  const checked = allowedRoles.includes(role.value);
                                  const disabled = item.fixed || item.alwaysOn || pending;

                                  const tooltip = item.fixed
                                    ? locale === "vi"
                                      ? "Khu vực quản trị chỉ dành riêng cho tài khoản Quản trị viên."
                                      : "Administrative navigation is restricted to administrators."
                                    : item.alwaysOn
                                      ? locale === "vi"
                                        ? "Trang chủ luôn hiển thị cho mọi người dùng và không thể ẩn."
                                        : "Home is always visible to every user and cannot be hidden."
                                      : isHidden
                                        ? locale === "vi"
                                          ? "Không vai trò nào được phép truy cập - mục này đang bị ẩn khỏi thanh bên với tất cả mọi người."
                                          : "No role can access this - it is currently hidden from the sidebar for everyone."
                                        : undefined;

                                  return (
                                    <label
                                      key={role.value}
                                      className="flex w-20 sm:w-24 cursor-pointer justify-center items-center py-1"
                                      title={tooltip}
                                    >
                                      <input
                                        type="checkbox"
                                        checked={checked}
                                        disabled={disabled}
                                        onChange={(event) =>
                                          toggleNavigationRole(
                                            item.key,
                                            role.value,
                                            event.target.checked,
                                          )
                                        }
                                        aria-label={`${role.labelEn} can access ${item.labelEn}`}
                                        className="accent-primary focus-visible:ring-ring border-border size-4.5 cursor-pointer rounded transition-all focus-visible:ring-2 focus-visible:ring-offset-1 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40"
                                      />
                                    </label>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>

                {/* Security Reassurance Banner */}
                <div className="flex items-start gap-3 rounded-xl border border-border/80 bg-surface-sunken/40 p-4 shadow-2xs">
                  <div className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-border/60 bg-surface text-muted-foreground shadow-2xs">
                    <ShieldCheck className="size-4 text-primary" />
                  </div>
                  <div className="space-y-1 text-xs">
                    <p className="font-medium text-foreground">
                      {locale === "vi" ? "Chính sách bảo mật & Quyền riêng tư" : "Security Policy & Space Isolation"}
                    </p>
                    <p className="text-muted-foreground leading-relaxed text-[11px]">
                      {locale === "vi"
                        ? "Quyền truy cập không gian và quyền riêng tư của tài liệu vẫn được bảo vệ nghiêm ngặt theo danh sách thành viên của từng không gian, độc lập với việc lối tắt có hiển thị trên thanh bên hay không."
                        : "Space permissions and page privacy remain strictly protected by space membership rules regardless of whether navigation shortcuts are shown or hidden on the sidebar."}
                    </p>
                  </div>
                </div>
              </div>
            </section>

            {/* Card 4: System Announcement Banner */}
            <section
              id="announcement-settings"
              role="tabpanel"
              className={cn(activeTab !== "announcement" && "hidden")}
            >
              {/* Sticky Header with Toggle Switch, Clear & Save Buttons */}
              <div className="border-border bg-surface/98 backdrop-blur-md sticky top-[calc(var(--wh-topbar-height)+var(--wh-banner-height,0px))] z-20 flex flex-wrap items-center justify-between gap-3 border-b py-3.5 transition-all">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Volume2 className="text-primary size-5 shrink-0" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-foreground font-semibold text-sm sm:text-base">
                        {locale === "vi"
                          ? "Thông báo hệ thống"
                          : "System Announcement"}
                      </h3>
                      {(() => {
                        const now = Date.now();
                        const startMs = draftStartsIso
                          ? Date.parse(draftStartsIso)
                          : null;
                        const endMs = draftExpiresIso
                          ? Date.parse(draftExpiresIso)
                          : null;
                        if (!announcementEnabled) {
                          return (
                            <Badge variant="neutral" className="text-[11px]">
                              {locale === "vi" ? "Đang tắt" : "Disabled"}
                            </Badge>
                          );
                        }
                        if (endMs && now >= endMs) {
                          return (
                            <Badge variant="warning" className="text-[11px]">
                              {locale === "vi" ? "Đã hết hạn" : "Expired"}
                            </Badge>
                          );
                        }
                        if (startMs && now < startMs) {
                          return (
                            <Badge variant="info" className="text-[11px]">
                              {locale === "vi" ? "Đã lên lịch" : "Scheduled"}
                            </Badge>
                          );
                        }
                        return (
                          <Badge variant="success" className="text-[11px]">
                            {locale === "vi" ? "Đang hiển thị" : "Active"}
                          </Badge>
                        );
                      })()}
                    </div>
                    <p className="text-muted-foreground mt-0.5 text-xs hidden sm:block">
                      {locale === "vi"
                        ? "Treo thông báo ở trên cùng màn hình (lịch release, bảo trì, liên hệ Admin...)."
                        : "Pin a rich-text announcement banner across the top of the workspace."}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {/* Unified Toggle Switch (matches backup-panel.tsx) */}
                  <label
                    className={cn(
                      "border-border bg-surface has-disabled:opacity-60 flex h-8 cursor-pointer items-center gap-2 rounded-md border px-2.5 text-xs font-medium transition-colors duration-150 select-none",
                      "has-disabled:cursor-not-allowed",
                      "has-not-disabled:hover:bg-surface-hover has-not-disabled:hover:border-border-strong",
                    )}
                  >
                    <input
                      type="checkbox"
                      role="switch"
                      aria-checked={announcementEnabled}
                      aria-label={
                        locale === "vi"
                          ? "Bật thông báo hệ thống"
                          : "Enable system announcement"
                      }
                      checked={announcementEnabled}
                      disabled={pending}
                      onChange={(event) =>
                        setAnnouncementEnabled(event.target.checked)
                      }
                      className="peer sr-only"
                    />
                    <span
                      aria-hidden
                      className="bg-border-strong peer-checked:bg-success relative h-4 w-7 shrink-0 rounded-full transition-colors duration-150"
                    >
                      <span className="bg-surface absolute top-0.5 left-0.5 size-3 rounded-full shadow-sm transition-transform duration-150 peer-checked:translate-x-3" />
                    </span>
                    <span>
                      {announcementEnabled
                        ? locale === "vi"
                          ? "Đang bật"
                          : "Enabled"
                        : locale === "vi"
                          ? "Đang tắt"
                          : "Disabled"}
                    </span>
                  </label>

                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="text-xs h-8"
                    disabled={
                      pending ||
                      (!isAnnouncementChanged &&
                        !announcementEnabled &&
                        !announcementTitle.trim() &&
                        !announcementContentHtml.trim())
                    }
                    onClick={() => {
                      setAnnouncementEnabled(false);
                      setAnnouncementLevel("info");
                      setAnnouncementTitle("");
                      setAnnouncementContentHtml("");
                      setAnnouncementStartsAt("");
                      setAnnouncementExpiresAt("");
                      setAnnouncementDismissible(true);
                      setAnnouncementShowOnLogin(true);
                      setAnnouncementEditorKey((k) => k + 1);
                    }}
                  >
                    <RotateCcw className="size-3.5" />
                    {locale === "vi" ? "Đặt lại" : "Clear"}
                  </Button>
                  <Button
                    type="submit"
                    variant="primary"
                    size="sm"
                    className="text-xs h-8 font-semibold shadow-xs gap-1.5"
                    disabled={
                      pending ||
                      !isAnnouncementChanged ||
                      !announcementScheduleValid
                    }
                  >
                    {pending ? (
                      <>
                        <Loader2 className="size-3.5 animate-spin" />
                        {locale === "vi" ? "Đang lưu..." : "Saving..."}
                      </>
                    ) : (
                      <>
                        <Check className="size-3.5" />
                        {locale === "vi" ? "Lưu thông báo" : "Save"}
                      </>
                    )}
                  </Button>
                </div>
              </div>

              <div className="pt-5">
                <div className="border-border bg-surface divide-border divide-y overflow-hidden rounded-xl border shadow-2xs">
                  {/* 1. Compact Live Banner Preview Bar (always looks like a real top bar, never a dashed file box) */}
                  <div className="bg-surface-sunken/50 p-3 sm:px-4">
                    <div className="mb-1.5 flex items-center justify-between">
                      <span className="text-muted-foreground text-[10px] font-semibold tracking-wider uppercase">
                        {locale === "vi" ? "Xem trước thanh thông báo" : "Live Banner Preview"}
                      </span>
                      <span className="text-muted-foreground text-[11px]">
                        {announcementEnabled
                          ? locale === "vi"
                            ? "Hiển thị ở trên cùng màn hình"
                            : "Pinned to top of screen"
                          : locale === "vi"
                            ? "Đang tắt — bật công tắc phía trên để xuất bản"
                            : "Currently disabled — toggle on above to publish"}
                      </span>
                    </div>
                    <div className="border-border overflow-hidden rounded-lg border shadow-2xs">
                      <SystemAnnouncementBanner
                        announcement={draftAnnouncement}
                        previewMode
                        className="border-b-0"
                      />
                    </div>
                  </div>

                  {/* 2. Headline + Tone + Rich Text Composer */}
                  <div className="p-4 sm:p-5 space-y-4">
                    {/* Headline Input */}
                    <div className="space-y-1.5">
                      <Label
                        htmlFor="announcement-title"
                        className="text-foreground text-xs font-semibold block"
                      >
                        {locale === "vi"
                          ? "Tiêu đề ngắn (Tùy chọn)"
                          : "Headline / Title (Optional)"}
                      </Label>
                      <Input
                        id="announcement-title"
                        value={announcementTitle}
                        onChange={(e) => setAnnouncementTitle(e.target.value)}
                        placeholder={
                          locale === "vi"
                            ? "VD: Lịch Release v2.5 & Đầu mối liên hệ Admin"
                            : "e.g. Scheduled Release v2.5 & Admin Contact"
                        }
                        maxLength={255}
                        disabled={pending}
                        className="h-9 text-sm"
                      />
                    </div>

                    {/* Banner Tone Picker (between headline and message) */}
                    <div className="space-y-1.5">
                      <Label className="text-foreground text-xs font-semibold block">
                        {locale === "vi" ? "Mức độ / Màu sắc" : "Banner Tone"}
                      </Label>
                      <div
                        role="radiogroup"
                        aria-label={locale === "vi" ? "Mức độ thông báo" : "Banner tone"}
                        className="border-border bg-surface-sunken inline-flex flex-wrap items-center gap-1 rounded-lg border p-1"
                      >
                        {ANNOUNCEMENT_LEVEL_OPTIONS.map((opt) => {
                          const IconComp = opt.icon;
                          const selected = announcementLevel === opt.value;
                          return (
                            <button
                              key={opt.value}
                              type="button"
                              role="radio"
                              aria-checked={selected}
                              onClick={() => setAnnouncementLevel(opt.value)}
                              title={locale === "vi" ? opt.descVi : opt.descEn}
                              className={cn(
                                "focus-visible:ring-ring inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none",
                                selected
                                  ? "bg-surface text-foreground font-semibold shadow-2xs"
                                  : "text-muted-foreground hover:text-foreground hover:bg-surface/60",
                              )}
                            >
                              <IconComp className={cn("size-3.5 shrink-0", opt.toneClass)} />
                              <span>{locale === "vi" ? opt.labelVi : opt.labelEn}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Rich Text Content Editor */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <Label className="text-foreground text-xs font-semibold">
                          {locale === "vi"
                            ? "Nội dung thông báo"
                            : "Announcement Message"}
                        </Label>
                        <span className="text-muted-foreground text-[11px]">
                          {locale === "vi"
                            ? "Hỗ trợ định dạng in đậm, màu chữ, liên kết, danh sách..."
                            : "Supports bold, colors, links, lists, inline code..."}
                        </span>
                      </div>
                      <div className="wikihub-announcement-editor min-w-0">
                        {activeTab === "announcement" ? (
                          <RichTextEditor
                            key={announcementEditorKey}
                            content={announcementContentHtml}
                            onChange={setAnnouncementContentHtml}
                          />
                        ) : null}
                      </div>
                    </div>
                  </div>

                  {/* 3. Compact Schedule & Display Toggles Footer */}
                  <div className="bg-surface-sunken/35 p-4 sm:p-5 space-y-4">
                    {/* Schedule Row */}
                    <div className="space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                          <Calendar className="text-primary size-3.5 shrink-0" />
                          <span>
                            {locale === "vi"
                              ? "Thời gian hiển thị"
                              : "Display Schedule"}
                          </span>
                        </div>

                        {/* Quick Duration Chips */}
                        <div className="flex flex-wrap items-center gap-1">
                          {ANNOUNCEMENT_DURATION_PRESETS.map((preset) => {
                            const isUnlimitedSelected =
                              preset.hours === null && !announcementExpiresAt;
                            return (
                              <button
                                key={String(preset.hours)}
                                type="button"
                                disabled={pending}
                                onClick={() =>
                                  applyAnnouncementDurationPreset(preset.hours)
                                }
                                className={cn(
                                  "focus-visible:ring-ring cursor-pointer rounded-md border px-2 py-1 text-[11px] font-medium transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none",
                                  isUnlimitedSelected
                                    ? "border-primary bg-surface-selected text-primary font-semibold"
                                    : "border-border bg-surface text-muted-foreground hover:border-border-strong hover:text-foreground hover:bg-surface-hover",
                                )}
                              >
                                {locale === "vi" ? preset.labelVi : preset.labelEn}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="grid gap-3 sm:grid-cols-2">
                        <div className="space-y-1">
                          <div className="flex items-center justify-between">
                            <Label
                              htmlFor="announcement-starts-at"
                              className="text-muted-foreground text-[11px] font-medium"
                            >
                              {locale === "vi"
                                ? "Bắt đầu hiển thị (Tùy chọn)"
                                : "Start time (Optional)"}
                            </Label>
                            {announcementStartsAt ? (
                              <button
                                type="button"
                                onClick={() => setAnnouncementStartsAt("")}
                                className="text-primary hover:text-primary/80 cursor-pointer text-[11px] font-medium"
                              >
                                {locale === "vi" ? "Hiển thị ngay" : "Now"}
                              </button>
                            ) : null}
                          </div>
                          <Input
                            id="announcement-starts-at"
                            type="datetime-local"
                            value={announcementStartsAt}
                            onChange={(e) => setAnnouncementStartsAt(e.target.value)}
                            disabled={pending}
                            className="bg-surface h-8 text-xs"
                          />
                        </div>

                        <div className="space-y-1">
                          <div className="flex items-center justify-between">
                            <Label
                              htmlFor="announcement-expires-at"
                              className="text-muted-foreground text-[11px] font-medium"
                            >
                              {locale === "vi"
                                ? "Tự động gỡ lúc (Tùy chọn)"
                                : "End / Expiry time (Optional)"}
                            </Label>
                            {announcementExpiresAt ? (
                              <button
                                type="button"
                                onClick={() => setAnnouncementExpiresAt("")}
                                className="text-primary hover:text-primary/80 cursor-pointer text-[11px] font-medium"
                              >
                                {locale === "vi" ? "Xóa hạn" : "Clear"}
                              </button>
                            ) : null}
                          </div>
                          <Input
                            id="announcement-expires-at"
                            type="datetime-local"
                            value={announcementExpiresAt}
                            onChange={(e) => setAnnouncementExpiresAt(e.target.value)}
                            disabled={pending}
                            aria-invalid={!announcementScheduleValid}
                            className="bg-surface h-8 text-xs"
                          />
                        </div>
                      </div>

                      {!announcementScheduleValid ? (
                        <p className="text-danger text-xs font-medium" role="alert">
                          {locale === "vi"
                            ? "Thời gian kết thúc phải sau thời gian bắt đầu."
                            : "Expiry time must be after the start time."}
                        </p>
                      ) : null}
                    </div>

                    {/* Behaviour Toggle Switches Row */}
                    <div className="border-border/60 flex flex-wrap items-center gap-x-6 gap-y-2.5 border-t pt-3.5">
                      <label className="flex cursor-pointer items-center gap-2.5 text-xs select-none">
                        <input
                          type="checkbox"
                          role="switch"
                          aria-checked={announcementDismissible}
                          checked={announcementDismissible}
                          disabled={pending}
                          onChange={(e) =>
                            setAnnouncementDismissible(e.target.checked)
                          }
                          className="peer sr-only"
                        />
                        <span
                          aria-hidden
                          className="bg-border-strong peer-checked:bg-primary relative h-4 w-7 shrink-0 rounded-full transition-colors duration-150"
                        >
                          <span className="bg-surface absolute top-0.5 left-0.5 size-3 rounded-full shadow-sm transition-transform duration-150 peer-checked:translate-x-3" />
                        </span>
                        <span className="text-foreground font-medium">
                          {locale === "vi"
                            ? "Cho phép người dùng đóng (X)"
                            : "Allow users to dismiss (X)"}
                        </span>
                      </label>

                      <label className="flex cursor-pointer items-center gap-2.5 text-xs select-none">
                        <input
                          type="checkbox"
                          role="switch"
                          aria-checked={announcementShowOnLogin}
                          checked={announcementShowOnLogin}
                          disabled={pending}
                          onChange={(e) =>
                            setAnnouncementShowOnLogin(e.target.checked)
                          }
                          className="peer sr-only"
                        />
                        <span
                          aria-hidden
                          className="bg-border-strong peer-checked:bg-primary relative h-4 w-7 shrink-0 rounded-full transition-colors duration-150"
                        >
                          <span className="bg-surface absolute top-0.5 left-0.5 size-3 rounded-full shadow-sm transition-transform duration-150 peer-checked:translate-x-3" />
                        </span>
                        <span className="text-foreground font-medium">
                          {locale === "vi"
                            ? "Hiển thị cả trên trang Đăng nhập (/login)"
                            : "Also show on Sign-in page (/login)"}
                        </span>
                      </label>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* Card 5: Sign-in page (left showcase panel) */}
            <section
              id="login-settings"
              role="tabpanel"
              className={cn(activeTab !== "login" && "hidden")}
            >
              {/* Mounted only while open: its preview is heavy and the form state lives here. */}
              {activeTab === "login" ? (
                <LoginPanelSettings
                  value={loginPanel}
                  onChange={setLoginPanel}
                  imageUrl={loginImageUrl}
                  onImageUrlChange={setLoginImageUrl}
                  hasUploadedImage={loginImageUrl !== null}
                  siteName={siteName.trim() || settings.effective.site_name}
                  themeColor={effectiveDraftColor}
                  pending={pending}
                  dirty={loginPanelChanged}
                />
              ) : null}
            </section>

            {/* Error alert */}
            {activeTab === "seasonal" ? (
              <section className="space-y-6">
                <SeasonalThemeSettingsPanel
                  value={seasonalTheme}
                  onChange={setSeasonalTheme}
                  onCommit={(next) => void commitSeasonal(next)}
                  onResetDefaults={() => {
                    void save({ seasonal_theme: null });
                  }}
                  pending={pending}
                  loginPanel={loginPanel}
                  loginImageUrl={loginImageUrl}
                />
              </section>
            ) : null}

            {/* Saved through its own endpoint and button, not this form's submit. */}
            {activeTab === "nas" ? (
              <section role="tabpanel" aria-label="NAS sharing">
                <NasAdminSettings />
              </section>
            ) : null}

            {error ? (
              <p
                role="alert"
                className="border-danger/30 bg-danger/10 text-danger rounded-lg border px-4 py-2.5 text-xs font-medium"
              >
                {error}
              </p>
            ) : null}

            {settings.updated_at ? (
              <div className="flex items-center justify-between px-1 text-muted-foreground text-[11px]">
                <p suppressHydrationWarning>
                  Last changed{" "}
                  <span suppressHydrationWarning>
                    {new Date(settings.updated_at).toLocaleString()}
                  </span>
                  {settings.updated_by_username
                    ? ` by ${settings.updated_by_username}`
                    : ""}
                </p>
              </div>
            ) : null}
          </div>
        </div>
      </form>

      {/* Interactive Theme & Typography Preview Modal */}
      <Dialog open={previewModalOpen} onOpenChange={setPreviewModalOpen}>
        <DialogContent
          title="Theme & Branding Live Preview"
          description="Interactive workspace simulation using your selected brand palette, logo, and typography."
          className="max-w-5xl h-[92vh] flex flex-col p-5 gap-3.5 overflow-hidden"
        >
          {/* Quick Controls Bar under description */}
          <div className="flex flex-wrap items-center justify-between gap-2 shrink-0 bg-surface-sunken/50 px-2.5 py-1.5 rounded-lg border border-border/70">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              {/* Real-time Theme Color Switcher inside Preview */}
              <div className="flex items-center gap-1">
                <Palette className="size-3.5 text-primary shrink-0" />
                <span className="text-muted-foreground text-[11px] font-medium">Color:</span>
                <Select
                  value={isCustomHex ? "custom" : themeColor}
                  onValueChange={(val) => {
                    if (val === "custom") {
                      setIsCustomHex(true);
                    } else {
                      setIsCustomHex(false);
                      setThemeColor(val);
                    }
                  }}
                >
                  <SelectTrigger className="h-7 text-xs w-32 bg-surface px-2">
                    <SelectValue>
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span
                          className="size-2.5 rounded-full shrink-0 shadow-2xs"
                          style={{ backgroundColor: previewPalette[500] }}
                        />
                        <span className="truncate">
                          {isCustomHex
                            ? `Custom (${customHex})`
                            : THEME_COLOR_PRESETS.find((p) => p.id === themeColor)?.name.replace("Green", "").replace("Rose", "").trim() ?? "Blue"}
                        </span>
                      </div>
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent className="w-48">
                    {THEME_COLOR_PRESETS.map((preset) => (
                      <SelectItem key={preset.id} value={preset.id}>
                        <div className="flex items-center gap-2 py-0.5">
                          <span
                            className="size-3 rounded-full shrink-0 shadow-2xs"
                            style={{ backgroundColor: preset.primary }}
                          />
                          <span className="text-xs">{preset.name}</span>
                        </div>
                      </SelectItem>
                    ))}
                    {isCustomHex && (
                      <SelectItem value="custom">
                        <div className="flex items-center gap-2 py-0.5">
                          <span
                            className="size-3 rounded-full shrink-0 shadow-2xs"
                            style={{ backgroundColor: customHex }}
                          />
                          <span className="text-xs">Custom ({customHex})</span>
                        </div>
                      </SelectItem>
                    )}
                  </SelectContent>
                </Select>
              </div>

              {/* Real-time Logo Icon Switcher inside Preview */}
              <div className="flex items-center gap-1 pl-2 border-l border-border/70">
                <span className="text-muted-foreground text-[11px] font-medium">Icon:</span>
                <Select value={logoIcon} onValueChange={setLogoIcon}>
                  <SelectTrigger className="h-7 text-xs w-32 bg-surface px-2">
                    <SelectValue>
                      {(() => {
                        const IconComp = LOGO_ICON_MAP[logoIcon] || Layers;
                        const iconPreset = LOGO_ICON_PRESETS.find((p) => p.id === logoIcon);
                        return (
                          <div className="flex items-center gap-1.5 min-w-0">
                            <div
                              className="size-3.5 rounded flex items-center justify-center text-white shrink-0 shadow-2xs"
                              style={{ backgroundColor: previewPalette[600] }}
                            >
                              <IconComp className="size-2.5 stroke-[2.4]" />
                            </div>
                            <span className="truncate">
                              {iconPreset?.name.replace("Knowledge ", "").replace("Stacked ", "").replace("Feather ", "").replace("Academy ", "").replace("Tech ", "").trim() ?? "Icon"}
                            </span>
                          </div>
                        );
                      })()}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent className="w-52">
                    {LOGO_ICON_PRESETS.map((iconPreset) => {
                      const IconComp = LOGO_ICON_MAP[iconPreset.id]!;
                      return (
                        <SelectItem key={iconPreset.id} value={iconPreset.id}>
                          <div className="flex items-center gap-2 py-0.5">
                            <div
                              className="size-5 rounded flex items-center justify-center text-white shrink-0 shadow-2xs"
                              style={{ backgroundColor: previewPalette[600] }}
                            >
                              <IconComp className="size-3 stroke-[2.4]" />
                            </div>
                            <span className="text-xs">{iconPreset.name}</span>
                          </div>
                        </SelectItem>
                      );
                    })}
                  </SelectContent>
                </Select>
              </div>

              {/* Real-time Font Family Switcher inside Preview */}
              <div className="flex items-center gap-1 pl-2 border-l border-border/70">
                <Type className="size-3.5 text-primary shrink-0" />
                <span className="text-muted-foreground text-[11px] font-medium">Font:</span>
                <Select value={defaultFont} onValueChange={setDefaultFont}>
                  <SelectTrigger className="h-7 text-xs w-32 bg-surface px-2">
                    <SelectValue>{getFontPreset(defaultFont).name}</SelectValue>
                  </SelectTrigger>
                  <SelectContent className="w-64">
                    {FONT_PRESETS.map((preset) => (
                      <SelectItem key={preset.id} value={preset.id}>
                        <div className="flex items-center justify-between gap-3 py-0.5 w-full">
                          <span className="text-xs whitespace-nowrap" style={{ fontFamily: preset.cssFamily }}>
                            {preset.name}
                          </span>
                          <span className="text-[10px] text-muted-foreground whitespace-nowrap shrink-0">
                            {preset.category}
                          </span>
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="text-xs h-7 gap-1.5"
                onClick={() => setPreviewDarkMode((prev) => !prev)}
              >
                {previewDarkMode ? (
                  <>
                    <Sun className="size-3.5 text-amber-500" />
                    Light Preview
                  </>
                ) : (
                  <>
                    <Moon className="size-3.5 text-indigo-400" />
                    Dark Preview
                  </>
                )}
              </Button>
            </div>
          </div>

          {/* Workspace Shell Viewport */}
          <div
            className={cn(
              "flex-1 min-h-0 rounded-xl border border-border shadow-inner flex flex-col overflow-hidden text-sm transition-colors duration-150 relative",
              "bg-background text-foreground",
              previewDarkMode && "dark",
            )}
            style={
              {
                "--primary-foreground": "#ffffff",
                "--wh-brand-800": previewPalette[800],
                "--primary": previewDarkMode
                  ? previewPalette[400]
                  : previewPalette[600],
                "--primary-hover": previewDarkMode
                  ? previewPalette[300]
                  : previewPalette[700],
                "--primary-subtle": previewDarkMode
                  ? `color-mix(in oklab, ${previewPalette[500]} 20%, transparent)`
                  : previewPalette[50],
                "--surface-selected": previewDarkMode
                  ? `color-mix(in oklab, ${previewPalette[500]} 25%, transparent)`
                  : `color-mix(in oklab, ${previewPalette[100]} 55%, ${previewPalette[50]})`,
                "--ring": previewDarkMode
                  ? previewPalette[400]
                  : previewPalette[500],
                "--wh-brand-500": previewPalette[500],
                "--wh-brand-600": previewPalette[600],
              } as CSSProperties
            }
          >
              {/* Mock Shell TopBar - Matches Real WikiHub TopBar (Image 2) */}
              {/* Same classes as components/layout/top-bar.tsx: the bar is filled
                  with the theme colour. Colours are pinned inline so a light
                  preview inside a dark app (or vice versa) cannot pick up the
                  page's own `.dark .topbar-on-primary` rule. */}
              <div
                className="h-topbar topbar-on-primary relative z-20 shrink-0"
                style={
                  {
                    "--tb-bg": previewDarkMode ? previewPalette[800] : previewPalette[600],
                    "--tb-fg": "#ffffff",
                  } as CSSProperties
                }
              >
                <div className="topbar-inner flex h-full items-center gap-3 px-4">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    title="Toggle navigation"
                    aria-label="Toggle navigation"
                    onClick={() => toast.info("Sidebar toggle clicked in preview")}
                  >
                    <PanelLeft className="size-4" aria-hidden />
                  </Button>
                  <span className="hover:bg-surface-hover active:bg-surface-selected rounded-md px-1 py-1 transition-colors duration-150">
                    <Wordmark
                      siteName={effectiveDisplayName}
                      icon={logoIcon}
                      customLogoUrl={customLogoUrl}
                    />
                  </span>

                  <div className="mx-auto hidden w-full min-w-0 max-w-md sm:block">
                    <button
                      type="button"
                      onClick={() => toast.info("Search in preview")}
                      className="border-border bg-surface-hover text-muted-foreground hover:bg-surface-selected hover:border-border-strong active:bg-surface-selected flex h-8 w-full cursor-pointer items-center gap-2 rounded-md border px-2.5 text-left transition-colors duration-150"
                    >
                      <Search className="size-4 shrink-0" />
                      <span className="truncate text-xs">Search {effectiveDisplayName}</span>
                      <kbd className="border-border ml-auto hidden rounded border px-1.5 py-0.5 font-mono text-[10px] sm:inline">
                        Ctrl K
                      </kbd>
                    </button>
                  </div>

                  <div className="ml-auto flex items-center gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      title="Help"
                      aria-label="Help"
                      onClick={() => toast.info("Help in preview")}
                    >
                      <BookOpen className="size-4" aria-hidden />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      title="Notifications"
                      aria-label="Notifications"
                      onClick={() => toast.info("Notifications in preview")}
                    >
                      <Bell className="size-4" aria-hidden />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      title={previewDarkMode ? "Switch to light preview" : "Switch to dark preview"}
                      aria-label="Toggle dark mode in preview"
                      onClick={() => setPreviewDarkMode((prev) => !prev)}
                    >
                      {previewDarkMode ? (
                        <Moon className="size-4" aria-hidden />
                      ) : (
                        <Sun className="size-4" aria-hidden />
                      )}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      title="Language"
                      aria-label="Language"
                      onClick={() => toast.info("Language in preview")}
                    >
                      <Globe className="size-4" aria-hidden />
                    </Button>
                    <button
                      type="button"
                      onClick={() => toast.info("User menu in preview")}
                      className="hover:bg-surface-hover active:bg-surface-selected focus-visible:ring-ring flex cursor-pointer items-center gap-2 rounded-md py-1 pr-1.5 pl-1 text-sm transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none"
                    >
                      <span
                        aria-hidden
                        className="bg-primary text-primary-foreground flex size-7 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold"
                      >
                        WA
                      </span>
                      <span className="hidden max-w-40 truncate sm:inline">
                        WikiHub Administrator
                      </span>
                      <ChevronDown aria-hidden className="text-muted-foreground size-4 shrink-0" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Mock Workspace Body: Split-Pane with Independent Content Scroll */}
              <div className="flex-1 min-h-0 flex overflow-hidden">
                {/* Mock Space Sidebar - Authentic to User's Space Sidebar (Image 1) */}
                <div className="border-border bg-surface-sunken flex w-64 shrink-0 select-none flex-col overflow-hidden border-r">
                  <div className="flex shrink-0 flex-col px-5 py-4">
                    <div className="flex items-start gap-3">
                      <span
                        aria-hidden
                        className="bg-primary-subtle text-primary flex size-12 shrink-0 items-center justify-center rounded-md text-xl font-semibold"
                      >
                        Q
                      </span>
                      <div className="min-w-0 flex-1 pt-1">
                        <span className="block truncate text-sm font-semibold">quantest</span>
                        <p className="text-muted-foreground mt-0.5 truncate text-xs">QUANTEST</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => toast.info("Favorited space in preview")}
                        aria-label="Add to favourites"
                        title="Add to favourites"
                        className="text-muted-foreground hover:bg-surface-hover hover:text-foreground active:bg-surface-selected focus-visible:ring-ring flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-md transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none"
                      >
                        <Star className="size-4" />
                      </button>
                    </div>

                    <div className="mt-6 flex items-center justify-between gap-2 px-2">
                      <p className="text-muted-foreground text-[11px] font-semibold tracking-wide uppercase">
                        Page tree
                      </p>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        title="New page"
                        aria-label="New page"
                        onClick={() => toast.info("New page clicked in space sidebar")}
                      >
                        <FilePlus />
                      </Button>
                    </div>
                  </div>

                  <div className="wh-scroll min-h-0 flex-1 overflow-y-auto px-5 pb-4">
                    <ul className="mt-2 space-y-0.5">
                      {(
                        [
                          { label: "add", folder: true, depth: 0, active: false },
                          { label: "dd", folder: true, depth: 0, active: false },
                          { label: "ddd", folder: false, depth: 1, active: true },
                          { label: "ddd", folder: false, depth: 0, active: false },
                        ] as const
                      ).map((node, index) => {
                        const Icon = node.folder ? Folder : FileText;
                        return (
                          <li key={index} style={{ paddingLeft: node.depth * 16 }}>
                            <button
                              type="button"
                              onClick={() => toast.info(`Clicked '${node.label}' in preview`)}
                              aria-current={node.active ? "page" : undefined}
                              className={cn(
                                "focus-visible:ring-ring flex min-h-8 w-full cursor-pointer items-center gap-2 rounded-md px-2 text-left text-sm transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none",
                                node.active
                                  ? "bg-surface-selected text-primary font-medium"
                                  : "text-foreground hover:bg-surface-hover active:bg-surface-selected",
                              )}
                            >
                              <Icon
                                className={cn(
                                  "size-4 shrink-0",
                                  !node.active && "text-muted-foreground",
                                )}
                              />
                              <span className="truncate">{node.label}</span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>

                  <div className="border-border shrink-0 border-t p-3">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="text-muted-foreground hover:bg-surface-selected! hover:text-foreground! h-8 w-full cursor-pointer justify-start gap-2 text-xs"
                      onClick={() => toast.info("Edit space in preview")}
                    >
                      <Pencil className="size-3.5" />
                      Edit space
                    </Button>
                  </div>
                </div>

                {/* Mock Space Page Content (Full Rich Documentation Measure with Independent Scroll & Dynamic Page Font) */}
                <div
                  className="wh-scroll min-w-0 flex-1 overflow-y-auto px-8 pb-5 space-y-6"
                  style={
                    {
                      fontFamily: getFontFamilyCss(defaultFont),
                      "--wh-page-font": getFontFamilyCss(defaultFont),
                    } as CSSProperties
                  }
                >
                  {/* Breadcrumb row with page actions, as in the real page header */}
                  <div className="-mx-8 flex flex-wrap items-center justify-between gap-3 px-8 py-5">
                    <nav aria-label="Breadcrumb" className="min-w-0 flex-1 overflow-hidden text-sm">
                      <ol className="flex min-w-0 items-center whitespace-nowrap">
                        <li className="shrink-0">
                          <span className="text-primary cursor-pointer rounded hover:underline">Spaces</span>
                        </li>
                        <li className="flex min-w-0 items-center">
                          <span className="text-muted-foreground mx-2 shrink-0">/</span>
                          <span className="text-primary cursor-pointer truncate rounded hover:underline">Core Engineering</span>
                        </li>
                        <li className="flex min-w-0 items-center">
                          <span className="text-muted-foreground mx-2 shrink-0">/</span>
                          <span className="text-muted-foreground truncate">Architecture</span>
                        </li>
                      </ol>
                    </nav>

                    <div className="flex flex-nowrap items-center gap-1">
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        onClick={() => toast.info("Edit page action triggered in preview")}
                      >
                        <Pencil />
                        Edit
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        title="Share"
                        aria-label="Share"
                        onClick={() => toast.info("Share link copied")}
                      >
                        <Share2 />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        title="Export"
                        aria-label="Export"
                        onClick={() => toast.info("Export dialog opened")}
                      >
                        <Download />
                      </Button>
                    </div>
                  </div>

                  <h1
                    className="text-foreground text-3xl font-semibold tracking-normal"
                    style={{ fontFamily: getFontFamilyCss(defaultFont) }}
                  >
                    System Architecture &amp; Engineering Handbook 2026
                  </h1>

                  {/* Author Meta Row & Tags */}
                  <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground pb-2 border-b border-border/50">
                    <div className="flex items-center gap-3">
                      <div className="flex items-center gap-1.5">
                        <div className="size-5 rounded-full flex items-center justify-center text-[10px] font-bold text-white" style={{ backgroundColor: previewPalette[600] }}>
                          QB
                        </div>
                        <span className="font-medium text-foreground">QuanBlue</span>
                      </div>
                      <span>&bull;</span>
                      <span>Updated 2 hours ago</span>
                      <span>&bull;</span>
                      <span>8 min read</span>
                      <span>&bull;</span>
                      <span className="px-1.5 py-0.5 rounded font-mono text-[10px] bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-semibold">
                        v2.4.0 (Published)
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {["#architecture", "#backend", "#wikihub", "#microservices"].map((tag) => (
                        <span
                          key={tag}
                          className="px-2 py-0.5 rounded-full text-[10px] font-medium"
                          style={{
                            backgroundColor: previewDarkMode
                              ? `color-mix(in oklab, ${previewPalette[500]} 15%, transparent)`
                              : previewPalette[50],
                            color: previewDarkMode
                              ? previewPalette[300]
                              : previewPalette[700],
                          }}
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Section 1: Overview & High-Performance Typography */}
                  <div className="space-y-3.5">
                    <h2
                      className="text-lg font-bold tracking-tight text-foreground flex items-center gap-2"
                      style={{ fontFamily: getFontFamilyCss(defaultFont) }}
                    >
                      <span>1. Executive Overview &amp; Architecture Philosophy</span>
                    </h2>

                    <p
                      className="text-sm text-foreground/90 leading-relaxed"
                      style={{ fontFamily: getFontFamilyCss(defaultFont) }}
                    >
                      WikiHub delivers an ultra-responsive, self-hosted internal documentation ecosystem. Every page across your workspace is rendered using the <strong className="font-semibold text-foreground">{getFontPreset(defaultFont).name}</strong> typeface ({getFontPreset(defaultFont).category}) paired with your custom brand identity, providing crisp readability, comfortable scanning measures, and balanced optical weight.
                    </p>

                    {/* KPI Highlight Cards Grid */}
                    <div className="grid gap-3 sm:grid-cols-3 pt-2">
                      <div
                        className="p-3.5 rounded-xl border space-y-1 transition-all"
                        style={{
                          borderColor: previewDarkMode
                            ? `color-mix(in oklab, ${previewPalette[500]} 30%, transparent)`
                            : previewPalette[200],
                          backgroundColor: previewDarkMode
                            ? `color-mix(in oklab, ${previewPalette[500]} 10%, transparent)`
                            : previewPalette[50],
                        }}
                      >
                        <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                          Uptime SLA
                        </p>
                        <p className="text-xl font-bold" style={{ color: previewPalette[600] }}>
                          99.99%
                        </p>
                        <p className="text-[11px] text-muted-foreground">High availability clustering</p>
                      </div>

                      <div
                        className="p-3.5 rounded-xl border space-y-1 transition-all"
                        style={{
                          borderColor: previewDarkMode
                            ? `color-mix(in oklab, ${previewPalette[500]} 30%, transparent)`
                            : previewPalette[200],
                          backgroundColor: previewDarkMode
                            ? `color-mix(in oklab, ${previewPalette[500]} 10%, transparent)`
                            : previewPalette[50],
                        }}
                      >
                        <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                          P99 Search Latency
                        </p>
                        <p className="text-xl font-bold" style={{ color: previewPalette[600] }}>
                          18ms
                        </p>
                        <p className="text-[11px] text-muted-foreground">Vector-indexed retrieval</p>
                      </div>

                      <div
                        className="p-3.5 rounded-xl border space-y-1 transition-all"
                        style={{
                          borderColor: previewDarkMode
                            ? `color-mix(in oklab, ${previewPalette[500]} 30%, transparent)`
                            : previewPalette[200],
                          backgroundColor: previewDarkMode
                            ? `color-mix(in oklab, ${previewPalette[500]} 10%, transparent)`
                            : previewPalette[50],
                        }}
                      >
                        <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                          Documents Scaled
                        </p>
                        <p className="text-xl font-bold" style={{ color: previewPalette[600] }}>
                          10M+
                        </p>
                        <p className="text-[11px] text-muted-foreground">Distributed storage volume</p>
                      </div>
                    </div>
                  </div>

                  {/* Section 2: Notice Callout */}
                  <div
                    className="p-4 rounded-xl border text-xs flex items-start gap-3"
                    style={{
                      borderColor: previewDarkMode
                        ? `color-mix(in oklab, ${previewPalette[500]} 40%, transparent)`
                        : previewPalette[300],
                      backgroundColor: previewDarkMode
                        ? `color-mix(in oklab, ${previewPalette[500]} 12%, transparent)`
                        : previewPalette[50],
                    }}
                  >
                    <Info className="size-4.5 shrink-0 mt-0.5" style={{ color: previewPalette[600] }} />
                    <div className="space-y-1">
                      <p
                        className="font-semibold text-sm"
                        style={{
                          color: previewDarkMode
                            ? previewPalette[300]
                            : previewPalette[800],
                        }}
                      >
                        Architecture Standard &bull; Production Ready
                      </p>
                      <p className="text-muted-foreground leading-relaxed">
                        All callout notices, interactive badges, selection indicators, and highlighted page markers automatically adopt your selected brand theme and dynamic typography.
                      </p>
                    </div>
                  </div>

                  {/* Section 3: Code Block Monospace Proof */}
                  <div className="space-y-3">
                    <h2
                      className="text-lg font-bold tracking-tight text-foreground"
                      style={{ fontFamily: getFontFamilyCss(defaultFont) }}
                    >
                      2. Monospace Syntax Highlighting (Monokai Pro Octagon)
                    </h2>

                    <div
                      className="rounded-lg border text-xs overflow-hidden shadow-xs"
                      style={{
                        backgroundColor: "var(--wh-code-bg, #282a3a)",
                        borderColor: "var(--wh-code-border, #3d4056)",
                        color: "var(--wh-code-fg, #eaf2f1)",
                        fontFamily: 'var(--font-jetbrains-mono), "JetBrains Mono", Consolas, Menlo, Monaco, monospace',
                      }}
                    >
                      <div
                        className="flex items-center justify-between px-3 py-1.5 border-b text-[11px]"
                        style={{
                          backgroundColor: "var(--wh-code-bg-inset, #2f3247)",
                          borderColor: "var(--wh-code-border, #3d4056)",
                        }}
                      >
                        <span className="flex items-center gap-1.5 text-neutral-300 font-medium">
                          <Code2 className="size-3.5 text-[#9cd1bb]" />
                          <span style={{ fontFamily: 'var(--font-jetbrains-mono), "JetBrains Mono", monospace' }}>
                            config.ts
                          </span>
                        </span>
                        <span
                          className="text-[9px] uppercase px-1.5 py-0.5 rounded font-semibold tracking-wider"
                          style={{
                            backgroundColor: "#3d4056",
                            color: "#ffd76d",
                          }}
                        >
                          Monokai Pro &bull; JetBrains Mono
                        </span>
                      </div>

                      <pre
                        className="p-3.5 text-[11px] leading-relaxed overflow-x-auto"
                        style={{
                          fontFamily: 'var(--font-jetbrains-mono), "JetBrains Mono", Consolas, Menlo, Monaco, monospace',
                          color: "var(--wh-code-fg, #eaf2f1)",
                        }}
                      >
                        <code>
                          <span style={{ color: "#9195ab", fontStyle: "italic" }}>
                            {"// Code blocks always preserve monospace JetBrains Mono\n"}
                          </span>
                          <span style={{ color: "#ff657a" }}>import </span>
                          <span style={{ color: "#eaf2f1" }}>{"{ "}</span>
                          <span style={{ color: "#9cd1bb" }}>WikiHubClient </span>
                          <span style={{ color: "#eaf2f1" }}>{"} "}</span>
                          <span style={{ color: "#ff657a" }}>from </span>
                          <span style={{ color: "#ffd76d" }}>&quot;@wikihub/sdk&quot;</span>
                          <span style={{ color: "#eaf2f1" }}>{";\n\n"}</span>
                          <span style={{ color: "#ff657a" }}>export </span>
                          <span style={{ color: "#ff657a" }}>const </span>
                          <span style={{ color: "#9cd1bb" }}>client </span>
                          <span style={{ color: "#ff657a" }}>= </span>
                          <span style={{ color: "#ff657a" }}>new </span>
                          <span style={{ color: "#9cd1bb" }}>WikiHubClient</span>
                          <span style={{ color: "#eaf2f1" }}>{"({\n"}</span>
                          <span style={{ color: "#eaf2f1" }}>  endpoint</span>
                          <span style={{ color: "#ff657a" }}>: </span>
                          <span style={{ color: "#ffd76d" }}>&quot;https://wiki.internal.net&quot;</span>
                          <span style={{ color: "#eaf2f1" }}>{",\n"}</span>
                          <span style={{ color: "#eaf2f1" }}>  fontFamily</span>
                          <span style={{ color: "#ff657a" }}>: </span>
                          <span style={{ color: "#ffd76d" }}>&quot;{getFontPreset(defaultFont).name}&quot;</span>
                          <span style={{ color: "#eaf2f1" }}>{",\n"}</span>
                          <span style={{ color: "#eaf2f1" }}>{"});"}</span>
                        </code>
                      </pre>
                    </div>
                  </div>

                  {/* Section 4: Blockquote */}
                  <blockquote
                    className="border-l-4 pl-4 py-1 text-sm italic text-muted-foreground my-4"
                    style={{
                      borderColor: previewPalette[600],
                      fontFamily: getFontFamilyCss(defaultFont),
                    }}
                  >
                    &ldquo;Exceptional documentation is the foundation of high-velocity engineering. Clear typography and brand consistency turn complex systems into intuitive knowledge.&rdquo;
                  </blockquote>

                  {/* Section 5: Interactive Component Palette & Accent Showcases */}
                  <div className="space-y-3 pt-2">
                    <h2
                      className="text-lg font-bold tracking-tight text-foreground"
                      style={{ fontFamily: getFontFamilyCss(defaultFont) }}
                    >
                      3. Interactive UI Controls &amp; Accent Palette
                    </h2>

                    <div className="grid gap-4 sm:grid-cols-2">
                      {/* Buttons Box */}
                      <div
                        className={cn(
                          "p-4 rounded-xl border space-y-3",
                          "bg-surface-sunken border-border",
                        )}
                      >
                        <p className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                          <CheckSquare className="size-3.5" style={{ color: previewPalette[600] }} />
                          Button Variants
                        </p>

                        {/* Tag list */}
                        <div className="flex flex-wrap items-center gap-1.5">
                          {["Engineering", "API v2", "Internal", "Draft"].map((tag) => {
                            const isActive = mockActiveTag === tag;
                            return (
                              <button
                                key={tag}
                                type="button"
                                onClick={() => setMockActiveTag(tag)}
                                className={cn(
                                  "px-2.5 py-0.5 rounded-full text-[11px] cursor-pointer transition-all duration-150",
                                  isActive
                                    ? "shadow-2xs font-semibold"
                                    : "border border-border font-normal text-muted-foreground hover:text-foreground",
                                )}
                                style={
                                  isActive
                                    ? {
                                        backgroundColor: previewDarkMode
                                          ? `color-mix(in oklab, ${previewPalette[500]} 25%, transparent)`
                                          : previewPalette[50],
                                        color: previewDarkMode
                                          ? previewPalette[300]
                                          : previewPalette[700],
                                        borderColor: previewPalette[300],
                                      }
                                    : undefined
                                }
                              >
                                {tag}
                              </button>
                            );
                          })}
                        </div>

                        {/* Sample Action Buttons */}
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => toast.info("Primary button clicked")}
                            className="px-3 py-1.5 rounded-md text-xs font-semibold text-white shadow-xs transition-all duration-150 hover:brightness-110 active:scale-95 cursor-pointer"
                            style={{ backgroundColor: previewPalette[600] }}
                          >
                            Primary Action
                          </button>
                          <button
                            type="button"
                            onClick={() => toast.info("Subtle button clicked")}
                            className="px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer transition-all duration-150 active:scale-95"
                            style={{
                              backgroundColor: previewDarkMode
                                ? `color-mix(in oklab, ${previewPalette[500]} 20%, transparent)`
                                : previewPalette[50],
                              color: previewDarkMode
                                ? previewPalette[300]
                                : previewPalette[700],
                            }}
                          >
                            Subtle Button
                          </button>
                          <button
                            type="button"
                            onClick={() => toast.info("Secondary button clicked")}
                            className="px-3 py-1.5 rounded-md text-xs font-medium border border-border cursor-pointer transition-all duration-150 active:scale-95 hover:bg-surface-hover"
                          >
                            Outline
                          </button>
                        </div>
                      </div>

                      {/* Form Elements & Palette Strip */}
                      <div
                        className={cn(
                          "p-4 rounded-xl border space-y-3",
                          "bg-surface-sunken border-border",
                        )}
                      >
                        <p className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                          <SlidersHorizontal className="size-3.5" style={{ color: previewPalette[600] }} />
                          Form Controls &amp; Palette Shades
                        </p>

                        <div className="space-y-2 text-xs">
                          <label className="flex items-center gap-2 cursor-pointer select-none">
                            <input
                              type="checkbox"
                              checked={mockChecked}
                              onChange={(e) => setMockChecked(e.target.checked)}
                              className="size-3.5 cursor-pointer rounded"
                              style={{ accentColor: previewPalette[600] }}
                            />
                            <span className="text-muted-foreground">
                              Enable real-time notification sync
                            </span>
                          </label>

                          <div className="flex items-center gap-4 text-xs text-muted-foreground">
                            <label className="flex items-center gap-1.5 cursor-pointer select-none">
                              <input
                                type="radio"
                                name="mock-radio"
                                value="option1"
                                checked={mockRadio === "option1"}
                                onChange={() => setMockRadio("option1")}
                                className="size-3.5 cursor-pointer"
                                style={{ accentColor: previewPalette[600] }}
                              />
                              <span>Standard</span>
                            </label>
                            <label className="flex items-center gap-1.5 cursor-pointer select-none">
                              <input
                                type="radio"
                                name="mock-radio"
                                value="option2"
                                checked={mockRadio === "option2"}
                                onChange={() => setMockRadio("option2")}
                                className="size-3.5 cursor-pointer"
                                style={{ accentColor: previewPalette[600] }}
                              />
                              <span>Enterprise</span>
                            </label>
                          </div>
                        </div>

                        {/* Interactive Palette Shades Strip */}
                        <div className="pt-1 space-y-1">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="text-muted-foreground font-medium">Palette Shades (50-900)</span>
                            {copiedShade ? (
                              <span className="text-primary text-[10px] font-semibold">
                                Copied {copiedShade}!
                              </span>
                            ) : (
                              <span className="text-muted-foreground text-[10px]">Click shade to copy</span>
                            )}
                          </div>
                          <div className="flex rounded-md overflow-hidden h-6 shadow-xs border border-border/50">
                            {[50, 100, 200, 300, 400, 500, 600, 700, 800, 900].map(
                              (shade) => {
                                const hex =
                                  previewPalette[
                                    shade as keyof typeof previewPalette
                                  ];
                                return (
                                  <button
                                    key={shade}
                                    type="button"
                                    onClick={() => {
                                      void navigator.clipboard?.writeText(hex);
                                      setCopiedShade(hex);
                                      toast.success(`Copied shade ${shade} (${hex})`);
                                      setTimeout(() => setCopiedShade(null), 2000);
                                    }}
                                    className="flex-1 cursor-pointer transition-transform hover:scale-110 active:scale-95"
                                    style={{ backgroundColor: hex }}
                                    title={`Shade ${shade}: ${hex} (Click to copy)`}
                                  />
                                );
                              },
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

          {/* Modal Footer */}
          <DialogFooter className="px-5 py-3 border-t border-border bg-surface flex items-center justify-between shrink-0">
            <span className="text-muted-foreground text-xs">
              Theme and typography changes will take effect across the workspace when saved.
            </span>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setPreviewModalOpen(false)}
              >
                Close Preview
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                disabled={pending}
                onClick={(e) => {
                  e.preventDefault();
                  handleSubmit(e as unknown as FormEvent<HTMLFormElement>);
                }}
              >
                {pending ? <Loader2 className="size-3.5 animate-spin" /> : null}
                Save &amp; Apply Theme
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Font Specimen Detail Modal */}
      <FontSpecimenModal
        font={specimenModalFont}
        isOpen={Boolean(specimenModalFont)}
        isSelected={specimenModalFont?.id === defaultFont}
        onClose={() => setSpecimenModalFont(null)}
        onSelect={(fontId) => setDefaultFont(fontId)}
      />
    </>
  );
}
