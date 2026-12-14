import { useState } from "react";
import { useEditor } from "./ProjectLayout";
import { Card } from "@/components/ui/Surface";
import { Range, Segmented, Select, Textarea } from "@/components/ui/Controls";
import { inputClasses } from "@/components/ui/Field";
import { PreviewPlayer, fmtTime, usePreviewClock } from "@/components/project/PreviewPlayer";
import { sceneBackground } from "@/components/project/ProjectThumb";
import { RenderPanel } from "@/components/project/RenderPanel";
import { MAX_SCENE_SECONDS, TRANSITIONS, VISUALS, chunks, setSceneLength, total } from "@/lib/project";
import { sceneLabel } from "@/lib/templates";
import { cn } from "@/lib/cn";
import type { Scene, Transition } from "@/types/project";

export default function Editor() {
  const { project: p, update, flush, rev } = useEditor();
  const T = total(p);
  const clock = usePreviewClock(T);
  const [sel, setSel] = useState(0);
  const i = Math.min(sel, p.scenes.length - 1);
  const s = p.scenes[i];
  const select = (j: number) => { setSel(j); clock.seek(p.scenes[j].start); };
  const setScene = (patch: Partial<Scene>) => update((x) => ({ ...x, scenes: x.scenes.map((y, j) => (j === i ? { ...y, ...patch } : y)) }));
  const playIdx = p.scenes.findIndex((x) => clock.t >= x.start && clock.t < x.end);
  const musicVol = p.musicVol ?? 40;

  return (
    <div className="grid grid-cols-1 gap-5">
      <RenderPanel project={p} rev={rev} flush={flush} />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[200px_minmax(0,1fr)_300px] items-start">
        <Card className="p-2 lg:max-h-[620px] lg:overflow-y-auto" aria-label="Scenes">
          <h2 className="px-2 pt-1.5 pb-2 text-xs font-medium uppercase tracking-[0.12em] text-muted">Scenes</h2>
          <ul className="grid gap-1 max-lg:grid-flow-col max-lg:auto-cols-[160px] max-lg:overflow-x-auto max-lg:pb-1">
            {p.scenes.map((x, j) => (
              <li key={j}>
                <button onClick={() => select(j)} aria-pressed={j === i}
                  className={cn("w-full flex items-center gap-2.5 rounded-md p-1.5 text-left transition-colors", j === i ? "bg-primary-soft" : "hover:bg-hover")}>
                  <span className="h-11 w-[25px] rounded-[4px] shrink-0 ring-1 ring-black/10" style={{ background: sceneBackground(p.style, j) }} aria-hidden />
                  <span className="min-w-0">
                    <span className="block text-[13px] font-medium truncate" lang={p.lang}>{sceneLabel(p, x)}</span>
                    <span className="block text-[11px] text-muted tabular">{fmtTime(x.start)} · {x.end - x.start}s{x.trans && x.trans !== "Cut" ? ` · ${x.trans}` : ""}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </Card>

        <Card className="p-4"><PreviewPlayer project={p} clock={clock} /></Card>

        <Card className="p-4 grid gap-4" aria-label="Properties">
          <div>
            <h2 className="text-sm font-semibold" lang={p.lang}>{sceneLabel(p, s)}</h2>
            <p className="text-xs text-muted">Scene {i + 1} of {p.scenes.length}</p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1.5">
              <label htmlFor="ed-len" className="text-[13px] font-medium text-fg-2">Seconds</label>
              <input id="ed-len" type="number" min={1} max={MAX_SCENE_SECONDS} value={s.end - s.start} onChange={(e) => update((x) => setSceneLength(x, i, +e.target.value))} className={cn(inputClasses, "tabular")} />
            </div>
            <Select label="Transition in" value={s.trans ?? "Cut"} onChange={(e) => setScene({ trans: e.target.value as Transition })} disabled={i === 0}
              hint={i === 0 ? "The first scene has no transition." : undefined}>
              {TRANSITIONS.map((t) => <option key={t}>{t}</option>)}
            </Select>
          </div>
          <Textarea label="Visual direction" rows={2} value={s.visual} onChange={(e) => setScene({ visual: e.target.value })} />
          <div className="h-px bg-[var(--c-border)]" />
          <p className="text-xs font-medium uppercase tracking-[0.12em] text-muted">Whole video</p>
          <Segmented size="sm" label="Subtitle position" value={p.subPos === "mid" ? "mid" : "low"} onChange={(v) => update((x) => ({ ...x, subPos: v }))}
            options={[{ value: "low", label: "Lower third" }, { value: "mid", label: "Centre" }]} />
          <Segmented size="sm" label="Subtitle style" value={p.subStyle === "clean" ? "clean" : "pop"} onChange={(v) => update((x) => ({ ...x, subStyle: v }))}
            options={[{ value: "pop", label: "Bold pop" }, { value: "clean", label: "Clean" }]} />
          <Select label="Visual style" value={p.visual ?? "cinematic"} onChange={(e) => update((x) => ({ ...x, visual: e.target.value }))}>
            {Object.entries(VISUALS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Select>
          <Select label="Background music" value={p.music ?? "ambient"} onChange={(e) => update((x) => ({ ...x, music: e.target.value }))} hint="A generated tone, not a licensed track.">
            <option value="ambient">Ambient</option><option value="suspense">Suspense</option><option value="none">None</option>
          </Select>
          <Range label="Music volume" value={musicVol} onChange={(v) => update((x) => ({ ...x, musicVol: v }))} format={(v) => `${v}%`} />
        </Card>
      </div>

      <Card className="p-4 grid gap-3" aria-label="Timeline">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold">Timeline</h2>
          <span className="text-xs text-muted tabular">{fmtTime(T)} total</span>
        </div>
        <div className="relative grid gap-1.5 grid-cols-[72px_minmax(0,1fr)] items-center overflow-x-auto">
          <span className="text-xs text-muted">Video</span>
          <div className="relative flex h-14 min-w-[480px] gap-0.5">
            {p.scenes.map((x, j) => (
              <button key={j} onClick={() => select(j)} aria-label={`${sceneLabel(p, x)}, ${x.end - x.start} seconds`} aria-pressed={j === i}
                className={cn("relative h-full rounded-[5px] overflow-hidden text-left px-1.5 py-1 text-[11px] font-medium text-white ring-inset transition-[box-shadow]", j === i ? "ring-2 ring-white" : "ring-1 ring-black/20", j === playIdx && "brightness-110")}
                style={{ width: `${((x.end - x.start) / T) * 100}%`, background: sceneBackground(p.style, j) }}>
                <span className="block truncate drop-shadow" lang={p.lang}>{sceneLabel(p, x)}</span>
                {x.trans && x.trans !== "Cut" && j > 0 && <span className="absolute left-0 inset-y-0 w-1.5 bg-white/50" aria-hidden />}
              </button>
            ))}
          </div>
          <span className="text-xs text-muted">Subtitles</span>
          <div className="flex h-6 min-w-[480px] gap-0.5" aria-hidden>
            {p.scenes.flatMap((x, j) => {
              const c = chunks(x.narration).filter((w) => w.length);
              const n = Math.max(1, c.length);
              return (c.length ? c : [[]]).map((_, k) => (
                <span key={`${j}-${k}`} className={cn("h-full rounded-[3px]", c.length ? "bg-primary-soft ring-1 ring-inset ring-primary/30" : "bg-surface-2")} style={{ width: `${((x.end - x.start) / n / T) * 100}%` }} />
              ));
            })}
          </div>
          <span className="text-xs text-muted">Music</span>
          <div className="h-6 min-w-[480px] rounded-[3px] bg-mint-soft ring-1 ring-inset ring-mint/30" style={{ opacity: p.music === "none" ? 0.25 : 0.4 + musicVol / 170 }} aria-hidden />
          <div className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-primary" style={{ left: `calc(72px + 0.375rem + (100% - 72px - 0.375rem) * ${(clock.t / T).toFixed(4)})` }} aria-hidden />
        </div>
      </Card>
    </div>
  );
}
