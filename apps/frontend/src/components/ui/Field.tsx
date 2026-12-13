import { forwardRef, useId, useState, type InputHTMLAttributes, type ReactNode } from "react";
import { Eye, EyeOff } from "lucide-react";
import { cn } from "@/lib/cn";
import { passwordStrength } from "@/lib/password";

export const inputClasses =
  "w-full h-10 rounded-md bg-surface-2 hairline px-3 text-sm text-fg placeholder:text-muted transition-[border,box-shadow] duration-150 hover:border-line-strong focus:outline-none focus:border-primary focus:ring-3 focus:ring-primary/20 aria-[invalid=true]:border-danger aria-[invalid=true]:focus:ring-danger/20";

interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  hint?: ReactNode;
  error?: string | null;
  trailing?: ReactNode;
}

export const TextField = forwardRef<HTMLInputElement, FieldProps>(function TextField({ label, hint, error, trailing, className, id, ...rest }, ref) {
  const auto = useId();
  const fid = id ?? auto;
  const hintId = `${fid}-hint`, errId = `${fid}-err`;
  const describedBy = [hint ? hintId : null, error ? errId : null].filter(Boolean).join(" ") || undefined;
  return (
    <div className={cn("grid gap-1.5", className)}>
      <label htmlFor={fid} className="text-[13px] font-medium text-fg-2">{label}</label>
      <div className="relative">
        <input ref={ref} id={fid} aria-invalid={error ? true : undefined} aria-describedby={describedBy} className={cn(inputClasses, trailing ? "pr-10" : "")} {...rest} />
        {trailing && <div className="absolute inset-y-0 right-1 flex items-center">{trailing}</div>}
      </div>
      {hint && !error && <p id={hintId} className="text-xs text-muted">{hint}</p>}
      {error && <p id={errId} className="text-xs text-danger">{error}</p>}
    </div>
  );
});

interface PasswordProps extends Omit<FieldProps, "type" | "trailing"> {
  showStrength?: boolean;
  email?: string;
}

export const PasswordField = forwardRef<HTMLInputElement, PasswordProps>(function PasswordField({ showStrength, email, value, ...rest }, ref) {
  const [show, setShow] = useState(false);
  const st = showStrength ? passwordStrength(String(value ?? ""), email) : null;
  const tones = ["bg-danger", "bg-danger", "bg-warn", "bg-mint", "bg-mint"];
  return (
    <div className="grid gap-2">
      <TextField
        ref={ref}
        type={show ? "text" : "password"}
        value={value}
        {...rest}
        trailing={
          <button type="button" onClick={() => setShow((s) => !s)} className="h-8 w-8 grid place-items-center rounded-md text-muted hover:text-fg hover:bg-hover" aria-label={show ? "Hide password" : "Show password"} aria-pressed={show}>
            {show ? <EyeOff size={16} /> : <Eye size={16} />}
          </button>
        }
      />
      {st && String(value ?? "") && (
        <div className="grid gap-1" aria-live="polite">
          <div className="flex gap-1" aria-hidden>
            {[0, 1, 2, 3].map((i) => (
              <span key={i} className={cn("h-1 flex-1 rounded-full transition-colors", i < Math.max(1, st.score) ? tones[st.score] : "bg-surface-2")} />
            ))}
          </div>
          <p className="text-xs text-muted">
            <span className="text-fg-2 font-medium">{st.label}.</span> {st.problems[0] ?? "Looks good."}
          </p>
        </div>
      )}
    </div>
  );
});

export function Checkbox({ label, description, className, id, ...rest }: InputHTMLAttributes<HTMLInputElement> & { label: ReactNode; description?: ReactNode }) {
  const auto = useId();
  const fid = id ?? auto;
  return (
    <div className={cn("flex gap-3 items-start", className)}>
      <input id={fid} type="checkbox" className="peer mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-[var(--c-primary)] rounded-xs" aria-describedby={description ? `${fid}-d` : undefined} {...rest} />
      <div className="grid gap-0.5 text-sm">
        <label htmlFor={fid} className="text-fg-2 cursor-pointer leading-5">{label}</label>
        {description && <p id={`${fid}-d`} className="text-xs text-muted">{description}</p>}
      </div>
    </div>
  );
}
