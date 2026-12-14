> **Superseded by [BACKEND-HANDOFF-FINAL-2026-12-14.md](../BACKEND-HANDOFF-FINAL-2026-12-14.md).**

# Backend handoff — missing and partial sections (plan v2.0 vs current build)

**Date:** 2026-12-10 · **From:** frontend (AENIX_FRONTEND) · **To:** backend (AENIX, Antigravity) · **Plan baseline:** `docs/requirements/AENIX_Complete_Project_Documentation_v2.0.md` (Parts C–K) · **Backend baseline:** AENIX `99ffc21`, contract `1.0.0-p12-002`.

This hands over every planned capability that the backend does not yet provide, or provides only partly, so the frontend can finish the screens. Each item states the business need, what the frontend needs, acceptance checks, priority and the decisions it depends on. **Contract shapes are proposals: the backend team designs the final API and publishes it in `contracts/openapi/` before the frontend binds to it.** Nothing here authorises posting, migrations or production changes; FIN-001 / SEC-001 / owner decisions still apply.

Priority: **P1** blocks a core business flow · **P2** important for completeness · **P3** nice to have.

## 1. Recommended order (P1 first)

| #   | Item                                                                                                                | Area                                        | Why it matters                                                                                        |
| --- | ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| 1   | **GAP-MST-01** Fleet and resource taxonomies: maintenance type, fuel type, resource expense type (M093, M094, M091) | Masters & configuration                     | Fleet maintenance cannot be recorded (no maintenance/fuel/expense types; LIVE-021)                    |
| 2   | **GAP-OPS-01** Verified completion creates one billable charge                                                      | Operations & portals                        | Completed jobs cannot be invoiced (LIVE-037)                                                          |
| 3   | **GAP-OPS-02** Line edit / delete / cancel                                                                          | Operations & portals                        | Quotation/contract lines cannot be corrected (LIVE-008)                                               |
| 4   | **GAP-OPS-05** Billing workbench reads and actions                                                                  | Operations & portals                        | Billing preparation lists/lines missing, so invoices cannot be prepared from the workbench            |
| 5   | **GAP-OPS-07** Exception register and outbound discrepancy list                                                     | Operations & portals                        | No single place to see and resolve operational exceptions                                             |
| 6   | **GAP-OPS-11** Warehouse list endpoints and register filters                                                        | Operations & portals                        | Goods receipts, deliveries, transfers, counts cannot be listed (API-ISS-013, LIVE-016)                |
| 7   | **GAP-FIN-03** Credit/debit note completion                                                                         | Accounts / finance                          | Credit and debit notes cannot be completed end to end (API-ISS-020)                                   |
| 8   | **GAP-FIN-05** Bank reconciliation lists                                                                            | Accounts / finance                          | Bank reconciliation sessions/imports cannot be listed or resumed                                      |
| 9   | **GAP-FIN-08** Expenses and petty cash                                                                              | Accounts / finance                          | Expense vouchers, claims, employee advances and petty cash have no backend (daily transaction AC-T09) |
| 10  | **GAP-PLT-01** Server-side document numbering (M081)                                                                | Reports, documents, notifications, security | Quotation, job and PO numbers are not issued by the server (API-ISS-019)                              |
| 11  | **GAP-PLT-02** Notification and delivery pipeline wiring                                                            | Reports, documents, notifications, security | Invitation and document emails / notifications never leave the outbox                                 |
| 12  | **GAP-PLT-03** Document resolver alignment and portal printing                                                      | Reports, documents, notifications, security | Receipts, payments, GRN, picking and period reports cannot print server documents (API-ISS-026)       |
| 13  | **GAP-PLT-04** Report row identity, drill-down, filters                                                             | Reports, documents, notifications, security | Report rows cannot open the underlying record; several filters are ignored                            |

**Duplicates across areas (deliver once):** server-side document numbering = GAP-MST-08 = GAP-OPS-04 = GAP-PLT-01 (API-ISS-019) · approval workflow = GAP-MST-10 = GAP-PLT-11 · business audit trail = GAP-MST-11 = GAP-PLT-09 · general ERP settings = GAP-MST-09 = GAP-PLT-12 · My Work = GAP-OPS-12 = GAP-PLT-08.

## 2. Full index

| Item       | Title                                                                                                                                                                                           | Priority | Area                                        |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | ------------------------------------------- |
| GAP-MST-01 | Fleet and resource taxonomies: maintenance type, fuel type, resource expense type (M093, M094, M091)                                                                                            | P1       | Masters & configuration                     |
| GAP-MST-02 | Warehouse masters: product category, packaging type, handling profile, product lifecycle, zone/location lifecycle (M052, M056, M058, M053, M050, M051, M057)                                    | P2       | Masters & configuration                     |
| GAP-MST-03 | Freight taxonomies: transport mode, shipment type, load type, cargo type, container/equipment type, vehicle type; conditional zone and HS code (M037, M038, M039, M042, M043, M044, M047, M048) | P2       | Masters & configuration                     |
| GAP-MST-04 | Bank master (M065)                                                                                                                                                                              | P2       | Masters & configuration                     |
| GAP-MST-05 | Writable reference taxonomy store: reason codes, address types, lost-enquiry reasons, Incoterms, execution methods, document categories (M079, M023, M099, M016, M027, M090, M071)              | P2       | Masters & configuration                     |
| GAP-MST-06 | Customer and vendor profile completeness (M011, M013, M016, M018, M074, CC02, CC08)                                                                                                             | P2       | Masters & configuration                     |
| GAP-MST-07 | Lifecycle completeness for create-only masters (M008-M010, M014, M015, M017, M028, M040, M041, M054, M055, M059, M063, M064, M066, M067, M072, M074, M081, FX rates)                            | P2       | Masters & configuration                     |
| GAP-MST-08 | Server-side document numbering for all documents (M081)                                                                                                                                         | P2       | Masters & configuration                     |
| GAP-MST-09 | General ERP settings (M082)                                                                                                                                                                     | P3       | Masters & configuration                     |
| GAP-MST-10 | Approval workflow master and maker-checker coverage (M078, CC04)                                                                                                                                | P2       | Masters & configuration                     |
| GAP-MST-11 | Business audit trail and audit configuration (M080, CC03)                                                                                                                                       | P2       | Masters & configuration                     |
| GAP-MST-12 | Rate and price list completeness (M031, M032, M033, M034, M030 package pricing)                                                                                                                 | P2       | Masters & configuration                     |
| GAP-MST-13 | Import/export for masters and extra mapping adapters (M085, M100, CC01)                                                                                                                         | P2       | Masters & configuration                     |
| GAP-MST-14 | Fleet resource masters: update and allocation profile depth (M045, M046, M095, M092)                                                                                                            | P2       | Masters & configuration                     |
| GAP-MST-15 | Contract defects in existing masters (reference only, already raised)                                                                                                                           | P2       | Masters & configuration                     |
| GAP-MST-16 | Part H masters M096-M098 and M10                                                                                                                                                                | P3       | Masters & configuration                     |
| GAP-OPS-01 | Verified completion creates one billable charge                                                                                                                                                 | P1       | Operations & portals                        |
| GAP-OPS-02 | Line edit / delete / cancel                                                                                                                                                                     | P1       | Operations & portals                        |
| GAP-OPS-03 | Quotation lifecycle completeness                                                                                                                                                                | P2       | Operations & portals                        |
| GAP-OPS-04 | Server-side document numbering for commercial, job and procurement documents                                                                                                                    | P2       | Operations & portals                        |
| GAP-OPS-05 | Billing workbench reads and actions                                                                                                                                                             | P1       | Operations & portals                        |
| GAP-OPS-06 | Aggregation and availability flags for SO, contract, project and job                                                                                                                            | P2       | Operations & portals                        |
| GAP-OPS-07 | Exception register and outbound discrepancy list                                                                                                                                                | P1       | Operations & portals                        |
| GAP-OPS-08 | Vendor Claims (OP012.07)                                                                                                                                                                        | P2       | Operations & portals                        |
| GAP-OPS-09 | Customer Complaints (OP012.08)                                                                                                                                                                  | P2       | Operations & portals                        |
| GAP-OPS-10 | Missing/lost model, damaged/excess disposition and Resolution & Closure                                                                                                                         | P2       | Operations & portals                        |
| GAP-OPS-11 | Warehouse list endpoints and register filters                                                                                                                                                   | P1       | Operations & portals                        |
| GAP-OPS-12 | My Work completeness (OP001)                                                                                                                                                                    | P2       | Operations & portals                        |
| GAP-OPS-13 | Fleet masters and trip fixes                                                                                                                                                                    | P2       | Operations & portals                        |
| GAP-OPS-14 | Job context links                                                                                                                                                                               | P2       | Operations & portals                        |
| GAP-OPS-15 | Procurement details                                                                                                                                                                             | P3       | Operations & portals                        |
| GAP-OPS-16 | Portal gaps                                                                                                                                                                                     | P2       | Operations & portals                        |
| GAP-OPS-17 | Shared import engine                                                                                                                                                                            | P3       | Operations & portals                        |
| GAP-OPS-18 | Read-back of commercial configuration and lifecycle guards                                                                                                                                      | P2       | Operations & portals                        |
| GAP-OPS-19 | Warehouse billing and POD validation fixes                                                                                                                                                      | P2       | Operations & portals                        |
| GAP-FIN-01 | Workbench aggregation                                                                                                                                                                           | P2       | Accounts / finance                          |
| GAP-FIN-02 | Collection follow-up and credit-control reads                                                                                                                                                   | P2       | Accounts / finance                          |
| GAP-FIN-03 | Credit/debit note completion                                                                                                                                                                    | P1       | Accounts / finance                          |
| GAP-FIN-04 | Bulk vendor payment preparation                                                                                                                                                                 | P2       | Accounts / finance                          |
| GAP-FIN-05 | Bank reconciliation lists                                                                                                                                                                       | P1       | Accounts / finance                          |
| GAP-FIN-06 | Cash/bank overview, charges/interest, cash count                                                                                                                                                | P2       | Accounts / finance                          |
| GAP-FIN-07 | Cheques: received cancel and list shape                                                                                                                                                         | P2       | Accounts / finance                          |
| GAP-FIN-08 | Expenses and petty cash                                                                                                                                                                         | P1       | Accounts / finance                          |
| GAP-FIN-09 | Fixed assets                                                                                                                                                                                    | P2       | Accounts / finance                          |
| GAP-FIN-10 | Budgets                                                                                                                                                                                         | P3       | Accounts / finance                          |
| GAP-FIN-11 | Job and resource costing                                                                                                                                                                        | P2       | Accounts / finance                          |
| GAP-FIN-12 | Recurring journals and expenses                                                                                                                                                                 | P3       | Accounts / finance                          |
| GAP-FIN-13 | Opening import and carry forward                                                                                                                                                                | P2       | Accounts / finance                          |
| GAP-FIN-14 | Inter cost centre reclassification                                                                                                                                                              | P3       | Accounts / finance                          |
| GAP-FIN-15 | VAT gaps                                                                                                                                                                                        | P2       | Accounts / finance                          |
| GAP-FIN-16 | Closing governance                                                                                                                                                                              | P2       | Accounts / finance                          |
| GAP-FIN-17 | Prepaid and accrued expenses                                                                                                                                                                    | P2       | Accounts / finance                          |
| GAP-FIN-18 | Finance document email                                                                                                                                                                          | P3       | Accounts / finance                          |
| GAP-FIN-19 | Spec provenance and numbering (documentation, P2)                                                                                                                                               | P2       | Accounts / finance                          |
| GAP-PLT-01 | Server-side document numbering (M081)                                                                                                                                                           | P1       | Reports, documents, notifications, security |
| GAP-PLT-02 | Notification and delivery pipeline wiring                                                                                                                                                       | P1       | Reports, documents, notifications, security |
| GAP-PLT-03 | Document resolver alignment and portal printing                                                                                                                                                 | P1       | Reports, documents, notifications, security |
| GAP-PLT-04 | Report row identity, drill-down, filters                                                                                                                                                        | P1       | Reports, documents, notifications, security |
| GAP-PLT-05 | Report depth for partial reports2                                                                                                                                                               | P2       | Reports, documents, notifications, security |
| GAP-PLT-06 | Missing reports2 (RP002.03, RP003.02, RP003.09, RP005.12), P3 (others)                                                                                                                          | P2       | Reports, documents, notifications, security |
| GAP-PLT-07 | Async export and scheduled report lifecycle2                                                                                                                                                    | P2       | Reports, documents, notifications, security |
| GAP-PLT-08 | My Work completeness (OP001.01-.04)2                                                                                                                                                            | P2       | Reports, documents, notifications, security |
| GAP-PLT-09 | Business audit trail and audit reads (M080, RP008.01-.04)2 (needed for SEC-001 acceptance)                                                                                                      | P2       | Reports, documents, notifications, security |
| GAP-PLT-10 | Credential lifecycle (M076, Part B s5.1)2                                                                                                                                                       | P2       | Reports, documents, notifications, security |
| GAP-PLT-11 | Approval workflow and reason-code masters (M078, M079)2                                                                                                                                         | P2       | Reports, documents, notifications, security |
| GAP-PLT-12 | General ERP settings (M082)2                                                                                                                                                                    | P2       | Reports, documents, notifications, security |
| GAP-PLT-13 | Documents administration reads and versioning2                                                                                                                                                  | P2       | Reports, documents, notifications, security |
| GAP-PLT-14 | Notification preferences and catalogue2                                                                                                                                                         | P2       | Reports, documents, notifications, security |
| GAP-PLT-15 | Automation safety and catalogue2                                                                                                                                                                | P2       | Reports, documents, notifications, security |
| GAP-PLT-16 | Dashboards3                                                                                                                                                                                     | P3       | Reports, documents, notifications, security |
| GAP-PLT-17 | Reports hub extras3                                                                                                                                                                             | P3       | Reports, documents, notifications, security |
| GAP-PLT-18 | Channels beyond email3 (DECISION)                                                                                                                                                               | P3       | Reports, documents, notifications, security |
| GAP-PLT-19 | Contract publication for platform endpoints2                                                                                                                                                    | P2       | Reports, documents, notifications, security |
| GAP-PLT-20 | Release evidence and MCP3                                                                                                                                                                       | P3       | Reports, documents, notifications, security |

## 3. Masters & configuration

All proposals below are requirements only: "proposed; backend to design the contract". The frontend binds to whatever contract is published in AENIX `contracts/openapi/`.

### GAP-MST-01 Fleet and resource taxonomies: maintenance type, fuel type, resource expense type (M093, M094, M091)

- Plan: Part C 2K rows M091/M093/M094; FSD 3.12; API-ISS-011, LIVE-021, LIVE-022.
- Missing: no endpoints although tables `[master].[MaintenanceTypes]`, `[FuelTypes]`, `[ResourceExpenseTypes]` exist (V000016). `maintenanceTypeId` is required by `POST /operations/fleet/maintenance/schedules|records`; `fuelTypeId` by vehicles, equipment, `/fleet/fuel`; `expenseTypeId` by trip expenses/tolls.
- Frontend needs (proposed): paged list, get, create, update, activate/deactivate for each master with the FSD fields. M093: code/name, class (preventive/corrective/inspection), permitted resource type, interval defaults (days/km/hours), document requirements. M094: energy class, UOM, active. M091: resource category (fleet/warehouse/equipment), expense class, UOM, direct/shared, receipt required, posting role code, allocation reference. Concurrency stamp, reason on deactivate, permission codes (view/manage, e.g. under master.fleet.*).
- Acceptance: lists return seeded/created rows; creating a maintenance schedule with a listed type succeeds; duplicate code 409; deactivated type is rejected for new use but kept on history; null maintenanceTypeId returns 400 with problem+json (LIVE-022); FSD positive-interval validation.
- Priority: P1 (blocks fleet maintenance flow OP009). Dependencies: none (no FIN-001 for the taxonomy itself; posting role codes are labels only until FIN-001). Related: API-ISS-011, LIVE-021, LIVE-022.

### GAP-MST-02 Warehouse masters: product category, packaging type, handling profile, product lifecycle, zone/location lifecycle (M052, M056, M058, M053, M050, M051, M057)

- Plan: Part C 2F; FSD 3.8, 3.12; STOCK-001 for FIFO/FEFO.
- Missing: no API for ProductCategories (hierarchy), PackagingTypes (dimensions, tare, capacity, default UOM), WarehouseHandlingProfiles (tracking flags, temperature, shelf life, picking strategy, allowed conditions) although tables exist (V000023). Products: create/list only (no get by id, update, deactivate). Zones: no update/deactivate. Locations: no update. Stock conditions read-only.
- Frontend needs (proposed): list/get/create/update/deactivate for the three masters; product get/update/deactivate with owner+SKU uniqueness; zone/location update and deactivate with a block when stock is present; stock-condition manage (available/reservable flags).
- Acceptance: product can be created with listed category/packaging/profile ids; acyclic category hierarchy enforced; tracking flags immutable once stock exists (controlled migration); owner+SKU unique; deactivating a zone/location with stock returns 409 with reason; audit written.
- Priority: P2. Dependencies: STOCK-001 for FIFO/FEFO option. Related: LIVE-021, API-ISS-013.

### GAP-MST-03 Freight taxonomies: transport mode, shipment type, load type, cargo type, container/equipment type, vehicle type; conditional zone and HS code (M037, M038, M039, M042, M043, M044, M047, M048)

- Plan: Part C 2E; FSD 3.8. M047/M048 are conditional (X).
- Missing: `ReferenceCodes` categories TransportModes, CargoCategories, EquipmentTypes, VehicleTypes are not seeded and nothing writes ReferenceCodes (only SQL seed); ShipmentTypes/ShipmentLoadTypes have 4 read-only rows each. Routes, services, vehicles, equipment use free-text codes (`transportMode`, `vehicleTypeCode`, `equipmentTypeCode`). No transport-zone or HS-code table/endpoint, though the coverage doc says Verified.
- Frontend needs (proposed): one manageable reference-code API (or dedicated endpoints) with list/create/update/deactivate per category, validating that dependent fields reference an active code. M038: add cross-trade; M047 zone with member locations, parent, version; M048 code with edition, jurisdiction, effective dates, leading zeros preserved.
- Acceptance: each taxonomy is seeded and editable; vehicle/route/equipment accept only active codes; deactivated code stays on history; M047 rejects overlapping zones at pricing time (proposed).
- Priority: P2 for M037/M042-M044 (free text works meanwhile); P3 for M038/M039 manage and conditional M047/M048. Dependencies: owner scope confirmation for conditional items.

### GAP-MST-04 Bank master (M065)

- Plan: Part C 2G M065; Part H M066 bank links; FSD 3.1 bank details.
- Missing: `[master].[Banks]` exists (V000015) with no endpoint; `bankId` on company-bank and vendor-bank accounts cannot be populated (FE hides it). No customer bank accounts at all (see GAP-MST-06).
- Needs (proposed): list/create/update/deactivate with code/name/country/SWIFT-BIC/branch directory; format validation if SWIFT present; read access for finance roles.
- Acceptance: bank selectable on company and vendor bank account create; invalid BIC rejected; bank identity not treated as an account.
- Priority: P2. Dependencies: none. Related: LIVE-021, API-ISS-020.

### GAP-MST-05 Writable reference taxonomy store: reason codes, address types, lost-enquiry reasons, Incoterms, execution methods, document categories (M079, M023, M099, M016, M027, M090, M071)

- Plan: Part C M079 (shared taxonomy for lost, cancellation, variance, adjustment, reversal, termination, price revision, vehicle replacement, trip cancellation), M023 as a filtered view, M099 (financial adjustment reason, embedded in M079), M027 edition/mode.
- Missing: `GET /master/references/{category}` and view endpoints only; permission `master.reference.manage` exists but no write route. Seeded ReasonCodes has 3 rows; LostEnquiryReasons 3 rows; no per-reason remarks-required flag, entity/action applicability, or category field exposed.
- Needs (proposed): create/update/deactivate for reference codes with category, applicable entity/action, remarks-required flag, stable code; a read API filtered by entity/action so each controlled transition can require a coded reason; seed the FSD reason categories (after owner confirmation).
- Acceptance: transitions that require a reason accept only active codes of the applicable category; codes never reused; no edits to controlled lifecycle states.
- Priority: P2 (reasons are required on audited transitions). Dependencies: owner confirmation of seed list. Related: LIVE-021, API-ISS-016.8.

### GAP-MST-06 Customer and vendor profile completeness (M011, M013, M016, M018, M074, CC02, CC08)

- Plan: FSD 3.1 (tabs General, Contacts, Addresses, Bank details, Commercial, Accounts, Documents, Portal and audit).
- Missing (customer/vendor DTOs checked): legal vs display name, company type (M015), trade licence number/expiry, registration number, website, customer salesperson (employee), default currency, assigned price list shown on the party, vendor service capabilities/routes/coverage; customer bank accounts (only vendor bank accounts exist in /accounts); party documents (number, issue/expiry, attachment, verification, reminders) per M074; contact update and fields (designation, department, responsibility, mobile, WhatsApp, purpose, primary per purpose) on create/update; address purpose and contact reference on create, address update, one default per purpose; duplicate-identity warning on normalized name and TRN; portal-authorized contacts; party change history.
- Needs (proposed): extend create/update DTOs and read DTOs with these fields; PUT for contacts and addresses; customer bank-account child with masking for non-finance users and independent verification like vendor banks; party document child resource tied to M072/M074; duplicate-candidate check returning warnings, not hard rejects.
- Acceptance: contact and address edit with concurrency stamp; second default for the same purpose rejected; masked bank fields hidden without finance permission; TRN duplicate yields a warning with candidate ids; expiry reminders feed M084 rules.
- Priority: P2. Dependencies: FIN-001 for party control account/subledger refs; SEC-001 for bank-approval actors. Related: API-ISS-009 (masking pattern), API-ISS-020.

### GAP-MST-07 Lifecycle completeness for create-only masters (M008-M010, M014, M015, M017, M028, M040, M041, M054, M055, M059, M063, M064, M066, M067, M072, M074, M081, FX rates)

- Plan: FSD 4 (deactivate referenced records, edit, concurrency token); API-ISS-017.7.
- Missing: no PUT and/or deactivate/activate on these masters (see table). Some PUTs elsewhere replace fully (omitted optional fields reset).
- Needs (proposed): PUT with concurrency stamp, activate/deactivate with reason on each; reject deletion of referenced rows; 404 (not 409) for unknown ids (API-ISS-015.3, 016.7).
- Acceptance: edit succeeds with a valid stamp and conflicts with a stale one; deactivated rows hidden from pickers but kept on history; VAT/rates edits create a new effective-dated version instead of overwriting.
- Priority: P2 for VAT types/rates, FX rates, bank accounts, payment methods, numbering; P3 for geography, categories, UOM.

### GAP-MST-08 Server-side document numbering for all documents (M081)

- Plan: Part C M081 (series for contract, project, amendment, trip, maintenance, warehouse documents; atomic; no reuse); API-ISS-019.
- Missing: `/accounts/numbering-series` covers finance documents only and is create-only. Enquiry, quotation, contract, SO, project, amendment, job, PO numbers are required request fields; the frontend generates timestamp numbers (not gap-free).
- Needs (proposed): numbering series per company/branch/document type/year with atomic allocation; make those fields optional so the server allocates; update/deactivate series with controlled counter actions and audit.
- Acceptance: omitted number yields a sequential unique number; concurrent creates never duplicate; counters cannot be edited without a controlled action.
- Priority: P2. Dependencies: FLOW-002 for the SO source path; accountant input for finance series gap policy. Related: API-ISS-019, API-ISS-017.4.

### GAP-MST-09 General ERP settings (M082)

- Plan: Part C M082 (language, timezone, date/number formats, rounding defaults); FSD "typed/versioned settings".
- Missing: no settings API; only company profile. FE `src/features/settings` is prototype and not in LIVE_ROUTES.
- Needs (proposed): typed, versioned key/value settings with read for all staff and manage for admins; no secrets.
- Acceptance: each setting has type, default, validation and audit; rounding defaults referenced by documents.
- Priority: P3. Dependencies: FIN-001 for rounding policy.

### GAP-MST-10 Approval workflow master and maker-checker coverage (M078, CC04)

- Plan: Part C M078; FSD 4.1 (sensitive classes: vendor bank, posting profile, VAT rules, privileged access, high-impact price overrides, numbering, contract amendments, material rate changes, period reopen); routine entries need no extra approval.
- Missing: no configurable workflow (entity/event, condition, approval sequence, reviewer role, escalation, version). Current controls are hard-coded and uneven: vendor bank verify, posting-profile approve, privilege requests have maker-checker; price overrides are write-only (API-ISS-015.1); contract activation by creator allowed (LIVE-039); SoD returns inconsistent codes 400/409/422 (LIVE-011).
- Needs (proposed): workflow definitions (list/create/version/activate), a pending-review inbox and approve/reject with reason for sensitive master changes, self-approval prevention, consistent status code for SoD refusal.
- Acceptance: a configured sensitive change stays Pending until a different authorized reviewer approves; creator cannot approve; rejected change is not applied; audit shows both actors.
- Priority: P2. Dependencies: SEC-001 (approver roles/thresholds "to be confirmed"), FIN-001 for finance classes.

### GAP-MST-11 Business audit trail and audit configuration (M080, CC03)

- Plan: Part C M080; FSD 4.1 audit fields (entity, action, changed fields, old/new masked, actor, UTC, reason, review actor/status, correlation id, version).
- Missing: only `GET /identity/audit` returning security events (no old/new values, reason, review, version; untyped DTO, API-ISS-012.2). No per-entity history for masters, no configuration of masking/retention/reader roles.
- Needs (proposed): entity-scoped history read (entityType, entityId) for masters with masked old/new values; typed audit DTO; admin read of masking/retention policy (core audit not disableable).
- Acceptance: editing a master writes an audit row visible via the history read; bank values never in clear; ordinary roles cannot modify audit rows.
- Priority: P2. Dependencies: SEC-001 (retention). Related: API-ISS-012.

### GAP-MST-12 Rate and price list completeness (M031, M032, M033, M034, M030 package pricing)

- Plan: FSD 3.3 (rate matching, reject ambiguous ties/overlaps at configuration time, price priority, overrides with permission+reason, fixed package price allocation); RATE-001.
- Missing: no line update/retire on rate cards and price lists (API-ISS-015.6); no overlap/ambiguity rejection at configuration (lookup returns MultipleMatches, LIVE-041); override requests are write-only, no review (API-ISS-015.1); storage/handling basis values unvalidated (ISS-015.5); pricing.* 403 for the owner role (LIVE-005, LIVE-034).
- Needs (proposed): line update/retire with effective dates; overlap validation or explicit priority/specificity field; override list/approve/reject; published enumerations; rate-lookup permission usable by quotation preparers.
- Acceptance: overlapping active lines for the same dimensions are rejected (or resolved by explicit priority); an override stays Requested until reviewed; lookup with negotiated plus list rates returns deterministic result per approved rule.
- Priority: P2. Dependencies: RATE-001 (priority, tiers, overrides, margin validation, package fixed-price allocation), FIN-001 (allocation rounding).

### GAP-MST-13 Import/export for masters and extra mapping adapters (M085, M100, CC01)

- Plan: FSD 4 (template, preview, row errors, retry); M085 adapters for customer/vendor rate and fleet expense imports; Part H opening balance, bank statement, financial expense mapping.
- Missing: adapters ReleaseOrder, CustomerPriceList, VendorPriceList, StorageRate, FleetExpense deferred; no opening-balance/bank-statement/expense mapping; bank statement import accepts raw lines/CSV with no mapping profile (sheet/header, date/decimal format, direction, currency, fingerprint, version); no import for customers/vendors/services/products; only customer/vendor export.
- Needs (proposed): extend the import engine document types and mapping profile fields; master import templates with staged preview and duplicate behaviour; staged bank-statement preview with duplicate detection and no auto-posting.
- Acceptance: a saved mapping profile drives a bank statement import preview; duplicate statement lines flagged; master import is idempotent on retry; no posting from import alone.
- Priority: P2 (rate/expense adapters), P3 (master bulk import). Dependencies: FIN-001 for opening balances. Related: API-ISS-024.

### GAP-MST-14 Fleet resource masters: update and allocation profile depth (M045, M046, M095, M092)

- Plan: FSD 3.12; Part H M045/M049/M095 lease/fixed-asset ref, expense/cost-centre mapping; M092 allocation profile.
- Missing: no PUT for vehicles, drivers, equipment (odometer, insurance/registration expiry, capacity, default driver cannot be corrected); M092 request has only code/name/scope/costPool/basis (no period, denominator, rounding/residual, version, update); no leased/fixed-asset reference; driver "Own" without employee accepted.
- Needs (proposed): PUT with stamp for these three; versioned allocation profile with period/denominator/rounding; asset/lease reference fields; validation of own driver link.
- Acceptance: expiry edit blocks allocation when lapsed; allocation profile with zero denominator rejected; version history retained.
- Priority: P2. Dependencies: FIN-001 for allocation accounting.

### GAP-MST-15 Contract defects in existing masters (reference only, already raised)

- Items: API-ISS-009 (service PUT overwrites masked cost), LIVE-032/033 + API-ISS-017.1 (master exchange-rate DTO collision, 500), API-ISS-017.2 (unguarded period transitions), API-ISS-017.4/.5 (500 on duplicate, reasons discarded), LIVE-026 (setup readiness green with zero VAT rates), LIVE-001/002/003/012/029 (master validation and consistency), LIVE-004/005 (owner role lacks tax.config._/pricing._), LIVE-028 (company PUT response). Not re-raised; fix status tracked in those ids.
- Priority: P2 (LIVE-004/005 were Blockers for the owner account).

### GAP-MST-16 Part H masters M096-M098 and M101 (fixed asset category, depreciation profile, budget category, recurring financial template)

- Plan: Part H table; AC009, AC010, AC006.11, AC008.03.
- Missing: no fixed-asset, depreciation, budget or recurring expense/journal template API or tables in the contract (only billing recurring generation exists). M099 depends on GAP-MST-05; M100 on GAP-MST-13.
- Needs (proposed): after owner accepts the M096-M101 scope and FIN-001 approves assumptions, backend to design effective-versioned masters with the Part H fields, unique template-period, no unapproved automatic posting.
- Acceptance: deferred until decisions; then CRUD + versioning + audit per Part H.
- Priority: P3. Dependencies: owner scope acceptance, FIN-001 (depreciation method/useful life/residual, recurring posting).

## 4. Operations & portals

All contract descriptions below are requirements; "proposed; backend to design the contract". Permission codes and DTO names are for the backend to choose within existing conventions. Plan refs are to `AENIX_Operations_FSD_v1.0.md` (FSD) and the Screen Inventory (INV).

### GAP-OPS-01 Verified completion creates one billable charge (P1)

- **Plan:** FSD s2 (Close journey), s2.1 (M089 trigger e.g. "per trip / verified completion"), s4 ("Billing charge carries source event..."), s5 ("Complete service -> eligible"), OP007.10 acceptance ("Completion creates ... eligible charge only once"), OP007.11, OP011.01/.02.
- **Missing:** `JobService...CompleteAsync`, trip POD verification and PO fulfillment verification record `BillingEligibilityReferenceId` but do not create a `billing.BillableCharges` row. Only `BillingWorkbenchService.GenerateRecurringChargesAsync` (BWS:376) and `StorageBillingService` (:616, :855) call `CreateOrReplayChargeInTxAsync`. Result: LIVE-037, billing preparation for a job is impossible, Billing tab "Job-wise" is always empty.
- **Frontend needs (proposed):** after a line/trip/fulfillment is completed or corrected, `GET /operations/billing/charges?jobId=` returns the customer charge(s) with: job, job service line, SO line, contract/version, project, quantity/UOM, rate and rate source/version snapshot, currency, tax profile, billing trigger and grouping from the billing profile, eligibility state and reason when not yet eligible (for example trigger = month-end or milestone), source event id. `GET /jobs/{id}/billing-context` returns charges, preparations/draft invoice refs, billed vs remaining quantity (read-only Accounts refs) and `BillingIntegrationAvailable=true`.
- **Acceptance:**
  - Completing a service line with an eligible billing profile creates exactly one charge; retry with the same idempotency key returns the same charge.
  - Partial completion creates a charge for the completed quantity only; a second completion adds a second non-overlapping charge; total never exceeds ordered quantity.
  - `correct` on a completion supersedes or adjusts the charge through the existing correction ledger (no silent edit); a charge already reserved or invoiced blocks or routes to an adjustment.
  - Verified trip POD (fleet) and verified PO fulfillment (vendor cost) follow the same rule; a hybrid job counts the customer line once.
  - Missing rate or unresolved RATE-001 ambiguity creates an exception record (not a zero charge) visible in the billing exceptions list.
  - Vendor-direction obligations are created only for outsourced work and are visible with `operations.billing.vendor_cost_view`.
- **Dependencies/decisions:** RATE-001 (rate anchor/precedence), FIN-001 (tax profile, accrual), M089 trigger semantics. **Related:** LIVE-037, LIVE-015, API-ISS-014, P6-001 CS083-CS087, CS100.

### GAP-OPS-02 Line edit / delete / cancel (P1 quotation and contract, P2 others)

- **Plan:** OP003.02 ("Add lines; load rates; save"), OP004.02/.04 ("add service", "amend rates"), OP002.03, OP007.04 ("update", independent statuses, "Hold/cancel unperformed scope"), FSD s2.2 Job/service transitions.
- **Missing today:** no update or delete for quotation lines (only POST `/lines`, `/packages`), contract lines (`/lines`, `/lines/enhanced`, `/packages`), enquiry requirements (POST only), project milestones (no delete/list), job vendor assignment (replace only), job cost components (add only), job service lines (PUT only, no delete or per-line cancel). Present for comparison: SO lines PUT+DELETE, PO lines PUT+DELETE.
- **Frontend needs (proposed):**
  - Quotation: while Draft (and PendingApproval returned to Draft), edit and remove a line or a package; a package removal removes its expanded lines. Lines of a submitted/approved quotation change only through a revision.
  - Contract: edit/remove lines while Draft; once Active, only via the existing amendment flow; allow ending a line (effective-to) without deleting history.
  - Enquiry requirement: edit/remove while enquiry is open.
  - Job: remove a service line while the job is Draft with no execution; after confirm, cancel the unperformed quantity with a reason (keep history, quantity already completed untouched); remove or cancel a vendor assignment that has no PO/fulfillment; reverse an erroneous cost component via adjustment, not delete.
  - Milestone: delete or cancel while not complete; list endpoint.
  - All use the current concurrency stamp, return 409 on stale stamp, 400 with reason on illegal state, and are audited.
- **Acceptance:**
  - Draft quotation line edit/delete recalculates server totals and clears `UnpricedDraft` readiness (resolves the LIVE-008 path: convert, then price lines, then submit).
  - Editing a line on an Approved/Accepted quotation is rejected with a message pointing to revision.
  - Contract line removal on Active contract is rejected; amendment path unchanged.
  - Job line cancel cannot go below completed quantity and releases SO allocation for the cancelled part.
  - Every operation writes an audit/history row (reason, actor, before/after).
- **Priority split:** quotation and contract P1 (blocks LIVE-008 flow and routine corrections); enquiry requirements, job lines, assignments, milestones P2. **Dependencies:** none. **Related:** API-ISS-016.3, LIVE-008, LIVE-010.

### GAP-OPS-03 Quotation lifecycle completeness (P2)

- **Plan:** FSD s2.2 Quotation: Draft -> Sent -> Accepted -> Partially/Fully Converted; revised, rejected, expired. INV OP003 actions "Send, revise, duplicate, convert to SO, create contract, print".
- **Missing:** nothing sets Issued/Sent or Superseded; customer rejection only as `approve` with decision Rejected (`RejectQuotationAsync` unmapped); no duplicate; expiry marking rule unverified (only the `ExpiringQuotation` notification event is consumed); no transition guards on cancel/revision (API-ISS-016.3, 016.5); e-mail dispatch Unverified.
- **Needs:** explicit Send/Issue action (records sent time/recipient, moves to Sent), customer-reject with reason, automatic or on-demand Expired, Superseded set when a revision is issued, duplicate-as-new-draft, server-side transition matrix returned (allowed next actions) so the UI does not guess.
- **Acceptance:** each transition validated, 409/400 on illegal; status history rows; accepted version immutable; duplicate copies lines with fresh rates only on request.
- **Related:** API-ISS-016.3/.5/.6, LIVE-009.

### GAP-OPS-04 Server-side document numbering for commercial, job and procurement documents (P2)

- **Plan:** "Users must never type document numbers" (FSD common convention: server-generated business number). **Missing:** API-ISS-019. **Needs:** numbering series per company/branch/document type for ENQ, QTN, CTR, PRJ, SO, SOA, CTA, JOB, PO; request fields optional; gap policy stated. **Acceptance:** create with null number returns server number; concurrent creates produce unique sequential numbers; existing client numbers still accepted during transition. **Related:** API-ISS-019.

### GAP-OPS-05 Billing workbench reads and actions (P1 preparation list/lines, P2 rest)

- **Plan:** OP011.06 ("Preview; reserve selected charges; create/open Accounts draft"), OP011.07, OP012.01 (billing exceptions "Assign; open").
- **Missing (API-ISS-014):** paged list of preparations (party, status, date) and preparation detail with lines (currently `lines: []`); history with paging and state filter including Reserved/Invoiced/Superseded and `customerProjectId`; map `ResolveExceptionAsync` (exists in service, no route) and assignment; billing preparation -> Accounts draft invoice link visible both ways (`sales-invoices/from-billing` exists in Accounts; preparation should show the draft invoice id/number and status).
- **Acceptance:** two users cannot reserve the same quantity (existing); cancelling a draft releases reservation and history shows it; resolve exception requires notes and sets Resolved with actor/time; list endpoints bounded and scoped by customer/warehouse/vendor.
- **Dependencies:** FIN-001 for posted-invoice status wording (read-only). **Related:** API-ISS-014.1-.3, LIVE-015.

### GAP-OPS-06 Aggregation and availability flags for SO, contract, project and job (P2)

- **Plan:** OP004.03/.08, OP005.05/.06, OP006.06, OP007.11/.12; FSD s4 (stage values shown separately; estimated vs committed vs completed vs invoiced).
- **Missing:** `BillingLedgerAvailable=false` hard-coded in SO billing-summary (SalesOrderService.cs:1946), contract/project overview (CommercialEnhancementsService.cs:1670) and job billing-context; `ActualCostAvailable=false` on projects; `GET /operations/billing/contribution` and `/history` lack `customerProjectId`/`salesOrderId`; no project-level cost/revenue/contribution; no link from SO to advances/receipts (OP006.06).
- **Needs (proposed):** read-only summaries per contract, project, SO and job from the common charge ledger: billable, reserved, invoiced (draft vs posted from Accounts), remaining, and cost stages (estimated, committed, completed-uninvoiced, invoiced) with contribution; advances/receipts referenced from Accounts for the SO/job. Flags reflect real availability.
- **Acceptance:** totals equal the sum of charge-ledger rows for the entity; no revenue/cost counted twice for a project aggregating jobs; amounts masked without the cost/profit permissions; posted amounts say "pending FIN-001" until approved.
- **Dependencies:** GAP-OPS-01, FIN-001. **Related:** API-ISS-016.11g, 016.10.

### GAP-OPS-07 Exception register and outbound discrepancy list (P1)

- **Plan:** OP012.01 (central queue: ID, type, source, customer/vendor, severity, owner, due, status; assign; "unique source/type/version"), OP012.03, FSD s2.2 Exception: Open -> Assigned -> Investigating -> Resolution Approved -> Closed; reopen with evidence.
- **Missing:** GET list/detail for outbound discrepancies (only POST create/resolve); no unified read across billing exceptions, inbound/outbound discrepancies, PO variances, portal problem reports; no common severity/owner/due/assign; states differ per module (warehouse Open/Investigating/DispositionRecorded/Closed; billing Open/Resolved; variance own).
- **Needs (proposed):** (a) `GET` list and detail for outbound discrepancies filtered by warehouse/customer/status/request/POD; (b) one read model "exceptions" returning a common row (id, type, source type+id+number, party, severity, owner, due, status, created) across the four sources with filters and paging, scoped by existing resource authorization; (c) assign/reassign action with reason on each source; (d) rerun of reconciliation does not duplicate a case.
- **Acceptance:** an exception appears once per source/type/version; assigning changes owner and writes audit; non-authorized customer/vendor rows excluded; sort by severity/due.
- **Dependencies:** SEC-001 for visibility matrix. **Related:** API-ISS-013.1, API-ISS-014.2.

### GAP-OPS-08 Vendor Claims (OP012.07) (P2)

- **Plan:** OP012.07 fields (responsible party, case, evidence, claim amount/currency, proposed remedy), actions (submit claim, record response, link credit/debit note); FSD s4 table "Loss claim / correction"; CS099.
- **Missing:** entire capability. **Needs:** claim case linked to an exception/PO/fulfillment/job; responsible party established before charging; evidence attachments; amount/currency; proposed remedy; vendor response; link to Accounts debit note or credit note by reference. Creating a claim must not create a payable adjustment ("Claim proposal does not create payable adjustment").
- **Acceptance:** submit, respond, close; cannot close with unresolved mandatory action; linked debit/credit note shown read-only; no GL posting from this module.
- **Dependencies:** FIN-001 (accountant) for any financial effect; SEC-001 approval authority. **Related:** P11-001-FUNCTIONAL-VIEW-120-COVERAGE (claims "Verified" without evidence).

### GAP-OPS-09 Customer Complaints (OP012.08) (P2)

- **Plan:** OP012.08 (customer, job/doc, complaint, category, contact, owner, resolution target; record, assign, reply, resolve; link existing exception without duplicate stock correction).
- **Missing:** only portal "report a problem" submissions (`POST /portal/customer/exceptions`) with admin review and collaboration threads. **Needs:** complaint case created from staff or portal submission; category list; owner; target date; communications scoped to customer; link to job/exception; resolve with corrective action.
- **Acceptance:** portal submission can be promoted to a case once; reply visible to the customer only via portal thread; complaint linked to an existing discrepancy does not post a second stock correction.
- **Dependencies:** owner decision on categories. **Related:** API-ISS-025.8.

### GAP-OPS-10 Missing/lost model, damaged/excess disposition and Resolution & Closure (P2)

- **Plan:** OP012.04 (SKU/lot, pending qty, confirmed lost qty, custody, evidence; classify, investigate, propose loss; "Unreceived expected goods not deducted from existing stock"), OP012.05 (release hold, return/dispose via adjustment, "Disposition changes stock through linked movement"), OP012.09 (approve resolution, apply linked correction, close/reopen, "Case closure preserves original source and adjustment IDs"), FSD s3 guardrails.
- **Missing:** outbound category is free text with only `ConfirmedTransitLoss` behavioural (API-ISS-013.5); no pending vs confirmed-loss quantities; no loss proposal/authority step; disposition does not return the linked stock movement/adjustment id (Unverified for inbound); no common resolution/closure/reopen.
- **Needs:** category catalogue; pending and confirmed-lost quantities per discrepancy; authorized loss disposition with approver; disposition result carries references to stock movement/adjustment/finance document; close blocked while mandatory actions open; reopen with new evidence; idempotent retry.
- **Acceptance:** later receipt reduces pending without erasing history; loss disposition changes stock only through a linked movement; closure keeps source and adjustment ids; no automatic financial liability.
- **Dependencies:** STOCK-001 (variance tolerance, loss), FIN-001, SEC-001. **Related:** API-ISS-013.5.

### GAP-OPS-11 Warehouse list endpoints and register filters (P1)

- **Plan:** INV OP010 "Registers"; OP010.01, .04, .09, .13-.15, .25-.28; FSD s3.
- **Missing (API-ISS-013):** paged lists, filterable by warehouse, customer, status, date, number, for GRNs, release orders, dispatches, PODs, returns, transfers, stock counts, stock adjustments (and outbound discrepancies, see GAP-OPS-07); inbound register to include GRNs and apply receiptStatus/verificationStatus/postingStatus/hasOpenDiscrepancy/customerSku (LIVE-016); outbound register to bind all declared filters; verification events returned on GRN detail; per-warehouse list for vendor/customer where portals need it.
- **Acceptance:** each list is scoped by customer/warehouse authorization, bounded page size, stable sort; register row links PL and GRN; filters actually change results.
- **Related:** API-ISS-013.1-.4, LIVE-016, API-ISS-024.5.

### GAP-OPS-12 My Work completeness (OP001) (P2)

- **Plan:** OP001.01-.04 (tasks with due/priority/owner, complete or reassign; follow-ups; pending approvals with current-version check; pending documents).
- **Missing:** `GET /my-work` covers four sources (quotations, jobs, portal submissions, finance drafts). `ActionRoute` is a backend-style path (for example `/commercial/quotations/{id}`, `/finance/documents/{id}`) that is not an app route, so the frontend maps by `RelatedRecordType`. Not included: follow-ups due, PO/amendment/override/vendor-bank approvals, missing or expiring job and vehicle documents, assigned fleet trips and warehouse tasks, task completion/reassignment.
- **Needs:** extra sources and a documented vocabulary of `RelatedRecordType` values; due date and priority on every item; approval items carry source version so a stale approval is rejected; endpoint (or action) to reassign where a task has an owner; activity status fields (API-ISS-016.2).
- **Acceptance:** only scoped items per user; item disappears after the source action completes; overdue computed in business time zone.
- **Related:** API-ISS-021.4, API-ISS-016.2, API-ISS-015.1.

### GAP-OPS-13 Fleet masters and trip fixes (P2)

- **Plan:** OP009.03, .06-.08, .11, .12.
- **Missing:** list/manage API for maintenance types, expense types, fuel types, vehicle/equipment types (LIVE-021; API-ISS-011.1/.2); 400 on null GUID instead of safe validation (LIVE-022); capacity check without mass-unit conversion KG<->TON and no trip edit after scheduling (LIVE-036); tracking events have no concurrency stamp (API-ISS-011.3).
- **Acceptance:** maintenance schedule and record can be created from the UI; capacity compares after UOM conversion or reports a clear convertible-unit message; a scheduled trip can be amended before allocation (with history).
- **Related:** LIVE-021, LIVE-022, LIVE-036, API-ISS-011.

### GAP-OPS-14 Job context links (P2)

- **Plan:** OP007.07 (inbound/outbound/stock context), OP007.11.
- **Missing:** `warehouse-context` future ids always null (API-ISS-013.6); no link from job service line to PL, GRN, release request, POD; `billing-context` see GAP-OPS-01/06.
- **Acceptance:** warehouse context lists PL/GRN/outbound request/release/POD ids and statuses for the job line; billing context lists charges and invoice references.

### GAP-OPS-15 Procurement details (P3 unless noted)

- **Plan:** OP008.02/.05/.07/.08, OP012.06.
- **Missing:** reject amendment route (API-ISS-010.3); unknown/inactive VAT code must return 400 and a tax-code read list (010.1, P2); variance base per line/fulfillment (010.2); "request corrected bill" action; `cost-status` posted-payable/payment flags hard-coded false (LIVE-035 500 on null contact/address, P2); purchase invoice approved while matching Unmatched (LIVE-040, SEC/FIN decision).
- **Acceptance:** each item returns the stated 400/404 rather than 500/silent success; amendment reject leaves PO unchanged and records reason.

### GAP-OPS-16 Portal gaps (P2)

- **Plan:** FSD s7 vendor "Upload GRN", "Release Orders"; customer/vendor scoped lists.
- **Missing (API-ISS-025):** `warehouseId` on vendor release orders (or a vendor warehouse list) so vendor GRN upload can be built; GET of the party's own submissions; customer warehouse list; declared party headers and responses; invitation link format.
- **Acceptance:** vendor can upload a GRN for a release order end to end; submissions list shows status and reviewer decision; no customer prices/margin exposed to vendors.
- **Related:** API-ISS-025.1,.2,.4,.5,.6.

### GAP-OPS-17 Shared import engine (P3)

- **Plan:** INV s3 / FSD s3 ("Excel/CSV, paste from Excel and manual row entry"; saved mapping; no duplicate posting on retry).
- **Missing (API-ISS-024):** remapping after validation has no effect (024.4); stamps/reason in query strings (024.2); no subset acceptance, job/job-line on outbound confirm, supplemental imports (024.10); adapters for ReleaseOrder, CustomerPriceList, VendorPriceList, StorageRate, FleetExpense deferred (P5-003); capability flag for finance effect (024.9).
- **Acceptance:** changing mapping then revalidating re-parses rows; a hand-picked row subset can be confirmed; replay of the same batch posts nothing twice.

### GAP-OPS-18 Read-back of commercial configuration and lifecycle guards (P2)

- **Plan:** OP003.02, OP004.02/.04, FSD s2.2.
- **Missing:** `PUT /quotations/{id}/commercial-config` and `/contracts/{id}/commercial-config` are write-only (DTOs return no terms/payment terms/billing profile/incoterm; enhanced contract line fields not returned); no contract status matrix (Review state absent); legacy `/contracts/{id}/amend` unguarded; project `Closed` still restricted; same user may create and activate (LIVE-039).
- **Acceptance:** GET returns saved values; illegal transitions return 400/409 with allowed-next list; project can close when no open jobs/charges.
- **Related:** API-ISS-016.4, 016.11, LIVE-039, LIVE-038.

### GAP-OPS-19 Warehouse billing and POD validation fixes (P2)

- **Missing:** storage `direction` not validated (400 expected) - LIVE-038 table row; mixed-UOM GRN handling charge should split per UOM (LIVE-014); POD rejected because dispatch date is in the future (LIVE-013); SoD same-user on GRN verify/outbound approve (LIVE-030, SEC-001).
- **Acceptance:** documented 400s with clear reason; handling charge created per UOM group; POD allowed on actual dispatch time rules.

## 5. Accounts / finance

All contracts below are requirements only ("proposed; backend to design the contract"). Posting-type actions stay behind FIN-001 and must use the existing policy gates (`IsPolicyApproved`, `UseApprovedPostingActivation`). Plan refs are to AENIX_Complete_Project_Documentation_v2.0.md Part F (lines 3442-3872) and Part G.5 (lines 3978-4177).

| Id         | Plan ref                           | Pri | Items                                                                               |
| ---------- | ---------------------------------- | --- | ----------------------------------------------------------------------------------- |
| GAP-FIN-01 | AC001.01/.02/.05/.06, G.5 AC00     | P2  | Workbench aggregation                                                               |
| GAP-FIN-02 | AC001.03, AC002.16                 | P2  | Collection follow-up and credit-control reads                                       |
| GAP-FIN-03 | AC002.07, AC003.07/.08, AC-T07/T08 | P1  | Credit/debit note completion                                                        |
| GAP-FIN-04 | AC003.15                           | P2  | Bulk vendor payment preparation                                                     |
| GAP-FIN-05 | AC004.08, AC004.07                 | P1  | Bank reconciliation session and import lists                                        |
| GAP-FIN-06 | AC004.01/.09/.10                   | P2  | Cash/bank overview, bank charges/interest, cash count                               |
| GAP-FIN-07 | AC005.08/.09                       | P2  | Cheque cancel (received), list shape/maturity filters                               |
| GAP-FIN-08 | AC006.01-.08, .10 (AC-T09, AC-B08) | P1  | Expense vouchers, claims, employee advances, petty cash                             |
| GAP-FIN-09 | AC009.01-.11, M096                 | P2  | Fixed assets and depreciation                                                       |
| GAP-FIN-10 | AC010.01-.08                       | P3  | Budgets and budget vs actual                                                        |
| GAP-FIN-11 | AC007.01/.06-.12                   | P2  | Job and resource costing                                                            |
| GAP-FIN-12 | AC008.03, AC006.11, AC-M1          | P3  | Recurring journals and expenses                                                     |
| GAP-FIN-13 | AC008.05, AC012.1                  | P2  | Opening balance import and carry forward                                            |
| GAP-FIN-14 | AC008.13                           | P3  | Inter cost centre reclassification                                                  |
| GAP-FIN-15 | AC011.07/.09/.10/.12               | P2  | VAT adjustment, return snapshot read/history, exceptions                            |
| GAP-FIN-16 | AC012.02/.05/.12                   | P2  | Closing checklist, accrual reconciliation, closing history, period-transition guard |
| GAP-FIN-17 | AC012.06/.07, AC-M09/M10           | P2  | Prepaid and accrued expense management                                              |
| GAP-FIN-18 | AC002.06                           | P3  | Finance document email                                                              |
| GAP-FIN-19 | Part F whole                       | P2  | AC numbering provenance (documentation)                                             |

### GAP-FIN-01 Workbench aggregation (BE-PARTIAL, P2)

- Missing: dashboard has only counts (draft/submitted/approved/open AP/accrued/variance). Plan needs AR, cash/bank, unbilled, accrual balances with ledger as-of separate from operational estimates; a pending-transactions queue (source, document, owner, due, posting/approval status); a pending-approvals inbox bound to document version; finance alerts (due, overdue, unmatched, period-open).
- Frontend needs (proposed): one read returning the above KPIs with as-of date; one paged queue read across finance document types; alert feed scoped by permission, deduplicated.
- Acceptance: totals tie to control accounts (`/reports/control-reconciliation/comprehensive`); completed items leave the queue; an approval acts on the exact version (stale rejected); alerts are read-only and acknowledgeable.
- Deps: SEC (scopes); notification catalogue. Related: API-ISS-017.9, API-ISS-021.

### GAP-FIN-02 Collection follow-up and credit-control reads (BE-MISSING, P2)

- Missing: follow-up log per customer/invoice (contact, promise date, notes, next action date), no auto payment; GET lists for credit policies and credit holds (POST-only today).
- Needs: create/list/update follow-up entries with history preserved; open-item reads carry last follow-up and promise date; list credit policies/holds.
- Acceptance: marking a follow-up done never changes settlement; history append-only; scoped by customer visibility.
- Related: LIVE report note on `/ar/credit-policies` 405 on GET.

### GAP-FIN-03 Credit/debit note completion (BE-PARTIAL, P1)

- Missing: customer credit notes lack list, submit, cancel; approve/post do not check DocumentType (security, API-ISS-020.4) and have no SoD (020.5). Vendor credit/debit: only create + reverse, no list/detail/submit/approve/post lifecycle visible. Plan requires reference to original invoice/line, remaining-correctable-amount cap, tax correction, reason, allocate or refund.
- Needs: list/detail/submit/approve/cancel for customer credit notes and vendor adjustments, maker/checker, view permission separate from invoice view.
- Acceptance: cannot exceed remaining correctable amount; wrong document type returns 404/400; approver differs from preparer; credit larger than open balance leaves unapplied credit.
- Deps: FIN-001 (tax correction, revenue vs deferred liability). Related: API-ISS-020.4/.5.

### GAP-FIN-04 Bulk vendor payment preparation (BE-MISSING, P2)

- Needs: preview of selected due invoices grouped per vendor/bank/currency with stable batch key, per-vendor checks (verified bank account, holds, duplicate drafts, available advances), approve, and creation of linked payment vouchers; no bank transmission.
- Acceptance: replay with same batch key creates no duplicates; unverified vendor bank blocks line; batch total = sum of vouchers. Deps: FIN-001 for posting.

### GAP-FIN-05 Bank reconciliation lists (BE-PARTIAL, P1)

- Needs: `GET` sessions (bank account, status, date, paging) and statement-import list (file hash, period, row counts); fix Location headers; 400 not 500 on missing stamp; optional enforcement of zero unexplained difference before approve (accountant decision).
- Acceptance: frontend can reopen a session without device-local ids. Related: API-ISS-020.1/.2/.3/.7.

### GAP-FIN-06 Cash/bank overview, charges/interest, cash count (BE-PARTIAL/MISSING, P2)

- Needs: per cash/bank account book balance, reconciled balance, unreconciled count, last statement date; standalone bank charge/interest draft with tax and evidence that first matches an existing statement line; cash count record (date, denominations, book balance, signed variance, approval, shortage/overage draft).
- Acceptance: count never overwrites balance; fee posted once (matched line not re-posted). Deps: FIN-001.

### GAP-FIN-07 Cheques: received cancel and list shape (BE-PARTIAL, P2)

- Needs: cancel for received cheques (reverse once, keep history); received list paged with state, maturity range, party filters; maturity-range read excluding cleared/cancelled.
- Related: API-ISS-020.10. Deps: FIN-001 (PDC clearing vs memo model, Part G.4).

### GAP-FIN-08 Expenses and petty cash (BE-MISSING, P1)

- Plan: AC006.01-.08, .10 and daily shortcut AC-T09. Missing: expense voucher (register, draft/submit/approve/post) with expense/asset account, payee, tax and evidence, dimensions (job, vehicle, warehouse, project, cost centre), source uniqueness; employee claim with receipts, duplicate-receipt detection, no self-approval; reimbursement clearing employee payable; employee advance and settlement (applied + returned + remaining reconciles); petty cash ledger with custodian, count, replenishment (contra) and settlement. Reuse ops trip/warehouse expense sources without double posting.
- Acceptance: FIN-T posting fixtures G.3 (claim 200 -> payable; reimburse; advance 300 not expense; settle 250 + 50 cash); source expense cannot be vouchered twice.
- Deps: FIN-001 (roles: employee payable, employee advance, petty cash). Related: operations/fleet/expenses.

### GAP-FIN-09 Fixed assets (BE-MISSING, P2; P1 if cutover needs asset opening)

- Plan AC009.01-.11, M096 (Part H). Missing entirely: asset register linked to vehicle/equipment (M045/M095), acquisition via asset clearing, capitalization, opening, depreciation calculation/posting schedule (one posting per asset+period), transfer, improvement, disposal, write-off, history roll-forward tying to GL.
- Acceptance: G.3/G.6 FIN-T10 (240k/40k/5y = 40k per year); disposal gain/loss fixture (cost 240k, acc dep 160k, proceeds 90k = gain 10k); no depreciation before available-for-use.
- Deps: FIN-001 (useful lives, residual, lease/ECL policy, threshold).

### GAP-FIN-10 Budgets (BE-MISSING, P3)

- Needs: versioned budgets by year/department/cost centre/project/contract, revision with preserved original, budget vs actual vs commitment with undefined ratio on zero budget, exception alerts (hard block only by explicit policy). One active version per scope; no GL effect.
- Deps: owner decision on blocking/advanced budgeting scope; project budget alignment with OP005.

### GAP-FIN-11 Job and resource costing (BE-PARTIAL/MISSING, P2)

- Needs: cross-job costing overview keeping expected, committed, verified, invoiced, allocated separate; accrual register with partial clear/reverse; warehouse operating cost pools; allocation run (source pool, profile version, usage basis, denominator, deterministic residual or unallocated pool, one active run per pool/scope, delta-adjust, no second GL); contract/project cost review with single attribution; job cost adjustment with approval and reversal; variance reconciliation incl. internal allocation.
- Acceptance: G.4 example pool 1,000 at 60/40 = 600/400; zero denominator leaves unallocated pool; margin = contribution / net earned revenue.
- Deps: FIN-001 (recognition, principal/agent); M092. Related: P3-EXT-001 OP005.05 Restricted.

### GAP-FIN-12 Recurring journals and expenses (BE-MISSING, P3)

- Needs: templates with recurrence/valid dates generating one draft per template period (approved accounts only).

### GAP-FIN-13 Opening import and carry forward (BE-PARTIAL, P2)

- Needs: file import with mapping, source hash, control totals, error list and duplicate-batch rejection (no posting until balanced and approved); carry-forward of open items, advances, aging and FX on year close with idempotent re-run.
- Acceptance: FIN-T12 (balanced opening, repeat carry-forward no duplicate, AR/AP detail ties control). Deps: FIN-001 cutover approach.

### GAP-FIN-14 Inter cost centre reclassification (BE-PARTIAL, P3)

- Needs: document linking original line, from/to centre, amount, reason; equal and opposite; net company expense unchanged.

### GAP-FIN-15 VAT gaps (BE-MISSING/PARTIAL, P2)

- Needs: VAT adjustment document (original tax entry, reason, period, correction type, approval, traceable); read of prepared return snapshots (list/detail, version, evidence, export) and return history with filing evidence; tax exception queue (missing evidence, classification, tax point, mapping) with resolve/escalate.
- Acceptance: no forced balancing; unmapped entries listed; no filing claim without evidence.
- Deps: FIN-001 and statutory box mapping (P8-002 did not fabricate UAE return boxes) - accountant/legal sign-off.

### GAP-FIN-16 Closing governance (BE-PARTIAL/MISSING, P2)

- Needs: single readiness/closing-preview result (API-ISS-017.3); checklist items with owner, evidence, exceptions, approval; transition table for period status with `finance.period.reopen` and reason enforced (API-ISS-017.2); accrual/unbilled reconciliation against GL; list of closing runs (append-only history) including year-end batches and reversals.
- Acceptance: close refused while required reconciliations fail; HardClosed cannot be reopened without permission+reason; locked period rejects posting; open jobs/contracts unaffected by year close.

### GAP-FIN-17 Prepaid and accrued expenses (BE-MISSING, P2)

- Needs: prepayment with term and amortization schedule (one release per period, residual reconciled); accrued expense with later invoice link that clears rather than duplicates. G.3 fixtures: prepaid 12,000 and release 1,000; accrued utilities 300. Deps: FIN-001.

### GAP-FIN-18 Finance document email (BE-PARTIAL, P3)

- Print/PDF exist via documents module; plan wants scoped email send with the historical approved template and no internal margin. Unverified whether `documents/artifacts/{id}/share` suffices. Related: API-ISS-026.

### GAP-FIN-19 Spec provenance and numbering (documentation, P2)

- Backend traceability (P7-001..P8-002 reconciliations) uses AC IDs that differ from Part F (e.g. backend AC004.01 = Purchase Invoice Register, AC007.03 = Issued cheque, AC003.01 = Receipt register; plan AC004 = Cash & Bank, AC005 = Cheques). DOC-P7-001 (Accounts FSD v1.0 and Screen Inventory v1.0 absent) stays open in P12-002 risks. Needs: a mapping table backend-ID to plan-ID so coverage can be certified against Part F v1.1 / FSD-002. No code change.

## 6. Reports, documents, notifications, security

Plan line references are to `/home/user/AENIX/docs/requirements/AENIX_Complete_Project_Documentation_v2.0.md`. All "frontend needs" are requirements; **proposed; backend to design the contract**. Priority: P1 blocks a core flow, P2 important, P3 nice to have.

### GAP-PLT-01 Server-side document numbering (M081) — P1

- Plan: Part C s2J M081 (L728-738): atomic allocation per scope, no reuse, no user-edited counters; Part C s5 (L1155-1162) and OP-spec "users never type numbers".
- Missing: numbering for enquiry, quotation, contract, project, amendments, sales order, job, purchase order. Today `numbering-series` covers finance documents only and these create requests require a client number (API-ISS-019). Backend coverage doc marks M081 Verified (P11-001-M001-M095-MASTER-COVERAGE.md) although it says "None (manual numbers)".
- Frontend needs: number fields optional on every create/convert request; the server returns the allocated number; series management (list, create, deactivate, next value read-only) for these document types by company/branch/year; gap policy stated.
- Acceptance: concurrent creates never duplicate or reuse a number; no client number needed; rollback of a failed create does not burn a number unless the gap policy says so; series changes are audited and permission-gated; FE interim `PREFIX-YYMMDD-HHMMSS` numbers can be removed.
- Dependencies: owner decision on number formats and gap policy. Related: API-ISS-019, API-ISS-020.

### GAP-PLT-02 Notification and delivery pipeline wiring — P1 (invitation/document email), P2 (business events)

- Plan: Part B s5.11 (L204-206) "worker handles approved notifications via transactional outbox (SMTP, FCM, in-app), retries, dedup"; Part C M083/M084; OP001.05.
- Missing (static analysis, runtime Unverified): (a) `portal.invitation.deliver` and `documents.artifact.deliver` outbox events have no consumer and are quarantined, so portal invitations sent through the outbox path and "Send by email" for documents never leave the system (`DocumentDeliveryRequests` rows stay Pending); (b) none of the 8 registered event types (QuotationIssued, JobStatusChanged, SalesInvoicePosted, PurchaseOrderIssued, DocumentShared, PortalInvitationCreated, PortalSubmissionApproved, BillingExceptionDetected) is produced by any module; (c) rules consume only ExpiringQuotation and ExpiringContract; (d) `IOutboxWriter` bound to a fake writer.
- Frontend needs: when a business event occurs the affected users get an in-app notification (and email where a rule says so) with a resource type + id the screen can open; delivery state readable (queued, sent, failed) on the artifact/invitation; event types and recipient options listed by a catalogue.
- Acceptance: integration test per event: commit writes one outbox row in the same transaction, worker delivers once, retry does not duplicate, rollback writes nothing; unknown event never silently quarantined without a visible dead-letter entry; invitation and document email reach the configured adapter (test adapter acceptable until SMTP provisioning).
- Dependencies: SMTP/provider configuration decision (DEC-019 keeps real delivery disabled); FIN-001 for SalesInvoicePosted wording. Related: API-ISS-021 #4, #6; API-ISS-022 #2.

### GAP-PLT-03 Document resolver alignment and portal printing — P1 (items 1-3, 6), P2 (rest)

- Plan: AC002.06 invoice print/PDF/email, AC002.09/AC003.09 receipt/payment print (Part F L3574, L4005, L4026), OP003.05, Part C M075.
- Missing: API-ISS-026 #1-#7 (receipt, payment, refund, GRN, picking/packing, adjustment, period reports with date range, JV/contra ids) and #8 (portal print). Also records with no document type (#9) that Part D implies printable: dispatch/delivery note, transfer, count sheet (Unverified which are required; owner to confirm list).
- Frontend needs: Print resolves by the id the screen holds; period reports accept from/to or as-of; portal-scoped generate/preview with party filtering; non-draft PDF export for reports without a DRAFT watermark (API-ISS-026 #10).
- Acceptance: for each document type listed, generate from the screen id returns a numbered PDF with totals equal to the posted record; wrong-party and wrong-state requests are denied; reprint keeps the original number and a REPRINT watermark; portal user cannot obtain a document of another party.
- Dependencies: FIN-001 for finance documents. Related: API-ISS-026.

### GAP-PLT-04 Report row identity, drill-down, filters — P1

- Plan: Part I intro (L4244-4246) every report has drill-down and permitted entity/party filter; RP "Drill-down/acceptance" column; Part I QA.
- Missing: rows with record ids and a resource type + id route; filter metadata (type, lookup source, enum, required); filters that are advertised but not applied (static review of RX: `EmployeeId`, `DivisionId`, `DriverId`, `ProductId` never read; `ServiceId`, `ProjectId`, `ContractId` read in one report each; `CurrencyCode` in three); Status vocabulary per report; request validation (400 on from > to, missing dates return empty 400 per API-ISS-017 add. 12a).
- Acceptance: every filter listed in `supportedFilters` changes the result or is removed from the catalogue; drill-down sums equal the summary for additive measures; each row with an id can open its source record; 400 responses are ProblemDetails.
- Related: API-ISS-023 #1, #2, #4, #9; LIVE-023 (role/permission side).

### GAP-PLT-05 Report depth for partial reports — P2

- Plan: Part I RP002.01/.02/.05-.08/.10/.11, RP003.04/.07/.08/.10/.11/.13/.17, RP004.02/.05/.06/.09, RP005.09/.11, RP006.02/.03/.18/.22, RP007.11/.15/.23-.25, RP001.05 (listed in the coverage table as BE-PARTIAL).
- Missing: measures the plan names but the current columns lack, e.g. enquiry stage/value/source/owner; quotation net/tax/gross and validity; contract services, ordered and billed value, days to expiry; sales order quantities by UOM (ordered/allocated/completed/cancelled); stock opening/closing roll-forward and age buckets; fleet cost, fuel, utilization; PDC maturity buckets; input VAT register by recovery status.
- Acceptance: each listed report returns the Part I measures and drill key, with unit tests on boundary dates, partial payments before/after as-of, UOM separation (no mixed-unit sums), margin undefined when denominator <= 0.
- Dependencies: FIN-001 for finance measures; RATE-001/FLOW-002 for SO measures. Existing: none (new columns, not new issues).

### GAP-PLT-06 Missing reports — P2 (RP002.03, RP003.02, RP003.09, RP005.12), P3 (others)

- Missing: follow-up report (RP002.03), lost-enquiry analysis (RP002.04), contract rate change history (RP002.09), job progress (RP003.02), contract profitability (RP003.06), pending job documents (RP003.09), vendor performance (RP003.14), trip profitability (RP004.04), equipment usage and cost (RP004.11), batch and expiry (RP005.12), warehouse operating profitability (RP005.22), cash verification (RP007.10), master change history (RP008.04).
- Frontend needs: catalogue entries with the standard filter set, permission code per report, export formats, drill key.
- Acceptance: as GAP-PLT-05; each report appears in `/reports/catalogue` for permitted roles only.
- Dependencies: RP005.22 and RP007.10 need cost allocation and cash-count design (FIN-001, roadmap seq 16).

### GAP-PLT-07 Async export and scheduled report lifecycle — P2

- Plan: Part I "export matching visible totals"; roadmap seq 18 (permission-scoped exports).
- Missing: user-scoped status and download for `POST /reports/export-jobs` and `/documents/generation-jobs`; schedule pause/resume/edit/delete; download of a schedule run file; run DTO without file bytes; recipient pickers; re-download of past exports (API-ISS-022 #11).
- Acceptance: requester sees queued/running/done/failed and downloads once permitted; revoked permission blocks download; schedule changes audited.
- Related: API-ISS-023 #6, #7, #8; API-ISS-022 #11.

### GAP-PLT-08 My Work completeness (OP001.01-.04) — P2

- Plan: Part D OP001 (L1168-1237).
- Missing: assigned tasks, follow-ups, pending documents, pending approvals beyond finance/portal (privilege, PO, contract, price override), completion/reassignment of tasks; `MissingSourceIntegrations` lists gaps but nothing fills them.
- Frontend needs: `GET /my-work` items per source with resource type + id, due date, priority; actions (open source, complete/reassign task where applicable); counts by category.
- Acceptance: only scoped items shown; item disappears only when its source state changes; stale approval cannot be approved from the queue.
- Dependencies: task entity design (owner); M078 thresholds.

### GAP-PLT-09 Business audit trail and audit reads (M080, RP008.01-.04) — P2 (needed for SEC-001 acceptance)

- Plan: Part C s4 and s4.1 (L928-946): append-only business audit with entity, action, changed fields (masked), actor, reason, reviewer, correlation id, version, import batch; Part B s9.2 separates operational/security/business audit.
- Missing: business audit event store and read API; audit configuration (sensitive-field masking, retention) with core audit non-disableable; filters by entity type/id, user, event, date range; typed DTO; master change history; approval history across types; retention rule (DEC-019: no automatic purge).
- Acceptance: a change to a master or posted document writes one immutable event with masked old/new values; bank fields never stored in clear; audit list is permission- and scope-filtered and paged with totals; ordinary roles cannot modify or delete audit rows.
- Dependencies: audit retention decision (owner, SEC-001). Related: API-ISS-012 #2.

### GAP-PLT-10 Credential lifecycle (M076, Part B s5.1) — P2

- Plan: Part B s5.1 (L164-166) credential and session lifecycle; privileged MFA; access revocation.
- Missing: authenticated change-password; own active session list with sign-out of selected/other sessions; admin-initiated account unlock, MFA reset and forced password reset with dual control and audit. (Forgot/reset password exists; the screen is a frontend task.)
- Acceptance: password change revokes other sessions; session list shows device, created, last used, never tokens; admin recovery actions require a distinct approver and are audited; all rate-limited.
- Dependencies: DEC-019 (R3-07 delivery, R3-09 breach-list provider, controlled recovery), SEC-001 specialist review.

### GAP-PLT-11 Approval workflow and reason-code masters (M078, M079) — P2

- Plan: Part C s2I (L716-726); s4.1 sensitive change classes.
- Missing: configurable approval policy (entity/event, condition, approver role, escalation, version) with self-approval prevention for sensitive events; reason-code categories with CRUD (contract termination, price revision, vehicle replacement, trip cancellation, warehouse discrepancy, cancellation, variance, adjustment, reversal) and required-remarks flag; consistent SoD status codes (LIVE-011 and follow-up).
- Acceptance: a threshold change is itself reviewed; reason code referenced by a transition cannot be deleted, only deactivated; status transitions accept a reason code id.
- Dependencies: owner thresholds and approver roles (Part C says "to be confirmed"); FIN-001 for finance events.

### GAP-PLT-12 General ERP settings (M082) — P2

- Plan: Part C s2J M082 (L736).
- Missing: typed, versioned settings (base language, timezone, date/number formats, rounding defaults, operational preferences), read for all users, write for admins, no secrets. Timezone is hard-coded Asia/Dubai in the scheduler.
- Acceptance: setting change is versioned and audited; reports and documents honour it; no environment-specific business logic.

### GAP-PLT-13 Documents administration reads and versioning — P2

- Plan: Part C M075 (L714); Part B s5.7.
- Missing: list attachments by source record; sharing state and delivery list per artifact; start a new template version and deactivate a template; printable types read for ordinary users; concurrency stamp on type/branding upserts; logo read-back/removal; metadata read with `documents.history.view`; separate machine `code` in ProblemDetails; mandatory reprint reason (owner decision); HTML output format consistent with `supportedFormats` (LIVE-031).
- Related: API-ISS-022 #1-#4, #7-#9, #12; LIVE-031.

### GAP-PLT-14 Notification preferences and catalogue — P2

- Missing: own-preference writes with `notifications.view` (today `notifications.manage`), category/channel catalogue, safe DTO on delivery reconcile (no encrypted body), list totals, template retire, rule delete.
- Acceptance: an ordinary user can opt out of non-mandatory categories only; mandatory categories (Security, MandatorySystem, LegalNotice) remain locked.
- Related: API-ISS-021 #2, #3, #5, #7, #12.

### GAP-PLT-15 Automation safety and catalogue — P2

- Missing: `affectsFinance` flag on job definitions and server refusal of manual run/retry of finance handlers until the finance policy is approved; handler catalogue; typed payload contracts for manual runs; single permission for the monitor screen.
- Dependencies: FIN-001. Related: API-ISS-021 #8-#11.

### GAP-PLT-16 Dashboards — P3

- Missing: contract dashboard (RP001.05); preference GET returning 200 with defaults instead of 404 (LIVE-027); server-resolved date presets; labelled provisional vs financial figures (RP001.01).
- Related: API-ISS-023 #3; LIVE-024 (executive restricted for owner role is a role-design question).

### GAP-PLT-17 Reports hub extras — P3

- Missing: stable plan id (`RPnnn.nn`) on each catalogue item and the 8-category taxonomy; per-user favourites and recent reports; resource-type + id contract for links from 360 views. Backend to publish an RP-ID coverage matrix (planned RP id -> report code -> status).

### GAP-PLT-18 Channels beyond email — P3 (DECISION)

- Missing: push (FCM) adapter and device registration; SMS/WhatsApp providers are unconfigured boundaries. Part B s5.11 names SMTP, FCM and in-app.
- Dependencies: owner decision whether push is in scope.

### GAP-PLT-19 Contract publication for platform endpoints — P2

- Missing: success schemas and error codes for notifications (unread-count, read-all, read), reports, documents (10 of 25 without success schema, file media types), automation reconcile DTO; the handoff `operation-inventory.tsv` is 12 operations behind the OpenAPI file.
- Related: API-ISS-021 #1, API-ISS-022 #5, API-ISS-023 #9, API-ISS-012 #2.

### GAP-PLT-20 Release evidence and MCP — P3

- Missing: read-only release/migration evidence view (RP008.08) if wanted by the owner; MCP host exists only as a disabled stub with no tools (Part B s5.11: separate, read-only first, permission-checked).
- Dependencies: owner decision on both.

## 7. Decisions needed before the backend can finish

### Masters & configuration

| Decision                                                                                       | Affects                                                                                                                                            | Needed from           |
| ---------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- |
| FIN-001 accountant sign-off                                                                    | M007, M061, M062, M066-M068, M070, M060 rate policy, M096-M098, M101, M030 fixed-price allocation, party control accounts, opening balance mapping | Accountant            |
| RATE-001 price priority, tiers, overrides, margin, package allocation, rate-selection date     | M030-M034, GAP-MST-12                                                                                                                              | Owner / commercial    |
| SEC-001 approver roles, thresholds, audit retention, bank approval actors, role matrix         | M077, M078, M080, GAP-MST-06/10/11                                                                                                                 | Security / owner      |
| Role design: owner account lacks tax.config.* and pricing.* (LIVE-004/005/034)                 | M063/M064/M060, M031-M036                                                                                                                          | Owner / backend seeds |
| STOCK-001 FIFO/FEFO, bin scope, condition release                                              | M057, M058, M050/M051                                                                                                                              | Operations owner      |
| Owner acceptance of M096-M101 scope and conditional items (M002, M047, M048, M050, M051, M098) | Part H, GAP-MST-03, 16                                                                                                                             | Owner                 |
| FLOW-002 direct job vs SO route; numbering for commercial documents                            | M081, GAP-MST-08                                                                                                                                   | Owner                 |
| Seed lists for reason codes, shipment/cargo/vehicle/equipment types                            | GAP-MST-03/05                                                                                                                                      | Owner / operations    |

### Operations & portals

| Decision                                                                                                                                                                 | Items blocked                                                                                                                      | Needed from     |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------- | --------------- |
| **RATE-001** rate anchor date, precedence (contract version, customer price list, category list, standard), fixed-package allocation, override authority                 | GAP-OPS-01 rate snapshot on charges; LIVE-041 MultipleMatches; API-ISS-015.1-.2 override review; OP003.02 manual rate audit        | Owner           |
| **FIN-001** accrual of completed vendor/own cost, revenue recognition at completion, VAT timing, matching tolerance, claim/credit-note posting, internal cost allocation | GAP-OPS-01 (tax profile), GAP-OPS-06 (posted amounts), GAP-OPS-08 claims, OP008.07/.08, OP011.06/.07 posting wording, LIVE-018/040 | Accountant      |
| **FLOW-002 / CON-001** direct job vs mandatory SO; invoice consolidation across SOs/jobs                                                                                 | X-05, X-09, OP011.02/.03 compatibility rules                                                                                       | Owner           |
| **STOCK-001** posting event, variance tolerance, loss disposition                                                                                                        | GAP-OPS-10, LIVE-030                                                                                                               | Owner/Warehouse |
| **SEC-001** approval authority, self-approval, party visibility of exceptions and complaints                                                                             | GAP-OPS-07, 08, 09, LIVE-011, LIVE-030, LIVE-039, GAP-OPS-12 approvals                                                             | Security owner  |
| **Owner:** complaint categories, claim responsibility rules, exception severity/due defaults                                                                             | GAP-OPS-07..09                                                                                                                     | Owner           |
| **Owner:** whether the P11 matrix wording ("Verified" for OP012.07, OP012.01, OP007.06/.07) should be corrected to match actual coverage                                 | coverage reporting                                                                                                                 | Backend lead    |

### Accounts / finance

FIN-001 accountant sign-off (needed before FE offers any of the following; the API already exists):

- Posting of sales/purchase invoices, receipts, vendor payments, journals, contra, opening balances, refunds, credit notes (AC002.05/.10-.14, AC003.06/.10-.14, AC004.04-.06, AC008.04/.09/.10).
- Allocation, advance consumption, restriction transfer; PDC model (clearing vs memo-only), clear/bounce/replace (AC005.02-.08); bank adjustments (AC004.08/.09); known accounting concerns in API-ISS-020.16.
- Accrual and revenue recognition timing, principal vs agent, contract asset vs receivable (AC007.04/.05).
- VAT settlement, return mapping/rounding/recovery/advances/RCM/disbursement treatment (AC011.07/.09-.11); FX rate source and realization (AC008.12).
- Period lock/reopen, year-end close, retained-earnings mapping, cutover approach (AC012.09-.11); fixed asset lives, lease policy, ECL (GAP-FIN-09); chart of account roles and posting profiles (FIN-SET); Q3 allocation basis; statutory/e-invoicing (FIN-T17).
- Owner: blocking budgets vs alerts only (GAP-FIN-10); whether collection follow-up and bulk payment are in the first release; recovery or replacement of the Accounts FSD v1.0 / Screen Inventory (DOC-P7-001, GAP-FIN-19).
- SEC: segregation-of-duties enforcement for credit notes and customer refunds (API-ISS-020.5); period reopen permission (API-ISS-017.2); LIVE-018 self-approval of invoices.

Existing issues referenced: API-ISS-017, 020, 021, 026; LIVE-017, 018, 019, 020, 032, 039.

### Reports, documents, notifications, security

| Decision                                                                                                                        | Items blocked                                                                           | Owner              |
| ------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- | ------------------ |
| FIN-001 accountant sign-off (cash-flow mapping, posting profiles, VAT return, cost allocation, accrual/prepaid schedules)       | RP007.05, .13, .14, .16, .26, .27; RP005.22; PLT-AUT-04; finance document print wording | Accountant         |
| Accounting extension scope (assets, budgets, ECL, lease, corporate tax, e-invoice) not yet allocated a package (roadmap seq 16) | RP007.17-.20, .30-.33                                                                   | Owner              |
| SEC-001 specialist review and DEC-019/020 residuals (R3-02/04/06, P3-RES-01..06)                                                | J.1-SEC, GAP-PLT-10, -11                                                                | Security / owner   |
| Credential recovery and password-reset delivery/breach-list provider (R3-07, R3-09)                                             | PLT-SEC-03, -06                                                                         | Owner / security   |
| Audit retention and masking policy                                                                                              | GAP-PLT-09                                                                              | Owner              |
| Approval thresholds and approver roles (M078)                                                                                   | GAP-PLT-11, OP001.03                                                                    | Owner              |
| Document numbering formats and gap policy                                                                                       | GAP-PLT-01                                                                              | Owner / finance    |
| SMTP/provider configuration; whether push (FCM), SMS, WhatsApp are in scope                                                     | GAP-PLT-02, -18                                                                         | Owner              |
| Actual AEN061/AEN078 originals and Arabic/RTL rendering verification (ISS-019, DOC-P7-001)                                      | PLT-DOC-08, -09, K18                                                                    | Owner              |
| Reprint reason mandatory or optional                                                                                            | GAP-PLT-13                                                                              | Owner              |
| Printable document list beyond current 39 renderer codes (delivery note, dispatch, transfer, count sheet)                       | GAP-PLT-03                                                                              | Operations owner   |
| FLOW-002 Q3 attribution of receipts/advances to sales orders                                                                    | RP002.12                                                                                | Owner / accountant |
| Whether MCP host and release-evidence reports are wanted                                                                        | GAP-PLT-20                                                                              | Owner              |
| Role design for the owner account (reports._, tax.config._, pricing.* grants)                                                   | LIVE-023, LIVE-024, LIVE-033                                                            | Owner              |

## Related issue registers

- Frontend API discrepancies: `docs/integration/API-DISCREPANCIES.md` (API-ISS-001…026).
- Live server test: `docs/integration/LIVE-E2E-REPORT-2026-12-10.md` (LIVE-001…041).
- Full coverage tables per area: files in this folder.
