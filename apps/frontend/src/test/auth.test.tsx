import { describe, expect, it } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { routes } from "@/App";
import { ME, USER, mockApi, renderRoutes } from "./render";

const health = { "GET /api/v1/health": () => [200, { service: "reelforge-api", ok: true }] as [number, unknown] };

describe("protected routes", () => {
  it("sends signed out people to sign in and remembers where they were going", async () => {
    mockApi({ ...health, "GET /api/v1/auth/me": () => [200, ME(null)] });
    const { router } = renderRoutes(routes, "/workspace");
    await screen.findByRole("heading", { name: "Welcome back" });
    expect(router.state.location.pathname).toBe("/signin");
    expect(router.state.location.search).toBe("?next=%2Fworkspace");
  });

  it("asks for updated policies before showing the studio", async () => {
    mockApi({ ...health, "GET /api/v1/auth/me": () => [200, ME({ ...USER, needs_acceptance: [{ kind: "terms", version: "2026-12-13" }] })] });
    const { router } = renderRoutes(routes, "/workspace");
    await screen.findByRole("heading", { name: "We updated our policies" });
    expect(router.state.location.pathname).toBe("/reaccept");
  });

  it("shows an honest offline screen when the API is unreachable", async () => {
    globalThis.fetch = (async () => { throw new TypeError("Failed to fetch"); }) as typeof fetch;
    renderRoutes(routes, "/workspace");
    await screen.findByRole("heading", { name: "The REELFORGE server is not reachable" }, { timeout: 4000 });
  });
});

describe("sign in", () => {
  it("shows the server's generic error and does not navigate", async () => {
    const calls = mockApi({
      ...health,
      "GET /api/v1/auth/me": () => [200, ME(null)],
      "POST /api/v1/auth/login": () => [401, { detail: { code: "invalid_credentials", message: "Email or password is incorrect." } }],
    });
    const { router } = renderRoutes(routes, "/signin");
    const u = userEvent.setup();
    await u.type(await screen.findByLabelText("Email"), "h@example.com");
    await u.type(screen.getByLabelText("Password"), "wrong-password");
    await u.click(screen.getByRole("button", { name: /sign in/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Email or password is incorrect.");
    expect(router.state.location.pathname).toBe("/signin");
    const login = calls.find((c) => c.path === "/api/v1/auth/login");
    expect(login?.body).toEqual({ email: "h@example.com", password: "wrong-password", remember: false });
  });

  it("goes to the remembered page after signing in", async () => {
    let signedIn = false;
    mockApi({
      ...health,
      "GET /api/v1/auth/me": () => [200, ME(signedIn ? USER : null)],
      "POST /api/v1/auth/login": () => { signedIn = true; return [200, { user: USER }]; },
      "GET /api/v1/projects": () => [200, []],
    });
    const { router } = renderRoutes(routes, "/signin?next=%2Fworkspace");
    const u = userEvent.setup();
    await u.type(await screen.findByLabelText("Email"), "h@example.com");
    await u.type(screen.getByLabelText("Password"), "Str0ng-Passphrase!");
    await u.click(screen.getByRole("checkbox", { name: /keep me signed in/i }));
    await u.click(screen.getByRole("button", { name: /sign in/i }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/workspace"));
    expect(await screen.findByText("No projects yet")).toBeInTheDocument();
  });
});

describe("sign up", () => {
  it("does not preselect marketing and blocks submission without consent", async () => {
    const calls = mockApi({ ...health, "GET /api/v1/auth/me": () => [200, ME(null)] });
    renderRoutes(routes, "/signup");
    const u = userEvent.setup();
    expect(await screen.findByRole("checkbox", { name: /product news/i })).not.toBeChecked();
    await u.type(screen.getByLabelText("Full name"), "Harini");
    await u.type(screen.getByLabelText("Email"), "h@example.com");
    await u.type(screen.getByLabelText("Password"), "Str0ng-Passphrase!");
    await u.type(screen.getByLabelText("Confirm password"), "Str0ng-Passphrase!");
    await u.click(screen.getByRole("button", { name: "Create account" }));
    expect(await screen.findByText("Accept the Terms and Conditions to create an account.")).toBeInTheDocument();
    expect(calls.some((c) => c.path === "/api/v1/auth/register")).toBe(false);
  });

  it("sends the exact legal versions the person saw", async () => {
    const calls = mockApi({
      ...health,
      "GET /api/v1/auth/me": () => [200, ME(null)],
      "POST /api/v1/auth/register": () => [201, { message: "Check your email to continue." }],
    });
    renderRoutes(routes, "/signup");
    const u = userEvent.setup();
    await u.type(await screen.findByLabelText("Full name"), "Harini");
    await u.type(screen.getByLabelText("Email"), "h@example.com");
    await u.type(screen.getByLabelText("Password"), "Str0ng-Passphrase!");
    await u.type(screen.getByLabelText("Confirm password"), "Str0ng-Passphrase!");
    await u.click(screen.getByRole("checkbox", { name: /terms and conditions/i }));
    await u.click(screen.getByRole("checkbox", { name: /privacy policy/i }));
    await u.click(screen.getByRole("button", { name: "Create account" }));
    expect(await screen.findByRole("heading", { name: "Check your email" })).toBeInTheDocument();
    expect(calls.find((c) => c.path === "/api/v1/auth/register")?.body).toMatchObject({
      accept_terms: true, terms_version: "2026-12-13", ack_privacy: true, privacy_version: "2026-12-13.2", marketing: false,
    });
  });
});

describe("re-acceptance", () => {
  it("accepts the exact version listed by the server, then continues", async () => {
    let pending = [{ kind: "terms" as const, version: "2027-01-01" }];
    const calls = mockApi({
      "GET /api/v1/health": () => [200, { service: "reelforge-api", ok: true }],
      "GET /api/v1/auth/me": () => [200, ME({ ...USER, needs_acceptance: pending })],
      "POST /api/v1/legal/accept": () => { pending = []; return [200, { needs_acceptance: [] }]; },
      "GET /api/v1/projects": () => [200, []],
    });
    const { router } = renderRoutes(routes, "/workspace");
    const u = userEvent.setup();
    expect(await screen.findByText("version 2027-01-01")).toBeInTheDocument();
    await u.click(screen.getByRole("button", { name: "Continue" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Tick each box");
    await u.click(screen.getByRole("checkbox", { name: /updated terms/i }));
    await u.click(screen.getByRole("button", { name: "Continue" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/workspace"));
    expect(calls.find((c) => c.path === "/api/v1/legal/accept")?.body).toEqual({ kind: "terms", version: "2027-01-01" });
  });
});
