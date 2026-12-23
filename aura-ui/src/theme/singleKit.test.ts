import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { describe, expect, it } from "vitest";

const root = join(process.cwd(), "src");

/** Material stays only where the date pickers or the shared dialog still need it. */
const allowed = new Set([
  "main.tsx",
  "components/ui/AuraModal.tsx",
  "test/testUtilities.tsx",
  "theme/index.ts",
]);

describe("one component kit", () => {
  it("imports Material only in the allowed files, so screens are built on Joy", () => {
    const offenders = readdirSync(root, { recursive: true, encoding: "utf8" })
      .filter((file) => /\.tsx?$/.test(file))
      .filter((file) => /(from\s+|import\s*\(?\s*)["']@mui\/material/.test(readFileSync(join(root, file), "utf8")))
      .map((file) => relative(root, join(root, file)).split(sep).join("/"))
      .filter((file) => !allowed.has(file));

    expect(offenders).toEqual([]);
  });
});
