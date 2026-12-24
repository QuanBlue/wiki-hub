import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { NasAdminSettings } from "@/components/admin/nas-admin-settings";
import { nasApi, type NasSettings } from "@/lib/nas";

import { deferred } from "./nas-fixtures";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const settings = (over: Partial<NasSettings> = {}): NasSettings => ({
  enabled: true,
  allowed_hosts: ["nas.local"],
  public_links_enabled: true,
  organization_links_enabled: true,
  max_public_link_days: null,
  ...over,
});

const save = () => screen.getByRole("button", { name: "Save NAS settings" });
const discard = () => screen.getByRole("button", { name: "Discard changes" });
const maxDays = () => screen.getByLabelText("Longest public link (days)");

describe("NasAdminSettings", () => {
  beforeEach(() => vi.clearAllMocks());

  it("saves every change, with one address per line or comma", async () => {
    vi.spyOn(nasApi, "adminSettings").mockResolvedValue(settings());
    const pending = deferred<NasSettings>();
    vi.spyOn(nasApi, "updateAdminSettings").mockReturnValue(pending.promise);
    const user = userEvent.setup();
    render(<NasAdminSettings />);
    expect(screen.getByText("Loading…")).toBeInTheDocument();

    const hosts = await screen.findByLabelText("Allowed NAS addresses");
    expect(hosts).toHaveValue("nas.local");
    expect(save()).toBeDisabled();
    await user.clear(hosts);
    expect(
      screen.getByText(
        "Nothing is allowed until at least one address is listed.",
      ),
    ).toBeInTheDocument();
    await user.type(hosts, "10.0.0.1, 10.0.0.2{Enter}{Enter} nas.lan ");
    await user.type(maxDays(), "30");
    await user.click(
      screen.getByRole("switch", { name: "Allow WikiHub-wide links" }),
    );
    await user.click(screen.getByRole("switch", { name: "Allow NAS sharing" }));
    await user.click(save());

    expect(nasApi.updateAdminSettings).toHaveBeenCalledExactlyOnceWith({
      enabled: false,
      allowed_hosts: ["10.0.0.1", "10.0.0.2", "nas.lan"],
      public_links_enabled: true,
      organization_links_enabled: false,
      max_public_link_days: 30,
    });
    expect(screen.getByRole("button", { name: "Saving..." })).toBeDisabled();
    await act(async () =>
      pending.resolve(
        settings({
          enabled: false,
          allowed_hosts: ["10.0.0.1"],
          max_public_link_days: 30,
        }),
      ),
    );
    // What the server kept is what is shown.
    expect(hosts).toHaveValue("10.0.0.1");
    expect(maxDays()).toHaveValue(30);
    expect(save()).toBeDisabled();
    expect(toast.success).toHaveBeenCalledWith("NAS settings saved");
  });

  it("removes the longest-link limit when it is left blank", async () => {
    vi.spyOn(nasApi, "adminSettings").mockResolvedValue(
      settings({ max_public_link_days: 30 }),
    );
    vi.spyOn(nasApi, "updateAdminSettings").mockResolvedValue(settings());
    const user = userEvent.setup();
    render(<NasAdminSettings />);
    await screen.findByLabelText("Allowed NAS addresses");
    await user.clear(maxDays());
    await user.click(save());
    const body = vi.mocked(nasApi.updateAdminSettings).mock.calls[0]![0];
    expect(body).toMatchObject({ clear_max_public_link_days: true });
    expect(body).not.toHaveProperty("max_public_link_days");
    await waitFor(() => expect(maxDays()).toHaveValue(null));
  });

  it("saves on Enter without submitting the surrounding form", async () => {
    vi.spyOn(nasApi, "adminSettings").mockResolvedValue(settings());
    vi.spyOn(nasApi, "updateAdminSettings").mockResolvedValue(
      settings({ max_public_link_days: 7 }),
    );
    const onSubmit = vi.fn((event: React.FormEvent) => event.preventDefault());
    const user = userEvent.setup();
    render(
      <form onSubmit={onSubmit}>
        <NasAdminSettings />
        <button type="submit">Outer</button>
      </form>,
    );
    await screen.findByLabelText("Allowed NAS addresses");
    await user.type(maxDays(), "{Enter}");
    expect(nasApi.updateAdminSettings).not.toHaveBeenCalled();
    await user.type(maxDays(), "7{Enter}");
    expect(nasApi.updateAdminSettings).toHaveBeenCalledTimes(1);
    expect(onSubmit).not.toHaveBeenCalled();
    await waitFor(() => expect(save()).toBeDisabled());
  });

  it("refuses a limit below one day, and discards back to what is saved", async () => {
    vi.spyOn(nasApi, "adminSettings").mockResolvedValue(settings());
    vi.spyOn(nasApi, "updateAdminSettings");
    const user = userEvent.setup();
    render(<NasAdminSettings />);
    await screen.findByLabelText("Allowed NAS addresses");
    await user.type(maxDays(), "0");
    await user.click(save());
    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(nasApi.updateAdminSettings).not.toHaveBeenCalled();

    await user.click(discard());
    expect(screen.queryByRole("alert")).toBeNull();
    expect(maxDays()).toHaveValue(null);
    expect(discard()).toBeDisabled();
  });

  it("hides the link limit while public links are off", async () => {
    vi.spyOn(nasApi, "adminSettings").mockResolvedValue(settings());
    const user = userEvent.setup();
    render(<NasAdminSettings />);
    await user.click(
      await screen.findByRole("switch", { name: "Allow public links" }),
    );
    expect(screen.queryByLabelText("Longest public link (days)")).toBeNull();
    expect(save()).toBeEnabled();
  });

  it("keeps the changes when saving fails", async () => {
    vi.spyOn(nasApi, "adminSettings").mockResolvedValue(settings());
    vi.spyOn(nasApi, "updateAdminSettings").mockRejectedValue(
      new Error("down"),
    );
    const user = userEvent.setup();
    render(<NasAdminSettings />);
    await screen.findByLabelText("Allowed NAS addresses");
    await user.type(maxDays(), "9");
    await user.click(save());
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not save NAS settings",
    );
    expect(maxDays()).toHaveValue(9);
    expect(save()).toBeEnabled();
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("reports settings that cannot be loaded", async () => {
    vi.spyOn(nasApi, "adminSettings").mockRejectedValue(new Error("down"));
    render(<NasAdminSettings />);
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(screen.queryByText("Loading…")).toBeNull();
    expect(screen.queryByRole("switch")).toBeNull();
  });
});
