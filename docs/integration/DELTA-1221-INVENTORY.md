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
| 042 | Integrated       | Retest: job → Fleet, warehouse & billing lists linked documents                                        |
| 045 | Integrated       | Retest: 8 server lists at /ops/warehouse/documents/$kind; recent list removed                          |
| 047 | Integrated       | Retest: GRN verification history; discrepancy category pickers                                         |
| 052 | Not integrated   | Paged billing preparations; billing exception assign/resolve                                           |
| 053 | Correction       | Paged billing history; ledger summary on SO/contract/job                                               |
| 058 | Not integrated   | Bank statements/sessions lists, resume                                                                 |
| 071 | Correction       | Artifact delivery history + guarded retry                                                              |
| 075 | Not integrated   | Typed report filters; drill-through by resource id                                                     |
| 086 | Not integrated   | Outbox monitor + retry                                                                                 |
| 087 | Correction       | Notification preferences from the catalogue; delivery retry                                            |
| 088 | Correction       | Automation handler catalogue; idempotency; duplicate-run 409                                           |

## WAREHOUSE-STOCK-001 / -002 / STORAGE-185

| BE       | Status                  | Gap / work                                                                                                                     |
| -------- | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| 168      | Integrated — retest D14 | Items: `packLevels[]` sent with POST/PUT (no separate UOM conversions); Edit item (PUT + stamp, 409 shown); Deactivate (stamp) |
| 169      | Integrated — retest D15 | Stock on hand reads `/stock/balances`; shows server `displayQuantity` / `palletEquivalent` (client pack maths removed)         |
| 170      | Integrated — retest D14 | Item form + detail: brand, secondary code, net content, storage class, commodity, shelf-life days and minimums                 |
| 171      | Integrated — retest D15 | Production date on PL / GRN / verify lines; produced-from/to on outbound lines; expiry-after-production checked                |
| 172      | Integrated — retest D15 | Origin / HS per line on PL, GRN, verify and outbound (defaults from item); shown on lots and line tables                       |
| 173      | Integrated — retest D15 | Lots & expiry page (`/stock/lots`, paged) with production/expiry, origin/HS, pallet, location, receipt provenance              |
| 174      | Integrated — retest D16 | Pallets page (list + register); GRN verify split into pallets (sum = counted); pallet on GRN/outbound lines                    |
| 175      | Integrated — retest D17 | Shelf-life rules page (GET/PUT, approve); near-expiry filter `expiringWithinDays` on Lots; FEFO stays server-side              |
| 176      | Integrated — retest D18 | GRN form + detail: supplier, invoice, delivery note, truck, driver, containers, seal, bill of entry, received by, dock         |
| 177      | Integrated — retest D18 | Pack-level weights/size/CBM on items; measured weights/CBM + override reason on GRN and outbound lines; GRN totals             |
| 178 (P0) | Integrated              | Retest: GRN exceptions (idempotent), Setup mappings, charge only after confirm                                                 |
| 179      | Integrated              | Retest: /ops/warehouse/damage-report and /portal/damage-report                                                                 |
| 180      | Integrated              | Retest: driver, phone, delivery note, release status (line measurements: BE-177)                                               |
| 181      | Integrated              | Retest: export packing list in release-order and dispatch print/export                                                         |
| 182 (P0) | Integrated              | Retest: statement imports, /ops/warehouse/reconciliations, three-way, stock count                                              |
| 183      | Integrated              | Retest: /ops/warehouse/period-statement + XLSX/CSV; /portal/stock-statement                                                    |
| 184      | Integrated — retest D22 | Stock ageing page (`/stock/ageing`, as-of date, age bands, Unknown kept separate)                                              |
| 185 (P0) | Integrated              | Retest: /ops/warehouse/storage-multi-site preview → save → confirm; single-site kept                                           |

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
