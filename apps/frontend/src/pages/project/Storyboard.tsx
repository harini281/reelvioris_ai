import { useMemo, useState } from "react";
import { Link } from "react-router";
import { ArrowDown, ArrowUp, Download, Eye, History, Plus, RotateCcw, Save, Shuffle, Sparkles, Trash2, Volume2 } from "lucide-react";
import { useEditor } from "./ProjectLayout";
import { Button, buttonClasses } from "@/components/ui/Button";
import { Alert, Badge, Card, CardHeader } from "@/components/ui/Surface";
import { Textarea } from "@/components/ui/Controls";
import { TextField, inputClasses } from "@/components/ui/Field";
import { Dialog } from "@/components/ui/Dialog";
import { toast } from "@/components/ui/Toast";
import { PreviewPlayer, fmtTime, usePreviewClock } from "@/components/project/PreviewPlayer";
import { sceneBackground } from "@/components/project/ProjectThumb";
import { useMe, errorMessage } from "@/auth/useAuth";
import { ai } from "@/api/services";
import { MAX_SCENE_SECONDS, MAX_SCENES, addScene, applyClaudeScript, isPlaceholder, moveScene, pushVersion, removeScene, renderProblems, restoreVersion, setSceneLength, toSrt, total } from "@/lib/project";
import { TEMPLATES, langOf, sceneLabel, templateRewrite } from "@/lib/templates";
import { relativeTime } from "@/lib/format";
import { cn } from "@/lib/cn";
import type { Project, Scene } from "@/types/project";

const words = (s: string) => s.split(/\s+/).filter(Boolean).length;

function download(name: string, text: string, type = "text/plain") {
  const url = URL.createObjectURL(new Blob([text], { type: `${type};charset=utf-8` }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function Storyboard() {
  const { project: p, update } = useEditor();
  const { user, features } = useMe();
  const clock = usePreviewClock(total(p));
  const [confirmClaude, setConfirmClaude] = useState(false);
  const [writing, setWriting] = useState(false);
  const problems = useMemo(() => renderProblems(p), [p]);
  const placeholders = p.scenes.filter((s) => isPlaceholder(s.narration)).length;
  const claudeReady = !!features?.ai && !!user?.email_verified;
  const current = p.scenes.findIndex((s) => clock.t >= s.start && clock.t < s.end);

  const edit = (fn: (p: Project) => Project) => update((x) => ({ ...fn(x), source: x.source === "template" || x.source === "claude" ? "edited" : x.source }));
  const setScene = (i: number, patch: Partial<Scene>) => edit((x) => ({ ...x, scenes: x.scenes.map((s, j) => (j === i ? { ...s, ...patch } : s)) }));
  const remove = (i: number) => {
    const before = p.scenes;
    edit((x) => removeScene(x, i));
    toast.success(`Removed ${sceneLabel(p, p.scenes[i])}.`, { label: "Undo", run: () => update((x) => ({ ...x, scenes: before })) });
  };
  const saveVersion = () => { update(pushVersion); toast.success(`Saved script version ${p.ver}. You are now editing version ${p.ver + 1}.`); };
  const exportSrt = () => {
    download(`${p.title.replace(/[^\p{L}\p{N} _-]/gu, "").trim().slice(0, 60) || "subtitles"}.srt`, toSrt(p), "application/x-subrip");
  };
  const speak = (s: Scene) => {
    if (!("speechSynthesis" in window)) return toast.error("This browser cannot read text aloud.");
    speechSynthesis.cancel();
    const tts = TEMPLATES[langOf(p)].tts;
    const u = new SpeechSynthesisUtterance(s.narration);
    u.lang = tts;
    const v = speechSynthesis.getVoices().find((x) => x.lang.toLowerCase().startsWith(tts.slice(0, 2)));
    if (v) u.voice = v; else if (langOf(p) !== "en") toast.info(`Your browser has no ${TEMPLATES[langOf(p)].name} voice, so it may read this poorly.`);
    speechSynthesis.speak(u);
  };
  const writeWithClaude = async () => {
    setConfirmClaude(false);
    setWriting(true);
    try {
      const r = await ai.script({ prompt: p.prompt || p.title, language: langOf(p), duration: Math.min(90, Math.max(15, p.dur)) });
      update((x) => applyClaudeScript(x, r.script));
      toast.success("Claude wrote a new script. The previous one is saved in version history.");
    } catch (e) {
      toast.error(`${errorMessage(e)} Your script was not changed.`);
    } finally { setWriting(false); }
  };

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_320px] items-start">
      <div className="grid grid-cols-1 gap-4 min-w-0">
        {p.source === "template" || placeholders > 0 ? (
          <Alert tone="warn" title={`${placeholders || "Some"} ${placeholders === 1 ? "scene has" : "scenes have"} placeholder facts`}>
            This draft came from a template. Replace each placeholder with a real fact you can source{claudeReady ? ", or let Claude write the script" : ""}.
          </Alert>
        ) : p.source === "claude" ? (
          <Alert tone="info" title="Written by Claude">Check every fact before publishing. Lines marked [verify] need a source.</Alert>
        ) : null}

        <Card className="p-4 grid grid-cols-1 gap-3">
          <TextField label="Video title" value={p.title} maxLength={100} lang={p.lang}
            onChange={(e) => { const title = e.target.value; update((x) => ({ ...x, title, meta: { ...x.meta, title } })); }}
            hint={`${p.title.length}/100. Used on YouTube. The idea: ${p.prompt || "not set"}`} />
          <div className="flex flex-wrap gap-2">
            <Button variant="subtle" size="sm" onClick={() => setConfirmClaude(true)} disabled={!claudeReady} loading={writing} loadingText="Claude is writing…"
              title={claudeReady ? undefined : !features?.ai ? "Not set up on this server" : "Verify your email first"}><Sparkles size={15} aria-hidden />Rewrite with Claude</Button>
            <Button variant="secondary" size="sm" onClick={() => edit(addScene)} disabled={p.scenes.length >= MAX_SCENES}><Plus size={15} aria-hidden />Add scene</Button>
            <Button variant="secondary" size="sm" onClick={saveVersion}><Save size={15} aria-hidden />Save as version {p.ver}</Button>
            <Button variant="secondary" size="sm" onClick={exportSrt}><Download size={15} aria-hidden />Export SRT</Button>
            <Link to="../editor" className={buttonClasses("ghost", "sm", "ml-auto")}>Open video editor</Link>
          </div>
          {!claudeReady && <p className="text-xs text-muted">{!features?.ai ? "Claude rewriting needs ANTHROPIC_API_KEY on the server." : "Verify your email to use Claude."}</p>}
        </Card>

        <h2 className="sr-only">Scenes</h2>
        <ol className="grid grid-cols-1 gap-3" aria-label="Scenes">
          {p.scenes.map((s, i) => (
            <SceneCard key={i} p={p} s={s} i={i} active={i === current}
              onChange={(patch) => setScene(i, patch)} onLength={(v) => edit((x) => setSceneLength(x, i, v))}
              onMove={(d) => edit((x) => moveScene(x, i, d))} onRemove={() => remove(i)} onPreview={() => { clock.seek(s.start); clock.setPlaying(true); }}
              onSpeak={() => speak(s)} onAlt={() => update((x) => ({ ...x, scenes: x.scenes.map((y, j) => (j === i ? templateRewrite(x, i) : y)) }))} />
          ))}
        </ol>
        <Button variant="secondary" onClick={() => edit(addScene)} disabled={p.scenes.length >= MAX_SCENES} className="justify-self-start"><Plus size={16} aria-hidden />Add scene</Button>
      </div>

      <aside className="grid grid-cols-1 gap-4 content-start min-w-0 xl:sticky xl:top-[calc(var(--topbar-h)+24px)]" aria-label="Preview and history">
        <Card className="p-4 grid gap-3">
          <PreviewPlayer project={p} clock={clock} />
          <p className="text-xs text-muted text-center">A live preview. The video editor renders the real MP4.</p>
        </Card>
        <Card>
          <CardHeader title="Checks" description={`${p.scenes.length} scenes, ${total(p)}s of ${p.dur}s target`} />
          <ul className="px-5 pb-4 grid gap-2 text-[13px]">
            {problems.length === 0 && <li className="text-mint">Ready to render.</li>}
            {problems.slice(0, 6).map((x, k) => (
              <li key={k} className={cn("flex gap-2", x.level === "error" ? "text-danger" : "text-fg-2")}>
                <span className={cn("mt-1.5 h-1.5 w-1.5 rounded-full shrink-0", x.level === "error" ? "bg-danger" : "bg-warn")} aria-hidden />{x.text}
              </li>
            ))}
            {problems.length > 6 && <li className="text-muted">and {problems.length - 6} more</li>}
          </ul>
        </Card>
        <Card>
          <CardHeader title="Version history" description="Saved snapshots of the script" />
          <ul className="px-5 pb-4 grid gap-1 text-sm">
            <li className="flex items-center justify-between h-9"><span><b className="font-semibold">v{p.ver}</b> <span className="text-muted">current draft</span></span><Badge tone="primary">Editing</Badge></li>
            {[...(p.versions ?? [])].reverse().map((v) => (
              <li key={v.v} className="flex items-center justify-between h-9 border-t border-[var(--c-border)]">
                <span><b className="font-semibold">v{v.v}</b> <span className="text-muted">{relativeTime(v.t)} · {v.scenes.length} scenes</span></span>
                <Button variant="ghost" size="sm" onClick={() => { update((x) => restoreVersion(x, v.v)); toast.success(`Restored version ${v.v}. Your draft was saved as version ${p.ver}.`); }}
                  aria-label={`Restore version ${v.v}`}><RotateCcw size={14} aria-hidden />Restore</Button>
              </li>
            ))}
            {!(p.versions ?? []).length && <li className="text-[13px] text-muted flex gap-2 items-center"><History size={14} aria-hidden />No saved versions yet.</li>}
          </ul>
        </Card>
      </aside>

      <Dialog open={confirmClaude} onClose={() => setConfirmClaude(false)} title="Rewrite the whole script with Claude?"
        description="Claude writes new narration and visuals for every scene from your idea. Your current script is saved as a version first, so you can restore it."
        footer={<><Button variant="secondary" onClick={() => setConfirmClaude(false)}>Cancel</Button><Button onClick={writeWithClaude} data-autofocus><Sparkles size={15} aria-hidden />Rewrite</Button></>} />
    </div>
  );
}

function SceneCard({ p, s, i, active, onChange, onLength, onMove, onRemove, onPreview, onSpeak, onAlt }: {
  p: Project; s: Scene; i: number; active: boolean; onChange: (x: Partial<Scene>) => void; onLength: (v: number) => void; onMove: (d: -1 | 1) => void;
  onRemove: () => void; onPreview: () => void; onSpeak: () => void; onAlt: () => void;
}) {
  const label = sceneLabel(p, s);
  const len = s.end - s.start;
  const w = words(s.narration);
  const fast = w / len > 3.4;
  const placeholder = isPlaceholder(s.narration);
  return (
    <li className={cn("rounded-lg bg-surface hairline shadow-1 transition-[border-color,box-shadow]", active && "border-primary/60 shadow-glow")} aria-current={active ? "step" : undefined}>
      <header className="flex items-center gap-2 sm:gap-3 px-3 sm:px-4 pt-3.5 pb-2">
        <span className="grid place-items-center h-12 w-[27px] rounded-[5px] shrink-0 text-[10px] font-semibold text-white/90" style={{ background: sceneBackground(p.style, i) }} aria-hidden>{String(i + 1).padStart(2, "0")}</span>
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-semibold flex flex-wrap items-center gap-x-2 gap-y-1" lang={p.lang}>{label}{placeholder && <Badge tone="warn">Placeholder</Badge>}</h3>
          <p className="text-xs text-muted tabular">{fmtTime(s.start)} to {fmtTime(s.end)}</p>
        </div>
        <div className="flex items-center gap-0.5">
          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => onMove(-1)} disabled={i === 0} aria-label={`Move ${label} up`}><ArrowUp size={15} aria-hidden /></Button>
          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => onMove(1)} disabled={i === p.scenes.length - 1} aria-label={`Move ${label} down`}><ArrowDown size={15} aria-hidden /></Button>
          <Button variant="ghost" size="icon" className="h-8 w-8 hover:text-danger" onClick={onRemove} disabled={p.scenes.length <= 1} aria-label={`Remove ${label}`}><Trash2 size={15} aria-hidden /></Button>
        </div>
      </header>
      <div className="px-3 sm:px-4 pb-4 grid grid-cols-1 gap-3">
        <div className="grid sm:grid-cols-[minmax(0,1fr)_104px] gap-3">
          <Textarea label="Narration" lang={p.lang} rows={3} value={s.narration} onChange={(e) => onChange({ narration: e.target.value })}
            aside={<span className={cn(fast && "text-warn")}>{w} words{fast ? ", may be too fast" : ""}</span>} placeholder="What the narrator says in this scene" />
          <div className="grid gap-1.5 content-start">
            <label htmlFor={`len-${i}`} className="text-[13px] font-medium text-fg-2">Seconds</label>
            <input id={`len-${i}`} type="number" min={1} max={MAX_SCENE_SECONDS} value={len} onChange={(e) => onLength(+e.target.value)} className={cn(inputClasses, "tabular")} />
          </div>
        </div>
        <div className="grid gap-1.5">
          <label htmlFor={`vis-${i}`} className="text-[13px] font-medium text-fg-2">Visual direction</label>
          <input id={`vis-${i}`} value={s.visual} onChange={(e) => onChange({ visual: e.target.value })} className={inputClasses} placeholder="What the viewer sees" />
        </div>
        <div className="flex flex-wrap gap-1">
          <Button variant="ghost" size="sm" onClick={onPreview}><Eye size={14} aria-hidden />Preview scene</Button>
          <Button variant="ghost" size="sm" onClick={onSpeak} disabled={!s.narration.trim()}><Volume2 size={14} aria-hidden />Hear in browser voice</Button>
          {(s.name === "Hook" || s.name === "Ending") && <Button variant="ghost" size="sm" onClick={onAlt}><Shuffle size={14} aria-hidden />Try another template line</Button>}
        </div>
      </div>
    </li>
  );
}
