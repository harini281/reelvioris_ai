import { create } from "zustand";

/** Lets a page replace its breadcrumb label at runtime (for example with a project title). */
export const useCrumbs = create<{ labels: Record<string, string>; set: (path: string, label: string | null) => void }>((set) => ({
  labels: {},
  set: (path, label) => set((s) => {
    const labels = { ...s.labels };
    if (label) labels[path] = label; else delete labels[path];
    return { labels };
  }),
}));
