import type { CSSProperties } from "react";
import { inkOn } from "@/lib/format";

/** Lets a screening lend its colours to whatever is wrapped in this style. */
export const accentVars = (accent: string) => ({ "--accent": accent, "--accent-ink": inkOn(accent) }) as CSSProperties;
export const bandStyle = (background: string | null, accent: string): CSSProperties => {
  const bg = background ?? "#1b1a18";
  return { ...accentVars(accent), background: bg, color: inkOn(bg) };
};
