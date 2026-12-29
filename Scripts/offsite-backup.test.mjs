/**
 * Tests deploy/oci-fit/offsite-backup.sh (#482) with the real curl against a local
 * stand-in for OCI Object Storage. A shim named `curl` rewrites the pinned Oracle
 * host to the local server and records its arguments, so the script itself needs
 * no test-only way around its URL check.
 */
import assert from "node:assert/strict";
import { execFile, execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";

const SCRIPT = resolve(import.meta.dirname, "../deploy/oci-fit/offsite-backup.sh");
const REAL_CURL = execFileSync("sh", ["-c", "command -v curl"], { encoding: "utf8" }).trim();
const ORACLE = "https://objectstorage.us-ashburn-1.oraclecloud.com";
const TOKEN = "fake-par-token";
const parUrl = (bucket = "aura-fit-backups") => `${ORACLE}/p/${TOKEN}/n/fakenamespace/b/${bucket}/o/`;
const ARCHIVES = ["aura-fit-20260101T000000Z.tar.gz", "aura-fit-20260102T000000Z.tar.gz"];

/** Builds an isolated host layout plus a server whose `respond(name, body)` picks each reply. */
async function fixture(t, { respond, url = parUrl(), hostEnv = "fit" } = {}) {
  const root = mkdtempSync(join(tmpdir(), "aura-offsite-"));
  const backups = join(root, "backups");
  const bin = join(root, "bin");
  mkdirSync(backups);
  mkdirSync(bin);
  for (const name of ARCHIVES) writeFileSync(join(backups, name), `synthetic ${name}`);
  writeFileSync(join(root, "host-env"), `${hostEnv}\n`);
  if (url !== null) writeFileSync(join(root, "par.url"), `${url}\n`, { mode: 0o600 });

  const requests = [];
  const server = createServer((req, res) => {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => {
      const body = Buffer.concat(chunks);
      const name = req.url.split("/").pop();
      requests.push({ name, method: req.method, url: req.url, headers: req.headers, body });
      const md5 = createHash("md5").update(body).digest("base64");
      const { status = 200, headers = { "opc-content-md5": md5 } } = respond?.(name, body) ?? {};
      res.writeHead(status, headers).end();
    });
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  t.after(() => {
    server.close();
    rmSync(root, { recursive: true, force: true });
  });

  const shim = join(bin, "curl");
  writeFileSync(shim, `#!/bin/sh\nprintf '%s\\n' "$@" >> "${root}/argv"\nsed 's#${ORACLE}#http://127.0.0.1:${server.address().port}#' | "${REAL_CURL}" --retry-delay 1 "$@"\n`);
  chmodSync(shim, 0o755);

  const run = () => new Promise((done) => {
    execFile("bash", [SCRIPT], {
      env: {
        ...process.env,
        PATH: `${bin}:${process.env.PATH}`,
        AURA_HOST_ENV_FILE: join(root, "host-env"),
        AURA_OFFSITE_URL_FILE: join(root, "par.url"),
        AURA_OFFSITE_BACKUP_DIR: backups,
      },
    }, (error, stdout, stderr) => done({ code: error ? error.code : 0, output: stdout + stderr }));
  });
  const record = () => readFileSync(join(backups, ".offsite-uploaded"), "utf8").split("\n").filter(Boolean);
  return { root, backups, requests, run, record };
}

test("uploads each archive once, oldest first, without exposing the PAR", async (t) => {
  const host = await fixture(t);
  const first = await host.run();
  assert.equal(first.code, 0, first.output);
  assert.deepEqual(host.requests.map((r) => r.name), ARCHIVES);
  for (const request of host.requests) {
    assert.equal(request.method, "PUT");
    assert.equal(request.url, `/p/${TOKEN}/n/fakenamespace/b/aura-fit-backups/o/${request.name}`);
    assert.equal(request.headers["if-none-match"], "*");
    assert.equal(request.headers["content-md5"], createHash("md5").update(request.body).digest("base64"));
    assert.equal(request.body.toString(), `synthetic ${request.name}`);
  }
  assert.ok(!first.output.includes(TOKEN));
  assert.ok(!readFileSync(join(host.root, "argv"), "utf8").includes(TOKEN));

  const second = await host.run();
  assert.equal(second.code, 0, second.output);
  assert.equal(host.requests.length, 2);
});

test("a failed upload exits 1, keeps going, and is retried on the next run", async (t) => {
  let broken = true;
  const host = await fixture(t, { respond: (name) => (broken && name === ARCHIVES[0] ? { status: 404, headers: {} } : undefined) });
  const first = await host.run();
  assert.equal(first.code, 1);
  assert.match(first.output, /20260101T000000Z\.tar\.gz failed \(HTTP 404\)/);
  assert.ok(!first.output.includes(TOKEN));
  assert.deepEqual(host.record(), [ARCHIVES[1]]);

  broken = false;
  const second = await host.run();
  assert.equal(second.code, 0, second.output);
  assert.equal(host.requests.at(-1).name, ARCHIVES[0]);
  assert.deepEqual(host.record().sort(), ARCHIVES);
});

test("a stored checksum that differs counts as a failure", async (t) => {
  const host = await fixture(t, { respond: () => ({ headers: { "opc-content-md5": "AAAA" } }) });
  assert.equal((await host.run()).code, 1);
  assert.deepEqual(host.record(), []);
});

test("an incomplete HTTP 200 response is not recorded as copied", async (t) => {
  const host = await fixture(t, {
    respond: () => ({ headers: { "content-length": "10", connection: "close" } }),
  });
  const result = await host.run();
  assert.equal(result.code, 1, result.output);
  assert.deepEqual(host.record(), []);
});

test("an existing object is not marked copied without verifying its contents", async (t) => {
  const host = await fixture(t, { respond: () => ({ status: 412, headers: {} }) });
  const result = await host.run();
  assert.equal(result.code, 1, result.output);
  assert.match(result.output, /unverified object already exists/);
  assert.deepEqual(host.record(), []);
  assert.equal((await host.run()).code, 1);
  assert.equal(host.requests.length, 4);
});

test("the record forgets archives that local retention removed", async (t) => {
  const host = await fixture(t);
  await host.run();
  rmSync(join(host.backups, ARCHIVES[0]));
  assert.equal((await host.run()).code, 0);
  assert.deepEqual(host.record(), [ARCHIVES[1]]);
});

for (const [label, options] of Object.entries({
  "another environment's bucket": { url: parUrl("aura-prod-backups") },
  "a host that is not Object Storage": { url: parUrl().replace(ORACLE, "https://example.test") },
  "an object-level PAR": { url: `${parUrl()}one-object` },
  "a missing URL file": { url: null },
  "an unknown host environment": { hostEnv: "staging" },
  "a Production host": { hostEnv: "prod", url: parUrl("aura-prod-backups") },
})) {
  test(`refuses ${label} before sending anything`, async (t) => {
    const host = await fixture(t, options);
    const result = await host.run();
    assert.equal(result.code, 1);
    assert.ok(!result.output.includes(TOKEN));
    assert.equal(host.requests.length, 0);
  });
}

test("refuses a URL file other users can read", async (t) => {
  const host = await fixture(t);
  chmodSync(join(host.root, "par.url"), 0o644);
  const result = await host.run();
  assert.equal(result.code, 1);
  assert.match(result.output, /mode 0600 or 0400/);
  assert.ok(!existsSync(join(host.backups, ".offsite-uploaded")));
});

test("refuses a URL file writable by other users", async (t) => {
  const host = await fixture(t);
  chmodSync(join(host.root, "par.url"), 0o602);
  const result = await host.run();
  assert.equal(result.code, 1);
  assert.equal(host.requests.length, 0);
});

test("refuses a symbolic link in place of the URL file", async (t) => {
  const host = await fixture(t);
  const urlFile = join(host.root, "par.url");
  rmSync(urlFile);
  symlinkSync(join(host.root, "host-env"), urlFile);
  const result = await host.run();
  assert.equal(result.code, 1);
  assert.equal(host.requests.length, 0);
});
