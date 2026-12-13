import { useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { MailCheck } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { AuthHeading } from "@/layouts/AuthLayout";
import { Button } from "@/components/ui/Button";
import { Checkbox, PasswordField, TextField } from "@/components/ui/Field";
import { Alert } from "@/components/ui/Surface";
import { toast } from "@/components/ui/Toast";
import { ME_KEY, errorMessage, useMe, useSignUp } from "@/auth/useAuth";
import { safeNext } from "@/auth/guards";
import { passwordStrength } from "@/lib/password";
import { ApiError } from "@/api/client";
import type { MeResponse } from "@/types/api";

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export default function SignUp() {
  const { me } = useMe();
  const signUp = useSignUp();
  const qc = useQueryClient();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const [f, setF] = useState({ name: "", email: "", pw: "", pw2: "", terms: false, privacy: false, marketing: false });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setF((s) => ({ ...s, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));

  const validate = () => {
    const e: Record<string, string> = {};
    if (!f.name.trim()) e.name = "Enter your name.";
    if (!EMAIL_RE.test(f.email.trim())) e.email = "Enter a valid email address.";
    const st = passwordStrength(f.pw, f.email);
    if (st.problems.length) e.pw = st.problems[0];
    if (f.pw2 !== f.pw) e.pw2 = "The passwords do not match.";
    if (!f.terms) e.terms = "Accept the Terms and Conditions to create an account.";
    if (!f.privacy) e.privacy = "Acknowledge the Privacy Policy to create an account.";
    setErrors(e);
    return !Object.keys(e).length;
  };

  const submit = (ev: FormEvent) => {
    ev.preventDefault();
    setFormError(null);
    if (!validate() || !me) return;
    signUp.mutate(
      {
        full_name: f.name.trim(), email: f.email.trim(), password: f.pw, confirm_password: f.pw2,
        accept_terms: f.terms, terms_version: me.legal.terms, ack_privacy: f.privacy, privacy_version: me.legal.privacy, marketing: f.marketing,
      },
      {
        onSuccess: async (r) => {
          const fresh = await qc.fetchQuery<MeResponse>({ queryKey: ME_KEY });
          if (fresh.user) {
            toast.success("Account created. Check your email to verify it.");
            nav(safeNext(params.get("next")), { replace: true });
          } else setSent(r.message);
        },
        onError: (e) => {
          if (e instanceof ApiError && e.code === "legal_version_changed") qc.invalidateQueries({ queryKey: ME_KEY });
          if (e instanceof ApiError && e.code === "weak_password") setErrors((s) => ({ ...s, pw: e.message }));
          else setFormError(errorMessage(e));
        },
      },
    );
  };

  if (sent)
    return (
      <div className="grid gap-5 text-center justify-items-center">
        <div className="grid place-items-center h-12 w-12 rounded-lg bg-mint-soft text-mint"><MailCheck size={22} aria-hidden /></div>
        <AuthHeading title="Check your email">{sent}</AuthHeading>
        <Link to="/signin" className="text-sm text-primary-text font-medium hover:underline">Back to sign in</Link>
      </div>
    );

  return (
    <>
      <AuthHeading title="Create your account">Start turning ideas into finished Shorts.</AuthHeading>
      <form onSubmit={submit} className="grid gap-4" noValidate>
        {formError && <Alert tone="error">{formError}</Alert>}
        <TextField label="Full name" autoComplete="name" value={f.name} onChange={set("name")} error={errors.name} required autoFocus />
        <TextField label="Email" type="email" autoComplete="email" inputMode="email" value={f.email} onChange={set("email")} error={errors.email} required />
        <PasswordField label="Password" autoComplete="new-password" value={f.pw} onChange={set("pw")} error={errors.pw} email={f.email} showStrength required
          hint="At least 10 characters, mixing three of: lowercase, uppercase, numbers, symbols." />
        <PasswordField label="Confirm password" autoComplete="new-password" value={f.pw2} onChange={set("pw2")} error={errors.pw2} required />
        <fieldset className="grid gap-3 mt-1 rounded-md hairline p-4">
          <legend className="px-1 text-[13px] font-medium text-fg-2">Agreements</legend>
          <div className="grid gap-1">
            <Checkbox checked={f.terms} onChange={set("terms")} aria-invalid={!!errors.terms || undefined}
              label={<>I accept the <Link to="/legal/terms" target="_blank" className="text-primary-text underline">Terms and Conditions</Link> <span className="text-muted">(required)</span></>} />
            {errors.terms && <p className="text-xs text-danger pl-7">{errors.terms}</p>}
          </div>
          <div className="grid gap-1">
            <Checkbox checked={f.privacy} onChange={set("privacy")} aria-invalid={!!errors.privacy || undefined}
              label={<>I have read the <Link to="/legal/privacy" target="_blank" className="text-primary-text underline">Privacy Policy</Link> <span className="text-muted">(required)</span></>} />
            {errors.privacy && <p className="text-xs text-danger pl-7">{errors.privacy}</p>}
          </div>
          <Checkbox checked={f.marketing} onChange={set("marketing")} label="Send me product news by email (optional)" description="You can turn this off at any time in account settings." />
        </fieldset>
        <Button type="submit" size="lg" loading={signUp.isPending} loadingText="Creating account…" className="mt-2" disabled={!me}>Create account</Button>
        <p className="text-xs text-muted">Connecting a YouTube channel is optional and is asked separately, later.</p>
      </form>
      <p className="mt-7 text-sm text-muted text-center">
        Already have an account? <Link to="/signin" className="text-primary-text font-medium hover:underline">Sign in</Link>
      </p>
    </>
  );
}
