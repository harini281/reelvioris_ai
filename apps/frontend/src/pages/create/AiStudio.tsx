import { useMemo, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { FileText, Lock, Sparkles, Wand2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Alert, Badge, Card, CardHeader } from "@/components/ui/Surface";
import { Segmented, Select, Textarea } from "@/components/ui/Controls";
import { toast } from "@/components/ui/Toast";
import { useMe, errorMessage } from "@/auth/useAuth";
import { ai } from "@/api/services";
import { useCreateProject } from "@/hooks/useProjects";
import { buildScenes, detectLang, sceneLabel, topicOf } from "@/lib/templates";
import { createProject, createWithClaude, STYLES, VISUALS, type NewProjectOptions } from "@/lib/project";
import { cn } from "@/lib/cn";
import type { Lang } from "@/types/project";

const SAMPLES = [
  "Create a 60 second video about five mysterious facts about the ocean",
  "Three strange facts about how the brain fools you",
  "Four unsolved mysteries of ancient Sri Lanka",
  "ශ්‍රී ලංකාවේ අභිරහස් ස්ථාන",
  "கடலின் மர்மங்கள்",
  "A 30 second short about three lost inventions",
];
const DURATIONS = [30, 45, 60, 90];

type Source = "claude" | "template";

export default function AiStudio() {
  const { user, features } = useMe();
  const nav = useNavigate();
  const create = useCreateProject();
  const [prompt, setPrompt] = useState("");
  const [lang, setLang] = useState<Lang>("en");
  const [langTouched, setLangTouched] = useState(false);
  const [dur, setDur] = useState(60);
  const [style, setStyle] = useState("mystery");
  const [visual, setVisual] = useState("cinematic");
  const [music, setMusic] = useState("ambient");
  const [subStyle, setSubStyle] = useState("pop");
  const claudeReady = !!features?.ai && !!user?.email_verified;
  const [source, setSource] = useState<Source>(claudeReady ? "claude" : "template");
  const [error, setError] = useState<string | null>(null);
  const [writing, setWriting] = useState(false);
  const abort = useRef<AbortController | null>(null);
  const status = useQuery({ queryKey: ["ai-status"], queryFn: ai.status, enabled: !!features?.ai && !!user?.email_verified, staleTime: 60_000 });
  const effSource: Source = claudeReady ? source : "template";

  const onPrompt = (v: string) => {
    setPrompt(v);
    if (!langTouched && v.trim()) setLang(detectLang(v));
  };
  const opts: NewProjectOptions = { prompt, dur, lang, style, visual, subStyle, music };
  const plan = useMemo(() => buildScenes(prompt || "your topic", dur, lang), [prompt, dur, lang]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    abort.current = null;
    if (prompt.trim().length < 3) return setError("Describe your idea in a few words.");
    try {
      let project;
      if (effSource === "claude") {
        setWriting(true);
        abort.current = new AbortController();
        const r = await ai.script({ prompt: prompt.trim(), language: lang, duration: dur }, abort.current.signal);
        if (abort.current.signal.aborted) return;
        project = createWithClaude(opts, r.script);
      } else project = createProject(opts);
      const saved = await create.mutateAsync(project);
      toast.success(effSource === "claude" ? "Script written by Claude. Check every fact before publishing." : "Template draft created. Replace the placeholder facts with real ones.");
      nav(`/projects/${saved.id}/storyboard`);
    } catch (err) {
      if (abort.current?.signal.aborted) return;
      setError(errorMessage(err));
    } finally {
      setWriting(false);
    }
  };
  const cancel = () => { abort.current?.abort(); setWriting(false); toast.info("Stopped. Nothing was saved. If Claude was already writing, that request may still count toward usage."); };

  const claudeReason = !features?.ai ? "Not set up on this server: add ANTHROPIC_API_KEY to .env." : !user?.email_verified ? "Verify your email to use Claude." : null;
  const busy = writing || create.isPending;

  return (
    <div className="grid grid-cols-1 gap-6 animate-rise">
      <div className="grid gap-1">
        <h1 className="text-2xl sm:text-[1.75rem] font-semibold tracking-[-0.02em]">AI Studio</h1>
        <p className="text-sm text-muted">Describe one idea. You get a timed script and storyboard you can edit, then render to a vertical MP4.</p>
      </div>

      <form onSubmit={submit} className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_340px] items-start" noValidate>
        <div className="grid grid-cols-1 gap-6 min-w-0">
          <Card className="p-5 grid grid-cols-1 gap-4">
            <Textarea label="Your idea" aside={`${prompt.length}/1000`} value={prompt} onChange={(e) => onPrompt(e.target.value)} maxLength={1000} rows={4} required
              placeholder="For example: five unexplained ocean discoveries" error={error && prompt.trim().length < 3 ? error : null} lang={lang} />
            <div className="grid grid-cols-1 gap-2 min-w-0">
              <p className="text-xs text-muted" id="samples-l">Try an idea</p>
              <div className="flex flex-wrap gap-1.5" aria-labelledby="samples-l" role="group">
                {SAMPLES.map((s) => (
                  <button key={s} type="button" onClick={() => onPrompt(s)} lang={detectLang(s)} className="h-8 px-3 rounded-full text-[13px] hairline text-fg-2 hover:bg-hover hover:text-fg max-w-full truncate">{s}</button>
                ))}
              </div>
            </div>
          </Card>

          <Card className="p-5 grid grid-cols-1 gap-5">
            <Segmented label="Video language" value={lang} onChange={(v) => { setLang(v); setLangTouched(true); }}
              options={[{ value: "en", label: "English" }, { value: "si", label: <span lang="si">සිංහල Sinhala</span> }, { value: "ta", label: <span lang="ta">தமிழ் Tamil</span> }]} />
            <p className="-mt-3 text-xs text-muted">Script, subtitles and title use this language. It follows what you type until you choose one.</p>
            <Segmented label="Length" value={String(dur)} onChange={(v) => setDur(+v)} options={DURATIONS.map((d) => ({ value: String(d), label: `${d} sec` }))} />
            <div className="grid sm:grid-cols-2 gap-4">
              <Select label="Content style" value={style} onChange={(e) => setStyle(e.target.value)}>{Object.entries(STYLES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
              <Select label="Visual style" value={visual} onChange={(e) => setVisual(e.target.value)}>{Object.entries(VISUALS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
            </div>
            <details className="group rounded-md hairline">
              <summary className="cursor-pointer select-none px-4 h-10 flex items-center text-sm font-medium text-fg-2 hover:text-fg">Sound and subtitles</summary>
              <div className="grid sm:grid-cols-2 gap-4 px-4 pb-4 pt-1">
                <Select label="Background music" value={music} onChange={(e) => setMusic(e.target.value)} hint="A generated tone, not a licensed track.">
                  <option value="ambient">Ambient</option><option value="suspense">Suspense</option><option value="none">None</option>
                </Select>
                <Select label="Subtitle style" value={subStyle} onChange={(e) => setSubStyle(e.target.value)} hint="You can change this later in the editor.">
                  <option value="pop">Bold pop</option><option value="clean">Clean</option>
                </Select>
              </div>
            </details>
          </Card>

          <fieldset className="grid gap-3">
            <legend className="text-[13px] font-medium text-fg-2 mb-2">How to write the script</legend>
            <div className="grid sm:grid-cols-2 gap-3">
              <SourceCard value="claude" current={effSource} onPick={setSource} disabled={!claudeReady} icon={<Sparkles size={18} />} title="Write with Claude"
                badge={claudeReady ? <Badge tone="primary">AI</Badge> : <Badge><Lock size={11} aria-hidden />Unavailable</Badge>}>
                {claudeReady ? "Claude drafts the narration and visuals. Uncertain claims are marked [verify]." : claudeReason}
              </SourceCard>
              <SourceCard value="template" current={effSource} onPick={setSource} icon={<FileText size={18} />} title="Start from a template" badge={<Badge>No AI</Badge>}>
                A timed structure with placeholder facts that you replace. Nothing is researched or generated.
              </SourceCard>
            </div>
          </fieldset>

          {error && prompt.trim().length >= 3 && <Alert tone="error" title="Nothing was created">{error}</Alert>}
          {writing && (
            <Alert tone="info" title="Claude is writing your script" action={<Button size="sm" variant="ghost" onClick={cancel}>Stop</Button>}>
              This usually takes 10 to 30 seconds. Your project is saved only when the script arrives.
            </Alert>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" size="lg" loading={busy} loadingText={writing ? "Writing script…" : "Creating…"}>
              <Wand2 size={17} aria-hidden />{effSource === "claude" ? "Write script with Claude" : "Create template draft"}
            </Button>
            <Link to="/projects" className="text-sm text-muted hover:text-fg">Cancel</Link>
          </div>
        </div>

        <aside className="grid gap-6 content-start lg:sticky lg:top-[calc(var(--topbar-h)+24px)]" aria-label="Plan">
          <Card>
            <CardHeader title="Scene plan" description={`${plan.length} scenes, ${dur} seconds. ${effSource === "claude" ? "Claude may adjust the split." : "Times follow the template."}`} />
            <ol className="px-5 pb-4 grid gap-1.5">
              {plan.map((s, i) => (
                <li key={i} className="flex items-center gap-3 text-sm">
                  <span className="w-5 text-xs text-muted tabular">{i + 1}</span>
                  <span className="flex-1 truncate" lang={lang}>{sceneLabel({ lang }, s)}</span>
                  <span className="text-xs text-muted tabular">{s.end - s.start}s</span>
                  <span className="h-1.5 rounded-full bg-primary/60" style={{ width: `${Math.max(6, ((s.end - s.start) / dur) * 90)}px` }} aria-hidden />
                </li>
              ))}
            </ol>
          </Card>
          <Card className="p-5 grid gap-2 text-sm">
            <p className="font-medium">Topic</p>
            <p className="text-muted" lang={lang}>{prompt.trim() ? topicOf(prompt) : "Type an idea to see the topic."}</p>
            {status.data && (
              <p className="text-xs text-muted pt-2 border-t border-[var(--c-border)] mt-1">
                Claude usage this month: <span className="tabular text-fg-2">{status.data.used_tokens_this_month.toLocaleString()}</span> of {status.data.monthly_limit.toLocaleString()} tokens
              </p>
            )}
          </Card>
        </aside>
      </form>
    </div>
  );
}

function SourceCard({ value, current, onPick, disabled, icon, title, badge, children }: {
  value: Source; current: Source; onPick: (v: Source) => void; disabled?: boolean; icon: React.ReactNode; title: string; badge: React.ReactNode; children: React.ReactNode;
}) {
  const on = current === value;
  return (
    <label className={cn("relative grid gap-2 rounded-lg p-4 hairline transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring",
      disabled ? "opacity-60 cursor-not-allowed bg-surface" : "cursor-pointer hover:border-line-strong bg-surface", on && "border-primary bg-primary-soft")}>
      <input type="radio" name="source" value={value} checked={on} disabled={disabled} onChange={() => onPick(value)} className="sr-only" />
      <div className="flex items-center gap-2.5">
        <span className={cn("grid place-items-center h-8 w-8 rounded-md", on ? "bg-primary text-primary-fg" : "bg-surface-2 text-fg-2")} aria-hidden>{icon}</span>
        <span className="font-medium text-sm flex-1">{title}</span>{badge}
      </div>
      <span className="text-[13px] text-muted leading-relaxed">{children}</span>
    </label>
  );
}
