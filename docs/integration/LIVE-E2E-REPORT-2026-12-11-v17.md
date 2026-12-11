# AENIX live E2E report: re-test after backend handoff v1.7

Date: 2026-12-11, 14:31Z to 14:50Z. Target: Development API `https://aenix.flowb.io` and the live GitHub Pages frontend `https://tsforcetech.github.io/AENIX_FRONTEND/app/`.
Scope: Phase A (environment and identity), Phase B (T01 to T12), and a re-test of every original issue: LIVE-001 to LIVE-041 and FE-01 to FE-07.
Account category: **Owner (internal)** only. No credentials, emails, cookies, CSRF tokens or person names appear in this report. Person names are replaced with role labels.

The previous report (LIVE-E2E-REPORT-2026-12-10.md, Runs 1 and 2) is the source of the original issue IDs. The numbering follows handoff v1.7 §5: LIVE-033 duplicates LIVE-032, LIVE-034 is rate access, LIVE-035 is PO, LIVE-036 is fleet, LIVE-037 is job billing, LIVE-038 is storage direction, LIVE-039 is contract, LIVE-040 is AP matching and LIVE-041 is multiple eligible rates.

## 1. Summary

### 1.1 Counts

50 records: 41 original backend IDs, 7 frontend IDs and 2 new issues found in this run (LIVE-042 and LIVE-043).

Counts reflect the post-merge re-check of FE-01, FE-02, FE-06 and FE-07 against frontend `eedaaa9` (FE-INT-08), see section 9. At the first pass on `003be76` those four were FAIL (41 PASS / 7 FAIL). All 3 remaining FAIL records are backend defects.

| Status           | Count |
| ---------------- | ----: |
| PASS             |    45 |
| FAIL             |     3 |
| CONFIG-BLOCKED   |     1 |
| POLICY-DEPENDENT |     1 |
| NOT-RUN          |     0 |

| Owner                  | Records | PASS | FAIL | CONFIG-BLOCKED | POLICY-DEPENDENT |
| ---------------------- | ------: | ---: | ---: | -------------: | ---------------: |
| Backend                |      41 |   38 |    3 |              0 |                0 |
| Business configuration |       2 |    0 |    0 |              1 |                1 |
| Frontend               |       7 |    7 |    0 |              0 |                0 |

Some sub-checks could not run, because no second authorized account (admin, approver, restricted staff) was available. The admin session needs an MFA code. These sub-checks are listed inside the affected records and in Phase B (T11 is NOT-RUN as a whole). They do not change the issue-level status, because the corrected behaviour was demonstrated by other means.

### 1.2 Summary table

| ID       | Title                                       | Status           | Owner                  | One line                                                                                                                                                 |
| -------- | ------------------------------------------- | ---------------- | ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| LIVE-001 | Custom UOM rejected in service creation     | PASS             | Backend                | Service created with DEMO-CTR40 (201). An unknown UOM gives 400 "Invalid unit of measure".                                                               |
| LIVE-002 | Warehouse city/location alias conflict      | PASS             | Backend                | Preserved: contradictory city/location gives a defined 400.                                                                                              |
| LIVE-003 | Deferred capacitySqFt conflict              | PASS             | Backend                | Preserved: 400 explains that capacitySqFt is deferred and palletCapacity should be used.                                                                 |
| LIVE-004 | VAT/FX 403                                  | PASS             | Backend                | Owner reads VAT types, rates and FX (200). Write is authorized and validated (400 on invalid body, not 403).                                             |
| LIVE-005 | Pricing 403                                 | PASS             | Backend                | All 8 pricing lists return 200. Selling and buying rate lookups return 200.                                                                              |
| LIVE-006 | Create wrappers lack top-level id           | PASS             | Backend                | Pipeline and template responses carry a top-level `id`. The service package response is `{package,components}`, as the contract says.                    |
| LIVE-007 | Enquiry detail omits pipeline metadata      | PASS             | Backend                | All five fields are present on ENQ-0001, ENQ-0002 and ENQ-0003.                                                                                          |
| LIVE-008 | Converted quotation cannot be priced        | PASS             | Backend                | Convert, then PUT a line with the selected rate, DELETE an unpriced line and submit: all succeed. Submitting with unpriced lines gives 400.              |
| LIVE-009 | Service readiness blocks workflow           | PASS             | Backend                | All 6 demo services are Ready. Service NEW stays Incomplete, as intended.                                                                                |
| LIVE-010 | Project with division returns 500           | PASS             | Backend                | Active division gives 201. Unknown division gives 400, not 500.                                                                                          |
| LIVE-011 | SoD errors inconsistent                     | PASS             | Backend                | errorCode SegregationOfDutiesViolation on quotation (422), PO, vendor bank and sales invoice (409).                                                      |
| LIVE-012 | Own vs Internal terminology                 | PASS             | Backend                | Preserved: GRN operatorType 'Own' gives 400 "must be 'Internal' or 'Vendor'".                                                                            |
| LIVE-013 | POD before dispatch / future actual dates   | PASS             | Backend                | Future dispatch, POD before dispatch and future POD are all rejected (400). +2 minutes is accepted.                                                      |
| LIVE-014 | Mixed-UOM handling fails                    | CONFIG-BLOCKED   | Business configuration | 0 handling rates. Preview returns MissingRate (400), not a code failure.                                                                                 |
| LIVE-015 | Billing preparation unavailable             | PASS             | Backend                | Preparation PREP-20261211-EA263D (Preview) was built from a job charge. Tax readiness is PendingFin001.                                                  |
| LIVE-016 | Inbound register lacks GRN linkage          | PASS             | Backend                | Rows carry grnId, grnNumber, receiptDateUtc, verificationStatus and postingStatus.                                                                       |
| LIVE-017 | Null accountRole causes 500                 | PASS             | Backend                | Invoice created (200). The line defaults to ServiceRevenue.                                                                                              |
| LIVE-018 | Sales invoice self/Draft approval           | PASS             | Backend                | Approving a Draft gives 409. Self-approval after submit gives 409 SoD.                                                                                   |
| LIVE-019 | Invoice against Draft job                   | PASS             | Backend                | Draft job gives 409. Cancelled job gives 409.                                                                                                            |
| LIVE-020 | AP intake requires VAT                      | PASS             | Backend                | Preserved: intake without VAT gives 400 MissingTaxTreatment.                                                                                             |
| LIVE-021 | Missing reference masters                   | PASS             | Backend                | 8 GET/POST groups work and validate. Incoterms is GET-only (POST gives 405). All 8 lists are empty.                                                      |
| LIVE-022 | Empty model-binding 400                     | PASS             | Backend                | Unbindable or malformed JSON returns application/problem+json with a correlationId.                                                                      |
| LIVE-023 | Reports denied                              | PASS             | Backend                | Catalogue 27 (200). 26 of 27 reports execute. The cash-flow statement is 403, restricted under FIN-001.                                                  |
| LIVE-024 | Executive dashboard restricted              | PASS             | Backend                | restrictedSections = [] for the owner. Financial, commercial, ops, warehouse and billing KPIs are returned.                                              |
| LIVE-025 | Portal me leaks internal permissions        | PASS             | Backend                | Internal user: isExternal=false, memberships 0, permissions 0.                                                                                           |
| LIVE-026 | Readiness falsely green                     | PASS             | Backend                | Two capability steps are Incomplete with missingPrerequisites ["IncompleteServices (1/7)"].                                                              |
| LIVE-027 | Dashboard preference 404                    | PASS             | Backend                | First-visit GET returns 200 with defaults ({} layout, CurrentMonth, PreviousPeriod).                                                                     |
| LIVE-028 | Company update returns stale stamp          | PASS             | Backend                | PUT response updatedAtUtc and stamp equal the following GET.                                                                                             |
| LIVE-029 | Inconsistent list envelopes                 | PASS             | Backend                | Preserved and documented: paged wrappers and bare arrays both appear.                                                                                    |
| LIVE-030 | Warehouse maker-checker question            | PASS             | Backend                | Preserved: the same user can verify-and-post a GRN and approve an outbound request.                                                                      |
| LIVE-031 | Unsupported HTML document output            | PASS             | Backend                | Registering HTML gives 400. The PDF preview is application/pdf. Note: the legacy QUOTATION type still stores [PDF, HTML].                                |
| LIVE-032 | Master FX DTO collision and 500             | PASS             | Backend                | Missing currency, zero rate, bad date and the old DTO all give 400. None give 500.                                                                       |
| LIVE-033 | Duplicate of LIVE-032                       | PASS             | Backend                | Duplicate of LIVE-032. Same evidence.                                                                                                                    |
| LIVE-034 | Quotation preparer selling-rate 403         | PASS             | Backend                | Owner rate-lookup and select-rate return 200. The negative check with a sales-only account was not run.                                                  |
| LIVE-035 | PO null contact/address and VAT lookup      | **FAIL**         | Backend                | Null contact and address work, and 5% VAT is correct. An unknown header vatCode gives **500**. An unknown line vatCode is **saved without validation**.  |
| LIVE-036 | KG/TON fleet allocation mismatch            | PASS             | Backend                | 24,000 KG on a 30 TON vehicle is allocated. 3 TON is rejected as too small. CBM against TON is rejected as incompatible.                                 |
| LIVE-037 | Completed job generates no charges          | PASS             | Backend                | JOB-0002 has its 3 charges. A new completion creates exactly 1 charge. Repeats create no duplicate. Reconciliation was run as dry run only.              |
| LIVE-038 | Invalid storage billing direction           | PASS             | Backend                | 'Receivable' gives 400 for storage and handling. CustomerCharge preview returns 200.                                                                     |
| LIVE-039 | Contract activation without approval        | PASS             | Backend                | Preserved: CTR-0001 and CTR-0002 are Active through the authorized lifecycle.                                                                            |
| LIVE-040 | AP approval while unmatched                 | PASS             | Backend                | Preserved: the PI is Approved, Unmatched and NotPosted. Approval does not post.                                                                          |
| LIVE-041 | Multiple eligible rates                     | POLICY-DEPENDENT | Business configuration | RATE-001 is open. MultipleMatches returns 2 candidates with source and amount. Explicit selection works.                                                 |
| LIVE-042 | NEW: quotation revisions GET returns 500    | **FAIL**         | Backend                | `GET /commercial/quotations/{id}/revisions` returns 500 for every quotation tested. The live quotation detail page triggers it.                          |
| LIVE-043 | NEW: buying rate source vocabulary mismatch | **FAIL**         | Backend                | rate-lookup returns `BuyingNegotiated`, but direct PO accepts only `BuyingRateCard` or `Manual`.                                                         |
| FE-01    | GitHub Pages deep links                     | **PASS**         | Frontend               | Deep links load the app via the Pages `404.html` SPA fallback. The HTTP status stays 404 (GitHub Pages limitation, documented). Re-checked on `eedaaa9`. |
| FE-02    | Legacy paths                                | **PASS**         | Frontend               | All 6 legacy paths redirect, including `/accounts/journals` → `/finance/docs/journal-vouchers`. Fixed in FE-INT-08 (`eedaaa9`).                          |
| FE-03    | Restricted executive dashboard messaging    | PASS             | Frontend               | Owner sees all sections. Restricted-user copy could not be exercised.                                                                                    |
| FE-04    | Missing preferences treated as defaults     | PASS             | Frontend               | The preferences call returns 200. No console errors on the dashboard.                                                                                    |
| FE-05    | Reports permission UX                       | PASS             | Frontend               | Owner sees the Reports Centre with 27 reports. The unauthorized-staff view was not exercised.                                                            |
| FE-06    | UnpricedDraft labelling and totals          | **PASS**         | Frontend               | Unpriced labels plus line edit/remove on draft quotations; Submit blocked while lines are unpriced. Fixed in FE-INT-08 (`eedaaa9`).                      |
| FE-07    | Supplier invoice number prominence          | **PASS**         | Frontend               | Purchase invoice title is the vendor invoice number; our reference is the subtitle. Fixed in FE-INT-08 (`eedaaa9`).                                      |

## 2. Environment and baseline

| Item            | Value                                                                                                                                                                                                                                                                                                         |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| API health      | `/health/live` Healthy. `/health/ready` Ready (Environment=Development, Migrations=40, Worker=Active). Captured at 14:31Z and re-checked at 14:49Z (correlation IDs e0c020d9-…, 909d1378-…).                                                                                                                  |
| API build       | `/api/v1/meta/version`: version and contract `1.0.0-p12-002`, commit `94aa4aa09a01ee802587ab243d865485ea9d1983`, environment Development, database Aenix_Dev (cid b39510f8-dc31-44ef-8787-8d11f4870e5a). This matches the reviewed backend SHA in handoff v1.7.                                               |
| Frontend (live) | GitHub Pages build of AENIX_FRONTEND `main` at **003be76** (bundle `assets/index-CUSsyrLA.js`). The FE-INT-08 work (41b170d … 67c7172) is **not** live yet.                                                                                                                                                   |
| Account         | **Owner (internal)**. `/auth/me`: userCategory Internal, 6 roles, 443 effective permissions, 0 resource scopes, twoFactorEnabled false (cid 50be29b9-b64f-4946-9129-0f97ee920733). Holds tax.config.view/manage, 11 pricing._, 22 reports._ and dashboards.executive.view. Lacks identity.privilege.delegate. |
| MFA devices     | `GET /identity/auth/mfa/devices` 200: activeCount 0, pendingCount 0, max 5 active and 3 pending (cid d9ac9040-8c32-4482-830f-980750a74e0e). The owner has no MFA, so device flows were not exercised.                                                                                                         |
| Other accounts  | None. No admin session was available (it needs an MFA code). Admin-only and second-person checks are NOT-RUN.                                                                                                                                                                                                 |
| Evidence        | Scratchpad `/tmp/claude-0/-home-user/88268251-27f1-5712-ae1b-1077f83e8694/scratchpad/live/`, described below.                                                                                                                                                                                                 |
| Run totals      | 355 API calls: 264 × 200, 21 × 201, 53 × 400, 6 × 409, 1 × 422, 2 × 403, 2 × 405, 6 × 500. Every 500 is listed under LIVE-035 or LIVE-042.                                                                                                                                                                    |

Evidence files in the scratchpad folder:

- `calls-r3.log`: one line per call (UTC time, method, path, status, the X-Correlation-Id sent, latency, test tag).
- `evidence-r3.jsonl`: sanitized request and response excerpts per tagged call.
- `state-r3.json`: run state and fixture IDs.
- `readiness-r3.json`: setup-readiness response.
- `ui-result-r3.json` and `ui-result-r3b.json`: live UI results.
- `shots/r3-01…r3-09-*.png`: screenshots.
- Scripts: `r3lib.py` (logging client) and `r3_*.py` / `r3_ui*.js`.

The server echoes the X-Correlation-Id that was sent as `correlationId` in ProblemDetails. The IDs below can be used directly in backend logs.

**Safety boundaries kept:**

- No ledger post or reverse, adjustments, allocate, consume, settlement, period actions, FX revaluation or revenue recognition.
- No posting profiles or financial policies.
- Billing reconciliation was executed **only with dryRun:true**.
- No role, grant, password or MFA changes, and no bound-grant batch calls.
- No invitations, emails, notifications, deliveries or automation runs.
- No new company.
- Demo records ENQ-0001..3, QTN-0001..4, SO-0001/2, CTR-0001/2, JOB-0001/2, PO-0001..3 and TRP-0002 were read only.
- JOB-0002 charges CHG-20261211-67127A, -301835 and -458993 were read only and are unchanged after the dry run.
- One documented exception: `PUT /master/company` was sent with the **unchanged** current values to test LIVE-028. Only the stamp and updatedAtUtc changed.

## 3. Phase A: environment and identity

| Check                          | Result                                                                                                                                                                                                                                                                                                                                  | Correlation ID(s)                                                          |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| A1 Health / version            | All 200, as in §2.                                                                                                                                                                                                                                                                                                                      | e0c020d9-…, 909d1378-…, b39510f8-…                                         |
| A2 Effective permissions       | 443 effective permissions (the same number as the 443 bound grants reported in the handoff). Roles overlap, so the frontend must keep using `/auth/me` and not hardcode counts.                                                                                                                                                         | 50be29b9-b64f-4946-9129-0f97ee920733                                       |
| A2 VAT read                    | `GET /master/vat-types` 3, `/vat-rates` 3, `/exchange-rates` 5 rows, all 200. The FX list has 2 identical USD→AED 3.6725 rows and an extra EUR 3.89 row that someone added after Run 2.                                                                                                                                                 | ef1c6945-…, 0392ac29-…, 84f53a3b-…                                         |
| A2 VAT/FX authorized write     | Probed with invalid bodies only, so nothing was persisted. VAT rate −5% gives 400 "VAT percentage cannot be negative". FX tests give 400 (see LIVE-032). Authorized: the server validated the body instead of returning 403.                                                                                                            | 9bc17797-b5b0-4edf-aa7c-151a1af7d9f0                                       |
| A2 Pricing                     | charge-types 3, billing-frequencies 2, billing-profiles 2, price-lists 1 (paged), selling-rate-cards 1 (paged), buying-rate-cards 1 (paged), storage-rates 1, **handling-rates 0**. Selling lookup for FTL / DEMO-CUS-001: MultipleMatches (negotiated 1,757.50; price list 1,850). Buying lookup: ExactMatch (DEMO-BRC-VEN001, 1,400). | 34d65c12-…, ff2a3c18-…, 980b13d2-…, bd5f7326-…                             |
| A2 Reports                     | Catalogue 27. All 27 were executed: 26 return 200 (rows, for example enquiry register 3, quotation pipeline 4, PO register 3, stock position 3, VAT/FX control 9; finance statements 0 rows). `RPT-FIN-CASH-FLOW-STATEMENT` returns 403 "Restricted Functionality … FIN-001 / DOC-P7-001".                                              | f0dfb6b3-7fe4-43d5-a53d-708c89116f1d, 252a7c0d-4dd7-45d3-9a57-9d143ace08be |
| A2 Executive dashboard         | 200, restrictedSections = []. 28 KPIs across finance (all 0, no posting), commercial (enquiries 3, accepted 2, conversion 100%, active contracts 2), ops, warehouse (physical 580, available 570, held 10) and billing (unbilled eligible 2,666.95 before this run's new charge).                                                       | ccf9a88d-03c6-4891-89c8-0e9dbd33c1a9                                       |
| A3 Sysadmin / multi-device MFA | NOT-RUN: no admin session (MFA code required). The owner's device list reads correctly (0 devices).                                                                                                                                                                                                                                     | d9ac9040-…                                                                 |
| A4 Negative scope checks       | NOT-RUN: no restricted staff account. Owner-only boundary seen: `GET /identity/privilege-requests` returns 403 for the owner, as expected without identity.privilege.* (cid a9c0c3db-3757-4c00-b868-7223b9f3094e).                                                                                                                      | a9c0c3db-…                                                                 |

**Phase A conclusion:** LIVE-004, LIVE-005, LIVE-023 and LIVE-024 are closed for the owner account. The single report 403 is a documented FIN-001 restriction, not a grant gap.

## 4. Phase B: T01 to T12

| Test | Covers                               | Result                                                                                                                                                                                                                                                                                                                                                              | Status                                                                       |
| ---- | ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| T01  | LIVE-001..007                        | UOM, warehouse aliases, VAT/pricing access, create identifiers and enquiry metadata all behave as documented.                                                                                                                                                                                                                                                       | PASS                                                                         |
| T02  | LIVE-008/009/034/041                 | R3-ENQ-0001 converted to R3-QTN-0001 with 2 UnpricedDraft lines. Submit then gives 400. Lookup returns MultipleMatches. The negotiated candidate was selected explicitly, the FTL line was PUT with that rate and the CUST line was DELETEd. Submit returns 200 (Submitted, AED 3,515.00). Self-approval gives 422 SoD.                                             | PASS (independent approve and accept NOT-RUN: no second approver)            |
| T03  | LIVE-010/019/039                     | R3-PRJ-0001 created with an active division. An invalid division gives 400. The invoice is rejected for a Draft job and for a Cancelled job (409). CTR-0001 and CTR-0002 are Active. The quotation→SO→job chain is shown by the existing SO-0002/JOB-0002 (read only).                                                                                              | PASS                                                                         |
| T04  | LIVE-011/035/036                     | PO with null contact/address and VAT DEMO-VR-5: 201, VAT 70.00 on 1,400.00. **Unknown header vatCode gives 500.** Unknown line vatCode is saved. PO self-approval gives 409 SoD. Vendor bank self-verify gives 409 SoD. Fleet: 24,000 KG on 30 TON is allocated, 3 TON is rejected as insufficient, CBM is rejected as incompatible.                                | **FAIL** (LIVE-035)                                                          |
| T05  | LIVE-012/013/016/030                 | R3-PL-0001 → R3-GRN-0001 (25 KG) → verify-and-post (Posted) → R3-OR-0001 approve → reserve → release order → pick/pack → dispatch → POD → verify. Chronology rules enforced. Inbound register is linked. Stock is consistent (the reservation was consumed and no balance is negative; net stock change 0).                                                         | PASS                                                                         |
| T06  | LIVE-014/038                         | Handling rates 0, so mixed and single-UOM previews return MissingRate (400). The union response shape could not be exercised. 'Receivable' is rejected for storage and handling.                                                                                                                                                                                    | CONFIG-BLOCKED (LIVE-014); LIVE-038 PASS                                     |
| T07  | LIVE-015/037                         | The JOB-0002 charges are visible and unchanged. Reconciliation preview and dry run: 3 scanned, 3 alreadyBilled, 0 to materialize. Controlled completion R3-JOB-0003 (HAND 2 PALLET) creates exactly 1 charge (CHG-20261211-874364, AED 22.80). Same-key replay returns the same completion. A new-key repeat gives 400. Still 1 charge. The preparation is Preview. | PASS (grouped and fixed-package cases NOT-RUN: no approved package fixtures) |
| T08  | LIVE-017/018/020/040                 | Sales invoice with null accountRole is created as Draft (role ServiceRevenue). Approving the Draft gives 409. After submit, self-approval gives 409 SoD. PI intake without VAT gives 400. The existing PI is Approved, Unmatched and NotPosted. No posting was done.                                                                                                | PASS (independent approve NOT-RUN)                                           |
| T09  | LIVE-021/022/025/026                 | The 8 reference groups list and validate (R3-PKGT created). Incoterms is read-only. ProblemDetails are returned for unbindable and malformed JSON. portal/me returns empty permissions. Readiness shows the incomplete service.                                                                                                                                     | PASS                                                                         |
| T10  | LIVE-023/024/027/028/029/031/032/033 | Report catalogue and execution, executive sections, preference defaults, fresh company stamp, documented list shapes, PDF-only output, master FX validation.                                                                                                                                                                                                        | PASS                                                                         |
| T11  | Identity regression                  | NOT-RUN. Bound-grant batch calls are forbidden by this run's safety rules. The owner lacks identity.privilege.delegate. No admin or second account was available.                                                                                                                                                                                                   | NOT-RUN                                                                      |
| T12  | FE-01..07                            | Live UI (003be76) checked with curl and with Playwright (owner session cookie used in memory only, nothing persisted). FE-03, FE-04 and FE-05 pass. FE-01, FE-02, FE-06 and FE-07 were open on `003be76` and pass after FE-INT-08 (`eedaaa9`, section 9).                                                                                                           | **PASS** after FE-INT-08 (first pass: FAIL 4 of 7)                           |

## 5. Issue records

The API build is `94aa4aa` (1.0.0-p12-002) and the frontend commit is `003be76` (live) for every record. The account category is Owner (internal) and the resource scope is company DEFAULT (no scoped grants), unless a record says otherwise. Evidence tags refer to `evidence-r3.jsonl` and `calls-r3.log`.

### LIVE-001: custom UOM in service creation

- Original / new ID: LIVE-001 / —
- Scenario: create a service whose uomCode is an existing master UOM (DEMO-CTR40); negative case with an unknown UOM.
- Method and path: `POST /api/v1/master/services`
- Sanitized request: `{code:"R3-SVC-CTR40", serviceTypeCode:"Customs", uomCode:"DEMO-CTR40", transportMode:null, …}`. Negative case: `uomCode:"R3-NOPE"`.
- Expected: 201 for an existing UOM; a defined 400 for an unknown one.
- Actual: 201 `{id, code:"R3-SVC-CTR40", uomCode:"DEMO-CTR40", status:"Active"}`. Negative: 400 "Invalid unit of measure 'R3-NOPE'."
- Correlation IDs: 201 d58c1b28-a23f-42b6-9a90-6aa532cf037c; 400 598a1c78-5ec0-426b-9a0c-bb8841a78254
- Evidence: tags LIVE-001-pos and LIVE-001-neg. The fixture was deactivated afterwards (cid ca23b3d8-3bad-4eb0-a2d0-73d9ae9dd991) so that readiness reflects only service NEW.
- **Status: PASS. Owner: Backend.**

### LIVE-002: warehouse city/location alias

- Scenario: send contradictory alias values (expected preserved behaviour).
- Method and path: `POST /api/v1/master/warehouses`
- Sanitized request: `{code:"R3-WH-PROBE", city:"Dubai", location:"Plot S30102, JAFZA South", warehouseType:"Own", palletCapacity:100}`
- Expected: defined 400 (preserved and documented).
- Actual: 400 "Contradictory values provided for city and location." Nothing was persisted.
- Correlation ID: 472d7673-f3c8-45fa-ab5b-3f208d8c7fb6
- Evidence: tag LIVE-002.
- **Status: PASS (preserved behaviour verified). Owner: Backend.**

### LIVE-003: deferred capacitySqFt

- Method and path: `POST /api/v1/master/warehouses` with `{palletCapacity:100, capacitySqFt:60000}`
- Expected: defined 400 (preserved).
- Actual: 400 "Contradictory capacity measurements … Floor area (capacitySqFt) is deferred; use palletCapacity."
- Correlation ID: a10fcfe9-260b-450a-bbef-c6d15ac5d914
- **Status: PASS (preserved). Owner: Backend.**

### LIVE-004: VAT/FX access

- Scenario: owner after a fresh session; read the lists, then make an authorized write probe with invalid bodies.
- Method and path: `GET /master/vat-types`, `/master/vat-rates`, `/master/exchange-rates`; `POST /master/vat-rates` (percentage −5)
- Expected: 200 on reads; the write is authorized (validation error, not 403).
- Actual: 200 on all reads (3 VAT types, 3 VAT rates, 5 FX rows). The POST returns 400 "VAT percentage cannot be negative." There are no 403s on tax endpoints.
- Correlation IDs: ef1c6945-d81f-4c65-8830-30e9469de27b, 0392ac29-b763-4ee1-a094-630f7a5b6638, 84f53a3b-8744-48c4-9f9e-9ac8d55279ee, 9bc17797-b5b0-4edf-aa7c-151a1af7d9f0
- **Status: PASS. Owner: Backend.**

### LIVE-005: pricing access

- Method and path: `GET /pricing/{charge-types, billing-frequencies, billing-profiles, price-lists, selling-rate-cards, buying-rate-cards, storage-rates, handling-rates}`; `POST /pricing/rate-lookup` (Selling and Buying)
- Expected: 200 for the owner with pricing grants; selling and buying kept separate.
- Actual: 200 on all lists. Selling lookup returns MultipleMatches. Buying lookup returns ExactMatch (DEMO-BRC-VEN001, 1,400.00).
- Correlation IDs: 34d65c12-775c-4ba6-bdfa-d4f02b2427a9 (charge types), ff2a3c18-99c7-4f7b-a9c2-e05fa9c19c68 (handling rates), 980b13d2-2f94-4522-a609-962785961a9a (selling), bd5f7326-dc72-4898-9ffc-7cf5b968d2b4 (buying)
- Note: separation for a sales-only user (buying denied) was not testable without such an account.
- **Status: PASS. Owner: Backend.**

### LIVE-006: create wrappers and top-level id

- Methods and paths: `POST /commercial/enquiry-pipelines`, `POST /commercial/quotation-templates`, `POST /master/service-packages`
- Sanitized requests: R3-PIPE (3 stages), R3-QT (1 line, DEMO-SVC-CUST), R3-PKG (SumOfComponents, 1 component)
- Expected: a top-level id for pipeline and template, with nested objects kept; the service package returns the contract `ServicePackageDto`.
- Actual:
  - Pipeline: 201 keys `[id, pipeline, stages]`, where `id` equals `pipeline.id` and there are 3 stages.
  - Template: 201 keys `[id, template, lines]`, where `id` equals `template.id`.
  - Package: 201 keys `[package, components]` with **no top-level id** and the id at `package.id`. This matches the canonical contract (`ServicePackageDto` requires package and components).
- Correlation IDs: 0f50af46-8269-484b-b090-5efc79b56dde, 94a97cf7-59f0-4b44-9d94-b582e45919b4, 1a482baa-c981-404f-ad6a-cc6abbdef026
- Frontend note: read the service-package id from `package.id`.
- **Status: PASS. Owner: Backend.**

### LIVE-007: enquiry detail pipeline metadata

- Method and path: `GET /commercial/enquiries/{id}` for ENQ-0001, ENQ-0002 and ENQ-0003
- Expected: pipelineId, currentStageId, currentStageCode, sourceId and enquiryTypeId present.
- Actual: all five are present on all three. For example, ENQ-0001: stage PROP, status Quoted. ENQ-0002: stage QUAL. ENQ-0003: stage NEW (status Quoted).
- Correlation IDs: 20ad2b91-9a7b-40a5-a3e7-a4951f9a92d7, a8606322-6cdf-4d72-94f9-9826165b7751, 0c65ff5d-db60-48c8-9068-a2fe943949da
- **Status: PASS. Owner: Backend.**

### LIVE-008: converted quotation pricing

- Scenario: a new fixture enquiry R3-ENQ-0001 (FTL 2 TRIP and CUST 1 UNIT) was converted, so QTN-0001 and QTN-0002 were left untouched. Both demo quotations are still Draft with UnpricedDraft lines and can be repriced the same way by the business.
- Methods and paths:
  - `POST /commercial/enquiries/{id}/convert-to-quotation`
  - `POST /quotations/{id}/submit`
  - `PUT /quotations/{id}/lines/{lineId}?concurrencyStamp=`
  - `DELETE /quotations/{id}/lines/{lineId}?concurrencyStamp=`
- Sanitized request: the PUT uses the select-rate output `{rateSourceType:"SellingNegotiated", rateCardId, rateLineId, rateVersion:1, unitSellingPrice:1757.5, isUnpriced:false}`.
- Expected: edit and remove work on UnpricedDraft lines; submit is blocked while any line is unpriced; a manual price needs a reason.
- Actual:
  - Convert: 200, R3-QTN-0001, 2 lines UnpricedDraft, subtotal 0.0.
  - Submit: 400 "Cannot submit quotation containing unpriced draft lines…"
  - Manual PUT without a reason: 400 "Manual pricing requires a non-empty ManualPriceReason".
  - Sourced PUT: 200 `QuotationLineDto`.
  - DELETE: 200 `QuotationDto` (1 line, subtotal 3,515.00).
  - Submit: 200, Submitted.
- Correlation IDs: convert 583b4a6d-e536-425c-b285-4729ce26cea0; submit-unpriced bf8ce91b-1f3a-4cb6-8240-20ec7310cd45; manual-no-reason dae0bed1-7881-4f30-8081-4676861b0049; PUT 6d50dae6-68dc-4ee5-ad57-dc005027ebc5; DELETE b68f5f90-7b11-4799-a012-6a52d0e61b2d; submit 9426a53e-716b-4308-ba7d-c7675204af97
- Evidence: shot `r3-06-r3-qtn-0001.png`.
- **Status: PASS. Owner: Backend.**

### LIVE-009: service readiness

- Method and path: `GET /master/services/{id}/readiness` for the 6 demo services and NEW
- Expected: the 6 demo services are Ready; NEW is Incomplete.
- Actual: all 6 DEMO services are Ready. NEW is Incomplete with missingOrInvalidFields [ServiceCategoryId, DivisionId, ChargeTypeId, StandardCost, StandardSellingPrice, VatTypeId, VatRateId, DefaultBillingProfileId, DefaultExecutionMethodId]. That is 9 fields; the handoff lists 5. Quotation submit, job confirm and trip flows all passed in this run.
- Correlation IDs: 28ee6e29-a2c2-4e69-84c9-e6d752e5f782 (FTL), cabaae4d-fc77-4791-9519-207f2a36942c (NEW)
- **Status: PASS. Owner: Backend.** Business configuration should still complete or deactivate service NEW (§7).

### LIVE-010: project with division

- Method and path: `POST /commercial/projects`
- Sanitized request: `{projectCode:"R3-PRJ-0001", customerId:DEMO-CUS-001, divisionId:DEMO-DIV-FRT, projectTypeId, startDate:"2026-12-11", currency:"AED", …}`. Negative case: a random divisionId.
- Expected: 201 with an active division; 4xx (not 500) with an invalid one.
- Actual: 201 R3-PRJ-0001. Negative: 400 "DivisionId does not exist or is inactive."
- Correlation IDs: de76ccc9-e436-426c-8f58-4ed74660ba0f; 61a9b1dc-a371-422b-8b5d-866071747858
- **Status: PASS. Owner: Backend.**

### LIVE-011: SoD error consistency

- Scenario: the same owner created or submitted, then tried to approve or verify.

| Endpoint                                                                | Status | errorCode                    | Correlation ID                       |
| ----------------------------------------------------------------------- | -----: | ---------------------------- | ------------------------------------ |
| `POST /commercial/quotations/{id}/approve` (R3-QTN-0001)                |    422 | SegregationOfDutiesViolation | 653aac75-0de4-4148-8fc9-3f73016d27f6 |
| `POST /operations/purchase-orders/{id}/approve` (R3-PO-0001)            |    409 | SegregationOfDutiesViolation | e48cbe10-0006-4845-85a7-aaa419e795dd |
| `POST /accounts/vendor-bank-accounts/{id}/verify` (****9903)            |    409 | SegregationOfDutiesViolation | 3c7007da-973c-47e4-9f67-56576837ee73 |
| `POST /accounts/sales-invoices/{id}/approve` (DRF-SINV-20261211-E767EB) |    409 | SegregationOfDutiesViolation | 042859ea-31d6-4bc4-aa01-a9d6a12106dc |

- Expected: a shared errorCode; 422 for quotations and 409 for the others (handoff §6.3).
- Actual: as expected. Each response carries a human-readable detail, for example "creator cannot approve their own quotation".
- **Status: PASS. Owner: Backend.**

### LIVE-012: Own vs Internal terminology

- Method and path: `POST /operations/warehouse/grns` with `operatorType:"Own"` (one line)
- Expected: preserved terminology; GRN accepts Internal or Vendor.
- Actual: 400 "OperatorType must be 'Internal' or 'Vendor'." The warehouse master still uses warehouseType Own. The positive GRN with Internal returned 201 (R3-GRN-0001).
- Correlation IDs: ecb1c066-d081-49b0-8aa0-25432a2fd143; GRN create 3aa32fa5-2bda-46a0-9506-05a267c7c2eb
- **Status: PASS (preserved). Owner: Backend.**

### LIVE-013: POD chronology and future actual dates

- Scenario: a fixture outbound chain (R3-OR-0001, 25 KG) with dispatch and POD date checks.
- Methods and paths: `POST /operations/warehouse/dispatches`, `POST /operations/warehouse/pods`
- Expected: future actual dispatch rejected; POD before dispatch rejected; future POD rejected; 5-minute tolerance kept.

| Case                           | Status | Result                                                         | Correlation ID                       |
| ------------------------------ | -----: | -------------------------------------------------------------- | ------------------------------------ |
| Dispatch actual = now + 1 day  |    400 | "ActualDispatchDateUtc cannot be in the future."               | aa47523e-174d-4a3c-a0e8-6b843f8a2fb4 |
| Dispatch actual = now − 60 min |    201 | Created DSP-20261211-0D34C1                                    | db93914c-3d03-49e2-b264-7c7268e9fde9 |
| POD = dispatch − 3 h           |    400 | "POD DeliveryDateUtc … cannot precede ActualDispatchDateUtc …" | 92e2e295-1b0c-4f4b-b8e7-9f5273cb2a15 |
| POD = now + 6 h                |    400 | "POD DeliveryDateUtc cannot be in the future."                 | 9a3edf52-8737-4a84-9f6f-3df5cb77a812 |
| POD = now + 2 min              |    201 | Created POD-20261211-1C364D (within tolerance). Verified 200.  | fcb87ccd-4f33-46e9-a7a3-2a2792382d9c |

- Note: fleet-trip POD chronology was not re-run. The TRP-0002 trip is read only, and the cancelled R3 trips were never dispatched.
- **Status: PASS. Owner: Backend.**

### LIVE-014: mixed-UOM handling

- Scenario: handling preview (previewOnly:true) for a mixed-UOM GRN (DEMO-GRN-0001: KG and UNIT) and a single-UOM GRN (R3-GRN-0001: KG).
- Method and path: `POST /operations/warehouse/handling-billing/charges`
- Expected: with approved per-UOM rates, a single BillableCharge or the union `{charges[], totalAmount, currencyCode}`; with rates missing, MissingRate and no persistence.
- Actual: `GET /pricing/handling-rates` returns **0 records**. Both previews return 400 "MissingRate: No approved handling rate found for CustomerCharge (Inbound, UOM PCS)." The old MixedUomHandlingLines failure no longer appears. Nothing was persisted.
- Correlation IDs: 70d4b19a-b909-42ac-8108-c80800a1aa52 (rates), c0d1644f-f468-4856-9341-aa85f3848ecd (mixed), 30b15466-7553-41c7-a742-11d626e0f2ae (single)
- Backend observation (low): the MissingRate message names UOM **PCS** for GRNs whose lines are KG and UNIT. Please confirm which basis or UOM the resolver looks up, so the business configures the right rates.
- **Status: CONFIG-BLOCKED. Owner: Business configuration** (approved KG, UNIT and PALLET handling rates are needed).

### LIVE-015: billing preparation

- Method and path: `POST /operations/billing/preparations`
- Sanitized request: `{direction:"CustomerCharge", customerId:DEMO-CUS-001, currencyCode:"AED", requestedBillingDate:"2026-12-11", selections:[{chargeId:<CHG-20261211-874364>}], groupingDimension:"Job", reserveImmediately:false}`
- Expected: preparation of eligible job charges using real IDs.
- Actual: 200 session PREP-20261211-EA263D, status Preview, operationalSubtotal 22.80, taxReadinessStatus PendingFin001, warning "Statutory VAT calculation and financial invoice posting remain gated on FIN-001", canReserve true. No reservation was made; the charge's available amount is unchanged.
- Correlation ID: 975ca209-c192-408e-8655-c84ec9993f49
- **Status: PASS. Owner: Backend.**

### LIVE-016: inbound register GRN linkage

- Method and path: `GET /operations/warehouse/inbound-register`
- Expected: linked GRN details; possibly several rows per PL.
- Actual: R3-PL-0001 → R3-GRN-0001 (receipt 2026-12-11T12:40:29, Verified, Posted). DEMO-PL-0001 → DEMO-GRN-0001 (Verified, Posted).
- Correlation ID: 0cdce161-7578-4d30-b101-2334fee3aa51
- **Status: PASS. Owner: Backend.**

### LIVE-017: null accountRole

- Method and path: `POST /accounts/sales-invoices/direct-or-milestone`
- Sanitized request: `{invoiceMode:"Direct", customerId:DEMO-CUS-001, jobId:null, evidenceReference:"R3-EVID-SI-001", lines:[{serviceId:DEMO-SVC-CUST, quantity:1, unitRate:450, vatTypeId:STD, vatRateId:5%, accountRole:null}]}`
- Expected: 200, with the role defaulting to ServiceRevenue.
- Actual: 200 Draft DRF-SINV-20261211-E767EB, taxStatus Validated, line accountRole "ServiceRevenue", net 450.00.
- Correlation ID: 02776eab-905d-4ff5-b5f1-9499a554ad17
- Note: the first attempt without evidenceReference returned 400 "AuthoritativeDirectSourceRequired: Direct invoice requires EvidenceReference or commercial source." (cid 706ef3b5-a3e7-4e58-8655-1596a41d8afe). This is a defined validation; the frontend must require one of the two.
- **Status: PASS. Owner: Backend.**

### LIVE-018: sales invoice self/Draft approval

- Method and path: `POST /accounts/sales-invoices/{id}/approve`, then `/submit`, then `/approve`
- Expected: Draft cannot be approved; the creator or submitter cannot approve.
- Actual:
  - Approve while Draft: 409 "Sales Invoice in 'Draft' status cannot be approved. Only Submitted or UnderReview…"
  - Submit: 200.
  - Approve by the same user: 409 SegregationOfDutiesViolation.
  - Final state: Submitted, approval Pending, NotPosted.
- Correlation IDs: 305d8403-61ed-4aeb-a08c-d4faf60ebb08; 14d22ebf-6401-4e40-84d4-0abda86542bc; 042859ea-31d6-4bc4-aa01-a9d6a12106dc
- Not run: independent approval by a second finance approver (no account). The historical Run-1 invoice DRF-SINV-20261210-A58A4A remains Approved and NotPosted from before the fix.
- **Status: PASS. Owner: Backend.**

### LIVE-019: invoice against a Draft or Cancelled job

- Scenario: fixture direct job R3-JOB-0001 (CUST, price-list rate, OUTSOURCED), left in Draft and then cancelled.
- Method and path: `POST /accounts/sales-invoices/direct-or-milestone` with `jobId:<R3-JOB-0001>`
- Expected: rejected in both states.
- Actual: Draft gives 409 "Cannot create a sales invoice against a Job in 'Draft' status. Confirm the job first." Cancelled gives 409, with the same wording for 'Cancelled'.
- Correlation IDs: 6ff7d2e6-a52d-43b7-bb84-ec776a54980f; 251b5387-4e65-47b1-a1b4-e998bc4353b0
- Minor wording note: the Cancelled message also says "Confirm the job first", which is not possible for a cancelled job.
- **Status: PASS. Owner: Backend.**

### LIVE-020: AP intake requires VAT

- Method and path: `POST /accounts/purchase-invoices/intake` with line `vatTypeId:null, vatRateId:null`
- Expected: preserved 400; no zero-VAT default.
- Actual: 400 "MissingTaxTreatment: VatTypeId and VatRateId are required (missing tax treatment is not zero)." Nothing was persisted.
- Correlation ID: 09c57054-e5ce-4218-b2aa-9a5ab8c0ade8
- **Status: PASS (preserved). Owner: Backend.**

### LIVE-021: reference masters

- Methods and paths: `GET` and `POST /master/{fuel-types, maintenance-types, packaging-types, product-categories, banks, vehicle-types, equipment-types, lost-reasons}`; `GET` and `POST /commercial/incoterms`
- Expected: the 8 groups list and create; Incoterms is GET-only.
- Actual:
  - All 8 GETs return 200 and **0 rows**.
  - An invalid POST (empty code and name) returns 400 "Code and Name are required." in each group.
  - A positive POST to packaging-types created R3-PKGT (201).
  - Incoterms GET returns CIF, DAP, DDP, EXW and FOB. POST returns 405.
- Correlation IDs:
  - Lists: fuel 582adc30-8573-48da-914c-c0660a6a90ff, maintenance 19dfc1f0-a0e2-41a5-a0c7-2f0d10ddab8e, packaging 35fbac16-a236-4466-b98c-9e873d6e39b4, product categories 880a7731-8395-4691-b4cd-3f4834cd1d72, banks 8026e59a-9ba5-433d-b725-38649dcb5297, vehicle types 3b6337df-7b26-410c-b6b6-0f324ddf6d71, equipment types 028d98f0-8a55-4a71-96ff-049ed9ae0016, lost reasons 2759062a-05a8-4449-8fa3-f7bb3475414a
  - Create: 2c1b1907-21e5-44d9-bbf9-737b16dbf31e
  - Incoterms: e0b469fe-01ce-4f1d-850f-e2898cce0924; POST 453bf707-23e8-4389-853e-2f393600986b
- Also verified: `GET /accounts/ar/credit-policies?customerId=` returns 200 with 1 row (cid 0a436c9b-a814-41a8-8994-4bb89843af3e).
- **Status: PASS. Owner: Backend.** Populating the 8 groups is a business configuration action (§7).

### LIVE-022: model-binding errors

- Method and path: `POST /operations/fleet/maintenance/schedules` with `maintenanceTypeId:null`; `POST /master/packaging-types` with truncated JSON
- Expected: ProblemDetails, not an empty 400.
- Actual: both return 400 `application/problem+json`. The detail reads "The request body is malformed or contains invalid field values (for example, null for a required field or an incompatible type)." The body includes correlationId and traceId.
- Correlation IDs: 1754d119-726a-40cc-8ff5-0ccc55f32427; 291424aa-ce05-4988-b771-558f27442820
- **Status: PASS. Owner: Backend.**

### LIVE-023: reports

- Methods and paths: `GET /reports/catalogue`; `POST /reports/{code}/execute` for all 27 codes
- Expected: catalogue and execution authorized for the owner.
- Actual: catalogue returns 27. 26 executions return 200. `RPT-FIN-CASH-FLOW-STATEMENT` returns 403 "Restricted Functionality … FIN-001 / DOC-P7-001: Statutory cash flow classification …", which is a documented finance restriction, not a missing grant.
- Correlation IDs: f0dfb6b3-7fe4-43d5-a53d-708c89116f1d (catalogue), 0701bda5-aeaf-4397-be19-fb4012559be6 (enquiry register), 252a7c0d-4dd7-45d3-9a57-9d143ace08be (cash flow 403)
- **Status: PASS. Owner: Backend.** The cash-flow restriction stays POLICY-DEPENDENT under FIN-001.

### LIVE-024: executive dashboard

- Method and path: `POST /dashboards/executive` with `{fromDate:"2026-01-01", toDate:"2026-12-31"}`
- Expected: owner sees the authorized sections.
- Actual: 200, restrictedSections [], 28 KPIs. Finance KPIs are 0 because nothing is posted, which is real zero data and not a restriction.
- Correlation ID: ccf9a88d-03c6-4891-89c8-0e9dbd33c1a9
- **Status: PASS. Owner: Backend.**

### LIVE-025: portal/me for an internal user

- Method and path: `GET /portal/me`
- Expected: `permissions: []` for an internal user without a portal membership.
- Actual: 200, isExternal false, memberships 0, permissions 0, activeMembership null. Note: the owner's roles include Customer Portal User and Vendor Portal User, but no active membership exists, so the result is correct.
- Correlation ID: 412f6686-910a-4f90-b06f-36457903797c
- **Status: PASS. Owner: Backend.**

### LIVE-026: setup readiness

- Method and path: `GET /master/setup-readiness`
- Expected: incomplete services reported truthfully, with missingPrerequisites.
- Actual (after deactivating the R3 fixture service):
  - Counts: activeServices 7, readyServices 6, incompleteServices 1, activeVatRates 3, activePostingProfiles 0, activeFinancialPolicies 0.
  - capability_commercial_freight and capability_service_billing are Incomplete with ["IncompleteServices (1/7)"].
  - financial_periods is Restricted (FIN-001).
  - financialReadiness.isPostingRestricted is true.
- Correlation ID: e0e54d12-bb5b-4516-8fb7-a4c8ba097a31 (file readiness-r3.json)
- Backend observations (low): `counts.activeWorkers` is **0** while `/health/ready` reports "Worker=Active (3s ago)", so please reconcile these two signals. missingPrerequisites gives a count but not the service code (NEW).
- **Status: PASS. Owner: Backend.**

### LIVE-027: dashboard preference defaults

- Method and path: `GET /dashboards/preferences/{EXECUTIVE | COMMERCIAL | WAREHOUSE | R3-NEVER-SAVED}`
- Expected: 200 default DTO on first visit.
- Actual: 200 for all four, with `{layoutConfigJson:"{}", preferredDateRangePreset:"CurrentMonth", preferredComparisonPreset:"PreviousPeriod"}`.
- Correlation IDs: 3e3cecf2-1e0b-4d1a-ae44-8495902fe7a2 (EXECUTIVE), e5f53629-01b8-40fa-81fc-c82ce81e21ee (unknown code)
- Notes (low): default responses carry `updatedAtUtc` equal to the current time instead of null, so the client cannot tell a default from a saved preference. An arbitrary unknown dashboard code also returns 200.
- **Status: PASS. Owner: Backend.**

### LIVE-028: company update stamp

- Method and path: `PUT /master/company` with the unchanged current values and the current stamp, then `GET`
- Expected: the response contains the fresh updatedAtUtc and concurrencyStamp.
- Actual: before, updatedAt 2026-12-10T12:55:19 and stamp 5699…. The PUT returned updatedAt 2026-12-11T14:46:16.92 and stamp faeb…, which equals the following GET.
- Correlation ID: 68e0f1bf-97e6-4fac-8333-64a8a657b076
- **Status: PASS. Owner: Backend.**

### LIVE-029: list envelopes

- Method and path: `GET` on branches, warehouses, divisions, employees, cities, commercial/enquiries and pricing/price-lists
- Expected: documented per-endpoint shapes (preserved).
- Actual:
  - branches and warehouses: `{items, pageNumber, pageSize, totalCount}`
  - enquiries and price-lists: `{items, page, pageSize, totalCount}`
  - divisions, employees and cities: bare arrays

  All of these match the contract.

- Correlation IDs: 34c186aa-8583-4d4f-b436-a0b0422648d1, 15c1a072-37b4-4212-b2f6-1fe1e026cd43, 50869856-90c7-4f20-9628-a6edc0976249
- **Status: PASS (preserved). Owner: Backend.**

### LIVE-030: warehouse maker-checker

- Scenario: the same owner created and verified-and-posted R3-GRN-0001, and created and approved R3-OR-0001; POD was also verified by the same user.
- Expected: preserved; no new blanket two-person gate.
- Actual: all 200.
- Correlation IDs: bd3d4b16-08c8-4574-ab6a-4f9760f3a34b (GRN verify-and-post), 5c9035ad-cfab-4453-b130-15bdf531b4b2 (outbound approve), 51bff812-dde8-4154-af8f-58e660f84927 (POD verify)
- **Status: PASS (preserved). Owner: Backend.**

### LIVE-031: PDF-only document output

- Methods and paths: `PUT /documents/types` (QUOTATION with supportedFormats [PDF, HTML]); `POST /documents/preview` (QUOTATION, DEMO-QTN-0004, PDF and then HTML)
- Expected: registry rejects HTML; preview returns binary PDF.
- Actual:
  - PUT: 400 "Unsupported document format(s): HTML. Supported formats: PDF."
  - Preview PDF: 200 `application/pdf`, 1,016,928 bytes, magic `%PDF-`.
  - Preview HTML: 400 "OutputFormat must be PDF for document generation."
- Correlation IDs: 66da15de-e78b-43a0-b075-f8dbb1ad2077, ff09167e-1280-4956-800b-26503a5dc9dc, d629c77d-55a8-4bf9-b208-a229883f02d0
- Backend data note (low): the existing QUOTATION type registered in Run 1 still returns `supportedFormats: ["PDF","HTML"]` from `GET /documents/types`. A legacy-data cleanup is recommended so that the UI does not offer HTML.
- **Status: PASS. Owner: Backend.**

### LIVE-032: master FX DTO and 500

- Method and path: `POST /master/exchange-rates` (`CreateMasterExchangeRateRequest`)

| Case                                                                    | Status | Detail                                    | Correlation ID                       |
| ----------------------------------------------------------------------- | -----: | ----------------------------------------- | ------------------------------------ |
| fromCurrencyCode null                                                   |    400 | "FromCurrencyCode is required."           | 3c3ba542-6ed5-450b-a888-875af7e35aeb |
| rate 0                                                                  |    400 | "Exchange rate must be positive."         | f9b8c04c-453c-40b0-8f22-d2abe3f59d13 |
| effectiveDateUtc "not-a-date"                                           |    400 | ProblemDetails (malformed body)           | 3a35efc8-7452-4a42-ac8e-0ba6fc00d20b |
| Old finance DTO {sourceCurrencyCode, targetCurrencyCode, effectiveDate} |    400 | "FromCurrencyCode is required." (was 500) | 4e51f789-7144-412f-ac95-fcb22fa8d876 |

- No duplicate valid row was created, as handoff §6.1 asks.
- **Status: PASS. Owner: Backend.**

### LIVE-033: duplicate of LIVE-032

- Recorded as a duplicate of LIVE-032 (same finding, entered twice in Run 2). The evidence is the same as LIVE-032.
- **Status: PASS (duplicate; see LIVE-032). Owner: Backend.**

### LIVE-034: quotation preparer selling-rate access

- Methods and paths: `POST /pricing/rate-lookup` (Selling); `POST /commercial/quotations/select-rate`
- Expected: an authorized preparer can look up and select selling rates.
- Actual: lookup 200 (MultipleMatches). select-rate 200 `{isMatch:true, rateSourceType:"SellingNegotiated", unitRate:1757.5, rateVersion:1, snapshotJson…}`. The selection was used to price R3-QTN-0001.
- Correlation IDs: 48c1631d-36d4-4725-8d10-bbd2cee7acee; 4f954909-7eb3-408d-83ef-24c7948a9349
- Not run: the negative check that a sales-only user is denied buying rates (no such account).
- **Status: PASS. Owner: Backend.**

### LIVE-035: PO null contact/address and VAT code validation (FAIL)

- Scenario: direct PO for DEMO-VEN-001, FTL 1 TRIP at buying rate 1,400, with vendorContactId and vendorAddressId both null.
- Method and path: `POST /api/v1/operations/purchase-orders/direct`
- Sanitized request: `{poNumber:"R3-PO-…", vendorId:DEMO-VEN-001, vendorContactId:null, vendorAddressId:null, currency:"AED", procurementPurpose:"JobExecution", vatCode:<header>, lines:[{serviceId:DEMO-SVC-FTL, orderedQuantity:1, unitOfMeasure:"TRIP", rateSourceType:"BuyingRateCard", buyingRateCardId, buyingRateLineId, buyingRateVersion:1, agreedUnitBuyingCost:1400, vatCode:<line>}]}`
- Expected: null optional fields accepted; VAT resolved from master VAT codes; an unknown or inactive code returns a validation error and never becomes zero VAT.

| Case                               |  Status | Result                                                                                                                                                                | Correlation ID                                                                        |
| ---------------------------------- | ------: | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Header DEMO-VR-5, line DEMO-VR-5   |     201 | R3-PO-0001: vatRate 5.0, vatAmount 70.00, agreedTotal 1,470.00. Null contact and address accepted.                                                                    | b06802e9-363f-4f34-87b1-7d055d3f4152                                                  |
| Header **R3-NOPE**, line DEMO-VR-5 | **500** | "A safe internal server error occurred…"                                                                                                                              | dbc902e7-8ac7-4afc-8f07-a4a2699fc764                                                  |
| Header R3-NOPE, line R3-NOPE       | **500** | Same, reproducible                                                                                                                                                    | 9156e0f2-547b-46d5-96be-1bb0e6f48505, d0a64990-d228-45c9-9448-5838ec6ad747            |
| Header DEMO-VR-5, line **R3-NOPE** | **201** | R3-PO-NEG-LINE-BAD created (Draft). The line is stored with `vatCode:"R3-NOPE", vatRate:null`. The header VAT is 70.00, so the unknown line code is silently ignored. | 761fa446-40ba-4649-8918-d22a141cd728 (read-back 04b66624-8379-4dcd-9911-f058c47862d7) |

- Evidence: tags LIVE-035-*. R3-PO-0001 was submitted (cid 9c9b7e82-3d07-452c-9a33-b7d5aa4cd640) and is held at Submitted (SoD). R3-PO-NEG-LINE-BAD is left in Draft as evidence.
- Required fix:
  1. An unknown or inactive header `vatCode` must return 400 or 422 with a clear errorCode, not 500.
  2. Line-level `vatCode` must be validated (or rejected if unsupported), not stored unvalidated.
- **Status: FAIL. Owner: Backend.**

### LIVE-036: KG/TON fleet allocation

- Scenario: fixture job R3-JOB-0002 (FTL 2 TRIP, confirmed) with two trips for 2026-12-28. Both trips and the job were cancelled afterwards, and the availability calendar shows the vehicle free again.
- Method and path: `POST /operations/fleet/trips/{id}/allocate`

| Case                               | Status | Result                                                            | Correlation ID                       |
| ---------------------------------- | -----: | ----------------------------------------------------------------- | ------------------------------------ |
| 24,000 KG on DEMO-VEH-004 (3 TON)  |    400 | "capacity (3.0000 TON = 3000 KG) is below required 24000.0000 KG" | 0725635e-da7a-403f-a2c4-912060dd6f8b |
| 60 CBM on DEMO-VEH-002 (TON)       |    400 | "Incompatible capacity UOM: trip requires CBM, vehicle has TON."  | 5fd4fee6-7bc3-49ab-8007-00b4f21749c1 |
| 24,000 KG on DEMO-VEH-002 (30 TON) |    200 | Allocated                                                         | 4f7763c0-9c95-41ce-8a9b-3f68cd71acfc |

- **Status: PASS. Owner: Backend.**

### LIVE-037: completed job charges

- Methods and paths:
  - `GET /operations/billing/charges?JobId=`
  - `GET /billing/reconciliation/job-charges/preview`
  - `POST /billing/reconciliation/job-charges/execute` (**dryRun:true only**)
  - `POST /operations/jobs/{id}/services/{lineId}/complete`
- Expected: historical JOB-0002 charges visible; a new eligible completion materializes once; no duplicates.
- Actual:
  - JOB-0002 has 3 charges, all Eligible, reserved and allocated 0: CHG-20261211-67127A (TRIP, available 1,757.50), CHG-20261211-301835 (PALLET, 456.00) and CHG-20261211-458993 (UNIT, 450.00), total AED 2,663.50. The count is unchanged after the dry run.
  - Preview (all jobs and JOB-0002) and dry run: totalScannedCompletions 3, alreadyBilled 3, eligibleToMaterialize 0, unresolved 0, isDryRun true.
  - Controlled fixture R3-JOB-0003 (HAND 2 PALLET, negotiated 11.40, INTERNAL), going through confirm, start and complete: exactly **1** charge CHG-20261211-874364 (2 PALLET × 11.40 = 22.80, Eligible).
  - Replay with the same idempotency key returns 200 with the same completion record.
  - A new key gives 400 "Cannot complete a service line in 'Completed' status."
  - The charge count stays 1. Reconciliation preview for the job shows alreadyBilled 1.
- Correlation IDs: 35a6ca9d-0a89-40f2-bbe4-6ba344c39a14 (JOB-0002 charges), 01e7ef8e-4b1c-49a8-b1d2-f51311596ca7 (preview), a2072c91-46ee-4bba-8ed5-f4c2eab87e56 (dry run), 1bbacb67-7714-48d6-8b65-7f82728a80b7 (complete), 8811e298-87f2-48a4-9101-0a4faa0c4647 (charges), f62e4827-0ec2-49c6-a83e-a2cb0d7e60f3 (replay), 25385d3b-1b3d-4add-bab9-1e5b889942a7 (new-key repeat), df778f35-a601-4ab8-beea-981e0f8ab28a (charges after)
- Not run: grouped and fixed-package billing (no approved package job fixtures; this needs a business-approved fixed-price package).
- **Status: PASS. Owner: Backend.**

### LIVE-038: storage and handling billing direction

- Methods and paths: `POST /operations/warehouse/storage-billing/calculate` (persistRun:false); `POST /handling-billing/charges` (previewOnly)
- Expected: 'Receivable' gives a validation error; CustomerCharge and VendorObligation are accepted.
- Actual:
  - Storage Receivable: 400 "Invalid storage billing direction 'Receivable'. Must be 'CustomerCharge' or 'VendorObligation'."
  - Handling Receivable: 400, the same rule.
  - Storage CustomerCharge for 1–10 Dec: 200 run status Preview, readinessStatus Ready, not persisted.
- Correlation IDs: c3bf9cd2-f7e1-4bc4-b15c-46be9f52a7fb; 47b430f6-9735-46fd-aac3-d77172f4526b; de884f8c-0cc2-454b-9ca3-33ae2f84b459
- **Status: PASS. Owner: Backend.**

### LIVE-039: contract activation

- Method and path: `GET /commercial/contracts`
- Expected: preserved authorized activation lifecycle; no separate approval stage.
- Actual: DEMO-CTR-0001 and DEMO-CTR-0002 are Active (read only). Behaviour is unchanged and documented as intended.
- Correlation ID: b2b317e6-45ed-45f6-b994-6f59881f58f1
- **Status: PASS (preserved behaviour verified). Owner: Backend.**

### LIVE-040: AP approval while unmatched

- Method and path: `GET /accounts/purchase-invoices`
- Expected: Approved does not mean Posted; matching and tax still apply before posting.
- Actual: DRF-PINV-20261210-2CC143 (supplier ref DEMO-GSS-INV-0412) is Approved, matchingStatus Unmatched, postingStatus NotPosted, taxStatus Validated. The live UI states that approval does not post (shot `r3-07-pi-list.png`).
- Correlation ID: 985f99fa-d192-471c-894c-0bc28560c19f
- **Status: PASS (preserved). Owner: Backend.**

### LIVE-041: multiple eligible rates

- Method and path: `POST /pricing/rate-lookup` (Selling, DEMO-CUS-001, DEMO-SVC-FTL, TRIP, qty 2)
- Expected: candidate selection kept, with source and amount shown; no automatic precedence.
- Actual: 200 matchStatus **MultipleMatches**. Candidates: SellingNegotiated DEMO-SRC-CUS001 1,757.50 and StandardPriceList DEMO-PL-STD-2026 1,850.00. Explicit selection through select-rate works (LIVE-034).
- Correlation ID: 48c1631d-36d4-4725-8d10-bbd2cee7acee
- **Status: POLICY-DEPENDENT. Owner: Business configuration** (RATE-001 precedence decision is open).

### LIVE-042 (new): quotation revisions list returns 500

- Original / new ID: — / LIVE-042 (found in this run)
- Scenario: open any quotation detail in the live UI. The page calls the revisions endpoint. Reproduced directly with the API.
- Method and path: `GET /api/v1/commercial/quotations/{id}/revisions` (contract: 200 `QuotationRevisionDto[]`)
- Sanitized request: no body; ids are DEMO-QTN-0001 (Draft), DEMO-QTN-0004 (Accepted) and R3-QTN-0001 (Submitted).
- Expected: 200 with the revision list.
- Actual: **500** "A safe internal server error occurred. Please contact support quoting the correlation ID." for all three.
- Correlation IDs: 809c9624-696d-454a-b237-7c7cdb3ab17c, f91f2d29-8e5b-40fa-ba57-9696613dde57, ce9ced7d-9507-47ce-8b17-641abe81175c
- Evidence: tag NEW-quotation-revisions-500. The live UI console shows the 500 on `/crm/quotations/{id}` (ui-result-r3.json).
- **Status: FAIL. Owner: Backend.**

### LIVE-043 (new): buying rate source vocabulary mismatch

- Original / new ID: — / LIVE-043
- Scenario: price a direct PO line from the buying rate returned by rate-lookup.
- Methods and paths: `POST /pricing/rate-lookup` (Buying), then `POST /operations/purchase-orders/direct`
- Sanitized request: line `{rateSourceType:"BuyingNegotiated" (as returned by lookup), buyingRateCardId, buyingRateLineId, buyingRateVersion:1, agreedUnitBuyingCost:1400}`
- Expected: the value from lookup can be passed through, or the mapping is documented in the contract.
- Actual: 400 "Unsupported RateSourceType 'BuyingNegotiated'. Must be 'BuyingRateCard' or 'Manual'." It succeeds once the client sends `BuyingRateCard`. On the selling side, the lookup value is accepted unchanged (`SellingNegotiated`).
- Correlation ID: 4cd3544a-9baf-482b-8f23-f8815be34577
- **Status: FAIL (low). Owner: Backend.** Accept the lookup's value, or document the enum mapping in OpenAPI. Until then the frontend maps `BuyingNegotiated` to `BuyingRateCard`.

### FE-01: GitHub Pages deep links

- Scenario: direct navigation to app routes on the live host.
- Method and path: `curl https://tsforcetech.github.io/AENIX_FRONTEND/app/<route>`
- Expected: refresh, bookmark and direct links work; HTTP 200, or the limitation is documented.
- Actual: `/app/` returns 200. Every deep link (`/reports`, `/customers`, `/data/customers`, `/crm/quotations`, `/dashboards/executive`, …) returns **HTTP 404**. The 404 page is the SPA shell (497 bytes), which then renders the route. In the browser each deep link logs "Failed to load resource: 404".
- Evidence: ui-result-r3.json (http 404 per step).
- First pass (`003be76`): FAIL.
- **Status after FE-INT-08 (`eedaaa9`): PASS. Owner: Frontend.** See section 9.

### FE-02: legacy paths

- Scenario: open the legacy paths in the live app (owner session).
- Actual:
  - `/customers` → `/data/customers`
  - `/enquiries` → `/crm/enquiries`
  - `/quotations` → `/crm/quotations`
  - `/work-orders` → `/ops/jobs`
  - `/invoices` → `/finance/docs/sales-invoices`
  - **`/accounts/journals` → "Page not found"**. The bundle contains a mapping to `/finance/docs/journal-vouchers`, but it does not take effect live.
- Evidence: ui-result-r3.json.
- First pass (`003be76`): FAIL (5 of 6).
- **Status after FE-INT-08 (`eedaaa9`): PASS. Owner: Frontend.** See section 9.

### FE-03: executive dashboard messaging

- Actual: Home shows "This month at a glance" with KPI cards and "Open executive dashboard". `/dashboards/executive` shows all section tabs (Executive, Commercial, Operations, Procurement, Fleet, Warehouse, Billing, Finance) and KPIs. Zero finance values are shown as "AED 0.00", and gross margin as "Not available — Recognized revenue is zero", which distinguishes no data from a restriction. `POST /dashboards/executive` returns 200 twice, with no console errors.
- Not run: the restricted-user view (no restricted account).
- Evidence: shots `r3-01-home.png` and `r3-09-exec-dashboard.png`; ui-result-r3b.json.
- **Status: PASS. Owner: Frontend.**

### FE-04: missing preferences as defaults

- Actual: the dashboard calls `GET /dashboards/preferences/EXECUTIVE` and gets 200. No 404 or console errors were logged on Home or the dashboard.
- Evidence: ui-result-r3b.json.
- **Status: PASS. Owner: Frontend.**

### FE-05: reports permission UX

- Actual: `/reports` shows the Reports Centre with Home 27, categories and the full list for the owner.
- Not run: the unauthorized-staff restriction message (no restricted account).
- Evidence: shot `r3-03-reports.png`.
- **Status: PASS. Owner: Frontend.**

### FE-06: UnpricedDraft labelling and totals

- Actual (live):
  - The quotation list shows DEMO-QTN-0001 as "Partly priced — 2 of 4 lines priced" and DEMO-QTN-0002 as "Not priced yet". This fixes the earlier misleading AED 8,500 total.
  - The QTN-0001 detail shows a "2 unpriced" badge and the message "the quotation can be submitted once every line has a price".
  - **However**, the detail also says "Changing or removing a line on a quotation isn't available yet. To correct it, cancel this draft and create a new quotation." The live build cannot use the new PUT/DELETE line endpoints, so the acceptance "edit/remove converted lines" is not met live.
- Evidence: shots `r3-04-quotation-list.png` and `r3-05-qtn-0001.png`. The API side is proven in LIVE-008.
- First pass (`003be76`): FAIL.
- **Status after FE-INT-08 (`eedaaa9`): PASS. Owner: Frontend.** See section 9.

### FE-07: supplier invoice number

- Actual (live): the purchase-invoice detail title is "Purchase invoice **DRF-PINV-20261210-2CC143**". The supplier number DEMO-GSS-INV-0412 appears only as the "Vendor invoice no." field. The list shows both (NUMBER = draft reference, VENDOR REF. = supplier number).
- Evidence: shot `r3-08-pi-detail.png`.
- First pass (`003be76`): FAIL.
- **Status after FE-INT-08 (`eedaaa9`): PASS. Owner: Frontend.** See section 9.

## 6. Backend defects for the backend team

1. **LIVE-035 (Medium)**: `POST /operations/purchase-orders/direct` returns **500** for an unknown or inactive header `vatCode` (cids dbc902e7-8ac7-4afc-8f07-a4a2699fc764, 9156e0f2-547b-46d5-96be-1bb0e6f48505, d0a64990-d228-45c9-9448-5838ec6ad747). A line-level `vatCode` is stored unvalidated (R3-PO-NEG-LINE-BAD, cid 761fa446-40ba-4649-8918-d22a141cd728). Needed: a 400 or 422 with an errorCode for unknown or inactive codes at both levels. Please also check `from-vendor-assignments`, which uses the same VAT resolution. It was not re-run because a new vendor assignment would have mutated a demo job.
2. **LIVE-042 (Medium)**: `GET /commercial/quotations/{id}/revisions` returns **500** for every quotation (cids 809c9624-696d-454a-b237-7c7cdb3ab17c, f91f2d29-8e5b-40fa-ba57-9696613dde57, ce9ced7d-9507-47ce-8b17-641abe81175c). The live quotation detail page triggers it on every open.
3. **LIVE-043 (Low)**: rate-lookup returns buying `rateSourceType: "BuyingNegotiated"`, but direct PO lines accept only `BuyingRateCard` or `Manual` (cid 4cd3544a-9baf-482b-8f23-f8815be34577). Align the enums or document the mapping in OpenAPI.

Low-severity observations (no new ID; please confirm or clean up):

- LIVE-014: the handling MissingRate message names UOM `PCS` for GRNs whose lines are KG and UNIT.
- LIVE-026: `counts.activeWorkers` is 0 while `/health/ready` reports the Worker as Active. missingPrerequisites gives a count but not the service code.
- LIVE-027: default preference responses carry `updatedAtUtc` equal to the current time (cannot be told apart from a saved preference). Unknown dashboard codes return 200.
- LIVE-031: the legacy QUOTATION document type still stores `supportedFormats: ["PDF","HTML"]`.
- LIVE-019: the Cancelled-job message says "Confirm the job first".
- The handoff says service NEW misses 5 fields; live readiness reports 9 (also ServiceCategoryId, DivisionId, StandardCost and StandardSellingPrice).
- The master FX list now holds two identical USD→AED 3.6725 (2026-12-01) rows and an extra EUR 3.89 row. Please confirm which ones are intended.

## 7. Business configuration actions

| Item                         | Current live state                                                                                                                                  | Action needed                                                                                                                                                                                                                       |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Handling rates (LIVE-014)    | `GET /pricing/handling-rates` = 0                                                                                                                   | Approve and enter handling rates for KG, UNIT and PALLET (inbound and outbound, CustomerCharge and VendorObligation as needed), so that the mixed-UOM union path can be accepted.                                                   |
| RATE-001 (LIVE-041)          | Negotiated card and price list both match (1,757.50 vs 1,850.00)                                                                                    | Decide the precedence policy, or confirm that explicit user selection stays the rule.                                                                                                                                               |
| Service NEW (LIVE-009/026)   | Active and Incomplete (9 missing fields); readiness shows 1 of 7 incomplete                                                                         | Complete its configuration, or deactivate it if unused.                                                                                                                                                                             |
| Reference masters (LIVE-021) | Fuel types, maintenance types, packaging types (only R3-PKGT), product categories, banks, vehicle types, equipment types and lost reasons are empty | Load the business values so that selectors are usable (fleet fuel and maintenance, products, banks, lost reasons).                                                                                                                  |
| FIN-001 / DOC-P7-001         | 0 posting profiles, 0 financial policies. Cash-flow statement report is 403 restricted. Preparation taxReadiness is PendingFin001.                  | Accountant sign-off, then posting profiles and financial policy. Out of scope for frontend testing.                                                                                                                                 |
| Second-person accounts       | Only the owner account was usable in this run                                                                                                       | Provide an approver/admin session (or a scoped staff account) to run: independent quotation, PO and sales-invoice approval; sysadmin MFA; restricted-user FE-03 and FE-05; the sales-only buying-rate denial; T11 grant regression. |
| Package billing (LIVE-037)   | No fixed-price package job fixture                                                                                                                  | Approve a fixed-price package and a test job to verify "fixed package billed once".                                                                                                                                                 |

## 8. Fixtures created in this run

All are new `R3-` records owned by this test. No demo record was recreated, cancelled or deleted.

| Fixture             | Number / reference                                                                                 | Final state                                                                             |
| ------------------- | -------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Service             | R3-SVC-CTR40 (UOM DEMO-CTR40)                                                                      | **Inactive** (deactivated after LIVE-001)                                               |
| Enquiry pipeline    | R3-PIPE (3 stages, not default)                                                                    | Active                                                                                  |
| Quotation template  | R3-QT (1 line)                                                                                     | Active                                                                                  |
| Service package     | R3-PKG (SumOfComponents)                                                                           | Active                                                                                  |
| Enquiry             | R3-ENQ-0001 (DEMO-CUS-001)                                                                         | Converted                                                                               |
| Quotation           | R3-QTN-0001 (FTL 2 × 1,757.50 = AED 3,515.00)                                                      | Submitted (awaiting an independent approver)                                            |
| Customer project    | R3-PRJ-0001 (DEMO-DIV-FRT)                                                                         | Created                                                                                 |
| Job                 | R3-JOB-0001 (CUST)                                                                                 | Cancelled                                                                               |
| Job                 | R3-JOB-0002 (FTL, capacity test)                                                                   | Cancelled                                                                               |
| Fleet trips         | R3-TRP-0001 (24,000 KG), R3-TRP-0002 (60 CBM)                                                      | Cancelled (vehicle availability released)                                               |
| Job                 | R3-JOB-0003 (HAND 2 PALLET)                                                                        | Completed, with charge CHG-20261211-874364 (AED 22.80, Eligible, unreserved)            |
| Billing preparation | PREP-20261211-EA263D                                                                               | Preview (not reserved)                                                                  |
| Purchase orders     | R3-PO-0001 (AED 1,470.00 incl. VAT)                                                                | Submitted (SoD-held)                                                                    |
|                     | R3-PO-NEG-LINE-BAD                                                                                 | Draft (evidence for LIVE-035)                                                           |
| Vendor bank account | DEMO-VEN-004 ****9903 (fictitious bank)                                                            | Unverified (SoD-held)                                                                   |
| Warehouse inbound   | R3-PL-0001 → R3-GRN-0001 (25 KG rice)                                                              | Verified and Posted                                                                     |
| Warehouse outbound  | R3-OR-0001 → RES-20261211-4E271B → REL-20261211-615052 → DSP-20261211-0D34C1 → POD-20261211-1C364D | Delivered and verified. Net stock change 0 (25 KG in, 25 KG out); no negative balances. |
| Sales invoice       | DRF-SINV-20261211-E767EB (AED 450 + VAT)                                                           | Submitted, NotPosted                                                                    |
| Packaging type      | R3-PKGT                                                                                            | Active                                                                                  |
| Company             | DEFAULT                                                                                            | Re-saved with unchanged values (stamp and updatedAtUtc only) for LIVE-028               |

Totals affected by these fixtures:

- The executive "unbilled eligible" figure rose from AED 2,666.95 to 2,689.75 (+22.80, R3-JOB-0003).
- Jobs created KPI rose from 2 to 5 (3 R3 jobs, 2 of them cancelled).
- Enquiries rose from 3 to 4.

## Next gate

- Backend: fix LIVE-035, LIVE-042 and LIVE-043, and republish.
- Business configuration: handling rates, RATE-001, service NEW, reference master values, FIN-001.
- Frontend: done. FE-INT-08 merged (`eedaaa9`, PR #46) and FE-01, FE-02, FE-06 and FE-07 re-checked live (section 9).
- QA: provide a second authorized session to run the NOT-RUN sub-checks (independent approvals, sysadmin MFA, restricted-user UX, T11).
- Matching AENIX ledger/continuity entry: requested from the backend owner.

## 9. Post-merge frontend re-check (`eedaaa9`)

FE-INT-08 merged to `main` as `eedaaa9` (PR #46); the Pages deploy check passed and the live bundle (`assets/index-DWdGt3Ik.js`) contains the new strings. The live UI was re-checked with Playwright on 2026-12-11 with a fresh owner session (session cookie used in memory only). Evidence: `ui-result-r4.json`, shots `r4-*.png`.

| ID                           | Path                                 | Result                                                                                                                                                                      |
| ---------------------------- | ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| FE-01                        | `/app/crm/quotations` (curl)         | HTTP 404 with the SPA shell, which renders the route. GitHub Pages cannot return 200 for a deep link; documented in API-DISCREPANCIES (API-ISS-029).                        |
| FE-02                        | `/accounts/journals`                 | Redirects to `/finance/docs/journal-vouchers`; the journal-voucher list renders. No "Page not found".                                                                       |
| FE-06                        | DEMO-QTN-0001 detail                 | "2 unpriced" badge, Submit explained as blocked until every line is priced, and line edit/remove (pencil and bin) available on the draft.                                   |
| FE-07                        | Purchase invoice DEMO-GSS-INV-0412   | Title "Purchase invoice DEMO-GSS-INV-0412"; subtitle "Our reference DRF-PINV-20261210-2CC143".                                                                              |
| LIVE-042 (frontend handling) | DEMO-QTN-0001 and R3-QTN-0001 detail | The backend still returns 500 for `GET …/revisions` (one call per page open, no retries). The page renders fully; only the revision-history section says it is unavailable. |

The backend defect LIVE-042 itself stays FAIL (owner Backend).
