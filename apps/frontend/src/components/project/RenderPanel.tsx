import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { AlertTriangle, CheckCircle2, Clapperboard, Download, Film, RefreshCcw, Square, XCircle } from "lucide-react";
import { Button, buttonClasses } from "@/components/ui/Button";
import { Alert, Badge, Card } from "@/components/ui/Surface";
import { Spinner } from "@/components/ui/Spinner";
import { toast } from "@/components/ui/Toast";
import { ACTIVE, useRenders } from "@/hooks/useRenders";
import { renders } from "@/api/services";
import { errorMessage } from "@/auth/useAuth";
import { relativeTime } from "@/lib/format";
import { renderProblems } from "@/lib/project";
import { cn } from "@/lib/cn";
import type { Project, RenderJob } from "@/types/project";

const size = (b: number | null) => (b == null ? "" : b > 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.round(b / 1024)} KB`);

/**
 * Starts and follows a real server render. Progress comes from FFmpeg via the API;
 * nothing here is simulated.
 */
export function RenderPanel({ project, rev, flush }: { project: Project; rev: number; flush: () => Promise<boolean> }) {
  const r = useRenders(project.id);
  const [starting, setStarting] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const problems = renderProblems(project);
  const blocking = problems.filter((x) => x.level === "error");
  const latest = r.jobs.find((j) => j.status !== "expired");
  const lastDone = r.jobs.find((j) => j.status === "done");
  const prev = useRef<RenderJob | undefined>(undefined);

  useEffect(() => {
    const was = prev.current;
    if (was && ACTIVE(was) && latest?.id === was.id) {
      if (latest.status === "done") toast.success("Your MP4 is ready.");
      if (latest.status === "failed") toast.error("Rendering failed. See the editor for details.");
    }
    prev.current = latest;
  }, [latest]);

  const start = async () => {
    setStarting(true);
    try {
      const saved = await flush();
      if (!saved) throw new Error("Save your changes first. The project could not be saved to your account.");
      const job = await renders.start(project.id);
      r.put(job);
      if (job.status === "done") toast.info("Nothing changed since the last render, so it was reused.");
    } catch (e) {
      toast.error(errorMessage(e));
    } finally { setStarting(false); }
  };
  const cancel = async () => {
    if (!latest) return;
    setCancelling(true);
    try { r.put(await renders.cancel(latest.id)); } catch (e) { toast.error(errorMessage(e)); } finally { setCancelling(false); }
  };

  const stale = latest?.status === "done" && latest.project_rev < rev;
  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-center gap-3 px-5 py-4 border-b border-[var(--c-border)]">
        <div className="grid place-items-center h-9 w-9 rounded-md bg-primary-soft text-primary-text" aria-hidden><Film size={18} /></div>
        <div className="flex-1 min-w-0">
          <h2 className="text-[15px] font-semibold">Render MP4</h2>
          <p className="text-xs text-muted">1080 × 1920 · 30 fps · H.264 with AAC audio · rendered on your REELFORGE server</p>
        </div>
        {!ACTIVE(latest) && (
          <Button onClick={start} loading={starting} loadingText="Saving and starting…" disabled={blocking.length > 0}>
            {latest?.status === "done" ? <><RefreshCcw size={15} aria-hidden />Render again</> : <><Clapperboard size={15} aria-hidden />Render MP4</>}
          </Button>
        )}
      </div>
      <div className="px-5 py-4 grid gap-4" aria-live="polite">
        {blocking.map((x, k) => <Alert key={k} tone="error">{x.text}</Alert>)}
        {r.isPending && <div className="flex items-center gap-2 text-sm text-muted"><Spinner size={16} />Checking renders…</div>}
        {r.isError && <Alert tone="error">{errorMessage(r.error)}</Alert>}
        {r.isSuccess && !latest && !blocking.length && (
          <p className="text-sm text-muted">Renders your scenes with motion, burned-in subtitles, transitions and a music bed. Narration uses a voice installed on the server's computer when one exists for this language.</p>
        )}
        {latest && ACTIVE(latest) && <Progress job={latest} onCancel={cancel} cancelling={cancelling} />}
        {latest?.status === "failed" && <Alert tone="error" title="Rendering failed" action={<Button size="sm" variant="secondary" onClick={start}>Try again</Button>}>{latest.error}</Alert>}
        {latest?.status === "cancelled" && <p className="text-sm text-muted flex items-center gap-2"><XCircle size={15} aria-hidden />The last render was cancelled.</p>}
        {lastDone && !ACTIVE(latest) && (
          <div className="grid sm:grid-cols-[180px_minmax(0,1fr)] gap-5 items-start">
            <video key={lastDone.id} src={lastDone.video_url ?? undefined} controls playsInline preload="metadata" className="w-full max-w-[200px] aspect-[9/16] rounded-lg bg-black ring-1 ring-[var(--c-border)]" aria-label="Rendered video" />
            <div className="grid gap-3 content-start">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="mint"><CheckCircle2 size={12} aria-hidden />Rendered</Badge>
                {stale && <Badge tone="warn"><AlertTriangle size={12} aria-hidden />Edited since this render</Badge>}
              </div>
              <p className="text-sm text-fg-2 tabular">{lastDone.duration_s}s · {size(lastDone.size_bytes)} · {lastDone.finished_at ? relativeTime(lastDone.finished_at) : ""}</p>
              {lastDone.notes.length > 0 && <ul className="text-xs text-muted grid gap-1 list-disc pl-4">{lastDone.notes.map((n, k) => <li key={k}>{n}</li>)}</ul>}
              <div className="flex flex-wrap gap-2">
                <a href={`${lastDone.video_url}?download=true`} download className={buttonClasses("secondary", "sm")}><Download size={15} aria-hidden />Download MP4</a>
                <a href={`/?project=${encodeURIComponent(project.id)}#publish`} className={buttonClasses("ghost", "sm")}>Publish in classic studio</a>
              </div>
            </div>
          </div>
        )}
        {r.jobs.length > 1 && (
          <details className="text-sm">
            <summary className="cursor-pointer text-muted hover:text-fg w-fit">Render history ({r.jobs.length})</summary>
            <ul className="mt-2 grid gap-1">
              {r.jobs.map((j) => (
                <li key={j.id} className="flex items-center gap-3 text-[13px] h-8">
                  <Badge tone={j.status === "done" ? "mint" : j.status === "failed" ? "danger" : "neutral"}>{j.status}</Badge>
                  <span className="text-muted">{relativeTime(j.created_at)}</span>
                  {j.status === "done" && j.video_url && <a href={j.video_url} className="text-primary-text hover:underline" target="_blank" rel="noreferrer">Open</a>}
                </li>
              ))}
            </ul>
          </details>
        )}
        <p className="text-xs text-muted">Scene visuals are generated backgrounds for now, not stock footage. <Link to="../storyboard" className="underline">Edit the script</Link> to change the words.</p>
      </div>
    </Card>
  );
}

function Progress({ job, onCancel, cancelling }: { job: RenderJob; onCancel: () => void; cancelling: boolean }) {
  const pc = Math.round(job.progress * 100);
  return (
    <div className="grid gap-2.5">
      <div className="flex items-center justify-between gap-3 text-sm">
        <span className="flex items-center gap-2 font-medium"><Spinner size={15} className="text-primary-text" />{job.status === "queued" ? "Waiting to start" : job.stage}</span>
        <span className="tabular text-fg-2">{pc}%</span>
      </div>
      <div className="h-2 rounded-full bg-surface-2 overflow-hidden" role="progressbar" aria-label="Render progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pc}>
        <div className={cn("h-full rounded-full bg-primary transition-[width] duration-700 ease-out")} style={{ width: `${Math.max(2, pc)}%` }} />
      </div>
      <div className="flex items-center justify-between">
        <p className="text-xs text-muted">You can leave this page. The render keeps going on the server.</p>
        <Button variant="ghost" size="sm" onClick={onCancel} loading={cancelling} loadingText="Cancelling…"><Square size={13} aria-hidden />Cancel</Button>
      </div>
    </div>
  );
}
