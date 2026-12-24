import { ThemeModeToggle } from "./ThemeModeToggle";
import Box from "@mui/joy/Box";
import Link from "@mui/joy/Link";
import IconButton from "@mui/joy/IconButton";
import MenuIcon from "@mui/icons-material/Menu";
import CloseIcon from "@mui/icons-material/Close";
import Sheet from "@mui/joy/Sheet";
import Typography from "@mui/joy/Typography";
import Stack from "@mui/joy/Stack";
import Divider from "@mui/joy/Divider";
import Avatar from "@mui/joy/Avatar";
import LinearProgress from "@mui/joy/LinearProgress";
import Modal from "@mui/joy/Modal";
import EditOutlined from "@mui/icons-material/EditOutlined";
import LogoutOutlined from "@mui/icons-material/LogoutOutlined";
import { Button } from "@gemsforge/ui";
import { useSelector, useDispatch } from "react-redux";
import { useNavigate } from "react-router-dom";
import type { RootState } from "../../store/store";
import { logout, selectCurrentUser } from "../../store/slices/authSlice";
import type { MouseEvent } from "react";
import { useState } from "react";
import { flushSync } from "react-dom";
import { useAppDispatch } from "@/store/hooks";
import { openProfileModal } from "@/store/slices/uiSlice";
import { getProfileCompletion } from "@/util/profile";

/** Keeps navigation compact; app-header confines desktop brand sizing to this bar. */
const NavBar = () => {
  const isAuthenticated = useSelector(
    (state: RootState) => state.auth.isAuthenticated
  );
  const dispatch = useDispatch();
  const appDispatch = useAppDispatch();
  const navigate = useNavigate();
  const user = useSelector(selectCurrentUser);
  // Optional personal motto shown under the brand name; blank mottos show nothing.
  const headerMotto = user?.motto?.trim();
  const [avatarAnchor, setAvatarAnchor] = useState<HTMLButtonElement | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleLogout = () => {
    setAvatarAnchor(null);
    dispatch(logout());
    navigate("/home");
  };

  /** Opens the compact account summary used in place of the old sidebar card. */
  const handleAvatarClick = (event: MouseEvent<HTMLButtonElement>) => {
    setAvatarAnchor((current) => (current ? null : event.currentTarget));
  };

  /** Closes the account menu and hands focus back to its button first, so closing the profile dialog returns there. */
  const openProfileFromMenu = () => {
    const menuButton = avatarAnchor;
    flushSync(() => setAvatarAnchor(null));
    menuButton?.focus();
    appDispatch(openProfileModal());
  };

  const profileCompletion = user ? getProfileCompletion(user) : 0;
  const avatarValue = user?.avatar ?? "";
  const avatarIsImage = avatarValue.startsWith("/") || avatarValue.startsWith("http");

  const goTo = (path: string) => (event: MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault();
    setMobileMenuOpen(false);
    navigate(path);
  };

  return (
    <Sheet className="app-header" component="header" variant="plain" sx={{ position: "sticky", top: 0, zIndex: 1100, borderBottom: "1px solid", borderColor: "var(--al-theme-border)", backgroundColor: "color-mix(in srgb, var(--al-theme-surface) 86%, transparent)", backdropFilter: "blur(24px)" }}>
      <Box sx={{ display: "flex", alignItems: "center", minHeight: { xs: 64, md: 86 }, px: { xs: 1.5, md: 3 }, gap: { xs: 1, md: 1.5 } }}>
        <IconButton aria-label={mobileMenuOpen ? "Close navigation" : "Open navigation"} onClick={() => setMobileMenuOpen((open) => !open)} sx={{ display: { xs: isAuthenticated ? "inline-flex" : "none", md: "none" } }}>
          {mobileMenuOpen ? <CloseIcon /> : <MenuIcon />}
        </IconButton>
        <Typography level="title-lg" sx={{ flexGrow: 1, minWidth: 0, fontFamily: "display", fontWeight: 400, fontSize: { xs: "1.28rem", sm: "1.5rem" }, letterSpacing: "-.04em" }}>
          <Link
            href={isAuthenticated ? "/dashboard" : "/home"}
            aria-label="Aura Logbook home"
            color="neutral"
            underline="none"
            className="prism-brand-mark"
            sx={{ font: "inherit", fontWeight: "inherit", color: "text.primary", display: "inline-flex", alignItems: "center", gap: { xs: 0.5, sm: 1 } }}
          >
            {/* The adjacent brand text names this decorative logo for assistive technology. */}
            <Box
              component="img"
              data-testid="prism-mark"
              src="/logo/aura-logbook-approved.png"
              alt=""
              aria-hidden="true"
              sx={{ width: { xs: 52, sm: 76 }, height: { xs: 52, sm: 76 }, objectFit: "contain", flexShrink: 0 }}
            />
            {/* Keep the mode control and profile reachable at 320px; the logo link retains its full accessible name. */}
            {/* Brand name with the signed-in person's motto beneath it; both hide below 600px to keep the header controls reachable. */}
            <Box component="span" sx={{ display: { xs: "none", sm: "inline-flex" }, flexDirection: "column", minWidth: 0 }}>
              <span>Aura Logbook</span>
              {isAuthenticated && headerMotto && (
                <Box component="span" sx={{ fontFamily: "var(--joy-fontFamily-body)", fontSize: ".8rem", fontStyle: "italic", letterSpacing: 0, color: "var(--al-theme-muted, var(--joy-palette-text-secondary))", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: { sm: 260, md: 380 }, lineHeight: 1.3 }}>
                  {headerMotto}
                </Box>
              )}
            </Box>
          </Link>
        </Typography>
        <Box component="nav" aria-label="Main navigation" sx={{ display: { xs: "none", md: "flex" }, gap: 1, alignItems: "center" }}>
          {isAuthenticated && (
            <>
              <Link href="/dashboard" onClick={goTo("/dashboard")} underline="none" color="neutral">Today</Link>
            </>
          )}
          {/* Signed-out visitors get no Login/Create account links here: the landing page itself leads with sign-in. */}
        </Box>
          <ThemeModeToggle />
          {/* Profile preferences remain reachable when desktop navigation is hidden. */}
          {isAuthenticated && (
            <>
              <IconButton aria-label="Open profile menu" onClick={handleAvatarClick} sx={{ ml: 1, p: 0.5 }}>
                {/* The solid pair is themed, so initials stay readable in every interface theme. */}
                <Avatar
                  alt={user?.displayName ?? "Your profile"}
                  src={avatarIsImage ? avatarValue : undefined}
                  sx={{ width: 36, height: 36, bgcolor: "primary.solidBg", color: "primary.solidColor", fontSize: "0.9rem" }}
                >
                  {!avatarIsImage && (avatarValue || user?.displayName?.slice(0, 1) || "A")}
                </Avatar>
              </IconButton>
              {/* A see-through modal: focus stays in the account summary, and Escape or a click outside closes it. */}
              <Modal
                open={Boolean(avatarAnchor)}
                onClose={() => setAvatarAnchor(null)}
                slotProps={{ backdrop: { sx: { background: "transparent", backdropFilter: "none" } } }}
              >
              <Sheet
                aria-label="Your account"
                role="dialog"
                tabIndex={-1}
                sx={{
                  position: "absolute",
                  // Opens under the avatar, which is always the last item inside the header's side padding.
                  top: (avatarAnchor?.getBoundingClientRect().bottom ?? 0) + 12,
                  right: { xs: 16, md: 24 },
                  width: { xs: "calc(100vw - 32px)", sm: 320 },
                  maxHeight: "calc(100dvh - 120px)",
                  border: "1px solid",
                  borderColor: "var(--aura-line)",
                  borderRadius: "20px",
                  overflow: "auto",
                  outline: 0,
                  boxShadow: "0 18px 48px rgba(78, 62, 51, 0.18)",
                }}
              >
                <Stack>
                  <Box sx={{ p: 2.5, background: "var(--aura-wash)" }}>
                    <Typography level="body-xs" sx={{ textTransform: "uppercase", letterSpacing: "0.18em", color: "neutral.600" }}>Your account</Typography>
                    <Stack direction="row" alignItems="center" gap={1.5} sx={{ mt: 1.5 }}>
                      <Avatar
                        alt={user?.displayName ?? "Your profile"}
                        src={avatarIsImage ? avatarValue : undefined}
                        sx={{ width: 48, height: 48, bgcolor: "primary.solidBg", color: "primary.solidColor", fontSize: "1.1rem" }}
                      >
                        {!avatarIsImage && (avatarValue || user?.displayName?.slice(0, 1) || "A")}
                      </Avatar>
                      <Box sx={{ minWidth: 0 }}>
                        <Typography level="title-md" noWrap>{user?.displayName ?? "Your profile"}</Typography>
                        <Typography level="body-sm" color="neutral" noWrap>{user?.email ?? ""}</Typography>
                      </Box>
                    </Stack>
                  </Box>
                  <Box sx={{ p: 2.5 }}>
                    <Stack direction="row" justifyContent="space-between" sx={{ mb: 0.75 }}>
                      <Typography level="body-sm" sx={{ fontWeight: 600 }}>Profile progress</Typography>
                      <Typography level="body-sm" color="neutral">{`${profileCompletion}%`}</Typography>
                    </Stack>
                    <LinearProgress determinate aria-label="Profile progress" value={profileCompletion} sx={{ "--LinearProgress-thickness": "8px", "--LinearProgress-radius": "4px", color: "var(--aura-accent)", backgroundColor: "var(--aura-wash)" }} />
                    <Typography level="body-xs" color="neutral" sx={{ mt: 1 }}>Complete your profile to make this space feel more like yours.</Typography>
                    <Stack gap={0.5} sx={{ mt: 2 }}>
                      <Button variant="outline" tone="neutral" startIcon={<EditOutlined />} onClick={openProfileFromMenu} style={{ justifyContent: "flex-start" }}>
                        Edit profile
                      </Button>
                      <Divider sx={{ my: 0.5 }} />
                      <Button variant="ghost" tone="neutral" startIcon={<LogoutOutlined />} onClick={handleLogout} style={{ justifyContent: "flex-start" }}>
                        Log out
                      </Button>
                    </Stack>
                  </Box>
                </Stack>
              </Sheet>
              </Modal>
            </>
          )}
      </Box>
      {mobileMenuOpen && (
        <Box
          component="nav"
          aria-label="Mobile navigation"
          sx={{ display: { xs: "flex", md: "none" }, flexDirection: "column", gap: 0.5, px: 2, pb: 2, pt: 1, borderTop: "1px solid", borderColor: "var(--al-theme-border)" }}
        >
          {isAuthenticated && (
            <>
              <Link href="/dashboard" onClick={goTo("/dashboard")} underline="none" color="neutral" sx={{ p: 1.25, borderRadius: "md", "&:hover": { backgroundColor: "var(--aura-wash)" } }}>Today</Link>
              <Link href="/log-mood" onClick={goTo("/log-mood")} underline="none" color="neutral" sx={{ p: 1.25, borderRadius: "md", "&:hover": { backgroundColor: "var(--aura-wash)" } }}>Log mood</Link>
              <Link href="/history" onClick={goTo("/history")} underline="none" color="neutral" sx={{ p: 1.25, borderRadius: "md", "&:hover": { backgroundColor: "var(--aura-wash)" } }}>Reflections</Link>
            </>
          )}
        </Box>
      )}
    </Sheet>
  );
};

export default NavBar;
