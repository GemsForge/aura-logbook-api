#!/usr/bin/env node
/**
 * Checks that a self-contained .NET build bundles every released security fix (#598).
 *
 * The bundled runtime comes from the SDK that built it, so an old SDK ships an old runtime
 * even when the packages are current. The build's runtime is compared with the newest
 * security release in Microsoft's release metadata, so no version is kept here to go stale.
 *
 * Usage: node Scripts/check-dotnet-runtime.mjs <runtimeconfig.json> --env fit|prod
 * Production fails closed: an outdated runtime, or a check that cannot run, exits 1.
 * FIT prints the same message as a warning and exits 0.
 */
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const METADATA_ROOT = "https://builds.dotnet.microsoft.com/dotnet/release-metadata";

/** Orders two stable x.y.z versions; anything else is an error, so a preview never counts as current. */
export const compareVersions = (left, right) => {
  const parse = (version) => {
    const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(version ?? "");
    if (!match) throw new Error(`Unexpected .NET version "${version}".`);
    return match.slice(1).map(Number);
  };
  const [a, b] = [parse(left), parse(right)];
  return a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
};

/** Returns the oldest framework version bundled in a self-contained build's runtimeconfig. */
export const bundledRuntime = (config) => {
  const versions = (config?.runtimeOptions?.includedFrameworks ?? []).map((framework) => framework.version);
  if (!versions.length) throw new Error("The build does not list a bundled runtime; it must be self-contained.");
  return versions.sort(compareVersions)[0];
};

/** Returns the newest stable security release as { runtime, sdk }. Releases without security fixes are ignored. */
export const newestSecurityRelease = (metadata) => {
  const releases = (metadata?.releases ?? [])
    .filter((release) => release.security === true && /^\d+\.\d+\.\d+$/.test(release.runtime?.version ?? ""))
    .sort((a, b) => compareVersions(b.runtime.version, a.runtime.version));
  if (!releases.length) throw new Error("Microsoft's release metadata lists no security release.");
  return { runtime: releases[0].runtime.version, sdk: releases[0].sdk?.version };
};

/**
 * Compares a build with the published security releases.
 * @returns {Promise<{ ok: boolean, message: string }>} ok is false when the runtime is outdated or can't be checked.
 */
export const checkRuntime = async (configPath, { fetchImpl = fetch, timeoutMs = 20_000 } = {}) => {
  try {
    const bundled = bundledRuntime(JSON.parse(await readFile(configPath, "utf8")));
    const channel = bundled.split(".").slice(0, 2).join(".");
    const response = await fetchImpl(`${METADATA_ROOT}/${channel}/releases.json`, { signal: AbortSignal.timeout(timeoutMs) });
    if (!response.ok) throw new Error(`Microsoft's release metadata returned HTTP ${response.status}.`);
    const required = newestSecurityRelease(await response.json());
    if (compareVersions(bundled, required.runtime) >= 0) return { ok: true, message: `Bundled .NET runtime ${bundled} has the latest security fixes.` };
    return {
      ok: false,
      message: `This build bundles .NET runtime ${bundled}, but ${required.runtime} has security fixes. `
        + `Install .NET SDK ${required.sdk ?? `with runtime ${required.runtime}`} or later from https://dotnet.microsoft.com/download/dotnet/${channel}, then deploy again.`,
    };
  } catch (error) {
    return { ok: false, message: `Could not check the bundled .NET runtime: ${error.message}` };
  }
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [configPath, flag, environment, ...rest] = process.argv.slice(2);
  if (!configPath || flag !== "--env" || !["fit", "prod"].includes(environment) || rest.length) {
    console.error("Usage: node Scripts/check-dotnet-runtime.mjs <runtimeconfig.json> --env fit|prod");
    process.exit(2);
  }
  const result = await checkRuntime(configPath);
  if (result.ok) console.log(result.message);
  else if (environment === "fit") console.error(`Warning: ${result.message}`);
  else {
    console.error(`Refusing: ${result.message}`);
    process.exitCode = 1;
  }
}
