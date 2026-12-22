# DELTA-1221 — frontend inventory against the Dec-21 backend delta

Backend candidate `5d7d4cf` (Development, V000056; `/api/v1/meta/version` confirmed 2026-12-21 06:44 UTC). Frontend base `f7cf3e4`. Status per stable BE ID: **Integrated** (retest only), **Correction** (exists, needs a targeted fix), **Not integrated** (no UI uses it yet), **Blocked** (needs a decision). Nothing in this list is closed; retest evidence goes into the D01–D40 record.

## HOTFIX-001 / WORKER-OPS-001 / WORKBENCH-001

| BE  | Status                  | Gap / work                                                                                                                                                                                                                                                                                                    |
| --- | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 001 | Integrated              | Retest revisions (D03)                                                                                                                                                                                                                                                                                        |
| 002 | Correction              | PO VAT code is free text; pick from VAT rates, show mixed-code 400                                                                                                                                                                                                                                            |
| 003 | Integrated              | —                                                                                                                                                                                                                                                                                                             |
| 004 | Integrated              | Stale code comment only                                                                                                                                                                                                                                                                                       |
| 005 | Correction              | Fuel/maintenance optional fields still marked required                                                                                                                                                                                                                                                        |
| 006 | Not integrated          | Customer credit notes (create/submit/independent approve); customer refund needs segregation of duties                                                                                                                                                                                                        |
| 007 | Correction              | Service edit blocked without cost view; server now keeps hidden cost                                                                                                                                                                                                                                          |
| 008 | Integrated — retest D08 | Delivery outcome shown as Queued / Sending / Accepted by provider / Delivered / Outcome unknown / Failed; no Resend while Ambiguous or Processing; toasts say "queued"                                                                                                                                        |
| 009 | Correction (bug)        | POD print sends the release-order id; must send the verified delivery-evidence id                                                                                                                                                                                                                             |
| 010 | Integrated — retest D11 | Preparation detail shows server lines, warnings and linked invoices (link to Accounts for sales/purchase invoices)                                                                                                                                                                                            |
| 011 | Integrated — retest D02 | Hard close with an Open AP/AR/GL control is explained before sending; the server 400 detail is shown                                                                                                                                                                                                          |
| 012 | Integrated              | Retest                                                                                                                                                                                                                                                                                                        |
| 013 | Integrated              | Retest                                                                                                                                                                                                                                                                                                        |
| 014 | Integrated — retest D02 | Customise dialog says "standard layout" when isDefault, else "your own layout, saved …"                                                                                                                                                                                                                       |
| 015 | Integrated              | Retest                                                                                                                                                                                                                                                                                                        |
| 016 | Integrated              | Retest                                                                                                                                                                                                                                                                                                        |
| 017 | Integrated — retest D02 | Setup page lists incompleteServices with plain missing set-up names and a link to Services                                                                                                                                                                                                                    |
| 018 | Correction (bug)        | Editing a user sends an empty phone, which now clears it; send null + explicit clear                                                                                                                                                                                                                          |
| 019 | Correction              | Finance reason fields; FX override only with `finance.fx_override`                                                                                                                                                                                                                                            |
| 039 | Integrated — retest D12 | New /ops/exceptions register (menu: Operations → Exceptions, gated by operations.warehouse.outbound_view): filters, source links by resource id, assign/reassign with stamp (operations.warehouse.discrepancy_resolve). Contract has no resolve endpoint for this register — resolve stays in the source area |
| 042 | Correction              | Job warehouse context: list documents, not counts                                                                                                                                                                                                                                                             |
| 045 | Not integrated          | Eight warehouse document list pages (replace the browser-local recent list)                                                                                                                                                                                                                                   |
| 047 | Not integrated          | GRN verification events; discrepancy category picker                                                                                                                                                                                                                                                          |
| 052 | Integrated — retest D11 | Preparations tab uses the paged, filtered server list (no browser-kept list); billing exceptions assign/resolve with stamp                                                                                                                                                                                    |
| 053 | Integrated — retest D11 | History paged (50) with state/date filters and linked invoices; read-only billing-ledger panel on sales order (Billing tab), contract (Overview) and job (Fleet, warehouse & billing); cost/margin only when sent                                                                                             |
| 058 | Not integrated          | Bank statements/sessions lists, resume                                                                                                                                                                                                                                                                        |
| 071 | Integrated — retest D08 | Document page "Email deliveries" (history) with Retry for Failed only; 409 explained                                                                                                                                                                                                                          |
| 075 | Integrated — retest D13 | Runner builds filters from filterMetadata (choice lists, required, dates, pickers); rows with resourceType/resourceId get "Open record" links                                                                                                                                                                 |
| 086 | Integrated — retest D08 | Automation monitor "System events" tab: status/event filters, paging, Retry for Failed/DeadLettered/Quarantined/RetryScheduled                                                                                                                                                                                |
| 087 | Integrated — retest D09 | Preferences grid from the catalogue (names, descriptions, mandatory, configured channels); delivery Retry for Failed only                                                                                                                                                                                     |
| 088 | Integrated — retest D09 | "Kinds of work" tab from the handler catalogue; Run now uses the catalogue to block finance/approval/switched-off handlers, sends an idempotency key, explains the duplicate-run 409. No automations were run against live                                                                                    |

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

| BE               | Status                          | Gap / work                                                                                                       |
| ---------------- | ------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| 199              | Correction                      | Quick quote saves in one call; move proposal to `proposalDetails`; duplicate action                              |
| 153              | Correction (bug, fixed in PR 1) | Manual over an agreed rate now needs an approved override; override request/approve/apply flow still to build    |
| 185 (commercial) | Integrated                      | Check the stale-calculation 409 message                                                                          |
| 144              | Not integrated                  | Line discount type/value; gross / discount / net                                                                 |
| 145              | Mostly integrated               | Show allocated package discount and server subtotal                                                              |
| 147              | Not integrated                  | Show carried-forward discounts on SO / contract / invoice                                                        |
| 143              | Not integrated                  | Service default vendor                                                                                           |
| 129              | Not integrated                  | Planned vendor on lines                                                                                          |
| 130              | Not integrated                  | Saved estimated cost; server profit / margin (replaces the client estimate)                                      |
| 131              | Not integrated                  | `costVisible` gate in commercial                                                                                 |
| 132              | Partial                         | Buying rate lookup with vendor for cost                                                                          |
| 186              | Not integrated                  | Project / site rate cards and scoped selection                                                                   |
| 146              | Not integrated                  | Document discount; server totals block                                                                           |
| 150              | Not integrated                  | Net-prices-only print                                                                                            |
| 151              | Not integrated                  | Customer default discount suggestion; `hasUnresolvedVat` badge                                                   |
| 133–137          | Not integrated                  | Structured proposal (`proposalDetails`), charge kinds, billing conditions; remove the 2,000-character text limit |
| 138              | Not integrated                  | Remittance bank (masked) on quotation                                                                            |
| 139              | Not integrated                  | Required documents from the master                                                                               |
| 140              | Not integrated                  | Ordered term clauses                                                                                             |
| 141              | Correction                      | Acceptance signatory fields                                                                                      |
| 142              | Not integrated                  | Server quotation templates (replace the 4 built-in ones)                                                         |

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
