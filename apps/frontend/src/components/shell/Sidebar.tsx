import { NavLink, useLocation } from "react-router";
import { ArrowUpRight, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { NAV, type NavItem } from "@/lib/nav";
import { Logo } from "@/components/ui/Logo";
import { useUi } from "@/state/ui";
import { cn } from "@/lib/cn";

const itemCls = "group relative flex items-center gap-3 h-9 rounded-md px-2.5 text-[13.5px] transition-colors";

export function NavEntry({ item, collapsed, onNavigate }: { item: NavItem; collapsed?: boolean; onNavigate?: () => void }) {
  const Icon = item.icon;
  const { pathname } = useLocation();
  const extra = !!item.match?.test(pathname);
  const inner = (active: boolean) => (
    <>
      {active && <span className="absolute left-0 top-2 bottom-2 w-0.5 rounded-full bg-primary" aria-hidden />}
      <Icon size={17} strokeWidth={1.8} className={cn("shrink-0", active ? "text-primary-text" : "text-muted group-hover:text-fg-2")} aria-hidden />
      {!collapsed && <span className="truncate flex-1">{item.label}</span>}
      {!collapsed && item.classic && <ArrowUpRight size={13} className="shrink-0 text-muted opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100" aria-hidden />}
    </>
  );
  const label = collapsed ? item.label : undefined;
  if (item.to)
    return (
      <NavLink to={item.to} end onClick={onNavigate} aria-label={label} title={label} aria-current={extra ? "page" : undefined}
        className={({ isActive }) => cn(itemCls, isActive || extra ? "bg-primary-soft text-fg font-medium" : "text-fg-2 hover:bg-hover hover:text-fg", collapsed && "justify-center px-0")}>
        {({ isActive }) => inner(isActive || extra)}
      </NavLink>
    );
  return (
    <a href={item.classic} onClick={onNavigate} title={collapsed ? `${item.label} (classic studio)` : "Opens in the classic studio"} aria-label={`${item.label}, opens the classic studio`}
      className={cn(itemCls, "text-fg-2 hover:bg-hover hover:text-fg", collapsed && "justify-center px-0")}>
      {inner(false)}
    </a>
  );
}

export function NavGroups({ collapsed, onNavigate }: { collapsed?: boolean; onNavigate?: () => void }) {
  return (
    <nav aria-label="Main" className="grid gap-5">
      {NAV.map((g) => (
        <div key={g.label} className="grid gap-0.5">
          {collapsed ? <div className="h-px mx-3 mb-2 bg-[var(--c-border)]" aria-hidden /> : <p className="px-2.5 pb-1.5 text-2xs font-medium uppercase tracking-[0.12em] text-muted">{g.label}</p>}
          <ul className="grid gap-0.5">
            {g.items.map((it) => <li key={it.label}><NavEntry item={it} collapsed={collapsed} onNavigate={onNavigate} /></li>)}
          </ul>
        </div>
      ))}
    </nav>
  );
}

export function Sidebar() {
  const { sidebarCollapsed: collapsed, toggleSidebar } = useUi();
  return (
    <aside className={cn("hidden md:flex fixed inset-y-0 left-0 z-30 flex-col bg-surface border-r border-[var(--c-border)] transition-[width] duration-200",
      collapsed ? "w-[var(--sidebar-w-collapsed)]" : "w-[var(--sidebar-w-collapsed)] lg:w-[var(--sidebar-w)]")}
      aria-label="Sidebar">
      <div className={cn("flex items-center h-[var(--topbar-h)] px-4 shrink-0", collapsed ? "justify-center px-0" : "justify-center lg:justify-start")}>
        <NavLinkHome collapsed={collapsed} />
      </div>
      <div className="flex-1 overflow-y-auto px-3 py-3">
        <div className={cn(collapsed ? "" : "lg:hidden")}><NavGroups collapsed /></div>
        {!collapsed && <div className="hidden lg:block"><NavGroups /></div>}
      </div>
      <div className="px-3 py-3 border-t border-[var(--c-border)] hidden lg:block">
        <button onClick={toggleSidebar} className={cn(itemCls, "w-full text-muted hover:text-fg hover:bg-hover", collapsed && "justify-center px-0")} aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}>
          {collapsed ? <PanelLeftOpen size={17} aria-hidden /> : <PanelLeftClose size={17} aria-hidden />}
          {!collapsed && <span>Collapse</span>}
        </button>
      </div>
    </aside>
  );
}

function NavLinkHome({ collapsed }: { collapsed: boolean }) {
  return (
    <NavLink to="/workspace" aria-label="REELFORGE AI overview" className="rounded-md">
      <span className={cn(collapsed ? "" : "lg:hidden")}><Logo collapsed /></span>
      {!collapsed && <span className="hidden lg:inline-flex"><Logo /></span>}
    </NavLink>
  );
}
