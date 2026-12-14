import { useEffect, useId, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/cn";

/** Modal dialog: traps focus, closes on Escape and backdrop click, returns focus when closed. */
export function Dialog({ open, onClose, title, description, children, footer, size = "md", dismissable = true }: {
  open: boolean; onClose: () => void; title: ReactNode; description?: ReactNode; children?: ReactNode; footer?: ReactNode; size?: "sm" | "md" | "lg"; dismissable?: boolean;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const tid = useId(), did = useId();
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const focusables = () => Array.from(panel.current?.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),input:not([disabled]),select,textarea,[tabindex]:not([tabindex="-1"])') ?? []);
    (panel.current?.querySelector<HTMLElement>("[data-autofocus]") ?? focusables()[0])?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && dismissable) { e.stopPropagation(); onClose(); }
      if (e.key === "Tab") {
        const f = focusables(); if (!f.length) return;
        if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
      }
    };
    document.addEventListener("keydown", onKey, true);
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey, true); document.body.style.overflow = ""; prev?.focus(); };
  }, [open, onClose, dismissable]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 grid place-items-center p-4">
      <div className="absolute inset-0 bg-overlay animate-fade" onClick={dismissable ? onClose : undefined} aria-hidden />
      <div ref={panel} role="dialog" aria-modal="true" aria-labelledby={tid} aria-describedby={description ? did : undefined}
        className={cn("relative w-full rounded-xl bg-raised shadow-3 animate-pop grid gap-4 p-5 max-h-[90dvh] overflow-y-auto", size === "sm" ? "max-w-sm" : size === "lg" ? "max-w-2xl" : "max-w-md")}>
        <div className="flex items-start gap-3">
          <div className="grid gap-1 flex-1">
            <h2 id={tid} className="text-base font-semibold">{title}</h2>
            {description && <p id={did} className="text-sm text-muted">{description}</p>}
          </div>
          {dismissable && <button onClick={onClose} className="-m-1 p-1.5 rounded-md text-muted hover:text-fg hover:bg-hover" aria-label="Close dialog"><X size={16} aria-hidden /></button>}
        </div>
        {children}
        {footer && <div className="flex flex-wrap justify-end gap-2 pt-1">{footer}</div>}
      </div>
    </div>
  );
}
