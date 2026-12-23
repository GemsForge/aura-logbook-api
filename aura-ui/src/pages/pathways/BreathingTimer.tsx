import { useEffect, useState } from "react";
import Box from "@mui/joy/Box";
import IconButton from "@mui/joy/IconButton";
import Option from "@mui/joy/Option";
import Select from "@mui/joy/Select";
import Tooltip from "@mui/joy/Tooltip";
import Typography from "@mui/joy/Typography";
import PlayArrowRounded from "@mui/icons-material/PlayArrowRounded";
import PauseRounded from "@mui/icons-material/PauseRounded";
import RestartAltRounded from "@mui/icons-material/RestartAltRounded";

type Cadence = "4-6" | "3-3";

/** Centers the approved compact breathing orb and controls; the visual follows gentle cycles without breath holds. */
export default function BreathingTimer() {
  const [cadence, setCadence] = useState<Cadence>("4-6");
  const [running, setRunning] = useState(false);
  const [sessionStarted, setSessionStarted] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const inhale = cadence === "4-6" ? 4 : 3;
  const exhale = cadence === "4-6" ? 6 : 3;
  const cycle = inhale + exhale;
  const phasePosition = elapsed % cycle;
  const isInhale = phasePosition < inhale;
  const remaining = isInhale ? inhale - phasePosition : cycle - phasePosition;
  // A started-but-paused session says so, rather than looking like it never began.
  const idleLabel = sessionStarted ? "Paused" : "Ready";

  useEffect(() => {
    if (!running) return;
    const interval = window.setInterval(() => setElapsed((value) => value + 1), 1000);
    return () => window.clearInterval(interval);
  }, [running]);

  const reset = () => { setRunning(false); setElapsed(0); setSessionStarted(false); };
  const cadenceAnimation = cadence === "4-6" ? "breathe-46" : "breathe-33";

  return <Box className="signed-in-content aura-highlight" sx={{ maxWidth: 900, mx: "auto", my: { xs: 1, md: 4 }, p: { xs: 2, sm: 4 }, textAlign: "center", bgcolor: "var(--al-theme-surface-raised)", border: "1px solid var(--al-theme-border)" }}>
    <Typography level="body-xs" textColor="text.primary" sx={{ textTransform: "uppercase", fontSize: ".65rem", letterSpacing: ".12em" }}>A shared practice</Typography>
    <Typography component="h1" level="h2" sx={{ fontSize: "2rem", fontFamily: "var(--joy-fontFamily-display)", fontWeight: 500 }}>Breathing timer</Typography>
    <Typography textColor="text.secondary" sx={{ mt: .5 }}>Follow the shape. Pause anytime.</Typography>

    <Box component="section" aria-label="Breathing guide" sx={{
      mt: 1, minHeight: { xs: 300, sm: 340 }, display: "grid", placeItems: "center", position: "relative", overflow: "hidden",
    }}>
      <Box sx={{ display: "grid", justifyItems: "center", gap: 3, zIndex: 1 }}>
        <Box role="img" aria-label={running ? `${isInhale ? "Inhale" : "Exhale"}, ${remaining} seconds` : idleLabel} sx={{
          width: { xs: 120, sm: 136 }, aspectRatio: "1", display: "grid", placeItems: "center", borderRadius: "50%",
          color: "#2b1935", background: "radial-gradient(circle at 34% 28%, #f0dcf7 0%, #c18bd5 52%, #79558f 100%)",
          boxShadow: "0 0 32px color-mix(in srgb, var(--aura-accent) 22%, transparent)",
          animation: sessionStarted ? `${cadenceAnimation} ${cycle}s ease-in-out infinite` : "none",
          animationPlayState: running ? "running" : "paused",
          "@keyframes breathe-46": { "0%, 100%": { transform: "scale(.78)" }, "40%": { transform: "scale(1.08)" } },
          "@keyframes breathe-33": { "0%, 100%": { transform: "scale(.78)" }, "50%": { transform: "scale(1.08)" } },
          "@media (prefers-reduced-motion: reduce)": { animation: "none", transform: running && isInhale ? "scale(1.04)" : "scale(.82)" },
        }}>
          <Box sx={{ textAlign: "center" }}>
            <Typography component="span" level="h4" textColor="inherit" sx={{ fontWeight: 500 }}>{running ? isInhale ? "Inhale" : "Exhale" : idleLabel}</Typography>
            {running && <Typography component="span" level="body-sm" textColor="inherit" sx={{ display: "block" }}>{remaining}</Typography>}
          </Box>
        </Box>
        <Typography level="h4" component="p" sx={{ minHeight: 28, fontWeight: 500 }}>{running ? `${isInhale ? "Breathe in" : "Breathe out"} · ${remaining}` : sessionStarted ? "Paused · resume when you’re ready" : "Begin when you’re ready"}</Typography>
        <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
          <Select size="sm" value={cadence} onChange={(_, value) => { if (!value) return; setCadence(value); setElapsed(0); setSessionStarted(false); setRunning(false); }} slotProps={{ button: { "aria-label": "Breathing cadence" } }} sx={{ minWidth: 132, minHeight: 44 }}>
            <Option value="4-6">4 in · 6 out</Option>
            <Option value="3-3">3 in · 3 out</Option>
          </Select>
          <Tooltip title={running ? "Pause breathing" : sessionStarted ? "Resume breathing" : "Start breathing"}>
            <IconButton variant="solid" color="primary" aria-label={running ? "Pause breathing" : sessionStarted ? "Resume breathing" : "Start breathing"} onClick={() => { setSessionStarted(true); setRunning((value) => !value); }} size="sm" sx={{ minWidth: 44, minHeight: 44, p: .5, borderRadius: "50%" }}>
              {running ? <PauseRounded /> : <PlayArrowRounded />}
            </IconButton>
          </Tooltip>
          <Tooltip title="Reset">
            <IconButton aria-label="Reset breathing" onClick={reset} size="sm" sx={{ minWidth: 44, minHeight: 44, borderRadius: "50%" }}><RestartAltRounded /></IconButton>
          </Tooltip>
        </Box>
      </Box>
    </Box>
    <Typography level="body-xs" textColor="text.secondary">No breath holds. Follow your own pace.</Typography>
  </Box>;
}
