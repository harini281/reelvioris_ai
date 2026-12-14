import { describe, expect, it } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { routes } from "@/App";
import { ME, USER, mockApi, renderRoutes } from "./render";
import { createProject } from "@/lib/project";
import type { StoredProject } from "@/types/project";

const mk = (id: string, title: string, status: string, lang = "en", created = Date.now()): StoredProject => ({
  id, rev: 1, updated_at: "2026-12-13T10:00:00",
  data: { ...createProject({ prompt: title, dur: 30, lang: lang as "en", style: "mystery", visual: "cinematic", subStyle: "pop", music: "ambient" }), id, title, status, created },
});
const base = (list: StoredProject[], extra: Record<string, (b?: unknown) => [number, unknown]> = {}, user = USER, ai = false) => ({
  "GET /api/v1/health": () => [200, { service: "reelforge-api", ok: true }] as [number, unknown],
  "GET /api/v1/auth/me": () => [200, { ...ME(user), features: { ...ME(user).features, ai } }] as [number, unknown],
  "GET /api/v1/projects": () => [200, list] as [number, unknown],
  ...extra,
});

describe("My projects", () => {
  const list = [mk("a1", "Ocean mysteries", "PUBLISHED", "en", 3), mk("b2", "ශ්‍රී ලංකාවේ ස්ථාන", "CREATED", "si", 2), mk("c3", "Brain tricks", "READY_FOR_REVIEW", "en", 1)];

  it("filters by status and search, and sorts", async () => {
    mockApi(base(list));
    renderRoutes(routes, "/projects");
    const u = userEvent.setup();
    expect(await screen.findByRole("link", { name: "Ocean mysteries" })).toBeInTheDocument();
    await u.click(screen.getByRole("button", { name: /Published 1/ }));
    expect(screen.queryByRole("link", { name: "Brain tricks" })).not.toBeInTheDocument();
    await u.click(screen.getByRole("button", { name: /^All 3/ }));
    await u.type(screen.getByRole("searchbox", { name: "Search projects" }), "brain");
    expect(screen.getAllByRole("link", { name: /Brain tricks/ })).toHaveLength(1);
    expect(screen.queryByRole("link", { name: "Ocean mysteries" })).not.toBeInTheDocument();
    await u.clear(screen.getByRole("searchbox", { name: "Search projects" }));
    await u.selectOptions(screen.getByRole("combobox", { name: "Sort projects" }), "title");
    const titles = screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);
    expect(titles).toEqual(["Brain tricks", "Ocean mysteries", "ශ්‍රී ලංකාවේ ස්ථාන"]);
  });

  it("deletes after confirmation and can undo", async () => {
    let restored: unknown = null;
    const calls = mockApi(base(list, {
      "DELETE /api/v1/projects/a1": () => [200, { deleted: true }],
      "PUT /api/v1/projects/a1": (b) => { restored = b; return [200, { id: "a1", rev: 1, updated_at: "2026-12-14T00:00:00" }]; },
    }));
    renderRoutes(routes, "/projects");
    const u = userEvent.setup();
    await u.click(await screen.findByRole("button", { name: "Actions for Ocean mysteries" }));
    await u.click(screen.getByRole("menuitem", { name: "Delete" }));
    const dlg = screen.getByRole("dialog", { name: "Delete this project?" });
    await u.click(within(dlg).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(screen.queryByRole("link", { name: "Ocean mysteries" })).not.toBeInTheDocument());
    expect(calls.some((c) => c.method === "DELETE")).toBe(true);
    await u.click(await screen.findByRole("button", { name: "Undo" }));
    await screen.findByRole("link", { name: "Ocean mysteries" });
    expect(restored).toMatchObject({ rev: 0, data: { id: "a1", title: "Ocean mysteries" } });
  });

  it("renames through the API with the current revision", async () => {
    const calls = mockApi(base(list, { "PUT /api/v1/projects/c3": () => [200, { id: "c3", rev: 2, updated_at: "2026-12-14T00:00:00" }] }));
    renderRoutes(routes, "/projects");
    const u = userEvent.setup();
    await u.click(await screen.findByRole("button", { name: "Actions for Brain tricks" }));
    await u.click(screen.getByRole("menuitem", { name: "Rename" }));
    const input = screen.getByLabelText("Title");
    await u.clear(input);
    await u.type(input, "How your brain fools you{Enter}");
    await screen.findByRole("link", { name: "How your brain fools you" });
    expect(calls.find((c) => c.method === "PUT")?.body).toMatchObject({ rev: 1, data: { title: "How your brain fools you", meta: { title: "How your brain fools you" } } });
  });

  it("shows an empty state for a new account", async () => {
    mockApi(base([]));
    renderRoutes(routes, "/projects");
    expect(await screen.findByText("No projects yet")).toBeInTheDocument();
  });
});

describe("AI Studio", () => {
  it("explains why Claude is unavailable and creates a labelled template draft", async () => {
    const calls = mockApi(base([], { "PUT /api/v1/projects/:id": () => [200, {}] }));
    globalThis.fetch = ((orig) => (async (url: string, init?: RequestInit) => {
      if (init?.method === "PUT" && String(url).startsWith("/api/v1/projects/")) {
        calls.push({ method: "PUT", path: String(url), body: JSON.parse(String(init.body)) });
        return new Response(JSON.stringify({ id: "x", rev: 1, updated_at: "2026-12-14T00:00:00" }), { status: 200 });
      }
      return orig(url, init);
    }) as typeof fetch)(globalThis.fetch);
    const { router } = renderRoutes(routes, "/create");
    const u = userEvent.setup();
    expect(await screen.findByText(/Not set up on this server/)).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /Write with Claude/ })).toBeDisabled();
    await u.type(screen.getByLabelText("Your idea"), "கடலின் மர்மங்கள்");
    expect(screen.getByRole("radio", { name: /தமிழ் Tamil/ })).toBeChecked();
    await u.click(screen.getByRole("button", { name: "Create template draft" }));
    await waitFor(() => expect(router.state.location.pathname).toMatch(/^\/projects\/p[a-z0-9]+\/storyboard$/));
    const put = calls.find((c) => c.method === "PUT");
    expect(put?.body).toMatchObject({ rev: 0, data: { lang: "ta", source: "template", status: "CREATED", dur: 60 } });
  });

  it("writes with Claude when configured and keeps nothing on failure", async () => {
    const verified = { ...USER, email_verified: true };
    const calls = mockApi(base([], {
      "GET /api/v1/ai/status": () => [200, { configured: true, model: "m", used_tokens_this_month: 1200, monthly_limit: 200000 }],
      "POST /api/v1/ai/script": () => [502, { detail: { code: "ai_upstream_error", message: "The AI provider returned an error (500). Nothing was generated." } }],
    }, verified, true));
    renderRoutes(routes, "/create");
    const u = userEvent.setup();
    expect(await screen.findByRole("radio", { name: /Write with Claude/ })).toBeChecked();
    expect(await screen.findByText(/1,200/)).toBeInTheDocument();
    await u.type(screen.getByLabelText("Your idea"), "Ocean facts");
    await u.click(screen.getByRole("button", { name: "Write script with Claude" }));
    expect(await screen.findByText(/Nothing was generated/)).toBeInTheDocument();
    expect(calls.some((c) => c.method === "PUT")).toBe(false);
    expect(calls.find((c) => c.path === "/api/v1/ai/script")?.body).toEqual({ prompt: "Ocean facts", language: "en", duration: 60 });
  });
});
