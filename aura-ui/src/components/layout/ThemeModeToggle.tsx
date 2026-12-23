import { useState } from "react";
import Box from "@mui/joy/Box";
import Dropdown from "@mui/joy/Dropdown";
import IconButton from "@mui/joy/IconButton";
import Menu from "@mui/joy/Menu";
import MenuButton from "@mui/joy/MenuButton";
import MenuItem from "@mui/joy/MenuItem";
import Typography from "@mui/joy/Typography";
import LightModeOutlined from "@mui/icons-material/LightModeOutlined";
import DarkModeOutlined from "@mui/icons-material/DarkModeOutlined";
import SettingsBrightnessOutlined from "@mui/icons-material/SettingsBrightnessOutlined";
import { interfaceModePreferences, type InterfaceModePreference } from "@/features/auth/models/InterfaceTheme";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { selectCurrentUser } from "@/store/slices/authSlice";
import { useUpdateUserMutation } from "@/store/authApi";
import { persistGuestInterfaceMode, selectInterfaceModePreference, setGuestInterfaceMode, setPendingInterfaceMode } from "@/store/slices/uiSlice";

const labels = { light: "Light", dark: "Dark", system: "Use device setting" };
/** Shared three-way preference menu; device changes never rewrite the account preference. */
export function ThemeModeToggle({ disabled = false }: {
  /** Serialize appearance updates with onboarding completion. */
  disabled?: boolean;
}) {
  const dispatch = useAppDispatch();
  const user = useAppSelector(selectCurrentUser);
  const preference = useAppSelector(selectInterfaceModePreference);
  const pending = useAppSelector((state) => state.ui.pendingInterfaceMode);
  const [updateUser, { isLoading }] = useUpdateUserMutation();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const busy = disabled || isLoading || !!pending;
  const choose = async (value: InterfaceModePreference) => {
    if (busy) return;
    setOpen(false);
    if (value === preference) return;
    setError("");
    if (!user) {
      dispatch(setGuestInterfaceMode(value));
      if (!persistGuestInterfaceMode(value)) setError("Your browser could not save this preference. It applies for this visit.");
      return;
    }
    dispatch(setPendingInterfaceMode(value));
    try {
      await updateUser({ id: user.id, email: user.email, displayName: user.displayName,
        interfaceMode: value }).unwrap();
    } catch {
      setError("Could not save your screen mode. Your previous mode has been restored. Try again.");
    } finally { dispatch(setPendingInterfaceMode(null)); }
  };
  return <Box sx={{ position: "relative", flexShrink: 0 }}>
    <Dropdown open={open} onOpenChange={(_, next) => setOpen(next)}>
    <MenuButton slots={{ root: IconButton }} slotProps={{ root: { variant: "plain", color: "neutral" } }}
      aria-label="Screen mode" title={`Screen mode: ${labels[preference]}`} disabled={busy}
      // Escape also closes the menu in the moment before focus has moved into it.
      onKeyDown={(event) => { if (event.key === "Escape") setOpen(false); }}
      sx={{ minWidth: 44, minHeight: 44, color: "text.primary", "&:focus-visible": { outline: "3px solid var(--al-theme-focus)", outlineOffset: 2 } }}>
      {preference === "system" ? <SettingsBrightnessOutlined /> : preference === "dark" ? <DarkModeOutlined /> : <LightModeOutlined />}
    </MenuButton>
    <Menu aria-label="Screen mode" placement="bottom-end" sx={{ zIndex: 1500, "& [aria-checked=true]": { bgcolor: "background.surface", fontWeight: 600 } }}>
      {interfaceModePreferences.map((value) => <MenuItem key={value} role="menuitemradio" aria-checked={preference === value}
        selected={preference === value} disabled={busy} onClick={() => void choose(value)}>{labels[value]}</MenuItem>)}
    </Menu>
    </Dropdown>
    {error && <Typography role="alert" sx={{ position: "absolute", right: 0, top: "100%", zIndex: 1400,
      width: "min(260px, calc(100vw - 32px))", p: 1.5, borderRadius: "10px", bgcolor: "background.surface", color: "danger.plainColor",
      border: "1px solid var(--al-theme-control-border)", fontSize: "0.875rem" }}>{error}</Typography>}
  </Box>;
}
