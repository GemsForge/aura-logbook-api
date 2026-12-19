import { act, cleanup, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { GfDevConsole } from "@gemsforge/dev-console";
import { renderWithProviders } from "@/test/testUtilities";
import { AuraDevConsole } from "./AuraDevConsole";

const hydrateUserSession = vi.hoisted(() => vi.fn());
vi.mock("@/api/hydrateUserSession", () => ({ hydrateUserSession }));

const signedIn = { auth: { token: "fake-current-token", isAuthenticated: true, profile: null } };
const sessionEvent = (token = "fake-synthetic-token") => new CustomEvent("gf-dev-session", {
  bubbles: true, composed: true, detail: { token, client: { id: "synthetic-b", label: "Synthetic Test Client B" } },
});

beforeEach(() => {
  // The element polls its server; answer as an unreachable companion so no real request is made.
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ error: "offline" }), { status: 503 })));
  vi.stubGlobal("location", { ...window.location, assign: vi.fn() });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  hydrateUserSession.mockReset();
});

function consoleElement(container: HTMLElement): GfDevConsole {
  const element = container.querySelector("gf-dev-console");
  if (!element) throw new Error("gf-dev-console was not rendered");
  return element as GfDevConsole;
}

describe("AuraDevConsole", () => {
  it("renders the shared console on Aura's /__aura_dev route", () => {
    const { container } = renderWithProviders(<AuraDevConsole />);
    expect(consoleElement(container).getAttribute("prefix")).toBe("/__aura_dev");
  });

  it("reports the live sign-in state so the console asks before switching a signed-in session", () => {
    const signedOut = renderWithProviders(<AuraDevConsole />);
    expect(consoleElement(signedOut.container).isSignedIn()).toBe(false);
    cleanup();
    const active = renderWithProviders(<AuraDevConsole />, { preloadedState: signedIn } as Parameters<typeof renderWithProviders>[1]);
    expect(consoleElement(active.container).isSignedIn()).toBe(true);
  });

  it("clears the previous session, hydrates the synthetic one and opens the dashboard", async () => {
    hydrateUserSession.mockResolvedValue({ id: 2, email: "b@example.test" });
    const { container, store } = renderWithProviders(<AuraDevConsole />, { preloadedState: signedIn } as Parameters<typeof renderWithProviders>[1]);

    act(() => { consoleElement(container).dispatchEvent(sessionEvent()); });

    await waitFor(() => expect(window.location.assign).toHaveBeenCalledWith("/dashboard"));
    expect(hydrateUserSession).toHaveBeenCalledWith("fake-synthetic-token", expect.any(Function));
    // logout() ran before hydration, so the previous user's token is gone from the store.
    expect(store.getState().auth.token).not.toBe("fake-current-token");
  });

  it("stays signed out and does not navigate when the synthetic profile cannot load", async () => {
    hydrateUserSession.mockResolvedValue(null);
    const { container, store } = renderWithProviders(<AuraDevConsole />, { preloadedState: signedIn } as Parameters<typeof renderWithProviders>[1]);

    act(() => { consoleElement(container).dispatchEvent(sessionEvent()); });

    await waitFor(() => expect(hydrateUserSession).toHaveBeenCalled());
    await waitFor(() => expect(store.getState().auth.isAuthenticated).toBe(false));
    expect(window.location.assign).not.toHaveBeenCalled();
  });
});
