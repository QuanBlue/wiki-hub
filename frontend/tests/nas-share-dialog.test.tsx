import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { NasShareDialog } from "@/components/nas/nas-share-dialog";
import {
  nasApi,
  type NasGrant,
  type NasItemAccess,
  type NasRecipientCandidate,
  type NasShareResult,
  type NasStatus,
} from "@/lib/nas";

import {
  deferred,
  nasAccess,
  nasGrant,
  nasLinkGrant,
  nasStatus,
} from "./nas-fixtures";

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() },
}));

const ORIGIN = window.location.origin;
const CANDIDATES: NasRecipientCandidate[] = [
  { kind: "user", id: "1", name: "Bob Ray", detail: "@bob", avatar_url: null },
  { kind: "group", id: "1", name: "Design", detail: "4", avatar_url: null },
  {
    kind: "conversation",
    id: "1",
    name: "Launch chat",
    detail: "",
    avatar_url: null,
  },
];

function setup(
  access: NasItemAccess | null,
  status: Partial<NasStatus> = {},
  isDir = false,
) {
  vi.spyOn(nasApi, "lookup").mockResolvedValue(access);
  const user = userEvent.setup();
  const writeText = vi
    .spyOn(navigator.clipboard, "writeText")
    .mockResolvedValue(undefined);
  const onChanged = vi.fn();
  const onOpenChange = vi.fn();
  render(
    <NasShareDialog
      open
      onOpenChange={onOpenChange}
      onChanged={onChanged}
      status={nasStatus(status)}
      target={{
        connectionId: "conn-1",
        path: "docs/plan.zip",
        name: "plan.zip",
        isDir,
      }}
    />,
  );
  return { user, writeText, onChanged, onOpenChange };
}

const search = () => screen.getByRole("combobox");
const sendButton = () => screen.getByRole("button", { name: "Share" });
const linkRow = (title: string) =>
  screen.getByText(title).closest("div.p-3") as HTMLElement;
const grantRow = (name: string) => screen.getByText(name).closest("li")!;
const PUBLIC = "Anyone with the link";
const ORG = "People in WikiHub with the link";

async function menu(
  user: ReturnType<typeof userEvent.setup>,
  row: HTMLElement,
) {
  await user.click(within(row).getByRole("button", { name: "More actions" }));
  return screen.findByRole("menu");
}

beforeEach(() => vi.clearAllMocks());
afterEach(() => vi.useRealTimers());

describe("NasShareDialog: people", () => {
  beforeEach(() => {
    vi.spyOn(nasApi, "candidates").mockResolvedValue(CANDIDATES);
  });

  it("shares with people, groups and chats, with an expiry and a note", async () => {
    const sharing = deferred<NasShareResult>();
    vi.spyOn(nasApi, "share").mockReturnValue(sharing.promise);
    const { user, onChanged } = setup(null, {}, true);
    expect(
      screen.getByRole("dialog", { name: "Share “plan.zip”" }),
    ).toHaveAccessibleDescription(
      "People get read-only access to this folder and everything inside it.",
    );
    expect(sendButton()).toBeDisabled();

    await user.type(search(), " b");
    await waitFor(() =>
      expect(nasApi.candidates).toHaveBeenLastCalledWith("b"),
    );
    const options = await screen.findAllByRole("option");
    expect(options.map((option) => option.textContent)).toEqual([
      expect.stringContaining("Bob Ray@bob"),
      "DesignGroup · 4 members",
      "Launch chatGroup chat",
    ]);
    await user.click(within(options[1]!).getByRole("button"));
    expect(search()).toHaveValue("");
    expect(search()).toHaveFocus();
    // Someone already chosen is not offered again; Enter takes the first match.
    expect(screen.queryByRole("option", { name: /Design/ })).toBeNull();
    await user.keyboard("{Enter}");
    expect(
      screen.getByRole("button", { name: "Remove access: Bob Ray" }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Permission" }));
    await user.click(
      await screen.findByRole("menuitemradio", { name: "Download" }),
    );
    const more = screen.getByRole("button", { name: "Expiry & note" });
    await user.click(more);
    expect(more).toHaveAttribute("aria-expanded", "true");
    await user.click(screen.getByRole("button", { name: "Expires" }));
    await user.click(
      await screen.findByRole("menuitemradio", { name: "In 7 days" }),
    );
    await user.type(screen.getByLabelText("Message (optional)"), " hi ");
    await user.click(sendButton());

    expect(nasApi.share).toHaveBeenCalledExactlyOnceWith({
      connection_id: "conn-1",
      path: "docs/plan.zip",
      recipients: [
        { kind: "group", id: "1" },
        { kind: "user", id: "1" },
      ],
      permission: "download",
      expires_in_days: 7,
      message: "hi",
    });
    expect(screen.getByRole("button", { name: "Sharing…" })).toBeDisabled();
    const item = nasAccess([nasGrant()]);
    await act(async () => sharing.resolve({ item, skipped: ["1"] }));

    expect(toast.success).toHaveBeenCalledWith("Shared with 1");
    expect(toast.warning).toHaveBeenCalledWith("1 could not receive the share");
    expect(onChanged).toHaveBeenCalledWith(item);
    expect(within(grantRow("Bob Ray")).getByText("@bob")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /^Remove access: / }),
    ).toBeNull();
    expect(more).toHaveAttribute("aria-expanded", "false");
  });

  it("keeps the chosen people when sharing fails", async () => {
    vi.spyOn(nasApi, "share").mockRejectedValue(new Error("down"));
    const { user, onChanged } = setup(null);
    await user.click(search());
    await screen.findAllByRole("option");
    await user.keyboard("{Enter}");
    await user.click(sendButton());
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Could not share"),
    );
    expect(nasApi.share).toHaveBeenCalledWith(
      expect.objectContaining({ message: undefined, expires_in_days: null }),
    );
    expect(
      screen.getByRole("button", { name: "Remove access: Bob Ray" }),
    ).toBeInTheDocument();
    expect(sendButton()).toBeEnabled();
    expect(onChanged).not.toHaveBeenCalled();
  });

  it("drops a chosen person with Backspace or the cross", async () => {
    const { user } = setup(null);
    await user.click(search());
    await screen.findAllByRole("option");
    await user.keyboard("{Enter}{Enter}");
    expect(
      screen.getAllByRole("button", { name: /^Remove access: / }),
    ).toHaveLength(2);
    await user.keyboard("{Backspace}");
    expect(
      screen.queryByRole("button", { name: "Remove access: Design" }),
    ).toBeNull();
    await user.click(
      screen.getByRole("button", { name: "Remove access: Bob Ray" }),
    );
    expect(
      screen.queryByRole("button", { name: /^Remove access: / }),
    ).toBeNull();
    expect(sendButton()).toBeDisabled();
  });

  it("adds someone once when their name is clicked twice in a row", async () => {
    const { user } = setup(null);
    await user.click(search());
    const [bob] = await screen.findAllByRole("option");
    const button = within(bob!).getByRole("button");
    // Both clicks land before the list is drawn again.
    act(() => {
      button.click();
      button.click();
    });
    expect(
      screen.getAllByRole("button", { name: /^Remove access: / }),
    ).toHaveLength(1);
  });

  it("counts no members for a group whose size the server left out", async () => {
    vi.mocked(nasApi.candidates).mockResolvedValue([
      { ...CANDIDATES[1]!, detail: "" },
    ]);
    const { user } = setup(null);
    await user.type(search(), "des");
    expect(await screen.findByRole("option")).toHaveTextContent(
      /Design.*0 members/,
    );
  });

  it("closes the suggestions with Escape, and after leaving the field", async () => {
    const { user, onOpenChange } = setup(null);
    await user.click(search());
    await screen.findAllByRole("option");
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(onOpenChange).not.toHaveBeenCalled(); // the dialog itself stays
    await user.keyboard("{Escape}");
    expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false);
    await user.type(search(), "b");
    expect(screen.getByRole("listbox")).toBeInTheDocument();
    await user.tab();
    await waitFor(() => expect(screen.queryByRole("listbox")).toBeNull());
  });

  it("shows that it is searching, then that nobody matches", async () => {
    const found = deferred<NasRecipientCandidate[]>();
    vi.mocked(nasApi.candidates)
      .mockReturnValueOnce(found.promise)
      .mockRejectedValueOnce(new Error("down"));
    const { user } = setup(null);
    await user.click(search());
    expect(
      await within(await screen.findByRole("listbox")).findByText("Loading…"),
    ).toBeInTheDocument();
    await act(async () => found.resolve([]));
    expect(screen.getByText("No matches.")).toBeInTheDocument();
    await user.keyboard("{Enter}");
    expect(sendButton()).toBeDisabled();
    await user.type(search(), "z");
    await waitFor(() =>
      expect(nasApi.candidates).toHaveBeenLastCalledWith("z"),
    );
    expect(await screen.findByText("No matches.")).toBeInTheDocument();
  });
});

describe("NasShareDialog: who has access", () => {
  const GRANTS: NasGrant[] = [
    nasGrant({ expires_at: "2026-03-05T12:00:00Z" }),
    nasGrant({
      id: "g-2",
      kind: "group",
      principal: { ...nasGrant().principal!, name: "Design", detail: "" },
    }),
    nasGrant({
      id: "g-3",
      kind: "conversation",
      principal: { ...nasGrant().principal!, name: "Launch chat" },
    }),
    nasGrant({ id: "g-4", principal: null, is_expired: true }),
  ];

  it("lists each grant with its details", async () => {
    setup(nasAccess(GRANTS));
    expect(
      screen.getByRole("heading", { name: "Who has access" }).parentElement,
    ).toHaveTextContent("Loading…");
    expect(await screen.findByText("Bob Ray")).toBeInTheDocument();
    expect(grantRow("Bob Ray")).toHaveTextContent("Expires Mar 5, 2026");
    expect(grantRow("Design")).toHaveTextContent("Group · 0 members");
    expect(grantRow("Launch chat")).toHaveTextContent("Group chat");
    // Someone whose account is gone has no name to show.
    const unnamed = screen.getAllByText("—")[0]!.closest("li")!;
    expect(unnamed).toHaveTextContent("—");
    expect(within(unnamed).getByText("Expired")).toBeInTheDocument();
    expect(
      within(grantRow("Bob Ray")).queryByRole("button", { name: "Copy link" }),
    ).toBeNull();
  });

  it("treats an item that cannot be looked up as not shared", async () => {
    vi.spyOn(nasApi, "candidates");
    const { user, onOpenChange } = setup(null);
    vi.mocked(nasApi.lookup).mockRejectedValue(new Error("down"));
    await waitFor(() =>
      expect(
        screen.queryByRole("heading", { name: "Who has access" }),
      ).toBeNull(),
    );
    expect(screen.queryByRole("button", { name: "Stop sharing" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Done" }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("changes the permission and expiry of one person", async () => {
    const next = nasAccess([nasGrant({ permission: "download" })]);
    vi.spyOn(nasApi, "updateGrant").mockResolvedValue(next);
    const { user, onChanged } = setup(nasAccess([nasGrant()]));
    await screen.findByText("Bob Ray");
    await user.click(
      within(grantRow("Bob Ray")).getByRole("button", { name: "Permission" }),
    );
    await user.click(
      await screen.findByRole("menuitemradio", { name: "Download" }),
    );
    expect(nasApi.updateGrant).toHaveBeenLastCalledWith("g-1", {
      permission: "download",
    });
    await waitFor(() => expect(onChanged).toHaveBeenCalledWith(next));
    expect(
      within(grantRow("Bob Ray")).getByRole("button", { name: "Permission" }),
    ).toHaveTextContent("Download");

    await menu(user, grantRow("Bob Ray"));
    // Only a public link has a password.
    expect(screen.queryByRole("menuitem", { name: "Set password" })).toBeNull();
    await user.click(screen.getByRole("menuitem", { name: "In 30 days" }));
    expect(nasApi.updateGrant).toHaveBeenLastCalledWith("g-1", {
      expires_in_days: 30,
    });
    await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(2));
    await menu(user, grantRow("Bob Ray"));
    await user.click(screen.getByRole("menuitem", { name: "Never" }));
    expect(nasApi.updateGrant).toHaveBeenLastCalledWith("g-1", {
      clear_expiration: true,
    });
  });

  it("removes one person's access, reporting a failure first", async () => {
    const pending = deferred<NasItemAccess>();
    vi.spyOn(nasApi, "revokeGrant")
      .mockReturnValueOnce(pending.promise)
      .mockResolvedValueOnce(nasAccess([]));
    const { user, onChanged } = setup(nasAccess([nasGrant()]));
    await screen.findByText("Bob Ray");
    await menu(user, grantRow("Bob Ray"));
    await user.click(screen.getByRole("menuitem", { name: "Remove access" }));
    expect(
      within(grantRow("Bob Ray")).getByRole("button", { name: "More actions" }),
    ).toBeDisabled();
    await act(async () => pending.reject(new Error("down")));
    expect(toast.error).toHaveBeenCalledWith("Could not update access");
    expect(screen.getByText("Bob Ray")).toBeInTheDocument();

    await menu(user, grantRow("Bob Ray"));
    await user.click(screen.getByRole("menuitem", { name: "Remove access" }));
    await waitFor(() => expect(screen.queryByText("Bob Ray")).toBeNull());
    expect(nasApi.revokeGrant).toHaveBeenCalledWith("g-1");
    expect(onChanged).toHaveBeenCalledExactlyOnceWith(nasAccess([]));
    expect(toast.success).toHaveBeenCalledWith("Access removed");
  });

  it("stops sharing altogether after confirming", async () => {
    vi.spyOn(nasApi, "stopSharing")
      .mockRejectedValueOnce(new Error("down"))
      .mockResolvedValueOnce(undefined);
    const { user, onChanged } = setup(nasAccess([nasGrant()]));
    await user.click(
      await screen.findByRole("button", { name: "Stop sharing" }),
    );
    const confirm = await screen.findByRole("alertdialog", {
      name: "Stop sharing “plan.zip”?",
    });
    await user.click(
      within(confirm).getByRole("button", { name: "Stop sharing" }),
    );
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Could not update access"),
    );
    expect(onChanged).not.toHaveBeenCalled();
    await user.click(
      within(confirm).getByRole("button", { name: "Stop sharing" }),
    );
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(nasApi.stopSharing).toHaveBeenCalledWith("item-1");
    expect(onChanged).toHaveBeenCalledExactlyOnceWith(null);
    expect(toast.success).toHaveBeenCalledWith("Sharing stopped");
    expect(screen.queryByText("Bob Ray")).toBeNull();
  });
});

describe("NasShareDialog: links", () => {
  it("creates a public link within the administrator's limit and copies the newest one", async () => {
    const creating = deferred<NasItemAccess>();
    vi.spyOn(nasApi, "createLink").mockReturnValue(creating.promise);
    const { user, writeText, onChanged } = setup(null, {
      max_public_link_days: 7,
    });
    const row = linkRow(PUBLIC);
    expect(row).toHaveTextContent("No WikiHub account needed.");
    await user.click(within(row).getByRole("button", { name: "Copy link" }));
    expect(nasApi.createLink).toHaveBeenCalledExactlyOnceWith({
      connection_id: "conn-1",
      path: "docs/plan.zip",
      kind: "public",
      permission: "view",
      expires_in_days: 7,
    });
    expect(
      within(row).getByRole("button", { name: "Copy link" }),
    ).toBeDisabled();
    const access = nasAccess([
      nasLinkGrant("public", {
        id: "old",
        link_path: "/share/nas/old",
        created_at: "2026-01-01T00:00:00Z",
      }),
      nasLinkGrant("public", {
        id: "new",
        link_path: "/share/nas/new",
        created_at: "2026-02-01T00:00:00Z",
      }),
    ]);
    await act(async () => creating.resolve(access));
    expect(writeText).toHaveBeenCalledExactlyOnceWith(
      `${ORIGIN}/share/nas/new`,
    );
    expect(onChanged).toHaveBeenCalledWith(access);
    expect(toast.success).toHaveBeenCalledWith("Link created and copied");
  });

  it("creates a WikiHub link without expiry, and does not claim to have copied it when it could not", async () => {
    vi.spyOn(nasApi, "createLink").mockResolvedValue(
      nasAccess([nasLinkGrant("organization")]),
    );
    const { user, writeText } = setup(null);
    writeText.mockRejectedValue(new Error("denied"));
    await user.click(
      within(linkRow(ORG)).getByRole("button", { name: "Copy link" }),
    );
    await waitFor(() => expect(linkRow(ORG)).toHaveTextContent("No expiry"));
    expect(nasApi.createLink).toHaveBeenCalledWith(
      expect.objectContaining({ kind: "organization", expires_in_days: null }),
    );
    expect(toast.success).not.toHaveBeenCalledWith("Link created and copied");
  });

  it("copies nothing when the server returns no link after creating one", async () => {
    vi.spyOn(nasApi, "createLink").mockResolvedValue(nasAccess([]));
    const { user, writeText } = setup(null);
    await user.click(
      within(linkRow(ORG)).getByRole("button", { name: "Copy link" }),
    );
    await waitFor(() => expect(toast.success).toHaveBeenCalledOnce());
    expect(toast.success).not.toHaveBeenCalledWith("Link created and copied");
    expect(writeText).not.toHaveBeenCalled();
  });

  it("reports a link that could not be created", async () => {
    vi.spyOn(nasApi, "createLink").mockRejectedValue(new Error("down"));
    const { user, writeText } = setup(null);
    await user.click(
      within(linkRow(ORG)).getByRole("button", { name: "Copy link" }),
    );
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Could not share"),
    );
    expect(writeText).not.toHaveBeenCalled();
    expect(
      within(linkRow(ORG)).getByRole("button", { name: "Copy link" }),
    ).toBeEnabled();
  });

  it("does not offer links the administrator turned off", async () => {
    setup(null, {
      public_links_enabled: false,
      organization_links_enabled: false,
    });
    expect(
      await screen.findAllByText("Turned off by your administrator."),
    ).toHaveLength(2);
    expect(screen.queryByRole("button", { name: "Copy link" })).toBeNull();
  });

  it("shows and copies an existing link, and shows an expired one as such", async () => {
    const { user, writeText } = setup(
      nasAccess([
        nasLinkGrant("public", {
          has_password: true,
          view_count: 4,
          expires_at: "2026-03-05T12:00:00Z",
        }),
        nasLinkGrant("organization", { is_expired: true }),
      ]),
    );
    await screen.findByText("4 views");
    const row = linkRow(PUBLIC);
    expect(row).toHaveTextContent("Expires Mar 5, 2026");
    expect(row).toHaveTextContent("Password protected");
    expect(within(linkRow(ORG)).getByText("Expired")).toBeInTheDocument();
    await user.click(within(row).getByRole("button", { name: "Copy link" }));
    expect(writeText).toHaveBeenCalledWith(`${ORIGIN}/link/public`);
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("Link copied"),
    );
  });

  it("changes, protects and turns off the public link", async () => {
    const base = nasLinkGrant("public", { has_password: true });
    vi.spyOn(nasApi, "updateGrant").mockResolvedValue(nasAccess([base]));
    vi.spyOn(nasApi, "revokeGrant")
      .mockRejectedValueOnce(new Error("down"))
      .mockResolvedValueOnce(nasAccess([]));
    const { user, onChanged } = setup(nasAccess([base]), {
      max_public_link_days: 30,
    });
    await screen.findByText("Password protected");
    const row = () => linkRow(PUBLIC);

    await user.click(within(row()).getByRole("button", { name: "Permission" }));
    await user.click(
      await screen.findByRole("menuitemradio", { name: "Download" }),
    );
    expect(nasApi.updateGrant).toHaveBeenLastCalledWith("g-public", {
      permission: "download",
    });
    await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1));

    const items = within(await menu(user, row()))
      .getAllByRole("menuitem")
      .map((item) => item.textContent);
    expect(items).toEqual([
      "In 1 days",
      "In 7 days",
      "In 30 days",
      "Set password",
      "Remove password",
      "Remove access",
    ]);
    await user.click(screen.getByRole("menuitem", { name: "Remove password" }));
    expect(nasApi.updateGrant).toHaveBeenLastCalledWith("g-public", {
      clear_password: true,
    });
    await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(2));

    await menu(user, row());
    await user.click(screen.getByRole("menuitem", { name: "Remove access" }));
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Could not update access"),
    );
    await menu(user, row());
    await user.click(screen.getByRole("menuitem", { name: "Remove access" }));
    await waitFor(() =>
      expect(row()).toHaveTextContent("No WikiHub account needed."),
    );
    expect(nasApi.revokeGrant).toHaveBeenCalledWith("g-public");
    expect(toast.success).toHaveBeenCalledWith("Access removed");
  });

  // The first public link has its own row; a second one is listed under "Who has access".
  it.each([
    ["main", () => linkRow(PUBLIC), "g-public"],
    ["extra", () => screen.getAllByText(PUBLIC)[1]!.closest("li")!, "extra"],
  ])("sets a password on the %s public link", async (_name, row, id) => {
    const access = nasAccess([
      nasLinkGrant("public"),
      nasLinkGrant("public", { id: "extra", view_count: 2 }),
    ]);
    vi.spyOn(nasApi, "updateGrant")
      .mockRejectedValueOnce(new Error("down"))
      .mockResolvedValueOnce(access);
    const first = () =>
      screen.getAllByText(PUBLIC)[0]!.closest("div.p-3") as HTMLElement;
    const at = () => (id === "extra" ? row() : first());
    const { user } = setup(access);
    await screen.findByText("2 views");

    await menu(user, at());
    await user.click(screen.getByRole("menuitem", { name: "Set password" }));
    await user.click(
      await within(at()).findByRole("button", { name: "Cancel" }),
    );
    expect(screen.queryByLabelText("Password (optional)")).toBeNull();

    await menu(user, at());
    await user.click(screen.getByRole("menuitem", { name: "Set password" }));
    const input = await within(at()).findByLabelText("Password (optional)");
    await user.type(input, "{Enter}");
    fireEvent.submit(input.closest("form")!);
    expect(nasApi.updateGrant).not.toHaveBeenCalled();
    await user.type(input, "s3cret{Enter}");
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Could not update access"),
    );
    expect(input).toHaveValue("s3cret");
    await user.click(within(at()).getByRole("button", { name: "Save" }));
    await waitFor(() =>
      expect(screen.queryByLabelText("Password (optional)")).toBeNull(),
    );
    expect(nasApi.updateGrant).toHaveBeenLastCalledWith(id, {
      password: "s3cret",
    });
  });

  it("copies an extra link, and stays quiet when the browser refuses", async () => {
    const access = nasAccess([
      nasLinkGrant("organization"),
      nasLinkGrant("organization", {
        id: "x",
        link_path: "/nas/link/x",
        has_password: true,
      }),
    ]);
    const { user, writeText } = setup(access);
    await screen.findByText("Password protected");
    const extra = screen.getAllByText(ORG)[1]!.closest("li")!;
    writeText.mockRejectedValueOnce(new Error("denied"));
    await user.click(within(extra).getByRole("button", { name: "Copy link" }));
    expect(writeText).toHaveBeenLastCalledWith(`${ORIGIN}/nas/link/x`);
    expect(toast.success).not.toHaveBeenCalled();
    await user.click(within(extra).getByRole("button", { name: "Copy link" }));
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("Link copied"),
    );
  });
});
