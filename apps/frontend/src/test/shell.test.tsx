import { describe, expect, it } from "vitest";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { routes } from "@/App";
import { ME, USER, mockApi, renderRoutes } from "./render";
import { useUi } from "@/state/ui";

const base = {
  "GET /api/v1/health": () => [200, { service: "reelforge-api", ok: true }] as [number, unknown],
  "GET /api/v1/auth/me": () => [200, ME(USER)] as [number, unknown],
  "GET /api/v1/projects": () => [200, [{ id: "p1", rev: 1, updated_at: "2026-12-12T10:00:00", data: { id: "p1", title: "Octopus hearts", lang: "si", status: "PUBLISHED", scenes: [{ name: "Hook", start: 0, end: 30 }] } }]] as [number, unknown],
};

describe("application shell", () => {
  it("shows real projects, breadcrumbs and classic links with the project id", async () => {
    mockApi(base);
    renderRoutes(routes, "/workspace");
    expect(await screen.findByText("Octopus hearts")).toBeInTheDocument();
    expect(screen.getByText(/Sinhala · 30s · 1 scenes/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /open octopus hearts in the video editor/i })).toHaveAttribute("href", "/?project=p1#editor");
    expect(within(screen.getByRole("navigation", { name: "Breadcrumb" })).getByText("Overview")).toHaveAttribute("aria-current", "page");
  });

  it("lists notifications from account state and marks them read", async () => {
    mockApi(base);
    renderRoutes(routes, "/workspace");
    const u = userEvent.setup();
    await u.click(await screen.findByRole("button", { name: /notifications, 4 unread/i }));
    const menu = screen.getByRole("dialog", { name: "Notifications" });
    expect(within(menu).getByText("Verify your email")).toBeInTheDocument();
    expect(within(menu).getByText("YouTube is not set up on this server")).toBeInTheDocument();
    await u.click(within(menu).getByText("Mark all read"));
    expect(screen.getByRole("button", { name: "Notifications" })).toBeInTheDocument();
  });

  it("switches and remembers the theme", async () => {
    mockApi(base);
    renderRoutes(routes, "/workspace");
    const u = userEvent.setup();
    await u.click(await screen.findByRole("button", { name: "Change theme" }));
    await u.click(screen.getByRole("menuitemradio", { name: "Light" }));
    expect(document.documentElement.dataset.theme).toBe("light");
    expect(useUi.getState().theme).toBe("light");
    expect(JSON.parse(localStorage.getItem("rf-ui")!).state.theme).toBe("light");
  });

  it("menus close with Escape and return focus to the trigger", async () => {
    mockApi(base);
    renderRoutes(routes, "/workspace");
    const u = userEvent.setup();
    const btn = await screen.findByRole("button", { name: /account menu/i });
    await u.click(btn);
    expect(screen.getByRole("menu", { name: "Account" })).toBeInTheDocument();
    await u.keyboard("{Escape}");
    expect(screen.queryByRole("menu", { name: "Account" })).not.toBeInTheDocument();
    expect(btn).toHaveFocus();
  });

  it("signs out through the API and returns to sign in", async () => {
    let user: typeof USER | null = USER;
    const calls = mockApi({ ...base, "GET /api/v1/auth/me": () => [200, ME(user)], "POST /api/v1/auth/logout": () => { user = null; return [200, { message: "Signed out." }]; } });
    const { router } = renderRoutes(routes, "/workspace");
    const u = userEvent.setup();
    await u.click(await screen.findByRole("button", { name: /account menu/i }));
    await u.click(screen.getByRole("menuitem", { name: "Sign out" }));
    await screen.findByRole("heading", { name: "Welcome back" });
    expect(router.state.location.pathname).toBe("/signin");
    expect(calls.find((c) => c.path === "/api/v1/auth/logout")?.method).toBe("POST");
  });
});
