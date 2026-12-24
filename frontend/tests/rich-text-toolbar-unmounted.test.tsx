import { act, render, screen, waitFor } from "@testing-library/react";
import { Editor } from "@tiptap/core";
import { expect, it, vi } from "vitest";

import { buildEditorExtensions } from "@/components/pages/editor/extensions";
import { RichTextToolbar } from "@/components/pages/editor/rich-text-toolbar";

it("renders before the editor is on the page, then takes dropped files once it is", async () => {
  const editor = new Editor({
    element: null,
    extensions: buildEditorExtensions({ placeholder: "" }),
    content: "<p>Hello</p>",
  });
  // The state under test: the editor exists, but reaching its DOM throws.
  expect(() => editor.view.dom).toThrow();
  const onUploadFile = vi.fn(async (file: File) => ({
    filename: file.name,
    content_type: "application/pdf",
    content_url: "/files/report.pdf",
  }));
  const toolbar = () => (
    <RichTextToolbar
      editor={editor}
      wrapText={false}
      onToggleWrap={vi.fn()}
      onUploadFile={onUploadFile}
    />
  );
  const host = document.createElement("div");
  try {
    const view = render(toolbar());
    expect(screen.getByRole("button", { name: "Bold" })).toBeInTheDocument();

    act(() => editor.mount(host));
    view.rerender(toolbar());
    act(() => {
      editor.view.dom.dispatchEvent(
        new CustomEvent("wikihub:editor-files", {
          detail: [new File(["x"], "report.pdf", { type: "application/pdf" })],
        }),
      );
    });

    await waitFor(() =>
      expect(editor.getHTML()).toContain("/files/report.pdf"),
    );
    expect(onUploadFile).toHaveBeenCalledTimes(1);
    view.unmount();
  } finally {
    editor.destroy();
  }
});
