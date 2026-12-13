import { useEffect, useState } from "react";

/** Resolved values of CSS custom properties, refreshed when the theme changes (for SVG charts). */
export function useCssVars<T extends string>(names: readonly T[]): Record<T, string> {
  const read = () => {
    const cs = getComputedStyle(document.documentElement);
    return Object.fromEntries(names.map((n) => [n, cs.getPropertyValue(n).trim()])) as Record<T, string>;
  };
  const [vals, setVals] = useState(read);
  useEffect(() => {
    const mo = new MutationObserver(() => setVals(read()));
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => mo.disconnect();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return vals;
}
