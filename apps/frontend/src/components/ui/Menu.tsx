import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";

/**
 * Accessible dropdown: button with aria-expanded, Escape and outside click close,
 * arrow keys move between items, focus returns to the trigger.
 */
export function Menu({ trigger, label, children, align = "end", width = "w-64", className, kind = "menu" }: {
  trigger: (props: { open: boolean; id: string; toggle: () => void; ref: React.Ref<HTMLButtonElement> }) => ReactNode;
  label: string;
  children: (close: () => void) => ReactNode;
  align?: "start" | "end";
  width?: string;
  className?: string;
  /** "menu" for lists of actions; "dialog" for a popover with other content (lists, text, buttons). */
  kind?: "menu" | "dialog";
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const btn = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const close = (focus = true) => {
    setOpen(false);
    if (focus) btn.current?.focus();
  };

  useEffect(() => {
    if (!open) return;
    const items = () => Array.from(panel.current?.querySelectorAll<HTMLElement>(kind === "menu" ? "[role=menuitem],[role=menuitemradio]" : "button,a[href]") ?? []);
    items()[0]?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); close(); }
      if (kind === "menu" && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
        e.preventDefault();
        const list = items(), i = list.indexOf(document.activeElement as HTMLElement);
        list[(i + (e.key === "ArrowDown" ? 1 : -1) + list.length) % list.length]?.focus();
      }
      if (e.key === "Tab" && kind === "menu") close(false);
    };
    const onDown = (e: MouseEvent) => {
      if (!panel.current?.contains(e.target as Node) && !btn.current?.contains(e.target as Node)) close(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDown);
    return () => { document.removeEventListener("keydown", onKey); document.removeEventListener("mousedown", onDown); };
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className={cn("relative", className)}>
      {trigger({ open, id, toggle: () => setOpen((o) => !o), ref: btn })}
      {open && (
        <div ref={panel} id={id} role={kind} aria-label={label} className={cn("absolute z-40 mt-2 rounded-lg bg-raised p-1.5 shadow-3 animate-pop origin-top", width, align === "end" ? "right-0" : "left-0")}>
          {children(() => close())}
        </div>
      )}
    </div>
  );
}

export function MenuItem({ icon, children, onSelect, danger, ...rest }: { icon?: ReactNode; children: ReactNode; onSelect?: () => void; danger?: boolean } & React.HTMLAttributes<HTMLButtonElement> & { role?: string; "aria-checked"?: boolean }) {
  return (
    <button
      role="menuitem"
      type="button"
      tabIndex={-1}
      onClick={onSelect}
      className={cn("w-full flex items-center gap-2.5 h-9 px-2.5 rounded-md text-sm text-left outline-none focus-visible:bg-hover hover:bg-hover", danger ? "text-danger" : "text-fg-2 hover:text-fg focus-visible:text-fg")}
      {...rest}
    >
      {icon && <span className="shrink-0 text-muted [&>svg]:size-4" aria-hidden>{icon}</span>}
      {children}
    </button>
  );
}

export function MenuSeparator() {
  return <div role="separator" className="my-1.5 h-px bg-[var(--c-border)]" />;
}
