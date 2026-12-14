import { describe, expect, it, vi, afterEach } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { useProjectEditor } from "@/hooks/useProjects";
import { createProject } from "@/lib/project";
import { mockApi } from "./render";

const P = { ...createProject({ prompt: "Ocean facts", dur: 30, lang: "en", style: "mystery", visual: "cinematic", subStyle: "pop", music: "ambient" }), id: "p1" };

function setup(routes: Parameters<typeof mockApi>[0]) {
  const calls = mockApi(routes);
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
  const h = renderHook(() => useProjectEditor("p1"), { wrapper });
  return { ...h, calls, qc };
}

afterEach(() => vi.useRealTimers());

describe("project autosave", () => {
  it("saves once after a pause, based on the last revision, and tracks the new one", async () => {
    let rev = 3;
    const { result, calls } = setup({
      "GET /api/v1/projects": () => [200, [{ id: "p1", rev: 3, updated_at: "2026-12-14T00:00:00", data: P }]],
      "PUT /api/v1/projects/p1": (b) => { const body = b as { rev: number }; if (body.rev !== rev) return [409, { detail: { code: "conflict", message: "x", server: {} } }]; rev++; return [200, { id: "p1", rev, updated_at: "2026-12-14T00:00:01" }]; },
    });
    await waitFor(() => expect(result.current.state).toBe("saved"));
    act(() => { result.current.update((p) => ({ ...p, title: "A" })); result.current.update((p) => ({ ...p, title: "AB" })); });
    expect(result.current.state).toBe("dirty");
    await waitFor(() => expect(result.current.state).toBe("saved"), { timeout: 3000 });
    const puts = calls.filter((c) => c.method === "PUT");
    expect(puts).toHaveLength(1);
    expect(puts[0].body).toMatchObject({ rev: 3, data: { title: "AB" } });
    act(() => result.current.update((p) => ({ ...p, title: "ABC" })));
    await act(async () => { expect(await result.current.flush()).toBe(true); });
    expect(calls.filter((c) => c.method === "PUT").at(-1)?.body).toMatchObject({ rev: 4 });
  });

  it("stops on a conflict and lets the person keep their changes", async () => {
    const server = { id: "p1", rev: 7, updated_at: "2026-12-14T00:00:00", data: { ...P, title: "Theirs" } };
    let conflictOnce = true;
    const { result, calls } = setup({
      "GET /api/v1/projects": () => [200, [{ id: "p1", rev: 3, updated_at: "2026-12-14T00:00:00", data: P }]],
      "PUT /api/v1/projects/p1": () => {
        if (conflictOnce) { conflictOnce = false; return [409, { detail: { code: "conflict", message: "This project changed on another device.", server } }]; }
        return [200, { id: "p1", rev: 8, updated_at: "2026-12-14T00:00:02" }];
      },
    });
    await waitFor(() => expect(result.current.state).toBe("saved"));
    act(() => result.current.update((p) => ({ ...p, title: "Mine" })));
    await act(async () => { await result.current.flush(); });
    expect(result.current.state).toBe("conflict");
    expect(result.current.conflict?.data.title).toBe("Theirs");
    act(() => result.current.update((p) => ({ ...p, title: "Mine 2" })));
    expect(calls.filter((c) => c.method === "PUT")).toHaveLength(1);
    await act(async () => { await result.current.resolveConflict("mine"); });
    expect(calls.filter((c) => c.method === "PUT").at(-1)?.body).toMatchObject({ rev: 7, data: { title: "Mine 2" } });
    expect(result.current.state).toBe("saved");
  });

  it("can take the other version instead", async () => {
    const server = { id: "p1", rev: 9, updated_at: "2026-12-14T00:00:00", data: { ...P, title: "Theirs" } };
    const { result } = setup({
      "GET /api/v1/projects": () => [200, [{ id: "p1", rev: 3, updated_at: "2026-12-14T00:00:00", data: P }]],
      "PUT /api/v1/projects/p1": () => [409, { detail: { code: "conflict", message: "x", server } }],
    });
    await waitFor(() => expect(result.current.state).toBe("saved"));
    act(() => result.current.update((p) => ({ ...p, title: "Mine" })));
    await act(async () => { await result.current.flush(); });
    await act(async () => { await result.current.resolveConflict("theirs"); });
    expect(result.current.project?.title).toBe("Theirs");
    expect(result.current.state).toBe("saved");
  });

  it("keeps changes and reports offline when the server is unreachable", async () => {
    const { result } = setup({
      "GET /api/v1/projects": () => [200, [{ id: "p1", rev: 1, updated_at: "2026-12-14T00:00:00", data: P }]],
      "PUT /api/v1/projects/p1": () => [503, { detail: { code: "unavailable", message: "Down" } }],
    });
    await waitFor(() => expect(result.current.state).toBe("saved"));
    act(() => result.current.update((p) => ({ ...p, title: "Kept" })));
    await act(async () => { expect(await result.current.flush()).toBe(false); });
    expect(result.current.state).toBe("offline");
    expect(result.current.project?.title).toBe("Kept");
  });

  it("reports a project that is not in the account", async () => {
    const { result } = setup({ "GET /api/v1/projects": () => [200, []] });
    await waitFor(() => expect(result.current.state).toBe("missing"));
  });
});
