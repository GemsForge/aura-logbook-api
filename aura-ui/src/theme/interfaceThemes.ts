import { themes as libraryThemes } from "@gemsforge/tokens/tokens.json";
import {
  DEFAULT_INTERFACE_MODE,
  interfaceThemes,
  interfaceModes,
  resolveInterfaceMode,
  resolveEffectiveInterfaceMode,
  type InterfaceMode,
  resolveInterfaceTheme,
  type InterfaceTheme,
} from "@/features/auth/models/InterfaceTheme";

export { interfaceThemes, interfaceModes, resolveInterfaceTheme, resolveInterfaceMode };
export type { InterfaceTheme, InterfaceMode };

/** Semantic colors used by both component libraries and global page surfaces. */
export interface InterfaceThemeTokens {
  mode: "dark" | "light";
  canvas: string;
  surface: string;
  surfaceRaised: string;
  ink: string;
  inkMuted: string;
  /** Decorative dividers and panel edges; not required to reach 3:1. */
  border: string;
  /** Outline of inputs and outlined controls; at least 3:1 on every surface (WCAG 1.4.11). */
  controlBorder: string;
  primary: string;
  primaryContrast: string;
  accent: string;
  focus: string;
  /** Error and destructive text; at least 4.5:1 on every surface. */
  danger: string;
  glow: string;
  bannerScrim: string;
}

/** Values only Aura uses; the library has no equivalent for them. */
type AuraOnlyTokens = Pick<InterfaceThemeTokens, "accent" | "glow" | "bannerScrim">;

/** Aura's secondary accent, page glow and banner scrim for each family and mode. */
const auraOnlyTokens: Record<InterfaceTheme, Record<InterfaceMode, AuraOnlyTokens>> = {
  Aurora: {
    dark: { accent: "#E8B8CE", glow: "rgba(174, 119, 236, 0.20)", bannerScrim: "rgba(23, 15, 38, 0.92)" },
    light: { accent: "#A36654", glow: "rgba(162, 119, 198, 0.13)", bannerScrim: "rgba(251, 246, 236, 0.92)" },
  },
  Earth: {
    dark: { accent: "#B8CA9A", glow: "rgba(160, 183, 119, 0.18)", bannerScrim: "rgba(28, 42, 34, 0.92)" },
    light: { accent: "#835B32", glow: "rgba(87, 126, 88, 0.13)", bannerScrim: "rgba(244, 245, 239, 0.94)" },
  },
  Ocean: {
    dark: { accent: "#8CC8C5", glow: "rgba(66, 185, 205, 0.18)", bannerScrim: "rgba(12, 34, 51, 0.92)" },
    light: { accent: "#9A543C", glow: "rgba(55, 142, 158, 0.13)", bannerScrim: "rgba(239, 247, 248, 0.94)" },
  },
  Sunset: {
    dark: { accent: "#E99A74", glow: "rgba(246, 157, 102, 0.20)", bannerScrim: "rgba(53, 30, 43, 0.92)" },
    light: { accent: "#984B40", glow: "rgba(197, 111, 73, 0.14)", bannerScrim: "rgba(255, 244, 237, 0.94)" },
  },
  Amethyst: {
    dark: { accent: "#F0C7B5", glow: "rgba(174, 126, 220, 0.20)", bannerScrim: "rgba(33, 24, 47, 0.92)" },
    light: { accent: "#A14D70", glow: "rgba(137, 92, 170, 0.14)", bannerScrim: "rgba(247, 242, 250, 0.94)" },
  },
  Midnight: {
    dark: { accent: "#F1D7B5", glow: "rgba(104, 143, 225, 0.20)", bannerScrim: "rgba(14, 21, 41, 0.92)" },
    light: { accent: "#8C5735", glow: "rgba(75, 107, 167, 0.14)", bannerScrim: "rgba(241, 244, 251, 0.94)" },
  },
};

/** The library's name for a family, also used as the page's `data-theme`. */
export function getLibraryThemeName(theme: InterfaceTheme) {
  return theme.toLowerCase() as Lowercase<InterfaceTheme>;
}

/** Maps one library palette to Aura's semantic names and adds the Aura-only values. */
function buildTokens(theme: InterfaceTheme, mode: InterfaceMode): InterfaceThemeTokens {
  const palette = libraryThemes[getLibraryThemeName(theme)].modes[mode];
  return {
    mode,
    canvas: palette.bg,
    surface: palette.surface,
    surfaceRaised: palette["surface-2"],
    ink: palette.ink,
    inkMuted: palette.muted,
    border: palette.line,
    controlBorder: palette["control-line"],
    primary: palette.accent,
    primaryContrast: palette["on-accent"],
    focus: palette.focus,
    danger: palette.danger,
    ...auraOnlyTokens[theme][mode],
  };
}

/** The six Prism Garden families in both modes. Palette values come from `@gemsforge/tokens`, never from here. */
export const interfaceThemePalettes = Object.fromEntries(interfaceThemes.map((theme) => [theme, {
  dark: buildTokens(theme, "dark"),
  light: buildTokens(theme, "light"),
}])) as Record<InterfaceTheme, Record<InterfaceMode, InterfaceThemeTokens>>;

/** Resolves an appearance without modifying recorded aura color or the selected family. */
export function getInterfaceThemeTokens(theme: string, mode?: InterfaceMode): InterfaceThemeTokens {
  return interfaceThemePalettes[resolveInterfaceTheme(theme)][mode ?? resolveEffectiveInterfaceMode(undefined)];
}

/** Only the selected variant loads initially; callers use the legacy image after an error. */
export function getInterfaceThemeBanner(theme: InterfaceTheme, mode: InterfaceMode) {
  const slug = resolveInterfaceTheme(theme).toLowerCase();
  return {
    src: `/theme-assets/backgrounds/banner-${slug}-${mode}.png`,
    fallback: `/theme-assets/backgrounds/banner-${slug}.png`,
  };
}

/** Creates CSS custom properties for the shared shell and its theme banner. */
export function getInterfaceThemeCssVariables(theme: InterfaceTheme, mode: InterfaceMode = resolveEffectiveInterfaceMode(DEFAULT_INTERFACE_MODE)): Record<string, string> {
  const tokens = getInterfaceThemeTokens(theme, mode);
  const banner = getInterfaceThemeBanner(theme, mode);
  return {
    "--al-theme-canvas": tokens.canvas,
    "--al-theme-surface": tokens.surface,
    "--al-theme-surface-raised": tokens.surfaceRaised,
    "--al-theme-ink": tokens.ink,
    "--al-theme-ink-muted": tokens.inkMuted,
    "--al-theme-border": tokens.border,
    "--al-theme-control-border": tokens.controlBorder,
    "--al-theme-primary": tokens.primary,
    "--al-theme-primary-contrast": tokens.primaryContrast,
    "--al-theme-accent": tokens.accent,
    "--al-theme-focus": tokens.focus,
    "--al-theme-danger": tokens.danger,
    "--al-theme-glow": tokens.glow,
    "--al-theme-banner-scrim": tokens.bannerScrim,
    "--al-theme-banner": `url("${banner.src}")`,
  };
}

/**
 * Selects the same family and mode for the library's own CSS. `tokens.css` reads both attributes, so
 * library components always match the Joy and Material providers.
 */
export function applyLibraryTheme(theme: InterfaceTheme, mode: InterfaceMode, root: HTMLElement = document.documentElement): void {
  root.dataset.theme = getLibraryThemeName(resolveInterfaceTheme(theme));
  root.dataset.mode = mode;
}
