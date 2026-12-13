import { useState, type FormEvent } from "react";
import { Link } from "react-router";
import { MailCheck } from "lucide-react";
import { AuthHeading } from "@/layouts/AuthLayout";
import { Button } from "@/components/ui/Button";
import { TextField } from "@/components/ui/Field";
import { Alert } from "@/components/ui/Surface";
import { errorMessage } from "@/auth/useAuth";
import { auth } from "@/api/services";

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) return setError("Enter a valid email address.");
    setBusy(true);
    try { setDone((await auth.forgotPassword(email.trim())).message); } catch (e) { setError(errorMessage(e)); } finally { setBusy(false); }
  };
  if (done)
    return (
      <div className="grid gap-3">
        <div className="grid place-items-center h-12 w-12 rounded-lg bg-mint-soft text-mint mb-1"><MailCheck size={22} aria-hidden /></div>
        <AuthHeading title="Check your email">{done}</AuthHeading>
        <Link to="/signin" className="text-sm text-primary-text font-medium hover:underline">Back to sign in</Link>
      </div>
    );
  return (
    <>
      <AuthHeading title="Reset your password">Enter the email you signed up with. If it has an account, we will send a reset link.</AuthHeading>
      <form onSubmit={submit} className="grid gap-4" noValidate>
        {error && <Alert tone="error">{error}</Alert>}
        <TextField label="Email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />
        <Button type="submit" size="lg" loading={busy} loadingText="Sending…">Send reset link</Button>
      </form>
      <p className="mt-7 text-sm text-muted text-center"><Link to="/signin" className="text-primary-text font-medium hover:underline">Back to sign in</Link></p>
    </>
  );
}
