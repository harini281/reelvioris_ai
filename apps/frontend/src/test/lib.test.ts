import { describe, expect, it } from "vitest";
import { passwordStrength } from "@/lib/password";
import { safeNext } from "@/auth/guards";
import { statusInfo, weeklyActivity, projectSeconds } from "@/lib/projects";
import { classicUrl, duration } from "@/lib/format";
import type { ProjectRecord } from "@/types/api";

describe("password rules match the server", () => {
  it.each([
    ["short1A!", "Use at least 10 characters."],
    ["alllowercaseletters", "Mix at least three of: lowercase, uppercase, numbers, symbols."],
    ["1234567890", "This password is too common."],
  ])("%s", (pw, msg) => expect(passwordStrength(pw).problems).toContain(msg));

  it("rejects the email name inside the password", () => {
    expect(passwordStrength("Harini-Secure-99", "harini@example.com").problems).toContain("Do not include your email name in the password.");
  });

  it("accepts a strong passphrase", () => {
    const s = passwordStrength("Str0ng-Passphrase!", "h@example.com");
    expect(s.problems).toEqual([]);
    expect(s.score).toBeGreaterThanOrEqual(3);
  });
});

describe("safeNext only allows redirects inside the app", () => {
  it.each([
    [null, "/workspace"],
    ["/workspace?x=1", "/workspace?x=1"],
    ["https://evil.example", "/workspace"],
    ["//evil.example", "/workspace"],
    ["/\\evil.example", "/workspace"],
    ["javascript:alert(1)", "/workspace"],
  ])("%s -> %s", (input, out) => expect(safeNext(input)).toBe(out));
});

describe("project helpers", () => {
  const rec = (data: Partial<ProjectRecord["data"]>, updated = "2026-12-01T00:00:00"): ProjectRecord => ({ id: "x", rev: 1, updated_at: updated, data: { id: "x", ...data } as ProjectRecord["data"] });

  it("maps statuses to labels", () => {
    expect(statusInfo("PUBLISHED")).toEqual({ label: "Published", tone: "mint" });
    expect(statusInfo("RENDERING").label).toBe("In production");
    expect(statusInfo(undefined).label).toBe("Draft");
  });

  it("measures length from the last scene", () => {
    expect(projectSeconds(rec({ scenes: [{ name: "Hook", start: 0, end: 5, narration: "", visual: "" }, { name: "Ending", start: 5, end: 42, narration: "", visual: "" }] }))).toBe(42);
    expect(projectSeconds(rec({ dur: 30 }))).toBe(30);
  });

  it("counts projects per week from their creation time", () => {
    const now = Date.UTC(2026, 11, 13);
    const pts = weeklyActivity([rec({ created: now - 1e3 }), rec({ created: now - 2e3 }), rec({ created: now - 10 * 864e5 })], 4, now);
    expect(pts.map((p) => p.count)).toEqual([0, 0, 1, 2]);
  });

  it("formats durations and classic links", () => {
    expect(duration(42)).toBe("42s");
    expect(duration(95)).toBe("1m 35s");
    expect(classicUrl("editor", "a b")).toBe("/?project=a%20b#editor");
  });
});

describe("one-time URL tokens", () => {
  it("strips the token from the URL and still returns it on a second read", async () => {
    history.replaceState(null, "", "/app/verify-email?token=abc&x=1");
    const { takeUrlToken } = await import("@/pages/auth/tokenParam");
    expect(takeUrlToken()).toBe("abc");
    expect(location.search).toBe("?x=1");
    expect(takeUrlToken()).toBe("abc");
  });
});
