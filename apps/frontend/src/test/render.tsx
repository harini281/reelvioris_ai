import type { ReactNode } from "react";
import { render } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryRouter, RouterProvider, type RouteObject } from "react-router";
import type { MeResponse, User } from "@/types/api";
import { Toaster } from "@/components/ui/Toast";

export const USER: User = { id: "u1", email: "h@example.com", full_name: "Harini Ravichandran", email_verified: false, created_at: "2026-12-01T00:00:00", needs_acceptance: [] };
export const ME = (user: User | null): MeResponse => ({ user, legal: { terms: "2026-12-13", privacy: "2026-12-13.2" }, features: { youtube: false, ai: false, email: false, database: "sqlite" } });

/** Route a fake fetch by method and path. Unknown calls fail loudly so tests never pass on silent fakes. */
export function mockApi(routes: Record<string, (body?: unknown) => [number, unknown]>) {
  const calls: { method: string; path: string; body?: unknown }[] = [];
  globalThis.fetch = (async (url: string, init?: RequestInit) => {
    const method = init?.method ?? "GET";
    const path = String(url);
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ method, path, body });
    if (path === "/api/v1/auth/csrf") { document.cookie = "rf_csrf=t; path=/"; return new Response("{}"); }
    const h = routes[`${method} ${path}`];
    if (!h) throw new Error(`Unexpected request ${method} ${path}`);
    const [status, json] = h(body);
    return new Response(JSON.stringify(json), { status, headers: { "Content-Type": "application/json" } });
  }) as typeof fetch;
  return calls;
}

export function renderRoutes(routes: RouteObject[], path: string, extra?: ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const r = render(<QueryClientProvider client={qc}><RouterProvider router={router} /><Toaster />{extra}</QueryClientProvider>);
  return { ...r, router, qc };
}
