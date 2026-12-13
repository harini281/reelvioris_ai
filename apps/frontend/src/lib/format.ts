export const LANGUAGES: Record<string, string> = { en: "English", si: "Sinhala", ta: "Tamil" };

export function relativeTime(input: string | number | Date, now = Date.now()): string {
  const t = typeof input === "string" && !/Z|[+-]\d\d:?\d\d$/.test(input) ? new Date(input + "Z") : new Date(input);
  const s = Math.round((now - t.getTime()) / 1000);
  const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
  const steps: [number, Intl.RelativeTimeFormatUnit][] = [[60, "second"], [60, "minute"], [24, "hour"], [7, "day"], [4.35, "week"], [12, "month"]];
  let v = -s;
  for (const [n, unit] of steps) {
    if (Math.abs(v) < n) return rtf.format(Math.round(v), unit);
    v /= n;
  }
  return rtf.format(Math.round(v), "year");
}

export function duration(seconds: number): string {
  const m = Math.floor(seconds / 60), s = Math.round(seconds % 60);
  return m ? `${m}m ${s.toString().padStart(2, "0")}s` : `${s}s`;
}

export function initials(name: string): string {
  return name.trim().split(/\s+/).slice(0, 2).map((p) => p[0]?.toUpperCase() ?? "").join("") || "?";
}

/** Link into the classic studio, which still owns these screens until Phase 3 and 4. */
export function classicUrl(view: string, projectId?: string): string {
  return `/${projectId ? `?project=${encodeURIComponent(projectId)}` : ""}#${view}`;
}
