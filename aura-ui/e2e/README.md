# Browser checks

These Playwright checks run the real UI in Chromium and stub only API responses, so they need no API, account or provider key.

**Run them:** install the browser once with `npx playwright install chromium`, then run `npx playwright test` from `aura-ui/`. Add a file name to run one spec, for example `npx playwright test mode-toggle`. CI does not run this suite, so run it after changing a screen, theme or API shape.

| Spec | What it protects |
|---|---|
| `dashboard-layout` | Today fits 1280×720 and 375px, with sparse and full entry states, and each theme reaches the shell |
| `theme-screens` | Every routed screen in every theme: no page errors, sideways scrolling or text below WCAG contrast |
| `profile-and-public` | Profile editor contrast and keyboard theme choice; Home, Login, Register and Not found for visitors |
| `mode-toggle` | Light, Dark and System are saved, restored and kept apart from the theme family; banner downloads |
| `quick-check-in` | Quick check-ins keep the layout and focus steady and update only the entry just created |
| `mood-pathway-layout` | Mood form columns, date and time, saved reflection and shared aura color |
| `pathway-*`, `chakra-reference` | Pathway modules, their steps and their reference pages |
| `today-weather`, `birthplace-presets`, `spotify-oauth`, `password-recovery` | One user flow each |

**Screenshots:** specs write them to `artifacts/`, which Git ignores.

## Writing a check
- **Theme and brightness are separate.** An account without `interfaceMode` follows the device, which is light in Playwright. Pass `interfaceMode` to `stubApi` when a check needs dark. *Example:* `stubApi(page, 3, "Ocean", true, "Mindfulness", { interfaceMode: "dark" })`.
- **Stub list endpoints with arrays.** Unknown endpoints answer `{}`, which crashes a screen that expects a list. Add new endpoints to `apiStubs.ts`.
- **Use the shared contrast helpers** in `contrast.ts`: `scanContrast` for a page and `measureContrast` for one element. The scan skips text over artwork or gradients, which still needs a visual check.
- **Wait for the saved value,** not for a control to look enabled. *Example:* `await expect.poll(() => service.profile().interfaceMode).toBe("dark")`.
