import type { ReactNode } from "react";
import { Navigate, Outlet, useLocation } from "react-router";
import { useMe } from "./useAuth";
import { SplashScreen, OfflineScreen } from "@/components/shell/StatusScreens";

/** Pages that need a signed in account. Remembers where the person was going. */
export function RequireAuth() {
  const { user, loading, offline, query } = useMe();
  const loc = useLocation();
  if (offline) return <OfflineScreen />;
  if (loading) return <SplashScreen />;
  if (query.isError) return <OfflineScreen error={query.error} />;
  const next = loc.pathname + loc.search;
  if (!user) return <Navigate to={`/signin?next=${encodeURIComponent(next)}`} replace />;
  if (user.needs_acceptance.length && loc.pathname !== "/reaccept") return <Navigate to={`/reaccept?next=${encodeURIComponent(next)}`} replace />;
  return <Outlet />;
}

/** Sign in and sign up: send people who are already signed in to their workspace. */
export function GuestOnly({ children }: { children?: ReactNode }) {
  const { user, loading, offline } = useMe();
  if (offline) return <OfflineScreen />;
  if (loading) return <SplashScreen />;
  if (user) return <Navigate to={safeNext(new URLSearchParams(location.search).get("next"))} replace />;
  return children ?? <Outlet />;
}

/** Only allow redirects inside this app, never to another site. */
export function safeNext(next: string | null): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.includes("\\")) return "/workspace";
  return next;
}
