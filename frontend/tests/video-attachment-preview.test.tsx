import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { api } from "@/lib/api-client";
import { VideoAttachmentPreview } from "@/components/pages/video-attachment-preview";

vi.mock("@/lib/api-client", () => ({ api: { get: vi.fn() } }));

type FakeTrack = { mode: string; label?: string; language?: string; enabled?: boolean };

/** jsdom has no media pipeline: stand in for the parts the player reads and drives. */
class FakeList extends EventTarget {
  items: FakeTrack[];
  constructor(items: FakeTrack[]) {
    super();
    this.items = items;
  }
  get length() {
    return this.items.length;
  }
}

const textTrackLists = new WeakMap<HTMLVideoElement, FakeList>();
const audioTrackLists = new WeakMap<HTMLVideoElement, FakeList | undefined>();
let pendingTextTracks = 0;
let pendingAudio: FakeTrack[] | undefined;

function textList(video: HTMLVideoElement) {
  let list = textTrackLists.get(video);
  if (!list) {
    list = new FakeList(Array.from({ length: pendingTextTracks }, () => ({ mode: "disabled" })));
    // Index access, like the real TextTrackList.
    textTrackLists.set(
      video,
      new Proxy(list, {
        get: (target, key) => (typeof key === "string" && /^\d+$/.test(key) ? target.items[Number(key)] : Reflect.get(target, key, target)),
      }) as FakeList,
    );
    list = textTrackLists.get(video)!;
  }
  return list;
}

function audioList(video: HTMLVideoElement) {
  if (!audioTrackLists.has(video)) {
    audioTrackLists.set(
      video,
      pendingAudio
        ? (new Proxy(new FakeList(pendingAudio), {
            get: (target, key) =>
              typeof key === "string" && /^\d+$/.test(key) ? target.items[Number(key)] : Reflect.get(target, key, target),
          }) as FakeList)
        : undefined,
    );
  }
  return audioTrackLists.get(video);
}

const SUBTITLE_TRACKS = [
  { id: "s1", kind: "subtitle", label: "English", language: "en", src: "/s1.vtt", is_default: true },
  { id: "s2", kind: "subtitle", label: "Vietnamese", language: "vi", src: "/s2.vtt", is_default: false },
  { id: "s3", kind: "subtitle", label: "Hidden", language: null, src: null, is_default: false },
];

function serveTracks(subtitles = SUBTITLE_TRACKS, audio: unknown[] = []) {
  vi.mocked(api.get).mockResolvedValue({ subtitles, audio });
}

beforeEach(() => {
  pendingTextTracks = 2;
  pendingAudio = undefined;
  vi.mocked(api.get).mockReset().mockResolvedValue({ subtitles: [], audio: [] });
  Object.defineProperty(HTMLVideoElement.prototype, "textTracks", {
    configurable: true,
    get(this: HTMLVideoElement) {
      return textList(this);
    },
  });
  Object.defineProperty(HTMLVideoElement.prototype, "audioTracks", {
    configurable: true,
    get(this: HTMLVideoElement) {
      return audioList(this);
    },
  });
  HTMLMediaElement.prototype.pause = vi.fn();
  HTMLMediaElement.prototype.play = vi.fn(async () => {});
  HTMLMediaElement.prototype.load = vi.fn();
});

afterEach(() => {
  // Unmount first: the player removes its listeners from the very lists deleted below.
  cleanup();
  delete (HTMLVideoElement.prototype as unknown as { textTracks?: unknown }).textTracks;
  delete (HTMLVideoElement.prototype as unknown as { audioTracks?: unknown }).audioTracks;
  delete (window as unknown as { documentPictureInPicture?: unknown }).documentPictureInPicture;
  delete (document as unknown as { pictureInPictureElement?: unknown }).pictureInPictureElement;
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const video = () => document.querySelector("video") as HTMLVideoElement;
const mount = (props: Partial<React.ComponentProps<typeof VideoAttachmentPreview>> = {}) =>
  render(
    <VideoAttachmentPreview
      attachmentId="att-1"
      contentUrl="/v.mp4"
      contentType="video/mp4"
      filename="demo.mp4"
      {...props}
    />,
  );

describe("VideoAttachmentPreview", () => {
  it("plays the file, and offers speeds even when it has no tracks", async () => {
    const user = userEvent.setup();
    mount();

    expect(screen.getByLabelText("Preview video: demo.mp4")).toBeInTheDocument();
    expect(video().querySelector("source")).toHaveAttribute("src", "/v.mp4");
    expect(screen.queryByTitle("Subtitles")).toBeNull();
    expect(screen.queryByTitle("Audio track")).toBeNull();
    expect(screen.queryByTitle("Picture in picture")).toBeNull();

    await user.click(screen.getByTitle("Playback speed"));
    await user.click(await screen.findByRole("menuitem", { name: "1.5x" }));
    expect(video().playbackRate).toBe(1.5);
    expect(screen.getByTitle("Playback speed")).toHaveTextContent("1.5x");

    await user.click(screen.getByTitle("Playback speed"));
    await user.click(await screen.findByRole("menuitem", { name: "Normal" }));
    expect(screen.getByTitle("Playback speed")).toHaveTextContent("1x");
  });

  it("follows a speed changed from the video's own menu", async () => {
    mount();
    await act(async () => {
      video().playbackRate = 2;
      video().dispatchEvent(new Event("ratechange"));
    });

    expect(screen.getByTitle("Playback speed")).toHaveTextContent("2x");
  });

  it("lists the subtitles that have a file, and switches between them", async () => {
    serveTracks();
    const user = userEvent.setup();
    mount();

    const button = await screen.findByTitle("Subtitles");
    expect(button).toHaveTextContent("Subtitles off");
    expect(video().querySelectorAll("track")).toHaveLength(2);

    await user.click(button);
    await user.click(await screen.findByRole("menuitem", { name: "Vietnamese" }));
    expect(textList(video()).items.map((track) => track.mode)).toEqual(["disabled", "showing"]);
    expect(screen.getByTitle("Subtitles")).toHaveTextContent("Vietnamese");

    await user.click(screen.getByTitle("Subtitles"));
    await user.click(await screen.findByRole("menuitem", { name: "Off" }));
    expect(textList(video()).items.map((track) => track.mode)).toEqual(["disabled", "disabled"]);
  });

  it("shows a subtitle the browser turned on by itself", async () => {
    serveTracks();
    mount();
    await screen.findByTitle("Subtitles");

    await act(async () => {
      textList(video()).items[0]!.mode = "showing";
      textList(video()).dispatchEvent(new Event("change"));
    });

    expect(screen.getByTitle("Subtitles")).toHaveTextContent("English");
  });

  it("keeps working when the tracks cannot be loaded", async () => {
    vi.mocked(api.get).mockRejectedValue(new Error("down"));
    mount();

    await waitFor(() => expect(api.get).toHaveBeenCalled());
    expect(screen.getByTitle("Playback speed")).toBeInTheDocument();
  });

  it("offers audio tracks the browser can switch between", async () => {
    pendingAudio = [
      { mode: "", label: "  ", language: "en", enabled: true },
      { mode: "", label: "Commentary", enabled: false },
      { mode: "", enabled: false },
    ];
    serveTracks([], [{ id: "a3", kind: "audio", label: "Third from server", language: null, src: null, is_default: false }]);
    const user = userEvent.setup();
    mount();

    await act(async () => {
      video().dispatchEvent(new Event("loadedmetadata"));
    });
    const button = await screen.findByTitle("Audio track");
    expect(button).toHaveTextContent("Third from server");

    await user.click(button);
    expect(await screen.findByRole("menuitem", { name: "Commentary" })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "Audio 3" })).toBeInTheDocument();
    await user.click(screen.getByRole("menuitem", { name: "Commentary" }));

    expect(audioList(video())!.items.map((track) => track.enabled)).toEqual([false, true, false]);
    expect(screen.getByTitle("Audio track")).toHaveTextContent("Commentary");
  });

  it("does not offer an audio choice when there is only one track", async () => {
    pendingAudio = [{ mode: "", label: "Only", enabled: true }];
    mount();
    await act(async () => {
      video().dispatchEvent(new Event("loadedmetadata"));
    });

    expect(screen.queryByTitle("Audio track")).toBeNull();
  });

  it("puts the track controls in the header when asked", async () => {
    const host = document.createElement("div");
    document.body.appendChild(host);
    mount({ toolbarContainer: host });

    expect(within(host).getByTitle("Playback speed")).toBeInTheDocument();
    expect(document.querySelector(".flex.shrink-0.flex-wrap")).toBeNull();
    host.remove();
  });

  it("toggles playback with Space anywhere in the preview, but not from a button or the video", async () => {
    mount();
    const space = (target: Element) =>
      target.dispatchEvent(new KeyboardEvent("keydown", { code: "Space", key: " ", bubbles: true, cancelable: true }));

    Object.defineProperty(video(), "paused", { configurable: true, value: true });
    space(document.body);
    expect(video().play).toHaveBeenCalled();

    Object.defineProperty(video(), "paused", { configurable: true, value: false });
    space(document.body);
    expect(video().pause).toHaveBeenCalled();

    const calls = vi.mocked(video().pause).mock.calls.length + vi.mocked(video().play).mock.calls.length;
    space(video());
    space(screen.getByTitle("Playback speed"));
    const input = document.body.appendChild(document.createElement("input"));
    space(input);
    const editable = document.body.appendChild(document.createElement("div"));
    Object.defineProperty(editable, "isContentEditable", { value: true });
    space(editable);
    fireEvent.keyDown(document.body, { key: "a" });
    expect(vi.mocked(video().pause).mock.calls.length + vi.mocked(video().play).mock.calls.length).toBe(calls);
  });

  it("stops playback for good when it is removed", () => {
    const { unmount } = mount();
    const element = video();

    unmount();

    expect(element.pause).toHaveBeenCalled();
    expect(element.load).toHaveBeenCalled();
  });

  it("leaves playback running when the video is floating in Picture-in-Picture", () => {
    const { unmount } = mount();
    const element = video();
    Object.defineProperty(document, "pictureInPictureElement", { configurable: true, value: element });
    vi.mocked(element.pause).mockClear();

    unmount();

    expect(element.pause).not.toHaveBeenCalled();
  });
});

type PipWindow = ReturnType<typeof fakePipWindow>;

function fakePipWindow() {
  const doc = document.implementation.createHTMLDocument("pip");
  const listeners = new Map<string, ((event: Event) => void)[]>();
  return {
    document: doc,
    innerWidth: 240,
    innerHeight: 100,
    resizeTo: vi.fn(),
    addEventListener: vi.fn((type: string, fn: (event: Event) => void) => {
      listeners.set(type, [...(listeners.get(type) ?? []), fn]);
    }),
    fire(type: string) {
      for (const fn of listeners.get(type) ?? []) fn(new Event(type));
      listeners.delete(type);
    },
    fireKeep(type: string) {
      for (const fn of listeners.get(type) ?? []) fn(new Event(type));
    },
  };
}

function installDocumentPip(pipWindow: PipWindow | Error) {
  const requestWindow = vi.fn(async () => {
    if (pipWindow instanceof Error) throw pipWindow;
    return pipWindow as unknown as Window;
  });
  (window as unknown as { documentPictureInPicture: unknown }).documentPictureInPicture = { requestWindow };
  return requestWindow;
}

describe("VideoAttachmentPreview in Picture-in-Picture", () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
  });

  it("moves the video into a floating window, closes the modal, and hands the playback back on back-to-tab", async () => {
    const pip = fakePipWindow();
    const requestWindow = installDocumentPip(pip);
    const entered = vi.fn();
    const reopened = vi.fn();
    window.addEventListener("wikihub:open-attachment-modal", reopened);
    serveTracks();
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const first = mount({ onEnterPictureInPicture: entered });
    await screen.findByTitle("Subtitles");
    expect(video()).toHaveAttribute("disablepictureinpicture");
    const element = video();
    Object.defineProperty(element, "videoWidth", { configurable: true, value: 1920 });
    Object.defineProperty(element, "videoHeight", { configurable: true, value: 1080 });
    element.currentTime = 12;
    element.playbackRate = 1.25;
    element.muted = true;
    Object.defineProperty(element, "paused", { configurable: true, value: false });
    textList(element).items[1]!.mode = "showing";
    // One stylesheet that can be read, one that cannot (with and without an address).
    Object.defineProperty(document, "styleSheets", {
      configurable: true,
      value: [
        { cssRules: [{ cssText: "a { color: red }" }] },
        {
          get cssRules(): never {
            throw new Error("cross-origin");
          },
          href: "https://cdn.example.test/x.css",
        },
        {
          get cssRules(): never {
            throw new Error("cross-origin");
          },
          href: null,
        },
      ],
    });

    await user.click(screen.getByTitle("Picture in picture"));

    await waitFor(() => expect(entered).toHaveBeenCalled());
    expect(requestWindow).toHaveBeenCalledWith({ width: 240, height: 135 });
    expect(pip.document.body.contains(element)).toBe(true);
    expect(pip.document.head.querySelectorAll("style")).toHaveLength(1);
    // The window has its own document, so jest-dom's element check does not apply to it.
    expect(pip.document.head.querySelector('link[rel="stylesheet"]')?.getAttribute("href")).toBe(
      "https://cdn.example.test/x.css",
    );
    expect(pip.resizeTo).toHaveBeenCalled();

    // The window is resized by hand; the user clicks into it; resizing is refused once.
    pip.innerWidth = 480;
    pip.innerHeight = 270;
    pip.fireKeep("resize");
    expect(element.style.width).toBe("480px");
    pip.resizeTo.mockImplementationOnce(() => {
      throw new Error("needs a gesture");
    });
    pip.fire("click");

    // The modal is unmounted by the caller; the floating video must keep going.
    first.unmount();
    expect(element.pause).not.toHaveBeenCalled();

    // Back to tab: the page never regains focus.
    pip.fire("pagehide");
    await act(async () => {
      vi.advanceTimersByTime(301);
    });
    expect(reopened).toHaveBeenCalled();
    expect(element.pause).toHaveBeenCalled();
    expect(element.load).toHaveBeenCalled();

    // The reopened preview resumes exactly where the floating video was.
    mount();
    Object.defineProperty(video(), "readyState", { configurable: true, value: 1 });
    await act(async () => {
      vi.advanceTimersByTime(5);
    });
    await waitFor(() => expect(video().play).toHaveBeenCalled());
    expect(video().currentTime).toBe(12);
    expect(video().playbackRate).toBe(1.25);
    expect(video().muted).toBe(true);
    window.removeEventListener("wikihub:open-attachment-modal", reopened);
    Reflect.deleteProperty(document, "styleSheets");
  });

  it("does not resume after the floating window's own close button", async () => {
    const pip = fakePipWindow();
    installDocumentPip(pip);
    const reopened = vi.fn();
    window.addEventListener("wikihub:open-attachment-modal", reopened);
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const first = mount();
    await user.click(screen.getByTitle("Picture in picture"));
    await waitFor(() => expect(pip.addEventListener).toHaveBeenCalled());
    first.unmount();

    // The window's own close hands this page its focus back.
    pip.fire("pagehide");
    window.dispatchEvent(new Event("focus"));
    await act(async () => {
      vi.advanceTimersByTime(301);
    });

    expect(reopened).not.toHaveBeenCalled();
    window.removeEventListener("wikihub:open-attachment-modal", reopened);
  });

  it("waits for metadata before resuming a video that has not loaded yet", async () => {
    const pip = fakePipWindow();
    installDocumentPip(pip);
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const first = mount();
    await user.click(screen.getByTitle("Picture in picture"));
    await waitFor(() => expect(pip.addEventListener).toHaveBeenCalled());
    first.unmount();
    pip.fire("pagehide");
    await act(async () => {
      vi.advanceTimersByTime(301);
    });

    mount();
    await act(async () => {
      vi.advanceTimersByTime(5);
    });
    expect(video().play).not.toHaveBeenCalled();
    await act(async () => {
      video().dispatchEvent(new Event("loadedmetadata"));
    });
    expect(video().currentTime).toBe(0);
  });

  it("restores the video when the floating window cannot be opened", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    installDocumentPip(new Error("denied"));
    const entered = vi.fn();
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const { unmount } = mount({ onEnterPictureInPicture: entered });
    const element = video();
    element.style.cssText = "color: red;";

    await user.click(screen.getByTitle("Picture in picture"));

    await waitFor(() => expect(error).toHaveBeenCalled());
    expect(element.style.cssText).toBe("color: red;");
    expect(entered).not.toHaveBeenCalled();
    unmount();
    expect(element.pause).toHaveBeenCalled();
  });

  it("does nothing when the page has lost its floating-window support", async () => {
    const pip = fakePipWindow();
    installDocumentPip(pip);
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    mount();
    const button = screen.getByTitle("Picture in picture");
    delete (window as unknown as { documentPictureInPicture?: unknown }).documentPictureInPicture;

    await user.click(button);

    expect(pip.addEventListener).not.toHaveBeenCalled();
  });

  it("uses the browser's own Picture-in-Picture where the floating window is not available", async () => {
    const reopened = vi.fn();
    window.addEventListener("wikihub:open-attachment-modal", reopened);
    const entered = vi.fn();
    mount({ onEnterPictureInPicture: entered });
    expect(video()).not.toHaveAttribute("disablepictureinpicture");
    expect(screen.queryByTitle("Picture in picture")).toBeNull();

    await act(async () => {
      video().dispatchEvent(new Event("enterpictureinpicture"));
    });
    expect(entered).toHaveBeenCalled();
    await act(async () => {
      video().dispatchEvent(new Event("leavepictureinpicture"));
      vi.advanceTimersByTime(301);
    });

    expect(reopened).toHaveBeenCalled();
    expect(video().pause).toHaveBeenCalled();
    window.removeEventListener("wikihub:open-attachment-modal", reopened);
  });

  it("does not bring the preview back when leaving the browser's Picture-in-Picture returns focus here", async () => {
    const reopened = vi.fn();
    window.addEventListener("wikihub:open-attachment-modal", reopened);
    mount();

    await act(async () => {
      video().dispatchEvent(new Event("enterpictureinpicture"));
    });
    await act(async () => {
      video().dispatchEvent(new Event("leavepictureinpicture"));
      window.dispatchEvent(new Event("focus"));
      vi.advanceTimersByTime(301);
    });

    expect(reopened).not.toHaveBeenCalled();
    expect(video().pause).toHaveBeenCalled();
    window.removeEventListener("wikihub:open-attachment-modal", reopened);
  });

  it("supports keyboard seek, mute, volume and play/pause shortcuts and NAS compat fallback", async () => {
    render(
      <VideoAttachmentPreview
        contentUrl="/nas/demo.mkv"
        contentType="video/x-matroska"
        filename="demo.mkv"
        mediaTracksUrl={null}
        compatUrl="/nas/demo.mkv?compat=true"
      />,
    );

    expect(api.get).not.toHaveBeenCalled();
    const el = video();
    // video/x-matroska is omitted on <source> so Chromium uses the server's Content-Type.
    expect(el.querySelector("source")).toHaveAttribute("src", "/nas/demo.mkv");
    expect(el.querySelector("source")).not.toHaveAttribute("type");

    Object.defineProperty(el, "duration", { configurable: true, value: 120 });
    el.currentTime = 20;
    el.volume = 0.5;
    el.muted = false;

    fireEvent.keyDown(document, { key: "ArrowRight" });
    expect(el.currentTime).toBe(25);

    fireEvent.keyDown(document, { key: "ArrowLeft" });
    expect(el.currentTime).toBe(20);

    fireEvent.keyDown(document, { key: "l" });
    expect(el.currentTime).toBe(30);

    fireEvent.keyDown(document, { key: "j" });
    expect(el.currentTime).toBe(20);

    fireEvent.keyDown(document, { key: "ArrowUp" });
    expect(el.volume).toBeCloseTo(0.55);

    fireEvent.keyDown(document, { key: "ArrowDown" });
    expect(el.volume).toBeCloseTo(0.5);

    fireEvent.keyDown(document, { key: "m" });
    expect(el.muted).toBe(true);

    fireEvent.keyDown(document, { key: "k" });
    expect(el.play).toHaveBeenCalled();

    // Media load error switches once to the browser-compatible MP4 fallback.
    fireEvent.error(el.querySelector("source")!);
    await waitFor(() => {
      expect(video().querySelector("source")).toHaveAttribute("src", "/nas/demo.mkv?compat=true");
      expect(video().querySelector("source")).toHaveAttribute("type", "video/mp4");
    });

    // The fallback plays in a new element; the shortcuts and menus follow it.
    const next = video();
    expect(next).not.toBe(el);
    Object.defineProperty(next, "duration", { configurable: true, value: 120 });
    next.currentTime = 50;
    fireEvent.keyDown(document, { key: "ArrowRight" });
    expect(next.currentTime).toBe(55);
    expect(el.currentTime).toBe(20);
    next.playbackRate = 1.5;
    fireEvent(next, new Event("ratechange"));
    expect(await screen.findByText("1.5x")).toBeInTheDocument();
  });

  it("enables the converted WebVTT <track> element even when Chromium inserts an in-band MKV track at index 0", async () => {
    const user = userEvent.setup();
    serveTracks([
      {
        id: "embedded:2",
        kind: "subtitle",
        label: "namhohe (vie)",
        language: "vie",
        src: "/api/v1/nas/items/1/subtitle-track?stream=2",
        is_default: false,
      },
    ]);
    // Simulate Chromium exposing an in-band MKV track at textTracks[0] and our
    // <track> element's TextTrack at textTracks[1].
    pendingTextTracks = 2;
    mount();

    const button = await screen.findByTitle("Subtitles");
    const trackEl = video().querySelector("track[data-track-id='embedded:2']") as HTMLTrackElement;
    expect(trackEl).not.toBeNull();
    Object.defineProperty(trackEl, "track", {
      configurable: true,
      get: () => video().textTracks[1],
    });
    Object.defineProperty(trackEl, "readyState", { configurable: true, value: 2 });

    await user.click(button);
    await user.click(await screen.findByRole("menuitem", { name: "namhohe (vie)" }));

    expect(video().textTracks[0].mode).toBe("disabled");
    expect(video().textTracks[1].mode).toBe("showing");
    expect(button).toHaveTextContent("namhohe (vie)");
  });
});

/** Gives a rendered `<track>` its own TextTrack, which jsdom does not. */
function attachTextTrack(id: string, index: number, readyState = 0) {
  const element = video().querySelector(`track[data-track-id="${id}"]`) as HTMLTrackElement;
  Object.defineProperty(element, "track", { configurable: true, get: () => video().textTracks[index] });
  Object.defineProperty(element, "readyState", { configurable: true, value: readyState });
  return element;
}

describe("VideoAttachmentPreview tracks, keys and playback errors", () => {
  it("turns off a track the browser finds inside the file, and shows ours", async () => {
    pendingTextTracks = 3;
    serveTracks();
    mount();
    await screen.findByTitle("Subtitles");
    attachTextTrack("s1", 1);
    attachTextTrack("s2", 2);
    const list = textList(video());

    await act(async () => {
      list.items[0]!.mode = "showing";
      list.items[2]!.mode = "showing";
      list.dispatchEvent(new Event("addtrack"));
      list.dispatchEvent(new Event("change"));
    });
    expect(list.items.map((track) => track.mode)).toEqual(["disabled", "disabled", "showing"]);
    expect(screen.getByTitle("Subtitles")).toHaveTextContent("Vietnamese");

    await act(async () => {
      list.items[2]!.mode = "disabled";
      list.dispatchEvent(new Event("change"));
    });
    expect(screen.getByTitle("Subtitles")).toHaveTextContent("Subtitles off");
  });

  it("shows progress while a chosen subtitle file is still loading", async () => {
    serveTracks();
    const user = userEvent.setup();
    mount();
    await screen.findByTitle("Subtitles");
    attachTextTrack("s1", 0, 2);
    attachTextTrack("s2", 1);
    const busy = () => screen.getByTitle("Subtitles").querySelector(".animate-spin");

    await user.click(screen.getByTitle("Subtitles"));
    await user.click(await screen.findByRole("menuitem", { name: "Vietnamese" }));
    expect(busy()).not.toBeNull();
    expect(screen.getByTitle("Subtitles")).toHaveTextContent("Vietnamese");

    // This one is there already.
    await user.click(screen.getByTitle("Subtitles"));
    await user.click(await screen.findByRole("menuitem", { name: "English" }));
    expect(busy()).toBeNull();
    expect(screen.getByTitle("Subtitles")).toHaveTextContent("English");
  });

  it.each(["load", "error"])(
    "stops showing progress on the subtitle file's %s, but only for the chosen one",
    async (settled) => {
      serveTracks();
      const user = userEvent.setup();
      mount();
      await screen.findByTitle("Subtitles");
      attachTextTrack("s1", 0);
      attachTextTrack("s2", 1);
      const busy = () => screen.getByTitle("Subtitles").querySelector(".animate-spin");
      const track = (id: string) =>
        document.querySelector<HTMLTrackElement>(`track[data-track-id="${id}"]`)!;

      await user.click(screen.getByTitle("Subtitles"));
      await user.click(await screen.findByRole("menuitem", { name: "Vietnamese" }));
      const chosen = ["s1", "s2"].find((id) => track(id).label === "Vietnamese")!;
      const other = chosen === "s1" ? "s2" : "s1";

      fireEvent(track(other), new Event(settled));
      expect(busy()).not.toBeNull();
      fireEvent(track(chosen), new Event(settled));
      expect(busy()).toBeNull();
    },
  );

  it("asks for no tracks when it does not know where they are", () => {
    mount({ attachmentId: undefined });
    expect(api.get).not.toHaveBeenCalled();
    expect(video()).toBeInTheDocument();
  });

  it("pauses with K, and jumps with the number keys", () => {
    mount();
    const element = video();
    Object.defineProperty(element, "paused", { configurable: true, value: false });
    fireEvent.keyDown(document.body, { key: "k" });
    expect(element.pause).toHaveBeenCalledTimes(1);

    element.currentTime = 3;
    fireEvent.keyDown(document.body, { key: "7" });
    expect(element.currentTime).toBe(3); // The length is not known yet.
    Object.defineProperty(element, "duration", { configurable: true, value: 200 });
    fireEvent.keyDown(document.body, { key: "7" });
    expect(element.currentTime).toBe(140);
    fireEvent.keyDown(document.body, { key: "1", ctrlKey: true });
    fireEvent.keyDown(screen.getByTitle("Playback speed"), { key: "1" });
    expect(element.currentTime).toBe(140);
  });

  it("enters and leaves full screen with F, even when the browser refuses", async () => {
    mount();
    const request = vi.fn().mockRejectedValue(new Error("refused"));
    const exit = vi.fn().mockRejectedValue(new Error("refused"));
    Object.defineProperty(video(), "requestFullscreen", { configurable: true, value: request });
    Object.defineProperty(document, "exitFullscreen", { configurable: true, value: exit });
    try {
      await act(async () => {
        fireEvent.keyDown(document.body, { key: "f" });
      });
      expect(request).toHaveBeenCalledTimes(1);
      expect(exit).not.toHaveBeenCalled();

      Object.defineProperty(document, "fullscreenElement", { configurable: true, value: video() });
      await act(async () => {
        fireEvent.keyDown(document.body, { key: "F" });
      });
      expect(exit).toHaveBeenCalledTimes(1);
      expect(request).toHaveBeenCalledTimes(1);
    } finally {
      Reflect.deleteProperty(document, "exitFullscreen");
      Reflect.deleteProperty(document, "fullscreenElement");
    }
  });

  it("explains a video that will not play, and offers another try and the download", async () => {
    const user = userEvent.setup();
    mount({
      attachmentId: undefined,
      contentUrl: "/nas/a.avi",
      filename: "a.avi",
      compatUrl: "/nas/a.avi?compat=true",
      startInCompat: true,
      downloadUrl: "/nas/a.avi?download=true",
    });
    expect(video().querySelector("source")).toHaveAttribute("src", "/nas/a.avi?compat=true");
    expect(screen.getByText("Preparing video for browser playback…")).toBeInTheDocument();

    fireEvent.error(video());
    expect(screen.getByText("Could not play this video in the browser")).toBeInTheDocument();
    expect(document.querySelector("video")).toBeNull();
    const download = screen.getByRole("link", { name: "Download" });
    expect(download).toHaveAttribute("href", "/nas/a.avi?download=true");
    expect(download).toHaveAttribute("download", "a.avi");

    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(video().querySelector("source")).toHaveAttribute("src", "/nas/a.avi?compat=true");
    expect(screen.getByText("Preparing video for browser playback…")).toBeInTheDocument();
    fireEvent.canPlay(video());
    expect(screen.queryByText("Preparing video for browser playback…")).toBeNull();
  });

  it("offers no download of a failed video to view-only readers", () => {
    mount({ attachmentId: undefined, compatUrl: "/c", startInCompat: true, disableDownload: true });
    expect(video()).toHaveAttribute("controlslist", "nodownload");
    fireEvent.error(video());
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Download" })).toBeNull();
  });
});

describe("VideoAttachmentPreview when parts of it are missing", () => {
  it("is drawn on the server without the floating-window button", () => {
    installDocumentPip(fakePipWindow());
    vi.stubGlobal("window", undefined);
    try {
      const html = renderToString(
        <VideoAttachmentPreview contentUrl="/v.mp4" contentType="video/mp4" filename="demo.mp4" />,
      );
      expect(html).toContain('aria-label="Preview video: demo.mp4"');
      expect(html).not.toContain("Picture in picture");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("names no subtitle for a showing track that is not one of ours", async () => {
    pendingTextTracks = 3;
    serveTracks([
      SUBTITLE_TRACKS[0]!,
      { ...SUBTITLE_TRACKS[1]!, language: null },
    ] as typeof SUBTITLE_TRACKS);
    mount();
    await screen.findByTitle("Subtitles");
    const elements = video().querySelectorAll("track");
    expect(elements[0]).toHaveAttribute("srclang", "en");
    expect(elements[1]).not.toHaveAttribute("srclang");
    const list = textList(video());

    await act(async () => {
      list.items[0]!.mode = "showing";
      list.dispatchEvent(new Event("change"));
    });
    expect(screen.getByTitle("Subtitles")).toHaveTextContent("English");
    await act(async () => {
      list.items[0]!.mode = "disabled";
      list.items[2]!.mode = "showing";
      list.dispatchEvent(new Event("change"));
    });
    expect(screen.getByTitle("Subtitles")).toHaveTextContent("Subtitles off");
  });

  it("offers the audio tracks even when none of them is playing", async () => {
    pendingAudio = [
      { mode: "", label: "Main", enabled: false },
      { mode: "", label: "Commentary", enabled: false },
    ];
    mount();

    expect((await screen.findByTitle("Audio track")).textContent).toBe("Audio");
  });

  it("seeks before the length of the video is known, but not to before its start", () => {
    mount();
    expect(video().duration).toBeNaN();

    fireEvent.keyDown(document.body, { key: "ArrowRight" });
    expect(video().currentTime).toBe(5);
    fireEvent.keyDown(document.body, { key: "j" });
    expect(video().currentTime).toBe(0);
  });

  it("keeps the explanation when the address changes, and plays the new one on another try", async () => {
    const props = { attachmentId: undefined, compatUrl: "/a?compat=true", startInCompat: true };
    const { rerender } = mount({ ...props, contentUrl: "/a" });
    fireEvent.error(video());
    expect(screen.getByText("Could not play this video in the browser")).toBeInTheDocument();

    rerender(
      <VideoAttachmentPreview {...props} contentUrl="/b" compatUrl="/b?compat=true" filename="demo.mp4" />,
    );
    expect(screen.getByText("Could not play this video in the browser")).toBeInTheDocument();
    expect(document.querySelector("video")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(video().querySelector("source")).toHaveAttribute("src", "/b?compat=true");
    video().playbackRate = 2;
    fireEvent(video(), new Event("ratechange"));
    expect(screen.getByTitle("Playback speed")).toHaveTextContent("2x");
    fireEvent.keyDown(document.body, { key: "ArrowRight" });
    expect(video().currentTime).toBe(5);
  });

  it("has nothing to resume when the reopened video fails before its tracks arrive", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const pip = fakePipWindow();
    installDocumentPip(pip);
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const first = mount();
    Object.defineProperty(video(), "paused", { configurable: true, value: false });
    await user.click(screen.getByTitle("Picture in picture"));
    await waitFor(() => expect(pip.addEventListener).toHaveBeenCalled());
    first.unmount();
    pip.fire("pagehide");
    await act(async () => {
      vi.advanceTimersByTime(301);
    });
    vi.mocked(HTMLMediaElement.prototype.play).mockClear();
    let arrive: (tracks: unknown) => void = () => {};
    vi.mocked(api.get).mockReturnValue(new Promise((resolve) => (arrive = resolve)));

    mount({ compatUrl: "/v.mp4?compat=true", startInCompat: true });
    fireEvent.error(video());
    await act(async () => {
      vi.advanceTimersByTime(5);
    });
    await act(async () => arrive({ subtitles: SUBTITLE_TRACKS, audio: [] }));

    expect(screen.getByText("Could not play this video in the browser")).toBeInTheDocument();
    expect(HTMLMediaElement.prototype.play).not.toHaveBeenCalled();
    // The tracks are there for the next try.
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(video().querySelectorAll("track")).toHaveLength(2);
    expect(screen.getByTitle("Subtitles")).toHaveTextContent("Subtitles off");
  });
});
