import { useEffect, useRef } from "react";
import { NavLink, useLocation } from "react-router";
import { X } from "lucide-react";
import { MOBILE_TABS } from "@/lib/nav";
import { Logo } from "@/components/ui/Logo";
import { Button } from "@/components/ui/Button";
import { NavGroups } from "./Sidebar";
import { cn } from "@/lib/cn";

export function MobileDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const panel = useRef<HTMLDivElement>(null);
  const loc = useLocation();
  useEffect(() => onClose(), [loc.pathname]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    panel.current?.querySelector<HTMLElement>("button,a")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "Tab" && panel.current) {
        const f = Array.from(panel.current.querySelectorAll<HTMLElement>("a,button"));
        const first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = ""; prev?.focus(); };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="md:hidden fixed inset-0 z-40">
      <div className="absolute inset-0 bg-overlay animate-fade" onClick={onClose} aria-hidden />
      <div ref={panel} role="dialog" aria-modal="true" aria-label="Navigation" className="absolute inset-y-0 left-0 w-[min(85vw,300px)] bg-surface shadow-3 flex flex-col animate-fade">
        <div className="flex items-center justify-between h-[var(--topbar-h)] px-4 border-b border-[var(--c-border)]">
          <Logo />
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close navigation"><X size={18} aria-hidden /></Button>
        </div>
        <div className="flex-1 overflow-y-auto px-3 py-4"><NavGroups onNavigate={onClose} /></div>
      </div>
    </div>
  );
}

export function BottomTabs() {
  const { pathname } = useLocation();
  return (
    <nav aria-label="Quick navigation" className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-surface/95 backdrop-blur border-t border-[var(--c-border)] pb-[env(safe-area-inset-bottom)]">
      <ul className="grid grid-cols-4">
        {MOBILE_TABS.map((t) => {
          const Icon = t.icon;
          const cls = "flex flex-col items-center justify-center gap-1 h-14 text-2xs font-medium";
          return (
            <li key={t.label}>
              {t.to ? (
                <NavLink to={t.to} end className={({ isActive }) => cn(cls, isActive || t.match?.test(pathname) ? "text-primary-text" : "text-muted")}>
                  <Icon size={19} aria-hidden />{t.label}
                </NavLink>
              ) : (
                <a href={t.classic} className={cn(cls, "text-muted")} aria-label={`${t.label}, opens the classic studio`}><Icon size={19} aria-hidden />{t.label}</a>
              )}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
