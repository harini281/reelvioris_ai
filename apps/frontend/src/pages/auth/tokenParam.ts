/**
 * Read a one-time token from the URL once per page load, then remove it from the address bar
 * and history, so it is not kept in browser history or sent onward in the Referer header.
 * The value is cached at module level: if React mounts the page again (Suspense, Strict Mode),
 * it still gets the token that was in the URL when the page opened.
 */
const captured = new Map<string, string | null>();

export function takeUrlToken(name = "token"): string | null {
  if (!captured.has(name)) {
    const u = new URL(location.href);
    const t = u.searchParams.get(name);
    if (t) {
      u.searchParams.delete(name);
      history.replaceState(history.state, "", u.pathname + u.search + u.hash);
    }
    captured.set(name, t);
  }
  return captured.get(name) ?? null;
}

export function useOneTimeToken(name = "token"): string | null {
  return takeUrlToken(name);
}
