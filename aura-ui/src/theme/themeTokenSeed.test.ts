import { readFileSync } from "node:fs";
import { join } from "node:path";
import { scales, themes } from "@gemsforge/tokens/tokens.json";
import { describe, expect, it } from "vitest";

const migrations = join(process.cwd(), "../AuraLogbook.Api/Data/Database/Migrations");
const seed = readFileSync(join(migrations, "010_data_driven_reference_configuration.sql"), "utf8");
const update = readFileSync(join(migrations, "037_adopt_gemsforge_ui_theme_tokens.sql"), "utf8");

/** SQL string literal body, with doubled quotes undone. */
const text = (sql: string) => sql.replace(/''/g, "'");

/** Replays the seed and its guarded updates, giving the values a new database serves. */
function seededTokens(): Map<string, string> {
  const block = seed.slice(seed.indexOf("INSERT INTO ThemeTokens"), seed.indexOf("INSERT INTO GraphicAssets"));
  const tokens = new Map([...block.matchAll(/\('([\w.]+)','((?:[^']|'')*)','\w+',\d+\)/g)].map((m) => [m[1], text(m[2])]));
  for (const [, next, key, previous] of update.matchAll(/SET TokenValue = '((?:[^']|'')*)' WHERE TokenKey = '([\w.]+)' AND TokenValue = '((?:[^']|'')*)'/g)) {
    if (tokens.get(key) === text(previous)) tokens.set(key, text(next));
  }
  return tokens;
}

/** The seeded theme values must equal the installed library, so an upgrade that changes them needs a new migration. */
describe("seeded theme tokens match @gemsforge/tokens", () => {
  const light = themes.aurora.modes.light;
  const expected: Record<string, string> = {
    "color.canvas": light.bg, "color.surface": light.surface, "color.surfaceSoft": light["surface-2"],
    "color.stone": light.line, "color.ink": light.ink, "color.inkMuted": light.muted,
    "color.line": light.line, "color.focus": light.focus,
    "color.rose": scales.prism.rose, "color.orchid": scales.prism.orchid, "color.turquoise": scales.prism.tide,
    "font.body": scales.font.sans, "font.display": themes.aurora.fonts.heading,
    "radius.control": scales.r.ctl, "radius.card": scales.r.card, "radius.shell": scales.r.panel,
    "shadow.soft": scales.sh["2"], "shadow.raised": scales.sh["3"],
  };

  it.each(Object.entries(expected))("%s", (key, value) => {
    expect(seededTokens().get(key)?.toLowerCase()).toBe(value.toLowerCase());
  });
});
