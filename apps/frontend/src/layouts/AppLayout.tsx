import { useCallback, useEffect, useRef, useState } from "react";
import { Outlet, useLocation } from "react-router";
import { Sidebar } from "@/components/shell/Sidebar";
import { Topbar } from "@/components/shell/Topbar";
import { BottomTabs, MobileDrawer } from "@/components/shell/MobileNav";
import { useUi } from "@/state/ui";
import { cn } from "@/lib/cn";

export function SkipLink() {
  return (
    <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-1/2 focus:-translate-x-1/2 focus:z-50 focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-fg">
      Skip to content
    </a>
  );
}

export function AppLayout() {
  const [drawer, setDrawer] = useState(false);
  const collapsed = useUi((s) => s.sidebarCollapsed);
  const main = useRef<HTMLElement>(null);
  const loc = useLocation();
  const first = useRef(true);
  // Move focus to the page on navigation so screen readers announce the new page.
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    main.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  }, [loc.pathname]);
  const close = useCallback(() => setDrawer(false), []);
  return (
    <div className="min-h-dvh">
      <SkipLink />
      <Sidebar />
      <MobileDrawer open={drawer} onClose={close} />
      <div className={cn("min-h-dvh flex flex-col transition-[padding] duration-200", collapsed ? "md:pl-[var(--sidebar-w-collapsed)]" : "md:pl-[var(--sidebar-w-collapsed)] lg:pl-[var(--sidebar-w)]")}>
        <Topbar onOpenMenu={() => setDrawer(true)} />
        <main id="main" ref={main} tabIndex={-1} className="flex-1 outline-none px-4 sm:px-6 lg:px-8 pt-6 pb-24 md:pb-12">
          <div className="mx-auto w-full max-w-[var(--content-max)]">
            <Outlet />
          </div>
        </main>
      </div>
      <BottomTabs />
    </div>
  );
}
