import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  HOME_REVISIT_EVENT,
  clearWelcomeSessionState,
  clearWelcomeSkip,
  isWelcomeSkipped,
  markWelcomeSkipped,
  notifyHomeRevisit,
  personalSkipKey,
  seasonalSkipKey,
} from "@/lib/welcome-session";

describe("welcome-session helpers", () => {
  beforeEach(() => {
    window.sessionStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("builds lowercase skip keys for personal and seasonal effects", () => {
    expect(personalSkipKey("Alice", "vice")).toBe("wikihub:welcome-skipped:alice:vice");
    expect(seasonalSkipKey("Alice", "tet")).toBe("wikihub:seasonal-skipped:alice:tet");
  });

  it("marks, checks, and clears individual skip keys", () => {
    const key = personalSkipKey("alice", "phoenix");
    expect(isWelcomeSkipped("")).toBe(false);
    expect(isWelcomeSkipped(key)).toBe(false);

    markWelcomeSkipped("");
    markWelcomeSkipped(key);
    expect(isWelcomeSkipped(key)).toBe(true);

    clearWelcomeSkip("");
    clearWelcomeSkip(key);
    expect(isWelcomeSkipped(key)).toBe(false);
  });

  it("clears welcome and seasonal session keys without touching unrelated entries", () => {
    window.sessionStorage.setItem("wikihub:welcome-skipped:alice:vice", "1");
    window.sessionStorage.setItem("wikihub:seasonal-skipped:alice:tet", "1");
    window.sessionStorage.setItem("wikihub:welcome-played:bob:hacker", "1");
    window.sessionStorage.setItem("unrelated:key", "keep");

    clearWelcomeSessionState();

    expect(window.sessionStorage.getItem("wikihub:welcome-skipped:alice:vice")).toBeNull();
    expect(window.sessionStorage.getItem("wikihub:seasonal-skipped:alice:tet")).toBeNull();
    expect(window.sessionStorage.getItem("wikihub:welcome-played:bob:hacker")).toBeNull();
    expect(window.sessionStorage.getItem("unrelated:key")).toBe("keep");
  });

  it("handles sessionStorage errors gracefully", () => {
    window.sessionStorage.setItem("wikihub:welcome-skipped:alice:vice", "1");
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    vi.spyOn(Storage.prototype, "removeItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    vi.spyOn(Storage.prototype, "key").mockImplementation(() => {
      throw new Error("blocked");
    });

    expect(isWelcomeSkipped("wikihub:welcome-skipped:alice:vice")).toBe(false);
    expect(() => markWelcomeSkipped("wikihub:welcome-skipped:alice:vice")).not.toThrow();
    expect(() => clearWelcomeSkip("wikihub:welcome-skipped:alice:vice")).not.toThrow();
    expect(() => clearWelcomeSessionState()).not.toThrow();
  });

  it("dispatches HOME_REVISIT_EVENT when notifyHomeRevisit is called", () => {
    const listener = vi.fn();
    window.addEventListener(HOME_REVISIT_EVENT, listener);
    notifyHomeRevisit();
    window.removeEventListener(HOME_REVISIT_EVENT, listener);
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
