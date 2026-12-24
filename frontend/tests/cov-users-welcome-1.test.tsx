import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  createWelcomeRenderer,
  WelcomeEffectOverlay,
} from "@/components/users/welcome-effect-overlay";
import { DURATION_MS, FADE_START_MS } from "@/components/users/welcome-effects/engine";
import { LocaleProvider } from "@/lib/i18n/context";
import type { PlayableWelcomeEffect } from "@/types/api";

class FakePath2D {
  moveTo() {}
  lineTo() {}
  closePath() {}
}

function createFastCanvasContext(): CanvasRenderingContext2D {
  const gradient = { addColorStop: () => undefined };
  const noop = () => undefined;
  const ctx: Record<string, unknown> = {
    setTransform: noop,
    getTransform: () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }),
    clearRect: noop,
    fillRect: noop,
    strokeRect: noop,
    roundRect: noop,
    save: noop,
    restore: noop,
    beginPath: noop,
    closePath: noop,
    moveTo: noop,
    lineTo: noop,
    quadraticCurveTo: noop,
    bezierCurveTo: noop,
    arc: noop,
    arcTo: noop,
    rect: noop,
    ellipse: noop,
    fill: noop,
    stroke: noop,
    clip: noop,
    translate: noop,
    rotate: noop,
    scale: noop,
    fillText: noop,
    strokeText: noop,
    measureText: (text: string) => ({ width: (text?.length ?? 0) * 8 }),
    setLineDash: noop,
    drawImage: noop,
    createRadialGradient: () => gradient,
    createLinearGradient: () => gradient,
    shadowBlur: 0,
    shadowColor: "",
    fillStyle: "",
    strokeStyle: "",
    lineWidth: 1,
    lineCap: "butt",
    lineJoin: "miter",
    lineDashOffset: 0,
    globalAlpha: 1,
    globalCompositeOperation: "source-over",
    font: "",
    textAlign: "left",
    textBaseline: "alphabetic",
  };
  return ctx as unknown as CanvasRenderingContext2D;
}

const CLASSIC_EFFECTS: Exclude<PlayableWelcomeEffect, "">[] = [
  "phoenix",
  "hacker",
  "admin",
  "aurora",
  "sakura",
  "fireworks",
  "ocean",
  "neon",
  "vice",
  "storm",
  "cosmos",
  "snow",
  "lantern",
  "arcade",
  "koi",
];

describe("WelcomeEffectOverlay canvas renderers and lifecycle", () => {
  const origHw = Object.getOwnPropertyDescriptor(navigator, "hardwareConcurrency");
  const origMem = Object.getOwnPropertyDescriptor(navigator, "deviceMemory");

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal("Path2D", FakePath2D);
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: vi.fn().mockImplementation(() => ({
        matches: false,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    });
    Object.defineProperty(navigator, "hardwareConcurrency", {
      configurable: true,
      value: 8,
    });
    Object.defineProperty(navigator, "deviceMemory", {
      configurable: true,
      value: 8,
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    if (origHw) Object.defineProperty(navigator, "hardwareConcurrency", origHw);
    if (origMem) Object.defineProperty(navigator, "deviceMemory", origMem);
    else delete (navigator as unknown as Record<string, unknown>).deviceMemory;
  });

  it("handles SSR when window is undefined and handles empty effect", () => {
    const onComplete = vi.fn();

    vi.stubGlobal("window", undefined);
    try {
      const html = renderToString(
        <LocaleProvider>
          <WelcomeEffectOverlay
            effect="aurora"
            ownerName="Alice"
            message="Hi"
            onComplete={onComplete}
          />
        </LocaleProvider>,
      );
      expect(html).toContain("Welcome to Alice&#x27;s Home");
      expect(html).toContain("Hi");
    } finally {
      vi.unstubAllGlobals();
    }

    const { container } = render(
      <LocaleProvider>
        <WelcomeEffectOverlay
          effect={"" as PlayableWelcomeEffect}
          ownerName="Alice"
          onComplete={onComplete}
        />
      </LocaleProvider>,
    );
    expect(container).toBeEmptyDOMElement();
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it("draws nothing where the browser gives no canvas context", () => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    const raf = vi.spyOn(window, "requestAnimationFrame");
    render(
      <LocaleProvider>
        <WelcomeEffectOverlay effect="aurora" ownerName="Alice" onComplete={vi.fn()} />
      </LocaleProvider>,
    );
    expect(document.querySelector("canvas")).toBeInTheDocument();
    expect(raf).not.toHaveBeenCalled();
  });

  it("drives all 15 classic renderers and tet tree cache across full timeline", () => {
    const ctx = createFastCanvasContext();
    const getCtxSpy = vi
      .spyOn(HTMLCanvasElement.prototype, "getContext")
      .mockImplementation(() => createFastCanvasContext());

    for (const id of CLASSIC_EFFECTS) {
      const renderFrame = createWelcomeRenderer(id, 800, 500);
      expect(renderFrame).not.toBeNull();
      for (let ms = 0; ms <= DURATION_MS + 500; ms += 50) {
        renderFrame!(ctx, 800, 500, ms);
      }
      const smallRender = createWelcomeRenderer(id, 140, 90);
      for (let ms = 0; ms <= DURATION_MS + 4000; ms += 50) {
        smallRender!(ctx, 90, 70, ms);
      }
    }

    // Exercise hacker rain wrap on compact canvas
    const hackerSmall = createWelcomeRenderer("hacker", 160, 80)!;
    for (let i = 0; i < 450; i += 1) {
      hackerSmall(ctx, 160, 80, i * 10);
    }

    // Exercise tet offscreen tree layer caching (uncached creation + cached hit)
    const tetRender = createWelcomeRenderer("tet", 720, 352)!;
    const tetCtx = createFastCanvasContext();
    const drawImageSpy = vi.spyOn(tetCtx, "drawImage");
    tetRender(tetCtx, 720, 352, 2000, { x: 120, y: 90, r: 40 });
    tetRender(tetCtx, 720, 352, 2100, { x: 120, y: 90, r: 40 });
    expect(drawImageSpy).toHaveBeenCalledTimes(2);

    expect(createWelcomeRenderer("non-existent" as PlayableWelcomeEffect, 400, 300)).toBeNull();
    expect(createWelcomeRenderer("", 400, 300)).toBeNull();
    getCtxSpy.mockRestore();
  });

  it("mounts overlay across classic, mascot-costumed, and unknown effects with animation frames", () => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(() =>
      createFastCanvasContext(),
    );
    const rafCallbacks: FrameRequestCallback[] = [];
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => {
      rafCallbacks.push(cb);
      return rafCallbacks.length;
    });
    vi.spyOn(window, "cancelAnimationFrame").mockImplementation(() => {});

    const focusEl = document.createElement("div");
    focusEl.getBoundingClientRect = () =>
      ({ left: 100, top: 80, width: 64, height: 64, right: 164, bottom: 144, x: 100, y: 80, toJSON: () => ({}) }) as DOMRect;
    const focusRef = { current: focusEl };

    const effects: PlayableWelcomeEffect[] = [
      "admin",
      "hacker",
      "phoenix",
      "unknown-effect" as PlayableWelcomeEffect,
    ];
    for (const eff of effects) {
      rafCallbacks.length = 0;
      const start = performance.now();
      const { unmount } = render(
        <LocaleProvider>
          <WelcomeEffectOverlay
            effect={eff}
            ownerName="Alice"
            message="Hello there"
            focusRef={focusRef}
            onComplete={vi.fn()}
          />
        </LocaleProvider>,
      );
      for (const offset of [0, 300, 900, 2200, 4200, 4600]) {
        rafCallbacks.shift()?.(start + offset);
      }
      unmount();
    }
  });

  it("supports contained mode, focusRef edge cases, bubble collision avoidance, and quality governor", async () => {
    const user = userEvent.setup();
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(() =>
      createFastCanvasContext(),
    );
    const rafCallbacks: FrameRequestCallback[] = [];
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => {
      rafCallbacks.push(cb);
      return rafCallbacks.length;
    });
    vi.spyOn(window, "cancelAnimationFrame").mockImplementation(() => {});

    // Trigger lowEnd via deviceMemory <= 4 while hardwareConcurrency is undefined
    Object.defineProperty(navigator, "hardwareConcurrency", {
      configurable: true,
      value: undefined,
    });
    Object.defineProperty(navigator, "deviceMemory", {
      configurable: true,
      value: 2,
    });

    const parent = document.createElement("div");
    Object.defineProperty(parent, "clientWidth", { configurable: true, value: 0 });
    Object.defineProperty(parent, "clientHeight", { configurable: true, value: 0 });
    document.body.appendChild(parent);

    const tinyEl = document.createElement("div");
    tinyEl.getBoundingClientRect = () =>
      ({ left: 0, top: 0, width: 2, height: 2, right: 2, bottom: 2, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect;

    const { unmount: unmountLow } = render(
      <LocaleProvider>
        <WelcomeEffectOverlay
          contained
          hideSkip
          effect="aurora"
          ownerName="Alice"
          focusRef={{ current: tinyEl }}
          onComplete={vi.fn()}
        />
      </LocaleProvider>,
      { container: parent },
    );
    rafCallbacks.shift()?.(performance.now() + 100);
    unmountLow();
    parent.remove();

    // High-end deviceMemory starts at level 0 and steps through levels 1..4 + frame skip
    Object.defineProperty(navigator, "hardwareConcurrency", { configurable: true, value: 8 });
    Object.defineProperty(navigator, "deviceMemory", { configurable: true, value: 8 });

    const offW = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetWidth");
    const offH = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetHeight");
    Object.defineProperty(HTMLElement.prototype, "offsetWidth", { configurable: true, value: 200 });
    Object.defineProperty(HTMLElement.prototype, "offsetHeight", { configurable: true, value: 80 });

    const focusAvatar = document.createElement("div");
    focusAvatar.getBoundingClientRect = () =>
      ({ left: 260, top: 80, width: 120, height: 120, right: 380, bottom: 200, x: 260, y: 80, toJSON: () => ({}) }) as DOMRect;
    const onSkip = vi.fn();
    const onComplete = vi.fn();

    const parentSized = document.createElement("div");
    Object.defineProperty(parentSized, "clientWidth", { configurable: true, value: 720 });
    Object.defineProperty(parentSized, "clientHeight", { configurable: true, value: 500 });
    document.body.appendChild(parentSized);

    rafCallbacks.length = 0;
    const t0 = performance.now();
    const { unmount } = render(
      <LocaleProvider>
        <WelcomeEffectOverlay
          contained
          effect="aurora"
          ownerName="Alice"
          message="Anchored bubble"
          focusRef={{ current: focusAvatar }}
          onSkip={onSkip}
          onComplete={onComplete}
        />
      </LocaleProvider>,
      { container: parentSized },
    );

    const canvas = parentSized.querySelector("canvas")!;
    Object.defineProperty(canvas, "clientWidth", { configurable: true, value: 720 });
    canvas.getBoundingClientRect = () =>
      ({ left: 0, top: 0, width: 720, height: 500, right: 720, bottom: 500, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect;

    // Step 100ms increments up to 2600ms so gapAvg > 26 triggers levels 1 -> 2 -> 3 -> 4
    for (let dt = 100; dt <= 2600; dt += 100) {
      rafCallbacks.shift()?.(t0 + dt);
    }
    // At level 4 (min frame interval 33ms): firing 5ms later triggers early frame skip
    rafCallbacks.shift()?.(t0 + 2605);

    const bubble = screen.getByText("Anchored bubble").closest("div")!;
    expect(bubble.style.transform).toContain("translate(");

    await user.click(screen.getByRole("button", { name: "Skip" }));
    expect(onSkip).toHaveBeenCalledTimes(1);
    expect(onComplete).toHaveBeenCalledTimes(1);

    unmount();
    parentSized.remove();
    if (offW) Object.defineProperty(HTMLElement.prototype, "offsetWidth", offW);
    if (offH) Object.defineProperty(HTMLElement.prototype, "offsetHeight", offH);
  });

  it("draws far snowflakes as soft dots and near ones as crystals", () => {
    const discs = (depth: number) => {
      vi.spyOn(Math, "random").mockReturnValue(depth);
      const drawFrame = createWelcomeRenderer("snow", 800, 500)!;
      const ctx = createFastCanvasContext();
      const arcs = vi.spyOn(ctx, "arc");
      drawFrame(ctx, 800, 500, 1000);
      return arcs.mock.calls.length;
    };
    // Seventy flakes, each dot at least one disc more than a crystal.
    expect(discs(0)).toBeGreaterThanOrEqual(discs(0.99) + 70);
  });

  it("stops drawing sky lanterns that have risen out of sight", () => {
    // Small lanterns that start low and rise fast, on a tall narrow canvas.
    let n = 0;
    vi.spyOn(Math, "random").mockImplementation(() => (n++ % 4 === 0 ? 0.99 : 0));
    const drawFrame = createWelcomeRenderer("lantern", 100, 1000)!;
    const ctx = createFastCanvasContext();
    const bodies = vi.spyOn(ctx, "createLinearGradient");
    drawFrame(ctx, 100, 1000, 1000);
    expect(bodies.mock.calls.length).toBeGreaterThanOrEqual(16);
    bodies.mockClear();
    drawFrame(ctx, 100, 1000, DURATION_MS);
    expect(bodies).not.toHaveBeenCalled();
  });

  it.each([
    ["keeps the glow where the browser does not tell its memory", 8, 8],
    ["drops the costly glow on a weak machine", 2, 0],
  ])("%s", (_name, cores, blur) => {
    const ctx = createFastCanvasContext();
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(() => ctx as never);
    vi.spyOn(window, "requestAnimationFrame").mockReturnValue(1);
    vi.stubGlobal("devicePixelRatio", undefined);
    Reflect.deleteProperty(navigator, "deviceMemory");
    Object.defineProperty(navigator, "hardwareConcurrency", { configurable: true, value: cores });

    const { container } = render(
      <LocaleProvider>
        <WelcomeEffectOverlay effect="neon" ownerName="Alice" onComplete={vi.fn()} />
      </LocaleProvider>,
    );
    ctx.shadowBlur = 8;
    expect(ctx.shadowBlur).toBe(blur);
    // One canvas pixel per CSS pixel when the screen's density is unknown.
    expect(container.querySelector("canvas")!.width).toBe(window.innerWidth);
  });

  it("fades the greeting out before it ends", () => {
    vi.useFakeTimers();
    vi.mocked(window.matchMedia).mockReturnValue({ matches: true } as MediaQueryList);
    try {
      render(
        <LocaleProvider>
          <WelcomeEffectOverlay effect="aurora" ownerName="Alice" message="Hi" onComplete={vi.fn()} />
        </LocaleProvider>,
      );
      const overlay = screen.getByRole("status");
      const card = overlay.firstElementChild!;
      expect(overlay).toHaveClass("opacity-100");
      expect(card).toHaveClass("scale-100");
      act(() => {
        vi.advanceTimersByTime(FADE_START_MS);
      });
      expect(overlay).toHaveClass("opacity-0");
      expect(card).toHaveClass("scale-95");
    } finally {
      vi.useRealTimers();
    }
  });
});
