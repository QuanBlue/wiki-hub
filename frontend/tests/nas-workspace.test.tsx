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

import { NasWorkspace } from "@/components/nas/nas-workspace";
import { nasApi, type NasListing, type NasStatus } from "@/lib/nas";

import {
  deferred,
  nasAccess,
  nasConnection,
  nasFile,
  nasFolder,
  nasGrant,
  nasLinkGrant,
  nasListing,
  nasSharedItem,
  nasStatus,
} from "./nas-fixtures";

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() },
}));
vi.mock("@/components/pages/video-attachment-preview", () => ({
  VideoAttachmentPreview: (props: {
    mediaTracksUrl: string;
    onEnterPictureInPicture: () => void;
  }) => (
    <button
      type="button"
      data-tracks={props.mediaTracksUrl}
      onClick={props.onEnterPictureInPicture}
    >
      Float video
    </button>
  ),
}));

const ORIGIN = window.location.origin;
const OFFICE = nasConnection();
const HOME = nasConnection({ id: "conn-2", name: "Home" });

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(nasApi, "status").mockResolvedValue(nasStatus());
  vi.spyOn(nasApi, "sharedWithMe").mockResolvedValue([]);
  vi.spyOn(nasApi, "sharedByMe").mockResolvedValue([]);
  vi.spyOn(nasApi, "connections").mockResolvedValue([OFFICE, HOME]);
  vi.spyOn(nasApi, "lookup").mockResolvedValue(null);
  vi.spyOn(nasApi, "browse").mockImplementation(async (_id, path) =>
    nasListing(
      path,
      path
        ? [nasFile(`${path}/plan.zip`)]
        : [nasFolder("docs"), nasFile("clip.mp4")],
    ),
  );
});

describe("NasWorkspace tabs", () => {
  it("says when NAS sharing is off", async () => {
    const pending = deferred<NasStatus>();
    vi.mocked(nasApi.status).mockReturnValue(pending.promise);
    render(<NasWorkspace />);
    expect(screen.getByText("Loading…")).toBeInTheDocument();
    await act(async () => pending.resolve(nasStatus({ enabled: false })));
    expect(screen.getByText("NAS sharing is turned off")).toBeInTheDocument();
    expect(screen.queryByRole("tablist")).toBeNull();
  });

  it("says when the status cannot be loaded", async () => {
    vi.mocked(nasApi.status).mockRejectedValue(new Error("down"));
    render(<NasWorkspace />);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not load from the NAS",
    );
  });

  it("gives people without the permission only what is shared with them", async () => {
    vi.mocked(nasApi.status).mockResolvedValue(nasStatus({ can_use: false }));
    render(<NasWorkspace initialTab="mine" />);
    expect(await screen.findByRole("tab")).toHaveAccessibleName(
      "Shared with me",
    );
    expect(screen.getByRole("tab")).toHaveAttribute("aria-selected", "true");
    expect(
      screen.getByText(/ask an administrator for the “NAS sharing” permission/),
    ).toBeInTheDocument();
    expect(nasApi.connections).not.toHaveBeenCalled();
  });

  it("moves between tabs by click and arrow keys, wrapping at the ends", async () => {
    const user = userEvent.setup();
    render(<NasWorkspace initialTab="nonsense" />);
    const shared = await screen.findByRole("tab", { name: "Shared with me" });
    const mine = screen.getByRole("tab", { name: "My NAS" });
    const byMe = screen.getByRole("tab", { name: "Shared by me" });
    expect(shared).toHaveAttribute("aria-selected", "true");
    await user.click(shared);
    await user.keyboard("{ArrowLeft}");
    expect(byMe).toHaveFocus();
    expect(byMe).toHaveAttribute("aria-selected", "true");
    expect(
      await screen.findByText("You are not sharing anything"),
    ).toBeInTheDocument();
    await user.keyboard("{ArrowRight}");
    expect(shared).toHaveFocus();
    await user.keyboard("{Home}");
    expect(shared).toHaveAttribute("aria-selected", "true");
    await user.click(mine);
    expect(screen.getByRole("tabpanel")).toHaveAccessibleName("My NAS");
    expect(
      await screen.findByRole("button", { name: "docs" }),
    ).toBeInTheDocument();
  });
});

describe("Shared with me", () => {
  it("lists items with owner, size, expiry and permission", async () => {
    vi.mocked(nasApi.sharedWithMe).mockResolvedValue([
      nasSharedItem({
        permission: "download",
        expires_at: "2026-04-01T12:00:00Z",
      }),
      nasSharedItem({
        id: "item-2",
        name: "docs",
        is_dir: true,
        owner: { id: "u", username: "al", full_name: "", avatar_url: null },
      }),
    ]);
    render(<NasWorkspace />);
    const [file, folder] = await screen.findAllByRole("link");
    expect(file).toHaveAttribute("href", "/nas/shared/item-1");
    for (const text of [
      "plan.zip",
      "Alice Doe",
      "Mar 5, 2026",
      "KB",
      "Expires Apr 1, 2026",
      "Download",
    ]) {
      expect(file).toHaveTextContent(text);
    }
    expect(folder).toHaveAttribute("href", "/nas/shared/item-2");
    expect(folder).toHaveTextContent("al");
    expect(folder).toHaveTextContent("View");
    expect(folder).not.toHaveTextContent("KB");
  });

  it("recovers from a failed load, down to the empty state", async () => {
    vi.mocked(nasApi.sharedWithMe).mockRejectedValueOnce(new Error("down"));
    const user = userEvent.setup();
    render(<NasWorkspace />);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not load from the NAS",
    );
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(
      await screen.findByText("Nothing has been shared with you yet"),
    ).toBeInTheDocument();
  });
});

describe("My NAS", () => {
  const mount = async (connection?: string) => {
    const user = userEvent.setup();
    render(<NasWorkspace initialTab="mine" initialConnection={connection} />);
    await screen.findByRole("tablist");
    return user;
  };
  const chooser = () => screen.getByRole("button", { name: "Connection" });

  it("opens folders, goes back up and refreshes", async () => {
    const user = await mount("conn-2");
    await user.click(await screen.findByRole("button", { name: "docs" }));
    expect(
      await screen.findByRole("button", { name: "plan.zip" }),
    ).toBeInTheDocument();
    const crumb = screen.getByRole("button", { name: "docs" });
    expect(crumb).toHaveAttribute("aria-current", "page");
    await user.click(crumb);
    const refresh = screen.getByRole("button", { name: "Try again" });
    await waitFor(() => expect(refresh).toBeEnabled());
    await user.click(refresh);
    await waitFor(() => expect(refresh).toBeEnabled());
    await user.click(
      within(screen.getByRole("navigation")).getByRole("button", {
        name: "Home",
      }),
    );
    expect(
      await screen.findByRole("button", { name: "clip.mp4" }),
    ).toBeInTheDocument();
    expect(vi.mocked(nasApi.browse).mock.calls).toEqual([
      ["conn-2", ""],
      ["conn-2", "docs"],
      ["conn-2", "docs"],
      ["conn-2", "docs"],
      ["conn-2", ""],
    ]);
  });

  it("marks only the innermost folder as the open one", async () => {
    vi.mocked(nasApi.browse).mockImplementation(async (_id, path) =>
      nasListing(
        path,
        path === "docs/old" ? [] : [nasFolder(path ? "docs/old" : "docs")],
      ),
    );
    const user = await mount();
    await user.click(await screen.findByRole("button", { name: "docs" }));
    await user.click(await screen.findByRole("button", { name: "old" }));
    const crumbs = within(screen.getByRole("navigation"));
    expect(await crumbs.findByRole("button", { name: "old" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(crumbs.getByRole("button", { name: "docs" })).not.toHaveAttribute(
      "aria-current",
    );
  });

  it("falls back to the first active connection, and switches to another", async () => {
    vi.mocked(nasApi.connections).mockResolvedValue([
      nasConnection({ id: "off", name: "Paused NAS", is_active: false }),
      OFFICE,
      HOME,
    ]);
    const user = await mount("off");
    await waitFor(() => expect(chooser()).toHaveTextContent("Office NAS"));
    await screen.findByRole("button", { name: "docs" });
    await user.click(chooser());
    expect(
      (await screen.findAllByRole("menuitemradio")).map(
        (item) => item.textContent,
      ),
    ).toEqual(["Office NAS", "Home"]);
    await user.click(screen.getByRole("menuitemradio", { name: "Home" }));
    await waitFor(() =>
      expect(nasApi.browse).toHaveBeenLastCalledWith("conn-2", ""),
    );
    expect(chooser()).toHaveTextContent("Home");
    expect(
      await screen.findByRole("button", { name: "docs" }),
    ).toBeInTheDocument();
  });

  it("retries connections, then a folder, that could not be loaded", async () => {
    vi.mocked(nasApi.connections).mockRejectedValueOnce(new Error("down"));
    vi.mocked(nasApi.browse).mockRejectedValueOnce(new Error("down"));
    const user = await mount();
    await user.click(
      within(await screen.findByRole("alert")).getByRole("button", {
        name: "Try again",
      }),
    );
    await screen.findByRole("navigation");
    await user.click(
      within(await screen.findByRole("alert")).getByRole("button", {
        name: "Try again",
      }),
    );
    expect(
      await screen.findByRole("button", { name: "docs" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("previews a file, and closes the preview when its video starts floating", async () => {
    const user = await mount();
    await user.click(await screen.findByRole("button", { name: "clip.mp4" }));
    const dialog = await screen.findByRole("dialog", { name: "clip.mp4" });
    expect(
      within(dialog).getByRole("link", { name: "Download" }),
    ).toHaveAttribute(
      "href",
      `${ORIGIN}/api/v1/nas/connections/conn-1/content?path=clip.mp4&download=true`,
    );
    const float = within(dialog).getByRole("button", { name: "Float video" });
    expect(float).toHaveAttribute(
      "data-tracks",
      "/api/v1/nas/connections/conn-1/media-tracks?path=clip.mp4",
    );
    await user.click(float);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    await user.click(screen.getByRole("button", { name: "clip.mp4" }));
    await user.click(
      within(await screen.findByRole("dialog")).getByRole("button", {
        name: "Close",
      }),
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("goes from the preview to sharing the file", async () => {
    const user = await mount();
    await user.click(await screen.findByRole("button", { name: "clip.mp4" }));
    await user.click(
      within(await screen.findByRole("dialog")).getByRole("button", {
        name: "Share",
      }),
    );
    expect(
      await screen.findByRole("dialog", { name: "Share “clip.mp4”" }),
    ).toBeInTheDocument();
    expect(nasApi.lookup).toHaveBeenCalledWith("conn-1", "clip.mp4");
  });

  it("marks a file as shared once it is, and clears the mark when sharing stops", async () => {
    vi.spyOn(nasApi, "createLink").mockResolvedValue(
      nasAccess([nasLinkGrant("organization")]),
    );
    vi.spyOn(nasApi, "stopSharing").mockResolvedValue(undefined);
    const user = await mount();
    await user.click(
      await screen.findByRole("button", { name: "Share: clip.mp4" }),
    );
    const dialog = await screen.findByRole("dialog", {
      name: "Share “clip.mp4”",
    });
    await user.click(
      within(dialog).getAllByRole("button", { name: "Copy link" })[0]!,
    );
    const row = () =>
      screen.getByText("clip.mp4", { selector: "td span" }).closest("tr")!;
    await waitFor(() =>
      expect(within(row()).getByText("Shared")).toBeInTheDocument(),
    );
    expect(
      within(
        screen.getByText("docs", { selector: "td span" }).closest("tr")!,
      ).queryByText("Shared"),
    ).toBeNull();

    await user.click(
      within(dialog).getByRole("button", { name: "Stop sharing" }),
    );
    const confirm = await screen.findByRole("alertdialog");
    await user.click(
      within(confirm).getByRole("button", { name: "Stop sharing" }),
    );
    await waitFor(() => expect(within(row()).queryByText("Shared")).toBeNull());
    await user.click(within(dialog).getByRole("button", { name: "Done" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("copes with a share finishing after moving to a connection that is still loading", async () => {
    const creating = deferred<ReturnType<typeof nasAccess>>();
    vi.spyOn(nasApi, "createLink").mockReturnValue(creating.promise);
    const user = await mount();
    await user.click(
      await screen.findByRole("button", { name: "Share: clip.mp4" }),
    );
    const dialog = await screen.findByRole("dialog");
    await user.click(
      within(dialog).getAllByRole("button", { name: "Copy link" })[0]!,
    );
    await user.click(within(dialog).getByRole("button", { name: "Done" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    const home = deferred<ReturnType<typeof nasListing>>();
    vi.mocked(nasApi.browse).mockReturnValueOnce(home.promise);
    await user.click(chooser());
    await user.click(
      await screen.findByRole("menuitemradio", { name: "Home" }),
    );
    await waitFor(() =>
      expect(nasApi.browse).toHaveBeenLastCalledWith("conn-2", ""),
    );
    await act(async () =>
      creating.resolve(nasAccess([nasLinkGrant("organization")])),
    );
    expect(screen.queryByRole("table")).toBeNull();
    await act(async () => home.resolve(nasListing("", [nasFile("other.zip")])));
    expect(
      screen.getByRole("button", { name: "other.zip" }),
    ).toBeInTheDocument();
    expect(screen.queryByText("Shared")).toBeNull();
  });

  it("does not mark a file of another connection as shared when a share finishes late", async () => {
    const creating = deferred<ReturnType<typeof nasAccess>>();
    vi.spyOn(nasApi, "createLink").mockReturnValue(creating.promise);
    const user = await mount();
    await user.click(
      await screen.findByRole("button", { name: "Share: clip.mp4" }),
    );
    const dialog = await screen.findByRole("dialog");
    await user.click(
      within(dialog).getAllByRole("button", { name: "Copy link" })[0]!,
    );
    await user.click(within(dialog).getByRole("button", { name: "Done" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    // The other connection has a file at the very same path.
    vi.mocked(nasApi.browse).mockResolvedValueOnce(
      nasListing("", [nasFile("clip.mp4"), nasFile("home.zip")]),
    );
    await user.click(chooser());
    await user.click(
      await screen.findByRole("menuitemradio", { name: "Home" }),
    );
    await screen.findByRole("button", { name: "home.zip" });
    await act(async () =>
      creating.resolve(nasAccess([nasLinkGrant("organization")])),
    );
    expect(
      screen.getByRole("button", { name: "clip.mp4" }),
    ).toBeInTheDocument();
    expect(screen.queryByText("Shared")).toBeNull();
  });

  it("explains that no address is allowed, and adds a connection in name order", async () => {
    vi.mocked(nasApi.status).mockResolvedValue(
      nasStatus({ has_allowed_hosts: false }),
    );
    vi.mocked(nasApi.connections).mockResolvedValue([
      nasConnection({ id: "off", name: "Paused NAS", is_active: false }),
    ]);
    vi.spyOn(nasApi, "createConnection").mockResolvedValue(HOME);
    const user = await mount();
    expect(
      await screen.findByText(/No NAS address is allowed yet/),
    ).toBeInTheDocument();
    await user.click(
      screen.getByRole("button", { name: "Add NAS connection" }),
    );
    fireEvent.submit((await screen.findByLabelText("Name")).closest("form")!);
    expect(
      await screen.findByRole("button", { name: "docs" }),
    ).toBeInTheDocument();
    expect(nasApi.browse).toHaveBeenCalledExactlyOnceWith("conn-2", "");
    expect(toast.success).toHaveBeenCalledWith("NAS connection saved");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("keeps an existing connection's place when the server returns it again", async () => {
    vi.spyOn(nasApi, "createConnection").mockResolvedValue({
      ...HOME,
      name: "Home v2",
    });
    const user = await mount();
    await screen.findByRole("button", { name: "docs" });
    await user.click(
      screen.getByRole("button", { name: "Add NAS connection" }),
    );
    fireEvent.submit((await screen.findByLabelText("Name")).closest("form")!);
    await waitFor(() => expect(chooser()).toHaveTextContent("Home v2"));
    await user.click(chooser());
    expect(
      (await screen.findAllByRole("menuitemradio")).map(
        (item) => item.textContent,
      ),
    ).toEqual(["Office NAS", "Home v2"]);
  });

  it("leaves the add form without changes", async () => {
    vi.spyOn(nasApi, "createConnection");
    const user = await mount();
    await screen.findByRole("button", { name: "docs" });
    await user.click(
      screen.getByRole("button", { name: "Add NAS connection" }),
    );
    await user.click(await screen.findByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(nasApi.createConnection).not.toHaveBeenCalled();
  });

  it("browses another connection from the manager", async () => {
    const user = await mount();
    await screen.findByRole("button", { name: "docs" });
    await user.click(
      screen.getByRole("button", { name: "Manage connections" }),
    );
    const dialog = await screen.findByRole("dialog", {
      name: "NAS connections",
    });
    const home = (
      await within(dialog).findByRole("heading", { name: "Home" })
    ).closest("li")!;
    await user.click(within(home).getByRole("button", { name: "Browse" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(chooser()).toHaveTextContent("Home");
    await waitFor(() =>
      expect(nasApi.browse).toHaveBeenLastCalledWith("conn-2", ""),
    );
  });

  it("goes back to the top folder when the open connection is picked again", async () => {
    const user = await mount();
    await user.click(await screen.findByRole("button", { name: "docs" }));
    await screen.findByRole("button", { name: "plan.zip" });
    await user.click(
      screen.getByRole("button", { name: "Manage connections" }),
    );
    const office = (
      await within(await screen.findByRole("dialog")).findByRole("heading", {
        name: "Office NAS",
      })
    ).closest("li")!;
    await user.click(within(office).getByRole("button", { name: "Browse" }));
    expect(
      await screen.findByRole("button", { name: "clip.mp4" }),
    ).toBeInTheDocument();
    expect(nasApi.browse).toHaveBeenLastCalledWith("conn-1", "");
    expect(screen.queryByText("Loading…")).toBeNull();
  });

  it.each(["answers", "fails"])(
    "shows the chosen connection even if the one before %s later",
    async (end) => {
      const late = deferred<NasListing>();
      vi.mocked(nasApi.browse).mockImplementation((id) =>
        id === "conn-1"
          ? late.promise
          : Promise.resolve(nasListing("", [nasFile("home.txt")])),
      );
      const user = await mount();
      await screen.findByText("Loading…");
      await user.click(await screen.findByRole("button", { name: "Connection" }));
      await user.click(
        await screen.findByRole("menuitemradio", { name: "Home" }),
      );
      await screen.findByRole("button", { name: "home.txt" });
      await act(async () =>
        end === "answers"
          ? late.resolve(nasListing("", [nasFile("office.txt")]))
          : late.reject(new Error("down")),
      );
      expect(
        screen.getByRole("button", { name: "home.txt" }),
      ).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "office.txt" })).toBeNull();
      expect(screen.queryByRole("alert")).toBeNull();
    },
  );

  it("moves on when the open connection turns out to be paused, and offers to manage it when none is left", async () => {
    const user = await mount();
    await screen.findByRole("button", { name: "docs" });
    const paused = { ...OFFICE, is_active: false };
    vi.mocked(nasApi.connections).mockResolvedValueOnce([paused, HOME]);
    await user.click(
      screen.getByRole("button", { name: "Manage connections" }),
    );
    await waitFor(() =>
      expect(nasApi.browse).toHaveBeenLastCalledWith("conn-2", ""),
    );
    await user.click(
      within(screen.getByRole("dialog")).getByRole("button", { name: "Close" }),
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(chooser()).toHaveTextContent("Home");

    vi.mocked(nasApi.connections).mockResolvedValue([paused]);
    await user.click(
      screen.getByRole("button", { name: "Manage connections" }),
    );
    await screen.findByText("Connect your NAS first");
    await user.click(
      within(await screen.findByRole("dialog")).getByRole("button", {
        name: "Close",
      }),
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await user.click(
      screen.getByRole("button", { name: "Manage connections" }),
    );
    expect(
      await screen.findByRole("dialog", { name: "NAS connections" }),
    ).toBeInTheDocument();
  });
});

describe("Shared by me", () => {
  const items = [
    nasAccess([
      nasLinkGrant("public", { is_expired: true }),
      nasLinkGrant("organization"),
      nasGrant(),
      nasGrant({ id: "g-9", principal: null }),
    ]),
    nasAccess([nasGrant()], {
      id: "item-2",
      name: "docs",
      is_dir: true,
      connection_name: null,
    }),
  ];
  const mount = async () => {
    const user = userEvent.setup();
    const writeText = vi
      .spyOn(navigator.clipboard, "writeText")
      .mockResolvedValue(undefined);
    render(<NasWorkspace initialTab="byme" />);
    await screen.findByRole("tablist");
    return { user, writeText };
  };

  it("says who each item is shared with, and copies the link that still works", async () => {
    vi.mocked(nasApi.sharedByMe).mockResolvedValue(items);
    const { user, writeText } = await mount();
    const [file, folder] = await screen.findAllByRole("listitem");
    expect(
      within(file!).getByRole("link", { name: "plan.zip" }),
    ).toHaveAttribute("href", "/nas/shared/item-1");
    expect(file).toHaveTextContent(
      "Office NAS · Mar 5, 2026 · Shared with: Anyone with the link, People in WikiHub with the link, Bob Ray +1",
    );
    expect(folder).toHaveTextContent("Shared with: Bob Ray");
    expect(
      within(folder!).queryByRole("button", { name: "Copy link" }),
    ).toBeNull();

    const copy = within(file!).getByRole("button", { name: "Copy link" });
    await user.click(copy);
    expect(writeText).toHaveBeenCalledWith(`${ORIGIN}/link/organization`);
    await waitFor(() =>
      expect(copy.querySelector(".text-success")).not.toBeNull(),
    );
    expect(toast.success).toHaveBeenCalledWith("Link copied");
    writeText.mockRejectedValueOnce(new Error("denied"));
    await user.click(copy);
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Could not share"),
    );
  });

  it("copies nothing when the server sent no address for the link", async () => {
    vi.mocked(nasApi.sharedByMe).mockResolvedValue([
      nasAccess([nasLinkGrant("public", { link_path: null })]),
    ]);
    const { user, writeText } = await mount();
    await user.click(await screen.findByRole("button", { name: "Copy link" }));
    expect(writeText).not.toHaveBeenCalled();
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("reloads the list after managing access", async () => {
    vi.mocked(nasApi.sharedByMe)
      .mockResolvedValueOnce(items)
      .mockResolvedValueOnce([]);
    const { user } = await mount();
    await user.click(
      (await screen.findAllByRole("button", { name: "Manage access" }))[0]!,
    );
    expect(nasApi.lookup).toHaveBeenCalledWith("conn-1", "docs/plan.zip");
    await user.click(
      within(await screen.findByRole("dialog")).getByRole("button", {
        name: "Done",
      }),
    );
    expect(
      await screen.findByText("You are not sharing anything"),
    ).toBeInTheDocument();
  });

  it("recovers from a failed load", async () => {
    vi.mocked(nasApi.sharedByMe)
      .mockRejectedValueOnce(new Error("down"))
      .mockResolvedValueOnce(items);
    const { user } = await mount();
    await user.click(
      within(await screen.findByRole("alert")).getByRole("button", {
        name: "Try again",
      }),
    );
    expect(await screen.findAllByRole("listitem")).toHaveLength(2);
  });
});
