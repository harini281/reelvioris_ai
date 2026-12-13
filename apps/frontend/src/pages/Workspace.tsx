import { lazy, Suspense, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, Check, Clapperboard, Film, Plus, Sparkles, X } from "lucide-react";
import { projects } from "@/api/services";
import { useMe, errorMessage } from "@/auth/useAuth";
import { Alert, Badge, Card, CardHeader, EmptyState } from "@/components/ui/Surface";
import { Skeleton } from "@/components/ui/Spinner";
import { buttonClasses } from "@/components/ui/Button";
import { classicUrl, duration, LANGUAGES, relativeTime } from "@/lib/format";
import { projectSeconds, projectTitle, statusInfo, weeklyActivity } from "@/lib/projects";
import { cn } from "@/lib/cn";

const ActivityChart = lazy(() => import("@/components/charts/ActivityChart"));

function greeting(d = new Date()) {
  const h = d.getHours();
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

export default function Workspace() {
  const { user, features } = useMe();
  const q = useQuery({ queryKey: ["projects"], queryFn: projects.list });
  const list = q.data ?? [];
  const stats = useMemo(() => {
    const by = (s: string[]) => list.filter((p) => s.includes(p.data.status ?? "")).length;
    return [
      { label: "Projects", value: list.length },
      { label: "Ready for review", value: by(["READY_FOR_REVIEW"]) },
      { label: "Scheduled", value: by(["SCHEDULED"]) },
      { label: "Published", value: by(["PUBLISHED"]) },
    ];
  }, [list]);
  const weeks = useMemo(() => weeklyActivity(list), [list]);
  const setup = features
    ? [
        { label: "Accounts and sign in", ok: true, note: "Working" },
        { label: "Project storage", ok: true, note: features.database === "sqlite" ? "SQLite file. Use PostgreSQL before going public" : "PostgreSQL" },
        { label: "Video rendering", ok: true, note: "FFmpeg on this server" },
        { label: "Email delivery", ok: features.email, note: features.email ? "SMTP configured" : "Links print in the server window" },
        { label: "YouTube publishing", ok: features.youtube, note: features.youtube ? "Google OAuth client set" : "Add Google OAuth client to .env" },
        { label: "Claude script writing", ok: features.ai, note: features.ai ? "Anthropic API key set" : "Add ANTHROPIC_API_KEY to .env" },
      ]
    : [];

  return (
    <div className="grid grid-cols-1 gap-6 animate-rise">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="grid gap-1">
          <p className="text-sm text-muted">{greeting()}{user?.full_name ? `, ${user.full_name.split(" ")[0]}` : ""}</p>
          <h1 className="text-2xl sm:text-[1.75rem] font-semibold tracking-[-0.02em]">Overview</h1>
        </div>
        <a href={classicUrl("create")} className={buttonClasses("primary", "md")}><Plus size={16} aria-hidden />New video</a>
      </div>

      {user && !user.email_verified && (
        <Alert tone="warn" title="Verify your email">We sent a link to {user.email}. You need a verified email before connecting YouTube.</Alert>
      )}

      <section aria-label="Totals" className="grid grid-cols-2 lg:grid-cols-4 rounded-lg bg-surface hairline shadow-1 divide-x divide-y lg:divide-y-0 divide-[var(--c-border)] overflow-hidden">
        {stats.map((s) => (
          <div key={s.label} className="px-5 py-4 grid gap-1">
            <p className="text-xs text-muted">{s.label}</p>
            {q.isPending ? <Skeleton className="h-7 w-10" /> : <p className="text-2xl font-semibold tabular">{s.value}</p>}
          </div>
        ))}
      </section>

      <div className="grid grid-cols-1 gap-6 items-start lg:grid-cols-[minmax(0,1fr)_340px]">
        <Card>
          <CardHeader title="Recent projects" description="Saved to your account and synced between devices."
            action={<a href={classicUrl("projects")} className="text-[13px] text-primary-text hover:underline inline-flex items-center gap-1 shrink-0">All projects<ArrowUpRight size={14} aria-hidden /></a>} />
          {q.isPending && <div className="px-5 pb-5 grid gap-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-12" />)}</div>}
          {q.isError && <div className="px-5 pb-5"><Alert tone="error">{errorMessage(q.error)}</Alert></div>}
          {q.isSuccess && !list.length && (
            <EmptyState icon={<Sparkles size={20} />} title="No projects yet" action={<a href={classicUrl("create")} className={buttonClasses("primary", "sm")}><Plus size={15} aria-hidden />Create your first video</a>}>
              Describe an idea and REELFORGE builds the script, scenes and subtitles.
            </EmptyState>
          )}
          {q.isSuccess && list.length > 0 && (
            <ul className="border-t border-[var(--c-border)] divide-y divide-[var(--c-border)]">
              {list.slice(0, 6).map((p) => {
                const st = statusInfo(p.data.status);
                return (
                  <li key={p.id} className="group flex items-center gap-4 px-5 py-3 hover:bg-hover transition-colors">
                    <div className="grid place-items-center h-10 w-7 rounded-sm bg-primary-soft text-primary-text shrink-0" aria-hidden><Film size={14} /></div>
                    <div className="min-w-0 flex-1">
                      <a href={classicUrl("studio", p.id)} className="block text-sm font-medium truncate hover:underline">{projectTitle(p)}</a>
                      <p className="text-xs text-muted truncate">
                        {LANGUAGES[p.data.lang ?? "en"] ?? p.data.lang} · {duration(projectSeconds(p))} · {p.data.scenes?.length ?? 0} scenes · updated {relativeTime(p.updated_at)}
                      </p>
                    </div>
                    <Badge tone={st.tone} dot className="hidden sm:inline-flex">{st.label}</Badge>
                    <a href={classicUrl("editor", p.id)} className={buttonClasses("ghost", "sm", "hidden md:inline-flex")} aria-label={`Open ${projectTitle(p)} in the video editor`}><Clapperboard size={15} aria-hidden />Edit</a>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <div className="grid grid-cols-1 gap-6 content-start min-w-0">
          <Card>
            <CardHeader title="Activity" description="Projects created per week" />
            <div className="px-3 pb-4">
              {q.isPending ? <Skeleton className="h-44 mx-2" /> : list.length ? (
                <Suspense fallback={<Skeleton className="h-44 mx-2" />}><ActivityChart data={weeks} /></Suspense>
              ) : <p className="px-2 pb-2 text-sm text-muted">Your activity appears here once you create a project.</p>}
            </div>
          </Card>
          <Card>
            <CardHeader title="Server setup" description="What this REELFORGE server can do right now." />
            <ul className="px-5 pb-4 grid gap-2.5">
              {!features && [0, 1, 2].map((i) => <Skeleton key={i} className="h-8" />)}
              {setup.map((s) => (
                <li key={s.label} className="flex items-start gap-3">
                  <span className={cn("grid place-items-center h-5 w-5 rounded-full shrink-0 mt-0.5", s.ok ? "bg-mint-soft text-mint" : "bg-surface-2 text-muted")}>
                    {s.ok ? <Check size={12} strokeWidth={3} aria-hidden /> : <X size={12} strokeWidth={3} aria-hidden />}
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm">{s.label}<span className="sr-only">: {s.ok ? "ready" : "not set up"}</span></p>
                    <p className="text-xs text-muted">{s.note}</p>
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>

      <p className="text-xs text-muted">
        The new studio is rolling out screen by screen. Links marked with an arrow open the classic studio, which uses the same account and projects.
      </p>
    </div>
  );
}
