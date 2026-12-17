import { createHostedConsole } from "@gemsforge/dev-companion/hosted";
import devConsoleConfig from "../../gemsforge.dev.json";

/** Narrow Pages Function types for the FIT-only dev console routes (#521; was the Aura toolbar, #484/#485). */
export type DevConsoleEnvironment = {
  API_TUNNEL_URL?: string;
  ACCESS_SERVICE_TOKEN_CLIENT_ID?: string;
  ACCESS_SERVICE_TOKEN_CLIENT_SECRET?: string;
  /** Must be `FIT` (gemsforge.dev.json `hosted.envVar`/`allow`); anything else, production included, is a 404. */
  AURA_ENV?: string;
  /** Must be `true` (gemsforge.dev.json `hosted.flagVar`). */
  AURA_DEV_TOOLBAR_ENABLED?: string;
  /** Encrypted secret with exactly two synthetic clients (gemsforge.dev.json `testClients.hostedSecret`). */
  AURA_DEV_TEST_CLIENTS_JSON?: string;
};

export type DevConsoleContext = { request: Request; env: DevConsoleEnvironment };
export type DevConsoleFunction = (context: DevConsoleContext) => Promise<Response>;

function configuredApiOrigin(env: DevConsoleEnvironment): URL | null {
  try {
    const api = new URL(env.API_TUNNEL_URL ?? "");
    if (api.protocol !== "https:" || api.username || api.password || api.pathname !== "/" || api.search || api.hash) return null;
    return api;
  } catch {
    return null;
  }
}

/**
 * Reaches the FIT API through Cloudflare Access and Tunnel, adding the Pages service identity on the server
 * and keeping upstream redirects private. `path` comes from gemsforge.dev.json, never from a request.
 */
export async function callFitApi(env: DevConsoleEnvironment, path: string, init: RequestInit = {}): Promise<Response> {
  const origin = configuredApiOrigin(env);
  if (!origin || !env.ACCESS_SERVICE_TOKEN_CLIENT_ID || !env.ACCESS_SERVICE_TOKEN_CLIENT_SECRET) {
    throw new Error("FIT developer service is not configured.");
  }
  const headers = new Headers(init.headers);
  headers.delete("Cf-Access-Client-Id");
  headers.delete("Cf-Access-Client-Secret");
  headers.set("Cf-Access-Client-Id", env.ACCESS_SERVICE_TOKEN_CLIENT_ID);
  headers.set("Cf-Access-Client-Secret", env.ACCESS_SERVICE_TOKEN_CLIENT_SECRET);
  return fetch(new URL(path, origin), { ...init, headers, redirect: "manual" });
}

/**
 * The shared GemsForge hosted handler: health and synthetic test-client sign-in only. Its package entry has
 * no process, git or file code, so a hosted build cannot contain process controls.
 */
const devConsole = createHostedConsole({
  config: devConsoleConfig,
  callApi: (env, path, init) => callFitApi(env as DevConsoleEnvironment, path, init),
});

export const handleFitStatus: DevConsoleFunction = context => devConsole.status(context);
export const handleFitClients: DevConsoleFunction = context => devConsole.testClients(context);
export const handleFitTestLogin: DevConsoleFunction = context => devConsole.testLogin(context);
