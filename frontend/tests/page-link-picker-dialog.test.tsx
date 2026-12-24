import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PageLinkPickerDialog } from "@/components/pages/editor/page-link-picker-dialog";
import { api } from "@/lib/api-client";
import { LocaleProvider } from "@/lib/i18n/context";

const toastError = vi.hoisted(() => vi.fn());
vi.mock("sonner", () => ({ toast: { error: toastError } }));
vi.mock("@/lib/api-client", () => ({ api: { get: vi.fn() } }));

type Pending = { url: string; resolve: (value: unknown) => void; reject: (reason: Error) => void };
let pending: Pending[] = [];

beforeEach(() => {
  vi.useFakeTimers();
  toastError.mockClear();
  pending = [];
  vi.mocked(api.get).mockImplementation(
    (url: string) =>
      new Promise((resolve, reject) => {
        pending.push({ url, resolve: resolve as (value: unknown) => void, reject });
      }),
  );
});

afterEach(() => vi.useRealTimers());

const ui = (open: boolean) => (
  <LocaleProvider initialLocale="en">
    <PageLinkPickerDialog
      open={open}
      onOpenChange={vi.fn()}
      spaceKey="ENG"
      currentPageId={null}
      onSelect={vi.fn()}
    />
  </LocaleProvider>
);
const search = async (text: string) => {
  fireEvent.change(screen.getByRole("combobox"), { target: { value: text } });
  await act(async () => void (await vi.advanceTimersByTimeAsync(200)));
  return pending.at(-1)!;
};
const found = (title: string) => ({
  query: title,
  spaces: [],
  terms: [],
  pages: [{ id: title, title, slug: title, space_key: "ENG", space_name: "Engineering", snippet: "" }],
});

describe("PageLinkPickerDialog", () => {
  it("says nothing about pages that fail to load after it was closed", async () => {
    const { rerender } = render(ui(true));
    rerender(ui(false));
    await act(async () => pending[0].reject(new Error("offline")));
    expect(toastError).not.toHaveBeenCalled();

    rerender(ui(true));
    await act(async () => pending.at(-1)!.reject(new Error("offline")));
    expect(toastError).toHaveBeenCalledTimes(1);
  });

  it("keeps the newest results when an older search fails late", async () => {
    render(ui(true));
    await act(async () => pending[0].resolve([]));

    const first = await search("run");
    const second = await search("runbook");
    expect(second).not.toBe(first);
    await act(async () => second.resolve(found("Runbook")));
    expect(screen.getByRole("option", { name: /Runbook/ })).toBeInTheDocument();
    await act(async () => first.reject(new Error("timeout")));

    expect(screen.getByRole("option", { name: /Runbook/ })).toBeInTheDocument();
  });
});
