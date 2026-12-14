import { useCallback, useEffect, useRef, useState } from "react";
import { Pause, Play, RotateCcw } from "lucide-react";
import type { Project } from "@/types/project";
import { chunks, total } from "@/lib/project";
import { sceneLabel } from "@/lib/templates";
import { sceneBackground } from "./ProjectThumb";
import { cn } from "@/lib/cn";

const LOOK: Record<string, string> = {
  cinematic: "contrast(1.06) saturate(1.05)", documentary: "saturate(.7) contrast(1.05) sepia(.12)",
  anime: "saturate(1.6) contrast(1.1)", minimal: "saturate(.25) contrast(1.1)",
};

export const fmtTime = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** Playback clock for the live preview. */
export function usePreviewClock(length: number) {
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(false);
  const raf = useRef(0), last = useRef(0);
  useEffect(() => {
    if (!playing) return;
    const tick = (ts: number) => {
      const dt = last.current ? Math.min(0.1, (ts - last.current) / 1000) : 0;
      last.current = ts;
      setT((x) => {
        const n = x + dt;
        if (n >= length) { setPlaying(false); return 0; }
        return n;
      });
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf.current); last.current = 0; };
  }, [playing, length]);
  useEffect(() => { if (t > length) setT(0); }, [length, t]);
  const seek = useCallback((x: number) => setT(Math.max(0, Math.min(length - 0.01, x))), [length]);
  return { t, playing, setPlaying, seek };
}

/**
 * A live approximation of the rendered frame (layout, label, timed subtitles, motion).
 * It is labelled as a preview: the MP4 comes from the server render.
 */
export function PreviewPlayer({ project: p, clock, className }: { project: Project; clock: ReturnType<typeof usePreviewClock>; className?: string }) {
  const T = total(p);
  let i = p.scenes.findIndex((s) => clock.t >= s.start && clock.t < s.end);
  if (i < 0) i = Math.max(0, p.scenes.length - 1);
  const s = p.scenes[i];
  const k = s ? Math.min(1, (clock.t - s.start) / Math.max(1, s.end - s.start)) : 0;
  const c = s ? chunks(s.narration) : [[]];
  const words = c[Math.min(c.length - 1, Math.floor(k * c.length))] ?? [];
  const key = words.reduce((a, w) => (w.length > a.length ? w : a), "");
  const pop = (p.subStyle ?? "pop") !== "clean";
  return (
    <div className={cn("grid gap-3", className)}>
      <div className="relative mx-auto w-full max-w-[280px] aspect-[9/16] rounded-[22px] overflow-hidden ring-1 ring-[var(--c-border-strong)] shadow-2 bg-[#05070d]"
        role="img" aria-label={`Preview of ${s ? sceneLabel(p, s) : "video"} at ${fmtTime(clock.t)}`} lang={p.lang}>
        <div className="absolute -inset-[8%] transition-[background] duration-500" style={{ background: sceneBackground(p.style, i, k), transform: `scale(${1 + k * 0.07}) translateX(${(i % 2 ? -1 : 1) * k * 3}%)`, filter: LOOK[p.visual ?? "cinematic"] }} />
        <span aria-hidden className="absolute left-1/2 top-[42%] -translate-x-1/2 -translate-y-1/2 aspect-square w-[66%] rounded-full border-[3px] border-white/25" />
        {s && <p className="absolute left-[6%] top-[9%] text-white font-extrabold text-[22px] leading-none drop-shadow-[0_2px_2px_rgb(0_0_0/.45)]">{sceneLabel(p, s)}</p>}
        <p className={cn("absolute inset-x-[7%] text-center text-white font-bold text-[17px] leading-[1.5] [text-shadow:0_0_6px_#000,0_2px_3px_#000]", (p.subPos ?? "low") === "mid" ? "top-[58%]" : "bottom-[15%]")}>
          {words.map((w, j) => (
            <span key={j}>
              {w === key ? (pop ? <span className="rounded-[4px] bg-[#6EE7B7] text-[#111936] px-1 [text-shadow:none]">{w}</span> : <span className="text-[#6EE7B7]">{w}</span>) : w}
              {j < words.length - 1 ? " " : ""}
            </span>
          ))}
        </p>
        <span className="absolute right-2.5 top-2.5 rounded-full bg-black/45 px-2 py-0.5 text-[10px] font-medium text-white/85">Preview</span>
      </div>
      <div className="flex items-center gap-2 max-w-[280px] w-full mx-auto">
        <button onClick={() => clock.setPlaying(!clock.playing)} className="grid place-items-center h-9 w-9 rounded-full bg-primary text-primary-fg hover:bg-primary-hover shrink-0" aria-label={clock.playing ? "Pause preview" : "Play preview"}>
          {clock.playing ? <Pause size={16} aria-hidden /> : <Play size={16} className="ml-0.5" aria-hidden />}
        </button>
        <input type="range" min={0} max={T} step={0.1} value={Math.min(clock.t, T)} onChange={(e) => clock.seek(+e.target.value)} aria-label="Preview position" className="flex-1 min-w-0 w-full accent-[var(--c-primary)]" />
        <span className="text-xs tabular text-muted w-[74px] text-right">{fmtTime(clock.t)} / {fmtTime(T)}</span>
        <button onClick={() => clock.seek(0)} className="grid place-items-center h-8 w-8 rounded-md text-muted hover:text-fg hover:bg-hover" aria-label="Back to start"><RotateCcw size={15} aria-hidden /></button>
      </div>
    </div>
  );
}
