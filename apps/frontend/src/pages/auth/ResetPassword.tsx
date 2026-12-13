import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { useQueryClient } from "@tanstack/react-query";
import { AuthHeading } from "@/layouts/AuthLayout";
import { Button } from "@/components/ui/Button";
import { PasswordField } from "@/components/ui/Field";
import { Alert } from "@/components/ui/Surface";
import { ME_KEY, errorMessage } from "@/auth/useAuth";
import { auth } from "@/api/services";
import { passwordStrength } from "@/lib/password";
import { useOneTimeToken } from "./tokenParam";

export default function ResetPassword() {
  const token = useOneTimeToken();
  const nav = useNavigate();
  const qc = useQueryClient();
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<{ pw?: string; pw2?: string; form?: string }>({});

  if (!token)
    return (
      <>
        <AuthHeading title="Reset link missing">Open the full link from your reset email, or request a new one.</AuthHeading>
        <Link to="/forgot-password" className="text-sm text-primary-text font-medium hover:underline">Request a new link</Link>
      </>
    );

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const p = passwordStrength(pw).problems[0];
    const errs = { pw: p, pw2: pw !== pw2 ? "The passwords do not match." : undefined };
    setErrors(errs);
    if (errs.pw || errs.pw2) return;
    setBusy(true);
    try {
      await auth.resetPassword({ token, password: pw, confirm_password: pw2 });
      await qc.invalidateQueries({ queryKey: ME_KEY });
      nav("/signin?reset=1", { replace: true });
    } catch (e) {
      setErrors({ form: errorMessage(e) });
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <AuthHeading title="Choose a new password">Every device signed in to your account will be signed out.</AuthHeading>
      <form onSubmit={submit} className="grid gap-4" noValidate>
        {errors.form && <Alert tone="error" action={<Link to="/forgot-password" className="text-xs underline whitespace-nowrap">New link</Link>}>{errors.form}</Alert>}
        <PasswordField label="New password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} error={errors.pw} showStrength required autoFocus />
        <PasswordField label="Confirm new password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} error={errors.pw2} required />
        <Button type="submit" size="lg" loading={busy} loadingText="Saving…">Save new password</Button>
      </form>
    </>
  );
}
