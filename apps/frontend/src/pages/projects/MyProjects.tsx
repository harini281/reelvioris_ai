import { useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { useQueryClient } from "@tanstack/react-query";
import { Clapperboard, Copy, Film, FolderOpen, LayoutGrid, List, MoreHorizontal, Pencil, Plus, Search, SearchX, Trash2 } from "lucide-react";
import { ButtonLink, Button, buttonClasses } from "@/components/ui/Button";
import { Alert, Badge, Card, EmptyState } from "@/components/ui/Surface";
import { Skeleton } from "@/components/ui/Spinner";
import { Menu, MenuItem, MenuSeparator } from "@/components/ui/Menu";
import { Dialog } from "@/components/ui/Dialog";
import { TextField, inputClasses } from "@/components/ui/Field";
import { Select } from "@/components/ui/Controls";
import { toast } from "@/components/ui/Toast";
import { ProjectThumb } from "@/components/project/ProjectThumb";
import { PROJECTS_KEY, useCreateProject, useDeleteProject, useProjectList } from "@/hooks/useProjects";
import { errorMessage } from "@/auth/useAuth";
import { projects as api } from "@/api/services";
import { duplicateProject, nativeName, STYLES } from "@/lib/project";
import { projectSeconds, statusInfo, STATUSES } from "@/lib/projects";
import { duration, relativeTime } from "@/lib/format";
import { useUi } from "@/state/ui";
import { cn } from "@/lib/cn";
import type { StoredProject } from "@/types/project";

const SORTS = { new: "Newest first", old: "Oldest first", updated: "Recently edited", title: "Title A to Z" } as const;
type SortKey = keyof typeof SORTS;

function useFilters() {
  const [sp, setSp] = useSearchParams();
  const q = sp.get("q") ?? "", status = sp.get("status") ?? "all", sort = (sp.get("sort") as SortKey) in SORTS ? (sp.get("sort") as SortKey) : "new";
  const set = (k: string, v: string, def: string) => setSp((p) => { const n = new URLSearchParams(p); if (v === def) n.delete(k); else n.set(k, v); return n; }, { replace: true });
  return { q, status, sort, setQ: (v: string) => set("q", v, ""), setStatus: (v: string) => set("status", v, "all"), setSort: (v: string) => set("sort", v, "new"), clear: () => setSp({}, { replace: true }) };
}

export default function MyProjects() {
  const list = useProjectList();
  const f = useFilters();
  const view = useUi((s) => s.projectsView);
  const setView = useUi((s) => s.setProjectsView);
  const [renaming, setRenaming] = useState<StoredProject | null>(null);
  const [deleting, setDeleting] = useState<StoredProject | null>(null);
  const del = useDeleteProject();
  const create = useCreateProject();
  const all = list.data ?? [];

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: all.length };
    for (const p of all) { const k = p.data.status in STATUSES ? p.data.status : p.data.status === "DRAFT" ? "CREATED" : "other"; c[k] = (c[k] ?? 0) + 1; }
    return c;
  }, [all]);

  const shown = useMemo(() => {
    const q = f.q.toLowerCase().trim();
    const by: Record<SortKey, (a: StoredProject, b: StoredProject) => number> = {
      new: (a, b) => (b.data.created ?? 0) - (a.data.created ?? 0),
      old: (a, b) => (a.data.created ?? 0) - (b.data.created ?? 0),
      updated: (a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at),
      title: (a, b) => a.data.title.localeCompare(b.data.title),
    };
    return all
      .filter((p) => f.status === "all" || (p.data.status === f.status) || (f.status === "CREATED" && p.data.status === "DRAFT"))
      .filter((p) => !q || `${p.data.title} ${p.data.prompt}`.toLowerCase().includes(q))
      .sort(by[f.sort]);
  }, [all, f.q, f.status, f.sort]);

  const duplicate = (sp: StoredProject) =>
    create.mutate(duplicateProject(sp.data), { onSuccess: (n) => toast.success(`Created "${n.data.title}".`), onError: (e) => toast.error(errorMessage(e)) });

  const filters = [["all", "All"], ...Object.entries(STATUSES).map(([k, v]) => [k, v.label])].filter(([k]) => k === "all" || counts[k]);

  return (
    <div className="grid grid-cols-1 gap-5 animate-rise">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="grid gap-1">
          <h1 className="text-2xl sm:text-[1.75rem] font-semibold tracking-[-0.02em]">My projects</h1>
          <p className="text-sm text-muted">{list.isSuccess ? `${all.length} ${all.length === 1 ? "project" : "projects"}, saved to your account` : "Loading your projects"}</p>
        </div>
        <ButtonLink to="/create"><Plus size={16} aria-hidden />New video</ButtonLink>
      </div>

      {list.isError && <Alert tone="error" action={<Button size="sm" variant="secondary" onClick={() => list.refetch()}>Try again</Button>}>{errorMessage(list.error)}</Alert>}

      {all.length > 0 && (
        <div className="grid gap-3">
          <div className="flex flex-wrap gap-2 items-center">
            <div className="relative flex-1 min-w-[200px]">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted pointer-events-none" aria-hidden />
              <input type="search" value={f.q} onChange={(e) => f.setQ(e.target.value)} placeholder="Search by title or idea" aria-label="Search projects" className={cn(inputClasses, "pl-9")} />
            </div>
            <Select aria-label="Sort projects" value={f.sort} onChange={(e) => f.setSort(e.target.value)} className="w-44">
              {Object.entries(SORTS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </Select>
            <div role="group" aria-label="Layout" className="flex rounded-md hairline bg-surface-2 p-0.5">
              {([["grid", LayoutGrid, "Grid"], ["list", List, "List"]] as const).map(([v, Icon, l]) => (
                <button key={v} onClick={() => setView(v)} aria-pressed={view === v} aria-label={`${l} layout`}
                  className={cn("grid place-items-center h-8 w-9 rounded-[5px]", view === v ? "bg-raised text-fg shadow-1" : "text-muted hover:text-fg")}><Icon size={16} aria-hidden /></button>
              ))}
            </div>
          </div>
          <div role="group" aria-label="Filter by status" className="flex flex-wrap gap-1.5">
            {filters.map(([k, l]) => (
              <button key={k} onClick={() => f.setStatus(k)} aria-pressed={f.status === k}
                className={cn("h-8 px-3 rounded-full text-[13px] hairline transition-colors", f.status === k ? "bg-primary-soft border-primary/50 text-fg font-medium" : "text-fg-2 hover:bg-hover")}>
                {l} <span className="tabular text-muted ml-0.5">{counts[k] ?? 0}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {list.isPending && <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="aspect-[4/5]" />)}</div>}

      {list.isSuccess && !all.length && (
        <Card><EmptyState icon={<FolderOpen size={20} />} title="No projects yet" action={<ButtonLink to="/create" size="sm"><Plus size={15} aria-hidden />Create your first video</ButtonLink>}>
          Describe an idea in the AI Studio and it becomes a script, a storyboard and a rendered video.
        </EmptyState></Card>
      )}

      {list.isSuccess && all.length > 0 && !shown.length && (
        <Card><EmptyState icon={<SearchX size={20} />} title="No projects match" action={<Button variant="secondary" size="sm" onClick={f.clear}>Clear search and filters</Button>}>
          Try a different word, or choose another status.
        </EmptyState></Card>
      )}

      {shown.length > 0 && view === "grid" && (
        <ul className="grid grid-cols-1 min-[440px]:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4">
          {shown.map((sp, i) => (
            <li key={sp.id}><ProjectCard sp={sp} index={i} onRename={setRenaming} onDelete={setDeleting} onDuplicate={duplicate} /></li>
          ))}
        </ul>
      )}

      {shown.length > 0 && view === "list" && (
        <Card className="overflow-x-auto">
          <table className="w-full text-sm">
            <caption className="sr-only">Projects</caption>
            <thead><tr className="text-left text-xs text-muted border-b border-[var(--c-border)]">
              <th scope="col" className="font-medium px-4 py-2.5">Project</th>
              <th scope="col" className="font-medium px-3 py-2.5 hidden md:table-cell">Language</th>
              <th scope="col" className="font-medium px-3 py-2.5 hidden md:table-cell">Length</th>
              <th scope="col" className="font-medium px-3 py-2.5 hidden lg:table-cell">Edited</th>
              <th scope="col" className="font-medium px-3 py-2.5">Status</th>
              <th scope="col" className="px-3 py-2.5"><span className="sr-only">Actions</span></th>
            </tr></thead>
            <tbody className="divide-y divide-[var(--c-border)]">
              {shown.map((sp, i) => {
                const st = statusInfo(sp.data.status);
                return (
                  <tr key={sp.id} className="hover:bg-hover">
                    <td className="px-4 py-2.5"><div className="flex items-center gap-3 min-w-0">
                      <ProjectThumb style={sp.data.style} index={i} className="h-10 w-7 rounded-sm shrink-0" />
                      <div className="min-w-0"><Link to={`/projects/${sp.id}/storyboard`} className="font-medium hover:underline line-clamp-1">{sp.data.title}</Link>
                        <p className="text-xs text-muted md:hidden">{nativeName(sp.data)} · {duration(projectSeconds(sp))}</p></div>
                    </div></td>
                    <td className="px-3 py-2.5 hidden md:table-cell text-fg-2" lang={sp.data.lang}>{nativeName(sp.data)}</td>
                    <td className="px-3 py-2.5 hidden md:table-cell text-fg-2 tabular">{duration(projectSeconds(sp))}</td>
                    <td className="px-3 py-2.5 hidden lg:table-cell text-muted">{relativeTime(sp.updated_at)}</td>
                    <td className="px-3 py-2.5"><Badge tone={st.tone} dot>{st.label}</Badge></td>
                    <td className="px-3 py-2.5 text-right"><ProjectMenu sp={sp} onRename={setRenaming} onDelete={setDeleting} onDuplicate={duplicate} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      )}

      <RenameDialog sp={renaming} onClose={() => setRenaming(null)} />
      <Dialog open={!!deleting} onClose={() => setDeleting(null)} size="sm" title="Delete this project?"
        description={deleting ? `"${deleting.data.title}" and its script will be removed from your account. Rendered videos of it are kept until you render again or delete your account.` : undefined}
        footer={<><Button variant="secondary" onClick={() => setDeleting(null)} data-autofocus>Cancel</Button>
          <Button variant="danger" onClick={() => { const d = deleting!; setDeleting(null); void del(d); }}><Trash2 size={15} aria-hidden />Delete</Button></>} >
        <p className="text-xs text-muted">You can undo this for a few seconds afterwards.</p>
      </Dialog>
      {list.isSuccess && shown.length > 0 && <p className="sr-only" role="status">{shown.length} projects shown</p>}
    </div>
  );
}

function ProjectCard({ sp, index, ...actions }: { sp: StoredProject; index: number } & MenuActions) {
  const st = statusInfo(sp.data.status);
  return (
    <article className="group relative rounded-lg bg-surface hairline shadow-1 overflow-hidden hover:border-line-strong hover:shadow-2 transition-[box-shadow,border-color]">
      <ProjectThumb style={sp.data.style} index={index} className="aspect-[16/11]">
        <span className="absolute left-2.5 bottom-2.5 rounded-full bg-black/50 px-2 py-0.5 text-[11px] font-medium text-white tabular">{duration(projectSeconds(sp))}</span>
        <span lang={sp.data.lang} className="absolute right-2.5 bottom-2.5 rounded-full bg-black/50 px-2 py-0.5 text-[11px] font-medium text-white">{nativeName(sp.data)}</span>
      </ProjectThumb>
      <div className="p-3.5 grid gap-2">
        <div className="flex items-center justify-between gap-2">
          <Badge tone={st.tone} dot>{st.label}</Badge>
          <ProjectMenu sp={sp} {...actions} />
        </div>
        <h2 className="text-[14.5px] font-semibold leading-snug line-clamp-2 min-h-[2.6em]">
          <Link to={`/projects/${sp.id}/storyboard`} className="after:absolute after:inset-0 after:content-[''] focus-visible:outline-none group-has-[a:focus-visible]:ring-2">{sp.data.title}</Link>
        </h2>
        <p className="text-xs text-muted truncate">{STYLES[sp.data.style] ?? sp.data.style} · {sp.data.scenes.length} scenes · v{sp.data.ver} · edited {relativeTime(sp.updated_at)}</p>
      </div>
    </article>
  );
}

interface MenuActions { onRename: (s: StoredProject) => void; onDelete: (s: StoredProject) => void; onDuplicate: (s: StoredProject) => void }

function ProjectMenu({ sp, onRename, onDelete, onDuplicate }: { sp: StoredProject } & MenuActions) {
  const nav = useNavigate();
  return (
    <Menu label={`Actions for ${sp.data.title}`} width="w-52" className="relative z-10" trigger={({ open, id, toggle, ref }) => (
      <button ref={ref} onClick={toggle} aria-haspopup="menu" aria-expanded={open} aria-controls={open ? id : undefined} aria-label={`Actions for ${sp.data.title}`}
        className={buttonClasses("ghost", "icon", "h-8 w-8 -mr-1")}><MoreHorizontal size={17} aria-hidden /></button>
    )}>
      {(close) => (<>
        <MenuItem icon={<Clapperboard />} onSelect={() => { close(); nav(`/projects/${sp.id}/storyboard`); }}>Open storyboard</MenuItem>
        <MenuItem icon={<Film />} onSelect={() => { close(); nav(`/projects/${sp.id}/editor`); }}>Open video editor</MenuItem>
        <MenuSeparator />
        <MenuItem icon={<Pencil />} onSelect={() => { close(); onRename(sp); }}>Rename</MenuItem>
        <MenuItem icon={<Copy />} onSelect={() => { close(); onDuplicate(sp); }}>Duplicate</MenuItem>
        <MenuSeparator />
        <MenuItem icon={<Trash2 />} danger onSelect={() => { close(); onDelete(sp); }}>Delete</MenuItem>
      </>)}
    </Menu>
  );
}

function RenameDialog({ sp, onClose }: { sp: StoredProject | null; onClose: () => void }) {
  const qc = useQueryClient();
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [for_, setFor] = useState<string | null>(null);
  if (sp && for_ !== sp.id) { setFor(sp.id); setTitle(sp.data.title); setErr(null); }
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sp) return;
    const t = title.trim().slice(0, 100);
    if (!t) return setErr("Enter a title.");
    setBusy(true);
    try {
      const data = { ...sp.data, title: t, meta: { ...sp.data.meta, title: t } };
      const r = await api.save(data, sp.rev);
      qc.setQueryData<StoredProject[]>(PROJECTS_KEY, (l) => l?.map((x) => (x.id === sp.id ? { ...x, rev: r.rev, updated_at: r.updated_at, data } : x)));
      toast.success("Project renamed.");
      setFor(null);
      onClose();
    } catch (e) {
      setErr(errorMessage(e));
      void qc.invalidateQueries({ queryKey: PROJECTS_KEY });
    } finally { setBusy(false); }
  };
  return (
    <Dialog open={!!sp} onClose={() => { setFor(null); onClose(); }} title="Rename project">
      <form onSubmit={submit} className="grid gap-4">
        <TextField label="Title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={100} error={err} data-autofocus hint="Also used as the YouTube title. Up to 100 characters." />
        <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => { setFor(null); onClose(); }}>Cancel</Button><Button type="submit" loading={busy} loadingText="Saving…">Save</Button></div>
      </form>
    </Dialog>
  );
}
