import type { ProjectRecord } from "@/types/api";
import type { WeekPoint } from "@/components/charts/ActivityChart";

export type Tone = "neutral" | "primary" | "mint" | "warn" | "danger";

/** Status names shared with the classic studio. */
export const STATUSES: Record<string, { label: string; tone: Tone }> = {
  CREATED: { label: "Draft", tone: "neutral" },
  READY_FOR_REVIEW: { label: "Ready for review", tone: "primary" },
  APPROVED: { label: "Approved", tone: "primary" },
  SCHEDULED: { label: "Scheduled", tone: "primary" },
  PUBLISHING: { label: "Uploading", tone: "warn" },
  PUBLISHED: { label: "Published", tone: "mint" },
  FAILED: { label: "Needs attention", tone: "danger" },
};

export function statusInfo(status?: string): { label: string; tone: Tone } {
  if (!status || status === "DRAFT") return STATUSES.CREATED;
  return STATUSES[status] ?? { label: "In production", tone: "warn" };
}

export function projectTitle(p: ProjectRecord): string {
  return p.data.title || p.data.meta?.title || p.data.prompt || "Untitled project";
}

export function projectSeconds(p: ProjectRecord): number {
  const s = p.data.scenes ?? [];
  return s.length ? Math.max(...s.map((x) => x.end)) : p.data.dur ?? 0;
}

/** Projects created in each of the last n weeks, from each project's own creation time. */
export function weeklyActivity(list: ProjectRecord[], weeks = 8, now = Date.now()): WeekPoint[] {
  const W = 7 * 864e5;
  const pts = Array.from({ length: weeks }, (_, i) => {
    const end = now - (weeks - 1 - i) * W;
    return { start: end - W, end, label: new Date(end - W).toLocaleDateString(undefined, { day: "numeric", month: "short" }), count: 0 };
  });
  for (const p of list) {
    const t = p.data.created ?? Date.parse(p.updated_at);
    const pt = pts.find((x) => t > x.start && t <= x.end);
    if (pt) pt.count++;
  }
  return pts.map(({ label, count }) => ({ label, count }));
}
