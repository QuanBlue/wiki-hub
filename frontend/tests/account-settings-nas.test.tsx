import { act, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { Me } from "@/types/api";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
const get = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api-client")>()),
  api: { get, patch: vi.fn(), post: vi.fn(), delete: vi.fn() },
}));

const USER = {
  id: "user-1",
  username: "alice",
  email: "alice@example.com",
  full_name: "Alice Example",
  avatar_url: null,
  bio: "",
  social_links: [],
  is_active: true,
  created_at: "2026-01-01T00:00:00Z",
  groups: [],
  group_memberships: [],
  global_permissions: [],
} as unknown as Me;

/** The NAS status is kept for a minute per page load, so each test loads the page afresh. */
async function openNasTab(status: () => Promise<unknown>) {
  get.mockImplementation(async (path: string) =>
    path === "/api/v1/nas/status" ? status() : [],
  );
  vi.resetModules();
  const { AccountSettings } =
    await import("@/components/account/account-settings");
  return render(<AccountSettings user={USER} initialTab="nas" />);
}

const STATUS = {
  enabled: true,
  can_use: true,
  public_links_enabled: true,
  organization_links_enabled: true,
  max_public_link_days: null,
  has_allowed_hosts: true,
};

beforeEach(() => get.mockReset());

describe("AccountSettings NAS tab", () => {
  it("shows the member's NAS connections when they may use them", async () => {
    await openNasTab(async () => STATUS);

    expect(screen.getByRole("tabpanel")).toHaveAttribute("id", "nas-panel");
    await waitFor(() =>
      expect(get).toHaveBeenCalledWith("/api/v1/nas/connections"),
    );
    expect(screen.getByRole("tab", { selected: true })).toHaveAttribute(
      "id",
      "nas-tab",
    );
  });

  it("changes nothing when the answer comes after the page was left", async () => {
    const answers: ((status: unknown) => void)[] = [];
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const page = await openNasTab(() => new Promise((resolve) => answers.push(resolve)));
    await waitFor(() => expect(get).toHaveBeenCalledWith("/api/v1/nas/status"));

    page.unmount();
    const { cachedNasStatus } = await import("@/lib/nas");
    await act(async () => {
      answers.forEach((answer) => answer({ ...STATUS, can_use: false }));
      // Asked after the page did, so it is told after the page was.
      await cachedNasStatus();
    });

    expect(document.body).toHaveTextContent(/^$/);
    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();
  });

  it("goes back to the profile, without a NAS tab, when they may not", async () => {
    await openNasTab(async () => ({ ...STATUS, can_use: false }));

    await waitFor(() =>
      expect(screen.getByRole("tab", { selected: true })).toHaveAttribute(
        "id",
        "profile-tab",
      ),
    );
    expect(document.getElementById("nas-tab")).toBeNull();
    expect(document.getElementById("nas-panel")).toBeNull();
    expect(get).not.toHaveBeenCalledWith("/api/v1/nas/connections");
  });
});
