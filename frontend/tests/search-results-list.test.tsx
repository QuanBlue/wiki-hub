import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import {
  SearchResultsList,
  type ResultsView,
} from "@/components/search/search-results-list";
import type { SearchResultPage } from "@/types/api";

function page(overrides: Partial<SearchResultPage> = {}): SearchResultPage {
  return {
    id: "p1",
    title: "VPN setup",
    slug: "vpn setup",
    space_key: "ENG",
    space_name: "Engineering",
    snippet: "",
    updated_at: null,
    ...overrides,
  };
}

const VIEW: ResultsView = {
  literal: true,
  users: [
    {
      id: "u1",
      username: "van.anh",
      full_name: "Van Anh",
      name_ranges: [[0, 3]],
      username_ranges: [[4, 7]],
    },
    // No display name: the username stands in for it, marked by its own ranges.
    {
      id: "u2",
      username: "vancouver",
      full_name: "",
      username_ranges: [[0, 3]],
    },
  ],
  spaces: [
    {
      id: "s1",
      key: "OPS/1",
      name: "Van fleet",
      description: "All the vans",
      name_ranges: [[0, 3]],
      description_ranges: [[8, 11]],
    },
    { id: "s2", key: "BARE", name: "Bare", description: "" },
  ],
  pages: [
    page({ title_match: true, title_ranges: [[0, 3]] }),
    page({
      id: "p2",
      title: "Fleet list",
      slug: "fleet",
      title_match: false,
      file_name: "vans.xlsx",
      snippet: "one van here",
      snippet_ranges: [[4, 7]],
      match_count: 3,
      updated_at: "2020-03-04T12:00:00Z",
    }),
  ],
};

const marks = (element: HTMLElement) =>
  [...element.querySelectorAll("mark")].map((mark) => mark.textContent);
const section = (title: string) =>
  screen.getByRole("heading", { name: title }).closest("section")!;

describe("SearchResultsList", () => {
  it("groups people, spaces, pages by title and pages by content, each linking to its place", () => {
    render(<SearchResultsList view={VIEW} query="v.n" />);

    expect(
      screen.getAllByRole("heading").map((heading) => heading.textContent),
    ).toEqual([
      "People (2)",
      "Spaces (2)",
      "Pages (1)",
      "Found in page content (1)",
    ]);
    expect(
      screen.getAllByRole("link").map((link) => link.getAttribute("href")),
    ).toEqual([
      "/users/van.anh",
      "/users/vancouver",
      "/spaces/OPS%2F1",
      "/spaces/BARE",
      "/spaces/ENG/pages/vpn%20setup",
      "/spaces/ENG/pages/fleet",
    ]);
  });

  it("marks only where the server found an exact or regex match", () => {
    render(<SearchResultsList view={VIEW} query="v.n" />);

    const [named, unnamed] = within(section("People (2)")).getAllByRole("link");
    expect(marks(named)).toEqual(["Van", "anh"]);
    expect(marks(unnamed)).toEqual(["van", "van"]);
    const [described, bare] = within(section("Spaces (2)")).getAllByRole(
      "link",
    );
    expect(marks(described)).toEqual(["Van", "van"]);
    expect(marks(bare)).toEqual([]);
    expect(marks(section("Pages (1)"))).toEqual(["VPN"]);
    expect(marks(section("Found in page content (1)"))).toEqual(["van"]);
  });

  it("says which file matched, how often and when the page last changed", () => {
    render(<SearchResultsList view={VIEW} query="v.n" />);

    const content = section("Found in page content (1)");
    expect(content).toHaveTextContent("In the attached file vans.xlsx");
    expect(content).toHaveTextContent("3 matches");
    expect(content).toHaveTextContent("Mar 4");
    const byTitle = section("Pages (1)");
    expect(byTitle).not.toHaveTextContent("attached file");
    expect(byTitle).not.toHaveTextContent("matches");
  });

  it("marks the server's words in a smart search, and counts no matches", () => {
    render(
      <SearchResultsList
        view={{
          users: [],
          spaces: [],
          pages: [page({ snippet: "Connect the client", match_count: 4 })],
          terms: ["vpn", "client"],
          literal: false,
        }}
        query="vpn"
      />,
    );

    // A page that does not say how it matched is listed as a title match.
    const pages = section("Pages (1)");
    expect(marks(pages)).toEqual(["VPN", "client"]);
    expect(pages).not.toHaveTextContent("matches");
    expect(
      screen.queryByRole("heading", { name: /People|Spaces|content/ }),
    ).toBeNull();
  });

  it("tells the caller when any kind of result is opened", () => {
    const onOpen = vi.fn();
    render(<SearchResultsList view={VIEW} query="v.n" onOpen={onOpen} />);

    const links = screen.getAllByRole("link");
    for (const link of links) fireEvent.click(link);
    expect(onOpen).toHaveBeenCalledTimes(links.length);
  });
});
