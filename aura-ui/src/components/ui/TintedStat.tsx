import { StatTile } from "@gemsforge/ui";
import type { CSSProperties, ReactNode } from "react";
import { getAccessibleTextColor } from "@/theme/auraTheme";

/**
 * Places the library's StatTile in a stat row and adds the one thing it lacks: a mood or energy fill.
 * `tint` is a hex color; the text color is picked for contrast against it. Without a tint the tile uses the
 * theme's raised surface.
 */
export function TintedStat({ label, value, note, tint }: { label: string; value: ReactNode; note?: ReactNode; tint?: string }) {
  const style = tint ? { "--aura-stat-fill": tint, "--aura-stat-ink": getAccessibleTextColor(tint) } as CSSProperties : undefined;
  return <div className={tint ? "aura-stat aura-stat--tinted" : "aura-stat"} style={style}><StatTile variant="plain" density="compact" label={label} value={value} note={note} /></div>;
}
