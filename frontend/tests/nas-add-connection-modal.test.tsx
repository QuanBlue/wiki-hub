import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { NasChatPickerDialog } from "@/components/nas/nas-chat-picker-dialog";
import { NasShareDialog } from "@/components/nas/nas-share-dialog";
import { NasWorkspace } from "@/components/nas/nas-workspace";
import { cachedNasStatus, nasApi, type NasConnection, type NasStatus } from "@/lib/nas";

const push = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
}));

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

vi.mock("@/lib/nas", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/nas")>();
  return {
    ...actual,
    cachedNasStatus: vi.fn(),
    nasApi: {
      ...actual.nasApi,
      status: vi.fn(),
      connections: vi.fn(),
      createConnection: vi.fn(),
      browse: vi.fn(),
      sharedWithMe: vi.fn(),
      sharedByMe: vi.fn(),
      lookup: vi.fn(),
      createLink: vi.fn(),
    },
  };
});

const STATUS: NasStatus = {
  enabled: true,
  can_use: true,
  public_links_enabled: false,
  organization_links_enabled: false,
  max_public_link_days: null,
  has_allowed_hosts: true,
};

const CREATED_CONNECTION: NasConnection = {
  id: "conn-1",
  name: "Office NAS",
  host: "192.168.1.20",
  port: 445,
  share_name: "Public",
  base_path: "",
  domain: "",
  username: "alice",
  require_encryption: false,
  is_active: true,
  last_checked_at: null,
  last_error: null,
  shared_item_count: 0,
  created_at: "2026-12-18T00:00:00Z",
  updated_at: "2026-12-18T00:00:00Z",
};

describe("Add NAS connection modal", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(cachedNasStatus).mockResolvedValue(STATUS);
    vi.mocked(nasApi.status).mockResolvedValue(STATUS);
    vi.mocked(nasApi.connections).mockResolvedValue([]);
    vi.mocked(nasApi.createConnection).mockResolvedValue(CREATED_CONNECTION);
    vi.mocked(nasApi.browse).mockResolvedValue({
      path: "",
      entries: [],
      truncated: false,
    });
  });

  it("opens the add NAS connection modal in NasWorkspace instead of linking to account settings", async () => {
    const user = userEvent.setup();
    render(<NasWorkspace initialTab="mine" />);

    const addButton = await screen.findByRole("button", { name: /add nas connection/i });
    expect(screen.queryByRole("link", { name: /add nas connection/i })).not.toBeInTheDocument();

    await user.click(addButton);

    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    await user.type(screen.getByLabelText(/^name$/i), "Office NAS");
    await user.type(screen.getByLabelText(/nas address/i), "192.168.1.20");
    await user.type(screen.getByLabelText(/shared folder/i), "Public");
    await user.type(screen.getByLabelText(/nas username/i), "alice");
    await user.type(screen.getByLabelText(/nas password/i), "secret");

    await user.click(screen.getByRole("button", { name: /check and save/i }));

    await waitFor(() => {
      expect(nasApi.createConnection).toHaveBeenCalledWith(
        expect.objectContaining({
          name: "Office NAS",
          host: "192.168.1.20",
          share_name: "Public",
          username: "alice",
          password: "secret",
        }),
      );
    });

    await waitFor(() => {
      expect(nasApi.browse).toHaveBeenCalledWith("conn-1", "");
    });
  });

  it("opens the add NAS connection modal in NasChatPickerDialog instead of linking to account settings", async () => {
    const user = userEvent.setup();
    render(
      <NasChatPickerDialog
        conversationId="conv-1"
        open
        onOpenChange={() => {}}
      />,
    );

    const addButton = await screen.findByRole("button", { name: /add nas connection/i });
    expect(screen.queryByRole("link", { name: /add nas connection/i })).not.toBeInTheDocument();

    await user.click(addButton);

    expect(await screen.findByLabelText(/^name$/i)).toBeInTheDocument();
  });

  it("keeps Add NAS and Manage connections inline and shows the connection name before opening the dropdown", async () => {
    vi.mocked(nasApi.connections).mockResolvedValue([CREATED_CONNECTION]);
    const user = userEvent.setup();
    render(<NasWorkspace initialTab="mine" />);

    const addButton = await screen.findByRole("button", { name: /add nas connection/i });
    const manageButton = screen.getByRole("button", { name: /manage connections/i });
    expect(screen.queryByRole("link", { name: /manage connections/i })).not.toBeInTheDocument();

    const connectionTrigger = screen.getByRole("button", { name: /^connection$/i });
    expect(connectionTrigger).toHaveTextContent("Office NAS");
    expect(connectionTrigger).not.toHaveTextContent("conn-1");

    await user.click(addButton);
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    await user.keyboard("{Escape}");

    await user.click(manageButton);
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
  });

  it("creates and copies a share link in one click in NasShareDialog", async () => {
    const linkStatus: NasStatus = {
      ...STATUS,
      organization_links_enabled: true,
      public_links_enabled: true,
    };
    vi.mocked(nasApi.lookup).mockResolvedValue(null);
    vi.mocked(nasApi.createLink).mockResolvedValue({
      id: "item-1",
      connection_id: "conn-1",
      name: "demo.mkv",
      path: "demo.mkv",
      is_dir: false,
      size_bytes: 1024,
      modified_at: null,
      content_type: "video/x-matroska",
      owner: { id: "u-1", username: "alice", full_name: "Alice", avatar_url: null },
      connection_name: "Office NAS",
      created_at: "2026-12-21T00:00:00Z",
      grants: [
        {
          id: "grant-1",
          kind: "organization",
          permission: "view",
          principal: null,
          link_path: "/nas/link/tok-123",
          has_password: false,
          expires_at: null,
          is_expired: false,
          view_count: 0,
          created_at: "2026-12-21T00:00:00Z",
        },
      ],
    });
    const user = userEvent.setup();
    render(
      <NasShareDialog
        open
        onOpenChange={() => {}}
        status={linkStatus}
        target={{
          connectionId: "conn-1",
          path: "demo.mkv",
          name: "demo.mkv",
          isDir: false,
          contentType: "video/x-matroska",
        }}
      />,
    );

    const copyButtons = await screen.findAllByRole("button", { name: /copy link/i });
    await user.click(copyButtons[0]!);

    await waitFor(() => {
      expect(nasApi.createLink).toHaveBeenCalledWith(
        expect.objectContaining({
          connection_id: "conn-1",
          path: "demo.mkv",
          kind: "organization",
          permission: "view",
        }),
      );
    });
  });
});
