import { useCallback, useEffect, useRef } from "react";
import { useStore } from "react-redux";
import { defineDevConsole, TAG_NAME, type DevSessionDetail } from "@gemsforge/dev-console";
import { hydrateUserSession } from "@/api/hydrateUserSession";
import { useToast } from "@/hooks/useToast";
import { useAppDispatch } from "@/store/hooks";
import type { RootState } from "@/store/store";
import { clearUserSession } from "./clearUserSession";

/** Route prefix Aura keeps for the console: the local companion and the FIT Pages Functions both answer it. */
const AURA_DEV_CONSOLE_PREFIX = "/__aura_dev";

/**
 * Aura's adapter for the shared GemsForge dev console (`<gf-dev-console>`, #521). The element draws the
 * console, asks before switching a signed-in session, and returns only a session token for the chosen
 * synthetic client. This adapter clears caches, hydrates that session and opens the dashboard.
 * Mounted only by local development or an explicitly enabled FIT build (see developerToolbarConfig.ts).
 *
 * The element is created imperatively rather than through `@gemsforge/dev-console/react`: under React 19 that
 * wrapper's `prefix` prop is assigned as a property, and `prefix` is getter-only on the 0.1.0 element, so it
 * throws. Creating it here also sets the prefix before the element connects and starts polling.
 */
export function AuraDevConsole() {
  const dispatch = useAppDispatch();
  const store = useStore<RootState>();
  const { showToast } = useToast();

  // Read the store at click time, so the element's confirm-before-switch sees the current session.
  const isSignedIn = useCallback(() => store.getState().auth.isAuthenticated, [store]);

  const switchSession = useCallback(async ({ token, client }: DevSessionDetail) => {
    clearUserSession(dispatch);
    const user = await hydrateUserSession(token, dispatch);
    if (!user) {
      clearUserSession(dispatch);
      showToast("Signed in, but the selected test profile could not be loaded.", "error");
      return;
    }
    showToast(`Signed in as ${client.label}.`, "success");
    window.location.assign("/dashboard");
  }, [dispatch, showToast]);
  const host = useRef<HTMLDivElement>(null);
  // Latest handler without re-creating the element (and restarting its polling) when it changes.
  const switchSessionRef = useRef(switchSession);
  useEffect(() => { switchSessionRef.current = switchSession; }, [switchSession]);

  useEffect(() => {
    const container = host.current;
    if (!container) return undefined;
    defineDevConsole();
    const element = document.createElement(TAG_NAME);
    element.setAttribute("prefix", AURA_DEV_CONSOLE_PREFIX);
    element.isSignedIn = isSignedIn;
    const listener = (event: CustomEvent<DevSessionDetail>) => { void switchSessionRef.current(event.detail); };
    element.addEventListener("gf-dev-session", listener);
    container.append(element);
    return () => {
      element.removeEventListener("gf-dev-session", listener);
      element.remove();
    };
  }, [isSignedIn]);

  return <div ref={host} />;
}
