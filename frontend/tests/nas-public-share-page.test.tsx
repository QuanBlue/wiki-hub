import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import PublicNasSharePage from "@/app/share/nas/[token]/page";
import { ThemeColorProvider } from "@/components/theme-color-provider";
import { nasApi, type PublicNasView } from "@/lib/nas";

import { deferred, nasFile, nasFolder, nasListing } from "./nas-fixtures";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

const CONTENT = `${window.location.origin}/api/v1/public/nas/tok/content`;
const KEY = "wikihub:nas-key:tok";

const view = (over: Partial<PublicNasView> = {}): PublicNasView => ({
  name: "plan.zip",
  is_dir: false,
  owner_name: "Alice Doe",
  permission: "download",
  has_password: false,
  is_password_verified: false,
  expires_at: null,
  access_key: null,
  available: true,
  unavailable_reason: null,
  entry: nasFile("plan.zip"),
  listing: null,
  ...over,
});
const locked = (over: Partial<PublicNasView> = {}) =>
  view({
    has_password: true,
    entry: null,
    expires_at: "2026-03-05T12:00:00Z",
    ...over,
  });

const open = async () => {
  const params = Promise.resolve({ token: "tok" });
  let result!: ReturnType<typeof render>;
  await act(async () => {
    result = render(<PublicNasSharePage params={params} />);
  });
  return result;
};

function blockStorage() {
  const blocked = () => {
    throw new Error("blocked");
  };
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(blocked);
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(blocked);
  vi.spyOn(Storage.prototype, "removeItem").mockImplementation(blocked);
}

describe("Public NAS link", () => {
  it("shows the file, who shared it and when the link ends", async () => {
    const pending = deferred<PublicNasView>();
    vi.spyOn(nasApi, "publicView").mockReturnValue(pending.promise);
    await open();
    expect(screen.getByText("Loading…")).toBeInTheDocument();
    await waitFor(() =>
      expect(nasApi.publicView).toHaveBeenCalledWith("tok", "", null),
    );

    await act(async () =>
      pending.resolve(view({ expires_at: "2026-03-05T12:00:00Z" })),
    );
    expect(
      screen.getByRole("heading", { name: "plan.zip" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Shared by Alice Doe")).toBeInTheDocument();
    expect(screen.getByText("Link expires Mar 5, 2026")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Download" })).toHaveAttribute(
      "href",
      `${CONTENT}?download=true`,
    );
  });

  it("offers no download on a view-only link", async () => {
    vi.spyOn(nasApi, "publicView").mockResolvedValue(
      view({ permission: "view" }),
    );
    await open();
    expect(await screen.findByText("View only")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Download" })).toBeNull();
  });

  it("still shows whose item it is when the server sends no contents", async () => {
    vi.spyOn(nasApi, "publicView").mockResolvedValue(view({ entry: null }));
    await open();
    expect(await screen.findByText("Shared by Alice Doe")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Download" })).toBeNull();
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("offers no downloads in a view-only folder, and falls back to the product name", async () => {
    vi.spyOn(nasApi, "publicView").mockResolvedValue(
      view({
        name: "docs",
        is_dir: true,
        permission: "view",
        entry: null,
        listing: nasListing("", [nasFile("b.zip")]),
      }),
    );
    const params = Promise.resolve({ token: "tok" });
    await act(async () => {
      render(
        <ThemeColorProvider initialSiteName="">
          <PublicNasSharePage params={params} />
        </ThemeColorProvider>,
      );
    });
    expect(
      await screen.findByRole("button", { name: "b.zip" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Download/ })).toBeNull();
    expect(screen.getByRole("link", { name: /WikiHub/ })).toHaveAttribute(
      "href",
      "/",
    );
  });

  it("walks through a shared folder", async () => {
    vi.spyOn(nasApi, "publicView").mockImplementation(async (_token, path) =>
      view({
        name: "docs",
        is_dir: true,
        ...(path === "a/b.zip"
          ? { entry: nasFile("a/b.zip") }
          : {
              entry: null,
              listing: nasListing(
                path,
                path ? [nasFile("a/b.zip")] : [nasFolder("a")],
              ),
            }),
      }),
    );
    const user = userEvent.setup();
    await open();
    await user.click(await screen.findByRole("button", { name: "a" }));
    expect(
      await screen.findByRole("link", { name: "Download: b.zip" }),
    ).toHaveAttribute("href", `${CONTENT}?path=a%2Fb.zip&download=true`);
    await user.click(screen.getByRole("button", { name: "b.zip" }));
    expect(
      await screen.findByText("This file type cannot be previewed."),
    ).toBeInTheDocument();

    const crumbs = within(screen.getByRole("navigation", { name: "docs" }));
    await user.click(crumbs.getByRole("button", { name: "a" }));
    expect(await screen.findByRole("table")).toBeInTheDocument();
    await user.click(crumbs.getByRole("button", { name: "docs" }));
    await waitFor(() =>
      expect(crumbs.queryByRole("button", { name: "a" })).toBeNull(),
    );
    expect(
      vi.mocked(nasApi.publicView).mock.calls.map((call) => call[1]),
    ).toEqual(["", "a", "a/b.zip", "a", ""]);
  });

  it("asks for the password, refuses a wrong one, then remembers the key for this tab", async () => {
    vi.spyOn(nasApi, "publicView").mockResolvedValue(locked());
    const second = deferred<PublicNasView>();
    vi.spyOn(nasApi, "publicUnlock")
      .mockRejectedValueOnce(new Error("403"))
      .mockReturnValueOnce(second.promise);
    const user = userEvent.setup();
    await open();

    expect(
      await screen.findByRole("heading", {
        name: "This link is password protected",
      }),
    ).toBeInTheDocument();
    // Nothing about the link beyond its name before it is unlocked.
    expect(screen.queryByText(/Link expires/)).toBeNull();
    const button = screen.getByRole("button", { name: "Open" });
    expect(button).toBeDisabled();
    const input = screen.getByLabelText("Password");
    await user.type(input, "wrong{Enter}");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "That password is not right.",
    );
    expect(input).toHaveAttribute("aria-invalid", "true");

    await user.clear(input);
    await user.keyboard("{Enter}");
    fireEvent.submit(input.closest("form")!);
    expect(nasApi.publicUnlock).toHaveBeenCalledTimes(1);
    await user.type(input, "right{Enter}");
    expect(button).toBeDisabled();
    expect(screen.queryByRole("alert")).toBeNull();
    await act(async () =>
      second.resolve(
        view({
          has_password: true,
          is_password_verified: true,
          access_key: "k1",
        }),
      ),
    );

    expect(nasApi.publicUnlock).toHaveBeenLastCalledWith("tok", "right");
    expect(screen.getByRole("link", { name: "Download" })).toHaveAttribute(
      "href",
      `${CONTENT}?key=k1&download=true`,
    );
    expect(window.sessionStorage.getItem(KEY)).toBe("k1");
  });

  it("uses the key kept in this tab", async () => {
    window.sessionStorage.setItem(KEY, "k1");
    vi.spyOn(nasApi, "publicView").mockResolvedValue(
      view({ has_password: true, is_password_verified: true }),
    );
    await open();
    expect(await screen.findByText("Shared by Alice Doe")).toBeInTheDocument();
    expect(nasApi.publicView).toHaveBeenCalledWith("tok", "", "k1");
    expect(window.sessionStorage.getItem(KEY)).toBe("k1");
  });

  it("forgets a kept key that no longer works", async () => {
    window.sessionStorage.setItem(KEY, "old");
    vi.spyOn(nasApi, "publicView").mockResolvedValue(locked());
    await open();
    expect(await screen.findByLabelText("Password")).toBeInTheDocument();
    expect(window.sessionStorage.getItem(KEY)).toBeNull();
  });

  it("asks again when a kept key cannot even be removed", async () => {
    window.sessionStorage.setItem(KEY, "old");
    vi.spyOn(Storage.prototype, "removeItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    vi.spyOn(nasApi, "publicView").mockResolvedValue(locked());
    await open();
    expect(await screen.findByLabelText("Password")).toBeInTheDocument();
    expect(nasApi.publicView).toHaveBeenCalledWith("tok", "", "old");
  });

  it("unlocks with the browser's storage blocked", async () => {
    vi.spyOn(nasApi, "publicView").mockResolvedValue(locked());
    vi.spyOn(nasApi, "publicUnlock").mockResolvedValue(
      view({
        has_password: true,
        is_password_verified: true,
        access_key: "k2",
      }),
    );
    blockStorage();
    const user = userEvent.setup();
    await open();
    await user.type(await screen.findByLabelText("Password"), "pw{Enter}");
    expect(
      await screen.findByRole("link", { name: "Download" }),
    ).toHaveAttribute("href", `${CONTENT}?key=k2&download=true`);
  });

  it("explains when the NAS cannot be reached", async () => {
    vi.spyOn(nasApi, "publicView").mockResolvedValue(
      view({
        available: false,
        unavailable_reason: "nas_auth_failed",
        entry: null,
      }),
    );
    await open();
    expect(
      await screen.findByText("The owner’s NAS password no longer works."),
    ).toBeInTheDocument();
  });

  it("says when the link is gone", async () => {
    vi.spyOn(nasApi, "publicView").mockRejectedValue(new Error("404"));
    await open();
    expect(
      await screen.findByRole("heading", { name: "This link isn’t available" }),
    ).toBeInTheDocument();
  });

  it("does nothing more when it is closed before the address is known", async () => {
    vi.spyOn(nasApi, "publicView").mockResolvedValue(view());
    const params = deferred<{ token: string }>();
    const { unmount } = render(<PublicNasSharePage params={params.promise} />);
    unmount();
    await act(async () => params.resolve({ token: "tok" }));
    expect(nasApi.publicView).not.toHaveBeenCalled();
  });
});
