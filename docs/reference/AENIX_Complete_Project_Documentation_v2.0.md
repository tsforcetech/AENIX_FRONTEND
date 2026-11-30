# AENIX ERP — Complete Unified Project Documentation V2.0

**DOBIS-PRJ-001 | 30 November 2026 | Consolidated design baseline for owner review and development continuity**

Purpose: one durable project source for requirements, architecture, Masters, Operations, Accounts, Reports, QA, Antigravity/Claude development and roadmap. Existing requirements and historical approval states are preserved; new finance/report definitions are proposed, not actual deployment evidence. User requested completion of remaining design documents, not independent Finance or contractual signoff. No source code, DB, repository or deployment changes made.

## Part A — Current-use overlay and document map

Read this part and Part K roadmap first. Current explicit owner decisions and signed contractual/financial decisions govern their scope; actual Git evidence governs implementation. The full historical handbook and previous specifications are retained verbatim in Parts B–F (including outdated checkpoints). This V2.0 overlay and Part K supersede historical sequencing and navigation recommendations only. Preserve exact IDs; do not treat sample prices, journal examples or proposed policies as approved live data. No duplicate job, movement, charge, voucher or ledger engines. Work Order = Job. One UAE legal entity; own/leased/vendor resources, customer stock ownership distinct; contracts/projects optional as applicable. Contract effective-dated rates, independent billing trigger/frequency/grouping/pricing, bulk and manual stock reconciliation, automatic valid new SKU creation, and completed cost visibility remain core design directions. Daily accounting direct menu includes Sales Invoice, Purchase Invoice, Receipt, Payment, Contra, Journal, Credit Note, Debit Note, Expense Voucher. Simple role-based UX, progressive disclosure, shared import and no retyping source records.

| Part | Content / revision |
|---|---|
| B | Historical continuity handbook v1.0: governance, architecture, delivery rules, A–P and 20-field prompts |
| C | Full Masters FSD v2.2, M001–095; apply V2.3 overlay H |
| D | Full Operations FSD v1.0, 120 views, 150 scenarios, 15 E2E design tests |
| E | Operations screen inventory v1.0 |
| F | Accounts screen inventory v1.1, 136 views and 9 direct shortcuts |
| G | New Accounts FSD v1.0 / FIN-001 proposal, 136 detailed views and worked postings |
| H | Master FSD v2.3 overlay, proposed M096–101 (2 embedded aliases) |
| I | Reports inventory and FSD v1.0, 132 reports in eight categories |
| J | Cross-module design audit and evidence-limited repository gap register |
| K | Revised Development Roadmap v2.0 (identical standalone roadmap also supplied) |
| L | Historical V1.0 Part A overlay, retained for provenance only |

### Current checkpoint and decision priority

Backend main e0c01c57e5125be0d432a0a8f5b7806f3397b865, frontend main 0bbeb5e505e83a5b4846f19bc65061fcb452c334 checked 30 Nov 2026 via GitHub. P3-R01–06 corrections and V000014 present in changed-file metadata and repository status; 334 passing tests developer-reported. Sales Order technical preparation only; live SO schema/API explicitly deferred under FLOW-002-CR/Q1/Q8. Independent verification of corrections and precise scope/rate decision are immediate next steps, not restart. Finance, tax, stock, security and commercial policies remain pending to extent recorded, not general infrastructure blockers. Current roadmap in K contains sequenced dependency changes and acceptance criteria. Detailed evidence and source URLs in K. No independent execution of tests, no full code audit and no live deployment verification in this consolidation.

### Source provenance and revision policy

Inputs inspected: mounted AENIX_Unified_Requirements_and_Project_Continuity_v1.0.md, AENIX_Accounts_Screen_Inventory_v1.1.md; original master/operations full text preserved in V1.0 Parts C–E. Current conversation supplies requested daily voucher accessibility and completion of pending design work. Repository main commit metadata and four named backend planning/status documents checked; see K. Public IFRS/FTA sources checked for context in G.7; actual entity facts and applicable obligations require specialist confirmation. Existing source documents retained as historical references, no silent edits. New overlays add functional detail and recommended policies, do not approve signed scope or statutory posting. Keep V1.0 archived.

---

# Part B — Historical continuity handbook

**Original source:** `AENIX_Master_Project_Continuity.md`. The following original text is preserved in full; interpret historical status through Part A and current Git records.

# AENIX ERP | Master Project Continuity & Delivery Handbook

**Project:** DOBIS-PRJ-001  
**Version:** 1.0 | **Snapshot:** 28 November 2026  
**Classification:** Internal project reference — no credentials or customer records  
**Purpose:** Persistent source for ChatGPT Projects, Antigravity, Claude, DOBIS project management, architecture and QA.  
**Authority:** Consolidated reference, not an independent contract amendment, technical signoff or live release authorization. Always verify current GitHub records before acting.

## 1. Executive summary and current position

AENIX is an enterprise ERP for one UAE legal entity operating freight, transportation, third-party logistics (3PL), warehousing, customer billing, vendor procurement and finance. The target is a coherent operational and financial workflow, from customer enquiry or direct job through execution, stock movement, supplier obligations, customer invoices and settlement. The system must be production-grade from the start, not separate development and live products.

Phase 0 technical foundation is formally accepted under DEC-015. Backend implementation has established its scaffold, correlation, request logging, standardized errors and readiness checks. The frontend is a substantial clickable prototype with FLOW-001 and FLOW-002 implemented in its own repository; these are not evidence of operational backend integration or approved financial rules. The latest owner direction DEC-016 authorizes normal scoped development using the approved development hosting and SQL Server, requires identical source code and migration artifacts for development and production, and removes repeated infrastructure approval as a blanket blocker.

The immediate recommended workstream is DB-DESIGN-001 / bounded P1-001 migrator foundation. The next work package should verify the existing repository scaffold and implement only the approved scope, prioritizing migration capability and identity-independent database infrastructure. Security matrix and infrastructure compatibility evidence may proceed in parallel. No new coding or execution was performed to prepare this handbook.

### 1.1 Verified snapshot

| Repository | Verified main SHA (28 Nov 2026) | Latest change |
|---|---|---|
| Backend: https://github.com/tsforcetech/AENIX | cd9168e79c70491ea333e202c37cae11727ee0f5 | DEC-016 policy, 14 documentation files |
| Frontend: https://github.com/tsforcetech/AENIX_FRONTEND | 2c892976d591e0e208753573b7243a035a95fdaa | FLOW-002, merged PR #3 |
| Last functional backend baseline recorded | c921bf0c183df5b2757bd8e1ec277becd19ddd54 | Health/readiness foundation |

Prior review returned one open backend issue, HO-FLOW-002 (#8), no open frontend issues and no open PRs in either repository. These issue results are historical within the snapshot; check again at resumption. The DEC-016 commit was verified on main. Neither the local working tree nor actual deployed versions were inspected. A repository SHA is never a deployment certificate.

### 1.2 Evidence vocabulary

- **Implemented:** Code is present in an identified Git commit; this alone does not establish correct behavior.
- **Developer-reported:** Test outcomes reported by an implementing agent. Retain command/output evidence when available.
- **Reviewed:** A named reviewer has examined code, contract or test evidence; record scope and limitations.
- **Accepted:** Explicit decision by the appropriate authority for a bounded deliverable; do not extend it to other phases.
- **Proposed:** Design, prototype, business rule or future task not yet accepted as an operative requirement.
- **Owner-reported:** User supplied a fact or approval; factual technical verification and third-party signoff are distinct.
- **Released:** Exact application and database version verified in a specified environment following release authorization.

## 2. Governance, authority and roles

The DOBIS Master Software Project Management & AI Development SOP (revised 17 November 2026) governs the project through its repository adaptation. Its complete external original was not independently inspected for this handbook. Use the repository governance index and current owner instructions; obtain the original SOP when a verbatim rule is needed.

| Role | Responsibility |
|---|---|
| Project owner | Business decisions, priorities, development and release authorization, scope changes |
| DOBIS PM / TPM | Roadmap, work packages, dependencies, risk, acceptance, continuity and coordination |
| Solution architect | Module boundaries, contracts, data design, nonfunctional requirements, ADR review |
| Antigravity | Backend, .NET, Dapper, SQL, migrator, Worker, canonical OpenAPI, backend tests |
| Claude | Separate frontend repository, UI/UX, client integration, prototype and frontend tests |
| DBA / infrastructure / DevOps | Target compatibility, DB migration/recovery, secure connectivity, operational readiness, release |
| Security reviewer | Identity, roles, party scopes, threat controls, audit and negative tests |
| Accountant / finance owner | GL, tax, revenue/cost, advances, reconciliation and posting rules |
| QA reviewer | Independent review of exact build, test evidence, regression and acceptance criteria |

These are accountable functions, not a list of verified named appointments. An internal DBA was owner-reported; name and reviewed report are not available in the reviewed material.

### 2.1 Source precedence and change control

Signed executed customer requirements and approved change orders establish contractual scope. Current explicit owner decisions establish authorized project policy. Latest dated approved decision addenda supersede earlier pending language only within their stated scope. Actual Git code and test evidence establish implementation, not document intent. OpenAPI in the backend repository is the canonical interface; frontend view models and mock APIs are not server contracts. If sources conflict, log the conflict, identify the deciding authority and continue unaffected tasks. Never invent signed scope or reinterpret a prototype as financial authorization.

## 3. DEC-016 — accelerated development and environment parity

The latest owner instruction: development uses the development environment; live and development share the same codebase; only environment configuration in appsettings changes; hosting and SQL approvals are available; avoid unnecessary policy blockers; deliver every database migration through SQL scripts and the migrator. Recorded in backend commit cd9168e79c70491ea333e202c37cae11727ee0f5.

### 3.1 Rules for every future task

- One canonical source tree per repository. No live-only business logic, alternate SQL objects, separate release codebase, environment-specific manual patch or permanent development-only implementation.
- Promote the exact tested application build and migration scripts to production. Development can contain unreleased commits while production remains on the last approved release. Parity means the same release revision behaves the same when configured for its target, not that every unfinished commit is instantly live.
- Environment differences are deployment-time configuration only: database connection target, service URLs, secret references, allowed origins, logging sinks, storage, notification destinations and operational settings. For frontend use runtime configuration where applicable, avoiding a different business logic bundle per environment. Do not place real credentials or tokens in tracked appsettings or frontend assets.
- Routine non-destructive development operations on positively identified development targets are owner-authorized. Do not ask repeatedly for hosting/SQL permission already given. Technical compatibility and risks remain evidence work in parallel; a concrete unsafe target or unresolved dependency blocks only the affected operation.
- Production deployment, production SQL migration, destructive operations, unresolved accounting and security rules and customer contract amendments remain specifically controlled. DEC-016 does not approve every proposed feature or certify independent third-party evidence.
- No automatic production release from a main commit. No live database use for routine development, no copying live credentials into development, no production customer data in unapproved test fixtures.

### 3.2 Configuration and promotion model

Development: main commit → clean Release build → tested artifacts → development appsettings and protected secret overrides → standalone migrator on development DB → API/Worker and frontend integration. Production: exact approved artifact and migration manifest → live appsettings and protected secret overrides → verified live target and backup/recovery → migrator → compatible application deployment → smoke checks and release record.

Use explicit target identifiers, separate runtime and migration accounts, validated configuration, secret redaction and failure-on-unknown environment. Illustrative configuration keys (not an approved wire schema): Environment, ConnectionStrings, Authentication, Cors, Storage, Notifications, Logging and Readiness. Never include actual values for passwords or connection strings in project sources.

## 4. Business scope and invariants

The planning baseline covers one UAE legal entity, with internal operational and finance teams and restricted customer/vendor portals. The signed CR-001/002 originals were reported as executed but not inspected; CR-003 remains under assessment. Do not claim that the following baseline is the verbatim contract.

**Nonnegotiable invariant: Work Order = Job.** Do not create duplicate concepts, documents or parallel lifecycle records that split the same operational job. Enquiry, Quotation and Contract are optional under the baseline; approved direct-job pricing must be supported. Whether every job must derive from a confirmed Sales Order is still a FLOW-002 change decision. Physical warehouse stock cannot be negative. Financial posting requires accountant-approved rules, not prototype arithmetic. Every access to customer/vendor records must enforce the applicable party and action scope.

### 4.1 Requirements register (baseline)

| ID | Scope | Disposition |
|---|---|---|
| REQ-001 | UAE freight/transport/3PL warehouse/billing/finance ERP | Planning baseline; contract verify |
| REQ-002 | Work Order = Job; optional enquiry/quotation/contract; direct-job pricing | Preserve; workflow decisions pending |
| REQ-003 | Customer, vendor, service and vendor-rate masters | Planned |
| REQ-004 | Jobs, vendor assignments and costs | Planned |
| REQ-005 | Warehouse movements and nonnegative stock | Planned; concurrency rules |
| REQ-006 | Independent storage billing; prevent duplicate periods | Planned |
| REQ-007 | Sales, purchases, GL, VAT, PDC, balanced postings | FIN-001 |
| REQ-008 | Restricted customer/vendor portals and named contacts | SEC-001 and scope |
| REQ-009 | Default-deny action/resource/data/state auth; separate audits | SEC-001 |
| REQ-010 | ASP.NET Core modular monolith, Dapper, SQL, OpenAPI | Scaffold and owner architecture direction |
| REQ-011 | Worker/outbox, SMTP/FCM/in-app, retries/idempotency | Planned; technical decisions |
| REQ-012 | Standalone migrator with install/upgrade, journal/hash, lock, verify | Mandatory DEC-016; foundation next |
| REQ-013 | Separate disabled-by-default MCP host; permission-checked read-only baseline | Skeleton reported |
| REQ-014 | Capacity planning: 25 concurrent users, 100k jobs/invoices, 500k stock movements | Unbenchmarked |
| REQ-015 | Governance, tracker, risks, decisions, prompts, continuity | GOV-001 merged |
| REQ-016 | Separate backend and frontend repositories | Current |
| REQ-017 | CR-001/002 reportedly signed; CR-003 assessment | Original evidence pending |
| REQ-018 | Production execution independently controlled | DEC-016 narrows dev restriction, not live |

### 4.2 FLOW-002 proposed requirements

| ID | Proposed scope | Approval boundary |
|---|---|---|
| REQ-019 | Multi-service transport/warehouse/direct-service quotation, SO and job | FLOW-002-CR |
| REQ-020 | SO between quotation and job; confirmed SO and direct SO; Job invariant | FLOW-002-CR |
| REQ-021 | Vendor PO at assignment; PO-matched invoice with three-way evidence | CR + finance |
| REQ-022 | One invoice covers multiple SOs of same customer | CR + finance |
| REQ-023 | Invoice receipts and SO advances; overall and per-SO balances | CR + finance |
| REQ-024 | Payment vouchers, CoA, automatic party subledgers | Finance |
| REQ-025 | Repeated PL/GRN and request/POD, running stock, release ≤ available | CR + warehouse |
| REQ-026 | Excel/CSV import and per-party mapping | CR + security |
| REQ-027 | RHS vendor GRN, AEN061 customer GRN, AEN078 tax invoice format/numbering | Originals + finance |
| REQ-028 | Storage by sq.ft, pallet-day, CBM-day; hourly handling | CR + finance |

## 5. Functional modules and acceptance intent

The descriptions below expand the planning baseline into delivery intent and acceptance examples. They are not new signed requirements. Build only approved rules; where a policy is undecided, capture alternatives and isolate the implementation boundary.

### 5.1 Administration, identity and permissions

Maintain staff and authorized named portal contacts; role assignments; customer/vendor ownership or assignments; active/inactive states; credential and session lifecycle; privileged MFA; security audit and access revocation. Each API must enforce authenticated identity, action, resource, data scope and allowed document state. UI visibility is not authorization. Test unauthenticated access, wrong role, wrong party, inactive account, revoked session, direct-ID access, export/download and privileged operations. SEC-001 must resolve cookie versus bearer/refresh session model, CSRF/CORS and MFA policies before dependent implementation.

### 5.2 Master data and pricing

Customer/vendor profiles, addresses, contacts, service categories, transport modes, service master, customer rates and vendor rates form the commercial foundation. Keep stable IDs and prevent duplicates according to approved business keys; validate active state and effective dates. Rate lookup should support authorized direct work, explain the rate source, preserve agreed historical pricing in documents and audit overrides. Prototype 20% markup suggestions are not approved pricing policy. RATE-001 decides precedence, effective dates, authorized overrides and rate suggestions. Party ledger creation is conditional on FIN-001.

### 5.3 Enquiry, quotation, contract and sales order

Enquiry and quotation facilitate commercial conversion but are not mandatory for the baseline direct-job route. Quotations should retain version, line details and approved rates; contracts capture agreed conditions, validity and rate references. FLOW-002 adds multi-service sales orders, confirmation/cancellation and job generation. Proposed states and transitions must be approved, and the backend validates them transactionally. Never create duplicate jobs from retries. Preserve linkages between quotation, contract, SO and job where applicable. Confirm whether direct Job, direct SO or both are permitted and whether partial job creation is supported.

### 5.4 Jobs and transport operations

A job is the work order: it is the operational unit for service execution, vendor assignment, planned and actual cost, completion evidence and status. Transport may contain modes and multiple service lines when FLOW-002 is approved. Capture assigned vendor, service, cost basis and required evidence; reject unauthorized or invalid transitions. Completion must not silently generate duplicate financial documents. Distinguish operational completion from invoice posting, payment settlement and cancellation. Track changes with actor, date, old/new state and reason.

### 5.5 Procurement and accounts payable

FLOW-002 proposes a PO issued when a vendor is assigned to a job, linked to service and agreed costs; vendor invoice is matched to PO and applicable GRN/POD/service completion evidence. PO issuance, acceptance, completion, cancellation and invoice posting require approved rules and unique linkage. Three-way matching must report mismatch quantity, value or missing evidence and route exceptions to an authorized reviewer. Never silently accept overbilling. Vendor payments allocate to posted obligations according to approved policy; partial settlement and PDC lifecycle must preserve traceability. Finance decides tolerance, tax, reversals and debit/credit notes.

### 5.6 Warehouse and inventory

Baseline warehouse stock must remain nonnegative. Proposed FLOW-002 warehouse job supports multiple inbound and outbound cycles. Inbound: product list (PL) received → vendor goods receipt note (GRN) → compare quantity and condition → authorized verification/variance handling → stock movement. Outbound: customer release/out-bond request → availability/reservation validation → vendor proof of delivery (POD) → reconcile → authorized stock posting. Use movement ledger rather than silently replacing quantities. Track item, customer, job, source document and applicable batch/expiry, UOM and condition. Running on-hand, reserved and available must be defined; concurrent releases cannot exceed available stock. Approval of FEFO, lot identity, damage treatment, variance claims and operator scope remains outstanding. Replayed document submission must not duplicate movement.

### 5.7 Document import and formats

Proposed Excel/CSV import covers PL, GRN, POD and release requests, with per-party saved column mappings. Preview rows, normalize fields, identify invalid types/quantities, preserve source identity and prevent duplicate import. No macro execution; enforce file limits, content validation and secure access. Owner samples include RHS vendor GRN (ASN/BOE/container/seal/BL, batch/expiry/CBM fields), AEN061 customer GRN and AEN078 tax invoice (company block, lines, UOM, VAT, bank settings, AEN numbering). Original documents must be inspected securely before production layouts; do not expose real bank or customer information in fixtures. Render server-side documents with authorized access and reproducible historical snapshots where appropriate.

### 5.8 Storage and service billing

Independent storage billing must prevent overlapping or duplicate billed periods. Proposed pricing bases are sq.ft per period, pallet-day, CBM-day and hourly handling. Determine source of measured quantity, effective rate, time period, start/end inclusion, rounding, minimum charge, tax and exceptions with commercial/finance owners. Generate traceable invoiceable charge lines; rerunning the same billing period should not duplicate obligations. Preserve audit and source movement/contract references.

### 5.9 Customer invoicing, receipts and balances

FLOW-002 proposes invoicing multiple SOs of the same customer, with line-level linkage and remaining invoiceable amounts. Prevent cross-customer mixing and excess/duplicate billing. Posted invoices must be corrected by approved credit/reversal mechanisms rather than silent edits. Receipts may allocate to invoices or remain as SO advances; accurate customer overall and per-SO balances require finance-approved treatment of unallocated receipts, partial payments, advances, VAT, cancellations and reversals. Do not assume prototype pro-rata receipt allocation is the final policy. Reconcile customer balances to the GL control account and individual allocations. Payment/receipt events must be idempotent and auditable.

### 5.10 Accounting, VAT and PDC

Build a balanced immutable journal and chart of accounts only against approved FIN-001 examples. Every posted transaction must have a traceable source, balanced debit/credit, currency and date policy, applicable tax calculation, and controlled reversal. Customer/vendor subledgers reconcile to their control accounts. VAT treatment, per-line versus per-document rounding, advances, revenue category split, PDC states, bank reconciliation and period closing require explicit finance rules. ISS-011 records the prototype chart conflict; prototype account numbers, tax rates and postings must not become live rules without approval. This handbook is not tax advice or a finance policy approval.

### 5.11 Portals, reports, integrations and notifications

Customer portal: only the authenticated party's permitted documents, jobs, stock, requests and balances. Vendor portal: only assigned jobs/POs and authorized upload/confirmation functions. Backend enforces scopes on all lists, IDs, exports and files. Reports use consistent operational and financial source-of-truth, date filters, pagination and party scope. Worker handles approved notifications via transactional outbox (SMTP, FCM and in-app), with retries, deduplication, failure handling and privacy. MCP host is separate, disabled by default, initially read-only and permission-checked; no uncontrolled database or financial mutation.

## 6. FLOW-002 decision queue and cross-repository handoff

The frontend handoff is `docs/handoff/FE-BE-HANDOFF-FLOW-002.md` (backend). It contains BR-01…27, data model proposals, states, calculations, document formats, proposed resources, permissions, audit and acceptance cases. Issue #8 tracks handoff. Docs-only PR #7 merged at 987b69d; this did not accept the proposed changes. The frontend commit is evidence of prototype implementation, not the final backend contract.

| Question | Decision required | Prototype assumption (not policy) |
|---|---|---|
| Q1 | SO/PO aggregates, multi-SO invoice and SO advances as formal CR | Implemented locally |
| Q2 | VAT rounding per line or invoice | Per line |
| Q3 | Receipt apportionment across combined invoice SOs | Pro rata by line amount |
| Q4 | Variance approver and claims/credit/debit notes | Flag and notification |
| Q5 | Batch/expiry/FEFO stock identity | Merged per SKU; first batch retained |
| Q6 | Revenue split by category | Entire invoice to one account |
| Q7 | Final chart of accounts | Proposed chart |
| Q8 | Direct SO authorized rates and markup | Warning and 20% suggestion |
| Q9 | Portal inbound and POD upload scope | Enabled locally |
| Q10 | Invoice and GRN address policy | Owner sample addresses |
| Q11 | Warehouse vendor vs own-team operation | Either |

FE-CON-001 reconciles API-DEP-01…30 with backend OpenAPI, identifying existing, missing, proposed and approved endpoints, request/response schemas, errors, authorization and test cases. Known requested groups: 16–19 job/service/SO and documents/reconciliation/purchase invoice behavior; 20–26 PO, invoice matching, multi-SO invoice, SO advances, balances and accounting/payments; 27–30 import, warehouse/document formats and related contracts. Exact definitions must be retrieved from the frontend API dependency register and handoff before implementation. Do not infer URLs or wire field names from these summaries.

## 7. Architecture and technology

| Layer | Target direction / status |
|---|---|
| Backend | ASP.NET Core modular monolith; .NET 10 preferred, actual compatibility to verify |
| Data access | Dapper + Microsoft.Data.SqlClient; parameterized queries; scoped repositories and unit of work |
| Database | SQL Server 2022 preferred direction; actual remote edition/version/licensing not yet evidenced |
| API | Versioned canonical OpenAPI, RFC 9457 Problem Details, correlation and explicit authorization |
| Frontend | React 19, TypeScript, Vite; separate repository; production build deny-by-default with no sample-data fallback |
| Hosting | Existing on-prem Windows Server 2025, IIS, .NET 10 Hosting Bundle owner-reported |
| Background | Separate Worker; transactional outbox; planned notification providers |
| Migration | Independently published Aenix.DatabaseMigrator; DbUp + SQL Server provider proposed; mandatory execution route |
| MCP | Separate disabled-by-default host; permission-checked read-only baseline |

### 7.1 Boundary and implementation principles

Keep domain rules and application workflows separate from infrastructure adapters. Use module-specific repositories and explicit transaction boundaries; no ad hoc cross-module coupling or unbounded SQL. Validate commands at service and DB constraint layers where applicable. API models are not database entities; wire contracts must preserve compatibility. Avoid external network calls within database transactions. Use explicit short transactions for document and movement changes; outbox event is stored atomically with the business operation. Worker side effects occur after commit. Use optimistic version checks and deterministic lock order where appropriate, but final isolation/locking details require target verification and affected specialist review. Never use client-side state as authoritative stock or financial balance.

### 7.2 ADR and decision disposition

| ID | Decision | Current status |
|---|---|---|
| DEC-001 / ADR-001 | Modular monolith | Owner direction approved |
| DEC-002 / ADR-002 | Dapper + typed SqlClient | Owner direction approved |
| DEC-003 / ADR-003 | .NET 10 + SQL Server 2022 | Preferred direction conditional on compatibility |
| DEC-004 / ADR-004 | Identity, permissions, MFA and audit | Principles conditional on SEC-001; session model undecided |
| DEC-005 / ADR-005 | Standalone migrator and transactional outbox | Principles conditional on technical review; mandatory migrator reinforced DEC-016 |
| DEC-006 / ADR-006 | Concurrency, transactions and idempotency | Principles conditional on DBA/finance/compatibility |
| DEC-007 | Phase 0 foundation authorization | Historical, completed acceptance DEC-015 |
| DEC-008 | Separate frontend repository | Recorded and implemented |
| DEC-009 | Accounting/VAT/PDC | Pending FIN-001 |
| DEC-010 | Executed CR originals | Owner-reported, not inspected |
| DEC-011 | Production DB / deployment | Separate release approval |
| DEC-012 | Continuity governance | GOV-001 merged PR #6 |
| DEC-013 | Backend direct-main Git workflow | Approved |
| DEC-014 | FLOW-002 prototype direction | Not signed backend scope change |
| DEC-015 | Phase 0 acceptance | Accepted 28 Nov 2026 |
| DEC-016 | Fast development, parity and mandatory migrations | Owner-approved 28 Nov 2026 |

## 8. Database migration engineering standard

All database structure and versioned data changes must be scripts in Git and executed through the standalone migrator. This includes tables, columns, constraints, indexes, stored procedures, functions, views, triggers, schema-level grants, reference seeds and versioned data transformations. Ordinary application business DML is not a migration. No manual SSMS schema changes, API/Worker auto-migration, ad hoc production procedure edits or edited already-executed migrations.

### 8.1 Proposed layout and command contract

```text
backend/tools/Aenix.DatabaseMigrator/
backend/tests/Aenix.DatabaseMigrationTests/
database/migrations/V000001__bootstrap_schema.sql
database/migrations/V000002__next_change.sql
database/programmable/{procedures,functions,views}/
database/reference-data/
database/verification/{integrity,smoke}/
database/manifests/checksums.json
deployment/database/{install,upgrade,rollback-recovery}-runbook.md
```

These are architectural paths and example filenames, not a claim that all are already present. Inspect actual repository layout before writing. Expected CLI surface from migration architecture: `status`, `validate`, `plan`, `install`, `upgrade`, `verify` with explicit environment and release identity. Command names are requirements until actual implementation is verified. No standard reset/drop/force/recreate command. Database creation only on an explicitly approved empty target; destructive dev reset requires separate authorization.

### 8.2 Implementation and execution controls

- Sequential immutable forward-only scripts; padded naming, no duplicate versions, dependency order and checksum validation. Fix an applied script with a new migration. Keep programmable source copies synchronized with actual deployable scripts if maintained.
- Journal executed script identity and checksum; record migration run, environment, DB fingerprint, release/commit, operator, UTC timestamps, duration, result and error category. DbUp's default journal alone is insufficient to detect historical checksum edits. Never manually adjust journal except controlled audited recovery.
- Exclusive migration lock prevents two migrators applying the same database simultaneously. Confirm transaction/journaling behavior for SQL Server; handle nontransactional/partial steps explicitly.
- Separate runtime and migration identities; runtime API/Worker never receive DDL privileges. Verify target identity and least privilege before execution. Mask all secrets and connection strings in logs.
- For data transformations, use bounded operations, expected before/after counts, constraints and compatibility checks. Use expand/backfill/contract when a live schema change may break old applications. Destructive or irreversible work requires reviewed recovery plan.
- Detect schema drift, unexpected checksums, changed historical versions and incompatible application/schema ranges. Stop the affected migration rather than silently repair unknown drift.
- Build manifest contains commit, release, script list/checksums, expected compatibility, verification and test evidence. Development and production use identical migration artifact, different target configuration.

### 8.3 Development acceptance suite

Fresh install on a confirmed isolated development DB; repeat install/upgrade applies zero already-applied scripts; incremental upgrade preserves fixture data, constraints and permissions; changed script hash, duplicate version, wrong target, missing permissions, concurrent execution and failing SQL are detected and fail safely; object dependencies compile; rollback/recovery behavior recorded accurately. Verify no migrations run from API/Worker startup. Record exact commands, actual output, pass/fail/skip and DB identity without secrets. If no safe test target is available, continue source-only work and report that SQL tests were not run rather than claiming a pass.

### 8.4 Production promotion and recovery

Approve release and migration manifest; verify target, compatible version and backup/restore evidence; rehearse on dev or isolated representative environment; apply pending scripts through the migrator with exclusive lock; run integrity checks; deploy exact tested compatible application artifacts with live appsettings; smoke test and monitor. A migration failure may require forward correction, compensation or restore; never assume a rollback automatically restores all DDL or data. Keep release record and operator evidence. No actual live publication is authorized by this handbook.

## 9. Infrastructure, security and operational evidence

INF-001 questionnaire is complete (20/20 owner responses), not independent technical certification. DEC-016 records owner permission for normal development hosting/SQL use and removes the earlier blanket development hold. Do not reopen all 20 questions. Resolve evidence gaps in parallel; target-specific safety checks are implementation tasks, not recurring generic approval requests.

| Topic | Owner-reported position / evidence gap |
|---|---|
| Environment | Development only; separate servers/databases also reported; reconcile inventory |
| Hosting | Existing on-prem Windows Server 2025, IIS and .NET 10 Hosting Bundle |
| SQL | Separate remote server; actual engine version, edition/licensing unknown |
| Localization | Arabic and English; collation/Unicode design to verify |
| Connectivity | Public network with restrictions; TLS unverified |
| Secrets | Stored in configuration files; protect and rotate, no values in Git |
| Backups / restore | No current backups reported; successful documented restore also reported; clarify source/date |
| DBA | Internal DBA assigned; review reportedly complete but record absent |
| Capacity / monitoring | Capacity information reportedly available; Windows Event Viewer/IIS logs |
| DR | Unverified |
| Publishing | Manual IIS deployment reported |
| Readiness policy | Reportedly approved, actual version/signoff absent |

### 9.1 Risk handling

INF-R01 backup/restore discrepancy (critical); INF-R02 public SQL/TLS (critical); INF-R03 configuration credentials (critical); INF-R04 environment inventory; INF-R05 engine/licensing and DBA evidence; INF-R06 TLS/DR; INF-R07 readiness policy; INF-R08 hosting bundle/capacity/monitoring; INF-R09 bilingual collation. These risks are owner-report-derived, not verified incidents. For a new or destructive target, recoverability and identity verification remain safety requirements. Do not claim risk is closed simply because development is authorized. ISS-011 chart conflict, ISS-012 sensitive invoice information and ISS-019 original document provenance remain tracked.

### 9.2 Security engineering

Default deny, least privilege, resource/action/party/state checks on every sensitive endpoint. Separate operational logs (performance/error/correlation), security events (authentication/authorization/security decisions) and business document/transaction audit (who changed what and why). Never expose sensitive input, auth headers, secret configuration, full SQL parameters or personal document content in logs or Problem Details. Use parameterized SQL, validation, bounded queries and safe file handling. Verify session and token security, MFA for privileged roles, CORS/CSRF as applicable, download authorization, dependency and secret scanning. Define retention and redaction through SEC-001. No real user credential values in this handbook.

## 10. API and frontend engineering

Backend owns `contracts/openapi/` and versioned error/event contracts. Frontend owns UX and integration, not creation of unapproved server APIs. Every contract change records endpoint purpose, method/path, fields/types, validation, status codes, error examples, authorization, data/party scope, pagination, compatibility, idempotency where applicable and acceptance tests. Review contract delta across repos before dependent UI integration. Keep mock data clearly isolated; production must never silently fall back to sample records. Use feature-level state and accessible interactions, keyboard-first data entry for commercial users, consistent design tokens, responsive layout, loading/empty/error states and validation feedback. Frontend must show server-calculated authoritative totals and stock instead of independently posting its own version.

### 10.1 Frontend delivery evidence

| Commit | Recorded delivery |
|---|---|
| 105b581 | FE-P0-001 + clickable workflow prototype moved to separate repo |
| 4440ba2 | Prototype CI build/download/Pages |
| 99b1a2e | FLOW-001 service types, sales orders, PL/GRN and request/POD |
| 2c89297 | FLOW-002 multi-service, procurement, invoicing, receipts, payments, party ledgers, warehouse and imports |

Claude reported lint, formatting and scoped type checks. Prototype tests cover certain local calculations and screen crawling; independent frontend QA and live backend integration were not established in the reviewed evidence. Do not claim all frontend functions are complete or operational.

## 11. Backend technical milestones and QA evidence

| Task | Deliverable | Commit | Historical passing tests |
|---|---|---|---|
| P0-001 | Bootstrap, scaffold, build standards | 06c149d | 30/30 |
| P0-002A | Correlation ID middleware | e7268d1 | 50/50 |
| P0-002A-R1 | Correlation header consistency correction | bdd284e | 54/54 |
| P0-002B-01 | Structured request logging | 83dfac0 | 68/68 |
| P0-002B-01-R1 | Logging privacy and exception accuracy | 960b1fd | 71/71 |
| P0-002B-02 | RFC 9457 and OpenAPI | 18ddbe3 | 85/85 |
| P0-002C-01 | Health/readiness profiles | c921bf0 | 94/94 |
| P0-003A | Foundation technical review | 519dac8 (recorded review) | 94/94 local review reported |
| P0-003B | Acceptance package | f5bbdd2 (recorded package) | DEC-015 accepted |

Historical reported build: zero warnings, 94 tests passing, zero failed/skipped in local review. Backend CI evidence not available in reviewed records. No tests were rerun for this handbook. Operational readiness remains distinct from ApiOnly: Operational must not report ready without verified required dependencies; ApiOnly 200 is not proof of database readiness and must not mislead live routing.

### 11.1 Quality strategy and definition of done

Every package has measurable acceptance cases: happy paths, validation, authorization and wrong-party negative cases, state transitions, duplicate/replay, concurrency, transaction rollback, audit, API compatibility, migration install/upgrade where applicable, regression and performance. Test pure domain logic separately from infrastructure and end-to-end paths. Use isolated fixtures without real PII. CI-001 should establish pinned SDK, Release build, unit/security/contract tests, dependency scan and redacted evidence without deployment permissions. Proposed capacity targets (25 concurrent users, 100k jobs/invoices, 500k movements) are workload inputs, not measured SLAs. PERF-001 must approve workload and thresholds before claiming performance acceptance.

A task is done when authorized scope is implemented, code and migration/contract changes reviewed, relevant tests recorded, defects classified, affected documents updated, exact Git commit verified and next task stated. Code complete, accepted and released are different states. A failed or skipped test is disclosed; never fabricate a success or make a global hold when independent work can continue.

## 12. Master delivery roadmap and parallel workstreams

The identifiers below are the existing PLAN-002 roadmap identifiers. The sequence is dependency-driven, not a new project discovery. DEC-016 supersedes blanket INF-001 development holds; the original roadmap's older pending/blocked table entries remain historical. The following consolidated status is a management interpretation of the latest decision, not a replacement for formal acceptance of individual future packages. No dates, cost or completion percentages are invented.

| Order | Work package | Deliverable and exit criterion | Current disposition / dependency |
|---|---|---|---|
| 00 | PLAN-002 | Roadmap, evidence and document audit | Prepared |
| 01 | P0-003A | Foundation review and tests | Recorded complete |
| 02 | P0-003B | Formal foundation acceptance | Accepted DEC-015 |
| 03 | GOV-002 | Six architecture decisions | Owner direction captured; affected specialist review parallel |
| 04 | INF-001 | Host/SQL/network/backup evidence | Owner development permission recorded; evidence parallel |
| 05 | SEC-001 | Session/MFA/role/party matrix | Pending; blocks dependent identity rules only |
| 06 | CON-001 | Inspect executed CRs, determine CR-003 | Pending original evidence |
| 07 | FLOW-002-CR | Approve or revise REQ-019–028 | Pending domain scope |
| 08 | FLOW-002-DEC | Resolve Q1–11 | Pending affected workflows |
| 09 | FIN-001 | Signed accounting/VAT/advance/PDC examples | Pending posting rules |
| 10 | FE-CON-001 | API dependency/OpenAPI gap reconciliation | Can prepare in parallel |
| 11 | CI-001 | Non-deploying repeatable build/test/scans | Parallel scoped work |
| 12 | READINESS-OPS-001 | Explicit ApiOnly vs Operational usage | Evidence pending; release dependency |
| 13 | DB-DESIGN-001 | Data invariants, migration, journal, lock, manifest design | Immediate next workstream |
| 14 | P1-001 | Isolated migration/identity baseline | Prepare bounded migrator-first scope under DEC-016; identity rules separately |
| 15 | P1-002 | Identity/session/MFA and action/resource/party authorization | SEC-001 + foundation |
| 16 | P1-003 | Portal binding and wrong-party tests | P1-002 + scope |
| 17 | P2-001 | Customer/vendor/service masters | Foundation; finance for subledger |
| 18 | P2-002 | Categories, rate cards, overrides | RATE-001 |
| 19 | P3-001 | Optional enquiry, quotation, contract | Masters and scope |
| 20 | P3-002 | Multi-service sales order | FLOW-002-CR and Q1/Q8 |
| 21 | P4-001 | Job lifecycle and approved source path | Work Order = Job; source decision |
| 22 | P4-002 | Vendor assignment to PO | Procurement CR and transaction rules |
| 23 | P5-001 | Repeat inbound and variance audit | Warehouse rules |
| 24 | P5-002 | Repeat outbound, available stock, concurrency | P5-001 and lock strategy |
| 25 | P5-003 | Secure spreadsheet import | Import and access rules |
| 26 | P6-001 | Storage/hourly billing, unique periods | Rate and tax rules |
| 27 | P7-001 | Vendor invoice and three-way match | PO, evidence, FIN-001 |
| 28 | P7-002 | Multi-SO invoices and credit notes | CR and FIN-001 |
| 29 | P7-003 | Receipts, SO advances, PDC and balances | Approved allocations/GL |
| 30 | P7-004 | Vendor payment vouchers and allocations | Payables and FIN-001 |
| 31 | P8-001 | CoA, party control ledgers and journal/reversals | FIN-001 |
| 32 | P8-002 | VAT, PDC, banking, aging and control reports | Approved accounting |
| 33 | P9-001 | Customer/vendor portals | Scope and security |
| 34 | P10-001 | Invoice and customer GRN output | Original samples, numbering, finance |
| 35 | P10-002 | Scoped dashboards, reports and audit | Accepted source data |
| 36 | P10-003 | Worker/outbox notifications, retries/dead-letter | Channel and transaction design |
| 37 | P11-001 | Integration, UAT, performance/security and restore rehearsal | Accepted packages and safe test target |
| 38 | P12-001 | Release verification, monitoring and recovery | Release prerequisites |
| 39 | P12-002 | Live cutover and handover | Explicit production release authorization |

### 12.1 Immediate package preparation: migrator-first

Objective: establish a production-capable standalone migrator that can safely install and incrementally upgrade a positively identified development DB with the same scripts and executable that will eventually be promoted to live. First inspect existing solution/project files, package versions, placeholder migrator, database directories and current test setup. Confirm compatible SQL provider and target before actual database tests. Define script discovery and version conventions, immutable manifest and checksum handling, execution journal, lock, configuration validation, status/plan/install/upgrade/verify, masked structured logs, failure behavior and test fixtures. Limit first increment to the foundational schema and migration infrastructure, avoiding unapproved identity or financial object design. Split implementation into bounded units if necessary, without inventing new roadmap IDs or changing existing task IDs without recording them.

Acceptance: reproducible Release build, actual relevant tests, safe target rejection, fresh and incremental install when a confirmed dev DB is available, repeated run no-op, checksum and duplicate protection, failure reporting, no API-start migration, source control and continuity updates. If actual dev DB details are missing, implement and test independent local logic first; report skipped integration checks accurately. No production execution or destructive reset is part of this package.

### 12.2 Parallel decision lanes

Infrastructure lane: clarify backup/restore evidence and actual target, secure connectivity/TLS/secrets, database compatibility and deployment readiness. Security lane: session and MFA, role/action/resource/party matrix and security testing. Domain lane: contract source reconciliation, FLOW-002 Q1–11, RATE-001, STOCK-001. Finance lane: approved posting examples and control account reconciliation. Engineering lane: FE-CON-001 contract gap matrix, CI-001, test fixtures, documentation and performance plans. These lanes should deliver actionable decisions when needed rather than queueing all implementation behind unrelated approvals.

## 13. Git operations and permanent continuity

DEC-013 is the backend policy: Antigravity works directly on main from P0-002 onward; no routine feature branch or PR. Historical PRs remain valid, including GOV-001 #6 and FLOW-002 docs-only #7. Frontend uses its own repository workflow; do not impose direct-main on Claude without explicit instruction. Before every task: fetch origin, inspect status and current main, recent changes and open issues/PRs, compare local and remote, check approved scope, stop on conflicting/diverged work rather than overwrite or force push. Use small logical commits with task IDs; recheck remote before pushing and verify remote commit after. Do not circumvent branch protection. A Git commit is not release authorization.

Each authorized task must update the applicable records in the same logical change set, not merely provide a conversational summary. Keep continuity and corrections append-only; do not delete historical approvals or rewrite prior test evidence. Record reason, requirements and decision IDs, affected files, implementation notes, contract delta, migration IDs/checksums, exact commands and pass/fail/skip, before/after Git SHAs, reviewer, unresolved defects, deployment status, recovery approach and exact next work package. A commit cannot contain its own resulting SHA literally without a circular dependency; record starting SHA and traceable commit reference, verify the resulting SHA in the handover or subsequent record.

### 13.1 Required repository source index

All paths below refer to backend repository unless otherwise specified. Use fresh main or a pinned reviewed SHA. The current decision addendum takes precedence over superseded historical blanket holds.

| Source | Purpose |
|---|---|
| AGENTS.md | Agent rules and direct-main policy |
| README.md | Business/system overview |
| docs/governance/README.md | Authoritative mandatory reading order |
| docs/governance/AGENT-OPERATING-PROTOCOL.md | Prompt, implementation, handover gates |
| docs/project/NEW-CHAT-SESSION-STARTUP.md | Permanent resumption protocol |
| docs/project/MASTER-DELIVERY-ROADMAP-v2.md | Work sequence and dependency acceptance |
| docs/project/PLANNING-DECISION-QUEUE.md | Pending decisions and dated supersession |
| docs/project/PLAN-002-DOCUMENTATION-AUDIT.md | Planning audit and provenance |
| docs/project/PROJECT-CONTINUITY.md | Append-only handover history |
| docs/project/DEVELOPMENT-STAGES.md | Stage status and acceptance |
| docs/project/PROJECT-MOVEMENT-TRACKER.md | Tasks, owners, status, blockers, next action |
| docs/requirements/REQUIREMENTS-REGISTER.md | REQ-001…028 traceability |
| docs/project/DECISION-AND-APPROVAL-REGISTER.md | DEC-001…016 and authority |
| docs/project/ISSUE-RISK-REGISTER.md | Issues, risk and mitigation evidence |
| docs/project/CHANGE-LOG.md | Change history |
| docs/project/WORK-PACKAGE-AND-HANDOVER-TEMPLATE.md | Task authorization and closeout |
| docs/ai/PROMPT-REGISTER.md | Prompt history and revisions |
| docs/ai/PROMPT-GENERATION-GUIDELINES.md | A–P and SOP controls |
| docs/architecture/PROJECT-STRUCTURE.md | Module boundaries and solution structure |
| docs/architecture/DATABASE-MIGRATIONS.md | Migrator and scripts policy |
| docs/standards/SECURITY-AND-AUDIT.md | Authorization and audit requirements |
| docs/standards/ENGINEERING-STANDARDS.md | Reliability, performance, outbox, MCP |
| docs/adr/ | ADR-001…006 and latest addenda |
| contracts/openapi/ | Canonical API schemas |
| docs/handoff/FE-BE-HANDOFF-FLOW-002.md | Frontend → backend workflow handoff |
| docs/project/P0-003A-FOUNDATION-REVIEW.md | Phase 0 review evidence |
| docs/project/P0-003B-PHASE0-ACCEPTANCE.md | DEC-015 acceptance package |
| docs/project/GOV-002-FINAL-DECISION-SUMMARY.md | Consolidated architecture decisions |
| docs/project/INF-001-INFRASTRUCTURE-DISCOVERY-AND-APPROVAL.md | 20 questionnaire answers and INF-R01–09 |
| AENIX_FRONTEND: AGENTS.md, CLAUDE.md, relevant docs, API dependencies, source and tests | Frontend workflow, integration status and QA |

## 14. AI development prompt standard

Before issuing a development prompt, read current governance and the source material relevant to the package, verify both Git heads and determine exact authorization. DEC-016 is standing permission for normal development infrastructure use, not a permission to invent business logic. Do not ask repeatedly for the same approval; request only missing decisions material to the affected task. The external DOBIS SOP 20-field checklist was not fully inspected for this handbook; the following operational 20-field mapping is a recommended completeness checklist, not a verbatim reproduction. Verify exact external wording if supplied.

### 14.1 Twenty-field work package checklist (operational mapping)

1. Project ID and package ID; 2. Prompt ID/revision and responsible agent; 3. Objective/business outcome; 4. Latest Git baseline and source documents; 5. Authorization/REQ/DEC/ISS/CR references; 6. Approved functional rules/invariants; 7. Scope/modules/files; 8. Explicit exclusions; 9. Architecture and boundaries; 10. API/event contracts and frontend handoff; 11. Data model and migration plan; 12. Authentication and authorization; 13. Security/privacy and secrets; 14. Audit/logging/observability; 15. Performance/concurrency; 16. Reliability/transactions/idempotency; 17. Test plan and measurable acceptance; 18. Git/review/rollback/release boundaries; 19. Required documentation and evidence; 20. Stop conditions and exact next task.

### 14.2 Required A–P structure (repository standard)

| Section | Required content |
|---|---|
| A | Identity: project, phase, package, revision and agent |
| B | Inputs: exact Git SHA, documents, requirements and contracts |
| C | Confirmed functional rules and business invariants |
| D | Exact module/file scope and explicit out-of-scope |
| E | Architecture and layer boundaries |
| F | Authentication/authorization, data scope and negative tests |
| G | Logging, correlation and document/security audit |
| H | Performance, bounded queries, concurrency and measured workload |
| I | Reliability, outbox, retry, idempotency and error handling |
| J | Security, secrets, validation, PII, uploads, session/MFA and scans |
| K | DB: standalone migrator, scripts, checksum, lock, target, backup/restore and verification |
| L | OpenAPI/events, compatibility and cross-repo review |
| M | Measurable acceptance and tests |
| N | Git workflow, commit/review/build/test gates; DEC-013 backend |
| O | Mandatory documentation and register updates |
| P | Stop conditions, evidence and next exact gate; no implicit deployment |

The prompt should be copy-ready for the named agent and bounded to the authorized package. For non-applicable sections explicitly state N/A with reason. Register the prompt with revision, source SHA, approval reference, implementation outcome and evidence. Do not issue generic instructions such as “build entire ERP” or let the agent auto-advance to the next phase. Frontend prompts must preserve existing accepted UI and behavior unless the work package changes it; backend prompts must not invent UI. Both agents report actual changes rather than promised work.

## 15. Release and handover checklist

Release preparation is not production execution permission. For each release record exact backend/frontend SHAs and artifact hashes, migration versions/manifest, tested environment and target configuration identity (no secrets), actual tests, contract compatibility, unresolved defects and business acceptance, rollback/restore plan, approved release window and accountable operator. Verify backups and recoverability for live changes. Promote the exact tested release rather than recompiling or changing business logic for production. Execute migrations through the standalone migrator before or during application promotion according to compatible rollout order; never blindly assume DB-first is safe for breaking changes. Verify schema, application health, login and key permitted workflows; confirm no mock or dev bypass. Record live artifact version, DB journal version, post-release smoke checks and monitoring. Stop or recover if an affected release safety check fails. Keep the last known good release record.

## 16. Future ChatGPT Project session startup instruction

Copy this section into a new chat when resuming AENIX. This handbook can remain attached as a project source, but it is a dated snapshot, not a replacement for live repository inspection.

> Act as DOBIS Senior PM, TPM, Enterprise Solution Architect, QA Reviewer and AI Development Prompt Engineering Lead for DOBIS-PRJ-001 AENIX ERP. Continue the existing project; do not restart discovery. Read this master handbook and verify current main commits, recent changes, open PRs/issues and actual source/test evidence in https://github.com/tsforcetech/AENIX and https://github.com/tsforcetech/AENIX_FRONTEND. Read AGENTS.md, governance index, latest dated continuity, roadmap, stages, decisions, tracker, requirements, issue register, prompt register, architecture/security/ADRs/contracts and applicable FLOW-002 handoff. Resolve stale historical pending statuses using current approved dated decisions. DEC-013: Antigravity backend direct main, Claude separate frontend. DEC-015: Phase 0 accepted. DEC-016: fast scoped development on approved dev infrastructure; same production-grade codebase and migration artifact for dev/live, only deployment configuration differs; mandatory standalone migrator for every database change; no repeated generic infrastructure approval or unrelated blocking. Preserve Work Order = Job, nonnegative stock, approved business invariants and targeted security/finance/scope decisions. No implicit live deployment or destructive operations. Report verified current Git heads, last accepted/implemented tasks, actual vs reported test evidence, open affected dependencies, next exact roadmap package and authorization. If asked for a development prompt, apply the 20-field SOP and A–P structure, verify current authorization and include same-change continuity, tests and stop conditions. Do not begin implementation unless asked or already explicitly authorized for the exact task. If source access is incomplete, state precisely what is missing and continue only safe independent work.

### 16.1 New-session output format

1. Project ID, snapshot UTC date, verified repository SHA and links.
2. Last completed implementation and acceptance; distinguish committed, tested, reviewed and released.
3. Current work package, affected files and dependencies.
4. Decision/approval state, specific blockers only, and parallel work that can proceed.
5. Next exact task, acceptance criteria, responsible agent and permission boundary.
6. If owner provides a decision: record it in applicable GitHub documents, verify commit, preserve historical records and state the next action.

## 17. Source provenance, limitations and revision policy

Primary current references: [DEC-016 commit](https://github.com/tsforcetech/AENIX/commit/cd9168e79c70491ea333e202c37cae11727ee0f5), [backend snapshot](https://github.com/tsforcetech/AENIX/tree/cd9168e79c70491ea333e202c37cae11727ee0f5), [frontend snapshot](https://github.com/tsforcetech/AENIX_FRONTEND/tree/2c892976d591e0e208753573b7243a035a95fdaa), [FLOW-002 issue](https://github.com/tsforcetech/AENIX/issues/8). Section 13 contains the permanent repository source index. This document was consolidated from retrieved GitHub records and current owner instruction; it does not reproduce all repository files verbatim. Some longer governance records were reviewed in excerpts, and not every ADR, actual source file, test log or canonical contract was inspected. Original external SOP, executed contracts, sample PDFs, server/SQL evidence and independent CI/QA evidence remain unverified. The module acceptance examples and parallel roadmap interpretation are recommendations derived from existing scope, not new approvals. No database, infrastructure, coding or deployment work was performed in preparing this handbook; frontend repository was not changed by DEC-016. The exact current work package and release state must be revalidated in each new session.

Update this handbook when a major decision, accepted phase, repository split, release baseline, contract or operational policy changes. Do not use it to override a newer repository decision or owner authorization. Keep a version/date, changelog and source SHAs; archive prior versions rather than treating old snapshots as current truth.

**End of master continuity handbook.**



---

# Part C — Master data and configuration FSD

**Original source:** `AENIX_Masters_FSD_v2.2(1).md`. The following original text is preserved in full; interpret historical status through Part A and current Git records.

# AENIX ERP – Master Data & Configuration Functional Specification

AENIX ERP

Master data & configuration
Functional specification

AENIX-MASTERS-FSD-001  |  Version 2.2  |  28 November 2026

Expanded contract, project, own-fleet, own-warehouse and billing edition. Business and engineering reference for Antigravity, Claude, product, finance and QA teams.

| Document control | Details |
| --- | --- |
| Project | DOBIS-PRJ-001 \| AENIX ERP |
| Scope | Masters only; operations, accounts and reports are downstream consumers. |
| Status | Specification prepared for owner reconfirmation; not an implementation or release certificate. |
| Precedence | Current explicit owner instructions; approved project decisions; continuity handbook; this proposed elaboration. |
| Source baseline | Master Project Continuity Handbook v1.0 (28 Nov 2026), Master FSD v2.1 and owner discussions on Customer Journey v1.0/v1.1 (150 identified scenarios). |
| Revision | v2.2 retains M001–M085, promotes M045/M046 to core, revises 25 existing register entries and adds M086–M095. Supersedes v2.1 for master design; preserves historical decisions. |

### Document map

1. Scope, decisions and audit corrections
2. Master register and individual specifications (A–K)
3. Detailed functional rules and examples
4. Common security, audit, data and engineering standards
5. Acceptance criteria, decision register and references

95 logical configurations: 88 core candidates, 5 conditional, 2 embedded. The 19 navigation groups are not 95 independent sidebar entries. Core denotes proposed delivery baseline, not contractual approval of every item.

## 1. Scope and audit corrections

AENIX is a single UAE legal entity ERP for freight, transport, 3PL, warehousing and accounting. Work Order = Job. Enquiry, quotation and contract are optional in the existing baseline; the mandatory SO source path is not yet decided. FLOW-002 multi-service SO/PO, consolidated billing and SO advances remain proposals until their scope decisions are recorded. This master document does not silently approve those workflows. Owner direction now also requires own and outsourced fleet/warehouse operations, customer contracts and projects, recurring and service-wise invoices, and effective-dated price amendments. Contract, project, amendment, trip and invoice records are transactions, not master records. The owner authorized the master specification update; detailed contract, billing and accounting policies are still to be confirmed.

| Correction / decision | Consolidated specification |
| --- | --- |
| Owner-confirmed additions | Enquiry Pipeline, Currency, Quotation Terms, packages, customer price lists, standard service cost and sale price, mandatory VAT type (cost/profit/total), detailed customer/vendor contact/address/bank records and service-wise Document Master mapping. |
| Duplicate price masters | Remove separate standard cost/sale lists; M029 owns defaults; M031/M032 own negotiated selling/cost rates. |
| Commercial terms | M024 provides filtered views for quotation, SO, PO, contract and invoice. M025 is a reusable quotation template. |
| Party data | One party identity per role/profile as appropriate; contact, address, bank and document children, not duplicate master screens. Salesperson is employee/role assignment. |
| Reasons and statuses | M023 is a filtered view of M079; only enquiry pipeline stages are user configurable. Job, stock and posting transitions are controlled by workflow. |
| VAT | Mandatory profile distinguishes legal treatment, rate and calculation basis; cost/profit formulas do not establish legal eligibility. |
| Warehouse | Customer-owned SKU, UOM conversion and tracking flags. Actual lots, expiry, stock, serials and movements are transactions. |
| Security and finance | Separate permissions, audit, verification and posting profiles; only sensitive changes need review. No general infrastructure approval hold. |
| Conditional scope | M002, M047–M048, M050–M051 depend on branch, zone, customs and detailed WMS needs. Own-fleet vehicles and drivers are core candidates; basic warehouse operation is core. |

### Classification and field convention

C = core candidate; X = conditional; E = embedded child/configuration. Every coded master inherits common fields and controls in section 4. Fields listed in the register are functional specifications, not SQL/API names. Code, name, status and required foreign keys are mandatory where applicable; other field-level requirements are conditional on their use and the detailed rules below.

## 2A. Organization & administration

10 logical masters/configurations. C = core candidate; X = conditional; E = embedded. All are subject to common validation and audit requirements.

| ID / master / class | Fields & configuration | Validation & usage |
| --- | --- | --- |
| M001  ·  C / Company Profile | Legal/display name, logo, registration/TRN, licence and expiry, registered address, phone/email, base currency, default bank/print references. | Single UAE legal entity; company identity and base currency protected after posting; use M066 for accounts. / Used by: All documents, reporting |
| M002  ·  X / Branch Master | Branch code/name, company, address, contact, manager, operating status. | Unique code within entity; not a separate legal entity; optional branch scope. / Used by: Documents, access, numbering |
| M003  ·  C / Department Master | Code/name, division, parent department, manager. | No circular hierarchy; valid manager; deactivate rather than remove linked records. / Used by: Employees, permissions |
| M004  ·  C / Employee Master | Employee code/name, designation, department, division, work phone/email, manager, employment status. Operational role/qualification references for driver, warehouse operator, fleet supervisor and project manager. | Unique employee code; no duplicate user identity; no payroll scope implied. Resource assignment does not grant permissions; driver details link M046 rather than duplicate employee identity. / Used by: Assignment, sales, audit |
| M005  ·  C / Designation Master | Code/name, description. | Unique code; designation does not grant access. / Used by: Staff and contacts |
| M006  ·  C / Business Division Master | Code/name, description, optional default cost centre. | Freight, transport, warehouse and logistics examples; no automatic GL posting from name. / Used by: Services, reporting |
| M007  ·  C / Financial Year Master | Year code, start/end dates, status, base entity. | Nonoverlapping years; no deletion after postings; periods maintained in M070. / Used by: Accounts, numbering |
| M008  ·  C / Country Master | ISO alpha-2 code, name, calling code, default currency. | Unique valid ISO code; source/version for reference imports. / Used by: Addresses, geography |
| M009  ·  C / State / Emirate Master | Country, subdivision code, name. | Unique within country; UAE emirates initial examples. / Used by: Addresses, tax geography |
| M010  ·  C / City Master | Country, state if applicable, code/name, alternate name. | Validate hierarchy; city name alone not a global key. / Used by: Addresses, routes |

## 2B. Customer & vendor

8 logical masters/configurations. C = core candidate; X = conditional; E = embedded. All are subject to common validation and audit requirements.

| ID / master / class | Fields & configuration | Validation & usage |
| --- | --- | --- |
| M011  ·  C / Customer Master | Code, legal/display name, category, company type, industry, registration/TRN, licence, contact channels; child contacts, addresses, banks, documents; commercial, ledger, portal settings. Default M089 billing profile, customer contract/project reference preferences, invoice grouping and billing contact. | Unique code; duplicate identity warning; scoped defaults, verified bank changes, historical snapshots; no unrestricted cross-party access. Contracts/projects are linked operational records; defaults do not override an accepted contract or source transaction. / Used by: CRM, SO, job, stock, invoice, receipt |
| M012  ·  C / Customer Category Master | Code/name, default price list, payment terms, posting profile, document policy references. | Defaults overridable by permission; no implicit retroactive changes. / Used by: Customer, pricing |
| M013  ·  C / Vendor Master | Code, legal/display name, category, registration/TRN, licence, contact channels, services/routes, child contacts, addresses, bank accounts, compliance docs, terms, ledger, portal settings. Fleet/equipment and warehouse capabilities, supported execution modes, vendor facilities and capacity references. | Unique code; bank verification before use; approved service/cost applicability; preserve history. Link resources instead of duplicating vehicles or warehouses; vendor scope and operational ownership enforced. / Used by: Assignment, PO, purchase, payment |
| M014  ·  C / Vendor Category Master | Code/name, service classification, default terms, posting and document profiles. | Carrier, transporter, customs agent, supplier, warehouse operator; party roles not duplicate records. / Used by: Vendor onboarding, procurement |
| M015  ·  C / Company Type Master | Code/name, jurisdiction, description. | Legal forms vary by jurisdiction; configurable list, not validation of legal registration. / Used by: Customer, vendor |
| M016  ·  C / Address Type Master | Code/name, permitted party types, purpose flags. | Registered, billing, shipping, pickup, delivery, warehouse; defaults per purpose. / Used by: Party addresses, transactions |
| M017  ·  C / Industry Master | Code/name, parent industry, description. | Unique code; acyclic parent; no compulsory external taxonomy unless agreed. / Used by: CRM segmentation |
| M018  ·  E / Contact Person Management | Party, contact name, designation, responsibility, department, phone/mobile, WhatsApp, email, primary flag. | Child records; primary per purpose; portal user is a separate identity; contact data scoped to party. / Used by: Customer/vendor profiles |

## 2C. CRM & commercial

9 logical masters/configurations. C = core candidate; X = conditional; E = embedded. All are subject to common validation and audit requirements.

| ID / master / class | Fields & configuration | Validation & usage |
| --- | --- | --- |
| M019  ·  C / Enquiry Pipeline Master | Pipeline code/name, division, stage code/name/order, colour, probability, open/won/lost type, follow-up rule, required fields. | Unique stage codes, probability 0–100; terminal states distinct; archive stages used in history. / Used by: Enquiry board, CRM reports |
| M020  ·  C / Enquiry Source Master | Code/name, channel, optional campaign/source reference. | Unique code; retain historical source. / Used by: Enquiry attribution |
| M021  ·  C / Enquiry Type Master | Code/name, division, default pipeline, description. | Active pipeline and division; type does not force job workflow. / Used by: Enquiries |
| M022  ·  C / Activity Type Master | Code/name, default duration, reminder settings, outcome requirement. | Positive duration; reminder policy must not duplicate M084. / Used by: Follow-up, activity history |
| M023  ·  C / Lost Enquiry Reason Master | Code/name, description, optional remarks requirement. | Filtered view of reason taxonomy M079; distinct stable codes, no duplicate storage. / Used by: Lost enquiry closure |
| M024  ·  C / Commercial Terms Master | Code/title, document type, party/service category scope, language, formatted text, version, validity, default. Renewal, termination, notice, price revision, billing cycle and amendment terms. | Versioned terms; one applicable default per scope; snapshot selected text; sanitize content. Signed contract terms are snapshotted and versioned; amendments do not alter issued documents. / Used by: Quotation, SO, PO, contract, invoice |
| M025  ·  C / Quotation Template Master | Code/name, division, service/package rows, default quantities, validity days, terms, print format. | Templates provide defaults not confirmed prices; use current rate resolution before saving. / Used by: Quotation |
| M026  ·  C / Payment Terms Master | Code/name, due-date basis, credit days, advance %, instalment offsets and percentages. | Percentages total 100 when instalments used; define due-date rules; no negative offsets unless approved. / Used by: Customer/vendor, invoices |
| M027  ·  C / Incoterms Master | Rule code, edition, description, permitted mode, active flag. | Named place/port captured on transaction; validate mode; licensed authoritative text not copied. / Used by: International quotation, job |

## 2D. Service & pricing

9 logical masters/configurations. C = core candidate; X = conditional; E = embedded. All are subject to common validation and audit requirements.

| ID / master / class | Fields & configuration | Validation & usage |
| --- | --- | --- |
| M028  ·  C / Service Category Master | Code/name, parent category, division, default posting profile. | No circular hierarchy; service category is not an automatic tax ruling. / Used by: Service, profitability |
| M029  ·  C / Service Master | Code/name, category, division, description, UOM, charge type, currency, standard cost and sale, mandatory VAT type/rate, inclusive/exclusive, documents, eligible vendors, posting profile. Allowed/default M090 execution method, M089 billing profile, internal cost estimation and cost allocation profile references. | Calculate profit from net amounts; cost/sale nonnegative; VAT profile mandatory; validate tax eligibility before posting; snapshot rates and document requirements. Execution and billing can vary by contract/service line; internal execution does not require a vendor PO. / Used by: All service transactions |
| M030  ·  C / Service Package Master | Code/name, category, version, currency, validity, service lines, default quantities/UOM, required/optional flags, pricing mode and fixed price if used. Service-line execution method and billing profile defaults; contract package version reference. | At least one service; no recursive packages; individual lines preserved; fixed-price allocation rule must be approved. Mixed execution and billing retained per underlying service; no double billing of package and component amounts. / Used by: Quotation, SO, direct job |
| M031  ·  C / Customer Price List | Code/name, customer/category/shared assignment, currency, validity, version, service/package, UOM, rates, quantity bands, route/mode/equipment conditions. Effective-dated rate versions, contract-specific applicability references and revision reason. | Deterministic rule selection; no ambiguous overlaps; explicit zero vs absent rate; authorized overrides audited. Contract amendments remain authoritative; never overwrite agreed historic rates; split usage at effective boundaries where applicable. / Used by: Selling price resolution |
| M032  ·  C / Vendor Price List | Code/name, vendor, currency, validity, version, service/UOM, cost, quantity bands, geographic/equipment conditions, surcharges. Effective-dated cost versions, fuel surcharge basis, vendor agreement reference and revision reason. | Vendor scope mandatory; reject ambiguous rate matches; snapshot quote/PO rate. New rates cannot silently change issued PO amounts; authorized amendment required. / Used by: Vendor assignment, PO |
| M033  ·  C / Storage Rate Master | Code/name, customer/warehouse scope, basis (sq.ft, pallet-day, CBM-day), UOM, currency, rate, free days, minimum, period, validity. Contract/service-line scope, reserved space versus actual occupancy, fixed monthly/usage basis, M089 billing profile. | Define measurement source and interval; no overlapping billing of same eligible stock/period. Split billable periods at effective rate changes and occupancy changes; preserve independent customer/vendor charge cycles. / Used by: Storage billing |
| M034  ·  C / Handling Rate Master | Code/name, customer/vendor/warehouse scope, handling service, unit/hour basis, rate, currency, min charge, validity. Internal handling cost estimate, outsourced vendor rate, activity and resource usage basis. | Separate inbound/outbound/other handling; quantity or time evidence; prevent duplicate charging. Distinguish cost allocation from external charge; retain time/quantity source and version. / Used by: Handling billing, vendor cost |
| M035  ·  C / Charge Type Master | Code/name, method (fixed, unit, weight, volume, distance, duration, %), required input and base. Per trip, vehicle, fixed recurring, usage and milestone charge methods. | Whitelisted formula types only; percentage base explicit; no arbitrary executable formula. Price calculation method is separate from frequency, grouping and billing trigger. / Used by: Service, pricing engine |
| M036  ·  C / Billing Frequency Master | Code/name, frequency, interval, calendar anchor, period rule. Daily, weekly, monthly, quarterly, annual and custom cycles; time zone and cutoff reference. | Positive interval; actual billing period is transactional; calendar policy approved. M089 owns grouping and trigger; prevent overlapping eligible recurring periods. / Used by: Storage and recurring service billing |

## 2E. Freight & transportation

12 logical masters/configurations. C = core candidate; X = conditional; E = embedded. All are subject to common validation and audit requirements.

| ID / master / class | Fields & configuration | Validation & usage |
| --- | --- | --- |
| M037  ·  C / Transport Mode Master | Code/name, description; road, sea, air, rail, multimodal. | Stable mode codes; validate mode-specific fields. / Used by: Service, route, shipment |
| M038  ·  C / Shipment Type Master | Code/name, import/export/domestic/transit/cross-trade indicator. | Do not infer tax treatment solely from shipment type. / Used by: Quotation, job |
| M039  ·  C / Shipment Load Type Master | Code/name, allowed modes, load class (FCL/LCL/FTL/LTL/bulk). | Mode compatibility; capacity actuals transactional. / Used by: Shipment details |
| M040  ·  C / Transport Location / Port Master | Code/name, country/state/city, location type, UN/LOCODE if available, optional coordinates and aliases. | Unique authoritative code when supplied; distinguish port/airport/terminal; local codes permitted. / Used by: Routes, shipments |
| M041  ·  C / Route Master | Code/name, origin/destination, mode, waypoints, estimated distance/time. Standard toll estimate, route distance unit and duration unit. | Valid endpoints and positive estimates; actual journey is transactional. Estimated toll is not an incurred expense; actual trip evidence remains transactional. / Used by: Rate selection, transport job |
| M042  ·  C / Cargo Type Master | Code/name, handling class, special restrictions, required profile. | Hazardous/special cargo requires approved handling rules; no regulatory determination by label. / Used by: Shipment, warehouse |
| M043  ·  C / Container / Equipment Type Master | Code/name, ISO equipment reference if applicable, size, dimensions, weight/volume limits. | Positive capacities; actual container/serial number is transactional. / Used by: Shipment, vendor rates |
| M044  ·  C / Vehicle Type Master | Code/name, body type, payload, volume, dimensions. Vehicle operating class, expected fuel/energy consumption and standard cost profile references. | Positive capacities and units; no ownership implied. Validate capacity units and permitted resource profile; no financial posting from type alone. / Used by: Rates, assignment |
| M045  ·  C / Vehicle Master | Registration, country/emirate, type, ownership/vendor, capacity, insurance/registration expiry. Core: own/leased/vendor vehicle; code, make/model/year, registration, asset reference, default driver, branch, fuel type M094, consumption, cost centre, maintenance interval, GPS reference and documents. | Unique registration by jurisdiction; document validity checks; maintenance events are transactional. Track current assignment and availability from transactions; prevent overlapping allocations; no live mileage or expenses edited in master. / Used by: Vehicle assignment |
| M046  ·  C / Driver Master | Name, vendor/employee reference, contact, licence number/class/expiry, authorized vehicle type. Core: own employee or vendor driver, unique reference, contact, licence category/expiry, assigned depot and cost/allowance profile references. | Restrict personal data; validate licence if required; driver assignment transactional. Validate qualification and availability at assignment; no duplicate driver/employee identity; no salary or trip expense posting from master. / Used by: Dispatch |
| M047  ·  X / Transport Zone Master | Code/name, member locations, parent zone, rate applicability. | Reject ambiguous overlapping zones when pricing; version membership. / Used by: Route pricing |
| M048  ·  X / Commodity / HS Code Master | Code, description, nomenclature edition, jurisdiction, effective dates. | Preserve leading zeros; authoritative reference; classification/tariff approval external. / Used by: Customs, product |

## 2F. Warehouse & inventory

10 logical masters/configurations. C = core candidate; X = conditional; E = embedded. All are subject to common validation and audit requirements.

| ID / master / class | Fields & configuration | Validation & usage |
| --- | --- | --- |
| M049  ·  C / Warehouse Master | Code/name, own/vendor-operated, operator, address, contact, capacity area/pallet/CBM, storage facilities, rate references, compliance docs. Facility ownership (own/leased/vendor/customer), operator separately, usable space, equipment, manager, facility agreements, cost centre, M092 allocation and M089 billing profile. | Explicit facility ownership and operator; valid capacity units; no stock balance editing. Facility owner, operator and stock owner are independent; internal and vendor operations share one movement ledger. / Used by: PL, GRN, release, POD, billing |
| M050  ·  X / Warehouse Zone Master | Warehouse, code/name, purpose, capacity, profile. | Unique within warehouse; cannot deactivate with unresolved stock without relocation process. / Used by: Putaway, stock |
| M051  ·  X / Rack / Bin / Storage Location Master | Warehouse, zone, parent location, rack/bin code, type, capacity, restrictions. | Unique within warehouse; acyclic hierarchy; no orphan stock; locations may be hierarchical. / Used by: Stock movement, picking |
| M052  ·  C / Product Category Master | Code/name, parent, default handling profile. | Acyclic hierarchy; category is not a stock owner. / Used by: Product classification |
| M053  ·  C / Product / Item Master | Internal code, owner/customer SKU, name, category, barcode/GTIN, base/receipt/release UOM, dimensions, weight, packaging, tracking flags, storage profile, origin/HS if applicable. | Unique owner + SKU; validate unit conversions; actual batch/serial/expiry/quantity are movement data. / Used by: PL, GRN, release, POD, stock |
| M054  ·  C / Unit of Measurement Master | Code/name, dimension class, precision, standard unit, symbol. | Compatible dimension conversion only; count/time/weight/area/volume separate. / Used by: Services, products, rates |
| M055  ·  C / UOM Conversion Master | Product or generic scope, from/to units, factor, precision, validity. | Positive factor; no inconsistent conversion cycles; use product-specific conversion for packaging. / Used by: Receiving, release, billing |
| M056  ·  C / Packaging Type Master | Code/name, dimensions, tare weight, capacity, default UOM. | Positive dimensions; product-specific pack counts belong in M055. / Used by: Product, stock, freight |
| M057  ·  C / Stock Condition Master | Code/name, available/reservable flags, condition class, remarks. | Damaged/quarantine/expired not automatically releasable; movement changes audited. / Used by: GRN, release, variance |
| M058  ·  C / Warehouse Handling Profile | Code/name, tracking flags, temperature, shelf-life, storage restrictions, picking strategy, allowed conditions. Internal receiving, putaway, picking, packing and dispatch methods, equipment requirements. | FIFO/FEFO choice requires STOCK-001; do not change tracking after stock without controlled migration. Same reconciliation and stock controls for own and outsourced warehouse; operational confirmations are not master updates. / Used by: Product, warehouse, release |

## 2G. Accounts, banking & tax

12 logical masters/configurations. C = core candidate; X = conditional; E = embedded. All are subject to common validation and audit requirements.

| ID / master / class | Fields & configuration | Validation & usage |
| --- | --- | --- |
| M059  ·  C / Currency Master | ISO 4217 code, name, symbol, minor-unit precision, active flag. | Unique code; base currency protected; do not infer exchange rate. / Used by: Commercial and GL |
| M060  ·  C / Exchange Rate Master | From/to currency, rate type, effective date/time, rate, source. | Positive rate; same currency rate 1; deterministic date selection; snapshot applied rate; no silent fallback. / Used by: Foreign currency documents, GL |
| M061  ·  C / Account Group Master | Code/name, account class, parent, reporting order. | Acyclic hierarchy; consistent account classification. / Used by: COA, financial reports |
| M062  ·  C / Chart of Accounts / Ledger Master | Account code/name, parent/group, account type, posting/control flags, currency policy, active status. | No direct posting to nonposting accounts; protect used control accounts; subledger linkage per FIN-001. / Used by: Journal, all posting |
| M063  ·  C / VAT Type Master | Code/name, calculation basis, legal treatment, direction (sales/purchase), eligibility conditions, evidence, effective dates. | Mandatory on service; not free-choice tax avoidance; separate tax treatment from base; no unapproved production tax profile. / Used by: Service, invoices |
| M064  ·  C / VAT Rate Master | Code/name, jurisdiction, percentage, effective dates, treatment reference. | Nonnegative approved rate; no overlapping effective periods for same treatment; zero vs exempt distinct. / Used by: Tax engine, reporting |
| M065  ·  C / Bank Master | Code/name, country, SWIFT/BIC, optional branch directory. | Validate format if present; bank identity is not a payment account. / Used by: Party/company banks |
| M066  ·  C / Company Bank Account Master | Bank, branch/address, beneficiary, account number, IBAN, currency, GL linkage, default flag, status. | Restricted read/write, verified changes; unique applicable default; no plaintext logs. / Used by: Receipts, payments, invoice print |
| M067  ·  C / Payment Method Master | Code/name, cash/bank/cheque/PDC/card class, required reference and posting profile. | Method determines required data; no arbitrary GL bypass. / Used by: Receipt, payment |
| M068  ·  C / Accounting Posting Profile | Code/name, event/document, scope, account roles, effective version, validation status. Account roles for service completion accrual, unbilled revenue, accrued cost clearing, internal expenses, recurring billing and cost allocation/reclassification. | All required accounts valid; no self-approved changes; actual journals per FIN-001; immutable posted data. FIN-001 must approve recognition timing and clearing; allocation of already-posted expenses must not duplicate GL expenses. / Used by: GL automation |
| M069  ·  C / Cost Centre Master | Code/name, division/department, parent, reporting status. Fleet, warehouse, division and customer project/contract analytical reference, M092 allocation profile. | No cycles; allocation rules separately approved. Projects/jobs remain analytical transaction dimensions; reconcile allocations to source cost and avoid duplicate company totals. / Used by: Job profitability, GL |
| M070  ·  C / Financial Period Master | Year, period code, start/end, open/closed status, lock date. | Within financial year, no overlap; reopen only authorized and audited. / Used by: Posting, period close |

## 2H. Documents & compliance

5 logical masters/configurations. C = core candidate; X = conditional; E = embedded. All are subject to common validation and audit requirements.

| ID / master / class | Fields & configuration | Validation & usage |
| --- | --- | --- |
| M071  ·  C / Document Category Master | Code/name, party/freight/warehouse/commercial/finance class. | Unique code; visibility classification separate. / Used by: Document master |
| M072  ·  C / Document Master | Code/name, category, description, required number/date/expiry/attachment flags, verification, confidentiality, reminder policy. Contract amendments, trip/POD, vehicle/driver permits, maintenance evidence and warehouse compliance document types. | Expiry after issue when both present; allowed file policy; no document payload in logs. Document types do not imply universal legal requirement; scope, issuer, expiry and verification configured per use. / Used by: Party docs, service docs |
| M073  ·  E / Service Document Mapping | Service, document type, mandatory/optional, provider, stage, verification role, reuse and multiplicity. | Unique service + document + stage + scope; snapshot requirements; enforce only applicable stage. / Used by: Service Master documents tab |
| M074  ·  C / Party Document Requirements | Party role/category, document, mandatory flag, stage, validity/reminder, verification role. | Scope customer vs vendor; distinguish party-level and shipment-specific evidence. / Used by: Onboarding, expiry |
| M075  ·  C / Document Print Format Master | Document type, code/name, template version, language, branding, permitted fields, active dates. | Sanitized templates; historical rendering snapshot; no arbitrary code; actual AEN061/AEN078 samples verify. / Used by: Document output |

## 2I. Security, workflow & audit

5 logical masters/configurations. C = core candidate; X = conditional; E = embedded. All are subject to common validation and audit requirements.

| ID / master / class | Fields & configuration | Validation & usage |
| --- | --- | --- |
| M076  ·  C / User Master | User identity, employee/portal contact, account state, scope, roles, MFA/session reference. | No plaintext passwords; unique identity; revoke sessions on deactivation; party binding server-enforced. / Used by: All modules |
| M077  ·  C / Role & Permission Master | Role code/name, resource, action, scope, document state, permission entries. | Default deny; enforce on server and export/file access; privilege escalation blocked. / Used by: All APIs and UI |
| M078  ·  C / Approval Workflow Master | Code/name, entity/event, condition, approval sequence, reviewer role, escalation, version. Contract/rate amendments, sensitive resource expenses and discrepancy/variance approval policies. | No arbitrary expressions; prevent self-approval for sensitive events; default routine work remains fast. Scoped risk-based review; routine operations remain fast; exact thresholds and approver roles to be confirmed. / Used by: Sensitive master/transaction review |
| M079  ·  C / Reason Code Master | Code/name, reason category, applicable entity/action, remarks flag. Contract termination, price revision, vehicle replacement, trip cancellation and warehouse discrepancy reasons. | Reason taxonomy shared, including lost enquiry, cancellation, variance, adjustment, reversal. Stable reason codes and audit; no arbitrary modification of controlled lifecycle states. / Used by: Audited transitions |
| M080  ·  C / Audit Configuration | Entity, event, sensitive field policy, masking, retention, authorized reader roles. | Core audit cannot be disabled; append-only history; no secret payloads; retention per approved policy. / Used by: Audit service, reports |

## 2J. System configuration & integration

5 logical masters/configurations. C = core candidate; X = conditional; E = embedded. All are subject to common validation and audit requirements.

| ID / master / class | Fields & configuration | Validation & usage |
| --- | --- | --- |
| M081  ·  C / Document Numbering Settings | Document type, prefix/suffix, series, scope, year/branch rules, next sequence control. Series for contract, project, amendment, trip, maintenance and warehouse operational documents. | Atomic number allocation; no reuse of issued numbers; no user editing counters without controlled action. Maintain one atomic sequence per configured scope; no reuse or unauthorized reset. / Used by: All documents |
| M082  ·  C / General ERP Settings | Base language/timezone, date/number formats, rounding defaults, operational preferences. | Typed/versioned settings; no business logic divergence by environment; no secrets in UI. / Used by: All modules |
| M083  ·  C / Email & Notification Template Master | Event/channel, subject, body, language, allowed placeholders, version. | Escape content, validate placeholders; no credentials or cross-party data. / Used by: Worker notifications |
| M084  ·  C / Notification Rule Master | Event, recipient role/party, channel, timing, reminders, escalation, enabled status. | Respect data scope; deduplicate and retry; avoid sending from transaction before commit. / Used by: Worker/outbox |
| M085  ·  C / Import Mapping Master | Party, document type, file format, header/column mapping, field types, transformation whitelist, version. Customer/vendor rate and fleet expense imports; PL/GRN/release/POD mapping for own and vendor warehouses; sheet/header selection and internal source profile. | Preview and validate; reject missing required fields, duplicates and unsafe files; no macros; idempotent posting. Validated import confirmation may create missing customer+SKU products; source import alone never posts stock; preserve source, errors and mapping version. / Used by: PL, GRN, POD, release imports |

## 2K. Contracts, projects, resources & billing

10 additional core candidate configurations; IDs M086–M095 appended without renumbering.

| ID / master / class | Fields & configuration | Validation & usage |
| --- | --- | --- |
| M086  ·  C / Contract Type Master | Code/name, agreement category, default duration, renewal/notice defaults, eligible service categories, default billing profile and document checklist. | Support annual/monthly/long-term and transport/storage/integrated agreements without hardcoding duration; accepted contract controls actual terms. / Used by: Customer contracts, job authorization |
| M087  ·  C / Contract Amendment Type Master | Code/name, amendment category, allowed affected fields, effective-date requirement, evidence/approval profile. | Price, extension, service, quantity, billing and terms changes create versions; never overwrite signed history. / Used by: Contract amendments |
| M088  ·  C / Project Type Master | Code/name, division, default manager role, billing profile and reporting classification. | Project may exist without contract; customer scope mandatory on actual project; type does not authorize work. / Used by: Customer projects, reporting |
| M089  ·  C / Billing Profile Master | Code/name, M036 frequency, grouping (job/service/SO/project/contract), trigger (completion/milestone/elapsed period/usage), cutoff/calendar/timezone, consolidation eligibility, invoice defaults, validity/version. | Pricing method remains M035; mixed profiles per contract line; compatible customer, currency, tax and terms; no overlapping/duplicate charge sources. / Used by: Contract/SO/service billing, invoice workbench |
| M090  ·  C / Execution Method Master | Stable code/name: internal, outsourced, hybrid; allowed resource classes, evidence rules and default cost profile. | Controlled semantics, not arbitrary new execution types; internal resources do not create fictitious vendor obligations; hybrid costs attributed separately. / Used by: Job services, allocation, procurement |
| M091  ·  C / Resource Expense Type Master | Code/name, resource category (fleet/warehouse/equipment), expense class, UOM, direct/shared flag, receipt/document requirement, posting role and allocation reference. | Fuel, toll, driver allowance, rent, utilities, maintenance and insurance share one taxonomy; distinguish external expense from allocation of existing cost. / Used by: Trip/warehouse expenses, accounts |
| M092  ·  C / Cost Allocation Profile Master | Code/name, resource/cost centre scope, source cost pool, basis (distance/trip/hour/pallet-day/CBM-day/area/direct), period, denominator, rounding/residual handling, version. | Eligible source costs and usage required; avoid zero denominator and duplicate allocation; reconcile to source pool; FIN-001 approves accounting treatment. / Used by: Job, resource and contract profitability |
| M093  ·  C / Maintenance Type Master | Code/name, preventive/corrective/inspection classification, permitted resource type, time/mileage/hour interval defaults, document requirements. | Positive interval where used; service events, due dates and actual repair costs recorded separately. / Used by: Vehicle/equipment maintenance |
| M094  ·  C / Fuel Type Master | Code/name, energy class, UOM (litre/kWh as applicable), consumption unit and active flag. | Compatible units only; fuel prices and consumption are dated rates or actual expense/usage records. / Used by: Vehicle/equipment configuration, fuel entry |
| M095  ·  C / Equipment Master | Code/name, equipment type (M043 where applicable), serial/asset tag, owner/operator, warehouse/location, capacity/UOM, fuel type, cost centre, fixed asset link, maintenance profile and compliance documents. | Unique equipment identity; no overlapping assignments; asset accounting separate; actual location changes, usage and maintenance audited as transactions. / Used by: Warehouse handling, fleet support, costing |

## 3. Detailed functional rules

### 3.1 Customer and vendor profiles (M011 / M013)

| Tab / child data | Fields and behavior |
| --- | --- |
| General | Required: code, display/legal name, category, active status. Company type, industry, trade licence, registration number, TRN and expiry as applicable. Vendor service capabilities, routes and operating coverage; customer salesperson assignment. |
| Contacts | Multiple named contacts: designation, department, responsibility, phone/mobile, WhatsApp, email, primary per purpose. Company phone/email/website separate. Portal identity references contact; not shared credentials. |
| Addresses | Multiple typed addresses: country, state/emirate, city, address lines, postal/PO box, contact reference. One default per purpose; select and snapshot billing/shipping/pickup/delivery addresses on transaction. |
| Bank details | Multiple accounts: bank, branch, bank address, beneficiary, account number, IBAN, SWIFT/BIC, currency, default and verification status. Mask sensitive fields for non-finance staff; validate country-specific formats, independently verify changed payee details. |
| Commercial / prices | Assigned price list, default currency, payment terms, credit limit/days, salesperson (customer), supported services (vendor). Price list validity and applicability evaluated at transaction date. |
| Accounts | Party subledger, receivable/payable control account, tax profile, posting profile. Ledger auto-provisioning only according to FIN-001; opening balances are authorized accounting transactions, not master editable balances. |
| Documents | Document type, number, issue/expiry date, attachments, verification, remarks, reminders; use M072/M074. |
| Portal and audit | Named authorized contacts and scope, active state; created/updated by, timestamps, change history. |

Validation: duplicate identity warnings use normalized legal name and registration/TRN when present; do not reject legitimate branches or shared tax registrations blindly. Party code is unique. Do not expose another party’s contacts, documents, prices or stock. Deactivation prevents new use without erasing historic records.

### 3.2 Service Master (M029)

Required: service code/name, category, division, UOM, charge type, currency, standard cost, standard selling price, VAT type, tax rate/profile reference, inclusive/exclusive flag and status. A zero rate or price is explicit, not missing data. Profit and profit percentage are derived; margin percentage = (net sale − net cost) / net sale where net sale > 0; zero sale has undefined margin. Standard prices are defaults, not actual vendor costs.

Optional/conditional: description, minimum charge, billing frequency, default billing profile M089, allowed/default execution method M090, internal cost profile M092, default/allowed vendors, service documents, permitted cost/price override, revenue/cost posting profile (required before posting). Use decimal money, not binary floating point; currency rounding policy must be explicit. Negative margin handling requires a business decision; no silent VAT clamp.

### 3.3 Packages and rate resolution

Package selection expands services into separately identifiable lines; each line retains service ID, package/version reference, UOM, quantity, cost, selling amount, VAT profile, document mapping, vendor, execution method, billing profile and execution state. Additional/optional lines require permitted editing. Save a snapshot, not a live reference to mutable prices.

| Example package: Import clearance | Cost AED | Sale AED |
| --- | --- | --- |
| Customs clearance | 150 | 250 |
| Documentation | 50 | 100 |
| Port handling | 200 | 300 |
| Transportation | 400 | 550 |
| Loading/unloading | 100 | 150 |
| Total before VAT | 900 | 1,350 |
| Gross profit | — | 450 |

Pricing modes: sum of service prices or fixed package price. Fixed package prices must be allocated to underlying services using a Finance-approved deterministic rule (including rounding residuals) before VAT and profit are posted. No averaging incompatible VAT treatments. Illustrative values are not price seeds.

**Proposed selling price priority:** applicable customer contract → customer-specific price list → assigned shared/category price list → service/package standard price. Manual override requires permission and reason. No override silently changes tax eligibility.

**Proposed vendor rate priority:** applicable negotiated vendor agreement → vendor-specific rate list → standard service cost estimate; actual agreed PO cost takes precedence once authorized. Missing rate must be visible, not silently treated as zero.

**Rate matching:** filter by effective date, customer/vendor, service/package, currency, UOM, quantity tier, origin/destination and mode/equipment when defined. Explicit priority and specificity; reject ambiguous ties or overlapping rules at configuration time. Currency conversion uses approved exchange rate, never silently substitutes a currency.

**Quote to job:** copy approved source-line price and terms at conversion; do not rerun current rate resolution unless explicitly repriced. Vendor selection and actual costs remain separate from agreed customer selling price.

### 3.4 Storage and handling

M033/M034 define basis, unit, charge period, eligible quantity/time source, free days, minimum and validity. Determine day inclusion, quantity measurement, unit conversion, rounding and customer exception precedence before billing. Use actual stock/movement data for billable usage, prevent duplicate or overlapping billed periods and keep a source-to-charge link. Storage and handling remain independently billable where applicable. Support long-term warehouse contracts and recurring billing while jobs remain active; split charge periods at effective price changes. Customer and vendor billing cycles are independent.

### 3.5 VAT and tax configuration

The owner requires VAT on cost, profit or total as mandatory service configuration. AENIX must support those calculation bases but may only apply them to legally eligible taxable components. M063 is a versioned tax profile; M064 supplies rate by treatment/jurisdiction and effective date. A mandatory service profile cannot by itself establish eligibility. Sales/output VAT and purchase/input VAT are distinct.

| Calculation basis | Illustrative VAT-exclusive rule |
| --- | --- |
| Total selling price | Taxable selling amount × rate. |
| Profit / service fee | Eligible separately taxable fee × rate. Arithmetic sale minus cost may represent that fee only if legal treatment supports it. |
| Cost | Eligible taxable cost component × rate; never assume vendor input VAT equals customer output VAT. |
| No taxable amount | Zero computed VAT where legally appropriate; retain distinct zero-rated, exempt and out-of-scope classifications. |

| Example (AED) | Taxable base | VAT at 5% | Invoice gross |
| --- | --- | --- | --- |
| Cost 800; net sale 1,000: Total | 1,000 | 50 | 1,050 |
| Same: eligible fee 200 | 200 | 10 | 1,010 |
| Same: eligible cost component 800 | 800 | 40 | 1,040 |

These are arithmetic test examples only, not confirmation that these tax treatments are legally applicable to the same shipment. Example prices are VAT-exclusive. For a single inclusive taxable amount G at rate r, tax = G × r/(1+r), with r as a decimal. Mixed taxable and non-taxable amounts require explicit component allocation before extraction. No negative taxable-base normalization without a defined credit/reversal policy.

**Legal distinction:** The UAE FTA distinguishes qualifying disbursements from reimbursements; a reimbursement may form part of the taxable supply. The Profit Margin Scheme is not a general method for freight services. Maintain supporting evidence and approved tax treatment; separately handle zero-rated international transport where applicable, exempt, outside-scope and reverse-charge cases. See references [1–2].

**Posting requirements:** Finance must approve VAT eligibility, inclusive/exclusive policy, line vs document rounding, negative amounts, disbursement clearing, purchase input tax recovery and reversal treatment under FIN-001. Service and price-list changes are effective-dated and audited; saved transactions retain applied tax profile, rate, base and amount.

### 3.6 Commercial configuration

M019 pipeline stages include New, Contacted, Requirement Collected, Quote Sent, Negotiation, Won and Lost as examples; probabilities and follow-up rules configurable. M024 stores versioned language-specific quotation/SO/PO/contract/invoice terms; M025 stores reusable service templates. M026 defines due dates, advance and instalment conditions. On commercial conversion, preserve agreed terms and document versions; no retroactive changes.

### 3.7 Document master and mapping

Document Master M072 is required. Configure document types and validation rules once; M073 maps service requirements inside Service Master; M074 maps party compliance requirements. Actual files, document numbers, expiry dates and verification decisions are transaction or party-document records, not document-type master fields.

| Document category | Illustrative initial types (not automatic legal requirements) |
| --- | --- |
| Company / party | Trade licence, VAT certificate, company registration, bank confirmation, agreement |
| Freight / customs | Commercial invoice, packing list, bill of lading, air waybill, certificate of origin, bill of entry, customs declaration, import/export permit |
| Transport | Delivery order, vehicle registration, driver licence, insurance certificate |
| Warehouse | Product list (PL), ASN, GRN, release request, POD |
| Commercial / finance | Quotation, contract, SO, PO, tax invoice, payment proof, receipt, credit/debit note |

| Mapping field | Specification |
| --- | --- |
| Service / document | Required references; same type may be required by several services. |
| Required flag / stage | Mandatory or optional; enquiry, quotation, SO, job creation, execution, completion or invoice. Enforce only when the stage applies. |
| Provided by / verifier | Customer, vendor or staff; authorized reviewer role and verification status. |
| Reuse / multiplicity | Allow reuse only within matching owner, shipment, validity and scope; one or several attachments. |
| Snapshot | Preserve rule and version at relevant transaction creation; subsequent changes do not silently add/remove historic requirements. |

Workflow: select service/package → generate scoped checklist → collect/upload → verify if required → check stage readiness → progress or authorized exception → retain audit. Example package: clearance requires commercial invoice, packing list, BL; transport requires delivery order and POD; warehouse requires packing list and GRN. Six unique types only if the same packing list is valid for both service scopes.

Portal upload access is limited to authorized party, job and document scope. Validate file type, size and content, scan as appropriate, store protected files and serve authorized downloads. Expiry and pending document alerts are driven by M084. No credentials or real document contents in logs. Document types that represent ERP-generated outputs are linked to actual source records, not manually duplicated as attachments.

### 3.8 Freight, warehouse and accounting dependencies

Freight: M037–M044 support mode-specific shipment fields, carrier/vendor classification, UN/LOCODE where available, route and equipment capacity. Incoterms uses a rule edition plus named port/place on the transaction. Own-fleet driver/vehicle management is core; actual trip, container number, allocation, maintenance, fuel and other expenses are operational or financial records.

Warehouse: M049–M058 distinguish facility ownership, operator, stock owner/customer, warehouse and SKU. Customer PL is expected stock; internal or vendor GRN is actual receipt. Compare PL/GRN and release/POD; log shortages, damage, excess and other discrepancies. Import or manual entry is supported. Create new customer+SKU products automatically on confirmed validated inbound import; never post quantity from product creation. Use one verified movement event for each receipt or dispatch; POD reconciliation must not deduct twice. Maintain base UOM, receipt/release conversion, dimensions, packaging, condition and tracking policy. Actual lot/serial/expiry are transactional. Preserve quantity and unit on source documents, convert to stock unit deterministically, and disallow negative physical stock. Define on-hand, reserved and available, protect concurrent releases, and preserve stock movement ledger. FIFO/FEFO, advanced bins and variance approvals remain STOCK-001 decisions.

#### Posting profile mappings (M068)

| Event | Account roles to configure (not final journal instructions) |
| --- | --- |
| Sales invoice | Receivable control/subledger, revenue, output VAT |
| Purchase invoice | Payable control/subledger, service cost, eligible input VAT |
| Customer receipt / advance | Cash or bank, receivable or advance liability |
| Vendor payment / advance | Cash or bank, payable or advance asset |
| Credit/debit note | Applicable original accounts and tax reversal |
| PDC received / issued | PDC and settlement accounts per lifecycle |
| Exchange difference | Realized/unrealized gain/loss where applicable |
| Disbursement | Approved clearing or recoverable accounts |
| Verified service completion | Accrued vendor cost, direct cost and eligible revenue/unbilled asset roles, subject to FIN-001 |
| Invoice clearing | Accrued vendor cost and unbilled revenue clearing, payable/receivable and applicable VAT; no duplicate revenue or cost |
| Internal resource expenses / allocation | Expense or asset, payment/payable, analytical allocation or approved reclassification; no duplicate GL expense |

Financial events must produce balanced, traceable, immutable postings with authorized reversals. Use approved account roles and scope; no prototype chart numbers. Customer/vendor subledgers reconcile with control accounts. Account code, group, posting eligibility, currency, effective date and period status validated before posting. Finance approval targets affected rules only.

### 3.9 Navigation proposal

Masters sidebar: Company & Administration; Customers; Vendors; Services; Service Packages; Customer Price Lists; Vendor Price Lists; CRM Configuration; Commercial Terms (including contract/project types and billing profiles); Freight & Transport (including vehicles, drivers, fuel, maintenance and execution methods); Warehouses (including equipment); Products; Storage & Handling Rates; Accounts & Banking (including resource expense and allocation profiles); VAT & Tax Configuration; Documents; Users & Permissions; Common Masters; System Settings. Place shared reason, designation, geography and UOM in grouped configuration pages; child contact and document mapping tabs stay with parent. Actual enquiries, jobs, balances and audit reports remain Operations/Accounts/Reports.

### 3.10 Contract, project and rate-version rules

Customer may have multiple contracts and projects; project and contract are optional independent business references. Jobs retain customer, applicable contract, project and source SO references; Work Order = Job. Contracts, projects and amendments are operational records, not M086–M088 master data. A contract can support multiple services with independent charge type, rate version, execution method and billing profile. The direct contract-to-job route versus automatic supporting SO remains a FLOW-002 decision; do not force repeated enquiry/quotation for existing agreements.

Approved amendments are effective-dated, retain old values and signed evidence, and cannot silently overwrite completed work or posted invoices. New eligible services use the applicable contract version; open jobs are repriced only under authorized terms. Retroactive changes require traceable adjustment. Rate-selection date (authorization, service execution or period usage as applicable) is to be finalized by RATE-001. Contract expiry does not prevent settlement or completion of previously authorized work.

| Example: annual transport rate | Effective period | Rate AED / trip |
| --- | --- | --- |
| V1 | January–March 2027 | 750 |
| V2 | April–August 2027 | 800 |
| V3 | September–December 2027 | 850 |

Storage example: 100 pallets for 1–15 April at AED 3/day = AED 4,500; 16–30 April at AED 3.50/day = AED 5,250; total AED 9,750 before VAT. Illustrative rates only. Persist rate version and source interval per charge, not just invoice date.

### 3.11 Billing profile and invoice preparation

| Independent configuration | Master / behavior |
| --- | --- |
| Pricing method | M035: per trip, per hour, pallet-day, fixed monthly, milestone or eligible usage |
| Billing frequency | M036: daily, weekly, monthly, quarterly, annual or custom |
| Invoice grouping | M089: service, job, SO, project, contract or compatible consolidated customer charges |
| Billing trigger | M089: verified completion, milestone, elapsed period or approved usage |

Example: annual transportation agreement, AED 750 per trip, monthly billing, project-wise grouping, verified trip completion trigger. A separate warehouse service can use pallet-days and monthly elapsed-period billing on the same contract. Invoice workbench filters by customer, contract, project, SO, job, service and date range; only eligible unbilled quantities/periods may be selected. Preserve source service and rate links; a posted invoice must not be overwritten. Compatible currency, customer, contractual billing/tax terms and legal identity are required for consolidation. Advance allocation and tax dates follow FIN-001.

### 3.12 Own fleet, warehouse and equipment costing

| Execution method | Operational and costing treatment |
| --- | --- |
| Internal | Allocate own/leased vehicles, employees or warehouse equipment; capture trip, handling, fuel, toll, labour and maintenance usage. No PO for internal service itself. |
| Outsourced | Assign vendor, generate linked PO under approved procurement workflow, verify service evidence and record completed uninvoiced cost. |
| Hybrid | Separate internal and vendor cost components within one job/service; retain source references and avoid duplicated costs. |

M045/M046 are core; M095 tracks equipment identity. Actual trip, odometer reading, dispatch, POD, fuel purchase and maintenance events are operational records. Resource allocation must check availability and valid licence/registration, and avoid overlapping use. Fixed asset accounting and depreciation are Accounts scope; master stores reference only.

M049 distinguishes own/leased/customer/vendor facility ownership from operator and customer stock ownership. Internal staff can generate GRN and POD using the same workflow as external warehouse operators. Inventory remains customer-owned unless explicitly established otherwise; physical stock movements do not automatically create AENIX inventory-value journals. M092 distributes approved actual shared costs by measured basis, not arbitrary duplication of expenses; allocation results reconcile to source cost pools. Internal estimates may support provisional margin, with actual cost and invoiced vendor cost identified separately. Detailed formulas, allocation periods and reconciliation remain FIN-001 decisions.

### 3.13 Revision traceability and scope boundaries

User-requested scope expansion: own fleet, own warehouse, annual and long-term contracts, customer project tracking, mixed service/monthly invoices and contract rate changes. Design recommendation adopted in this revision: consolidate vehicle and warehouse expense classifications into M091, four independent billing dimensions into M035/M036/M089, and analytical allocation into M092; preserve stable master IDs. M086–M095 are logical configurations, not necessarily standalone screens. Exact contractual scope and implementation acceptance remain separate. The 150 customer stories are a scenario-design baseline, not 150 signed contractual requirements.

## 4. Common master, security and audit standards

| Area | Minimum requirement |
| --- | --- |
| Identity and lifecycle | Permanent internal ID, business code where applicable, name/description, active status, created/modified actor and UTC timestamp, concurrency token. Deactivate referenced records; authorized deletion only if unused. |
| Field validation | Required/conditional fields, normalized duplicate checks, valid foreign keys, range and date checks, Unicode English/Arabic, correct decimal precision and safe text. |
| User experience | Search/filter/sort, server-side pagination, clear required indicators, keyboard-first input, responsive edit tabs, loading/empty/error states, permission-aware actions and audit history. |
| Import / export | Where applicable: downloadable template, preview, row-level error, explicit duplicate behavior, permission checks, bounded files, auditable batch, retry without duplicate records. Exports filtered by role and scope. |
| Access control | Default deny; authenticate; enforce resource/action/party/state on APIs, files and exports, not just UI. Finance/bank fields restricted; no cross-party or hidden-data leaks. |
| Historical integrity | Effective-dated pricing/tax/terms, immutable transaction snapshots, no silent retroactive updates; referenced IDs stable. |
| Audit | Append-only business audit; distinct security events and operational logs; protect sensitive values and retention. Core audit never disabled by settings. |
| Engineering | Same dev/live release code and migration artifacts; only deployment configuration differs. DDL, reference seeds, programmable objects and versioned data changes use SQL scripts + standalone Migrator. No API startup schema updates. |

### 4.1 Audit workflow

Create/change → validate and authorize → if sensitive, applicable independent review → activate/save → append audit → authorized downstream use. Routine non-sensitive master entry should not require an extra approval. Sensitive change classes: vendor bank, posting profile, VAT rules, privileged access, high-impact price overrides, numbering, contract amendments, material rate changes and financial period reopening. Configure thresholds/roles under M078 rather than hard-coding business thresholds.

Audit event fields: audit ID, entity type/ID, action, changed fields, old/new values (masked or redacted), actor, UTC time, reason, review actor/time/status, correlation ID, version. Bank information must not be stored as cleartext old/new values in broadly accessible audit records; never record credentials. Prevent modification or deletion through ordinary application roles. Log import batch and affected IDs. Audit view and reports permission-scoped.

## 5. QA acceptance, delivery and decisions

### 5.1 Minimum acceptance suite

| Test group | Expected outcome |
| --- | --- |
| Master CRUD and references | Create/edit/deactivate valid master; duplicate key and invalid foreign key rejected; referenced deletion prevented; historical documents unchanged. |
| Customer/vendor | Multiple contacts/addresses/banks supported; default uniqueness; unverified changed payee not usable; wrong party cannot read or export. |
| Rate and package | Service standard defaults available; customer/vendor specificity; missing/zero and overlapping rules handled; package expands correctly; existing transaction unchanged after master edit. |
| VAT | Mandatory tax profile; cost/profit/total arithmetic verified on approved fixtures; no unauthorized tax treatment; zero/exempt/out-of-scope distinct; inclusive and reversal cases after FIN-001. |
| Document rules | Service mapping creates correct stage checklist; duplicate types reused only where valid; required missing docs handled at proper stage; files access-controlled. |
| Warehouse | Different owner same SKU remains separate; valid UOM conversions; no negative quantity from simultaneous release; conditional bins tested only if enabled. |
| Finance / audit | Posting profiles and periods validated; balance and reversal tests under FIN-001; sensitive old/new data protected; no audit bypass through import. |
| Contract and billing | Multiple service billing profiles in one agreement; effective-dated amendments; split periods; no duplicate billing; expired agreement blocks unauthorized new work, not settlement. |
| Own resources | Own and vendor vehicle/driver assignment, overlap prevention, warehouse operator/owner separation, equipment qualification; no PO for internal work alone. |
| Import and stock | PL auto-creates valid new customer+SKU at confirmed import; GRN/POD comparison, discrepancy log and verified single movement; manual and bulk options. |
| Resource costing | Internal vs vendor costs distinct; allocation reconciles to source; completed uninvoiced cost and invoice clearing avoid duplicate GL cost; approved FIN-001 examples. |
| Migration and integration | Fresh install, upgrade, repeat no-op, checksum/drift detection, rollback/recovery evidence; canonical OpenAPI and FE integration; same artifact parity. |

### 5.2 Delivery sequencing

Preserve the existing roadmap: DB-DESIGN-001 / P1-001 migrator foundation, P1-002 identity and P1-003 portal scope, P2-001 party/service masters and P2-002 rates. Implement dependent master groups in bounded packages after relevant rules are confirmed. Parallelize documentation, independent schema design, UI and tests without reopening already approved hosting/SQL access. Update requirements, decision register, tracker, prompt and continuity in Git with evidence. No actual code, DB changes or live deployment performed for this FSD.

### 5.3 Decision queue

| Decision | Required confirmation |
| --- | --- |
| RATE-001 | Price priority, tier specificity, overrides, margin validation, package fixed-price allocation, rate version selection date, amendments and retroactive rules. |
| FIN-001 | VAT eligibility, rounding, pricing tax inclusion, GL roles, party subledger, credit/advance treatment, accrual and clearing timing, internal resource costing and allocation formulas. |
| STOCK-001 | Stock identity, FEFO/FIFO, bin scope, condition/release, variance, storage measurement, inbound/outbound posting event and internal/vendor facility controls. |
| SEC-001 | Role/party matrix, sessions/MFA, bank approval actors, audit retention. |
| FLOW-002 / CON-001 | Direct job versus SO route, procurement/invoice scope and original contract/sample evidence. |
| Contract / billing design | Contract-project relationship and optional SO policy; cycle cutoff, grouping, trigger, fixed vs usage recognition, mixed billing and cancellation/renewal. |
| Resource design | Fleet availability and dispatch controls, cost pools, own/leased resource scope, maintenance depth and asset integration. |
| Master scope confirmation | 95-entry register, conditional branch/bins/HS/zone scope, default data and exact field requirements. |

### 5.4 References and limitations

Project source: AENIX_Master_Project_Continuity.md v1.0, sections 3–6, 8–10, 12–16; requirements REQ-001–028, decisions DEC-013/015/016. Current owner discussion supplies the confirmed additions in section 1. The previous master draft was corrected and expanded through v2.2 using the owner’s current operational scope and proposed 150-scenario journey; all other detailed field and workflow rules are design recommendations until confirmed. Repository heads, deployed systems, executed contracts and sample documents were not re-audited for this deliverable.

**[1] UAE Federal Tax Authority – VAT guides and public clarifications (including VATP013, disbursements and reimbursements, and VATGPM1).** https://www.tax.gov.ae/en/taxes/Vat/guides.references.aspx

**[2] UAE FTA – Profit Margin Scheme FAQ.** https://tax.gov.ae/en/faq.aspx?keyword=Will+there+be+a+profit+margin+scheme%3F

**[3] Microsoft Dynamics 365 – vendor bank approval workflow.** https://learn.microsoft.com/en-us/dynamics365/finance/accounts-payable/vendor-bank-account-workflow

**[4] Microsoft Dynamics 365 – vendor posting profiles.** https://learn.microsoft.com/en-us/dynamics365/finance/accounts-payable/vendor-posting-profiles

**[5] Microsoft Dynamics 365 – units of measure.** https://learn.microsoft.com/en-us/dynamics365/supply-chain/pim/tasks/manage-unit-measure

**[6] Microsoft Dynamics 365 – inventory locations.** https://learn.microsoft.com/en-us/dynamics365/supply-chain/inventory/inventory-locations

**[7] UNECE – UN/LOCODE.** https://unece.org/trade/uncefact/unlocode

**[8] ICC – Incoterms rules and named place guidance.** https://library.iccwbo.org/clp/clp-incoterms-qa-2020.htm?AGENT=ICC_HQ

**[9] GS1 – logistics identification keys.** https://support.gs1.org/support/solutions/articles/43000734443-which-gs1-identification-keys-are-used-in-transport-logistics-processes-

**[10] Odoo – quotation templates and commercial defaults.** https://www.odoo.com/documentation/master/applications/sales/sales/sales_quotations/quote_template.html

Industry references are comparative design inputs, not proof of AENIX compliance or signed customer scope. No actual customer/vendor bank data or credentials included. Tax configuration must be reviewed by the responsible Finance/tax owner before financial use.

### 5.5 Version control and next step

V2.2 is the owner-requested updated master-design baseline; reconfirm affected detailed policy decisions as needed. V2.1 is retained as revision history. Record approval and exact changes in the project requirements and decision register; then prepare operations functional specification and reconcile master-to-transaction contracts. Do not renumber master IDs when adding new items; use the next available ID and a change log. Keep this source with the master continuity handbook for future project sessions.



---

# Part D — Operations functional specification

**Original source:** `AENIX_Operations_FSD_v1.0(1).md`. The following original text is preserved in full; interpret historical status through Part A and current Git records.

# AENIX ERP – Operations Functional Specification

AENIX-OPERATIONS-FSD-002 · Version 1.0 · 28 November 2026

**DOBIS-PRJ-001 · Internal functional design baseline · Owner review**

Enterprise functionality with simple daily operations.

| Specification | Baseline |
| --- | --- |
| Masters | V2.2 · 95 logical configurations |
| Operations | 12 workspaces · 120 numbered functional views |
| Customer journey | 150 scenario IDs · preliminary screen traceability |
| External portals | 20 navigation items, separately scoped |
| Implementation | No code, database or repository changes authorized by this document alone |

## Document map

1. Scope and usability standards
2. End-to-end journeys and controlled states
3. Warehouse and import specifications
4. Costing, billing and accounting boundary
5. Common controls and interfaces
6. Detailed specifications for OP001–OP012
7. Portal specifications and access
8. Customer scenario traceability and QA
9. Decision register and delivery handoff


# 1. Purpose, scope and design authority

This is the detailed functional design baseline for owner reconfirmation, not a signed contract amendment, API contract, finance policy or implementation certificate. It extends the Operations Screen Inventory V1.0 without renumbering any OP ID. Owner-requested functionality includes own/vendor fleet and warehouses, contract/project work, effective-dated pricing, flexible invoicing, PL/GRN and request/POD comparison, automatic new product creation at validated inbound import, manual and bulk entry, completed vendor cost and profitability visibility. The detailed state transitions, defaults, fields and controls below are proposed design rules. AENIX is one UAE legal entity; Work Order = Job. Direct job versus mandatory SO remains open under FLOW-002; do not invent a second work-order entity.

Sources inspected: AENIX_Masters_FSD_v2.2.md (95 master configurations); AENIX_Operations_Screen_Inventory_v1.0.md (12 workspaces, 120 functional views); AENIX_Master_Project_Continuity.md (REQ-001–028, DEC-013/015/016, FIN-001, SEC-001 and roadmap). Customer Journey V1.0/V1.1 and CS001–CS150 are recovered from the current conversation; no separate journey file was supplied. Industry comparisons previously recorded are design inputs; this revision is not a fresh statutory or industry compliance audit. Contract originals and sample layouts remain unverified.

## User experience contract

- Role-aware landing page with My Work, global search and direct source links. Show only relevant fields/actions; do not expose 120 items in the sidebar. Simple transactions use a list and side panel; complex documents use one workspace with progressive sections. Hide advanced pricing and costing unless relevant and permitted.
- Default customer contact, address, currency, payment terms, contract, service/package, rates, tax, documents and billing profile from the applicable master or accepted source. Show rate source and make overrides explicit. Avoid retyping already linked information.
- Each list has search, date range, relevant status/party filters, sorting, pagination, clear empty/error/loading states, permission-scoped export. Retain filters when returning. Each editable form has Save Draft, primary action appropriate to status, Cancel, unsaved changes warning, inline errors and keyboard navigation.
- User-facing statuses are understandable; system stores separate commercial, operational, billing, financial and exception states. Do not force a warehouse job to close just to invoice a month. No automatic invoicing or financial posting merely by opening a screen.

## Common field and action convention

Fields listed per view are functional names, not API or SQL identifiers. All transaction headers inherit internal ID, server-generated business number where applicable, entity, optional branch, source links, business date, owner, status, notes, version/concurrency token, created/updated actor and timestamp. All lines inherit stable line ID and source-line references. Mandatory at initial save: customer/vendor or resource as applicable, business context, minimum identifying data, valid owner and required date. Drafts may omit execution evidence and final quantities. At confirmation require relevant active master references, currency/UOM, positive quantities, applicable rates, mandatory VAT profile and stage-required documents. Zero price is valid only where explicitly configured or authorized. Conditional fields are required when corresponding service or tracking flag applies; derived/read-only totals, balances and audit timestamps cannot be edited. Each view inherits common authorization, audit, concurrency and validation. Exact wire names, decimal scales and mandatory field matrix must be reconciled with canonical OpenAPI before coding.

# 2. End-to-end operating journeys

| Journey | User actions | System output / control |
| --- | --- | --- |
| New business | ENQ → QTN → SO → JOB → INV → REC | Accepted quote version; source allocations; execution and billing independently tracked. |
| Repeat business | Direct SO or approved direct JOB → complete → invoice | Defaults from approved rate; direct-job source policy pending. |
| Contract business | Contract → optional project → authorized SO/job → period/service billing | Per-line rate/version and profile; no new enquiry/quotation per trip. |
| Outsourced | Job line → vendor assignment → PO → verify service → PINV → payment | Committed vs actual vs invoiced cost; three-way match and exception. |
| Internal/hybrid | Job → own vehicle/staff/warehouse → actual usage and evidence → complete | Internal cost linked to source expense; PO only for external component. |
| Inbound | Customer PL → own/vendor GRN → compare → verify → post receipt → customer GRN | Customer SKU auto-create on valid import; physical quantities once; variance case. |
| Outbound | Customer request → reserve → release to operator → dispatch → POD → reconcile | Physical deduction at agreed movement event, no second deduction; track missing/return/transit. |
| Recurring storage | Active contract/job → daily occupancy & handling → period calculation → billing | Versioned rate segments, free days, fixed/usage charges; no duplicate periods. |
| Close | Operational completion → billing and vendor reconciliation → settle/resolve → financial closure | Independent closure status; unresolved obligations remain visible. |

## Relationship and allocation model

Customer may have many contracts and projects; a project may belong to an applicable contract or be independent. Job references customer and optional contract/project/SO; accepted authorization and source version are retained. One SO line may allocate quantities to multiple job lines; each allocation has identity and quantity. Each job line supports multiple execution components (own resources and/or vendor PO lines); actual completion events identify fulfilled quantity/cost. One PO may contain multiple service lines; invoice matching allocations point to PO and fulfillment, not just header. Warehouse job supports repeated PL/GRN and request/release/dispatch/POD; allocation rows support multiple receipts/deliveries and retain original files. Billable charges and their invoice allocations are single shared records across Job, Contract, Project and Billing views. Customer invoice can combine compatible charges from multiple SOs/jobs; vendor invoice can match compatible PO/fulfillment lines. Payments and advances belong to Accounts; operational views show references and balances. No duplicate copies of authoritative stock, cost, invoice or payment data.

## 2.1 Pricing and contract lifecycle rules

Proposed priority: accepted source snapshot when converting, otherwise applicable approved contract version, customer-specific price list, assigned category price list, then standard service/package price; vendor price list supplies applicable committed cost. Do not silently fall back if ambiguity or missing required rate. Record manual override reason and authority. Service master M029 has mandatory cost, selling price, currency, UOM, VAT type; service package M030 expands service lines, retains package ID and each line's tax, documents and execution. Fixed package allocation basis is a RATE-001/FIN-001 decision; preserve sum of package amount and allocate deterministically before tax posting. Quote revisions and contract amendments are versioned; no overwrite of accepted commercial history. Contract effective dates do not overlap for the same pricing criteria. Rate selection anchor (job authorization, service date or other agreed date) is pending RATE-001; snapshot the chosen date/version. For storage, split measurement intervals at rate changes (100 pallets × 15 days × AED 3 + 100 × 15 × AED 3.50 = AED 9,750, assuming all days billable). Retroactive revisions use authorized adjustments, never silent historical invoice edits.

M089 separates pricing method, frequency, trigger and grouping: e.g. per trip / monthly / verified completion / project-wise. One agreement supports several profiles at service-line level. Fixed recurring fees and usage charges must be identifiable and not billed twice for the same obligation. Contract expiry blocks unauthorized new commitments, not completion, invoices or collection. Renewal/extension retains source version and signed evidence. Projects optional; their totals aggregate underlying source lines without duplicating revenue/cost.

## 2.2 State transitions (proposed controlled model)

| Entity | Normal transition | Exception / cancellation rule |
| --- | --- | --- |
| Enquiry | Configured M019 stages → Won/Lost | Required stage fields and lost reason; reopen with history. |
| Quotation | Draft → Sent → Accepted → Partially/Fully Converted | Revised version, rejected, expired; accepted version retained. |
| Contract | Draft → Review → Active → Expired/Closed | Hold, amend, renew, terminate; outstanding work remains accessible. |
| Project | Planned → Active → Completed → Closed | Hold/resume; closure requires disposition of work. |
| SO | Draft → Confirmed → Partly/Fully Allocated → Operationally Complete | Cancel unexecuted remainder; billing status separate. |
| Job/service | Draft → Confirmed → Assigned → In Progress → Partly/ Fully Completed | Hold/cancel unperformed scope; verified completion corrected through adjustment; recurring job can remain Active. |
| PO | Draft → Issued → Accepted → Partially/Fully Fulfilled | Reject/amend/cancel balance; invoice status separate. |
| Trip | Planned → Allocated → Dispatched → Delivered → Verified Complete | Delay, partial delivery, replacement or cancellation with reason. |
| PL/GRN | Draft/Imported → Compared → Verified → Posted | Partial receipt, variance review, linked correction; PL never posts stock. |
| Request/release/POD | Draft → Reserved → Released → Dispatched → Delivered → Reconciled | Partial, cancelled remainder, returned, in transit or loss; reservation and movement distinct. |
| Billing charge | Calculated → Eligible → Draft-reserved → Partly/Fully Invoiced | Release reservation on cancelled draft; reversal per policy. |
| Exception | Open → Assigned → Investigating → Resolution Approved → Closed | Reopen with new evidence; no silent deletion. |

All transitions are authorized server-side, record actor/time/reason and validate current version. Sensitive approvals apply only to configured material events, not every routine entry. No arbitrary editable status master for job, stock or posted documents.

# 3. Warehouse and import specifications

## Inbound and identity

Customer sends PL; AENIX records expected product lines and shipment context (ASN, BOE, BL, container/seal where applicable). On confirmed valid inbound import create missing customer+SKU master atomically; existing SKU reused, conflicting attributes surfaced, no name-only match. M053 product identity includes owner and SKU, tracking flags, UOM conversion M055; actual lot/expiry/serial belongs to movements. Vendor/operator GRN records physical receipt independently, including good/damaged, batch, expiry and actual UOM. Allocate receipt rows against PL lines; cumulative comparisons use normalized base quantity. One PL may have multiple GRNs and vice versa where approved. Goods without PL are held/exception until authorized identification and matching. For unexpected actual SKU, verify identity and owner before creating/releasing stock. Do not net shortage and overage across SKUs. Keep pending receipt distinct from confirmed shortage or confirmed loss. Verified receipt posts one physical movement; customer-facing AENIX GRN is an output, never a second receipt. Warehouse facility owner, operator and inventory owner are distinct.

## Outbound and reservations

Eligible physical stock excludes held, damaged, quarantine, expired and other restricted conditions. Available = eligible physical stock − active unconsumed reservations. Reserve transactionally by owner, warehouse, SKU, lot and location when enabled; never allow negative physical or available stock. Customer request does not itself deduct stock. AENIX sends approved release instruction to vendor/internal operator, supporting partial fulfillment. Recommended physical event is verified dispatch, with POD confirming delivery; if dispatch is unavailable, verified POD may record dispatch/delivery together under STOCK-001. Event identities prevent double movement. A POD shortfall requires evidence: not dispatched (still in warehouse), dispatched but not delivered (in transit), return, damage or loss. Never auto-restock merely from a smaller POD. Returns become available only after verified receipt and acceptable condition. Transfers use linked source dispatch and destination receipt. Stock count is a snapshot with reconciled concurrent movements; authorized adjustment records delta and source, not a direct balance overwrite.

## Worked reconciliation (illustrative units, one common UOM)

| SKU | Expected PL | Actual GRN | Good received | Damaged | Short / excess |
| --- | --- | --- | --- | --- | --- |
| P001 | 100 | 95 | 90 | 5 | 5 short |
| P002 | 50 | 50 | 50 | 0 | matched |
| P003 | 200 | 210 | 210 | 0 | 10 excess |
| P004 | 80 | 0 | 0 | 0 | 80 missing |
| Total | 430 | 355 | 350 | 5 | 85 shortage; 10 excess |

If extra 10 held pending disposition and 5 damaged quarantined, physical = 355, eligible = 340. Customer requests 40 P001, 20 P002, 100 P003 (160). Vendor delivers 38, 20, 100 (158). Assume two were never dispatched and remain reserved: physical 197; held 15; reserved 2; available 180. If all 160 actually dispatched, warehouse physical would instead be 195 and 2 in transit, pending resolution. This example demonstrates why dispatch evidence is essential.

## Import component (OP010.03/.05/.11/.16; M085)

Accept Excel/CSV, paste grid and manual entry through same validation pipeline. Identify party, document type, source file/sheet/header, mapping version and source document reference. Show mapping, normalized preview, row number, existing/new SKU, error and warning count; user confirms valid import. Preserve raw file and hash, mapping, source row and import batch. Use text handling for SKU/barcode leading zeros; explicit date/decimal format and UOM conversion. No macros or executable file content; safe limits and scoped access. Validate required columns, unknown SKU (outbound rejected), wrong owner, duplicates, invalid qty/date, batch/expiry requirements. Proposed default: all-or-nothing confirmation per document; partial acceptance only if explicitly enabled with clear accepted/rejected rows and no movement yet. Re-upload exact file/source ref returns existing batch or flags conflict; changed source requires version/amendment. Large imports use staging and bounded batches with progress and row-level error export; final business confirmation atomic or explicitly recoverable. Import is not verification or stock posting. All manual and bulk paths enforce identical rules.

# 4. Costing, billing and accounting boundary

Estimated cost comes from quotation/service, committed cost from PO or resource plan, completed actual from verified fulfillment/usage, invoiced cost from matched PINV. Show stage values separately; do not add all four. Each vendor completion immediately produces a linked completed-uninvoiced operational amount; the matched vendor invoice clears that amount for reporting, with variance separately shown. If outsourced cost agreed AED 1,400 and verified actual AED 1,550, record AED 150 variance with evidence; approve/reject under M078. Own resources record direct trip/warehouse expenses and allocated salary, rent, depreciation, maintenance or other source costs. Internal performance cost must reconcile to already posted expense sources; allocating cost does not duplicate company GL expense. Hybrid job combines internal and vendor components exactly once. Actual contribution = eligible earned service revenue minus verified vendor and internal costs, excluding recoverable VAT and using consistent base currency. Show estimated vs actual and recognized GL separately; nonrecoverable tax and allocation policies under FIN-001.

Billing charge carries source event/obligation, customer, contract/project/job/service, quantity/UOM or period, effective rate, currency, tax profile, trigger, grouping, calculated amount, draft reservation and posted allocation. Eligible unbilled quantity = eligible quantity less posted allocations less active draft reservations (with approved corrections). Period charges use nonoverlapping intervals per charge obligation and pricing dimension. Generate preview first; reserve selected charges atomically when creating draft; release reservation on cancellation. Accounts owns invoice numbering/posting, VAT and settlement; invoice preview shows compatible customer, currency, addresses, terms and source allocations. One invoice may span multiple jobs/SOs only under confirmed FLOW-002 and customer rules. Prevent duplicate fixed/usage charges, overlapping periods, or invoicing beyond completion/approved milestone. Storage billing uses actual billable occupancy (pallet-days, CBM-days, area or agreed fixed charge), rate segments, free days and minimums; separate vendor cycle and customer cycle.

| Event | Operations effect | GL boundary |
| --- | --- | --- |
| ENQ / QTN / SO / contract / job / PO | Pipeline, agreement, commitment | No posting solely on creation or confirmation. |
| PL / customer-owned GRN / release / POD | Expected or physical stock | No product-value GL posting for customer-owned stock. |
| Verified vendor completion | Actual cost, completed-uninvoiced obligation | Accrual if approved recognition rules met. |
| Own resource completion | Actual direct/allocated cost | Expense posted at authoritative source; allocation not duplicate GL. |
| Earned service / period milestone | Eligible earned/billable charge | Revenue recognition according to contract and approved FIN-001. |
| Sales invoice / PINV | Source allocations and posted status | AR/AP, VAT, accrued/unbilled clearing; avoid duplicate revenue/cost. |
| Receipts / payments / advances | Read-only linked settlement balances | Accounts posts and allocates; advance not earned revenue by default. |
| Loss claim / correction | Linked case, disposition | Conditional adjustment only under approved rules. |

Illustrative net-of-tax example (not approved posting instructions): earned revenue AED 5,000, verified vendor cost AED 3,650, gross contribution AED 1,350. If recognized at completion, debit direct cost/credit accrued vendor cost 3,650 and debit unbilled asset/credit revenue 5,000. When invoice posts, debit receivable/credit unbilled asset 5,000; vendor invoice debit accrued cost/credit payable 3,650. Receipt/payment settles respective control balance. Actual classification, date-of-supply VAT, advance treatment, principal/agent gross/net revenue, recognition timing, matching and reversals are FIN-001 decisions. Mandatory VAT profile distinguishes legal treatment, rate and calculation basis (cost/profit/total); no arbitrary margin-based tax entitlement. VAT and inclusive/exclusive formulas follow approved finance fixtures.

# 5. Common controls and implementation interfaces

- Security: authenticate and authorize each action, resource, party, state, file and export; roles M076/M077, thresholds M078. Customer only sees own authorized jobs/stock/documents/invoices; vendor only assigned PO/jobs/release/GRN/POD and own statements. No customer margin or other-party details. Sensitive banking and audit values masked. Portal submissions are source evidence, not automatic approval.
- Audit: immutable business event with entity/ID, version, source, action, actor, UTC time, reason, changed fields (masked), reviewer, correlation ID and import batch. Separate security and operational logs. A correction references original; no destructive editing of posted records. Notifications M083/M084 via outbox with deduplication and retry; failures not business rollback after commit.
- Data and API: backend owns canonical versioned OpenAPI and server calculations. Model source links, line allocations, document revisions, movement/reservation ledger, charge ledger, cost event and exception separately. Use transactions and unique idempotency keys for conversion, posting, reservation, imports, invoices and completion. Use concurrency version checks and bounded server pagination. Do not infer endpoint paths, data types or schema names from this FSD; reconcile FE-CON-001 and handoff before implementation.
- Engineering: DEC-016 same production-grade source and exact tested release/migration artifacts in development and live; environment-specific appsettings/configuration only. Every DB schema/programmable/versioned data change via immutable SQL migration scripts and standalone Migrator, never startup auto-migration. Preserve DEC-013 backend direct-main and separate frontend workflow. Routine approved dev infrastructure not a blanket blocker; verify target and evidence; no implicit live release.


# 6. Detailed operations screen specifications

Each view has an inherited field convention (section 1), its source purpose, specific fields, primary actions, validation and an acceptance check. Lists, filters, tabs and guided steps share authoritative records. All states and detailed design rules remain proposed unless explicitly owner-confirmed.


## OP001 – My Work

Master dependencies: M004, M076–M078, M083–M084. Common M076–M084 controls apply as relevant.


### OP001.01 – My Tasks

**Purpose:** Assigned and overdue activities; direct link to source.

**Fields:** Assigned user, due date, priority, source type/no., next action, status.

**Actions:** Open source; complete or reassign task.

**Validation / automatic behavior:** Completion of task never completes source document; reassignment permission.

**Acceptance:** Only scoped tasks shown; source state reflected after refresh.


### OP001.02 – Follow-ups

**Purpose:** Due, upcoming and overdue customer activities.

**Fields:** Customer, enquiry, activity type, due time, owner, next activity.

**Actions:** Log outcome; reschedule; create follow-up.

**Validation / automatic behavior:** Due/overdue computed from local business time; retain earlier activity.

**Acceptance:** Overdue activity disappears from pending only after completion or valid reschedule.


### OP001.03 – Pending Approvals

**Purpose:** Role-scoped queue for applicable review decisions.

**Fields:** Review type, requester, source version, submitted time, reason.

**Actions:** Open; approve; return; reject.

**Validation / automatic behavior:** M078 authority and current version checked; no self-approval where configured.

**Acceptance:** Stale approval cannot approve revised record.


### OP001.04 – Pending Documents

**Purpose:** Stage-specific missing or expiring evidence.

**Fields:** Party, job, document type, required stage, expiry, verification status.

**Actions:** Open checklist; upload; verify if permitted.

**Validation / automatic behavior:** Scoped attachments; mandatory rules applied only at relevant stage.

**Acceptance:** Expired mandatory evidence is flagged at next applicable gate.


### OP001.05 – Notifications

**Purpose:** Event messages linked to source records.

**Fields:** Event, recipient, read status, source link, timestamp.

**Actions:** Open; mark read; mark all read.

**Validation / automatic behavior:** Recipient scope; retries deduplicated.

**Acceptance:** Repeated notification delivery does not duplicate visible message.


## OP002 – Enquiries

Master dependencies: M011, M019–M023, M028–M030. Common M076–M084 controls apply as relevant.


### OP002.01 – Enquiry List

**Purpose:** Search, filter, assign and review enquiries.

**Fields:** Enquiry no., customer/contact, requirement, source, stage, owner, next action, last modified.

**Actions:** Search; filter; create; assign.

**Validation / automatic behavior:** List and board share same records; scoped by owner/role.

**Acceptance:** Moving board card changes list status.


### OP002.02 – Enquiry Pipeline – Kanban

**Purpose:** Configurable stages; drag/move subject to validation.

**Fields:** Pipeline, stage, order, probability, card owner, due activity.

**Actions:** Move card; open; mark won/lost.

**Validation / automatic behavior:** Validate M019 transitions and stage required fields; lost reason.

**Acceptance:** Invalid move leaves prior stage unchanged.


### OP002.03 – New / Edit Enquiry

**Purpose:** Customer or quick-create, requirement, services, source and owner.

**Fields:** Customer or prospect contact, phone/email, requirement, source/type, service/package, owner, next follow-up; optional shipment details.

**Actions:** Save draft; save and create quotation; quick-create party.

**Validation / automatic behavior:** At least contact/party and requirement; deduplicate; valid owner.

**Acceptance:** New prospect can be saved without full customer master; commercial conversion requires valid customer.


### OP002.04 – Enquiry Details

**Purpose:** Customer context, status, linked quotation and activity.

**Fields:** Enquiry summary, related quotation versions, stage history, notes, documents.

**Actions:** Edit; convert; close; open related record.

**Validation / automatic behavior:** Won/lost history preserved; no duplicate conversion on retry.

**Acceptance:** Existing quotation link visible after conversion.


### OP002.05 – Activities & Follow-ups

**Purpose:** Call, email, meeting, next action and history.

**Fields:** Activity type, date/time, outcome, notes, next due, owner.

**Actions:** Add call/meeting/email; complete; schedule.

**Validation / automatic behavior:** Append historical activities; avoid replacing prior outcomes.

**Acceptance:** Completed activity and next activity remain distinct.


## OP003 – Quotations

Master dependencies: M024–M027, M029–M032, M059–M064, M073. Common M076–M084 controls apply as relevant.


### OP003.01 – Quotation List

**Purpose:** Status, customer, validity, value and follow-up.

**Fields:** QTN no., customer, revision, date, validity, net/tax/total, status.

**Actions:** Filter; create; open; duplicate.

**Validation / automatic behavior:** Current revision distinguished; expired proposals identified.

**Acceptance:** Expired quotation cannot be silently accepted at old rates.


### OP003.02 – Create / Edit Quotation

**Purpose:** Add service/package; load applicable rates, VAT, terms and documents.

**Fields:** Customer, source, currency, validity, service/package lines, qty/UOM, cost, selling rate, discounts, VAT profile, terms, address.

**Actions:** Add lines; load rates; save; send preview.

**Validation / automatic behavior:** Server totals; valid tax profile; approved overrides; terms/rates snapshotted.

**Acceptance:** Package expands into traceable lines; manual rate change audited.


### OP003.03 – Quotation Details

**Purpose:** Commercial lines, acceptance and linked source; protect internal margin.

**Fields:** Version, source ENQ, customer acceptance, line totals, conversion balances.

**Actions:** Accept/reject; convert selected lines; create contract.

**Validation / automatic behavior:** Accepted revision immutable; quantities not over-converted.

**Acceptance:** Retry conversion returns linked SO, not another SO.


### OP003.04 – Quotation Revision History

**Purpose:** Versions, reasons and customer acceptance reference.

**Fields:** Revision no., original version, actor, date, reason, old/new lines.

**Actions:** Revise; compare; open prior version.

**Validation / automatic behavior:** Sent/accepted records not silently overwritten.

**Acceptance:** Customer acceptance tied to exact version.


### OP003.05 – Quotation Preview & Print

**Purpose:** Customer-facing PDF/email without internal costs.

**Fields:** Customer name/address, service lines, rates, tax, terms, validity, brand.

**Actions:** Preview; print PDF; email.

**Validation / automatic behavior:** No internal cost/margin in PDF, email, export or portal payload.

**Acceptance:** Customer document contains only authorized commercial fields.


## OP004 – Customer Contracts

Master dependencies: M024, M029–M036, M086–M089. Common M076–M084 controls apply as relevant.


### OP004.01 – Contract List

**Purpose:** Customer, validity, status, owner and renewal filter.

**Fields:** Contract no., customer, type, validity, status, owner, next renewal.

**Actions:** Search; filter; create; open.

**Validation / automatic behavior:** Expired contract highlighted; not deleted.

**Acceptance:** Expired agreement remains searchable for billing.


### OP004.02 – Create / Edit Contract

**Purpose:** Dates, terms, service lines, currency and billing rules.

**Fields:** Customer, type, dates, currency, terms, service/package lines, rates, UOM, billing profile, commitments, signed evidence.

**Actions:** Save; submit/activate; add service.

**Validation / automatic behavior:** Dates valid; customer acceptance evidence; per-line rates/billing; no conflicting effective terms.

**Acceptance:** One agreement supports monthly storage and per-job clearance.


### OP004.03 – Contract Overview

**Purpose:** Agreement summary, status and next actions.

**Fields:** Contract version, dates, owner, projects, jobs, billing summary, next action.

**Actions:** Create job/SO; prepare billing; amend; close.

**Validation / automatic behavior:** Source references scoped; expiry prevents unauthorized new work, not settlement.

**Acceptance:** Expired contract can still open existing jobs.


### OP004.04 – Contract Services & Rates

**Purpose:** Agreed service rates, effective periods, billing profiles and commitments.

**Fields:** Service, price basis, rate, currency, minimum/free days, effective dates, M089 profile, usage limit.

**Actions:** Add rate; preview applicability; open amendment.

**Validation / automatic behavior:** No overlapping versions for same conditions; distinguish fixed and usage charges.

**Acceptance:** New service picks approved applicable rate, older snapshots unchanged.


### OP004.05 – Contract Amendments

**Purpose:** Versioned changes with effective dates and evidence.

**Fields:** Amendment no., type, service, previous/new value, effective dates, reason, approval, signed file.

**Actions:** Draft; submit; approve; compare.

**Validation / automatic behavior:** No silent overwrite; retroactive change requires explicit adjustment.

**Acceptance:** Mid-period rate change splits usage calculation.


### OP004.06 – Contract Renewal / Extension

**Purpose:** New validity or renewal terms; preserve history.

**Fields:** Renewal/extension dates, proposed rates/terms, notice date, evidence.

**Actions:** Renew; extend; decline; set reminder.

**Validation / automatic behavior:** Preserve original version; no gap/overlap ambiguity; no auto-renew absent agreement.

**Acceptance:** Renewed contract retains previous job references.


### OP004.07 – Contract Jobs & Projects

**Purpose:** Related jobs, projects and service consumption.

**Fields:** Project/job no., service, dates, execution/consumption, remaining commitment.

**Actions:** Create linked job; open project; filter.

**Validation / automatic behavior:** Customer consistency; valid authorization; source allocation limits.

**Acceptance:** Job inherits correct customer and contract.


### OP004.08 – Contract Billing History

**Purpose:** Billed and unbilled charges and invoice links.

**Fields:** Charge ID, period, service, billable/invoiced quantity, invoice no., unbilled balance.

**Actions:** Prepare billing; open invoice.

**Validation / automatic behavior:** Read from common charge ledger, no new duplicate charge.

**Acceptance:** Repeated billing preview unchanged until charge posted/adjusted.


### OP004.09 – Contract Documents

**Purpose:** Signed agreement, annexures and amendments.

**Fields:** Document type, signed version, issue/expiry, file, verification.

**Actions:** Upload; verify; download; link amendment.

**Validation / automatic behavior:** Only scoped access; accepted contract evidence immutable by ordinary edit.

**Acceptance:** New attachment does not replace historical signed version.


## OP005 – Customer Projects

Master dependencies: M011, M088–M089, M069. Common M076–M084 controls apply as relevant.


### OP005.01 – Project List

**Purpose:** Customer, contract, manager and status filters.

**Fields:** Project code, customer, contract, manager, status, dates.

**Actions:** Search; create; open.

**Validation / automatic behavior:** Optional contract; party scope.

**Acceptance:** Standalone project supported.


### OP005.02 – Create / Edit Project

**Purpose:** Project reference, dates, budget and applicable contract.

**Fields:** Customer, project name/type, external ref, dates, manager, budget revenue/cost, contract if applicable.

**Actions:** Save; activate; create job.

**Validation / automatic behavior:** Same customer for contract; valid date range; no mandatory project for jobs.

**Acceptance:** Project without contract saves successfully.


### OP005.03 – Project Overview

**Purpose:** Progress, milestones and linked records.

**Fields:** Progress, jobs, dates, budget vs actual, open issues, status.

**Actions:** Open jobs; hold/resume; request closure.

**Validation / automatic behavior:** Closure checks outstanding work; no arbitrary percent as financial fact.

**Acceptance:** Progress derived from linked records or clearly manual milestone.


### OP005.04 – Project Jobs

**Purpose:** List and create related jobs.

**Fields:** Job no., SO, contract, services, owner, status.

**Actions:** Create job; link authorized existing job; open.

**Validation / automatic behavior:** Prevent cross-customer links and double counting.

**Acceptance:** Job appears once in project.


### OP005.05 – Project Cost & Profitability

**Purpose:** Revenue, vendor and internal costs, contribution.

**Fields:** Earned/estimated revenue, committed/actual/invoiced cost, internal allocation, currency.

**Actions:** Filter period; drill down; export.

**Validation / automatic behavior:** Common cost/charge sources; mark estimated values; restricted margin.

**Acceptance:** Project totals reconcile to included source lines.


### OP005.06 – Project Billing

**Purpose:** Eligible charges and linked billing workbench.

**Fields:** Billable charge, job, period, grouping, invoice status.

**Actions:** Select; open Billing Workbench.

**Validation / automatic behavior:** Same charge identities across all views.

**Acceptance:** No duplicate charge when accessed from project and job.


## OP006 – Sales Orders

Master dependencies: M011, M024, M026, M029–M032, M089. Common M076–M084 controls apply as relevant.


### OP006.01 – Sales Order List

**Purpose:** Customer, order status, execution and billing status.

**Fields:** SO no., customer, source, ordered/fulfilled/billed status, amount.

**Actions:** Create; filter; open.

**Validation / automatic behavior:** Distinct commercial, execution, billing status.

**Acceptance:** Partially billed SO remains searchable.


### OP006.02 – Create / Edit Sales Order

**Purpose:** Source, service lines, agreed prices, terms and tax.

**Fields:** Customer, source type/ref, contract/project, service lines, qty/UOM, selling rate, tax, terms, delivery/billing profile.

**Actions:** Save draft; confirm; copy accepted quote.

**Validation / automatic behavior:** Valid source; customer/contract match; price version snapshot; no over-conversion.

**Acceptance:** Direct SO can save without enquiry.


### OP006.03 – Sales Order Details

**Purpose:** Ordered, completed, invoiced and remaining quantities.

**Fields:** Line ordered/allocated/completed/invoiced/cancelled quantities, charges, linked docs.

**Actions:** Create job from selected quantity; view source.

**Validation / automatic behavior:** Remaining allocation cannot go negative; compatible UOM.

**Acceptance:** Two jobs cannot consume same quantity twice.


### OP006.04 – Sales Order Amendments

**Purpose:** Traceable additions, changes and cancellations.

**Fields:** SO revision, affected line, old/new qty/rate, reason, evidence.

**Actions:** Amend; cancel remainder; submit review.

**Validation / automatic behavior:** No silent changes to fulfilled or invoiced amounts; correction routes.

**Acceptance:** Cancel remainder leaves completed units intact.


### OP006.05 – Job & Execution Status

**Purpose:** Linked jobs and line-level execution progress.

**Fields:** Job, service line, allocated and completed qty, status.

**Actions:** Open; allocate remaining.

**Validation / automatic behavior:** Authoritative execution records; no manual fake completion.

**Acceptance:** Job completion updates SO totals once.


### OP006.06 – Advance & Billing Details

**Purpose:** Linked receipts/advances and invoice balances.

**Fields:** Order total, posted invoices, advances, allocations, currency, outstanding.

**Actions:** Open receipt action; prepare invoice; view allocations.

**Validation / automatic behavior:** Accounts owns postings; distinguish unallocated advances and invoice balance.

**Acceptance:** Advance is not revenue and does not mark unpaid invoice paid until allocated.


## OP007 – Jobs / Work Orders

Master dependencies: M029–M032, M045–M049, M073, M090–M092. Common M076–M084 controls apply as relevant.


### OP007.01 – Job List

**Purpose:** Search, filter, owner, status, customer, project and contract.

**Fields:** Job no., customer, contract/project/SO, service, owner, schedule, execution/billing status.

**Actions:** Search; filter; create; open.

**Validation / automatic behavior:** Scoped results; work order is job.

**Acceptance:** No duplicated work order entity.


### OP007.02 – Create / Edit Job

**Purpose:** Source, customer, services, execution method, schedule.

**Fields:** Customer, service source, contract/project/SO if applicable, services/packages, quantities, execution method, schedule, owner, pickup/delivery.

**Actions:** Save; confirm; allocate.

**Validation / automatic behavior:** Required pricing/source and scope; direct job policy decision; only applicable fields.

**Acceptance:** Internal transport job hides vendor-only fields.


### OP007.03 – Job Overview

**Purpose:** Progress, action queue and key commercial references.

**Fields:** Source refs, service progress, next actions, required docs, open exceptions, costs/billing summary.

**Actions:** Open section; assign; complete eligible line.

**Validation / automatic behavior:** Read from authoritative records; hide sensitive margin.

**Acceptance:** Missing required evidence appears as next action.


### OP007.04 – Job Services

**Purpose:** Independent service-line quantities, dates and completion.

**Fields:** Service line, ordered/actual qty, UOM, owner, execution mode, dates, rate snapshot, status.

**Actions:** Start; update; complete partial/full; add evidence.

**Validation / automatic behavior:** No over-completion; independent statuses; amendments for extras.

**Acceptance:** One completed line billable while others active.


### OP007.05 – Vendor Assignment & Cost

**Purpose:** Vendor rates, committed/actual costs and PO links.

**Fields:** Vendor, service line, rate/qty, PO, estimated/committed/completed/invoiced cost, variance.

**Actions:** Assign; confirm PO; revise cost; view fulfillment.

**Validation / automatic behavior:** No internal-only PO; scoped vendor capability; material variance review.

**Acceptance:** Retry assignment does not duplicate PO.


### OP007.06 – Fleet & Trip Details

**Purpose:** Vehicle/driver assignment and trip links where relevant.

**Fields:** Trip ref, vehicle, driver, pickup/delivery, status, expense summary.

**Actions:** Allocate; create trip; open dispatch.

**Validation / automatic behavior:** Resource conflict check; trip link to line.

**Acceptance:** Own vehicle creates trip without vendor PO.


### OP007.07 – Warehouse Transactions

**Purpose:** Inbound, outbound and stock context where relevant.

**Fields:** Warehouse, owner, inbound/outbound refs, stock summary, pending verification.

**Actions:** Open/create PL or release; view ledger.

**Validation / automatic behavior:** Same warehouse records as OP010; no separate stock ledger.

**Acceptance:** GRN from job and warehouse posts once.


### OP007.08 – Job Documents

**Purpose:** Service-derived checklist, upload and verification.

**Fields:** Service, document type, required stage, provider, attachment, expiry, verification.

**Actions:** Upload; reuse valid document; verify.

**Validation / automatic behavior:** Snapshot service mapping; scope by service/party; enforce gate.

**Acceptance:** Package shared document satisfies multiple lines only when valid.


### OP007.09 – Additional Services & Charges

**Purpose:** Approved billable extras and cost revisions.

**Fields:** Extra service/charge, quantity, rate, cost, source, customer approval, reason.

**Actions:** Add extra; amend order/PO; review.

**Validation / automatic behavior:** Billable extras authorized; cost and selling changes audited.

**Acceptance:** Unauthorized extra not invoiceable.


### OP007.10 – Job Completion

**Purpose:** Verify evidence, quantity, actual cost and billing eligibility.

**Fields:** Completed quantity, completion time, evidence, vendor/internal actual cost, variance, billing eligibility.

**Actions:** Verify; complete line/job; correct via controlled action.

**Validation / automatic behavior:** Required documents, cost evidence and state validated; idempotent completion.

**Acceptance:** Completion creates completed uninvoiced vendor amount and eligible charge only once.


### OP007.11 – Job Billing & Accounts

**Purpose:** Invoiceable lines, invoices, accrual/settlement links.

**Fields:** Charge, invoice, accrual ref, vendor invoice, receipts/payment links, balances.

**Actions:** Prepare billing; open Accounts record.

**Validation / automatic behavior:** No direct GL editing; distinguish earned, billed, paid.

**Acceptance:** Partial invoice preserves remaining billable amount.


### OP007.12 – Job Profitability

**Purpose:** Estimated, committed, completed and invoiced costs; margin.

**Fields:** Estimated revenue/cost, committed cost, verified actual, final invoiced, internal cost, contribution.

**Actions:** Compare; drill down; filter.

**Validation / automatic behavior:** No double count between actual and invoiced; currency conversion snapshot.

**Acceptance:** Final vendor variance updates margin once.


### OP007.13 – Job Activity & Audit History

**Purpose:** Events, revisions, actor, time and reason.

**Fields:** Event, actor, UTC time, action, source version, old/new, reason.

**Actions:** Filter; open source; export if allowed.

**Validation / automatic behavior:** Append-only; mask sensitive data.

**Acceptance:** Correction visible with original retained.


## OP008 – Purchase Orders

Master dependencies: M013, M024, M032, M078, M090. Common M076–M084 controls apply as relevant.


### OP008.01 – Purchase Order List

**Purpose:** Vendor, job, status and outstanding commitments.

**Fields:** PO no., vendor, job, date, committed value, fulfillment/invoice status.

**Actions:** Create; filter; open.

**Validation / automatic behavior:** Scoped vendor; open commitments accurate.

**Acceptance:** Partially fulfilled PO remains open.


### OP008.02 – Create / Edit Purchase Order

**Purpose:** From vendor assignment or authorized direct procurement.

**Fields:** Vendor, job/service source, qty/UOM, rate, currency, terms, schedule, evidence required.

**Actions:** Prepare; issue; save.

**Validation / automatic behavior:** Confirmed assignment or authorized direct procurement; source idempotency.

**Acceptance:** Internal job alone cannot generate vendor PO.


### OP008.03 – Purchase Order Details

**Purpose:** Agreed rate, service quantity and source links.

**Fields:** PO lines, agreed amount, tax configuration, versions, fulfillment and invoice balances.

**Actions:** Print/send; open evidence; amend.

**Validation / automatic behavior:** Vendor print excludes customer price/profit.

**Acceptance:** Vendor sees only own PO.


### OP008.04 – Vendor Acceptance

**Purpose:** Accept/reject and record vendor response.

**Fields:** Vendor response, contact, date, accepted/rejected quantities, remarks.

**Actions:** Accept; reject; record response.

**Validation / automatic behavior:** Authorized named contact; version-specific acceptance.

**Acceptance:** Revised PO needs applicable renewed acceptance.


### OP008.05 – Purchase Order Amendment

**Purpose:** Versioned rate, quantity or vendor change.

**Fields:** Version, affected lines, qty/rate/vendor, reason, evidence.

**Actions:** Amend; cancel balance; approve.

**Validation / automatic behavior:** Preserve fulfilled obligations; no overwrite of issued version.

**Acceptance:** Vendor replacement retains previous cost and cancellation history.


### OP008.06 – Service Fulfillment

**Purpose:** Verify service evidence, actual quantity and cost.

**Fields:** PO line, completed qty/date, GRN/POD/service evidence, verified actual cost.

**Actions:** Verify; accept partial; log variance.

**Validation / automatic behavior:** Actual service event unique; amount above approval threshold held for review.

**Acceptance:** Partial completion creates only corresponding completed cost.


### OP008.07 – Vendor Invoice Matching

**Purpose:** Compare PO, fulfillment and invoice; route variance.

**Fields:** PO line, fulfillment, supplier invoice line, qty/rate/tax/value variance.

**Actions:** Match; resolve; return; prepare PINV.

**Validation / automatic behavior:** No duplicate supplier invoice; tolerance decision; no unapproved variance posting.

**Acceptance:** Invoice 1,550 vs PO 1,400 shows 150 variance.


### OP008.08 – Vendor Cost & Payment Status

**Purpose:** Completed uninvoiced, posted payable and settlement links.

**Fields:** Committed, completed uninvoiced, posted payable, advance, payment, currency.

**Actions:** Drill to completion/PINV/payment.

**Validation / automatic behavior:** Separate commitment from payable; no sum of duplicate stages.

**Acceptance:** Invoice clears matching completed uninvoiced balance.


## OP009 – Fleet Management

Master dependencies: M037–M046, M072, M090–M095. Common M076–M084 controls apply as relevant.


### OP009.01 – Fleet Overview

**Purpose:** Available vehicles, active trips and maintenance queue.

**Fields:** Vehicle status, trip count, maintenance due, driver availability, compliance.

**Actions:** Open trip; allocate; schedule maintenance.

**Validation / automatic behavior:** Availability derived from bookings/downtime.

**Acceptance:** Vehicle in maintenance not shown available.


### OP009.02 – Trip List

**Purpose:** Job, vehicle, driver, schedule and status.

**Fields:** Trip no., job, vehicle, driver, route, schedule, status.

**Actions:** Create; search; open.

**Validation / automatic behavior:** Party/job scope; multiple trip legs as appropriate.

**Acceptance:** Trip history visible after completion.


### OP009.03 – Create / Edit Trip

**Purpose:** Route, cargo, times, job and resource references.

**Fields:** Job/service, mode, vehicle/driver, pickup/delivery, cargo, planned dates, route.

**Actions:** Save; schedule; assign.

**Validation / automatic behavior:** Valid resource type/capacity; no conflicting booking; job authorization.

**Acceptance:** Invalid arrival before departure rejected.


### OP009.04 – Vehicle & Driver Allocation

**Purpose:** Availability, overlapping bookings and compliance.

**Fields:** Vehicle, driver, availability window, capacity, ownership, licence/registration status.

**Actions:** Allocate; replace; release.

**Validation / automatic behavior:** Server overlap check; compliance policy; audit replacements.

**Acceptance:** Concurrent assignment cannot double-book resource.


### OP009.05 – Dispatch & Trip Tracking

**Purpose:** Planned/actual timestamps and delivery progress.

**Fields:** Trip, planned/actual dispatch, location/status, arrival, delay reason.

**Actions:** Dispatch; update; record arrival.

**Validation / automatic behavior:** Valid state transition; dispatch evidence; no fabricated tracking.

**Acceptance:** Repeat dispatch does not duplicate event.


### OP009.06 – Trip Expenses

**Purpose:** Quick entry of direct costs and receipts.

**Fields:** Trip, expense type, date, amount, currency, payee, receipt, source transaction.

**Actions:** Add; submit; approve; link expense voucher.

**Validation / automatic behavior:** Duplicate receipt/source check; accounting owns posting.

**Acceptance:** Existing GL expense allocated, not posted again.


### OP009.07 – Fuel & Mileage Entry

**Purpose:** Fuel, odometer and distance.

**Fields:** Odometer start/end, fuel quantity/UOM, price, receipt, date.

**Actions:** Record fuel; calculate distance.

**Validation / automatic behavior:** Nonnegative distance; consistent odometer; conversion.

**Acceptance:** Invalid closing odometer flagged.


### OP009.08 – Toll / Salik & Parking Entry

**Purpose:** Trip-related toll and parking costs.

**Fields:** Trip, toll/parking type, date, amount, reference, evidence.

**Actions:** Add or import expense.

**Validation / automatic behavior:** Unique external reference where present.

**Acceptance:** Duplicate toll import detected.


### OP009.09 – Driver Allowances

**Purpose:** Applicable allowance and source evidence.

**Fields:** Driver, trip, allowance type, units, amount, approval.

**Actions:** Record; submit; link payable/expense.

**Validation / automatic behavior:** No duplication with payroll or expense claim.

**Acceptance:** Same allowance cannot be reimbursed twice.


### OP009.10 – Trip Completion & POD

**Purpose:** Delivery evidence and verified cost.

**Fields:** Delivery quantities, POD, actual times, mileage, expenses, exceptions.

**Actions:** Complete trip; verify evidence; send to job.

**Validation / automatic behavior:** Completion requires applicable evidence; partial delivery remains open or exception.

**Acceptance:** Trip completion updates service progress once.


### OP009.11 – Maintenance Register

**Purpose:** Repair/service history, cost and vehicle link.

**Fields:** Vehicle, maintenance type, date, provider, meter, expense, status.

**Actions:** Create work record; close; link expense.

**Validation / automatic behavior:** External service PO if required; vehicle downtime and costs linked.

**Acceptance:** Maintenance closure releases vehicle only if safe/available.


### OP009.12 – Maintenance Scheduling

**Purpose:** Due date or mileage-based service.

**Fields:** Vehicle, service interval, last service, next due date/km, downtime.

**Actions:** Schedule; reschedule; alert.

**Validation / automatic behavior:** Valid interval; conflict check.

**Acceptance:** Due maintenance creates scoped reminder.


### OP009.13 – Vehicle Availability Calendar

**Purpose:** Allocation and downtime view.

**Fields:** Vehicle/driver, bookings, downtime, period.

**Actions:** Filter; open; allocate slot.

**Validation / automatic behavior:** Derived availability; server validates booking even if screen stale.

**Acceptance:** Two users cannot allocate same vehicle overlap.


### OP009.14 – Vehicle Document Expiry

**Purpose:** Registration, insurance, permit reminders.

**Fields:** Vehicle/driver, document type, number, expiry, verification.

**Actions:** Upload; renew; filter expiring.

**Validation / automatic behavior:** M072 compliance rules; expiry status not editable as free text.

**Acceptance:** Expired licence flagged before dispatch.


## OP010 – Warehouse Management

Master dependencies: M033–M034, M049–M058, M072–M074, M085, M089, M095. Common M076–M084 controls apply as relevant.


### OP010.01 – Inbound Register

**Purpose:** Expected and received shipments, verification status.

**Fields:** PL/GRN no., customer, warehouse, job, shipment, expected/received status.

**Actions:** Create PL; receive; open reconciliation.

**Validation / automatic behavior:** Scope by owner and warehouse.

**Acceptance:** Partial receipt remains visible as pending.


### OP010.02 – Customer Product List (PL)

**Purpose:** Customer expected items; no stock movement.

**Fields:** Customer, job, warehouse, external ref, arrival date, shipment refs, SKU, description, qty/UOM, batch/expiry if applicable.

**Actions:** Save/import; send instruction; amend expectation.

**Validation / automatic behavior:** PL no stock movement; new products only valid identity; no duplicate source.

**Acceptance:** 430 expected units do not increase on-hand.


### OP010.03 – Product List Excel Import

**Purpose:** Map, validate, auto-create eligible new customer SKUs on confirm.

**Fields:** File, sheet, mapping profile/version, preview rows, new SKU list, errors.

**Actions:** Map; validate; confirm; download errors.

**Validation / automatic behavior:** Customer+SKU uniqueness; preserve zeros; no partial silent import.

**Acceptance:** Retry creates neither extra product nor PL.


### OP010.04 – Internal / Vendor GRN

**Purpose:** Actual receipt from own staff or warehouse vendor.

**Fields:** PL allocation, operator, vendor/internal GRN ref, receipt date, SKU, qty/UOM, good/damaged, batch/expiry, evidence.

**Actions:** Record/import; compare; submit verification.

**Validation / automatic behavior:** Retain original source; actual quantity independent of expected.

**Acceptance:** Multiple GRNs against one PL supported.


### OP010.05 – GRN Excel Import

**Purpose:** Use reusable mapping and retain original evidence.

**Fields:** Vendor/operator file, mapping version, GRN ref, normalized rows, errors.

**Actions:** Validate; confirm staging; compare.

**Validation / automatic behavior:** No stock on import; duplicate document identity; scoped batch.

**Acceptance:** Import replay cannot add receipt.


### OP010.06 – PL vs GRN Reconciliation

**Purpose:** Compare expected/actual quantities, condition, batch and UOM.

**Fields:** PL/GRN line allocation, expected/received, pending/short/excess/damaged, lot/UOM.

**Actions:** Compare; accept matching; investigate; assign exceptions.

**Validation / automatic behavior:** Cumulative receipt; compare normalized quantities; no netting shortage/excess.

**Acceptance:** 85 shortage and 10 excess remain distinct.


### OP010.07 – Goods Verification & Putaway

**Purpose:** Verify physical stock, allocate location and condition.

**Fields:** Receipt event, verified physical qty, condition, owner, location/bin if enabled, verifier.

**Actions:** Verify; putaway; post; correct.

**Validation / automatic behavior:** Atomic ledger posting; quarantined/held excluded; one movement per source allocation.

**Acceptance:** Repeated verify posts zero additional stock.


### OP010.08 – AENIX Customer GRN

**Purpose:** Verified receipt output; no second stock posting.

**Fields:** AENIX GRN no., source PL/vendor GRN, verified quantities, variances, branding.

**Actions:** Preview; print; send.

**Validation / automatic behavior:** Output references verified movement; no posting action.

**Acceptance:** Customer GRN generation leaves stock unchanged.


### OP010.09 – Outbound Register

**Purpose:** Requests, reservation, dispatch and POD status.

**Fields:** Request/release/dispatch/POD no., customer, warehouse, statuses, requested/fulfilled qty.

**Actions:** Create request; filter; open.

**Validation / automatic behavior:** Same request across views.

**Acceptance:** Partial delivery remains actionable.


### OP010.10 – Customer Outbound Request

**Purpose:** Customer requested items, destination and quantities.

**Fields:** Customer, warehouse, job, external ref, destination/contact, request date, SKU, qty/UOM, batch preference.

**Actions:** Save; submit; import.

**Validation / automatic behavior:** Existing customer SKU only; quantity positive; no stock deduction.

**Acceptance:** Insufficient stock identified at validation/reservation.


### OP010.11 – Outbound Request Excel Import

**Purpose:** Map, validate and preview requested stock.

**Fields:** File, mapping version, requested lines, row errors, available preview.

**Actions:** Map; validate; confirm.

**Validation / automatic behavior:** Unknown SKU not auto-created; availability rechecked at reservation.

**Acceptance:** Stale preview cannot over-reserve.


### OP010.12 – Availability & Stock Reservation

**Purpose:** Prevent over-release and concurrent double reservation.

**Fields:** Eligible on-hand, existing reservations, requested/approved qty, lot, expiry.

**Actions:** Reserve; partially approve; release reservation.

**Validation / automatic behavior:** Atomic lock/transaction; nonnegative available; condition restrictions.

**Acceptance:** Concurrent requests cannot reserve more than available.


### OP010.13 – Internal / Vendor Release Order

**Purpose:** Approved picking or vendor release instruction.

**Fields:** Approved request lines, reserved qty, vendor/internal operator, delivery instructions, required evidence.

**Actions:** Issue release; amend; cancel remainder.

**Validation / automatic behavior:** Never exceed reservation/approved qty; scoped vendor.

**Acceptance:** Vendor receives only authorized release quantities.


### OP010.14 – Picking, Packing & Dispatch

**Purpose:** Record actual dispatch and movement evidence.

**Fields:** Pick list, picked/packed qty, actual dispatch qty/time, lot, destination, evidence.

**Actions:** Pick; pack; dispatch; record exception.

**Validation / automatic behavior:** Post once at approved movement event; consume matching reservation; trace in transit.

**Acceptance:** Dispatch 40 then POD 38 does not deduct another 38.


### OP010.15 – Internal / Vendor POD

**Purpose:** Actual delivered quantity and proof from staff/vendor.

**Fields:** Release/dispatch links, POD ref, actual delivery qty/time, recipient, proof, exceptions.

**Actions:** Record; upload; submit reconciliation.

**Validation / automatic behavior:** Original evidence retained; partial POD cumulative; no duplicate movement.

**Acceptance:** Multiple PODs support partial delivery.


### OP010.16 – POD Excel Import

**Purpose:** Map and validate actual delivery rows.

**Fields:** POD file, mapping, external ref, delivered rows, errors.

**Actions:** Map; validate; import; compare.

**Validation / automatic behavior:** No automatic stock deduction on import; detect replay.

**Acceptance:** POD re-upload does not duplicate delivery.


### OP010.17 – Outbound Request vs POD Reconciliation

**Purpose:** Compare request, dispatch and delivery; log variance.

**Fields:** Requested, approved, dispatched, delivered, returned, missing, pending, lot/UOM.

**Actions:** Compare; assign exception; verify delivery.

**Validation / automatic behavior:** Distinguish not dispatched vs in transit vs loss; no automatic restock.

**Acceptance:** Two undelivered units classified according to evidence.


### OP010.18 – Customer Delivery Confirmation

**Purpose:** Verified delivery output and linked POD.

**Fields:** Customer delivery confirmation, verified POD, quantities, exceptions, date.

**Actions:** Preview; print; send.

**Validation / automatic behavior:** No additional stock movement; scoped customer output.

**Acceptance:** Output matches verified delivery.


### OP010.19 – Current Stock

**Purpose:** Physical, eligible, reserved, held and available quantities.

**Fields:** Owner, warehouse, SKU, lot, condition, physical, reserved, held, available.

**Actions:** Filter; drill; export.

**Validation / automatic behavior:** Ledger-derived; no direct balance edits.

**Acceptance:** Available = eligible physical minus active reservation.


### OP010.20 – Customer-wise Stock

**Purpose:** Owner-scoped view of same stock ledger.

**Fields:** Customer, SKU, warehouse, lot, stock measures.

**Actions:** Filter; export; open product.

**Validation / automatic behavior:** Strict customer isolation.

**Acceptance:** Same SKU for different owners never merged.


### OP010.21 – Stock Movement History

**Purpose:** Source-linked receipts, releases and adjustments.

**Fields:** Movement ID/type, source, qty/UOM, from/to, actor, time, balance.

**Actions:** Filter; drill; export.

**Validation / automatic behavior:** Immutable movement history; reversal links.

**Acceptance:** Movement totals reconcile to balance.


### OP010.22 – Batch & Expiry Details

**Purpose:** Tracked lot, expiry and location detail.

**Fields:** SKU, lot, expiry, condition, location, physical/reserved.

**Actions:** Filter; inspect eligible stock.

**Validation / automatic behavior:** Respect tracking flags and selected FEFO policy.

**Acceptance:** Expired held stock unavailable.


### OP010.23 – Reserved Stock

**Purpose:** Open release reservations and balances.

**Fields:** Reservation ID, request, lot, quantity, consumed/released, expiry/status.

**Actions:** Open; release permitted remainder.

**Validation / automatic behavior:** No release of already consumed amount.

**Acceptance:** Cancellation frees only unconsumed reservation.


### OP010.24 – Damaged / Quarantine Stock

**Purpose:** Restricted condition and disposition history.

**Fields:** Held/damaged/excess qty, condition, case, disposition.

**Actions:** Inspect; quarantine; approve release/disposal.

**Validation / automatic behavior:** Authorized evidence required; separate quantity state.

**Acceptance:** Held stock cannot be reserved.


### OP010.25 – Goods Return

**Purpose:** Verified return to stock or other disposition.

**Fields:** Original release/POD, returned qty, lot, physical receipt, condition, reason.

**Actions:** Record return; inspect; post.

**Validation / automatic behavior:** Return movement only on verified receipt; no excess return without resolution.

**Acceptance:** Rejected delivery not available until physically returned.


### OP010.26 – Warehouse Transfer

**Purpose:** Linked source and destination movements.

**Fields:** Source/destination warehouse, owner, SKU/lot, qty, dispatch/receipt evidence.

**Actions:** Reserve; dispatch transfer; receive.

**Validation / automatic behavior:** Same owner unless approved ownership transfer; linked movements; transit.

**Acceptance:** Destination not available before receipt.


### OP010.27 – Physical Stock Count

**Purpose:** Count and variance recording.

**Fields:** Count scope, snapshot time, expected/count qty, variance, counter.

**Actions:** Start count; record; recount; review.

**Validation / automatic behavior:** Control concurrent movements via snapshot/reconciliation; no auto overwrite.

**Acceptance:** Count variance goes to adjustment review.


### OP010.28 – Stock Adjustment

**Purpose:** Authorized traceable corrections, no silent balance edits.

**Fields:** Source exception/count, SKU/lot, signed qty delta, condition, reason, approval.

**Actions:** Preview; approve; post correction.

**Validation / automatic behavior:** Nonnegative stock; immutable adjustment; no unauthorized deletion.

**Acceptance:** Correction retains original movement and reference.


### OP010.29 – Warehouse Capacity & Occupancy

**Purpose:** Area, CBM and pallet usage.

**Fields:** Warehouse capacity units, occupied/available space, period, source measurements.

**Actions:** Filter; review; drill to usage.

**Validation / automatic behavior:** Do not equate SKU count with pallet or area occupancy.

**Acceptance:** Capacity measures preserve UOM.


### OP010.30 – Storage Billing Calculation

**Purpose:** Occupancy, agreed rates, free days and period splits.

**Fields:** Customer, contract/rate version, warehouse, interval, occupancy, free days, rate, minimum.

**Actions:** Calculate; preview segments; save charge draft.

**Validation / automatic behavior:** Independent billing periods, effective dates, no overlap.

**Acceptance:** Rate change on day 16 produces two segments.


### OP010.31 – Handling Charges

**Purpose:** Verified service usage and applicable rates.

**Fields:** Handling service, event, quantity/hours, UOM, rate, cost, billing profile.

**Actions:** Add verified usage; calculate charge.

**Validation / automatic behavior:** Unique source event; avoid duplicate package inclusion.

**Acceptance:** Repeated GRN cannot duplicate handling charge.


### OP010.32 – Warehouse Usage History

**Purpose:** Billable occupancy and handling evidence.

**Fields:** Daily/interval occupancy, movements, measured units, usage event, source.

**Actions:** Filter; drill; export.

**Validation / automatic behavior:** Versioned measurement rules; trace to evidence.

**Acceptance:** Billing can reproduce historical occupancy.


### OP010.33 – Billable Period Review

**Purpose:** Confirm eligible charges and prevent overlapping billing.

**Fields:** Charge period, eligible segments, exclusions, customer/vendor rates, review status.

**Actions:** Review; confirm eligible charges; send to Billing Workbench.

**Validation / automatic behavior:** No overlapping charge for same obligation; separate customer/vendor cycles.

**Acceptance:** Rerun same period creates no extra charge.


## OP011 – Billing Workbench

Master dependencies: M029–M036, M059–M064, M089. Common M076–M084 controls apply as relevant.


### OP011.01 – Unbilled Services

**Purpose:** Eligible unbilled quantities and periods.

**Fields:** Charge ID, customer, source, qty/period, amount, tax profile, unbilled balance.

**Actions:** Filter; select; open source.

**Validation / automatic behavior:** Only eligible unbilled/unreserved amounts.

**Acceptance:** Already posted charge excluded.


### OP011.02 – Job-wise Billing

**Purpose:** Filter charges by one or multiple jobs.

**Fields:** Job, service, completion date, charge balance.

**Actions:** Select one/multiple jobs; prepare.

**Validation / automatic behavior:** Same customer and compatible invoice grouping.

**Acceptance:** Multiple jobs yield linked lines, not duplicated service.


### OP011.03 – Contract & Project Billing

**Purpose:** Group eligible charges by agreement/project.

**Fields:** Contract/project, period, group profile, charges.

**Actions:** Group; select; preview.

**Validation / automatic behavior:** Respect per-service billing rules and currency.

**Acceptance:** Different contracts combined only when allowed.


### OP011.04 – Recurring Billing

**Purpose:** Billing cycle, cut-off and fixed/usage-based charges.

**Fields:** Billing cycle, cutoff, schedule, fixed/usage obligation, period, status.

**Actions:** Generate preview; review; prepare.

**Validation / automatic behavior:** Unique obligation+period; effective rates; no duplicate fixed/usage charge.

**Acceptance:** Rerun cycle idempotent.


### OP011.05 – Storage & Handling Billing

**Purpose:** Verified warehouse charges and period history.

**Fields:** Warehouse, period, occupancy/handling charge ref, source, amount.

**Actions:** Review; select; prepare invoice.

**Validation / automatic behavior:** Use OP010 charge ledger; no independent calculation copy.

**Acceptance:** Storage charges match verified period review.


### OP011.06 – Invoice Preparation

**Purpose:** Select lines, validate grouping, review tax and prepare draft.

**Fields:** Customer, currency, billing address, grouping, selected source allocations, tax, terms, draft total.

**Actions:** Preview; reserve selected charges; create/open Accounts draft.

**Validation / automatic behavior:** Atomic charge reservation; compatible tax/currency; server totals.

**Acceptance:** Two users cannot draft same billable quantity twice.


### OP011.07 – Billing History

**Purpose:** Source links, posted invoice reference and remaining quantities.

**Fields:** Draft/posted invoice, source allocations, credit/reversal links, billed/unbilled qty.

**Actions:** Open; filter; reconcile.

**Validation / automatic behavior:** Accounts posting status authoritative; cancellation releases draft reservation.

**Acceptance:** Credit note updates remaining billability only per approved policy.


## OP012 – Exceptions & Claims

Master dependencies: M057, M078–M079, M084. Common M076–M084 controls apply as relevant.


### OP012.01 – Exception Register

**Purpose:** Central queue with owner, severity, status and source.

**Fields:** Exception ID, type, source, customer/vendor, severity, owner, due date, status.

**Actions:** Assign; open; filter.

**Validation / automatic behavior:** Unique source/type/version; scoped.

**Acceptance:** Reconciliation rerun does not duplicate case.


### OP012.02 – Inbound Discrepancies

**Purpose:** PL/GRN mismatch, short/excess and damage.

**Fields:** PL/GRN line, expected/received, condition, difference, evidence.

**Actions:** Investigate; request response; link subsequent receipt.

**Validation / automatic behavior:** Pending vs confirmed shortage; preserve original comparison.

**Acceptance:** Later receipt resolves pending amount without erasing history.


### OP012.03 – Outbound Discrepancies

**Purpose:** Release/dispatch/POD mismatch.

**Fields:** Request/release/dispatch/POD, qty differences, location/condition.

**Actions:** Investigate; assign redelivery/return.

**Validation / automatic behavior:** Do not assume missing equals loss.

**Acceptance:** POD shortage remains in transit until evidence.


### OP012.04 – Missing / Lost Stock

**Purpose:** Distinguish pending receipt/delivery from confirmed loss.

**Fields:** SKU/lot, pending qty, confirmed lost qty, custody, evidence.

**Actions:** Classify; investigate; propose loss.

**Validation / automatic behavior:** Loss requires authorized disposition; no automatic financial liability.

**Acceptance:** Unreceived expected goods not deducted from existing stock.


### OP012.05 – Damaged / Excess Stock

**Purpose:** Held stock, evidence and disposition.

**Fields:** SKU, damaged/excess qty, held status, photos, customer/vendor response.

**Actions:** Review; release hold; return/dispose via adjustment.

**Validation / automatic behavior:** No unauthorized release of held stock.

**Acceptance:** Disposition changes stock through linked movement.


### OP012.06 – Vendor Cost Variances

**Purpose:** PO, completed service and invoice differences.

**Fields:** PO/fulfillment/PINV lines, committed and actual amounts, variance, reason.

**Actions:** Review; approve/reject; request corrected bill.

**Validation / automatic behavior:** No silent change of PO; finance tolerance policy.

**Acceptance:** Approved 150 delta reflected once in cost.


### OP012.07 – Vendor Claims

**Purpose:** Responsibility, evidence, proposed recovery and finance link.

**Fields:** Responsible party, case, evidence, claim amount/currency, proposed remedy.

**Actions:** Submit claim; record response; link credit/debit note.

**Validation / automatic behavior:** Responsibility established before charging; Accounts owns posting.

**Acceptance:** Claim proposal does not create payable adjustment.


### OP012.08 – Customer Complaints

**Purpose:** Customer issue, communication and corrective action.

**Fields:** Customer, job/doc, complaint, category, contact, owner, resolution target.

**Actions:** Record; assign; reply; resolve.

**Validation / automatic behavior:** Scoped communications; link existing exception where applicable.

**Acceptance:** Customer complaint linked without duplicate stock correction.


### OP012.09 – Resolution & Closure

**Purpose:** Approved decision, stock/financial correction references.

**Fields:** Resolution type, decision, evidence, reviewer, stock/financial links, closure date.

**Actions:** Approve resolution; apply linked correction; close/reopen.

**Validation / automatic behavior:** No close while mandatory actions unresolved; retry idempotent.

**Acceptance:** Case closure preserves original source and adjustment IDs.

# 7. External portals and role-based access

| Role | Primary workspaces / scope |
| --- | --- |
| Sales | My Work, Enquiries, Quotations, Contracts, Projects, SO; margin only if permitted |
| Operations | My Work, SO, Jobs, PO, Fleet, Warehouse, Exceptions |
| Warehouse | My Work, Warehouse, scoped Exceptions; assigned warehouse and customer scope |
| Fleet | My Work, Jobs, Fleet; allocated trips and resources |
| Finance | My Work, Billing, PO matching, Accounts; controlled financial posting |
| Management | Dashboard and authorized operational/financial reports |

Roles are examples, not final access policy. Menus are not security boundaries; SEC-001 must specify resource/action/party/state matrix. Portal identity is a named authorized contact; uploads are evidence and requests, not permission to post stock, confirm costs or post accounts.

| Portal / view | Fields and actions | Access / validation |
| --- | --- | --- |
| Customer: Dashboard | Own jobs, pending documents, stock and invoices; open source | Own authorized customer only |
| Customer: New Service Request | Service/package, requirement, contact, dates; submit | Creates enquiry or request, not confirmed job |
| Customer: Quotations | Own issued version, terms, totals; accept/reject | Acceptance exact version; no internal margin |
| Customer: Contracts | Own active agreement, rates as authorized, validity | Signed terms and version; no internal cost |
| Customer: My Jobs | Status, dates, evidence, service progress | Own customer; selected external statuses |
| Customer: Upload Product List | File/manual grid, shipment, SKU, qty; submit | Own customer and authorized warehouse; staging only |
| Customer: My Stock | Own SKU/lot/available stock; export | Owner scope; no other customer stock |
| Customer: Release Request | Warehouse, SKU, qty, consignee; submit | Stock validated server-side, approval/reservation separate |
| Customer: Documents | Checklist, attachment, expiry; upload/download | Scoped files, stage and verification status |
| Customer: Invoices & Statement | Posted invoices, receipts, balance; download | Own authorized finance view only |
| Vendor: Dashboard | Assigned PO/jobs, pending submissions; open | Own vendor assignment only |
| Vendor: Purchase Orders | Issued PO and terms; accept/reject | Exact version and named contact |
| Vendor: Assigned Jobs | Assigned service details, schedule, evidence | No other vendor or customer selling price |
| Vendor: Update Work Status | Progress, actual dates, evidence; submit | AENIX verifies completion and cost |
| Vendor: Upload GRN | Assigned PL/warehouse, actual qty, condition, file | Stage import, no posting authority |
| Vendor: Release Orders | Approved instruction, reserved qty, address | Only assigned release lines |
| Vendor: Upload POD | Release/dispatch, qty, proof; submit | No duplicate dispatch; reconciliation by AENIX |
| Vendor: Submit Invoice | Invoice no., PO lines, amount/tax, attachment | Duplicate check, match before posting |
| Vendor: Documents | Compliance and assigned evidence; upload | Scoped access and verification |
| Vendor: Payment Statement | Own posted obligations/settlement links | No unrelated vendor data |

# 8. Customer scenario traceability and QA

The following maps all 150 previously identified scenario IDs to functional workspaces. It is an initial design trace map, not proof of completed scenario-level QA or contractual approval. Each scenario inherits the per-view acceptance checks and common negative tests. Accounts-only posting cases are routed to FIN-001 and Accounts FSD; the Operations handoff is in scope here.

| Scenario ID | Story | Screen scope |
| --- | --- | --- |
| CS001 | New enquiry to invoice | OP002–OP007, OP011 |
| CS002 | Direct SO | OP002–OP007, OP011 |
| CS003 | Contract recurring jobs | OP002–OP007, OP011 |
| CS004 | Direct job | OP002–OP007, OP011 |
| CS005 | Multi-service quote | OP002–OP007, OP011 |
| CS006 | Package quote | OP002–OP007, OP011 |
| CS007 | Quote revision | OP002–OP007, OP011 |
| CS008 | Partial acceptance | OP002–OP007, OP011 |
| CS009 | Quote cancellation | OP002–OP007, OP011 |
| CS010 | Customer price list | OP002–OP007, OP011 |
| CS011 | Extra services after SO | OP002–OP007, OP011 |
| CS012 | Multiple jobs per SO | OP002–OP007, OP011 |
| CS013 | SO advance | OP002–OP007, OP011 |
| CS014 | Cancel before work | OP002–OP007, OP011 |
| CS015 | Cancel after partial work | OP002–OP007, OP011 |
| CS016 | Internal job | OP007–OP009, OP012 |
| CS017 | Single vendor | OP007–OP009, OP012 |
| CS018 | Multiple vendors | OP007–OP009, OP012 |
| CS019 | Multiple cost components | OP007–OP009, OP012 |
| CS020 | PO accepted | OP007–OP009, OP012 |
| CS021 | PO rejected | OP007–OP009, OP012 |
| CS022 | Vendor replacement | OP007–OP009, OP012 |
| CS023 | Partial fulfillment | OP007–OP009, OP012 |
| CS024 | Completed uninvoiced | OP007–OP009, OP012 |
| CS025 | Cost above PO | OP007–OP009, OP012 |
| CS026 | Cost below PO | OP007–OP009, OP012 |
| CS027 | Matched PINV | OP007–OP009, OP012 |
| CS028 | Extra vendor charges | OP007–OP009, OP012 |
| CS029 | Multi-PO PINV | OP007–OP009, OP012 |
| CS030 | Partial PINVs | OP007–OP009, OP012 |
| CS031 | Vendor advance | OP007–OP009, OP012 |
| CS032 | PINV before evidence | OP007–OP009, OP012 |
| CS033 | Missing required docs | OP007–OP009, OP012 |
| CS034 | Reopen/correct completed job | OP007–OP009, OP012 |
| CS035 | Manual PL | OP010.01–08, OP012.02/.04/.05 |
| CS036 | Excel PL | OP010.01–08, OP012.02/.04/.05 |
| CS037 | Auto-create new SKU | OP010.01–08, OP012.02/.04/.05 |
| CS038 | Existing customer SKU | OP010.01–08, OP012.02/.04/.05 |
| CS039 | Manual GRN | OP010.01–08, OP012.02/.04/.05 |
| CS040 | Mapped GRN | OP010.01–08, OP012.02/.04/.05 |
| CS041 | Exact match | OP010.01–08, OP012.02/.04/.05 |
| CS042 | Multiple GRNs per PL | OP010.01–08, OP012.02/.04/.05 |
| CS043 | GRN against multiple PLs | OP010.01–08, OP012.02/.04/.05 |
| CS044 | Partial receipt | OP010.01–08, OP012.02/.04/.05 |
| CS045 | Shortage | OP010.01–08, OP012.02/.04/.05 |
| CS046 | Excess | OP010.01–08, OP012.02/.04/.05 |
| CS047 | Unexpected SKU | OP010.01–08, OP012.02/.04/.05 |
| CS048 | Damage | OP010.01–08, OP012.02/.04/.05 |
| CS049 | Wrong batch/expiry | OP010.01–08, OP012.02/.04/.05 |
| CS050 | Duplicate import | OP010.01–08, OP012.02/.04/.05 |
| CS051 | Goods before PL | OP010.01–08, OP012.02/.04/.05 |
| CS052 | Correct posted GRN | OP010.01–08, OP012.02/.04/.05 |
| CS053 | Manual request | OP010.09–28, OP012.03–05 |
| CS054 | Excel request | OP010.09–28, OP012.03–05 |
| CS055 | Available stock | OP010.09–28, OP012.03–05 |
| CS056 | Insufficient stock | OP010.09–28, OP012.03–05 |
| CS057 | Concurrent requests | OP010.09–28, OP012.03–05 |
| CS058 | Reservation | OP010.09–28, OP012.03–05 |
| CS059 | Cancel before dispatch | OP010.09–28, OP012.03–05 |
| CS060 | Full delivery | OP010.09–28, OP012.03–05 |
| CS061 | Partial delivery | OP010.09–28, OP012.03–05 |
| CS062 | Multiple PODs | OP010.09–28, OP012.03–05 |
| CS063 | Mapped POD | OP010.09–28, OP012.03–05 |
| CS064 | Missing POD line | OP010.09–28, OP012.03–05 |
| CS065 | Excess delivery | OP010.09–28, OP012.03–05 |
| CS066 | Wrong product/batch | OP010.09–28, OP012.03–05 |
| CS067 | Rejected delivery | OP010.09–28, OP012.03–05 |
| CS068 | Return | OP010.09–28, OP012.03–05 |
| CS069 | Transit loss/damage | OP010.09–28, OP012.03–05 |
| CS070 | Transfer | OP010.09–28, OP012.03–05 |
| CS071 | Count/adjustment | OP010.09–28, OP012.03–05 |
| CS072 | Monthly storage | OP010.29–33, OP004, OP011 |
| CS073 | Pallet-day | OP010.29–33, OP004, OP011 |
| CS074 | CBM-day | OP010.29–33, OP004, OP011 |
| CS075 | Fixed space | OP010.29–33, OP004, OP011 |
| CS076 | Free days | OP010.29–33, OP004, OP011 |
| CS077 | Occupancy changes | OP010.29–33, OP004, OP011 |
| CS078 | Handling charges | OP010.29–33, OP004, OP011 |
| CS079 | Different vendor rates | OP010.29–33, OP004, OP011 |
| CS080 | Rate change | OP010.29–33, OP004, OP011 |
| CS081 | Duplicate period | OP010.29–33, OP004, OP011 |
| CS082 | Contract ends with final release | OP010.29–33, OP004, OP011 |
| CS083 | Unbilled customer work | OP007.10–12, OP008.07–08, OP011, OP012, Accounts |
| CS084 | Uninvoiced vendor cost | OP007.10–12, OP008.07–08, OP011, OP012, Accounts |
| CS085 | Single job invoice | OP007.10–12, OP008.07–08, OP011, OP012, Accounts |
| CS086 | Multi-SO invoice | OP007.10–12, OP008.07–08, OP011, OP012, Accounts |
| CS087 | Partial/milestone invoice | OP007.10–12, OP008.07–08, OP011, OP012, Accounts |
| CS088 | Advance allocation | OP007.10–12, OP008.07–08, OP011, OP012, Accounts |
| CS089 | Partial receipt | OP007.10–12, OP008.07–08, OP011, OP012, Accounts |
| CS090 | Multi-invoice receipt | OP007.10–12, OP008.07–08, OP011, OP012, Accounts |
| CS091 | Overpayment | OP007.10–12, OP008.07–08, OP011, OP012, Accounts |
| CS092 | Cheque/PDC | OP007.10–12, OP008.07–08, OP011, OP012, Accounts |
| CS093 | Partial payment | OP007.10–12, OP008.07–08, OP011, OP012, Accounts |
| CS094 | Multi-invoice vendor payment | OP007.10–12, OP008.07–08, OP011, OP012, Accounts |
| CS095 | Vendor advance | OP007.10–12, OP008.07–08, OP011, OP012, Accounts |
| CS096 | Customer credit note | OP007.10–12, OP008.07–08, OP011, OP012, Accounts |
| CS097 | Vendor debit/credit | OP007.10–12, OP008.07–08, OP011, OP012, Accounts |
| CS098 | FX settlement | OP007.10–12, OP008.07–08, OP011, OP012, Accounts |
| CS099 | Loss claim | OP007.10–12, OP008.07–08, OP011, OP012, Accounts |
| CS100 | Operationally complete but unsettled | OP007.10–12, OP008.07–08, OP011, OP012, Accounts |
| CS101 | PINV variance changes profit | OP007.10–12, OP008.07–08, OP011, OP012, Accounts |
| CS102 | Financial closure | OP007.10–12, OP008.07–08, OP011, OP012, Accounts |
| CS103 | Annual transport | OP004, OP007, OP011 |
| CS104 | Long-term storage | OP004, OP007, OP011 |
| CS105 | Multi-service contract | OP004, OP007, OP011 |
| CS106 | Direct contract job | OP004, OP007, OP011 |
| CS107 | Fixed monthly | OP004, OP007, OP011 |
| CS108 | Usage-based | OP004, OP007, OP011 |
| CS109 | Mixed billing | OP004, OP007, OP011 |
| CS110 | Minimum charge | OP004, OP007, OP011 |
| CS111 | Quantity limit | OP004, OP007, OP011 |
| CS112 | Non-contract service | OP004, OP007, OP011 |
| CS113 | Renewal | OP004, OP007, OP011 |
| CS114 | Extension | OP004, OP007, OP011 |
| CS115 | Expiry | OP004, OP007, OP011 |
| CS116 | Early termination | OP004, OP007, OP011 |
| CS117 | Price revision | OP004, OP007, OP011 |
| CS118 | Retroactive amendment | OP004, OP007, OP011 |
| CS119 | Storage rate split | OP004, OP007, OP011 |
| CS120 | Payment terms change | OP004, OP007, OP011 |
| CS121 | Multiple customer projects | OP005, OP004, OP007, OP011 |
| CS122 | Multiple projects per contract | OP005, OP004, OP007, OP011 |
| CS123 | Project without contract | OP005, OP004, OP007, OP011 |
| CS124 | Multiple jobs | OP005, OP004, OP007, OP011 |
| CS125 | Budget | OP005, OP004, OP007, OP011 |
| CS126 | Project billing | OP005, OP004, OP007, OP011 |
| CS127 | Profitability | OP005, OP004, OP007, OP011 |
| CS128 | Project closure | OP005, OP004, OP007, OP011 |
| CS129 | Own vehicle | OP009, OP007, OP008 |
| CS130 | Own driver | OP009, OP007, OP008 |
| CS131 | Vehicle overlap | OP009, OP007, OP008 |
| CS132 | Trip expense | OP009, OP007, OP008 |
| CS133 | Fuel/tolls | OP009, OP007, OP008 |
| CS134 | Driver salary/allowance | OP009, OP007, OP008 |
| CS135 | Maintenance allocation | OP009, OP007, OP008 |
| CS136 | Dedicated vehicle monthly | OP009, OP007, OP008 |
| CS137 | Hybrid fleet | OP009, OP007, OP008 |
| CS138 | Own replaced by vendor | OP009, OP007, OP008 |
| CS139 | Own warehouse receipt | OP010, OP007, OP009 |
| CS140 | Internal GRN | OP010, OP007, OP009 |
| CS141 | Internal picking/dispatch | OP010, OP007, OP009 |
| CS142 | Internal POD | OP010, OP007, OP009 |
| CS143 | Own/vendor stock | OP010, OP007, OP009 |
| CS144 | Warehouse transfer | OP010, OP007, OP009 |
| CS145 | Warehouse cost allocation | OP010, OP007, OP009 |
| CS146 | Warehouse profitability | OP010, OP007, OP009 |
| CS147 | Monthly consolidated invoice | OP011, OP004, OP007 |
| CS148 | Service-wise contract billing | OP011, OP004, OP007 |
| CS149 | Fixed plus variable | OP011, OP004, OP007 |
| CS150 | Partial billing and unbilled balance | OP011, OP004, OP007 |

## Cross-workspace acceptance tests (design cases)

| Test | Given / when | Expected outcome |
| --- | --- | --- |
| E2E-01 Commercial | Accepted QTN of 10 units; create SO, split jobs 4 and 6 | 10 allocated; retry creates no duplicate; 11th rejected. |
| E2E-02 Contract | Mixed per-trip and monthly storage; approved rate changes mid-month | Correct version per service; storage split; one contract remains active. |
| E2E-03 Own/hybrid | Own vehicle and external clearance on same job | Internal cost from trip, PO only for external clearance; no duplicate expense. |
| E2E-04 Inbound | 430 expected, 355 actual, 5 damaged, 10 excess held | 355 physical, 340 eligible; separate shortage 85 and excess 10; repeat verify no stock change. |
| E2E-05 Outbound | Reserve 160; 158 delivered; 2 not dispatched | 197 physical, 15 held, 2 reserved, 180 available in worked example. |
| E2E-06 Dispatch/POD | Dispatch 160, POD 158 | 195 physical; 2 in transit; no second deduction or silent return. |
| E2E-07 Concurrency | Two users request 80 each from 90 available | Total reserved at most 90; second request rejected or partial under policy. |
| E2E-08 Import | Same file twice, wrong owner, invalid UOM, leading zero SKU | No duplication; invalid rows flagged; leading zeros retained; no stock on import. |
| E2E-09 Vendor | PO 1,400; completed approved cost 1,550; invoice matched | 150 variance; completed-uninvoiced cleared on posting; cost once. |
| E2E-10 Billing | Two users select same charge; recurring run repeated | No duplicate draft reservation/invoice/period charge. |
| E2E-11 Finance | Complete service, invoice, receipt and vendor payment | Operational and financial balances reconcile; no double revenue/cost under approved FIN-001. |
| E2E-12 Security | Vendor/customer attempts another party ID/export/file | Denied server-side; no leaked data or margin. |
| E2E-13 Corrections | Posted GRN or invoice needs correction | Original retained; authorized adjustment/reversal references original. |
| E2E-14 Usability | Sales, warehouse and fleet users each complete normal task | No re-entry of linked data; irrelevant fields hidden; clear next action and validation. |
| E2E-15 Release | Fresh dev install then incremental upgrade and repeat | Migrator applies immutable scripts once; checksum/target validation; same release artifact eligible for promotion. |

# 9. Decision register and delivery handoff

| Decision | Required confirmation | Affected scope |
| --- | --- | --- |
| FLOW-002 / CON-001 | SO mandatory or direct contract/job allowed; signed scope and sample documents; consolidated billing and SO advances | OP003–OP008, OP011 |
| RATE-001 | Price precedence/tier specificity, rate date anchor, override thresholds, fixed package allocation, negative-margin handling | OP003/004/006/007/011 |
| STOCK-001 | Lot identity, FEFO/FIFO, dispatch vs POD event, variance tolerances, unknown inbound policy, occupancy measurement, bins and disposition authority | OP010/012 |
| FIN-001 | Posting, VAT eligibility/timing/rounding, inclusive rates, accrual clearing, principal/agent, credit/advance/PDC, exchange, internal cost allocation and claims | OP007/008/009/010/011/012 and Accounts |
| SEC-001 | Exact permissions, portal party scope, approvals, retention and session/MFA | All |
| Contract/billing | Cutoff, free days, fixed/usage overlap, service limits, invoice grouping, renewal/termination, retroactive adjustment | OP004/005/011 |
| Resource design | Fleet dispatch/compliance, own/leased asset cost, maintenance depth, warehouse cost pools and allocation bases | OP009/010 |
| Import design | Atomic vs explicitly enabled partial import, limits, mapping versions, source dedup keys | OP010/M085 |

Do not block unrelated development on open decisions. The next design deliverable is Accounts Screen Inventory and Accounts Functional Specification with approved posting examples; Reports follows. Reconcile current GitHub heads, requirements, decision register and canonical OpenAPI before development prompts. Preserve existing roadmap identifiers and dependencies (migrator foundation, identity, masters, then dependent operational increments). Antigravity owns backend, migrations and contracts; Claude owns frontend; QA verifies exact builds and evidence. Keep requirement/scenario/screen IDs in work packages, document tests and limitations and maintain project continuity. No source code, DB, live deployment, executed contracts, latest repository heads or real usability tests were independently audited for this FSD. This document is a detailed design proposal, not implementation acceptance.



---

# Part E — Operations screen inventory

**Original source:** `AENIX_Operations_Screen_Inventory_v1.0(1).md`. The following original text is preserved in full; interpret historical status through Part A and current Git records.

# AENIX ERP – Operations Screen Inventory

AENIX-OPERATIONS-SCREEN-001  |  Version 1.0  |  28 November 2026

Design objective: enterprise capability with simple daily operations. Minimize menu items, not functionality.

| Document control | Details |
| --- | --- |
| Project | DOBIS-PRJ-001 • AENIX ERP |
| Status | Screen design baseline for owner review; not implementation acceptance. |
| Sources | Master FSD V2.2 (95 masters), Master Project Continuity Handbook V1.0, Customer Journey V1.1 (150 scenarios), and preceding Operations Screen Inventory V1.0. |
| Inventory | 12 primary workspaces / 120 numbered functional views / 20 portal menu items separately. |
| Correction | Previous response stated 118 views. Recount of OP001.01–OP012.09 yields 120; all existing IDs retained. |

## 1. Navigation register

| Code | Workspace | Views |
| --- | --- | --- |
| OP001 | My Work | 5 |
| OP002 | Enquiries | 5 |
| OP003 | Quotations | 5 |
| OP004 | Customer Contracts | 9 |
| OP005 | Customer Projects | 6 |
| OP006 | Sales Orders | 6 |
| OP007 | Jobs / Work Orders | 13 |
| OP008 | Purchase Orders | 8 |
| OP009 | Fleet Management | 14 |
| OP010 | Warehouse Management | 33 |
| OP011 | Billing Workbench | 7 |
| OP012 | Exceptions & Claims | 9 |

Views include lists, forms, tabs, filters, guided steps and shared components. They are not 120 independent sidebar screens.

## OP001 – My Work

Daily starting point; open the original transaction directly.

| Reference | Screen / view | Purpose |
| --- | --- | --- |
| OP001.01 | My Tasks | Assigned and overdue activities; direct link to source. |
| OP001.02 | Follow-ups | Due, upcoming and overdue customer activities. |
| OP001.03 | Pending Approvals | Role-scoped queue for applicable review decisions. |
| OP001.04 | Pending Documents | Stage-specific missing or expiring evidence. |
| OP001.05 | Notifications | Event messages linked to source records. |

Main actions: Open task, follow up, review, upload missing documents.

Key master dependencies: M004, M076–M078, M083–M084.

## OP002 – Enquiries

CRM list and pipeline are two views of one enquiry record.

| Reference | Screen / view | Purpose |
| --- | --- | --- |
| OP002.01 | Enquiry List | Search, filter, assign and review enquiries. |
| OP002.02 | Enquiry Pipeline – Kanban | Configurable stages; drag/move subject to validation. |
| OP002.03 | New / Edit Enquiry | Customer or quick-create, requirement, services, source and owner. |
| OP002.04 | Enquiry Details | Customer context, status, linked quotation and activity. |
| OP002.05 | Activities & Follow-ups | Call, email, meeting, next action and history. |

Main actions: Create quotation, assign, schedule follow-up, mark won/lost.

Key master dependencies: M011, M019–M023, M028–M030.

## OP003 – Quotations

Create a customer proposal with minimal manual entry.

| Reference | Screen / view | Purpose |
| --- | --- | --- |
| OP003.01 | Quotation List | Status, customer, validity, value and follow-up. |
| OP003.02 | Create / Edit Quotation | Add service/package; load applicable rates, VAT, terms and documents. |
| OP003.03 | Quotation Details | Commercial lines, acceptance and linked source; protect internal margin. |
| OP003.04 | Quotation Revision History | Versions, reasons and customer acceptance reference. |
| OP003.05 | Quotation Preview & Print | Customer-facing PDF/email without internal costs. |

Main actions: Send, revise, duplicate, convert to SO, create contract, print.

Key master dependencies: M024–M027, M029–M032, M059–M064, M073.

## OP004 – Customer Contracts

One agreement supports multiple services, rates, projects and billing profiles.

| Reference | Screen / view | Purpose |
| --- | --- | --- |
| OP004.01 | Contract List | Customer, validity, status, owner and renewal filter. |
| OP004.02 | Create / Edit Contract | Dates, terms, service lines, currency and billing rules. |
| OP004.03 | Contract Overview | Agreement summary, status and next actions. |
| OP004.04 | Contract Services & Rates | Agreed service rates, effective periods, billing profiles and commitments. |
| OP004.05 | Contract Amendments | Versioned changes with effective dates and evidence. |
| OP004.06 | Contract Renewal / Extension | New validity or renewal terms; preserve history. |
| OP004.07 | Contract Jobs & Projects | Related jobs, projects and service consumption. |
| OP004.08 | Contract Billing History | Billed and unbilled charges and invoice links. |
| OP004.09 | Contract Documents | Signed agreement, annexures and amendments. |

Main actions: Create job/SO, amend rates, renew, prepare billing, close.

Key master dependencies: M024, M029–M036, M086–M089.

## OP005 – Customer Projects

Optional grouping for related jobs; do not require a project for ordinary work.

| Reference | Screen / view | Purpose |
| --- | --- | --- |
| OP005.01 | Project List | Customer, contract, manager and status filters. |
| OP005.02 | Create / Edit Project | Project reference, dates, budget and applicable contract. |
| OP005.03 | Project Overview | Progress, milestones and linked records. |
| OP005.04 | Project Jobs | List and create related jobs. |
| OP005.05 | Project Cost & Profitability | Revenue, vendor and internal costs, contribution. |
| OP005.06 | Project Billing | Eligible charges and linked billing workbench. |

Main actions: Create job/SO, view progress, prepare project billing.

Key master dependencies: M011, M088, M089, M069.

## OP006 – Sales Orders

Confirmed commercial order; direct, quotation, contract, project or repeat source.

| Reference | Screen / view | Purpose |
| --- | --- | --- |
| OP006.01 | Sales Order List | Customer, order status, execution and billing status. |
| OP006.02 | Create / Edit Sales Order | Source, service lines, agreed prices, terms and tax. |
| OP006.03 | Sales Order Details | Ordered, completed, invoiced and remaining quantities. |
| OP006.04 | Sales Order Amendments | Traceable additions, changes and cancellations. |
| OP006.05 | Job & Execution Status | Linked jobs and line-level execution progress. |
| OP006.06 | Advance & Billing Details | Linked receipts/advances and invoice balances. |

Main actions: Confirm, create job, add services, record advance, prepare invoice, cancel remaining.

Key master dependencies: M011, M024, M026, M029–M032, M089.

## OP007 – Jobs / Work Orders

Central Job 360° workspace. Work Order = Job; show only applicable service sections.

| Reference | Screen / view | Purpose |
| --- | --- | --- |
| OP007.01 | Job List | Search, filter, owner, status, customer, project and contract. |
| OP007.02 | Create / Edit Job | Source, customer, services, execution method, schedule. |
| OP007.03 | Job Overview | Progress, action queue and key commercial references. |
| OP007.04 | Job Services | Independent service-line quantities, dates and completion. |
| OP007.05 | Vendor Assignment & Cost | Vendor rates, committed/actual costs and PO links. |
| OP007.06 | Fleet & Trip Details | Vehicle/driver assignment and trip links where relevant. |
| OP007.07 | Warehouse Transactions | Inbound, outbound and stock context where relevant. |
| OP007.08 | Job Documents | Service-derived checklist, upload and verification. |
| OP007.09 | Additional Services & Charges | Approved billable extras and cost revisions. |
| OP007.10 | Job Completion | Verify evidence, quantity, actual cost and billing eligibility. |
| OP007.11 | Job Billing & Accounts | Invoiceable lines, invoices, accrual/settlement links. |
| OP007.12 | Job Profitability | Estimated, committed, completed and invoiced costs; margin. |
| OP007.13 | Job Activity & Audit History | Events, revisions, actor, time and reason. |

Main actions: Assign, add service, complete line, upload evidence, create PO/trip/warehouse event, prepare billing.

Key master dependencies: M029–M032, M073, M090–M092, M045–M049.

## OP008 – Purchase Orders

Procurement workspace for outsourced services; one source of committed cost.

| Reference | Screen / view | Purpose |
| --- | --- | --- |
| OP008.01 | Purchase Order List | Vendor, job, status and outstanding commitments. |
| OP008.02 | Create / Edit Purchase Order | From vendor assignment or authorized direct procurement. |
| OP008.03 | Purchase Order Details | Agreed rate, service quantity and source links. |
| OP008.04 | Vendor Acceptance | Accept/reject and record vendor response. |
| OP008.05 | Purchase Order Amendment | Versioned rate, quantity or vendor change. |
| OP008.06 | Service Fulfillment | Verify service evidence, actual quantity and cost. |
| OP008.07 | Vendor Invoice Matching | Compare PO, fulfillment and invoice; route variance. |
| OP008.08 | Vendor Cost & Payment Status | Completed uninvoiced, posted payable and settlement links. |

Main actions: Issue PO, accept, amend, verify fulfillment, review match.

Key master dependencies: M013, M024, M032, M078, M090.

## OP009 – Fleet Management

Trips, Vehicles, Expenses and Maintenance; own/leased/vendor resources.

| Reference | Screen / view | Purpose |
| --- | --- | --- |
| OP009.01 | Fleet Overview | Available vehicles, active trips and maintenance queue. |
| OP009.02 | Trip List | Job, vehicle, driver, schedule and status. |
| OP009.03 | Create / Edit Trip | Route, cargo, times, job and resource references. |
| OP009.04 | Vehicle & Driver Allocation | Availability, overlapping bookings and compliance. |
| OP009.05 | Dispatch & Trip Tracking | Planned/actual timestamps and delivery progress. |
| OP009.06 | Trip Expenses | Quick entry of direct costs and receipts. |
| OP009.07 | Fuel & Mileage Entry | Fuel, odometer and distance. |
| OP009.08 | Toll / Salik & Parking Entry | Trip-related toll and parking costs. |
| OP009.09 | Driver Allowances | Applicable allowance and source evidence. |
| OP009.10 | Trip Completion & POD | Delivery evidence and verified cost. |
| OP009.11 | Maintenance Register | Repair/service history, cost and vehicle link. |
| OP009.12 | Maintenance Scheduling | Due date or mileage-based service. |
| OP009.13 | Vehicle Availability Calendar | Allocation and downtime view. |
| OP009.14 | Vehicle Document Expiry | Registration, insurance, permit reminders. |

Main actions: Allocate, dispatch, enter expenses, complete trip, schedule maintenance.

Key master dependencies: M037–M046, M090–M095, M072.

## OP010 – Warehouse Management

One guided warehouse workspace for inbound, outbound, stock, discrepancies and billing.

Primary sections: Inbound • Outbound • Stock • Discrepancies. Storage/handling billing is available as an action. Select customer and warehouse once and retain context.

### Inbound

| Reference | Screen / view | Purpose |
| --- | --- | --- |
| OP010.01 | Inbound Register | Expected and received shipments, verification status. |
| OP010.02 | Customer Product List (PL) | Customer expected items; no stock movement. |
| OP010.03 | Product List Excel Import | Map, validate, auto-create eligible new customer SKUs on confirm. |
| OP010.04 | Internal / Vendor GRN | Actual receipt from own staff or warehouse vendor. |
| OP010.05 | GRN Excel Import | Use reusable mapping and retain original evidence. |
| OP010.06 | PL vs GRN Reconciliation | Compare expected/actual quantities, condition, batch and UOM. |
| OP010.07 | Goods Verification & Putaway | Verify physical stock, allocate location and condition. |
| OP010.08 | AENIX Customer GRN | Verified receipt output; no second stock posting. |

### Outbound

| Reference | Screen / view | Purpose |
| --- | --- | --- |
| OP010.09 | Outbound Register | Requests, reservation, dispatch and POD status. |
| OP010.10 | Customer Outbound Request | Customer requested items, destination and quantities. |
| OP010.11 | Outbound Request Excel Import | Map, validate and preview requested stock. |
| OP010.12 | Availability & Stock Reservation | Prevent over-release and concurrent double reservation. |
| OP010.13 | Internal / Vendor Release Order | Approved picking or vendor release instruction. |
| OP010.14 | Picking, Packing & Dispatch | Record actual dispatch and movement evidence. |
| OP010.15 | Internal / Vendor POD | Actual delivered quantity and proof from staff/vendor. |
| OP010.16 | POD Excel Import | Map and validate actual delivery rows. |
| OP010.17 | Outbound Request vs POD Reconciliation | Compare request, dispatch and delivery; log variance. |
| OP010.18 | Customer Delivery Confirmation | Verified delivery output and linked POD. |

## OP010 – Warehouse Management (continued)

### Stock management

| Reference | Screen / view | Purpose |
| --- | --- | --- |
| OP010.19 | Current Stock | Physical, eligible, reserved, held and available quantities. |
| OP010.20 | Customer-wise Stock | Owner-scoped view of same stock ledger. |
| OP010.21 | Stock Movement History | Source-linked receipts, releases and adjustments. |
| OP010.22 | Batch & Expiry Details | Tracked lot, expiry and location detail. |
| OP010.23 | Reserved Stock | Open release reservations and balances. |
| OP010.24 | Damaged / Quarantine Stock | Restricted condition and disposition history. |
| OP010.25 | Goods Return | Verified return to stock or other disposition. |
| OP010.26 | Warehouse Transfer | Linked source and destination movements. |
| OP010.27 | Physical Stock Count | Count and variance recording. |
| OP010.28 | Stock Adjustment | Authorized traceable corrections, no silent balance edits. |
| OP010.29 | Warehouse Capacity & Occupancy | Area, CBM and pallet usage. |

### Storage and handling billing

| Reference | Screen / view | Purpose |
| --- | --- | --- |
| OP010.30 | Storage Billing Calculation | Occupancy, agreed rates, free days and period splits. |
| OP010.31 | Handling Charges | Verified service usage and applicable rates. |
| OP010.32 | Warehouse Usage History | Billable occupancy and handling evidence. |
| OP010.33 | Billable Period Review | Confirm eligible charges and prevent overlapping billing. |

Main actions: Import, compare, verify, post movement, release, reconcile and prepare charges.

Key master dependencies: M049–M058, M033–M034, M072–M074, M085, M089, M095.

## OP011 – Billing Workbench

One billing preparation system; Accounts owns actual invoice and financial posting.

| Reference | Screen / view | Purpose |
| --- | --- | --- |
| OP011.01 | Unbilled Services | Eligible unbilled quantities and periods. |
| OP011.02 | Job-wise Billing | Filter charges by one or multiple jobs. |
| OP011.03 | Contract & Project Billing | Group eligible charges by agreement/project. |
| OP011.04 | Recurring Billing | Billing cycle, cut-off and fixed/usage-based charges. |
| OP011.05 | Storage & Handling Billing | Verified warehouse charges and period history. |
| OP011.06 | Invoice Preparation | Select lines, validate grouping, review tax and prepare draft. |
| OP011.07 | Billing History | Source links, posted invoice reference and remaining quantities. |

Main actions: Select eligible charges, review grouping, prepare draft invoice, open billing history.

Key master dependencies: M029–M036, M059–M064, M089.

## OP012 – Exceptions & Claims

One exception register shared across operational source documents.

| Reference | Screen / view | Purpose |
| --- | --- | --- |
| OP012.01 | Exception Register | Central queue with owner, severity, status and source. |
| OP012.02 | Inbound Discrepancies | PL/GRN mismatch, short/excess and damage. |
| OP012.03 | Outbound Discrepancies | Release/dispatch/POD mismatch. |
| OP012.04 | Missing / Lost Stock | Distinguish pending receipt/delivery from confirmed loss. |
| OP012.05 | Damaged / Excess Stock | Held stock, evidence and disposition. |
| OP012.06 | Vendor Cost Variances | PO, completed service and invoice differences. |
| OP012.07 | Vendor Claims | Responsibility, evidence, proposed recovery and finance link. |
| OP012.08 | Customer Complaints | Customer issue, communication and corrective action. |
| OP012.09 | Resolution & Closure | Approved decision, stock/financial correction references. |

Main actions: Investigate, assign, review evidence, resolve and close.

Key master dependencies: M057, M078–M079, M084.

## 2. Simple customer and staff journeys

| Journey | Minimum user-facing path |
| --- | --- |
| New customer | Enquiry → Quotation → Sales Order → Job → Invoice → Receipt |
| Regular customer | Sales Order → Job → Invoice → Receipt |
| Contract customer | Contract → Job → Billing Workbench → Invoice |
| Project business | Contract or project → SO/job → project/contract billing |
| Outsourced work | Job → PO → verify completion → purchase invoice → payment |
| Own fleet | Job → allocate vehicle/driver → Trip → POD → complete |
| Inbound warehouse | Customer PL → own/vendor GRN → compare → verify/post → customer GRN |
| Outbound warehouse | Request → validate/reserve → release → dispatch → POD → compare |
| Recurring warehouse | Active job → occupancy/handling → billing period → invoice; repeat |

### 3. Shared import component

Use one import engine for PL, GRN, outbound request and POD (internal/vendor as applicable). Support Excel/CSV, paste from Excel and manual row entry. Reuse M085 mapping by party and document type.

Upload → map columns → validate/preview → confirm import → compare → authorized movement posting. Preserve originals and import batch. New products are created automatically only on validated inbound confirmation, matched by customer + SKU. Unknown outbound products must not be auto-created to bypass stock validation. Retain leading zeros, UOM, batch and expiry; show row errors and duplicate/replay checks.

### 4. Warehouse guardrails

PL is expected stock; GRN records physical receipt. Reserve eligible stock before release; post physical movement once at the agreed verified dispatch/receipt event, never twice at POD. Record missing, excess, damaged, unexpected SKU and batch/UOM discrepancies separately. Missing may be pending rather than lost. Preserve customer ownership, warehouse operator and facility ownership independently.

## 5. Automatic system actions

| User action | System response |
| --- | --- |
| Select customer, contract or project | Load scoped currency, terms, effective rate and billing profile. |
| Select service or package | Load costs, prices, mandatory VAT configuration, service lines and required documents. |
| Select vendor / confirm assignment | Load vendor rate; prepare linked PO under approved workflow. |
| Select own vehicle or staff | Check resource availability; no PO for internal work itself. |
| Import PL / GRN | Identify products, compare actual receipt to expectation; verify before stock posting. |
| Request / approve release | Validate available stock and reserve once. |
| Import POD | Reconcile delivery and log discrepancies; no repeated dispatch deduction. |
| Complete service | Record quantity, actual vendor/internal costs, profitability and invoiceable eligibility. |
| Complete outsourced service | Track completed uninvoiced vendor cost immediately; applicable accrual under FIN-001. |
| Reach billing period | Calculate eligible recurring/usage/storage charges using effective rates. |
| Prepare customer invoice | Select unbilled compatible charges; create linked draft in Accounts. |
| Receive vendor invoice | Match PO, verified service/receipt and vendor invoice; record variance. |
| Post / settle in Accounts | Apply approved journal and allocation rules; avoid duplicate revenue/cost. |

### 6. Finance boundary

Enquiry, quotation, SO, job creation and PO are non-posting commercial/operational records. Customer-owned stock movements are not AENIX inventory-value postings. Completion and billing milestones update operational costs and margins; financial accrual, revenue recognition, VAT, invoice, receipt and payment posting follow FIN-001. Internal resource allocations must reconcile to actual expense sources without duplicate GL costs.

Contract rates are versioned; new eligible work uses applicable approved version. Past transactions retain historical rates. Billing frequency, pricing method, grouping and trigger are independent. A mid-period storage rate change splits the charge interval.

## 7. Role-based navigation and external portals

| Role | Default visible areas (subject to permissions) |
| --- | --- |
| Sales | My Work, Enquiries, Quotations, Contracts, Projects, Sales Orders |
| Operations | My Work, Sales Orders, Jobs, POs, Fleet, Warehouse, Exceptions |
| Warehouse | My Work, Warehouse, Exceptions |
| Fleet | My Work, Jobs, Fleet |
| Finance | My Work, Billing Workbench, POs, Accounts |
| Management | Dashboard, Operations, Accounts, Reports |

### Customer and Vendor Portals

| Customer portal | Vendor portal |
| --- | --- |
| Dashboard | Dashboard |
| New Service Request | Purchase Orders |
| Quotations | Assigned Jobs |
| Contracts | Update Work Status |
| My Jobs | Upload GRN |
| Upload Product List | Release Orders |
| My Stock | Upload POD |
| Release Request | Submit Invoice |
| Documents | Documents |
| Invoices & Statement | Payment Statement |

20 portal menu entries are separate from the 120 internal views. Both portals use the same underlying ERP records; no duplicate job or stock data. Customer/vendor scope applies to all APIs, attachments, exports and actions. Vendors may see their own assigned PO/cost and settlement, not customer selling prices or AENIX margins.

### 8. Usability standards

Keep navigation to two or three levels. Use list + detail, quick side panel for simple entry, full workspace for complex transactions. Defaults, searchable services/packages, contextual next actions, saved filters, keyboard entry, bulk actions, clear status and inline validation. Hide irrelevant sections; never hide validation or authorization. Desktop-first, responsive where useful; accessible labels, focus and error states.

## 9. Design acceptance and decision register

| Acceptance area | Expected result |
| --- | --- |
| Navigation | 12 workspace entries; role-scoped menus; no separate menu for every view. |
| Simple journey | Create routine quotation/job with defaults; no duplicate data entry or unnecessary project/enquiry. |
| Contract / billing | Mixed service billing; effective rate amendments; period split; no duplicate billing. |
| Job and vendor | Independent completion, verified actual cost, margin, PO and invoice matching. |
| Own resources | Internal/hybrid jobs; prevent resource overlap; no artificial vendor liability. |
| Warehouse inbound | PL import creates eligible new SKU; compare GRN; post once; log variance. |
| Warehouse outbound | Reservation prevents negative stock; dispatch/POD reconciliation and missing-item handling. |
| Import | Saved mapping, bulk and manual entry; row errors; no duplicate posting on retry. |
| Audit / security | Role and party scopes; source links, version history, controlled corrections. |
| Financial integration | Accounts owns posting; invoice/accrual clearing and internal allocations avoid duplication. |

### Open design decisions

| Reference | To confirm in detailed FSD |
| --- | --- |
| FLOW-002 / CON-001 | Direct job/contract job versus mandatory supporting SO; procurement and consolidation scope. |
| RATE-001 | Price precedence, rate selection date, fixed package allocation and override rules. |
| STOCK-001 | Posting event, lot identity, FEFO/FIFO, variance tolerance and storage measurement. |
| FIN-001 | Recognition, VAT, accruals, matching tolerances, payments and internal cost allocation. |
| SEC-001 | Exact role/action/party matrix, approval authority and audit retention. |

Next: Operations FSD defines fields, states, transitions, acceptance cases and API/data dependencies, with traceability to CS001–CS150. The 150 scenarios are an identified design baseline, not a completed QA traceability matrix.

Implementation constraints: preserve same dev/live source and migration artifacts; all DB structure and versioned data changes through SQL scripts and standalone Migrator. No repository changes, deployment, actual UI usability testing or financial policy sign-off performed in this documentation task.



---

# Part F — Accounts screen inventory

# AENIX ERP | Accounts Screen Inventory

Version 1.1  •  AENIX-ACCOUNTS-SCREEN-001  •  28 November 2026

Status: proposed baseline for owner review. Supersedes the navigation proposal in V1.0; preserves all original functional IDs.

Scope: complete financial workspaces with direct access to daily vouchers. Reference: the Accounts inventory and navigation correction agreed in the current conversation, Master FSD V2.2 and Operations FSD V1.0. This is a screen inventory, not final accounting posting authorization.

Inventory: 12 underlying workspaces, 136 numbered functional views, nine direct daily transaction shortcuts, and four secondary navigation groups. Shortcuts do not create duplicate screens or transaction engines.

# 1. Daily Accounts navigation

Accounts opens Finance Workbench. Show the nine daily transactions directly in the sidebar, then collapsible Receivables & Payables, Banking & Cheques, Accounting Management, and Tax & Financial Closing groups. Each daily shortcut opens its register with a prominent New button.

| Navigation alias | Daily transaction | Canonical views |
| --- | --- | --- |
| AC-T01 | Sales Invoice | AC002.01–.06 |
| AC-T02 | Purchase Invoice | AC003.01–.06 |
| AC-T03 | Receipt Voucher | AC002.09–.11 |
| AC-T04 | Payment Voucher | AC003.09–.11 |
| AC-T05 | Contra Voucher | AC004.04–.06 |
| AC-T06 | Journal Voucher | AC008.01–.02, .09–.10 |
| AC-T07 | Credit Note | AC002.07 / AC003.08 |
| AC-T08 | Debit Note | AC002.08 / AC003.07 |
| AC-T09 | Expense Voucher | AC006.01–.04 |

Credit and debit note shortcuts ask for customer/vendor context. The accounting effect follows the original document and adjustment type, not the shortcut label.

# 2. Secondary navigation and routing

## Receivables & Payables

| Alias | Menu item | Canonical target |
| --- | --- | --- |
| AC-R01 | Receipt Allocation | AC002.11 |
| AC-R02 | Payment Allocation | AC003.11 |
| AC-R03 | Customer Advance | AC002.12 |
| AC-R04 | Vendor Advance | AC003.12 |
| AC-R05 | Advance Allocation | AC002.13 / AC003.13 |
| AC-R06 | Customer Refund | AC002.14 |
| AC-R07 | Vendor Refund | AC003.14 |
| AC-R08 | Customer Account | AC002.15 |
| AC-R09 | Vendor Account | AC003.16 |
| AC-R10 | Customer Collection Management | AC002.16 |

## Banking & Cheques

| Alias | Menu item | Canonical target |
| --- | --- | --- |
| AC-B01 | Bank Reconciliation | AC004.08 |
| AC-B02 | PDC Receivable | AC005.02 |
| AC-B03 | PDC Payable | AC005.03 |
| AC-B04 | Cheque Deposit | AC005.04 |
| AC-B05 | Cheque Clearance | AC005.05–.06 |
| AC-B06 | Cheque Bounce / Return | AC005.07 |
| AC-B07 | Bank Statement Import | AC004.07 |
| AC-B08 | Petty Cash Management | AC006.08–.10 |

## Accounting Management

| Alias | Menu item | Canonical target |
| --- | --- | --- |
| AC-M01 | Opening Balance | AC008.04–.07 |
| AC-M02 | General Ledger | AC008.08 / .11 |
| AC-M03 | Accrued Vendor Costs | AC007.02 / .04 |
| AC-M04 | Unbilled Revenue | AC007.03 / .05 |
| AC-M05 | Job & Resource Costing | AC007.01 / .07–.12 |
| AC-M06 | Cost Allocation | AC007.09 |
| AC-M07 | Fixed Assets | AC009 |
| AC-M08 | Depreciation | AC009.05–.06 |
| AC-M09 | Prepaid Expenses | AC012.06 |
| AC-M10 | Accrued Expenses | AC012.07 |
| AC-M11 | Recurring Transactions | AC006.11 / AC008.03 |
| AC-M12 | Currency Revaluation | AC008.12 |
| AC-M13 | Budget Management | AC010 |

## Tax & Financial Closing

| Alias | Menu item | Canonical target |
| --- | --- | --- |
| AC-F01 | VAT Management | AC011 |
| AC-F02 | VAT Reconciliation | AC011.08 |
| AC-F03 | VAT Return | AC011.09–.10 |
| AC-F04 | Month-End Closing | AC012.02 |
| AC-F05 | Financial Year Closing | AC012.10 |
| AC-F06 | Period Lock / Reopening | AC012.09 |

# 3. Canonical functional inventory

| Workspace | Name | Views |
| --- | --- | --- |
| AC001 | Finance Workbench | 6 |
| AC002 | Sales & Receivables | 16 |
| AC003 | Purchases & Payables | 16 |
| AC004 | Cash & Bank | 10 |
| AC005 | Cheques & PDC | 9 |
| AC006 | Expenses & Petty Cash | 11 |
| AC007 | Job & Resource Costing | 12 |
| AC008 | General Ledger | 13 |
| AC009 | Fixed Assets | 11 |
| AC010 | Budgets & Cost Control | 8 |
| AC011 | VAT & Tax | 12 |
| AC012 | Financial Closing | 12 |

# AC001 – Finance Workbench

One queue for collections, payments, unmatched items, approvals and overdue work. Open source records directly.

| Functional ID | Screen / tab / action |
| --- | --- |
| AC001.01 | Finance Overview |
| AC001.02 | Pending Financial Transactions |
| AC001.03 | Customer Collection Worklist |
| AC001.04 | Vendor Payment Worklist |
| AC001.05 | Pending Financial Approvals |
| AC001.06 | Financial Alerts & Reminders |

Navigation rule: use shared registers, tabs and guided actions rather than separate applications. Access follows role and transaction permissions. Each register supports search, date and status filtering, source drill-down and applicable export/print.

# AC002 – Sales & Receivables

Use one invoice and receipt engine. Select eligible job, SO, project, contract or period lines; retain source links and prevent repeated billing. Allow partial settlement and unallocated credit.

| Functional ID | Screen / tab / action |
| --- | --- |
| AC002.01 | Sales Invoice Register |
| AC002.02 | Create / Edit Sales Invoice |
| AC002.03 | Sales Invoice Details |
| AC002.04 | Direct Sales Invoice |
| AC002.05 | Invoice Posting & Verification |
| AC002.06 | Invoice Print, PDF & Email |
| AC002.07 | Sales Credit Note |
| AC002.08 | Sales Debit Note / Additional Billing |
| AC002.09 | Receipt Voucher Register |
| AC002.10 | Create / Edit Receipt Voucher |
| AC002.11 | Receipt Allocation |
| AC002.12 | Customer Advance Receipt |
| AC002.13 | Advance Allocation |
| AC002.14 | Customer Refund |
| AC002.15 | Customer Account Overview |
| AC002.16 | Customer Collection Follow-up |

Navigation rule: use shared registers, tabs and guided actions rather than separate applications. Access follows role and transaction permissions. Each register supports search, date and status filtering, source drill-down and applicable export/print.

# AC003 – Purchases & Payables

Match PO, verified service completion and vendor invoice. Allow multi-PO and partial invoices; record variances and prevent duplicate supplier references. Clear accrued cost rather than duplicate it.

| Functional ID | Screen / tab / action |
| --- | --- |
| AC003.01 | Purchase Invoice Register |
| AC003.02 | Create / Edit Purchase Invoice |
| AC003.03 | Direct Purchase Invoice |
| AC003.04 | Purchase Invoice Matching |
| AC003.05 | Purchase Invoice Variances |
| AC003.06 | Purchase Invoice Verification & Posting |
| AC003.07 | Vendor Debit Note |
| AC003.08 | Vendor Credit Note |
| AC003.09 | Payment Voucher Register |
| AC003.10 | Create / Edit Payment Voucher |
| AC003.11 | Payment Allocation |
| AC003.12 | Vendor Advance Payment |
| AC003.13 | Vendor Advance Allocation |
| AC003.14 | Vendor Refund Received |
| AC003.15 | Bulk Vendor Payment Preparation |
| AC003.16 | Vendor Account Overview |

Navigation rule: use shared registers, tabs and guided actions rather than separate applications. Access follows role and transaction permissions. Each register supports search, date and status filtering, source drill-down and applicable export/print.

# AC004 – Cash & Bank

Single contra engine for transfers between distinct cash and bank ledgers. Match imported statement lines to existing vouchers before creating new transactions.

| Functional ID | Screen / tab / action |
| --- | --- |
| AC004.01 | Cash & Bank Overview |
| AC004.02 | Cash Transaction Register |
| AC004.03 | Bank Transaction Register |
| AC004.04 | Contra Voucher / Fund Transfer |
| AC004.05 | Cash Deposit |
| AC004.06 | Cash Withdrawal |
| AC004.07 | Bank Statement Import |
| AC004.08 | Bank Reconciliation |
| AC004.09 | Bank Charges & Interest |
| AC004.10 | Cash Balance Verification |

Navigation rule: use shared registers, tabs and guided actions rather than separate applications. Access follows role and transaction permissions. Each register supports search, date and status filtering, source drill-down and applicable export/print.

# AC005 – Cheques & PDC

Create instrument from receipt or payment. Track held, deposited, cleared, returned and replaced states; preserve original instrument and reverse applicable settlement.

| Functional ID | Screen / tab / action |
| --- | --- |
| AC005.01 | PDC Overview |
| AC005.02 | Cheques Received Register |
| AC005.03 | Cheques Issued Register |
| AC005.04 | Cheque Deposit |
| AC005.05 | Incoming Cheque Clearance |
| AC005.06 | Outgoing Cheque Clearance |
| AC005.07 | Bounced / Returned Cheques |
| AC005.08 | Cheque Replacement / Cancellation |
| AC005.09 | Cheque Maturity Calendar |

Navigation rule: use shared registers, tabs and guided actions rather than separate applications. Access follows role and transaction permissions. Each register supports search, date and status filtering, source drill-down and applicable export/print.

# AC006 – Expenses & Petty Cash

Reuse trip and warehouse expense sources. Support job, vehicle, warehouse, project and cost centre dimensions. Distinguish reimbursement, advance, transfer and expense.

| Functional ID | Screen / tab / action |
| --- | --- |
| AC006.01 | Expense Voucher Register |
| AC006.02 | Create / Edit Expense Voucher |
| AC006.03 | Employee Expense Claim |
| AC006.04 | Expense Verification & Approval |
| AC006.05 | Employee Expense Reimbursement |
| AC006.06 | Employee Advance |
| AC006.07 | Employee Advance Settlement |
| AC006.08 | Petty Cash Register |
| AC006.09 | Petty Cash Replenishment |
| AC006.10 | Petty Cash Settlement |
| AC006.11 | Recurring Expense Entry |

Navigation rule: use shared registers, tabs and guided actions rather than separate applications. Access follows role and transaction permissions. Each register supports search, date and status filtering, source drill-down and applicable export/print.

# AC007 – Job & Resource Costing

Keep estimated, committed, completed and invoiced amounts separate. Recognize eligible costs and revenue according to FIN-001. Allocate existing internal expense pools without duplicating GL costs.

| Functional ID | Screen / tab / action |
| --- | --- |
| AC007.01 | Job Costing Overview |
| AC007.02 | Completed Uninvoiced Vendor Costs |
| AC007.03 | Earned Unbilled Revenue |
| AC007.04 | Vendor Cost Accrual |
| AC007.05 | Revenue Recognition |
| AC007.06 | Accrual Settlement & Reversal |
| AC007.07 | Fleet Operating Cost |
| AC007.08 | Warehouse Operating Cost |
| AC007.09 | Internal Resource Cost Allocation |
| AC007.10 | Contract & Project Cost Review |
| AC007.11 | Job Cost Adjustment |
| AC007.12 | Cost Variance Reconciliation |

Navigation rule: use shared registers, tabs and guided actions rather than separate applications. Access follows role and transaction permissions. Each register supports search, date and status filtering, source drill-down and applicable export/print.

# AC008 – General Ledger

Balanced multi-line journal engine; opening balances reconcile to party subledgers and control accounts. Retain currency, source, period, posting and reversal links.

| Functional ID | Screen / tab / action |
| --- | --- |
| AC008.01 | Journal Voucher Register |
| AC008.02 | Create / Edit Journal Voucher |
| AC008.03 | Recurring Journal Voucher |
| AC008.04 | Opening Balance Entry |
| AC008.05 | Opening Balance Import |
| AC008.06 | Customer Opening Balance |
| AC008.07 | Vendor Opening Balance |
| AC008.08 | Accounting Transaction Register |
| AC008.09 | Journal Verification & Posting |
| AC008.10 | Journal Reversal |
| AC008.11 | Account Ledger Inquiry |
| AC008.12 | Foreign Currency Revaluation |
| AC008.13 | Inter Cost Centre Reclassification |

Navigation rule: use shared registers, tabs and guided actions rather than separate applications. Access follows role and transaction permissions. Each register supports search, date and status filtering, source drill-down and applicable export/print.

# AC009 – Fixed Assets

Link vehicles and equipment to asset records; separate acquisition, capitalization and depreciation. Lease accounting treatment remains pending approved policy.

| Functional ID | Screen / tab / action |
| --- | --- |
| AC009.01 | Fixed Asset Register |
| AC009.02 | Asset Acquisition |
| AC009.03 | Asset Capitalization |
| AC009.04 | Asset Opening Balance |
| AC009.05 | Depreciation Calculation |
| AC009.06 | Depreciation Posting |
| AC009.07 | Asset Transfer |
| AC009.08 | Asset Improvement / Additional Capitalization |
| AC009.09 | Asset Disposal / Sale |
| AC009.10 | Asset Write-off |
| AC009.11 | Asset Value & Transaction History |

Navigation rule: use shared registers, tabs and guided actions rather than separate applications. Access follows role and transaction permissions. Each register supports search, date and status filtering, source drill-down and applicable export/print.

# AC010 – Budgets & Cost Control

Version budgets and compare against actuals; alerts by default. Blocking and advanced budgeting scope require confirmation.

| Functional ID | Screen / tab / action |
| --- | --- |
| AC010.01 | Annual Budget |
| AC010.02 | Department Budget |
| AC010.03 | Cost Centre Budget |
| AC010.04 | Customer Project Budget |
| AC010.05 | Contract Budget |
| AC010.06 | Budget Revision |
| AC010.07 | Budget vs Actual Review |
| AC010.08 | Budget Exception Review |

Navigation rule: use shared registers, tabs and guided actions rather than separate applications. Access follows role and transaction permissions. Each register supports search, date and status filtering, source drill-down and applicable export/print.

# AC011 – VAT & Tax

Keep tax classification distinct from calculation basis. Review tax point, recoverability, adjustments and return reconciliation; no statutory filing automation is approved here.

| Functional ID | Screen / tab / action |
| --- | --- |
| AC011.01 | VAT Overview |
| AC011.02 | Output VAT Register |
| AC011.03 | Input VAT Register |
| AC011.04 | Zero-Rated Transaction Register |
| AC011.05 | Exempt & Out-of-Scope Transactions |
| AC011.06 | Reverse Charge Transactions |
| AC011.07 | VAT Adjustment |
| AC011.08 | VAT Reconciliation |
| AC011.09 | VAT Return Preparation |
| AC011.10 | VAT Return History |
| AC011.11 | VAT Payment / Settlement |
| AC011.12 | Tax Exception Review |

Navigation rule: use shared registers, tabs and guided actions rather than separate applications. Access follows role and transaction permissions. Each register supports search, date and status filtering, source drill-down and applicable export/print.

# AC012 – Financial Closing

Reconcile subledgers, bank, PDC, accruals, assets and VAT before closing. Period locking must not close active operational contracts or jobs.

| Functional ID | Screen / tab / action |
| --- | --- |
| AC012.01 | Financial Period Overview |
| AC012.02 | Month-End Closing Checklist |
| AC012.03 | Receivable Reconciliation |
| AC012.04 | Payable Reconciliation |
| AC012.05 | Accrual & Unbilled Revenue Reconciliation |
| AC012.06 | Prepaid Expense Management |
| AC012.07 | Accrued Expense Management |
| AC012.08 | Period-End Adjustment Entries |
| AC012.09 | Period Lock / Reopening |
| AC012.10 | Financial Year Closing |
| AC012.11 | Opening Balance Carry Forward |
| AC012.12 | Financial Closing History |

Navigation rule: use shared registers, tabs and guided actions rather than separate applications. Access follows role and transaction permissions. Each register supports search, date and status filtering, source drill-down and applicable export/print.

# 4. Daily voucher specifications

| Voucher | Basic debit | Basic credit |
| --- | --- | --- |
| Receipt (REC) | Cash / bank | Customer / other ledger |
| Payment (PAY) | Vendor / expense / other ledger | Cash / bank |
| Contra | Receiving cash / bank | Paying cash / bank |
| Journal (JV) | Selected ledger(s) | Selected ledger(s) |

These are basic examples, not final FIN-001 templates. PDC, advances, tax, refunds, exchange differences and adjustments require their own approved rules.

## Receipt Voucher

Select customer or other ledger; enter one or multiple receiving cash/bank accounts and applicable credit lines. Select outstanding invoices, allocate partially or fully, retain unallocated advance/credit as applicable. Show instrument details for cheque payments. Example: debit cash 300 and bank 700; credit customer receivable 1,000.

## Payment Voucher

Select vendor or other ledger; enter multiple expense/payable/advance lines and applicable paying accounts. Allocate to one or many invoices or record advance. Example: debit vendor A 600 and vendor B 400; credit bank 1,000, subject to payment and party controls.

## Contra Voucher

Select source and destination cash/bank accounts. Support cash-to-bank, bank-to-cash, bank-to-bank and cash-to-cash; prohibit identical source/destination. Example: debit bank 500, credit cash 500. Bank fees are separate expense lines or linked voucher; transfer is not revenue or expense.

## Journal Voucher

Enter multiple debit and credit lines, narration, dimensions and supporting attachments. Validate balancing in base currency and applicable currency rules. Control manual postings to subledger control accounts. Reverse posted journals through linked correction.

Common fields: document number, transaction date, posting date, currency, exchange rate, ledger/party, amount, payment method, invoice allocation, cheque reference where relevant, job/project/contract/cost centre, narration and attachments. Common actions: New, Save Draft, Verify, Post, Print, View Audit, Reverse/Cancel as applicable. Posted vouchers are not silently overwritten.

# 5. Integration and posting checkpoints

| Event | Proposed effect |
| --- | --- |
| Enquiry / quotation / contract / SO / job / PO | No GL merely on creation or commitment |
| Customer-owned PL / GRN / dispatch / POD | Physical stock only; no company inventory value |
| Verified vendor service completion | Completed uninvoiced cost; eligible accrual |
| Earned service / elapsed billing period | Applicable revenue recognition and unbilled asset |
| Sales invoice | Receivable, applicable VAT and revenue/accrual clearing |
| Purchase invoice | Payable, applicable VAT and cost/accrual clearing |
| Receipt / payment | Settlement or advance as applicable |
| Contra | Cash/bank transfer |
| Expense | Expense or eligible asset and payment/liability |
| PDC clearance / return | Instrument and settlement transition |
| Depreciation / disposal | Approved asset accounting |
| Internal cost allocation | Management allocation or GL reclassification; no duplicate expense |
| Credit/debit note / reversal | Traceable adjustment to source |

Example before VAT: completion accrues vendor cost AED 3,650 (Dr direct cost, Cr accrued vendor cost) and eligible revenue AED 5,000 (Dr unbilled asset, Cr revenue). Invoice clears accruals into payable/receivable, not a second expense or revenue. Receipt and payment clear those balances. This illustration assumes recognition criteria are met; final classification and tax point remain FIN-001 decisions.

# 6. Controls and usability

Use a shared transaction engine for registers and shortcuts. Default customer/vendor terms, currency and applicable source pricing. Keep posting, approval, settlement and operational states distinct. Require balanced entries, duplicate checks, source linkage, period validation, permission enforcement, audit and idempotent posting. Use clear field-level errors and fast keyboard entry; hide optional fields until relevant.

# 7. Master dependencies and open decisions

Existing Master FSD V2.2 remains unchanged. M062 Chart of Accounts, M068 Posting Profile, M069 Cost Centre, M077 Permissions, M078 Approval Workflow, M079 Reason Code, M081 Numbering, M085 Import Mapping and M089–M092 billing/resource configurations support Accounts.

| Proposed reference | Configuration | Disposition |
| --- | --- | --- |
| M096 | Fixed Asset Category | Proposed new master |
| M097 | Depreciation Profile | Proposed new master |
| M098 | Budget Category | Proposed new master |
| M099 | Financial Adjustment Reason | Extend M079; avoid duplicate master |
| M100 | Bank Statement Mapping | Extend M085; avoid duplicate master |
| M101 | Recurring Financial Template | Proposed configuration |

These proposed references are not approved additions to the 95-master baseline. Final master numbering and treatment to be confirmed.

## Pending decisions

FIN-001: final chart mappings, VAT eligibility and tax points, recognition timing, PDC accounting, advance allocation, multi-currency rounding and exchange differences, lease/asset policy, opening balance migration and closing controls. Confirm budget scope, approval limits and internal costing methods. Do not block unrelated development for unresolved dependent rules.

## 8. Acceptance checks

Verify direct access to all nine daily vouchers; aliases resolve to the canonical screens and respect permissions. Test split receipts, multi-line payments, four contra directions, balanced journal and reversal, partial invoice allocation, PDC return, duplicate invoice prevention, accrual clearing, no duplicated internal expenses, bank matching, asset depreciation and period lock. Full test evidence and statutory posting validation are deferred to Accounts FSD and QA.

Delivery governance: identical development and live release code; environment-specific appsettings only. All database changes through versioned migration scripts and standalone Migrator. No repository or database changes are made by this inventory.


---

# Part G — Accounts Functional Specification V1.0 / FIN-001 decision package

**AENIX-ACCOUNTS-FSD-002 | 30 November 2026 | proposed finance design and acceptance fixtures; not accountant approval**

## G.1 Common engine and usability

Preserve AC001–AC012 and 136 canonical views, AC-T01–09 direct navigation, and all secondary aliases in Part F. Register with New, search/date/status/party filter, saved views, pagination, print/export and source drilldown. Routine form: date, party or ledger, amount, method, optional invoice selection; defaults load currency, terms and eligible sources; advanced allocations, FX, tax and dimensions expand only when applicable. Never force a separate voucher for each tender. Separate operational, draft, posting, approval, allocation and clearance statuses. All calculation and permission checks server-side. Draft → validated → review when required → posted → reversed via linked document; settlement and instrument status orthogonal. Cancel unposted draft releases source reservations. Posted financial records immutable; corrections link original and restore affected allocations or charge eligibility according to reason. Posting date must be in open period; tax point, service date, invoice date, transaction date and UTC audit date separate. If correction is in later open period, preserve original date and tax adjustment treatment. No silent retrospective edits.

Common header: internal ID, document type/series/no, entity/branch, transaction and posting dates, currency/FX snapshot, party, source refs, due date/terms, notes, status/version, audit. Lines: stable ID, ledger role/account, debit/credit in transaction and base currency, tax base/rate/treatment/recovery, source allocations, dimensions (job/service/project/contract/vehicle/warehouse/cost centre), references. All monetary arithmetic decimal, explicit currency precision and approved rounding. Posting command verifies authorization, active eligible accounts, legal entity, period, source version, evidence, positive amount or explicit correction, journal balance, idempotency, no double allocation; commit journal, subledger, source, tax and audit atomically, outbox after commit. Mandatory audit failure rolls back. Unique source event+posting type+version; repeated command returns previous result, conflicting replay rejected. No hardcoded prototype account numbers. Explicit control accounts with party dimension; manual JV cannot bypass party subledger; opening/reversal via same engine. Use scoped list/export/file access, verified payee, segregation for sensitive actions; no unnecessary approval for routine work. All schema changes via Migrator.

## G.2 Proposed chart of account roles (not numeric chart)

| Class | Account roles |
|---|---|
| Current assets | Cash, bank, AR control, contract asset/unbilled receivable as appropriate, vendor advance, employee advance, recoverable input VAT, PDC held/deposited, prepayment, disbursement recoverable, impairment allowance (contra asset) |
| Noncurrent assets | Land/building, vehicles, equipment, other PPE, accumulated depreciation/impairment (contra), right-of-use assets if applicable |
| Current liabilities | AP control, accrued vendor costs, accrued expenses, customer advances/contract liabilities, output VAT, VAT settlement, PDC payable, employee payable, current lease/loan liabilities |
| Noncurrent liabilities | Long-term lease/loan obligations, provisions where applicable |
| Equity | Capital, retained earnings, current-year result (report or authorized closing account), opening clearing temporary only |
| Revenue | Freight, transport, storage, handling, customs/service fees, other income, contra-revenue adjustments |
| Direct costs | Outsourced freight/transport/storage, direct labour, direct fleet/warehouse expense and other cost of services |
| Operating/other | Admin expenses, depreciation, bank fees, FX gain/loss, impairment, financing, tax expense, asset disposal gain/loss |

M061 hierarchy and M062 posting flags, M068 effective versioned event role mapping. Customer/vendor identities may share legal party but AR/AP open items separate; net exposure reporting is not legal offset. Use source category mapping for revenue/cost split, not one hardcoded ledger. Opening clearing must net zero after approved import. Financial statements exclude recoverable VAT from income/expense; irrecoverable tax belongs in eligible cost/asset/expense. Profit is not cash balance.

## G.3 Posting matrix — illustrative balanced test fixtures in AED

All examples assume the relevant recognition and tax criteria are satisfied, use positive amounts, and are alternative cases unless specified. No actual posting authorized. DR/CR are base currency. A 5% standard-rated example is not a ruling for a specific freight service. Full event implementation requires approved chart, policies, rounding and statutory treatment.

| Event | Debit | Credit | Rule / acceptance |
|---|---|---|---|
| ENQ/QTN/SO/contract/job/PO creation | — | — | No GL solely on commitment. |
| Customer-owned PL/GRN/POD | — | — | Physical movement only; ownership unchanged. |
| Verified incurred vendor service 3,650 | Direct service cost 3,650 | Accrued vendor cost 3,650 | Completion event posts once; no input VAT on estimate. |
| Earned service 5,000, not yet invoiced | Contract asset or unbilled receivable 5,000 | Revenue 5,000 | Recognition based on performance, not bill date; classification depends on unconditional right. |
| Sales invoice after above, 5% tax point now | AR 5,250 | Unbilled asset 5,000; output VAT 250 | Clear previously recognized asset; no second revenue. |
| Sales invoice with no prior accrual, earned now | AR 1,050 | Revenue 1,000; output VAT 50 | Direct or eligible billable line. |
| Invoice before earning, tax point now | AR 1,050 | Contract liability 1,000; output VAT 50 | Release liability to revenue on performance. |
| Subsequent performance | Contract liability 1,000 | Revenue 1,000 | No duplicate VAT. |
| Matched PINV after cost accrual, eligible input VAT | Accrued vendor cost 3,650; input VAT 182.50 | AP 3,832.50 | Clear matched amount only. |
| PINV actual 1,550 vs accrued 1,400, no tax in example | Accrued cost 1,400; direct cost variance 150 | AP 1,550 | Approved variance; margin changes once. |
| PINV lower than accrued 1,400, actual 1,300 | Accrued cost 1,400 | AP 1,300; direct cost 100 | Release excess accrual. |
| Direct vendor bill 1,000 + tax | Expense/eligible asset 1,000; input VAT 50 | AP 1,050 | No prior accrued cost; eligibility required. |
| Nonrecoverable tax on expense | Expense 1,050 | AP 1,050 | No recoverable input VAT. |
| Split receipt 1,000 | Cash 300; bank 700 | AR 1,000 | One voucher, multiple debit accounts. |
| Multi-invoice receipt 1,050 | Bank 1,050 | AR 1,050 | Allocate invoice A 600, B 450; no duplicate GL on allocation. |
| Split payment 1,000 | AP vendor A 600; AP vendor B 400 | Bank 800; cash 200 | Party line and tender splits; verified payees. If bank instruction one beneficiary, generate separate payment instructions linked to batch. |
| Other ledger receipt | Bank 100 | Other income 100 | Only actual income; loan/equity/refund uses proper role. |
| Other ledger payment | Expense 100 | Cash 100 | Same expense source; applicable tax separate. |
| Contra | Destination bank 500 | Source cash 500 | Other directions swap account roles; distinct accounts; no income/expense. |
| Journal | Expense 200; asset 300 | Accrued expense 500 | Valid multi-line balanced journal. |
| Customer advance 1,000, no tax due in fixture | Bank 1,000 | Customer advance 1,000 | Liability until earned/allocated; tax point separately tested. |
| Taxable advance gross 1,050, tax due now | Bank 1,050 | Contract liability 1,000; output VAT 50 | Final invoice/settlement must account for prior tax without duplication. |
| Apply untaxed advance to posted invoice | Customer advance 1,000 | AR 1,000 | Allocate exact lot; does not alter invoice gross. |
| Refund unused customer advance | Customer advance 200 | Bank 200 | If advance taxed, approved tax adjustment separately. |
| Vendor advance | Vendor advance 500 | Bank 500 | Asset; recoverable VAT only with eligibility. |
| Apply vendor advance | AP 500 | Vendor advance 500 | Reduce open bill, no second payment. |
| Vendor refunds unused advance | Bank 100 | Vendor advance 100 | No revenue. |
| Sales credit note after invoice 100+5 | Revenue adjustment 100; output VAT 5 | AR 105 | If prior revenue not earned, adjust liability instead; tax evidence and remaining correctable value. |
| Additional earned sale 100+5 | AR 105 | Revenue 100; output VAT 5 | Issue appropriate tax document; link original. |
| Supplier credit reducing bill 100+5 | AP 105 | Cost/asset 100; input VAT 5 | Correct source classification; supplier evidence. |
| Customer refund of posted AR credit | AR 105 | Bank 105 | Credit note already reduced revenue/tax; no second adjustment. |
| Employee expense claim approved 200 | Expense 200 | Employee payable 200 | Reimbursement clears liability. |
| Reimburse claim | Employee payable 200 | Bank 200 | No second expense. |
| Employee advance | Employee advance 300 | Cash 300 | Not expense. |
| Settle with receipts 250 and cash returned 50 | Expense 250; cash 50 | Employee advance 300 | Reconcile residual; tax split if eligible. |
| Petty cash replenishment | Petty cash 500 | Bank 500 | Contra only. |
| Prepayment | Prepaid expense 12,000 | Bank/AP 12,000 | Recognize monthly service as incurred. |
| Monthly prepaid release | Rent expense 1,000 | Prepaid expense 1,000 | Once per period. |
| Accrued utilities | Utilities expense 300 | Accrued expense 300 | Subsequent invoice clears. |
| Internal allocation of posted 1,000 | No new GL by default | No new GL by default | Analytical splits 600/400; or authorized net-zero expense reclass. |
| Incoming PDC held (proposed clearing model) | PDC held 1,000 | AR 1,000 | Separate uncleared exposure; no bank increase. Alternative memo-only until clearance requires explicit finance choice. |
| Deposit incoming cheque | PDC deposited 1,000 | PDC held 1,000 | No bank cash until clear. |
| Incoming cheque clears | Bank 1,000 | PDC deposited 1,000 | Once; match statement. |
| Incoming cheque returned before clearance | AR 1,000 | PDC deposited/held 1,000 | Restore original invoice allocation/advance role; bank fee separate. |
| Outgoing PDC issued | AP 1,000 | PDC payable 1,000 | Uncleared exposure separate; alternate memo model not mixed. |
| Outgoing clears | PDC payable 1,000 | Bank 1,000 | Once. |
| Outgoing returned before clearing | PDC payable 1,000 | AP 1,000 | Restore original payable allocation. |
| Bank fee | Bank charge expense 25 | Bank 25 | Only if not already posted. |
| Bank interest received | Bank 30 | Interest income 30 | Correct tax classification. |
| Asset acquisition | Asset clearing 240,000 | AP 240,000 | Tax omitted; no depreciation until available. |
| Capitalization | Vehicle PPE 240,000 | Asset clearing 240,000 | One asset link. |
| Annual depreciation (cost 240k, residual 40k, life 5 years) | Depreciation 40,000 | Accumulated depreciation 40,000 | Monthly schedule uses residual rounding; no duplicate GL. |
| Asset disposal (cost 240k, accumulated dep 160k, proceeds 90k; tax omitted) | Bank 90,000; accumulated dep 160,000 | PPE 240,000; gain 10,000 | Remove historical cost/contra; classify tax separately. |
| Asset writeoff (cost 20k, accumulated dep 15k) | Accumulated dep 15,000; loss 5,000 | PPE 20,000 | Approved evidence, no cash. |
| ECL allowance (if applicable) | Impairment loss 500 | AR loss allowance 500 | Gross receivable remains until authorized writeoff. |
| AR USD 100 initially at 3.60; settles at 3.70 | Bank 370 | AR 360; realized FX gain 10 | Preserve transaction amount and rate. |
| Open AR 360 revalued to 370 | AR valuation adjustment 10 | Unrealized FX gain 10 | Separate from payment; reverse/true-up per policy. |
| RCM taxable base 1,000 at 5%, fully recoverable | Input VAT 50 | Output VAT 50 | Purchase base/expense separate; restrict recoverability. |
| VAT settlement transfer (output 250; input 182.50) | Output VAT 250 | Input VAT 182.50; VAT payable 67.50 | Illustrative period close; match tax ledger. |
| VAT payment | VAT payable 67.50 | Bank 67.50 | No new VAT expense. |
| True disbursement paid on customer behalf, eligible | Disbursement recoverable 100 | Bank 100 | Not company expense/revenue; recover via receivable clearing. |
| Recover disbursement | Bank/AR 100 | Disbursement recoverable 100 | Legal eligibility/evidence required. |
| Opening example | Cash 1,000; AR 500 | AP 300; equity 1,200 | Opening batch only, party open items reconcile; not new sales. |
| Reversal | Original credits as debits | Original debits as credits | Linked to original with controlled tax/settlement/source handling. |

## G.4 Calculation, allocation and recognition rules

- Invoice net = sum quantity × rate less approved line discounts plus eligible charges; package fixed price allocated using approved component basis (proposed relative standalone selling prices; last residual deterministic); no package double bill. VAT-exclusive tax = approved taxable base × rate; inclusive tax = inclusive taxable gross × r/(1+r), only for genuinely taxable component. Cost/profit/total are configured arithmetic bases, not independent legal tax treatments. Preserve tax code/rate/date/base and recoverability. Proposed line rounding to currency minor unit, reconcile total; final FIN-001/Q2 must confirm legal rounding. Negative adjustments use linked note/reversal, not arbitrary clamps. Output VAT may become due before revenue/invoice under applicable date-of-supply rules; track tax event IDs and advance tax already accounted for. Input VAT recovery requires evidence and eligibility, not simply vendor cost × rate. VAT returns group by tax point and approved return mapping; reconcile tax ledger to GL, distinguish standard, zero, exempt, outside scope, RCM, adjustment and prior-period correction. No automated statutory submission claim.
- Customer receipt split: sum tender base amounts = sum settlement/advance/other credit base amounts plus approved FX balancing lines. Allocation table links receipt line, invoice open item, original currency amount, base carrying amount, allocation date and rate; one payment may settle multiple invoices, partial amounts allowed. Overpayment defaults to separately identified unapplied credit/advance (confirm treatment), never negative invoice outstanding. Customer may specify invoice allocation; proposed explicit selection first, oldest-due suggestion only if approved; no silent pro-rata multi-SO allocation. For combined invoice, preserve line-source amounts and approved attribution method; Q3 decision required. Unallocation reverses allocation and associated FX/advance transfer only, not bank receipt itself. Refund limit and instrument status checked. Gross AR/AP, advances, PDC and accrual exposure shown separately; legal offset only if criteria approved. Same party/currency compatibility or approved FX policy. Concurrency locks open item and advance lots; sum applied ≤ remaining. Reversal of receipt with settlements requires atomic restoration or authorized dependent correction.
- Revenue: recognize performance obligation satisfied at point in time or over time under approved framework. Billing eligibility is separate; contract asset conditional right vs receivable unconditional right, liability for advance/unearned consideration. Vendor actual incurred obligation recognized when criteria met even before invoice. Completion captures vendor, verified cost and contribution immediately in Operations; posting only approved accounting event. Principal vs agent gross/net assessment needed per service, not blanket cost-plus logic. Example revenue 5,000, actual vendor cost 3,650, contribution 1,350; sales/PINV clear already accrued amounts. Profit margin = contribution / net earned revenue if positive, otherwise undefined. Stage estimates/commitments/invoiced not summed. Customer-owned stock never company asset simply by receipt; loss/claim provision or recovery requires separately established liability/asset criteria.
- Resource allocation: eligible source expense pool P, usage u_i, allocation P×u_i/sum(u), residual rounding assigned deterministically or explicit unallocated pool. Example pool 1,000, 60/40 hours → 600/400. Zero denominator leaves unallocated pool for review; no invented cost. Record source journal, period, profile version, usage and allocation run; only one active allocation per source pool/scope; adjustment replaces via linked delta. Internal expense posted once, analytical allocation no second GL; approved reclassification net zero. Direct trip expenses source OP009.06–.09; salary imported from approved source, payroll engine not assumed. Fixed assets link M045/M095; depreciation starts when available for use, method/life/residual review and impairment policy. Lease recognition depends on applicable accounting framework (IFRS 16 if applicable); example initial DR right-of-use asset/CR lease liability at approved measurement, subsequent interest/payment and depreciation separately; exact discount rates and exemptions not assumed. Budget actual/commitment distinct; variance actual minus budget for expense; utilization actual/budget when budget nonzero. No hard block unless explicit rule.
- Bank reconciliation: import statement as evidence only, stable bank/account/external ref or reviewed fingerprint; duplicate row flagged. Match one-to-many/many-to-one with amounts, currency/date and references; match does not post. Unmatched legitimate fee/interest creates linked draft voucher. Closing statement + deposits in transit − outstanding withdrawals ± other documented bank-side differences = adjusted statement; ledger adjusted only by actual book corrections. Reconcile cash count with ledger, post approved shortage/overage. PDC held/deposited/cleared/returned/replaced lifecycle unique instrument; bank balances exclude held instruments; choose clearing vs memo-only model with Finance, no mixed treatment. Returned after clearing requires actual bank reversal and reinstatement, not pre-clearance shortcut.
- FX: store original, functional AED amount and rate convention (AED per transaction unit), rate source/date; no silent missing rate. Settlement realized gain/loss difference between carrying and settled base amounts; period-end monetary balances revalue separately with reversal/true-up policy. Nonmonetary historical-cost items not automatically revalued. Opening cutover: import party invoice/advance detail, outstanding PDC, banks, GL, asset cost/accumulated depreciation, unbilled/accrual and warehouse quantities separately; use balanced staging, no duplicate AR/AP control opening and no fresh sales; prior P&L/retained earnings treatment approved based on cutover date. Closing: reconcile bank, AR/AP, tax, PDC, accruals, cost pools, assets, trial balance, retained earnings and period entries, lock period server-side; year closing once (carry forward balance sheet and open items without duplicate journals). Ongoing jobs and contracts unaffected. Reopening authorized and audited, re-run reconciliation.

## G.5 Detailed functional view register

Each row supplements common fields and actions above and original inventory names. Acceptance is the last clause in the validation column; actual execution not certified. M059–070, M076–085, M089–095 and relevant proposed accounting extensions govern these views. Registers are read-only unless action explicitly routes to draft/controlled mutation. All posting actions use G.3/G.4 and only approved templates.

### AC001

| ID / view | Specific fields | Actions | Validation and acceptance |
|---|---|---|---|
| AC001.01 Finance Overview | Period, base currency, AR/AP, cash, accrual, unbilled | Refresh/drill | Ledger as-of and operational estimates separate; totals tie to controls |
| AC001.02 Pending Financial Transactions | Source, document, owner, due date, posting/approval status | Open, assign | No duplicate task; completed items leave queue |
| AC001.03 Customer Collection Worklist | Customer, due invoice, outstanding, contact, promise date | Log follow-up, open receipt | Aging as-of; no settlement by marking task done |
| AC001.04 Vendor Payment Worklist | Vendor, invoice due, verified bank, available advance | Select, prepare payment | Exclude holds and duplicate payment drafts |
| AC001.05 Pending Financial Approvals | Source version, requester, amount, reviewer | Approve/reject/return | Exact version and delegated authority; stale approval rejected |
| AC001.06 Financial Alerts & Reminders | Event, due date, recipient, severity, source | Open, acknowledge | Scoped deduplicated alerts; no financial mutation |

### AC002

| ID / view | Specific fields | Actions | Validation and acceptance |
|---|---|---|---|
| AC002.01 Sales Invoice Register | Invoice no, customer, dates, gross/net/tax, currency, posting and settlement | Search, new, export | Separate posted/draft; as-of balance |
| AC002.02 Create / Edit Sales Invoice | Customer, source charges, rate, quantity/UOM, discount, tax, dates, terms, currency, addresses | Select charges, draft, preview | Same customer and compatible grouping; reserve eligible charge atomically |
| AC002.03 Sales Invoice Details | Invoice header, lines, source allocations, tax, journals, settlement | Drill, print, correction | Immutable posted snapshot; balance derived |
| AC002.04 Direct Sales Invoice | Customer, authorized service, price, tax, reason, no source | Draft, verify | Direct invoice cannot bypass existing eligible charge or tax control |
| AC002.05 Invoice Posting & Verification | Document version, tax point, period, ledger roles, fingerprint | Verify, post | Atomic journal+subledger+charge consumption; retry no duplicate |
| AC002.06 Invoice Print, PDF & Email | Invoice number, legal names/TRNs, address, lines, tax, totals, terms | Preview, PDF, email | Historical approved template, no internal margin; scoped send |
| AC002.07 Sales Credit Note | Original invoice/line, credit quantity/value, tax, reason | Draft credit, post, allocate/refund | Cannot exceed remaining correctable amount; VAT correction tracked |
| AC002.08 Sales Debit Note / Additional Billing | Original invoice/charge, additional value, tax, approval | Draft additional invoice/note, post | Document type follows legal treatment; no silent invoice edit |
| AC002.09 Receipt Voucher Register | Receipt no, payer, method, currency, amount, allocations, status | Search, new, print | Posted receipts vs unapplied balance distinct |
| AC002.10 Create / Edit Receipt Voucher | Payer/ledger, one or more receiving accounts, credit lines, tender, cheque refs, FX, source | Save, allocate, post | Split receipts balance; per-tender sum; no unsupported control postings |
| AC002.11 Receipt Allocation | Receipt, invoice, available credit, allocation amount/date | Apply, unapply via correction | Atomic remaining amounts; no over-allocation or cross-party mixing |
| AC002.12 Customer Advance Receipt | Customer, SO/contract optional, tender, tax point, amount | Receive advance | Liability not revenue; tax evaluated on receipt |
| AC002.13 Advance Allocation | Advance lot, invoice, amount, FX, tax link | Allocate, reverse allocation | Cannot consume twice; VAT not duplicated |
| AC002.14 Customer Refund | Customer credit/advance, bank, refund amount, reason | Prepare, approve, post | Limit to refundable balance; verified payee and tax adjustment when required |
| AC002.15 Customer Account Overview | Customer, invoices, advances, PDC, ledger, unbilled, as-of | Drill, statement, export | Gross AR separate from advance and contingent exposure |
| AC002.16 Customer Collection Follow-up | Customer, overdue invoices, contact, promise date, notes | Log, schedule | History preserved; no automatic payment |

### AC003

| ID / view | Specific fields | Actions | Validation and acceptance |
|---|---|---|---|
| AC003.01 Purchase Invoice Register | Supplier, invoice reference/date, PO, gross/net/tax, status | New, search, export | Unique supplier reference within approved scope |
| AC003.02 Create / Edit Purchase Invoice | Vendor, invoice refs, PO/fulfillment allocations, net/tax, currency, terms | Match, draft, preview | Source quantities and accrued values retained |
| AC003.03 Direct Purchase Invoice | Vendor, expense/asset/service, reason, invoice evidence | Draft, verify | No duplicate matching or expense source; tax recoverability explicit |
| AC003.04 Purchase Invoice Matching | PO qty/rate, actual fulfillment, invoice qty/value, tax | Match, partial allocate | Three-way matching; variance separate, no overbilling |
| AC003.05 Purchase Invoice Variances | Variance type, value, evidence, reason, approver | Resolve, reject, return | Material variance approval bound to version |
| AC003.06 Purchase Invoice Verification & Posting | Invoice version, supplier tax evidence, period, posting roles | Verify, post | Clear matched accrual once; residual cost variance |
| AC003.07 Vendor Debit Note | Original vendor invoice, amount, tax, claim evidence | Prepare debit adjustment | Vendor credit evidence/tax rules; no arbitrary AP decrease |
| AC003.08 Vendor Credit Note | Original vendor invoice, supplier credit reference, amount, tax | Record vendor credit | Adjust AP/cost and recoverable VAT appropriately |
| AC003.09 Payment Voucher Register | Payment no, payee, method, amount, currency, allocations | New, search, print | Posted vs pending clearance distinct |
| AC003.10 Create / Edit Payment Voucher | Payee/ledger lines, paying accounts, tenders, FX, bank details | Draft, allocate, post | Balanced split payments; verified payee; no duplicate invoice settlement |
| AC003.11 Payment Allocation | Payment, invoices, amount, date, available balance | Apply, reverse | Atomic available balances, same vendor and approved currency handling |
| AC003.12 Vendor Advance Payment | Vendor, PO optional, amount, payment account, tax evidence | Pay advance | Asset until applied; VAT only with eligibility |
| AC003.13 Vendor Advance Allocation | Advance lot, invoice, amount, FX | Apply, reverse | No double consumption, preserve realized FX |
| AC003.14 Vendor Refund Received | Vendor credit/advance, bank, amount, source | Receive refund | Linked refundable balance and adjustment; no false revenue |
| AC003.15 Bulk Vendor Payment Preparation | Selected due invoices, payee, bank, currency, total, batch | Preview, approve, create vouchers | Stable batch keys; per-vendor checks; no automatic bank transmission |
| AC003.16 Vendor Account Overview | Vendor, invoices, accruals, advances, PDC, as-of | Drill, statement | AP ties to control; accrued uninvoiced separate |

### AC004

| ID / view | Specific fields | Actions | Validation and acceptance |
|---|---|---|---|
| AC004.01 Cash & Bank Overview | Cash/bank ledger, currency, book and reconciled balance | Drill | As-of journal not statement substitute |
| AC004.02 Cash Transaction Register | Cash ledger, dates, REC/PAY/contra, debit/credit, balance | Filter, open | Running balance from posted lines |
| AC004.03 Bank Transaction Register | Bank account, transaction dates, reference, reconciled flag | Filter, drill | Statement and book balances separate |
| AC004.04 Contra Voucher / Fund Transfer | Source/destination distinct cash/bank, amount, currencies, rate, reference | Draft, post | All four transfer directions; FX and fees separate; balanced |
| AC004.05 Cash Deposit | Cash source, bank destination, deposit slip, amount/date | Record deposit | Same contra engine; no revenue |
| AC004.06 Cash Withdrawal | Bank source, cash destination, withdrawal ref, amount/date | Record withdrawal | Same contra engine; no expense |
| AC004.07 Bank Statement Import | Bank, period, file hash, mapping, row ref, amount/date | Upload, map, validate | Replay deduplication; import alone no journal |
| AC004.08 Bank Reconciliation | Statement row, book lines, matching amounts, dates, difference | Match/unmatch, approve adjustment | Many-to-many matches; no duplicate journal; adjusted balances tie |
| AC004.09 Bank Charges & Interest | Bank, fee/interest, date, tax, evidence | Prepare voucher | Match existing event first; expense/income classified |
| AC004.10 Cash Balance Verification | Cash account, count date, denominations, book balance, discrepancy | Count, approve adjustment | No direct overwrite; signed variance |

### AC005

| ID / view | Specific fields | Actions | Validation and acceptance |
|---|---|---|---|
| AC005.01 PDC Overview | Instrument direction, amount, maturity, state, bank, party | Filter, drill | Held/deposited/cleared distinct |
| AC005.02 Cheques Received Register | Received instrument ID, payer, cheque no, bank, dates, voucher | Receive via REC, inspect | Unique active instrument; not available bank cash |
| AC005.03 Cheques Issued Register | Issued instrument ID, payee, bank, dates, voucher | Issue via PAY, inspect | Payee verified; no duplicate instrument |
| AC005.04 Cheque Deposit | Incoming cheque, deposit date, bank, slip | Deposit | Move held to deposited clearing only once |
| AC005.05 Incoming Cheque Clearance | Deposit, statement ref, clearance date, amount | Clear | Bank posting once; match statement |
| AC005.06 Outgoing Cheque Clearance | Issued cheque, statement debit, clearance date | Clear | Reduce bank and PDC payable once |
| AC005.07 Bounced / Returned Cheques | Instrument, return date, reason, bank charge, original allocation | Return, reverse | Restore exact receivable/payable or advance as appropriate |
| AC005.08 Cheque Replacement / Cancellation | Original instrument, replacement link, cancellation reason | Cancel, replace | Reverse original once; preserve history |
| AC005.09 Cheque Maturity Calendar | Maturity range, instrument direction/state, party | Filter, reminder | Cleared/cancelled excluded from active due list |

### AC006

| ID / view | Specific fields | Actions | Validation and acceptance |
|---|---|---|---|
| AC006.01 Expense Voucher Register | Expense no, source, category, date, net/tax, payment state | New, search | Source uniqueness; operational entries linked |
| AC006.02 Create / Edit Expense Voucher | Expense/asset account, payee, tax, amount, payment/ payable, dimensions, receipt | Draft, submit, post | No duplicate source or reimbursement; tax evidence |
| AC006.03 Employee Expense Claim | Employee, claim lines, receipts, trip/job, advance | Submit, review | Employee scope; duplicate receipt/claim detection |
| AC006.04 Expense Verification & Approval | Claim/version, evidence, threshold, cost dimensions | Approve, reject | Risk-based review, no self approval if required |
| AC006.05 Employee Expense Reimbursement | Approved claim, employee payable, bank/cash, reference | Reimburse | Clear payable, no second expense |
| AC006.06 Employee Advance | Employee, purpose, amount, due, payment account | Issue advance | Employee advance asset, not expense |
| AC006.07 Employee Advance Settlement | Advance, approved expense, returned cash/additional due | Settle | Sum applied+returned+remaining reconciles |
| AC006.08 Petty Cash Register | Petty cash ledger, custodian, receipts/payments, count | Filter, open | Actual cash vs outstanding advances distinct |
| AC006.09 Petty Cash Replenishment | Source cash/bank, petty cash ledger, amount | Replenish | Contra, not expense |
| AC006.10 Petty Cash Settlement | Custodian, count, receipts, advances, difference | Reconcile, close batch | Record real expenses once, authorized discrepancy adjustment |
| AC006.11 Recurring Expense Entry | Template, interval, dates, amount, tax, dimensions | Generate draft, stop | Unique template+period; no unapproved auto post |

### AC007

| ID / view | Specific fields | Actions | Validation and acceptance |
|---|---|---|---|
| AC007.01 Job Costing Overview | Job/service, expected, committed, verified, invoiced, allocated cost, earned revenue | Drill, filter | Stages not added together; mark provisional |
| AC007.02 Completed Uninvoiced Vendor Costs | Vendor, fulfillment, actual cost, matched invoice, remaining | Review, drill | Completion event unique; uninvoiced residual correct |
| AC007.03 Earned Unbilled Revenue | Charge/obligation, earned date, recognized net, billed net | Review, drill | Not all billable = earned; contract asset vs AR |
| AC007.04 Vendor Cost Accrual | Fulfillment, recognition date, account roles, amount, variance | Preview, post eligible | Idempotent accrual; no input VAT merely on estimate |
| AC007.05 Revenue Recognition | Obligation, recognition basis, progress, amount, earned period | Preview, post eligible | Policy/evidence; contract liability release where appropriate |
| AC007.06 Accrual Settlement & Reversal | Original accrual, matched invoice, residual, reversal date | Clear, adjust | No double expense/revenue; partial clearing |
| AC007.07 Fleet Operating Cost | Vehicle, trip, fuel, salary, maintenance, depreciation, period | Review source, allocate | Source-linked actuals; provisional estimates labelled |
| AC007.08 Warehouse Operating Cost | Warehouse, rent/lease, labour, utilities, occupancy, period | Review source, allocate | Customer inventory excluded from company inventory valuation |
| AC007.09 Internal Resource Cost Allocation | Source pool, profile/version, measured basis, denominator, residual | Preview, approve, allocate | Sum equals pool or explicit unallocated balance; no duplicate expense |
| AC007.10 Contract & Project Cost Review | Contract/project, earned, cost, contribution, currency | Drill, compare | Unique line attribution across dimensions |
| AC007.11 Job Cost Adjustment | Source cost, delta, reason, effective period, approval | Adjust, reverse | Preserve prior state; invoice/posting consequences reconciled |
| AC007.12 Cost Variance Reconciliation | PO/actual/invoice/internal allocation differences, source IDs | Investigate, resolve | No silent overwrite; each variance resolved once |

### AC008

| ID / view | Specific fields | Actions | Validation and acceptance |
|---|---|---|---|
| AC008.01 Journal Voucher Register | JV no, dates, source, debit/credit, status, currency | New, filter | Posted vs draft distinct |
| AC008.02 Create / Edit Journal Voucher | Ledger lines, debit or credit, transaction/base amount, FX, dimensions, narration | Draft, validate, post | Balanced base amounts, control account restricted, no same-line DR+CR |
| AC008.03 Recurring Journal Voucher | Template, recurrence, valid dates, lines, version | Generate, preview | One draft per template period; approved accounts |
| AC008.04 Opening Balance Entry | Cutover date, ledger, opening debit/credit, party/asset refs | Stage, validate, post | Balanced batch, no duplicate historical revenue |
| AC008.05 Opening Balance Import | File, mapping, rows, control totals, errors, source hash | Import, preview | No posting until balanced and approved; duplicate batch reject |
| AC008.06 Customer Opening Balance | Customer, open invoice refs, currency, due dates, advances | Stage/import | AR matches control, aged invoice details retained |
| AC008.07 Vendor Opening Balance | Vendor, open bills, due dates, currency, advances | Stage/import | AP matches control; no duplicate opening GL |
| AC008.08 Accounting Transaction Register | Journal ID, source, period, account, debit/credit, currency | Search, drill | Immutable source link, no edit |
| AC008.09 Journal Verification & Posting | Journal version, balance, account validity, period | Verify, post | Atomic and authorized, idempotency |
| AC008.10 Journal Reversal | Original journal, reason, date, reversal link | Reverse | No direct delete, dependent allocations corrected |
| AC008.11 Account Ledger Inquiry | Ledger, dates, opening/movements/closing, dimensions | Filter, drill/export | Running balance ties TB; security scope |
| AC008.12 Foreign Currency Revaluation | Open monetary items, closing rate, carrying base, delta | Preview, post, reverse if policy | Unrealized FX separate; no double revaluation |
| AC008.13 Inter Cost Centre Reclassification | Original cost line, from/to centre, amount, reason | Reclassify | Equal and opposite, net company expense unchanged |

### AC009

| ID / view | Specific fields | Actions | Validation and acceptance |
|---|---|---|---|
| AC009.01 Fixed Asset Register | Asset ID, class, resource link, cost, in-service date, NBV, status | New, drill | Unique resource link, historical values |
| AC009.02 Asset Acquisition | Supplier invoice, asset clearing, cost components, tax | Link acquisition | Expense vs capital eligibility, no duplication |
| AC009.03 Asset Capitalization | Asset clearing lines, ready date, cost, useful life, residual, method | Capitalize | Eligible cost once, approved threshold |
| AC009.04 Asset Opening Balance | Asset cost, accumulated depreciation, impairment, cutover | Stage opening | NBV ties GL and opening batch |
| AC009.05 Depreciation Calculation | Asset, method, period, days, residual, prior depreciation | Preview | No depreciation before available for use; residual floor |
| AC009.06 Depreciation Posting | Schedule, journal roles, period, amount | Post, reverse | One asset+period schedule posting, reconcile |
| AC009.07 Asset Transfer | Asset, source/dest location and centre, transfer date | Transfer | No sale or duplicate asset; reclassify if needed |
| AC009.08 Asset Improvement / Additional Capitalization | Asset, improvement cost, invoice, effective date, revised life | Capitalize eligible | Separate repair expense; prospective estimate changes |
| AC009.09 Asset Disposal / Sale | Asset, sale proceeds, tax, carrying amount, disposal date | Dispose | Remove cost and accumulated depreciation; gain/loss |
| AC009.10 Asset Write-off | Asset, reason, evidence, carrying value, approval | Write off | Impairment/disposal policy; no silent deletion |
| AC009.11 Asset Value & Transaction History | Asset, movements, depreciation, NBV and source journal | Drill/export | Rollforward ties GL |

### AC010

| ID / view | Specific fields | Actions | Validation and acceptance |
|---|---|---|---|
| AC010.01 Annual Budget | Year, version, account/category, monthly amounts, currency | Draft, approve | One active version per scope; no GL |
| AC010.02 Department Budget | Department, period, cost account, amount | Allocate budget | No duplicate department totals |
| AC010.03 Cost Centre Budget | Cost centre, account, period, amount | Set, revise | Hierarchy rolls up once |
| AC010.04 Customer Project Budget | Project, planned revenue/cost, period, version | Save, review | Same project as OP005 |
| AC010.05 Contract Budget | Contract, services, budget revenue/cost, period | Save, review | Avoid adding project and contract views together |
| AC010.06 Budget Revision | Original version, delta, reason, effective date | Revise, approve | Preserve original version |
| AC010.07 Budget vs Actual Review | Actual, commitment, approved budget, variance, utilization | Filter, drill | Clear actual vs commitment; zero budget yields undefined ratio |
| AC010.08 Budget Exception Review | Exception, threshold, budget version, source | Acknowledge, resolve | Alerts default; hard block only explicit policy |

### AC011

| ID / view | Specific fields | Actions | Validation and acceptance |
|---|---|---|---|
| AC011.01 VAT Overview | Tax period, output, recoverable input, adjustments, liability | Drill | Tax point separate from posting date |
| AC011.02 Output VAT Register | Tax invoice, tax point, treatment, base/rate/output VAT | Filter, drill | Tax ledger reconciles to output control |
| AC011.03 Input VAT Register | Supplier invoice, TRN, recoverable/nonrecoverable VAT, claim period | Filter, review | Evidence and eligibility before claim |
| AC011.04 Zero-Rated Transaction Register | Supply, qualifying treatment, evidence, tax base | Review | Zero rated distinct from exempt |
| AC011.05 Exempt & Out-of-Scope Transactions | Supply, classification, evidence, base | Review | Exempt/out-of-scope separate |
| AC011.06 Reverse Charge Transactions | Imported supply, jurisdiction, tax base, output/input eligibility | Preview, post | RCM output and eligible input separate |
| AC011.07 VAT Adjustment | Original tax entry, reason, tax period, amount, correction type | Prepare, approve | Traceable adjustment, no arbitrary negative base |
| AC011.08 VAT Reconciliation | Tax ledger, GL control, return boxes, differences | Reconcile | Unmapped entries resolved; no forced balancing |
| AC011.09 VAT Return Preparation | Period, return-box totals, adjustments, evidence, version | Generate draft, export | Current statutory mapping verified; no filing claim |
| AC011.10 VAT Return History | Filed period, version, external reference, evidence | Record filing, inspect | Filing status only with evidence |
| AC011.11 VAT Payment / Settlement | Tax payable, payment account, external reference | Post settlement | No repeat payment, not operating expense |
| AC011.12 Tax Exception Review | Missing tax evidence, classification, tax point, mapping | Resolve, escalate | No unsupported tax approval |

### AC012

| ID / view | Specific fields | Actions | Validation and acceptance |
|---|---|---|---|
| AC012.01 Financial Period Overview | Year/period, lock, reconciliation status, owner | Review | Date validation server-side |
| AC012.02 Month-End Closing Checklist | Checklist, evidence, exceptions, owner | Complete, approve | Required reconciliations pass; no pretend closure |
| AC012.03 Receivable Reconciliation | AR control, open items, advances, allocation differences | Reconcile | Difference zero or approved correction |
| AC012.04 Payable Reconciliation | AP control, open items, advances, accrual differences | Reconcile | AP and accrual roles separate |
| AC012.05 Accrual & Unbilled Revenue Reconciliation | Accrual/unbilled source, GL, invoice clearing, age, residual | Match, resolve | Source amounts tie, no double recognition |
| AC012.06 Prepaid Expense Management | Prepayment source, term, amount, amortization schedule | Calculate, post | Unique period, residual reconciled |
| AC012.07 Accrued Expense Management | Incurred expense, estimate, period, future invoice link | Accrue, clear | No duplicate expense on invoice |
| AC012.08 Period-End Adjustment Entries | Adjustment source, accounts, period, reason | Draft, approve, post | Balanced and authorized |
| AC012.09 Period Lock / Reopening | Period, lock/reopen reason, approved actor | Lock, reopen | No backdated posting to locked period; audit |
| AC012.10 Financial Year Closing | Year, final TB, retained earnings mapping, checklist | Preview, close | P&L close once; open jobs unchanged |
| AC012.11 Opening Balance Carry Forward | New year, prior closing balance, open items, FX | Carry forward/derive | No duplicate opening transaction; preserve aging |
| AC012.12 Financial Closing History | Close runs, period, actor, evidence, reversal | Inspect | Append-only history |

## G.6 Finance acceptance scenarios and open policies

| Fixture | Expected result |
|---|---|
| FIN-T01 split receipt and multi-invoice allocation | DR cash 300/bank 700, CR AR 1,000, no excess allocation; two concurrent allocations cannot exceed open item. |
| FIN-T02 multi-payee payment | DR AP 600+400, CR bank/cash 800+200; separate beneficiary instructions; retry no duplicate. |
| FIN-T03 four contra modes and JV | Distinct accounts, balanced, no P&L effect for pure transfers; unbalanced/control-bypass rejected. |
| FIN-T04 job to accrued cost/revenue to invoice | 5,000 net sale and 3,650 cost, contribution 1,350; invoices clear, no second income/cost. |
| FIN-T05 partial PINV/variance | Match partial actual, residual remains; 150 higher approved variance added once. |
| FIN-T06 customer/vendor advances | Partial allocation, overpayment, refund, reversal restore balances; tax point separate. |
| FIN-T07 PDC receive/deposit/clear/return | Instrument moves once; returned cheque restores exact party balance; no premature bank balance. |
| FIN-T08 VAT bases/inclusive/credit/RCM | 1,000×5%=50, 200×5%=10 only eligible fee, 800×5%=40 only eligible component; gross 1,050 inclusive yields 50; distinguish zero/exempt/out-of-scope; no duplicate advance tax. |
| FIN-T09 bank import/reconcile | Duplicate rows flagged; matched voucher no new GL; unmatched fee posts once. |
| FIN-T10 asset and resource | 40k annual depreciation on 240k/40k/5 years; allocation 600/400 reconciles to 1,000 source. |
| FIN-T11 FX | USD 100 at 3.60 settled 3.70 yields gain 10, no duplicate unrealized adjustment. |
| FIN-T12 opening/closing | AR/AP detail ties control; balanced opening; repeat carry-forward no duplication; locked period rejects posting. |
| FIN-T13 notes/reversals | Partial credit cannot exceed original; restore source tax and balances per policy; no direct edit. |
| FIN-T14 security/audit/atomicity | Wrong party, wrong role, forged posting role, stale version, failed audit, timeout/replay; no partial financial state. |
| FIN-T15 reports | Trial balance DR=CR; assets=liabilities+equity; AR/AP subledger and VAT/stock/cost reconciliation; as-of export matches screen. |
| FIN-T16 storage monthly and amendment | 100 pallets ×15×3 +100×15×3.50 =9,750; one eligible charge per segment; recurring job open. |
| FIN-T17 statutory extensions | Actual entity applicability, accounting framework, e-invoicing data mapping and external acceptance independently confirmed before activation. |

Finance decision sheet: approve accounting framework and chart roles; recognition principal/agent and contract asset/liability classification; tax eligibility, date-of-supply, rounding, recovery, advances, corrections, reverse charge, disbursement and international transport evidence; PDC clearing vs memo; allocation including Q3; FX rates/realization; asset useful lives/lease policy/ECL; opening cutover and closing; approval limits and cost pools. Recommended examples in this part are not signatures. No blanket development hold; prepare engine and draft views independently while dependent rules are resolved.

## G.7 External reference checks (30 Nov 2026)

Design sources reviewed for context, not individualized legal or tax advice: IFRS 15 https://www.ifrs.org/issued-standards/list-of-standards/ifrs-15-revenue-from-contracts-with-customers/ ; IAS 16 https://www.ifrs.org/issued-standards/list-of-standards/ias-16-property-plant-and-equipment/ ; IFRS 16 https://www.ifrs.org/issued-standards/list-of-standards/ifrs-16-leases/ ; IFRS 9 https://www.ifrs.org/issued-standards/list-of-standards/ifrs-9-financial-instruments/ . Confirm AENIX reporting framework, including IFRS 18 transition if applicable. UAE FTA disbursements/reimbursements https://www.tax.gov.ae/en/content/disbursements.reimbursements.aspx ; VAT return/payment guidance https://www.tax.gov.ae/en/taxes/Vat/vat.topics/filing.vat.returns.and.making.payments.aspx (general 28-day deadline, verify actual period); e-invoicing https://tax.gov.ae/en/content/uae.einvoicing.aspx ; CT https://tax.gov.ae/en/taxes/corporate.tax/faqs.aspx . Structured e-invoice data/export/provider status and corporate tax reconciliation are proposed readiness requirements, not approved full filing integrations; obtain entity turnover, dates, applicable legislation and provider details before selecting obligations. No claims of legal compliance, automatic filing or actual registration. Detailed current tax legislation, executed customer contracts and statutory sample invoice formats still require specialist verification.


---

# Part H — Master FSD V2.3 revision overlay

AENIX-MASTERS-FSD-001 | V2.3 proposed consolidated design. Part C retains the full M001–M095 specification unchanged except the explicit overlay below. This is the complete revised master baseline when read together with Part C; no duplicate master store. All existing IDs preserved. Proposed 101 logical references (92 core candidates, 5 conditional, 4 embedded, assuming approval); 99 distinct non-embedded configurations, not a sidebar count. M099/M100 are aliases embedded in existing masters; M023 already uses M079 taxonomy. No automatic migration/seed authorization.

| ID | Configuration / classification | Fields and controls | Consumers / acceptance |
|---|---|---|---|
| M096 | Fixed Asset Category / core candidate | Code/name, asset class, capitalization and disposal role mapping, default depreciation profile, threshold reference; effective version; no hardcoded eligibility | AC009; vehicle and equipment source refs unique, category not actual asset |
| M097 | Depreciation Profile / core candidate | Code, method, useful life/unit, residual policy, commencement/proration, expense and accumulated depreciation roles, effective date/version; approved assumptions only | AC009.05–06; preview schedule ties asset carrying amount; no historical overwrite |
| M098 | Budget Category / core candidate subject to budget scope | Code, account/category scope, revenue/expense type, cost centre/period, warning profile; no mandatory block by default | AC010; version and hierarchy avoid double rollup |
| M099 | Financial Adjustment Reason / embedded M079 | Category, action/document, reason, evidence/remarks requirement, active status | Notes, reversal, refund, writeoff, close/reopen; same taxonomy not a second table |
| M100 | Bank Statement Mapping / embedded M085 | Bank/account scope, file type, sheet/header, date/decimal format, amount direction, currency, external reference/fingerprint, version | AC004.07; staged preview and duplicate detection, no auto posting |
| M101 | Recurring Financial Template / core candidate | Template type (expense/journal), interval, start/end, effective version, account roles, amounts/currency/dimensions, source, review mode; actual generated documents separate | AC006.11 / AC008.03; unique template-period; no unapproved automatic posting |

| Existing IDs | Required revision to fields / behavior |
|---|---|
| M001/M007/M070 | Functional currency and reporting year protected; opening/cutover and tax period not interchangeable; financial period lock checked server-side. |
| M011/M013/M026 | Party control/subledger refs, credit/payment terms, unapplied and advance policy; verified bank details; no master-editable balances. |
| M028–M030/M063–064 | Revenue/direct cost role by service category/line; mandatory tax configuration separate from statutory eligibility; tax point/recovery/rounding version. |
| M045/M049/M095 | Fixed asset or lease ref, expense/cost centre mapping; equipment ownership separate from customer stock ownership. |
| M059/M060 | Rate source/type, effective date, base convention, approved currency precision and period-end rates; transaction snapshot. |
| M061/M062/M068 | Account class, posting/control flags, party role, currency and tax event role; distinct accrual, clearing, PDC, advance, FX, assets, impairment and closing; versioned event mapping, no fixed prototype numbers. |
| M065–067 | Verified company bank ledger links and tender types including cash, bank and cheque/PDC; instrument/reference requirements. |
| M069/M091/M092 | Direct/shared actual source pools, measured usage, allocation scope/period and rounding; no duplicate GL. |
| M075/M081 | Receipt/payment/contra/JV and invoice/credit note series and layouts; source links, immutable numbering and authorized output. |
| M077–080 | Finance permissions by create/post/reverse/allocate/export, approved sensitive actions, reason and immutable audit. |
| M085 | Reusable opening balance, bank statement and financial expense mapping, no second import engine. |
| M089 | Charge eligibility and grouping, periodic billing, tax and accounting event linkage; billing and recognition separate. |

Additional specialist configuration (lease, ECL, corporate tax, structured e-invoice) to be scoped under FIN-001 after entity facts/framework and applicable obligations are verified. Reuse M068/M082/M075 or extend with next stable IDs only if genuinely needed. M098/advanced budgets conditional in delivery priority even if core candidate in design classification. Record owner acceptance of the proposed M096–101 scope and classification; do not silently seed or renumber existing masters.


---

# Part I — Reports Screen Inventory & Functional Specification V1.0

**AENIX-REPORTS-FSD-003 | proposed baseline | 30 November 2026**

One Reports hub with eight categories below, role-aware favorites, searchable report names, recent views, and direct links from Job/Customer/Contract/Project/Fleet/Warehouse/Finance 360. Not a long sidebar. Each row has a stable new report ID, canonical data source, measure, additional filters and drill/reconciliation behavior. No duplicate report data store; use authoritative read models and scoped query endpoints. Report definitions below are proposed, not proof of existing implementation. Conditional statutory reports are explicit; no automatic filing. Standard report fields include source identifier, business date, currency/UOM, status, source dimensions and calculated measures as relevant. Every report has date/as-of filter, permitted entity/branch/party, export, drill-down and clear loading/empty/error states. Default date current financial month for flow reports; as-of today for balances; explicit timezone Asia/Dubai for business dates, UTC audit. As-of snapshots exclude later posting and allocation events; distinguish business/tax/posting date and disclose filter semantics. Use decimal and preserve rounding/FX snapshots. Base AED totals use booked rates; original currencies/UOMs grouped, never add incompatible units. Draft/void/reversed states shown separately or excluded from posted totals; reversal included by actual posting date. Report print/PDF/Excel exports reproduce same filters, permissions and snapshot; no restricted margin/bank data to customer/vendor. Paginate and cap interactive queries; async bounded exports with scoped retrieval where required. No mock data fallback in production.

### Report calculation conventions

- Counts: distinct headers vs service lines clearly labelled. Cohort conversion denominator includes only eligible cohort; no division by zero. Completion percent uses defined quantities or distinct count, not mixed units. Time KPI uses planned vs actual evidence, not arbitrary status edits.
- Stock: opening + signed physical movements = closing; eligible minus unconsumed reservations = available; held excluded from eligible; no netting across owners/SKUs/conditions. Aging requires actual lot/approved consumption linkage, otherwise mark unavailable. Customer inventory quantities do not feed company inventory value.
- Revenue/cost: management earned, eligible billable, posted invoiced, collected shown separately. Use unique charge/recognition/cost event IDs; cost stage values not added; allocation source pool reconciliation. Profit before tax vs contribution vs net income labelled; net revenue excludes recoverable VAT. Margin undefined if denominator ≤0. Warehouse/fleet/project/customer report drill uses same lines, totals across overlapping analytical dimensions not additive.
- AR/AP aging: outstanding at as-of = original posted open item less dated effective allocations and adjustments as-of; use due date (approved fallback when missing), current/not due, 1–30,31–60,61–90,91+ days proposed buckets; advances, PDC and accruals separate. Net exposure not statutory offset. Statement totals reconcile to open items and control accounts. Cash flow not inferred from P&L; map operating/investing/financing and exclude internal transfer, separate noncash and FX effects.
- GL: trial balance uses all posted accounts for entity; filtered cost-centre view may not independently balance unless full dimension allocation. Balance sheet includes current-year result once; retained earnings rollforward reconciles. P&L period excludes opening equity and recoverable tax; present tax/other income separately per framework. Tax reports use tax event date and approved box mapping; compare VAT control, not invoice total×rate. All financial reports subject to FIN-001 and approved reporting framework.

### RP001 Management & dashboards

| Report ID / name | Canonical source | Measures / calculation | Additional filters | Drill-down / acceptance |
|---|---|---|---|---|
| RP001.01 Executive dashboard | GL + job/charge/stock ledgers | earned revenue, recognized cost, contribution, AR/AP, cash, active work | division, period | drill metric to canonical report, financial vs provisional separated |
| RP001.02 Operations dashboard | OP006–009 | job/service counts by execution state, overdue, completion ratio | owner, service, contract | Job 360, unique jobs vs service counts |
| RP001.03 Warehouse dashboard | OP010 movement/reservation | physical, reserved, held, available, inbound/outbound and occupancy | warehouse, owner | Stock 360, quantities by UOM |
| RP001.04 Finance dashboard | AC001/GL/open items | cash, gross AR/AP, advance, accrual and tax | currency, as-of | control account detail |
| RP001.05 Contract dashboard | OP004/charge/cost | active/expiring, earned/billed, contribution | contract type, renewal | Contract 360 |
| RP001.06 Fleet dashboard | OP009 | available/assigned/down vehicles, utilization, cost | vehicle class, ownership | trip/vehicle history |
### RP002 CRM & commercial

| Report ID / name | Canonical source | Measures / calculation | Additional filters | Drill-down / acceptance |
|---|---|---|---|---|
| RP002.01 Enquiry pipeline | OP002 | distinct enquiry counts and value by current stage | pipeline, owner, source | enquiry board |
| RP002.02 Enquiry conversion | OP002/003/006 | won count ÷ eligible cohort, stage conversions | created cohort, source | linked quotation/SO; define denominator |
| RP002.03 Follow-up report | OP001/002 | pending/due/overdue/completed activities | owner, due date | activity source |
| RP002.04 Lost enquiry analysis | OP002 | lost count and estimated value by reason | reason, pipeline | lost history |
| RP002.05 Quotation register | OP003 | latest/selected revision, net/tax/gross, conversion | status, validity | quotation version |
| RP002.06 Quotation conversion | OP003/006 | accepted and converted distinct quantities/value | customer, service | source allocation |
| RP002.07 Contract register | OP004 | validity, services, active state and commitments | contract type, customer | contract detail |
| RP002.08 Contract expiry/renewal | OP004 | days to expiry, notice date, pending renewal | owner, expiry range | renewal view |
| RP002.09 Contract rate change history | OP004.05/M031–034 | old/new rate, effective interval, version | service, amendment | approved evidence |
| RP002.10 Project register and progress | OP005 | project status, jobs and milestone progress | manager, contract | project detail |
| RP002.11 Sales order register | OP006 | ordered/allocated/completed/billed/cancelled quantities and value | status, customer | SO line allocation |
| RP002.12 Sales order balance | OP006/AC002 | order remaining, invoice allocation, advances/settlement separately | SO, currency | source lines, Q3 attribution |
### RP003 Jobs & procurement

| Report ID / name | Canonical source | Measures / calculation | Additional filters | Drill-down / acceptance |
|---|---|---|---|---|
| RP003.01 Job register | OP007 | unique jobs, service state, customer and schedule | service, owner, status | Job 360 |
| RP003.02 Job progress | OP007.04 | planned/completed quantities and due status | service, execution | completion event |
| RP003.03 Job profitability | OP007/AC007 | earned net minus verified actual vendor/internal costs, margin | job, service, currency | cost/charge source, no stage duplication |
| RP003.04 Service profitability | charge/cost ledger | earned less attributed cost by service | category, division | source lines |
| RP003.05 Customer profitability | charge/cost ledger | earned less attributed costs by customer | customer/category | job/service drill |
| RP003.06 Contract profitability | charge/cost ledger | earned less attributed costs by contract | contract/version | project/job drill |
| RP003.07 Project profitability | charge/cost ledger | earned less attributed costs by project | project | job/service drill |
| RP003.08 Estimated vs actual job cost | OP007/AC007 | estimate vs commitment vs completed vs invoiced, deltas | service, vendor | cost source |
| RP003.09 Pending job documents | OP007.08 | missing/expired/unverified stage requirements | document type, owner | checklist |
| RP003.10 Job completion and unbilled | OP007.10/charge | verified completion and remaining eligible billing | completion date | charge detail |
| RP003.11 Vendor assignment register | OP007.05 | vendor service lines, assignment/fulfillment status | vendor, execution | PO link |
| RP003.12 Purchase order register | OP008 | committed/fulfilled/invoiced/cancelled qty/value | vendor, PO state | PO line |
| RP003.13 Open PO commitment | OP008 | authorized remaining unfulfilled quantity/value | due, vendor | PO balance |
| RP003.14 Vendor performance | OP008/010 | verified on-time rate, fulfilled vs promised, exceptions | vendor, period | evidence; denominator disclosed |
| RP003.15 Vendor invoice matching variance | AC003/OP008 | PO vs actual vs PINV difference | variance state, vendor | matching case |
| RP003.16 Completed uninvoiced vendor cost | AC007.02 | verified incurred cost less matched invoiced amount | vendor, completion period | fulfillment/accrual; distinguish operational vs GL |
| RP003.17 Exceptions and claims | OP012 | open/closed, missing/excess/damage, liability/claim status | type, owner, party | case evidence |
### RP004 Fleet & resources

| Report ID / name | Canonical source | Measures / calculation | Additional filters | Drill-down / acceptance |
|---|---|---|---|---|
| RP004.01 Vehicle register and availability | M045/OP009 | ownership, assignment, downtime | vehicle, date | availability calendar |
| RP004.02 Driver assignment and utilization | M046/OP009 | assigned hours/trips, availability | driver, vendor | trip evidence |
| RP004.03 Trip register | OP009 | trip status, route, planned/actual dates, deliveries | vehicle, driver | trip detail |
| RP004.04 Trip profitability | OP009/AC007 | attributed earned revenue minus direct/allocated cost | trip, job | source cost |
| RP004.05 Vehicle operating cost | AC007.07 | fuel, toll, salary, maintenance, depreciation, actual vs allocation | vehicle, expense type | expense source |
| RP004.06 Fuel and mileage | OP009.07 | fuel units, distance, consumption per distance when compatible | vehicle, fuel type | odometer evidence |
| RP004.07 Toll and parking | OP009.08 | actual expenses by trip and period | vehicle, category | expense voucher |
| RP004.08 Maintenance and downtime | OP009.11–12 | cost, scheduled/actual days, next service | resource, type | maintenance record |
| RP004.09 Fleet utilization | OP009.13 | assigned eligible hours ÷ available capacity hours | vehicle class, period | booking and downtime; no double overlap |
| RP004.10 Vehicle document expiry | OP009.14 | days to expiry, verification status | document type | document record |
| RP004.11 Equipment usage and cost | M095/OP010/AC007 | measured usage and allocated expense | equipment, warehouse | usage/cost pool |
### RP005 Warehouse & inventory

| Report ID / name | Canonical source | Measures / calculation | Additional filters | Drill-down / acceptance |
|---|---|---|---|---|
| RP005.01 Expected inbound PL | OP010.02 | expected qty by owner/SKU/UOM and pending receipt | warehouse, job | PL lines |
| RP005.02 GRN register | OP010.04/.07 | verified physical receipt qty by condition | receipt date, operator | GRN movement |
| RP005.03 Inbound reconciliation | OP010.06 | expected vs actual cumulative, shortage/excess/damage separately | PL, GRN, case | allocation evidence |
| RP005.04 Outbound request register | OP010.10 | requested/approved/reserved quantities | customer, date | release request |
| RP005.05 Release and dispatch register | OP010.13–14 | reserved, dispatched and in-transit qty | warehouse, date | movement event |
| RP005.06 POD register | OP010.15 | verified delivered quantity and evidence | operator, customer | POD lines |
| RP005.07 Outbound reconciliation | OP010.17 | requested/approved/dispatched/delivered/returned/missing | case, SKU | allocation and dispatch evidence |
| RP005.08 Current stock | movement/reservation ledger | physical, eligible, held, reserved, available | owner, warehouse, SKU, lot, condition | movement drill; nonnegative |
| RP005.09 Customer stock statement | movement ledger | opening+receipts−issues±adjustments=closing by owner/SKU | customer, warehouse, UOM | movement source |
| RP005.10 Stock movement history | OP010.21 | dated signed qty and running balance | movement type, SKU, lot | source document |
| RP005.11 Stock aging | movement/lot ledger | remaining quantities by receipt age using approved consumption identity | age buckets, owner | lot/receipt; not financial valuation |
| RP005.12 Batch and expiry | OP010.22 | remaining qty and expiry days | lot, condition | lot record |
| RP005.13 Reserved stock | OP010.23 | active unconsumed reservation | request, expiry | reservation |
| RP005.14 Damaged and quarantine | OP010.24 | held/damaged/excess quantities and disposition | condition, case | exception |
| RP005.15 Returns and losses | OP010.25/012 | verified returned, lost and pending investigation separately | reason, party | return/case |
| RP005.16 Warehouse transfers | OP010.26 | dispatched, in-transit, received quantities | source/destination | linked movements |
| RP005.17 Physical count variance | OP010.27 | count vs reconciled book snapshot | count run, warehouse | count evidence |
| RP005.18 Stock adjustment register | OP010.28 | signed movement delta by reason | approval, SKU | adjustment journal/movement |
| RP005.19 Warehouse occupancy | OP010.29/.32 | measured pallet/area/CBM occupancy vs compatible capacity | date, owner | usage evidence |
| RP005.20 Storage billing detail | OP010.30/charge | billable units×effective rate, segments/free days/minimum | contract, warehouse, period | charge and rate snapshot |
| RP005.21 Handling billing detail | OP010.31 | verified event qty×rate and costs | handling type, customer | usage source |
| RP005.22 Warehouse operating profitability | AC007.08 | earned storage/handling less external/internal allocated cost | warehouse, customer | cost pool and charge; no customer stock GL |
| RP005.23 Import history and errors | M085/staging | batch count, valid/rejected rows, replay status | party, document type | authorized import batch |
### RP006 Billing & settlements

| Report ID / name | Canonical source | Measures / calculation | Additional filters | Drill-down / acceptance |
|---|---|---|---|---|
| RP006.01 Eligible unbilled charge report | OP011 | eligible amount/qty less posted and draft-reserved allocations | customer, service, period | charge source; operational not automatically GL earned |
| RP006.02 Recurring billing calendar | M089/OP011 | due cycles, billable status and generated charges | contract, frequency | period review |
| RP006.03 Invoice source allocation | AC002 | invoiced qty/value by job/SO/charge | customer, invoice | line allocation |
| RP006.04 Sales invoice register | AC002 | posted net/tax/gross and credits separately | invoice/tax/posting dates, currency | invoice and journal |
| RP006.05 Purchase invoice register | AC003 | posted cost/tax/gross and supplier credits | vendor, date | PINV and journal |
| RP006.06 Receipt voucher register | AC002.09 | posted tender and allocated/unallocated amount | method, payer | receipt lines |
| RP006.07 Payment voucher register | AC003.09 | posted paying account and allocation | method, payee | payment lines |
| RP006.08 Contra voucher register | AC004 | source/destination amounts, fees separately | cash/bank, currency | voucher journal |
| RP006.09 Journal voucher register | AC008 | debits/credits and source | account, status | posted journal |
| RP006.10 Credit and debit note register | AC002/003 | adjustment base/tax/gross and original document | direction, reason | note and original |
| RP006.11 Customer statement | AR open items/GL | opening+invoices−settlements±notes=closing | customer, currency | invoice/receipt allocations |
| RP006.12 Vendor statement | AP open items/GL | opening+bills−settlements±adjustments=closing | vendor, currency | bill/payment allocations |
| RP006.13 Receivable aging | AR open items | outstanding by due-date bucket as-of | customer, collector | open invoice; advances separate |
| RP006.14 Payable aging | AP open items | outstanding by due-date bucket as-of | vendor | open bill; accrual separate |
| RP006.15 Customer advance/unapplied | advance ledger | received−allocated−refunded±reversal | customer, SO | advance lot |
| RP006.16 Vendor advance | advance ledger | paid−applied−refunded±reversal | vendor, PO | advance lot |
| RP006.17 Customer collection summary | AC002 | receipts by period, allocation and overdue collection | collector, customer | receipt detail |
| RP006.18 Vendor payment summary | AC003 | payments by period and allocation | vendor, method | payment detail |
| RP006.19 Refund register | AC002/003 | refund amount/source and status | direction, party | original credit/advance |
| RP006.20 PDC receivable register | AC005 | held/deposited/cleared/returned values | bank, maturity | instrument and voucher |
| RP006.21 PDC payable register | AC005 | issued/cleared/returned values | bank, maturity | instrument and voucher |
| RP006.22 PDC maturity forecast | AC005 | active instrument due value by maturity | direction, date | instrument; not actual cash |
### RP007 Financial & tax

| Report ID / name | Canonical source | Measures / calculation | Additional filters | Drill-down / acceptance |
|---|---|---|---|---|
| RP007.01 General ledger | posted journal | opening, debit, credit, closing by account | account, cost centre | source journal |
| RP007.02 Trial balance | posted journal | opening/movement/closing debit and credit, totals equal | period, account group | ledger; whole entity control |
| RP007.03 Profit and loss | GL revenue/cost/expense | net revenue−direct cost=gross profit |  less operating costs ± other items = net before/after tax as mapped | period, division;ledger; no VAT recoverable income/expense |
| RP007.04 Balance sheet | GL asset/liability/equity | assets=liabilities+equity including current result once | as-of, comparison date | ledger; no duplicate retained earnings |
| RP007.05 Cash flow statement | GL cash movements + noncash adjustment mapping | operating/investing/financing cash movement, opening to closing | period, method | cash source; exclude internal transfers |
| RP007.06 Day book | posted journal | all dated voucher events with DR/CR totals | date, document type | source |
| RP007.07 Cash book | cash GL | opening+receipts−payments±adjustments=closing | cash ledger | voucher |
| RP007.08 Bank book | bank GL | opening/movements/closing | bank ledger | voucher |
| RP007.09 Bank reconciliation report | AC004.08 | book vs statement adjusted balances and unmatched items | bank, statement date | match group |
| RP007.10 Cash verification | AC004.10 | count vs book and approved variance | cash ledger, count date | count record |
| RP007.11 Accrued vendor liability | GL/accrual ledger | recognized accrued−cleared±adjustment | vendor, age | fulfillment/journal |
| RP007.12 Earned unbilled asset | GL/recognition ledger | recognized−invoiced/cleared±adjustment | customer, contract | obligation/journal |
| RP007.13 Prepaid expense schedule | AC012.06 | opening/additions/amortization/closing | account, source | prepayment |
| RP007.14 Accrued expense schedule | AC012.07 | opening/accrued/cleared/closing | account, source | expense accrual |
| RP007.15 Expense analysis | GL and AC006 | direct/indirect classified costs by category and period | cost centre, expense type | expense/journal |
| RP007.16 Cost allocation reconciliation | AC007.09 | pool=allocated+unallocated, no duplicate GL | profile, resource | allocation run |
| RP007.17 Fixed asset register and NBV | AC009 | cost−accumulated depreciation−impairment | asset category, location | asset record |
| RP007.18 Depreciation schedule | AC009 | period depreciation and accumulated amount | method, asset | posting journal |
| RP007.19 Asset movement/disposal | AC009 | additions, transfers, disposals, gains/losses | category, period | asset movement |
| RP007.20 Budget vs actual | AC010/GL | approved budget, actual, commitment separately, variance and utilization | version, centre | budget source |
| RP007.21 FX gain/loss | AC008 | realized vs unrealized adjustments | currency, period | settlement/revaluation |
| RP007.22 Output VAT | tax ledger | tax base and tax by treatment/tax point | tax period, code | invoice/tax event |
| RP007.23 Input VAT | tax ledger | eligible, ineligible, claimed and deferred amounts | vendor, recovery status | PINV evidence |
| RP007.24 VAT zero/exempt/out-of-scope | tax ledger | separate bases and classifications | code, tax point | source evidence |
| RP007.25 Reverse charge VAT | tax ledger | output and recoverable input separately | jurisdiction, code | RCM source |
| RP007.26 VAT reconciliation and return draft | AC011 | return boxes vs tax ledger vs GL, differences and adjustments | tax period, version | tax events; not filing certificate |
| RP007.27 VAT payment/return history | AC011 | recorded filed reference and payments | period, status | external evidence |
| RP007.28 Opening balance reconciliation | AC008 | GL and detailed open item/asset totals, clearing difference | cutover batch | opening lines |
| RP007.29 Period closing report | AC012 | checklist, reconciliation, locks and adjustment status | year, period | close run |
| RP007.30 ECL/impairment review (conditional) | AC008/009 | allowance, age and approved risk basis | party, asset | policy/evidence |
| RP007.31 Lease liability/ROU rollforward (conditional) | AC009/008 | opening, additions, payments, interest, depreciation and closing | lease, period | contract and journal |
| RP007.32 Corporate tax reconciliation (conditional) | GL/approved adjustments | accounting profit to taxable income with separately approved adjustments | tax period | supporting schedule; no automated filing |
| RP007.33 E-invoice readiness/status (conditional) | AC002/003/provider events | validated/accepted/rejected/awaiting transmission and evidence | document, provider | structured invoice event |
### RP008 Audit & administration

| Report ID / name | Canonical source | Measures / calculation | Additional filters | Drill-down / acceptance |
|---|---|---|---|---|
| RP008.01 Business audit trail | M080/audit ledger | event, actor, time, source version, reason and masked changes | entity, action, user | authorized original |
| RP008.02 Approval history | M078/review records | requested/approved/rejected, exact version, duration | approver, type | approval record |
| RP008.03 User activity/security events | security log | authorized security event counts/detail | user, event, period | restricted evidence; no secrets |
| RP008.04 Master change history | master audit | versions and changes by master | M ID, actor | historical record |
| RP008.05 Financial posting integrity | GL/source | unbalanced/orphan/duplicate/source mismatch counts | event, period | exception evidence |
| RP008.06 Stock integrity report | movement/reservation | negative/overreserved/orphan/duplicate events | owner, warehouse | movement evidence |
| RP008.07 Notification delivery audit | outbox/worker | queued/sent/failed/retried, deduplication | channel, event | redacted delivery log |
| RP008.08 Data migration and release evidence | Migrator journal/release manifest | version/checksum/status/target identity | environment, version | restricted engineering record |

Total: 132 proposed reports across 8 groups (including conditional reports). Each ID is a design reference, not an implemented endpoint.

### Report QA and access

Validate report total to authoritative source at same dates/currency and role; drill-down sums equal summary where measures additive. Test boundary dates, empty results, negative reversal, partial payment as-of before/after, FX, multi-SO attribution, owner-separated SKU, dispatch/POD, active recurring storage, versioned rates, cost allocation, report export matching visible totals and denied rows. Reconcile GL trial balance, balance sheet equation, AR/AP controls, VAT, cash and bank; test historical snapshots after master edits. Benchmark approved workload and query plan, not invented SLA. No actual report query or software test executed in this design.


---

# Part J — Cross-module functional audit and gap register V2.0

## J.1 Design audit (not executed software tests)

| Audit area | Cross-module invariant / test | Design disposition and remaining evidence |
|---|---|---|
| Commercial → job | Accepted quote/contract line snapshot, partial SO allocation, direct job authorization | Covered OP003–007; actual SO activation pending FLOW/Q1/Q8. |
| Master pricing | No arbitrary fallback; explicit missing vs zero; approved override and effective version | V2.2 design differs from existing tier hierarchy; RATE-001 needed. Latest P3 corrections committed, independent negative tests pending. |
| Contract/project | Optional project, multiple services and billing methods; expiry does not cancel historical work | Covered; actual fields/versions and rate date not fully verified. |
| Procurement | PO only external; fulfillment actual cost and PINV match, no duplicate | Covered; vendor completion and posting dependencies. |
| Fleet | No resource overlap; own trip cost source and external vendor obligation separated | Covered design; backend/frontend actual implementation unverified. |
| Inbound | PL expectation no movement; validated SKU auto-create; GRN actual, compare by owner/UOM; one physical posting | Covered; STOCK-001/actual concurrency tests. |
| Outbound | Reserve once, verified dispatch deduct once, POD delivery reconciliation, no auto restock | Covered; approved posting event and condition/lot policy needed. |
| Import | Saved profile, staging, errors, duplicate source, manual parity | Covered; file limits/atomic policy and actual secure importer tests. |
| Billing | Unique charge per obligation/period, rate changes split, recurring active job, compatible grouping | Covered; contract and finance policies, source allocation tests. |
| Costing | Estimate/commitment/actual/invoice distinct; vendor accrual clears; internal expense allocation no second GL | Covered; FIN-001 and actual pool reconciliation. |
| Invoice/notes | One engine, source reservation and allocation, tax point, immutable correction | Covered; legal tax evidence and approved finance examples. |
| Receipts/payments/contra/JV | Direct navigation and shared engine, split accounts, allocation and FX, balanced posting | Covered; 136 AC views retained; FIN-001 before posting. |
| PDC/bank | Held/deposit/clear/return and source restoration, statement import not posting | Covered; select consistent PDC model. |
| Assets/budgets | Asset register links resource; expense vs capitalization; cost pool and reporting | Added proposed masters; depreciation/lease/advanced budget policy pending. |
| Reporting | One canonical source, historical as-of, no stage double count, scoped export | New Part I; actual queries/data reconciliation not tested. |
| Security | Server checks action/resource/party/state and explicit denies, file scope, protected payee changes | Foundation committed; current full role matrix and negative tests needed. |
| Migrations | Immutable scripts/migrator; checksum, lock, upgrade, recovery; dev/live parity | V000014 recorded; older V000010/011 populated paths need verified evidence. |
| Statutory | Separate tax recognition, legal classification, e-invoice/CT/framework applicability | Readiness added, specialist verification remains; no compliance certification. |

## J.2 Repository gap evidence and next verification

| Area | Status from checked material | Required exact evidence before marking implemented/accepted |
|---|---|---|
| P0 | Accepted DEC-015 (historical source) | Preserve; regress only relevant changes. |
| P1 identity/migrator | Committed, bounded acceptance per DEC-017–020 | Re-read decisions and migration manifests; verify actual target and populated upgrade. |
| P2 masters | Partial known foundation and pricing, V000009–012 | Compare M001–101 fields against schema, API, FE; no claim all masters exist. |
| P3-001 commercial | Committed; correction V000014 | Review code and tests for P3-R01–06, exact quote/contract history, missing fields. |
| P3-002 SO | Technical preparation, live schema/API deferred per inspected scope reconciliation | Confirm FLOW-002-CR/Q1/Q8; check current main and actual OpenAPI before implementing. |
| P4–P6 job/warehouse/billing | Not verified; planned in retained roadmap | Inspect domain files, migrations, routes and tests; allocate new fleet/project extension scope. |
| P7/P8 finance | Finance posting rules pending; full backend implementation not verified | Approve FIN-001 and check journal/AR/AP source before implementing. |
| Frontend | Checked main metadata indicates master/fixed asset changes, prior prototype | Inspect actual routes/API dependency register and production build; classify view-by-view real vs mock/missing. |
| P9–12 portal/reports/release | Not verified | Inspect scoped portal, reports, outbox, integration and actual release evidence. |

No complete file-by-file repository audit or independent build was done in this turn. Gap table deliberately uses Not verified when current implementation evidence is absent, rather than labeling features missing. Before each package create matrix ID → source path/route/SQL migration/test → Implemented/Partial/Missing/Restricted/Deferred/Not verified → specific correction → owner → evidence. Maintain all M/OP/AC/RP and CS IDs; do not invent official REQ IDs or overwrite old decision history. Existing 150 CS scenario mapping retained in Part D; G.6 adds finance fixtures; Part I report tests. Design coverage is not executed QA. Pending approvals cannot be closed by this document; resolve affected rule only and continue independent work. No signed CR originals, complete statutory legal review, actual UAT, database or live release verification available.

## J.3 Permanent continuation instruction

Read V2.0 front overlay and revised roadmap first; Parts B–F retained historical specifications; G–J extend design. Verify both Git main heads, governance, AGENTS, decision and issue registers, actual code, canonical OpenAPI, migrations and tests. Compare new functional IDs to actual implementation before issuing scoped A–P/20-field prompts to Antigravity and Claude. Current next package is independent P3 correction verification and targeted FLOW/RATE resolution, then actual P3-002 implementation if authorized. Do not restart discovery. Same code and release artifacts dev/live, config only, all database migrations through standalone Migrator. Update Git records with exact evidence. No production action without separate release authority.


---

# Part K — Revised development roadmap

# AENIX ERP — Revised Development Roadmap V2.0

**DOBIS-PRJ-001 | 30 November 2026 | Proposed execution baseline, not a release authorization**

## 1. Verified repository checkpoint

| Repository | Main SHA checked 30 Nov 2026 | Evidence and disposition |
|---|---|---|
| Backend | [e0c01c57e5125be0d432a0a8f5b7806f3397b865](https://github.com/tsforcetech/AENIX/commit/e0c01c57e5125be0d432a0a8f5b7806f3397b865) | P3-R01–R06 corrective code, V000014, SO technical preparation; 334/334 Release tests developer-reported; no independent rerun. |
| Frontend | [0bbeb5e505e83a5b4846f19bc65061fcb452c334](https://github.com/tsforcetech/AENIX_FRONTEND/commit/0bbeb5e505e83a5b4846f19bc65061fcb452c334) | Master-area and fixed asset prototype changes; actual API integration and end-to-end behavior not verified. |

Evidence read at backend SHA: docs/project/DEVELOPMENT-STAGES.md, P3-002-SALES-ORDER-SCOPE-RECONCILIATION.md, P3-002-SALES-ORDER-WORKFLOW-DECISIONS.md, P2-002-COMMERCIAL-POLICY-DECISIONS.md; both main commit metadata and changed-file lists. The correction commit supersedes the V1.0 checkpoint, not the requirement history. P3-002 SO schema/endpoints are explicitly not activated; V000015 is a proposed filename only, next migration number must be checked. P3-R01–06 are developer-reported corrected, not independently accepted. Previous V000010/V000011 populated upgrade risks remain subject to evidence, not automatically closed. No live DB, build, test or complete code/route inspection in this documentation run. No reliable percent complete or deployment date can be inferred.

## 2. Operating rules

- Keep backend Antigravity direct-main (DEC-013) and Claude frontend repository separate; inspect both heads and governance before each work package. No force push or automatic production deployment.
- DEC-016: fast scoped development on approved dev hosting and SQL; one production-grade codebase and release artifact for both environments, only appsettings/runtime configuration differs. All DB structure, stored procedures, functions, views, seeds and versioned data changes use immutable SQL migration scripts plus standalone Migrator; ordinary business DML is not a migration.
- Do not restart accepted Phase 0 (DEC-015). Review P1/P2/P3 residuals without rebuilding working foundation. Use current decisions DEC-017–020 within their recorded scope. No blanket infrastructure approval hold.
- Use existing package IDs. Labels “extension” below are planning scope descriptions, not newly assigned official work-package IDs. Finance kernel must precede any actual invoice posting even if P8-001 is numerically later than P7. Design and draft UI can proceed in parallel.
- Owner requests are design direction; formal CR, pricing, stock, accounting and security decisions retain their respective boundaries. Resolve only affected rules; do not invent signatures. Use one source of truth for charge, movement, cost and journal.

## 3. Execution sequence and acceptance gates

| Sequence / existing package | Backend (Antigravity) | Frontend (Claude) | Dependencies and exit evidence |
|---|---|---|---|
| 01 P3-001 residual review / P3-002 preparation | Review e0c01c5 diff, authoritative rate IDs, SQL denies, fingerprint, company context, audit rollback; confirm V000014 and populated upgrades | Compare existing commercial routes, price provenance and authorization; remove arbitrary markup and fake success | Reproduce focused negative tests and full Release regression; verify main; record actual evidence. Do not recreate corrections already present. |
| 02 FLOW-002-CR / RATE-001 / CON-001 | Record owner scope choices, signed-source availability, pricing priority, package allocation, source snapshot and direct SO/job policy | Present simple customer paths and rate selection without duplicate entry | Specific SO execution rules approved before activating live SO endpoints; unaffected work continues. |
| 03 P2-001/P2-002 & P3-001 extensions | Gap audit M001–M095 plus proposed M096–101; CRM stages, party children, packages, terms/doc mappings, rate versions, contract amendments | Integrate real master lists/forms, CRM and contract screens, permissions, no mock fallback | Compare each ID with actual SQL/OpenAPI/test evidence; migrate only missing/changed items; keep existing IDs. |
| 04 P3-002 | SO header/line, source allocation, exact quote/contract snapshot, partial confirmation/cancellation and idempotency | SO register, direct create, source conversion, job readiness | Approved FLOW-002/Q1/Q8; no invoice posting yet; accepted source trace. |
| 05 P4-001 and project extension | Job=work order, service lines, optional project, source allocations, internal/outsource/hybrid components, completion events | Job 360, projects, progressive service-specific sections | Approved source route; test partial execution, replay, wrong party; one job entity. |
| 06 P4-002 and fleet extension | Vendor assignment/PO/fulfillment; vehicle/driver scheduling, trip/expense/POD; maintenance and availability | PO and fleet workspaces, quick entry, internal vs external controls | Approved procurement scope; no PO for internal-only work; overlap and duplicate completion tests. |
| 07 P5-001 | PL, own/vendor GRN, product auto-create on validated confirm, inbound discrepancy and movement ledger | Guided inbound, grid/import, compare, customer GRN | STOCK-001 identity/condition/receipt rules; verified movement once, customer ownership, exact partial quantities. |
| 08 P5-002 | Request, reservation, dispatch, POD, transfer/return/count and adjustment | Guided outbound and Stock 360 | Approved movement event; concurrent nonnegative reservation; no duplicate POD deduction. |
| 09 P5-003 | Shared staged Excel/CSV mapping, limits, source hash, validation and idempotency | Reusable import wizard, paste/manual grid, error export | Same validation manual/bulk; no macro execution or stock posting from raw import. Can develop staging earlier. |
| 10 P6-001 | Effective-dated storage/handling/recurring charge ledger, vendor/customer independent cycles | Billing workbench, period review and charge preview | RATE/STOCK/billing rules; split intervals, no duplicate obligation, active storage job remains open. |
| 11 FIN-001 / P8-001 foundation (moved earlier as dependency) | Approve chart roles, tax, currency and event templates; journal/subledger core, reversal, period/sequence/idempotency | Chart, journal, direct daily voucher routing; draft screens | Balanced posting fixtures, control accounts, finance signoff; no unapproved GL activation. |
| 12 P7-001 | Vendor invoice match, approved accrual clearing and variance, direct expense purchase | Purchase invoice/register, match workbench | PO/verified cost evidence; tax rules; no duplicate cost. |
| 13 P7-002 | Sales invoice, charge allocations, credit/debit adjustment, numbering and tax | Billing-to-invoice, preview, print and email | Compatible grouping, rate snapshots, no duplicate revenue/charge, FIN-001. |
| 14 P7-003/P7-004 | Receipt/payment multi-account, advances, allocations, refund, instrument linkage | Direct REC/PAY menus, split tenders and settlement grid | Finance policy; partial/overpayment/concurrency/FX; bank details and authorized payees. |
| 15 P8-001 remainder / P8-002 | Contra, journal, opening, bank import/reconciliation, PDC, VAT, accrual and closing | Direct contra/JV, cash/bank, PDC, VAT and finance workbench | All 136 view IDs traced; bank matches not duplicate entries; period locks and reversals. |
| 16 Accounting extension (allocate official package after review) | Resource allocations, assets/depreciation, recurring/prepaid/accrued expenses; ECL, leases and corporate tax/e-invoice readiness as applicable; budgets conditional | Asset/costing/budget controls, no duplicate expense | Approved accounting framework; source pool reconciliation; specialized scope and statutory deadlines verified. Core financial reporting not dependent on advanced budget feature. |
| 17 P9-001 | Customer/vendor portal scoped API and evidence submissions | 20 portal navigation items; responsive workflows | SEC-001 scope and CR; wrong-party access, file isolation, no internal costs. |
| 18 P10-001 / P10-002 / P10-003 | Document rendering, report queries, audit, notifications/outbox | Report hub and drilldowns, document output, alerts | Actual sample formats, reconciled figures, permission-scoped exports; retry notifications. Reports developed alongside source modules, accepted after reconciliation. |
| 19 P11-001 | Integration, fresh/install upgrade, migration/recovery, security and performance | E2E UAT, accessibility, real API and role checks | Complete CS001–150 + finance/report fixtures; zero critical integrity defects; actual test logs and restored backup evidence. |
| 20 P12-001/P12-002 | Approved exact release artifacts + migrator, live configuration, monitored cutover | Same tested frontend bundle with live runtime config | Separate production approval, target verification, opening balances, backup/restore and smoke test; no implicit live release. |

## 4. Parallel work and priority

Priority A: immediate review and targeted FLOW/RATE choices; gap audit and canonical contracts; master/CRM integration. Priority B: jobs/PO/fleet/warehouse and storage charge pipeline; finance policy and journal kernel in parallel. Priority C: invoices, settlements, bank/PDC/VAT/closing, reports integrated as each source becomes reliable. Priority D: advanced budgets, optional leased-asset features, additional tax/portal automation as approved. Priorities do not imply dates or contractual exclusion. Security, migration and tests run within every increment; do not postpone them to UAT.

## 5. Decision queue (proposed defaults for rapid confirmation)

| Decision | Recommended design, not yet signed | Only dependent scope |
|---|---|---|
| FLOW-002-CR/Q1 | SO for ordinary confirmed sales; direct contract/job UI permitted with automatically linked authorization if mandatory SO is chosen; one Job entity, partial line conversion, compatible multi-SO billing | SO activation/source allocation |
| RATE-001/Q8 | Accepted quote/contract snapshot; otherwise approved applicable contract, customer-specific, assigned/shared then standard service rate; no auto markup; missing/ambiguous explicit; fixed packages allocated by relative standalone prices with rounding residual | Authoritative price resolution/override |
| STOCK-001 | Owner+SKU+warehouse+condition+lot/location if enabled; verified dispatch decrements once, POD reconciles; FEFO where tracked/required, otherwise approved FIFO; no negative physical/available | Stock posting and release |
| FIN-001 | Accrual basis; earned revenue and verified vendor cost recognition independent of invoicing; invoice clears; explicit allocations, approved tax eligibility and tax point, no automatic GL duplication; PDC clearing model and FX examples in Part G | Financial posting and statutory reporting |
| SEC-001 | Action/resource/party/state grants, explicit denies, verified bank changes, scoped exports; routine work quick, sensitive actions reviewed | Specific restricted actions/portal |
| Contract/billing | Per-line rate date and billable period, grouping and cut-off, no duplicate charge; signed amendment and retroactive adjustments | Rate change and billing |
| Resource/import | Approved actual pool/usage; all-or-nothing per import document default, explicit partial policy only | Allocation and bulk posting |
| Scope extensions | Asset/lease/budget/ECL/CT/e-invoicing as applicable; obtain actual reporting framework and entity facts | Affected specialist functionality |

## 6. Definition of done and handoff

For each package verify exact starting/ending SHA, source and requirement IDs, affected API/schema, permissions, immutable migration versions/checksum, clean Release build, focused SQL-backed tests + regression, FE integration, migration install/upgrade/replay, audit and failure rollback, open defects and deployment status. Update requirements, decision/issue/tracker/stage/prompt/continuity/changelog records in the same logical change. Use A–P prompt and 20-field checklist retained in handbook. Actual reviewed/accepted/released states remain separate. Never fabricate test counts. Next exact work: independent P3 correction verification and record FLOW-002/Q1/Q8/RATE-001 decision before SO implementation; independent master/FE gap review can start now. No repo changes made by this roadmap.


---

# Part L — Historical V1.0 overlay (superseded checkpoint)

# AENIX ERP — Unified Requirements, Development & Continuity Handbook

**Project:** DOBIS-PRJ-001 | **Consolidated revision:** 1.0 | **Source design baseline:** 28 November 2026  
**Audience:** Project owner, DOBIS PM/TPM, architect, QA, Antigravity (backend), Claude (frontend), Finance and operations.  
**Purpose:** Single persistent ChatGPT Project source for resumption, requirements checking, development prompts, implementation reviews and traceability.  
**Status:** Consolidated owner-requested design reference, not a signed contract amendment, blanket approval of proposed rules, independently executed QA certificate or production release authorization.

## A. Current-use guide and consolidation overlay

### A.1 How to use this document

Read this overlay first. The four complete source documents are preserved below, including original section numbers, field specifications, examples, references and historical statements. Their dated implementation snapshots are historical. This overlay provides a newer repository checkpoint and a cross-reference map; it does not replace source requirements or approve proposed details.

- Part A: current-use guide, latest checked Git heads, requirement expansion, review checklist and unresolved decisions.
- Part B: original Master Project Continuity & Delivery Handbook v1.0 — governance, architecture, roadmap, source index, A–P prompts and 20-field handovers.
- Part C: complete Masters FSD v2.2 — M001–M095, fields, constraints, examples and master acceptance.
- Part D: complete Operations FSD v1.0 — OP001–OP012, all 120 detailed functional views, portal specifications, CS001–CS150 and E2E-01–15.
- Part E: complete Operations Screen Inventory v1.0 — compact navigation reference, workflows and screen dependencies.

Search by stable IDs (M029, OP007.10, CS119, RATE-001, P3-002, DEC-016, etc.). Prefix section citations with the part letter to avoid confusing original section numbers. Do not renumber existing IDs. The compact inventory duplicates the detailed FSD intentionally; it is a navigation index, not additional functional scope.

### A.2 Authority, status and conflict resolution

1. Current explicit owner instructions and applicable approved dated project decisions govern project authorization within their scope. Executed contracts and signed amendments govern contractual commitments; do not assume an owner design preference establishes a signed customer amendment.
2. The latest approved requirement revision governs affected design. Masters FSD v2.2 supersedes v2.1 for master design; the Operations FSD elaborates the Screen Inventory without renumbering views. All detailed proposed policies retain their stated status.
3. Repository source and actual test evidence establish implementation, not commercial approval. Backend OpenAPI is the canonical implemented API; compare FSD against it, never assume functional field names are wire or SQL identifiers.
4. Historical roadmap/handbook statuses must be reconciled with current dated decisions and actual Git heads. If sources conflict, record the precise conflict, governing authority and affected scope; proceed with independent authorized work. Never invent a decision ID, signature, test result or release.
5. Keep owner-requested features, proposed design rules, implemented capabilities, reviewed evidence, formal acceptance and deployment as distinct states.

### A.3 Repository checkpoint for continuation

Remote main heads were checked during consolidation. This is a checkpoint, not a deployed-version certificate. Recheck both heads at every resumption.

| Repository | Verified remote main SHA | Latest commit |
| --- | --- | --- |
| Backend — [AENIX](https://github.com/tsforcetech/AENIX) | [517bb776e594213b8a0fba939e791a0ad92d7307](https://github.com/tsforcetech/AENIX/commit/517bb776e594213b8a0fba939e791a0ad92d7307) | feat(P3-001): implement enquiry quotation and contract commercial transaction foundation (BACKEND-P3-001-v1) |
| Frontend — [AENIX_FRONTEND](https://github.com/tsforcetech/AENIX_FRONTEND) | [0bbeb5e505e83a5b4846f19bc65061fcb452c334](https://github.com/tsforcetech/AENIX_FRONTEND/commit/0bbeb5e505e83a5b4846f19bc65061fcb452c334) | Masters area: all master data, services and rates, customer and vendor edit (#6); prototype only |

| Work package | Last known position; revalidate against Git |
| --- | --- |
| P0 | Accepted under DEC-015. |
| P1-001/002/003 | Migrator, identity and resource/party authorization foundation; DEC-017/018/019/020 govern applicable bounded acceptance and residual restrictions. |
| P2-001 and R1/R2 | Master foundation committed; R2 baseline f7c7392a223f36a260da526d9eb87f532a55f636; 313 tests developer-reported; remaining defects tracked below. |
| P2-002 | Pricing foundation committed at e4cae6cdef1cc9a556229be7a09c06fe44120f02; V000012; 322 tests developer-reported. Commercial policy approval remains distinct. |
| P3-001 | Commercial foundation committed at current backend head; V000013; 329 developer-reported passing Release tests (55 unit, 4 architecture, 22 security, 154 integration, 94 migration). Technical acceptance pending; see residuals below. |
| P3-002 | Next prompt BACKEND-P3-002-v1 was prepared in project conversation, including P3 residual corrections. Not present as a newer implementation commit at checked head. Reconcile it with this expanded FSD before execution; FLOW-002-CR/Q1/Q8 remain affected scope dependencies unless a newer explicit decision exists. |
| P4-001 | Subsequent Job foundation; preserve Work Order = Job and approved source-path decisions. |

The historical handbook Part B still says DB-DESIGN-001/P1-001 is the immediate task; that statement is superseded for sequencing by this checkpoint and newer Git evidence. Do not restart the project. No fresh build, test run, database inspection, deployment verification or full repository audit was performed during consolidation.

### A.4 Expanded requirement baseline — what future prompts must account for

The following are owner-requested functional directions or confirmed additions identified in the attached specifications, not proof of implementation. The detailed master fields, workflows, tax/legal rules and thresholds retain their original reconfirmation status.

| Functional area | Updated design direction | Primary trace references |
| --- | --- | --- |
| Masters | 95 logical configurations (88 core candidates, 5 conditional, 2 embedded); 19 navigation groups; M045/M046 promoted to core and M086–M095 appended. | Part C §1–2K |
| CRM | Configurable enquiry pipeline, source/type/activity, follow-up, prospect quick-entry and lost reason taxonomy; not arbitrary editable transaction states. | M019–M023, M079; OP001–003 |
| Party data | Customer/vendor child contacts, addresses, bank accounts and documents; scoped verified payee changes; avoid duplicate identities. | M011/M013/M018, M065–M066, M072–M074 |
| Services and packages | M029 standard cost and sale, currency/UOM/mandatory VAT configuration; M030 expands stable component lines; no separate duplicate standard price master. | M028–M036; OP003/004/006/007 |
| Pricing | Effective-dated customer/vendor lists, contract rates, explicit missing vs zero, historical snapshots and rate changes. | M031–M034; RATE-001; CS117–119 |
| Contracts and projects | Long-term/annual agreements, optional independent customer projects, signed amendment/version evidence, per-service terms and rates, no repeated enquiry required. | M086–M089; OP004/005; CS103–128 |
| Billing | Separate price method, frequency, grouping and trigger; recurring, service-wise, job/project/contract and compatible consolidated billing; one shared charge ledger. | M035/M036/M089; OP011; CS147–150 |
| Own and outsourced resources | Internal, outsourced and hybrid execution per service; own/leased/vendor fleet, drivers, equipment, own/vendor warehouse. PO only for external obligations, not internal work alone. | M045/M046/M049/M090–M095; OP007–010; CS129–146 |
| Warehouse | Customer+SKU identity, internal/vendor GRN and POD, verified inbound product auto-creation, manual/bulk import, separate facility owner/operator/stock owner, nonnegative stock and single movement posting. | M049–M058/M085; OP010/012; CS035–82 |
| Costing | Separate estimated, committed, verified actual and invoiced costs; completed-uninvoiced vendor cost; source-linked internal expense allocation, no double counting. | M068/M069/M091/M092; OP007–009/012 |
| Documents | Reusable document type master and service-stage checklist; versioned terms/print and scoped files. | M024/M072–M075; OP001.04/007.08 |
| Tax and finance | Mandatory VAT type (cost/profit/total) as configuration distinct from legal eligibility; finance-controlled posting, accrual, clearing, VAT, allocation, and reversals. | M059–M070; FIN-001; Parts C §3.5 and D §4 |
| UX and QA | 12 workspaces, 120 numbered views, 20 separately scoped portal menu items, 150 scenario IDs and 15 cross-workspace design tests. | Parts D/E |

### A.5 Impact on existing packages and upcoming development

This is a proposed traceability overlay, not a new official roadmap or package authorization. Do not assume that all 95 masters or 120 views already exist. Review each affected ID against actual backend, frontend, migration, OpenAPI and tests; use the statuses Implemented/Partial/Missing/Restricted/Deferred/Not verified with evidence. Add new requirements to the official register without reusing historical REQ IDs.

| Existing package/lane | Updated design scope to reconcile |
| --- | --- |
| P2-001/P2-002 follow-up | Missing master entries/fields, service defaults/packages, currency/UOM, document mapping, contract/billing/execution profiles; rate versions and approved pricing policy. Do not restart accepted foundation or create duplicate masters. |
| P3-001 follow-up | OP002–004: configurable pipeline, package lines, terms/document snapshots, contract amendments/renewal, service billing profiles. Existing commercial code is not proof of these expanded features. |
| P3-002 | OP006: source-linked draft and confirmation, stable service lines, partial conversion/allocation readiness, optional project/contract references, distinct execution and billing state; apply relevant decisions and six residual corrections first. |
| P4-001/P4-002 | OP007/008: Work Order = Job, independent service completion, internal/outsourced/hybrid components, source quantity allocation, PO only for external component, verified vendor completion. |
| Fleet and projects (roadmap reconciliation needed) | OP005/009 and M045/M046/M088/M090–M095: identify precise existing or proposed work-package allocation; do not invent official task IDs. |
| P5-001/002/003 | OP010 inbound/outbound, stock/reservations and shared import; customer-owned stock, safe reconciliation and idempotency. |
| P6-001 | OP010.29–33 and OP011: storage/handling, effective-date splitting, recurring/usage billing, common charge identity. |
| P7/P8 | OP008/011/012 and Accounts: invoice matching, invoice/advance/payment allocation, accrual/clearing and GL under FIN-001. Accounts FSD is still a separate needed design deliverable. |
| P9/P10/P11/P12 | Scoped portal/output/report/notification design, integration/UAT and release; no automatic activation. Reports FSD remains to be prepared. |

### A.6 Residual defects carried from the last technical reviews

These are review findings from project conversation, not a freshly reproduced audit. Recheck latest code and tests, register each in Git and correct only affected paths. Do not mark closed merely because an implementing agent reports success.

| ID | Required verification or correction |
| --- | --- |
| P3-R01 | Server-side authoritative rate validation at quotation/contract writes; reject forged rate IDs, price mismatch, wrong party/service/UOM/currency/version and invalid override references. Build snapshots from verified data. |
| P3-R02 | No arbitrary candidates[0] fallback or unapproved precedence; explicit selection/ambiguity, exact version. |
| P3-R03 | Apply caller effective scopes and explicit denies in SQL commercial list/count/search/detail/history; validate source/target relationships and transactional state. |
| P3-R04 | Mandatory approval fingerprint over exact immutable submitted commercial content, revision and terms; reject empty/mismatch; verify segregation of duties and transactional approval. |
| P3-R05 | Missing authoritative company context fails closed; no hardcoded fallback GUID. |
| P3-R06 | Genuine tests for above plus mandatory audit failure rollback; correct schema/route documentation. |
| Pricing history | P3-001 introduced version increment on active rate-line addition; verify all material mutations and full immutable historical reconstruction. |
| RES-01 | V000010 unsafe child cleanup remains immutable; migrator safety guard prevents affected pending execution. Verify populated upgrade path, do not assume guard restores deleted data or permits upgrade. |
| RES-02 | V000011 broad master-permission removal may affect legitimate grants; verify provenance, preserve approved authority and reconcile affected sessions/approvals. |
| RES-03/04 | Mandatory child concurrency reportedly addressed in P2-002; verify all paths and actual migration preservation/audit rollback evidence. |

Historical review baselines: P2-001 300, R1 306, R2 313, P2-002 322, P3-001 329 reported passing tests. Counts are not independent acceptance. Do not impose a test-count target; reuse focused authenticated SQL-backed tests with meaningful assertions, run full Release regression after the focused changes and report exact results.

### A.7 Decision reconciliation — keep business decisions separate from development permission

| Decision | Status to verify / affected rule |
| --- | --- |
| DEC-013/015/016 | Preserve backend direct-main, Phase 0 acceptance, fast scoped dev and code/artifact parity. No repeated blanket infrastructure approvals. |
| DEC-017/018/019/020 | Preserve migrator safeguards, owner security decisions and bounded foundation acceptance; restrict only affected unsafe actions. |
| FLOW-002-CR / CON-001 / Q1 | Mandatory SO versus direct contract/job, multi-service SO/PO, consolidation/advances and signed contract/sample evidence. REQ-019–028 not silently approved by this consolidation. |
| RATE-001 / Q8 | Master/operations FSD now proposes contract → customer-specific → shared/category → standard service/package selling price, with accepted source snapshot for conversion. Earlier P2 implementation uses customer → assigned → default → NoMatch. Reconcile explicitly; no arbitrary selection, automatic 20% markup or fabricated approval. Vendor agreement/list/default estimate vs actual approved PO, specificity, rate date, override, negative margin and fixed package allocation also pending. |
| STOCK-001 | Stock identity, FIFO/FEFO, posting event (verified dispatch or approved combined POD), condition/variance, unknown inbound, bins and occupancy. |
| FIN-001 | VAT legal eligibility and arithmetic, rounding, FX, chart/posting roles, accrual and clearing, advances/PDC, allocations and reversal. No implementation of unapproved GL rules. |
| SEC-001 residuals | Exact business role/action/party matrix, approvals, bank changes, provider/security specialist evidence, retention and portal activation; preserve already accepted owner decisions. |
| Contract/billing, resource and import design | Effective dates/cutoffs, grouping, charge overlap, renewal/amendment, cost pools/availability, import limits and atomic vs explicit partial policy. |
| Master scope confirmation | Core candidate does not imply signed scope; confirm conditional items, actual field matrix, and no duplicate master designs. |

### A.8 Mandatory continuation procedure for ChatGPT

When the user says “continue”, “check latest commit”, or requests the next prompt:

1. Read this overlay and the applicable M/OP/CS sections. Verify current backend/frontend Git heads and changed files; inspect repository AGENTS, governance index, latest dated continuity, decision/issue/requirements/prompt registers, roadmap, applicable ADRs, canonical OpenAPI and handoffs.
2. Recover current implemented, verified, accepted and released status. Do not restart discovery or use the old Part B next-task snapshot as current. Report access limitations explicitly.
3. Compare the work package with the updated FSD using stable IDs and actual code/test evidence. Identify missing or conflicting requirements, dependencies and prior residuals. Preserve existing valid behavior; don't introduce duplicate records/modules.
4. Reconcile the prepared P3-002 prompt with these requirements if it is still current; otherwise continue the latest exact roadmap package. If a new feature has no package, propose allocation without inventing an official ID or assuming scope approval.
5. Prepare scoped Antigravity/Claude prompts using Part B §14 A–P and 20-field standard. Include relevant M/OP/CS IDs, concrete data rules, contract changes, migrations, focused tests, actual verification and same-change Git documentation. Distinguish developer evidence from independent review.
6. Same source/release artifacts for dev/live, configuration only differs. All database schema, programmable objects and versioned data migrations through immutable SQL scripts and standalone migrator. No startup migration, direct manual schema patch, automatic grants, destructive shared resets or implicit production deployment.
7. Continue independently authorized work quickly; do not introduce general approval blockers. If a specific commercial or finance decision is unresolved, restrict only the dependent action and explain the exact decision needed. Do not invent contract/legal scope or financial rules.
8. Maintain actual implementation and review evidence in Git. Report exact SHA, affected IDs, tests and limitations; update requirements, decisions, tracker, issue register, roadmap, prompt register, migrations and handoff. Recheck this document on every new requirement revision; preserve prior decisions/history.

**Suggested new-chat instruction:** “Read AENIX Unified Requirements, Development & Continuity Handbook, starting with Part A. Act as DOBIS Senior PM, TPM, Architect, QA Reviewer and AI Development Prompt Lead. Verify both current Git heads and governing records. Use the expanded M001–M095, OP001–OP012, CS001–CS150 specifications to reconcile actual implementation and continue the exact next work package. Preserve DEC-013/015/016/017/018/019/020, immutable migrations and fast scoped development. Do not restart discovery or invent approvals. Report specific defects, targeted fixes and actual evidence; use A–P prompts and same-commit continuity.”

### A.9 Source preservation and revision log

This consolidation preserves the full text of each supplied source in its own part. No source specifications have been silently edited to resolve conflicts. The overlay maps and recommendations are new editorial material; their status is explicitly stated. Source references/URLs are reproduced, not independently revalidated. No new tax/legal research, signed-contract inspection, Accounts/Reports FSD, implementation or deployment was performed.

| Part | Original source | Revision |
| --- | --- | --- |
| B | AENIX_Master_Project_Continuity.md | v1.0 |
| C | AENIX_Masters_FSD_v2.2(1).md | v2.2 |
| D | AENIX_Operations_FSD_v1.0(1).md | v1.0 |
| E | AENIX_Operations_Screen_Inventory_v1.0(1).md | v1.0 |

Revision 1.0: consolidated four sources, added latest checked repository checkpoint, expanded requirement/roadmap mapping, prior review residuals, decision reconciliation and new-session procedure. Future revisions must retain stable IDs, record changed fields/rules, owner decision evidence and verified Git baselines.


---

