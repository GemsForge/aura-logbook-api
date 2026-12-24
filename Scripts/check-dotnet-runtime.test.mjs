import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { checkRuntime, compareVersions, newestSecurityRelease } from "./check-dotnet-runtime.mjs";

const release = (version, security, sdk) => ({ security, runtime: { version }, sdk: { version: sdk } });
const metadata = { releases: [release("10.0.17", false, "10.0.406"), release("10.0.16", true, "10.0.405"), release("10.0.9", true, "10.0.309")] };
const respond = (body, status = 200) => async () => ({ ok: status === 200, status, json: async () => body });

/** Runs the check against a temporary runtimeconfig that bundles the given framework versions. */
const check = async (t, versions, fetchImpl = respond(metadata)) => {
  const folder = await mkdtemp(join(tmpdir(), "aura-runtime-"));
  t.after(() => rm(folder, { recursive: true }));
  const path = join(folder, "app.runtimeconfig.json");
  await writeFile(path, JSON.stringify({ runtimeOptions: { includedFrameworks: versions.map((version) => ({ name: "framework", version })) } }));
  return checkRuntime(path, { fetchImpl });
};

test("versions compare by number, not by text", () => {
  assert.ok(compareVersions("10.0.16", "10.0.9") > 0);
  assert.throws(() => compareVersions("10.0.16-rc.1", "10.0.9"), /Unexpected/);
});

test("the newest security release is chosen whatever the order, ignoring other releases", () => {
  assert.deepEqual(newestSecurityRelease({ releases: [...metadata.releases].reverse() }), { runtime: "10.0.16", sdk: "10.0.405" });
});

test("an outdated runtime fails and names the SDK to install", async (t) => {
  const result = await check(t, ["10.0.15", "10.0.15"]);
  assert.equal(result.ok, false);
  assert.match(result.message, /bundles \.NET runtime 10\.0\.15.*10\.0\.16.*SDK 10\.0\.405/);
});

test("one outdated framework is enough to fail", async (t) => {
  assert.equal((await check(t, ["10.0.16", "10.0.15"])).ok, false);
});

test("a current runtime passes, even when a newer release has no security fixes", async (t) => {
  assert.equal((await check(t, ["10.0.16"])).ok, true);
  assert.equal((await check(t, ["10.0.17"])).ok, true);
});

test("a check that cannot run never passes", async (t) => {
  assert.equal((await check(t, [])).ok, false);
  assert.equal((await check(t, ["10.0.16"], respond({}, 503))).ok, false);
  assert.equal((await check(t, ["10.0.16"], respond({}))).ok, false);
  assert.equal((await check(t, ["10.0.16"], async () => { throw new Error("offline"); })).ok, false);
  assert.equal((await checkRuntime("/nonexistent/app.runtimeconfig.json", { fetchImpl: respond(metadata) })).ok, false);
});
