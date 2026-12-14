import { forwardRef, useId, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/cn";
import { inputClasses } from "./Field";

export const FieldLabel = ({ htmlFor, children, aside }: { htmlFor?: string; children: ReactNode; aside?: ReactNode }) => (
  <div className="flex items-baseline justify-between gap-2">
    <label htmlFor={htmlFor} className="text-[13px] font-medium text-fg-2">{children}</label>
    {aside && <span className="text-xs text-muted">{aside}</span>}
  </div>
);

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement> & { label?: string; hint?: ReactNode }>(function Select({ label, hint, className, id, children, ...rest }, ref) {
  const auto = useId();
  const fid = id ?? auto;
  return (
    <div className={cn("grid gap-1.5", className)}>
      {label && <FieldLabel htmlFor={fid}>{label}</FieldLabel>}
      <div className="relative">
        <select ref={ref} id={fid} className={cn(inputClasses, "appearance-none pr-9 cursor-pointer")} {...rest}>{children}</select>
        <ChevronDown size={15} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted" aria-hidden />
      </div>
      {hint && <p className="text-xs text-muted">{hint}</p>}
    </div>
  );
});

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement> & { label?: string; aside?: ReactNode; hint?: ReactNode; error?: string | null }>(
  function Textarea({ label, aside, hint, error, className, id, ...rest }, ref) {
    const auto = useId();
    const fid = id ?? auto;
    return (
      <div className={cn("grid gap-1.5", className)}>
        {label && <FieldLabel htmlFor={fid} aside={aside}>{label}</FieldLabel>}
        <textarea ref={ref} id={fid} aria-invalid={error ? true : undefined} aria-describedby={hint || error ? `${fid}-h` : undefined}
          className={cn(inputClasses, "h-auto min-h-20 py-2.5 leading-relaxed resize-y")} {...rest} />
        {(hint || error) && <p id={`${fid}-h`} className={cn("text-xs", error ? "text-danger" : "text-muted")}>{error || hint}</p>}
      </div>
    );
  },
);

/** Radio group styled as a segmented control. Arrow keys move between options (native radio behaviour). */
export function Segmented<T extends string>({ label, value, options, onChange, name, size = "md", className }: {
  label: string; value: T; options: { value: T; label: ReactNode; hint?: string; disabled?: boolean }[]; onChange: (v: T) => void; name?: string; size?: "sm" | "md"; className?: string;
}) {
  const auto = useId();
  const nm = name ?? auto;
  return (
    <fieldset className={cn("grid gap-1.5 min-w-0", className)}>
      <legend className="text-[13px] font-medium text-fg-2 mb-1.5">{label}</legend>
      <div className="flex flex-wrap gap-1.5">
        {options.map((o) => (
          <label key={o.value} title={o.hint}
            className={cn("relative inline-flex items-center gap-2 rounded-md hairline cursor-pointer select-none transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring",
              size === "sm" ? "h-8 px-2.5 text-[13px]" : "h-9 px-3 text-sm",
              value === o.value ? "bg-primary-soft border-primary/50 text-fg font-medium" : "bg-surface-2 text-fg-2 hover:border-line-strong",
              o.disabled && "opacity-50 cursor-not-allowed")}>
            <input type="radio" name={nm} value={o.value} checked={value === o.value} disabled={o.disabled} onChange={() => onChange(o.value)} className="sr-only" />
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function Range({ label, value, onChange, min = 0, max = 100, step = 1, format = (v: number) => String(v) }: {
  label: string; value: number; onChange: (v: number) => void; min?: number; max?: number; step?: number; format?: (v: number) => string;
}) {
  const id = useId();
  return (
    <div className="grid gap-1.5">
      <FieldLabel htmlFor={id} aside={<output htmlFor={id} className="tabular text-fg-2">{format(value)}</output>}>{label}</FieldLabel>
      <input id={id} type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(+e.target.value)} className="w-full accent-[var(--c-primary)] h-5 cursor-pointer" />
    </div>
  );
}
