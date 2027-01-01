# Aura Logbook issue and pull request workflow

The working issue is the source of truth for scope, labels, milestone, assignee, and native issue relationships. The delivery path is issue branch → reviewed pull request → `staging` → release pull request → `master`.

## Story format

Use titles in this form:

`type(scope): AURA-<issue> short imperative description`

Approved types are `feat`, `fix`, `refactor`, `test`, `docs`, `chore`, and `ci`.

Use explicit GitHub labels for work type and area. Recommended area labels include `api`, `aura`, `ui`, `testing`, `security`, `docs`, and `ci`.

Stories should include a goal, scope, definition of done, and explicit relationships. Parent, blocked-by, and blocking relationships must be supplied intentionally; they are never inferred from prose.

## Branches and pull requests

Branches include the issue number, for example `refactor/AURA-168-ui-lint-type-safety`.

Pull requests from issue-numbered branches target `staging` and require review before merge. `staging` is the integration branch: UI checks, database validation, and deployment smoke script tests run on every push to it.

Changes reach `master` (production) only through a release story (GemsForge/platform `standards/git-and-release.md`). The shared branch policy accepts pull requests only from `<type>/AURA-<issue>-<short-description>` branches, so `staging` itself cannot be the head of a release pull request. To release:

1. Create a release story, for example `chore(infrastructure): AURA-<issue> release staging to master`, that lists the issues being released.
2. Cut `chore/AURA-<issue>-release-<date>` (the date as `YYYY-MM-DD`) from the current `staging` tip and open a pull request into `master` that references that story. The owner merges it.
3. After the release merges, confirm `staging` and `master` point at equivalent trees.

**No hotfixes straight into `master`** (owner decision, 12 Dec 2026, in the Professional Portfolio project chat: "no hot fixes, straight into master. That's not good practice."; recorded in #529 and GemsForge/platform `decisions/0005-no-hotfixes-into-master.md`). An urgent production fix is a `fix/AURA-<issue>-…` story: PR into `staging`, Reviewer verdict, Builder merge, then a release PR into `master` cut as soon as the fix lands. Nothing else merges into `master`.

PR bodies should include `Closes #issue`. GitHub applies closing keywords only when a pull request merges into the repository's **default branch**. While `staging` is the default branch, an issue closes when its pull request merges into `staging`, which means integrated, not yet in production; the release story tracks production release. If the default branch is changed back to `master`, issues instead stay open until the release merges. The Builder opens the PR and, once the Reviewer approves and CI is green, merges it into `staging`; release PRs into `master` need the owner.

## Commit policy

The local pre-push hook and GitHub Actions validation enforce the same commit format: `type(scope): AURA-<issue> description`, for example `fix(ui): AURA-168 repair the lint setup`. The older `#<issue>` form stopped passing on 2027-01-01. The installed hook is a copy: run `node Scripts/install-git-hooks.mjs` again in each clone after this policy changes. Merge commits created by GitHub are allowed. Descriptions must begin with a lowercase imperative word and contain no control characters or surrounding whitespace.

## Project synchronization

Aura Logbook uses its own GitHub Project. Project synchronization must use the shared `PROJECTS_TOKEN` Actions secret and Aura's own Project/status field identifiers. Do not copy GemLife project numbers or status IDs.

The repository token handles issue, pull request, branch, and contents operations. Project mutations require the separate Projects-authorized secret.

## Verification

## PO story metadata contract

Before creating a story, the PO must inspect Aura Logbook's current GitHub
milestones and configured Project. The selected milestone is repository-local
and must be passed explicitly to `Scripts/create-github-story.mjs` with
`--milestone NUMBER`; a milestone from another repository must never be used.
After creation, verify the issue's milestone, labels, assignees, relationships,
and Project membership. The Scrum Master may add story points, priority,
iteration, and status afterward.

The Reviewer (QA) verifies work and records the PR verdict, but never merges
or closes the working issue. The Builder merges a Reviewer-approved story PR
with green CI into `staging`, and its `Closes #<issue>` closes the story. Any
other issue closure, and every release, needs the owner.

Before opening a PR, run the repository's tests, build, lint, and the commit-policy checks. The issue remains the source of truth when automation and event arrival order disagree.
undefined
