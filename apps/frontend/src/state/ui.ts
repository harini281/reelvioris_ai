import { create } from "zustand";
import { persist } from "zustand/middleware";

export type ThemePref = "dark" | "light" | "system";

interface UiState {
  theme: ThemePref;
  sidebarCollapsed: boolean;
  readNotifications: string[];
  lastProject: string | null;
  projectsView: "grid" | "list";
  setLastProject: (id: string | null) => void;
  setProjectsView: (v: "grid" | "list") => void;
  setTheme: (t: ThemePref) => void;
  toggleSidebar: () => void;
  markRead: (ids: string[]) => void;
}

export const useUi = create<UiState>()(
  persist(
    (set) => ({
      theme: "dark",
      sidebarCollapsed: false,
      readNotifications: [],
      lastProject: null,
      projectsView: "grid",
      setLastProject: (lastProject) => set({ lastProject }),
      setProjectsView: (projectsView) => set({ projectsView }),
      setTheme: (theme) => set({ theme }),
      toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
      markRead: (ids) => set((s) => ({ readNotifications: Array.from(new Set([...s.readNotifications, ...ids])).slice(-200) })),
    }),
    { name: "rf-ui", version: 1 },
  ),
);

export function resolveTheme(t: ThemePref): "dark" | "light" {
  if (t !== "system") return t;
  return typeof matchMedia !== "undefined" && matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
}
