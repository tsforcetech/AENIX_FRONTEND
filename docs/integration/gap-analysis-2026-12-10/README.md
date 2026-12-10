# Gap report — project plan v2.0 vs current version (2026-12-10)

**Plan:** `AENIX_Complete_Project_Documentation_v2.0.md` in AENIX `docs/requirements/` — Part C masters (M001–M095) and Part H (M096–M101); Part D/E operations (OP001–OP012) and portals; Part F/G accounts (AC001–AC012, FIN-001 package); Part I reports (RP001–RP008); Parts B/C/J/K platform, security and definition of done.
**Current version:** backend AENIX `99ffc21`, contract `1.0.0-p12-002` (1,039 operations); frontend `main` after FE-INT-07-F (print and export) — live at the GitHub Pages app.
**Method:** each planned item was checked read-only against the backend handoff (`docs/handoff/FRONTEND-IMPLEMENTATION-v1`), backend source and the frontend's live routes. No server was called. Items that could not be confirmed from source are marked _Unverified_ in the area files.

## Overall position

| Area                                        | Planned | Done (BE + FE) | Screen pending (API ready) | Backend partial | Backend missing | Waiting on a decision |
| ------------------------------------------- | ------: | -------------: | -------------------------: | --------------: | --------------: | --------------------: |
| Masters & configuration                     |     109 |             33 |                          1 |              49 |              18 |                     8 |
| Operations & portals                        |     150 |             78 |                          6 |              52 |              10 |                     4 |
| Accounts / finance                          |     140 |             27 |                         14 |              30 |              36 |                    33 |
| Reports, documents, notifications, security |     198 |             83 |                          6 |              57 |              25 |                    27 |
| **Total**                                   | **597** |  **221 (37%)** |                     **27** |         **188** |          **89** |                **72** |

What this means:

- **Done (37%)** — usable end to end today.
- **Screen pending (27)** — the frontend's next work; no backend change needed (lists in each area file, "Frontend pending").
- **Backend partial / missing (277)** — handed over in [`BACKEND-HANDOFF.md`](BACKEND-HANDOFF.md) as 74 grouped items (13 are P1).
- **Waiting on a decision (72)** — mostly finance posting/policy (FIN-001 accountant sign-off), security (SEC-001) and owner scope choices; see the decisions section of the handoff.

## Biggest gaps (business view)

1. **Completed jobs cannot be invoiced.** Completing job, trip or PO work never creates a billable charge; the billing workbench only sees storage, handling and recurring charges (GAP-OPS-01, LIVE-037).
2. **Quotation and contract lines cannot be edited or deleted**, and job lines cannot be removed (GAP-OPS-02, LIVE-008). The frontend adds edit/delete wherever the API allows it (FE-INT-07-G).
3. **Whole finance modules have no backend:** fixed assets (AC009), budgets (AC010), expenses / employee claims and advances / petty cash (AC006). Credit and debit notes are incomplete (GAP-FIN-03/08/09/10).
4. **Document numbers for quotations, jobs and purchase orders are not issued by the server** (GAP-PLT-01 = GAP-MST-08 = GAP-OPS-04, API-ISS-019).
5. **Notifications and emails are not wired end to end** — invitation and document delivery events have no consumer (GAP-PLT-02).
6. **Warehouse documents cannot be listed** (goods receipts, deliveries, transfers, counts, adjustments) (GAP-OPS-11, API-ISS-013).
7. **Exceptions & claims (OP012)** — no common exception register; vendor claims, customer complaints and resolution/closure have no backend (GAP-OPS-07…10).
8. **Many masters are create-only** (no edit or deactivate) and several planned masters have tables but no API (fleet maintenance/fuel/expense types, product category, packaging, handling profile, bank master) (GAP-MST-01…07).
9. **Reports are thinner than Part I** — 26 server reports vs 132 planned report views; rows cannot drill down to the record and some filters are ignored (GAP-PLT-04…06).
10. **Governance** — no configurable approval workflow, no business audit trail with old/new values, no general settings, no self-service password change or session list (GAP-PLT-09…12).

## Documentation findings for the backend team

- `P11-001-M001-M095-MASTER-COVERAGE.md` marks some masters "Verified" that have no table or endpoint (e.g. M037, M042–M044, M047, M048, M052, M056, M058, M065, M082, M091, M093, M094); the P11 matrix marks OP012.07 vendor claims "Verified" with no endpoint found.
- The handoff `operation-inventory.tsv` (1,027 operations) is 12 behind the contract (1,039), e.g. `GET /master/setup-readiness`, `GET /accounts/numbering-series`, `PUT /master/designations/{id}`.
- Backend finance reconciliations use a different AC numbering from plan Part F (DOC-P7-001); a mapping is needed (GAP-FIN-19).

## Files

- [`BACKEND-HANDOFF.md`](BACKEND-HANDOFF.md) — the handoff: recommended order, full index, every item with requirements and acceptance checks, decisions.
- [`masters.md`](masters.md), [`operations.md`](operations.md), [`accounts.md`](accounts.md), [`platform.md`](platform.md) — full coverage tables per planned item with evidence.

Related: `docs/integration/API-DISCREPANCIES.md` (API-ISS-001…026), `docs/integration/LIVE-E2E-REPORT-2026-12-10.md` (LIVE-001…041).
