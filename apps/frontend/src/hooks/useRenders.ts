import { useQuery, useQueryClient } from "@tanstack/react-query";
import { renders } from "@/api/services";
import type { RenderJob } from "@/types/project";

export const ACTIVE = (j?: RenderJob | null) => !!j && (j.status === "queued" || j.status === "rendering");

/** Render history for a project. Polls once a second while a render is running. */
export function useRenders(projectId: string) {
  const qc = useQueryClient();
  const key = ["renders", projectId];
  const q = useQuery({
    queryKey: key,
    queryFn: () => renders.list(projectId),
    refetchInterval: (query) => (query.state.data?.some(ACTIVE) ? 1000 : false),
  });
  const put = (j: RenderJob) => qc.setQueryData<RenderJob[]>(key, (l) => [j, ...(l ?? []).filter((x) => x.id !== j.id)]);
  return { ...q, jobs: q.data ?? [], put };
}
