import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { SaveAsTemplateDialog } from "@/components/pages/save-as-template-dialog";

vi.mock("@/components/ui/dialog", () => ({
  Dialog: ({
    open,
    onOpenChange,
    children,
  }: {
    open: boolean;
    onOpenChange: (next: boolean) => void;
    children: React.ReactNode;
  }) => (
    <div data-open={String(open)}>
      <button type="button" onClick={() => onOpenChange(true)}>
        Trigger open reset
      </button>
      <button type="button" onClick={() => onOpenChange(false)}>
        Trigger close
      </button>
      {children}
    </div>
  ),
  DialogContent: ({ children }: { children: React.ReactNode }) => (
    <div role="dialog">{children}</div>
  ),
  DialogFooter: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
}));

describe("SaveAsTemplateDialog handleOpenChange(true) reset", () => {
  it("resets form fields when Dialog invokes onOpenChange(true) and forwards false", () => {
    const onOpenChange = vi.fn();

    render(
      <SaveAsTemplateDialog
        spaceKey="ENG"
        page={{ id: "page-1", title: "Original Title" }}
        open={true}
        onOpenChange={onOpenChange}
        canCreateGlobal={true}
      />,
    );

    fireEvent.change(screen.getByLabelText("Name"), {
      target: { value: "Edited Name" },
    });
    fireEvent.change(screen.getByLabelText("Description"), {
      target: { value: "Some description" },
    });
    fireEvent.change(screen.getByLabelText("Category"), {
      target: { value: "Ops" },
    });
    fireEvent.click(screen.getByRole("radio", { name: /Global/i }));

    fireEvent.click(screen.getByRole("button", { name: "Trigger open reset" }));
    expect(onOpenChange).toHaveBeenCalledWith(true);
    expect(screen.getByLabelText("Name")).toHaveValue("Original Title");
    expect(screen.getByLabelText("Description")).toHaveValue("");
    expect(screen.getByLabelText("Category")).toHaveValue("");
    expect(screen.getByRole("radio", { name: /This space only/i })).toHaveAttribute(
      "aria-checked",
      "true",
    );

    fireEvent.click(screen.getByRole("button", { name: "Trigger close" }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
