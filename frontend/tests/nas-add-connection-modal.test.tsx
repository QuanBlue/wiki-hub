import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { NasChatPickerDialog } from "@/components/nas/nas-chat-picker-dialog";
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
});
