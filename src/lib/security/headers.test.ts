import { describe, expect, it } from "vitest";
import { contentSecurityPolicy, securityHeaders } from "./headers";

const directive = (csp: string, name: string) => csp.split(";").map((d) => d.trim()).find((d) => d.startsWith(name + " ")) ?? "";

describe("contentSecurityPolicy", () => {
  it("only lets the shop's own scripts run and send data, and forbids framing", () => {
    const csp = contentSecurityPolicy({ env: { NEXT_PUBLIC_SITE_URL: "https://kemaljeans.ba" }, dev: false });
    expect(directive(csp, "script-src")).toBe("script-src 'self' 'unsafe-inline'");
    expect(directive(csp, "connect-src")).toBe("connect-src 'self'");
    expect(directive(csp, "default-src")).toBe("default-src 'self'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("form-action 'self'");
    expect(csp).toContain("upgrade-insecure-requests");
    expect(csp).not.toContain("unsafe-eval");
  });

  it("adds the analytics host only when analytics is switched on", () => {
    const csp = contentSecurityPolicy({ env: { NEXT_PUBLIC_PLAUSIBLE_DOMAIN: "kemaljeans.ba" }, dev: false });
    expect(directive(csp, "script-src")).toContain("https://plausible.io");
    expect(directive(csp, "connect-src")).toContain("https://plausible.io");
    const umami = contentSecurityPolicy({ env: { NEXT_PUBLIC_UMAMI_SRC: "https://stat.example.ba/script.js", NEXT_PUBLIC_UMAMI_ID: "x" }, dev: false });
    expect(directive(umami, "connect-src")).toBe("connect-src 'self' https://stat.example.ba");
  });

  it("allows photos from the S3 bucket when one is configured", () => {
    const csp = contentSecurityPolicy({ env: { S3_PUBLIC_URL: "https://cdn.example.ba/kj/" }, dev: false });
    expect(directive(csp, "img-src")).toContain("https://cdn.example.ba");
  });

  it("development keeps hot reload working (eval, websocket) and plain http", () => {
    const csp = contentSecurityPolicy({ env: {}, dev: true });
    expect(directive(csp, "script-src")).toContain("'unsafe-eval'");
    expect(directive(csp, "connect-src")).toContain("ws:");
    expect(csp).not.toContain("upgrade-insecure-requests");
    // a production build served over plain http (local e2e) must not upgrade its own requests
    expect(contentSecurityPolicy({ env: { NEXT_PUBLIC_SITE_URL: "http://localhost:3100" }, dev: false })).not.toContain("upgrade-insecure-requests");
  });

  it("a malformed env URL never breaks or widens the policy", () => {
    const csp = contentSecurityPolicy({ env: { S3_PUBLIC_URL: "not a url; script-src *" }, dev: false });
    expect(csp).not.toContain("*");
    expect(directive(csp, "img-src")).toBe("img-src 'self' data: blob:");
  });
});

describe("securityHeaders", () => {
  it("sends isolation and anti-sniffing headers, HSTS only in production", () => {
    const prod = Object.fromEntries(securityHeaders({ env: {}, dev: false }).map((h) => [h.key, h.value]));
    expect(prod["Cross-Origin-Opener-Policy"]).toBe("same-origin");
    expect(prod["X-Frame-Options"]).toBe("DENY");
    expect(prod["X-Content-Type-Options"]).toBe("nosniff");
    expect(prod["X-Permitted-Cross-Domain-Policies"]).toBe("none");
    expect(prod["Strict-Transport-Security"]).toMatch(/max-age=31536000/);
    const dev = Object.fromEntries(securityHeaders({ env: {}, dev: true }).map((h) => [h.key, h.value]));
    expect(dev["Strict-Transport-Security"]).toBeUndefined();
  });
});
