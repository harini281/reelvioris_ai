import { useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { ArrowRight } from "lucide-react";
import { AuthHeading } from "@/layouts/AuthLayout";
import { Button } from "@/components/ui/Button";
import { Checkbox, PasswordField, TextField } from "@/components/ui/Field";
import { Alert } from "@/components/ui/Surface";
import { errorMessage, useSignIn } from "@/auth/useAuth";
import { safeNext } from "@/auth/guards";
import { ApiError } from "@/api/client";

export default function SignIn() {
  const [params] = useSearchParams();
  const nav = useNavigate();
  const signIn = useSignIn();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(false);
  const [error, setError] = useState<{ msg: string; locked: boolean } | null>(null);
  const reset = params.get("reset") === "1";
  const signedOut = params.get("expired") === "1";

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!email.trim() || !password) return setError({ msg: "Enter your email and password.", locked: false });
    signIn.mutate(
      { email: email.trim(), password, remember },
      {
        onSuccess: () => nav(safeNext(params.get("next")), { replace: true }),
        onError: (e) => setError({ msg: errorMessage(e), locked: e instanceof ApiError && e.code === "account_locked" }),
      },
    );
  };

  return (
    <>
      <AuthHeading title="Welcome back">Sign in to continue to your studio.</AuthHeading>
      {reset && <Alert tone="success" className="mb-5" title="Password changed">Sign in with your new password. Other devices were signed out.</Alert>}
      {signedOut && <Alert tone="info" className="mb-5">Your session ended. Sign in again to continue.</Alert>}
      <form onSubmit={submit} className="grid gap-4" noValidate>
        {error && (
          <Alert tone="error">
            {error.msg} {error.locked && <Link to="/forgot-password" className="underline">Reset your password</Link>}
          </Alert>
        )}
        <TextField label="Email" type="email" autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />
        <div className="grid gap-1.5">
          <PasswordField label="Password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          <Link to="/forgot-password" className="justify-self-end text-xs text-primary-text hover:underline rounded">Forgot password?</Link>
        </div>
        <Checkbox label="Keep me signed in for 30 days" description="Only on a device you trust." checked={remember} onChange={(e) => setRemember(e.target.checked)} />
        <Button type="submit" size="lg" loading={signIn.isPending} loadingText="Signing in…" className="mt-2">
          Sign in <ArrowRight size={16} aria-hidden />
        </Button>
      </form>
      <p className="mt-7 text-sm text-muted text-center">
        New to REELFORGE? <Link to={`/signup${params.get("next") ? `?next=${encodeURIComponent(params.get("next")!)}` : ""}`} className="text-primary-text font-medium hover:underline">Create an account</Link>
      </p>
    </>
  );
}
