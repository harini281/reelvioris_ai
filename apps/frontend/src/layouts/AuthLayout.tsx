import { Link, Outlet } from "react-router";
import { Logo } from "@/components/ui/Logo";
import { SkipLink } from "./AppLayout";
import { ThemeSwitcher } from "@/components/shell/Topbar";

const FRAMES = ["Hook", "Fact 1", "Fact 2", "Ending"];

/** Split screen: a quiet cinematic panel beside the form. The panel stays dark in both themes. */
export function AuthLayout() {
  return (
    <div className="min-h-dvh grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
      <SkipLink />
      <aside className="relative hidden lg:flex flex-col justify-between overflow-hidden p-10 text-[#e9ecf5] bg-[#060912]" aria-label="About REELFORGE AI">
        <div aria-hidden className="absolute inset-0 opacity-[.55] [background:radial-gradient(60%_50%_at_20%_10%,rgb(139_108_255/.28),transparent_70%),radial-gradient(40%_40%_at_90%_90%,rgb(79_224_163/.12),transparent_70%)]" />
        <div aria-hidden className="absolute inset-0 opacity-[.07] [background-image:linear-gradient(rgb(255_255_255)_1px,transparent_1px),linear-gradient(90deg,rgb(255_255_255)_1px,transparent_1px)] [background-size:48px_48px] [mask-image:radial-gradient(70%_60%_at_50%_40%,black,transparent)]" />
        <Link to="/workspace" className="relative w-fit rounded-md"><Logo className="[&_span]:text-[#e9ecf5]" /></Link>
        <div className="relative grid gap-8 max-w-lg">
          <h2 className="font-display italic text-[3.4rem] leading-[1.02] tracking-[-0.01em]">
            Ideas into<br />cinematic reality.
          </h2>
          <p className="text-[15px] text-[#b3bbd0] max-w-md leading-relaxed">
            Write the idea, shape the script, render a vertical MP4 with subtitles in English, Sinhala or Tamil, then publish with your approval.
          </p>
          <div className="flex gap-2" aria-hidden>
            {FRAMES.map((f, i) => (
              <div key={f} className="relative h-28 w-16 rounded-md overflow-hidden ring-1 ring-white/10" style={{ background: `linear-gradient(${160 + i * 25}deg, #131a30, ${["#2a1f63", "#1b2a52", "#14324a", "#2c1d55"][i]})` }}>
                <span className="absolute left-1.5 top-1.5 text-[9px] font-medium tracking-wide text-white/70">{f}</span>
                <span className="absolute inset-x-1.5 bottom-2 h-1 rounded-full bg-white/15"><span className="block h-full rounded-full bg-[#4fe0a3]" style={{ width: `${25 * (i + 1)}%` }} /></span>
              </div>
            ))}
          </div>
        </div>
        <p className="relative text-xs text-[#8790a8]">Your scripts and videos stay in your account. Publishing always waits for your approval.</p>
      </aside>
      <div className="flex flex-col min-h-dvh">
        <header className="flex items-center justify-between h-16 px-5 sm:px-8">
          <Link to="/workspace" className="lg:invisible rounded-md"><Logo /></Link>
          <ThemeSwitcher />
        </header>
        <main id="main" tabIndex={-1} className="flex-1 grid place-items-center px-5 sm:px-8 pb-12 outline-none">
          <div className="w-full max-w-[400px] animate-rise"><Outlet /></div>
        </main>
        <footer className="px-5 sm:px-8 py-5 flex flex-wrap gap-x-5 gap-y-2 text-xs text-muted">
          <Link to="/legal/terms" className="hover:text-fg">Terms</Link>
          <Link to="/legal/privacy" className="hover:text-fg">Privacy</Link>
          <a href="/" className="hover:text-fg">Classic studio</a>
        </footer>
      </div>
    </div>
  );
}

export function AuthHeading({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="grid gap-2 mb-7">
      <h1 className="text-[1.65rem] font-semibold tracking-[-0.02em]">{title}</h1>
      {children && <p className="text-sm text-muted leading-relaxed">{children}</p>}
    </div>
  );
}
