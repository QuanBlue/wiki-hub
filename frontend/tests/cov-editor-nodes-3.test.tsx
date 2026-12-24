import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import katex from "katex";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  RichTextContent,
  RichTextEditor,
} from "@/components/pages/rich-text-editor";
import { LocaleProvider } from "@/lib/i18n/context";

type TestEditor = {
  state: import("@tiptap/pm/state").EditorState;
  view: import("@tiptap/pm/view").EditorView;
  getHTML: () => string;
  commands: {
    insertContent: (content: unknown) => boolean;
    setNodeSelection: (pos: number) => boolean;
    setTextSelection: (pos: number) => boolean;
  };
};

async function renderEditor(html: string, locale: "en" | "vi" = "en") {
  const onChange = vi.fn();
  const view = render(
    <LocaleProvider initialLocale={locale}>
      <RichTextEditor content={html} onChange={onChange} />
    </LocaleProvider>,
  );
  const dom = await waitFor(() => {
    const found = view.container.querySelector(
      '.ProseMirror[contenteditable="true"]',
    );
    expect(found).not.toBeNull();
    return found as HTMLElement & { editor: TestEditor };
  });
  return { ...view, dom, editor: dom.editor, onChange };
}

function findNodePos(editor: TestEditor, typeName: string, nth = 0): number {
  let count = 0;
  let found = -1;
  editor.state.doc.descendants((node, pos) => {
    if (found === -1 && node.type.name === typeName) {
      if (count === nth) {
        found = pos;
        return false;
      }
      count += 1;
    }
    return true;
  });
  return found;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("StatusBadgeNode complete coverage", () => {
  it("renders read-only badges with known/unknown colors and parseHTML fallbacks", async () => {
    render(
      <LocaleProvider initialLocale="en">
        <RichTextContent
          content={
            '<p><span data-type="statusBadge" data-label="SHIPPED" data-color="green">SHIPPED</span> ' +
            '<span data-type="statusBadge" data-label="CUSTOM" data-color="unknown">CUSTOM</span> ' +
            '<span data-type="statusBadge">ParsedText</span> ' +
            '<span data-type="statusBadge"></span></p>'
          }
        />
      </LocaleProvider>,
    );

    expect(await screen.findByText("SHIPPED")).toBeInTheDocument();
    expect(screen.getByText("CUSTOM")).toBeInTheDocument();
    expect(screen.getByText("ParsedText")).toBeInTheDocument();
    expect(screen.getByText("STATUS")).toBeInTheDocument();
  });

  it("edits label via Enter & Apply, picks all colors, and deletes in en and vi", async () => {
    const { editor } = await renderEditor(
      '<p><span data-type="statusBadge" data-label="WIP" data-color="blue">WIP</span></p>',
      "en",
    );

    const pos = findNodePos(editor, "statusBadge");
    act(() => {
      editor.commands.setNodeSelection(pos);
    });

    // Open popover
    fireEvent.click(screen.getByRole("button", { name: "WIP" }));
    const input = await screen.findByPlaceholderText("IN PROGRESS");

    // Pick each color swatch
    for (const title of ["Neutral", "Blue", "Green", "Amber", "Red", "Purple"]) {
      fireEvent.click(screen.getByTitle(title));
    }

    // Blank label -> falls back to "STATUS" on Enter
    fireEvent.change(input, { target: { value: "   " } });
    fireEvent.keyDown(input, { key: "Enter" });
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "STATUS" })).toBeInTheDocument(),
    );

    // A blank label is saved as "STATUS" from a colour swatch and from Apply too
    fireEvent.click(screen.getByRole("button", { name: "STATUS" }));
    const blank = await screen.findByPlaceholderText("IN PROGRESS");
    expect(blank).toHaveFocus();
    fireEvent.change(blank, { target: { value: "" } });
    fireEvent.click(screen.getByTitle("Red"));
    await waitFor(() => expect(editor.getHTML()).toContain('data-color="red"'));
    expect(editor.getHTML()).toContain('data-label="STATUS"');
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));
    await waitFor(() => expect(screen.queryByPlaceholderText("IN PROGRESS")).toBeNull());
    expect(editor.getHTML()).toContain('data-label="STATUS"');

    // Reopen -> change label -> click Apply
    fireEvent.click(screen.getByRole("button", { name: "STATUS" }));
    const input2 = await screen.findByPlaceholderText("IN PROGRESS");
    fireEvent.change(input2, { target: { value: "DONE" } });
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "DONE" })).toBeInTheDocument(),
    );

    // Also render in Vietnamese and delete badge
    const viEditor = await renderEditor(
      '<p><span data-type="statusBadge" data-label="NHAP" data-color="amber">NHAP</span></p>',
      "vi",
    );
    fireEvent.click(screen.getByRole("button", { name: "NHAP" }));
    expect(await screen.findByText("Nhãn trạng thái")).toBeInTheDocument();
    expect(screen.getByText("Màu sắc")).toBeInTheDocument();
    expect(screen.getByTitle("Vàng cam")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Xóa" }));
    await waitFor(() =>
      expect(viEditor.editor.getHTML()).not.toContain('data-type="statusBadge"'),
    );

    // renderHTML fallback when label/color empty
    act(() => {
      editor.commands.insertContent({
        type: "statusBadge",
        attrs: { label: "", color: "" },
      });
    });
    expect(editor.getHTML()).toContain('data-label="STATUS"');
  });
});

describe("InlineMathNode & BlockMathNode complete coverage", () => {
  it("renders read-only inline & block math, handles empty placeholders in en/vi, and catches katex errors", async () => {
    const katexSpy = vi
      .spyOn(katex, "renderToString")
      .mockImplementationOnce(() => {
        throw new Error("boom");
      })
      .mockImplementation((src) => `<span class="katex">${src}</span>`);

    render(
      <LocaleProvider initialLocale="en">
        <RichTextContent
          content={
            '<p><span data-type="inlineMath" data-latex="bad_tex"></span> ' +
            '<span data-type="inlineMath">x^2</span> ' +
            '<span data-type="inlineMath" data-latex=""></span></p>' +
            '<div data-type="blockMath" data-latex="a^2+b^2"></div>' +
            '<div data-type="blockMath">c^2</div>' +
            '<div data-type="blockMath" data-latex=""></div>'
          }
        />
      </LocaleProvider>,
    );

    expect(await screen.findByText("bad_tex")).toBeInTheDocument();
    expect(screen.getByText("Math")).toBeInTheDocument();
    const blockPlaceholder = screen.getByText("Click to enter LaTeX formula...");
    expect(blockPlaceholder).toBeInTheDocument();
    // Clicking block math in read-only mode does nothing
    fireEvent.click(blockPlaceholder);
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(katexSpy).toHaveBeenCalled();

    // Vietnamese empty placeholders
    render(
      <LocaleProvider initialLocale="vi">
        <RichTextContent
          content={
            '<p><span data-type="inlineMath" data-latex=""></span></p>' +
            '<div data-type="blockMath" data-latex=""></div>'
          }
        />
      </LocaleProvider>,
    );
    expect(await screen.findByText("Công thức")).toBeInTheDocument();
    expect(
      screen.getByText("Bấm để nhập công thức LaTeX..."),
    ).toBeInTheDocument();
  });

  it("edits inline math via quick symbols, Enter, Done, deletion, and $...$ input rule", async () => {
    const { editor } = await renderEditor("<p>$a+b</p>", "en");

    // Trigger inlineMath InputRule by typing closing "$"
    const textPos = 5; // end of "$a+b"
    act(() => {
      editor.commands.setTextSelection(textPos);
      editor.view.someProp("handleTextInput", (fn) =>
        fn(editor.view, textPos, textPos, "$", () => editor.state.tr),
      );
    });
    await waitFor(() =>
      expect(editor.getHTML()).toContain('data-type="inlineMath"'),
    );

    // Select node and open popover
    const mathPos = findNodePos(editor, "inlineMath");
    act(() => {
      editor.commands.setNodeSelection(mathPos);
    });
    const triggerBtn = document.querySelector(
      ".wikihub-math-inline",
    )?.closest("button") as HTMLButtonElement;
    fireEvent.click(triggerBtn);
    const input = await screen.findByPlaceholderText("E = mc^2");
    fireEvent.click(screen.getByText("a/b").closest("button")!);
    fireEvent.keyDown(input, { key: "Enter" });
    await waitFor(() =>
      expect(editor.getHTML()).toContain("\\frac{a}{b}"),
    );

    // Reopen, edit and save with Done, then reopen and delete
    fireEvent.click(
      document.querySelector(".wikihub-math-inline")!.closest("button")!,
    );
    const input2 = await screen.findByPlaceholderText("E = mc^2");
    fireEvent.change(input2, { target: { value: "E=mc^2" } });
    fireEvent.click(screen.getByText("Done").closest("button")!);
    await waitFor(() => expect(editor.getHTML()).toContain("E=mc^2"));

    fireEvent.click(
      document.querySelector(".wikihub-math-inline")!.closest("button")!,
    );
    fireEvent.click(await screen.findByTitle("Remove"));
    await waitFor(() =>
      expect(editor.getHTML()).not.toContain('data-type="inlineMath"'),
    );

    // Insert empty inlineMath in Vietnamese -> opens popover immediately
    const viView = await renderEditor("<p>start</p>", "vi");
    act(() => {
      viView.editor.commands.insertContent({
        type: "inlineMath",
        attrs: { latex: "" },
      });
    });
    expect(
      await screen.findByText("Công thức toán (LaTeX)"),
    ).toBeInTheDocument();
    expect(screen.getByText("Lưu").closest("button")).toBeInTheDocument();
  });

  it("edits block math via textarea, quick symbols, click-to-edit, deletion, and $$ input rule", async () => {
    const { editor } = await renderEditor("<p>$$</p>", "en");

    // Trigger blockMath InputRule by typing space after "$$"
    const pos = 3;
    act(() => {
      editor.commands.setTextSelection(pos);
      editor.view.someProp("handleTextInput", (fn) =>
        fn(editor.view, pos, pos, " ", () => editor.state.tr),
      );
    });
    await waitFor(() =>
      expect(editor.getHTML()).toContain('data-type="blockMath"'),
    );

    // Opens immediately in editing mode because latex is ""
    const textarea = (await screen.findByPlaceholderText(
      /\\int_/,
    )) as HTMLTextAreaElement;
    fireEvent.click(screen.getByText("√x").closest("button")!);
    fireEvent.change(textarea, { target: { value: "\\sqrt{y}" } });
    fireEvent.click(screen.getByText("Done").closest("button")!);
    await waitFor(() =>
      expect(screen.queryByPlaceholderText(/\\int_/)).toBeNull(),
    );
    expect(editor.getHTML()).toContain("\\sqrt{y}");

    // Select node and click rendered math to re-enter edit mode
    const blockPos = findNodePos(editor, "blockMath");
    act(() => {
      editor.commands.setNodeSelection(blockPos);
    });
    const displayDiv = document.querySelector(".katex")!.closest("div[class*='cursor-pointer']")!;
    fireEvent.click(displayDiv);
    expect(await screen.findByPlaceholderText(/\\int_/)).toBeInTheDocument();
    fireEvent.click(screen.getByTitle("Remove block"));
    await waitFor(() =>
      expect(editor.getHTML()).not.toContain('data-type="blockMath"'),
    );

    // Vietnamese block math editing labels
    const viView = await renderEditor(
      '<div data-type="blockMath" data-latex=""></div>',
      "vi",
    );
    expect(
      await screen.findByText("Khối công thức toán (KaTeX / LaTeX)"),
    ).toBeInTheDocument();
    expect(screen.getByText("Xong").closest("button")).toBeInTheDocument();
    viView.unmount();
  });
});

describe("UserMentionNode & DateChipNode complete coverage", () => {
  it("renders userMention and dateChip in read-only and editable modes (en/vi, invalid & empty dates)", async () => {
    render(
      <LocaleProvider initialLocale="en">
        <RichTextContent
          content={
            '<p><span data-type="userMention" data-username="alice" data-label="Alice Nguyen">@Alice Nguyen</span> ' +
            '<span data-type="userMention" data-username="bob">@Bob</span> ' +
            '<span data-type="userMention" data-username=""></span> ' +
            '<time data-type="dateChip" datetime="2026-12-10"></time> ' +
            '<time data-type="dateChip" datetime="bad-date"></time> ' +
            '<time data-type="dateChip"></time> ' +
            '<time data-type="dateChip">2026-01-15</time></p>'
          }
        />
      </LocaleProvider>,
    );

    expect(await screen.findByText("@Alice Nguyen")).toBeInTheDocument();
    expect(screen.getByText("@Bob")).toBeInTheDocument();
    expect(screen.getByText("Dec 10, 2026")).toBeInTheDocument();
    expect(screen.getByText("bad-date")).toBeInTheDocument();
    expect(screen.getByText("Jan 15, 2026")).toBeInTheDocument();

    // Vietnamese date formatting
    render(
      <LocaleProvider initialLocale="vi">
        <RichTextContent
          content='<p><time data-type="dateChip" datetime="2026-12-10"></time></p>'
        />
      </LocaleProvider>,
    );
    await waitFor(() =>
      expect(document.querySelectorAll('time[datetime="2026-12-10"]').length).toBe(2),
    );

    // Editable mode + NodeSelection
    const { editor } = await renderEditor(
      '<p><span data-type="userMention" data-username="alice" data-label="Alice">@Alice</span> ' +
        '<time data-type="dateChip" datetime="2026-12-10"></time></p>',
    );
    const mentionPos = findNodePos(editor, "userMention");
    const datePos = findNodePos(editor, "dateChip");
    act(() => {
      editor.commands.setNodeSelection(mentionPos);
    });
    await waitFor(() =>
      expect(screen.getByText("@Alice").className).toContain("ring-2"),
    );
    act(() => {
      editor.commands.setNodeSelection(datePos);
    });
    await waitFor(() =>
      expect(
        screen.getAllByText("Dec 10, 2026").at(-1)?.closest("time")?.className,
      ).toContain("ring-2"),
    );
  });
});
