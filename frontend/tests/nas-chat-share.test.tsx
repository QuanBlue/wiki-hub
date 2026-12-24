import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { NasShareCard } from "@/components/messages/nas-share-card";
import { NasChatPickerDialog } from "@/components/nas/nas-chat-picker-dialog";
import { cachedNasStatus, nasApi, type NasListing } from "@/lib/nas";
import type { ChatMessage, ChatNasShare } from "@/types/api";

import {
  deferred,
  nasConnection,
  nasFile,
  nasFolder,
  nasListing,
  nasStatus,
} from "./nas-fixtures";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/lib/nas", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/nas")>()),
  cachedNasStatus: vi.fn(),
}));

describe("NasChatPickerDialog", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(cachedNasStatus).mockResolvedValue(nasStatus());
    vi.spyOn(nasApi, "connections").mockResolvedValue([nasConnection()]);
    vi.spyOn(nasApi, "browse").mockImplementation(async (_id, path) =>
      nasListing(
        path,
        path
          ? [nasFile(`${path}/plan.zip`)]
          : [nasFolder("docs"), nasFile("a.txt")],
      ),
    );
  });

  const mount = (
    props: Partial<React.ComponentProps<typeof NasChatPickerDialog>> = {},
  ) => {
    const onOpenChange = vi.fn();
    const onCreated = vi.fn();
    render(
      <NasChatPickerDialog
        conversationId="conv-1"
        open
        onOpenChange={onOpenChange}
        onCreated={onCreated}
        {...props}
      />,
    );
    return { onOpenChange, onCreated };
  };

  it("sends the chosen file with its permission, expiry and note", async () => {
    const message = { id: "m-1" } as ChatMessage;
    const sending = deferred<ChatMessage>();
    vi.spyOn(nasApi, "shareIntoConversation").mockReturnValue(sending.promise);
    const user = userEvent.setup();
    const { onOpenChange, onCreated } = mount();
    expect(screen.getByText("Loading…")).toBeInTheDocument();

    await user.click(await screen.findByRole("button", { name: "Open: docs" }));
    const file = await screen.findByRole("button", { name: /plan\.zip/ });
    const send = screen.getByRole("button", { name: "Send to chat" });
    expect(send).toBeDisabled();
    await user.click(file);
    expect(file).toHaveAttribute("aria-pressed", "true");
    await user.click(screen.getByRole("button", { name: "Permission" }));
    await user.click(
      await screen.findByRole("menuitemradio", {
        name: "Can view and download",
      }),
    );
    await user.click(screen.getByRole("button", { name: "Expires" }));
    await user.click(
      await screen.findByRole("menuitemradio", { name: "In 7 days" }),
    );
    await user.type(
      screen.getByLabelText("Message (optional)"),
      " have a look ",
    );
    await user.click(send);

    expect(nasApi.shareIntoConversation).toHaveBeenCalledExactlyOnceWith(
      "conv-1",
      {
        connection_id: "conn-1",
        path: "docs/plan.zip",
        permission: "download",
        expires_in_days: 7,
        body: "have a look",
      },
    );
    expect(screen.getByRole("button", { name: "Sending…" })).toBeDisabled();
    expect(onOpenChange).not.toHaveBeenCalled();
    await act(async () => sending.resolve(message));
    expect(onCreated).toHaveBeenCalledWith(message);
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("stays open when sending fails", async () => {
    vi.spyOn(nasApi, "shareIntoConversation").mockRejectedValue(
      new Error("down"),
    );
    const user = userEvent.setup();
    const { onOpenChange, onCreated } = mount();
    await user.click(await screen.findByRole("button", { name: /a\.txt/ }));
    await user.click(screen.getByRole("button", { name: "Send to chat" }));
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Could not send the NAS item"),
    );
    expect(nasApi.shareIntoConversation).toHaveBeenCalledWith(
      "conv-1",
      expect.objectContaining({
        permission: "view",
        expires_in_days: null,
        body: undefined,
      }),
    );
    expect(onCreated).not.toHaveBeenCalled();
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Send to chat" })).toBeEnabled();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("goes back up through the folder names, dropping the selection", async () => {
    const user = userEvent.setup();
    mount();
    await user.dblClick(await screen.findByRole("button", { name: "docs" }));
    await user.click(await screen.findByRole("button", { name: /plan\.zip/ }));
    const crumb = screen.getByRole("button", { name: "docs" });
    expect(crumb).toHaveAttribute("aria-current", "page");
    await user.click(crumb);
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Send to chat" }),
      ).toBeDisabled(),
    );
    await user.click(screen.getByRole("button", { name: "Office NAS" }));
    expect(
      await screen.findByRole("button", { name: /a\.txt/ }),
    ).toBeInTheDocument();
    expect(vi.mocked(nasApi.browse).mock.calls.map((call) => call[1])).toEqual([
      "",
      "docs",
      "docs",
      "",
    ]);
  });

  it("marks only the innermost folder as the open one", async () => {
    vi.mocked(nasApi.browse).mockImplementation(async (_id, path) =>
      nasListing(path, path === "docs/old" ? [] : [nasFolder(path ? "docs/old" : "docs")]),
    );
    const user = userEvent.setup();
    mount();
    await user.dblClick(await screen.findByRole("button", { name: "docs" }));
    await user.dblClick(await screen.findByRole("button", { name: "old" }));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "old" })).toHaveAttribute(
        "aria-current",
        "page",
      ),
    );
    expect(screen.getByRole("button", { name: "docs" })).not.toHaveAttribute(
      "aria-current",
    );
  });

  it("switches between active connections only", async () => {
    vi.mocked(nasApi.connections).mockResolvedValue([
      nasConnection({ id: "off", name: "Paused NAS", is_active: false }),
      nasConnection(),
      nasConnection({ id: "conn-2", name: "Home" }),
    ]);
    const user = userEvent.setup();
    mount();
    await user.click(await screen.findByRole("button", { name: "Connection" }));
    expect(
      (await screen.findAllByRole("menuitemradio")).map(
        (item) => item.textContent,
      ),
    ).toEqual(["Office NAS", "Home"]);
    await user.click(screen.getByRole("menuitemradio", { name: "Home" }));
    await waitFor(() =>
      expect(nasApi.browse).toHaveBeenLastCalledWith("conn-2", ""),
    );
    expect(
      screen.getByRole("button", { name: "Connection" }),
    ).toHaveTextContent("Home");
  });

  it("never offers one connection's files under another", async () => {
    vi.mocked(nasApi.connections).mockResolvedValue([
      nasConnection(),
      nasConnection({ id: "conn-2", name: "Home" }),
    ]);
    const home = deferred<NasListing>();
    const late = deferred<NasListing>();
    vi.mocked(nasApi.browse).mockImplementation((id, path) =>
      id === "conn-2"
        ? home.promise
        : path
          ? late.promise
          : Promise.resolve(nasListing("", [nasFolder("docs"), nasFile("a.txt")])),
    );
    const user = userEvent.setup();
    mount();
    const send = () => screen.getByRole("button", { name: "Send to chat" });
    await user.click(await screen.findByRole("button", { name: /a\.txt/ }));
    expect(send()).toBeEnabled();
    await user.click(screen.getByRole("button", { name: "Open: docs" }));
    await user.click(screen.getByRole("button", { name: "Connection" }));
    await user.click(await screen.findByRole("menuitemradio", { name: "Home" }));
    expect(screen.queryByRole("button", { name: /a\.txt/ })).toBeNull();
    expect(send()).toBeDisabled();

    await waitFor(() =>
      expect(nasApi.browse).toHaveBeenLastCalledWith("conn-2", ""),
    );
    await act(async () => home.resolve(nasListing("", [nasFile("home.txt")])));
    // The first connection's folder answers last; it no longer matters.
    await act(async () =>
      late.resolve(nasListing("docs", [nasFile("docs/old.txt")])),
    );
    expect(screen.getByRole("button", { name: /home\.txt/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /old\.txt/ })).toBeNull();
  });

  it("ignores a late failure from the connection it left", async () => {
    vi.mocked(nasApi.connections).mockResolvedValue([
      nasConnection(),
      nasConnection({ id: "conn-2", name: "Home" }),
    ]);
    const slow = deferred<NasListing>();
    vi.mocked(nasApi.browse).mockImplementation((id) =>
      id === "conn-1"
        ? slow.promise
        : Promise.resolve(nasListing("", [nasFile("home.txt")])),
    );
    const user = userEvent.setup();
    mount();
    await user.click(await screen.findByRole("button", { name: "Connection" }));
    await user.click(await screen.findByRole("menuitemradio", { name: "Home" }));
    await screen.findByRole("button", { name: /home\.txt/ });
    await act(async () => slow.reject(new Error("down")));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("works when the NAS status cannot be read", async () => {
    vi.mocked(cachedNasStatus).mockRejectedValue(new Error("down"));
    mount();
    expect(
      await screen.findByRole("button", { name: /a\.txt/ }),
    ).toBeInTheDocument();
  });

  it("shows why a folder cannot be opened", async () => {
    vi.mocked(nasApi.browse).mockRejectedValue(new Error("down"));
    mount();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not load from the NAS",
    );
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("shows why the connections cannot be loaded", async () => {
    vi.mocked(nasApi.connections).mockRejectedValue(new Error("down"));
    mount();
    expect(
      await screen.findByText("Could not load from the NAS"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Add NAS connection" }),
    ).toBeInTheDocument();
  });

  it.each([true, false])(
    "goes on with a new connection if it is active (%s)",
    async (is_active) => {
      vi.mocked(nasApi.connections).mockResolvedValue([]);
      vi.spyOn(nasApi, "createConnection").mockResolvedValue(
        nasConnection({ id: "conn-7", is_active }),
      );
      const user = userEvent.setup();
      mount();
      await user.click(
        await screen.findByRole("button", { name: "Add NAS connection" }),
      );
      fireEvent.submit((await screen.findByLabelText("Name")).closest("form")!);
      await waitFor(() =>
        expect(toast.success).toHaveBeenCalledWith("NAS connection saved"),
      );
      if (is_active) {
        expect(
          await screen.findByRole("button", { name: /a\.txt/ }),
        ).toBeInTheDocument();
        expect(nasApi.browse).toHaveBeenCalledWith("conn-7", "");
      } else {
        await waitFor(() => expect(screen.queryByLabelText("Name")).toBeNull());
        expect(screen.getByText("Connect your NAS first")).toBeInTheDocument();
        expect(nasApi.browse).not.toHaveBeenCalled();
      }
    },
  );

  it("can leave the new-connection form", async () => {
    vi.mocked(nasApi.connections).mockResolvedValue([]);
    const user = userEvent.setup();
    const { onOpenChange } = mount();
    await user.click(
      await screen.findByRole("button", { name: "Add NAS connection" }),
    );
    await user.click(await screen.findByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByLabelText("Name")).toBeNull());
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("asks for nothing while it is closed", () => {
    mount({ open: false });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(nasApi.connections).not.toHaveBeenCalled();
  });
});

describe("NasShareCard", () => {
  const share = (over: Partial<ChatNasShare> = {}): ChatNasShare => ({
    grant_id: "g",
    item_id: "item-1",
    accessible: true,
    state: "ok",
    name: "plan.zip",
    is_dir: false,
    size_bytes: 2048,
    content_type: null,
    owner_name: "Alice",
    permission: "download",
    expires_at: null,
    is_owner: false,
    ...over,
  });

  it("opens and downloads a file", () => {
    render(
      <NasShareCard share={share({ expires_at: "2026-03-05T12:00:00Z" })} />,
    );
    const [open, download] = screen.getAllByRole("link");
    expect(open).toHaveAttribute("href", "/nas/shared/item-1");
    expect(open).toHaveTextContent(/2(\.0)? KB/);
    expect(open).toHaveTextContent("Expires Mar 5, 2026");
    expect(download).toHaveAccessibleName("Download: plan.zip");
    expect(download).toHaveAttribute(
      "href",
      `${window.location.origin}/api/v1/nas/items/item-1/content?download=true`,
    );
  });

  it("offers no download for a view-only file or a folder", () => {
    const { unmount } = render(
      <NasShareCard share={share({ permission: "view", size_bytes: null })} />,
    );
    expect(screen.getAllByRole("link")).toHaveLength(1);
    expect(screen.getByRole("link")).toHaveTextContent("plan.zipNASView");
    unmount();
    render(<NasShareCard share={share({ is_dir: true, name: "docs" })} />);
    expect(screen.getAllByRole("link")).toHaveLength(1);
    expect(screen.getByRole("link")).toHaveTextContent("docsFolder");
  });

  it.each([
    ["revoked", "The owner stopped sharing this NAS item."],
    ["expired", "This NAS share has expired."],
    ["something-new", "This NAS item is not available."],
  ])("closes the card when the share is %s", (state, text) => {
    render(<NasShareCard share={share({ accessible: false, state })} />);
    expect(screen.getByText(text, { exact: false })).toHaveTextContent(
      `plan.zip: ${text}`,
    );
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("does not name an item the reader may not know about", () => {
    render(
      <NasShareCard
        share={share({
          accessible: false,
          state: "unavailable",
          name: null,
          item_id: null,
        })}
      />,
    );
    expect(
      screen.getByText("This NAS item is not available.").textContent,
    ).toBe("This NAS item is not available.");
  });
});
