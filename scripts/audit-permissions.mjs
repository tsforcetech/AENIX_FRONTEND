#!/usr/bin/env node
// R3-PERM permission audit (handoff C1): compares what the frontend gates on with the contract's x-permission.
//
//   node scripts/audit-permissions.mjs [--json] [--calls]
//
// Reads src/shared/auth/operation-permissions.json (generate it with scripts/gen-operation-permissions.mjs).
// Checks, in order:
//   1. CODE   — every permission-code literal in src (non-test) exists in the contract (typos, invented codes).
//   2. ROUTE  — every live route with a declared main operation (`api` in src/app/live.ts) gates on that
//               operation's x-permission: `permission` = the single required code, or `anyPermission` = anyOf.
//   3. MENU   — every menu item / settings link / alias gates the same way as the live route it opens.
//   4. MASTER — every master registry resource: `view` = GET list, `manage` = POST create.
//   5. CALL   — every API call site resolves to a contract path (heuristic: unresolved templates are skipped).
//   6. FILE   — per file, gate codes that no operation called from that file publishes (review list, heuristic).
// Exit code is 1 when checks 1–4 find a mismatch; 5–6 are informational.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const args = new Set(process.argv.slice(2));
const perms = JSON.parse(readFileSync(join(ROOT, 'src/shared/auth/operation-permissions.json'), 'utf8'));
const CODES = new Set(perms.codes);
const OPS = perms.operations;
const findings = [];
const add = (check, file, detail, owner = '') => findings.push({ check, file, detail, owner });

// ---------- source files ----------
function walk(dir, out = []) {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(ts|tsx)$/.test(n) && !/\.test\.(ts|tsx)$/.test(n) && !n.endsWith('.d.ts')) out.push(p);
  }
  return out;
}
const files = walk(join(ROOT, 'src')).filter((f) => !/src\/(prototype|test|domain)\//.test(f));
const text = Object.fromEntries(files.map((f) => [relative(ROOT, f), readFileSync(f, 'utf8')]));

/** Package that owns a file in the R3 split (for the hand-off list). */
export function ownerOf(file) {
  if (
    /features\/commercial\/(Quotation|SalesOrder|PricedLine|LineCost|line-cost|commercial-cost)/.test(file) ||
    /features\/pricing-rates\/.*Override/.test(file)
  )
    return 'r3-com';
  if (
    /features\/(finance\/.*[Pp]ro-?[Ff]orma|ops-warehouse\/.*(Output|output)|portal\/live\/Vendor)/.test(file)
  )
    return 'r3-con';
  if (/features\/(ops-billing\/automation|ops-exceptions|ops-jobs\/.*[Cc]onver)/.test(file)) return 'r3-ops';
  return 'r3-perm';
}

// ---------- 1. permission-code literals ----------
const CODE_RE = /['"`]((?:[a-z]+_?)+(?:\.[a-z0-9_]+){1,3})['"`]/g;
const MODULES = new Set(perms.codes.map((c) => c.split('.')[0]));
/**
 * Literals that look like codes but are not gates, or codes the backend checks without publishing them.
 * Each entry needs a reason; everything else must be in the contract.
 */
const NOT_GATES = [
  {
    file: 'src/shared/permissions/roles.ts',
    reason: 'prototype role matrix (module.resource prefixes), not live gates',
  },
  {
    file: 'src/features/automation/automation-api.ts',
    reason: 'automation handler keys and outbox event labels',
  },
  {
    file: 'src/features/identity-admin/admin-api.ts',
    codes: ['identity.privilege.delegate', 'identity.privilege.approve'],
    reason: 'high-risk catalogue codes used to label permission rows, not gates',
  },
];
const UNPUBLISHED = [
  {
    code: 'documents.financial_report.print',
    reason:
      'checked in DocumentGenerationAndExportService for financial document types but not listed in x-permission of POST /documents/generate (backend ask)',
  },
];
const skipped = (file, code) =>
  NOT_GATES.some((n) => n.file === file && (!n.codes || n.codes.includes(code))) ||
  UNPUBLISHED.some((u) => u.code === code);
const codeSites = {};
for (const [file, src] of Object.entries(text)) {
  for (const m of src.matchAll(CODE_RE)) {
    const code = m[1];
    if (!MODULES.has(code.split('.')[0])) continue;
    if (/\.(ts|tsx|json|css|svg|png|pdf|csv|xlsx|com)$/.test(code)) continue;
    // A literal ending in "." is a wildcard prefix; `foo.*` checks are not codes.
    const line = src.slice(0, m.index).split('\n').length;
    const ctx = src.split('\n')[line - 1];
    if (/import |from '|queryKey|key:|\bt\(|i18n/.test(ctx)) continue;
    if (skipped(file, code)) continue;
    (codeSites[file] ??= new Set()).add(code);
    if (!CODES.has(code) && !code.endsWith('.*'))
      add('CODE', `${file}:${line}`, `'${code}' is not in any x-permission`, ownerOf(file));
  }
}

// ---------- 5. call sites ----------
const consts = {};
for (const src of Object.values(text))
  for (const m of src.matchAll(/(?:const|let)\s+([A-Za-z_$][\w$]*)\s*=\s*(['`])([^'`\n]*)\2/g))
    if (m[3].startsWith('/api/') || m[3].startsWith('${')) consts[m[1]] ??= m[3];
function expand(s, depth = 0) {
  return s.replace(/\$\{([^}]+)\}/g, (_, e) => {
    const name = e.trim();
    if (depth < 5 && consts[name] !== undefined) return expand(consts[name], depth + 1);
    return '{*}';
  });
}
const contractPaths = [...new Set(Object.keys(OPS).map((k) => k.split(' ')[1]))];
const seg = (p) => p.split('?')[0].replace(/\/+$/, '').split('/');
function matchPath(fe) {
  const a = seg(fe);
  return contractPaths.filter((cp) => {
    const b = seg(cp);
    if (a.length !== b.length) return false;
    return a.every(
      (x, i) => x === b[i] || x === '{*}' || /^\{.+\}$/.test(b[i]) || (x.includes('{*}') && b[i]),
    );
  });
}
const METHOD_OF = { get: 'GET', post: 'POST', put: 'PUT', patch: 'PATCH', delete: 'DELETE' };
const calls = [];
for (const [file, src] of Object.entries(text)) {
  for (const m of src.matchAll(/(['`])(\/api\/v1[^'`\n]*|\$\{[A-Z_][\w]*\}[^'`\n]*)\1/g)) {
    const raw = m[2];
    const path = expand(raw);
    if (!path.startsWith('/api/v1')) continue;
    // A declaration (`const X = '/api/v1/...'`) is a base, not a call.
    const before = src.slice(Math.max(0, m.index - 40), m.index);
    if (/(?:const|let)\s+[\w$]+\s*=\s*$/.test(before)) continue;
    const win = src.slice(Math.max(0, m.index - 60), m.index + raw.length + 160);
    const direct = /api\.(get|post|put|patch|delete)\s*(?:<[^(]*>)?\(\s*$/.exec(
      src.slice(Math.max(0, m.index - 120), m.index),
    );
    const named = /method:\s*'(get|post|put|patch|delete|GET|POST|PUT|PATCH|DELETE)'/.exec(win);
    const method = direct ? METHOD_OF[direct[1]] : named ? named[1].toUpperCase() : '';
    const line = src.slice(0, m.index).split('\n').length;
    const hits = matchPath(path);
    const dynamic = /\{\*\}[^/]|[^/]\{\*\}/.test(path);
    calls.push({ file, line, method, path, hits });
    const base = !hits.length && contractPaths.some((cp) => cp.startsWith(`${path.split('?')[0]}/`));
    if (path.includes('...') || base) continue;
    if (!hits.length && !dynamic && !/\{\*\}$/.test(path.split('?')[0]))
      add('CALL', `${file}:${line}`, `${method || '?'} ${path} — no contract path`, ownerOf(file));
    else if (hits.length && method && !hits.some((h) => OPS[`${method} ${h}`]))
      add(
        'CALL',
        `${file}:${line}`,
        `${method} ${path} — path exists, method not in contract`,
        ownerOf(file),
      );
  }
}

// ---------- 6. per-file gate codes vs called operations ----------
for (const [file, codes] of Object.entries(codeSites)) {
  const fileCalls = calls.filter((c) => c.file === file && c.hits.length);
  if (!fileCalls.length) continue;
  const published = new Set();
  for (const c of fileCalls)
    for (const h of c.hits)
      for (const [k, v] of Object.entries(OPS))
        if (k.endsWith(` ${h}`) && (!c.method || k.startsWith(`${c.method} `))) {
          for (const x of [...v[1], ...v[2], ...(v[3] ?? []).flatMap((r) => [...r.required, ...r.anyOf])])
            published.add(x);
        }
  const stray = [...codes].filter((c) => CODES.has(c) && !published.has(c));
  if (stray.length && args.has('--calls'))
    add(
      'FILE',
      file,
      `gates on ${stray.join(', ')} — not published by the operations called here`,
      ownerOf(file),
    );
}

// ---------- 2–4. route, menu, settings and master gates (loaded through Vite) ----------
async function loadApp() {
  const { createServer } = await import('vite');
  const server = await createServer({
    root: ROOT,
    configFile: join(ROOT, 'vite.config.ts'),
    mode: 'production',
    server: { middlewareMode: true, hmr: false, ws: false },
    appType: 'custom',
    logLevel: 'error',
  });
  try {
    return {
      live: await server.ssrLoadModule('/src/app/live.ts'),
      menu: await server.ssrLoadModule('/src/app/live-menu.ts'),
      settings: await server.ssrLoadModule('/src/app/settings-catalog.ts'),
      registry: await server.ssrLoadModule('/src/features/master-data/registry.ts'),
      ops: await server.ssrLoadModule('/src/shared/auth/operation-permissions.ts'),
    };
  } finally {
    await server.close();
  }
}

const app = await loadApp();
const compareGate = (gate, apis) => app.ops.gateMismatch(gate, apis);
let routesWithApi = 0;
for (const r of app.live.LIVE_ROUTES) {
  if (!r.api) continue;
  routesWithApi++;
  const why = compareGate(r, r.api);
  if (why) add('ROUTE', `live.ts ${r.path}`, why, 'r3-perm');
}
const routeGate = (to) => {
  const r = app.live.liveRouteFor(to);
  return r?.api ? r : undefined;
};
const menuItems = app.menu.LIVE_STAFF_MODULES.flatMap((g) =>
  g.items.map((i) => ({ ...i, where: `menu ${g.label}` })),
);
const settingsLinks = app.settings.SETTINGS_SECTIONS.flatMap((s) =>
  s.links.map((l) => ({ ...l, where: `settings ${s.key}` })),
);
for (const i of [...menuItems, ...settingsLinks]) {
  const r = routeGate(i.to);
  if (!r) continue;
  const why = compareGate(i, r.api);
  if (why) add('MENU', `${i.where} ${i.label} (${i.to})`, why, 'r3-perm');
}
for (const r of app.registry.MASTER_RESOURCES) {
  const base = r.path.split('?')[0];
  for (const [method, code] of [
    ['GET', r.view],
    ['POST', r.manage],
  ]) {
    const op = OPS[`${method} ${base}`];
    if (!op) {
      if (method === 'GET')
        add('MASTER', `registry ${r.key}`, `${method} ${base} is not in the contract`, 'r3-perm');
      continue;
    }
    if (op[1].length && !op[1].includes(code))
      add(
        'MASTER',
        `registry ${r.key}`,
        `${method === 'GET' ? 'view' : 'manage'} = ${code}; ${method} ${base} needs ${op[1].join(' + ')}`,
        'r3-perm',
      );
  }
}

// ---------- report ----------
const resolved = calls.filter((c) => c.hits.length).length;
const summary = {
  contract: perms.source,
  sourceFiles: files.length,
  callSites: calls.length,
  callSitesResolved: resolved,
  liveRoutes: app.live.LIVE_ROUTES.length,
  liveRoutesWithOperation: routesWithApi,
  findings: findings.length,
  unpublishedCodes: UNPUBLISHED,
  byCheck: Object.fromEntries(
    ['CODE', 'ROUTE', 'MENU', 'MASTER', 'CALL', 'FILE'].map((c) => [
      c,
      findings.filter((f) => f.check === c).length,
    ]),
  ),
};
if (args.has('--json')) console.log(JSON.stringify({ summary, findings }, null, 2));
else {
  console.log('R3-PERM permission audit');
  console.log(JSON.stringify(summary, null, 2));
  for (const f of findings) console.log(`${f.check.padEnd(6)} ${f.owner.padEnd(7)} ${f.file} — ${f.detail}`);
}
process.exit(findings.some((f) => ['CODE', 'ROUTE', 'MENU', 'MASTER'].includes(f.check)) ? 1 : 0);
