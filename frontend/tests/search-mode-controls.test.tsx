import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";

import {
  SearchModeControls,
  searchModeSummary,
} from "@/components/search/search-mode-controls";
import { DEFAULT_SEARCH_OPTIONS, type SearchOptions } from "@/lib/search-api";

function Harness({
  initial,
  onChange,
}: {
  initial?: SearchOptions;
  onChange?: () => void;
}) {
  const [options, setOptions] = useState(initial ?? DEFAULT_SEARCH_OPTIONS);
  return (
    <div onKeyDown={onChange}>
      <SearchModeControls options={options} onChange={setOptions} />
    </div>
  );
}

const checked = () => screen.getByRole("radio", { checked: true });

describe("SearchModeControls", () => {
  it("moves along the modes with the arrow keys, wrapping at both ends, focus following", async () => {
    const actor = userEvent.setup();
    render(<Harness />);
    checked().focus();

    for (const [key, name] of [
      ["{ArrowRight}", "Exact"],
      ["{ArrowDown}", "Regex"],
      ["{ArrowRight}", "Smart"],
      ["{ArrowLeft}", "Regex"],
      ["{ArrowUp}", "Exact"],
    ]) {
      await actor.keyboard(key);
      expect(checked()).toHaveAccessibleName(name);
      expect(checked()).toHaveFocus();
      // Tab reaches only the chosen mode.
      expect(
        screen.getAllByRole("radio").filter((radio) => radio.tabIndex === 0),
      ).toEqual([checked()]);
    }
  });

  it("keeps the arrow keys to itself and leaves every other key alone", () => {
    const outer = vi.fn();
    render(<Harness onChange={outer} />);

    // fireEvent answers false when the default action was prevented.
    expect(fireEvent.keyDown(checked(), { key: "ArrowRight" })).toBe(false);
    expect(outer).not.toHaveBeenCalled();
    expect(fireEvent.keyDown(checked(), { key: "a" })).toBe(true);
    expect(outer).toHaveBeenCalledTimes(1);
    expect(checked()).toHaveAccessibleName("Exact");
  });

  it("offers the switches only for an exact or regex search", async () => {
    const actor = userEvent.setup();
    render(
      <Harness
        initial={{ mode: "smart", caseSensitive: true, wholeWord: true }}
      />,
    );
    const matchCase = screen.getByRole("button", { name: "Match case (Aa)" });
    const wholeWord = screen.getByRole("button", {
      name: "Whole words only (ab)",
    });
    expect(matchCase).toBeDisabled();
    expect(wholeWord).toBeDisabled();
    expect(matchCase).toHaveAttribute("aria-pressed", "false");

    await actor.click(screen.getByRole("radio", { name: "Exact" }));
    expect(matchCase).toHaveAttribute("aria-pressed", "true");
    await actor.click(matchCase);
    await actor.click(wholeWord);
    expect(matchCase).toHaveAttribute("aria-pressed", "false");
    expect(wholeWord).toHaveAttribute("aria-pressed", "false");
  });

  it("names a search's mode and switches in short", () => {
    const t = (key: string) => key;
    expect(searchModeSummary(t, { mode: "smart", caseSensitive: true })).toBe(
      "searchMode.smart",
    );
    expect(
      searchModeSummary(t, {
        mode: "regex",
        caseSensitive: true,
        wholeWord: true,
      }),
    ).toBe("searchMode.regex · Aa · ab");
  });
});
