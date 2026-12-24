import { afterEach, describe, expect, it, vi } from "vitest";

import { buildContentSecurityPolicy, currentCspNonce, officeFrameSource } from "@/lib/csp";

describe("content security policy", () => {
  afterEach(() => {
    document.head.innerHTML = "";
  });

  it("lets the ONLYOFFICE frame in, on any host when it is configured as localhost", () => {
    expect(officeFrameSource("https://office.example.com/path")).toBe("https://office.example.com");
    expect(officeFrameSource("http://localhost:8080")).toBe("http://*:8080");
    expect(officeFrameSource("https://127.0.0.1")).toBe("https://*:443");
    expect(officeFrameSource("http://localhost")).toBe("http://*:80");
  });

  it("ignores an office address that is missing or not a web address", () => {
    expect(officeFrameSource(undefined)).toBeNull();
    expect(officeFrameSource("")).toBeNull();
    expect(officeFrameSource("javascript:alert(1)")).toBeNull();
  });

  it("allows eval only in development", () => {
    expect(buildContentSecurityPolicy({ nonce: "n" })).not.toContain("'unsafe-eval'");
    expect(buildContentSecurityPolicy({ nonce: "n", isDev: true })).toContain("'unsafe-eval'");
    expect(buildContentSecurityPolicy({ nonce: "n" })).toContain("frame-src 'self' blob:;");
  });

  it("finds the nonce the page was served with", () => {
    expect(currentCspNonce()).toBeUndefined();
    const script = document.createElement("script");
    script.setAttribute("nonce", "abc");
    script.nonce = "abc";
    document.head.append(script);
    expect(currentCspNonce()).toBe("abc");
  });
});

describe("the nonce of this page", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("is unknown on the server, where there is no page yet", () => {
    vi.stubGlobal("document", undefined);
    expect(currentCspNonce()).toBeUndefined();
  });
});
