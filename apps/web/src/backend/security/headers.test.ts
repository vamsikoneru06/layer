import { describe, expect, it } from "vitest";
import { buildCsp, createNonce, securityHeaders } from "./headers";

describe("buildCsp", () => {
  it("locks scripts to the nonce and forbids framing and plugins", () => {
    const csp = buildCsp({ nonce: "abc123", isDevelopment: false });
    expect(csp).toContain("script-src 'self' 'nonce-abc123' 'strict-dynamic'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("upgrade-insecure-requests");
    expect(csp).not.toContain("unsafe-eval");
  });
  it("allows images from and uploads to the storage origins only", () => {
    const csp = buildCsp({ nonce: "n", isDevelopment: false, storageOrigins: ["https://proj.supabase.co", "https://proj.storage.supabase.co"] });
    expect(csp).toContain("img-src 'self' blob: data: https://proj.supabase.co https://proj.storage.supabase.co");
    expect(csp).toContain("media-src 'self' blob:;");
    expect(csp).toContain("connect-src 'self' https://proj.supabase.co https://proj.storage.supabase.co");
  });

  it("allows eval only in development (React refresh)", () => {
    expect(buildCsp({ nonce: "n", isDevelopment: true })).toContain("'unsafe-eval'");
  });

  it("allows no frames, workers only from this origin, and requires Trusted Types in production only", () => {
    const prod = buildCsp({ nonce: "n", isDevelopment: false });
    expect(prod).toContain("frame-src 'none'");
    expect(prod).toContain("worker-src 'self';");
    expect(prod).toContain("require-trusted-types-for 'script'");
    expect(buildCsp({ nonce: "n", isDevelopment: true })).not.toContain("require-trusted-types-for");
  });
});

describe("securityHeaders", () => {
  it("sets the spec's header set, with HSTS only in production", () => {
    const dev = securityHeaders({ csp: "x", isProduction: false });
    expect(dev).toMatchObject({
      "x-frame-options": "DENY",
      "x-content-type-options": "nosniff",
      "referrer-policy": "strict-origin-when-cross-origin",
      "cross-origin-opener-policy": "same-origin",
      "cross-origin-resource-policy": "same-origin",
      "x-permitted-cross-domain-policies": "none",
      "origin-agent-cluster": "?1",
    });
    for (const feature of ["camera", "microphone", "geolocation", "payment", "usb", "serial", "hid", "bluetooth", "browsing-topics"]) {
      expect(dev["permissions-policy"]).toContain(`${feature}=()`);
    }
    expect(dev["strict-transport-security"]).toBeUndefined();
    expect(securityHeaders({ csp: "x", isProduction: true })["strict-transport-security"]).toMatch(/max-age=63072000/);
  });
});

describe("createNonce", () => {
  it("is 128 random bits, base64", () => {
    const a = createNonce();
    expect(Buffer.from(a, "base64")).toHaveLength(16);
    expect(createNonce()).not.toBe(a);
  });
});
