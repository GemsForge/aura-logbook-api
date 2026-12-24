import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { stubApi, makeEntries } from "./apiStubs";
import { expectReadableSelection } from "./moduleAssertions";
import { testReferenceData } from "../src/test/referenceDataFixtures";
import catalog from "./fixtures/chakra-reference.json" with { type: "json" };

const screenshots = resolve(process.cwd(), "artifacts/pathway-layout");
mkdirSync(screenshots, { recursive: true });

/** Thirty synthetic days ending today; yesterday is a full moon in Taurus with two logged moods. */
function moonCycle() {
  const days = Array.from({ length: 30 }, (_, index) => {
    const date = new Date();
    date.setDate(date.getDate() - 29 + index);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
    return index === 28
      ? { date: key, phase: "Full Moon", illumination: 0.99, moonSign: "Taurus", entryCount: 2, moodCounts: { Centered: 2 } }
      : { date: key, phase: "Waxing Gibbous", illumination: 0.8, moonSign: "Aries", entryCount: 0, moodCounts: {} };
  });
  return { startDate: days[0].date, endDate: days[29].date, days };
}

/** Public reference fixture plus synthetic readings exercise layout without spending provider credits. */
async function setup(page: Page) {
  await stubApi(page, 3, "Amethyst", true, "energy", {
    birthday: "1990-01-01", onboardingCompleted: true, interfaceMode: (await page.viewportSize())?.width === 768 ? "light" : "dark",
    pathwayPreferences: { focus: ["daily-astrology", "chakra-reference"], breathingEnabled: true, saveBirthDetails: true, birthTime: "08:30", birthPlace: "Chicago" },
  });
  await page.route("http://127.0.0.1:5082/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname.toLowerCase();
    if (path.endsWith("/pathway-activities")) return route.fulfill({ json: [] });
    if (path.endsWith("/reference-data")) return route.fulfill({ json: { ...testReferenceData, ...catalog } });
    if (/\/mood\/?$/.test(path)) return route.fulfill({ json: makeEntries(3) });
    if (path.endsWith("/insights/zodiac")) return route.fulfill({ json: { sign: "Virgo", element: "Earth" } });
    if (path.endsWith("/astrology/daily-horoscope")) return route.fulfill({ json: { sign: "virgo", date: "2026-11-13", provider: "FreeAstroAPI", text: "Make room for a small adjustment. Clarity may come from tending to one thing at a time." } });
    if (path.endsWith("/astrology/birth-chart")) return route.fulfill({ json: { provider: "FreeAstrologyAPI", retrievedAt: "2026-11-13", chart: [{ name: "Sun", sign: "Virgo" }, { name: "Moon", sign: "Taurus" }, { name: "Ascendant", sign: "Libra" }] } });
    if (path.endsWith("/astrology/moon-cycle")) return route.fulfill({ json: moonCycle() });
    await route.fallback();
  });
}

for (const width of [320, 768, 1024, 1440]) {
  test(`approved pathway references fit at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 1000 });
    await setup(page);
    await page.goto("/pathways/daily-astrology");
    await expect(page.getByText("Make room for a small adjustment.", { exact: false })).toBeVisible();
    await expect(page.getByRole("img", { name: "Virgo zodiac illustration" })).toBeVisible();
    const strip = page.getByRole("group", { name: "Moon cycle, last 30 days" });
    await expect(strip.getByRole("button")).toHaveCount(30);
    const fullMoon = strip.getByRole("button", { name: /Full Moon, 2 moods logged: Centered/ });
    await fullMoon.click();
    await expect(fullMoon).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("heading", { name: "Full Moon", exact: true })).toBeVisible();
    await expectReadableSelection(fullMoon);
    // Wide screens keep the selected day's moon beside the steps.
    await expect(page.getByRole("complementary", { name: "Selected day's moon summary" })).toBeVisible({ visible: width >= 1200 });
    await page.getByRole("button", { name: "Next: In your chart →" }).click();
    await expect(page.getByText("The selected day’s Moon in Taurus touches your chart.")).toBeVisible();
    await page.getByRole("button", { name: "Next: Your pattern →" }).click();
    await expect(page.getByRole("list", { name: "Moods logged during Full Moon" }).getByRole("listitem")).toHaveText(["Centered · 2"]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: resolve(screenshots, `astrology-${width}.png`), fullPage: true });

    await page.goto("/pathways/chakra-reference");
    const centers = page.getByTestId("chakra-reference");
    // Legacy underscore aliases in the fixture must not produce nine rows for a seven-center wiki.
    // Named symbol controls replace overlapping body hit targets; their accessible names retain Sanskrit terms.
    await expect(centers.getByRole("group", { name: "Choose a chakra on the seated figure" }).getByRole("button")).toHaveCount(7);
    await centers.getByRole("button", { name: /Throat · Viśuddha/ }).click();
    await expect(page.getByRole("heading", { name: "Throat · Viśuddha" })).toBeVisible();
    await expectReadableSelection(centers.getByRole("button", { name: /Throat · Viśuddha/ }));
    // Anatomical centers are too close for separate touch hitboxes; named controls must stay usable.
    const targetHeights = await centers.getByRole("group", { name: "Choose a chakra on the seated figure" }).getByRole("button")
      .evaluateAll((buttons) => buttons.map((button) => button.getBoundingClientRect().height));
    expect(targetHeights.every((height) => height >= 44)).toBe(true);
    await expect(page.getByRole("textbox", { name: "Your reflection" })).toBeHidden();
    await centers.getByText("Add a reflection", { exact: true }).click();
    await expect(page.getByRole("textbox", { name: "Your reflection" })).toBeVisible();
    expect(await page.getByRole("button", { name: "Save to journal" }).evaluate((button) => button.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);
    await centers.getByText("Add a reflection", { exact: true }).click();
    await expect(page.getByRole("img", { name: "Seated human silhouette with seven centers aligned along the spine" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: resolve(screenshots, `chakra-${width}.png`), fullPage: true });

    await page.goto("/pathways/breathing");
    await page.getByRole("button", { name: "Start breathing" }).click();
    await expect(page.getByRole("button", { name: "Pause breathing" })).toBeVisible();
    await expect(page.getByRole("img")).toHaveAccessibleName(/Inhale|Exhale/);
    await page.getByRole("button", { name: "Pause breathing" }).click();
    await page.getByRole("button", { name: "Reset breathing" }).click();
    await expect(page.getByRole("img")).toHaveAccessibleName("Ready");
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: resolve(screenshots, `breathing-${width}.png`), fullPage: true });
  });
}
