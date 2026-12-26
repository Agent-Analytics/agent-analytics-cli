---
name: aa-bug-fix
description: Fix a confirmed bug in Agent-Analytics/agent-analytics-cli (@agent-analytics/cli) from an AA Support Desk [AA Bug Ticket]. Parse the ticket, inspect live CLI code and behavior, add a failing node:test regression, apply the smallest compatible fix, run npm test, and open a PR. Use when a ticket targets this CLI repo.
custom_mode: "aa-bug-fix"
---

# AA bug fix for agent-analytics-cli

Use this skill only for `Agent-Analytics/agent-analytics-cli`, the npm package `@agent-analytics/cli`. Follow the six steps in order. Do not skip inspection or the failing test.

Re-read `package.json`, `.github/workflows/ci.yml`, and the current tree before you run any command. Use only scripts and paths that exist at that moment. Do not invent `lint`, `typecheck`, or `build` scripts.

## Repo facts (verify again before you run)

Confirm these from the checkout. If a later commit changed them, follow the current files.

- Package name: `@agent-analytics/cli` (`package.json` `name`)
- Repository URL: `git+https://github.com/Agent-Analytics/agent-analytics-cli.git`
- Binary: `agent-analytics` -> `bin/cli.mjs`
- Module type: ESM (`"type": "module"`)
- Node engines: `>=18` (`package.json` `engines.node`)
- CI: `.github/workflows/ci.yml` runs `npm test` on Node `20` and `22` for pull requests targeting `main`
- Test script: `npm test` runs `node --test test/*.test.mjs`
- Single file: `node --test test/<name>.test.mjs`
- Lockfile: `package-lock.json`. Install with `npm ci` when `node_modules` is missing
- Runtime dependency: `@zowe/secrets-for-zowe-sdk` (used by `lib/credential-store.mjs`)
- This repo has no `lint`, `typecheck`, or `build` script in `package.json`
- `.github/workflows/npm-publish.yml` is disabled. Releases are documented in `docs/RELEASE_SETUP.md`. Do not publish

Layout:

- `bin/cli.mjs`: CLI entry and command dispatch
- `lib/api.mjs`, `lib/auth-flow.mjs`, `lib/config.mjs`, `lib/credential-store.mjs`, `lib/platforms.mjs`, `lib/scopes.mjs`
- `test/*.test.mjs`: Node.js built-in test runner (`node:test`, `node:assert/strict`)
- `test/auth-test-helpers.mjs`: shared test helper. It is not matched by `test/*.test.mjs`
- `assets/logo.png`
- `README.md`, `CHANGELOG.md`, `docs/RELEASE_SETUP.md`

CLI tests spawn `node` with `bin/cli.mjs`. They isolate config with `AGENT_ANALYTICS_CONFIG_DIR` (see `test/auth-test-helpers.mjs`) and often set `AGENT_ANALYTICS_CREDENTIAL_PLATFORM=linux`. API tests point `AGENT_ANALYTICS_URL` at a local `http.createServer`.

## Standing rules

Apply these on every bug-fix run:

- UTC timestamps only. Use ISO-8601 with a `Z` suffix, for example `2026-04-25T13:00:00.000Z`.
- Use 0 em dashes (U+2014) and 0 en dashes (U+2013) in copy, CLI help text, commits, and PR text. Use a comma, period, colon, or ASCII hyphen instead.
- Never publish to npm yourself. Never run `npm publish`.
- Never use `--admin` on git, GitHub, or npm commands.
- Never force-push.
- Never merge or close the PR.
- Do not weaken auth, scopes, credential storage, demo read-only guards, erase confirmations, or other security checks.
- Do not break CLI flag or output backwards compatibility.
- Explicit escalation: for `P0-security`, billing, or destructive changes, flag prominently in the PR body that merge is held for Danny's explicit yes via Chief of Staff.

## Step 1: Parse the AA Support Desk ticket

Read the standardized ticket. Required header and fields:

```
[AA Bug Ticket]
Severity: <value>
Surface: <value>
Summary: <value>
Evidence: <value>
```

Stop immediately, with no code changes, if any of these is true:

- The `[AA Bug Ticket]` header is missing
- `Severity`, `Surface`, `Summary`, or `Evidence` is missing or empty
- `Surface` targets a different repo or product. Examples that are out of scope: dashboard, MCP server, hosted API, docs site, `Agent-Analytics/skills`, self-hosted core (`Agent-Analytics/agent-analytics`)

Continue only when `Surface` names this CLI. Accepted Surface values include `Agent-Analytics/agent-analytics-cli`, `agent-analytics-cli`, `@agent-analytics/cli`, and CLI wording that clearly means this package.

Also confirm the checkout is this repo: `package.json` `name` is `@agent-analytics/cli` and `repository.url` is `git+https://github.com/Agent-Analytics/agent-analytics-cli.git`. If not, stop.

Record Severity, Surface, Summary, and Evidence. If Severity is `P0-security`, or the fix would touch billing or destructive behavior, keep the escalation hold in Step 6.

## Step 2: Inspect actual current code and live behavior

Never fix blind. Before any edit:

1. Read the current source that owns the bug. Start with `bin/cli.mjs` and the matching file under `lib/`.
2. Read the existing tests that cover that command or helper under `test/`.
3. Run the live CLI from this checkout, not a globally installed copy:

```bash
node -v
node bin/cli.mjs --help
node bin/cli.mjs help
node bin/cli.mjs <command> --help
```

4. Reproduce the reported behavior with the same command, flags, and env the ticket Evidence describes. Use a throwaway config dir when auth files would be involved:

```bash
AGENT_ANALYTICS_CONFIG_DIR="$(mktemp -d)" node bin/cli.mjs auth status
```

5. For read-only hosted demo checks, this checkout supports:

```bash
node bin/cli.mjs demo
node bin/cli.mjs --demo projects
```

Demo mode is read-only and talks to the hosted API. Prefer a local mock server, matching existing tests, when you need a controlled API response.

6. Do not print secrets from `config.json`, tokens, or keychain material.

Write down the current failing behavior, the files involved, and the command output. If you cannot observe the bug, stop and say what you inspected.

## Step 3: Reproduce with a failing test

Write a minimal targeted regression test before changing product code.

- Use this repo's real runner: Node.js `node:test` and `node:assert/strict`
- Put the test in `test/` with a `*.test.mjs` name so `npm test` picks it up (`package.json` script is `node --test test/*.test.mjs`)
- Follow existing patterns in `test/*.test.mjs`. CLI tests spawn `bin/cli.mjs`. Isolate config with `AGENT_ANALYTICS_CONFIG_DIR` or `test/auth-test-helpers.mjs`. Force file credential storage with `AGENT_ANALYTICS_CREDENTIAL_PLATFORM=linux` when the test should not touch a native keychain. Point HTTP at a local server with `AGENT_ANALYTICS_URL`
- Keep the test focused on the ticket Summary and Evidence

If `node_modules` is missing, install from the lockfile first:

```bash
npm ci
```

Run the new test alone and confirm it fails for the reported bug:

```bash
node --test test/<name>.test.mjs
```

Do not change product code until that failure is confirmed. If the new test passes on current `main`, the bug is not reproduced. Stop and report that.

## Step 4: Make the smallest clean fix

Change only what the failing test requires.

- Keep the patch small and local to the owning files under `bin/` or `lib/`
- Do not weaken auth or security
- Do not rename or remove existing CLI flags, and do not change existing output that callers already parse, unless the ticket is specifically about that contract and the change stays backwards compatible
- UTC timestamps only in any new or edited CLI copy, help text, or stored time values
- 0 em dashes (U+2014) and 0 en dashes (U+2013) in copy, CLI help text, commits, and PR text
- Do not bump the package version, do not edit `docs/RELEASE_SETUP.md` to publish, and do not run `npm publish`
- Never use `--admin`. Never force-push

If the change is `P0-security`, billing, or destructive, keep going through verification, then apply the Step 6 hold flag. Do not treat that hold as permission to merge.

## Step 5: Run the repo's real checks locally

This repo's `package.json` defines one script: `test`. There is no typecheck, lint, or build script. Do not invent those commands.

Run:

```bash
node -v
npm test
```

`npm test` must exit 0. Also re-run the regression file and confirm it now passes:

```bash
node --test test/<name>.test.mjs
```

CI on pull requests to `main` is `.github/workflows/ci.yml`: `npm test` on Node 20 and 22. Local Node must satisfy `engines.node` (`>=18`). Prefer Node 20 or 22 to match CI.

If `npm test` fails, fix the failure or revert. Do not open a PR on a red suite.

Capture the exact local verification output, including the `npm test` summary lines (`# tests`, `# pass`, `# fail`).

## Step 6: Open a PR. Never merge or close it

Open a pull request targeting `main`.

- Title: `Fix: <concise bug>`
- Body must include:
  - Root cause
  - Failing-to-passing test evidence (the regression command, the failure before the fix, and the pass after the fix)
  - Exact local verification output from Step 5
  - Any `P0-security`, billing, or destructive hold flag

If Severity is `P0-security`, or the change is billing or destructive, put this hold near the top of the PR body:

```
HOLD: merge is held for Danny's explicit yes via Chief of Staff.
Reason: P0-security | billing | destructive
```

Use the matching reason. Do not merge. Do not close the PR. Do not publish to npm. Do not force-push. Do not use `--admin`.

Commit messages and PR text must use UTC timestamps if they include a time, and must contain 0 em dashes (U+2014) and 0 en dashes (U+2013).
