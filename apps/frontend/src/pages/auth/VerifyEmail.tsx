import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { MailCheck, MailWarning, MailOpen } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { AuthHeading } from "@/layouts/AuthLayout";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Spinner } from "@/components/ui/Spinner";
import { toast } from "@/components/ui/Toast";
import { ME_KEY, errorMessage, useMe } from "@/auth/useAuth";
import { auth } from "@/api/services";
import { useOneTimeToken } from "./tokenParam";

type State = { s: "idle" } | { s: "checking" } | { s: "ok" } | { s: "error"; msg: string };

export default function VerifyEmail() {
  const token = useOneTimeToken();
  const { user } = useMe();
  const qc = useQueryClient();
  const [st, setSt] = useState<State>(token ? { s: "checking" } : { s: "idle" });
  const [resending, setResending] = useState(false);
  const ran = useRef(false);

  useEffect(() => {
    if (!token || ran.current) return;
    ran.current = true;
    auth.verifyEmail(token)
      .then(() => { setSt({ s: "ok" }); qc.invalidateQueries({ queryKey: ME_KEY }); })
      .catch((e) => setSt({ s: "error", msg: errorMessage(e) }));
  }, [token, qc]);

  const resend = async () => {
    setResending(true);
    try { toast.success((await auth.resendVerification()).message); } catch (e) { toast.error(errorMessage(e)); } finally { setResending(false); }
  };

  const icon = (I: typeof MailCheck, tone: string) => <div className={`grid place-items-center h-12 w-12 rounded-lg mb-1 ${tone}`}><I size={22} aria-hidden /></div>;

  if (st.s === "checking")
    return <div className="grid justify-items-center gap-3 py-10" role="status"><Spinner size={24} className="text-primary-text" /><p className="text-sm text-muted">Verifying your email…</p></div>;
  if (st.s === "ok")
    return (
      <div className="grid gap-3">
        {icon(MailCheck, "bg-mint-soft text-mint")}
        <AuthHeading title="Email verified">Thanks. Your email address is confirmed.</AuthHeading>
        <ButtonLink to={user ? "/workspace" : "/signin"} size="lg">{user ? "Go to your workspace" : "Sign in"}</ButtonLink>
      </div>
    );
  return (
    <div className="grid gap-3">
      {st.s === "error" ? icon(MailWarning, "bg-danger-soft text-danger") : icon(MailOpen, "bg-primary-soft text-primary-text")}
      <AuthHeading title={st.s === "error" ? "This link did not work" : user?.email_verified ? "Your email is verified" : "Check your inbox"}>
        {st.s === "error" ? st.msg : user?.email_verified ? "Nothing else to do here." : user ? `We sent a verification link to ${user.email}. It expires after a while, so request a new one if needed.` : "Open the verification link from your email. Sign in to request a new link."}
      </AuthHeading>
      {user && !user.email_verified && <Button onClick={resend} loading={resending} loadingText="Sending…" size="lg">Send a new link</Button>}
      {!user && <ButtonLink to="/signin" size="lg">Sign in</ButtonLink>}
      {user && <Link to="/workspace" className="text-sm text-center text-primary-text hover:underline mt-2">Back to workspace</Link>}
    </div>
  );
}
