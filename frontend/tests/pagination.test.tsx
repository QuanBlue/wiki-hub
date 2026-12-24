import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { Pagination, pageWindow } from "@/components/ui/pagination";

describe("pageWindow", () => {
  it("keeps first, last and the neighbours of the current page", () => {
    expect(pageWindow(5, 10)).toEqual([1, "gap", 4, 5, 6, "gap", 10]);
    expect(pageWindow(1, 3)).toEqual([1, 2, 3]);
  });
});

describe("Pagination", () => {
  it("renders nothing for a single page", () => {
    const { container } = render(
      <Pagination
        page={1}
        pageCount={1}
        previousLabel="Previous"
        nextLabel="Next"
      />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("goes to the page that is clicked and disables Previous on page 1", async () => {
    const onPageChange = vi.fn();
    render(
      <Pagination
        page={1}
        pageCount={4}
        onPageChange={onPageChange}
        previousLabel="Previous"
        nextLabel="Next"
      />,
    );
    expect(screen.getByRole("button", { name: "Previous" })).toBeDisabled();
    await userEvent.setup().click(screen.getByRole("button", { name: "2" }));
    expect(onPageChange).toHaveBeenCalledWith(2);
  });

  it("renders links when hrefFor is provided and disabled span for disabled targets", () => {
    render(
      <Pagination
        page={1}
        pageCount={4}
        hrefFor={(p) => `/items?page=${p}`}
        previousLabel="Previous"
        nextLabel="Next"
      />,
    );
    const prevSpan = screen.getByText("Previous").closest("span[aria-disabled='true']");
    expect(prevSpan).toBeInTheDocument();
    expect(prevSpan).toHaveAttribute("aria-disabled", "true");

    const page2Link = screen.getByRole("link", { name: "2" });
    expect(page2Link).toHaveAttribute("href", "/items?page=2");
  });

  it("only shows where you are when nothing handles a page change", async () => {
    render(<Pagination page={2} pageCount={3} previousLabel="Previous" nextLabel="Next" />);
    await userEvent.setup().click(screen.getByRole("button", { name: "3" }));
    expect(screen.getByRole("button", { name: "2" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("button", { name: "3" })).not.toHaveAttribute("aria-current");
  });
});
