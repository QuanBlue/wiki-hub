import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

function SelectHarness() {
  const [value, setValue] = useState("view");

  return (
    <Select value={value} onValueChange={setValue}>
      <SelectTrigger aria-label="Page permission">
        <SelectValue>{value === "view" ? "Can view" : "Can edit"}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="view">Can view</SelectItem>
        <SelectItem value="edit">Can edit</SelectItem>
      </SelectContent>
    </Select>
  );
}

describe("Select", () => {
  it("keeps the selected value after choosing an option", async () => {
    const user = userEvent.setup();
    render(<SelectHarness />);

    const trigger = screen.getByRole("button", { name: "Page permission" });
    expect(trigger).toHaveTextContent("Can view");

    await user.click(trigger);
    await user.click(screen.getByRole("menuitemradio", { name: "Can edit" }));

    expect(screen.getByRole("button", { name: "Page permission" })).toHaveTextContent("Can edit");
  });

  it("keeps its own value when nobody controls it", async () => {
    const user = userEvent.setup();
    render(
      <Select defaultValue="edit">
        <SelectTrigger aria-label="Page permission">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="view">Can view</SelectItem>
          <SelectItem value="edit">Can edit</SelectItem>
        </SelectContent>
      </Select>,
    );
    const trigger = screen.getByRole("button", { name: "Page permission" });
    expect(trigger).toHaveTextContent("Can edit");
    await user.click(trigger);
    await user.click(screen.getByRole("menuitemradio", { name: "Can view" }));
    expect(trigger).toHaveTextContent("Can view");
  });

  it("scrolls its own list without the wheel reaching the page behind", async () => {
    const onWheel = vi.fn();
    render(
      <div onWheel={onWheel}>
        <SelectHarness />
      </div>,
    );
    await userEvent.setup().click(screen.getByRole("button", { name: "Page permission" }));
    fireEvent.wheel(screen.getByRole("menu"));
    expect(onWheel).not.toHaveBeenCalled();
  });

  it("says what is wrong when a part is used on its own", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => render(<SelectTrigger aria-label="Lost" />)).toThrow(
      "SelectTrigger must be used inside Select",
    );
  });
});
