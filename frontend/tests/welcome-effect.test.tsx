import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { WelcomeEffectDialog } from "@/components/users/welcome-effect-dialog";
import { WelcomeEffectOverlay } from "@/components/users/welcome-effect-overlay";
import { UserProfileTrigger } from "@/components/users/user-profile-trigger";
import { api } from "@/lib/api-client";

const { toastSuccess, toastError } = vi.hoisted(() => ({
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("sonner", () => ({ toast: { success: toastSuccess, error: toastError } }));
vi.mock("@/lib/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api-client")>()),
  api: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn(), delete: vi.fn() },
}));

const mockedApi = vi.mocked(api);

describe("WelcomeEffectOverlay", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: vi.fn().mockImplementation(() => ({
        matches: true, // reduced motion in jsdom so canvas isn't required
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    });
  });

  it("renders owner greeting and custom message, and allows skipping", async () => {
    const user = userEvent.setup();
    const onComplete = vi.fn();

    render(
      <WelcomeEffectOverlay
        effect="phoenix"
        ownerName="Alice"
        message="Welcome to my sanctuary!"
        onComplete={onComplete}
      />,
    );

    expect(screen.getByText("Welcome to Alice's Home")).toBeInTheDocument();
    expect(screen.getByText("Welcome to my sanctuary!")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Skip" }));
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it("hides the greeting banner text when no custom greeting is set", () => {
    render(
      <WelcomeEffectOverlay
        effect="hacker"
        ownerName="Alice"
        message=""
        onComplete={vi.fn()}
      />,
    );

    expect(screen.queryByText("Welcome to Alice's Home")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Skip" })).toBeInTheDocument();
  });

  it("renders canvas safely even if shadowBlur cannot be redefined on low-end contexts", () => {
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: vi.fn().mockImplementation(() => ({
        matches: false,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    });
    const origHw = navigator.hardwareConcurrency;
    Object.defineProperty(navigator, "hardwareConcurrency", { configurable: true, value: 2 });

    const ctxStub: Record<string, unknown> = {
      setTransform: vi.fn(),
      clearRect: vi.fn(),
      fillRect: vi.fn(),
      strokeRect: vi.fn(),
      roundRect: vi.fn(),
      save: vi.fn(),
      restore: vi.fn(),
      beginPath: vi.fn(),
      closePath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      quadraticCurveTo: vi.fn(),
      bezierCurveTo: vi.fn(),
      arc: vi.fn(),
      rect: vi.fn(),
      ellipse: vi.fn(),
      fill: vi.fn(),
      stroke: vi.fn(),
      clip: vi.fn(),
      translate: vi.fn(),
      rotate: vi.fn(),
      scale: vi.fn(),
      fillText: vi.fn(),
      measureText: vi.fn(() => ({ width: 0 })),
      setLineDash: vi.fn(),
      createRadialGradient: () => ({ addColorStop: vi.fn() }),
      createLinearGradient: () => ({ addColorStop: vi.fn() }),
    };
    Object.defineProperty(ctxStub, "shadowBlur", {
      get: () => 0,
      set: () => {},
      configurable: false,
    });
    const getCtxSpy = vi
      .spyOn(HTMLCanvasElement.prototype, "getContext")
      .mockReturnValue(ctxStub as unknown as CanvasRenderingContext2D);
    const rafCallbacks: FrameRequestCallback[] = [];
    const rafSpy = vi
      .spyOn(window, "requestAnimationFrame")
      .mockImplementation((cb) => {
        rafCallbacks.push(cb);
        return rafCallbacks.length;
      });
    const cancelSpy = vi.spyOn(window, "cancelAnimationFrame").mockImplementation(() => {});

    const { unmount } = render(
      <WelcomeEffectOverlay
        effect="vice"
        ownerName="Alice"
        message="Hello"
        onComplete={vi.fn()}
      />,
    );

    expect(rafSpy).toHaveBeenCalled();
    // Simulate a rAF timestamp earlier than performance.now()
    rafCallbacks[0]?.(-10);
    unmount();

    getCtxSpy.mockRestore();
    rafSpy.mockRestore();
    cancelSpy.mockRestore();
    Object.defineProperty(navigator, "hardwareConcurrency", { configurable: true, value: origHw });
  });
});

describe("WelcomeEffectOverlay timers", () => {
  it("is not restarted or frozen by a parent re-render with a new onComplete", () => {
    vi.useFakeTimers();
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: vi.fn().mockImplementation(() => ({
        matches: true,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    });
    const first = vi.fn();
    const second = vi.fn();
    const { rerender } = render(
      <WelcomeEffectOverlay effect="tet" ownerName="Alice" onComplete={first} />,
    );
    vi.advanceTimersByTime(3000);
    rerender(<WelcomeEffectOverlay effect="tet" ownerName="Alice" onComplete={second} />);
    vi.advanceTimersByTime(2100);
    // finished once, on the original schedule, through the latest callback
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });
});

describe("WelcomeEffectDialog", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: vi.fn().mockImplementation(() => ({
        matches: true,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    });
  });

  it("lets permitted owner preview a theme in the stacked Home preview modal and save via /users/me", async () => {
    const user = userEvent.setup();
    const onPreview = vi.fn();
    const onSaved = vi.fn();
    const onOpenChange = vi.fn();

    mockedApi.patch.mockResolvedValueOnce({
      username: "alice",
      welcome_effect: "hacker",
      welcome_message: "Access granted",
    });

    render(
      <WelcomeEffectDialog
        open
        onOpenChange={onOpenChange}
        targetName="Alice"
        targetUsername="alice"
        isOwner
        initialEffect=""
        initialMessage=""
        onPreview={onPreview}
        onSaved={onSaved}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Preview Hacker" }));
    expect(onPreview).toHaveBeenCalledWith("hacker", "");
    expect(
      screen.getByRole("heading", { name: "Home preview — Hacker" }),
    ).toBeInTheDocument();

    // "Use this theme" selects and saves in one step
    await user.click(screen.getByRole("button", { name: "Use this theme" }));
    await waitFor(() => {
      expect(mockedApi.patch).toHaveBeenCalledWith("/api/v1/users/me", {
        welcome_effect: "hacker",
        welcome_message: "",
      });
    });
    expect(onSaved).toHaveBeenCalledWith("hacker", "Access granted");
    expect(toastSuccess).toHaveBeenCalled();
  });

  it("does not offer holiday themes: those come from the seasonal theme", () => {
    render(
      <WelcomeEffectDialog
        open
        onOpenChange={vi.fn()}
        targetName="Alice"
        targetUsername="alice"
        isOwner
        initialEffect=""
        initialMessage=""
        onSaved={vi.fn()}
      />,
    );

    expect(screen.getByRole("button", { name: "Preview Hacker" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Festivals" })).toBeNull();
    for (const name of ["Lunar New Year", "Halloween", "Christmas", "Mid-Autumn"]) {
      expect(screen.queryByRole("button", { name: `Preview ${name}` })).toBeNull();
    }
  });

  it("lets administrator update another member's welcome effect via /users/{id}", async () => {
    const user = userEvent.setup();
    const onSaved = vi.fn();

    mockedApi.patch.mockResolvedValueOnce({
      welcome_effect: "admin",
      welcome_message: "",
    });

    render(
      <WelcomeEffectDialog
        open
        onOpenChange={vi.fn()}
        targetUserId="user-123"
        targetName="Bob"
        isOwner={false}
        initialEffect=""
        initialMessage=""
        onPreview={vi.fn()}
        onSaved={onSaved}
      />,
    );

    await user.click(screen.getByRole("button", { name: /^Admin/i }));
    await user.click(screen.getByRole("button", { name: "Save effect" }));

    await waitFor(() => {
      expect(mockedApi.patch).toHaveBeenCalledWith("/api/v1/users/user-123", {
        welcome_effect: "admin",
        welcome_message: "",
      });
    });
    expect(onSaved).toHaveBeenCalledWith("admin", "");
  });

  it.each([
    ["their own", true],
    ["another member's", false],
  ])("trusts what was sent when the server does not repeat it (%s)", async (_whose, isOwner) => {
    const user = userEvent.setup();
    const onSaved = vi.fn();
    const changed = vi.fn();
    window.addEventListener("wikihub:user-welcome-changed", changed);
    mockedApi.patch.mockResolvedValueOnce({ username: "bob" });
    try {
      render(
        <WelcomeEffectDialog
          open
          onOpenChange={vi.fn()}
          targetUserId="user-123"
          targetName="Bob"
          isOwner={isOwner}
          initialEffect="hacker"
          initialMessage=""
          onSaved={onSaved}
        />,
      );
      await user.click(screen.getByRole("button", { name: "Save effect" }));
      await waitFor(() => expect(onSaved).toHaveBeenCalledWith("hacker", ""));
      expect(changed).toHaveBeenCalledTimes(1);
      expect(changed.mock.calls[0]![0].detail).toEqual({
        username: "bob",
        welcome_effect: "hacker",
        welcome_message: "",
      });
    } finally {
      window.removeEventListener("wikihub:user-welcome-changed", changed);
    }
  });
});

describe("UserProfileTrigger quick profile welcome effect", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: vi.fn().mockImplementation(() => ({
        matches: true,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    });
  });

  it("renders matching welcome theme badge and greeting in quick profile popover", async () => {
    const user = userEvent.setup();
    mockedApi.get.mockResolvedValueOnce({
      username: "admin",
      full_name: "WikiHub Administrator",
      avatar_url: null,
      bio: "",
      pronouns: "",
      profile_url: "",
      social_links: [],
      company: "",
      welcome_effect: "phoenix",
      welcome_message: "Welcome to my home!",
      email: "admin@wikihub.local",
      created_at: "2026-01-01T00:00:00Z",
      last_active_at: null,
      is_workspace_admin: true,
    });

    render(<UserProfileTrigger username="admin" fullName="WikiHub Administrator" />);
    await user.click(screen.getByRole("button", { name: "WikiHub Administrator" }));

    await waitFor(() => {
      expect(screen.getByText("Welcome to my home!")).toBeInTheDocument();
    });
    expect(screen.getByText("Phoenix")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "View profile" })).toBeInTheDocument();
  });
});
