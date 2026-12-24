import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { PagePresence } from "@/components/pages/page-presence";
import { api } from "@/lib/api-client";
import type { PresenceUser } from "@/types/api";

vi.mock("@/lib/api-client", () => ({
  api: {
    get: vi.fn(),
  },
}));

describe("PagePresence", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders nothing when users list is empty", () => {
    const { container } = render(<PagePresence users={[]} />);
    expect(container.firstChild).toBeNull();
  });

  it("renders separated Editing and Viewing pills with per-group counts", () => {
    const users: PresenceUser[] = [
      {
        user_id: "u-1",
        username: "alice",
        full_name: "Alice Smith",
        avatar_url: null,
        state: "viewing",
        last_seen: new Date().toISOString(),
      },
      {
        user_id: "u-2",
        username: "bob",
        full_name: "Bob Jones",
        avatar_url: null,
        state: "editing",
        last_seen: new Date().toISOString(),
      },
    ];

    const { container } = render(<PagePresence users={users} />);

    // Renders initials
    expect(screen.getByText("AS")).toBeInTheDocument();
    expect(screen.getByText("BJ")).toBeInTheDocument();

    const editingGroup = container.querySelector('[data-presence-group="editing"]');
    const viewingGroup = container.querySelector('[data-presence-group="viewing"]');
    expect(editingGroup).not.toBeNull();
    expect(viewingGroup).not.toBeNull();
    expect(editingGroup).toHaveTextContent("Editing(1)");
    expect(viewingGroup).toHaveTextContent("Viewing(1)");

    // Bob has editing pencil indicator with unclipped container (aria-label, no native title tooltip)
    expect(screen.getByLabelText("Editing")).toBeInTheDocument();
    expect(editingGroup?.querySelector("button")?.className).toContain("overflow-visible");
  });

  it("can show avatars without the summary label", () => {
    const { container } = render(
      <PagePresence
        showLabel={false}
        users={[
          { user_id: "u-1", username: "alice", full_name: "Alice", state: "viewing", last_seen: "" },
          { user_id: "u-2", username: "bob", full_name: "Bob", state: "editing", last_seen: "" },
        ]}
      />,
    );
    expect(container.querySelector("[title]")).toBeNull();
    expect(screen.getByLabelText("Editing")).toBeInTheDocument();
    expect(screen.queryByText("Viewing")).not.toBeInTheDocument();
    expect(screen.queryByText("Editing")).not.toBeInTheDocument();
  });

  it("opens profile hover card when avatar is clicked or hovered", async () => {
    const user = userEvent.setup();
    const users: PresenceUser[] = [
      {
        user_id: "u-1",
        username: "alex_dev",
        full_name: "alex_dev",
        avatar_url: null,
        state: "viewing",
        last_seen: new Date().toISOString(),
      },
    ];

    vi.mocked(api.get).mockResolvedValue({
      username: "alex_dev",
      full_name: "alex_dev",
      avatar_url: null,
      bio: "Software Engineer",
      pronouns: "",
      profile_url: "",
      social_links: [],
      company: "Company Inc",
    });

    render(<PagePresence users={users} />);

    // Click the avatar trigger
    const avatarBtn = screen.getByRole("button", { name: /alex_dev/i });
    await user.click(avatarBtn);

    // Profile card displays full name, username, bio and View profile button
    await waitFor(() => {
      expect(screen.getByText("@alex_dev")).toBeInTheDocument();
      expect(screen.getByText("View profile")).toBeInTheDocument();
      expect(screen.getAllByText("Viewing").length).toBeGreaterThanOrEqual(1);
    });
  });

  it("shows separate overflow popovers when editing or viewing exceeds maxVisible", async () => {
    const user = userEvent.setup();
    const users: PresenceUser[] = [
      { user_id: "1", username: "e1", full_name: "Editor One", state: "editing", last_seen: "" },
      { user_id: "2", username: "e2", full_name: "Editor Two", state: "editing", last_seen: "" },
      { user_id: "3", username: "e3", full_name: "Editor Three", state: "editing", last_seen: "" },
      { user_id: "4", username: "v1", full_name: "Viewer Four", state: "viewing", last_seen: "" },
      { user_id: "5", username: "v2", full_name: "Viewer Five", state: "viewing", last_seen: "" },
      { user_id: "6", username: "v3", full_name: "Viewer Six", state: "viewing", last_seen: "" },
    ];

    render(<PagePresence users={users} maxVisible={2} />);

    await user.click(screen.getByRole("button", { name: "Editing (3)" }));
    expect(screen.getByText("Editor Three")).toBeInTheDocument();
    expect(screen.queryByText("Viewer Six")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Viewing (3)" }));
    expect(screen.getByText("Viewer Six")).toBeInTheDocument();
  });

  it("falls back to the username when someone has no full name", async () => {
    const users: PresenceUser[] = ["dora", "evan", "fred"].map((username) => ({
      user_id: username,
      username,
      full_name: "",
      avatar_url: null,
      state: "viewing",
      last_seen: "",
    }));
    render(<PagePresence users={users} maxVisible={2} />);
    expect(screen.getByRole("button", { name: /dora/ })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Viewing (3)" }));
    expect(screen.getByText("fred")).toBeInTheDocument();
  });
});
