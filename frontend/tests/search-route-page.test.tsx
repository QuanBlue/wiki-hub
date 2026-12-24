import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import SearchRoute, { metadata } from "@/app/search/page";
import type { Me } from "@/types/api";

const m = vi.hoisted(() => ({
  getCurrentUser: vi.fn(),
  listSpaces: vi.fn(),
  redirect: vi.fn((to: string) => {
    throw new Error(`redirect:${to}`);
  }),
}));

vi.mock("next/navigation", () => ({ redirect: m.redirect }));
vi.mock("@/lib/auth", () => ({ getCurrentUser: m.getCurrentUser }));
vi.mock("@/lib/spaces", () => ({ listSpaces: m.listSpaces }));
vi.mock("@/components/layout/app-shell", () => ({
  AppShell: ({ children, user }: { children: React.ReactNode; user: Me }) => (
    <div data-testid="shell" data-user={user.username}>
      {children}
    </div>
  ),
}));
vi.mock("@/components/search/search-page", () => ({
  SearchPage: ({ spaces }: { spaces: unknown }) => (
    <output data-testid="spaces">{JSON.stringify(spaces)}</output>
  ),
}));

const passedSpaces = () =>
  JSON.parse(screen.getByTestId("spaces").textContent!) as unknown;

beforeEach(() => {
  vi.clearAllMocks();
  m.getCurrentUser.mockResolvedValue({ username: "ann" });
});

describe("the /search route", () => {
  it("sends a signed-out visitor to the login page, without asking for spaces", async () => {
    m.getCurrentUser.mockResolvedValue(null);

    await expect(SearchRoute()).rejects.toThrow("redirect:/login");
    expect(m.listSpaces).not.toHaveBeenCalled();
  });

  it("offers the active spaces as filters, by name, with nothing but their key and name", async () => {
    m.listSpaces.mockResolvedValue([
      { key: "OPS", name: "Operations", description: "secret notes" },
      { key: "ENG", name: "Engineering", description: "" },
    ]);

    render(await SearchRoute());

    expect(metadata.title).toBe("Search");
    expect(m.listSpaces).toHaveBeenCalledWith(false, 200);
    expect(screen.getByTestId("shell")).toHaveAttribute("data-user", "ann");
    expect(passedSpaces()).toEqual([
      { key: "ENG", name: "Engineering" },
      { key: "OPS", name: "Operations" },
    ]);
  });

  it("still opens the search when the spaces cannot be loaded", async () => {
    const failure = new Error("backend down");
    m.listSpaces.mockRejectedValue(failure);
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});

    render(await SearchRoute());

    expect(passedSpaces()).toEqual([]);
    expect(logged).toHaveBeenCalledWith(expect.any(String), failure);
  });
});
