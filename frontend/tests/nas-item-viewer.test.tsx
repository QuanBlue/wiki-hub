import {
  act,
  render,
  renderHook,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  File,
  FileArchive,
  FileAudio,
  FileImage,
  FileText,
  FileVideo,
  Folder,
} from "lucide-react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  defaultExpiry,
  NasExpirySelect,
  nasIconFor,
  NasPermissionSelect,
  useNasReasonText,
} from "@/components/nas/nas-common";
import { NasItemViewer } from "@/components/nas/nas-item-viewer";
import { NasListingTable } from "@/components/nas/nas-listing-table";
import { NasFilePreview } from "@/components/nas/nas-preview";
import { nasApi } from "@/lib/nas";

import {
  deferred,
  nasAccess,
  nasFile,
  nasFolder,
  nasLinkGrant,
  nasListing,
  nasStatus,
  nasView,
} from "./nas-fixtures";

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() },
}));
vi.mock("@/components/pages/office-attachment-preview", () => ({
  OfficeAttachmentPreview: (props: {
    filename: string;
    contentUrl: string;
    contentType: string;
  }) => (
    <div
      data-testid="office"
      data-url={props.contentUrl}
      data-type={props.contentType}
    >
      {props.filename}
    </div>
  ),
}));
vi.mock("@/components/pages/video-attachment-preview", () => ({
  VideoAttachmentPreview: (props: Record<string, unknown>) => (
    <output>
      {JSON.stringify({
        ...props,
        toolbarContainer: undefined,
        onEnterPictureInPicture: undefined,
      })}
    </output>
  ),
}));

const CONTENT = `${window.location.origin}/api/v1/nas/items/item-1/content`;

beforeEach(() => vi.clearAllMocks());
afterEach(() => vi.unstubAllGlobals());

describe("NasItemViewer", () => {
  it("shows a view-only file with its owner and no way to download it", async () => {
    const pending = deferred<ReturnType<typeof nasView>>();
    vi.spyOn(nasApi, "view").mockReturnValue(pending.promise);
    render(<NasItemViewer itemId="item-1" />);
    expect(screen.getByText("Loading…")).toBeInTheDocument();

    await waitFor(() => expect(nasApi.view).toHaveBeenCalledWith("item-1", ""));
    await act(async () =>
      pending.resolve(nasView({ entry: nasFile("plan.zip") })),
    );

    expect(
      screen.getByRole("heading", { name: "plan.zip" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Shared by Alice Doe")).toBeInTheDocument();
    expect(screen.getByText("View only")).toBeInTheDocument();
    expect(
      screen.getByText("This file type cannot be previewed."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Download" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Manage access" })).toBeNull();
    expect(screen.queryByText(/changed on the NAS/)).toBeNull();
  });

  it("walks a folder opened through a WikiHub link, down and back up", async () => {
    const folder = {
      name: "docs",
      is_dir: true,
      modified_at: null,
      owner: { id: "u", username: "al", full_name: "", avatar_url: null },
    };
    vi.spyOn(nasApi, "viewLink").mockImplementation(async (_token, path) =>
      nasView({
        permission: "download",
        item: folder,
        changed_since_shared: path === "",
        ...(path === "a/b.zip"
          ? { entry: nasFile("a/b.zip") }
          : {
              listing: nasListing(
                path,
                path ? [nasFile("a/b.zip")] : [nasFolder("a")],
              ),
            }),
      }),
    );
    const user = userEvent.setup();
    render(<NasItemViewer linkToken="tok" />);

    await user.click(await screen.findByRole("button", { name: "a" }));
    expect(screen.getByText("Shared by al")).toBeInTheDocument();
    const download = await screen.findByRole("link", {
      name: "Download: b.zip",
    });
    expect(download).toHaveAttribute(
      "href",
      `${CONTENT}?path=a%2Fb.zip&link=tok&download=true`,
    );

    await user.click(screen.getByRole("button", { name: "b.zip" }));
    expect(
      await screen.findByRole("heading", { level: 2, name: "b.zip" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Download" })).toHaveAttribute(
      "href",
      `${CONTENT}?path=a%2Fb.zip&link=tok&download=true`,
    );
    const crumbs = within(screen.getByRole("navigation"));
    expect(crumbs.getByRole("button", { name: "b.zip" })).toHaveAttribute(
      "aria-current",
      "page",
    );

    await user.click(crumbs.getByRole("button", { name: "a" }));
    expect(await screen.findByRole("table")).toBeInTheDocument();
    await user.click(crumbs.getByRole("button", { name: "docs" }));
    expect(
      await screen.findByText(
        "This file changed on the NAS after it was shared.",
      ),
    ).toBeInTheDocument();
    expect(vi.mocked(nasApi.viewLink).mock.calls).toEqual([
      ["tok", ""],
      ["tok", "a"],
      ["tok", "a/b.zip"],
      ["tok", "a"],
      ["tok", ""],
    ]);
  });

  it("lists a view-only folder without download links", async () => {
    vi.spyOn(nasApi, "view").mockResolvedValue(
      nasView({
        item: { name: "docs", is_dir: true },
        listing: nasListing("", [nasFile("a.zip")]),
      }),
    );
    render(<NasItemViewer itemId="item-1" />);
    expect(
      await screen.findByRole("button", { name: "a.zip" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Download/ })).toBeNull();
  });

  it("still shows whose item it is when the server sends no contents", async () => {
    vi.spyOn(nasApi, "view").mockResolvedValue(nasView());
    render(<NasItemViewer itemId="item-1" />);
    expect(await screen.findByText("Shared by Alice Doe")).toBeInTheDocument();
    expect(screen.queryByText("View only")).toBeNull();
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("says why a file cannot be reached and tries again", async () => {
    vi.spyOn(nasApi, "view")
      .mockResolvedValueOnce(
        nasView({ available: false, unavailable_reason: "nas_timeout" }),
      )
      .mockResolvedValueOnce(nasView({ entry: nasFile("plan.zip") }));
    const user = userEvent.setup();
    render(<NasItemViewer itemId="item-1" />);

    expect(
      await screen.findByText(
        "The NAS is offline or not reachable from WikiHub.",
      ),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(
      await screen.findByText("This file type cannot be previewed."),
    ).toBeInTheDocument();
  });

  it("tells a reader without access that the share is not available", async () => {
    vi.spyOn(nasApi, "view").mockRejectedValue(new Error("404"));
    render(<NasItemViewer />);

    expect(
      await screen.findByRole("heading", {
        name: "This share is not available",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "It was removed, has expired, or you do not have access.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Back to NAS files" }),
    ).toHaveAttribute("href", "/nas");
    expect(nasApi.view).toHaveBeenCalledWith("", "");
  });

  it("lets the owner open the share dialog for the item", async () => {
    vi.spyOn(nasApi, "view").mockResolvedValue(
      nasView({ is_owner: true, entry: nasFile("plan.zip") }),
    );
    vi.spyOn(nasApi, "status").mockResolvedValue(nasStatus());
    vi.spyOn(nasApi, "access").mockResolvedValue(
      nasAccess([], { connection_id: "conn-9" }),
    );
    vi.spyOn(nasApi, "lookup").mockResolvedValue(null);
    const user = userEvent.setup();
    render(<NasItemViewer itemId="item-1" />);

    const manage = await screen.findByRole("button", { name: "Manage access" });
    await waitFor(() => expect(manage).toBeEnabled());
    await user.click(manage);

    expect(
      await screen.findByRole("dialog", { name: "Share “plan.zip”" }),
    ).toBeInTheDocument();
    expect(nasApi.lookup).toHaveBeenCalledWith("conn-9", "docs/plan.zip");
  });

  it("keeps Manage access disabled when the owner's access cannot be loaded", async () => {
    vi.spyOn(nasApi, "view").mockResolvedValue(
      nasView({ is_owner: true, entry: nasFile("plan.zip") }),
    );
    vi.spyOn(nasApi, "status").mockResolvedValue(nasStatus());
    vi.spyOn(nasApi, "access").mockRejectedValue(new Error("down"));
    render(<NasItemViewer itemId="item-1" />);

    const manage = await screen.findByRole("button", { name: "Manage access" });
    await waitFor(() => expect(nasApi.access).toHaveBeenCalledWith("item-1"));
    expect(manage).toBeDisabled();
  });

  it("ignores the owner's access when it arrives after leaving", async () => {
    vi.spyOn(nasApi, "view").mockResolvedValue(
      nasView({ is_owner: true, entry: nasFile("plan.zip") }),
    );
    vi.spyOn(nasApi, "status").mockResolvedValue(nasStatus());
    const access = deferred<ReturnType<typeof nasAccess>>();
    vi.spyOn(nasApi, "access").mockReturnValue(access.promise);
    const { unmount, container } = render(<NasItemViewer itemId="item-1" />);
    await screen.findByRole("button", { name: "Manage access" });
    await waitFor(() => expect(nasApi.access).toHaveBeenCalled());
    unmount();
    await act(async () => access.resolve(nasAccess([nasLinkGrant("public")])));
    expect(container).toBeEmptyDOMElement();
  });
});

describe("NasListingTable", () => {
  it("says when a folder is empty", () => {
    render(
      <NasListingTable listing={nasListing("", [])} onOpenFolder={vi.fn()} />,
    );
    expect(screen.getByText("This folder is empty.")).toBeInTheDocument();
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("lists size, date and the shared marker, and says when the list is cut off", async () => {
    const onOpenFolder = vi.fn();
    const onOpenFile = vi.fn();
    const user = userEvent.setup();
    render(
      <NasListingTable
        listing={nasListing(
          "",
          [nasFolder("docs"), nasFile("a.txt", { shared_item_id: "s" })],
          true,
        )}
        onOpenFolder={onOpenFolder}
        onOpenFile={onOpenFile}
      />,
    );
    const [, folder, file] = screen.getAllByRole("row");
    expect(
      within(folder!)
        .getAllByRole("cell")
        .map((cell) => cell.textContent),
    ).toEqual(["docs", "Folder", "—"]);
    expect(within(file!).getByText("Shared")).toBeInTheDocument();
    expect(file).toHaveTextContent("Mar 5, 2026");
    expect(file).toHaveTextContent(/2(\.0)? KB/);
    expect(
      screen.getByText("Only the first 2 items are listed."),
    ).toBeInTheDocument();

    await user.click(within(folder!).getByRole("button"));
    expect(onOpenFolder).toHaveBeenCalledWith("docs");
    await user.click(within(file!).getByRole("button"));
    expect(onOpenFile).toHaveBeenCalledWith("a.txt");
  });

  it("selects with one click and opens a folder with two in picker mode", async () => {
    const onOpenFolder = vi.fn();
    const onSelect = vi.fn();
    const docs = nasFolder("docs");
    const user = userEvent.setup();
    render(
      <NasListingTable
        compact
        listing={nasListing("", [docs, nasFile("a.txt")])}
        onOpenFolder={onOpenFolder}
        onSelect={onSelect}
        selectedPath="a.txt"
      />,
    );
    expect(screen.queryByRole("columnheader", { name: "Size" })).toBeNull();
    const file = screen.getByRole("button", { name: /a\.txt/ });
    expect(file).toHaveAttribute("aria-pressed", "true");
    expect(file).toHaveTextContent(/2(\.0)? KB/);

    await user.click(screen.getByRole("button", { name: "docs" }));
    expect(onSelect).toHaveBeenCalledWith(docs);
    expect(onOpenFolder).not.toHaveBeenCalled();
    await user.dblClick(file);
    expect(onOpenFolder).not.toHaveBeenCalled();
    await user.dblClick(screen.getByRole("button", { name: "docs" }));
    expect(onOpenFolder).toHaveBeenCalledExactlyOnceWith("docs");
  });
});

describe("NasFilePreview", () => {
  const preview = (
    props: Partial<React.ComponentProps<typeof NasFilePreview>>,
  ) =>
    render(
      <NasFilePreview
        name="file.bin"
        size={10}
        contentType={null}
        permission="download"
        contentUrl="http://nas.test/content"
        downloadUrl="http://nas.test/download"
        {...props}
      />,
    );

  it("shows an image, with links to open and download it", () => {
    preview({ name: "a.png", contentType: "image/png" });
    expect(screen.getByRole("img", { name: "a.png" })).toHaveAttribute(
      "src",
      "http://nas.test/content",
    );
    expect(
      screen.getByRole("link", { name: "Open in new tab" }),
    ).toHaveAttribute("href", "http://nas.test/content");
    const download = screen.getByRole("link", { name: "Download" });
    expect(download).toHaveAttribute("href", "http://nas.test/download");
    expect(download).toHaveAttribute("download", "a.png");
    expect(screen.queryByText("View only")).toBeNull();
  });

  it("plays an old video container through the compatible stream", () => {
    preview({ name: "a.avi", permission: "view", downloadUrl: null });
    expect(JSON.parse(screen.getByRole("status").textContent!)).toMatchObject({
      contentUrl: "http://nas.test/content",
      compatUrl: "http://nas.test/content?compat=true",
      startInCompat: true,
      mediaTracksUrl: null,
      downloadUrl: null,
      disableDownload: true,
    });
  });

  it("passes a normal video its type and tracks", () => {
    preview({
      name: "a.mp4",
      contentType: "video/mp4",
      mediaTracksUrl: "/tracks",
    });
    expect(JSON.parse(screen.getByRole("status").textContent!)).toMatchObject({
      contentType: "video/mp4",
      startInCompat: false,
      mediaTracksUrl: "/tracks",
      disableDownload: false,
    });
  });

  it("plays audio, without the browser's download entry for view-only readers", () => {
    const { container, unmount } = preview({
      name: "a.mp3",
      contentType: "audio/mpeg",
      permission: "view",
    });
    expect(container.querySelector("audio")).toHaveAttribute(
      "controlslist",
      "nodownload",
    );
    unmount();
    const second = preview({ name: "a.mp3", contentType: "audio/mpeg" });
    expect(second.container.querySelector("audio")).not.toHaveAttribute(
      "controlslist",
    );
  });

  it("shows a PDF in a frame", () => {
    preview({ name: "a.pdf" });
    expect(screen.getByTitle("a.pdf")).toHaveAttribute(
      "src",
      "http://nas.test/content",
    );
  });

  it("opens Office files only for readers who may download them", async () => {
    const { unmount } = preview({ name: "a.docx" });
    expect(await screen.findByTestId("office")).toHaveAttribute(
      "data-type",
      "application/octet-stream",
    );
    expect(screen.getByTestId("office")).toHaveAttribute(
      "data-url",
      "http://nas.test/content",
    );
    unmount();
    preview({ name: "a.docx", permission: "view", downloadUrl: null });
    expect(screen.queryByTestId("office")).toBeNull();
    expect(
      screen.getByText("The owner allowed viewing but not downloading."),
    ).toBeInTheDocument();
  });

  it("suggests downloading a file that cannot be previewed", () => {
    preview({ name: "a.zip" });
    expect(
      screen.getByText("Download it to open it on your device."),
    ).toBeInTheDocument();
  });

  it("reads a whole small text file", async () => {
    const fetchMock = vi.fn(async () => new Response("hello world"));
    vi.stubGlobal("fetch", fetchMock);
    preview({ name: "a.txt" });
    expect(screen.getByText("Loading preview…")).toBeInTheDocument();
    expect((await screen.findByText("hello world")).textContent).toBe(
      "hello world",
    );
    expect(fetchMock).toHaveBeenCalledWith(
      "http://nas.test/content",
      expect.objectContaining({ credentials: "include", headers: undefined }),
    );
  });

  it("reads only the start of a large text file and marks it as cut", async () => {
    const fetchMock = vi.fn(async () => new Response("first lines"));
    vi.stubGlobal("fetch", fetchMock);
    preview({ name: "a.log", size: 10_000_000 });
    expect((await screen.findByText(/first lines/)).textContent).toBe(
      "first lines\n…",
    );
    expect(fetchMock).toHaveBeenCalledWith(
      "http://nas.test/content",
      expect.objectContaining({ headers: { Range: "bytes=0-262143" } }),
    );
  });

  it("says when a text file cannot be read", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("", { status: 502 })),
    );
    preview({ name: "a.txt" });
    expect(
      await screen.findByText("The file can’t be reached right now"),
    ).toBeInTheDocument();
  });

  it("drops the text request when the preview is closed", async () => {
    let signal!: AbortSignal;
    vi.stubGlobal(
      "fetch",
      vi.fn((_url: string, init: RequestInit) => {
        signal = init.signal!;
        return new Promise((_resolve, reject) => {
          signal.addEventListener("abort", () =>
            reject(new DOMException("gone", "AbortError")),
          );
        });
      }),
    );
    const { unmount } = preview({ name: "a.txt" });
    expect(signal.aborted).toBe(false);
    await act(async () => unmount());
    expect(signal.aborted).toBe(true);
  });
});

describe("NAS building blocks", () => {
  it("picks an icon from the type, then the extension", () => {
    expect(nasIconFor("x.pdf", true)).toBe(Folder);
    expect(nasIconFor("x", false, "image/png")).toBe(FileImage);
    expect(nasIconFor("x", false, "video/mp4")).toBe(FileVideo);
    expect(nasIconFor("x", false, "audio/ogg")).toBe(FileAudio);
    expect(nasIconFor("x.PDF", false)).toBe(FileText);
    expect(nasIconFor("x.7z", false, null)).toBe(FileArchive);
    expect(nasIconFor("noext", false)).toBe(File);
  });

  it("offers the long permission names and reports the choice", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<NasPermissionSelect value="view" onChange={onChange} />);
    expect(
      screen.getByRole("button", { name: "Permission" }),
    ).toHaveTextContent("Can view");
    await user.click(screen.getByRole("button", { name: "Permission" }));
    await user.click(
      await screen.findByRole("menuitemradio", {
        name: "Can view and download",
      }),
    );
    expect(onChange).toHaveBeenCalledWith("download");
  });

  it("offers every expiry when there is no limit", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<NasExpirySelect value={null} onChange={onChange} />);
    const trigger = screen.getByRole("button", { name: "Expires" });
    expect(trigger).toHaveTextContent("Never");
    await user.click(trigger);
    expect(
      (await screen.findAllByRole("menuitemradio")).map(
        (item) => item.textContent,
      ),
    ).toEqual([
      "Never",
      "In 1 days",
      "In 7 days",
      "In 30 days",
      "In 90 days",
      "In 365 days",
    ]);
    await user.click(screen.getByRole("menuitemradio", { name: "In 30 days" }));
    expect(onChange).toHaveBeenLastCalledWith(30);
  });

  it("turns Never into no expiry", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<NasExpirySelect value={7} onChange={onChange} />);
    await user.click(screen.getByRole("button", { name: "Expires" }));
    await user.click(
      await screen.findByRole("menuitemradio", { name: "Never" }),
    );
    expect(onChange).toHaveBeenCalledWith(null);
  });

  it.each([
    [14, ["In 1 days", "In 7 days", "In 14 days"]],
    [7, ["In 1 days", "In 7 days"]],
  ])(
    "stops at the administrator's limit of %i days",
    async (maxDays, labels) => {
      const user = userEvent.setup();
      render(
        <NasExpirySelect
          value={7}
          onChange={vi.fn()}
          maxDays={maxDays}
          ariaLabel="Link expiry"
        />,
      );
      await user.click(screen.getByRole("button", { name: "Link expiry" }));
      expect(
        (await screen.findAllByRole("menuitemradio")).map(
          (item) => item.textContent,
        ),
      ).toEqual(labels);
    },
  );

  it("starts a share at 30 days, or the limit when that is shorter", () => {
    expect(defaultExpiry(null)).toBeNull();
    expect(defaultExpiry(7)).toBe(7);
    expect(defaultExpiry(90)).toBe(30);
  });

  it.each([
    ["nas_unreachable", "The NAS is offline or not reachable from WikiHub."],
    ["host_not_allowed", "The NAS is offline or not reachable from WikiHub."],
    ["nas_not_found", "It was moved, renamed or deleted on the NAS."],
    ["nas_share_not_found", "It was moved, renamed or deleted on the NAS."],
    ["nas_access_denied", "The owner’s NAS account can no longer open it."],
    ["nas_auth_failed", "The owner’s NAS password no longer works."],
    [null, "Ask the person who shared it to check their NAS."],
  ])("explains the reason %s", (reason, text) => {
    const { result } = renderHook(() => useNasReasonText());
    expect(result.current(reason)).toBe(text);
  });
});
