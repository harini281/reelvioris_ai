import { useMemo } from "react";
import { Link, useParams } from "react-router";
import { useQuery } from "@tanstack/react-query";
import ReactMarkdown from "react-markdown";
import { ArrowLeft } from "lucide-react";
import { legal } from "@/api/services";
import { Logo } from "@/components/ui/Logo";
import { Alert } from "@/components/ui/Surface";
import { Skeleton } from "@/components/ui/Spinner";
import { ThemeSwitcher } from "@/components/shell/Topbar";
import { SkipLink } from "@/layouts/AppLayout";
import { errorMessage, useMe } from "@/auth/useAuth";
import type { LegalKind } from "@/types/api";
import NotFound from "../NotFound";

const OWNER = "#owner-placeholder";
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const textOf = (n: React.ReactNode): string => (typeof n === "string" ? n : Array.isArray(n) ? n.map(textOf).join("") : "");

export default function LegalPage() {
  const { kind } = useParams();
  const valid = kind === "terms" || kind === "privacy";
  const { user } = useMe();
  const q = useQuery({ queryKey: ["legal", kind], queryFn: () => legal.get(kind as LegalKind), enabled: valid, staleTime: 5 * 60_000 });
  // Placeholders the owner must complete ([[OWNER: ...]]) are shown clearly, never filled in.
  const md = useMemo(() => (q.data?.markdown ?? "").replace(/\[\[OWNER:\s*([^\]]+)\]\]/g, (_m, t) => `[Owner to complete: ${t.trim()}](${OWNER})`), [q.data]);
  const toc = useMemo(() => md.split("\n").filter((l) => l.startsWith("## ")).map((l) => l.slice(3).trim()), [md]);
  if (!valid) return <NotFound standalone />;
  const title = kind === "terms" ? "Terms and Conditions" : "Privacy Policy";
  document.title = `${title} · REELFORGE AI`;

  return (
    <div className="min-h-dvh">
      <SkipLink />
      <header className="sticky top-0 z-20 bg-bg/85 backdrop-blur border-b border-[var(--c-border)]">
        <div className="mx-auto max-w-6xl h-14 px-5 flex items-center gap-4">
          <Link to={user ? "/workspace" : "/signin"} className="rounded-md" aria-label="REELFORGE AI"><span className="sm:hidden"><Logo collapsed /></span><span className="hidden sm:inline-flex"><Logo /></span></Link>
          <nav aria-label="Legal documents" className="ml-auto flex items-center gap-0.5 sm:gap-1 text-sm">
            {(["terms", "privacy"] as const).map((k) => (
              <Link key={k} to={`/legal/${k}`} aria-current={k === kind ? "page" : undefined}
                className={`h-8 px-3 grid place-items-center rounded-md ${k === kind ? "bg-primary-soft text-fg font-medium" : "text-fg-2 hover:bg-hover"}`}>{k === "terms" ? "Terms" : "Privacy"}</Link>
            ))}
            <ThemeSwitcher />
          </nav>
        </div>
      </header>
      <div className="mx-auto max-w-6xl px-5 py-10 grid lg:grid-cols-[220px_minmax(0,1fr)] gap-10">
        <aside className="hidden lg:block">
          <nav aria-label="On this page" className="sticky top-24 grid gap-1 text-[13px]">
            <p className="text-2xs uppercase tracking-[0.12em] text-muted mb-2">On this page</p>
            {toc.map((t) => <a key={t} href={`#${slug(t)}`} className="text-muted hover:text-fg py-0.5">{t}</a>)}
          </nav>
        </aside>
        <main id="main" tabIndex={-1} className="outline-none min-w-0 max-w-3xl">
          <Link to={user ? "/workspace" : "/signin"} className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-fg mb-6"><ArrowLeft size={15} aria-hidden />{user ? "Back to workspace" : "Back to sign in"}</Link>
          {q.isPending && <div className="grid gap-3"><Skeleton className="h-9 w-2/3" /><Skeleton className="h-4 w-full" /><Skeleton className="h-4 w-5/6" /><Skeleton className="h-4 w-4/6" /></div>}
          {q.isError && <Alert tone="error">{errorMessage(q.error)}</Alert>}
          {q.data && (
            <article className="legal">
              <p className="text-xs text-muted mb-3">Version {q.data.version}</p>
              <ReactMarkdown
                components={{
                  h1: ({ children }) => <h1 className="text-3xl font-semibold tracking-tight mb-6">{children}</h1>,
                  h2: ({ children }) => <h2 id={slug(textOf(children))} className="scroll-mt-24 text-lg font-semibold mt-10 mb-3">{children}</h2>,
                  h3: ({ children }) => <h3 className="font-semibold mt-6 mb-2">{children}</h3>,
                  p: ({ children }) => <p className="text-[15px] leading-7 text-fg-2 mb-4">{children}</p>,
                  ul: ({ children }) => <ul className="list-disc pl-5 mb-4 grid gap-1.5 text-[15px] leading-7 text-fg-2">{children}</ul>,
                  ol: ({ children }) => <ol className="list-decimal pl-5 mb-4 grid gap-1.5 text-[15px] leading-7 text-fg-2">{children}</ol>,
                  strong: ({ children }) => <strong className="text-fg font-semibold">{children}</strong>,
                  a: ({ href, children }) =>
                    href === OWNER ? (
                      <mark className="bg-warn-soft text-warn rounded-xs px-1 font-medium">{children}</mark>
                    ) : (
                      <a href={href} className="text-primary-text underline" rel="noopener noreferrer" target={href?.startsWith("http") ? "_blank" : undefined}>{children}</a>
                    ),
                }}
              >
                {md}
              </ReactMarkdown>
            </article>
          )}
        </main>
      </div>
    </div>
  );
}
