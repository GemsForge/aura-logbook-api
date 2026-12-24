# Aura Logbook design brief

Status: selection recorded through Round 9 on 2026-12-07. The owner reviewed the selection sheet on 2026-12-18 and accepted it for now, not as a final style: "I really don't like the look very much, but it'll do for now until we do another round of styling. Let's lock it in." Build to this brief until a new styling round replaces it ([#574](https://github.com/GemsForge/aura-logbook-api/issues/574)). The [selection sheet](../../design/aura-design-selection.html) shows the combined direction, sample screens, and current palette values.

## In plain language

Aura should feel like a quiet personal journal touched by stained-glass light. The words sit on an opaque, readable surface. A short band of colored panes and fine lead lines gives the screen its signature. The existing landscape banner and luminous aura orb remain. The six existing theme families keep their current light and dark colors.

The orb reflects the user's saved or derived aura color. It is an optional visual reflection, never a diagnosis or a claim about the person's health, personality, or beliefs.

## Recorded choices

| Code | Choice | Design consequence |
| --- | --- | --- |
| M3 | Stained-glass light | Use light and color as a restrained motif around content. |
| G3 | Fine facet edges | Use fine colored edges and labels rather than tinting long reading areas. |
| X1 | Leaded glass panes | Make the glass reference legible through visible pane divisions. |
| S1 | Pane-lined glass | Use an opaque journal panel with a short pane band above the text. |
| O1 | Current luminous orb | Preserve the app's current orb form and thin rings. |
| C1 | Current family palette | Keep the current semantic colors for each of the six light/dark families. |
| B1 | Current landscape panorama | Keep the existing family landscape banner above the entry. |
| T2 | Current orb breathing | Keep the subtle breathing and ring motion, subject to reduced-motion settings. |

The owner gave no reasons for these eight choices. Do not invent reasons in product documentation or reviews.

## Already fixed

- Headings: Cormorant Garamond.
- Body and controls: the GemsForge UI library stack, Avenir Next first (owner decision, 22 Dec 2026, [AURA-584](https://github.com/GemsForge/aura-logbook-api/issues/584); replaces Manrope).
- Codes and small technical labels: IBM Plex Mono.
- Interface families: Aurora, Earth, Ocean, Sunset, Amethyst, and Midnight. Each supports light and dark mode. The theme is independent of the user's recorded aura hue.

The six palettes come from `@gemsforge/tokens` ([GemsForge/ui](https://github.com/GemsForge/ui)), read through [interfaceThemes.ts](../../aura-ui/src/theme/interfaceThemes.ts), which adds only Aura's own secondary accent, glow and banner scrim. The selection sheet records their values as of this brief; the library remains authoritative if tokens change. Use the existing banner assets in `aura-ui/public/theme-assets/backgrounds/` and the orb behavior in [index.css](../../aura-ui/src/index.css). Avoid copying palette hex values into route components.

## Screen construction

1. Give journal text a solid semantic `surface` background and semantic `ink` text. Keep colored glass in the short band, border, or adjacent decoration. Do not put glass texture behind paragraphs or controls.
2. Reuse the selected family banner as the top landscape. Make it decorative or supply a concise accessible name according to its role on the route.
3. Show the current orb using the user's saved or derived aura color. Pair any color-coded mood or aura information with a visible text label and an accessible name.
4. Keep the existing slow orb breathing and ring movement. Honor `prefers-reduced-motion` with a static orb. Motion must never block reading or be the only way to communicate a state.
5. Use the current light and dark semantic palette tokens for all six families. Check each real text/background, control, focus, and non-text contrast pair. The sample pairs on the sheet pass 4.5:1, but that does not certify every future screen.
6. Preserve responsive reflow, readable journal type, keyboard focus, and touch targets from [responsive-accessibility.md](responsive-accessibility.md). The selection sheet is a direction study, not a route-by-route implementation.

## Decisions, proposals, and rejections

| Status | Item |
| --- | --- |
| Decided | The eight choices above and the already fixed fonts and theme families. |
| Proposed | Exact pane widths, spacing, borders, sizing, and sample blue aura hue shown in the sheet. Review these on each route. |
| Not picked, not banned | Unselected options in Rounds 1, 2, 4, 5, 6, 7, 8, and 9. |
| Never for Aura | All five Round 3 compositions, A1–A5. The owner's reason was: “I don't like any of the options from round three at all.” |

No additional never-list items have been recorded.

## Agent check before proposing a screen

- Compare the screen with the [selection sheet](../../design/aura-design-selection.html) and the relevant route's current behavior.
- Identify which element is a recorded choice and which dimensions or placements are your proposal.
- Verify the same content at phone, tablet, desktop, and 200% zoom; confirm no horizontal scroll at 320 px.
- Check light and dark versions of the chosen family, keyboard focus, text and control contrast, and reduced motion.
- Keep aura interpretation optional and non-diagnostic, following [experience-principles.md](experience-principles.md).
- Show the owner the screen before spreading a proposed treatment across the product.

## Sources

- [Prism Garden visual system](prism-garden-visual-system.md)
- [Experience principles](experience-principles.md)
- [Interface screen mode](interface-screen-mode.md)
- [Responsive and accessibility behavior](responsive-accessibility.md)
- [Current theme tokens](../../aura-ui/src/theme/interfaceThemes.ts)
- [Current orb styling](../../aura-ui/src/index.css)
- Selection pickers under `design/`, Rounds 1–9 and the six-family color picker
