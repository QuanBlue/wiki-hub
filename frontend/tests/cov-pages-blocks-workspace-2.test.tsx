import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  getPageStatusMeta,
  hasAnyPageProperties,
  PagePropertiesInfoButton,
  PageStatusPill,
} from "@/components/pages/page-properties-bar";
import { api } from "@/lib/api-client";
import { LocaleProvider } from "@/lib/i18n/context";
import type { PageStatus, SpaceMember, WikiPage } from "@/types/api";

const { toastSuccess, toastError } = vi.hoisted(() => ({
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("sonner", () => ({
  toast: { success: toastSuccess, error: toastError },
}));

vi.mock("@/lib/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api-client")>()),
  api: { patch: vi.fn() },
}));

vi.mock("@/components/users/user-profile-trigger", () => ({
  UserProfileTrigger: ({
    username,
    children,
  }: {
    username: string;
    children?: React.ReactNode;
  }) => <span data-testid={`user-${username}`}>{children ?? username}</span>,
}));

const mockedPatch = vi.mocked(api.patch);

function makeMember(overrides: Partial<SpaceMember> = {}): SpaceMember {
  return {
    user_id: "u1",
    username: "alice",
    full_name: "Alice Nguyen",
    role: "editor",
    ...overrides,
  };
}

function makePage(overrides: Partial<WikiPage> = {}): WikiPage {
  return {
    id: "p1",
    space_id: "s1",
    parent_id: null,
    title: "Architecture",
    slug: "architecture",
    content: "<p>Body</p>",
    content_format: "html",
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-02T00:00:00Z",
    created_by_username: "alice",
    updated_by_username: "alice",
    can_edit: true,
    can_move: true,
    can_delete: true,
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("page-properties-bar helpers", () => {
  it("resolves status metadata and checks property presence", () => {
    expect(getPageStatusMeta(null)).toBeNull();
    expect(getPageStatusMeta(undefined)).toBeNull();
    expect(getPageStatusMeta("unknown" as PageStatus)).toBeNull();
    expect(getPageStatusMeta("verified")?.labelEn).toBe("Verified");

    expect(hasAnyPageProperties(null)).toBe(false);
    expect(hasAnyPageProperties({})).toBe(false);
    expect(hasAnyPageProperties({ status: "draft" })).toBe(true);
    expect(hasAnyPageProperties({ owner_id: "u1" })).toBe(true);
    expect(
      hasAnyPageProperties({
        owner: { id: "u1", username: "a", full_name: "", avatar_url: null },
      }),
    ).toBe(true);
    expect(hasAnyPageProperties({ custom: [{ key: "Env", value: "Prod" }] })).toBe(
      true,
    );

    const { container: emptyPill } = render(
      <PageStatusPill status={"bogus" as PageStatus} locale="en" />,
    );
    expect(emptyPill.firstChild).toBeNull();

    const { rerender } = render(<PageStatusPill status="draft" locale="en" />);
    expect(screen.getByText("Draft")).toBeInTheDocument();
    rerender(<PageStatusPill status="draft" locale="vi" />);
    expect(screen.getByText("Nháp")).toBeInTheDocument();
  });
});

describe("PagePropertiesInfoButton", () => {
  it("renders nothing when no properties are set and user cannot edit", () => {
    const { container } = render(
      <LocaleProvider initialLocale="en">
        <PagePropertiesInfoButton
          spaceKey="ENG"
          page={makePage({ properties: {} })}
          members={[]}
          canEdit={false}
        />
      </LocaleProvider>,
    );
    expect(container.firstChild).toBeNull();
  });

  it("handles controlled open state with empty properties, hover ignore, edit open, and cancel close", () => {
    const onOpenChange = vi.fn();
    const page = makePage({ properties: undefined });
    const enControlled = render(
      <LocaleProvider initialLocale="en">
        <PagePropertiesInfoButton
          spaceKey="ENG"
          page={page}
          members={[]}
          canEdit={true}
          open={true}
          onOpenChange={onOpenChange}
        />
      </LocaleProvider>,
    );
    expect(screen.getByText("No properties set.")).toBeInTheDocument();
    enControlled.unmount();

    const viControlled = render(
      <LocaleProvider initialLocale="vi">
        <PagePropertiesInfoButton
          spaceKey="ENG"
          page={page}
          members={[]}
          canEdit={true}
          open={true}
          onOpenChange={onOpenChange}
        />
      </LocaleProvider>,
    );
    expect(screen.getByText("Chưa có thuộc tính nào.")).toBeInTheDocument();
    viControlled.unmount();

    // Uncontrolled empty editable: hover does not open, click opens into edit mode, Cancel closes
    render(
      <LocaleProvider initialLocale="en">
        <PagePropertiesInfoButton
          spaceKey="ENG"
          page={page}
          members={[]}
          canEdit={true}
        />
      </LocaleProvider>,
    );
    const trigger = screen.getByRole("button", { name: "Page info & properties" });
    fireEvent.mouseEnter(trigger);
    expect(screen.queryByText("Page properties")).toBeNull();

    fireEvent.click(trigger);
    expect(screen.getByText("Page properties")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByText("Page properties")).toBeNull();
  });

  it("handles hover open/close timers, hover-into-content cancellation, and unmount cleanup", () => {
    vi.useFakeTimers();
    const page = makePage({ properties: { status: "verified" } });

    const { unmount } = render(
      <LocaleProvider initialLocale="en">
        <PagePropertiesInfoButton
          spaceKey="ENG"
          page={page}
          members={[]}
          canEdit={false}
        />
      </LocaleProvider>,
    );

    const trigger = screen.getByRole("button", { name: "Page info & properties" });
    fireEvent.mouseEnter(trigger);
    expect(screen.getByText("No owner or extra metadata yet.")).toBeInTheDocument();

    // Hovering again while already open runs clearCloseTimer branch
    fireEvent.mouseEnter(trigger);

    // Leave trigger, then enter content before 180ms cancels close
    fireEvent.mouseLeave(trigger);
    const content = screen.getByText("Page info").closest("[data-side]")!;
    fireEvent.mouseEnter(content);
    act(() => {
      vi.advanceTimersByTime(250);
    });
    expect(screen.getByText("Page info")).toBeInTheDocument();

    // Leave content -> closes after 180ms
    fireEvent.mouseLeave(content);
    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(screen.queryByText("Page info")).toBeNull();

    // Hover open -> hover leave -> unmount clears pending timer
    fireEvent.mouseEnter(trigger);
    fireEvent.mouseLeave(trigger);
    unmount();
  });

  it("resolves owner from propsState.owner, members lookup (with/without full_name), unknown owner_id, and custom fields", () => {
    const members = [
      makeMember({ user_id: "u1", username: "alice", full_name: "Alice Nguyen" }),
      makeMember({ user_id: "u2", username: "bob", full_name: "" }),
    ];

    // 1. owner_id found in members with full_name + custom fields with empty value fallback
    const { rerender } = render(
      <LocaleProvider initialLocale="en">
        <PagePropertiesInfoButton
          spaceKey="ENG"
          page={makePage({
            properties: {
              owner_id: "u1",
              custom: [
                { key: "Service", value: "Auth" },
                { key: "Notes", value: "" },
              ],
            },
          })}
          members={members}
          canEdit={false}
        />
      </LocaleProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Page info & properties" }));
    expect(screen.getByText("Alice Nguyen")).toBeInTheDocument();
    expect(screen.getByText("Auth")).toBeInTheDocument();
    expect(screen.getByText("—")).toBeInTheDocument();

    // 2. owner_id found in members with null full_name (falls back to username)
    rerender(
      <LocaleProvider initialLocale="en">
        <PagePropertiesInfoButton
          spaceKey="ENG"
          page={makePage({
            id: "p2",
            properties: { owner_id: "u2" },
          })}
          members={members}
          canEdit={false}
        />
      </LocaleProvider>,
    );
    expect(screen.getByText("bob")).toBeInTheDocument();

    // 3. owner_id missing from members -> null ownerInfo + status only (Vietnamese)
    rerender(
      <LocaleProvider key="vi" initialLocale="vi">
        <PagePropertiesInfoButton
          spaceKey="ENG"
          page={makePage({
            id: "p3",
            properties: { status: "in_progress", owner_id: "missing-user" },
          })}
          members={members}
          canEdit={false}
        />
      </LocaleProvider>,
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Thông tin & Thuộc tính trang" }),
    );
    expect(
      screen.getByText("Chưa gán người phụ trách hoặc thông tin bổ sung."),
    ).toBeInTheDocument();

    // 4. direct owner object on properties
    rerender(
      <LocaleProvider key="en2" initialLocale="en">
        <PagePropertiesInfoButton
          spaceKey="ENG"
          page={makePage({
            id: "p4",
            properties: {
              owner: {
                id: "u9",
                username: "zoe",
                full_name: "Zoe Tran",
                avatar_url: null,
              },
            },
          })}
          members={members}
          canEdit={false}
        />
      </LocaleProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Page info & properties" }));
    expect(screen.getByText("Zoe Tran")).toBeInTheDocument();

    // 5. custom properties without ownerInfo (hits null branch for owner row)
    rerender(
      <LocaleProvider key="en3" initialLocale="en">
        <PagePropertiesInfoButton
          spaceKey="ENG"
          page={makePage({
            id: "p5",
            properties: {
              custom: [{ key: "Env", value: "Prod" }],
            },
          })}
          members={members}
          canEdit={false}
        />
      </LocaleProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Page info & properties" }));
    expect(screen.getByText("Prod")).toBeInTheDocument();
  });

  it("edits status, owner, custom fields via Enter and +, saves successfully (with and without returned properties), and handles errors in EN & VI", async () => {
    const members = [
      makeMember({ user_id: "u1", username: "alice", full_name: "Alice" }),
      makeMember({ user_id: "u2", username: "bob", full_name: "" }),
    ];
    const onUpdated = vi.fn();
    const initialPage = makePage({
      properties: {
        status: "draft",
        owner_id: "u1",
        custom: [
          { key: "Tier", value: "P1" },
          { key: "Region", value: "APAC" },
        ],
      },
    });

    const enView = render(
      <LocaleProvider initialLocale="en">
        <PagePropertiesInfoButton
          spaceKey="ENG"
          page={initialPage}
          members={members}
          canEdit={true}
          onUpdated={onUpdated}
        />
      </LocaleProvider>,
    );

    const trigger = screen.getByRole("button", { name: "Page info & properties" });
    // Hover enter opens read view, click Edit pins and switches to edit mode
    fireEvent.mouseEnter(trigger);
    fireEvent.click(screen.getByRole("button", { name: "Edit" }));
    // Hover leave during editing does nothing
    fireEvent.mouseLeave(trigger);
    expect(screen.getByText("Page properties")).toBeInTheDocument();

    // Cancel when hasProps is true returns to read view without closing
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByText("Page info")).toBeInTheDocument();

    // Enter edit mode again and close via X button
    fireEvent.click(screen.getByRole("button", { name: "Edit" }));
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByText("Page properties")).toBeNull();

    // Re-open via click, click Edit, mutate all fields
    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole("button", { name: "Edit" }));

    fireEvent.click(screen.getByRole("button", { name: "None" }));
    fireEvent.click(screen.getByRole("button", { name: "Verified" }));

    fireEvent.change(screen.getByRole("combobox"), { target: { value: "u2" } });

    // Edit existing custom field 0 (re-query Value input after changing Key because key prop includes item.key)
    fireEvent.change(screen.getAllByPlaceholderText("Field")[0]!, {
      target: { value: "ServiceTier" },
    });
    fireEvent.change(screen.getAllByPlaceholderText("Value")[0]!, {
      target: { value: "P0" },
    });

    // Remove second existing row
    fireEvent.click(screen.getAllByRole("button", { name: "Remove field" })[1]!);

    // Pressing Enter in empty newKey/newValue does nothing
    const newKeyInput = screen.getByPlaceholderText("e.g. System");
    const newValueInput = screen.getByPlaceholderText("e.g. Core ERP");
    fireEvent.keyDown(newKeyInput, { key: "Enter" });
    fireEvent.keyDown(newValueInput, { key: "Enter" });

    // Add via Enter on newKey
    fireEvent.change(newKeyInput, { target: { value: "System" } });
    fireEvent.keyDown(newKeyInput, { key: "Enter" });

    // Add via Enter on newValue
    fireEvent.change(newKeyInput, { target: { value: "OwnerTeam" } });
    fireEvent.change(newValueInput, { target: { value: "Platform" } });
    fireEvent.keyDown(newValueInput, { key: "Enter" });

    // Add via + button
    fireEvent.change(newKeyInput, { target: { value: "SLA" } });
    fireEvent.change(newValueInput, { target: { value: "99.9%" } });
    fireEvent.click(screen.getByTitle("Add field"));

    // Leave one pending unsaved key/value in inputs when clicking Save
    fireEvent.change(newKeyInput, { target: { value: "Pending" } });
    fireEvent.change(newValueInput, { target: { value: "Yes" } });

    // First save fails -> error toast (pending inputs were included in request)
    let resolvePending!: (value: WikiPage) => void;
    mockedPatch.mockRejectedValueOnce(new Error("Patch failed"));
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() =>
      expect(toastError).toHaveBeenCalledWith("Failed to update page properties"),
    );
    expect(mockedPatch).toHaveBeenLastCalledWith(
      "/api/v1/spaces/ENG/pages/architecture/properties",
      expect.objectContaining({
        custom: expect.arrayContaining([{ key: "Pending", value: "Yes" }]),
      }),
    );

    // Second save shows "Saving..." while pending, then succeeds
    const savedPage = makePage({
      properties: {
        status: "verified",
        owner_id: "u2",
        custom: [{ key: "ServiceTier", value: "P0" }],
      },
    });
    mockedPatch.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolvePending = resolve;
        }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(screen.getByRole("button", { name: "Saving..." })).toBeDisabled();
    await act(async () => {
      resolvePending(savedPage);
    });
    await waitFor(() =>
      expect(toastSuccess).toHaveBeenCalledWith("Page properties updated"),
    );
    expect(onUpdated).toHaveBeenCalledWith(savedPage);
    enView.unmount();

    // Vietnamese locale mount: test Saving..., error toast, empty status/owner save, undefined returned properties, and X close
    render(
      <LocaleProvider initialLocale="vi">
        <PagePropertiesInfoButton
          spaceKey="ENG"
          page={savedPage}
          members={members}
          canEdit={true}
          onUpdated={onUpdated}
        />
      </LocaleProvider>,
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Thông tin & Thuộc tính trang" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Sửa" }));
    fireEvent.click(screen.getByRole("button", { name: "Không chọn" }));
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "" } });

    mockedPatch.mockRejectedValueOnce("non-error");
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }));
    await waitFor(() =>
      expect(toastError).toHaveBeenCalledWith(
        "Không thể cập nhật thuộc tính trang",
      ),
    );

    mockedPatch.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolvePending = resolve;
        }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }));
    expect(screen.getByRole("button", { name: "Đang lưu..." })).toBeDisabled();
    await act(async () => {
      resolvePending(makePage({ properties: undefined }));
    });
    await waitFor(() =>
      expect(toastSuccess).toHaveBeenCalledWith("Đã cập nhật thuộc tính trang"),
    );
    expect(mockedPatch).toHaveBeenLastCalledWith(
      "/api/v1/spaces/ENG/pages/architecture/properties",
      {
        status: null,
        owner_id: null,
        custom: [{ key: "ServiceTier", value: "P0" }],
      },
    );
    // Close via X in Vietnamese (re-open edit mode via trigger since properties are now empty)
    fireEvent.click(
      screen.getByRole("button", { name: "Thông tin & Thuộc tính trang" }),
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Thông tin & Thuộc tính trang" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Đóng" }));
  });
});
