import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { stubApi } from "./apiStubs";
import { scanContrast } from "./contrast";

const screenshotDirectory = resolve(process.cwd(), "artifacts/profile-and-public");
mkdirSync(screenshotDirectory, { recursive: true });

const themes = ["Aurora", "Earth", "Ocean", "Sunset", "Amethyst", "Midnight", "Ivory"] as const;
/** Dark canvas of each family; legacy Ivory is Aurora in light mode. */
const canvases: Record<(typeof themes)[number], string> = {
  Aurora: "#170F26", Earth: "#1C2A22", Ocean: "#0C2233", Sunset: "#351E2B",
  Amethyst: "#21182F", Midnight: "#0E1529", Ivory: "#FBF6EC",
};
/** Dark for every family, light for legacy Ivory, so both brightness modes are scanned. */
const modeFor = (theme: string) => ({ interfaceMode: theme === "Ivory" ? "light" : "dark" });
const viewports = [{ width: 1280, height: 720 }, { width: 375, height: 812 }] as const;

/** Reads the shell's current theme canvas variable. */
const shellCanvas = (page: Page) => page.evaluate(() => {
  for (const element of [document.documentElement, document.body, ...Array.from(document.querySelectorAll("body *"))]) {
    const value = getComputedStyle(element).getPropertyValue("--al-theme-canvas").trim();
    if (value) return value.toUpperCase();
  }
  return "";
});

/** Opens the profile editor and its Appearance section the way a user would at the current width. */
async function openProfile(page: Page, width: number) {
  if (width < 900) {
    await page.getByRole("navigation", { name: "Mobile journal navigation" }).getByRole("button", { name: "Profile" }).click();
  } else {
    await page.getByRole("button", { name: "Open profile menu" }).click();
    await page.getByRole("button", { name: "Edit profile" }).click();
  }
  // Phones use an accordion and wider screens use tabs.
  await page.getByRole(width < 900 ? "button" : "tab", { name: "Appearance", exact: true }).click();
  await expect(page.getByRole("radiogroup", { name: "Interface theme" })).toBeVisible();
  // "Visible" fires mid fade-in; wait until the dialog is fully opaque before measuring or capturing it.
  await expect
    .poll(() => page.getByRole("dialog", { name: "Edit Profile" }).evaluate((element) => {
      let opacity = 1;
      for (let node: Element | null = element; node; node = node.parentElement) opacity *= Number(getComputedStyle(node).opacity);
      return String(opacity);
    }))
    .toBe("1");
}

for (const theme of themes) {
  for (const viewport of viewports) {
    test(`profile editor in ${theme} at ${viewport.width}px is readable`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await stubApi(page, 3, theme, true, "Mindfulness", modeFor(theme));
      await page.goto("/dashboard");
      await openProfile(page, viewport.width);

      const result = await page.evaluate(scanContrast);
      // Viewport capture: a full-page capture stretches the fixed dialog backdrop and misplaces fixed layers.
      await page.screenshot({ path: resolve(screenshotDirectory, `profile-${theme.toLowerCase()}-${viewport.width}.png`) });
      expect(result.checked).toBeGreaterThan(0);
      expect(result.failures).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    });
  }
}

test("every theme can be chosen by keyboard and previews across the app", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await stubApi(page, 3, "Aurora", true, "Mindfulness", modeFor("Aurora"));
  await page.goto("/dashboard");
  await openProfile(page, 1280);

  const group = page.getByRole("radiogroup", { name: "Interface theme" });
  // Ivory is a legacy saved value, not a choice.
  const choices = themes.filter((theme) => theme !== "Ivory");
  await expect(group.getByRole("radio")).toHaveCount(choices.length);
  await group.getByRole("radio", { name: /Aurora/ }).focus();

  // Arrow keys walk the radio group in order; each choice previews immediately.
  for (const theme of choices.slice(1)) {
    await page.keyboard.press("ArrowRight");
    const radio = group.getByRole("radio", { name: new RegExp(theme) });
    await expect(radio).toBeChecked();
    await expect(radio).toBeFocused();
    await expect.poll(() => shellCanvas(page)).toBe(canvases[theme]);
  }

  // The focused option must show a visible focus indicator even though the native radio is hidden.
  const focusVisible = await page.evaluate(() => {
    const radio = document.activeElement as HTMLElement;
    const card = radio.closest("label") ?? radio.parentElement!;
    const style = getComputedStyle(card);
    const ring = (s: CSSStyleDeclaration) => (s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0) || s.boxShadow !== "none";
    return ring(style) || ring(getComputedStyle(radio.parentElement!));
  });
  expect(focusVisible).toBe(true);
});

for (const screen of [{ name: "home", path: "/" }, { name: "login", path: "/login" }, { name: "register", path: "/register" }, { name: "not-found", path: "/no-such-page" }]) {
  for (const viewport of viewports) {
    test(`${screen.name} signed out at ${viewport.width}px uses the default theme and is readable`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await stubApi(page, 0, "Aurora", false);
      const pageErrors: string[] = [];
      page.on("pageerror", (error) => pageErrors.push(error.message));
      await page.goto(screen.path);
      await page.waitForLoadState("networkidle");

      expect(pageErrors).toEqual([]);
      // Visitors have no saved preference, so the shell is Aurora in the device's mode (light here).
      expect(await shellCanvas(page)).toBe(canvases.Ivory);
      // Signed-in-only navigation must not appear for a visitor.
      await expect(page.getByRole("button", { name: "Open profile menu" })).toHaveCount(0);
      const result = await page.evaluate(scanContrast);
      await page.screenshot({ path: resolve(screenshotDirectory, `signed-out-${screen.name}-${viewport.width}.png`), fullPage: true });
      expect(result.failures).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    });
  }
}
