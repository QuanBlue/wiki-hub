import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";

import { FontSpecimenModal } from "@/components/admin/font-specimen-modal";
import { getFontPreset } from "@/lib/font-presets";

it("closes on Escape without choosing the font", async () => {
  const onClose = vi.fn();
  const onSelect = vi.fn();
  const font = getFontPreset();
  render(<FontSpecimenModal font={font} isOpen onClose={onClose} onSelect={onSelect} />);
  expect(
    screen.getByRole("dialog", { name: `${font.name} Typography Specimen` }),
  ).toBeInTheDocument();

  await userEvent.setup().keyboard("{Escape}");

  expect(onClose).toHaveBeenCalledTimes(1);
  expect(onSelect).not.toHaveBeenCalled();
});
