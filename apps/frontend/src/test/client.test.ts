import { describe, expect, it, vi, beforeEach } from "vitest";
import { ApiError, onUnauthorized, request } from "@/api/client";

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

describe("api client", () => {
  beforeEach(() => vi.restoreAllMocks());

  it("sends cookies and no CSRF header on GET", async () => {
    const f = vi.spyOn(globalThis, "fetch").mockResolvedValue(json(200, { ok: true }));
    await request("/api/v1/health");
    const [, init] = f.mock.calls[0];
    expect(init?.credentials).toBe("same-origin");
    expect((init?.headers as Record<string, string>)["X-CSRF-Token"]).toBeUndefined();
  });

  it("sends the rf_csrf cookie value as X-CSRF-Token on unsafe methods", async () => {
    document.cookie = "rf_csrf=abc123; path=/";
    const f = vi.spyOn(globalThis, "fetch").mockResolvedValue(json(200, {}));
    await request("/api/v1/auth/logout", { method: "POST" });
    expect((f.mock.calls[0][1]?.headers as Record<string, string>)["X-CSRF-Token"]).toBe("abc123");
  });

  it("fetches a CSRF cookie first when there is none", async () => {
    const f = vi.spyOn(globalThis, "fetch").mockImplementation(async (url) => {
      if (String(url).endsWith("/auth/csrf")) document.cookie = "rf_csrf=fresh; path=/";
      return json(200, {});
    });
    await request("/api/v1/auth/login", { method: "POST", body: { email: "a" } });
    expect(String(f.mock.calls[0][0])).toBe("/api/v1/auth/csrf");
    expect((f.mock.calls[1][1]?.headers as Record<string, string>)["X-CSRF-Token"]).toBe("fresh");
    expect(f.mock.calls[1][1]?.body).toBe(JSON.stringify({ email: "a" }));
  });

  it("turns server errors into ApiError with code, message and extra fields", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(json(422, { detail: { code: "weak_password", message: "Use at least 10 characters.", problems: ["x"] } }));
    document.cookie = "rf_csrf=t; path=/";
    const e = await request("/api/v1/auth/register", { method: "POST", body: {} }).catch((x) => x);
    expect(e).toBeInstanceOf(ApiError);
    expect(e).toMatchObject({ status: 422, code: "weak_password", message: "Use at least 10 characters.", extra: { problems: ["x"] } });
  });

  it("reports a network failure clearly", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new TypeError("Failed to fetch"));
    const e = await request("/api/v1/projects").catch((x) => x);
    expect(e).toMatchObject({ status: 0, code: "network" });
  });

  it("notifies listeners on 401 outside auth endpoints only", async () => {
    const fn = vi.fn();
    const off = onUnauthorized(fn);
    vi.spyOn(globalThis, "fetch").mockResolvedValue(json(401, { detail: { code: "not_signed_in", message: "Sign in" } }));
    await request("/api/v1/auth/me").catch(() => {});
    expect(fn).not.toHaveBeenCalled();
    await request("/api/v1/projects").catch(() => {});
    expect(fn).toHaveBeenCalledTimes(1);
    off();
  });
});
