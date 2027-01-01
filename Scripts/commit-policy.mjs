import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
export const policy = JSON.parse(readFileSync(join(here, "commit-policy.json"), "utf8"));
const oid = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/;
const zero = value => /^0+$/.test(value);
const git = args => execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();

const today = () => new Date().toISOString().slice(0, 10);

/**
 * Validates only the first line; optional body text is not executable input.
 * The issue reference is this repository's project key and number (AURA-399),
 * as in GemsForge/.github's shared validator that CI runs. The older "#399"
 * form passes only before rules.hashFormUntil (#606).
 * @param {string} subject - Commit subject, PR title or story title.
 * @param {object} [rules] - Policy rules; defaults to `commit-policy.json`.
 * @param {{ date?: string }} [options] - `date` (YYYY-MM-DD) replaces today, for tests.
 * @returns {string[]} Problems found; empty when the subject is valid.
 */
export function validateSubject(subject, rules = policy, { date = today() } = {}) {
  const match = /^([a-z]+)\(([a-z][a-z0-9-]*)\): (?:([A-Z]{4,5})-|#)([1-9]\d*) (.+)$/.exec(subject);
  if (!match) return [`Expected ${rules.format}; use lowercase type/scope, the project key in capitals and a positive issue number.`];
  const errors = [];
  if (!rules.types.includes(match[1])) errors.push(`Unapproved type '${match[1]}'. Allowed: ${rules.types.join(", ")}.`);
  if (match[3]) {
    if (match[3] !== rules.key) errors.push(`Wrong project key '${match[3]}'. This repository's key is ${rules.key}.`);
  } else if (date >= rules.hashFormUntil) {
    errors.push(`Use the project key: ${rules.key}-${match[4]}, not #${match[4]}.`);
  }
  const description = match[5];
  if (description.trim() !== description || !/^[a-z][a-z0-9-]*(?:\s+\S.*)?$/.test(description) || /[\x00-\x1f\x7f]/.test(description)) {
    errors.push("Description must start with a lowercase word and contain no surrounding whitespace/control characters.");
  }
  return errors;
}

function commitsBetween(head, base) {
  const range = base && !zero(base) ? [head, `^${base}`] : [head];
  const output = git(["rev-list", ...range]);
  return output ? output.split("\n") : [];
}

export function prePush(input) {
  const commits = [];
  for (const line of input.split(/\r?\n/).filter(Boolean)) {
    const fields = line.trim().split(/\s+/);
    if (fields.length !== 4) throw new Error("Invalid pre-push ref input.");
    const [, local, remoteRef, remote] = fields;
    if (remoteRef === "refs/heads/master") throw new Error("Direct pushes to master are blocked. Push to dev or an issue branch and open a pull request.");
    if (!oid.test(local) || !oid.test(remote)) throw new Error("Invalid pre-push SHA.");
    if (zero(local)) continue;
    const head = git(["rev-parse", "--verify", `${local}^{commit}`]);
    const base = zero(remote) ? "" : git(["rev-parse", "--verify", `${remote}^{commit}`]);
    commits.push(...commitsBetween(head, base));
  }
  return validateCommits(commits);
}

export function validateCommits(commits) {
  let failures = 0;
  for (const commit of [...new Set(commits)]) {
    const subject = git(["show", "-s", "--format=%s", commit]);
    if (/^Merge (?:branch|pull request)/.test(subject)) continue;
    const errors = validateSubject(subject);
    if (errors.length) {
      failures += 1;
      console.error(`Commit ${commit.slice(0, 12)}: ${subject}`);
      errors.forEach(error => console.error(`  - ${error}`));
    }
  }
  if (failures) {
    console.error(`Commit policy failed for ${failures} commit(s). Example: ${policy.example}`);
    return false;
  }
  return true;
}

if (process.argv[1]?.endsWith("commit-policy.mjs")) {
  const [mode] = process.argv.slice(2);
  if (mode === "pre-push") process.exitCode = prePush(readFileSync(0, "utf8")) ? 0 : 1;
}
