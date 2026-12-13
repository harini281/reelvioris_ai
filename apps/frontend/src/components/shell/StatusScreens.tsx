import { ServerOff } from "lucide-react";
import { LogoMark } from "@/components/ui/Logo";
import { Spinner } from "@/components/ui/Spinner";
import { Button } from "@/components/ui/Button";
import { errorMessage } from "@/auth/useAuth";

export function SplashScreen() {
  return (
    <div className="min-h-dvh grid place-items-center" role="status" aria-label="Loading REELFORGE">
      <div className="grid justify-items-center gap-4 animate-fade">
        <LogoMark size={40} />
        <Spinner className="text-muted" />
      </div>
    </div>
  );
}

export function OfflineScreen({ error }: { error?: unknown }) {
  return (
    <main className="min-h-dvh grid place-items-center px-6">
      <div className="max-w-md grid gap-5 text-center justify-items-center animate-rise">
        <div className="grid place-items-center h-12 w-12 rounded-lg bg-warn-soft text-warn"><ServerOff size={22} aria-hidden /></div>
        <div className="grid gap-2">
          <h1 className="text-xl font-semibold">The REELFORGE server is not reachable</h1>
          <p className="text-sm text-muted">
            {error ? errorMessage(error) : "This app needs the REELFORGE API. Start it with start.bat (Windows) or start.sh, then reload this page."}
          </p>
        </div>
        <Button variant="secondary" onClick={() => location.reload()}>Try again</Button>
      </div>
    </main>
  );
}
