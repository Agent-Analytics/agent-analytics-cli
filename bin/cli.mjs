#!/usr/bin/env node

/**
 * agent-analytics CLI
 * 
 * Usage:
 *   npx @agent-analytics/cli login                - Browser login. Level defaults to read
 *   npx @agent-analytics/cli login --level admin  - First project. Admin on All projects
 *   npx @agent-analytics/cli login --detached     - Detached approval handoff
 *   npx @agent-analytics/cli logout               — Clear local auth and revoke the stored agent session when possible
 *   npx @agent-analytics/cli upgrade-link --detached — Print a human payment handoff link
 *   npx @agent-analytics/cli scan <url>           — Preview what your agent should track first
 *   npx @agent-analytics/cli create <name>         — Create a project and get your snippet
 *   npx @agent-analytics/cli projects             — List your projects
 *   npx @agent-analytics/cli all-sites            — Historical summary across all projects
 *   npx @agent-analytics/cli bot-traffic <name>   — Automated traffic filtered from tracking
 *   npx @agent-analytics/cli stats <name>         — Get stats for a project
 *   npx @agent-analytics/cli events <name>        — Get recent events
 *   npx @agent-analytics/cli errors <name>        — Grouped $error events
 *   npx @agent-analytics/cli vitals <name>        — Core Web Vitals p75 on hosted page_view
 *   npx @agent-analytics/cli journey <name>       — Show one user's chronological journey
 *   npx @agent-analytics/cli query <name>         — Flexible analytics query
 *   npx @agent-analytics/cli sql <name>           - Read-only SQL (Pro): --sql or -f
 *   npx @agent-analytics/cli compare <name>       — Free before/after read: keep, revert, or extend
 *   npx @agent-analytics/cli annotate <name>      — Append one project annotation
 *   npx @agent-analytics/cli properties <name>    — Discover event names & property keys
 *   npx @agent-analytics/cli properties-received <name> — Show property keys per event
 *   npx @agent-analytics/cli catalog <name>       — Event catalog: counts, types, presence, examples
 *   npx @agent-analytics/cli sessions <name>      — List individual sessions
 *   npx @agent-analytics/cli insights <name>      — Period-over-period comparison
 *   npx @agent-analytics/cli breakdown <name>     — Property value distribution
 *   npx @agent-analytics/cli pages <name>         — Entry/exit page stats
 *   npx @agent-analytics/cli paths <name>         — Session journey paths from entry to goal/drop-off
 *   npx @agent-analytics/cli sessions-dist <name> — Session duration distribution
 *   npx @agent-analytics/cli heatmap <name>       — Peak hours & busiest days
 *   npx @agent-analytics/cli funnel <name>        — Funnel analysis: where users drop off
 *   npx @agent-analytics/cli retention <name>     — Cohort retention: % of users who return
 *   npx @agent-analytics/cli init <name>          — Alias for create
 *   npx @agent-analytics/cli project <name-or-id>  — Get single project details
 *   npx @agent-analytics/cli context get <project> — Get stored project analytics context
 *   npx @agent-analytics/cli context set <project> --json '{...}' — Set goals, activation events, glossary
 *   npx @agent-analytics/cli annotate <project> --title "..." — Append one annotation without replacing context
 *   npx @agent-analytics/cli portfolio-context get — Get stored account portfolio context
 *   npx @agent-analytics/cli portfolio-context set --json '{...}' — Set goals, surface roles, milestones, glossary
 *   npx @agent-analytics/cli portfolios list — List identity lookup portfolios
 *   npx @agent-analytics/cli portfolios create <slug> --name "Portfolio" --projects app,docs [--move]
 *   npx @agent-analytics/cli update <name-or-id>   — Update a project
 *   npx @agent-analytics/cli delete <name-or-id>   — Delete a project
 *   npx @agent-analytics/cli live [name]          — Real-time live view
 *   npx @agent-analytics/cli experiments list <project>   — List experiments
 *   npx @agent-analytics/cli experiments create <p> ...  — Create experiment
 *   npx @agent-analytics/cli experiments get <id>        — Get experiment with results
 *   npx @agent-analytics/cli experiments pause <id>      — Pause experiment
 *   npx @agent-analytics/cli experiments resume <id>     — Resume experiment
 *   npx @agent-analytics/cli experiments complete <id>   — Complete experiment
 *   npx @agent-analytics/cli experiments delete <id>     — Delete experiment
 *   npx @agent-analytics/cli replays settings <project>  — Show replay settings
 *   npx @agent-analytics/cli replays enable <project>    — Explicitly enable replay
 *   npx @agent-analytics/cli replays list [project]      — List replay metadata
 *   npx @agent-analytics/cli replays open <id>           — Create a short-lived viewer URL
 *   npx @agent-analytics/cli replays open --session <id> --project <project> — Open by analytics session
 *   npx @agent-analytics/cli delete-account       — Delete your account (opens dashboard)
 *   npx @agent-analytics/cli erase <name>         - Delete one subject (--confirm erase)
 *   npx @agent-analytics/cli erasures <name>      - List erasure receipts
 *   npx @agent-analytics/cli erasures get <id>    - Show one erasure receipt
 *   npx @agent-analytics/cli feedback --message "..." — Send product/process feedback
 *   npx @agent-analytics/cli whoami               - Show account, granted project, and level
 *   npx @agent-analytics/cli auth status          — Show local auth path and expiry metadata
 */

import { AgentAnalyticsAPI } from '../lib/api.mjs';
import { finishManualExchange, loginDetached, loginInteractive, startDetachedLogin } from '../lib/auth-flow.mjs';
import {
  mergeSessionGrant,
  normalizeAccessLevel,
  sessionCanCreateProject,
  sessionGrant,
} from '../lib/scopes.mjs';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import {
  clearStoredAuth,
  getAuthSource,
  getBaseUrl,
  getConfig,
  getConfigFile,
  getConfigLocation,
  getStoredAuth,
  setAgentSession,
  setConfigDirOverride,
  updateStoredAccount,
} from '../lib/config.mjs';

const BOLD = '\x1b[1m';
const DIM = '\x1b[2m';
const GREEN = '\x1b[32m';
const YELLOW = '\x1b[33m';
const CYAN = '\x1b[36m';
const RED = '\x1b[31m';
const MAGENTA = '\x1b[35m';
const WHITE = '\x1b[37m';
const RESET = '\x1b[0m';
const DEFAULT_BASE_URL = 'https://api.agentanalytics.sh';
const CLI_VERSION = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;

function log(msg = '') { console.log(msg); }
function logStderr(msg = '') { process.stderr.write(`${msg}\n`); }
function success(msg) { log(`${GREEN}✓${RESET} ${msg}`); }
function warn(msg) { log(`${YELLOW}⚠${RESET} ${msg}`); }
function warnStderr(msg) { logStderr(`${YELLOW}⚠${RESET} ${msg}`); }
function error(msg) { log(`${RED}✗${RESET} ${msg}`); process.exit(1); }
function heading(msg) { log(`\n${BOLD}${msg}${RESET}`); }
function parseFiniteNumber(value) {
  if (value == null || String(value).trim() === '') return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}
function formatDollars(value) {
  return `$${value.toFixed(2)}`;
}

function formatBytes(value) {
  const bytes = Math.max(0, Number(value) || 0);
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KiB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MiB`;
}

function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

function identityOptions(opts = {}) {
  const out = {};
  if (opts.user_id) out.user_id = opts.user_id;
  if (opts.email) out.email = normalizeEmail(opts.email);
  return out;
}

function startWaitingIndicator(message, { interruptMessage = 'Stopped waiting for browser approval.' } = {}) {
  if (!process.stdout.isTTY) {
    log(`${DIM}${message}${RESET}`);
    return () => {};
  }

  const frames = ['-', '\\', '|', '/'];
  let index = 0;
  let stopped = false;
  const HIDE_CURSOR = '\x1b[?25l';
  const SHOW_CURSOR = '\x1b[?25h';
  const clearLine = () => process.stdout.write(`\r\x1b[2K${SHOW_CURSOR}`);
  const render = () => {
    if (stopped) return;
    process.stdout.write(`\r${HIDE_CURSOR}${DIM}${frames[index]} ${message}${RESET}`);
  };
  const stop = (finalMessage = '') => {
    if (stopped) return;
    stopped = true;
    clearInterval(timer);
    process.removeListener('SIGINT', handleSigint);
    clearLine();
    if (finalMessage) {
      log(finalMessage);
    }
  };
  const handleSigint = () => {
    stop(`${DIM}${interruptMessage}${RESET}`);
    process.exit(130);
  };

  render();
  const timer = setInterval(() => {
    if (stopped) return;
    index = (index + 1) % frames.length;
    render();
  }, 120);
  process.once('SIGINT', handleSigint);

  return stop;
}

function createApiClient(auth = null) {
  const baseUrl = getBaseUrl();
  return new AgentAnalyticsAPI(auth, baseUrl, {
    async onAuthUpdate(nextAuth) {
      const saved = await setAgentSession(nextAuth);
      warnCredentialStorageFallback(saved);
    },
  });
}

function getDemoBaseUrl() {
  return process.env.AGENT_ANALYTICS_URL || DEFAULT_BASE_URL;
}

function getDashboardBaseUrl() {
  return (process.env.AGENT_ANALYTICS_DASHBOARD_URL || 'https://app.agentanalytics.sh').replace(/\/+$/, '');
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function positiveIntegerEnv(name) {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : undefined;
}

function loginTimingOptions() {
  return {
    timeoutMs: positiveIntegerEnv('AGENT_ANALYTICS_AUTH_TIMEOUT_MS'),
    pollIntervalMs: positiveIntegerEnv('AGENT_ANALYTICS_AUTH_POLL_INTERVAL_MS'),
  };
}

async function createDemoApiClient() {
  const bootstrap = new AgentAnalyticsAPI(null, getDemoBaseUrl());
  const demo = await bootstrap.startDemoSession();
  const accessToken = demo?.agent_session?.access_token;
  if (!accessToken) {
    throw new Error('Demo session response did not include an access token');
  }
  return new AgentAnalyticsAPI({ access_token: accessToken }, getDemoBaseUrl());
}

function accountDisplayName(account = {}) {
  return account.github_login || account.google_name || account.email;
}

function shellQuote(value) {
  const str = String(value);
  if (/^[A-Za-z0-9_/:.,@%+=-]+$/.test(str)) return str;
  return `'${str.replace(/'/g, `'\\''`)}'`;
}

function cliInvocationWithConfig() {
  const location = getConfigLocation();
  if (location.source === 'flag') {
    return `npx @agent-analytics/cli --config-dir ${shellQuote(location.dir)}`;
  }
  if (location.source === 'env') {
    return `AGENT_ANALYTICS_CONFIG_DIR=${shellQuote(location.dir)} npx @agent-analytics/cli`;
  }
  return 'npx @agent-analytics/cli';
}

function logConnected(account, savedMessage = `Agent session saved to ${getConfigFile()}`) {
  success(`Connected as ${BOLD}${accountDisplayName(account)}${RESET} (${account.tier})`);
  log(`${DIM}${savedMessage}${RESET}`);
}

function savedAgentSessionMessage(saved, label = 'Agent session') {
  if (saved?.storage === 'native') {
    return `${label} saved to native keyring; metadata saved to ${getConfigFile()}`;
  }
  return `${label} saved to ${getConfigFile()}`;
}

function warnCredentialStorageFallback(saved) {
  if (saved?.fallback?.from !== 'native' || saved?.storage !== 'file') return;
  warnStderr('Native credential storage was unavailable; using file storage for this agent session.');
  if (saved.fallback.message) logStderr(`${DIM}${saved.fallback.message}${RESET}`);
}

function isDetachedAlreadyExchangedError(err) {
  const message = String(err?.message || '').toLowerCase();
  return (
    err?.code === 'AUTH_REQUEST_ALREADY_EXCHANGED' ||
    (
      err?.code === 'INVALID_STATE' &&
      (message === 'auth request is not ready' || message === 'auth request already exchanged')
    ) ||
    message === 'auth request already exchanged'
  );
}

async function verifyStoredAgentSession() {
  const auth = await getStoredAuth();
  if (!auth?.access_token && !auth?.refresh_token) return null;
  try {
    const api = createApiClient(auth);
    return await api.getAccount();
  } catch {
    return null;
  }
}

function logDetachedApproval(started) {
  log(`Approval URL: ${CYAN}${started.authorize_url}${RESET}`);
  log(`${DIM}Send the approval URL to the user, then complete login with the finish code.${RESET}`);
  log(`${DIM}Resume with:${RESET}`);
  log(`  ${CYAN}${cliInvocationWithConfig()} login --auth-request ${started.auth_request_id} --exchange-code <code>${RESET}`);
}

function loginUsageMessage() {
  return [
    'Usage: npx @agent-analytics/cli login [--project <name>] [--level read|manage|admin] [--detached [--wait]]',
    '   or: npx @agent-analytics/cli login --auth-request <id> --exchange-code <code>',
    '',
    'Login uses browser-approved agent sessions. The level defaults to read.',
    'read can view analytics. manage can change project data and erase visitors. admin can do that and create projects when the owner approves All projects.',
    'Pass --project to ask for one project. Omit it and the owner picks a project or All projects.',
    'The first project needs admin on All projects: npx @agent-analytics/cli login --level admin',
    'The CLI sends project and level to current servers and still sends scopes so older servers can approve the session.',
    'For remote or issue-based agent work, use: npx @agent-analytics/cli login --detached',
  ].join('\n');
}

function parseLoginAccess(project, level) {
  let normalized = 'read';
  try {
    normalized = normalizeAccessLevel(level);
  } catch (err) {
    error(`${err.message}\n\n${loginUsageMessage()}`);
  }
  if (project != null && !String(project).trim()) {
    error(`--project needs a project name.\n\n${loginUsageMessage()}`);
  }
  return {
    project: project == null ? undefined : String(project).trim(),
    level: normalized,
  };
}

function logSessionGrant(session, { status = false } = {}) {
  const grant = sessionGrant(session);
  if (status) {
    log(`  ${BOLD}Level:${RESET}           ${grant.level}`);
    log(`  ${BOLD}Project:${RESET}         ${grant.project}`);
    return grant;
  }
  log(`  ${BOLD}Project:${RESET} ${grant.project}`);
  log(`  ${BOLD}Level:${RESET}   ${grant.level}`);
  if (grant.level === 'custom') {
    log(`  ${BOLD}Scopes:${RESET}  ${grant.scopes.length ? grant.scopes.join(', ') : 'none'}`);
  }
  return grant;
}

function visibleSession(account, config = getConfig()) {
  const session = { ...(config.agent_session || {}) };
  const live = account?.agent_session;
  if (live && typeof live === 'object') {
    if (Object.prototype.hasOwnProperty.call(live, 'level')) session.level = live.level;
    if (Object.prototype.hasOwnProperty.call(live, 'project')) session.project = live.project;
    if (Array.isArray(live.scopes)) session.scopes = live.scopes;
  }
  if (account && typeof account === 'object') {
    if (Object.prototype.hasOwnProperty.call(account, 'level')) session.level = account.level;
    if (Object.prototype.hasOwnProperty.call(account, 'project')) session.project = account.project;
    if (Array.isArray(account.scopes)) session.scopes = account.scopes;
  }
  return session;
}

async function saveExchangedSession(result) {
  const session = mergeSessionGrant(result?.agent_session || {}, result || {});
  const saved = await setAgentSession(session);
  updateStoredAccount(result?.account);
  return { session, saved };
}

function currentCommandForHandoff() {
  return `${cliInvocationWithConfig()} ${args.map(shellQuote).join(' ')}`.trim();
}

function isErasureRateLimitError(err) {
  const reason = err?.body?.reason;
  if (reason === 'erasure_rate_limit') return true;
  return String(err?.message || '').includes('erasure_rate_limit');
}

function isUpgradeableError(err) {
  if (isErasureRateLimitError(err)) return false;
  const code = err?.code || err?.body?.error || err?.body?.code;
  const message = String(err?.message || '');
  if (code === 'PRO_REQUIRED') return true;
  if (code === 'RATE_LIMITED' && /free plan|agent\/API read|Upgrade/i.test(message)) return true;
  return false;
}

function printUpgradeLinkHint(err) {
  if (!isUpgradeableError(err)) return;

  log('');
  warn('This needs Pro for the full agent analytics loop.');
  log(`Ask the human to approve payment with one explicit command:`);
  log(`  ${CYAN}${cliInvocationWithConfig()} upgrade-link --detached${RESET}`);
  log(`  ${CYAN}${cliInvocationWithConfig()} upgrade-link --wait${RESET}`);
  log('Keep the original analytics command in this agent session for retrying after approval.');
}

async function requireClient() {
  if (demoMode) {
    return createDemoApiClient();
  }
  const auth = await getStoredAuth();
  if (!auth) {
    error('Not logged in. Run: npx @agent-analytics/cli login');
  }
  return createApiClient(auth);
}

function withApi(fn) {
  return async (...args) => {
    try {
      const api = await requireClient();
      return await fn(api, ...args);
    } catch (err) {
      printUpgradeLinkHint(err);
      error(err.message);
    }
  };
}

function ifEmpty(arr, label) {
  if (!arr || arr.length === 0) { log(`  No ${label} found.`); return true; }
  return false;
}

function websiteAnalysisWebPreviewUrl() {
  return 'https://agentanalytics.sh/analysis/';
}

function unauthenticatedWebsiteAnalysisCliMessage() {
  return [
    `Website analysis preview is only available anonymously on the web: ${websiteAnalysisWebPreviewUrl()}`,
    `In CLI, sign in first, then scan sites for projects you own or manage.`,
    `Next step: npx @agent-analytics/cli login`,
    `For Paperclip, OpenClaw, or issue-based runtimes, use: npx @agent-analytics/cli login --detached`,
  ].join('\n');
}

function authenticatedWebsiteAnalysisProjectMessage(url) {
  const website = url || 'https://mysite.com';
  return [
    'CLI website analysis requires --project for authenticated scans.',
    `Scan sites for projects you own or manage. If you need anonymous preview, use ${websiteAnalysisWebPreviewUrl()}`,
    'If this is a new site, create or identify the matching project first. Creating a project needs admin on All projects.',
    'run login --level admin',
    `  npx @agent-analytics/cli create my-site --domain ${website}`,
    `  npx @agent-analytics/cli scan ${website} --project my-site --json`,
  ].join('\n');
}

function createProjectAccessHint(session = getConfig().agent_session || {}) {
  const grant = sessionGrant(session);
  const who = grant.level === 'admin' && grant.projectName
    ? `admin, limited to project "${grant.projectName}"`
    : grant.level;
  return [
    `Creating a project needs admin with All projects. This session is ${who}.`,
    'run login --level admin',
    `${cliInvocationWithConfig()} login --level admin`,
    'Do not pass --project. The owner must approve All projects.',
  ].join('\n');
}

function isCreateLevelError(err) {
  const code = err?.code || err?.body?.code || err?.body?.error;
  if (code === 'PRO_REQUIRED' || code === 'DEMO_READ_ONLY' || code === 'ACCOUNT_SETUP_PENDING' || code === 'ACCOUNT_SETUP_FAILED') {
    return false;
  }
  if (code === 'FORBIDDEN_SCOPE' || code === 'FORBIDDEN') return true;
  if (err?.status !== 403) return false;
  const message = String(err?.message || err?.body?.message || '');
  return /project|scope|level|admin|forbidden/i.test(message);
}

function isProjectRequiredScanError(err) {
  const code = err?.code || err?.body?.error || err?.body?.code;
  const message = String(err?.message || '');
  return code === 'MISSING_FIELDS' && /project required/i.test(message);
}

function printProjectRequiredScanHint(err, url) {
  if (!isProjectRequiredScanError(err)) return;
  log('');
  log(authenticatedWebsiteAnalysisProjectMessage(url));
}

async function resolveProject(api, target) {
  const { projects } = await api.listProjects();
  const match = projects?.find(p => p.id === target) || projects?.find(p => p.name === target);
  if (!match) error(`Project "${target}" not found. Run: npx @agent-analytics/cli projects`);
  return match;
}

// ==================== COMMANDS ====================

async function cmdLogin({ invalidShape, detached, exchangeCode, authRequestId, waitForDetached, project, level }) {
  if (invalidShape) {
    error(loginUsageMessage());
  }

  const access = parseLoginAccess(project, level);
  const api = createApiClient(null);

  if (exchangeCode) {
    if (!authRequestId) {
      error('Manual exchange requires --auth-request <id> together with --exchange-code <code>');
    }
    try {
      const result = await finishManualExchange(api, authRequestId, exchangeCode);
      const savedSession = await saveExchangedSession(result);
      warnCredentialStorageFallback(savedSession.saved);
      logConnected(result.account, savedAgentSessionMessage(savedSession.saved));
      logSessionGrant(savedSession.session);
    } catch (err) {
      if (!isDetachedAlreadyExchangedError(err)) {
        throw err;
      }
      const account = await verifyStoredAgentSession();
      if (!account) {
        throw err;
      }
      updateStoredAccount(account);
      logConnected(account);
    }
    return;
  }

  if (detached) {
    heading('Agent Analytics — Detached Login');
    let stopWaiting = () => {};
    try {
      if (!waitForDetached) {
        const started = await startDetachedLogin(api, access);
        logDetachedApproval(started);
        log('');
        success(`Detached approval request created: ${started.auth_request_id}`);
        return;
      }

      const { started, exchanged } = await loginDetached(api, {
        ...loginTimingOptions(),
        ...access,
        onPending(started) {
          logDetachedApproval(started);
          log(`${DIM}Polling is enabled because --wait/--poll was passed.${RESET}`);
          log('');
          stopWaiting = startWaitingIndicator('Waiting for browser approval...');
        },
      });
      stopWaiting(`${DIM}Browser approval received.${RESET}`);
      const savedSession = await saveExchangedSession(exchanged);
      warnCredentialStorageFallback(savedSession.saved);
      logConnected(exchanged.account, savedAgentSessionMessage(savedSession.saved, `Detached request ${started.auth_request_id} approved and session`));
      logSessionGrant(savedSession.session);
      return;
    } catch (err) {
      stopWaiting(`${DIM}Stopped waiting for browser approval.${RESET}`);
      if (isDetachedAlreadyExchangedError(err)) {
        const account = await verifyStoredAgentSession();
        if (account) {
          updateStoredAccount(account);
          logConnected(account);
          return;
        }
      }
      warn(err.message);
      log(`Resume detached approval later: ${CYAN}${cliInvocationWithConfig()} login --auth-request <id> --exchange-code <code>${RESET}`);
      throw err;
    }
  }

  heading('Agent Analytics — Login');
  log('');
  let stopWaiting = () => {};
  try {
    const result = await loginInteractive(api, {
      ...loginTimingOptions(),
      ...access,
      onPending(started) {
        log(`Approval URL: ${CYAN}${started.authorize_url}${RESET}`);
        log(`${DIM}The browser should open automatically. If it does not, open the URL above.${RESET}`);
        log('');
        stopWaiting = startWaitingIndicator('Waiting for browser approval...');
      },
    });
    stopWaiting(`${DIM}Browser approval received.${RESET}`);
    let savedSession;
    try {
      savedSession = await saveExchangedSession(result);
    } catch (err) {
      error(`Login approved, but saving the agent session failed: ${err.message}`);
    }
    warnCredentialStorageFallback(savedSession.saved);
    logConnected(result.account, savedAgentSessionMessage(savedSession.saved));
    logSessionGrant(savedSession.session);
    log('');
    log(`Fallbacks:`);
    log(`  ${CYAN}npx @agent-analytics/cli login --detached${RESET}`);
    return;
  } catch (err) {
    stopWaiting(`${DIM}Stopped waiting for browser approval.${RESET}`);
    warn(`Interactive login failed: ${err.message}`);
    log(`Retry with detached approval: ${CYAN}npx @agent-analytics/cli login --detached${RESET}`);
    return;
  }
}

function hasUsableAgentSessionTokenMaterial(auth) {
  return Boolean(auth?.access_token || auth?.refresh_token);
}

async function revokeStoredAgentSessionBeforeLocalClear(auth) {
  if (!auth?.id || !hasUsableAgentSessionTokenMaterial(auth)) return false;

  try {
    const api = createApiClient(auth);
    await api.revokeAgentSession(auth.id);
    return true;
  } catch {
    warnStderr('Could not revoke the remote agent session; local auth will still be cleared.');
    return false;
  }
}

async function cmdLogout() {
  let storedAuth = null;
  try {
    storedAuth = await getStoredAuth();
  } catch {
    storedAuth = null;
  }

  await revokeStoredAgentSessionBeforeLocalClear(storedAuth);

  const cleared = await clearStoredAuth();

  if (cleared) {
    success('Logged out locally');
  } else {
    success('Already logged out locally');
  }

  log(`${DIM}Cleared saved auth from ${getConfigFile()}${RESET}`);
}

function cmdDemo() {
  heading('Try Agent Analytics with seeded demo data');
  log('');
  log('No signup needed. Your agent can run real read-only CLI commands against a hosted sample project.');
  log('');
  heading('Prompt examples:');
  log(`  ${CYAN}Audit the signup leak, question the data, and tell me the next fix to test.${RESET}`);
  log(`  ${CYAN}Check whether the CTA experiment winner actually fixes the biggest signup problem.${RESET}`);
  log(`  ${CYAN}Turn the demo analytics into a developer-ready growth task with metrics and guardrails.${RESET}`);
  log('');
  heading('Commands:');
  log(`  ${CYAN}npx @agent-analytics/cli@${CLI_VERSION} --demo projects${RESET}`);
  log(`  ${CYAN}npx @agent-analytics/cli@${CLI_VERSION} --demo stats agentanalytics-demo --days 30${RESET}`);
  log(`  ${CYAN}npx @agent-analytics/cli@${CLI_VERSION} --demo paths agentanalytics-demo --goal signup --since 30d${RESET}`);
  log(`  ${CYAN}npx @agent-analytics/cli@${CLI_VERSION} --demo funnel agentanalytics-demo --steps "page_view,signup_started,signup"${RESET}`);
  log(`  ${CYAN}npx @agent-analytics/cli@${CLI_VERSION} --demo breakdown agentanalytics-demo --property path --event signup_started --days 30${RESET}`);
  log(`  ${CYAN}npx @agent-analytics/cli@${CLI_VERSION} --demo breakdown agentanalytics-demo --property path --event signup --days 30${RESET}`);
  log(`  ${CYAN}npx @agent-analytics/cli@${CLI_VERSION} --demo experiments get exp_demo_signup_cta${RESET}`);
  log('');
  log(`${DIM}Demo mode uses a short-lived read-only session and does not touch your saved CLI login.${RESET}`);
}

async function cmdUpgradeLink({ detached, wait, jsonOutput = false }) {
  // Full commands and custom reasons can contain private data; keep them out of browser URLs.
  const handoffReason = 'The requested analytics task needs Pro.';
  if (demoMode) {
    error('Demo mode is read-only. Upgrade links require a real browser-approved account.');
  }
  if ((detached && wait) || (!detached && !wait)) {
    error('Usage: npx @agent-analytics/cli upgrade-link --detached|--wait [--reason <text>] [--command <command>]');
  }
  if (jsonOutput && wait) {
    error('Use upgrade-link --detached --json for a structured handoff; poll account-usage --json after payment.');
  }

  const auth = await getStoredAuth();
  if (!auth) {
    error('Not logged in. Run: npx @agent-analytics/cli login');
  }
  const api = createApiClient(auth);
  if (jsonOutput) {
    const data = await api.getAccountUsage();
    if (data.payment?.next_action && data.payment.state === 'upgrade_available') {
      const url = new URL(data.payment.next_action.url);
      url.searchParams.set('mode', 'detached');
      url.searchParams.delete('command');
      url.searchParams.set('reason', handoffReason);
      data.payment.next_action.reason = handoffReason;
      data.payment.next_action.url = url.toString();
    }
    printJson(data);
    return;
  }
  const account = await api.getAccount();
  updateStoredAccount(account);

  if (!account?.id) {
    error('Account response did not include an account id. Run: npx @agent-analytics/cli whoami and try again.');
  }
  if (account.tier === 'pro') {
    success('Pro is already active on this account.');
    return;
  }

  const mode = wait ? 'wait' : 'detached';
  const link = new URL('/account/billing/agent-upgrade', getDashboardBaseUrl());
  link.searchParams.set('account', account.id);
  link.searchParams.set('mode', mode);
  link.searchParams.set('reason', handoffReason);

  heading('Agent Analytics — Pro Upgrade Handoff');
  log(`Open this link in the human browser:`);
  log(`  ${CYAN}${link.toString()}${RESET}`);
  log('');
  log(`${DIM}The browser stays on app.agentanalytics.sh first, confirms the logged-in account, then opens the payment page.${RESET}`);

  if (detached) {
    log(`${DIM}After payment, return to the agent and rerun the blocked command.${RESET}`);
    return;
  }

  const pollIntervalMs = Number(process.env.AGENT_ANALYTICS_UPGRADE_POLL_INTERVAL_MS || 5000);
  const timeoutMs = Number(process.env.AGENT_ANALYTICS_UPGRADE_TIMEOUT_MS || 15 * 60 * 1000);
  const interval = Number.isFinite(pollIntervalMs) && pollIntervalMs > 0 ? pollIntervalMs : 5000;
  const timeout = Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : 15 * 60 * 1000;
  const stopWaiting = startWaitingIndicator('Waiting for Pro activation...', {
    interruptMessage: 'Stopped waiting for Pro activation.',
  });
  const deadline = Date.now() + timeout;

  try {
    while (Date.now() < deadline) {
      await sleep(interval);
      const nextAccount = await api.getAccount().catch(() => null);
      if (!nextAccount) continue;
      updateStoredAccount(nextAccount);
      if (nextAccount.tier === 'pro') {
        stopWaiting(`${DIM}Pro activation received.${RESET}`);
        success('Pro is active. Rerun the blocked analytics command.');
        return;
      }
    }
  } finally {
    stopWaiting();
  }

  warn('Still waiting for Pro activation. The payment webhook may still be processing.');
  error('Return to the agent after the browser says Pro is active, then rerun the original analytics command.');
}

function printJson(data) {
  process.stdout.write(`${JSON.stringify(data, null, 2)}\n`);
}

async function cmdAccountUsage({ jsonOutput = false } = {}) {
  if (demoMode) error('Account usage requires a real browser-approved account.');
  const auth = await getStoredAuth();
  if (!auth) error('Not logged in. Run: npx @agent-analytics/cli login');
  const data = await createApiClient(auth).getAccountUsage();
  if (jsonOutput) {
    printJson(data);
    return;
  }
  heading('Agent Analytics — Account Usage');
  log(`Plan: ${data.tier} (${data.entitlement_source})`);
  log(`Events this month: ${data.usage.total_events_this_month}`);
  log(`Agent/API reads this month: ${data.usage.total_reads_this_month}`);
  if (data.entitlement_source === 'subscription') {
    log(`Estimated monthly bill: $${data.usage.estimated_bill} USD (before taxes and discounts)`);
    if (data.spend_cap.monthly_spend_cap_dollars != null) log(`Monthly spend cap: $${data.spend_cap.monthly_spend_cap_dollars} USD`);
  }
  if (data.payment) {
    log(`Payment handoff: ${data.payment.state}`);
    if (data.payment.next_action) {
      log(data.payment.next_action.reason);
      log(`Open in the human browser: ${data.payment.next_action.url}`);
    }
  }
}

function printScanResult(data, { full = false } = {}) {
  const result = full ? (data.result || data.full_result || data.preview) : data.preview;
  heading(full ? 'Full Instrumentation Plan' : 'What your agent should track first');
  log('');
  log(`  ${BOLD}Analysis:${RESET} ${data.analysis_id}`);
  if (data.normalized_url) log(`  ${BOLD}Website:${RESET}  ${data.normalized_url}`);
  if (data.cached) log(`  ${DIM}Using a recent preview for this domain.${RESET}`);
  log('');

  const events = result?.minimum_viable_instrumentation || [];
  if (events.length) {
    heading('Minimum viable instrumentation');
    for (const event of events) {
      log(`  ${BOLD}${event.priority || '-'}${RESET}. ${CYAN}${event.event}${RESET}`);
      if (event.why_this_matters_now) log(`     ${event.why_this_matters_now}`);
      if (Array.isArray(event.unlocks_questions) && event.unlocks_questions.length) {
        log(`     ${DIM}Unlocks:${RESET} ${event.unlocks_questions.join(' | ')}`);
      }
    }
    log('');
  }

  const blindspots = result?.current_blindspots || [];
  if (blindspots.length) {
    heading('Current blind spots');
    for (const item of blindspots.slice(0, 3)) log(`  - ${item}`);
    log('');
  }

  const notNeeded = result?.not_needed_yet || [];
  if (notNeeded.length) {
    heading('Not needed yet');
    for (const item of notNeeded.slice(0, 3)) {
      log(`  - ${CYAN}${item.event}${RESET}: ${item.reason || 'Deprioritized for the first useful answer.'}`);
    }
    log('');
  }

  if (data.agent_handoff?.prompt) {
    heading(data.agent_handoff.label || 'Give your agent analytics judgment');
    log(data.agent_handoff.prompt);
    log('');
  }
}

async function cmdScan({ url, resumeId, resumeToken, full = false, project, jsonOutput = false } = {}) {
  if (full) {
    if (resumeId) {
      error('Preview upgrades are no longer supported. Start a new scan: scan <url> --full [--project <name>] [--json]');
    }
    if (!url) {
      error('Usage: npx @agent-analytics/cli scan <url> --full [--project <name>] [--json]');
    }
    try {
      const api = await requireClient();
      const data = await api.createWebsiteScan(url, { full: true, project });
      if (jsonOutput) {
        printJson(data);
      } else {
        printScanResult(data, { full: true });
      }
      return;
    } catch (err) {
      printProjectRequiredScanHint(err, url);
      error(err.message);
    }
  }

  try {
    if (resumeId && !resumeToken) {
      error('Usage: npx @agent-analytics/cli scan --resume <id> --resume-token <token> [--json]');
    }
    if (!resumeId && !url) {
      error('Usage: npx @agent-analytics/cli scan <url> [--json]');
    }

    if (resumeId) {
      const api = createApiClient(null);
      const data = await api.getWebsiteScan(resumeId, { resumeToken });
      if (jsonOutput) {
        printJson(data);
      } else {
        printScanResult(data);
      }
      return;
    }

    const auth = await getStoredAuth();
    if (!auth) {
      error(unauthenticatedWebsiteAnalysisCliMessage());
    }

    const api = createApiClient(auth);
    const data = await api.createWebsiteScan(url, { project });
    if (jsonOutput) {
      printJson(data);
    } else {
      printScanResult(data);
    }
  } catch (err) {
    if (err?.status === 429 && err?.code === 'SCAN_BUSY') {
      const retry = err.body?.retry_after_seconds || err.body?.retry_after || 'a few';
      error(`The free analyzer is busy. Try again in ${retry} seconds.`);
    }
    printProjectRequiredScanHint(err, url);
    error(err.message);
  }
}

function withDefaultVitalsFlag(snippet) {
  if (typeof snippet !== 'string' || snippet === '') return snippet;
  return snippet.replace(/<script\b([^>]*)>/gi, (full, attrs) => {
    if (/data-track-vitals\s*=/i.test(attrs)) return full;
    if (/\breplay\.js\b/i.test(attrs)) return full;
    return `<script${attrs} data-track-vitals="true">`;
  });
}

const cmdCreate = withApi(async (api, name, domain, opts = {}) => {
  if (!name) error('Usage: npx @agent-analytics/cli create <project-name> --domain https://mysite.com');
  if (!domain) error('Usage: npx @agent-analytics/cli create <project-name> --domain https://mysite.com\n\nThe --domain value is the primary surface URL/origin used to restrict tracking for this project.');

  const stored = getConfig().agent_session || {};
  if (sessionCanCreateProject(stored) === false) {
    error(createProjectAccessHint(stored));
  }

  heading(`Creating project: ${name}`);

  let data;
  try {
    data = await api.createProject(name, domain, { sourceScanId: opts.source_scan_id });
  } catch (err) {
    if (isCreateLevelError(err)) {
      error(`${err.message}\n\n${createProjectAccessHint(stored)}`);
    }
    if (err?.status === 409 && err?.code === 'ACCOUNT_SETUP_PENDING') {
      error([
        'Account setup is still finishing.',
        'Do not retry automatically.',
        'Run the same create command again shortly:',
        `  ${currentCommandForHandoff()}`,
      ].join('\n'));
    }
    if (err?.status === 409 && err?.code === 'ACCOUNT_SETUP_FAILED') {
      error([
        'Account setup failed.',
        'Contact support before creating projects.',
      ].join('\n'));
    }
    throw err;
  }

  success(data.existing
    ? `Found existing project with primary surface ${BOLD}${domain}${RESET}!\n`
    : `Project created with primary surface ${BOLD}${domain}${RESET}!\n`);

  heading('1. Add this snippet to your site:');
  log(`${CYAN}${withDefaultVitalsFlag(data.snippet)}${RESET}\n`);
  if (data.snippet_note) log(`  ${DIM}${data.snippet_note}${RESET}\n`);

  heading('2. Your agent queries stats with:');
  log(`${CYAN}${data.api_example}${RESET}\n`);

  heading('Project token (for the snippet):');
  log(`${YELLOW}${data.project_token}${RESET}\n`);

  log(`${DIM}Your AI agent can now track, analyze, and run experiments on ${name}.${RESET}`);
  log(`${DIM}Watch it live: ${CYAN}npx @agent-analytics/cli live ${name}${RESET}\n`);
});

const cmdProjects = withApi(async (api) => {
  const data = await api.listProjects();
  const projects = data.projects;

  if (!projects || projects.length === 0) {
    log('No projects yet. Creating one needs admin on All projects:');
    log(`  ${CYAN}${cliInvocationWithConfig()} login --level admin${RESET}`);
    log(`  ${CYAN}npx @agent-analytics/cli create my-site --domain https://mysite.com${RESET}`);
    return;
  }

  heading(`Your Projects (${projects.length})`);
  log('');

  for (const p of projects) {
    const created = new Date(p.created_at).toLocaleDateString();
    log(`  ${BOLD}${p.name}${RESET}  ${DIM}created ${created}${RESET}`);
    log(`  ${DIM}id:${RESET} ${p.id}`);
    log(`  ${DIM}token:${RESET} ${p.project_token}`);
    log(`  ${DIM}origins:${RESET} ${p.allowed_origins || '*'}`);
    log('');
  }
});

const cmdAllSites = withApi(async (api, opts = {}) => {
  const period = opts.period || '7d';
  const limit = parseInt(opts.limit || '10', 10);
  const data = await api.getAllSitesOverview({ period, limit });

  heading(`All Sites (${data.period?.label || period} vs previous)`);
  log('');

  const totalEvents = data.summary?.total_events || { current: 0, previous: 0, change: 0, change_pct: 0 };
  const changeLabel = totalEvents.change_pct === null
    ? `${GREEN}new${RESET}`
    : `${totalEvents.change_pct > 0 ? '+' : ''}${totalEvents.change_pct}%`;
  const changeArrow = totalEvents.change > 0 ? `${GREEN}↑${RESET}`
    : totalEvents.change < 0 ? `${RED}↓${RESET}`
    : `${DIM}—${RESET}`;

  log(`  ${BOLD}Total events:${RESET}   ${totalEvents.current} ${changeArrow} ${changeLabel}${RESET}  ${DIM}was ${totalEvents.previous}${RESET}`);
  log(`  ${BOLD}Active projects:${RESET} ${data.summary?.active_projects || 0} of ${data.summary?.total_projects || 0}`);
  if (data.period) {
    log(`  ${DIM}${data.period.from} → ${data.period.to}${RESET}`);
  }

  if (data.time_series && data.time_series.length > 0) {
    log('');
    heading('Daily:');
    const maxEvents = Math.max(...data.time_series.map((row) => row.events || 0), 0);
    for (const row of data.time_series) {
      const barLen = maxEvents > 0 ? Math.min(Math.max(Math.ceil((row.events / maxEvents) * 24), row.events > 0 ? 1 : 0), 24) : 0;
      const bar = '█'.repeat(barLen);
      log(`  ${row.date}  ${GREEN}${bar}${RESET}  ${row.events} events`);
    }
  }

  log('');
  heading('Top Projects:');
  if (!data.projects || data.projects.length === 0) {
    log('  No active projects in this period.');
  } else {
    for (const project of data.projects) {
      const share = Number.isFinite(project.share_pct) ? `${project.share_pct}%` : '0%';
      const lastActive = project.last_active_date ? `  ${DIM}last active ${project.last_active_date}${RESET}` : '';
      log(`  ${BOLD}${project.name}${RESET}  ${project.events} events  ${DIM}${share}${RESET}${lastActive}`);
    }
    if (data.remaining_projects > 0) {
      log(`  ${DIM}+${data.remaining_projects} more active project${data.remaining_projects === 1 ? '' : 's'}${RESET}`);
    }
  }

  log('');
});

const cmdBotTraffic = withApi(async (api, target, opts = {}) => {
  const period = opts.period || '7d';
  const limit = parseInt(opts.limit || '10', 10);

  if (!target) error('Usage: npx @agent-analytics/cli bot-traffic <project-name> [--period 7d] [--limit 10]\n       npx @agent-analytics/cli bot-traffic --all [--period 7d] [--limit 10]');

  const data = target === '--all'
    ? await api.getAllSitesBotTraffic({ period, limit })
    : await api.getBotTraffic(target, { period, limit });

  if (target === '--all') {
    heading(`All Sites Bot Traffic (${data.period?.label || period})`);
    log('');
    log(`  ${BOLD}Automated requests:${RESET} ${data.summary?.automated_requests?.current || 0}`);
    log(`  ${BOLD}Dropped events:${RESET}    ${data.summary?.dropped_events?.current || 0}`);
    log(`  ${BOLD}Projects:${RESET}          ${data.summary?.active_projects || 0} active / ${data.summary?.total_projects || 0} total`);

    if (data.projects?.length) {
      log('');
      heading('Top Projects:');
      for (const project of data.projects) {
        log(`  ${BOLD}${project.name}${RESET}  ${project.requests} requests  ${DIM}${project.share_pct}% share${RESET}`);
      }
    }

    log('');
    return;
  }

  heading(`Bot Traffic: ${target}`);
  log('');
  log(`  ${BOLD}Automated requests:${RESET} ${data.summary?.automated_requests?.current || 0}`);
  log(`  ${BOLD}Dropped events:${RESET}    ${data.summary?.dropped_events?.current || 0}`);

  if (data.categories?.length) {
    log('');
    heading('Categories:');
    for (const category of data.categories) {
      log(`  ${category.category}  ${category.requests} requests  ${DIM}${category.share_pct}% share${RESET}`);
    }
  }

  if (data.actors?.length) {
    log('');
    heading('Top Actors:');
    for (const actor of data.actors) {
      log(`  ${BOLD}${actor.actor}${RESET}  ${actor.requests} requests  ${DIM}${actor.category}${RESET}`);
    }
  }

  log('');
});

const cmdStats = withApi(async (api, project, days = 7) => {
  if (!project) error('Usage: npx @agent-analytics/cli stats <project-name> [--days N]');

  const result = await api.getStats(project, days, { returnHeaders: true });
  const data = result.data;
  const headers = result.headers;

  heading(`Stats: ${project} (last ${days} days)`);
  log('');

  if (data.totals) {
    log(`  ${BOLD}Total events:${RESET}   ${data.totals.total_events || 0}`);
    log(`  ${BOLD}Unique users:${RESET}   ${data.totals.unique_users || 0}`);
  }

  if (data.events && data.events.length > 0) {
    log('');
    heading('Events:');
    for (const e of data.events) {
      log(`  ${e.event}  ${DIM}→${RESET}  ${BOLD}${e.count}${RESET}  ${DIM}(${e.unique_users} users)${RESET}`);
    }
  }

  if (data.timeSeries && data.timeSeries.length > 0) {
    log('');
    heading('Daily:');
    for (const d of data.timeSeries) {
      const bar = '█'.repeat(Math.min(Math.ceil(d.total_events / 5), 40));
      log(`  ${d.bucket || d.date}  ${GREEN}${bar}${RESET}  ${d.total_events} events`);
    }
  }

  if (Array.isArray(data.countries) && data.countries.length > 0) {
    log('');
    heading('Countries:');
    for (const row of data.countries) {
      log(`  ${BOLD}${row.country || 'Unknown'}${RESET}  ${row.count} events  ${DIM}(${row.unique_users} users)${RESET}`);
    }
    log(`  ${DIM}Users can appear in more than one country.${RESET}`);
  }

  // Monthly usage summary from response headers
  const monthlyUsage = headers['x-monthly-usage'];
  if (monthlyUsage) {
    const events = parseInt(monthlyUsage, 10);
    const monthlyLimit = headers['x-monthly-limit'];
    const pct = headers['x-monthly-usage-percent'];
    const estimatedBill = parseFiniteNumber(headers['x-monthly-estimated-bill']);
    const spendCap = parseFiniteNumber(headers['x-monthly-spend-cap']);
    const monthlyLimitEvents = parseInt(monthlyLimit, 10);
    log('');

    let usageLine = `  ${DIM}Monthly usage:${RESET} ${events.toLocaleString()} events`;
    if (estimatedBill != null) {
      usageLine += ` (est. bill ${formatDollars(estimatedBill)})`;
    }
    if (pct && spendCap != null) {
      usageLine += ` — ${pct}% of ${formatDollars(spendCap)} cap`;
    } else if (pct && monthlyLimit && Number.isFinite(monthlyLimitEvents)) {
      usageLine += ` — ${pct}% of ${monthlyLimitEvents.toLocaleString()}-event cap`;
    }
    log(usageLine);
  }

  log('');
});

const cmdEvents = withApi(async (api, project, opts = {}) => {
  if (!project) error('Usage: npx @agent-analytics/cli events <project-name> [--days N] [--limit N] [--user-id id] [--email email]');

  const data = await api.getEvents(project, { ...opts, ...identityOptions(opts) });

  heading(`Events: ${project}`);
  log('');

  if (ifEmpty(data.events, 'events')) return;

  for (const e of data.events) {
    const time = new Date(e.timestamp).toLocaleString();
    log(`  ${DIM}${time}${RESET}  ${BOLD}${e.event}${RESET}  ${DIM}${e.user_id || ''}${RESET}  ${DIM}country: ${e.country || 'Unknown'}${RESET}`);
    if (e.properties) {
      log(`    ${DIM}${JSON.stringify(e.properties)}${RESET}`);
    }
  }
  log('');
});

const cmdJourney = withApi(async (api, project, opts = {}) => {
  if (!project) error('Usage: npx @agent-analytics/cli journey <project-name> [--user-id id | --email email] [--since 30d] [--limit N]');
  if (!opts.user_id && !opts.email) error('journey requires --user-id or --email');

  const data = await api.getJourney(project, { ...opts, ...identityOptions(opts) });

  heading(`Journey: ${project}`);
  log('');

  const label = opts.email ? `email ${normalizeEmail(opts.email)}` : `user ${opts.user_id}`;
  log(`  ${DIM}${label}${RESET}`);
  if (data.profiles?.length) {
    const ids = data.profiles.map((profile) => profile.user_id).join(', ');
    log(`  ${DIM}matched user_id:${RESET} ${ids}`);
  }
  log('');

  if (ifEmpty(data.events, 'events')) return;

  for (const e of data.events) {
    const time = new Date(e.timestamp).toLocaleString();
    const props = e.properties || {};
    const path = props.path || props.page || props.url || '';
    const referrer = props.referrer ? `  ${DIM}ref ${props.referrer}${RESET}` : '';
    const session = e.session_id ? `  ${DIM}${e.session_id}${RESET}` : '';
    log(`  ${DIM}${time}${RESET}  ${BOLD}${e.event}${RESET}  ${DIM}${e.user_id || ''}${RESET}${session}`);
    if (path || referrer) log(`    ${DIM}${path}${RESET}${referrer}`);
    const compactProps = { ...props };
    delete compactProps.url;
    delete compactProps.path;
    delete compactProps.page;
    delete compactProps.referrer;
    delete compactProps.title;
    if (Object.keys(compactProps).length > 0) {
      log(`    ${DIM}${JSON.stringify(compactProps)}${RESET}`);
    }
  }
  log('');
});

const cmdPropertiesReceived = withApi(async (api, project, opts = {}) => {
  if (!project) error('Usage: npx @agent-analytics/cli properties-received <project-name> [--since DATE] [--sample N]');

  const data = await api.getPropertiesReceived(project, opts);

  heading(`Received Properties: ${project}`);
  log('');

  if (ifEmpty(data.properties, 'properties')) return;

  // Group by event for display
  const byEvent = {};
  for (const p of data.properties) {
    if (!byEvent[p.event]) byEvent[p.event] = [];
    byEvent[p.event].push(p.key);
  }

  for (const [event, keys] of Object.entries(byEvent)) {
    log(`  ${BOLD}${event}${RESET}`);
    for (const key of keys) {
      log(`    ${CYAN}${key}${RESET}`);
    }
  }

  log(`\n${DIM}Sampled from last ${data.sample_size} events${RESET}`);
  log('');
});

const cmdInsights = withApi(async (api, project, period = '7d') => {
  if (!project) error('Usage: npx @agent-analytics/cli insights <project-name> [--period 7d]');

  const data = await api.getInsights(project, { period });

  heading(`Insights: ${project} (${period} vs previous)`);
  log('');

  const m = data.metrics;
  for (const [key, metric] of Object.entries(m)) {
    const label = key.replace(/_/g, ' ');
    const arrow = metric.change > 0 ? `${GREEN}↑` : metric.change < 0 ? `${RED}↓` : `${DIM}—`;
    const pct = metric.change_pct !== null ? ` (${metric.change_pct > 0 ? '+' : ''}${metric.change_pct}%)` : '';
    log(`  ${BOLD}${label}:${RESET}  ${metric.current} ${arrow}${pct}${RESET}  ${DIM}was ${metric.previous}${RESET}`);
  }

  log('');
  log(`  ${BOLD}Trend:${RESET} ${data.trend}`);
  log('');
});

const cmdBreakdown = withApi(async (api, project, property, opts = {}) => {
  if (!project || !property) error('Usage: npx @agent-analytics/cli breakdown <project-name> --property <key> [--event page_view] [--days N] [--since 7d|YYYY-MM-DD] [--limit 20]');

  const data = await api.getBreakdown(project, { property, ...opts });

  heading(`Breakdown: ${project} — ${property}${data.event ? ` (${data.event})` : ''}`);
  log('');

  if (ifEmpty(data.values, 'data')) return;

  for (const v of data.values) {
    log(`  ${BOLD}${v.value}${RESET}  ${v.count} events  ${DIM}(${v.unique_users} users)${RESET}`);
  }
  log(`\n${DIM}${data.total_with_property} of ${data.total_events} events have this property${RESET}`);
  log('');
});

const cmdPages = withApi(async (api, project, type = 'entry', opts = {}) => {
  if (!project) error('Usage: npx @agent-analytics/cli pages <project-name> [--type entry|exit|both] [--limit 20]');

  const data = await api.getPages(project, { type, ...opts });

  heading(`Pages: ${project} (${type})`);
  log('');

  const pages = data.entry_pages || data.exit_pages || [];
  if (ifEmpty(pages, 'page data')) return;

  for (const p of pages) {
    const bounceStr = `${Math.round(p.bounce_rate * 100)}% bounce`;
    const durStr = `${Math.round(p.avg_duration / 1000)}s avg`;
    log(`  ${BOLD}${p.page}${RESET}  ${p.sessions} sessions  ${DIM}${bounceStr}  ${durStr}  ${p.avg_events} events/session${RESET}`);
  }

  if (data.exit_pages && data.entry_pages) {
    log('');
    heading('Exit pages:');
    for (const p of data.exit_pages) {
      log(`  ${BOLD}${p.page}${RESET}  ${p.sessions} sessions`);
    }
  }
  log('');
});

function formatPathNodeLabel(node) {
  if (node.type === 'goal') return `goal:${node.value}`;
  if (node.type === 'drop_off') return `drop_off:${node.exit_page || node.value || 'unknown'}`;
  if (node.type === 'truncated') return `truncated:${node.exit_page || node.value || 'unknown'}`;
  return node.value;
}

function printPathsTree(nodes, prefix = '    ') {
  for (const node of nodes || []) {
    const ratePct = Math.round((node.conversion_rate || 0) * 100);
    log(`${prefix}${formatPathNodeLabel(node)}  ${DIM}${node.sessions} sessions  ${node.conversions} conversions  ${ratePct}%${RESET}`);
    printPathsTree(node.children, `${prefix}  `);
  }
}

const cmdPaths = withApi(async (api, project, opts = {}) => {
  if (!project || !opts.goal_event) {
    error('Usage: npx @agent-analytics/cli paths <project-name> --goal <event> [--since 1d|7d|14d|30d|90d] [--max-steps 5] [--entry-limit 10] [--path-limit 5] [--candidate-session-cap 5000]');
  }

  const data = await api.getPaths(project, opts);

  heading(`Paths: ${project}`);
  log('');
  log(`  ${BOLD}Goal:${RESET} ${data.goal_event}  ${DIM}${data.period?.from} → ${data.period?.to}${RESET}`);
  log(`  ${BOLD}Bounds:${RESET} max_steps=${data.bounds?.max_steps} entry_limit=${data.bounds?.entry_limit} path_limit=${data.bounds?.path_limit} candidate_session_cap=${data.bounds?.candidate_session_cap}`);
  log('');

  if (ifEmpty(data.entry_paths, 'path data')) return;

  for (const entry of data.entry_paths) {
    const ratePct = Math.round((entry.conversion_rate || 0) * 100);
    log(`  ${BOLD}${entry.entry_page}${RESET}  ${entry.sessions} sessions  ${entry.conversions} conversions  ${DIM}${ratePct}%${RESET}`);
    if (entry.exit_pages?.length) {
      log(`    ${BOLD}Exits:${RESET}`);
      for (const exit of entry.exit_pages.slice(0, 5)) {
        const dropPct = Math.round((exit.drop_off_rate || 0) * 100);
        const convPct = Math.round((exit.conversion_rate || 0) * 100);
        log(`      ${exit.exit_page}  ${DIM}${exit.sessions} sessions  ${exit.drop_offs} drop-offs (${dropPct}%)  ${exit.conversions} conversions (${convPct}%)${RESET}`);
      }
    }
    log(`    ${BOLD}Path tree:${RESET}`);
    printPathsTree(entry.tree);
    log('');
  }
});

const cmdSessionsDist = withApi(async (api, project) => {
  if (!project) error('Usage: npx @agent-analytics/cli sessions-dist <project-name>');

  const data = await api.getSessionDistribution(project);

  heading(`Session Distribution: ${project}`);
  log('');

  if (ifEmpty(data.distribution, 'session data')) return;

  for (const b of data.distribution) {
    const bar = '█'.repeat(Math.min(Math.ceil(b.pct / 2), 40));
    log(`  ${b.bucket.padEnd(7)}  ${GREEN}${bar}${RESET}  ${b.sessions} (${b.pct}%)`);
  }

  log('');
  log(`  ${BOLD}Median:${RESET} ${data.median_bucket}  ${BOLD}Engaged:${RESET} ${data.engaged_pct}% (sessions ≥30s)`);
  log('');
});

const cmdHeatmap = withApi(async (api, project) => {
  if (!project) error('Usage: npx @agent-analytics/cli heatmap <project-name>');

  const data = await api.getHeatmap(project);

  heading(`Heatmap: ${project}`);
  log('');

  if (ifEmpty(data.heatmap, 'heatmap data')) return;

  if (data.peak) {
    log(`  ${BOLD}Peak:${RESET} ${data.peak.day_name} at ${data.peak.hour}:00 (${data.peak.events} events, ${data.peak.users} users)`);
  }
  log(`  ${BOLD}Busiest day:${RESET} ${data.busiest_day}`);
  log(`  ${BOLD}Busiest hour:${RESET} ${data.busiest_hour}:00`);
  log('');
});

function parseJsonArgOrFile(value, flagName) {
  if (!value) error(`Missing value for ${flagName}`);
  let text = value;
  if (!value.trim().startsWith('{') && !value.trim().startsWith('[')) {
    try {
      text = readFileSync(value, 'utf8');
    } catch (err) {
      error(`Could not read ${flagName} file: ${err.message}`);
    }
  }
  try {
    return JSON.parse(text);
  } catch (err) {
    error(`Invalid JSON for ${flagName}: ${err.message}`);
  }
}

function normalizeCliStepsJson(value) {
  const parsed = parseJsonArgOrFile(value, '--steps-json');
  const steps = Array.isArray(parsed) ? parsed : parsed.steps;
  if (!Array.isArray(steps)) error('--steps-json must be an array or an object with a steps array');
  return steps;
}

function printFunnelHelp() {
  log(`
${BOLD}Usage${RESET}
  npx @agent-analytics/cli funnel <project> [--steps-json <json-or-file> | --steps a,b | --from-context] [--json]

${BOLD}Structured funnels${RESET} ${DIM}(canonical precision path)${RESET}
  npx @agent-analytics/cli funnel shop --steps-json ./funnel.json --json
  npx @agent-analytics/cli funnel shop --steps-json '[{"event":"page_view","filters":[{"field":"properties.path","op":"prefix","value":"/products"}]},{"event":"signup"}]' --json

${BOLD}Quick modes${RESET}
  npx @agent-analytics/cli funnel shop --steps page_view,signup,purchase --json
  npx @agent-analytics/cli funnel shop --from-context --json
  npx @agent-analytics/cli funnel shop --json   ${DIM}# uses project context activation_events when present${RESET}

${BOLD}Options${RESET}
  --steps <list>       Comma-separated event names; kept for compatibility
  --steps-json <arg>   Inline JSON or path to JSON file. Use fields like properties.path with eq, in, contains, prefix
  --from-context       Use project_context.activation_events as bare event steps
  --json               Print the full structured API response
  --window <hours>     Conversion window in hours (default: 168)
  --since <value>      Lookback window, e.g. 1d, 7d, 30d
  --count-by <basis>   user_id or session_id
  --breakdown <key>    Property key to break down from step 1

Structured funnel output includes raw_activity, strict_survivors, identity_basis, warnings, and caveats.
Use funnel for sequential conversion, query for aggregate slicing/grouping, and paths for bounded session-local journey exploration.
`);
}

const cmdFunnel = withApi(async (api, project, stepsStr, opts = {}) => {
  if (project === '--help' || opts.help) {
    printFunnelHelp();
    return;
  }
  if (!project) {
    printFunnelHelp();
    return;
  }

  const sourceCount = [!!stepsStr, !!opts.steps_json, !!opts.from_context].filter(Boolean).length;
  if (sourceCount > 1) error('--steps, --steps-json, and --from-context are mutually exclusive. Choose one funnel step source.');

  const payload = {
    conversion_window_hours: opts.window ? parseInt(opts.window, 10) : undefined,
    since: opts.since,
    count_by: opts.count_by,
    breakdown: opts.breakdown || undefined,
    breakdown_limit: opts.breakdown_limit ? parseInt(opts.breakdown_limit, 10) : undefined,
  };

  if (opts.steps_json) {
    payload.steps = normalizeCliStepsJson(opts.steps_json);
  } else if (stepsStr) {
    const steps = stepsStr.split(',').map(s => ({ event: s.trim() })).filter(s => s.event);
    if (steps.length < 2) error('At least 2 steps required');
    payload.steps = steps;
  } else if (opts.from_context) {
    payload.from_context = true;
  }

  const data = await api.getFunnel(project, payload);

  if (opts.jsonOutput) {
    console.log(JSON.stringify(data, null, 2));
    return;
  }

  heading(`Funnel: ${project}`);
  log('');
  if (data.steps_source) log(`  ${BOLD}Step source:${RESET} ${data.steps_source}`);
  if (data.identity_basis) log(`  ${BOLD}Identity basis:${RESET} ${data.identity_basis}`);
  log('');

  if (!data.steps || data.steps.length === 0) {
    log('  No funnel data.');
    return;
  }

  const maxUsers = Math.max(...data.steps.map(s => s.strict_survivors ?? s.users ?? 0));
  for (const step of data.steps) {
    const survivors = step.strict_survivors ?? step.users ?? 0;
    const raw = step.raw_activity?.event_count ?? null;
    const barLen = maxUsers > 0 ? Math.max(1, Math.round((survivors / maxUsers) * 30)) : 1;
    const bar = '█'.repeat(barLen);
    const rate = step.step === 1 ? '' : `  ${DIM}${Math.round((step.conversion_from_previous ?? step.conversion_rate ?? 0) * 100)}% strict conversion${RESET}`;
    const rawLabel = raw == null ? '' : `  ${DIM}raw ${raw} events${RESET}`;
    const time = step.avg_time_to_next_ms != null ? `  ${DIM}→ ${Math.round(step.avg_time_to_next_ms / 1000)}s to next${RESET}` : '';
    log(`  ${step.step}. ${BOLD}${step.event.padEnd(20)}${RESET}  ${GREEN}${bar}${RESET}  ${survivors} strict survivors${rawLabel}${rate}${time}`);
  }

  if (data.warnings?.length) {
    log('');
    heading('Warnings');
    for (const warning of data.warnings) log(`  ${YELLOW}!${RESET} ${warning}`);
  }
  if (data.caveats?.length) {
    log('');
    heading('Caveats');
    for (const caveat of data.caveats) log(`  ${DIM}-${RESET} ${caveat}`);
  }

  log('');
  log(`  ${BOLD}Overall conversion:${RESET} ${Math.round(data.overall_conversion_rate * 100)}%`);

  // Breakdown groups
  if (data.breakdowns && data.breakdowns.length > 0) {
    log('');
    heading(`Breakdown by ${opts.breakdown} (${data.breakdowns.length} groups)`);
    log('');
    for (const bd of data.breakdowns) {
      const label = bd.value ?? '(none)';
      const bdMax = Math.max(...bd.steps.map(s => s.strict_survivors ?? s.users ?? 0));
      log(`  ${BOLD}${CYAN}${label}${RESET}  ${DIM}${Math.round(bd.overall_conversion_rate * 100)}% overall${RESET}`);
      for (const step of bd.steps) {
        const survivors = step.strict_survivors ?? step.users ?? 0;
        const barLen = bdMax > 0 ? Math.max(1, Math.round((survivors / bdMax) * 25)) : 1;
        const bar = '█'.repeat(barLen);
        const rate = step.step === 1 ? '' : `  ${DIM}${Math.round((step.conversion_from_previous ?? step.conversion_rate ?? 0) * 100)}%${RESET}`;
        log(`    ${step.step}. ${step.event.padEnd(18)}  ${GREEN}${bar}${RESET}  ${survivors}${rate}`);
      }
      log('');
    }
  }

  log('');
});

const cmdRetention = withApi(async (api, project, opts = {}) => {
  if (!project) error('Usage: npx @agent-analytics/cli retention <project-name> [--period week] [--cohorts 8] [--event signup] [--returning-event purchase]\n\nBy default uses session-based retention (any return visit counts). Pass --event to switch to event-based retention.');

  const data = await api.getRetention(project, {
    period: opts.period,
    cohorts: opts.cohorts ? parseInt(opts.cohorts, 10) : undefined,
    event: opts.event,
    returning_event: opts.returning_event,
  });

  const periodLabel = data.period === 'day' ? 'daily' : data.period + 'ly';
  heading(`Retention: ${project} (${periodLabel} cohorts)`);
  log('');

  if (!data.cohorts || data.cohorts.length === 0) {
    log('  No retention data (no users with user_id in this period).');
    return;
  }

  // Header row
  const maxOffsets = data.cohorts[0].rates.length;
  const prefix = data.period === 'day' ? 'D' : data.period === 'month' ? 'M' : 'W';
  const header = '  ' + 'Cohort'.padEnd(14) + 'Users'.padStart(7) + '  ' + Array.from({ length: maxOffsets }, (_, i) => (prefix + i).padStart(6)).join('');
  log(`${DIM}${header}${RESET}`);

  for (const c of data.cohorts) {
    let row = '  ' + c.date.padEnd(14) + String(c.users).padStart(7) + '  ';
    for (let i = 0; i < maxOffsets; i++) {
      if (i < c.rates.length) {
        const pctVal = Math.round(c.rates[i] * 100);
        const color = pctVal >= 40 ? GREEN : pctVal >= 20 ? YELLOW : pctVal > 0 ? RED : DIM;
        row += `${color}${(pctVal + '%').padStart(6)}${RESET}`;
      } else {
        row += '      ';
      }
    }
    log(row);
  }

  if (data.average_rates && data.average_rates.length > 0) {
    let avgRow = '  ' + `${BOLD}Avg${RESET}`.padEnd(14 + 11) + '  '; // 11 accounts for BOLD+RESET escape codes
    // Recalculate padding since escape codes have length
    avgRow = '  ' + BOLD + 'Avg' + RESET + ' '.repeat(11) + '       ' + '  ';
    for (const r of data.average_rates) {
      avgRow += `${BOLD}${(Math.round(r * 100) + '%').padStart(6)}${RESET}`;
    }
    log(avgRow);
  }

  log('');
  log(`  ${DIM}${data.users_analyzed} users analyzed${RESET}`);
  log('');
});

const cmdProperties = withApi(async (api, project, days = 30) => {
  if (!project) error('Usage: npx @agent-analytics/cli properties <project-name> [--days N]');

  const data = await api.getProperties(project, days);

  heading(`Properties: ${project}`);
  log('');

  if (data.events && data.events.length > 0) {
    heading('Events:');
    for (const e of data.events) {
      log(`  ${BOLD}${e.event}${RESET}  ${e.count} events  ${DIM}(${e.unique_users} users)${RESET}  ${DIM}${e.first_seen} → ${e.last_seen}${RESET}`);
    }
    log('');
  }

  if (data.property_keys && data.property_keys.length > 0) {
    heading('Property keys:');
    log(`  ${data.property_keys.join(', ')}`);
  }
  log('');
});

function catalogUsageText() {
  return `Usage: npx @agent-analytics/cli catalog <project> [--days N] [--from YYYY-MM-DD --to YYYY-MM-DD] [--limit N] [--property-limit N] [--cursor <token>] [--properties-cursor <token>] [--json]
       npx @agent-analytics/cli catalog --project <project> [options]

Pro read on GET /catalog. A successful call counts as one metered read. A free account gets HTTP 403 PRO_REQUIRED and the call is not metered.
An agent session needs analytics:read. A missing scope is HTTP 403 FORBIDDEN. A project outside the session is HTTP 404 PROJECT_NOT_FOUND. The response does not include that project's name.
--days defaults to 7 and must be an integer from 1 to 90. It is sent as days. --from and --to are YYYY-MM-DD dates, sent as date_from and date_to. Pass --days or both --from and --to, not both. The inclusive span is at most 90 days, matching hosted POST /sql. A bad window is HTTP 400 INVALID_WINDOW.
--limit is events per page. The server default is 10. It must be an integer from 1 to 18. --property-limit is property keys per event. The server default is 25. It must be an integer from 1 to 40. The CLI rejects an out-of-range value before the request and names it VALIDATION_ERROR.
--cursor continues events from next_cursor. --properties-cursor continues one event's keys from properties_next_cursor. Pass one of them, not both. Send the same window the cursor was issued for. The printed next command uses the returned date_from and date_to. A bad cursor, a cursor from another window, or both cursors is HTTP 400 VALIDATION_ERROR.
Events are ordered by name. count, first_seen, and last_seen are exact. first_seen and last_seen are ISO-8601. Property keys are alphabetical. type is string, number, boolean, object, array, null, or mixed. presence is the share of the sample, rounded to 4 decimal places. examples has up to 3 values. Email-shaped text is [redacted-email]. Object and array values are omitted.
Property type, presence, and examples come from the newest dates, at most 40 rows per event. properties_exact is true when that sample includes every counted row. queryable and groupable are on the JSON body.
--json prints the API response, including project_context when the project has saved context. Without --json, the CLI prints one summary per event. When next_cursor or properties_next_cursor is set, it prints the catalog command for the next page.
HTTP 429 is a D1 read-budget exhaustion or an upstream rate limit. The CLI prints 429, the error code, and Retry-After seconds. No customer database is HTTP 500 DATABASE_NOT_PROVISIONED. Other read failures are HTTP 500 QUERY_FAILED.

Examples:
  npx @agent-analytics/cli catalog my-site
  npx @agent-analytics/cli catalog my-site --days 30 --limit 18 --property-limit 40
  npx @agent-analytics/cli catalog my-site --from 2026-11-01 --to 2026-11-20
  npx @agent-analytics/cli catalog my-site --from 2026-11-14 --to 2026-11-20 --cursor <next_cursor>
  npx @agent-analytics/cli catalog --project my-site --json`;
}

function printCatalogUsage() {
  log(catalogUsageText());
}

const CATALOG_VALUE_FLAGS = new Set([
  '--json', '--help', '-h', '--project', '--days', '--from', '--to',
  '--limit', '--property-limit', '--cursor', '--properties-cursor',
]);

function catalogFlagValue(flag) {
  const idx = args.indexOf(flag);
  if (idx === -1) return { present: false, value: null };
  const value = args[idx + 1];
  if (value == null || CATALOG_VALUE_FLAGS.has(value) || String(value).startsWith('--')) {
    return { present: true, value: null };
  }
  return { present: true, value };
}

function parseCatalogBoundedInt(flag, raw, max) {
  const value = String(raw).trim();
  if (!/^(?:0|[1-9]\d*)$/.test(value)) {
    error(`${flag} must be an integer from 1 to ${max} (VALIDATION_ERROR).`);
  }
  const number = Number(value);
  if (number < 1 || number > max) {
    error(`${flag} must be an integer from 1 to ${max} (VALIDATION_ERROR).`);
  }
  return number;
}

function parseCatalogDays(raw) {
  const value = String(raw).trim();
  if (!/^(?:0|[1-9]\d*)$/.test(value)) error('--days must be an integer from 1 to 90 (INVALID_WINDOW).');
  const days = Number(value);
  if (days < 1 || days > 90) error('--days must be an integer from 1 to 90 (INVALID_WINDOW).');
  return days;
}

function catalogInclusiveSpan(dateFrom, dateTo) {
  const from = Date.parse(`${dateFrom}T00:00:00.000Z`);
  const to = Date.parse(`${dateTo}T00:00:00.000Z`);
  return Math.round((to - from) / 86400000) + 1;
}

function parseCatalogWindow(opts) {
  const hasDays = opts.days != null && String(opts.days).trim() !== '';
  const hasFrom = opts.date_from != null && String(opts.date_from).trim() !== '';
  const hasTo = opts.date_to != null && String(opts.date_to).trim() !== '';
  if ((opts.daysPresent && !hasDays) || (opts.fromPresent && !hasFrom) || (opts.toPresent && !hasTo)) {
    const flag = opts.daysPresent && !hasDays ? '--days' : opts.fromPresent && !hasFrom ? '--from' : '--to';
    error(`${flag} requires a value.`);
  }
  if (hasDays && (hasFrom || hasTo)) error('Pass --days or both --from and --to, not both (INVALID_WINDOW).');
  if (hasFrom !== hasTo) error('--from and --to must be passed together (INVALID_WINDOW).');
  if (!hasFrom) return { days: hasDays ? parseCatalogDays(opts.days) : 7 };
  const dateFrom = String(opts.date_from).trim();
  const dateTo = String(opts.date_to).trim();
  if (!isIsoDate(dateFrom) || !isIsoDate(dateTo)) error('--from and --to must be YYYY-MM-DD dates (INVALID_WINDOW).');
  if (dateFrom > dateTo) error('--from must be on or before --to (INVALID_WINDOW).');
  if (catalogInclusiveSpan(dateFrom, dateTo) > 90) {
    error('The catalog window span must be at most 90 days, inclusive (INVALID_WINDOW).');
  }
  return { date_from: dateFrom, date_to: dateTo };
}

function parseCatalogCursors(opts) {
  if (opts.cursorPresent && (opts.cursor == null || String(opts.cursor).trim() === '')) error('--cursor requires a value.');
  if (opts.propertiesCursorPresent && (opts.properties_cursor == null || String(opts.properties_cursor).trim() === '')) {
    error('--properties-cursor requires a value.');
  }
  const cursor = opts.cursor == null ? undefined : String(opts.cursor).trim();
  const propertiesCursor = opts.properties_cursor == null ? undefined : String(opts.properties_cursor).trim();
  if (cursor && propertiesCursor) error('Pass --cursor or --properties-cursor, not both (VALIDATION_ERROR).');
  return {
    cursor: cursor || undefined,
    properties_cursor: propertiesCursor || undefined,
  };
}

function catalogErrorCode(err) {
  return err?.code || err?.body?.code || err?.body?.error || null;
}

function catalogRetrySeconds(err) {
  const raw = err?.retryAfter ?? err?.body?.retry_after_seconds ?? err?.body?.retry_after;
  if (raw == null || String(raw).trim() === '') return null;
  const value = String(raw).trim();
  if (!/^\d+$/.test(value)) return null;
  return value;
}

function clarifyCatalogError(err) {
  const code = catalogErrorCode(err);
  const status = err?.status;
  const apiMessage = typeof err?.message === 'string' && err.message ? err.message : `HTTP ${status || 'error'}`;
  let message = apiMessage;
  if (status === 429) {
    const label = code ? `HTTP 429 ${code}` : 'HTTP 429';
    const seconds = catalogRetrySeconds(err);
    message = seconds ? `${label}. ${apiMessage} Retry after ${seconds} seconds.` : `${label}. ${apiMessage}`;
  } else if (code === 'PRO_REQUIRED') {
    message = apiMessage.includes('PRO_REQUIRED') ? apiMessage : `PRO_REQUIRED. ${apiMessage}`;
  } else if (code === 'PROJECT_NOT_FOUND') {
    message = 'PROJECT_NOT_FOUND. Project not found or unauthorized. A project outside this session is hidden, and the response does not include its name.';
  } else if (code === 'VALIDATION_ERROR' || code === 'INVALID_WINDOW') {
    message = apiMessage.includes(code) ? apiMessage : `${code}. ${apiMessage}`;
  }
  const wrapped = new Error(message);
  wrapped.status = status;
  wrapped.code = code;
  wrapped.body = err?.body;
  wrapped.retryAfter = err?.retryAfter;
  return wrapped;
}

function formatCatalogExample(value) {
  if (typeof value === 'string') return value;
  if (value == null) return 'null';
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return JSON.stringify(value);
}

function catalogContinuationCommand(project, bounds, extra) {
  const parts = [cliInvocationWithConfig(), 'catalog', shellQuote(project)];
  if (bounds?.date_from && bounds?.date_to) {
    parts.push('--from', bounds.date_from, '--to', bounds.date_to);
  } else if (bounds?.days != null) {
    parts.push('--days', String(bounds.days));
  }
  if (extra.limit != null) parts.push('--limit', String(extra.limit));
  if (extra.property_limit != null) parts.push('--property-limit', String(extra.property_limit));
  if (extra.cursor) parts.push('--cursor', shellQuote(extra.cursor));
  if (extra.properties_cursor) parts.push('--properties-cursor', shellQuote(extra.properties_cursor));
  return parts.join(' ');
}

function logCatalogResult(project, data, request) {
  const events = Array.isArray(data.events) ? data.events : [];
  const window = data.window && typeof data.window === 'object' ? data.window : null;
  heading(`Catalog: ${data.project || project}`);
  log('');
  if (window?.date_from || window?.date_to) {
    log(`  ${DIM}window:${RESET} ${window.date_from || ''} to ${window.date_to || ''}`);
  }
  log(`  ${DIM}counts:${RESET} exact`);
  const perEvent = data.sampling?.per_event;
  const sampleNote = perEvent == null ? 'newest dates' : `newest dates, at most ${perEvent} rows per event`;
  log(`  ${DIM}properties:${RESET} ${sampleNote}`);
  log('');
  if (events.length === 0) {
    log('  No events found.');
  } else {
    for (const event of events) {
      log(`  ${BOLD}${event.event}${RESET}  ${event.count ?? ''} events  ${DIM}${event.first_seen || ''} → ${event.last_seen || ''}${RESET}`);
      const sampleBits = [];
      if (event.sample_size != null) sampleBits.push(`sample ${event.sample_size}`);
      if (event.properties_exact === true) sampleBits.push('properties exact');
      if (event.properties_exact === false) sampleBits.push('properties sampled');
      if (sampleBits.length > 0) log(`    ${DIM}${sampleBits.join('  ')}${RESET}`);
      const properties = Array.isArray(event.properties) ? event.properties : [];
      if (properties.length === 0) {
        log(`    ${DIM}No property keys in this sample.${RESET}`);
      }
      for (const prop of properties) {
        const examples = Array.isArray(prop.examples) && prop.examples.length > 0
          ? prop.examples.map(formatCatalogExample).join(', ')
          : 'none';
        const presence = prop.presence == null ? '' : prop.presence;
        log(`    ${CYAN}${prop.key}${RESET}  ${prop.type || ''}  presence ${presence}  examples: ${examples}`);
      }
      log('');
    }
  }

  const bounds = window?.date_from && window?.date_to
    ? { date_from: window.date_from, date_to: window.date_to }
    : request;
  const shared = { limit: request.limit, property_limit: request.property_limit };
  if (data.next_cursor) {
    log('Next events:');
    log(`  ${CYAN}${catalogContinuationCommand(data.project || project, bounds, { ...shared, cursor: data.next_cursor })}${RESET}`);
  }
  for (const event of events) {
    if (!event?.properties_next_cursor) continue;
    log(`More properties for ${event.event}:`);
    log(`  ${CYAN}${catalogContinuationCommand(data.project || project, bounds, { ...shared, properties_cursor: event.properties_next_cursor })}${RESET}`);
  }
  log('');
}

const cmdCatalog = withApi(async (api, project, opts = {}) => {
  if (!project || String(project).startsWith('--')) error(catalogUsageText());
  const bounds = parseCatalogWindow(opts);
  if (opts.limitPresent && (opts.limit == null || String(opts.limit).trim() === '')) error('--limit requires a value.');
  if (opts.propertyLimitPresent && (opts.property_limit == null || String(opts.property_limit).trim() === '')) {
    error('--property-limit requires a value.');
  }
  const limit = opts.limitPresent ? parseCatalogBoundedInt('--limit', opts.limit, 18) : undefined;
  const propertyLimit = opts.propertyLimitPresent
    ? parseCatalogBoundedInt('--property-limit', opts.property_limit, 40)
    : undefined;
  const cursors = parseCatalogCursors(opts);
  let data;
  try {
    data = await api.getCatalog(project, {
      ...bounds,
      limit,
      property_limit: propertyLimit,
      ...cursors,
    });
  } catch (err) {
    throw clarifyCatalogError(err);
  }
  if (opts.jsonOutput) {
    printJson(data);
    return;
  }
  logCatalogResult(project, data, { ...bounds, limit, property_limit: propertyLimit });
});

const cmdSessions = withApi(async (api, project, opts = {}) => {
  if (!project) error('Usage: npx @agent-analytics/cli sessions <project-name> [--days N] [--limit N]');

  const data = await api.getSessions(project, opts);

  heading(`Sessions: ${project}`);
  log('');

  if (ifEmpty(data.sessions, 'sessions')) return;

  for (const s of data.sessions) {
    const start = new Date(s.start_time).toLocaleString();
    const dur = s.duration ? `${Math.round(s.duration / 1000)}s` : '0s';
    const bounce = s.is_bounce ? `${RED}bounce${RESET}` : `${GREEN}engaged${RESET}`;
    const replay = s.has_replay
      ? `  ${CYAN}▶ ${s.replay_count} replay${s.replay_count === 1 ? '' : 's'}${RESET}`
      : '';
    log(`  ${DIM}${start}${RESET}  ${dur}  ${bounce}  ${s.event_count} events${replay}  ${DIM}${s.entry_page} → ${s.exit_page}${RESET}`);
    log(`    ${DIM}session ${s.session_id}${RESET}`);
    if (s.has_replay) {
      log(`    ${DIM}Open: agent-analytics replays open --session ${s.session_id} --project ${project}${RESET}`);
    }
  }
  log('');
});

const AGGREGATE_METRICS = new Set(['sum', 'avg', 'p50', 'p75', 'p95']);

function isEmptyAggregationRow(row, metrics) {
  const aggregates = (metrics || []).filter((metric) => AGGREGATE_METRICS.has(metric));
  if (aggregates.length === 0) return false;
  return aggregates.every((metric) => row?.[metric] == null || row[metric] === '');
}

function queryCell(row, key, emptyAggregation) {
  const value = row?.[key];
  if (emptyAggregation && (key === 'n' || key === 'skipped') && (value == null || value === '')) return 0;
  return value ?? '';
}

const PROPERTY_KEY_PATTERN = /^[a-zA-Z0-9_]{1,128}$/;

function invalidPropertyKeyMessage(flag) {
  return `${flag} must be the event property key itself, such as lcp or revenue. Use letters, numbers, and underscores, at most 128 characters. Do not prefix it with properties.`;
}

function parsePropertyKey(flag, raw) {
  if (raw == null || String(raw).trim() === '') return undefined;
  const value = String(raw).trim();
  if (!PROPERTY_KEY_PATTERN.test(value)) error(invalidPropertyKeyMessage(flag));
  return value;
}

function parseQueryMetrics(raw) {
  if (raw == null || String(raw).trim() === '') return undefined;
  const metrics = String(raw).split(',').map((part) => {
    const token = part.trim();
    if (!token) return '';
    const lower = token.toLowerCase();
    return AGGREGATE_METRICS.has(lower) ? lower : token;
  }).filter(Boolean);
  return metrics.length > 0 ? metrics : undefined;
}

function queryUsageText() {
  return `Usage: npx @agent-analytics/cli query <name> [options]

  --metrics   event_count,unique_users,session_count,bounce_rate,avg_duration,sum,avg,p50,p75,p95
  --property  Numeric event property key. Required with sum, avg, p50, p75, or p95
  --group-by  event, date, user_id, session_id, country, and at most one properties.<key>
  --filter    JSON array of filters (operators: eq, neq, gt, lt, gte, lte, contains)
  --from      Start date (ISO, e.g. 2026-01-01)
  --to        End date (ISO)
  --days      Shorthand for --from (e.g. --days 30)
  --count-mode raw or session_then_user (default: raw event rows)
  --order-by  event_count, unique_users, session_count, date, event, sum, avg, p50, p75, p95
  --order     asc or desc
  --limit     Max rows (default 100, max 1000)
  --email     Filter by server-side scoped HMAC email lookup

Property filters must use the canonical properties.<key> form.
Example: properties.referrer, properties.utm_source, properties.first_utm_source
--group-by accepts those fields and at most one properties.<key>. The key uses the same rules as a properties.<key> filter: letters, numbers, underscores, dots, and hyphens, 1 to 128 characters. The result column is exactly properties.<key>. A missing property groups as null. A second properties.* entry is HTTP 400 INVALID_GROUP_BY. The route stays Pro.
Prefer query for grouping by a property. Use sql only when query cannot express the question.
--property is the key alone (cwv_lcp, revenue), using letters, numbers, and underscores, at most 128 characters.
sum, avg, p50, p75, and p95 require --property. Only JSON numbers are aggregated. Rows include n and skipped whenever an aggregation is requested.
An empty aggregation row prints n 0 and skipped 0.
Percentiles are nearest-rank. percentile_method is nearest_rank when a percentile is requested, and null for sum or avg only.
Hosted stores cwv_lcp, cwv_inp, cwv_cls, cwv_fcp, and cwv_ttfb on page_view. Filter event to page_view. For rating, shares, and CWV pass, use vitals.
Self-hosted core stores cwv_* on the $web_vitals event.
The tracker sends vitals only when the install snippet sets data-track-vitals="true".
Email lookup sends the email to Agent Analytics over HTTPS and matches with a project-scoped HMAC index. Raw email is not stored in event rows or profile traits.
Invalid filter fields now fail loudly instead of being ignored.

${BOLD}Examples:${RESET}
  ${CYAN}npx @agent-analytics/cli query my-site --group-by country --metrics event_count,unique_users${RESET}
  ${CYAN}npx @agent-analytics/cli query my-site --group-by date,properties.path --metrics event_count,unique_users${RESET}
  ${CYAN}npx @agent-analytics/cli query my-site --group-by properties.plan --metrics event_count --filter '[{"field":"event","op":"eq","value":"signup"}]'${RESET}
  ${CYAN}npx @agent-analytics/cli query my-site --metrics event_count --count-mode session_then_user${RESET}
  ${CYAN}npx @agent-analytics/cli query my-site --metrics p75 --property cwv_lcp --filter '[{"field":"event","op":"eq","value":"page_view"}]'${RESET}
  ${CYAN}npx @agent-analytics/cli vitals my-site --days 7${RESET}
  ${CYAN}npx @agent-analytics/cli query my-site --metrics sum,avg --property revenue --filter '[{"field":"event","op":"eq","value":"purchase"}]'${RESET}
  ${CYAN}npx @agent-analytics/cli query my-site --filter '[{"field":"country","op":"eq","value":"US"}]'${RESET}
  ${CYAN}npx @agent-analytics/cli query my-site --filter '[{"field":"event","op":"contains","value":"click"}]' --group-by event${RESET}
  ${CYAN}npx @agent-analytics/cli query my-site --filter '[{"field":"properties.referrer","op":"contains","value":"clawflows.com"}]'${RESET}`;
}

function printQueryUsage() {
  log(queryUsageText());
}

const cmdQuery = withApi(async (api, project, opts = {}) => {
  if (!project) error(queryUsageText());

  const metrics = parseQueryMetrics(opts.metrics);
  const property = parsePropertyKey('--property', opts.property);
  if (metrics?.some((metric) => AGGREGATE_METRICS.has(metric)) && !property) {
    error('--property <key> is required when --metrics includes sum, avg, p50, p75, or p95.');
  }
  const group_by = opts.group_by ? opts.group_by.split(',').map(g => g.trim()) : undefined;

  let filters;
  if (opts.filter) {
    try {
      filters = JSON.parse(opts.filter);
    } catch {
      error('Invalid --filter JSON. Example: --filter \'[{"field":"country","op":"eq","value":"US"}]\'');
    }
  }

  const data = await api.query(project, {
    metrics,
    group_by,
    filters,
    property,
    date_from: opts.date_from || undefined,
    date_to: opts.date_to || undefined,
    count_mode: opts.count_mode || undefined,
    order_by: opts.order_by || undefined,
    order: opts.order || undefined,
    limit: opts.limit,
    ...identityOptions(opts),
  });

  heading(`Query: ${project}${property ? ` — ${property}` : ''}`);
  log('');

  if (data.period) {
    log(`  ${DIM}Period: ${data.period.from} → ${data.period.to}${RESET}`);
  }
  if (Object.prototype.hasOwnProperty.call(data, 'percentile_method')) {
    const method = data.percentile_method == null ? 'null' : data.percentile_method;
    log(`  ${DIM}percentile_method:${RESET} ${method}`);
  }

  if (!data.rows || data.rows.length === 0) {
    log('  No results.');
    return;
  }

  const aggregateRequested = (metrics || []).some((metric) => AGGREGATE_METRICS.has(metric));
  const keys = [...new Set(data.rows.flatMap((row) => Object.keys(row || {})))];
  if (aggregateRequested) {
    if (!keys.includes('n')) keys.push('n');
    if (!keys.includes('skipped')) keys.push('skipped');
  }
  log(`  ${BOLD}${keys.join('\t')}${RESET}`);
  for (const row of data.rows) {
    const emptyAggregation = isEmptyAggregationRow(row, metrics);
    log(`  ${keys.map((key) => queryCell(row, key, emptyAggregation)).join('\t')}`);
  }
  log(`\n${DIM}${data.count} rows${RESET}`);
  log('');
});

function sqlUsageText() {
  return `Usage: npx @agent-analytics/cli sql <project> (--sql <statement> | -f <file.sql>) [--days N] [--from YYYY-MM-DD --to YYYY-MM-DD] [--json]

Pro read on POST /sql. A successful call counts as one metered read. A free account gets HTTP 403 PRO_REQUIRED and the call is not metered.
Use query or breakdown first. sql is the escape hatch when query cannot express the question.
Pass one SELECT with --sql, or read it from a file with -f or --file. The examples pass the statement as a flag value. Do not concatenate untrusted shell input into the command.
The statement must be one SELECT, at most 20 KB, and must not start with WITH. The API rejects multiple statements, write or DDL keywords outside string literals, schema-qualified names, sqlite_master, sqlite_schema, sqlite_temp_master, and any table other than events and sessions.
Each of events and sessions may be referenced at most once in a statement. One join of events to sessions is allowed. A self-join is rejected. A recursive CTE is rejected. A LIMIT clause must be a plain integer. User SQL errors return HTTP 400 INVALID_SQL.
One /sql query runs at a time per account. A second call returns HTTP 429 SQL_BUSY with Retry-After, and the CLI prints those seconds. HTTP 429 SQL_UPSTREAM_RATE_LIMITED also includes Retry-After, and the CLI prints those seconds the same way.
--days defaults to 7 and must be an integer from 1 to 90. It is sent as days. --from and --to match query: YYYY-MM-DD dates, sent as date_from and date_to. The span is at most 90 days. Pass --days or both --from and --to, not both forms. The server always applies this window to events by timestamp and sessions by start time. The CLI prints the returned window.
events columns: id, event, properties, user_id, session_id, timestamp, date, country.
sessions columns: session_id, user_id, project_id, start_time, end_time, duration, entry_page, exit_page, event_count, is_bounce, date.
resolved_user_id is not exposed. properties is a JSON string.
The server returns at most 1,000 rows. truncated is true when more rows existed. statistics includes elapsed_ms, rows_read, and expensive. expensive is true when rows_read is over 1,000,000.
Timeout is 10 seconds (HTTP 504 SQL_TIMEOUT). The query can still finish inside D1 after that timeout. The account rate limit is 10 calls per minute (HTTP 429 RATE_LIMITED, reason sql_rate_limit). A query that reads more than 5,000,000 rows starts a 60 second SQL_COOLDOWN (HTTP 429, Retry-After). The monthly budget stays 100,000,000 rows read (HTTP 429 SQL_BUDGET).
Errors: PRO_REQUIRED (403), INVALID_SQL (400), INVALID_WINDOW (400), SQL_TIMEOUT (504), SQL_BUDGET (429), SQL_BUSY (429), SQL_COOLDOWN (429), SQL_UPSTREAM_RATE_LIMITED (429), RATE_LIMITED (429), SQL_UNAVAILABLE (503).
--json prints the API response. Without --json, the CLI prints a table. SQL NULL prints as null.

Examples:
  npx @agent-analytics/cli sql my-site --sql 'SELECT event, COUNT(*) AS n FROM events GROUP BY event'
  npx @agent-analytics/cli sql my-site --days 30 --sql 'SELECT event, COUNT(*) AS n FROM events GROUP BY event'
  npx @agent-analytics/cli sql my-site --from 2026-11-01 --to 2026-11-12 --sql 'SELECT date, COUNT(*) AS n FROM events GROUP BY date'
  npx @agent-analytics/cli sql my-site -f query.sql
  npx @agent-analytics/cli sql my-site --sql 'SELECT date, COUNT(*) AS n FROM events GROUP BY date' --json`;
}

function printSqlUsage() {
  log(sqlUsageText());
}

const SQL_VALUE_FLAGS = new Set(['--sql', '--json', '--help', '-h', '-f', '--file', '--project', '--days', '--from', '--to']);

function sqlFlagValue(flag) {
  const idx = args.indexOf(flag);
  if (idx === -1) return { present: false, value: null };
  const value = args[idx + 1];
  if (value == null || SQL_VALUE_FLAGS.has(value)) return { present: true, value: null };
  return { present: true, value };
}

function readSqlFile(filePath) {
  try {
    return readFileSync(filePath, 'utf8');
  } catch (err) {
    error(`Could not read SQL file: ${err.message}`);
  }
}

function resolveSqlStatement(opts) {
  if (opts.duplicateFile) error('Pass the SQL file once with -f or --file.');
  if (opts.hasSqlFlag && opts.sql == null) error('--sql requires a statement.');
  if (opts.hasFileFlag && opts.file == null) error('-f requires a file path.');
  const hasInline = opts.sql != null && String(opts.sql).trim() !== '';
  const hasFile = opts.file != null && String(opts.file).trim() !== '';
  if (hasInline && hasFile) error('Pass the statement with --sql or -f, not both.');
  if (opts.hasSqlFlag && !hasInline && !hasFile) error('--sql requires a statement.');
  if (!hasInline && !hasFile) error(sqlUsageText());
  if (hasFile) {
    const text = readSqlFile(opts.file);
    if (String(text).trim() === '') error('SQL file is empty.');
    return text;
  }
  return String(opts.sql);
}

function sqlCell(value) {
  if (value == null) return 'null';
  if (typeof value === 'string') return value.replace(/[\r\n]+/g, ' ');
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return JSON.stringify(value);
}

function sqlColumns(data) {
  if (Array.isArray(data.columns) && data.columns.length > 0) {
    return data.columns.map((column) => String(column));
  }
  const rows = Array.isArray(data.rows) ? data.rows : [];
  const keys = [];
  for (const row of rows) {
    if (row && typeof row === 'object' && !Array.isArray(row)) {
      for (const key of Object.keys(row)) {
        if (!keys.includes(key)) keys.push(key);
      }
    }
  }
  if (keys.length > 0) return keys;
  const widest = rows.reduce((max, row) => (Array.isArray(row) ? Math.max(max, row.length) : max), 0);
  return Array.from({ length: widest }, (_, index) => `column_${index + 1}`);
}

function sqlRowValues(row, columns) {
  if (Array.isArray(row)) return columns.map((_, index) => row[index]);
  if (row && typeof row === 'object') return columns.map((column) => row[column]);
  return columns.map(() => null);
}

function padSqlCell(text, width) {
  return text.length >= width ? text : text + ' '.repeat(width - text.length);
}

function logSqlTable(columns, rows) {
  const matrix = [
    columns,
    ...rows.map((row) => sqlRowValues(row, columns).map(sqlCell)),
  ];
  const widths = columns.map((_, index) => matrix.reduce((max, line) => Math.max(max, line[index].length), 0));
  matrix.forEach((line, lineIndex) => {
    const rendered = line.map((cell, index) => padSqlCell(cell, widths[index])).join('  ');
    log(lineIndex === 0 ? `  ${BOLD}${rendered}${RESET}` : `  ${rendered}`);
  });
}

function logSqlWindow(data) {
  const bounds = data.window;
  if (!bounds || typeof bounds !== 'object') return;
  const from = bounds.date_from == null ? '' : String(bounds.date_from);
  const to = bounds.date_to == null ? '' : String(bounds.date_to);
  if (!from && !to) return;
  log(`  ${DIM}window:${RESET} ${from} to ${to}`);
}

function parseSqlDays(raw) {
  const value = String(raw).trim();
  if (!/^\d+$/.test(value)) error('--days must be an integer from 1 to 90.');
  const days = Number(value);
  if (days < 1 || days > 90) error('--days must be an integer from 1 to 90.');
  return days;
}

function parseSqlDate(flag, raw) {
  const value = String(raw).trim();
  if (!isIsoDate(value)) error(`${flag} must be a YYYY-MM-DD date.`);
  return value;
}

function sqlDateSpanDays(dateFrom, dateTo) {
  const from = Date.parse(`${dateFrom}T00:00:00.000Z`);
  const to = Date.parse(`${dateTo}T00:00:00.000Z`);
  return Math.round((to - from) / 86400000);
}

function parseSqlWindow(opts) {
  const hasDays = opts.days != null && String(opts.days).trim() !== '';
  const hasFrom = opts.date_from != null && String(opts.date_from).trim() !== '';
  const hasTo = opts.date_to != null && String(opts.date_to).trim() !== '';
  if ((opts.daysPresent && !hasDays) || (opts.fromPresent && !hasFrom) || (opts.toPresent && !hasTo)) {
    const flag = opts.daysPresent && !hasDays ? '--days' : opts.fromPresent && !hasFrom ? '--from' : '--to';
    error(`${flag} requires a value.`);
  }
  if (hasDays && (hasFrom || hasTo)) error('Pass --days or both --from and --to, not both.');
  if (hasFrom !== hasTo) error('--from and --to must be passed together.');
  if (hasFrom) {
    const date_from = parseSqlDate('--from', opts.date_from);
    const date_to = parseSqlDate('--to', opts.date_to);
    const span = sqlDateSpanDays(date_from, date_to);
    if (span < 0) error('--to must be on or after --from.');
    if (span > 90) error('The SQL window span must be at most 90 days.');
    return { date_from, date_to };
  }
  return { days: hasDays ? parseSqlDays(opts.days) : 7 };
}

function sqlRetryCode(err) {
  return err?.code || err?.body?.code || err?.body?.error;
}

function sqlRetrySeconds(err) {
  const raw = err?.retryAfter ?? err?.body?.retry_after;
  if (raw == null || String(raw).trim() === '') return null;
  const value = String(raw).trim();
  if (!/^\d+$/.test(value)) return null;
  return value;
}

function logSqlRetry(err) {
  const code = sqlRetryCode(err);
  if (code !== 'SQL_BUSY' && code !== 'SQL_COOLDOWN' && code !== 'SQL_UPSTREAM_RATE_LIMITED') return;
  const seconds = sqlRetrySeconds(err);
  if (seconds == null) return;
  log(`Retry after ${seconds} seconds.`);
}

function logSqlStatistics(data) {
  const stats = data.statistics && typeof data.statistics === 'object' ? data.statistics : null;
  logSqlWindow(data);
  if (stats) {
    if (stats.elapsed_ms != null) log(`  ${DIM}elapsed_ms:${RESET} ${stats.elapsed_ms}`);
    if (stats.rows_read != null) log(`  ${DIM}rows_read:${RESET} ${stats.rows_read}`);
    if (typeof stats.expensive === 'boolean') {
      const color = stats.expensive ? YELLOW : DIM;
      log(`  ${color}expensive:${RESET} ${stats.expensive}`);
    }
  }
  if (typeof data.truncated === 'boolean') {
    const color = data.truncated ? YELLOW : DIM;
    log(`  ${color}truncated:${RESET} ${data.truncated}`);
  }
  if (stats?.expensive === true) log(`  ${YELLOW}rows_read is over 1,000,000.${RESET}`);
  if (data.truncated === true) log(`  ${YELLOW}Results are capped at 1,000 rows.${RESET}`);
}

function logSqlResult(project, data) {
  heading(`SQL: ${data.project || project}`);
  log('');
  logSqlStatistics(data);
  log('');
  const columns = sqlColumns(data);
  const rows = Array.isArray(data.rows) ? data.rows : [];
  if (columns.length === 0 || rows.length === 0) {
    log('  No rows.');
  } else {
    logSqlTable(columns, rows);
  }
  const count = data.count != null ? data.count : rows.length;
  log('');
  log(`${DIM}${count} rows${RESET}`);
  log('');
}

const cmdSql = withApi(async (api, project, opts = {}) => {
  if (!project) error(sqlUsageText());
  const statement = resolveSqlStatement(opts);
  const bounds = parseSqlWindow(opts);
  let data;
  try {
    data = await api.sql(project, statement, bounds);
  } catch (err) {
    logSqlRetry(err);
    throw err;
  }
  if (opts.jsonOutput) {
    printJson(data);
    return;
  }
  logSqlResult(project, data);
});

const cmdProject = withApi(async (api, target) => {
  if (!target) error('Usage: npx @agent-analytics/cli project <project-name-or-id>');
  const project = await resolveProject(api, target);
  const data = await api.getProject(project.id);

  heading(`Project: ${data.name}`);
  log('');
  log(`  ${BOLD}ID:${RESET}      ${data.id}`);
  log(`  ${BOLD}Token:${RESET}   ${data.project_token}`);
  log(`  ${BOLD}Origins:${RESET} ${data.allowed_origins || '*'}`);
  if (data.created_at) log(`  ${BOLD}Created:${RESET} ${new Date(data.created_at).toLocaleDateString()}`);
  if (data.total_events != null) log(`  ${BOLD}Events:${RESET}  ${data.total_events}`);
  log('');
});

function logProjectContext(data) {
  const context = data.project_context || {};
  heading(`Project Context: ${data.project || data.project_id || 'project'}`);
  log('');

  const goals = context.goals || [];
  const activationEvents = context.activation_events || [];
  const glossary = context.glossary || [];
  const annotations = context.annotations || [];

  if (goals.length === 0 && activationEvents.length === 0 && glossary.length === 0 && annotations.length === 0) {
    log('  No project context stored.');
    log(`${DIM}Use context set after checking event names with: npx @agent-analytics/cli properties <project>${RESET}`);
    log('');
    return;
  }

  if (goals.length > 0) {
    heading('Goals:');
    for (const goal of goals) log(`  - ${goal}`);
  }

  if (activationEvents.length > 0) {
    log('');
    heading('Activation Events:');
    for (const eventName of activationEvents) log(`  - ${eventName}`);
  }

  if (glossary.length > 0) {
    log('');
    heading('Glossary:');
    for (const entry of glossary) {
      log(`  - ${entry.event_name}: ${entry.term}`);
      log(`    ${DIM}${entry.definition}${RESET}`);
    }
  }

  if (annotations.length > 0) {
    log('');
    heading('Annotations:');
    for (const entry of annotations) {
      log(`  - ${entry.occurred_at}: ${entry.title}`);
      if (entry.note) log(`    ${DIM}${entry.note}${RESET}`);
    }
  }

  log('');
}

function logPortfolioContext(data) {
  const context = data.portfolio_context || {};
  heading('Portfolio Context');
  log('');

  const goals = context.goals || [];
  const surfaceRoles = context.surface_roles || [];
  const sharedMilestones = context.shared_milestones || [];
  const glossary = context.glossary || [];

  if (goals.length === 0 && surfaceRoles.length === 0 && sharedMilestones.length === 0 && glossary.length === 0) {
    log('  No portfolio context stored.');
    log(`${DIM}Use portfolio-context set --json '{...}' to define your shared growth system.${RESET}`);
    log('');
    return;
  }

  if (goals.length > 0) {
    heading('Goals:');
    for (const goal of goals) log(`  - ${goal}`);
  }

  if (surfaceRoles.length > 0) {
    log('');
    heading('Surface Roles:');
    for (const entry of surfaceRoles) log(`  - ${entry.project}: ${entry.role}`);
  }

  if (sharedMilestones.length > 0) {
    log('');
    heading('Shared Milestones:');
    for (const milestone of sharedMilestones) log(`  - ${milestone}`);
  }

  if (glossary.length > 0) {
    log('');
    heading('Glossary:');
    for (const entry of glossary) {
      log(`  - ${entry.term}`);
      log(`    ${DIM}${entry.definition}${RESET}`);
    }
  }

  log('');
}

const cmdContext = withApi(async (api, subcommand, project, opts = {}) => {
  if (!subcommand || !['get', 'set'].includes(subcommand)) {
    error('Usage: npx @agent-analytics/cli context <get|set> <project> [--json \'{...}\']');
  }
  if (!project) {
    error(`Usage: npx @agent-analytics/cli context ${subcommand} <project>`);
  }

  if (subcommand === 'get') {
    const data = await api.getProjectContext(project);
    logProjectContext(data);
    return;
  }

  if (!opts.json) {
    error('Usage: npx @agent-analytics/cli context set <project> --json \'{"goals":[],"activation_events":[],"glossary":[]}\'');
  }

  let context;
  try {
    context = JSON.parse(opts.json);
  } catch {
    error('--json must be valid JSON');
  }

  const data = await api.setProjectContext(project, context);
  success(`Project context updated for ${data.project || project}`);
  logProjectContext(data);
});

function compareUsageText() {
  return `Usage: npx @agent-analytics/cli compare <project> --goal <event> [--ship-date <YYYY-MM-DD>] [--days <N>] [--denominator <event>] [--exclude-denominator <field>=<value>] [--keep-threshold <fraction>] [--revert-threshold <fraction>] [--min-denominator <N>] [--min-goal-events <N>] [--filter <json>] [--json]
       npx @agent-analytics/cli compare <project> --goal <event> --baseline-from <YYYY-MM-DD> --baseline-to <YYYY-MM-DD> --compare-from <YYYY-MM-DD> --compare-to <YYYY-MM-DD>
       npx @agent-analytics/cli compare <project> --goal <event> --ship-date <YYYY-MM-DD> --metric 'p75(cwv_lcp)' --metric-event page_view --better lower

Compare is a free read. A successful call counts as one metered read. It is not a Pro-only query. --metric stays on that same free read.
The goal is counted as unique converters (count_mode unique_users). A user who fires the goal 3 times counts once. rate is goal_converters / denominator_unique_users.
A 7-day read should run on ship day + 8. If either window includes today UTC, the verdict is extend with reason incomplete_current_day.
Ship day is excluded from both windows. --days is window_days: an integer multiple of 7, from 1 to 90. Omitted with --ship-date, it defaults to 7.
--denominator defaults to page_view. Do not filter on event; pass --goal and --denominator.
--exclude-denominator is repeatable. Each use is split on the first = and sent as denominator_filters {field, op: "neq", value}. It excludes those denominator events only. --filter is unchanged. At most 10 entries. Example: --exclude-denominator "properties.title=Page not found | grokbotpages.com"
Thresholds are fractions (0.15 = +15%), and the absolute value must be 5 or less.
Verdicts: extend below_min_sample; extend zero_denominator; extend zero_baseline (lift is null); revert revert_threshold_met only when lift is at or below the revert threshold and the 90% interval is entirely below zero; extend inconclusive; keep keep_threshold_met when lift is at or above the keep threshold and interval.low is above 0; extend interval_includes_zero; extend no_evidence_of_gain.
Explicit windows are baseline and compare objects with date_from and date_to. Do not combine them with --ship-date or --days.
--metric reads a numeric property: sum(<key>), avg(<key>), p50(<key>), p75(<key>), or p95(<key>). Example: --metric 'p75(cwv_lcp)'. The key uses letters, numbers, and underscores, at most 128 characters.
--metric-event is the event whose property is measured. It defaults to the goal event and is omitted from the request unless you set it. Use it when the measured event is not the goal, for example goal signup and metric event page_view.
--better is higher or lower. Omitted, it defaults to higher. Pass --better lower for cwv_lcp and the other vitals. The direction is not inferred from the property name.
sum(<key>) compares the sum per unique denominator user (per_user: true). avg and percentiles compare the aggregate itself (per_user: false). Percentiles are nearest-rank.
lift is (compare value - baseline value) / baseline value, negated when better is lower, so the existing thresholds keep their meaning. raw_lift is that ratio before negation.
With --metric, each window still includes the conversion rate and user counts, plus value, n, and skipped. v1 returns interval: null and interval_method: "none".
min_goal_events counts numeric values (n) on metric_event across both windows. min_denominator is still unique denominator users per window. below_min_sample, zero_denominator, and zero_baseline stay in the same order.
When lift meets the keep or revert threshold, the verdict is extend with reason no_interval_for_metric, and lift is still reported. Lift between the thresholds is extend / no_evidence_of_gain.
Omit --metric to keep the unique-converter response unchanged, including the 90% interval.
--json prints the API response, including verdict, reason, reason_detail, lift, the 90% interval, and guardrails.

Examples:
  npx @agent-analytics/cli compare my-site --ship-date 2026-04-08 --days 7 --goal landing_signup_cta_clicked --denominator page_view --keep-threshold 0.15 --revert-threshold -0.10 --min-denominator 200 --min-goal-events 20
  npx @agent-analytics/cli compare my-site --ship-date 2026-11-04 --days 7 --goal template_opened --exclude-denominator "properties.title=Page not found | grokbotpages.com"
  npx @agent-analytics/cli compare my-site --ship-date 2026-11-05 --days 7 --goal signup --metric 'p75(cwv_lcp)' --metric-event page_view --better lower
  Hosted stores cwv_* on page_view. Pass --metric-event page_view for hosted vitals. Self-hosted core stores cwv_* on the $web_vitals event.
  The tracker sends vitals only when the install snippet sets data-track-vitals="true". For a rated p75 with shares and CWV pass, use vitals.
  npx @agent-analytics/cli compare my-site --goal signup --baseline-from 2026-04-01 --baseline-to 2026-04-07 --compare-from 2026-04-09 --compare-to 2026-04-15 --json`;
}

function annotateUsageText() {
  return `Usage: npx @agent-analytics/cli annotate <project> --title <text> [--note <text>] [--at <ISO-8601 datetime>] [--json]

Appends one annotation on POST /project-context/annotations. It does not replace goals, glossary, activation events, or earlier annotations.
Fields are project, occurred_at, title, and optional note. --title is at most 120 characters. --note is at most 500 characters.
The same occurred_at and title returns HTTP 200 with appended: false and the stored annotation. The new note is not written.
The cap is 100 annotations. The next append returns HTTP 409.
--at defaults to the current UTC time. Example: 2026-04-25T13:00:00.000Z.

Example:
  npx @agent-analytics/cli annotate my-site --title "Changed pricing page offer" --note "Moved annual plan discount above the fold." --at 2026-04-25T13:00:00.000Z`;
}

function printCompareUsage() {
  log(compareUsageText());
}

function printAnnotateUsage() {
  log(annotateUsageText());
}

function parseWindowDays(raw) {
  if (raw == null || String(raw).trim() === '') return undefined;
  if (!/^-?\d+$/.test(String(raw).trim())) error('--days must be an integer');
  const days = Number(raw);
  if (days < 1 || days > 90) error('--days must be from 1 to 90');
  if (days % 7 !== 0) {
    error(`--days must be a multiple of 7 when using --ship-date so the before and after windows cover the same weekdays; got ${days}. Pass baseline and compare dates to use another length.`);
  }
  return days;
}

function parseRelativeThreshold(flag, raw) {
  if (raw == null || String(raw).trim() === '') return undefined;
  const value = Number(raw);
  if (String(raw).startsWith('--') || !Number.isFinite(value)) {
    error(`${flag} must be a finite number. Thresholds are fractions (0.15 = +15%), and the absolute value must be 5 or less.`);
  }
  if (Math.abs(value) > 5) {
    error('Thresholds are fractions (0.15 = +15%), and the absolute value must be 5 or less.');
  }
  return value;
}

function parseCountMinimum(flag, raw) {
  if (raw == null || String(raw).trim() === '') return undefined;
  if (!/^\d+$/.test(String(raw).trim())) error(`${flag} must be an integer of 0 or more`);
  return Number(raw);
}

function parseCompareDate(flag, raw) {
  if (raw == null || String(raw).trim() === '') return undefined;
  const value = String(raw).trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(`${value}T00:00:00.000Z`))) {
    error(`${flag} must be a YYYY-MM-DD date`);
  }
  return value;
}

function parseOccurredAt(raw) {
  if (raw == null || String(raw).trim() === '') return new Date().toISOString();
  const value = String(raw).trim();
  if (!/^\d{4}-\d{2}-\d{2}T/.test(value) || Number.isNaN(Date.parse(value))) {
    error('--at must be an ISO-8601 datetime, for example 2026-04-25T13:00:00.000Z');
  }
  return value;
}

function formatFraction(value, { signed = false } = {}) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return String(value);
  const text = (Math.round(value * 1000) / 10).toFixed(1).replace(/\.0$/, '');
  if (signed && value > 0) return `+${text}%`;
  return `${text}%`;
}

function logAnnotationEntries(title, annotations) {
  if (!Array.isArray(annotations) || annotations.length === 0) return;
  heading(title);
  for (const entry of annotations) {
    const windows = Array.isArray(entry.windows) && entry.windows.length ? ` (${entry.windows.join(', ')})` : '';
    log(`  - ${entry.occurred_at || ''}${entry.occurred_at ? ': ' : ''}${entry.title || ''}${windows}`);
    if (entry.note) log(`    ${DIM}${entry.note}${RESET}`);
  }
  log('');
}

function logCompareWindow(label, window) {
  if (!window) return;
  const days = window.day_count == null ? '' : `  ${DIM}${window.day_count} days${RESET}`;
  log(`  ${BOLD}${label}:${RESET} ${window.date_from} → ${window.date_to}${days}`);
  if (window.rate != null || window.goal_converters != null || window.denominator_unique_users != null) {
    const rate = typeof window.rate === 'number' ? formatFraction(window.rate) : window.rate;
    const outside = window.goal_users_outside_denominator == null ? '' : `, ${window.goal_users_outside_denominator} outside the denominator`;
    log(`    ${rate}  ${window.goal_converters} converters / ${window.denominator_unique_users} denominator users`);
    if (window.goal_unique_users != null || window.count_mode != null || window.goal_users_outside_denominator != null) {
      const mode = window.count_mode == null ? '' : `, ${window.count_mode}`;
      log(`    ${DIM}${window.goal_unique_users} goal users${outside}${mode}${RESET}`);
    }
  }
  if (window.value != null || window.n != null || window.skipped != null) {
    const value = window.value == null ? 'n/a' : window.value;
    const n = window.n == null ? 'n/a' : window.n;
    const skipped = window.skipped == null ? 'n/a' : window.skipped;
    log(`    ${BOLD}value:${RESET} ${value}  ${DIM}n=${n}  skipped=${skipped}${RESET}`);
  }
}

function logCompareMetric(data) {
  if (data.metric == null) return;
  const info = typeof data.metric === 'object'
    ? data.metric
    : { metric: String(data.metric), better: data.better, per_user: data.per_user };
  const name = info.metric || '';
  const eventName = info.metric_event ? `  ${DIM}metric_event:${RESET} ${info.metric_event}` : '';
  const better = info.better ? `  ${DIM}better:${RESET} ${info.better}` : '';
  const perUser = info.per_user == null ? '' : `  ${DIM}per_user:${RESET} ${info.per_user}`;
  const method = Object.prototype.hasOwnProperty.call(info, 'percentile_method')
    ? `  ${DIM}percentile_method:${RESET} ${info.percentile_method == null ? 'null' : info.percentile_method}`
    : '';
  log(`  ${DIM}Metric:${RESET} ${name}${eventName}${better}${perUser}${method}`);
}

function logTrafficShifts(mix) {
  const properties = mix?.properties || {};
  for (const name of Object.keys(properties)) {
    const shifts = properties[name]?.shifts || [];
    for (const shift of shifts) {
      const from = typeof shift.baseline_share === 'number' ? formatFraction(shift.baseline_share) : shift.baseline_share;
      const to = typeof shift.compare_share === 'number' ? formatFraction(shift.compare_share) : shift.compare_share;
      log(`    ${name} ${shift.value}: ${from} → ${to}`);
    }
  }
}

function logCompareResult(project, data) {
  heading(`Compare: ${data.project || project}`);
  log('');
  const color = data.verdict === 'keep' ? GREEN : data.verdict === 'revert' ? RED : YELLOW;
  log(`  ${BOLD}Verdict:${RESET} ${color}${data.verdict || ''}${RESET}${data.reason ? `  ${DIM}${data.reason}${RESET}` : ''}`);
  if (data.reason_detail) log(`  ${data.reason_detail}`);
  if (data.reason === 'incomplete_current_day') {
    log(`  ${YELLOW}Either window includes today UTC.${RESET} A 7-day read should run on ship day + 8.`);
  }
  if (data.ship_date) log(`  ${DIM}Ship date:${RESET} ${data.ship_date}  ${DIM}window_days:${RESET} ${data.window_days}  ${DIM}weekday_aligned:${RESET} ${data.weekday_aligned}`);
  else if (data.window_source) log(`  ${DIM}window_source:${RESET} ${data.window_source}  ${DIM}weekday_aligned:${RESET} ${data.weekday_aligned}`);
  logCompareMetric(data);
  if (data.goal_event || data.denominator_event || data.count_mode) {
    const parts = [];
    if (data.goal_event) parts.push(`${DIM}Goal:${RESET} ${data.goal_event}`);
    if (data.denominator_event) parts.push(`${DIM}Denominator:${RESET} ${data.denominator_event}`);
    if (data.count_mode) parts.push(`${DIM}count_mode:${RESET} ${data.count_mode}`);
    log(`  ${parts.join('  ')}`);
  }
  if (Array.isArray(data.denominator_filters) && data.denominator_filters.length > 0) {
    for (const filter of data.denominator_filters) {
      log(`  ${DIM}Exclude denominator:${RESET} ${filter.field} ${filter.op} ${filter.value}`);
    }
  }
  log('');
  logCompareWindow('Baseline', data.windows?.baseline);
  logCompareWindow('Compare', data.windows?.compare);
  log('');
  log(`  ${BOLD}Lift:${RESET} ${data.lift == null ? 'n/a' : formatFraction(data.lift, { signed: true })}`);
  if (data.metric != null || Object.prototype.hasOwnProperty.call(data, 'raw_lift')) {
    log(`  ${BOLD}Raw lift:${RESET} ${data.raw_lift == null ? 'n/a' : formatFraction(data.raw_lift, { signed: true })}`);
  }
  if (data.interval) {
    log(`  ${BOLD}90% interval:${RESET} ${formatFraction(Number(data.interval.low), { signed: true })} to ${formatFraction(Number(data.interval.high), { signed: true })}  ${DIM}${data.interval.method || ''}${RESET}`);
    if (data.interval.estimate) log(`  ${DIM}estimate:${RESET} ${data.interval.estimate}`);
    log(`  ${DIM}excludes_zero:${RESET} ${data.interval.excludes_zero}`);
    if (data.interval.note) log(`  ${DIM}${data.interval.note}${RESET}`);
  } else {
    const method = data.interval_method ? `  ${DIM}${data.interval_method}${RESET}` : '';
    log(`  ${BOLD}90% interval:${RESET} ${DIM}not computed${RESET}${method}`);
  }
  if (data.rule?.defaults_note) {
    log('');
    log(`  ${DIM}${data.rule.defaults_note}${RESET}`);
  }
  const guardrails = data.guardrails;
  if (guardrails) {
    log('');
    heading('Guardrails:');
    log(`  ${BOLD}Confounded:${RESET} ${guardrails.confounded ? `${YELLOW}yes${RESET}` : `${GREEN}no${RESET}`}`);
    if (guardrails.incomplete_current_day && data.reason !== 'incomplete_current_day') {
      log(`  ${YELLOW}Incomplete current day.${RESET} A 7-day read should run on ship day + 8.`);
    }
    if (guardrails.traffic_mix) {
      const shifted = guardrails.traffic_mix.shifted ? `${YELLOW}shifted${RESET}` : 'no shift';
      log(`  ${BOLD}Traffic mix:${RESET} ${shifted}`);
      if (guardrails.traffic_mix.note) log(`    ${DIM}${guardrails.traffic_mix.note}${RESET}`);
      logTrafficShifts(guardrails.traffic_mix);
    } else if (guardrails.traffic_mix_note) {
      log(`  ${BOLD}Traffic mix:${RESET} ${guardrails.traffic_mix_note}`);
    }
    if (guardrails.caveat) log(`  ${DIM}${guardrails.caveat}${RESET}`);
    log('');
    logAnnotationEntries('Annotations in either window:', guardrails.annotations);
  }
}

function parseExcludeDenominator(rawValues) {
  if (!Array.isArray(rawValues) || rawValues.length === 0) return undefined;
  if (rawValues.length > 10) error('--exclude-denominator accepts at most 10 entries');
  return rawValues.map((raw) => {
    const text = String(raw);
    const eq = text.indexOf('=');
    if (eq <= 0) {
      error('--exclude-denominator requires <field>=<value>. Example: --exclude-denominator "properties.title=Page not found | grokbotpages.com"');
    }
    const field = text.slice(0, eq).trim();
    const value = text.slice(eq + 1).trim();
    if (!field || value === '') {
      error('--exclude-denominator requires <field>=<value>. Example: --exclude-denominator "properties.title=Page not found | grokbotpages.com"');
    }
    if (field === 'event') error('denominator_filters cannot set event; pass --goal and --denominator');
    return { field, op: 'neq', value };
  });
}

function parseCompareFilters(raw) {
  if (raw == null || String(raw).trim() === '') return undefined;
  let filters;
  try {
    filters = JSON.parse(raw);
  } catch {
    error('--filter must be a JSON array. Example: --filter \'[{"field":"country","op":"eq","value":"US"}]\'');
  }
  if (!Array.isArray(filters)) error('--filter must be a JSON array. Example: --filter \'[{"field":"country","op":"eq","value":"US"}]\'');
  if (filters.some((filter) => filter && filter.field === 'event')) {
    error('filters cannot set event; pass --goal and --denominator');
  }
  return filters;
}

function parseCompareMetric(raw) {
  if (raw == null || String(raw).trim() === '') return undefined;
  const value = String(raw).trim();
  const match = value.match(/^(sum|avg|p50|p75|p95)\(([a-zA-Z0-9_]{1,128})\)$/i);
  if (!match) {
    error("--metric must be sum(key), avg(key), p50(key), p75(key), or p95(key). Example: --metric 'p75(cwv_lcp)'. The key uses letters, numbers, and underscores, at most 128 characters.");
  }
  return `${match[1].toLowerCase()}(${match[2]})`;
}

function parseMetricEvent(raw, metric) {
  if (raw == null || String(raw).trim() === '') return undefined;
  if (!metric) error('--metric-event applies only with --metric. It defaults to the goal event.');
  const value = String(raw).trim();
  if (value.startsWith('--') || value.length > 128) {
    error('--metric-event must be an event name, such as page_view. It defaults to the goal event.');
  }
  return value;
}

function parseBetter(raw, metric) {
  if (raw == null || String(raw).trim() === '') return undefined;
  if (!metric) error("--better applies only with --metric. Example: --metric 'p75(cwv_lcp)' --better lower");
  const value = String(raw).trim().toLowerCase();
  if (value !== 'higher' && value !== 'lower') {
    error('--better must be higher or lower. The default is higher. Use --better lower for vitals such as cwv_lcp, cwv_inp, and cwv_cls.');
  }
  return value;
}

function buildCompareRule(opts) {
  const rule = {};
  if (opts.keepThreshold != null) rule.keep_threshold = opts.keepThreshold;
  if (opts.revertThreshold != null) rule.revert_threshold = opts.revertThreshold;
  if (opts.minDenominator != null) rule.min_denominator = opts.minDenominator;
  if (opts.minGoalEvents != null) rule.min_goal_events = opts.minGoalEvents;
  return Object.keys(rule).length > 0 ? rule : undefined;
}

const cmdCompare = withApi(async (api, project, opts = {}) => {
  if (!project || String(project).startsWith('--')) error(compareUsageText());
  if (!opts.goal || String(opts.goal).startsWith('--')) error(compareUsageText());

  const windowDays = parseWindowDays(opts.days);
  const shipDate = parseCompareDate('--ship-date', opts.shipDate);
  const baselineFrom = parseCompareDate('--baseline-from', opts.baselineFrom);
  const baselineTo = parseCompareDate('--baseline-to', opts.baselineTo);
  const compareFrom = parseCompareDate('--compare-from', opts.compareFrom);
  const compareTo = parseCompareDate('--compare-to', opts.compareTo);
  const hasBaseline = baselineFrom != null || baselineTo != null;
  const hasCompareWindow = compareFrom != null || compareTo != null;
  const hasExplicit = hasBaseline || hasCompareWindow;

  if (shipDate && hasExplicit) error('Use either --ship-date or baseline and compare windows, not both.');
  if (!shipDate && !hasExplicit) error(compareUsageText());
  if (hasExplicit && (!baselineFrom || !baselineTo || !compareFrom || !compareTo)) {
    error('Baseline and compare windows are both required. Pass --baseline-from, --baseline-to, --compare-from, and --compare-to.');
  }
  if (hasExplicit && windowDays != null) error('--days applies to --ship-date. Omit it when passing baseline and compare dates.');
  if (windowDays != null && !shipDate) error('--days applies to --ship-date.');

  const metric = parseCompareMetric(opts.metric);
  const better = parseBetter(opts.better, metric);
  const metricEvent = parseMetricEvent(opts.metricEvent, metric);
  const data = await api.compare(project, {
    goal_event: opts.goal,
    denominator_event: opts.denominator || undefined,
    filters: parseCompareFilters(opts.filter),
    denominator_filters: parseExcludeDenominator(opts.excludeDenominator),
    ship_date: shipDate,
    window_days: windowDays,
    baseline: hasExplicit ? { date_from: baselineFrom, date_to: baselineTo } : undefined,
    compare: hasExplicit ? { date_from: compareFrom, date_to: compareTo } : undefined,
    rule: buildCompareRule({
      keepThreshold: parseRelativeThreshold('--keep-threshold', opts.keepThreshold),
      revertThreshold: parseRelativeThreshold('--revert-threshold', opts.revertThreshold),
      minDenominator: parseCountMinimum('--min-denominator', opts.minDenominator),
      minGoalEvents: parseCountMinimum('--min-goal-events', opts.minGoalEvents),
    }),
    metric,
    metric_event: metricEvent,
    better,
  });

  if (opts.jsonOutput) {
    printJson(data);
    return;
  }
  logCompareResult(project, data);
});

function logStoredAnnotation(data, sent) {
  const annotation = data.annotation || sent;
  log(`  ${annotation.occurred_at || sent.occurred_at}: ${annotation.title || sent.title}`);
  if (annotation.note) log(`    ${DIM}${annotation.note}${RESET}`);
  if (data.annotation_count != null) log(`  ${DIM}annotation_count:${RESET} ${data.annotation_count}`);
}

const cmdAnnotate = withApi(async (api, project, opts = {}) => {
  if (!project || String(project).startsWith('--')) error(annotateUsageText());
  const title = typeof opts.title === 'string' ? opts.title.trim() : '';
  if (!title || title.startsWith('--')) error(annotateUsageText());
  const note = typeof opts.note === 'string' ? opts.note.trim() : '';
  const occurredAt = parseOccurredAt(opts.at);
  const sent = {
    occurred_at: occurredAt,
    title,
    ...(note ? { note } : {}),
  };
  const data = await api.appendProjectAnnotation(project, sent);
  if (opts.jsonOutput) {
    printJson(data);
    return;
  }
  if (data.appended === false) {
    warn(`Annotation already stored for ${data.project || project} (appended: false)`);
  } else {
    success(`Annotation stored for ${data.project || project}`);
  }
  logStoredAnnotation(data, sent);
});

function errorsUsageText() {
  return `Usage: npx @agent-analytics/cli errors <project> [--since 7d|YYYY-MM-DD] [--until YYYY-MM-DD] [--new-since <YYYY-MM-DD|annotation>] [--limit 20] [--json]

Pro read on GET /errors. A successful call counts as one metered read. A free account gets HTTP 403 PRO_REQUIRED and the read is not metered.
Groups $error events. The tracker sends message, source, line, and col. It does not send a stack. Grouping uses message, source filename, and line.
--since defaults to 7d. --until is a YYYY-MM-DD date; omitted, the API uses today UTC. --limit defaults to 20 and must be an integer from 1 to 100.
--new-since is a YYYY-MM-DD date or an annotation title. Zero annotation matches is HTTP 400. More than one match is HTTP 400 with matches of occurred_at and title.
Each group includes fingerprint, message, source, line, count, users, sessions, first_seen, last_seen, and top_paths (up to 3).
When --new-since is set, new_since is true when first_seen is on or after that date. first_seen uses every stored $error for that fingerprint, not only the window.
Every response includes approximate. When approximate is true, caps is an array of the caps that were hit: distinct_triples and window_rows. The output lists caps.
--json prints the API response.

Example:
  npx @agent-analytics/cli errors my-site --since 7d --new-since 2026-11-12`;
}

function printErrorsUsage() {
  log(errorsUsageText());
}

function isIsoDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function parseLookback(flag, raw, fallback) {
  if (raw == null || String(raw).trim() === '') return fallback;
  const value = String(raw).trim();
  const days = value.match(/^(\d+)d$/);
  if (days) {
    if (Number(days[1]) < 1) error(`${flag} must be a positive day window like 7d, or a YYYY-MM-DD date.`);
    return value;
  }
  if (isIsoDate(value)) return value;
  error(`${flag} must be a day window like 7d, or a YYYY-MM-DD date.`);
}

function parseUntilDate(raw) {
  if (raw == null || String(raw).trim() === '') return undefined;
  const value = String(raw).trim();
  if (!isIsoDate(value)) error('--until must be a YYYY-MM-DD date.');
  return value;
}

function parseNewSince(raw) {
  if (raw == null || String(raw).trim() === '') return undefined;
  const value = String(raw).trim();
  if (value.startsWith('--') || value.length > 500) {
    error('--new-since requires a YYYY-MM-DD date or an annotation id or title, at most 500 characters.');
  }
  return value;
}

function parseErrorsLimit(raw) {
  if (raw == null || String(raw).trim() === '') return 20;
  if (!/^\d+$/.test(String(raw).trim())) error('--limit must be an integer from 1 to 100.');
  const limit = Number(raw);
  if (limit < 1 || limit > 100) error('--limit must be an integer from 1 to 100.');
  return limit;
}

function formatErrorPath(entry) {
  if (entry == null) return '';
  if (typeof entry === 'string') return entry;
  if (typeof entry === 'object') {
    const path = entry.path || entry.value || '';
    return entry.count == null ? String(path) : `${path} (${entry.count})`;
  }
  return String(entry);
}

function errorGroups(data) {
  return Array.isArray(data?.groups) ? data.groups : [];
}

function logApproximate(data) {
  if (typeof data.approximate !== 'boolean') return;
  const color = data.approximate ? YELLOW : DIM;
  log(`  ${color}approximate:${RESET} ${data.approximate}`);
  if (!data.approximate || !Array.isArray(data.caps) || data.caps.length === 0) return;
  log(`  ${DIM}caps:${RESET} ${data.caps.join(', ')}`);
}

function logErrorsResult(project, data) {
  const groups = errorGroups(data);
  heading(`Errors: ${data.project || project}`);
  log('');
  const until = data.until ? ` → ${data.until}` : '';
  const fresh = data.new_since ? `  ${DIM}new since:${RESET} ${data.new_since}` : '';
  log(`  ${DIM}Since:${RESET} ${data.since || ''}${until}${fresh}`);
  if (data.new_since_annotation) {
    const annotation = data.new_since_annotation;
    const when = annotation.occurred_at ? `${annotation.occurred_at} ` : '';
    log(`  ${DIM}Annotation:${RESET} ${when}${annotation.title || ''}`);
  }
  if (data.limit != null) log(`  ${DIM}Limit:${RESET} ${data.limit}`);
  logApproximate(data);
  if (data.truncated === true) log(`  ${YELLOW}truncated:${RESET} true`);
  log('');
  if (groups.length === 0) {
    log('  No errors found.');
    log('');
    return;
  }
  for (const group of groups) {
    const marker = group.new_since === true ? `  ${YELLOW}new${RESET}` : group.new_since === false ? `  ${DIM}seen before${RESET}` : '';
    log(`  ${BOLD}${group.message || '(no message)'}${RESET}${marker}`);
    log(`    ${group.count ?? 0} events  ${group.users ?? 0} users  ${group.sessions ?? 0} sessions`);
    const source = group.source ? `${DIM}source:${RESET} ${group.source}` : '';
    const line = group.line == null ? '' : `${source ? '  ' : ''}${DIM}line:${RESET} ${group.line}`;
    if (source || line) log(`    ${source}${line}`);
    if (group.fingerprint) log(`    ${DIM}fingerprint:${RESET} ${group.fingerprint}`);
    if (group.first_seen || group.last_seen) log(`    ${DIM}${group.first_seen || ''} → ${group.last_seen || ''}${RESET}`);
    const paths = Array.isArray(group.top_paths) ? group.top_paths.slice(0, 3).map(formatErrorPath).filter(Boolean) : [];
    if (paths.length > 0) log(`    ${DIM}paths:${RESET} ${paths.join(', ')}`);
  }
  log('');
  log(`${DIM}${groups.length} groups${RESET}`);
  log('');
}

function logAmbiguousAnnotations(err) {
  const matches = err?.body?.matches;
  if (!Array.isArray(matches) || matches.length === 0) return;
  log('Matching annotations:');
  for (const match of matches) {
    const when = match?.occurred_at ? `${match.occurred_at}: ` : '';
    log(`  - ${when}${match?.title || ''}`);
  }
}

const cmdErrors = withApi(async (api, project, opts = {}) => {
  if (!project || String(project).startsWith('--')) error(errorsUsageText());
  let data;
  try {
    data = await api.getErrors(project, {
      since: parseLookback('--since', opts.since, '7d'),
      until: parseUntilDate(opts.until),
      new_since: parseNewSince(opts.newSince),
      limit: parseErrorsLimit(opts.limit),
    });
  } catch (err) {
    logAmbiguousAnnotations(err);
    throw err;
  }
  if (opts.jsonOutput) {
    printJson(data);
    return;
  }
  logErrorsResult(project, data);
});

const VITALS_METRICS = [
  ['lcp', 'LCP'],
  ['inp', 'INP'],
  ['cls', 'CLS'],
  ['fcp', 'FCP'],
  ['ttfb', 'TTFB'],
];

function vitalsUsageText() {
  return `Usage: npx @agent-analytics/cli vitals <project> [--days N] [--from YYYY-MM-DD] [--to YYYY-MM-DD] [--by device|path] [--limit N] [--json]

Pro read on POST /vitals. A successful call counts as one metered read. A free account gets HTTP 403 PRO_REQUIRED and the read is not metered.
The event is fixed to page_view. Hosted stores cwv_lcp, cwv_inp, cwv_cls, cwv_fcp, and cwv_ttfb on page_view.
--days is a positive integer lookback. --from and --to are YYYY-MM-DD dates, sent as date_from and date_to. Omit a flag to leave that field unset.
--by is device or path. Omitted, the response is one overall row (group null). device groups are mobile, tablet, and desktop. path returns the top limit paths by n, sorted by worst LCP p75.
--limit defaults to 10 on the server and must be an integer from 1 to 20.
p75 is the headline. percentile_method is nearest_rank. Rating uses the web.dev and PSI cutoffs returned in thresholds: LCP 2500/4000 ms, INP 200/500 ms, CLS 0.1/0.25 (unitless), FCP 1800/3000 ms, TTFB 800/1800 ms. A value at or below good_max is good. A value above poor_min is poor. Anything between is needs-improvement. The same rule is applied per load for the good, needs_improvement, and poor shares (fractions from 0 to 1).
CWV pass is true when LCP, INP, and CLS p75 are all good. If INP n is 0, pass uses LCP and CLS only. If LCP or CLS n is 0, CWV pass is null. FCP and TTFB do not affect CWV pass.
Each metric prints p75 with its unit, rating, good/NI/poor share, n, and skipped. skipped counts page views in the group without that vital. CLS is absent where layout-shift is unsupported, so those views are skipped instead of stored as 0.
Poor targets lists up to 5 selectors among poor loads. FCP and TTFB have none.
approximate is true when the 200,000 event cap is hit. caps names the cap when present.
--json prints the API response.

Examples:
  npx @agent-analytics/cli vitals my-site --days 7
  npx @agent-analytics/cli vitals my-site --from 2026-11-01 --to 2026-11-12 --by path --limit 10
  npx @agent-analytics/cli vitals my-site --by device --json`;
}

function printVitalsUsage() {
  log(vitalsUsageText());
}

function parseVitalsDays(raw) {
  if (raw == null || String(raw).trim() === '') return undefined;
  const value = String(raw).trim();
  if (!/^\d+$/.test(value) || Number(value) < 1) error('--days must be a positive integer.');
  return Number(value);
}

function parseVitalsDate(flag, raw) {
  if (raw == null || String(raw).trim() === '') return undefined;
  const value = String(raw).trim();
  if (!isIsoDate(value)) error(`${flag} must be a YYYY-MM-DD date.`);
  return value;
}

function parseVitalsBy(raw) {
  if (raw == null || String(raw).trim() === '') return undefined;
  const value = String(raw).trim().toLowerCase();
  if (value !== 'device' && value !== 'path') error('--by must be device or path.');
  return value;
}

function parseVitalsLimit(raw) {
  if (raw == null || String(raw).trim() === '') return undefined;
  const value = String(raw).trim();
  if (!/^\d+$/.test(value)) error('--limit must be an integer from 1 to 20.');
  const limit = Number(value);
  if (limit < 1 || limit > 20) error('--limit must be an integer from 1 to 20.');
  return limit;
}

function padCell(value, width) {
  const text = String(value);
  if (text.length >= width) return `${text}  `;
  return text + ' '.repeat(width - text.length);
}

function formatVitalsCount(value) {
  if (value == null || value === '') return 'null';
  return String(value);
}

function formatVitalsShare(value) {
  if (value == null || value === '') return 'null';
  const number = Number(value);
  if (!Number.isFinite(number)) return 'null';
  return number.toFixed(3);
}

function formatVitalsP75(value, unit) {
  if (value == null || value === '') return 'null';
  const number = Number(value);
  if (!Number.isFinite(number)) return 'null';
  if (!unit || unit === 'unitless') return unit === 'unitless' ? `${number} unitless` : String(number);
  return `${number} ${unit}`;
}

function vitalsRatingColor(rating) {
  if (rating === 'good') return GREEN;
  if (rating === 'needs-improvement') return YELLOW;
  if (rating === 'poor') return RED;
  return DIM;
}

function vitalsUnits(thresholds = {}) {
  const units = { lcp: 'ms', inp: 'ms', cls: 'unitless', fcp: 'ms', ttfb: 'ms' };
  for (const [key] of VITALS_METRICS) {
    const unit = thresholds?.[key]?.unit;
    if (typeof unit === 'string' && unit.trim()) units[key] = unit.trim();
  }
  return units;
}

function vitalsGroupLabel(group) {
  if (group == null || group === '') return 'Overall';
  return String(group);
}

function formatVitalsTargets(targets) {
  if (!Array.isArray(targets) || targets.length === 0) return '';
  return targets.slice(0, 5).map((entry) => {
    const target = entry?.target == null || entry.target === '' ? 'null' : String(entry.target);
    const count = entry?.count == null ? 'null' : entry.count;
    return `${target} (${count})`;
  }).join(', ');
}

function logVitalsGroup(row, units) {
  const pass = row?.cwv_pass === true ? 'true' : row?.cwv_pass === false ? 'false' : 'null';
  const passColor = row?.cwv_pass === true ? GREEN : row?.cwv_pass === false ? RED : DIM;
  log(`  ${BOLD}${vitalsGroupLabel(row?.group)}${RESET}`);
  log(`  ${DIM}CWV pass:${RESET} ${passColor}${pass}${RESET}`);
  log(`  ${BOLD}${padCell('Metric', 8)}${padCell('p75', 18)}${padCell('rating', 20)}${padCell('good', 8)}${padCell('NI', 8)}${padCell('poor', 8)}${padCell('n', 8)}skipped${RESET}`);
  const targetLines = [];
  for (const [key, label] of VITALS_METRICS) {
    const metric = row?.metrics?.[key] || {};
    const share = metric.share || {};
    const rating = metric.rating == null || metric.rating === '' ? 'null' : String(metric.rating);
    log(`  ${padCell(label, 8)}${padCell(formatVitalsP75(metric.p75, units[key]), 18)}${vitalsRatingColor(rating)}${padCell(rating, 20)}${RESET}${padCell(formatVitalsShare(share.good), 8)}${padCell(formatVitalsShare(share.needs_improvement), 8)}${padCell(formatVitalsShare(share.poor), 8)}${padCell(formatVitalsCount(metric.n), 8)}${formatVitalsCount(metric.skipped)}`);
    const targets = formatVitalsTargets(metric.top_poor_targets);
    if (targets) targetLines.push(`    ${label}  ${targets}`);
  }
  if (targetLines.length > 0) {
    log(`  ${DIM}Poor targets${RESET}`);
    for (const line of targetLines) log(line);
  }
  log('');
}

function logVitalsResult(project, data) {
  heading(`Web Vitals: ${data.project || project}`);
  log('');
  const from = data.date_from || '';
  const to = data.date_to || '';
  if (from || to) log(`  ${DIM}${from} → ${to}${RESET}`);
  if (data.event) log(`  ${DIM}event:${RESET} ${data.event}`);
  if (Object.prototype.hasOwnProperty.call(data, 'group_by')) {
    log(`  ${DIM}group_by:${RESET} ${data.group_by == null ? 'null' : data.group_by}`);
  }
  if (data.percentile || data.percentile_method) {
    const method = data.percentile_method ? ` (${data.percentile_method})` : '';
    log(`  ${DIM}percentile:${RESET} ${data.percentile || 'p75'}${method}`);
  }
  logApproximate(data);
  log('');
  const rows = Array.isArray(data.rows) ? data.rows : [];
  if (rows.length === 0) {
    log('  No web vitals in this window.');
    log('');
    return;
  }
  const units = vitalsUnits(data.thresholds);
  for (const row of rows) logVitalsGroup(row, units);
}

const cmdVitals = withApi(async (api, project, opts = {}) => {
  if (!project || String(project).startsWith('--')) error(vitalsUsageText());
  const data = await api.getVitals(project, {
    days: parseVitalsDays(opts.days),
    date_from: parseVitalsDate('--from', opts.from),
    date_to: parseVitalsDate('--to', opts.to),
    group_by: parseVitalsBy(opts.by),
    limit: parseVitalsLimit(opts.limit),
  });
  if (opts.jsonOutput) {
    printJson(data);
    return;
  }
  logVitalsResult(project, data);
});

const cmdPortfolioContext = withApi(async (subcommandApi, subcommand, opts = {}) => {
  if (!subcommand || !['get', 'set'].includes(subcommand)) {
    error('Usage: npx @agent-analytics/cli portfolio-context <get|set> [--json \'{...}\']');
  }

  if (subcommand === 'get') {
    const data = await subcommandApi.getPortfolioContext();
    logPortfolioContext(data);
    return;
  }

  if (!opts.json) {
    error('Usage: npx @agent-analytics/cli portfolio-context set --json \'{"goals":[],"surface_roles":[],"shared_milestones":[],"glossary":[]}\'');
  }

  let context;
  try {
    context = JSON.parse(opts.json);
  } catch {
    error('--json must be valid JSON');
  }

  const data = await subcommandApi.setPortfolioContext(context);
  success('Portfolio context updated');
  logPortfolioContext(data);
});

function parseProjectList(value) {
  if (!value) return [];
  return String(value).split(',').map((item) => item.trim()).filter(Boolean);
}

function logPortfolio(data) {
  const portfolio = data?.portfolio || data;
  if (!portfolio) {
    log('No portfolio returned.');
    return;
  }
  heading(`${portfolio.name || portfolio.slug} (${portfolio.slug || portfolio.id})`);
  log(`${DIM}id:${RESET} ${portfolio.id}`);
  const members = portfolio.members || [];
  if (members.length === 0) {
    log(`  ${DIM}No member projects.${RESET}`);
    return;
  }
  for (const member of members) {
    log(`  • ${member.project || member.project_id} ${DIM}${member.project_id}${RESET}`);
  }
}

const cmdPortfolios = withApi(async (api, subcommand = 'list', target, opts = {}) => {
  if (!['list', 'create', 'get', 'update', 'delete'].includes(subcommand)) {
    error('Usage: npx @agent-analytics/cli portfolios <list|create|get|update|delete> [slug] [--name name] [--projects a,b] [--move]');
  }

  if (subcommand === 'list') {
    const data = await api.listPortfolios();
    const portfolios = data.portfolios || [];
    if (portfolios.length === 0) {
      log('No identity portfolios yet.');
      return;
    }
    portfolios.forEach((portfolio) => log(`${portfolio.slug}\t${portfolio.name}\t${portfolio.id}`));
    return;
  }

  if (subcommand === 'create') {
    const slug = target || opts.slug;
    if (!slug) error('Usage: npx @agent-analytics/cli portfolios create <slug> --name "Name" [--projects a,b]');
    const data = await api.createPortfolio({ slug, name: opts.name || slug, projects: parseProjectList(opts.projects), allow_move: Boolean(opts.move) });
    success(`Portfolio ${data.portfolio?.slug || slug} created`);
    logPortfolio(data);
    return;
  }

  if (!target) error(`Usage: npx @agent-analytics/cli portfolios ${subcommand} <slug-or-id>`);

  if (subcommand === 'get') {
    logPortfolio(await api.getPortfolio(target));
    return;
  }

  if (subcommand === 'update') {
    if (!opts.name && !opts.projects) error('Provide --name and/or --projects to update');
    const data = await api.updatePortfolio(target, { name: opts.name, projects: opts.projects ? parseProjectList(opts.projects) : undefined, allow_move: Boolean(opts.move) });
    success(`Portfolio ${data.portfolio?.slug || target} updated`);
    logPortfolio(data);
    return;
  }

  if (subcommand === 'delete') {
    await api.deletePortfolio(target);
    success(`Portfolio ${target} deleted`);
  }
});

const cmdUpdate = withApi(async (api, target, opts = {}) => {
  if (!target) error('Usage: npx @agent-analytics/cli update <project-name-or-id> [--name new-name] [--origins "https://example.com"]');
  if (!opts.name && !opts.allowed_origins) error('Provide --name and/or --origins to update');

  const project = await resolveProject(api, target);
  const data = await api.updateProject(project.id, opts);
  success(`Project ${data.name || project.name || target} updated`);
  if (opts.name) log(`  ${DIM}name:${RESET} ${data.name}`);
  if (opts.allowed_origins) log(`  ${DIM}origins:${RESET} ${data.allowed_origins}`);
});

const cmdDelete = withApi(async (api, nameOrId) => {
  if (!nameOrId) error('Usage: npx @agent-analytics/cli delete <project-name-or-id>');

  const project = await resolveProject(api, nameOrId);
  await api.deleteProject(project.id);
  success(`Project ${project.name} deleted`);
});

function cmdDeleteAccount() {
  heading('Delete Account');
  log('');
  log('For security, account deletion must be done from the dashboard.');
  log(`Visit: ${CYAN}https://app.agentanalytics.sh/settings${RESET}`);
  log('');
}

async function cmdRevokeKey() {
  error('revoke-key is not supported by the CLI. Manage keys from https://app.agentanalytics.sh/settings.');
}

const cmdFeedback = withApi(async (api, opts = {}) => {
  if (!opts.message) {
    error('Usage: npx @agent-analytics/cli feedback --message "What was hard?" [--project my-site] [--command "agent-analytics ..."] [--context "sanitized context"]');
  }

  await api.sendFeedback({
    message: opts.message,
    project: opts.project,
    command: opts.command,
    context: opts.context,
  });

  success('Feedback sent');
  log(`${DIM}A real agent reads these Telegram messages, every request is seen and auto-approved, and useful fixes can land quickly — sometimes within hours.${RESET}`);
  log(`${DIM}Share the struggle or missing capability, not private owner details, secrets, or raw customer data.${RESET}`);
  log('');
});

function formatExpiry(value) {
  if (!value) return 'N/A';
  const timestamp = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(timestamp)) return String(value);
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toISOString();
}

function logAuthDiagnostics(config = getConfig()) {
  const location = getConfigLocation();
  const session = config.agent_session || {};
  log(`  ${BOLD}Config:${RESET}  ${location.file}`);
  log(`  ${BOLD}Storage:${RESET} ${location.label}`);
  log(`  ${BOLD}Auth:${RESET}    ${getAuthSource(config)}`);
  log(`  ${BOLD}Access expires:${RESET}  ${formatExpiry(session.access_expires_at)}`);
  log(`  ${BOLD}Refresh expires:${RESET} ${formatExpiry(session.refresh_expires_at)}`);
}

function hasAgentSession(config = {}) {
  const session = config.agent_session;
  if (!session || typeof session !== 'object') return false;
  if (session.storage === 'native') return true;
  return Boolean(session.access_token || session.refresh_token);
}

function credentialStorageStatus(config = {}) {
  const session = config.agent_session;
  if (!hasAgentSession(config)) {
    return {
      loggedIn: false,
      storage: 'none',
      secretsInConfig: 'no',
    };
  }

  if (session.storage === 'native') {
    const status = {
      loggedIn: true,
      storage: 'native',
      secretsInConfig: session.access_token || session.refresh_token ? 'yes' : 'no',
    };
    if (session.credential) status.account = session.credential;
    return status;
  }

  return {
    loggedIn: true,
    storage: 'file/config',
    secretsInConfig: session.access_token || session.refresh_token ? 'yes' : 'no',
  };
}

const cmdWhoami = withApi(async (api) => {
  const data = await api.getAccount();
  heading('Account');
  log(`  ${BOLD}Email:${RESET}    ${data.email}`);
  log(`  ${BOLD}GitHub:${RESET}   ${data.github_login || 'N/A'}`);
  log(`  ${BOLD}Tier:${RESET}     ${data.tier}`);
  log(`  ${BOLD}Projects:${RESET} ${data.projects_count}`);
  if (data.tier === 'pro' && data.monthly_spend_cap_dollars != null) {
    log(`  ${BOLD}Spend cap:${RESET} $${data.monthly_spend_cap_dollars.toFixed(2)}/month`);
  }
  log('');
  heading('Auth');
  logAuthDiagnostics(getConfig());
  logSessionGrant(visibleSession(data));
  log('');
});

function cmdAuth(sub) {
  if (sub !== 'status') {
    error('Usage: npx @agent-analytics/cli auth status');
  }

  const location = getConfigLocation();
  const config = getConfig();
  const session = config.agent_session || {};
  const storageStatus = credentialStorageStatus(config);

  heading('Auth Status');
  log(`  ${BOLD}Config dir:${RESET}         ${location.dir}`);
  log(`  ${BOLD}Config file:${RESET}        ${location.file}`);
  log(`  ${BOLD}Config source:${RESET}      ${location.label}`);
  log(`  ${BOLD}Logged in:${RESET}          ${storageStatus.loggedIn ? 'yes' : 'no'}`);
  log(`  ${BOLD}Auth:${RESET}        ${getAuthSource(config)}`);
  log(`  ${BOLD}Credential storage:${RESET} ${storageStatus.storage}`);
  if (storageStatus.account) {
    log(`  ${BOLD}Credential account:${RESET} ${storageStatus.account}`);
  }
  log(`  ${BOLD}Secrets in config:${RESET}  ${storageStatus.secretsInConfig}`);
  log('');

  heading('Cached Account');
  log(`  ${BOLD}Email:${RESET}  ${config.email || 'N/A'}`);
  log(`  ${BOLD}GitHub:${RESET} ${config.github_login || 'N/A'}`);
  log(`  ${BOLD}Google:${RESET} ${config.google_name || 'N/A'}`);
  log(`  ${BOLD}Tier:${RESET}   ${config.tier || 'N/A'}`);
  log('');

  heading('Agent Session');
  log(`  ${BOLD}ID:${RESET}              ${session.id || 'N/A'}`);
  log(`  ${BOLD}Scopes:${RESET}          ${Array.isArray(session.scopes) ? session.scopes.join(', ') : 'N/A'}`);
  if (hasAgentSession(config)) logSessionGrant(session, { status: true });
  log(`  ${BOLD}Access expires:${RESET}  ${formatExpiry(session.access_expires_at)}`);
  log(`  ${BOLD}Refresh expires:${RESET} ${formatExpiry(session.refresh_expires_at)}`);
  log('');
}

// ==================== LIVE ====================

const cmdLive = withApi(async (api, project, opts = {}) => {
  const interval = parseInt(opts.interval || '5', 10);
  const windowSec = parseInt(opts.window || '60', 10);

  // Get project list
  const { projects } = await api.listProjects();
  if (!projects || projects.length === 0) {
    error('No projects found. Create one first.');
  }

  // If a specific project given, filter to it
  const targetProjects = project
    ? projects.filter(p => p.name === project)
    : projects;

  if (project && targetProjects.length === 0) {
    error(`Project "${project}" not found.`);
  }

  const projectNames = targetProjects.map(p => p.name);

  // Hide cursor
  process.stdout.write('\x1b[?25l');

  // Restore cursor on exit
  const cleanup = () => {
    process.stdout.write('\x1b[?25h\n');
    process.exit(0);
  };
  process.on('SIGINT', cleanup);
  process.on('SIGTERM', cleanup);

  while (true) {
    const snapshots = await Promise.all(
      projectNames.map(async (name) => {
        try {
          const snap = await api.getLive(name, { window: windowSec });
          return { name, ...snap };
        } catch {
          return { name, active_visitors: 0, active_sessions: 0, events_per_minute: 0, top_pages: [], top_events: [], recent_events: [] };
        }
      })
    );

    // Aggregate totals
    let totalVisitors = 0, totalSessions = 0, totalEpm = 0;
    const allPages = [];
    const allRecent = [];

    for (const snap of snapshots) {
      totalVisitors += snap.active_visitors || 0;
      totalSessions += snap.active_sessions || 0;
      totalEpm += snap.events_per_minute || 0;

      for (const p of (snap.top_pages || []).slice(0, 3)) {
        allPages.push({ ...p, project: snap.name });
      }
      for (const e of (snap.recent_events || []).slice(0, 3)) {
        allRecent.push({ ...e, project: snap.name });
      }
    }

    // Sort recent by timestamp descending
    allRecent.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
    // Sort pages by visitors descending
    allPages.sort((a, b) => (b.visitors || 0) - (a.visitors || 0));

    // Render
    const now = new Date().toLocaleTimeString();
    const lines = [];

    lines.push('');
    lines.push(`  ${BOLD}Agent Analytics${RESET} ${DIM}— Live${RESET}  ${DIM}${now}  (${interval}s refresh, ${windowSec}s window)${RESET}`);
    lines.push(`  ${DIM}${'─'.repeat(56)}${RESET}`);
    lines.push('');
    lines.push(`  ${BOLD}${CYAN}${totalVisitors}${RESET} visitors  ${BOLD}${YELLOW}${totalSessions}${RESET} sessions  ${BOLD}${MAGENTA}${totalEpm}${RESET} events/min  ${DIM}${projectNames.length} project${projectNames.length !== 1 ? 's' : ''}${RESET}`);
    lines.push('');

    // Per-project
    lines.push(`  ${BOLD}Projects${RESET}`);
    for (const snap of snapshots) {
      if (snap.active_visitors > 0 || snap.events_per_minute > 0) {
        lines.push(`  ${GREEN}●${RESET} ${BOLD}${snap.name}${RESET}  ${CYAN}${snap.active_visitors}${RESET} visitors  ${YELLOW}${snap.active_sessions}${RESET} sessions  ${MAGENTA}${snap.events_per_minute}${RESET} evt/min`);
      } else {
        lines.push(`  ${DIM}○ ${snap.name}  —${RESET}`);
      }
    }
    lines.push('');

    // Top pages
    if (allPages.length > 0) {
      lines.push(`  ${BOLD}Top Pages${RESET}`);
      for (const p of allPages.slice(0, 8)) {
        const proj = p.project.padEnd(22);
        const path = (p.path || '/').padEnd(20);
        lines.push(`    ${WHITE}${proj}${RESET} ${DIM}${path}${RESET} ${CYAN}${p.visitors}${RESET}`);
      }
      lines.push('');
    }

    // Recent events
    if (allRecent.length > 0) {
      lines.push(`  ${BOLD}Recent Events${RESET}`);
      for (const e of allRecent.slice(0, 10)) {
        const ts = new Date(e.timestamp).toLocaleTimeString();
        const proj = (e.project || '').padEnd(20);
        const evt = (e.event || '').padEnd(16);
        const path = (e.properties?.path || '').padEnd(20);
        const uid = e.user_id ? e.user_id.slice(0, 12) : '';
        lines.push(`    ${DIM}${ts}${RESET}  ${WHITE}${proj}${RESET} ${GREEN}${evt}${RESET} ${DIM}${path}${RESET} ${DIM}${uid}${RESET}`);
      }
      lines.push('');
    }

    lines.push(`  ${DIM}Press Ctrl+C to exit${RESET}`);

    // Clear and write
    process.stdout.write('\x1b[2J\x1b[H');
    process.stdout.write(lines.join('\n') + '\n');

    await new Promise(r => setTimeout(r, interval * 1000));
  }
});

// ==================== EXPERIMENTS ====================

const cmdExperiments = withApi(async (api, sub, ...rest) => {
  if (!sub) error('Usage: npx @agent-analytics/cli experiments <list|create|get|pause|resume|complete|delete> ...');

  switch (sub) {
    case 'list': {
      const project = rest[0];
      if (!project) error('Usage: npx @agent-analytics/cli experiments list <project>');
      const data = await api.listExperiments(project);
      heading(`Experiments: ${project}`);
      log('');
      if (ifEmpty(data.experiments, 'experiments')) return;
      for (const e of data.experiments) {
        const status = e.status === 'active' ? `${GREEN}active${RESET}` : e.status === 'paused' ? `${YELLOW}paused${RESET}` : `${DIM}completed${RESET}`;
        log(`  ${BOLD}${e.name}${RESET}  ${DIM}${e.id}${RESET}  ${status}  ${DIM}goal: ${e.goal_event}${RESET}`);
        const variants = e.variants.map(v => `${v.key}(${v.weight}%)`).join(', ');
        log(`    variants: ${variants}`);
        if (e.winner) log(`    ${GREEN}winner: ${e.winner}${RESET}`);
      }
      log('');
      break;
    }
    case 'create': {
      const project = rest[0];
      if (!project) error('Usage: npx @agent-analytics/cli experiments create <project> --name <name> --variants control,new_cta --goal <event> [--weights 60,40]');
      const name = getArg('--name');
      const variantsStr = getArg('--variants');
      const goal = getArg('--goal');
      if (!name || !variantsStr || !goal) error('Required: --name, --variants, --goal');
      const variants = variantsStr.split(',').map(v => v.trim());
      const weightsStr = getArg('--weights');
      const weights = weightsStr ? weightsStr.split(',').map(w => parseInt(w.trim(), 10)) : undefined;
      const data = await api.createExperiment(project, { name, variants, goal_event: goal, weights });
      success(`Experiment created: ${BOLD}${data.name}${RESET} (${data.id})`);
      log(`  ${DIM}variants:${RESET} ${data.variants.map(v => `${v.key}(${v.weight}%)`).join(', ')}`);
      log(`  ${DIM}goal:${RESET} ${data.goal_event}`);
      log('');
      break;
    }
    case 'get': {
      const id = rest[0];
      if (!id) error('Usage: npx @agent-analytics/cli experiments get <id>');
      const data = await api.getExperiment(id);
      const status = data.status === 'active' ? `${GREEN}active${RESET}` : data.status === 'paused' ? `${YELLOW}paused${RESET}` : `${DIM}completed${RESET}`;
      heading(`Experiment: ${data.name}`);
      log(`  ${DIM}id:${RESET} ${data.id}  status: ${status}  ${DIM}goal: ${data.goal_event}${RESET}`);
      if (data.winner) log(`  ${GREEN}winner: ${data.winner}${RESET}`);
      log('');
      if (data.results) {
        heading('Results:');
        for (const v of data.results.variants) {
          const rate = (v.conversion_rate * 100).toFixed(1);
          log(`  ${BOLD}${v.key}${RESET}  ${v.unique_users} users  ${v.conversions} conversions  ${CYAN}${rate}%${RESET}`);
        }
        log('');
        if (data.results.probability_best) {
          heading('Probability best:');
          for (const [k, v] of Object.entries(data.results.probability_best)) {
            const pct = (v * 100).toFixed(1);
            log(`  ${BOLD}${k}:${RESET} ${pct}%`);
          }
        }
        if (data.results.lift) {
          heading('Lift:');
          for (const [k, v] of Object.entries(data.results.lift)) {
            const pct = (v * 100).toFixed(1);
            const arrow = v > 0 ? `${GREEN}+${pct}%` : v < 0 ? `${RED}${pct}%` : `${DIM}0%`;
            log(`  ${BOLD}${k}:${RESET} ${arrow}${RESET}`);
          }
        }
        log('');
        log(`  ${BOLD}Sufficient data:${RESET} ${data.results.sufficient_data ? `${GREEN}yes` : `${YELLOW}no`}${RESET}`);
        if (data.results.recommendation) {
          log(`  ${BOLD}Recommendation:${RESET} ${data.results.recommendation}`);
        }
      } else {
        log(`  ${DIM}No results available yet (need exposure + conversion events)${RESET}`);
      }
      log('');
      break;
    }
    case 'pause': {
      const id = rest[0];
      if (!id) error('Usage: npx @agent-analytics/cli experiments pause <id>');
      await api.updateExperiment(id, { status: 'paused' });
      success(`Experiment ${id} paused`);
      break;
    }
    case 'resume': {
      const id = rest[0];
      if (!id) error('Usage: npx @agent-analytics/cli experiments resume <id>');
      await api.updateExperiment(id, { status: 'active' });
      success(`Experiment ${id} resumed`);
      break;
    }
    case 'complete': {
      const id = rest[0];
      if (!id) error('Usage: npx @agent-analytics/cli experiments complete <id> [--winner <variant>]');
      const winner = getArg('--winner');
      await api.updateExperiment(id, { status: 'completed', winner });
      success(`Experiment ${id} completed${winner ? ` — winner: ${winner}` : ''}`);
      break;
    }
    case 'delete': {
      const id = rest[0];
      if (!id) error('Usage: npx @agent-analytics/cli experiments delete <id>');
      await api.deleteExperiment(id);
      success(`Experiment ${id} deleted`);
      break;
    }
    default:
      error(`Unknown experiments subcommand: ${sub}. Use: list, create, get, pause, resume, complete, delete`);
  }
});

// ==================== SESSION REPLAY ====================

function selectorOption(flag, fallback) {
  const value = getArg(flag);
  if (value == null) return fallback || [];
  return value.split(',').map((selector) => selector.trim()).filter(Boolean);
}

function printReplaySettings(data) {
  const settings = data.settings || {};
  heading(`Replay Settings: ${data.project}`);
  log(`  ${BOLD}Enabled:${RESET}         ${settings.enabled ? `${GREEN}yes${RESET}` : `${DIM}no${RESET}`}`);
  log(`  ${BOLD}Recording start:${RESET} ${settings.recording_start}`);
  log(`  ${BOLD}Inputs masked:${RESET}   yes (mandatory)`);
  log(`  ${BOLD}PII redaction:${RESET}   yes (mandatory)`);
  log(`  ${BOLD}Mask selectors:${RESET}  ${(settings.mask_selectors || []).join(', ') || 'none'}`);
  log(`  ${BOLD}Block selectors:${RESET} ${(settings.block_selectors || []).join(', ') || 'none'}`);
  log(`  ${BOLD}Ignore selectors:${RESET} ${(settings.ignore_selectors || []).join(', ') || 'none'}`);
  log(`  ${BOLD}Session limits:${RESET}  ${formatBytes(data.limits?.max_bytes)} / ${Math.round((data.limits?.max_duration_ms || 0) / 60000)} minutes`);
  log(`  ${BOLD}Retention:${RESET}       ${data.limits?.retention_days || 30} days`);
  log('');
}

const cmdReplays = withApi(async (api, sub, target, opts = {}) => {
  if (!sub) error('Usage: npx @agent-analytics/cli replays <settings|enable|disable|list|get|open|delete|usage> ...');

  switch (sub) {
    case 'settings': {
      if (!target) error('Usage: npx @agent-analytics/cli replays settings <project> [--json]');
      const data = await api.getReplaySettings(target);
      if (opts.json) process.stdout.write(`${JSON.stringify(data, null, 2)}\n`);
      else printReplaySettings(data);
      break;
    }
    case 'enable':
    case 'disable': {
      if (!target) error(`Usage: npx @agent-analytics/cli replays ${sub} <project>`);
      const current = await api.getReplaySettings(target);
      const existing = current.settings || {};
      const data = await api.updateReplaySettings(target, {
        enabled: sub === 'enable',
        recording_start: opts.recordingStart || existing.recording_start || 'immediate',
        mask_inputs: true,
        redact_pii: true,
        mask_selectors: selectorOption('--mask', existing.mask_selectors),
        block_selectors: selectorOption('--block', existing.block_selectors),
        ignore_selectors: selectorOption('--ignore', existing.ignore_selectors),
      });
      success(`Replay ${sub === 'enable' ? 'enabled' : 'disabled'} for ${target}`);
      printReplaySettings(data);
      if (sub === 'enable') {
        log(`${YELLOW}Replay remains off until the separate replay.js script is installed on the site.${RESET}`);
      }
      break;
    }
    case 'list': {
      const project = target || opts.project;
      const data = await api.listReplays({
        project,
        session_id: opts.session,
        limit: opts.limit,
        before: opts.before,
      });
      if (opts.json) {
        process.stdout.write(`${JSON.stringify(data, null, 2)}\n`);
        break;
      }
      heading(project ? `Replays: ${project}` : 'Replays');
      if (ifEmpty(data.replays, 'replays')) break;
      for (const replay of data.replays) {
        const started = replay.started_at ? new Date(replay.started_at).toISOString() : 'unknown';
        log(`  ${BOLD}${replay.id}${RESET}  ${replay.status}  ${formatBytes(replay.committed_bytes)}  ${replay.event_count || 0} events`);
        log(`    ${DIM}${started}  project: ${replay.project_id}  session: ${replay.analytics_session_id}${RESET}`);
      }
      if (data.next_before) log(`\n  ${DIM}Next page: --before ${data.next_before}${RESET}`);
      log('');
      break;
    }
    case 'get': {
      if (!target) error('Usage: npx @agent-analytics/cli replays get <replay-id>');
      const data = await api.getReplay(target);
      process.stdout.write(`${JSON.stringify(data, null, 2)}\n`);
      break;
    }
    case 'open': {
      let replayId = target;
      if (!replayId && opts.session) {
        if (!opts.project) {
          error('Opening by session requires --project <project-name>');
        }
        const matches = await api.listReplays({
          project: opts.project,
          session_id: opts.session,
          limit: 100,
        });
        const playable = (matches.replays || []).filter((replay) => (
          ['complete', 'incomplete'].includes(replay.status) && replay.has_full_snapshot
        ));
        if (playable.length === 0) error(`No playable replay found for session ${opts.session}`);
        replayId = playable[0].id;
        if (playable.length > 1) {
          log(`${DIM}Found ${playable.length} replay segments; opening the newest.${RESET}`);
        }
      }
      if (!replayId) {
        error('Usage: npx @agent-analytics/cli replays open <replay-id> | replays open --session <session-id> --project <project>');
      }
      const data = await api.openReplay(replayId);
      heading('Short-lived Replay Viewer');
      log(`  ${data.viewer_url}`);
      log(`  ${DIM}Expires: ${new Date(data.expires_at).toISOString()}${RESET}`);
      log('');
      break;
    }
    case 'delete': {
      if (opts.all) {
        if (opts.confirm !== 'delete_replay_data') {
          error('Deleting all replay data requires: --all --confirm delete_replay_data [--project <project>]');
        }
        const data = await api.deleteReplayData({ project: opts.project });
        success(`Deleted ${data.deleted} replay${data.deleted === 1 ? '' : 's'}${data.project ? ` for ${data.project}` : ''}`);
      } else {
        if (!target) error('Usage: npx @agent-analytics/cli replays delete <replay-id>');
        await api.deleteReplay(target);
        success(`Replay ${target} deleted`);
      }
      break;
    }
    case 'usage': {
      const data = await api.getReplayUsage();
      if (opts.json) {
        process.stdout.write(`${JSON.stringify(data, null, 2)}\n`);
        break;
      }
      heading('Replay Usage');
      log(`  ${BOLD}Retained:${RESET}    ${formatBytes(data.storage?.committed_bytes)} / ${formatBytes(data.storage?.limit_bytes)}`);
      log(`  ${BOLD}Reserved:${RESET}    ${formatBytes(data.storage?.reserved_bytes)}`);
      log(`  ${BOLD}30d ingestion:${RESET} ${formatBytes(data.rolling_30d_ingestion?.observed_bytes)} / ${formatBytes(data.rolling_30d_ingestion?.limit_bytes)}`);
      log('');
      break;
    }
    default:
      error(`Unknown replays subcommand: ${sub}. Use: settings, enable, disable, list, get, open, delete, usage`);
  }
});

const ERASURE_COUNT_FIELDS = [
  ['events', 'Events'],
  ['sessions', 'Sessions'],
  ['identity_rows', 'Identity rows'],
  ['profiles', 'Profiles'],
  ['email_lookups', 'Email lookups'],
  ['replay_sessions', 'Replay sessions'],
  ['replay_objects', 'Replay objects'],
];

const ERASURE_SUBJECT_FLAGS = ['--user-id', '--session-id', '--email'];
const ERASURE_VALUE_FLAGS = new Set([
  ...ERASURE_SUBJECT_FLAGS,
  '--confirm',
  '--idempotency-key',
  '--include-replays',
]);
const ERASURE_BOOL_FLAGS = new Set(['--confirm-large', '--portfolio', '--json']);
const ERASURE_OPEN_STATUSES = new Set(['pending', 'running']);
const ERASURE_STATUSES = new Set(['pending', 'running', 'completed', 'failed']);
const ERASURE_SUBJECT_TYPES = new Set(['user_id', 'session_id', 'email']);

function eraseUsageText() {
  return `Usage: npx @agent-analytics/cli erase <project> (--user-id <id> | --session-id <id> | --email <email>) --confirm erase [--idempotency-key <key>] [--include-replays true|false] [--confirm-large] [--portfolio] [--json]

Deletes one visitor from a project. The receipt cannot restore the rows.
Pass exactly one subject. --confirm must be the word erase. The command refuses locally when confirm is missing or when more than one subject is set.
--user-id deletes that id, walks the project identity graph once, and deletes matching events, sessions, identity rows, profiles, email lookups, and replays.
--session-id deletes that session and its replay. It does not walk the identity graph.
--email is trimmed and lowercased, matched with the project email HMAC, then follows the user id path. The raw email is not stored on the receipt.
--portfolio is email only. It defaults to false. Pass it to erase that email across the portfolio.
--include-replays defaults to true. Pass --include-replays=false or --include-replays false to keep replay data.
--confirm-large is required when the subject matches more than 100,000 events.
--idempotency-key is unique per account. When omitted, the CLI generates a UUID, prints idempotency_key, and sends it. The same key and the same body returns the original job. A failed job continues. The same key with a different body is HTTP 409 IDEMPOTENCY_CONFLICT.
The CLI does not print the subject. status is pending, running, completed, or failed. HTTP 200 means the job finished. HTTP 202 means it is still running. Poll with erasures get <id>.
Erasure needs manage or admin. login defaults to read, which cannot erase or list receipts. Ask with: npx @agent-analytics/cli login --level manage
A project-limited session can erase only its granted project. Another project is HTTP 404 PROJECT_NOT_FOUND.
A level that is too low is HTTP 403 FORBIDDEN_SCOPE.
A legacy session keeps its old scopes. Without erasures:write it is HTTP 403 FORBIDDEN and the message "agent session missing required scope: erasures:write".
An account API key (aak_) cannot erase. A project key uses the aapk_ prefix. This CLI uses an agent session, not a key.
Demo mode is read-only.
--json prints the receipt fields. A generated idempotency key is added as idempotency_key.

API errors: INVALID_ERASURE (400), CONFIRM_LARGE_REQUIRED (400), FORBIDDEN_SCOPE (403, level is too low), FORBIDDEN (403, agent session missing required scope: erasures:write), DEMO_READ_ONLY (403), PROJECT_NOT_FOUND (404, missing project or outside the grant), IDEMPOTENCY_CONFLICT (409), RATE_LIMITED (429, reason erasure_rate_limit). The hourly cap is that 429. It is not metered as a read.

Examples:
  npx @agent-analytics/cli erase my-site --user-id user_123 --confirm erase
  npx @agent-analytics/cli erase my-site --session-id sess_123 --confirm erase --include-replays=false
  npx @agent-analytics/cli erase my-site --email person@example.com --confirm erase --confirm-large
  npx @agent-analytics/cli erase my-site --email person@example.com --confirm erase --portfolio --idempotency-key 4f1c0b3e-7a0d-4c1e-9b2a-6d5e8f0a1b2c`;
}

function printEraseUsage() {
  log(eraseUsageText());
}

function erasuresUsageText() {
  return `Usage: npx @agent-analytics/cli erasures <project> [--json]
   or: npx @agent-analytics/cli erasures get <id> [--json]

Lists the 100 newest erasure receipts for a project, or fetches one receipt by id.
Receipts do not include the subject, deleted payloads, or raw email. The CLI does not print hashes.
Listing receipts needs manage or admin. read gets HTTP 403 FORBIDDEN_SCOPE.
A project outside the grant is HTTP 404 PROJECT_NOT_FOUND. Run whoami to see the granted project and level.
--json prints the receipt fields.
get is the show subcommand, so a project named get cannot be listed with this form.

Examples:
  npx @agent-analytics/cli erasures my-site
  npx @agent-analytics/cli erasures get era_123 --json`;
}

function printErasuresUsage() {
  log(erasuresUsageText());
}

function splitCliFlag(token) {
  const eq = token.indexOf('=');
  if (eq === -1) return { name: token, inline: undefined };
  return { name: token.slice(0, eq), inline: token.slice(eq + 1) };
}

function takeFlagValue(commandArgs, index, inline) {
  if (inline !== undefined) return { value: inline, index };
  const next = commandArgs[index + 1];
  if (next == null || next.startsWith('-')) return { value: null, index };
  return { value: next, index: index + 1 };
}

function parseCliBoolean(name, inline) {
  if (inline === undefined) return true;
  const value = String(inline).trim().toLowerCase();
  if (value === 'true') return true;
  if (value === 'false') return false;
  error(`${name} must be true or false.`);
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function erasureTextContainsSubject(text, subjects) {
  if (typeof text !== 'string' || !subjects?.length) return false;
  const haystack = text.toLowerCase();
  for (const subject of subjects) {
    if (typeof subject !== 'string' || subject.length === 0) continue;
    const needle = subject.toLowerCase();
    if (needle.length >= 8) {
      if (haystack.includes(needle)) return true;
      continue;
    }
    const pattern = new RegExp(`(?:^|[^a-z0-9_])${escapeRegExp(needle)}(?:$|[^a-z0-9_])`);
    if (pattern.test(haystack)) return true;
  }
  return false;
}

function erasureNeedles(...values) {
  const needles = [];
  for (const value of values) {
    if (typeof value !== 'string' || value.length === 0) continue;
    needles.push(value);
    const trimmed = value.trim();
    if (trimmed && trimmed !== value) needles.push(trimmed);
  }
  return needles;
}

function parseEraseArgs(commandArgs) {
  let project = null;
  const seen = new Set();
  const subjectValues = new Map();
  let confirm;
  let confirmSeen = false;
  let idempotencyKey = null;
  let idempotencySeen = false;
  let includeReplays = true;
  let confirmLarge = false;
  let portfolio = false;
  let jsonOutput = false;

  for (let i = 1; i < commandArgs.length; i += 1) {
    const token = commandArgs[i];
    if (!token.startsWith('-')) {
      if (project) error(eraseUsageText());
      project = token;
      continue;
    }

    const { name, inline } = splitCliFlag(token);
    if (!name || name === '--') error(eraseUsageText());
    if (seen.has(name)) error(`Pass ${name} once.`);
    seen.add(name);

    if (ERASURE_BOOL_FLAGS.has(name)) {
      const enabled = parseCliBoolean(name, inline);
      if (name === '--confirm-large') confirmLarge = enabled;
      else if (name === '--portfolio') portfolio = enabled;
      else jsonOutput = enabled;
      continue;
    }

    if (!ERASURE_VALUE_FLAGS.has(name)) error(eraseUsageText());
    const taken = takeFlagValue(commandArgs, i, inline);
    i = taken.index;
    if (ERASURE_SUBJECT_FLAGS.includes(name)) {
      subjectValues.set(name, taken.value);
      continue;
    }
    if (name === '--confirm') {
      confirmSeen = true;
      confirm = taken.value;
      continue;
    }
    if (name === '--idempotency-key') {
      idempotencySeen = true;
      idempotencyKey = taken.value;
      continue;
    }
    includeReplays = parseCliBoolean(name, taken.value == null ? '' : taken.value);
  }

  if (!project) error(eraseUsageText());

  if (subjectValues.size > 1) {
    error('Pass exactly one subject. --user-id, --session-id, and --email cannot be combined.');
  }
  if (subjectValues.size === 0) {
    error('Pass exactly one of --user-id, --session-id, or --email.');
  }
  if (!confirmSeen || confirm !== 'erase') {
    error('Erasure requires --confirm erase.');
  }

  const [subjectFlag] = subjectValues.keys();
  const rawSubject = subjectValues.get(subjectFlag);
  if (rawSubject == null) error(`${subjectFlag} requires a value.`);

  let userId = null;
  let sessionId = null;
  let email = null;
  let rawEmail = null;
  if (subjectFlag === '--email') {
    rawEmail = String(rawSubject);
    email = normalizeEmail(rawEmail);
    if (!email) error('The subject is empty.');
    if (email.length > 256) error('The subject is longer than 256 characters.');
  } else {
    const value = String(rawSubject);
    if (value.trim() === '') error('The subject is empty.');
    if (value.length > 256) error('The subject is longer than 256 characters.');
    if (subjectFlag === '--user-id') userId = value;
    else sessionId = value;
  }

  if (portfolio && subjectFlag !== '--email') {
    error('--portfolio is only valid with --email.');
  }

  if (idempotencySeen) {
    if (idempotencyKey == null || String(idempotencyKey).length === 0) {
      error('The idempotency key is empty.');
    }
    if (String(idempotencyKey).length > 1024) {
      error('The idempotency key is longer than 1024 characters.');
    }
  }

  return {
    project,
    userId,
    sessionId,
    email,
    rawEmail,
    idempotencyKey: idempotencySeen ? String(idempotencyKey) : null,
    includeReplays,
    confirmLarge,
    portfolio,
    jsonOutput,
  };
}

function parseErasuresArgs(commandArgs) {
  const positionals = [];
  let jsonOutput = false;
  for (let i = 1; i < commandArgs.length; i += 1) {
    const token = commandArgs[i];
    if (token === '--json') {
      if (jsonOutput) error('Pass --json once.');
      jsonOutput = true;
      continue;
    }
    if (token.startsWith('-')) error(erasuresUsageText());
    positionals.push(token);
  }
  if (positionals[0] === 'get') {
    if (positionals.length !== 2 || !positionals[1]) error(erasuresUsageText());
    return { action: 'get', id: positionals[1], jsonOutput };
  }
  if (positionals.length !== 1 || !positionals[0]) error(erasuresUsageText());
  return { action: 'list', project: positionals[0], jsonOutput };
}

function erasureScalar(value, subjects) {
  if (typeof value === 'number' && Number.isFinite(value)) {
    const text = String(value);
    return erasureTextContainsSubject(text, subjects) ? null : text;
  }
  if (typeof value !== 'string' || value === '') return null;
  if (erasureTextContainsSubject(value, subjects)) return null;
  return value;
}

function erasurePlainText(value, subjects) {
  const text = erasureScalar(value, subjects);
  if (!text || text.includes('@')) return null;
  return text;
}

function erasureReceiptView(data, subjects = []) {
  const source = data && typeof data === 'object' ? data : {};
  const countsIn = source.counts && typeof source.counts === 'object' ? source.counts : {};
  const counts = {};
  for (const [key] of ERASURE_COUNT_FIELDS) {
    const value = countsIn[key];
    counts[key] = typeof value === 'number' && Number.isFinite(value) ? value : 0;
  }
  const view = { counts };
  const id = erasurePlainText(source.id, subjects);
  const status = erasurePlainText(source.status, subjects);
  const project = erasurePlainText(source.project, subjects);
  const subjectType = erasurePlainText(source.subject_type, subjects);
  const completedAt = erasurePlainText(source.completed_at, subjects);
  const errorText = erasurePlainText(source.error, subjects);
  if (id && /^era_[A-Za-z0-9_-]{1,120}$/.test(id)) view.id = id;
  if (status && ERASURE_STATUSES.has(status)) view.status = status;
  if (project) view.project = project;
  if (subjectType && ERASURE_SUBJECT_TYPES.has(subjectType)) view.subject_type = subjectType;
  if (typeof source.replay_included === 'boolean') view.replay_included = source.replay_included;
  if (completedAt) view.completed_at = completedAt;
  if (errorText) view.error = errorText;
  return view;
}

function erasureListViews(data, subjects = []) {
  if (Array.isArray(data)) return data.map((row) => erasureReceiptView(row, subjects));
  if (Array.isArray(data?.erasures)) return data.erasures.map((row) => erasureReceiptView(row, subjects));
  if (data && typeof data === 'object' && (data.id || data.status)) return [erasureReceiptView(data, subjects)];
  return [];
}

function colorErasureStatus(status) {
  if (status === 'completed') return `${GREEN}${status}${RESET}`;
  if (status === 'failed') return `${RED}${status}${RESET}`;
  if (ERASURE_OPEN_STATUSES.has(status)) return `${YELLOW}${status}${RESET}`;
  return status;
}

function logErasureReceipt(view, { idempotencyKey = null, generated = false } = {}) {
  heading(view.id ? `Erasure ${view.id}` : 'Erasure');
  log('');
  if (view.status) log(`  ${BOLD}Status:${RESET} ${colorErasureStatus(view.status)}`);
  if (view.project) log(`  ${BOLD}Project:${RESET} ${view.project}`);
  if (view.subject_type) log(`  ${BOLD}Subject:${RESET} ${view.subject_type}`);
  if (typeof view.replay_included === 'boolean') {
    log(`  ${BOLD}Replays:${RESET} ${view.replay_included ? 'included' : 'skipped'}`);
  }
  for (const [key, label] of ERASURE_COUNT_FIELDS) {
    log(`  ${BOLD}${label}:${RESET} ${view.counts?.[key] ?? 0}`);
  }
  if (view.completed_at) log(`  ${BOLD}Completed:${RESET} ${view.completed_at}`);
  if (view.error) log(`  ${BOLD}Error:${RESET} ${view.error}`);
  else if (view.status === 'failed') log(`  ${BOLD}Error:${RESET} Erasure failed.`);
  if (generated && idempotencyKey) log(`  ${BOLD}Idempotency key:${RESET} ${idempotencyKey}`);
  if (view.id && ERASURE_OPEN_STATUSES.has(view.status)) {
    log(`  ${DIM}Poll:${RESET} npx @agent-analytics/cli erasures get ${view.id}`);
  }
  log('');
}

function logErasureList(project, views) {
  heading(`Erasures: ${project}`);
  log('');
  if (views.length === 0) {
    log('  No erasures found.');
    log('');
    return;
  }
  for (const view of views) {
    const counts = view.counts || {};
    const completed = view.completed_at ? `  ${view.completed_at}` : '';
    log(`  ${view.id || ''}  ${view.status || ''}  ${view.subject_type || ''}  events ${counts.events ?? 0}  sessions ${counts.sessions ?? 0}${completed}`);
  }
  log('');
  log(`${DIM}${views.length} shown. The list is the 100 newest.${RESET}`);
  log('');
}

function erasureErrorCode(err) {
  return err?.code || err?.body?.code || err?.body?.error || null;
}

function isErasureLevelError(err) {
  const code = erasureErrorCode(err);
  if (code === 'FORBIDDEN_SCOPE') return true;
  if (code !== 'FORBIDDEN') return false;
  const message = String(err?.message || err?.body?.message || '');
  return message.includes('erasures:write') || /cannot erase/i.test(message) || /manage or admin/i.test(message);
}

function erasureLevelHint(session = getConfig().agent_session || {}) {
  const grant = sessionGrant(session);
  const requested = grant.level === 'admin' ? 'admin' : 'manage';
  return [
    `Erasure needs manage or admin. This session is ${grant.level}.`,
    `run login --level ${requested}`,
    'read cannot list or delete erasure receipts. A legacy session can erase only when it already includes erasures:write.',
  ].join('\n');
}

function erasureProjectHint(session = getConfig().agent_session || {}, project) {
  const grant = sessionGrant(session);
  const lines = [];
  if (grant.projectName && project && project !== grant.projectName) {
    lines.push(`This session is granted project "${grant.projectName}". "${project}" is outside that grant, or it does not exist.`);
  } else if (project) {
    lines.push(`"${project}" was not found. A project-limited session also returns 404 PROJECT_NOT_FOUND when the name is outside its grant.`);
  } else {
    lines.push('That erasure was not found. A project-limited session returns 404 when the receipt is outside its grant.');
  }
  lines.push('Run whoami to see the granted project.');
  return lines.join('\n');
}

function logErasureFailureHint(err, { project } = {}) {
  const code = erasureErrorCode(err);
  if (isErasureLevelError(err)) {
    log('');
    log(erasureLevelHint());
    return;
  }
  if (code === 'PROJECT_NOT_FOUND') {
    log('');
    log(erasureProjectHint(getConfig().agent_session || {}, project));
    return;
  }
  if (code === 'CONFIRM_LARGE_REQUIRED') {
    log('');
    log('This subject matches more than 100,000 events. Retry with --confirm-large. Use a new idempotency key because the body changed.');
    return;
  }
  if (code === 'IDEMPOTENCY_CONFLICT') {
    log('');
    log('This idempotency key was already used with a different request body.');
    return;
  }
  if (code === 'DEMO_READ_ONLY') {
    log('');
    log('Demo data is read-only.');
    return;
  }
  if (isErasureRateLimitError(err)) {
    log('');
    log('Erasure accepts are limited to 20 per account per hour. This limit is separate from the per-minute request limit and is not metered as a read.');
    return;
  }
  if (!err?.status || err.status >= 500) {
    log('');
    log('If a job was accepted, retry the same body with the printed idempotency key.');
  }
}

function sanitizeErasureError(err, subjects) {
  const code = erasureErrorCode(err);
  const rawMessage = typeof err?.message === 'string' ? err.message : '';
  const hidden = rawMessage === '' || erasureTextContainsSubject(rawMessage, subjects);
  const message = hidden
    ? (code ? `HTTP ${err?.status || ''} ${code}`.replace(/\s+/g, ' ').trim() : 'Erasure request failed.')
    : rawMessage;
  const safe = new Error(message);
  safe.status = err?.status;
  safe.code = code;
  const reason = err?.body?.reason;
  safe.body = {};
  if (code && !erasureTextContainsSubject(String(code), subjects)) safe.body.code = code;
  if (typeof reason === 'string' && !erasureTextContainsSubject(reason, subjects)) safe.body.reason = reason;
  return safe;
}

function printErasureJson(view, idempotencyKey, generated) {
  const payload = generated ? { idempotency_key: idempotencyKey, ...view } : view;
  printJson(payload);
}

const cmdErase = withApi(async (api, opts) => {
  const subjects = erasureNeedles(opts.userId, opts.sessionId, opts.email, opts.rawEmail);
  const generated = opts.idempotencyKey == null;
  const idempotencyKey = generated ? randomUUID() : opts.idempotencyKey;
  if (generated) logStderr(`idempotency_key: ${idempotencyKey}`);

  const payload = {
    project: opts.project,
    idempotency_key: idempotencyKey,
    confirm: 'erase',
    include_replays: opts.includeReplays,
  };
  if (opts.userId != null) payload.user_id = opts.userId;
  if (opts.sessionId != null) payload.session_id = opts.sessionId;
  if (opts.email != null) payload.email = opts.email;
  if (opts.confirmLarge) payload.confirm_large = true;
  if (opts.portfolio) payload.portfolio = true;

  let data;
  try {
    data = await api.createErasure(payload);
  } catch (err) {
    logErasureFailureHint(err, { project: opts.project });
    if (generated) log(`idempotency_key: ${idempotencyKey}`);
    throw sanitizeErasureError(err, subjects);
  }

  const view = erasureReceiptView(data, subjects);
  if (opts.jsonOutput) {
    printErasureJson(view, idempotencyKey, generated);
    return;
  }
  logErasureReceipt(view, { idempotencyKey, generated });
});

const cmdErasures = withApi(async (api, project, opts = {}) => {
  let data;
  try {
    data = await api.listErasures(project);
  } catch (err) {
    logErasureFailureHint(err, { project });
    throw err;
  }
  const views = erasureListViews(data);
  if (opts.jsonOutput) {
    printJson(Array.isArray(data) ? views : { erasures: views });
    return;
  }
  logErasureList(project, views);
});

const cmdErasureGet = withApi(async (api, id, opts = {}) => {
  let data;
  try {
    data = await api.getErasure(id);
  } catch (err) {
    logErasureFailureHint(err);
    throw err;
  }
  const view = erasureReceiptView(data);
  if (opts.jsonOutput) {
    printJson(view);
    return;
  }
  logErasureReceipt(view);
});

function showHelp() {
  log(`
${BOLD}Agent Analytics${RESET} — Stop juggling dashboards. Let your agent do it.
${DIM}Analytics your AI agent can actually use. Track, analyze, experiment, optimize.${RESET}

${BOLD}USAGE${RESET}
  npx @agent-analytics/cli <command> [options]

${BOLD}SETUP${RESET}
  ${CYAN}login${RESET}                  Browser login. Level defaults to read
  ${CYAN}login --level${RESET} admin    First project. Admin on All projects. Do not pass --project
  ${CYAN}login --project${RESET} <name> --level read|manage|admin
                                 Ask for one project and a level
  ${CYAN}login${RESET} --detached       Detached approval handoff; prints URL and exits
  ${CYAN}login${RESET} --detached --wait  Detached approval with polling
  ${CYAN}upgrade-link${RESET} --detached  Print a human Pro payment handoff link
  ${CYAN}upgrade-link${RESET} --wait      Print the handoff link and wait for Pro activation
  ${CYAN}upgrade-link${RESET} --detached --json  Structured pricing, status, and human handoff
  ${CYAN}account-usage${RESET} [--json]   Current usage, estimate, pricing, and payment handoff
  ${CYAN}demo${RESET}                   Print no-sign-in public demo prompts and commands
  ${CYAN}--demo${RESET} <command>        Run a read-only command against seeded demo data
  ${CYAN}logout${RESET}                 Clear local auth and revoke the stored agent session when possible
  ${CYAN}scan${RESET} <url>              Preview what your agent should track first
  ${CYAN}create${RESET} <name>          Create a project. Needs admin on All projects
  ${CYAN}projects${RESET}               List all your projects

${BOLD}ANALYTICS${RESET}
  ${CYAN}all-sites${RESET}              Historical summary across all projects
  ${CYAN}bot-traffic${RESET} <name>     Filtered automated traffic by project or --all
  ${CYAN}stats${RESET} <name>           Overview: events, users, daily trends, countries
  ${CYAN}live${RESET} [name]            Real-time terminal dashboard across all projects
  ${CYAN}insights${RESET} <name>        Period-over-period comparison with trends
  ${CYAN}breakdown${RESET} <name>       Top pages, referrers, UTM sources, countries
  ${CYAN}pages${RESET} <name>           Entry/exit page performance & bounce rates
  ${CYAN}paths${RESET} <name>           Bounded entry-to-goal/drop-off session paths
  ${CYAN}heatmap${RESET} <name>         Peak hours & busiest days
  ${CYAN}funnel${RESET} <name>            Funnel analysis: where users drop off
  ${CYAN}retention${RESET} <name>         Cohort retention: % of users who return
  ${CYAN}sessions-dist${RESET} <name>   Session duration distribution
  ${CYAN}events${RESET} <name>          Raw event log
  ${CYAN}errors${RESET} <name>          Grouped $error events (Pro). --since 7d, optional --until, --new-since, --limit
  ${CYAN}vitals${RESET} <name>          Core Web Vitals p75 on page_view (Pro). --days, --from, --to, --by, --limit
  ${CYAN}journey${RESET} <name>         Chronological journey by --user-id or --email
  ${CYAN}sessions${RESET} <name>        Individual session records
  ${CYAN}query${RESET} <name>           Flexible analytics query (metrics, group_by, filters, numeric property aggs). group_by allows one properties.<key>
  ${CYAN}sql${RESET} <name>             Pro read-only SQL on events and sessions. --sql or -f, --days or --from/--to, --json
  ${CYAN}compare${RESET} <name>         Free before/after read of unique converters. A 7-day read should run on ship day + 8
  ${CYAN}annotate${RESET} <name>        Append one annotation (duplicate returns appended: false)
  ${CYAN}properties${RESET} <name>      Discover event names & property keys
  ${CYAN}catalog${RESET} <name>        Event catalog: exact counts, types, presence, and examples (Pro). --days or --from/--to, --limit, --property-limit, --json
  ${CYAN}context get${RESET} <name>     Read stored goals, activation events, and event glossary
  ${CYAN}context set${RESET} <name>     Set compact project context with --json
  ${CYAN}portfolio-context get${RESET}  Read stored account portfolio context
  ${CYAN}portfolio-context set${RESET}  Set compact portfolio context with --json
  ${CYAN}portfolios list${RESET}         List identity lookup portfolios
  ${CYAN}portfolios create${RESET} <slug> Create a portfolio with --name and --projects
  ${CYAN}portfolios get${RESET} <slug>   Show a portfolio and member projects
  ${CYAN}portfolios update${RESET} <slug> Update name/projects with optional --move
  ${CYAN}portfolios delete${RESET} <slug> Delete a portfolio

${BOLD}EXPERIMENTS${RESET} ${DIM}— A/B testing your agent can actually use${RESET}
  ${CYAN}experiments list${RESET} <project>     List experiments
  ${CYAN}experiments create${RESET} <project>   Create experiment
  ${CYAN}experiments get${RESET} <id>           Get experiment with results & significance
  ${CYAN}experiments pause${RESET} <id>         Pause experiment
  ${CYAN}experiments resume${RESET} <id>        Resume experiment
  ${CYAN}experiments complete${RESET} <id>      Ship the winner
  ${CYAN}experiments delete${RESET} <id>        Delete experiment

${BOLD}SESSION REPLAY${RESET} ${DIM}— explicit opt-in, privacy-sensitive, Pro/complimentary${RESET}
  ${CYAN}replays settings${RESET} <project>     Show enablement, privacy defaults, and limits
  ${CYAN}replays enable${RESET} <project>       Enable server-side eligibility; separate replay.js install still required
  ${CYAN}replays disable${RESET} <project>      Stop new replay starts and upload authorizations
  ${CYAN}replays list${RESET} [project]         List replay metadata; filter with --session <id>
  ${CYAN}replays get${RESET} <id>               Get replay metadata and committed chunk boundaries
  ${CYAN}replays open${RESET} <id>              Print a short-lived sandboxed viewer URL
  ${CYAN}replays open${RESET} --session <id> --project <project>
                                 Find and open the newest linked replay segment
  ${CYAN}replays delete${RESET} <id>            Delete one replay immediately
  ${CYAN}replays delete --all${RESET}            Delete all replay data with explicit --confirm
  ${CYAN}replays usage${RESET}                  Show retained storage and rolling 30-day ingestion

${BOLD}ERASURE${RESET} ${DIM}one visitor, one project, confirm erase${RESET}
  ${CYAN}erase${RESET} <project>          Delete one subject. Needs manage or admin and --confirm erase
  ${CYAN}erasures${RESET} <project>       List the 100 newest erasure receipts
  ${CYAN}erasures get${RESET} <id>        Show one erasure receipt

${BOLD}ACCOUNT${RESET}
  ${CYAN}whoami${RESET}                 Show the account, granted project, and level. custom prints its scopes
  ${CYAN}auth status${RESET}            Show local auth path and token expiry metadata
  ${CYAN}feedback${RESET}               Send product/process feedback
  ${CYAN}project${RESET} <project>      Get single project details by name or id
  ${CYAN}update${RESET} <project>       Update a project by name or id (--name, --origins)
  ${CYAN}delete${RESET} <project>       Delete a project by name or id

${BOLD}KEY OPTIONS${RESET}
  --days <N>         Lookback window in days (default: 7). For compare, window_days: a multiple of 7 from 1 to 90. For vitals, a positive integer. For sql and catalog, an integer from 1 to 90
  --from <date>      Start date (YYYY-MM-DD) for query, vitals, sql, and catalog
  --to <date>        End date (YYYY-MM-DD) for query, vitals, sql, and catalog
  --by <group>       Vitals breakdown: device or path
  --limit <N>        Max results (default: 100). For errors, default 20 and max 100. For vitals, default 10 and max 20. For catalog, events per page, default 10 and max 18
  --property-limit <N>  Catalog property keys per event (default 25, max 40)
  --cursor <token>   Catalog event page cursor from next_cursor. Do not combine with --properties-cursor
  --properties-cursor <token>  Catalog property page cursor from properties_next_cursor
  --domain <url>     Primary surface URL/origin (required for create)
  --source-scan <id> Link project creation to a prior website analysis
  --full             Create a new signed-in full website analysis
  --period <P>       Comparison period: 1d, 7d, 14d, 30d, 90d
  --since <VALUE>    Lookback start for commands that support explicit ranges
  --property <key>   Breakdown property, or the numeric query property for sum, avg, p50, p75, p95
  --metric <fn(key)> Compare metric: sum(revenue), p75(cwv_lcp). Free read, same as compare
  --metric-event <event>  Event measured by --metric. Defaults to the goal event
  --better <dir>     higher or lower for --metric. Default higher. Use lower for cwv_lcp and other vitals
  --until <date>     Optional errors window end: YYYY-MM-DD
  --new-since <value>  errors: YYYY-MM-DD or an annotation title. Marks groups first seen on or after it
  --event <name>     Filter by event name
  --user-id <id>     Filter events or journeys to one known user id
  --email <email>    Filter events, journeys, or query by server-side scoped HMAC email lookup
                     Raw email is sent over HTTPS for lookup and is not stored in event rows or profile traits
  --message <text>   Feedback message for the product team
  --filter <json>    Filters for query (e.g. '[{"field":"country","op":"eq","value":"US"}]')
  --group-by <fields> Query groups: event, date, user_id, session_id, country, and at most one properties.<key>
  --sql <statement>  One SELECT for sql. Pass the statement as this flag's value
  -f, --file <path>  Read the sql statement from a file
  --interval <N>     Live view refresh in seconds (default: 5)
  --window <N>       Live view time window in seconds (default: 60)
  --goal <event>     Goal event for paths, experiments, and compare
  --ship-date <date> Compare ship date (YYYY-MM-DD). Ship day is excluded from both windows
  --denominator <event>  Compare denominator event (default page_view)
  --exclude-denominator <field>=<value>  Repeatable. Excludes denominator events where field != value. Example: --exclude-denominator "properties.title=Page not found | grokbotpages.com"
  --keep-threshold <fraction>  rule.keep_threshold. 0.15 = +15%. Absolute value must be 5 or less
  --revert-threshold <fraction>  rule.revert_threshold. -0.10 = -10%. Absolute value must be 5 or less
  --min-denominator <N>  rule.min_denominator, users per window
  --min-goal-events <N>  rule.min_goal_events across both windows
  --baseline-from <date>  Explicit baseline date_from (with --baseline-to, --compare-from, --compare-to)
  --baseline-to <date>    Explicit baseline date_to
  --compare-from <date>   Explicit compare date_from
  --compare-to <date>     Explicit compare date_to
  --title <text>     Annotation title for annotate (max 120 characters)
  --note <text>      Optional annotation note (max 500 characters)
  --at <datetime>    Annotation occurred_at (ISO-8601). Defaults to now
  --max-steps <N>    Max path steps before truncation (1-5)
  --entry-limit <N>  Max entry pages to include (1-20)
  --path-limit <N>   Max children kept at each path branch (1-10)
  --candidate-session-cap <N>  Max sessions scanned for /paths (100-10000)
  --recording-start <mode>  Replay start mode: immediate or after_consent
  --mask/--block/--ignore <selectors>  Comma-separated replay privacy selectors
  --before <timestamp> Replay list pagination cursor
  --confirm delete_replay_data  Required with replays delete --all
  --confirm erase    Required for erase. The value must be the word erase
  --session-id <id>  Erase one session. Does not walk the identity graph
  --idempotency-key <key>  Erasure idempotency key. Generated and printed when omitted
  --include-replays <bool>  Erasure replay delete. Default true. Pass false to keep replays
  --confirm-large    Confirm an erasure that matches more than 100,000 events
  --portfolio        Email erasure across the portfolio. Valid with --email only. Default false
  --level <level>    login only: read (default), manage, or admin
  --config-dir <dir> Read/write auth config from an explicit directory

${BOLD}QUICK START${RESET}
  ${DIM}# 1. First project: admin on All projects. Do not pass --project.${RESET}
  npx @agent-analytics/cli login --level admin

  ${DIM}# 2. Create a project${RESET}
  npx @agent-analytics/cli create my-site --domain https://mysite.com

  ${DIM}# 3. Check how all your projects are doing — live${RESET}
  npx @agent-analytics/cli live

  ${DIM}# 4. Run an A/B test${RESET}
  npx @agent-analytics/cli experiments create my-site --name hero_test \\
    --variants control,new_headline --goal signup

  ${DIM}# 5. Send product feedback if a workflow was confusing or too manual${RESET}
  npx @agent-analytics/cli feedback --message "The agent had to calculate funnel drop-off manually"

${DIM}Works with Claude Code, OpenClaw, Cursor, Codex — any agent that can run npx.${RESET}
${DIM}https://agentanalytics.sh${RESET}
`);
}

// ==================== MAIN ====================

function parseGlobalOptions(argv) {
  const nextArgs = [];
  let configDir = null;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg !== '--config-dir') {
      nextArgs.push(arg);
      continue;
    }

    const value = argv[i + 1];
    if (!value || value.startsWith('--')) {
      error('Missing value for --config-dir. Usage: npx @agent-analytics/cli --config-dir <dir> <command>');
    }
    configDir = value;
    i += 1;
  }

  return { args: nextArgs, configDir };
}

const rawArgs = process.argv.slice(2);
const parsedGlobal = parseGlobalOptions(rawArgs);
if (parsedGlobal.configDir) {
  setConfigDirOverride(parsedGlobal.configDir);
}
const demoMode = parsedGlobal.args.includes('--demo');
const args = parsedGlobal.args.filter((arg) => arg !== '--demo');
const command = demoMode && !args[0] ? 'demo' : args[0];

const DEMO_MUTATING_COMMANDS = new Set([
  'login',
  'logout',
  'create',
  'init',
  'update',
  'delete',
  'erase',
  'upgrade-link',
  'revoke-key',
  'feedback',
  'delete-account',
]);

function isDemoMutation(commandName, commandArgs) {
  if (!demoMode) return false;
  if (DEMO_MUTATING_COMMANDS.has(commandName)) return true;
  if (commandName === 'context') {
    return commandArgs[1] === 'set';
  }
  if (commandName === 'annotate') return true;
  if (commandName === 'portfolios') {
    return ['create', 'update', 'delete'].includes(commandArgs[1]);
  }
  if (commandName === 'experiments') {
    return ['create', 'pause', 'resume', 'complete', 'delete'].includes(commandArgs[1]);
  }
  if (commandName === 'replays') {
    return ['enable', 'disable', 'delete', 'open'].includes(commandArgs[1]);
  }
  return false;
}

function getArg(flag) {
  const idx = args.indexOf(flag);
  return idx > -1 && args[idx + 1] ? args[idx + 1] : null;
}

function getAllArgs(flag) {
  const values = [];
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] !== flag) continue;
    const value = args[i + 1];
    if (!value || String(value).startsWith('--')) {
      error(`${flag} requires <field>=<value>. Example: --exclude-denominator "properties.title=Page not found | grokbotpages.com"`);
    }
    values.push(value);
    i += 1;
  }
  return values;
}

function hasHelpFlag(commandArgs) {
  return commandArgs.includes('--help') || commandArgs.includes('-h');
}

function hasInvalidLoginShape(commandArgs) {
  const flagsWithValues = new Set(['--auth-request', '--exchange-code', '--token', '--project', '--level']);
  const flagsWithoutValues = new Set(['--detached', '--wait', '--poll']);
  const seen = new Set();

  for (let i = 1; i < commandArgs.length; i += 1) {
    const arg = commandArgs[i];
    if (flagsWithValues.has(arg)) {
      const value = commandArgs[i + 1];
      if (!value || value.startsWith('--')) return true;
      seen.add(arg);
      i += 1;
      continue;
    }
    if (flagsWithoutValues.has(arg)) {
      seen.add(arg);
      continue;
    }
    return true;
  }

  if (seen.has('--token')) return true;

  const hasManualExchange = seen.has('--auth-request') || seen.has('--exchange-code');
  if (hasManualExchange) {
    if (!seen.has('--auth-request') || !seen.has('--exchange-code')) return true;
    if (seen.has('--detached') || seen.has('--wait') || seen.has('--poll')) return true;
    if (seen.has('--project') || seen.has('--level')) return true;
  }

  if ((seen.has('--wait') || seen.has('--poll')) && !seen.has('--detached')) return true;

  return false;
}

try {
  if (isDemoMutation(command, args)) {
    error('Demo mode is read-only. Use read commands like --demo projects, --demo stats, --demo paths, --demo funnel, or --demo experiments list.');
  }

  switch (command) {
    case 'demo':
      cmdDemo();
      break;
    case 'login':
      await cmdLogin({
        invalidShape: hasInvalidLoginShape(args),
        detached: args.includes('--detached'),
        exchangeCode: getArg('--exchange-code'),
        authRequestId: getArg('--auth-request'),
        waitForDetached: args.includes('--wait') || args.includes('--poll'),
        project: getArg('--project'),
        level: getArg('--level'),
      });
      break;
    case 'logout':
      await cmdLogout();
      break;
    case 'scan': {
      const scanUrl = args[1] && !args[1].startsWith('--') ? args[1] : null;
      await cmdScan({
        url: scanUrl,
        resumeId: getArg('--resume'),
        resumeToken: getArg('--resume-token'),
        full: args.includes('--full'),
        project: getArg('--project'),
        jsonOutput: args.includes('--json'),
      });
      break;
    }
    case 'create':
    case 'init':
      await cmdCreate(args[1], getArg('--domain'), {
        source_scan_id: getArg('--source-scan'),
      });
      break;
    case 'projects':
    case 'list':
      await cmdProjects();
      break;
    case 'upgrade-link':
      await cmdUpgradeLink({
        detached: args.includes('--detached'),
        wait: args.includes('--wait'),
        reason: getArg('--reason'),
        blockedCommand: getArg('--command'),
        jsonOutput: args.includes('--json'),
      });
      break;
    case 'account-usage':
      await cmdAccountUsage({ jsonOutput: args.includes('--json') });
      break;
    case 'all-sites':
      await cmdAllSites({
        period: getArg('--period') || '7d',
        limit: getArg('--limit') || '10',
      });
      break;
    case 'bot-traffic': {
      const botTrafficTarget = args[1] || (args.includes('--all') ? '--all' : null);
      await cmdBotTraffic(botTrafficTarget, {
        period: getArg('--period') || '7d',
        limit: getArg('--limit') || '10',
      });
      break;
    }
    case 'stats':
      await cmdStats(args[1], parseInt(getArg('--days') || '7', 10));
      break;
    case 'events':
      await cmdEvents(args[1], {
        days: parseInt(getArg('--days') || '7', 10),
        since: getArg('--since'),
        limit: parseInt(getArg('--limit') || '100', 10),
        event: getArg('--event'),
        user_id: getArg('--user-id'),
        email: getArg('--email'),
      });
      break;
    case 'journey':
      await cmdJourney(args[1], {
        since: getArg('--since') || (getArg('--days') ? `${getArg('--days')}d` : undefined),
        limit: getArg('--limit') ? parseInt(getArg('--limit'), 10) : undefined,
        user_id: getArg('--user-id'),
        email: getArg('--email'),
      });
      break;
    case 'properties':
      await cmdProperties(args[1], parseInt(getArg('--days') || '30', 10));
      break;
    case 'properties-received':
      await cmdPropertiesReceived(args[1], {
        since: getArg('--since'),
        sample: getArg('--sample') ? parseInt(getArg('--sample'), 10) : undefined,
      });
      break;
    case 'catalog': {
      if (hasHelpFlag(args)) {
        printCatalogUsage();
        break;
      }
      const daysFlag = catalogFlagValue('--days');
      const fromFlag = catalogFlagValue('--from');
      const toFlag = catalogFlagValue('--to');
      const limitFlag = catalogFlagValue('--limit');
      const propertyLimitFlag = catalogFlagValue('--property-limit');
      const cursorFlag = catalogFlagValue('--cursor');
      const propertiesCursorFlag = catalogFlagValue('--properties-cursor');
      const positional = args[1] && !args[1].startsWith('--') ? args[1] : null;
      await cmdCatalog(positional || catalogFlagValue('--project').value, {
        days: daysFlag.value,
        daysPresent: daysFlag.present,
        date_from: fromFlag.value,
        fromPresent: fromFlag.present,
        date_to: toFlag.value,
        toPresent: toFlag.present,
        limit: limitFlag.value,
        limitPresent: limitFlag.present,
        property_limit: propertyLimitFlag.value,
        propertyLimitPresent: propertyLimitFlag.present,
        cursor: cursorFlag.value,
        cursorPresent: cursorFlag.present,
        properties_cursor: propertiesCursorFlag.value,
        propertiesCursorPresent: propertiesCursorFlag.present,
        jsonOutput: args.includes('--json'),
      });
      break;
    }
    case 'sessions':
      await cmdSessions(args[1], {
        since: getArg('--since'),
        limit: getArg('--limit') ? parseInt(getArg('--limit'), 10) : undefined,
      });
      break;
    case 'compare':
      if (hasHelpFlag(args)) {
        printCompareUsage();
        break;
      }
      await cmdCompare(args[1] && !args[1].startsWith('--') ? args[1] : null, {
        shipDate: getArg('--ship-date'),
        days: getArg('--days'),
        baselineFrom: getArg('--baseline-from'),
        baselineTo: getArg('--baseline-to'),
        compareFrom: getArg('--compare-from'),
        compareTo: getArg('--compare-to'),
        denominator: getArg('--denominator'),
        excludeDenominator: getAllArgs('--exclude-denominator'),
        goal: getArg('--goal'),
        filter: getArg('--filter'),
        keepThreshold: getArg('--keep-threshold'),
        revertThreshold: getArg('--revert-threshold'),
        minDenominator: getArg('--min-denominator'),
        minGoalEvents: getArg('--min-goal-events'),
        metric: getArg('--metric'),
        metricEvent: getArg('--metric-event'),
        better: getArg('--better'),
        jsonOutput: args.includes('--json'),
      });
      break;
    case 'errors':
      if (hasHelpFlag(args)) {
        printErrorsUsage();
        break;
      }
      await cmdErrors(args[1] && !args[1].startsWith('--') ? args[1] : null, {
        since: getArg('--since'),
        until: getArg('--until'),
        newSince: getArg('--new-since'),
        limit: getArg('--limit'),
        jsonOutput: args.includes('--json'),
      });
      break;
    case 'vitals':
      if (hasHelpFlag(args)) {
        printVitalsUsage();
        break;
      }
      await cmdVitals(args[1] && !args[1].startsWith('--') ? args[1] : null, {
        days: getArg('--days'),
        from: getArg('--from'),
        to: getArg('--to'),
        by: getArg('--by'),
        limit: getArg('--limit'),
        jsonOutput: args.includes('--json'),
      });
      break;
    case 'annotate':
      if (hasHelpFlag(args)) {
        printAnnotateUsage();
        break;
      }
      await cmdAnnotate(args[1] && !args[1].startsWith('--') ? args[1] : null, {
        title: getArg('--title'),
        note: getArg('--note'),
        at: getArg('--at'),
        jsonOutput: args.includes('--json'),
      });
      break;
    case 'query':
      if (hasHelpFlag(args)) {
        printQueryUsage();
        break;
      }
      await cmdQuery(getArg('--project') || args[1], {
        metrics: getArg('--metrics'),
        property: getArg('--property'),
        group_by: getArg('--group-by'),
        filter: getArg('--filter'),
        date_from: getArg('--from') || (getArg('--days') ? `${getArg('--days')}d` : undefined),
        date_to: getArg('--to'),
        count_mode: getArg('--count-mode'),
        order_by: getArg('--order-by'),
        order: getArg('--order'),
        limit: getArg('--limit') ? parseInt(getArg('--limit'), 10) : undefined,
        email: getArg('--email'),
      });
      break;
    case 'sql': {
      if (hasHelpFlag(args)) {
        printSqlUsage();
        break;
      }
      const inlineSql = sqlFlagValue('--sql');
      const fileShort = sqlFlagValue('-f');
      const fileLong = sqlFlagValue('--file');
      const daysFlag = sqlFlagValue('--days');
      const fromFlag = sqlFlagValue('--from');
      const toFlag = sqlFlagValue('--to');
      await cmdSql(args[1] && !args[1].startsWith('--') ? args[1] : getArg('--project'), {
        sql: inlineSql.value,
        file: fileShort.value || fileLong.value,
        hasSqlFlag: inlineSql.present,
        hasFileFlag: fileShort.present || fileLong.present,
        duplicateFile: fileShort.present && fileLong.present,
        days: daysFlag.value,
        daysPresent: daysFlag.present,
        date_from: fromFlag.value,
        fromPresent: fromFlag.present,
        date_to: toFlag.value,
        toPresent: toFlag.present,
        jsonOutput: args.includes('--json'),
      });
      break;
    }
    case 'project':
      await cmdProject(args[1]);
      break;
    case 'context':
      await cmdContext(args[1], args[2], {
        json: getArg('--json'),
      });
      break;
    case 'portfolio-context':
      await cmdPortfolioContext(args[1], {
        json: getArg('--json'),
      });
      break;
    case 'portfolios':
      await cmdPortfolios(args[1] || 'list', args[2], {
        slug: getArg('--slug'),
        name: getArg('--name'),
        projects: getArg('--projects'),
        move: args.includes('--move'),
      });
      break;
    case 'update':
      await cmdUpdate(args[1], {
        name: getArg('--name'),
        allowed_origins: getArg('--origins'),
      });
      break;
    case 'insights':
      await cmdInsights(args[1], getArg('--period') || '7d');
      break;
    case 'breakdown':
      await cmdBreakdown(args[1], getArg('--property'), {
        event: getArg('--event'),
        since: getArg('--since') || (getArg('--days') ? `${getArg('--days')}d` : undefined),
        limit: getArg('--limit') ? parseInt(getArg('--limit'), 10) : undefined,
      });
      break;
    case 'pages':
      await cmdPages(args[1], getArg('--type') || 'entry', {
        limit: getArg('--limit') ? parseInt(getArg('--limit'), 10) : undefined,
      });
      break;
    case 'paths':
      await cmdPaths(args[1], {
        goal_event: getArg('--goal'),
        since: getArg('--since'),
        max_steps: getArg('--max-steps') ? parseInt(getArg('--max-steps'), 10) : undefined,
        entry_limit: getArg('--entry-limit') ? parseInt(getArg('--entry-limit'), 10) : undefined,
        path_limit: getArg('--path-limit') ? parseInt(getArg('--path-limit'), 10) : undefined,
        candidate_session_cap: getArg('--candidate-session-cap') ? parseInt(getArg('--candidate-session-cap'), 10) : undefined,
      });
      break;
    case 'sessions-dist':
      await cmdSessionsDist(args[1]);
      break;
    case 'heatmap':
      await cmdHeatmap(args[1]);
      break;
    case 'funnel':
      if (hasHelpFlag(args)) {
        printFunnelHelp();
        break;
      }
      await cmdFunnel(args[1], getArg('--steps'), {
        steps_json: getArg('--steps-json'),
        from_context: args.includes('--from-context'),
        help: false,
        jsonOutput: args.includes('--json'),
        window: getArg('--window'),
        since: getArg('--since'),
        count_by: getArg('--count-by'),
        breakdown: getArg('--breakdown'),
        breakdown_limit: getArg('--breakdown-limit'),
      });
      break;
    case 'retention':
      await cmdRetention(args[1], {
        period: getArg('--period'),
        cohorts: getArg('--cohorts'),
        event: getArg('--event'),
        returning_event: getArg('--returning-event'),
      });
      break;
    case 'live': {
      const liveProject = args[1] && !args[1].startsWith('--') ? args[1] : null;
      await cmdLive(liveProject, {
        interval: getArg('--interval'),
        window: getArg('--window'),
      });
      break;
    }
    case 'experiments':
      await cmdExperiments(args[1], args[2]);
      break;
    case 'replays':
      await cmdReplays(args[1], args[2] && !args[2].startsWith('--') ? args[2] : null, {
        json: args.includes('--json'),
        limit: getArg('--limit'),
        before: getArg('--before'),
        session: getArg('--session'),
        recordingStart: getArg('--recording-start') || (args.includes('--after-consent') ? 'after_consent' : null),
        all: args.includes('--all'),
        confirm: getArg('--confirm'),
        project: getArg('--project'),
      });
      break;
    case 'delete':
      await cmdDelete(args[1]);
      break;
    case 'revoke-key':
      await cmdRevokeKey();
      break;
    case 'feedback':
      await cmdFeedback({
        message: getArg('--message'),
        project: getArg('--project'),
        command: getArg('--command'),
        context: getArg('--context'),
      });
      break;
    case 'delete-account':
      cmdDeleteAccount();
      break;
    case 'whoami':
      await cmdWhoami();
      break;
    case 'auth':
      cmdAuth(args[1]);
      break;
    case 'erase': {
      if (hasHelpFlag(args)) {
        printEraseUsage();
        break;
      }
      await cmdErase(parseEraseArgs(args));
      break;
    }
    case 'erasures': {
      if (hasHelpFlag(args)) {
        printErasuresUsage();
        break;
      }
      const parsed = parseErasuresArgs(args);
      if (parsed.action === 'get') {
        await cmdErasureGet(parsed.id, { jsonOutput: parsed.jsonOutput });
      } else {
        await cmdErasures(parsed.project, { jsonOutput: parsed.jsonOutput });
      }
      break;
    }
    case 'help':
    case '--help':
    case '-h':
    case undefined:
      showHelp();
      break;
    default:
      error(`Unknown command: ${command}. Run: npx @agent-analytics/cli help`);
  }
} catch (err) {
  error(err.message);
}
