import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Activity, FileText } from "lucide-react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { MultiTrendChart } from "@/components/admin/statistics/multi-trend-chart";
import { StackedBarChart } from "@/components/admin/statistics/stacked-bar-chart";
import { StatCards } from "@/components/admin/statistics/stat-cards";
import { StatisticsView } from "@/components/admin/statistics/statistics-view";
import { SummaryMetrics } from "@/components/admin/summary-metrics";
import { TopTable } from "@/components/admin/statistics/top-table";
import { TrendChart } from "@/components/admin/statistics/trend-chart";
import {
  buildCsv,
  downloadCsv,
  fetchAdminStatsBundle,
  percentDelta,
} from "@/lib/admin-stats-client";
import { api, ApiError } from "@/lib/api-client";
import { LocaleProvider } from "@/lib/i18n/context";
import type {
  StatsAi,
  StatsOverview,
  StatsTopContent,
  StatsTopContributors,
} from "@/types/api";

vi.mock("@/lib/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api-client")>()),
  api: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
  },
}));

const mockedGet = vi.mocked(api.get);

const DAYS_6 = [
  "2026-10-10",
  "2026-10-11",
  "2026-10-12",
  "2026-10-13",
  "2026-10-14",
  "2026-10-15",
];

function makeOverview(overrides: Partial<StatsOverview> = {}): StatsOverview {
  return {
    range_days: 6,
    start_date: "2026-10-10",
    end_date: "2026-10-15",
    totals: {
      users: 10,
      new_users: 2,
      active_users: 4,
      spaces: 2,
      new_spaces: 1,
      pages: 12,
      new_pages: 3,
      edits: 8,
      views: 40,
      daily_active_users: 2.5,
      active_seconds: 5400, // 90 min -> "1 h 30 min"
    },
    previous: {
      new_users: 1,
      active_users: 2,
      new_spaces: 1,
      new_pages: 2,
      edits: 4,
      views: 20,
      daily_active_users: 1.5,
      active_seconds: 3600,
    },
    daily: DAYS_6.map((day, i) => ({
      day,
      edits: i + 1,
      views: (i + 1) * 3,
      new_users: i % 2,
      active_users: i + 1,
      active_seconds: (i + 1) * 600,
    })),
    recent_activity: [
      {
        id: "act-1",
        created_at: "2026-10-15T10:00:00Z",
        actor_username: "alice",
        action: "page_created",
        entity_type: "page",
        entity_label: "Architecture",
      },
      {
        id: "act-2",
        created_at: "2026-10-15T11:00:00Z",
        actor_username: "bob",
        action: "space_updated",
        entity_type: "space",
        entity_label: "Platform",
      },
    ],
    views_tracked_since: "2026-10-01",
    activity_tracked_since: "2026-10-02",
    ...overrides,
  };
}

function makeAi(overrides: Partial<StatsAi> = {}): StatsAi {
  return {
    range_days: 6,
    start_date: "2026-10-10",
    end_date: "2026-10-15",
    totals: {
      tokens: 300,
      prompt_tokens: 200,
      completion_tokens: 100,
      calls: 4,
      users: 2,
    },
    previous: {
      tokens: 150,
      prompt_tokens: 100,
      completion_tokens: 50,
      calls: 2,
      users: 1,
    },
    daily: DAYS_6.map((day, i) => ({
      day,
      tokens: (i + 1) * 20,
      prompt_tokens: i === 0 ? undefined : (i + 1) * 15,
      completion_tokens: i === 0 ? undefined : (i + 1) * 5,
      calls: i + 1,
    })),
    by_user: [
      { user_id: "u1", username: "alice", full_name: "Alice Nguyen", tokens: 200, calls: 3 },
      { user_id: null, username: "bob", full_name: null, tokens: 80, calls: 1 },
      { user_id: null, username: "", full_name: null, tokens: 20, calls: 1 },
    ],
    by_feature: [
      { feature: "clarify", tokens: 50, calls: 1 },
      { feature: "custom_feat", tokens: 50, calls: 1 },
    ],
    by_model: [{ model: "gpt-4o", tokens: 300, calls: 4 }],
    tracked_since: "2026-10-05T00:00:00Z",
    ...overrides,
  };
}

function makeTopContent(
  sort: string,
  items: StatsTopContent["items"],
): StatsTopContent {
  return { range_days: 6, sort, items };
}

const origCreateObjectURL = URL.createObjectURL;
const origRevokeObjectURL = URL.revokeObjectURL;

function stubUrlBlobHelpers() {
  const createObjectURL = vi.fn(() => "blob:csv-1");
  const revokeObjectURL = vi.fn();
  URL.createObjectURL = createObjectURL;
  URL.revokeObjectURL = revokeObjectURL;
  return { createObjectURL, revokeObjectURL };
}

beforeEach(() => {
  vi.clearAllMocks();
  window.history.replaceState(null, "", "/admin/statistics");
});

afterEach(() => {
  URL.createObjectURL = origCreateObjectURL;
  URL.revokeObjectURL = origRevokeObjectURL;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("lib/admin-stats-client.ts", () => {
  it("fetches full bundle for named range and custom date range", async () => {
    const ov = makeOverview();
    const ai = makeAi();
    const pv = makeTopContent("views", []);
    const ps = makeTopContent("stars", []);
    const psv = makeTopContent("saves", []);
    const sv = makeTopContent("views", []);
    const ss = makeTopContent("stars", []);
    const contrib: StatsTopContributors = { range_days: 6, items: [] };

    mockedGet.mockImplementation(async (path: string, opts?: { query?: Record<string, unknown> }) => {
      if (path.endsWith("/overview")) return ov;
      if (path.endsWith("/ai")) return ai;
      if (path.endsWith("/top-pages")) {
        if (opts?.query?.sort === "views") return pv;
        if (opts?.query?.sort === "stars") return ps;
        return psv;
      }
      if (path.endsWith("/top-spaces")) {
        return opts?.query?.sort === "views" ? sv : ss;
      }
      return contrib;
    });

    const bundleNamed = await fetchAdminStatsBundle({ range: "7d" });
    expect(bundleNamed.overview).toBe(ov);
    expect(bundleNamed.pages.saves).toBe(psv);
    expect(bundleNamed.spaces.stars).toBe(ss);
    expect(mockedGet).toHaveBeenCalledWith("/api/v1/admin/statistics/overview", {
      query: { range: "7d", start: undefined, end: undefined },
    });

    mockedGet.mockClear();
    await fetchAdminStatsBundle({ range: "30d", start: "2026-10-01", end: "2026-10-10" });
    expect(mockedGet).toHaveBeenCalledWith("/api/v1/admin/statistics/overview", {
      query: { range: undefined, start: "2026-10-01", end: "2026-10-10" },
    });
  });

  it("handles percentDelta, buildCsv escaping, and downloadCsv", async () => {
    expect(percentDelta(120, 100)).toBe(20);
    expect(percentDelta(10, 0)).toBeNull();
    expect(percentDelta(10, undefined)).toBeNull();

    const csv = buildCsv(
      ["A", "B"],
      [
        ["line1\nline2", undefined],
        ['a,"b"', null],
      ],
    );
    expect(csv).toContain('"line1\nline2",');
    expect(csv).toContain('"a,""b""",');

    const { createObjectURL, revokeObjectURL } = stubUrlBlobHelpers();
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});

    downloadCsv("report.csv", csv);

    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:csv-1");
  });
});

describe("TrendChart coverage edges", () => {
  it("handles empty points, single point, average+unit+axisFormat, deltas, blur, and Vietnamese locale", () => {
    const empty = render(<TrendChart title="Empty" points={[]} />);
    const emptyGroup = screen.getByRole("group");
    fireEvent.keyDown(emptyGroup, { key: "ArrowRight" });
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    empty.unmount();

    const single = render(
      <LocaleProvider initialLocale="vi">
        <TrendChart
          title="Single"
          tone="success"
          average={3.5}
          format={(v) => `${v.toFixed(1)}`}
          axisFormat={(v) => `${Math.round(v)}`}
          unit={(n) => (n === 1 ? "view" : "views")}
          points={[{ day: "2026-10-12", value: 4 }]}
        />
      </LocaleProvider>,
    );
    fireEvent.keyDown(screen.getByRole("group"), { key: "ArrowLeft" });
    expect(screen.getByRole("status")).toHaveTextContent("4.0 views");
    fireEvent.blur(screen.getByRole("group"));
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    single.unmount();

    // 5 points to hit left (<0.25), middle, and right (>0.75) tooltip positions + negative/zero deltas
    const fiveDown = render(
      <TrendChart
        title="Down"
        tone="warning"
        points={[
          { day: "2026-10-10", value: 10 },
          { day: "2026-10-11", value: 10 },
          { day: "2026-10-12", value: 4 },
          { day: "2026-10-13", value: 2 },
          { day: "2026-10-14", value: 2 },
        ]}
      />,
    );
    const hits = screen.getAllByTestId("trend-hit");
    fireEvent.mouseEnter(hits[0]!);
    expect(screen.getByRole("status")).toHaveClass("translate-x-0");
    fireEvent.mouseEnter(hits[2]!);
    expect(screen.getByRole("status")).toHaveClass("-translate-x-1/2");
    fireEvent.mouseEnter(hits[4]!);
    expect(screen.getByRole("status")).toHaveClass("-translate-x-full");
    fiveDown.unmount();

    render(
      <TrendChart
        title="Flat"
        points={[
          { day: "2026-10-10", value: 5 },
          { day: "2026-10-11", value: 5 },
        ]}
      />,
    );
    expect(screen.getByText(/– 0%/)).toBeInTheDocument();
  });
});

describe("StackedBarChart coverage edges", () => {
  it("handles empty points, >4 points midpoint, single token unit, zero-height bars, ArrowLeft, and blur", () => {
    const empty = render(
      <StackedBarChart
        title="Empty"
        primaryLabel="P"
        secondaryLabel="S"
        points={[]}
      />,
    );
    fireEvent.keyDown(screen.getByRole("group"), { key: "ArrowRight" });
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    empty.unmount();

    const oneToken = render(
      <StackedBarChart
        title="One"
        primaryLabel="P"
        secondaryLabel="S"
        delta={10}
        points={[{ day: "2026-10-10", primary: 1, secondary: 0 }]}
      />,
    );
    expect(screen.getByText("token")).toBeInTheDocument();
    oneToken.unmount();

    render(
      <LocaleProvider initialLocale="vi">
        <StackedBarChart
          title="Many"
          primaryLabel="Prompt"
          secondaryLabel="Completion"
          delta={-5}
          points={[
            { day: "2026-10-10", primary: 0, secondary: 0 },
            { day: "2026-10-11", primary: 20, secondary: 0 },
            { day: "2026-10-12", primary: 0, secondary: 15 },
            { day: "2026-10-13", primary: 10, secondary: 10 },
            { day: "2026-10-14", primary: 30, secondary: 20 },
          ]}
        />
      </LocaleProvider>,
    );

    const group = screen.getByRole("group");
    fireEvent.keyDown(group, { key: "ArrowLeft" });
    expect(screen.getByRole("status")).toHaveClass("-translate-x-[calc(100%+10px)]");

    fireEvent.mouseEnter(screen.getAllByTestId("stacked-bar-hit")[0]!);
    expect(screen.getByRole("status")).toHaveClass("translate-x-2.5");
    fireEvent.mouseLeave(group);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();

    fireEvent.mouseEnter(screen.getAllByTestId("stacked-bar-hit")[4]!);
    fireEvent.blur(group);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });
});

describe("MultiTrendChart coverage edges", () => {
  it("handles empty series, empty points, single point, >4 points, independentScale, toggle off, keyboard, and blur", async () => {
    const user = userEvent.setup();
    const empty = render(<MultiTrendChart title="None" series={[]} />);
    expect(empty.container).toBeEmptyDOMElement();
    empty.unmount();

    const emptyPts = render(
      <MultiTrendChart
        title="NoPts"
        series={[{ key: "a", label: "A", tone: "primary", points: [] }]}
      />,
    );
    fireEvent.keyDown(screen.getByRole("group", { name: /NoPts/ }), {
      key: "ArrowRight",
    });
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    emptyPts.unmount();

    const multi = render(
      <MultiTrendChart
        title="Multi"
        independentScale
        series={[
          {
            key: "s1",
            label: "Series 1",
            tone: "info",
            average: 12,
            unit: (c) => (c === 1 ? "unit" : "units"),
            points: DAYS_6.map((day, i) => ({ day, value: (i + 1) * 10 })),
          },
          {
            key: "s2",
            label: "Series 2",
            tone: "success",
            // Shorter series to exercise missing point at hoverIndex
            points: DAYS_6.slice(0, 2).map((day, i) => ({ day, value: i + 1 })),
          },
        ]}
      />,
    );

    const chart = screen.getByRole("group", { name: /Multi\./ });
    fireEvent.keyDown(chart, { key: "ArrowRight" });
    expect(screen.getByRole("status")).toBeInTheDocument();
    fireEvent.keyDown(chart, { key: "ArrowLeft" });
    fireEvent.keyDown(chart, { key: "Escape" });
    expect(screen.queryByRole("status")).not.toBeInTheDocument();

    // Enable second series so independentScale disables axis and uses independent max
    await user.click(screen.getByRole("button", { name: "Series 2" }));
    expect(screen.getByText("Series use independent vertical scales")).toBeInTheDocument();

    // Hover last point where s2 has no point and tooltip flips left
    fireEvent.mouseEnter(screen.getAllByTestId("multi-trend-hit")[5]!);
    expect(screen.getByRole("status")).toHaveClass("-translate-x-[calc(100%+10px)]");
    fireEvent.mouseLeave(chart);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();

    fireEvent.mouseEnter(screen.getAllByTestId("multi-trend-hit")[0]!);
    fireEvent.blur(chart);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();

    // Deselect Series 2
    await user.click(screen.getByRole("button", { name: "Series 2" }));
    expect(screen.getByRole("button", { name: "Series 2" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    multi.unmount();

    // Single point and Vietnamese locale
    render(
      <LocaleProvider initialLocale="vi">
        <MultiTrendChart
          title="OnePt"
          series={[
            {
              key: "only",
              label: "Only",
              tone: "primary",
              points: [{ day: "2026-10-12", value: 5 }],
            },
          ]}
        />
      </LocaleProvider>,
    );
  });
});

describe("StatCards & TopTable coverage edges", () => {
  it("renders StatCards with 5 items, 8 items, display override, and default tone", () => {
    const mk = (n: number) =>
      Array.from({ length: n }, (_, i) => ({
        icon: i % 2 === 0 ? Activity : FileText,
        label: `Card ${i}`,
        value: i * 10,
        display: i === 0 ? "Custom" : undefined,
        hint: `Hint ${i}`,
      }));

    const five = render(<StatCards label="Five" items={mk(5)} locale="vi" />);
    expect(screen.getByText("Custom")).toBeInTheDocument();
    five.unmount();

    render(<StatCards label="Eight" items={mk(8)} />);
    expect(screen.getByRole("region", { name: "Eight" })).toHaveClass("2xl:grid-cols-8");
  });

  it("renders TopTable without title, saves sort with null saves, space with null page_count, and empty search match", async () => {
    const user = userEvent.setup();
    render(
      <LocaleProvider initialLocale="vi">
        <TopTable
          kind="page"
          searchable
          rankings={{
            views: makeTopContent("views", [
              {
                id: "p1",
                title: "Guide",
                slug: null,
                space_key: "DOC",
                space_name: "Docs",
                views: 5,
                stars: 1,
                saves: null,
                page_count: null,
              },
            ]),
            saves: makeTopContent("saves", [
              {
                id: "p1",
                title: "Guide",
                slug: "guide",
                space_key: "DOC",
                space_name: "Docs",
                views: 5,
                stars: 1,
                saves: null,
                page_count: null,
              },
              {
                id: "p2",
                title: "Spec",
                slug: "spec",
                space_key: "DOC",
                space_name: "Docs",
                views: 4,
                stars: 2,
                saves: 3,
                page_count: null,
              },
            ]),
          }}
        />
      </LocaleProvider>,
    );
    const sortButtons = within(
      screen.getByRole("group", { name: /Xếp theo/ }),
    ).getAllByRole("button");
    await user.click(sortButtons[1]!);
    expect(screen.getByRole("link", { name: "Spec" })).toBeInTheDocument();

    await user.type(screen.getByRole("searchbox"), "nomatch");
    expect(screen.getByText("Không có kết quả phù hợp với bộ lọc.")).toBeInTheDocument();

    render(
      <TopTable
        kind="space"
        title="Spaces"
        rankings={{
          views: makeTopContent("views", [
            {
              id: "s1",
              title: "Docs",
              slug: null,
              space_key: "DOC",
              space_name: "Docs",
              views: 5,
              stars: 1,
              saves: null,
              page_count: null,
            },
          ]),
        }}
      />,
    );
    expect(screen.getByText("—")).toBeInTheDocument();
  });
});

describe("StatisticsView full interactions", () => {
  function setupBundleMocks() {
    const nextOv = makeOverview({
      range_days: 7,
      start_date: "2026-10-01",
      end_date: "2026-10-07",
    });
    const nextAi = makeAi({ range_days: 7 });
    const topP = makeTopContent("views", [
      {
        id: "p1",
        title: "Home",
        slug: "home",
        space_key: "ENG",
        space_name: "Engineering",
        views: 10,
        stars: 2,
        saves: null,
        page_count: null,
      },
    ]);
    const topS = makeTopContent("views", [
      {
        id: "s1",
        title: "Engineering",
        slug: null,
        space_key: "ENG",
        space_name: "Engineering",
        views: 10,
        stars: 2,
        saves: null,
        page_count: null,
      },
    ]);
    const contrib: StatsTopContributors = {
      range_days: 7,
      items: [{ user_id: null, username: "bob", full_name: null, edits: 1, pages_created: 0 }],
    };
    mockedGet.mockImplementation(async (path: string) => {
      if (path.endsWith("/overview")) return nextOv;
      if (path.endsWith("/ai")) return nextAi;
      if (path.endsWith("/top-pages")) return topP;
      if (path.endsWith("/top-spaces")) return topS;
      return contrib;
    });
  }

  it("switches ranges, handles fetch errors, validates and applies custom date ranges, and exports all 6 CSVs", async () => {
    const user = userEvent.setup();
    setupBundleMocks();

    const { createObjectURL, revokeObjectURL } = stubUrlBlobHelpers();
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});

    render(
      <StatisticsView
        range="30d"
        initialStart="2026-10-10"
        initialEnd="2026-10-15"
        overview={makeOverview()}
        ai={makeAi({ by_model: undefined })}
        pages={{
          views: makeTopContent("views", [
            {
              id: "p1",
              title: "Alpha",
              slug: "alpha",
              space_key: "ENG",
              space_name: "Engineering",
              views: 9,
              stars: 1,
              saves: null,
              page_count: null,
            },
          ]),
        }}
        spaces={{
          views: makeTopContent("views", [
            {
              id: "s1",
              title: "Core",
              slug: null,
              space_key: "ENG",
              space_name: "Engineering",
              views: 9,
              stars: 1,
              saves: null,
              page_count: null,
            },
          ]),
        }}
        contributors={{
          range_days: 6,
          items: [
            { user_id: null, username: "bob", full_name: null, edits: 1, pages_created: 0 },
          ],
        }}
      />,
    );

    // Custom button displays formatted initial range; switch tab while custom is active
    expect(screen.getByRole("button", { name: /Oct 10, 2026/ })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await user.click(screen.getByRole("tab", { name: "Content" }));
    expect(screen.getByText("1 edit")).toBeInTheDocument();
    await user.click(screen.getByRole("tab", { name: "Overview" }));

    // Activity filter "All" button resets filter
    await user.click(screen.getByRole("button", { name: "page created" }));
    await user.click(screen.getByRole("button", { name: "All" }));
    expect(screen.getByText("Platform")).toBeInTheDocument();

    // Workspace summary AI Tokens button jumps to AI tab
    await user.click(screen.getByRole("button", { name: /AI Tokens|Tokens/i }));
    expect(screen.getByRole("tab", { name: "AI usage" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await user.click(screen.getByRole("tab", { name: "Overview" }));

    // Open Custom date popover and test all validation errors + cancel
    await user.click(screen.getByRole("button", { name: /Oct 10, 2026/ }));
    const fromInput = screen.getByLabelText("From");
    const toInput = screen.getByLabelText("To");
    await user.clear(fromInput);
    await user.click(screen.getByRole("button", { name: "Apply" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Select both start and end dates.");

    await user.type(fromInput, "2026-10-20");
    await user.click(screen.getByRole("button", { name: "Apply" }));
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Start date must be on or before end date.",
    );

    await user.clear(fromInput);
    await user.type(fromInput, "2025-01-01");
    await user.clear(toInput);
    await user.type(toInput, "2026-10-15");
    await user.click(screen.getByRole("button", { name: "Apply" }));
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Date range cannot exceed 365 days.",
    );

    // Valid custom range submits
    await user.clear(fromInput);
    await user.type(fromInput, "2026-10-01");
    await user.clear(toInput);
    await user.type(toInput, "2026-10-07");
    await user.click(screen.getByRole("button", { name: "Apply" }));
    await waitFor(() =>
      expect(mockedGet).toHaveBeenCalledWith("/api/v1/admin/statistics/overview", {
        query: { range: undefined, start: "2026-10-01", end: "2026-10-07" },
      }),
    );

    // Cancel closes custom popover
    await user.click(screen.getByRole("button", { name: /Oct 1, 2026/ }));
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByLabelText("From")).not.toBeInTheDocument();

    // Switch to 7 days, then test loadRange failure
    await user.click(screen.getByRole("button", { name: "7 days" }));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "7 days" })).toHaveAttribute(
        "aria-pressed",
        "true",
      ),
    );

    mockedGet.mockRejectedValueOnce(new ApiError(500, "err", "Stats backend failed"));
    await user.click(screen.getByRole("button", { name: "90 days" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Stats backend failed");

    // Export all 6 CSV reports
    const exportItems = [
      "Overview (daily)",
      "Top pages",
      "Top spaces",
      "Top contributors",
      "AI usage (daily)",
      "AI breakdown (user, feature, model)",
    ];
    for (const label of exportItems) {
      await user.click(screen.getByRole("button", { name: "Export CSV" }));
      await user.click(await screen.findByRole("menuitem", { name: label }));
    }
    expect(clickSpy).toHaveBeenCalledTimes(6);
    expect(createObjectURL).toHaveBeenCalledTimes(6);
    expect(revokeObjectURL).toHaveBeenCalledTimes(6);
  });

  it("handles missing previous/optional fields, zero AI calls, omitted contributors, and Vietnamese locale", async () => {
    const user = userEvent.setup();
    stubUrlBlobHelpers();
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});

    render(
      <LocaleProvider initialLocale="vi">
        <StatisticsView
          range="30d"
          overview={makeOverview({
            previous: undefined,
            totals: {
              ...makeOverview().totals,
              new_spaces: 0,
              new_pages: undefined,
              active_seconds: 5400,
            },
          })}
          ai={makeAi({
            previous: undefined,
            totals: { tokens: 0, prompt_tokens: 0, completion_tokens: 0, calls: 0, users: 0 },
            by_user: [],
            by_feature: [],
            by_model: undefined,
            tracked_since: null,
          })}
          pages={{}}
          spaces={{}}
        />
      </LocaleProvider>,
    );

    // Switch to AI tab in Vietnamese locale; AI tab shows empty notice when calls === 0 and omits tracked_since
    await user.click(screen.getAllByRole("tab")[2]!);
    expect(screen.getByRole("tabpanel")).toBeInTheDocument();

    // Export CSVs when pages/spaces/contributors/by_model are empty
    await user.click(screen.getByRole("button", { name: /Xuất CSV|Export CSV/ }));
    await user.click((await screen.findAllByRole("menuitem"))[1]!);
    await user.click(screen.getByRole("button", { name: /Xuất CSV|Export CSV/ }));
    await user.click((await screen.findAllByRole("menuitem"))[2]!);
    await user.click(screen.getByRole("button", { name: /Xuất CSV|Export CSV/ }));
    await user.click((await screen.findAllByRole("menuitem"))[5]!);
  });

  const plainView = (overrides: Partial<Parameters<typeof StatisticsView>[0]> = {}) => (
    <StatisticsView
      range="30d"
      overview={makeOverview()}
      ai={makeAi()}
      pages={{}}
      spaces={{}}
      {...overrides}
    />
  );

  it("shows zero new pages and spaces, and a dash for a contributor without a name", async () => {
    const totals = { ...makeOverview().totals, new_pages: undefined, new_spaces: undefined };
    render(
      plainView({
        initialTab: "content",
        overview: makeOverview({ totals, start_date: undefined, end_date: undefined }),
        contributors: {
          range_days: 6,
          items: [{ user_id: null, username: "", full_name: null, edits: 5, pages_created: 0 }],
        },
      }),
    );

    for (const label of ["New pages", "New spaces"]) {
      expect(screen.getByText(label).parentElement).toHaveTextContent(/(^|\D)0(\D|$)/);
    }
    expect(screen.getByText("—")).toBeInTheDocument();
    // The server named no period, so the custom range starts empty.
    await userEvent.click(screen.getByRole("button", { name: "Custom" }));
    expect(screen.getByLabelText("From")).toHaveValue("");
    expect(screen.getByLabelText("To")).toHaveValue("");
  });

  it("leaves a half-cleared custom range out of the address", async () => {
    render(plainView({ initialStart: "2026-10-10", initialEnd: "2026-10-15" }));
    await userEvent.click(screen.getByRole("button", { name: /Oct 10, 2026/ }));
    fireEvent.change(screen.getByLabelText("From"), { target: { value: "" } });
    await userEvent.keyboard("{Escape}");

    await userEvent.click(screen.getByRole("tab", { name: "Content" }));

    expect(window.location.search).toBe("?tab=content&range=30d");
  });

  it.each(["content", "ai"] as const)("dims the %s tab while another period loads", async (initialTab) => {
    let fail: (error: Error) => void = () => {};
    mockedGet.mockReturnValue(
      new Promise((_resolve, reject) => {
        fail = reject;
      }),
    );
    render(plainView({ initialTab }));
    expect(screen.getByRole("tabpanel")).not.toHaveClass("opacity-60");

    await userEvent.click(screen.getByRole("button", { name: "7 days" }));
    expect(screen.getByRole("tabpanel")).toHaveClass("opacity-60");

    fail(new Error("down"));
    await waitFor(() => expect(screen.getByRole("tabpanel")).not.toHaveClass("opacity-60"));
  });

  it("counts a single request in the singular", () => {
    render(plainView({ initialTab: "ai" }));
    const hits = screen.getAllByTestId("trend-hit");

    fireEvent.mouseEnter(hits[0]!);
    expect(screen.getByText("Oct 10: 1 request")).toBeInTheDocument();
    fireEvent.mouseEnter(hits[1]!);
    expect(screen.getByText("Oct 11: 2 requests")).toBeInTheDocument();
  });

  it("offers the rankings it has when the first one is missing", async () => {
    render(
      <TopTable
        kind="page"
        rankings={{
          stars: makeTopContent("stars", [
            {
              id: "p1",
              title: "Starred page",
              slug: "starred",
              space_key: "DOC",
              space_name: "Docs",
              views: 1,
              stars: 9,
              saves: 0,
              page_count: null,
            },
          ]),
        }}
      />,
    );
    expect(screen.getByText("Nothing to show for this period.")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Stars" }));

    expect(screen.getByRole("link", { name: "Starred page" })).toBeInTheDocument();
  });

  it("writes the summary numbers the way the language does, for any number of tiles", () => {
    render(
      <SummaryMetrics
        label="Totals"
        locale="vi"
        items={[
          { icon: FileText, label: "Trang", value: 12345 },
          { icon: Activity, label: "Lượt xem", value: 6 },
        ]}
      />,
    );

    const tiles = screen.getByRole("region", { name: "Totals" });
    expect(tiles).toHaveTextContent("12.345");
    expect(tiles).toHaveClass("sm:grid-cols-3");
  });
});
