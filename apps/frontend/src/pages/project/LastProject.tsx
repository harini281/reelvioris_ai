import { Navigate } from "react-router";
import { FolderOpen } from "lucide-react";
import { useProjectList } from "@/hooks/useProjects";
import { useUi } from "@/state/ui";
import { Card, EmptyState } from "@/components/ui/Surface";
import { ButtonLink } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Spinner";

/** /storyboard and /editor open the last project you worked on, or the most recent one. */
export default function LastProject({ tab }: { tab: "storyboard" | "editor" }) {
  const last = useUi((s) => s.lastProject);
  const list = useProjectList();
  if (list.isPending) return <Skeleton className="h-64" />;
  const all = list.data ?? [];
  const pick = all.find((p) => p.id === last) ?? [...all].sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at))[0];
  if (pick) return <Navigate to={`/projects/${pick.id}/${tab}`} replace />;
  return (
    <Card><EmptyState icon={<FolderOpen size={20} />} title="Create a project first" action={<ButtonLink to="/create" size="sm">Open AI Studio</ButtonLink>}>
      The {tab === "storyboard" ? "storyboard" : "video editor"} works on a project. Start one from an idea.
    </EmptyState></Card>
  );
}
