import type { AiScene, Lang, Project, Scene, Transition } from "@/types/project";
import { buildMeta, buildScenes, langOf, sceneLabel, TEMPLATES, topicOf } from "./templates";

export const STYLES: Record<string, string> = { mystery: "Mystery", facts: "Interesting facts", stories: "Unusual stories", entertainment: "Entertainment" };
export const VISUALS: Record<string, string> = { cinematic: "Cinematic", documentary: "Documentary", anime: "Anime", minimal: "Minimal" };
export const PALETTES: Record<string, [string, string, string]> = {
  mystery: ["#06142b", "#1f4e8c", "#7fd1ff"], facts: ["#160a0a", "#b5001f", "#ffd400"],
  stories: ["#1e0b2a", "#6a2bb8", "#ffb3d9"], entertainment: ["#04212a", "#0f7d8c", "#d9ff4d"],
};
export const TRANSITIONS: Transition[] = ["Cut", "Fade", "Zoom", "Slide"];
export const MAX_SCENE_SECONDS = 60;
export const MAX_SCENES = 30;
export const MAX_RENDER_SECONDS = 180;

export const total = (p: Pick<Project, "scenes" | "dur">) => (p.scenes.length ? p.scenes[p.scenes.length - 1].end : p.dur);
export const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));
export const newId = () => "p" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);

/** Lay scenes end to end, keeping each length (at least 1 second). */
export function retime(scenes: Scene[]): Scene[] {
  let c = 0;
  return scenes.map((s) => {
    const l = Math.max(1, Math.round(s.end - s.start));
    const out = { ...s, start: c, end: c + l };
    c += l;
    return out;
  });
}

export function setSceneLength(p: Project, i: number, seconds: number): Project {
  const v = Math.max(1, Math.min(MAX_SCENE_SECONDS, Math.round(seconds) || 1));
  const scenes = p.scenes.map((s, j) => (j === i ? { ...s, end: s.start + v } : s));
  return { ...p, scenes: retime(scenes) };
}

export function moveScene(p: Project, i: number, d: -1 | 1): Project {
  const j = i + d;
  if (j < 0 || j >= p.scenes.length) return p;
  const sc = [...p.scenes];
  [sc[i], sc[j]] = [sc[j], sc[i]];
  return { ...p, scenes: retime(sc) };
}

/** New fact scene before the ending, with a clearly marked placeholder. */
export function addScene(p: Project): Project {
  const n = p.scenes.filter((x) => /^Fact/.test(x.name)).length + 1;
  const ei = p.scenes.findIndex((x) => x.name === "Ending");
  const sc = [...p.scenes];
  sc.splice(ei < 0 ? sc.length : ei, 0, { name: `Fact ${n}`, start: 0, end: 6, narration: "", visual: `Close up visual for fact ${n}, slow pan and zoom`, v: 0 });
  return { ...p, scenes: retime(sc) };
}

export function removeScene(p: Project, i: number): Project {
  if (p.scenes.length <= 1) return p;
  return { ...p, scenes: retime(p.scenes.filter((_, j) => j !== i)) };
}

export function pushVersion(p: Project): Project {
  return { ...p, versions: [...(p.versions ?? []), { v: p.ver, t: Date.now(), scenes: clone(p.scenes) }].slice(-20), ver: p.ver + 1 };
}

export function restoreVersion(p: Project, v: number): Project {
  const x = p.versions?.find((y) => y.v === v);
  return x ? { ...pushVersion(p), scenes: clone(x.scenes), source: "edited" } : p;
}

/** Replace the script with Claude's, keeping the old one as a version. Same mapping as the classic studio. */
export function applyClaudeScript(p: Project, script: { title?: string; scenes: AiScene[] }): Project {
  const base = pushVersion(p);
  let c = 0;
  const scenes = retime(script.scenes.map((x) => {
    const l = Math.max(1, parseInt(String(x.seconds)) || 5);
    const name = /^(Hook|Ending|Fact \d+)$/.test(x.name) ? x.name : `Fact ${++c}`;
    return { name, start: 0, end: l, narration: String(x.narration ?? ""), visual: String(x.visual ?? ""), v: 0 };
  }));
  const title = script.title ? String(script.title).slice(0, 100) : p.title;
  return { ...base, scenes, title, meta: { ...p.meta, title }, source: "claude" };
}

export interface NewProjectOptions {
  prompt: string; dur: number; lang: Lang; style: string; visual: string; subStyle: string; music: string;
}

/** A new project in the classic studio's format, with a template script. */
export function createProject(o: NewProjectOptions): Project {
  const meta = buildMeta(topicOf(o.prompt), o.style, o.lang);
  return {
    id: newId(), prompt: o.prompt.trim(), dur: o.dur, lang: o.lang, style: o.style, visual: o.visual, subStyle: o.subStyle, music: o.music, musicVol: 40,
    voice: "Narrator 01", mode: "manual", status: "CREATED", created: Date.now(), scenes: buildScenes(o.prompt, o.dur, o.lang), meta, title: meta.title,
    pub: { privacy: "private", when: "", key: "", yt: "" }, stats: null, ver: 1, versions: [], retries: 0, stage: 7, progress: 100, subPos: "low", source: "template",
  };
}

/** A new project whose first script comes from Claude (no template version is kept). */
export function createWithClaude(o: NewProjectOptions, script: { title?: string; scenes: AiScene[] }): Project {
  const p = applyClaudeScript(createProject(o), script);
  return { ...p, versions: [], ver: 1 };
}

export function duplicateProject(p: Project): Project {
  const c = clone(p);
  const title = p.title.replace(/( \(copy\))?$/, " (copy)");
  return { ...c, id: newId(), title, meta: { ...c.meta, title }, status: "CREATED", created: Date.now(), pub: { privacy: p.pub?.privacy ?? "private", when: "", key: "", yt: "" }, stats: null };
}

/** Subtitle groups of five words, the same chunking the renderer uses. */
export function chunks(text: string, n = 5): string[][] {
  const w = String(text).split(/\s+/).filter(Boolean), c: string[][] = [];
  for (let j = 0; j < w.length; j += n) c.push(w.slice(j, j + n));
  return c.length ? c : [[]];
}

export function toSrt(p: Project): string {
  const ts = (x: number) => {
    const ms = Math.round(x * 1000);
    const h = Math.floor(ms / 3600000), m = Math.floor((ms % 3600000) / 60000), s = Math.floor((ms % 60000) / 1000), r = ms % 1000;
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")},${String(r).padStart(3, "0")}`;
  };
  const out: string[] = [];
  let n = 0;
  for (const s of p.scenes) {
    const c = chunks(s.narration).filter((x) => x.length);
    const len = (s.end - s.start) / Math.max(1, c.length);
    c.forEach((w, j) => out.push(`${++n}\n${ts(s.start + j * len)} --> ${ts(s.start + (j + 1) * len)}\n${w.join(" ")}\n`));
  }
  return out.join("\n");
}

/** Template fact lines in every language end with a note that a sourced claim is still missing. */
const PLACEHOLDER_MARKS = ["goes here once the research agent is connected", "පර්යේෂණ ඒජන්තය සම්බන්ධ වූ පසු", "ஆய்வு முகவர் இணைக்கப்பட்டதும்"];
export const isPlaceholder = (text: string) => PLACEHOLDER_MARKS.some((m) => text.includes(m));

export interface Problem { level: "error" | "warn"; text: string; scene?: number }

/** Checks shown before rendering; errors match what the render engine rejects. */
export function renderProblems(p: Project): Problem[] {
  const out: Problem[] = [];
  const T = total(p);
  if (!p.scenes.length) out.push({ level: "error", text: "Add at least one scene." });
  if (p.scenes.length > MAX_SCENES) out.push({ level: "error", text: `Use at most ${MAX_SCENES} scenes.` });
  if (T > MAX_RENDER_SECONDS) out.push({ level: "error", text: "Videos can be at most 3 minutes long." });
  p.scenes.forEach((s, i) => {
    if (!s.narration.trim()) out.push({ level: "warn", text: `${sceneLabel(p, s)} has no narration, so it will have no subtitles.`, scene: i });
    if (isPlaceholder(s.narration)) out.push({ level: "warn", text: `${sceneLabel(p, s)} still has template placeholder text. Replace it with a real, sourced fact.`, scene: i });
    else if (/\[verify\]/i.test(s.narration)) out.push({ level: "warn", text: `${sceneLabel(p, s)} has a claim marked [verify]. Check it against a source.`, scene: i });
  });
  if (T !== p.dur) out.push({ level: "warn", text: `Scenes add up to ${T}s; the target was ${p.dur}s.` });
  return out;
}

export const languageName = (p: Pick<Project, "lang">) => TEMPLATES[langOf(p)].name;
export const nativeName = (p: Pick<Project, "lang">) => TEMPLATES[langOf(p)].native;
