#!/usr/bin/env node
// R3-PERM: generate src/shared/auth/operation-permissions.json from the AENIX contract's `x-permission`.
//
//   node scripts/gen-operation-permissions.mjs <openapi.json>
//   npx prettier --write src/shared/auth/operation-permissions.json
//
// One entry per operation, keyed "METHOD /path" (path exactly as in the contract):
//   [authMode, required (ALL), anyOf (ANY)]             — the common case
//   [authMode, required, anyOf, rules]                  — when the operation publishes conditionalRules
// rules = [{ when, required, anyOf }] (the `{ condition, permission }` form is normalised to the same shape).
// `codes` lists every permission code the contract names anywhere in x-permission (required, anyOf,
// conditional, sensitiveFields, conditionalRules) — the frontend may gate only on these.
import { readFileSync, writeFileSync } from 'node:fs';

const src = process.argv[2];
if (!src) {
  console.error('usage: node scripts/gen-operation-permissions.mjs <openapi.json>');
  process.exit(2);
}
const doc = JSON.parse(readFileSync(src, 'utf8'));
const METHODS = ['get', 'post', 'put', 'patch', 'delete'];
const operations = {};
const codes = new Set();
let missing = 0;

for (const [path, item] of Object.entries(doc.paths ?? {})) {
  for (const m of METHODS) {
    const op = item[m];
    if (!op) continue;
    const x = op['x-permission'];
    if (!x) {
      missing++;
      continue;
    }
    const required = [...(x.required ?? [])];
    const anyOf = [...(x.anyOf ?? [])];
    for (const k of ['required', 'anyOf', 'conditional', 'sensitiveFields'])
      for (const c of x[k] ?? []) codes.add(c);
    const rules = (x.conditionalRules ?? []).map((r) => ({
      when: r.when ?? r.condition ?? '',
      required: r.required ?? (r.permission ? [r.permission] : []),
      anyOf: r.anyOf ?? [],
    }));
    for (const r of rules) for (const c of [...r.required, ...r.anyOf]) codes.add(c);
    const entry = [x.authMode ?? 'Authenticated+MFA', required, anyOf];
    if (rules.length) entry.push(rules);
    operations[`${m.toUpperCase()} ${path}`] = entry;
  }
}

const out = {
  source: {
    title: doc.info?.title ?? '',
    version: doc.info?.version ?? '',
    operations: Object.keys(operations).length,
    withoutXPermission: missing,
  },
  codes: [...codes].sort(),
  operations,
};
const target = new URL('../src/shared/auth/operation-permissions.json', import.meta.url);
writeFileSync(target, `${JSON.stringify(out)}\n`);
console.log(
  `wrote ${target.pathname}: ${out.source.operations} operations, ${out.codes.length} codes, ${missing} without x-permission`,
);
