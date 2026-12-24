import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  Activity,
  ArrowRight,
  BarChart3,
  Bookmark,
  BookOpen,
  Bug,
  Clock,
  Database,
  Folder,
  HardDrive,
  LayoutGrid,
  Mail,
  Settings,
  Sparkles,
  Star,
  UserRound,
  Users,
  type LucideIcon,
} from "lucide-react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ChatTopBarButton } from "@/components/chat/chat-top-bar-button";
import { ChatWidget } from "@/components/chat/chat-widget";
import type { AnswerResult } from "@/lib/ai-answer";
import { CHAT_OPEN_EVENT, openChat } from "@/lib/ai-chat";
import { resetAiStatus } from "@/lib/ai-summary";
import { api } from "@/lib/api-client";
import { LocaleProvider } from "@/lib/i18n/context";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));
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
const streamChat = vi.hoisted(() => vi.fn());
vi.mock("@/lib/ai-chat", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/ai-chat")>()),
  streamChat,
}));

const BASE: AnswerResult = {
  found: true,
  answer: "Done.",
  reason: "",
  sources: [],
  related: [],
  cached: false,
  basis: "app",
};

const STEP = {
  type: "create_space" as const,
  args: { key: "ABC" },
  label_en: "Create the space ABC",
  label_vi: "Tạo space ABC",
};

async function open() {
  vi.mocked(api.get).mockResolvedValue({ enabled: true, can_configure: false });
  const actor = userEvent.setup();
  render(
    <>
      <ChatTopBarButton />
      <ChatWidget userId="u1" />
    </>,
  );
  await actor.click(
    await screen.findByRole("button", { name: "Chat with AI" }),
  );
  const box = await screen.findByPlaceholderText("Ask a question…");
  return { actor, box };
}

describe("a proposed plan", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetAiStatus();
    window.localStorage.clear();
  });

  it("with nothing it can do lists only what was left out, and no status", async () => {
    streamChat.mockResolvedValue({
      ...BASE,
      basis: "plan",
      answer: "That cannot be done.",
      plan: {
        steps: [],
        skipped: [
          {
            label: "Delete OPS",
            reason_en: "Not allowed",
            reason_vi: "Không được phép",
          },
        ],
      },
    });
    const { actor, box } = await open();

    await actor.type(box, "delete OPS{Enter}");

    expect(await screen.findByText(/Delete OPS/)).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Confirm and run/ }),
    ).toBeNull();
    expect(screen.queryByText("Create the space ABC")).toBeNull();
  });

  it("with steps and nothing left out shows no list of what was left out", async () => {
    streamChat.mockResolvedValue({
      ...BASE,
      basis: "plan",
      answer: "Here is the plan.",
      plan: { steps: [STEP], skipped: [] },
    });
    const { actor, box } = await open();

    await actor.type(box, "create a space ABC{Enter}");

    expect(await screen.findByText("Create the space ABC")).toBeInTheDocument();
    expect(screen.queryByText(/were left out/i)).toBeNull();
  });
});

describe("buttons under an answer", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetAiStatus();
    window.localStorage.clear();
  });

  it("an address with no icon of its own gets the arrow", async () => {
    streamChat.mockResolvedValue({
      ...BASE,
      actions: [
        {
          id: "other",
          href: "/somewhere",
          label_en: "Go there",
          label_vi: "Đến đó",
        },
      ],
    });
    const { actor, box } = await open();

    await actor.type(box, "where?{Enter}");

    expect(
      await screen.findByRole("link", { name: /Go there/ }),
    ).toHaveAttribute("href", "/somewhere");
  });
});

describe("an answer stopped part way", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetAiStatus();
    window.localStorage.clear();
  });

  it("keeps what was written, and once another question follows it cannot be retried", async () => {
    streamChat.mockImplementationOnce(
      (
        _m: unknown,
        {
          signal,
          onDelta,
        }: { signal: AbortSignal; onDelta: (t: string) => void },
      ) =>
        new Promise((_resolve, reject) => {
          onDelta("The first half of an answer");
          signal.addEventListener("abort", () =>
            reject(new DOMException("a", "AbortError")),
          );
        }),
    );
    streamChat.mockResolvedValueOnce(BASE);
    const { actor, box } = await open();
    await actor.type(box, "slow question{Enter}");
    await screen.findByText("The first half of an answer");
    await actor.click(screen.getByRole("button", { name: "Stop" }));

    expect(screen.getByText("The first half of an answer")).toBeInTheDocument();
    expect(screen.getByText("You cancelled this answer.")).toBeInTheDocument();

    await actor.type(box, "next question{Enter}");

    expect(await screen.findByText("Done.")).toBeInTheDocument();
    // Only the last answer can be asked again.
    expect(screen.queryByRole("button", { name: /Try again/ })).toBeNull();
  });
});

describe("a question kept in the browser", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetAiStatus();
    window.localStorage.clear();
  });

  it("whose earlier versions are gone shows no version switch", async () => {
    window.localStorage.setItem(
      "wikihub:chat:v1:u1",
      JSON.stringify({
        entries: [
          { id: "q", role: "user", content: "edited once", slot: "s1" },
          {
            id: "a",
            role: "assistant",
            content: "Yes.",
            status: "done",
            found: true,
          },
        ],
        slots: {},
      }),
    );
    await open();

    expect(
      await within(screen.getByRole("log")).findByText("edited once"),
    ).toBeInTheDocument();
    expect(screen.queryByText(/ \/ /)).toBeNull();
  });
});

describe("remembering the panel", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetAiStatus();
    window.localStorage.clear();
  });

  it("still opens when the browser refuses to store anything", async () => {
    const setItem = vi
      .spyOn(Storage.prototype, "setItem")
      .mockImplementation(() => {
        throw new Error("blocked");
      });
    try {
      const { box } = await open();
      const panel = box.closest("aside");
      expect(panel).not.toBeNull();
      expect(
        within(panel!).getByPlaceholderText("Ask a question…"),
      ).toBeInTheDocument();
    } finally {
      setItem.mockRestore();
    }
  });
});

describe("a conversation read back", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetAiStatus();
    window.localStorage.clear();
  });
  afterEach(() => vi.unstubAllGlobals());

  type Kept = Record<string, unknown>;
  const asked = (over: Kept = {}): Kept => ({ id: "q", role: "user", content: "a question", ...over });
  const reply = (over: Kept = {}): Kept => ({
    id: "a",
    role: "assistant",
    content: "Yes.",
    status: "done",
    found: true,
    ...over,
  });
  const page = (n: number, title: string) => ({
    n,
    id: `p${n}`,
    title,
    slug: `p${n}`,
    space_key: "OPS",
    space_name: "Operations",
    excerpt: "",
  });

  /** Opens the panel on ``entries``, kept by an earlier visit. */
  async function show(entries: Kept[], { slots = {}, locale = "en" as "en" | "vi" } = {}) {
    window.localStorage.setItem("wikihub:chat:v1:u1", JSON.stringify({ entries, slots }));
    vi.mocked(api.get).mockResolvedValue({ enabled: true, can_configure: false });
    render(
      <LocaleProvider initialLocale={locale}>
        <ChatWidget userId="u1" />
      </LocaleProvider>,
    );
    await waitFor(() => expect(api.get).toHaveBeenCalled());
    await act(async () => openChat());
    return { log: within(await screen.findByRole("log")), actor: userEvent.setup() };
  }

  it("opens on an event that carries nothing", async () => {
    await show([]);
    cleanup();
    window.localStorage.clear();
    window.sessionStorage.clear();

    render(
      <LocaleProvider initialLocale="en">
        <ChatWidget userId="u1" />
      </LocaleProvider>,
    );
    await act(async () => {});
    expect(screen.queryByRole("log")).not.toBeInTheDocument();
    await act(async () => void window.dispatchEvent(new Event(CHAT_OPEN_EVENT)));
    expect(await screen.findByRole("log")).toBeInTheDocument();
  });

  it("shows by its icon where each button goes", async () => {
    const places: [string, LucideIcon][] = [
      ["/admin/backup", Database],
      ["/admin/monitor", Activity],
      ["/admin/statistics", BarChart3],
      ["/admin/mail", Mail],
      ["/admin/inbox", Mail],
      ["/admin/ai", Sparkles],
      ["/admin/storage", HardDrive],
      ["/admin/users", Users],
      ["/admin/groups", Users],
      ["/admin/issues", Bug],
      ["/admin", Settings],
      ["/account", UserRound],
      ["/issues", Bug],
      ["/help", BookOpen],
      ["/recent", Clock],
      ["/saved", Bookmark],
      ["/favorites", Star],
      ["/spaces/OPS", Folder],
      ["/spaces", LayoutGrid],
      ["/elsewhere", ArrowRight],
    ];
    const { log } = await show([
      asked(),
      reply({
        actions: places.map(([href]) => ({ id: href, href, label_en: `Go to ${href}`, label_vi: href })),
      }),
    ]);

    for (const [href, Icon] of places) {
      const drawn = render(<Icon />).container.querySelector("svg")!.innerHTML;
      const link = log.getByRole("link", { name: `Go to ${href}` });
      expect(link).toHaveAttribute("href", href);
      expect(link.querySelector("svg")!.innerHTML, href).toBe(drawn);
    }
  });

  it.each([
    ["en" as const, "Go there", "Create the space ABC", "Delete OPS: Not allowed"],
    ["vi" as const, "Đến đó", "Tạo space ABC", "Delete OPS: Không được phép"],
  ])("words buttons and plans in the reader's language (%s)", async (locale, go, step, skipped) => {
    const { log } = await show(
      [
        asked(),
        reply({
          basis: "plan",
          actions: [{ id: "x", href: "/somewhere", label_en: "Go there", label_vi: "Đến đó" }],
          plan: {
            status: "cancelled",
            steps: [STEP],
            results: [],
            skipped: [{ label: "Delete OPS", reason_en: "Not allowed", reason_vi: "Không được phép" }],
          },
        }),
      ],
      { locale },
    );
    expect(log.getByRole("link", { name: go })).toBeInTheDocument();
    expect(log.getByText(step)).toBeInTheDocument();
    expect(log.getByText(skipped)).toBeInTheDocument();
  });

  it("tells what an internet page says, or its title when nothing was quoted", async () => {
    const web = (n: number, title: string, snippet: string) => ({
      n, title, snippet, url: `https://example.org/${n}`, host: "example.org",
    });
    const { log } = await show([
      asked(),
      reply({ basis: "web", webSources: [web(1, "Quoted", "The words."), web(2, "Bare", "")] }),
    ]);
    expect(log.getByRole("link", { name: /Quoted/ })).toHaveAttribute("title", "The words.");
    expect(log.getByRole("link", { name: /Bare/ })).toHaveAttribute("title", "Bare");
  });

  it("lists the pages that were read but not cited, when there are any", async () => {
    const { log } = await show([
      asked(),
      reply({ sources: [page(1, "Cited")], related: [page(2, "Read too")] }),
      asked({ id: "q2" }),
      reply({ id: "a2", sources: [page(1, "Cited alone")] }),
    ]);
    expect(log.getByText("Cited alone")).toBeInTheDocument();
    expect(log.getAllByText(/Also read/)).toHaveLength(1);
  });

  it("says what went wrong, in general terms when it was not recorded", async () => {
    const { log } = await show([
      asked(),
      reply({ content: "", status: "error" }),
      asked({ id: "q2" }),
      reply({ id: "a2", content: "", status: "error", failure: "timeout" }),
    ]);
    const [first, second] = log.getAllByRole("alert");
    expect(first).toHaveTextContent("The answer could not be written. Please try again.");
    expect(second).toHaveTextContent("The AI is taking too long. Please try again in a moment.");
  });

  it("says that nothing was found and why, with pages that may help", async () => {
    const { log } = await show([
      asked(),
      reply({ content: "", found: false }),
      asked({ id: "q2" }),
      reply({
        id: "a2",
        content: "",
        found: false,
        reason: "no_match",
        related: [page(1, "Near enough")],
      }),
    ]);
    expect(
      log.getByText("The pages found do not contain an answer to this."),
    ).toBeInTheDocument();
    expect(log.getByText("No page in the wiki mentions this.")).toBeInTheDocument();
    const help = log.getAllByRole("region", { name: "These pages may help" });
    expect(help).toHaveLength(1);
    expect(within(help[0]!).getByText("Near enough")).toBeInTheDocument();
  });

  it("answers a question again when asked to", async () => {
    streamChat.mockResolvedValueOnce({ ...BASE, answer: "Another answer." });
    const { log, actor } = await show([asked(), reply()]);

    await actor.click(log.getByRole("button", { name: "Answer again" }));

    expect(await log.findByText("Another answer.")).toBeInTheDocument();
    expect(streamChat).toHaveBeenCalledTimes(1);
  });

  it("goes back to an earlier version, even one that lost its link to the later", async () => {
    const versions = (slot?: string) => {
      const now = [asked({ id: "q2", content: "as edited", slot: "s1" }), reply({ id: "a2" })];
      const then = [asked({ content: "as first asked", slot }), reply()];
      return { now, slots: { s1: { variants: [then, now], active: 1 } } };
    };
    const linked = versions("s1");
    const first = await show(linked.now, { slots: linked.slots });
    await first.actor.click(first.log.getByRole("button", { name: "Previous version" }));
    expect(first.log.getByText("as first asked")).toBeInTheDocument();
    expect(first.log.getByText("1 / 2")).toBeInTheDocument();

    cleanup();
    window.localStorage.clear();
    const lost = versions();
    const second = await show(lost.now, { slots: lost.slots });
    await second.actor.click(second.log.getByRole("button", { name: "Previous version" }));
    expect(second.log.getByText("as first asked")).toBeInTheDocument();
    expect(second.log.queryByText(/ \/ /)).toBeNull();
  });

  it("is laid out for a small screen when the browser cannot tell its size", async () => {
    vi.stubGlobal("matchMedia", undefined);
    await show([asked(), reply()]);
    expect(screen.getByRole("button", { name: "Show chats" })).toBeInTheDocument();
    expect(screen.queryByRole("navigation", { name: "Chats" })).toBeNull();
  });

  it("is put away by pressing beside the panel", async () => {
    await show([asked(), reply()]);
    const panel = document.getElementById("wikihub-chat-panel")!;
    expect(panel).not.toHaveAttribute("inert");

    fireEvent.click(document.querySelector("[data-chat-backdrop]")!);

    await waitFor(() => expect(panel).toHaveAttribute("inert"));
  });
});
