import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import { createConsoleConfig, createDevelopmentPlan, createPlanSpawn, createServicePlan, findAvailablePort, resolveApiEnvironment, resolveControlPort, runDevelopment } from "./dev.mjs";

test("root npm dev alias runs the combined development launcher", () => {
  const packageJson = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));

  assert.equal(packageJson.scripts.dev, "node Scripts/dev.mjs");
});

class FakeChild extends EventEmitter {
  constructor(pid) {
    super();
    this.pid = pid;
    this.exitCode = null;
    this.signalCode = null;
    this.stdout = new EventEmitter();
    this.stderr = new EventEmitter();
    this.kill = () => {};
  }
}

test("service plan uses the HTTP launch profile and the configured development ports", () => {
  const plan = createServicePlan({ root: "/repo", platform: "linux", env: {} });

  assert.equal(plan[0].command, "dotnet");
  assert.deepEqual(plan[0].args, ["run", "--project", "AuraLogbook.Api.csproj", "--no-launch-profile", "--", "--urls", "http://localhost:5082"]);
  assert.equal(plan[0].cwd, "/repo/AuraLogbook.Api");
  assert.equal(plan[1].command, "npm");
  assert.deepEqual(plan[1].args, ["run", "dev", "--", "--host", "127.0.0.1", "--port", "58407", "--strictPort"]);
  assert.equal(plan[1].cwd, "/repo/aura-ui");
  assert.equal(plan[1].env.VITE_API_BASE_URL, "http://localhost:5082/api");
});

test("environment aliases resolve to the API configuration names", () => {
  assert.equal(resolveApiEnvironment("DEV"), "Development");
  assert.equal(resolveApiEnvironment("fit"), "Staging");
  assert.equal(resolveApiEnvironment("PRO"), "Production");
  assert.equal(resolveApiEnvironment("Custom"), "Custom");
});

test("service plan passes the resolved environment to the API", () => {
  const plan = createServicePlan({ root: "/repo", platform: "linux", env: { AURA_ENV: "FIT" } });

  assert.equal(plan[0].env.ASPNETCORE_ENVIRONMENT, "Staging");
});

test("local FreeAstroAPI key reaches only the backend child", () => {
  const root = mkdtempSync(join(tmpdir(), "aura-backend-env-"));
  mkdirSync(join(root, "AuraLogbook.Api"));
  writeFileSync(join(root, "AuraLogbook.Api", ".env.local"), 'FREE_ASTRO_API_KEY="fake-local-key"\nVITE_UNRELATED=ignored\n');
  try {
    const [api, ui] = createServicePlan({ root, env: {} });
    assert.equal(api.env.FREE_ASTRO_API_KEY, "fake-local-key");
    assert.equal(ui.env.FREE_ASTRO_API_KEY, undefined);
    assert.equal(ui.env.VITE_UNRELATED, undefined);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("exported backend key overrides the local file and is excluded from Vite", () => {
  const root = mkdtempSync(join(tmpdir(), "aura-backend-env-"));
  mkdirSync(join(root, "AuraLogbook.Api"));
  writeFileSync(join(root, "AuraLogbook.Api", ".env.local"), "FREE_ASTRO_API_KEY=fake-local-key\n");
  try {
    const [api, ui] = createServicePlan({ root, env: { FREE_ASTRO_API_KEY: "fake-exported-key", FreeAstroApi__ApiKey: "fake-alias" } });
    assert.equal(api.env.FREE_ASTRO_API_KEY, "fake-exported-key");
    assert.equal(ui.env.FREE_ASTRO_API_KEY, undefined);
    assert.equal(ui.env.FreeAstroApi__ApiKey, undefined);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("backend credentials and connection strings stay out of the Vite environment", () => {
  const secrets = {
    Database__ConnectionString: "Data Source=private.db",
    Jwt__Key: "fake-jwt-signing-key",
    ACCESS_SERVICE_TOKEN_CLIENT_SECRET: "fake-access-secret",
    AURA_DEV_TEST_CLIENTS_JSON: "fake-client-config",
    VITE_ACCESS_TOKEN: "fake-browser-token",
  };
  const [api, ui] = createServicePlan({ root: "/repo", platform: "linux", env: secrets });

  assert.equal(api.env.Database__ConnectionString, secrets.Database__ConnectionString);
  assert.equal(api.env.Jwt__Key, secrets.Jwt__Key);
  assert.equal(api.env.ACCESS_SERVICE_TOKEN_CLIENT_SECRET, secrets.ACCESS_SERVICE_TOKEN_CLIENT_SECRET);
  assert.equal(api.env.AURA_DEV_TEST_CLIENTS_JSON, undefined);
  for (const key of Object.keys(secrets)) assert.equal(ui.env[key], undefined, `${key} must not reach Vite`);
});

test("service plan supports alternate ports for parallel local instances", () => {
  const plan = createServicePlan({ root: "/repo", platform: "linux", env: { AURA_API_PORT: "5082", AURA_UI_PORT: "58408" } });

  assert.deepEqual(plan[0].args, ["run", "--project", "AuraLogbook.Api.csproj", "--no-launch-profile", "--", "--urls", "http://localhost:5082"]);
  assert.equal(plan[1].args.at(-2), "58408");
  assert.equal(plan[1].env.VITE_API_BASE_URL, "http://localhost:5082/api");
});

test("local UI API URL configures the API listener and UI target together", () => {
  const root = mkdtempSync(join(tmpdir(), "aura-dev-plan-"));
  mkdirSync(join(root, "aura-ui"), { recursive: true });
  writeFileSync(join(root, "aura-ui", ".env.local"), "VITE_API_BASE_URL=http://127.0.0.1:5124/api\n");

  try {
    const plan = createServicePlan({ root, platform: "linux", env: {} });
    assert.equal(plan[0].args.at(-1), "http://localhost:5124");
    assert.equal(plan[1].env.VITE_API_BASE_URL, "http://127.0.0.1:5124/api");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("AURA_API_PORT rejects a conflicting local UI API URL", () => {
  assert.throws(
    () => createServicePlan({ root: "/repo", platform: "linux", env: { AURA_API_PORT: "5124", VITE_API_BASE_URL: "http://localhost:5082/api" } }),
    /AURA_API_PORT 5124 conflicts with local VITE_API_BASE_URL port 5082/,
  );
});

test("service plan rejects invalid port configuration", () => {
  assert.throws(
    () => createServicePlan({ root: "/repo", platform: "linux", env: { AURA_API_PORT: "70000" } }),
    /AURA_API_PORT must be a port number/,
  );
});

test("development plan rejects an occupied default port so OAuth callbacks stay on the same API", async () => {
  const occupiedPort = await findAvailablePort(5200);
  const blocker = await import("node:net").then(({ default: net }) => new Promise(resolve => {
    const server = net.createServer().listen(occupiedPort, "127.0.0.1", () => resolve(server));
  }));
  try {
    await assert.rejects(
      createDevelopmentPlan({ root: "/repo", platform: "linux", env: {}, defaultPort: occupiedPort }),
      new RegExp(`default API port ${occupiedPort} is already in use`),
    );
  } finally {
    await new Promise(resolve => blocker.close(resolve));
  }
});

test("explicitly configured occupied API ports fail with recovery guidance", async () => {
  const occupiedPort = await findAvailablePort(5220);
  const blocker = await import("node:net").then(({ default: net }) => new Promise(resolve => {
    const server = net.createServer().listen(occupiedPort, "127.0.0.1", () => resolve(server));
  }));
  try {
    await assert.rejects(
      () => createDevelopmentPlan({ root: "/repo", platform: "linux", env: { AURA_API_PORT: String(occupiedPort) } }),
      new RegExp(`AURA_API_PORT ${occupiedPort} is already in use.*Stop the process using port ${occupiedPort} or choose another port`),
    );
  } finally {
    await new Promise(resolve => blocker.close(resolve));
  }
});

test("occupied local .env.local API ports fail with recovery guidance", async () => {
  const occupiedPort = await findAvailablePort(5260);
  const blocker = await import("node:net").then(({ default: net }) => new Promise(resolve => {
    const server = net.createServer().listen(occupiedPort, "127.0.0.1", () => resolve(server));
  }));
  const root = mkdtempSync(join(tmpdir(), "aura-dev-plan-"));
  mkdirSync(join(root, "aura-ui"), { recursive: true });
  writeFileSync(join(root, "aura-ui", ".env.local"), `VITE_API_BASE_URL=http://127.0.0.1:${occupiedPort}/api\n`);

  try {
    await assert.rejects(
      () => createDevelopmentPlan({ root, platform: "linux", env: {} }),
      new RegExp(`local VITE_API_BASE_URL port ${occupiedPort} is already in use.*choose another port by updating VITE_API_BASE_URL`),
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
    await new Promise(resolve => blocker.close(resolve));
  }
});

test("service plan aligns an explicitly configured local API URL with the API listener", () => {
  const plan = createServicePlan({ root: "/repo", platform: "win32", env: { VITE_API_BASE_URL: "http://localhost:6000/api" } });

  assert.equal(plan[1].command, "npm.cmd");
  assert.equal(plan[1].env.VITE_API_BASE_URL, "http://localhost:6000/api");
  assert.equal(plan[0].args.at(-1), "http://localhost:6000");
});

test("combined launcher uses a local .env.local API port for both services", () => {
  const root = mkdtempSync(join(tmpdir(), "aura-dev-plan-"));
  mkdirSync(join(root, "aura-ui"), { recursive: true });
  writeFileSync(join(root, "aura-ui", ".env.local"), "VITE_API_BASE_URL=http://localhost:6000/api\n");

  try {
    const plan = createServicePlan({ root, platform: "linux", env: {} });
    assert.equal(plan[1].env.VITE_API_BASE_URL, "http://localhost:6000/api");
    assert.equal(plan[0].args.at(-1), "http://localhost:6000");
    assert.equal(plan[1].notice, undefined);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("exported API URL explicitly overrides the combined launch default and local file", () => {
  const root = mkdtempSync(join(tmpdir(), "aura-dev-plan-"));
  mkdirSync(join(root, "aura-ui"), { recursive: true });
  writeFileSync(join(root, "aura-ui", ".env.local"), "VITE_API_BASE_URL=http://localhost:6000/api\n");

  try {
    const plan = createServicePlan({ root, platform: "linux", env: { VITE_API_BASE_URL: "http://localhost:6001/api" } });
    assert.equal(plan[1].env.VITE_API_BASE_URL, "http://localhost:6001/api");
    assert.equal(plan[0].args.at(-1), "http://localhost:6001");
    assert.equal(plan[1].notice, undefined);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

const committedConfig = JSON.parse(readFileSync(new URL("../gemsforge.dev.json", import.meta.url), "utf8"));

test("the developer console is enabled only for an explicitly local non-production launcher", () => {
  const dev = createServicePlan({ root: "/repo", env: {} });
  const fit = createServicePlan({ root: "/repo", env: { AURA_ENV: "FIT" } });
  const production = createServicePlan({ root: "/repo", env: { AURA_ENV: "PRO" } });
  const remote = createServicePlan({ root: "/repo", env: { VITE_API_BASE_URL: "https://fit.example.test/api" } });
  assert.equal(dev[1].env.VITE_AURA_DEV_TOOLBAR, "true");
  assert.equal(dev[0].developerConsole, true);
  assert.equal(fit[1].env.VITE_AURA_DEV_TOOLBAR, "true");
  assert.equal(production[1].env.VITE_AURA_DEV_TOOLBAR, "false");
  assert.equal(production[0].developerConsole, false);
  assert.equal(remote[1].env.VITE_AURA_DEV_TOOLBAR, "false");
  assert.equal(remote[0].developerConsole, false);
});

test("companion port follows AURA_DEV_CONTROL_PORT, then GF_DEV_CONTROL_PORT, then the port after the UI", () => {
  assert.equal(resolveControlPort({}, 58407), 58408);
  assert.equal(resolveControlPort({ GF_DEV_CONTROL_PORT: "58500" }, 58407), 58500);
  assert.equal(resolveControlPort({ AURA_DEV_CONTROL_PORT: "58600", GF_DEV_CONTROL_PORT: "58500" }, 58407), 58600);
  assert.throws(() => resolveControlPort({ AURA_DEV_CONTROL_PORT: "0" }, 58407), /AURA_DEV_CONTROL_PORT must be a port number/);
});

test("a caller's GF_DEV_ values never reach either child from the plan", () => {
  const [api, ui] = createServicePlan({ root: "/repo", platform: "linux", env: { GF_DEV_CONTROL_TOKEN: "fake-stale-token", GF_DEV_PREFIX: "/__other" } });
  for (const env of [api.env, ui.env]) {
    assert.equal(env.GF_DEV_CONTROL_TOKEN, undefined);
    assert.equal(env.GF_DEV_PREFIX, undefined);
  }
});

test("the committed console config keeps Aura's route, port and FIT secret names", () => {
  const plan = createServicePlan({ root: "/repo", platform: "linux", env: {} });
  const config = createConsoleConfig(committedConfig, plan, 58408);
  assert.equal(config.routePrefix, "/__aura_dev");
  assert.equal(config.controlPort, 58408);
  assert.equal(config.testClients.localFile, "Scripts/dev-test-clients.local.json");
  assert.equal(config.testClients.hostedSecret, "AURA_DEV_TEST_CLIENTS_JSON");
  assert.equal(config.testClients.loginPath, "/api/Auth/login");
  assert.equal(config.testClients.count, 2);
  assert.deepEqual(config.hosted, { envVar: "AURA_ENV", allow: ["FIT"], flagVar: "AURA_DEV_TOOLBAR_ENABLED", healthPath: "/health/database" });
  assert.deepEqual(config.services.map(service => [service.id, service.port, service.origin]), [["api", 5082, false], ["ui", 58407, true]]);
});

test("console services use the ports and commands the Aura plan chose", () => {
  const plan = createServicePlan({ root: "/repo", platform: "linux", env: { AURA_API_PORT: "5124", AURA_UI_PORT: "58500" } });
  const config = createConsoleConfig(committedConfig, plan, 58501);
  assert.deepEqual(config.services[0].command, ["dotnet", ...plan[0].args]);
  assert.equal(config.services[0].port, 5124);
  assert.deepEqual(config.services[1].command, ["npm", ...plan[1].args]);
  assert.equal(config.services[1].port, 58500);
});

test("each child gets its own plan environment, and only the UI gets the companion's GF_DEV_ values", () => {
  const plan = createServicePlan({ root: "/repo", platform: "linux", env: { Jwt__Key: "fake-jwt-signing-key", PATH: "/usr/bin" } });
  const calls = [];
  const spawnWithPlan = createPlanSpawn(plan, "/repo", (program, args, options) => { calls.push(options.env); return new FakeChild(1); });
  const launcherEnv = { Jwt__Key: "fake-jwt-signing-key", OTHER_SECRET: "fake-other", GF_DEV_CONTROL_TOKEN: "fake-run-token", GF_DEV_PREFIX: "/__aura_dev" };
  spawnWithPlan("dotnet", [], { cwd: "/repo/AuraLogbook.Api", env: launcherEnv });
  spawnWithPlan("npm", [], { cwd: "/repo/aura-ui", env: launcherEnv });
  const [apiEnv, uiEnv] = calls;
  assert.equal(apiEnv.Jwt__Key, "fake-jwt-signing-key");
  assert.equal(apiEnv.ASPNETCORE_ENVIRONMENT, "Development");
  assert.equal(apiEnv.GF_DEV_CONTROL_TOKEN, undefined, "the API never needs the console token");
  assert.equal(uiEnv.Jwt__Key, undefined, "API secrets must not reach Vite");
  assert.equal(uiEnv.OTHER_SECRET, undefined, "only the plan decides what a child sees");
  assert.equal(uiEnv.GF_DEV_CONTROL_TOKEN, "fake-run-token");
  assert.equal(uiEnv.VITE_AURA_DEV_TOOLBAR, "true");
  assert.throws(() => spawnWithPlan("sh", [], { cwd: "/repo/elsewhere", env: {} }), /No Aura launcher entry/);
});

/** A ServiceManager stand-in that records calls and lets a test emit lifecycle events. */
function fakeServices() {
  const calls = [];
  let options;
  return {
    calls,
    emit: (id, event) => options.onEvent(id, event),
    create(received) {
      options = received;
      return {
        startAll: async () => { calls.push("startAll"); },
        stopAll: async () => { calls.push("stopAll"); },
      };
    },
    get options() { return options; },
  };
}

test("a UI exit stops every service and returns failure", async () => {
  const services = fakeServices();
  const plan = createServicePlan({ root: "/repo", platform: "linux", env: { AURA_ENV: "PRO" } });
  const run = runDevelopment({ root: "/repo", plan, rawConfig: committedConfig, signalSource: new EventEmitter(), log: () => {}, createServices: services.create });
  await new Promise(resolve => setImmediate(resolve));
  services.emit("ui", "exited unexpectedly (code 1)");
  assert.equal(await run, 1);
  assert.deepEqual(services.calls, ["startAll", "stopAll"]);
});

test("an API exit leaves the UI running so the console can restart it", async () => {
  const services = fakeServices();
  const signalSource = new EventEmitter();
  const logs = [];
  const plan = createServicePlan({ root: "/repo", platform: "linux", env: {} });
  const run = runDevelopment({
    root: "/repo", plan, rawConfig: committedConfig, signalSource, log: line => logs.push(line), createServices: services.create,
    listen: async () => {},
  });
  await new Promise(resolve => setImmediate(resolve));
  services.emit("api", "exited unexpectedly (code 3)");
  assert.deepEqual(services.calls, ["startAll"]);
  assert.ok(logs.some(line => line.includes("restart the API")));
  assert.equal(services.options.env.GF_DEV_PREFIX, "/__aura_dev");
  assert.equal(services.options.env.GF_DEV_CONTROL_TOKEN.length, 64);
  signalSource.emit("SIGINT");
  assert.equal(await run, 130);
  assert.equal(signalSource.listenerCount("SIGTERM"), 0);
});

test("without a local console the companion gets no GF_DEV_ values and never listens", async () => {
  const services = fakeServices();
  const signalSource = new EventEmitter();
  const plan = createServicePlan({ root: "/repo", platform: "linux", env: { AURA_ENV: "PRO" } });
  const run = runDevelopment({
    root: "/repo", plan, rawConfig: committedConfig, signalSource, log: () => {}, createServices: services.create,
    listen: async () => assert.fail("the companion must not listen when the console is off"),
  });
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(services.options.env, {});
  signalSource.emit("SIGTERM");
  assert.equal(await run, 143);
});
