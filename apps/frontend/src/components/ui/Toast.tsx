import { create } from "zustand";
import { CheckCircle2, Info, X, XCircle } from "lucide-react";
import { cn } from "@/lib/cn";

type Tone = "info" | "success" | "error";
export interface ToastAction { label: string; run: () => void }
interface ToastItem { id: number; tone: Tone; message: string; action?: ToastAction }
interface ToastState { items: ToastItem[]; push: (message: string, tone?: Tone, action?: ToastAction) => void; dismiss: (id: number) => void }

let seq = 0;
export const useToasts = create<ToastState>((set, get) => ({
  items: [],
  push: (message, tone = "info", action) => {
    const id = ++seq;
    set((s) => ({ items: [...s.items.slice(-3), { id, tone, message, action }] }));
    setTimeout(() => get().dismiss(id), action ? 8000 : tone === "error" ? 7000 : 4500);
  },
  dismiss: (id) => set((s) => ({ items: s.items.filter((t) => t.id !== id) })),
}));

export const toast = {
  info: (m: string, a?: ToastAction) => useToasts.getState().push(m, "info", a),
  success: (m: string, a?: ToastAction) => useToasts.getState().push(m, "success", a),
  error: (m: string, a?: ToastAction) => useToasts.getState().push(m, "error", a),
};

const icons = { info: Info, success: CheckCircle2, error: XCircle };
const tones = { info: "text-primary-text", success: "text-mint", error: "text-danger" };

export function Toaster() {
  const { items, dismiss } = useToasts();
  return (
    <div className="fixed z-50 bottom-4 right-4 left-4 sm:left-auto sm:w-96 grid gap-2 pointer-events-none max-md:bottom-20" aria-live="polite" aria-relevant="additions">
      {items.map((t) => {
        const Icon = icons[t.tone];
        return (
          <div key={t.id} role={t.tone === "error" ? "alert" : "status"} className="pointer-events-auto flex items-start gap-3 rounded-lg bg-raised px-4 py-3 shadow-3 text-sm animate-pop">
            <Icon size={18} className={cn("shrink-0 mt-px", tones[t.tone])} aria-hidden />
            <p className="flex-1 text-fg">{t.message}</p>
            {t.action && (
              <button onClick={() => { t.action!.run(); dismiss(t.id); }} className="text-sm font-semibold text-primary-text hover:underline rounded -my-0.5">{t.action.label}</button>
            )}
            <button onClick={() => dismiss(t.id)} className="text-muted hover:text-fg -m-1 p-1 rounded" aria-label="Dismiss notification">
              <X size={16} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
