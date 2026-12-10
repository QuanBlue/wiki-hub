import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { ThemeColorProvider } from "@/components/theme-color-provider";
import { ProfileImageViewer } from "@/components/users/profile-image-viewer";
import { UserProfile } from "@/components/users/user-profile";
import { UserProfileTrigger } from "@/components/users/user-profile-trigger";
import { WelcomeEffectDialog } from "@/components/users/welcome-effect-dialog";
import { api, ApiError } from "@/lib/api-client";
import { LocaleProvider } from "@/lib/i18n/context";
import { notifyHomeRevisit } from "@/lib/welcome-session";
import type { PublicUser } from "@/types/api";

const {
  toastSuccess,
  toastError,
  messagesState,
  seasonalMetaState,
} = vi.hoisted(() => ({
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
  messagesState: {
    chatEnabled: false,
    currentUser: null as { id: string } | null,
    openDirectChat: vi.fn(),
  },
  seasonalMetaState: { hide: false },
}));

vi.mock("sonner", () => ({
  toast: { success: toastSuccess, error: toastError },
}));

vi.mock("@/lib/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api-client")>()),
  api: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
  },
}));

vi.mock("@/components/messages/messages-provider", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/components/messages/messages-provider")>()),
  useMessages: () => messagesState,
}));

vi.mock("@/components/seasonal/seasonal-presets", async (importOriginal) => {
  const mod = await importOriginal<typeof import("@/components/seasonal/seasonal-presets")>();
  return {
    ...mod,
    getSeasonalPresetMeta: (preset: Parameters<typeof mod.getSeasonalPresetMeta>[0]) =>
      seasonalMetaState.hide ? undefined : mod.getSeasonalPresetMeta(preset),
  };
});

const mockedApi = vi.mocked(api);

class FakeIntersectionObserver {
  observe() {}
  disconnect() {}
}

const BASE_USER: PublicUser = {
  id: "u-ann",
  username: "ann",
  full_name: "Ann Lee",
  avatar_url: null,
  bio: "Writes docs.",
  pronouns: "",
  profile_url: "",
  social_links: [],
  company: "",
  email: "ann@example.test",
  created_at: "2025-01-01T00:00:00Z",
  last_active_at: null,
  is_workspace_admin: false,
};

beforeAll(async () => {
  await Promise.all([
    import("@/components/users/welcome-effect-overlay"),
    import("@/components/users/welcome-effect-dialog"),
  ]);
});

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  window.sessionStorage.clear();
  messagesState.chatEnabled = false;
  messagesState.currentUser = null;
  messagesState.openDirectChat = vi.fn().mockResolvedValue(null);
  seasonalMetaState.hide = false;
  vi.stubGlobal("IntersectionObserver", FakeIntersectionObserver);
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: vi.fn().mockImplementation(() => ({
      matches: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  });
  mockedApi.get.mockResolvedValue([]);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("ProfileImageViewer", () => {
  it("renders children directly when src is nullish", () => {
    render(
      <LocaleProvider>
        <ProfileImageViewer src={null} kind="avatar" ownerName="Ann" ownerUsername="ann">
          <span>No image</span>
        </ProfileImageViewer>
      </LocaleProvider>,
    );
    expect(screen.getByText("No image")).toBeInTheDocument();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("displays image dimensions on load and downloads with MIME fallbacks and errors", async () => {
    const user = userEvent.setup();
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    const origCreateObjectURL = Object.getOwnPropertyDescriptor(URL, "createObjectURL");
    const origRevokeObjectURL = Object.getOwnPropertyDescriptor(URL, "revokeObjectURL");
    const createObjectUrlMock = vi.fn(() => "blob:img-url");
    const revokeObjectUrlMock = vi.fn();
    Object.defineProperty(URL, "createObjectURL", { configurable: true, writable: true, value: createObjectUrlMock });
    Object.defineProperty(URL, "revokeObjectURL", { configurable: true, writable: true, value: revokeObjectUrlMock });

    let resolveFetch: (res: Response) => void = () => {};
    const fetchMock = vi.fn(
      () => new Promise<Response>((resolve) => {
        resolveFetch = resolve;
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    try {
      const { rerender } = render(
        <LocaleProvider>
          <ProfileImageViewer
            src="/api/v1/users/ann/avatar"
            kind="avatar"
            ownerName="  "
            ownerUsername="ann"
            updatedAt={null}
            contentType="image/gif"
          >
            <span>Avatar thumb</span>
          </ProfileImageViewer>
        </LocaleProvider>,
      );

      await user.click(screen.getByRole("button", { name: "View profile picture" }));
      const dialog = screen.getByRole("dialog");
      expect(within(dialog).getByText("Not recorded")).toBeInTheDocument();

      // Trigger image onLoad twice with same dimensions to cover deduplication & dimension display
      const img = within(dialog).getByRole("img", { name: "Profile picture" });
      Object.defineProperty(img, "naturalWidth", { configurable: true, value: 640 });
      Object.defineProperty(img, "naturalHeight", { configurable: true, value: 480 });
      fireEvent.load(img);
      fireEvent.load(img);
      expect(await within(dialog).findByText("640 × 480 px")).toBeInTheDocument();

      // Trigger download -> pending Loader2 state
      const downloadBtn = within(dialog).getByRole("button", { name: "Download" });
      await user.click(downloadBtn);
      expect(downloadBtn).toBeDisabled();
      expect(dialog.querySelector(".animate-spin")).not.toBeNull();

      // Resolve with blob.type = image/jpeg
      await act(async () => {
        resolveFetch({
          ok: true,
          status: 200,
          headers: new Headers(),
          blob: async () => new Blob(["img"], { type: "image/jpeg" }),
        } as unknown as Response);
      });
      expect(clickSpy).toHaveBeenCalledTimes(1);
      expect(createObjectUrlMock).toHaveBeenCalledTimes(1);
      expect(revokeObjectUrlMock).toHaveBeenCalledWith("blob:img-url");

      // Second download: empty blob.type, falls back to response content-type header
      fetchMock.mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Headers({ "content-type": "image/webp; charset=utf-8" }),
        blob: async () => new Blob(["img"], { type: "" }),
      } as unknown as Response);
      await user.click(downloadBtn);
      await waitFor(() => expect(clickSpy).toHaveBeenCalledTimes(2));

      // Third download: HTTP 404 error -> toast.error
      fetchMock.mockResolvedValueOnce({ ok: false, status: 404 } as unknown as Response);
      await user.click(downloadBtn);
      await waitFor(() => expect(toastError).toHaveBeenCalledWith("Could not download this image."));

      // Rerender as cover with empty ownerUsername, no content-type header, and unknown MIME fallback
      rerender(
        <LocaleProvider>
          <ProfileImageViewer
            src="/api/v1/users/ann/cover"
            kind="cover"
            ownerName="Ann"
            ownerUsername=""
            updatedAt="2026-06-01T10:00:00Z"
            contentType={null}
          >
            <span>Cover thumb</span>
          </ProfileImageViewer>
        </LocaleProvider>,
      );
      fetchMock.mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Headers(),
        blob: async () => new Blob(["img"], { type: "" }),
      } as unknown as Response);
      await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Download" }));
      await waitFor(() => expect(clickSpy).toHaveBeenCalledTimes(3));
    } finally {
      if (origCreateObjectURL) Object.defineProperty(URL, "createObjectURL", origCreateObjectURL);
      else delete (URL as unknown as Record<string, unknown>).createObjectURL;
      if (origRevokeObjectURL) Object.defineProperty(URL, "revokeObjectURL", origRevokeObjectURL);
      else delete (URL as unknown as Record<string, unknown>).revokeObjectURL;
    }
  });
});

describe("WelcomeEffectDialog edge branches", () => {
  it("handles preview modal close/replay, missing names, None selection, and save errors", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    const onSaved = vi.fn();

    render(
      <LocaleProvider>
        <WelcomeEffectDialog
          open
          onOpenChange={onOpenChange}
          targetName="   "
          targetUsername=""
          targetAvatarUrl={null}
          targetCoverUrl="/cover.jpg"
          isOwner
          initialEffect="phoenix"
          initialMessage="Hi"
          onSaved={onSaved}
        />
      </LocaleProvider>,
    );

    // Edit message, open preview with cover image & empty name/username (UserRound icon fallback)
    const msgInput = screen.getByLabelText("Custom greeting (optional)");
    await user.clear(msgInput);
    await user.type(msgInput, "Welcome!");
    await user.click(screen.getByRole("button", { name: "Preview Hacker" }));

    const previewHeading = screen.getByRole("heading", { name: "Home preview — Hacker" });
    const previewDialog = previewHeading.closest("[role=dialog]") as HTMLElement;
    expect(previewDialog.querySelector('img[src="/cover.jpg"]')).not.toBeNull();
    expect(previewDialog.querySelector("svg.lucide-user-round")).not.toBeNull();

    // Skip overlay inside preview (triggers onComplete -> setPreviewPlaying(false)), then Replay
    await user.click(within(previewDialog).getByRole("button", { name: "Skip" }));
    expect(within(previewDialog).queryByRole("status")).toBeNull();
    await user.click(within(previewDialog).getByRole("button", { name: "Replay welcome" }));
    expect(within(previewDialog).getByRole("status")).toBeInTheDocument();

    // Footer Close button closes preview
    await user.click(within(previewDialog).getAllByRole("button", { name: "Close" })[0]!);
    expect(screen.queryByRole("heading", { name: "Home preview — Hacker" })).toBeNull();

    // Reopen preview and close via Escape / dialog onOpenChange(false)
    await user.click(screen.getByRole("button", { name: "Preview Phoenix" }));
    expect(screen.getByRole("heading", { name: "Home preview — Phoenix" })).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("heading", { name: "Home preview — Phoenix" })).toBeNull();

    // Select None and save -> clears welcome_message; test ApiError and non-ApiError catches
    await user.click(screen.getByRole("button", { name: /^None/i }));
    mockedApi.patch.mockRejectedValueOnce(new ApiError(400, "bad", "Custom API error"));
    await user.click(screen.getByRole("button", { name: "Save effect" }));
    await waitFor(() => expect(toastError).toHaveBeenCalledWith("Custom API error"));

    mockedApi.patch.mockRejectedValueOnce(new Error("network"));
    await user.click(screen.getByRole("button", { name: "Save effect" }));
    await waitFor(() => expect(toastError).toHaveBeenCalledWith("Could not update welcome effect."));

    // Cancel closes dialog
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("renders targetAvatarUrl in preview modal", async () => {
    const user = userEvent.setup();
    render(
      <LocaleProvider>
        <WelcomeEffectDialog
          open
          onOpenChange={vi.fn()}
          targetName="Alice"
          targetUsername="alice"
          targetAvatarUrl="/avatar.png"
          targetCoverUrl={null}
          isOwner
          initialEffect=""
          initialMessage=""
          onSaved={vi.fn()}
        />
      </LocaleProvider>,
    );

    await user.click(screen.getByRole("button", { name: "Preview Aurora" }));
    const previewDialog = screen
      .getByRole("heading", { name: "Home preview — Aurora" })
      .closest("[role=dialog]") as HTMLElement;
    expect(previewDialog.querySelector('img[src="/avatar.png"]')).not.toBeNull();
  });
});

describe("UserProfileTrigger variants, hover, error, and direct chat", () => {
  it("supports avatar and mention variants, hover timers, unavailable state, and direct chat", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });

    // 1. Avatar variant with avatarUrl, without avatarUrl, and nameless fallback
    const { rerender, unmount } = render(
      <LocaleProvider>
        <UserProfileTrigger
          username="alice"
          fullName="Alice Nguyen"
          avatarUrl="/alice.png"
          variant="avatar"
        />
      </LocaleProvider>,
    );
    expect(document.querySelector('img[src="/alice.png"]')).not.toBeNull();

    rerender(
      <LocaleProvider>
        <UserProfileTrigger username="alice" fullName="Alice Nguyen" variant="avatar" />
      </LocaleProvider>,
    );
    expect(screen.getByRole("button", { name: /Alice Nguyen/ })).toHaveTextContent("AN");

    rerender(
      <LocaleProvider>
        <UserProfileTrigger username="" fullName="" variant="avatar" />
      </LocaleProvider>,
    );
    expect(screen.getByRole("button").querySelector("svg.lucide-user-round")).not.toBeNull();

    rerender(
      <LocaleProvider>
        <UserProfileTrigger username="alice" variant="avatar">
          <span>Custom Avatar</span>
        </UserProfileTrigger>
      </LocaleProvider>,
    );
    expect(screen.getByText("Custom Avatar")).toBeInTheDocument();
    unmount();

    // 2. Mention variant without asSpan (button) + hover debounce + error state
    mockedApi.get.mockRejectedValueOnce(new Error("down"));
    const mentionView = render(
      <LocaleProvider>
        <UserProfileTrigger username="bob" variant="mention" />
      </LocaleProvider>,
    );
    const mentionBtn = screen.getByRole("button", { name: "@bob" });
    fireEvent.mouseEnter(mentionBtn);
    fireEvent.mouseLeave(mentionBtn);
    fireEvent.mouseEnter(mentionBtn);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(300);
    });
    expect(await screen.findByText("Profile information is unavailable.")).toBeInTheDocument();

    fireEvent.mouseLeave(mentionBtn);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(200);
    });
    expect(screen.queryByText("Profile information is unavailable.")).toBeNull();

    mentionView.rerender(
      <LocaleProvider>
        <UserProfileTrigger username="bob" variant="mention">
          <span>Custom Bob</span>
        </UserProfileTrigger>
      </LocaleProvider>,
    );
    expect(screen.getByText("Custom Bob")).toBeInTheDocument();
    mentionView.unmount();

    // 3. Direct chat + avatar inside popover
    messagesState.chatEnabled = true;
    messagesState.currentUser = { id: "u-me" };
    mockedApi.get.mockResolvedValueOnce({
      ...BASE_USER,
      id: "u-other",
      username: "carol",
      full_name: "Carol Tran",
      avatar_url: "/carol.png",
    });

    render(
      <LocaleProvider>
        <UserProfileTrigger username="carol" fullName="Carol Tran" />
      </LocaleProvider>,
    );
    await user.click(screen.getByRole("button", { name: "Carol Tran" }));
    expect(await screen.findByRole("link", { name: "View profile" })).toBeInTheDocument();
    expect(document.querySelector('img[src="/carol.png"]')).not.toBeNull();

    await user.click(screen.getByRole("button", { name: "Message" }));
    expect(messagesState.openDirectChat).toHaveBeenCalledWith("u-other");
  });
});

describe("UserProfile Vietnamese seasonal, revisit, replay picker, and direct chat", () => {
  it("handles Vietnamese seasonal labels, preset metadata fallback, revisit, and replay menu", async () => {
    const user = userEvent.setup();

    const { unmount } = render(
      <LocaleProvider initialLocale="vi">
        <ThemeColorProvider
          initialSeasonalTheme={{
            preset: "christmas",
            event_id: null,
            event_name_en: null,
            event_name_vi: "Giáng Sinh Ấm Áp",
            source: "manual",
          }}
        >
          <UserProfile
            user={{ ...BASE_USER, welcome_effect: "hacker", welcome_message: "Hi" }}
            initialActivity={{ items: [], next_cursor: null }}
            initialAllActivity={[]}
            stats={{ pages_updated: 0, pages_created: 0, spaces_contributed: 0 }}
            drafts={[]}
            isOwner
            isAdmin={false}
            isHome
            favoriteSpaces={[]}
            pinnedPages={[]}
            likedPages={[]}
          />
        </ThemeColorProvider>
      </LocaleProvider>,
    );

    // Dismiss auto-played festival overlay, then trigger HOME_REVISIT_EVENT (skipped -> no-op)
    await user.click(await screen.findByRole("button", { name: "Bỏ qua" }));
    act(() => notifyHomeRevisit());
    expect(screen.queryByRole("status")).toBeNull();

    // Open replay menu with both festival (event_name_vi) and personal options
    await user.click(screen.getByRole("button", { name: "Phát lại hiệu ứng" }));
    await user.click(await screen.findByRole("menuitem", { name: /Theme lễ hội/i }));
    expect(await screen.findByRole("status")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Bỏ qua" }));

    await user.click(screen.getByRole("button", { name: "Phát lại hiệu ứng" }));
    await user.click(await screen.findByRole("menuitem", { name: /Theme welcome của bạn/i }));
    expect(await screen.findByRole("status")).toHaveTextContent("Hi");
    await user.click(screen.getByRole("button", { name: "Bỏ qua" }));

    // Clear session skip and test HOME_REVISIT_EVENT replay + preset labelVi fallback + missing meta fallback
    window.sessionStorage.clear();
    act(() => notifyHomeRevisit());
    expect(await screen.findByRole("status")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Bỏ qua" }));
    unmount();

    // Test preset labelVi fallback (event_name_vi = null) and missing presetMeta fallback
    window.sessionStorage.clear();
    const second = render(
      <LocaleProvider initialLocale="vi">
        <ThemeColorProvider
          initialSeasonalTheme={{
            preset: "christmas",
            event_id: null,
            event_name_en: null,
            event_name_vi: null,
            source: "manual",
          }}
        >
          <UserProfile
            user={{ ...BASE_USER, welcome_effect: "hacker", welcome_message: "Hi" }}
            initialActivity={{ items: [], next_cursor: null }}
            initialAllActivity={[]}
            stats={{ pages_updated: 0, pages_created: 0, spaces_contributed: 0 }}
            drafts={[]}
            isOwner
            isAdmin={false}
            isHome
            favoriteSpaces={[]}
            pinnedPages={[]}
            likedPages={[]}
          />
        </ThemeColorProvider>
      </LocaleProvider>,
    );
    await user.click(await screen.findByRole("button", { name: "Bỏ qua" }));

    seasonalMetaState.hide = true;
    second.rerender(
      <LocaleProvider initialLocale="vi">
        <ThemeColorProvider
          initialSeasonalTheme={{
            preset: "christmas",
            event_id: null,
            event_name_en: null,
            event_name_vi: null,
            source: "manual",
          }}
        >
          <UserProfile
            user={{ ...BASE_USER, welcome_effect: "hacker", welcome_message: "Hi" }}
            initialActivity={{ items: [], next_cursor: null }}
            initialAllActivity={[]}
            stats={{ pages_updated: 0, pages_created: 0, spaces_contributed: 0 }}
            drafts={[]}
            isOwner
            isAdmin={false}
            isHome
            favoriteSpaces={[]}
            pinnedPages={[]}
            likedPages={[]}
          />
        </ThemeColorProvider>
      </LocaleProvider>,
    );
    await user.click(screen.getByRole("button", { name: "Phát lại hiệu ứng" }));
    expect(await screen.findByRole("menuitem", { name: /Theme lễ hội/i })).toBeInTheDocument();
  });

  it("opens direct chat from another member's profile card", async () => {
    const user = userEvent.setup();
    messagesState.chatEnabled = true;
    messagesState.currentUser = { id: "u-me" };

    render(
      <LocaleProvider>
        <ThemeColorProvider>
          <UserProfile
            user={{ ...BASE_USER, id: "u-target" }}
            initialActivity={{ items: [], next_cursor: null }}
            initialAllActivity={[]}
            stats={{ pages_updated: 0, pages_created: 0, spaces_contributed: 0 }}
            drafts={[]}
            isOwner={false}
            isAdmin={false}
            favoriteSpaces={[]}
            pinnedPages={[]}
            likedPages={[]}
          />
        </ThemeColorProvider>
      </LocaleProvider>,
    );

    await user.click(screen.getByRole("button", { name: "Message" }));
    expect(messagesState.openDirectChat).toHaveBeenCalledWith("u-target");
  });
});
