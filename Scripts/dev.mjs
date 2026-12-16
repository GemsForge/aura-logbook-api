// Aura's thin wrapper around the shared GemsForge dev console (`@gemsforge/dev-companion`, #521).
// Aura-specific rules stay here: API/UI ports, the local API URL, DEV/FIT/PRO environments and which
// variables each child may see. Process control, status, git drift and test sign-in come from the package.
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import net from "node:net";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import {
  CONFIG_FILE,
  DevConfigError,
  GitStatus,
  ServiceManager,
  createControlServer,
  readLocalClients,
  validateDevConfig,
} from "@gemsforge/dev-companion";

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function configuredPort(value, fallback, name) {
  if (value === undefined || value === "") return fallback;
  const port = Number(value);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`${name} must be a port number from 1 to 65535.`);
  }
  return port;
}

function localApiBaseUrl(path) {
  if (!existsSync(path)) return undefined;
  const match = readFileSync(path, "utf8").match(/^\s*VITE_API_BASE_URL\s*=\s*(.*?)\s*$/m);
  if (!match) return undefined;
  return match[1].replace(/^(?:"(.*)"|'(.*)')$/, (_, doubleQuoted, singleQuoted) => doubleQuoted ?? singleQuoted);
}

/** Reads only the supported backend credential from its Git-ignored file, without changing process.env. */
function localFreeAstroApiKey(root) {
  const path = resolve(root, "AuraLogbook.Api", ".env.local");
  if (!existsSync(path)) return undefined;
  const match = readFileSync(path, "utf8").match(/^\s*FREE_ASTRO_API_KEY\s*=\s*(.*?)\s*$/m);
  return match?.[1].replace(/^(?:"(.*)"|'(.*)')$/, (_, doubleQuoted, singleQuoted) => doubleQuoted ?? singleQuoted);
}

function localApiPort(apiUrl, source) {
  if (!apiUrl) return undefined;
  let parsed;
  try {
    parsed = new URL(apiUrl);
  } catch {
    throw new Error(`${source} must be a valid API URL.`);
  }

  if (!["localhost", "127.0.0.1", "::1", "[::1]"].includes(parsed.hostname)) return undefined;
  if (parsed.protocol !== "http:") {
    throw new Error(`${source} points to a local API but must use http:// for the combined development launcher.`);
  }
  if (!parsed.port) {
    throw new Error(`${source} points to a local API but has no port; set AURA_API_PORT and include the same port in VITE_API_BASE_URL.`);
  }
  return configuredPort(parsed.port, undefined, source);
}

function apiPortConfiguration(root, env, defaultPort) {
  const fileApiUrl = localApiBaseUrl(resolve(root, "aura-ui", ".env.local"));
  const configuredUiApiUrl = env.VITE_API_BASE_URL || fileApiUrl;
  const configuredUiApiPort = localApiPort(configuredUiApiUrl, env.VITE_API_BASE_URL ? "VITE_API_BASE_URL" : "aura-ui/.env.local VITE_API_BASE_URL");
  const explicitApiPort = env.AURA_API_PORT !== undefined && env.AURA_API_PORT !== "";
  const apiPort = configuredPort(env.AURA_API_PORT, defaultPort, "AURA_API_PORT");
  if (explicitApiPort && configuredUiApiPort !== undefined && configuredUiApiPort !== apiPort) {
    throw new Error(`AURA_API_PORT ${apiPort} conflicts with local VITE_API_BASE_URL port ${configuredUiApiPort}. Set both to the same port, or remove the local VITE_API_BASE_URL override.`);
  }

  return {
    apiPort: explicitApiPort ? apiPort : configuredUiApiPort ?? apiPort,
    configuredUiApiUrl,
    configuredUiApiPort,
    explicitPort: explicitApiPort || configuredUiApiPort !== undefined,
  };
}

/** Companion port: AURA_DEV_CONTROL_PORT, else GF_DEV_CONTROL_PORT, else the port after the UI (58408 by default). */
export function resolveControlPort(env, uiPort) {
  const fallback = uiPort === 65535 ? 58408 : uiPort + 1;
  if (env.AURA_DEV_CONTROL_PORT !== undefined && env.AURA_DEV_CONTROL_PORT !== "") return configuredPort(env.AURA_DEV_CONTROL_PORT, fallback, "AURA_DEV_CONTROL_PORT");
  return configuredPort(env.GF_DEV_CONTROL_PORT, fallback, "GF_DEV_CONTROL_PORT");
}

export function resolveApiEnvironment(value = "DEV") {
  const aliases = {
    DEV: "Development",
    FIT: "Staging",
    PRO: "Production",
  };
  const normalized = String(value).trim().toUpperCase();
  return aliases[normalized] ?? value;
}

/** Builds API/UI startup settings while keeping local provider credentials in the API environment only. */
export function createServicePlan({ root = repositoryRoot, platform = process.platform, env = process.env, apiPort } = {}) {
  const apiRoot = resolve(root, "AuraLogbook.Api");
  const uiRoot = resolve(root, "aura-ui");
  const apiConfiguration = apiPortConfiguration(root, env, 5082);
  const uiPort = configuredPort(env.AURA_UI_PORT, 58407, "AURA_UI_PORT");
  const uiEnv = { ...env };
  // The local key belongs only to the API child; never pass it to Vite's environment.
  const apiEnv = { ...env };
  for (const key of Object.keys(env)) {
    // The companion adds its own per-run GF_DEV_ values to each child; never forward a caller's copy.
    if (key.startsWith("GF_DEV_")) {
      delete uiEnv[key];
      delete apiEnv[key];
    }
  }
  for (const key of ["AURA_DEV_TEST_CLIENTS", "AURA_DEV_TEST_CLIENTS_JSON", "AURA_DEV_CONTROL_TARGET"]) {
    delete uiEnv[key];
    delete apiEnv[key];
  }
  // Keep API/database/provider secrets out of the Vite child environment, even when exported by the launcher caller.
  const privateEnvironmentKey = /(?:SECRET|PASSWORD|TOKEN|API_KEY|(?:^|__)KEY$|CONNECTION_STRING|CONNECTIONSTRING|PRIVATE.*PATH)/i;
  for (const key of Object.keys(uiEnv)) {
    if (privateEnvironmentKey.test(key)) delete uiEnv[key];
  }
  const freeAstroKey = env.FREE_ASTRO_API_KEY || localFreeAstroApiKey(root);
  if (freeAstroKey) apiEnv.FREE_ASTRO_API_KEY = freeAstroKey;
  delete uiEnv.FREE_ASTRO_API_KEY;
  delete uiEnv.FreeAstroApi__ApiKey;
  const apiEnvironmentAlias = String(env.AURA_ENV || env.ASPNETCORE_ENVIRONMENT || "DEV").trim().toUpperCase();
  const apiEnvironment = resolveApiEnvironment(env.AURA_ENV || env.ASPNETCORE_ENVIRONMENT || "DEV");
  const selectedApiPort = apiPort ?? apiConfiguration.apiPort;
  const defaultApiUrl = `http://localhost:${selectedApiPort}/api`;
  uiEnv.VITE_API_BASE_URL = apiConfiguration.configuredUiApiPort === undefined
    ? (env.VITE_API_BASE_URL || defaultApiUrl)
    : apiPort !== undefined && apiPort !== apiConfiguration.apiPort
      ? defaultApiUrl
      : (apiConfiguration.configuredUiApiUrl || defaultApiUrl);

  // Ignore launchSettings.json environment overrides so DEV/FIT/PRO selected above reaches ASP.NET Core.
  const apiArgs = ["run", "--project", "AuraLogbook.Api.csproj", "--no-launch-profile"];
  apiArgs.push("--", "--urls", `http://localhost:${selectedApiPort}`);

  const controlPort = resolveControlPort(env, uiPort);
  let localApi = true;
  if (apiConfiguration.configuredUiApiUrl) {
    try {
      const configuredApiUrl = new URL(apiConfiguration.configuredUiApiUrl);
      localApi = ["localhost", "127.0.0.1", "::1", "[::1]"].includes(configuredApiUrl.hostname);
    } catch {
      localApi = apiConfiguration.configuredUiApiUrl.startsWith("/");
      if (localApi && env.AURA_API_PROXY_TARGET) {
        try {
          const proxyTarget = new URL(env.AURA_API_PROXY_TARGET);
          localApi = ["localhost", "127.0.0.1", "::1", "[::1]"].includes(proxyTarget.hostname);
        } catch {
          localApi = false;
        }
      }
    }
  }
  const enableDeveloperToolbar = localApi && apiEnvironmentAlias !== "PRO" && apiEnvironment !== "Production";
  if (enableDeveloperToolbar && [uiPort, selectedApiPort].includes(controlPort)) {
    throw new Error("AURA_DEV_CONTROL_PORT must differ from AURA_UI_PORT and AURA_API_PORT.");
  }
  uiEnv.VITE_AURA_DEV_TOOLBAR = enableDeveloperToolbar ? "true" : "false";
  uiEnv.VITE_AURA_ENV = apiEnvironmentAlias === "FIT" ? "FIT" : apiEnvironmentAlias === "PRO" || apiEnvironment === "Production" ? "PRO" : "DEV";
  if (enableDeveloperToolbar && uiEnv.VITE_API_BASE_URL.startsWith("/")) {
    uiEnv.AURA_API_PROXY_TARGET = env.AURA_API_PROXY_TARGET || `http://127.0.0.1:${selectedApiPort}`;
  }

  return [
    {
      id: "api",
      name: "API",
      port: selectedApiPort,
      controlPort,
      developerConsole: enableDeveloperToolbar,
      command: "dotnet",
      args: apiArgs,
      cwd: apiRoot,
      env: { ...apiEnv, ASPNETCORE_ENVIRONMENT: apiEnvironment },
      ...(apiPort !== undefined && apiPort !== apiConfiguration.apiPort
        ? { notice: `AURA_API_PORT is busy; using available API port ${apiPort}.` }
        : {}),
    },
    {
      id: "ui",
      name: "UI",
      port: uiPort,
      command: platform === "win32" ? "npm.cmd" : "npm",
      args: ["run", "dev", "--", "--host", "127.0.0.1", "--port", String(uiPort), "--strictPort"],
      cwd: uiRoot,
      env: uiEnv,
      notice: undefined,
    },
  ];
}

function canListen(port, host = "127.0.0.1") {
  return new Promise(resolveResult => {
    const server = net.createServer();
    server.once("error", () => resolveResult(false));
    server.once("listening", () => server.close(() => resolveResult(true)));
    server.listen(port, host);
  });
}

export async function findAvailablePort(startPort, { host = "127.0.0.1", attempts = 20 } = {}) {
  for (let offset = 0; offset < attempts; offset += 1) {
    const port = startPort + offset;
    if (port > 65535) break;
    if (await canListen(port, host)) return port;
  }
  throw new Error(`No available API port found between ${startPort} and ${startPort + attempts - 1}. Set AURA_API_PORT explicitly.`);
}

export async function createDevelopmentPlan({ root = repositoryRoot, platform = process.platform, env = process.env, defaultPort = 5082 } = {}) {
  const apiConfiguration = apiPortConfiguration(root, env, defaultPort);
  const requestedPort = apiConfiguration.apiPort;
  const selectedPort = await findAvailablePort(requestedPort);
  // OAuth callbacks use a registered port; silently moving the API splits one login across processes.
  if (selectedPort !== requestedPort) {
    const source = env.AURA_API_PORT ? `AURA_API_PORT ${requestedPort}` : apiConfiguration.configuredUiApiPort !== undefined ? `local VITE_API_BASE_URL port ${requestedPort}` : `default API port ${requestedPort}`;
    throw new Error(`${source} is already in use. Stop the process using port ${requestedPort} or choose another port by updating ${env.AURA_API_PORT ? "AURA_API_PORT" : "VITE_API_BASE_URL"}. The launcher will not stop unrelated listeners.`);
  }
  return createServicePlan({ root, platform, env, apiPort: selectedPort });
}

/**
 * Builds the shared console config for this run: `gemsforge.dev.json` with each service's command and
 * port taken from the Aura plan, so the console shows the ports actually used. Validated by the package.
 * @param {object} rawConfig Parsed `gemsforge.dev.json`.
 * @param {ReturnType<typeof createServicePlan>} plan
 * @param {number} controlPort
 */
export function createConsoleConfig(rawConfig, plan, controlPort) {
  const byId = new Map(plan.map(service => [service.id, service]));
  const services = rawConfig.services.map(service => {
    const planned = byId.get(service.id);
    if (!planned) throw new DevConfigError(`${CONFIG_FILE} service "${service.id}" has no Aura launcher entry.`);
    return { ...service, command: [planned.command, ...planned.args], port: planned.port };
  });
  return validateDevConfig({ ...rawConfig, controlPort, services });
}

/**
 * Wraps `spawn` so each child gets the environment from the Aura plan (secrets for the API only, never
 * for Vite), and only the UI child gets the companion's per-run GF_DEV_ values. The package alone would give every child
 * the launcher's whole environment.
 */
export function createPlanSpawn(plan, root, spawnProcess = spawn) {
  const byCwd = new Map(plan.map(service => [resolve(service.cwd), service]));
  return (program, args, options) => {
    const planned = byCwd.get(resolve(root, options.cwd));
    if (!planned) throw new Error(`No Aura launcher entry for ${options.cwd}.`);
    // Only Vite proxies the console, so only the UI child needs the per-run token.
    const companionEnv = planned.id === "ui"
      ? Object.fromEntries(Object.entries(options.env ?? {}).filter(([key]) => key.startsWith("GF_DEV_")))
      : {};
    return spawnProcess(program, args, { ...options, env: { ...planned.env, ...companionEnv } });
  };
}

/**
 * Runs Aura's services with the shared dev console companion. The companion listens on loopback only and
 * only when the plan enables the developer console (local, non-production API). A UI (page origin) exit
 * stops everything, because the console that could restart it lives on that page; an API exit leaves the
 * UI up so the console can restart the API.
 * @returns {Promise<number>} The launcher exit code.
 */
export async function runDevelopment({
  root = repositoryRoot,
  plan,
  rawConfig = JSON.parse(readFileSync(resolve(root, CONFIG_FILE), "utf8")),
  spawnProcess = spawn,
  signalSource = process,
  log = message => console.log(message),
  createServices = options => new ServiceManager(options),
  listen = (server, port) => new Promise((done, fail) => {
    server.once("error", error => fail(error.code === "EADDRINUSE"
      ? new DevConfigError(`Developer console port ${port} is in use. Set AURA_DEV_CONTROL_PORT to a free port.`)
      : error));
    server.listen(port, "127.0.0.1", done);
  }),
}) {
  const [apiService] = plan;
  const controlPort = apiService.controlPort;
  const config = createConsoleConfig(rawConfig, plan, controlPort);
  const consoleEnabled = apiService.developerConsole;
  const token = randomBytes(32).toString("hex");
  const width = Math.max(...config.services.map(service => service.label.length));
  const labels = new Map(config.services.map(service => [service.id, service.label]));
  let finish;
  const finished = new Promise(done => { finish = done; });
  let stopping = null;

  const services = createServices({
    services: config.services,
    root,
    env: consoleEnabled ? { GF_DEV_CONTROL_PORT: String(controlPort), GF_DEV_CONTROL_TOKEN: token, GF_DEV_PREFIX: config.routePrefix } : {},
    spawn: createPlanSpawn(plan, root, spawnProcess),
    onOutput: (id, line) => log(`[${labels.get(id).padEnd(width)}] ${line}`),
    onEvent: (id, event) => {
      log(`[DEV] ${labels.get(id)} ${event}`);
      if (id === "api" && event.startsWith("exited unexpectedly") && consoleEnabled) log("[DEV] Use the developer console to restart the API.");
      if (id === "ui" && (event.startsWith("exited unexpectedly") || event.startsWith("could not start"))) void stopAll(1);
      if (id === "api" && event.startsWith("could not start") && !consoleEnabled) void stopAll(1);
    },
  });
  let server = null;

  const onInterrupt = () => { log("Stopping API and UI..."); void stopAll(130); };
  const onTerminate = () => { log("Stopping API and UI..."); void stopAll(143); };
  function stopAll(code) {
    if (stopping) return stopping;
    signalSource.removeListener("SIGINT", onInterrupt);
    signalSource.removeListener("SIGTERM", onTerminate);
    stopping = (async () => {
      await services.stopAll();
      if (server?.listening) await new Promise(done => server.close(() => done()));
      finish(code);
    })();
    return stopping;
  }
  signalSource.on("SIGINT", onInterrupt);
  signalSource.on("SIGTERM", onTerminate);

  try {
    if (consoleEnabled) {
      const { clients, error: clientsError } = readLocalClients(root, config.testClients);
      const git = config.git ? new GitStatus({ root, config: config.git }) : null;
      server = createControlServer({ config, token, services, git, clients, clientsError });
      await listen(server, controlPort);
      log(`[DEV] Developer console companion on http://127.0.0.1:${controlPort} (loopback only)`);
      if (clientsError) log(`[DEV] ${clientsError}`);
    }
    await services.startAll();
  } catch (error) {
    log(`Could not start development services: ${error.message}`);
    void stopAll(1);
  }
  return finished;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  let exitCode;
  try {
    const plan = await createDevelopmentPlan();
    for (const service of plan) if (service.notice) console.log(`[${service.name}] ${service.notice}`);
    exitCode = await runDevelopment({ plan });
  } catch (error) {
    console.error(`[DEV] ${error.message}`);
    exitCode = 1;
  }
  process.exitCode = exitCode;
}
