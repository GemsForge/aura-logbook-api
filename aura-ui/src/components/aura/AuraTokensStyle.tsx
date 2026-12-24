import GlobalStyles from "@mui/joy/GlobalStyles";
import { useGetCurrentAuraQuery } from "@/store/auraApi";
import { breathSeconds, deriveAuraTokens } from "@/theme/auraTokens";
import { getInterfaceThemeTokens, type InterfaceTheme, type InterfaceMode } from "@/theme/interfaceThemes";

interface Props {
  interfaceTheme: InterfaceTheme;
  /** Current display brightness changes contrast surfaces, never the derived hue. */
  interfaceMode: InterfaceMode;
  /** False when the user turned aura reveals off, or is signed out. */
  enabled: boolean;
}

/**
 * Applies the derived aura (#343) to the app's accent variables (#344). Colors come from
 * `deriveAuraTokens`, so text and buttons always pass contrast against the interface theme.
 * When reveals are off or there is no aura yet, nothing is overridden and the theme accents remain.
 */
export function AuraTokensStyle({ interfaceTheme, interfaceMode, enabled }: Props) {
  const { data: aura } = useGetCurrentAuraQuery(undefined, { skip: !enabled, refetchOnMountOrArgChange: true });
  if (!enabled || aura?.hue == null) return null;
  const { mode, canvas } = getInterfaceThemeTokens(interfaceTheme, interfaceMode);
  const t = deriveAuraTokens(aura.hue, aura.chroma, mode, canvas);
  return (
    <GlobalStyles
      styles={{
        ":root": {
          "--aura-accent": t.surface,
          "--aura-glow": `${t.surface}66`,
          // Section halos share the current aura hue at the same restrained opacity as the theme glow.
          "--aura-section-glow": `${t.surface}2e`,
          "--aura-wash": `${t.surface}24`,
          "--aura-line": `${t.surface}4d`,
          "--aura-tint": t.tint,
          "--aura-button": t.accent,
          "--aura-on-button": t.onAccent,
          "--aura-text": t.text,
          // #347: the orb breathes faster when the aura is strong.
          "--aura-breath": `${breathSeconds(aura.strength)}s`,
        },
        // Primary buttons take the aura accent; text color is the contrast-checked on-accent. Joy buttons are
        // matched by class; library buttons read the same pair through their own tokens.
        ".MuiButton-variantSolid.MuiButton-colorPrimary:not(:disabled)": {
          backgroundColor: "var(--aura-button)",
          color: "var(--aura-on-button)",
        },
        ".MuiButton-variantSolid.MuiButton-colorPrimary:not(:disabled):hover": {
          backgroundColor: "var(--aura-button)",
          filter: "brightness(1.08)",
        },
        ".gf-btn": {
          "--accent": "var(--aura-button)",
          "--accent-hover": "color-mix(in srgb, var(--aura-button) 92%, var(--aura-on-button))",
          "--on-accent": "var(--aura-on-button)",
        },
      }}
    />
  );
}
