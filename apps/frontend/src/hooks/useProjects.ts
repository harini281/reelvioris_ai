import { useCallback, useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { ApiError } from "@/api/client";
import { projects } from "@/api/services";
import { toast } from "@/components/ui/Toast";
import { errorMessage } from "@/auth/useAuth";
import type { Project, StoredProject } from "@/types/project";

export const PROJECTS_KEY = ["projects"] as const;

export function useProjectList() {
  return useQuery({ queryKey: PROJECTS_KEY, queryFn: projects.list });
}

function putInCache(qc: QueryClient, sp: StoredProject) {
  qc.setQueryData<StoredProject[]>(PROJECTS_KEY, (list) => {
    if (!list) return [sp];
    return list.some((x) => x.id === sp.id) ? list.map((x) => (x.id === sp.id ? sp : x)) : [sp, ...list];
  });
}

function dropFromCache(qc: QueryClient, id: string) {
  qc.setQueryData<StoredProject[]>(PROJECTS_KEY, (list) => list?.filter((x) => x.id !== id));
}

/** Save a brand new project (rev 0) and add it to the list. */
export function useCreateProject() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (p: Project) => {
      const r = await projects.save(p, 0);
      return { id: p.id, rev: r.rev, updated_at: r.updated_at, data: p } satisfies StoredProject;
    },
    onSuccess: (sp) => putInCache(qc, sp),
  });
}

/** Delete with an Undo that saves the same project again. */
export function useDeleteProject() {
  const qc = useQueryClient();
  return useCallback(
    async (sp: StoredProject) => {
      dropFromCache(qc, sp.id);
      try {
        await projects.remove(sp.id);
      } catch (e) {
        putInCache(qc, sp);
        toast.error(errorMessage(e));
        return;
      }
      toast.success(`Deleted "${sp.data.title}".`, {
        label: "Undo",
        run: async () => {
          try {
            const r = await projects.save(sp.data, 0);
            putInCache(qc, { ...sp, rev: r.rev, updated_at: r.updated_at });
            toast.success("Project restored.");
          } catch (e) {
            toast.error(errorMessage(e));
          }
        },
      });
    },
    [qc],
  );
}

export type SaveState = "loading" | "missing" | "saved" | "dirty" | "saving" | "offline" | "error" | "conflict";

const AUTOSAVE_MS = 800;
const RETRY_MS = 5000;

/**
 * Edit one project with autosave.
 * - Every change is saved after a short pause, based on the revision we last saw.
 * - A 409 from the server means another device or the classic studio changed it:
 *   autosave stops and the person chooses which version to keep.
 * - Network errors keep the change and retry.
 */
export function useProjectEditor(id: string | undefined) {
  const qc = useQueryClient();
  const list = useProjectList();
  const stored = list.data?.find((x) => x.id === id);

  const [draft, setDraft] = useState<Project | null>(null);
  const [state, setState] = useState<SaveState>("loading");
  const [conflict, setConflict] = useState<StoredProject | null>(null);
  const [error, setError] = useState<string | null>(null);
  const latest = useRef<Project | null>(null);
  const rev = useRef(0);
  const dirty = useRef(false);
  const paused = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const inflight = useRef<Promise<void> | null>(null);

  // Load, and adopt newer server copies while there are no unsaved local changes.
  useEffect(() => {
    if (list.isPending) return;
    if (!stored) {
      if (!latest.current) setState("missing");
      return;
    }
    if (dirty.current || paused.current) return;
    if (!latest.current || latest.current.id !== stored.id || stored.rev > rev.current) {
      latest.current = stored.data;
      rev.current = stored.rev;
      setDraft(stored.data);
      setState("saved");
    }
  }, [stored, list.isPending]);

  const doSave = useCallback(async (): Promise<void> => {
    if (inflight.current) await inflight.current;
    if (!dirty.current || paused.current || !latest.current) return;
    const snapshot = latest.current;
    dirty.current = false;
    setState("saving");
    const run = (async () => {
      try {
        const r = await projects.save(snapshot, rev.current);
        rev.current = r.rev;
        putInCache(qc, { id: snapshot.id, rev: r.rev, updated_at: r.updated_at, data: snapshot });
        setError(null);
        if (dirty.current) {
          setState("dirty");
          timer.current = setTimeout(() => void doSave(), AUTOSAVE_MS);
        } else setState("saved");
      } catch (e) {
        dirty.current = true;
        if (e instanceof ApiError && e.code === "conflict") {
          paused.current = true;
          setConflict(e.extra.server as StoredProject);
          setState("conflict");
        } else if (e instanceof ApiError && (e.code === "network" || e.status >= 500)) {
          setState("offline");
          setError(errorMessage(e));
          timer.current = setTimeout(() => void doSave(), RETRY_MS);
        } else {
          setState("error");
          setError(errorMessage(e));
        }
      }
    })();
    inflight.current = run;
    await run;
    inflight.current = null;
  }, [qc]);

  const update = useCallback(
    (fn: (p: Project) => Project) => {
      if (!latest.current) return;
      const next = fn(latest.current);
      if (next === latest.current) return;
      latest.current = next;
      setDraft(next);
      dirty.current = true;
      if (!paused.current) {
        setState((s) => (s === "saving" ? s : "dirty"));
        clearTimeout(timer.current);
        timer.current = setTimeout(() => void doSave(), AUTOSAVE_MS);
      }
    },
    [doSave],
  );

  /** Save now (before rendering or leaving). Resolves true when the server has the latest copy. */
  const flush = useCallback(async () => {
    clearTimeout(timer.current);
    await doSave();
    if (inflight.current) await inflight.current;
    return !dirty.current && !paused.current;
  }, [doSave]);

  const resolveConflict = useCallback(
    async (choice: "mine" | "theirs") => {
      const server = conflict;
      if (!server) return;
      setConflict(null);
      paused.current = false;
      rev.current = server.rev;
      if (choice === "theirs") {
        dirty.current = false;
        latest.current = server.data;
        setDraft(server.data);
        putInCache(qc, server);
        setState("saved");
      } else {
        dirty.current = true;
        await doSave();
      }
    },
    [conflict, doSave, qc],
  );

  // Warn before closing the tab with unsaved changes; save when leaving the page.
  useEffect(() => {
    const onBefore = (e: BeforeUnloadEvent) => {
      if (dirty.current || inflight.current) e.preventDefault();
    };
    window.addEventListener("beforeunload", onBefore);
    return () => {
      window.removeEventListener("beforeunload", onBefore);
      clearTimeout(timer.current);
      if (dirty.current && !paused.current) void doSave();
    };
  }, [doSave]);

  return { project: draft, rev: rev.current, state, error, conflict, update, flush, resolveConflict, list };
}
