import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  InlineMentionSuggestion,
  setInlineSuggestionContext,
  WikiLinkSuggestion,
} from "@/components/pages/editor/inline-suggestions";
import { EditorSpacePageProvider } from "@/components/pages/editor/page-context";
import {
  RichTextContent,
  RichTextEditor,
} from "@/components/pages/rich-text-editor";
import { api } from "@/lib/api-client";
import { LocaleProvider } from "@/lib/i18n/context";
import type { WikiPage } from "@/types/api";

type TestEditor = {
  state: import("@tiptap/pm/state").EditorState;
  view: import("@tiptap/pm/view").EditorView;
  getHTML: () => string;
  commands: {
    focus: () => boolean;
    insertContent: (content: unknown) => boolean;
    setNodeSelection: (pos: number) => boolean;
    setContent: (content: string) => boolean;
  };
};

function makePage(overrides: Partial<WikiPage>): WikiPage {
  return {
    id: "p-1",
    space_id: "s-1",
    parent_id: null,
    title: "Root",
    slug: "root",
    content: "<p></p>",
    content_format: "html",
    created_by_username: "u-1",
    updated_by_username: "u-1",
    created_at: "2026-12-01T10:00:00Z",
    updated_at: "2026-12-01T10:00:00Z",
    properties: undefined,
    ...overrides,
  };
}

const SAMPLE_PAGES: WikiPage[] = [
  makePage({ id: "root", parent_id: null, title: "Engineering Hub", slug: "eng-hub" }),
  makePage({
    id: "c1",
    parent_id: "root",
    title: "Alpha Spec",
    slug: "alpha-spec",
    updated_at: "2026-12-02T10:00:00Z",
    properties: {
      status: "verified",
      owner: { id: "u1", username: "alice", full_name: "Alice Smith", avatar_url: null },
      custom: [
        { key: "Team", value: "Core" },
        { key: "EmptyVal", value: "" },
        { key: "", value: "Ignored" },
      ],
    },
  }),
  makePage({
    id: "c2",
    parent_id: "root",
    title: "Beta Notes",
    slug: "beta-notes",
    updated_at: "2026-12-05T10:00:00Z",
    properties: {
      status: "draft",
      owner: { id: "u2", username: "bob", full_name: "", avatar_url: null },
    },
  }),
  makePage({
    id: "c3",
    parent_id: "root",
    title: "Gamma Unassigned",
    slug: "gamma-unassigned",
    updated_at: "2026-12-03T10:00:00Z",
    properties: undefined,
  }),
  makePage({
    id: "g1",
    parent_id: "c1",
    title: "Grandchild Runbook",
    slug: "grandchild-runbook",
    updated_at: "2026-12-04T10:00:00Z",
    properties: { status: "in_progress" },
  }),
  // Cycle back to c1 through g1 to exercise `seen.has(child.id)` when depth="all"
  makePage({
    id: "c1-dup",
    parent_id: "g1",
    title: "Leaf Under Grandchild",
    slug: "leaf-under-grandchild",
    updated_at: "2026-12-06T10:00:00Z",
  }),
];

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

beforeEach(() => {
  setInlineSuggestionContext(null);
  document.documentElement.lang = "en";
});

afterEach(() => {
  setInlineSuggestionContext(null);
  document.documentElement.lang = "en";
  vi.restoreAllMocks();
});

describe("ChildPagesNode complete coverage", () => {
  it("handles missing context and null currentPageId gracefully", async () => {
    render(
      <LocaleProvider initialLocale="en">
        <RichTextContent content='<div data-type="childPages"></div>' />
      </LocaleProvider>,
    );
    expect(
      await screen.findByText("No matching child pages yet."),
    ).toBeInTheDocument();

    render(
      <LocaleProvider initialLocale="en">
        <EditorSpacePageProvider
          value={{
            spaceKey: "ENG",
            currentPageId: null,
            currentPageSlug: null,
            pages: SAMPLE_PAGES,
          }}
        >
          <RichTextContent content='<div data-type="childPages"></div>' />
        </EditorSpacePageProvider>
      </LocaleProvider>,
    );
    await waitFor(() =>
      expect(screen.getAllByText("No matching child pages yet.").length).toBe(2),
    );
  });

  it("supports editable controls: table/tree, direct/all depth, status filter, sorting, deletion, and vi locale", async () => {
    const cyclicPages: WikiPage[] = [
      ...SAMPLE_PAGES,
      // Duplicate c1 under g1 id-wise to exercise seen.has(child.id)
      makePage({ id: "g1", parent_id: "c1-dup", title: "Cycle", slug: "cycle" }),
    ];

    const onChange = vi.fn();
    const view = render(
      <LocaleProvider initialLocale="en">
        <EditorSpacePageProvider
          value={{
            spaceKey: "ENG",
            currentPageId: "root",
            currentPageSlug: "eng-hub",
            pages: cyclicPages,
          }}
        >
          <RichTextEditor
            content='<div data-type="childPages" data-view-mode="table" data-depth="direct"></div>'
            onChange={onChange}
          />
        </EditorSpacePageProvider>
      </LocaleProvider>,
    );

    expect(await screen.findByText("Alpha Spec")).toBeInTheDocument();
    expect(screen.getByText("Alice Smith")).toBeInTheDocument();
    expect(screen.getByText("bob")).toBeInTheDocument();
    expect(screen.getByText("Core")).toBeInTheDocument();
    expect(screen.queryByText("Grandchild Runbook")).toBeNull();

    const editor = (
      view.container.querySelector(".ProseMirror") as HTMLElement & {
        editor: TestEditor;
      }
    ).editor;

    // Select node to exercise selected ring
    act(() => {
      editor.commands.setNodeSelection(0);
    });

    // Sort by Page, Status, Updated (twice each for asc/desc)
    fireEvent.click(screen.getByRole("button", { name: "Page" }));
    fireEvent.click(screen.getByRole("button", { name: "Page" }));
    fireEvent.click(screen.getByRole("button", { name: "Status" }));
    fireEvent.click(screen.getByRole("button", { name: "Status" }));
    fireEvent.click(screen.getByRole("button", { name: "Updated" }));
    fireEvent.click(screen.getByRole("button", { name: "Updated" }));

    // Toggle depth All / Direct
    fireEvent.click(screen.getByRole("button", { name: "All" }));
    expect(await screen.findByText("Grandchild Runbook")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Direct" }));
    await waitFor(() =>
      expect(screen.queryByText("Grandchild Runbook")).toBeNull(),
    );

    // Filter by status in edit mode
    fireEvent.change(screen.getByLabelText("Filter by status"), {
      target: { value: "verified" },
    });
    await waitFor(() => expect(screen.queryByText("Beta Notes")).toBeNull());
    expect(editor.getHTML()).toContain('data-filter-status="verified"');
    fireEvent.change(screen.getByLabelText("Filter by status"), {
      target: { value: "" },
    });
    await waitFor(() => expect(screen.getByText("Beta Notes")).toBeInTheDocument());

    // Switch to Tree view and back to Table view
    fireEvent.click(screen.getByRole("button", { name: "Tree" }));
    expect(await screen.findByRole("list")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Table" }));
    expect(await screen.findByRole("table")).toBeInTheDocument();

    // Remove block
    fireEvent.click(screen.getByTitle("Remove block"));
    await waitFor(() =>
      expect(editor.getHTML()).not.toContain('data-type="childPages"'),
    );
    view.unmount();

    // Vietnamese locale in editable mode (tree + table + empty)
    const viView = render(
      <LocaleProvider initialLocale="vi">
        <EditorSpacePageProvider
          value={{
            spaceKey: "ENG",
            currentPageId: "root",
            currentPageSlug: "eng-hub",
            pages: SAMPLE_PAGES,
          }}
        >
          <RichTextEditor
            content='<div data-type="childPages" data-view-mode="tree" data-depth="all" data-filter-status="verified"></div>'
            onChange={vi.fn()}
          />
        </EditorSpacePageProvider>
      </LocaleProvider>,
    );
    expect(await screen.findByText("Danh sách trang con")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Bảng" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cây" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "1 cấp" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Toàn bộ" })).toBeInTheDocument();
    expect(screen.getByTitle("Xóa khối")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Bảng" }));
    expect(await screen.findByText("Phụ trách")).toBeInTheDocument();
    viView.unmount();
  });

  it("sorts pages without a status before the others", async () => {
    const pages = [SAMPLE_PAGES[0], SAMPLE_PAGES[3], SAMPLE_PAGES[1], SAMPLE_PAGES[2]];
    render(
      <LocaleProvider initialLocale="en">
        <EditorSpacePageProvider
          value={{ spaceKey: "ENG", currentPageId: "root", currentPageSlug: "eng-hub", pages }}
        >
          <RichTextContent content='<div data-type="childPages"></div>' />
        </EditorSpacePageProvider>
      </LocaleProvider>,
    );
    const titles = () =>
      screen.getAllByRole("link").map((link) => link.textContent);
    await screen.findByText("Alpha Spec");

    fireEvent.click(screen.getByRole("button", { name: "Status" }));
    expect(titles()).toEqual(["Gamma Unassigned", "Beta Notes", "Alpha Spec"]);
    fireEvent.click(screen.getByRole("button", { name: "Status" }));
    expect(titles()).toEqual(["Alpha Spec", "Beta Notes", "Gamma Unassigned"]);
  });

  it("supports read-only search input and local status filter in en and vi", async () => {
    render(
      <LocaleProvider initialLocale="en">
        <EditorSpacePageProvider
          value={{
            spaceKey: "ENG",
            currentPageId: "root",
            currentPageSlug: "eng-hub",
            pages: SAMPLE_PAGES,
          }}
        >
          <RichTextContent content='<div data-type="childPages" data-view-mode="table" data-depth="all"></div>' />
        </EditorSpacePageProvider>
      </LocaleProvider>,
    );

    const searchInput = await screen.findByPlaceholderText("Filter...");
    fireEvent.change(searchInput, { target: { value: "alice" } });
    expect(screen.getByText("Alpha Spec")).toBeInTheDocument();
    expect(screen.queryByText("Beta Notes")).toBeNull();

    fireEvent.change(searchInput, { target: { value: "bob" } });
    expect(screen.getByText("Beta Notes")).toBeInTheDocument();

    fireEvent.change(searchInput, { target: { value: "" } });
    fireEvent.change(screen.getByLabelText("Filter by status"), {
      target: { value: "draft" },
    });
    expect(screen.getByText("Beta Notes")).toBeInTheDocument();
    expect(screen.queryByText("Alpha Spec")).toBeNull();

    // Vietnamese read-only empty state
    render(
      <LocaleProvider initialLocale="vi">
        <RichTextContent content='<div data-type="childPages"></div>' />
      </LocaleProvider>,
    );
    expect(
      await screen.findByText("Chưa có trang con nào phù hợp."),
    ).toBeInTheDocument();
    expect(screen.getByPlaceholderText("Lọc trang...")).toBeInTheDocument();
  });
});

describe("InlineMentionSuggestion & WikiLinkSuggestion complete coverage", () => {
  it("opens @ mention popup, handles API candidates, error fallback, keyboard navigation, and date/user insertion", async () => {
    const getSpy = vi.spyOn(api, "get").mockResolvedValue([
      { id: "u1", username: "alice", full_name: "Alice Smith", can_view: true },
      { id: "u2", username: "bob", full_name: "", can_view: false },
    ]);

    setInlineSuggestionContext({
      spaceKey: "ENG",
      pageSlug: "eng-hub",
      pages: SAMPLE_PAGES,
    });

    const { editor } = await renderEditor("<p></p>", "en");

    // 1. Trigger @ -> loads users + dates
    act(() => {
      editor.commands.focus();
      editor.commands.insertContent("@");
    });

    expect(await screen.findByText("Alice Smith")).toBeInTheDocument();
    expect(screen.getByText("@bob")).toBeInTheDocument();
    expect(screen.getByText("Today")).toBeInTheDocument();
    expect(getSpy).toHaveBeenCalled();

    // MouseEnter + ArrowDown + ArrowUp + non-navigation key + Enter inserts userMention
    const bobBtn = screen.getByText("@bob").closest("button")!;
    fireEvent.mouseEnter(bobBtn);
    act(() => {
      editor.view.dom.dispatchEvent(
        new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }),
      );
    });
    act(() => {
      editor.view.dom.dispatchEvent(
        new KeyboardEvent("keydown", { key: "ArrowUp", bubbles: true }),
      );
    });
    act(() => {
      editor.view.dom.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Shift", bubbles: true }),
      );
      editor.view.dom.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
      );
    });

    await waitFor(() =>
      expect(editor.getHTML()).toContain('data-type="userMention"'),
    );

    // 2. Trigger @ again and pick Today (dateChip) via Tab
    act(() => {
      editor.commands.insertContent("@tod");
    });
    const todayBtn = await screen.findByText("Today");
    fireEvent.mouseEnter(todayBtn.closest("button")!);
    act(() => {
      editor.view.dom.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Tab", bubbles: true }),
      );
    });
    await waitFor(() =>
      expect(editor.getHTML()).toContain('data-type="dateChip"'),
    );

    // 3. Empty query match in Vietnamese & API failure fallback & Escape dismiss
    getSpy.mockRejectedValueOnce(new Error("offline"));
    document.documentElement.lang = "vi";
    act(() => {
      editor.commands.insertContent("@zzzznope");
    });
    expect(
      await screen.findByText("Không tìm thấy người dùng hoặc ngày phù hợp"),
    ).toBeInTheDocument();
    act(() => {
      editor.view.dom.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
      );
      editor.view.dom.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
      );
    });
    await waitFor(() =>
      expect(
        screen.queryByText("Không tìm thấy người dùng hoặc ngày phù hợp"),
      ).toBeNull(),
    );

    // 4. Null context & English empty state
    setInlineSuggestionContext(null);
    document.documentElement.lang = "en";
    act(() => {
      editor.commands.insertContent("@zzzznope");
    });
    expect(
      await screen.findByText("No matching people or dates"),
    ).toBeInTheDocument();
    act(() => {
      editor.view.dom.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
      );
    });

    // 5. Clicking item directly
    act(() => {
      editor.commands.setContent("<p></p>");
      editor.commands.focus();
      editor.commands.insertContent("@tom");
    });
    const tomorrow = await screen.findByText("Tomorrow");
    fireEvent.click(tomorrow.closest("button")!);
    await waitFor(() => expect(screen.queryByText("Tomorrow")).toBeNull());
    expect(InlineMentionSuggestion.name).toBe("inlineMentionSuggestion");
  });

  it("opens [[ wiki link popup, handles empty/non-empty context, keyboard nav, vi locale, and link insertion", async () => {
    const { editor } = await renderEditor("<p></p>", "en");

    // 1. Null context -> empty state
    setInlineSuggestionContext(null);
    act(() => {
      editor.commands.focus();
      editor.commands.insertContent("[[");
    });
    expect(
      await screen.findByText("No matching pages found"),
    ).toBeInTheDocument();
    act(() => {
      editor.view.dom.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
      );
      editor.view.dom.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
      );
    });

    // 2. Populated context in Vietnamese with multiple matching pages -> filter, hover, arrows, Tab/Enter, Escape
    setInlineSuggestionContext({
      spaceKey: "ENG",
      pageSlug: "eng-hub",
      pages: SAMPLE_PAGES,
    });
    document.documentElement.lang = "vi";
    act(() => {
      editor.commands.setContent("<p></p>");
      editor.commands.focus();
      editor.commands.insertContent("[[");
    });
    expect(await screen.findByText("Chèn liên kết trang")).toBeInTheDocument();
    const alphaBtn = screen.getByText("Alpha Spec").closest("button")!;
    fireEvent.mouseEnter(alphaBtn);
    act(() => {
      editor.view.dom.dispatchEvent(
        new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }),
      );
      editor.view.dom.dispatchEvent(
        new KeyboardEvent("keydown", { key: "ArrowUp", bubbles: true }),
      );
      editor.view.dom.dispatchEvent(
        new KeyboardEvent("keydown", { key: "x", bubbles: true }),
      );
      editor.view.dom.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Tab", bubbles: true }),
      );
    });

    await waitFor(() =>
      expect(editor.getHTML()).toContain('/spaces/ENG/pages/alpha-spec'),
    );

    // 3. Vietnamese empty state & click insertion in English
    act(() => {
      editor.commands.setContent("<p></p>");
      editor.commands.focus();
      editor.commands.insertContent("[[nomatch");
    });
    expect(
      await screen.findByText("Không tìm thấy trang nào khớp"),
    ).toBeInTheDocument();
    act(() => {
      editor.view.dom.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
      );
    });

    document.documentElement.lang = "en";
    act(() => {
      editor.commands.setContent("<p></p>");
      editor.commands.focus();
      editor.commands.insertContent("[[beta");
    });
    expect(await screen.findByText("Link to page")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Beta Notes").closest("button")!);
    await waitFor(() =>
      expect(editor.getHTML()).toContain('/spaces/ENG/pages/beta-notes'),
    );
    expect(WikiLinkSuggestion.name).toBe("wikiLinkSuggestion");
  });
});
