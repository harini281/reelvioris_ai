import { useEffect } from "react";
import { NavLink, Outlet, useMatch, useOutletContext, useParams } from "react-router";
import { ArrowLeft, Clapperboard, Film, FileQuestion } from "lucide-react";
import { useProjectEditor } from "@/hooks/useProjects";
import { ConflictDialog, SaveStatus } from "@/components/project/SaveStatus";
import { Alert, Badge, Card, EmptyState } from "@/components/ui/Surface";
import { ButtonLink } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Spinner";
import { statusInfo } from "@/lib/projects";
import { nativeName } from "@/lib/project";
import { errorMessage } from "@/auth/useAuth";
import { useUi } from "@/state/ui";
import { useCrumbs } from "@/state/crumbs";
import { cn } from "@/lib/cn";
import type { Project } from "@/types/project";

export type ProjectEditor = ReturnType<typeof useProjectEditor> & { project: Project };

export function useEditor() {
  return useOutletContext<ProjectEditor>();
}

export default function ProjectLayout() {
  const { id } = useParams();
  const ed = useProjectEditor(id);
  const setLast = useUi((s) => s.setLastProject);
  const setCrumb = useCrumbs((s) => s.set);
  const base = useMatch("/projects/:id/*")?.pathnameBase ?? "";
  const p = ed.project;

  useEffect(() => { if (p) setLast(p.id); }, [p?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!base) return;
    setCrumb(base, p?.title ?? null);
    return () => setCrumb(base, null);
  }, [base, p?.title, setCrumb]);
  useEffect(() => { if (ed.state === "missing" && id === useUi.getState().lastProject) setLast(null); }, [ed.state]); // eslint-disable-line react-hooks/exhaustive-deps

  if (ed.list.isError) return <Alert tone="error">{errorMessage(ed.list.error)}</Alert>;
  if (ed.state === "missing")
    return (
      <Card><EmptyState icon={<FileQuestion size={20} />} title="This project is not in your account" action={<ButtonLink to="/projects" size="sm">Go to My projects</ButtonLink>}>
        It may have been deleted, or it belongs to another account.
      </EmptyState></Card>
    );
  if (!p) return <div className="grid gap-4"><Skeleton className="h-12 w-2/3" /><Skeleton className="h-10 w-72" /><Skeleton className="h-96" /></div>;

  const st = statusInfo(p.status);
  const tab = "inline-flex items-center gap-2 h-10 px-1 border-b-2 text-sm font-medium transition-colors -mb-px";
  return (
    <div className="grid grid-cols-1 gap-5">
      <div className="grid gap-3">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <NavLink to="/projects" className="grid place-items-center h-8 w-8 -ml-1 rounded-md text-muted hover:text-fg hover:bg-hover" aria-label="Back to My projects"><ArrowLeft size={17} aria-hidden /></NavLink>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-[-0.02em] min-w-0 flex-1 truncate" lang={p.lang}>{p.title}</h1>
          <div className="flex items-center gap-3">
            <Badge tone={st.tone} dot>{st.label}</Badge>
            <span className="text-xs text-muted hidden sm:inline" lang={p.lang}>{nativeName(p)}</span>
            <SaveStatus state={ed.state} error={ed.error} />
          </div>
        </div>
        <nav aria-label="Project sections" className="flex gap-6 border-b border-[var(--c-border)]">
          <NavLink to="storyboard" className={({ isActive }) => cn(tab, isActive ? "border-primary text-fg" : "border-transparent text-muted hover:text-fg")}><Clapperboard size={16} aria-hidden />Storyboard</NavLink>
          <NavLink to="editor" className={({ isActive }) => cn(tab, isActive ? "border-primary text-fg" : "border-transparent text-muted hover:text-fg")}><Film size={16} aria-hidden />Video editor</NavLink>
        </nav>
      </div>
      {ed.state === "error" && <Alert tone="error" title="Your last change was not saved">{ed.error} Keep this page open and try the change again.</Alert>}
      {ed.state === "offline" && <Alert tone="warn" title="Working offline">Changes are kept on this page and saved when the server is reachable again.</Alert>}
      <Outlet context={{ ...ed, project: p } satisfies ProjectEditor} />
      <ConflictDialog server={ed.conflict} onResolve={ed.resolveConflict} />
    </div>
  );
}
