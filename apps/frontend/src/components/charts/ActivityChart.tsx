import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useCssVars } from "@/hooks/useCssVars";

export interface WeekPoint { label: string; count: number }

/** Projects created per week. Loaded lazily so recharts is only fetched when there is data to show. */
export default function ActivityChart({ data }: { data: WeekPoint[] }) {
  const c = useCssVars(["--c-primary", "--c-muted", "--c-border", "--c-raised", "--c-text"] as const);
  return (
    <div className="h-44" role="img" aria-label={`Projects created per week: ${data.map((d) => `${d.label} ${d.count}`).join(", ")}`}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 4, left: -24, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke={c["--c-border"]} />
          <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: c["--c-muted"], fontSize: 11 }} />
          <YAxis allowDecimals={false} domain={[0, (m: number) => Math.max(3, m)]} tickLine={false} axisLine={false} tick={{ fill: c["--c-muted"], fontSize: 11 }} width={40} />
          <Tooltip cursor={{ fill: c["--c-border"] }} contentStyle={{ background: c["--c-raised"], border: "none", borderRadius: 8, color: c["--c-text"], fontSize: 12 }} formatter={(v) => [v, "Projects"]} />
          <Bar dataKey="count" fill={c["--c-primary"]} radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
