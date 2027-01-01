import assert from "node:assert/strict";
import { test } from "node:test";
import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { policy, validateSubject } from "./commit-policy.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

test("the project key form passes; another key, a bad key and an expired #issue fail", () => {
  assert.deepEqual(validateSubject("fix(ci): AURA-123 repair a check"), []);
  for (const reference of ["PORT-123", "ABCD-123", "aura-123", "AUR-123", "AURA-0", "AURA123"]) {
    assert.ok(validateSubject(`fix(ci): ${reference} repair a check`).length, reference);
  }
  assert.match(validateSubject("fix(ci): PORT-123 repair a check")[0], /key is AURA/);
  assert.deepEqual(validateSubject("fix(ci): #123 repair a check", policy, { date: "2026-12-31" }), []);
  assert.deepEqual(validateSubject("fix(ci): #123 repair a check", policy, { date: "2027-01-01" }),
    ["Use the project key: AURA-123, not #123."]);
});
test("types and descriptions are still checked", () => {
  for (const type of policy.types) assert.deepEqual(validateSubject(`${type}(ui): AURA-7 add a check`), []);
  assert.match(validateSubject("perf(ui): AURA-7 add a check").join(" "), /Unapproved type/);
  assert.match(validateSubject("fix(ui): AURA-7 Add a check").join(" "), /lowercase word/);
});

// The installed hook is a copy in .git/hooks, away from Scripts/ (#606).
test("the installed pre-push hook lets a keyed commit through and blocks an old one", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "aura-commit-policy-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const repo = join(dir, "repo"), remote = join(dir, "remote.git");
  const env = { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1" };
  const git = (...args) => execFileSync("git", args, { cwd: repo, env, encoding: "utf8", stdio: "pipe" });
  const push = () => spawnSync("git", ["push", "origin", "HEAD"], { cwd: repo, env, encoding: "utf8" });
  mkdirSync(repo);
  for (const path of ["Scripts", ".githooks"]) cpSync(join(root, path), join(repo, path), { recursive: true });
  git("init", "-b", "fix/AURA-7-example");
  git("config", "user.name", "Policy Test"); git("config", "user.email", "policy@example.invalid");
  git("init", "--bare", remote); git("remote", "add", "origin", remote);
  execFileSync(process.execPath, ["Scripts/install-git-hooks.mjs"], { cwd: repo, env, stdio: "pipe" });
  git("commit", "--allow-empty", "-m", "fix(ci): AURA-7 repair a check");
  const allowed = push();
  assert.equal(allowed.status, 0, allowed.stderr);
  git("commit", "--allow-empty", "-m", "fix(ci): #7 repair a check");
  const blocked = push();
  assert.notEqual(blocked.status, 0);
  assert.match(blocked.stderr, /Use the project key: AURA-7, not #7/);
});
