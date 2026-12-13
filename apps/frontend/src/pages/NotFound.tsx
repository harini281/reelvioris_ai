import { ButtonLink } from "@/components/ui/Button";

export default function NotFound({ standalone }: { standalone?: boolean }) {
  const Tag = standalone ? "main" : "section";
  return (
    <Tag id={standalone ? "main" : undefined} aria-labelledby="nf-title" className="min-h-[60dvh] grid place-items-center px-6">
      <div className="grid gap-4 text-center justify-items-center">
        <p className="font-display italic text-6xl text-primary-text">404</p>
        <h1 id="nf-title" className="text-xl font-semibold">This page does not exist</h1>
        <p className="text-sm text-muted max-w-sm">The link may be old, or the page has not moved to the new studio yet.</p>
        <div className="flex gap-2"><ButtonLink to="/workspace">Go to overview</ButtonLink><a href="/" className="h-10 px-4 grid place-items-center rounded-md text-sm text-fg-2 hover:bg-hover">Open classic studio</a></div>
      </div>
    </Tag>
  );
}
