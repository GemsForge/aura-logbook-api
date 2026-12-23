import Box from "@mui/joy/Box";
import Button from "@mui/joy/Button";
import ToggleButtonGroup from "@mui/joy/ToggleButtonGroup";
import Typography from "@mui/joy/Typography";
import { interfaceModePreferences, type InterfaceModePreference } from "@/features/auth/models/InterfaceTheme";

/**
 * Profile brightness choice as a compact Light/Dark/System segmented control; theme family,
 * aura color, and intensity remain separate fields. Deselecting is ignored so a mode
 * is always set.
 */
export function InterfaceModeField({ value, onChange }: { value: InterfaceModePreference; onChange: (mode: InterfaceModePreference) => void }) {
  return (
    <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 2, flexWrap: "wrap" }}>
      <Typography id="interface-mode-label" level="body-sm" textColor="text.secondary">Screen mode</Typography>
      <ToggleButtonGroup
        size="sm"
        color="neutral"
        variant="outlined"
        value={value}
        aria-labelledby="interface-mode-label"
        onChange={(_, mode: InterfaceModePreference | null) => { if (mode) onChange(mode); }}>
        {interfaceModePreferences.map((mode) => (
          <Button key={mode} value={mode} title={mode === "system" ? "Use device setting" : undefined} sx={{ px: 2, minHeight: 36 }}>
            {mode === "system" ? "System" : mode === "light" ? "Light" : "Dark"}
          </Button>
        ))}
      </ToggleButtonGroup>
    </Box>
  );
}
