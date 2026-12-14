import { PALETTES } from "@/lib/project";
import { cn } from "@/lib/cn";

/** Same gradient family the renderer uses for scene backgrounds. */
export function sceneBackground(style: string, i = 0, k = 0) {
  const [c0, c1, c2] = PALETTES[style] ?? PALETTES.mystery;
  return `radial-gradient(circle at ${25 + ((i * 17) % 55)}% ${20 + k * 30}%, ${c2}55, transparent 46%), linear-gradient(${150 + i * 31}deg, ${c0}, ${c1})`;
}

export function ProjectThumb({ style, index = 0, className, children }: { style: string; index?: number; className?: string; children?: React.ReactNode }) {
  return (
    <div className={cn("relative overflow-hidden", className)} style={{ background: sceneBackground(style, index) }} aria-hidden={children ? undefined : true}>
      <div className="absolute inset-0 [background:radial-gradient(70%_60%_at_50%_42%,transparent_55%,rgb(0_0_0/.35))]" aria-hidden />
      <span aria-hidden className="absolute left-1/2 top-[42%] -translate-x-1/2 -translate-y-1/2 aspect-square w-[58%] rounded-full border border-white/20" />
      {children}
    </div>
  );
}
