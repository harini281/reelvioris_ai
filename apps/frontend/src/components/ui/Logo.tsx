import { cn } from "@/lib/cn";

export function LogoMark({ size = 28, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" className={cn("shrink-0", className)} aria-hidden>
      <defs>
        <linearGradient id="rf-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#A48DFF" />
          <stop offset="1" stopColor="#6F4EF2" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="8" fill="#0B1020" />
      <rect x=".5" y=".5" width="31" height="31" rx="7.5" fill="none" stroke="rgb(164 141 255 / .35)" />
      <path d="M12 9.5v13l10.5-6.5z" fill="url(#rf-g)" />
      <circle cx="23.5" cy="9" r="1.8" fill="#4FE0A3" />
    </svg>
  );
}

export function Logo({ collapsed, className }: { collapsed?: boolean; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark />
      {!collapsed && (
        <span className="text-[15px] font-semibold tracking-[0.08em] text-fg">
          REELFORGE<span className="ml-1 text-primary-text">AI</span>
        </span>
      )}
    </span>
  );
}

export function Avatar({ name, size = 32 }: { name: string; size?: number }) {
  const ini = name.trim().split(/\s+/).slice(0, 2).map((p) => p[0]?.toUpperCase() ?? "").join("") || "?";
  return (
    <span className="grid place-items-center shrink-0 rounded-full bg-primary-soft text-primary-text font-semibold ring-1 ring-primary/30" style={{ width: size, height: size, fontSize: size * 0.38 }} aria-hidden>
      {ini}
    </span>
  );
}
