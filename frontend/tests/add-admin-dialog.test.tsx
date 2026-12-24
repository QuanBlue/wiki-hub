import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { AddAdminDialog } from "@/components/admin/add-admin-dialog";
import { api, ApiError } from "@/lib/api-client";
import { toast } from "sonner";
import type { Page, User } from "@/types/api";

const emailMocks = vi.hoisted(() => ({
  canEmail: false,
  notifyAdminGranted: vi.fn(),
  notifyAccountEmail: vi.fn(),
}));

vi.mock("@/components/admin/account-email-option", () => ({
  useCanEmailAccounts: () => emailMocks.canEmail,
  notifyAdminGranted: (...args: any[]) => emailMocks.notifyAdminGranted(...args),
  notifyAccountEmail: (...args: any[]) => emailMocks.notifyAccountEmail(...args),
}));

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/lib/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api-client")>()),
  api: {
    get: vi.fn(),
    patch: vi.fn(),
    post: vi.fn(),
  },
}));

function member(id: string, username: string): User {
  return {
    id,
    username,
    email: `${username}@corp.com`,
    full_name: `User ${username}`,
    is_superuser: false,
    is_protected: false,
    receive_admin_emails: true,
    status: "active",
    role: "member",
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    global_permissions: [],
  } as unknown as User;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(api.get).mockResolvedValue({
    items: [member("u-1", "alice"), member("u-2", "bob")],
    total: 2,
    limit: 100,
    offset: 0,
  } as Page<User>);
});

describe("AddAdminDialog", () => {
  it("does not render when viewer is not a system admin", () => {
    const { container } = render(<AddAdminDialog viewerIsSystemAdmin={false} />);
    expect(container.firstChild).toBeNull();
  });

  it("opens dialog on click and displays eligible members", async () => {
    const user = userEvent.setup();
    render(<AddAdminDialog viewerIsSystemAdmin={true} />);

    const trigger = screen.getByRole("button", { name: /add administrator/i });
    await user.click(trigger);

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText(/promote an existing workspace member/i)).toBeInTheDocument();

    await waitFor(() => {
      expect(api.get).toHaveBeenCalledWith(
        expect.stringContaining("/api/v1/users?role=member"),
      );
    });
  });

  it("submits promote member request with receive_admin_emails=false by default", async () => {
    vi.mocked(api.patch).mockResolvedValue({} as any);
    const user = userEvent.setup();
    render(<AddAdminDialog viewerIsSystemAdmin={true} />);

    await user.click(screen.getByRole("button", { name: /add administrator/i }));

    const submitBtn = screen.getByRole("button", { name: /add as administrator/i });
    expect(submitBtn).toBeDisabled();

    // Select a member
    const selectTrigger = screen.getByRole("button", { name: /workspace member/i });
    await user.click(selectTrigger);
    await user.click(screen.getByText("User alice (@alice)"));

    await waitFor(() => {
      expect(screen.getByText(/alice@corp\.com/)).toBeInTheDocument();
    });
    expect(api.get).toHaveBeenCalledTimes(1);
    expect(submitBtn).not.toBeDisabled();

    await user.click(submitBtn);

    expect(api.patch).toHaveBeenCalledWith("/api/v1/users/u-1", {
      is_superuser: true,
      receive_admin_emails: false,
    });
    expect(refresh).toHaveBeenCalled();
  });

  it("allows turning on receive_admin_emails before promoting", async () => {
    vi.mocked(api.patch).mockResolvedValue({} as any);
    const user = userEvent.setup();
    render(<AddAdminDialog viewerIsSystemAdmin={true} />);

    await user.click(screen.getByRole("button", { name: /add administrator/i }));

    // Select a member
    const selectTrigger = screen.getByRole("button", { name: /workspace member/i });
    await user.click(selectTrigger);
    await user.click(screen.getByText("User alice (@alice)"));

    await waitFor(() => {
      expect(screen.getByText(/alice@corp\.com/)).toBeInTheDocument();
    });

    // Toggle switch on
    const emailSwitch = screen.getByRole("switch");
    expect(emailSwitch).toHaveAttribute("aria-checked", "false");
    await user.click(emailSwitch);
    expect(emailSwitch).toHaveAttribute("aria-checked", "true");

    const submitBtn = screen.getByRole("button", { name: /add as administrator/i });
    await user.click(submitBtn);

    expect(api.patch).toHaveBeenCalledWith("/api/v1/users/u-1", {
      is_superuser: true,
      receive_admin_emails: true,
    });
  });

  it("switches to create tab and creates a brand new administrator", async () => {
    vi.mocked(api.get).mockImplementation(async (url: string) => {
      if (url.includes("?q=")) {
        return { items: [], total: 0, limit: 10, offset: 0 } as any;
      }
      return { items: [member("u-1", "alice")], total: 1, limit: 100, offset: 0 } as any;
    });
    vi.mocked(api.post).mockResolvedValue(member("u-new", "charlie"));

    const user = userEvent.setup();
    render(<AddAdminDialog viewerIsSystemAdmin={true} />);

    await user.click(screen.getByRole("button", { name: /add administrator/i }));

    // Switch to Create Tab
    const createTabBtn = screen.getByRole("button", { name: /create new administrator/i });
    await user.click(createTabBtn);

    expect(screen.getByLabelText(/first name/i)).toBeInTheDocument();

    await user.type(screen.getByLabelText(/first name/i), "Charlie");
    await user.type(screen.getByLabelText(/username/i), "charlie");
    await user.type(screen.getByLabelText(/e-mail/i), "charlie@corp.com");
    await user.type(screen.getByLabelText(/temporary password/i), "Secret123!");

    await waitFor(() => {
      expect(screen.getByText("Available")).toBeInTheDocument();
    });

    const createBtn = screen.getByRole("button", { name: /create administrator/i });
    await user.click(createBtn);

    expect(api.post).toHaveBeenCalledWith("/api/v1/users", {
      full_name: "Charlie",
      username: "charlie",
      email: "charlie@corp.com",
      password: "Secret123!",
      is_superuser: true,
      receive_admin_emails: false,
    });
    expect(refresh).toHaveBeenCalled();
  });

  it("displays error when promote fails", async () => {
    vi.mocked(api.patch).mockRejectedValue(new ApiError(400, "forbidden", "Permission denied"));
    const user = userEvent.setup();
    render(<AddAdminDialog viewerIsSystemAdmin={true} />);

    await user.click(screen.getByRole("button", { name: /add administrator/i }));

    const selectTrigger = screen.getByRole("button", { name: /workspace member/i });
    await user.click(selectTrigger);
    await user.click(screen.getByText("User alice (@alice)"));

    await waitFor(() => {
      expect(screen.getByText(/alice@corp\.com/)).toBeInTheDocument();
    });

    const submitBtn = screen.getByRole("button", { name: /add as administrator/i });
    await user.click(submitBtn);

    await waitFor(() => {
      expect(screen.getByText("Permission denied")).toBeInTheDocument();
    });
  });

  it("handles email notifications when promoting a member", async () => {
    emailMocks.canEmail = true;
    emailMocks.notifyAdminGranted.mockResolvedValueOnce({ email_sent: true });
    vi.mocked(api.patch).mockResolvedValue({} as any);

    const user = userEvent.setup();
    render(<AddAdminDialog viewerIsSystemAdmin={true} />);

    await user.click(screen.getByRole("button", { name: /add administrator/i }));
    await user.click(screen.getByRole("button", { name: /workspace member/i }));
    await user.click(screen.getByText("User alice (@alice)"));
    await user.click(screen.getByRole("button", { name: /add as administrator/i }));

    await waitFor(() => {
      expect(emailMocks.notifyAdminGranted).toHaveBeenCalledWith("u-1");
    });

    // Test when outcome email fails
    emailMocks.notifyAdminGranted.mockResolvedValueOnce({ email_sent: false });
    await user.click(screen.getByRole("button", { name: /add administrator/i }));
    await user.click(screen.getByRole("button", { name: /workspace member/i }));
    await user.click(screen.getByText("User alice (@alice)"));
    await user.click(screen.getByRole("button", { name: /add as administrator/i }));

    await waitFor(() => {
      expect(emailMocks.notifyAdminGranted).toHaveBeenCalledTimes(2);
    });
    emailMocks.canEmail = false;
  });

  it("handles email notifications and errors when creating an admin", async () => {
    emailMocks.canEmail = true;
    emailMocks.notifyAccountEmail.mockResolvedValueOnce({ email_sent: true });
    vi.mocked(api.get).mockImplementation(async (url: string) => {
      if (url.includes("?q=")) return { items: [], total: 0, limit: 10, offset: 0 } as any;
      return { items: [member("u-1", "alice")], total: 1, limit: 100, offset: 0 } as any;
    });
    vi.mocked(api.post).mockResolvedValue(member("u-new", "dave"));

    const user = userEvent.setup();
    render(<AddAdminDialog viewerIsSystemAdmin={true} />);

    await user.click(screen.getByRole("button", { name: /add administrator/i }));
    await user.click(screen.getByRole("button", { name: /create new administrator/i }));

    expect(screen.getByText(/WikiHub will email the sign-in details/i)).toBeInTheDocument();

    await user.type(screen.getByLabelText(/first name/i), "Dave");
    await user.type(screen.getByLabelText(/username/i), "dave");
    await user.type(screen.getByLabelText(/e-mail/i), "dave@corp.com");
    await user.type(screen.getByLabelText(/temporary password/i), "Secret123!");

    await waitFor(() => {
      expect(screen.getByText("Available")).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: /create administrator/i }));
    await waitFor(() => {
      expect(emailMocks.notifyAccountEmail).toHaveBeenCalledWith("created", "u-new", "Secret123!");
    });

    // Test when outcome email fails
    emailMocks.notifyAccountEmail.mockResolvedValueOnce({ email_sent: false });
    await user.click(screen.getByRole("button", { name: /add administrator/i }));
    await user.click(screen.getByRole("button", { name: /create new administrator/i }));
    await user.type(screen.getByLabelText(/first name/i), "Dave2");
    await user.type(screen.getByLabelText(/username/i), "dave2");
    await user.type(screen.getByLabelText(/e-mail/i), "dave2@corp.com");
    await user.type(screen.getByLabelText(/temporary password/i), "Secret123!");

    await waitFor(() => {
      expect(screen.getByText("Available")).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: /create administrator/i }));
    await waitFor(() => {
      expect(emailMocks.notifyAccountEmail).toHaveBeenCalledTimes(2);
    });

    emailMocks.canEmail = false;
  });

  it("handles username_taken and creation errors on Create tab", async () => {
    vi.mocked(api.get).mockImplementation(async (url: string) => {
      if (url.includes("?q=")) return { items: [], total: 0, limit: 10, offset: 0 } as any;
      return { items: [], total: 0, limit: 100, offset: 0 } as any;
    });
    vi.mocked(api.post).mockRejectedValueOnce(
      new ApiError(409, "username_taken", "Username is already registered"),
    );

    const user = userEvent.setup();
    render(<AddAdminDialog viewerIsSystemAdmin={true} />);

    await user.click(screen.getByRole("button", { name: /add administrator/i }));
    await user.click(screen.getByRole("button", { name: /create new administrator/i }));

    await user.type(screen.getByLabelText(/first name/i), "Dave");
    await user.type(screen.getByLabelText(/username/i), "dave");
    await user.type(screen.getByLabelText(/e-mail/i), "dave@corp.com");
    await user.type(screen.getByLabelText(/temporary password/i), "Secret123!");

    await waitFor(() => {
      expect(screen.getByText("Available")).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: /create administrator/i }));
    await waitFor(() => {
      expect(screen.getByText("Username is already registered")).toBeInTheDocument();
      expect(screen.getByText("Username is already taken")).toBeInTheDocument();
    });
  });

  it("handles generic error on Create tab", async () => {
    vi.mocked(api.get).mockImplementation(async (url: string) => {
      if (url.includes("?q=")) return { items: [], total: 0, limit: 10, offset: 0 } as any;
      return { items: [], total: 0, limit: 100, offset: 0 } as any;
    });
    vi.mocked(api.post).mockRejectedValueOnce(new Error("Network drop"));

    const user = userEvent.setup();
    render(<AddAdminDialog viewerIsSystemAdmin={true} />);

    await user.click(screen.getByRole("button", { name: /add administrator/i }));
    await user.click(screen.getByRole("button", { name: /create new administrator/i }));

    await user.type(screen.getByLabelText(/first name/i), "Dave");
    await user.type(screen.getByLabelText(/username/i), "dave");
    await user.type(screen.getByLabelText(/e-mail/i), "dave@corp.com");
    await user.type(screen.getByLabelText(/temporary password/i), "Secret123!");

    await waitFor(() => {
      expect(screen.getByText("Available")).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: /create administrator/i }));
    await waitFor(() => {
      expect(screen.getByText("Could not create the administrator.")).toBeInTheDocument();
    });
  });

  it("handles member load failures and username availability error", async () => {
    // 1. Rejection with ApiError
    vi.mocked(api.get).mockRejectedValueOnce(new ApiError(500, "boom", "Database unavailable"));
    const user = userEvent.setup();
    render(<AddAdminDialog viewerIsSystemAdmin={true} />);
    await user.click(screen.getByRole("button", { name: /add administrator/i }));
    await waitFor(() => {
      expect(screen.getByText("Database unavailable")).toBeInTheDocument();
    });

    // Close dialog via Escape to trigger onOpenChange(false) and reset()
    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });

    // 2. Rejection with generic Error (non-ApiError)
    vi.mocked(api.get).mockRejectedValueOnce(new Error("Network glitch"));
    await user.click(screen.getByRole("button", { name: /add administrator/i }));
    await waitFor(() => {
      expect(screen.getByText(/could not promote user to administrator/i)).toBeInTheDocument();
    });

    // Cancel button resets and closes
    await user.click(screen.getByRole("button", { name: /cancel/i }));

    // 3. Reopen and check username error
    vi.mocked(api.get).mockImplementation(async (url: string) => {
      if (url.includes("?q=")) throw new Error("Search service down");
      return { items: [member("u-1", "alice")], total: 1, limit: 100, offset: 0 } as any;
    });
    await user.click(screen.getByRole("button", { name: /add administrator/i }));
    await user.click(screen.getByRole("button", { name: /create new administrator/i }));
    await user.type(screen.getByLabelText(/username/i), "alice");
    // Wait for debounce and search call
    await waitFor(() => {
      expect(api.get).toHaveBeenCalledWith(expect.stringContaining("?q=alice"));
    });
    // Create button remains disabled because usernameCheck === "error" (not "available")
    await waitFor(() => {
      expect(screen.getByRole("button", { name: /create administrator/i })).toBeDisabled();
    });
  });
});

describe("AddAdminDialog, less common cases", () => {
  const usersPage = (items: User[]) =>
    ({ items, total: items.length, limit: 100, offset: 0 }) as Page<User>;

  function later<T>() {
    let resolve!: (value: T) => void;
    const promise = new Promise<T>((done) => {
      resolve = done;
    });
    return { promise, resolve };
  }

  async function openDialog() {
    const user = userEvent.setup();
    render(<AddAdminDialog viewerIsSystemAdmin />);
    await user.click(screen.getByRole("button", { name: /add administrator/i }));
    return user;
  }

  it("names people without a full name by their username", async () => {
    vi.mocked(api.get).mockResolvedValue(usersPage([{ ...member("u-3", "ops"), full_name: "" }]));
    vi.mocked(api.patch).mockResolvedValue({} as never);
    const user = await openDialog();
    await user.click(await screen.findByRole("button", { name: /workspace member/i }));
    await user.click(screen.getByText("ops (@ops)"));
    expect(screen.getByText("ops", { selector: "p" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /add as administrator/i }));
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(expect.stringMatching(/\bops\b/)),
    );
  });

  it("promotes nobody when the form is sent without a choice", async () => {
    await openDialog();
    const submit = screen.getByRole("button", { name: /add as administrator/i });
    fireEvent.submit(submit.closest("form")!);
    expect(api.patch).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("explains a promotion that failed without a reason", async () => {
    vi.mocked(api.patch).mockRejectedValue(new Error("offline"));
    const user = await openDialog();
    await user.click(await screen.findByRole("button", { name: /workspace member/i }));
    await user.click(screen.getByText("User alice (@alice)"));
    await user.click(screen.getByRole("button", { name: /add as administrator/i }));
    expect(
      await screen.findByText("Could not promote user to administrator."),
    ).toBeInTheDocument();
  });

  it("ignores a member list that arrives after the dialog was closed", async () => {
    const slow = later<Page<User>>();
    vi.mocked(api.get)
      .mockReturnValueOnce(slow.promise)
      .mockRejectedValueOnce(new Error("offline"));
    const user = await openDialog();
    await user.keyboard("{Escape}");
    slow.resolve(usersPage([member("u-1", "alice")]));
    await user.click(screen.getByRole("button", { name: /add administrator/i }));
    // The second load failed, so there is nobody to offer - not the first load's list.
    expect(
      await screen.findByText("All active workspace users are already system administrators."),
    ).toBeInTheDocument();
  });

  it("checks the username typed last, and refuses one that is taken", async () => {
    const slow = later<Page<User>>();
    vi.mocked(api.get).mockImplementation((url: string) => {
      if (url.includes("?q=dave2&")) return Promise.resolve(usersPage([]));
      if (url.includes("?q=dave&")) return slow.promise;
      if (url.includes("?q=")) return Promise.resolve(usersPage([member("u-4", "Dave23")]));
      return Promise.resolve(usersPage([]));
    });
    const user = await openDialog();
    await user.click(screen.getByRole("button", { name: /create new administrator/i }));
    const username = screen.getByLabelText(/username/i);
    await user.type(username, "dave");
    await waitFor(() =>
      expect(api.get).toHaveBeenCalledWith(expect.stringContaining("?q=dave&")),
    );
    await user.type(username, "2");
    expect(await screen.findByText("Available")).toBeInTheDocument();
    slow.resolve(usersPage([member("u-5", "dave")]));
    await slow.promise;
    expect(screen.getByText("Available")).toBeInTheDocument();

    await user.type(username, "3");
    expect(await screen.findByText("Username is already taken")).toBeInTheDocument();
    fireEvent.submit(username.closest("form")!);
    expect(api.post).not.toHaveBeenCalled();
  });

  it("creates an administrator who gets the notification emails", async () => {
    vi.mocked(api.get).mockResolvedValue(usersPage([]));
    vi.mocked(api.post).mockResolvedValue({ ...member("u-6", "erin"), full_name: "" });
    const user = await openDialog();
    await user.click(screen.getByRole("button", { name: /create new administrator/i }));
    await user.type(screen.getByLabelText(/first name/i), "Erin");
    await user.type(screen.getByLabelText(/username/i), "erin");
    await user.type(screen.getByLabelText(/e-mail/i), "erin@corp.com");
    await user.type(screen.getByLabelText(/temporary password/i), "Secret123!");
    const emails = screen.getByRole("switch");
    await user.click(emails);
    expect(emails).toHaveAttribute("aria-checked", "true");
    await screen.findByText("Available");
    await user.click(screen.getByRole("button", { name: /create administrator/i }));
    await waitFor(() =>
      expect(api.post).toHaveBeenCalledWith(
        "/api/v1/users",
        expect.objectContaining({ username: "erin", receive_admin_emails: true }),
      ),
    );
    expect(toast.success).toHaveBeenCalledWith(expect.stringMatching(/\berin\b/));
  });

  it("goes back to promoting, and closes from the create tab", async () => {
    const user = await openDialog();
    await user.click(screen.getByRole("button", { name: /create new administrator/i }));
    await user.click(screen.getByRole("button", { name: "Promote member" }));
    expect(await screen.findByRole("button", { name: /workspace member/i })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /create new administrator/i }));
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });
});
