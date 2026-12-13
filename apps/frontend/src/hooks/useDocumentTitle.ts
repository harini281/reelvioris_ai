import { useEffect } from "react";
import { useMatches } from "react-router";
import type { RouteHandle } from "@/components/shell/Topbar";

export function useDocumentTitle() {
  const matches = useMatches();
  const h = [...matches].reverse().find((m) => (m.handle as RouteHandle | undefined)?.title)?.handle as RouteHandle | undefined;
  useEffect(() => {
    document.title = h?.title ? `${h.title} · REELFORGE AI` : "REELFORGE AI";
  }, [h?.title]);
}

export function useThemeEffect(theme: "dark" | "light" | "system") {
  useEffect(() => {
    const apply = () => {
      const t = theme === "system" ? (matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark") : theme;
      document.documentElement.dataset.theme = t;
    };
    apply();
    if (theme !== "system") return;
    const mq = matchMedia("(prefers-color-scheme: light)");
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, [theme]);
}
