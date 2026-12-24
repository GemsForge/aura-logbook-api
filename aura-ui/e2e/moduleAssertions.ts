import { expect, type Locator } from "@playwright/test";
import { measureContrast } from "./contrast";

/** Measures the actual hovered selection colors, including ancestor surfaces for transparent fills. */
export async function expectReadableSelection(control: Locator) {
  await control.hover();
  // Polled because hover colors fade in.
  await expect.poll(() => control.evaluate(measureContrast)).toBeGreaterThanOrEqual(4.5);
}
