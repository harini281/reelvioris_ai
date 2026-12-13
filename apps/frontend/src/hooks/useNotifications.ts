import { useMemo } from "react";
import { useMe } from "@/auth/useAuth";
import { useUi } from "@/state/ui";

export interface Notice {
  id: string;
  tone: "warn" | "info" | "primary";
  title: string;
  body: string;
  action?: { label: string; kind: "resend" | "link"; href?: string };
}

/**
 * Notifications come from real account and server state only.
 * There is no notification service yet, so nothing here is invented.
 */
export function useNotifications() {
  const { user, features } = useMe();
  const read = useUi((s) => s.readNotifications);
  const items = useMemo<Notice[]>(() => {
    if (!user) return [];
    const n: Notice[] = [];
    if (!user.email_verified)
      n.push({ id: `verify-${user.id}`, tone: "warn", title: "Verify your email", body: `We sent a link to ${user.email}. Connecting YouTube needs a verified email.`, action: { label: "Resend link", kind: "resend" } });
    if (features && !features.youtube)
      n.push({ id: "setup-youtube", tone: "info", title: "YouTube is not set up on this server", body: "Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to .env to allow publishing." });
    if (features && !features.ai)
      n.push({ id: "setup-ai", tone: "info", title: "Claude script writing is off", body: "Add ANTHROPIC_API_KEY to .env to write scripts with Claude." });
    if (features && !features.email)
      n.push({ id: "setup-email", tone: "info", title: "Emails print in the server window", body: "Set SMTP_HOST in .env to send verification and reset emails." });
    return n;
  }, [user, features]);
  const unread = items.filter((i) => !read.includes(i.id));
  return { items, unread, read };
}
