import { Link, useMatches, useNavigate } from "react-router";
import { Bell, Check, ChevronRight, LogOut, Menu as MenuIcon, Monitor, Moon, ShieldCheck, Sun, UserRound } from "lucide-react";
import { Menu, MenuItem, MenuSeparator } from "@/components/ui/Menu";
import { Avatar } from "@/components/ui/Logo";
import { Button } from "@/components/ui/Button";
import { toast } from "@/components/ui/Toast";
import { errorMessage, useMe, useSignOut } from "@/auth/useAuth";
import { useNotifications } from "@/hooks/useNotifications";
import { useUi, type ThemePref } from "@/state/ui";
import { auth } from "@/api/services";
import { classicUrl } from "@/lib/format";
import { cn } from "@/lib/cn";
import { useCrumbs } from "@/state/crumbs";

export interface RouteHandle { crumb?: string; title?: string }

export function Breadcrumbs() {
  const matches = useMatches();
  const overrides = useCrumbs((s) => s.labels);
  const crumbs = matches.filter((m) => (m.handle as RouteHandle | undefined)?.crumb);
  return (
    <nav aria-label="Breadcrumb" className="min-w-0">
      <ol className="flex items-center gap-1.5 text-[13px] min-w-0">
        <li className="text-muted hidden sm:block">Studio</li>
        {crumbs.map((m, i) => {
          const last = i === crumbs.length - 1;
          const label = overrides[m.pathname] ?? (m.handle as RouteHandle).crumb!;
          return (
            <li key={m.id} className="flex items-center gap-1.5 min-w-0">
              <ChevronRight size={14} className="text-muted shrink-0 hidden sm:block" aria-hidden />
              {last ? <span aria-current="page" className="text-fg font-medium truncate">{label}</span> : <Link to={m.pathname} className="text-muted hover:text-fg truncate">{label}</Link>}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

const THEMES: { v: ThemePref; label: string; Icon: typeof Sun }[] = [
  { v: "light", label: "Light", Icon: Sun },
  { v: "dark", label: "Dark", Icon: Moon },
  { v: "system", label: "Match system", Icon: Monitor },
];

export function ThemeSwitcher() {
  const { theme, setTheme } = useUi();
  const Current = THEMES.find((t) => t.v === theme)?.Icon ?? Monitor;
  return (
    <Menu label="Theme" width="w-48" trigger={({ open, id, toggle, ref }) => (
      <Button ref={ref} variant="ghost" size="icon" onClick={toggle} aria-haspopup="menu" aria-expanded={open} aria-controls={open ? id : undefined} aria-label="Change theme">
        <Current size={18} aria-hidden />
      </Button>
    )}>
      {(close) => THEMES.map(({ v, label, Icon }) => (
        <MenuItem key={v} role="menuitemradio" aria-checked={theme === v} icon={<Icon />} onSelect={() => { setTheme(v); close(); }}>
          <span className="flex-1">{label}</span>{theme === v && <Check size={15} className="text-primary-text" aria-hidden />}
        </MenuItem>
      ))}
    </Menu>
  );
}

export function Notifications() {
  const { items, unread } = useNotifications();
  const markRead = useUi((s) => s.markRead);
  const read = useUi((s) => s.readNotifications);
  const resend = async () => {
    try { toast.success((await auth.resendVerification()).message); } catch (e) { toast.error(errorMessage(e)); }
  };
  return (
    <Menu label="Notifications" kind="dialog" width="w-[22rem] max-w-[calc(100vw-2rem)]" trigger={({ open, id, toggle, ref }) => (
      <Button ref={ref} variant="ghost" size="icon" onClick={toggle} aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? id : undefined}
        aria-label={unread.length ? `Notifications, ${unread.length} unread` : "Notifications"} className="relative">
        <Bell size={18} aria-hidden />
        {unread.length > 0 && <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-primary ring-2 ring-[var(--c-bg)]" aria-hidden />}
      </Button>
    )}>
      {() => (
        <div>
          <div className="flex items-center justify-between px-2.5 pt-1.5 pb-2">
            <h2 className="text-sm font-semibold">Notifications</h2>
            {unread.length > 0 && <button type="button" className="text-xs text-primary-text hover:underline rounded" onClick={() => markRead(items.map((i) => i.id))}>Mark all read</button>}
          </div>
          {items.length === 0 ? (
            <p className="px-2.5 pb-3 text-sm text-muted">You are all caught up.</p>
          ) : (
            <ul className="grid gap-1">
              {items.map((n) => (
                <li key={n.id} className={cn("rounded-md px-2.5 py-2.5 grid gap-1", !read.includes(n.id) && "bg-hover")}>
                  <p className="text-sm font-medium flex items-center gap-2">
                    <span className={cn("h-1.5 w-1.5 rounded-full shrink-0", n.tone === "warn" ? "bg-warn" : "bg-primary-text", read.includes(n.id) && "opacity-0")} aria-hidden />
                    {n.title}
                  </p>
                  <p className="text-xs text-muted pl-3.5">{n.body}</p>
                  {n.action?.kind === "resend" && (
                    <button type="button" onClick={resend} className="justify-self-start ml-3.5 mt-1 text-xs font-medium text-primary-text hover:underline rounded">{n.action.label}</button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </Menu>
  );
}

export function ProfileMenu() {
  const { user } = useMe();
  const signOut = useSignOut();
  const nav = useNavigate();
  if (!user) return null;
  const doSignOut = () =>
    signOut.mutate(undefined, {
      onSuccess: () => { toast.success("You are signed out."); nav("/signin", { replace: true }); },
      onError: (e) => { toast.error(errorMessage(e)); nav("/signin", { replace: true }); },
    });
  return (
    <Menu label="Account" width="w-64" trigger={({ open, id, toggle, ref }) => (
      <button ref={ref} onClick={toggle} aria-haspopup="menu" aria-expanded={open} aria-controls={open ? id : undefined} aria-label={`Account menu for ${user.full_name || user.email}`}
        className="flex items-center gap-2 rounded-full p-0.5 pr-0.5 sm:pr-2.5 hover:bg-hover transition-colors">
        <Avatar name={user.full_name || user.email} size={30} />
        <span className="hidden sm:block text-[13px] font-medium max-w-32 truncate">{user.full_name.split(" ")[0] || "Account"}</span>
      </button>
    )}>
      {(close) => (
        <>
          <div className="flex items-center gap-3 px-2.5 py-2">
            <Avatar name={user.full_name || user.email} size={36} />
            <div className="min-w-0">
              <p className="text-sm font-medium truncate">{user.full_name}</p>
              <p className="text-xs text-muted truncate">{user.email}</p>
            </div>
          </div>
          <MenuSeparator />
          <MenuItem icon={<UserRound />} onSelect={() => { close(); location.href = classicUrl("account"); }}>Account settings</MenuItem>
          <MenuItem icon={<ShieldCheck />} onSelect={() => { close(); nav("/legal/privacy"); }}>Privacy policy</MenuItem>
          <MenuSeparator />
          <MenuItem icon={<LogOut />} danger onSelect={() => { close(); doSignOut(); }}>Sign out</MenuItem>
        </>
      )}
    </Menu>
  );
}

export function Topbar({ onOpenMenu }: { onOpenMenu: () => void }) {
  return (
    <header className="sticky top-0 z-20 h-[var(--topbar-h)] flex items-center gap-3 px-4 sm:px-6 bg-bg/80 backdrop-blur-md border-b border-[var(--c-border)]">
      <Button variant="ghost" size="icon" className="md:hidden -ml-2" onClick={onOpenMenu} aria-label="Open navigation">
        <MenuIcon size={19} aria-hidden />
      </Button>
      <div className="flex-1 min-w-0"><Breadcrumbs /></div>
      <div className="flex items-center gap-1">
        <ThemeSwitcher />
        <Notifications />
        <div className="w-px h-6 mx-1.5 bg-[var(--c-border)]" aria-hidden />
        <ProfileMenu />
      </div>
    </header>
  );
}
