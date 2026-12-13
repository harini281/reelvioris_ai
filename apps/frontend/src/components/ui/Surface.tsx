import type { HTMLAttributes, ReactNode } from "react";
import { AlertTriangle, CheckCircle2, Info, XCircle } from "lucide-react";
import { cn } from "@/lib/cn";

export function Card({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("rounded-lg bg-surface hairline shadow-1", className)} {...rest} />;
}

export function CardHeader({ title, description, action, className }: { title: ReactNode; description?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn("flex items-start justify-between gap-4 px-5 pt-4 pb-3", className)}>
      <div className="grid gap-0.5 min-w-0">
        <h2 className="text-[15px] font-semibold text-fg">{title}</h2>
        {description && <p className="text-[13px] text-muted">{description}</p>}
      </div>
      {action}
    </div>
  );
}

type Tone = "neutral" | "primary" | "mint" | "warn" | "danger";
const badgeTones: Record<Tone, string> = {
  neutral: "bg-surface-2 text-fg-2",
  primary: "bg-primary-soft text-primary-text",
  mint: "bg-mint-soft text-mint",
  warn: "bg-warn-soft text-warn",
  danger: "bg-danger-soft text-danger",
};

export function Badge({ tone = "neutral", dot, className, children }: { tone?: Tone; dot?: boolean; className?: string; children: ReactNode }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 h-[22px] px-2 rounded-full text-2xs font-medium tracking-wide", badgeTones[tone], className)}>
      {dot && <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden />}
      {children}
    </span>
  );
}

const alertStyle = {
  info: { cls: "bg-primary-soft text-fg border-primary/25", Icon: Info, ic: "text-primary-text" },
  success: { cls: "bg-mint-soft text-fg border-mint/25", Icon: CheckCircle2, ic: "text-mint" },
  warn: { cls: "bg-warn-soft text-fg border-warn/30", Icon: AlertTriangle, ic: "text-warn" },
  error: { cls: "bg-danger-soft text-fg border-danger/30", Icon: XCircle, ic: "text-danger" },
};

export function Alert({ tone = "info", title, children, className, action }: { tone?: keyof typeof alertStyle; title?: ReactNode; children?: ReactNode; className?: string; action?: ReactNode }) {
  const { cls, Icon, ic } = alertStyle[tone];
  return (
    <div role={tone === "error" ? "alert" : "status"} className={cn("flex gap-3 rounded-md border px-3.5 py-3 text-sm animate-fade", cls, className)}>
      <Icon size={18} className={cn("shrink-0 mt-px", ic)} aria-hidden />
      <div className="grid gap-1 min-w-0 flex-1">
        {title && <p className="font-medium">{title}</p>}
        {children && <div className="text-fg-2">{children}</div>}
      </div>
      {action}
    </div>
  );
}

export function EmptyState({ icon, title, children, action }: { icon?: ReactNode; title: ReactNode; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="grid justify-items-center text-center gap-3 px-6 py-12">
      {icon && <div className="grid place-items-center h-11 w-11 rounded-lg bg-primary-soft text-primary-text">{icon}</div>}
      <div className="grid gap-1 max-w-sm">
        <p className="font-medium text-fg">{title}</p>
        {children && <p className="text-sm text-muted">{children}</p>}
      </div>
      {action}
    </div>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="inline-grid place-items-center min-w-5 h-5 px-1 rounded-xs hairline bg-surface-2 text-2xs text-muted font-sans">{children}</kbd>;
}
