import { act, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ImageCropDialog } from "@/components/account/image-crop-dialog";
import {
  UserStatusBadge,
  UserStatusBubble,
  UserStatusDialog,
  isUserStatusActive,
} from "@/components/account/status-dialog";
import {
  Avatar,
  CroppedAvatarImage,
  avatarInitials,
  croppedImageStyle,
  getUserAvatarColor,
  resolveAvatarUrl,
  useGifPairSync,
  versionedAvatarUrl,
} from "@/components/ui/avatar";
import { api } from "@/lib/api-client";
import { LocaleProvider } from "@/lib/i18n/context";

const { routerRefresh, toastSuccess, toastError } = vi.hoisted(() => ({
  routerRefresh: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: routerRefresh, push: vi.fn() }),
}));

vi.mock("sonner", () => ({
  toast: { success: toastSuccess, error: toastError, warning: vi.fn() },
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

describe("avatar.tsx coverage", () => {
  it("computes colors, initials, resolved URLs, and versioned URLs", () => {
    expect(getUserAvatarColor("")).toContain("bg-blue-100");
    expect(getUserAvatarColor("alice")).toMatch(/^bg-/);

    expect(avatarInitials(null, null)).toBe("?");
    expect(avatarInitials("   ", "   ")).toBe("?");
    expect(avatarInitials("Alice Brown", "ab")).toBe("AB");
    expect(avatarInitials(null, "bob")).toBe("B");

    expect(resolveAvatarUrl(null)).toBeNull();
    expect(resolveAvatarUrl("   ")).toBeNull();
    expect(resolveAvatarUrl("http://backend:8000/api/v1/users/u1/avatar")).toBe(
      "/api/v1/users/u1/avatar",
    );
    expect(resolveAvatarUrl("https://cdn.test/img.png")).toBe("https://cdn.test/img.png");

    expect(versionedAvatarUrl(null, "2026-01-01T00:00:00Z")).toBeNull();
    expect(versionedAvatarUrl("/a.png", null)).toBe("/a.png");
    expect(versionedAvatarUrl("/a.png?v=1", "2026-01-01T00:00:00Z")).toBe("/a.png?v=1");
    expect(versionedAvatarUrl("/a.png", "not-a-date")).toBe("/a.png");
    expect(versionedAvatarUrl("/a.png", "2026-01-01T00:00:00Z")).toMatch(/^\/a\.png\?v=\d+$/);
  });

  it("handles landscape and portrait crop styles and useGifPairSync lifecycle", () => {
    const landscape = croppedImageStyle({ zoom: 2, x: 0.1, y: -0.1 }, { width: 400, height: 200 }, 1);
    expect(landscape.height).toBe("200%");
    expect(landscape.width).toBe("400%");

    const portrait = croppedImageStyle({ zoom: 2, x: 0, y: 0.1 }, { width: 200, height: 400 }, 1);
    expect(portrait.width).toBe("200%");
    expect(portrait.height).toBe("400%");

    const { result, rerender } = renderHook(
      ({ enabled, token }) => useGifPairSync(enabled, token),
      { initialProps: { enabled: false, token: "t1" } },
    );

    act(() => {
      result.current.onAvatarLoad();
      result.current.onCoverLoad();
    });
    expect(result.current.syncKey).toBe(0);

    rerender({ enabled: true, token: "t1" });
    act(() => {
      result.current.onAvatarLoad();
    });
    expect(result.current.syncKey).toBe(1);
    // Calling load again when already synced keeps syncKey at 1.
    act(() => {
      result.current.onCoverLoad();
    });
    expect(result.current.syncKey).toBe(1);

    // Changing resetToken resets syncKey to 0 until both load again.
    rerender({ enabled: true, token: "t2" });
    expect(result.current.syncKey).toBe(0);
    act(() => {
      result.current.onAvatarLoad();
    });
    expect(result.current.syncKey).toBe(0);
    act(() => {
      result.current.onCoverLoad();
    });
    expect(result.current.syncKey).toBe(1);
  });

  it("renders CroppedAvatarImage on load, pre-complete effect, error, and Avatar with cropped GIF", () => {
    const onImageLoad = vi.fn();
    const onError = vi.fn();
    render(
      <CroppedAvatarImage
        src="/anim.gif"
        alt="Anim"
        crop={{ zoom: 1.5, x: 0.1, y: 0 }}
        contentType="image/gif"
        onImageLoad={onImageLoad}
        onError={onError}
      />,
    );
    const img = document.querySelector("img")!;
    expect(img).toHaveClass("object-cover");
    Object.defineProperties(img, {
      naturalWidth: { configurable: true, value: 200 },
      naturalHeight: { configurable: true, value: 400 },
    });
    fireEvent.load(img);
    expect(onImageLoad).toHaveBeenCalledWith({ width: 200, height: 400 });
    expect(img.style.width).toBe("150%");

    fireEvent.error(img);
    expect(onError).toHaveBeenCalledTimes(1);

    // Cached/pre-completed image triggers useEffect branch.
    Object.defineProperty(HTMLImageElement.prototype, "complete", {
      configurable: true,
      get: () => true,
    });
    Object.defineProperty(HTMLImageElement.prototype, "naturalWidth", {
      configurable: true,
      get: () => 300,
    });
    Object.defineProperty(HTMLImageElement.prototype, "naturalHeight", {
      configurable: true,
      get: () => 300,
    });
    try {
      const onCachedLoad = vi.fn();
      render(
        <Avatar
          name="Alice"
          src="http://backend:8000/api/v1/users/u1/avatar"
          crop={{ zoom: 2, x: 0, y: 0 }}
          contentType="image/gif"
        />,
      );
      render(<Avatar name="Alice Brown" />);
      render(<Avatar name="Plain" src="/plain.png" />);
      render(
        <CroppedAvatarImage
          src="/cached.gif"
          crop={{ zoom: 1, x: 0, y: 0 }}
          contentType="image/gif"
          onImageLoad={onCachedLoad}
        />,
      );
      expect(onCachedLoad).toHaveBeenCalledWith({ width: 300, height: 300 });
    } finally {
      Reflect.deleteProperty(HTMLImageElement.prototype, "complete");
      Reflect.deleteProperty(HTMLImageElement.prototype, "naturalWidth");
      Reflect.deleteProperty(HTMLImageElement.prototype, "naturalHeight");
    }
  });
});

describe("ImageCropDialog coverage", () => {
  const drawImage = vi.fn();

  beforeEach(() => {
    URL.createObjectURL = vi.fn(() => "blob:crop-src");
    URL.revokeObjectURL = vi.fn();
    HTMLElement.prototype.setPointerCapture = vi.fn();
    vi.stubGlobal(
      "Image",
      class {
        naturalWidth = 1200;
        naturalHeight = 600;
        onload: (() => void) | null = null;
        onerror: (() => void) | null = null;
        set src(_value: string) {
          queueMicrotask(() => this.onload?.());
        }
      },
    );
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe() {}
        disconnect() {}
      },
    );
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({
      width: 240,
      height: 240,
    } as DOMRect);
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      drawImage,
    } as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation((cb) => {
      cb(new Blob(["ok"], { type: "image/png" }));
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    drawImage.mockClear();
    toastError.mockClear();
  });

  it("handles image load error and cancel close", async () => {
    vi.stubGlobal(
      "Image",
      class {
        onload: (() => void) | null = null;
        onerror: (() => void) | null = null;
        set src(_value: string) {
          queueMicrotask(() => this.onerror?.());
        }
      },
    );
    const onClose = vi.fn();
    render(
      <ImageCropDialog
        file={new File(["bad"], "bad.png", { type: "image/png" })}
        kind="avatar"
        onApply={vi.fn()}
        onClose={onClose}
      />,
    );

    expect(await screen.findByRole("alert")).toHaveTextContent("Could not open this image.");
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("handles initialCrop, pointer drag/cancel, shift-arrow keys, and non-arrow keys", async () => {
    const onApply = vi.fn();
    const onClose = vi.fn();
    render(
      <ImageCropDialog
        file={new File(["png"], "pic.png", { type: "image/png" })}
        kind="avatar"
        initialCrop={{ zoom: 1.5, x: 0.1, y: -0.1 }}
        onApply={onApply}
        onClose={onClose}
      />,
    );

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Use image" })).toBeEnabled(),
    );
    const position = screen.getByRole("group", {
      name: "Image position. Use arrow keys to move.",
    });

    // Pointer move without down is ignored
    fireEvent.pointerMove(position, { clientX: 50, clientY: 50 });
    // Drag with pointerDown -> pointerMove -> pointerUp
    fireEvent.pointerDown(position, { clientX: 100, clientY: 100, pointerId: 1 });
    fireEvent.pointerMove(position, { clientX: 120, clientY: 110 });
    fireEvent.pointerUp(position);
    // Drag with pointerCancel
    fireEvent.pointerDown(position, { clientX: 100, clientY: 100, pointerId: 2 });
    fireEvent.pointerCancel(position);

    // Shift+Arrow and unrelated key
    fireEvent.keyDown(position, { key: "ArrowLeft", shiftKey: true });
    fireEvent.keyDown(position, { key: "Enter" });

    // Escape triggers onOpenChange(false) -> onClose
    fireEvent.keyDown(position, { key: "Escape" });
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });

  it("handles missing 2d context, oversized cover GIF, oversized cropped avatar/cover, and crop error", async () => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    const { unmount } = render(
      <ImageCropDialog
        file={new File(["png"], "pic.png", { type: "image/png" })}
        kind="avatar"
        onApply={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Use image" })).toBeEnabled(),
    );
    // Clicking apply when getContext returns null triggers cropSaveError
    fireEvent.click(screen.getByRole("button", { name: "Use image" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not prepare this image. Try another file.",
    );
    unmount();

    // Oversized animated GIF cover
    const bigCoverGif = new File(["GIF89a"], "big-cover.gif", { type: "image/gif" });
    Object.defineProperty(bigCoverGif, "size", { value: 11 * 1024 * 1024 });
    const g = render(
      <ImageCropDialog
        file={bigCoverGif}
        kind="cover"
        onApply={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Use image" })).toBeEnabled(),
    );
    fireEvent.click(screen.getByRole("button", { name: "Use image" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Profile covers must be 10 MB or smaller.",
    );
    g.unmount();

    // Oversized cropped non-GIF (avatar & cover)
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      drawImage,
    } as unknown as CanvasRenderingContext2D);
    const tenMbPlus = new Uint8Array(10 * 1024 * 1024 + 1);
    vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation((cb) => {
      cb(new Blob([tenMbPlus], { type: "image/png" }));
    });

    for (const [kind, msg] of [
      ["avatar", "Profile pictures must be 10 MB or smaller."],
      ["cover", "Profile covers must be 10 MB or smaller."],
    ] as const) {
      const view = render(
        <ImageCropDialog
          file={new File(["x"], "x.png", { type: "image/png" })}
          kind={kind}
          onApply={vi.fn()}
          onClose={vi.fn()}
        />,
      );
      await waitFor(() =>
        expect(screen.getByRole("button", { name: "Use image" })).toBeEnabled(),
      );
      fireEvent.click(screen.getByRole("button", { name: "Use image" }));
      expect(await screen.findByRole("alert")).toHaveTextContent(msg);
      view.unmount();
    }
  });
});

describe("status-dialog.tsx coverage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
  });

  it("checks isUserStatusActive, UserStatusBadge, and UserStatusBubble variants", () => {
    expect(isUserStatusActive(null)).toBe(false);
    expect(isUserStatusActive({ status_emoji: "", status_text: "" })).toBe(false);
    expect(isUserStatusActive({ status_emoji: "🚀", status_expires_at: null })).toBe(true);
    expect(isUserStatusActive({ status_text: "Busy", status_expires_at: "not-a-date" })).toBe(true);
    expect(
      isUserStatusActive({
        status_text: "Past",
        status_expires_at: new Date(Date.now() - 10_000).toISOString(),
      }),
    ).toBe(false);

    // Inactive badge -> null
    const { container, rerender } = render(<UserStatusBadge user={null} />);
    expect(container.firstChild).toBeNull();

    // Span badge (no onClick) with expiry tooltip and emoji only
    rerender(
      <UserStatusBadge
        user={{
          status_emoji: "🔥",
          status_text: "",
          status_expires_at: new Date(Date.now() + 60_000).toISOString(),
        }}
      />,
    );
    expect(screen.getByText("🔥")).toBeInTheDocument();

    // Button badge (with onClick) with text only
    const onBadgeClick = vi.fn();
    rerender(
      <UserStatusBadge
        user={{ status_emoji: "", status_text: "Focusing" }}
        onClick={onBadgeClick}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Focusing" }));
    expect(onBadgeClick).toHaveBeenCalledTimes(1);

    // UserStatusBubble without onClick (static div), owner unset and non-owner active
    rerender(<UserStatusBubble user={{}} isOwner />);
    expect(screen.getByText("What's happening?")).toBeInTheDocument();

    rerender(
      <UserStatusBubble
        user={{
          status_emoji: "",
          status_text: "Reading",
          status_expires_at: new Date(Date.now() + 60_000).toISOString(),
        }}
        isOwner={false}
      />,
    );
    expect(screen.getByText("Reading")).toBeInTheDocument();
  });

  it("handles emoji picker categories/selection/custom input, duration select, recents, vi locale, and error paths", async () => {
    const actor = userEvent.setup();
    window.localStorage.setItem("wikihub:recent-statuses", "{broken");
    const onOpenChange = vi.fn();

    const first = render(
      <LocaleProvider initialLocale="vi">
        <UserStatusDialog
          open
          onOpenChange={onOpenChange}
          user={{ status_emoji: null, status_text: null }}
        />
      </LocaleProvider>,
    );

    // Emoji picker open -> switch category -> pick emoji
    await actor.click(screen.getByRole("button", { name: /Chọn biểu tượng/i }));
    await actor.click(screen.getByRole("button", { name: /Công việc/i }));
    await actor.click(screen.getByRole("button", { name: "🚀" }));

    // Reopen emoji picker and type custom emoji
    await actor.click(screen.getByRole("button", { name: /Chọn biểu tượng/i }));
    const customInput = screen.getByPlaceholderText("Type any emoji");
    await actor.clear(customInput);
    await actor.type(customInput, "✨");
    await actor.keyboard("{Escape}");

    // Change duration to never -> shows "Không tự động hết hạn" and saves with null expiry
    await actor.click(document.getElementById("user-status-duration")!);
    const neverItem = await screen.findByRole("menuitemradio", { name: /Không tự động xóa/i });
    await actor.click(neverItem);
    expect(screen.getByText("Không tự động hết hạn")).toBeInTheDocument();

    // Save fails -> toastError
    vi.mocked(api.patch).mockRejectedValueOnce(new Error("fail"));
    await actor.type(document.getElementById("user-status-text")!, "In a meeting");
    await actor.click(screen.getByRole("button", { name: /Lưu trạng thái/i }));
    await waitFor(() => expect(toastError).toHaveBeenCalled());

    // Save in progress ignores Escape (onOpenChange guard when pending === true)
    let resolvePending!: (v: unknown) => void;
    vi.mocked(api.patch).mockReturnValueOnce(
      new Promise((resolve) => {
        resolvePending = resolve;
      }),
    );
    const setItemSpy = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("quota");
    });
    await actor.click(screen.getByRole("button", { name: /Lưu trạng thái/i }));
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(onOpenChange).not.toHaveBeenCalled();
    await act(async () => {
      resolvePending({
        username: "ann",
        status_emoji: "✨",
        status_text: "In a meeting",
        status_expires_at: null,
      });
    });
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    setItemSpy.mockRestore();
    first.unmount();

    // Reopen with valid recent statuses and test clicking a recent + Cancel + clear error + empty submit
    window.localStorage.setItem(
      "wikihub:recent-statuses",
      JSON.stringify([
        { emoji: "🎯", text: "Deep work" },
        { emoji: "☕", text: "Coffee break" },
      ]),
    );
    const onOpenChange2 = vi.fn();
    render(
      <UserStatusDialog
        open
        onOpenChange={onOpenChange2}
        user={{
          status_emoji: "🎯",
          status_text: "Deep work",
          status_expires_at: null,
        }}
      />,
    );

    // Click recent item
    await actor.click(screen.getByRole("button", { name: /Coffee break/i }));
    expect(document.getElementById("user-status-text")).toHaveValue("Coffee break");

    // Clear error path
    vi.mocked(api.patch).mockRejectedValueOnce(new Error("clear-fail"));
    await actor.click(screen.getByRole("button", { name: /Delete status/i }));
    await waitFor(() => expect(toastError).toHaveBeenCalledTimes(2));

    // Submitting empty form (both emoji & text blank) triggers clear()
    await actor.click(screen.getByRole("button", { name: /Choose emoji/i }));
    await actor.clear(screen.getByPlaceholderText("Type any emoji"));
    await actor.keyboard("{Escape}");
    await actor.clear(document.getElementById("user-status-text")!);
    vi.mocked(api.patch).mockResolvedValueOnce({ username: "ann" } as never);
    fireEvent.submit(document.getElementById("user-status-text")!.closest("form")!);
    await waitFor(() =>
      expect(api.patch).toHaveBeenLastCalledWith("/api/v1/users/me", {
        clear_status: true,
      }),
    );

    // Cancel button calls onOpenChange(false)
    await actor.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onOpenChange2).toHaveBeenCalledWith(false);
  });
});
