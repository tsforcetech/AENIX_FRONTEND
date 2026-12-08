#!/usr/bin/env node
// Copies the request/response schemas used by live screens from the canonical AENIX OpenAPI
// contract into src/shared/contract/schemas.json (with contract version + SHA-256), so forms
// are driven by the published contract instead of hand-typed field lists.
// Usage: node scripts/sync-contract.mjs <path-to-AENIX>/contracts/openapi/openapi-v1.json
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

const src = process.argv[2];
if (!src) throw new Error('Pass the path to openapi-v1.json');
const raw = readFileSync(src);
const doc = JSON.parse(raw.toString('utf8'));
const S = doc.components.schemas;
// Every published API area: the live screens now cover all modules (FE-INT-02-C onwards).
const PREFIXES = ['/api/v1/'];
const EXTRA = ['DeactivateResponse'];

const wanted = new Set(EXTRA);
const refName = (s) => (s && s.$ref ? s.$ref.split('/').pop() : undefined);
const collect = (s) => {
  if (!s || typeof s !== 'object') return;
  const r = refName(s);
  if (r) {
    if (wanted.has(r)) return;
    wanted.add(r);
    collect(S[r]);
    return;
  }
  for (const v of Object.values(s)) if (v && typeof v === 'object') collect(v);
};
for (const [path, ops] of Object.entries(doc.paths)) {
  if (!PREFIXES.some((p) => path.startsWith(p))) continue;
  for (const op of Object.values(ops)) collect(op);
}
for (const n of [...wanted]) collect(S[n]);
const schemas = Object.fromEntries(
  [...wanted]
    .sort()
    .filter((n) => S[n])
    .map((n) => [n, S[n]]),
);
const out = {
  contractVersion: doc.info?.version,
  sha256: createHash('sha256').update(raw).digest('hex'),
  schemas,
};
writeFileSync(
  new URL('../src/shared/contract/schemas.json', import.meta.url),
  JSON.stringify(out, null, 1) + '\n',
);
// Run `npx prettier --write src/shared/contract/schemas.json` afterwards (format:check covers it).
console.log(`${Object.keys(schemas).length} schemas, contract ${out.contractVersion}, sha256 ${out.sha256}`);
