import { AlertTriangle, Check, CloudOff, Loader2, Pencil } from "lucide-react";
import type { SaveState } from "@/hooks/useProjects";
import type { StoredProject } from "@/types/project";
import { Dialog } from "@/components/ui/Dialog";
import { Button } from "@/components/ui/Button";
import { relativeTime } from "@/lib/format";
import { cn } from "@/lib/cn";

const MAP: Record<SaveState, { label: string; Icon: typeof Check; cls: string }> = {
  loading: { label: "Loading", Icon: Loader2, cls: "text-muted [&>svg]:animate-spin" },
  missing: { label: "Not found", Icon: AlertTriangle, cls: "text-danger" },
  saved: { label: "Saved to your account", Icon: Check, cls: "text-mint" },
  dirty: { label: "Unsaved changes", Icon: Pencil, cls: "text-muted" },
  saving: { label: "Saving", Icon: Loader2, cls: "text-muted [&>svg]:animate-spin" },
  offline: { label: "Offline. Will retry", Icon: CloudOff, cls: "text-warn" },
  error: { label: "Not saved", Icon: AlertTriangle, cls: "text-danger" },
  conflict: { label: "Changed elsewhere", Icon: AlertTriangle, cls: "text-warn" },
};

export function SaveStatus({ state, error }: { state: SaveState; error?: string | null }) {
  const m = MAP[state];
  return (
    <span role="status" aria-live="polite" title={error ?? undefined} className={cn("inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap", m.cls)}>
      <m.Icon size={14} aria-hidden />{m.label}
    </span>
  );
}

export function ConflictDialog({ server, onResolve }: { server: StoredProject | null; onResolve: (c: "mine" | "theirs") => void }) {
  return (
    <Dialog open={!!server} onClose={() => {}} dismissable={false} title="This project changed somewhere else"
      description={server ? `Another device or the classic studio saved a newer version ${relativeTime(server.updated_at)}. Autosave is paused until you choose.` : undefined}
      footer={<>
        <Button variant="secondary" onClick={() => onResolve("theirs")}>Use the other version</Button>
        <Button onClick={() => onResolve("mine")} data-autofocus>Keep my changes</Button>
      </>}>
      <p className="text-sm text-fg-2">Keeping your changes replaces the other version. Using the other version discards the edits you made here since your last save.</p>
    </Dialog>
  );
}
