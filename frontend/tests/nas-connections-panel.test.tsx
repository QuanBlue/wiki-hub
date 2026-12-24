import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { NasConnectionsPanel } from "@/components/nas/nas-connections-panel";
import { nasApi, type NasConnection } from "@/lib/nas";

import { deferred, nasConnection, nasStatus } from "./nas-fixtures";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const rows = () => screen.getAllByRole("listitem");

async function openMenu(
  user: ReturnType<typeof userEvent.setup>,
  item: string,
  row = 0,
) {
  await user.click(
    within(rows()[row]!).getByRole("button", { name: "More actions" }),
  );
  await user.click(await screen.findByRole("menuitem", { name: item }));
}

describe("NasConnectionsPanel", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(nasApi, "status").mockResolvedValue(nasStatus());
    vi.spyOn(nasApi, "connections").mockResolvedValue([nasConnection()]);
  });

  it("describes each connection and its state", async () => {
    vi.mocked(nasApi.connections).mockResolvedValue([
      nasConnection({
        last_checked_at: "2026-03-05T12:00:00Z",
        shared_item_count: 3,
      }),
      nasConnection({
        id: "conn-2",
        name: "Home",
        port: 1445,
        base_path: "Team/Docs",
        domain: "CORP",
        last_checked_at: "2026-03-05T12:00:00Z",
        last_error: "refused",
      }),
      nasConnection({ id: "conn-3", name: "Old", is_active: false }),
    ]);
    render(<NasConnectionsPanel />);
    expect(screen.getByText("Loading…")).toBeInTheDocument();
    await screen.findByText("Office NAS");
    const [office, home, old] = rows();
    expect(within(office!).getByText("Connected")).toBeInTheDocument();
    expect(within(office!).getByText("3 shared")).toBeInTheDocument();
    expect(
      within(office!).getByText(/^Last checked Mar 5, 2026/),
    ).toBeInTheDocument();
    expect(office).toHaveTextContent("\\\\192.168.1.20\\Public · alice");
    expect(
      within(office!).getByRole("link", { name: "Browse" }),
    ).toHaveAttribute("href", "/nas?tab=mine&connection=conn-1");
    expect(within(home!).getByText("Can’t connect")).toHaveAttribute(
      "title",
      "refused",
    );
    expect(home).toHaveTextContent(
      "\\\\192.168.1.20:1445\\Public\\Team\\Docs · CORP\\alice",
    );
    expect(within(old!).getByText("Paused")).toBeInTheDocument();
    expect(within(old!).getByText("Not checked yet")).toBeInTheDocument();
  });

  it.each([
    [{ enabled: false }, "NAS sharing is turned off"],
    [
      { can_use: false },
      /ask an administrator for the “NAS sharing” permission/,
    ],
  ])("does not ask for connections when status is %o", async (over, text) => {
    vi.mocked(nasApi.status).mockResolvedValue(nasStatus(over));
    render(<NasConnectionsPanel />);
    expect(await screen.findByText(text)).toBeInTheDocument();
    expect(nasApi.connections).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Add connection" })).toBeNull();
  });

  it("recovers from a failed load", async () => {
    vi.mocked(nasApi.status).mockRejectedValueOnce(new Error("down"));
    const user = userEvent.setup();
    render(<NasConnectionsPanel />);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not load from the NAS",
    );
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Office NAS")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("adds a first connection, warning that no address is allowed yet", async () => {
    vi.mocked(nasApi.status).mockResolvedValue(
      nasStatus({ has_allowed_hosts: false }),
    );
    vi.mocked(nasApi.connections).mockResolvedValue([]);
    const saving = deferred<NasConnection>();
    vi.spyOn(nasApi, "createConnection").mockReturnValue(saving.promise);
    const user = userEvent.setup();
    render(<NasConnectionsPanel />);
    expect(
      await screen.findByText(/No NAS address is allowed yet/),
    ).toBeInTheDocument();
    const empty = screen.getByText("Connect your NAS first").parentElement!;
    await user.click(
      within(empty).getByRole("button", { name: "Add connection" }),
    );

    await user.type(screen.getByLabelText("Name"), " Home ");
    await user.type(screen.getByLabelText("NAS address"), " nas.local ");
    const port = screen.getByLabelText("Port");
    fireEvent.change(port, { target: { value: "1445" } });
    expect(port).toHaveValue(1445);
    fireEvent.change(port, { target: { value: "" } });
    expect(port).toHaveValue(445);
    await user.type(screen.getByLabelText("Shared folder"), "homes");
    await user.type(
      screen.getByLabelText("Start in folder (optional)"),
      "Team",
    );
    await user.type(screen.getByLabelText("NAS username"), "al");
    await user.type(screen.getByLabelText("Domain (optional)"), "CORP");
    await user.type(screen.getByLabelText("NAS password"), " pw ");
    await user.click(
      screen.getByRole("switch", { name: "Require SMB 3 encryption" }),
    );
    await user.click(screen.getByRole("button", { name: "Check and save" }));

    expect(nasApi.createConnection).toHaveBeenCalledExactlyOnceWith({
      name: "Home",
      host: "nas.local",
      port: 445,
      share_name: "homes",
      base_path: "Team",
      domain: "CORP",
      username: "al",
      password: " pw ",
      require_encryption: true,
    });
    expect(
      screen.getByRole("button", { name: "Checking the NAS…" }),
    ).toBeDisabled();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
    await act(async () => saving.resolve(nasConnection({ name: "Home" })));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.getByRole("heading", { name: "Home" })).toBeInTheDocument();
    expect(toast.success).toHaveBeenCalledWith("NAS connection saved");
  });

  it("keeps connections in name order when one is added", async () => {
    vi.spyOn(nasApi, "createConnection").mockResolvedValue(
      nasConnection({ id: "conn-2", name: "Attic" }),
    );
    const user = userEvent.setup();
    render(<NasConnectionsPanel />);
    await screen.findByText("Office NAS");
    await user.click(screen.getByRole("button", { name: "Add connection" }));
    fireEvent.submit(screen.getByLabelText("Name").closest("form")!);
    await screen.findByRole("heading", { name: "Attic" });
    expect(
      screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent),
    ).toEqual(["Attic", "Office NAS"]);
  });

  it("edits a connection, sending no password unless one is typed", async () => {
    vi.mocked(nasApi.connections).mockResolvedValue([
      nasConnection(),
      nasConnection({ id: "conn-2", name: "Two" }),
    ]);
    vi.spyOn(nasApi, "updateConnection")
      .mockRejectedValueOnce(new Error("refused"))
      .mockResolvedValueOnce(nasConnection({ name: "Renamed" }));
    const user = userEvent.setup();
    render(<NasConnectionsPanel />);
    await screen.findByText("Office NAS");
    await openMenu(user, "Edit connection");
    const name = await screen.findByLabelText("Name");
    expect(name).toHaveValue("Office NAS");
    expect(
      screen.getByPlaceholderText("Leave blank to keep the saved password"),
    ).toHaveValue("");
    await user.clear(name);
    await user.type(name, "Renamed");
    await user.click(screen.getByRole("button", { name: "Check and save" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not save the NAS connection",
    );
    const [id, body] = vi.mocked(nasApi.updateConnection).mock.calls[0]!;
    expect(id).toBe("conn-1");
    expect(body).toMatchObject({ name: "Renamed", host: "192.168.1.20" });
    expect(body).not.toHaveProperty("password");

    await user.type(screen.getByLabelText("NAS password"), "new");
    await user.click(screen.getByRole("button", { name: "Check and save" }));
    expect(
      await screen.findByRole("heading", { name: "Renamed" }),
    ).toBeInTheDocument();
    expect(nasApi.updateConnection).toHaveBeenLastCalledWith(
      "conn-1",
      expect.objectContaining({ password: "new" }),
    );
    expect(screen.getByRole("heading", { name: "Two" })).toBeInTheDocument();
  });

  it("leaves the edit form without saving", async () => {
    vi.spyOn(nasApi, "updateConnection");
    const user = userEvent.setup();
    render(<NasConnectionsPanel />);
    await screen.findByText("Office NAS");
    await openMenu(user, "Edit connection");
    await user.click(await screen.findByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(nasApi.updateConnection).not.toHaveBeenCalled();
  });

  it("checks a connection and shows its new state", async () => {
    const checking =
      deferred<Awaited<ReturnType<typeof nasApi.checkConnection>>>();
    vi.spyOn(nasApi, "checkConnection").mockReturnValueOnce(checking.promise);
    const user = userEvent.setup();
    render(<NasConnectionsPanel />);
    await screen.findByText("Office NAS");
    vi.mocked(nasApi.connections).mockResolvedValue([
      nasConnection({ last_checked_at: "2026-03-05T12:00:00Z" }),
    ]);
    await openMenu(user, "Check now");
    expect(nasApi.checkConnection).toHaveBeenCalledWith("conn-1");
    expect(screen.getByRole("button", { name: "More actions" })).toBeDisabled();
    await act(async () =>
      checking.resolve({ ok: true, code: null, message: null }),
    );
    expect(await screen.findByText("Connected")).toBeInTheDocument();
    expect(toast.success).toHaveBeenCalledWith("The NAS answered.");
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "More actions" }),
      ).toBeEnabled(),
    );
  });

  it.each([
    [
      { ok: false, code: "nas_timeout", message: "No answer" },
      "Check failed: No answer",
    ],
    [
      { ok: false, code: "nas_timeout", message: null },
      "Check failed: nas_timeout",
    ],
    [{ ok: false, code: null, message: null }, "Check failed: "],
  ])("reports a check that found a problem (%o)", async (result, text) => {
    vi.spyOn(nasApi, "checkConnection").mockResolvedValue(result);
    const user = userEvent.setup();
    render(<NasConnectionsPanel />);
    await screen.findByText("Office NAS");
    await openMenu(user, "Check now");
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(text));
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("reports a check that could not run", async () => {
    vi.spyOn(nasApi, "checkConnection").mockRejectedValue(new Error("down"));
    const user = userEvent.setup();
    render(<NasConnectionsPanel />);
    await screen.findByText("Office NAS");
    await openMenu(user, "Check now");
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        "Could not save the NAS connection",
      ),
    );
    expect(screen.getByRole("button", { name: "More actions" })).toBeEnabled();
  });

  it("pauses and resumes a connection", async () => {
    vi.spyOn(nasApi, "updateConnection")
      .mockResolvedValueOnce(nasConnection({ is_active: false }))
      .mockRejectedValueOnce(new Error("down"));
    const user = userEvent.setup();
    render(<NasConnectionsPanel />);
    await screen.findByText("Office NAS");
    await openMenu(user, "Pause");
    expect(await screen.findByText("Paused")).toBeInTheDocument();
    expect(nasApi.updateConnection).toHaveBeenLastCalledWith("conn-1", {
      is_active: false,
    });
    await openMenu(user, "Resume");
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        "Could not save the NAS connection",
      ),
    );
    expect(nasApi.updateConnection).toHaveBeenLastCalledWith("conn-1", {
      is_active: true,
    });
    expect(screen.getByText("Paused")).toBeInTheDocument();
  });

  it("removes a connection only after confirming", async () => {
    vi.spyOn(nasApi, "deleteConnection")
      .mockRejectedValueOnce(new Error("down"))
      .mockResolvedValueOnce(undefined);
    const user = userEvent.setup();
    render(<NasConnectionsPanel />);
    await screen.findByText("Office NAS");
    await openMenu(user, "Remove");
    let dialog = await screen.findByRole("alertdialog", {
      name: "Remove “Office NAS”?",
    });
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(nasApi.deleteConnection).not.toHaveBeenCalled();

    await openMenu(user, "Remove");
    dialog = await screen.findByRole("alertdialog");
    await user.click(within(dialog).getByRole("button", { name: "Remove" }));
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        "Could not save the NAS connection",
      ),
    );
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Remove" }));
    expect(
      await screen.findByText("Connect your NAS first"),
    ).toBeInTheDocument();
    expect(nasApi.deleteConnection).toHaveBeenLastCalledWith("conn-1");
    expect(toast.success).toHaveBeenCalledWith("NAS connection removed");
  });

  it("tells the page around it about changes, and picks a connection there", async () => {
    const onConnectionsChange = vi.fn();
    const onSelectConnection = vi.fn();
    vi.mocked(nasApi.connections).mockResolvedValue([
      nasConnection(),
      nasConnection({ id: "conn-2", name: "Old", is_active: false }),
    ]);
    vi.spyOn(nasApi, "deleteConnection").mockResolvedValue(undefined);
    const user = userEvent.setup();
    render(
      <NasConnectionsPanel
        embedded
        onConnectionsChange={onConnectionsChange}
        onSelectConnection={onSelectConnection}
      />,
    );
    await screen.findByText("Office NAS");
    expect(screen.queryByRole("heading", { level: 2 })).toBeNull();
    expect(onConnectionsChange).toHaveBeenCalledWith([
      expect.objectContaining({ id: "conn-1" }),
      expect.objectContaining({ id: "conn-2" }),
    ]);
    expect(
      within(rows()[1]!).getByRole("button", { name: "Browse" }),
    ).toBeDisabled();
    await user.click(
      within(rows()[0]!).getByRole("button", { name: "Browse" }),
    );
    expect(onSelectConnection).toHaveBeenCalledWith("conn-1");

    await openMenu(user, "Remove", 1);
    await user.click(
      within(await screen.findByRole("alertdialog")).getByRole("button", {
        name: "Remove",
      }),
    );
    await waitFor(() =>
      expect(onConnectionsChange).toHaveBeenLastCalledWith([
        expect.objectContaining({ id: "conn-1" }),
      ]),
    );
    vi.spyOn(nasApi, "updateConnection").mockResolvedValue(
      nasConnection({ is_active: false }),
    );
    await openMenu(user, "Pause", 0);
    await waitFor(() =>
      expect(onConnectionsChange).toHaveBeenLastCalledWith([
        expect.objectContaining({ id: "conn-1", is_active: false }),
      ]),
    );
    await user.click(
      await screen.findByRole("button", { name: "Add connection" }),
    );
    expect(
      await screen.findByRole("dialog", { name: "Add connection" }),
    ).toBeInTheDocument();
  });
});
