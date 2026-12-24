import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import NasOrganizationLinkPage from "@/app/nas/link/[token]/page";
import NasPage from "@/app/nas/page";
import NasSharedItemPage from "@/app/nas/shared/[itemId]/page";
import { getCurrentUser } from "@/lib/auth";

vi.mock("@/lib/auth", () => ({ getCurrentUser: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: vi.fn((to: string) => {
    throw new Error(`redirect:${to}`);
  }),
}));
vi.mock("@/components/layout/app-shell", () => ({
  AppShell: ({
    user,
    children,
  }: {
    user: { username: string };
    children: ReactNode;
  }) => (
    <div data-testid="shell" data-user={user.username}>
      {children}
    </div>
  ),
}));
vi.mock("@/components/nas/nas-workspace", () => ({
  NasWorkspace: (props: object) => <output>{JSON.stringify(props)}</output>,
}));
vi.mock("@/components/nas/nas-item-viewer", () => ({
  NasItemViewer: (props: object) => <output>{JSON.stringify(props)}</output>,
}));

const shown = () => JSON.parse(screen.getByRole("status").textContent!);

const pages = {
  workspace: () =>
    NasPage({
      searchParams: Promise.resolve({ tab: "mine", connection: "c-1" }),
    }),
  item: () =>
    NasSharedItemPage({ params: Promise.resolve({ itemId: "item-1" }) }),
  link: () =>
    NasOrganizationLinkPage({ params: Promise.resolve({ token: "tok-1" }) }),
};

describe("NAS pages", () => {
  beforeEach(() => {
    vi.mocked(getCurrentUser).mockResolvedValue({ username: "alice" } as never);
  });

  it.each(Object.entries(pages))(
    "sends a signed-out visitor of the %s page to login",
    async (_name, page) => {
      vi.mocked(getCurrentUser).mockResolvedValue(null);
      await expect(page()).rejects.toThrow("redirect:/login");
    },
  );

  it("opens the workspace on the tab and connection from the address", async () => {
    render(await pages.workspace());
    expect(
      screen.getByRole("heading", { level: 1, name: "NAS files" }),
    ).toBeInTheDocument();
    expect(screen.getByTestId("shell")).toHaveAttribute("data-user", "alice");
    expect(shown()).toEqual({ initialTab: "mine", initialConnection: "c-1" });
  });

  it("opens the workspace without any address options", async () => {
    render(await NasPage({ searchParams: Promise.resolve({}) }));
    expect(shown()).toEqual({});
  });

  it("opens a shared item by id, and a WikiHub link by its token", async () => {
    const item = render(await pages.item());
    expect(shown()).toEqual({ itemId: "item-1" });
    item.unmount();
    render(await pages.link());
    expect(shown()).toEqual({ linkToken: "tok-1" });
  });
});
