# DELTA-1221 — frontend inventory against the Dec-21 backend delta

Backend candidate `5d7d4cf` (Development, V000056; `/api/v1/meta/version` confirmed 2026-12-21 06:44 UTC). Frontend base `f7cf3e4`. Status per stable BE ID: **Integrated** (retest only), **Correction** (exists, needs a targeted fix), **Not integrated** (no UI uses it yet), **Blocked** (needs a decision). Nothing in this list is closed; retest evidence goes into the D01–D40 record.

## HOTFIX-001 / WORKER-OPS-001 / WORKBENCH-001

| BE  | Status           | Gap / work                                                                                             |
| --- | ---------------- | ------------------------------------------------------------------------------------------------------ |
| 001 | Integrated       | Retest revisions (D03)                                                                                 |
| 002 | Correction       | PO VAT code is free text; pick from VAT rates, show mixed-code 400                                     |
| 003 | Integrated       | —                                                                                                      |
| 004 | Integrated       | Stale code comment only                                                                                |
| 005 | Correction       | Fuel/maintenance optional fields still marked required                                                 |
| 006 | Not integrated   | Customer credit notes (create/submit/independent approve); customer refund needs segregation of duties |
| 007 | Correction       | Service edit blocked without cost view; server now keeps hidden cost                                   |
| 008 | Correction       | Portal invitations: show Queued/Ambiguous; no resend when Ambiguous                                    |
| 009 | Correction (bug) | POD print sends the release-order id; must send the verified delivery-evidence id                      |
| 010 | Correction       | Billing preparation detail: linked invoices                                                            |
| 011 | Integrated       | Show the open-controls 400                                                                             |
| 012 | Integrated       | Retest                                                                                                 |
| 013 | Integrated       | Retest                                                                                                 |
| 014 | Correction       | Dashboard preference `isDefault`                                                                       |
| 015 | Integrated       | Retest                                                                                                 |
| 016 | Integrated       | Retest                                                                                                 |
| 017 | Correction       | Setup readiness `incompleteServices[]` list                                                            |
| 018 | Correction (bug) | Editing a user sends an empty phone, which now clears it; send null + explicit clear                   |
| 019 | Correction       | Finance reason fields; FX override only with `finance.fx_override`                                     |
| 039 | Not integrated   | Central exceptions register + assign (needs a screen decision)                                         |
| 042 | Correction       | Job warehouse context: list documents, not counts                                                      |
| 045 | Not integrated   | Eight warehouse document list pages (replace the browser-local recent list)                            |
| 047 | Not integrated   | GRN verification events; discrepancy category picker                                                   |
| 052 | Not integrated   | Paged billing preparations; billing exception assign/resolve                                           |
| 053 | Correction       | Paged billing history; ledger summary on SO/contract/job                                               |
| 058 | Not integrated   | Bank statements/sessions lists, resume                                                                 |
| 071 | Correction       | Artifact delivery history + guarded retry                                                              |
| 075 | Not integrated   | Typed report filters; drill-through by resource id                                                     |
| 086 | Not integrated   | Outbox monitor + retry                                                                                 |
| 087 | Correction       | Notification preferences from the catalogue; delivery retry                                            |
| 088 | Correction       | Automation handler catalogue; idempotency; duplicate-run 409                                           |

## WAREHOUSE-STOCK-001 / -002 / STORAGE-185

| BE       | Status         | Gap / work                                                                                                                 |
| -------- | -------------- | -------------------------------------------------------------------------------------------------------------------------- |
| 168      | Correction     | Product `packLevels[]` in POST/PUT; edit + deactivate with stamp                                                           |
| 169      | Correction     | Stock on hand computes packs/pallets in the browser; use server `displayQuantity` / `palletEquivalent` / `levelQuantities` |
| 170      | Not integrated | Extended product fields                                                                                                    |
| 171      | Not integrated | Production dates on product list / GRN / outbound                                                                          |
| 172      | Partial        | Lot-level origin / HS overrides on lines                                                                                   |
| 173      | Not integrated | Lots page with receipt provenance                                                                                          |
| 174      | Not integrated | Pallets / LPN, split on verify                                                                                             |
| 175      | Not integrated | Shelf-life settings, FEFO, near-expiry                                                                                     |
| 176      | Not integrated | GRN supplier / truck / container / dock details                                                                            |
| 177      | Not integrated | Weights, dimensions, CBM, overrides                                                                                        |
| 178 (P0) | Not integrated | Receiving exceptions, mappings, billable generation with idempotency                                                       |
| 179      | Not integrated | Monthly damage report (ops + portal)                                                                                       |
| 180      | Partial        | Dispatch driver / phone / delivery note / release status                                                                   |
| 181      | Not integrated | Export packing list document                                                                                               |
| 182 (P0) | Not integrated | Vendor/customer stock statement import + reconciliation + stock count                                                      |
| 183      | Not integrated | Period stock statement + export                                                                                            |
| 184      | Not integrated | Stock ageing                                                                                                               |
| 185 (P0) | Not integrated | Multi-site storage calculation, annexure, vendor daily pallet import (single-site exists)                                  |

## COMMERCIAL-001 … 006

| BE               | Status                                       | Gap / work                                                                                                                                                                                                                                                         |
| ---------------- | -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 199              | Integrated — retest D-proposal               | Quick quote saves in one call; move proposal to `proposalDetails`; duplicate action                                                                                                                                                                                |
| 153              | Correction (bug, fixed in PR 1)              | Manual over an agreed rate now needs an approved override; override request/approve/apply flow still to build                                                                                                                                                      |
| 185 (commercial) | Integrated                                   | Check the stale-calculation 409 message                                                                                                                                                                                                                            |
| 144              | Not integrated                               | Line discount type/value; gross / discount / net                                                                                                                                                                                                                   |
| 145              | Mostly integrated                            | Show allocated package discount and server subtotal                                                                                                                                                                                                                |
| 147              | Not integrated                               | Show carried-forward discounts on SO / contract / invoice                                                                                                                                                                                                          |
| 143              | Not integrated                               | Service default vendor                                                                                                                                                                                                                                             |
| 129              | Not integrated                               | Planned vendor on lines                                                                                                                                                                                                                                            |
| 130              | Not integrated                               | Saved estimated cost; server profit / margin (replaces the client estimate)                                                                                                                                                                                        |
| 131              | Not integrated                               | `costVisible` gate in commercial                                                                                                                                                                                                                                   |
| 132              | Partial                                      | Buying rate lookup with vendor for cost                                                                                                                                                                                                                            |
| 186              | Not integrated                               | Project / site rate cards and scoped selection                                                                                                                                                                                                                     |
| 146              | Not integrated                               | Document discount; server totals block                                                                                                                                                                                                                             |
| 150              | Not integrated                               | Net-prices-only print                                                                                                                                                                                                                                              |
| 151              | Not integrated                               | Customer default discount suggestion; `hasUnresolvedVat` badge                                                                                                                                                                                                     |
| 133–137          | Integrated (136 partial) — retest D-proposal | Structured proposal (`proposalDetails`), charge kinds, billing conditions; remove the 2,000-character text limit. 136: charge kind/rate text set from templates and shown/printed; per-line editing of charge kind on saved lines left to the line-pricing package |
| 138              | Integrated — retest D-proposal               | Remittance bank (masked) on quotation                                                                                                                                                                                                                              |
| 139              | Integrated — retest D-proposal               | Required documents from the master                                                                                                                                                                                                                                 |
| 140              | Integrated — retest D-proposal               | Ordered term clauses                                                                                                                                                                                                                                               |
| 141              | Integrated — retest D-proposal               | Acceptance signatory fields                                                                                                                                                                                                                                        |
| 142              | Integrated — retest D-proposal               | Server quotation templates (replace the 4 built-in ones)                                                                                                                                                                                                           |

## INVOICE-001

| BE  | Status         | Gap / work                                                                                |
| --- | -------------- | ----------------------------------------------------------------------------------------- |
| 155 | Not integrated | Service period (header/lines), clear on draft edit                                        |
| 156 | Not integrated | Customer contact                                                                          |
| 157 | Not integrated | Branch / TRN                                                                              |
| 158 | Not integrated | Remittance bank picker; privileged remittance editor                                      |
| 159 | Partial        | Annexure is server-side; map blocked-artifact responses; invoice from billing preparation |
| 160 | Correction     | Offer TAX_INVOICE only for posted invoices                                                |
| 164 | Not integrated | Customer project on invoices                                                              |
