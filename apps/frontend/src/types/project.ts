/**
 * The project document both studios read and write (stored as JSON by /api/v1/projects).
 * Unknown fields written by the classic studio are kept untouched when saving.
 */
export type Lang = "en" | "si" | "ta";
export type Transition = "Cut" | "Fade" | "Zoom" | "Slide";
export type ContentStyle = "mystery" | "facts" | "stories" | "entertainment";
export type VisualStyle = "cinematic" | "documentary" | "anime" | "minimal";

export interface Scene {
  name: string;
  start: number;
  end: number;
  narration: string;
  visual: string;
  v?: number;
  trans?: Transition;
}

export interface ScriptVersion { v: number; t: number; scenes: Scene[] }

export interface Project {
  id: string;
  prompt: string;
  dur: number;
  lang: Lang | string;
  style: ContentStyle | string;
  visual?: VisualStyle | string;
  subStyle?: "pop" | "clean" | string;
  subPos?: "low" | "mid" | string;
  music?: "ambient" | "suspense" | "none" | string;
  musicVol?: number;
  voice?: string;
  mode?: string;
  status: string;
  created: number;
  scenes: Scene[];
  meta: { title: string; desc: string; tags: string; thumb?: string };
  title: string;
  pub?: { privacy: string; when: string; key: string; yt: string; approval?: string; at?: number };
  stats?: unknown;
  ver: number;
  versions?: ScriptVersion[];
  retries?: number;
  stage?: number;
  progress?: number;
  /** New studio only: where the current script came from. Classic ignores it. */
  source?: "template" | "claude" | "edited";
  [extra: string]: unknown;
}

export interface StoredProject {
  id: string;
  rev: number;
  updated_at: string;
  data: Project;
}

export interface RenderJob {
  id: string;
  project_id: string;
  project_rev: number;
  status: "queued" | "rendering" | "done" | "failed" | "cancelled" | "expired";
  progress: number;
  stage: string;
  error: string | null;
  notes: string[];
  narration: string;
  duration_s: number | null;
  size_bytes: number | null;
  created_at: string;
  finished_at: string | null;
  video_url: string | null;
}

export interface AiScene { name: string; seconds: number; narration: string; visual: string }
export interface AiScriptResponse { script: { title?: string; scenes: AiScene[] }; usage: { input_tokens: number; output_tokens: number } }
export interface AiStatus { configured: boolean; model: string; used_tokens_this_month: number; monthly_limit: number }
