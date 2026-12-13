import { useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { useQueryClient } from "@tanstack/react-query";
import { FileText } from "lucide-react";
import { AuthHeading } from "@/layouts/AuthLayout";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Field";
import { Alert } from "@/components/ui/Surface";
import { ME_KEY, errorMessage, useMe, useSignOut } from "@/auth/useAuth";
import { safeNext } from "@/auth/guards";
import { legal } from "@/api/services";
import type { LegalKind } from "@/types/api";

const NAMES: Record<LegalKind, string> = { terms: "Terms and Conditions", privacy: "Privacy Policy" };

export default function Reaccept() {
  const { user, me } = useMe();
  const qc = useQueryClient();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const signOut = useSignOut();
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pending = user?.needs_acceptance ?? [];

  if (!user || !me) return null;
  if (!pending.length)
    return (
      <>
        <AuthHeading title="You are up to date">You have accepted the current Terms and Privacy Policy.</AuthHeading>
        <Link to="/workspace" className="text-sm text-primary-text hover:underline">Go to your workspace</Link>
      </>
    );

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!pending.every((d) => checked[d.kind])) return setError("Tick each box to continue, or sign out.");
    setBusy(true);
    setError(null);
    try {
      // Accept exactly the version the person was shown.
      for (const d of pending) await legal.accept(d.kind, d.version);
      await qc.invalidateQueries({ queryKey: ME_KEY });
      nav(safeNext(params.get("next")), { replace: true });
    } catch (e) {
      setError(errorMessage(e));
      qc.invalidateQueries({ queryKey: ME_KEY });
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <AuthHeading title="We updated our policies">Please review the changes before you continue. Your projects are safe either way.</AuthHeading>
      <form onSubmit={submit} className="grid gap-4">
        {error && <Alert tone="error">{error}</Alert>}
        {pending.map(({ kind: k, version }) => (
          <div key={k} className="rounded-md hairline p-4 grid gap-3">
            <div className="flex items-center gap-2 text-sm font-medium"><FileText size={16} className="text-primary-text" aria-hidden />{NAMES[k]} <span className="text-muted font-normal">version {version}</span></div>
            <Link to={`/legal/${k}`} target="_blank" className="text-sm text-primary-text underline justify-self-start">Read the {NAMES[k]}</Link>
            <Checkbox checked={!!checked[k]} onChange={(e) => setChecked((s) => ({ ...s, [k]: e.target.checked }))}
              label={k === "terms" ? "I accept the updated Terms and Conditions" : "I have read the updated Privacy Policy"} />
          </div>
        ))}
        <Button type="submit" size="lg" loading={busy} loadingText="Saving…">Continue</Button>
        <Button variant="ghost" onClick={() => signOut.mutate(undefined, { onSettled: () => nav("/signin", { replace: true }) })}>Sign out instead</Button>
      </form>
    </>
  );
}
