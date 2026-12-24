// src/main.tsx (or index.tsx)
import { useSystemInterfaceMode } from "./hooks/useSystemInterfaceMode";
import { lazy, StrictMode, Suspense, useLayoutEffect, useMemo, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { Provider } from "react-redux";
import { store } from "./store/store";
import { RouterProvider } from "react-router-dom";
import { router } from "./router";

import { CssBaseline } from "@mui/material";
import Box from "@mui/joy/Box";
import Button from "@mui/joy/Button";
import CircularProgress from "@mui/joy/CircularProgress";
import { ThemeProvider, THEME_ID as MATERIAL_THEME_ID } from "@mui/material/styles";
import { CssVarsProvider as JoyCssVarsProvider, useColorScheme } from "@mui/joy/styles";
import {
  getAuraJoyTheme,
  getAuraTheme,
  type InterfaceMode,
} from "./theme";

import { LocalizationProvider } from "@mui/x-date-pickers";
import { AdapterDayjs } from "@mui/x-date-pickers/AdapterDayjs";
import { ToastProvider } from "./hooks/useToast";
import { useCurrentUserQuery } from "./store/hooks/useCurrentUserQuery";
import "@fontsource/cormorant-garamond/latin-400.css";
import "@fontsource/cormorant-garamond/latin-500.css";
import "@fontsource/cormorant-garamond/latin-600.css";
import "@fontsource/cormorant-garamond/latin-700.css";
import "./index.css";
import { useAppSelector } from "./store/hooks";
import { selectCurrentUser } from "./store/slices/authSlice";
import { selectInterfaceTheme, selectInterfaceMode } from "./store/slices/uiSlice";
import { AuraTokensStyle } from "./components/aura/AuraTokensStyle";
import { useGetReferenceDataQuery } from "./store/referenceDataApi";
import { hasUsableReferenceData } from "./theme/referenceDataValidation";
import { applyLibraryTheme, installThemeTokenVariables } from "./theme";
import SpotifyOAuthReturnPage from "./features/spotify/SpotifyOAuthReturnPage";
import { notifySpotifyOAuthOpener, readSpotifyOAuthResult } from "./features/spotify/spotifyOAuthCallback";
import { developerToolbarEnabled } from "./components/dev/developerToolbarConfig";

// The shared dev console is a lazy chunk behind a build-time flag, so production bundles never contain it.
const AuraDevConsole = developerToolbarEnabled
  ? lazy(() => import("./components/dev/AuraDevConsole").then(module => ({ default: module.AuraDevConsole })))
  : null;

/** Joy draws the app; Material supplies only the page baseline and the date pickers; @gemsforge/ui supplies buttons, text fields, dialogs and stats. Redux keeps both aligned; Joy’s render cache never overrides the account preference. */
function ModeBridge({ mode, children }: { mode: InterfaceMode; children: ReactNode }) {
  const { setMode } = useColorScheme();
  useLayoutEffect(() => { setMode(mode); }, [mode, setMode]);
  return children;
}

function ThemedApp() {
  useSystemInterfaceMode();
  const { data: referenceData, isLoading: referenceDataLoading, isError: referenceDataError, refetch } = useGetReferenceDataQuery();
  const { isLoading } = useCurrentUserQuery();
  const user = useAppSelector(selectCurrentUser);
  const interfaceTheme = useAppSelector(selectInterfaceTheme);
  
  // A neutral palette is the shell fallback; AuraTokensStyle overlays only the check-in-derived color.
  const auraColor = referenceData?.auras[0]?.key ?? "blue";
  const auraIntensity = 50;
  // Providers and banners share the same independent family and brightness selectors.
  const interfaceMode = useAppSelector(selectInterfaceMode);

  useLayoutEffect(() => {
    if (referenceData) installThemeTokenVariables(referenceData.themeTokens, referenceData.auras);
  }, [referenceData]);
  // Library components read their palette from the page attributes, so they follow the same choice.
  useLayoutEffect(() => applyLibraryTheme(interfaceTheme, interfaceMode), [interfaceTheme, interfaceMode]);
  const referenceDataValid = referenceData ? hasUsableReferenceData(referenceData) : false;

  const theme = useMemo(
    () => getAuraTheme(auraColor, auraIntensity, interfaceTheme, interfaceMode),
    [auraColor, auraIntensity, interfaceTheme, interfaceMode]
  );
  const joyTheme = useMemo(
    () => getAuraJoyTheme(interfaceTheme, undefined, undefined, interfaceMode),
    [interfaceTheme, interfaceMode],
  );

  if (referenceDataLoading || isLoading) {
    return (
      <Box display="flex" justifyContent="center" mt={4}>
        <CircularProgress />
      </Box>
    );
  }

  if (referenceDataError || !referenceData || !referenceDataValid) {
    return (
      <Box role="alert" sx={{ maxWidth: 560, mx: "auto", mt: 8, p: 3, textAlign: "center" }}>
        Aura Logbook could not load its current definitions. Please retry.
        <Button variant="plain" onClick={() => void refetch()} sx={{ display: "block", mx: "auto", mt: 2 }}>Retry</Button>
      </Box>
    );
  }

  return (
    <ThemeProvider theme={{ [MATERIAL_THEME_ID]: theme }}>
      <JoyCssVarsProvider
        theme={joyTheme}
        defaultMode={interfaceMode}
        defaultColorScheme={{ light: "light", dark: "dark" }}
        storageWindow={null}
        modeStorageKey="aura-joy-render-mode"
        colorSchemeStorageKey="aura-joy-render-scheme"
      >
        <ModeBridge mode={interfaceMode}>
        <CssBaseline enableColorScheme />
        {/* #344: derived aura accents; off when the user disabled aura reveals or is signed out. */}
        <AuraTokensStyle interfaceTheme={interfaceTheme} interfaceMode={interfaceMode} enabled={!!user && user.auraRevealsEnabled !== false} />
        <LocalizationProvider dateAdapter={AdapterDayjs}>
          <RouterProvider router={router} />
        </LocalizationProvider>
        </ModeBridge>
      </JoyCssVarsProvider>
    </ThemeProvider>
  );
}

const rootElement = document.getElementById("root")!;
const spotifyOAuthResult = readSpotifyOAuthResult(window.location.search);
const callbackReturnedToAura = spotifyOAuthResult
  ? notifySpotifyOAuthOpener(window.opener, window.location.origin, spotifyOAuthResult)
  : false;

if (callbackReturnedToAura) window.close();

createRoot(rootElement).render(
  spotifyOAuthResult && !callbackReturnedToAura && !localStorage.getItem("token")
    ? <SpotifyOAuthReturnPage result={spotifyOAuthResult} />
    : <StrictMode>
        <Provider store={store}>
          <ToastProvider>
            {AuraDevConsole && <Suspense fallback={null}><AuraDevConsole /></Suspense>}
            <ThemedApp />
          </ToastProvider>
        </Provider>
      </StrictMode>
);
