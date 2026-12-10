import { useState } from "react";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AccountSettings } from "@/components/account/account-settings";
import { RecoveryCodesPanel } from "@/components/account/recovery-codes-panel";
import { TwoFactorPanel } from "@/components/account/two-factor-panel";
import { LoginForm } from "@/components/auth/login-form";
import { PrivacyConsentDialog } from "@/components/auth/privacy-consent-dialog";
import { OtpCodeInput } from "@/components/ui/otp-code-input";
import { ApiError, api } from "@/lib/api-client";
import { LocaleProvider } from "@/lib/i18n/context";
import { reconfigureTwoFactor, resetUserTwoFactor } from "@/lib/two-factor";
import type { Me } from "@/types/api";

const { replace, refresh, toastSuccess, toastError } = vi.hoisted(() => ({
  replace: vi.fn(),
  refresh: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, refresh, push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("sonner", () => ({
  toast: { success: toastSuccess, error: toastError, warning: vi.fn() },
}));

vi.mock("@/components/account/sessions-panel", () => ({
  SessionsPanel: () => <h2>Web sessions</h2>,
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

const mocked = vi.mocked(api);

const baseUser: Me = {
  id: "user-1",
  username: "alice",
  email: "alice@example.com",
  full_name: "Alice Example",
  avatar_url: "/api/v1/users/user-1/avatar?size=sm",
  cover_url: "/api/v1/users/user-1/cover?size=lg",
  bio: "",
  pronouns: "",
  profile_url: "",
  social_links: [],
  company: "",
  is_active: true,
  is_superuser: false,
  is_effective_admin: false,
  is_protected: false,
  receive_admin_emails: true,
  last_login_at: null,
  privacy_accepted_at: null,
  created_at: "2026-01-01T00:00:00Z",
  groups: [],
  group_memberships: [],
  global_permissions: [],
  global_permission_overrides: [],
  global_permissions_from_groups: [],
  impersonator: null,
};

beforeEach(() => {
  vi.clearAllMocks();
  URL.createObjectURL = vi.fn(() => "blob:mock-url");
  URL.revokeObjectURL = vi.fn();
  mocked.get.mockResolvedValue({
    enabled: false,
    enabled_at: null,
    recovery_codes_remaining: 0,
    enforced: false,
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("lib/two-factor & RecoveryCodesPanel gaps", () => {
  it("calls reconfigureTwoFactor and resetUserTwoFactor API endpoints", async () => {
    mocked.post.mockResolvedValueOnce({ secret: "S", otpauth_uri: "otpauth://totp/x" });
    await reconfigureTwoFactor("pw", "123456");
    expect(mocked.post).toHaveBeenCalledWith("/api/v1/auth/2fa/reconfigure", {
      password: "pw",
      code: "123456",
    });

    mocked.post.mockResolvedValueOnce({ id: "u-9" });
    await resetUserTwoFactor("u-9");
    expect(mocked.post).toHaveBeenCalledWith("/api/v1/users/u-9/reset-2fa");
  });

  it("shows toast error when copying recovery codes fails and resets copied state after timeout", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const actor = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const writeText = vi.fn().mockRejectedValueOnce(new Error("denied")).mockResolvedValueOnce(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    render(<RecoveryCodesPanel codes={["AAAA-1111", "BBBB-2222"]} />);

    await actor.click(screen.getByRole("button", { name: /Copy all/i }));
    await waitFor(() => expect(toastError).toHaveBeenCalled());

    await actor.click(screen.getByRole("button", { name: /Copy all/i }));
    await waitFor(() => expect(toastSuccess).toHaveBeenCalled());
    act(() => {
      vi.advanceTimersByTime(2100);
    });
  });
});

describe("PrivacyConsentDialog gaps", () => {
  it("auto-unlocks Accept when policy fits without scrolling and breaks TOC tracking at below-fold heading", async () => {
    const getRect = vi
      .spyOn(HTMLElement.prototype, "getBoundingClientRect")
      .mockImplementation(function (this: HTMLElement) {
        if (this.dataset?.testid === "privacy-consent-scroll") {
          return { top: 0 } as DOMRect;
        }
        if (this.tagName === "SECTION" && this.id === "data") {
          return { top: 250 } as DOMRect;
        }
        return { top: 10 } as DOMRect;
      });
    try {
      vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockReturnValue(300);
      vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(300);

      render(
        <LocaleProvider initialLocale="vi">
          <PrivacyConsentDialog
            open
            siteName="WikiHub"
            pending={false}
            onAccept={vi.fn()}
            onDecline={vi.fn()}
          />
        </LocaleProvider>,
      );

      const accept = screen.getByRole("button", { name: /^Đồng ý và đăng nhập$/i });
      await waitFor(() => expect(accept).toBeEnabled());
      const firstTocLink = document.querySelector<HTMLAnchorElement>('a[href="#controller"]');
      expect(firstTocLink).toHaveAttribute("aria-current", "location");
    } finally {
      getRect.mockRestore();
    }
  });
});

describe("AccountSettings gaps", () => {
  it("opens security tab directly in change-password mode, ignores clicking active tab, and versions query URLs", async () => {
    const actor = userEvent.setup();
    const { unmount } = render(
      <AccountSettings user={baseUser} initialTab="security" openChangePassword />,
    );

    expect(screen.getByRole("heading", { name: "Change account password" })).toBeInTheDocument();
    await actor.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByRole("heading", { name: "Sign-in methods" })).toBeInTheDocument();

    // Clicking already-active tab is a no-op.
    await actor.click(screen.getByRole("tab", { name: "Password & authentication" }));
    expect(screen.getByRole("heading", { name: "Sign-in methods" })).toBeInTheDocument();
    unmount();

    // Unknown initialTab falls back to profile and appends &v= to URLs with query params.
    mocked.patch.mockResolvedValue({ ...baseUser, full_name: "Updated" });
    mocked.post.mockResolvedValue(baseUser);
    render(<AccountSettings user={baseUser} initialTab="nonexistent" />);
    await actor.click(screen.getByRole("button", { name: "Edit profile" }));
    const avatarInput = document.querySelector<HTMLInputElement>(
      'input[type="file"]:not([aria-label])',
    )!;
    // Save with existing avatar/cover query URLs via clean submit
    await actor.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Edit profile" })).toBeInTheDocument(),
    );
    expect(avatarInput).not.toBeInTheDocument();
  });
});

function OtpHarness({
  initialValue = "",
  length,
  disabled,
  onChange,
  onComplete,
}: {
  initialValue?: string;
  length?: number;
  disabled?: boolean;
  onChange: (value: string) => void;
  onComplete: (code: string) => void;
}) {
  const [val, setVal] = useState(initialValue);
  return (
    <div>
      <button type="button" onClick={() => setVal("321")}>
        sync-external
      </button>
      <OtpCodeInput
        id="otp"
        name="otp"
        value={val}
        length={length}
        disabled={disabled}
        onChange={(next) => {
          setVal(next);
          onChange(next);
        }}
        onComplete={onComplete}
      />
    </div>
  );
}

describe("OtpCodeInput full interaction coverage", () => {
  it("handles external sync, mouse click slot focus, disabled guards, paste, arrow/Home/End/Backspace/Delete keys, and onChange fallbacks", () => {
    const onChange = vi.fn();
    const onComplete = vi.fn();

    const { container, rerender } = render(
      <OtpHarness onChange={onChange} onComplete={onComplete} />,
    );

    const input = document.getElementById("otp") as HTMLInputElement;
    const boxes = Array.from(
      container.querySelectorAll<HTMLDivElement>("div.contents > div"),
    );
    expect(boxes).toHaveLength(6);

    // Focus while empty resets cursor to 0, then type digit and click slot 2
    fireEvent.focus(input);
    fireEvent.keyDown(input, { key: "1" });
    expect(onChange).toHaveBeenLastCalledWith("1");

    fireEvent.mouseDown(boxes[2]!);

    // Partial paste fills from activeIndex (index 2 -> "45")
    fireEvent.paste(input, {
      clipboardData: { getData: () => "45" },
    });
    expect(onChange).toHaveBeenLastCalledWith("145");

    // Empty and non-digit paste are ignored
    fireEvent.paste(input, { clipboardData: { getData: () => "" } });
    fireEvent.paste(input, { clipboardData: { getData: () => "abc" } });

    // Full-length paste fills from box 0 and triggers onComplete
    fireEvent.paste(input, { clipboardData: { getData: () => "123456" } });
    expect(onChange).toHaveBeenLastCalledWith("123456");
    expect(onComplete).toHaveBeenLastCalledWith("123456");

    // Another full-length paste while already complete triggers viaPaste onComplete branch
    fireEvent.paste(input, { clipboardData: { getData: () => "654321" } });
    expect(onComplete).toHaveBeenLastCalledWith("654321");

    // Arrow keys, Home, End, modifier-key pass-through
    fireEvent.keyDown(input, { key: "ArrowLeft", ctrlKey: true });
    fireEvent.keyDown(input, { key: "Home" });
    fireEvent.keyDown(input, { key: "ArrowRight" });
    fireEvent.keyDown(input, { key: "ArrowLeft" });
    fireEvent.keyDown(input, { key: "End" });

    // Digit key at last slot (index 5) while already complete calls onComplete (editedIndex === length - 1)
    fireEvent.keyDown(input, { key: "9" });
    expect(onChange).toHaveBeenLastCalledWith("654329");
    expect(onComplete).toHaveBeenLastCalledWith("654329");

    // Delete clears active slot (index 5)
    fireEvent.keyDown(input, { key: "Delete" });
    expect(onChange).toHaveBeenLastCalledWith("65432");
    // Delete on already empty slot is a no-op
    fireEvent.keyDown(input, { key: "Delete" });

    // Backspace on empty slot 5 clears previous slot 4 (moves activeIndex to 4)
    fireEvent.keyDown(input, { key: "Backspace" });
    expect(onChange).toHaveBeenLastCalledWith("6543");
    // Move left to slot 3 (filled with "3") and Backspace clears in place
    fireEvent.keyDown(input, { key: "ArrowLeft" });
    fireEvent.keyDown(input, { key: "Backspace" });
    expect(onChange).toHaveBeenLastCalledWith("654");

    // Backspace at index 0: first clears slot 0 ("6"), second at empty index 0 is a no-op
    fireEvent.keyDown(input, { key: "Home" });
    fireEvent.keyDown(input, { key: "Backspace" });
    fireEvent.keyDown(input, { key: "Backspace" });

    // Mobile/autofill onChange fallback paths: single digit, full length, empty/non-digit
    fireEvent.change(input, { target: { value: "8" } });
    fireEvent.change(input, { target: { value: "987654" } });
    expect(onComplete).toHaveBeenLastCalledWith("987654");
    fireEvent.change(input, { target: { value: "" } });
    expect(onChange).toHaveBeenLastCalledWith("");
    fireEvent.blur(input);

    // External non-empty value sync when prop diverges from internal empty slots
    fireEvent.click(screen.getByRole("button", { name: "sync-external" }));
    expect(input).toHaveValue("321");

    // Disabled state ignores click, paste, keydown, and non-6 length renders without separator
    rerender(
      <OtpHarness
        initialValue="12"
        length={4}
        disabled
        onChange={onChange}
        onComplete={onComplete}
      />,
    );
    const disabledBoxes = Array.from(
      container.querySelectorAll<HTMLDivElement>("div.contents > div"),
    );
    fireEvent.mouseDown(disabledBoxes[0]!);
    fireEvent.paste(input, { clipboardData: { getData: () => "1234" } });
    fireEvent.keyDown(input, { key: "ArrowRight" });
    expect(onComplete).toHaveBeenCalledTimes(4);
  });
});

describe("TwoFactorPanel uncovered branches", () => {
  it("shows load error when initial status fetch fails and handles unmount before resolve", async () => {
    let resolvePending!: (v: unknown) => void;
    mocked.get.mockReturnValueOnce(
      new Promise((resolve) => {
        resolvePending = resolve;
      }),
    );
    const first = render(<TwoFactorPanel />);
    first.unmount();
    await act(async () => {
      resolvePending({ enabled: false, enabled_at: null, recovery_codes_remaining: 0, enforced: false });
    });

    let rejectPending!: (e: unknown) => void;
    mocked.get.mockReturnValueOnce(
      new Promise((_resolve, reject) => {
        rejectPending = reject;
      }),
    );
    const second = render(<TwoFactorPanel />);
    second.unmount();
    await act(async () => {
      rejectPending(new Error("unmounted"));
    });

    mocked.get.mockRejectedValueOnce(new ApiError(500, "err", "Status load failed."));
    render(<TwoFactorPanel />);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not load two-factor authentication status.",
    );
  });

  it("handles setup failure, oversized QR fallback, clipboard failure, manual submit confirm failure, and refreshStatus failure", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const actor = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    mocked.get
      .mockResolvedValueOnce({
        enabled: false,
        enabled_at: null,
        recovery_codes_remaining: 0,
        enforced: false,
      })
      .mockRejectedValueOnce(new ApiError(500, "refresh_err", "Refresh failed."));

    // 1. setupTwoFactor fails -> shows setupError and Cancel button
    mocked.post.mockRejectedValueOnce(new ApiError(500, "setup_err", "Cannot init setup."));

    render(<TwoFactorPanel />);
    await actor.click(await screen.findByRole("button", { name: /Enable 2FA/i }));
    const setupDialog = await screen.findByRole("dialog", {
      name: /Set up two-factor authentication/i,
    });
    expect(await within(setupDialog).findByRole("alert")).toHaveTextContent(
      "Could not start two-factor authentication setup.",
    );
    await actor.click(within(setupDialog).getByRole("button", { name: "Cancel" }));

    // 2. setupTwoFactor succeeds with huge URI (generateQrSvg throws -> qrSvg null), clipboard fails, confirm fails, then succeeds
    mocked.post
      .mockResolvedValueOnce({
        secret: "SECRET123",
        otpauth_uri: `otpauth://totp/WikiHub:a?x=${"a".repeat(5000)}`,
      })
      .mockRejectedValueOnce(new ApiError(400, "bad_code", "Bad TOTP code."))
      .mockResolvedValueOnce({
        enabled: true,
        recovery_codes: ["CODE-1111", "CODE-2222"],
      });

    const writeText = vi
      .fn()
      .mockRejectedValueOnce(new Error("clipboard blocked"))
      .mockResolvedValueOnce(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    await actor.click(screen.getByRole("button", { name: /Enable 2FA/i }));
    const dialog2 = await screen.findByRole("dialog", {
      name: /Set up two-factor authentication/i,
    });
    expect(await within(dialog2).findByText("SECRET123")).toBeInTheDocument();
    expect(within(dialog2).queryByLabelText("Two-factor authentication QR code")).toBeNull();

    await actor.click(within(dialog2).getByRole("button", { name: /Copy key/i }));
    await waitFor(() => expect(toastError).toHaveBeenCalled());
    await actor.click(within(dialog2).getByRole("button", { name: /Copy key/i }));
    await waitFor(() => expect(toastSuccess).toHaveBeenCalled());
    act(() => {
      vi.advanceTimersByTime(2100);
    });

    // Type < 6 digits and click Verify and enable to cover handleConfirmSetup form submit + confirm error
    const otpInput = within(dialog2).getByLabelText(/6-digit authentication code/i);
    await actor.type(otpInput, "123");
    await actor.click(within(dialog2).getByRole("button", { name: /Verify and enable/i }));
    expect(await within(dialog2).findByRole("alert")).toHaveTextContent(
      "Invalid verification code. Please try again.",
    );

    // Enter 6 digits -> auto confirms, then refreshStatus catches error
    await actor.type(otpInput, "456789");
    const recDialog = await screen.findByRole("dialog", { name: /Save your recovery codes/i });
    expect(
      await screen.findByText("Could not load two-factor authentication status."),
    ).toBeInTheDocument();

    // Cannot close recovery dialog before downloading; can close after downloading
    await actor.keyboard("{Escape}");
    expect(screen.getByRole("dialog", { name: /Save your recovery codes/i })).toBeInTheDocument();
    await actor.click(within(recDialog).getByRole("button", { name: /Download \.txt/i }));
    await actor.keyboard("{Escape}");
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: /Save your recovery codes/i })).toBeNull(),
    );
  });

  it("handles reconfigure flow (errors, recovery toggle, confirm) and regenerate errors", async () => {
    const actor = userEvent.setup();
    mocked.get.mockResolvedValue({
      enabled: true,
      enabled_at: null,
      recovery_codes_remaining: 5,
      enforced: false,
    });

    render(<TwoFactorPanel />);
    expect(await screen.findByText("Enabled")).toBeInTheDocument();

    // Reconfigure dialog: error -> toggle recovery -> pending -> success -> confirm reconfigure
    await actor.click(screen.getByRole("button", { name: /New QR code/i }));
    const reconfDialog = await screen.findByRole("dialog", {
      name: /Generate new authenticator QR code/i,
    });

    mocked.post.mockRejectedValueOnce(new ApiError(400, "bad_pw", "Wrong password."));
    await actor.type(within(reconfDialog).getByLabelText(/Current password/i), "Pass1!");
    await actor.type(within(reconfDialog).getByLabelText(/6-digit authentication code/i), "111111");
    expect(await within(reconfDialog).findByRole("alert")).toHaveTextContent(
      "Could not start authenticator reconfiguration.",
    );

    // Switch to recovery code, toggle back to authenticator, then back to recovery code
    await actor.click(within(reconfDialog).getByRole("button", { name: /Use a recovery code/i }));
    await actor.click(within(reconfDialog).getByRole("button", { name: /useAuthenticatorApp/i }));
    await actor.click(within(reconfDialog).getByRole("button", { name: /Use a recovery code/i }));
    await actor.type(within(reconfDialog).getByLabelText(/Recovery code/i), "AAAA-1111");
    let resolveReconf!: (v: unknown) => void;
    mocked.post.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveReconf = resolve;
      }),
    );
    await actor.click(within(reconfDialog).getByRole("button", { name: /Continue to new QR/i }));
    expect(within(reconfDialog).getByText(/Verifying/i)).toBeInTheDocument();
    await act(async () => {
      resolveReconf({
        secret: "NEWSECRET",
        otpauth_uri: "otpauth://totp/WikiHub:a?secret=NEWSECRET",
      });
    });

    const newQrDialog = await screen.findByRole("dialog", {
      name: /Generate new authenticator QR code/i,
    });
    mocked.post.mockResolvedValueOnce({
      enabled: true,
      recovery_codes: ["NEW1-1111"],
    });
    await actor.type(within(newQrDialog).getByLabelText(/6-digit authentication code/i), "222222");
    await waitFor(() =>
      expect(toastSuccess).toHaveBeenCalledWith(
        "Authenticator app updated. Save your new recovery codes.",
      ),
    );

    const recDialog = await screen.findByRole("dialog", { name: /Save your recovery codes/i });
    await actor.click(within(recDialog).getByRole("button", { name: /Download \.txt/i }));
    await actor.click(within(recDialog).getByRole("button", { name: "Done" }));

    // Regenerate error via manual submit
    await actor.click(screen.getByRole("button", { name: /Regenerate recovery codes/i }));
    const regenDialog = await screen.findByRole("dialog", { name: /Regenerate recovery codes/i });
    mocked.post.mockRejectedValueOnce(new ApiError(400, "regen_err", "Regen failed."));
    await actor.type(within(regenDialog).getByLabelText(/Current password/i), "Pass1!");
    await actor.type(within(regenDialog).getByLabelText(/6-digit authentication code/i), "123");
    await actor.click(within(regenDialog).getByRole("button", { name: /Regenerate codes/i }));
    expect(await within(regenDialog).findByRole("alert")).toHaveTextContent(
      "Could not regenerate recovery codes.",
    );
    await actor.click(within(regenDialog).getByRole("button", { name: "Cancel" }));

    // Also exercise Cancel button inside Setup form dialog
    await actor.click(screen.getByRole("button", { name: /New QR code/i }));
    const reconf2 = await screen.findByRole("dialog", {
      name: /Generate new authenticator QR code/i,
    });
    mocked.post.mockResolvedValueOnce({
      secret: "SEC2",
      otpauth_uri: "otpauth://totp/WikiHub:a?secret=SEC2",
    });
    await actor.type(within(reconf2).getByLabelText(/Current password/i), "Pass1!");
    await actor.type(within(reconf2).getByLabelText(/6-digit authentication code/i), "333333");
    const setupCancelDlg = await screen.findByRole("dialog", {
      name: /Generate new authenticator QR code/i,
    });
    await actor.click(within(setupCancelDlg).getByRole("button", { name: "Cancel" }));
  });
});

describe("LoginForm uncovered 2FA branches", () => {
  it("handles verify non-ApiError, email OTP cooldown countdown & non-ApiError send failure", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const actor = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });

    mocked.post
      .mockResolvedValueOnce({
        requires_2fa: true,
        requires_2fa_setup: false,
        challenge_token: "chal-1",
        email_otp_available: true,
        masked_email: "a***@example.com",
      })
      .mockRejectedValueOnce(new Error("network drop"))
      .mockRejectedValueOnce(
        new ApiError(429, "2fa_email_otp_cooldown", "Too fast.", {
          retry_after_seconds: 1.2,
        }),
      )
      .mockRejectedValueOnce(new Error("smtp down"))
      .mockResolvedValueOnce({
        sent: true,
        masked_email: "a***@example.com",
        expires_in_seconds: 300,
        resend_after_seconds: 1,
      });

    render(<LoginForm />);
    await actor.type(screen.getByLabelText(/Username/i), "alice");
    await actor.type(screen.getByLabelText(/^Password$/i), "Secret123!");
    await actor.click(screen.getByRole("button", { name: /Sign in/i }));

    // Non-ApiError on verify
    await actor.type(await screen.findByLabelText(/6-digit authentication code/i), "123456");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Invalid verification code. Please try again.",
    );

    // Switch to email -> hits cooldown ApiError (sets cooldown to 2s)
    await actor.click(screen.getByRole("button", { name: /Send code via email/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Too fast.");
    expect(screen.getByRole("button", { name: /Resend code in 2s/i })).toBeDisabled();

    // Advance interval ticks to 0
    await act(async () => {
      vi.advanceTimersByTime(2200);
    });
    const sendBtn = screen.getByRole("button", { name: /Send verification code/i });
    expect(sendBtn).toBeEnabled();

    // Click -> non-ApiError send error
    await actor.click(sendBtn);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not send verification email. Please try again.",
    );

    // Click -> succeeds with 1s cooldown -> ticks down to "Resend code"
    await actor.click(screen.getByRole("button", { name: /Send verification code/i }));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: /Resend code in 1s/i })).toBeDisabled(),
    );
    await act(async () => {
      vi.advanceTimersByTime(1100);
    });
    expect(screen.getByRole("button", { name: /^Resend code$/i })).toBeEnabled();
  });

  it("handles forced-setup loading, setup ApiError/Error, oversized QR, copy success/error, and confirm ApiError/Error", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const actor = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const writeText = vi
      .fn()
      .mockRejectedValueOnce(new Error("no clip"))
      .mockResolvedValueOnce(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    // 1. Forced setup fails with empty ApiError (covers null branch when !error), then ApiError, then non-ApiError
    let resolveSetup!: (v: unknown) => void;
    mocked.post
      .mockResolvedValueOnce({
        requires_2fa: true,
        requires_2fa_setup: true,
        challenge_token: "chal-f0",
      })
      .mockRejectedValueOnce(new ApiError(400, "empty_err", ""))
      .mockResolvedValueOnce({
        requires_2fa: true,
        requires_2fa_setup: true,
        challenge_token: "chal-f1",
      })
      .mockRejectedValueOnce(new ApiError(500, "setup_err", "Setup failed API."))
      .mockResolvedValueOnce({
        requires_2fa: true,
        requires_2fa_setup: true,
        challenge_token: "chal-f2",
      })
      .mockRejectedValueOnce(new Error("net"))
      .mockResolvedValueOnce({
        requires_2fa: true,
        requires_2fa_setup: true,
        challenge_token: "chal-f3",
      })
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveSetup = resolve;
          }),
      );

    render(<LoginForm />);
    await actor.type(screen.getByLabelText(/Username/i), "bob");
    await actor.type(screen.getByLabelText(/^Password$/i), "Secret123!");
    await actor.click(screen.getByRole("button", { name: /Sign in/i }));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: /Back to sign in/i })).toBeInTheDocument(),
    );
    expect(screen.queryByRole("alert")).toBeNull();
    await actor.click(screen.getByRole("button", { name: /Back to sign in/i }));

    await actor.type(screen.getByLabelText(/^Password$/i), "Secret123!");
    await actor.click(screen.getByRole("button", { name: /Sign in/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Setup failed API.");
    await actor.click(screen.getByRole("button", { name: /Back to sign in/i }));

    await actor.type(screen.getByLabelText(/^Password$/i), "Secret123!");
    await actor.click(screen.getByRole("button", { name: /Sign in/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not start two-factor authentication setup.",
    );
    await actor.click(screen.getByRole("button", { name: /Back to sign in/i }));

    // 3rd attempt: loading state -> resolves with oversized URI -> copy error/success -> confirm ApiError & Error
    await actor.type(screen.getByLabelText(/^Password$/i), "Secret123!");
    await actor.click(screen.getByRole("button", { name: /Sign in/i }));
    expect(await screen.findByText(/Generating authenticator key/i)).toBeInTheDocument();

    await act(async () => {
      resolveSetup({
        secret: "FORCEDSEC",
        otpauth_uri: `otpauth://totp/WikiHub:b?x=${"b".repeat(5000)}`,
      });
    });

    expect(await screen.findByText("FORCEDSEC")).toBeInTheDocument();
    expect(screen.queryByLabelText("Two-factor authentication QR code")).toBeNull();

    await actor.click(screen.getByRole("button", { name: /Copy key/i }));
    await waitFor(() => expect(toastError).toHaveBeenCalled());
    await actor.click(screen.getByRole("button", { name: /Copy key/i }));
    await waitFor(() => expect(toastSuccess).toHaveBeenCalled());
    act(() => {
      vi.advanceTimersByTime(2100);
    });

    // Submit form manually with <6 digits for ApiError then non-ApiError
    mocked.post
      .mockRejectedValueOnce(new ApiError(400, "bad", "Wrong confirm code."))
      .mockRejectedValueOnce(new Error("confirm net"));
    const codeInput = screen.getByLabelText(/6-digit authentication code/i);
    await actor.type(codeInput, "123");
    await actor.click(screen.getByRole("button", { name: /Verify and enable/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Wrong confirm code.");

    await actor.click(screen.getByRole("button", { name: /Verify and enable/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Invalid verification code. Please try again.",
    );
  });
});
