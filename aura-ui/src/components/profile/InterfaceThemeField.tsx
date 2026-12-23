import { useAppSelector } from "@/store/hooks";
import { resolveEffectiveInterfaceMode } from "@/features/auth/models/InterfaceTheme";
import Box from "@mui/joy/Box";
import FormHelperText from "@mui/joy/FormHelperText";
import FormLabel from "@mui/joy/FormLabel";
import Radio from "@mui/joy/Radio";
import RadioGroup from "@mui/joy/RadioGroup";
import Tooltip from "@mui/joy/Tooltip";
import Typography from "@mui/joy/Typography";
import { interfaceThemes, getInterfaceThemeTokens } from "@/theme";
import type { InterfaceTheme, InterfaceModePreference } from "@/features/auth/models/InterfaceTheme";

interface InterfaceThemeFieldProps {
  value: InterfaceTheme;
  /** Swatches reflect brightness without changing it when a family is selected. */
  mode?: InterfaceModePreference;
  onChange: (theme: InterfaceTheme) => void;
}

/**
 * Compact, keyboard-selectable theme chips. Each chip is a visually hidden radio whose
 * accessible name is the theme name; the selected name is also shown as text so the
 * choice is never conveyed by color alone. Chips keep a 44px touch target.
 */
export function InterfaceThemeField({ value, mode = "dark", onChange }: InterfaceThemeFieldProps) {
  const systemMode = useAppSelector((state) => state.ui.systemInterfaceMode);
  const effectiveMode = resolveEffectiveInterfaceMode(mode, systemMode);
  return (
    <Box component="fieldset" sx={{ border: 0, m: 0, p: 0, minWidth: 0 }}>
      <FormLabel component="legend" id="interface-theme-label" sx={{ fontSize: "0.875rem" }}>
        Interface theme
      </FormLabel>
      <RadioGroup
        aria-labelledby="interface-theme-label"
        name="interfaceTheme"
        value={value}
        onChange={(event) => onChange(event.target.value as InterfaceTheme)}
        sx={{ display: "flex", flexDirection: "row", flexWrap: "wrap", gap: 0.5, mt: 0.5, mb: 0 }}>
        {interfaceThemes.map((theme) => {
          const tokens = getInterfaceThemeTokens(theme, effectiveMode);
          const selected = value === theme;
          return (
            <Tooltip key={theme} title={theme} disableInteractive sx={{ zIndex: 1500 }}>
              <Radio
                value={theme}
                overlay
                disableIcon
                // The chip itself is the visible control, so the radio draws nothing and its name stays for assistive technology.
                label={<Box component="span" sx={{ position: "absolute", width: "1px", height: "1px", overflow: "hidden", clip: "rect(0 0 0 0)" }}>{theme}</Box>}
                slotProps={{ action: { sx: { border: 0, borderRadius: "50%", bgcolor: "transparent", "&:hover": { bgcolor: "transparent" } } } }}
                sx={{
                  position: "relative",
                  m: 0,
                  width: 44,
                  height: 44,
                  display: "grid",
                  placeItems: "center",
                  borderRadius: "50%",
                  cursor: "pointer",
                  "&:focus-within": { outline: "3px solid", outlineColor: "primary.500", outlineOffset: 1 },
                  "&::before": {
                    content: '""',
                    width: { xs: 30, sm: 34 },
                    height: { xs: 30, sm: 34 },
                    borderRadius: "50%",
                    border: "1px solid",
                    borderColor: tokens.border,
                    background: `linear-gradient(135deg, ${tokens.canvas} 0%, ${tokens.surface} 45%, ${tokens.primary} 100%)`,
                    boxShadow: selected ? `0 0 0 2px ${tokens.canvas}, 0 0 0 4px ${tokens.focus}` : "none",
                  },
                }}
              />
            </Tooltip>
          );
        })}
      </RadioGroup>
      <Typography level="body-xs" textColor="text.primary" sx={{ fontWeight: 700, mt: 0.5 }} aria-hidden="true">
        {value}{value === "Aurora" ? " · Default" : ""}
      </Typography>
      <FormHelperText sx={{ mx: 0, fontSize: "xs" }}>
        Changes the app’s look only. Your aura colors and entries stay the same.
      </FormHelperText>
    </Box>
  );
}
