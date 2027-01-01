# AENIX Frontend — Continuity Log

Append-only. Each entry: date, work package, branch/PR/SHAs, what changed, tests actually run, open items, next gate. The project-wide ledger stays in AENIX (`docs/project/DEVELOPMENT-STAGES.md`, `docs/project/PROJECT-CONTINUITY.md`).

## Prior history (in AENIX)

- **FE-P0-001** foundation: AENIX PR [#3](https://github.com/tsforcetech/AENIX/pull/3), merged 2026-11-23 into AENIX `main` (`df295e0`).
- **FE-PROTO-001** clickable workflow prototype: AENIX PR [#4](https://github.com/tsforcetech/AENIX/pull/4), branch `feature/fe-proto-001-workflow-prototype` at `1177c1d`.

### 2026-11-23 — Repository move (FE-REPO-001)

- **Instruction:** the Project Owner asked to move all frontend work to `tsforcetech/AENIX_FRONTEND` because shared-repo work kept conflicting with backend changes. This repository is now used for frontend development.
- **What moved:** the full `frontend/` app at AENIX `1177c1d`, now at the repository root. This includes the FE-P0-001 foundation, the FE-PROTO-001 prototype, unit and e2e tests and the preview build. Also moved: the frontend docs (`docs/*.md`), `docs/adr/ADR-FE-001-frontend-framework.md`, and a reference copy of AENIX `contracts/openapi/openapi-v1.json`. It starts fresh with no history; history remains in AENIX.
- **Changes on move:** paths rewritten for the repository root; CI workflow moved to `.github/workflows/ci.yml`; `CLAUDE.md`/`AGENTS.md` added; API-DEP-03 marked partially confirmed by the P0-001 contract.
- **Open:** close or supersede AENIX PR #4 and remove `frontend/` from AENIX (owner decision; needs an AENIX PR); DOBIS acceptance of the prototype; ADR-FE-001 sign-off; danger/info colours and dark theme.
- **Next gate:** owner review of the prototype in this repository.

### 2026-11-23 — FLOW-001 service types, sales orders, PL→GRN and request→POD (in progress)

- **Instruction:** the Project Owner said work orders are not only transport (Warehouse and Direct service too; mode only for transport). The flow is Enquiry → Sales Order → Work Order → job completion drafts purchase invoices. Warehouse: PL → GRN, compared. Customer out-request → vendor POD, compared.
- **Branch:** `feature/fe-flow-001-service-types-so-grn-pod`. The domain foundation is `7e6e67b`/`43d3d58`; feature modules follow. See [`docs/BUSINESS-FLOW.md`](../BUSINESS-FLOW.md).
- **Governance:** the Sales Order entity and the GRN/POD controls extend the signed baseline and need a DOBIS change request before backend contracts (API-DEP-16…19).
- **Delivered (merged on the branch):**
  - Sales orders module.
  - Service type and optional mode in enquiries, quotations, contracts and work orders.
  - Work order documents: PL → GRN and request → POD, with line-by-line comparison, verify / raise variance, and an over-release guard.
  - Purchase invoices drafted per vendor on job completion.
  - Warehouse inbound/outbound tabs.
  - Purchase invoices show delivery evidence.
  - Home "Jobs by type", a Sales orders pipeline stage and new attention items.
  - Portals and reports handle the new types.
- **Tests (local):** format, lint, typecheck clean; unit 23/23; build ok; e2e 52 passed, 2 skipped (mobile-only skips), including a crawl of all screens incl. `/sales-orders/*`, `/work-orders/wo-2052…2054` with 0 WCAG 2.1 AA violations.
- **Next gate:** owner review of the PR and the refreshed preview; DOBIS change request for Sales Order + GRN/POD (API-DEP-16…19); answers to the open questions in `docs/BUSINESS-FLOW.md`.

### 2026-11-27 — FLOW-002 industry-standard order-to-cash

- **Instruction:** the Project Owner chose the **industry-standard flow** and added two requirements: **one customer invoice can bill several sales orders**, and **receipts can be taken against sales orders**, with the customer's **exact balance** always known.
- **Branch:** `feature/fe-flow-002-standard-order-to-cash`. Spec: [`docs/BUSINESS-FLOW.md`](../BUSINESS-FLOW.md). Backend copy: AENIX PR [#7](https://github.com/tsforcetech/AENIX/pull/7) (`docs/workflows/ORDER-TO-CASH-FLOW.md`).
- **Delivered:**
  - **Orders:** multi-service quotes, orders and jobs (transport + warehouse + other services); Quotation → "Convert to sales order" → confirmed SO → "Create job". Jobs are the work orders.
  - **Vendor side:** a vendor **PO is issued at assignment**; the Purchase orders module has a 3-way match; vendor invoices are recorded against the PO; job completion no longer drafts bills.
  - **Customer invoicing:** a **new customer invoice can combine several sales orders**.
  - **Receipts and payments:** **receipts** against invoices or as **SO advances** (apply advance later); **payment vouchers** to vendors.
  - **Ledgers and balances:** **chart of accounts** (create ledger accounts; automatic customer and vendor sub-ledgers); **exact customer balance** overall and per sales order; customers list and reports show balances.
  - **Portals:** customer portal PL upload; vendor portal PO acceptance and POD upload.
  - **Home:** new attention items.
- **Process note:** three of the four helpers hit a usage limit in their final checks. The orchestrating session reviewed their diffs (scope and safety scan), ran lint, Prettier and typecheck, committed them, and fixed the integration issues found by the e2e crawl: keyboard-focusable scroll regions, and a link-in-text contrast issue.
- **Tests (local):** format, lint, typecheck clean; unit 25/25; build ok; e2e **61 passed**, 2 skipped (desktop-only shortcuts on mobile), incl. a crawl of every screen with 0 WCAG 2.1 AA violations; production bundle has no sample data and denies by default.
- **Next gate:** owner review; DOBIS change request; accountant sign-off on the chart of accounts and postings; Antigravity contracts for API-DEP-16…26.

### 2026-11-27 — UX and document alignment (on PR #3)

- **Owner requests:**
  - an enquiry Kanban board;
  - easy, keyboard-friendly quotation and sales-order entry;
  - PL/GRN/POD arrive as Excel, so import them with column mapping;
  - in/out are repeated (many inbounds and outbounds per warehouse job);
  - align with the uploaded RHS GRN, Aenix customer GRN (AEN061) and tax invoice (AEN078) formats.
- **Delivered:**
  - **Enquiries:** Kanban (drag-and-drop plus keyboard, Won/Lost rules).
  - **Entry screens:**
    - a type-ahead customer/service combobox;
    - a keyboard-first price grid (Enter, arrows, Ctrl+Del, Alt+N) with rate-card suggestions;
    - Ctrl+S / Ctrl+Enter, a sticky totals bar, and `?` help.
  - **Excel/CSV import** with remembered per-party mapping (RHS and Aenix headers auto-map); `read-excel-file` pinned at 9.3.14 and lazy-loaded.
  - **Warehouse jobs:** many inbounds and outbounds per job, running stock per SKU, release guard, and the inbound shipment header (ASN/BOE/container/seal/BL).
  - **Documents:** customer GRN document (AEN061 layout); tax invoice in the AEN078 layout with AEN numbering.
  - **Storage billing** by sq.ft / pallet-day / CBM-day, with an hourly handling service.
  - **Settings → Company:** company profile incl. bank details. Bank values are placeholders in source.
- **Tests (local):** format/lint/typecheck clean; unit 33/33; build ok; e2e 61 passed, 2 skipped (crawl incl. Kanban, 0 WCAG 2.1 AA violations).
- **Open:**
  - owner to confirm bank details stay out of the public demo, and which address goes on invoices vs GRNs;
  - FEFO/batch stock tracking;
  - server-side PDF and stamp.

### 2026-11-28 — FLOW-003 industry-standard gap closure (branch `feature/fe-flow-003-industry-gaps`)

- **Asked:** close every partial/gap row of the gap analysis (67 scenarios: 26 match, 23 partial, 18 gap) in the frontend first; backend after owner confirmation.
- **Done:** foundation (types, controls, approval service, navigation) + five parallel work packages (sales, warehouse, transport/fleet, finance, cross-cutting), reviewed (scope + safety scan) and merged; demo data; document print layout. See `docs/BUSINESS-FLOW.md` §7.
- **Checks (local):** format, lint, typecheck clean; unit tests 131/131; build and build:prototype OK; e2e 82 passed, 2 skipped (desktop-only shortcuts on mobile) — crawl of every screen incl. 14 new routes and new tabs with 0 WCAG 2.1 AA violations; production build still has no sample data and denies by default.
- **Gates:** owner confirmation of the prototype; owner scope decisions (own fleet, own warehouse floor, multi-currency, payroll/fixed assets); accountant sign-off on all finance screens; SEC-001 for roles; DOBIS CR; then HO-FLOW-003 backend handoff and API-DEP-31…44 contracts.
- **AENIX ledger:** matching AENIX entry to be added with HO-FLOW-003.

### 2026-11-28 — FLOW-003 live; owner decisions; fixed assets (branch `feature/fe-flow-003b-fixed-assets`)

- PR #4 merged to `main` as `611d48b` with owner approval ("publish live"); GitHub Pages deployed and verified.
- Owner decisions: own fleet and own warehouse floor stay as optional modules; AED + foreign currency; payroll outside AENIX (monthly journal); fixed asset register in AENIX; default approval limits accepted.
- Added `/fixed-assets` (register, straight-line depreciation run, disposal) with unit tests; API-DEP-45.
- Checks: format, lint, typecheck clean; unit tests 135/135; build OK; e2e 83 passed, 2 skipped (0 WCAG 2.1 AA violations).
- Next gate: owner confirmation, then HO-FLOW-003 backend handoff to Antigravity; accountant sign-off on finance screens.

- 2026-11-28 (same branch, after owner feedback on the warehouse screen): warehouse switcher + add warehouse; **Upload Excel** for PL / GRN / release request / POD from the warehouse screen. Checks: unit 138/138; e2e 85 passed, 2 skipped (new test uploads a CSV product list on desktop and mobile with 0 axe violations).

### 2026-11-28 — Masters area (branch `feature/fe-masters`)

- Owner asked for every master; audit sheet lists 51 masters (33 missing, 11 partial, 7 exist).
- Built: Masters hub (`/masters`), 12 generic master lists + warehouses master, services (add / edit / deactivate), buying and selling rates (add / edit / expire / Excel import), pricing order customer rate → price list → cost + 20%, customer and vendor edit, masters used in forms (currencies, places, reasons, categories, payment terms, asset categories).
- Checks: format, lint, typecheck clean; unit 170/170; build OK; e2e 99 passed, 2 skipped (0 WCAG 2.1 AA violations).
- Next: 12 must-have masters still to add (contacts and addresses, prospects, pipeline stages, lead sources, sales team, quotation terms, Incoterms, vendor contacts, equipment types, cargo types, item / SKU, branches / cost centres); API-DEP-47.

### 2026-12-05 — FE-INT-01 Wave 0 + 1: real API infrastructure, identity, first master (branch `feature/fe-int-01-api-auth`)

- Owner direction: integrate with the real AENIX API (`https://aenix.flowb.io/`) per the handoff package at AENIX `48194a3` (backend source `9a39dbf`, contract `1.0.0-p12-002`). Installer on hold.
- Preflight (read-only): live 200, ready **503**, version `1.0.0-phase0` / `Production` / `Aenix_Dev`, CSRF OK, **no CORS** headers → same-origin hosting required. See `docs/integration/API-DISCREPANCIES.md` (API-ISS-001…008).
- Built: runtime `config.json`, API transport (cookies, CSRF, correlation, error normalisation, no write replay), login + MFA challenge/enrolment + `/me` + logout + expiry, permission-based real-mode navigation with "Not connected yet" gating (no mock data in production), M012 customer categories (list/create/deactivate).
- Checks: format, lint, typecheck clean; unit 184/184; build OK; e2e 142 passed, 2 skipped (10 production-bundle tests against a simulated API).
- Not done: live login/mutation verification (no test identity / test environment confirmed). Traceability: `docs/integration/traceability.csv` (416 rows).
- Next: FE-INT-02 (Wave 2 masters and pricing) after live verification of FE-INT-01 — see `docs/integration/FE-INT-01-HANDOVER.md` §6.

### 2026-12-08 — FE-INT-01-A: MFA QR enrolment and M012 full lifecycle (branch `feature/fe-int-01a-qr-m012-lifecycle`)

- Inputs: handoff v1.3 at AENIX `b6f2299` (backend application `959044831d62`, contract `1.0.0-p12-002`); frontend baseline `d4fed81`.
- Preflight (read-only, 2026-12-08): live 200, ready **200** (39 migrations, worker active), version reports commit `9590448…` / Development / Aenix_Dev, CSRF cookie Secure + HSTS. API-ISS-001/002/004/006/007 resolved; API-ISS-003 (same-origin hosting for browser acceptance) open. See `docs/integration/API-DISCREPANCIES.md` § Status re-check.
- Built: local QR (`qrcode.react` 4.2.0, SVG, no network) from the exact `qrCodeUri`, otpauth TOTP validation with manual-key fallback, setup retry; MFA/setup/verify mutations use `gcTime: 0` (no secret left in the query cache); password cleared from form state before MFA; leaving MFA ends the pending server session (logout). M012: edit (`PUT`, concurrency stamp, untouched fields sent back), activate, server-side `isActive` filter, 409 handling on every write; `serviceClassification` removed from the M012 form (ignored by the server).
- Dev-only dependencies for tests: `jsqr` 1.4.0, `pngjs` 7.0.0 (the e2e test decodes the on-screen QR).
- Not done: FE-INT-01-B live browser acceptance — needs the production build hosted same-origin on `aenix.flowb.io` (or an allowed origin) and an operator to sign in; no credentials are used by the agent.
- Next eligible slice: FE-INT-02-A enterprise initialization (`GET /api/v1/master/setup-readiness`, company profile `GET/PUT /api/v1/master/company`, organization structure).

### 2026-12-08 — Real build also published on GitHub Pages `/app/` (branch `feature/pages-real-app`)

- Owner request: "publish real version in live", choosing GitHub Pages despite API-ISS-003.
- The router now honours the Vite base path (`basepath` from `BASE_URL`; `/` unchanged). The Pages workflow also builds the production bundle with base `/AENIX_FRONTEND/app/`, and the root `404.html` serves it for deep links. The prototype stays at the site root.
- Known limitation: sign-in from `tsforcetech.github.io` fails until the API allows that origin (CORS) and its cookie policy permits cross-site use (SameSite=Lax today). That is a backend security decision and is not changed here. Same-origin hosting on `aenix.flowb.io` remains the recommended path.
- Checks: format, lint, typecheck clean; unit 191/191; build OK; e2e 143 passed, 2 skipped. Local Pages simulation: `/app/login` renders the sign-in page, `/app/` shows "server could not be reached", prototype root unchanged.

### 2026-12-08 — FE-INT-02-A: enterprise setup and generic contract-driven masters (branch `feature/fe-int-02a-masters`)

- Inputs: BE-FE handoff API-ISS-003 v1.4 (backend `6b001de`, deployed and reporting that commit). Live probe: CORS for `https://tsforcetech.github.io` with credentials, `aenix_csrf` `SameSite=None; Secure`. The owner signed in on the live Pages app as System Administrator (screenshot, 2026-12-08), which is the first real-browser evidence for FE-INT-01-B B01–B06.
- Built:
  - `scripts/sync-contract.mjs` copies the master schemas from the canonical contract (`1.0.0-p12-002`, SHA-256 recorded in `src/shared/contract/schemas.json`).
  - `src/shared/contract/schema.ts` derives form fields, validation and request bodies from the contract: empty optional values are sent as null, decimals stay strings, unknown schemas throw.
  - `GenericMasterPage` + `registry.ts`: 32 `/api/v1/master` resources with paged or array lists, search, status tabs, create, edit with concurrency stamp, deactivate/activate where registered, lookups from other masters (with a text fallback on 403), and fixed choices from server validation (VAT basis and treatment).
  - `/setup`: company profile (M001) edit with stamp, a masked TRN never sent back, advisory readiness steps and restricted categories.
- Masters wired: M001–M006, M008–M010, M014, M015, M017, M028, M040, M041, M043, M045, M046, M049, M054, M055, M059, M060, M063, M064, M071, M072, M074, M075, M090–M092, M095 (traceability: 39 API WIRED).
- Checks: format, lint, typecheck clean; unit 197/197; build OK; e2e 147 passed, 2 skipped (4 new production master tests).
- Next: customers/vendors/services (contacts, addresses, cost masking, document mappings), service packages, reference codes; then pricing (FE-INT-02-B) and identity administration (FE-INT-02-C).

### 2026-12-08 — FE-INT-02-A published; FE-INT-02-B: customers, vendors, services, packages (branch `feature/fe-int-02b-parties`)

- FE-INT-02-A (PR #11) merged as `1fc040f` on the owner's standing "publish live" instruction after CI was green. The Pages deploy succeeded; `/app/` serves the new bundle (Enterprise setup, 32 masters), and deep links resolve through `404.html`.
- Built:
  - Registry entries for customers (M011), vendors (M013), services (M029) and service packages (M030). Customers and vendors use paged lists and a category lookup by code; a masked TRN is never echoed back (a blank value keeps the stored TRN, MasterEndpoints.cs M1062/M1606).
  - `record-detail.tsx`:
    - Party detail with contacts and addresses (M018). Add uses POST; remove uses DELETE with the party concurrency stamp in the query.
    - Service detail with readiness and required-document mappings (M073: add, edit, activate/deactivate).
    - Package detail with components, versions and expanded lines, plus a components editor for create and revise (PUT creates a new version).
  - Service cost masking: cost fields are hidden without `master.service.cost_view`, and edit is blocked because the server PUT would clear them (API-ISS-009).
  - Contract string defaults (e.g. `multiplicity: "Single"`) are now prefilled on create. `api.delete` was added.
- Traceability: 45 API WIRED, 5 VERIFIED, 2 UI ONLY, 364 NOT STARTED.
- Checks: format, lint, typecheck clean; unit 198/198; build OK; e2e 151 passed (4 new production party/service/package tests).
- Next: reference codes and remaining master-segment screens, then pricing (FE-INT-02-B continued) and identity administration (FE-INT-02-C). Backend ask: API-ISS-009.

### 2026-12-08 — FE-INT-02-B published; FE-INT-03-A: prototype-shaped live menu and Jobs (branch `feature/fe-int-03a-nav-jobs`)

- FE-INT-02-B (PR #12) was merged as `92020f3` on the owner's standing "publish live" instruction after CI passed. The live bundle was checked.
- Owner feedback: the live side menu looked plain and misaligned. It listed 36 masters in seven groups, all with the same icon, and long labels wrapped.
- Built:
  - **Live menu** (`src/app/live.ts`): now derived from the prototype `staffNavigation`, with the same groups, order and icons.
    - Wired items link to their live path (`/work-orders` → `/ops/jobs`; Masters → `/setup`, customers, vendors, services, plus service packages and customer categories).
    - Everything else shows "Soon"; items the user lacks permission for are hidden.
  - **Sidebar:** labels truncate on one line, and collapsible group chevrons sit on the right so headings align.
  - **Jobs** (`src/features/ops-jobs`), OP007.01–OP007.13 against `/api/v1/operations/jobs`:
    - list with server status filter and search;
    - direct job creation with a service-line editor (StandardServicePrice prefilled, Manual with reason, UnpricedDraft) and an idempotency key;
    - detail actions: edit draft, confirm, assign owner, cancel with reason;
    - service lines: add, edit, start, complete, correct, execution history;
    - vendors: assign and replace; costs: record and view profitability;
    - documents: record, verify and reject; additional services: request, approve, reject and activate;
    - fleet, warehouse and billing context; paged history.
  - Each action sends the stamp the server checks (job, line or record).
- Contract sync now also covers `/api/v1/operations/` (216 schemas). `ContractForm` moved to `master-ui` and supports `include`, `extra`, `required` and record-local options.
- Traceability: 58 API WIRED.
- Checks: format, lint, typecheck clean; unit 198/198; build OK; e2e 155 passed, 2 skipped (4 new production job/menu tests).
- Next: purchase orders, fleet, warehouse and billing operations segments, then pricing and identity administration.

### 2026-12-08 — FE-INT-03-A published; FE-INT-03-B: Purchase orders (branch `feature/fe-int-03b-purchase-orders`)

- FE-INT-03-A (PR #13) was merged as `de7c626` on the owner's standing "publish live" instruction after CI passed. The live bundle was checked.
- Owner asked for the next phase. Built **purchase orders** (OP008.01–OP008.08) against `/api/v1/operations/purchase-orders`, backend `6b001de` (unchanged on AENIX `main`):
  - **Register** (`/ops/purchase-orders`): commercial-status tabs, PO-number search, vendor/job, total (only when the server shows costs), vendor and fulfillment status. The prototype menu item "Purchase orders" now links here.
  - **Create**, either:
    - direct, with a line editor priced from the vendor's active buying rate card (card → rate line fills cost, version and UOM) or a manual cost with a reason;
    - or from a job's active vendor assignments (one vendor and one job per PO, as the server requires).
      Both send an idempotency key.
  - **Detail:**
    - edit draft, add/edit/remove draft lines; submit, approve, issue; cancel balance (reason required); replace vendor; vendor copy (vendor-safe preview);
    - vendor responses: accepted, partly accepted per line, or rejected with remarks/evidence;
    - amendments: typed proposed changes (rate, quantity, cancel balance, described changes), then submit, approve, activate;
    - fulfillment: record (GRN blocked until the warehouse module is active), verify with cost, correct;
    - cost status and variance cases; versions; paged history.
  - **Purchase variances** (`/ops/purchase-variances`): review across POs, approve or reject with notes.
  - **Vendor invoice matching** (`/ops/vendor-invoice-matching`): record a supplier invoice, allocate it to a verified fulfillment (amount = quantity × rate, editable), list allocations. This is preparation only: posting, payables and payments stay with FIN-001.
- Each action sends the stamp the server checks: PO, line, amendment, fulfillment, variance or matching preparation.
- Shared `src/features/ops-shared/ops-ui.tsx` (action dialog, write hook, sections); Jobs now uses it too, with no behaviour change (jobs e2e unchanged and passing).
- Backend issues raised: API-ISS-010 — unknown VAT code silently untaxed; variance measured against the PO total; no amendment rejection route.
- Not wired here (pickers not yet available): vendor contact/address, commercial/payment terms, project. They are sent empty, as the server allows.
- Traceability: 66 API WIRED, 5 VERIFIED, 2 UI ONLY, 343 NOT STARTED.
- Checks: format, lint, typecheck clean; unit 198/198; build OK; e2e 159 passed, 2 skipped (4 new production purchase-order tests).
- Next gate: fleet (OP009), warehouse (OP010), billing workbench (OP011), then pricing and identity administration. Ask Antigravity for the AENIX ledger/continuity entry for FE-INT-03-A/B and a response to API-ISS-010.

### 2026-12-08 — FE-INT-03-B published; FE-INT-03-C: Fleet (branch `feature/fe-int-03c-fleet`)

- FE-INT-03-B (PR #14) was merged as `70b6ad5` on the owner's standing "publish live" instruction after CI passed. The live bundle was checked.
- Owner said "implement next". Built **fleet** (OP009.01–OP009.14) against `/api/v1/operations/fleet`, backend `6b001de` (unchanged on AENIX `main`):
  - **Fleet workspace** (`/ops/fleet`; the prototype "Fleet" menu item now links here):
    - overview KPIs and the server's availability message (GPS not connected);
    - trips register with status tabs and search;
    - vehicle and driver availability with blocking reasons;
    - dedicated vehicle reservation.
  - **Registers:**
    - expenses: submit, approve, reject, and allocate to job cost (manual or formula, with the server's rules);
    - toll/Salik CSV import, preview then commit;
    - odometer readings;
    - maintenance schedules (due check) and records (start, complete, close with roadworthiness);
    - vehicle/driver documents: add, renew, verify or reject, with expiring and expired filters.
  - **Trip** (`/ops/fleet/trips/$tripId`):
    - creation from a confirmed job's open service line (Work Order = Job);
    - edit, schedule, allocate, replace resources, release booking;
    - dispatch (needs vehicle and driver), tracking events, proof of delivery, POD verify/reject, completion correction, cancel;
    - trip expenses, fuel, tolls and driver allowances.
- Each action sends the stamp the server checks: trip, booking, POD, expense, maintenance record or document. Tracking events have no stamp on the server.
- Attachments are never claimed as verified by the UI (`attachmentVerified: false`, `attachmentId: null`); the server derives verification.
- Expense approval does not post to the ledger (FIN-001).
- Backend issues raised: API-ISS-011:
  - no maintenance-type list, so maintenance creation is blocked in the UI;
  - no expense/fuel type lists (sent as null);
  - tracking events have no concurrency stamp.
- Traceability: 80 API WIRED, 5 VERIFIED, 2 UI ONLY, 329 NOT STARTED.
- Checks: format, lint, typecheck clean; unit 198/198; build OK; e2e 162 passed, 2 skipped (3 new production fleet tests).
- Next gate: warehouse (OP010; stock never negative), billing workbench (OP011), then pricing and identity administration. Ask Antigravity for the AENIX ledger/continuity entries for FE-INT-03-B/C and responses to API-ISS-010 and API-ISS-011.

### 2026-12-08 — FE-INT-03-C published; FE-INT-02-C: Identity administration (branch `feature/fe-int-02c-identity-admin`)

- FE-INT-03-C (PR #15) was merged as `963d9de` on the owner's standing "publish live" instruction after CI passed. The live bundle was checked.
- Owner asked to "build all pending front end points". Order: identity administration, warehouse, billing workbench, pricing, commercial, accounts, then documents/reports/portals.
- Built **identity administration** (M076, M077) against `/api/v1/identity`, backend `6b001de`:
  - **Users** (`/admin/users`): type tabs, search, invite (email set-up) or create with a password; the new user's page opens next.
  - **User page** (`/admin/users/$userId`):
    - edit, activate or deactivate (never yourself), sign out everywhere;
    - roles: save the whole set; a high-risk role refused by the server is sent for independent approval;
    - data scopes: you cannot change your own; wildcard needs approval authority;
    - record access for staff, scoped permissions (allow or deny) with revoke and reason;
    - portal link to one customer or vendor.
  - **Roles & permissions** (`/admin/roles`): create, edit, delete (system roles protected; assigned roles refused by the server), and a permission matrix by module with high-risk markers.
  - **Privilege approvals**: approve or reject, with notes. **Portal access**: all links. **Security audit**: paged, filtered by actor and action.
  - New "Administration" menu group; each item is gated by its permission.
- Shared changes:
  - `{ error, code }` and `{ errors: [...] }` bodies now show the server's reason on 403 and 409 (unit tested).
  - `ActionSpec.onDone` added.
  - Contract sync now covers every `/api/v1/` area (662 schemas) for the next modules.
- Backend issues raised: API-ISS-012:
  - user edit clears the phone number;
  - audit rows have no contract;
  - no user filter on bindings and requests;
  - role sets have no concurrency stamp.
- Owner decision: the live menu shows only connected screens. "Soon" items are removed and empty groups are hidden. The prototype build keeps the full planned menu.
- The e2e sign-in helper now waits for the login response, which fixes timing flakes in tests that navigate right after signing in.
- Traceability: 82 API WIRED, 5 VERIFIED, 2 UI ONLY, 327 NOT STARTED.
- Checks: format, lint, typecheck clean; unit 201/201; build OK; e2e 165 passed, 2 skipped (3 new identity-admin tests).
- Next gate: warehouse (OP010), billing workbench (OP011), pricing, commercial, accounts, documents/reports/portals. Ask Antigravity for the AENIX ledger/continuity entry for FE-INT-03-C and FE-INT-02-C and responses to API-ISS-010/011/012.

### 2026-12-08 — FE-UX-01: searchable lookups (branch `feature/fe-ux-searchable-lookups`)

- FE-INT-02-C (PR #16) was merged as `41950ad`; the live bundle was checked.
- Owner instruction: build every pending module whose API exists without waiting, publish each, and keep going. Every lookup must be searchable, and forms must be easy to fill.
- Added `PickField` (master-ui):
  - a lookup (customers, vendors, services, warehouses, …) is a type-ahead search box (the existing `Combobox`);
  - a fixed list of more than eight values is also searchable;
  - short fixed lists stay plain dropdowns;
  - enum values are shown in plain words.
- Applied to every contract form, the identity record picker, and the hand-built job, service, purchase order and rate-card pickers.
- E2e helper `pick()` drives either control.
- Checks: format, lint, typecheck clean; unit 201/201; build OK; e2e 165 passed, 2 skipped.
- Next gate: warehouse (OP010). Specs for warehouse, billing and pricing were taken from backend `6b001de`.

### 2026-12-08 — FE-INT-03-D: warehouse (OP010) wired to the live API (branch `feature/fe-int-03d-warehouse`)

- FE-UX-01 (searchable lookups, PR #17) merged as `0d6df4f`.
- New `/ops/warehouse` (live menu: Operations → Warehouse, gated by `operations.warehouse.view`):
  - **Inbound:** product lists (create with line grid, confirm, amend, close, PL vs GRN reconciliation); GRNs (from a product list or blank; good/damaged/other must add up; verify & post; match to PL; put away; correct quantity; customer GRN output).
  - **Outbound:** requests (create, submit, approve per line, reserve FIFO/FEFO, release reservations, cancel, request-to-POD reconciliation); release orders (issue, pick, pack, dispatch, cancel); dispatches (POD, return, transit loss); PODs (verify, correct, delivery output).
  - **Stock:** on-hand with restricted stock, condition reclassification, integrity check; movements; receipt discrepancies with disposition.
  - **Stock control:** transfers (dispatch, receive, cancel), blind stock counts with review and per-variance adjustment, adjustments (preparer cannot approve their own), expire reservations.
  - **Imports:** PL, GRN and outbound request from .xlsx/.csv (stage → row check with errors, warnings and new SKUs → confirm); POD import from the dispatch page.
  - **Setup:** warehouse profile, zones, locations, products, stock conditions, import mappings. **Capacity & billing:** capacity, utilisation, occupancy history, storage billing calculate and review, handling charges, measurement rules (no GL posting).
- UX: every lookup is a type-ahead search; document lines use an editable grid (`LineGrid`) with per-line errors; SKU picks fill the unit; filters show "All …" instead of "None".
- Stock is never negative: the UI never computes balances itself; the server refuses and the reason is shown (e2e).
- Backend issues raised: API-ISS-013 (missing lists, ignored register filters, hidden verification events, free-text category, job context links, no response schemas).
- An older service-package e2e now picks the UOM from the searchable unit list (the mock serves `/master/uoms`).
- Checks: format, lint, typecheck clean; unit 201/201; build OK; e2e 169 passed, 2 skipped (4 new warehouse tests).
- Traceability: OP010.01–.33, M050, M058, M085 → API WIRED (118 API WIRED, 5 VERIFIED, 2 UI ONLY, 291 NOT STARTED).
- Next gate: billing workbench (OP011), pricing, commercial, accounts (FIN-001), documents/reports/portals. Ask Antigravity for the AENIX ledger/continuity entry for FE-UX-01 and FE-INT-03-D and responses to API-ISS-010…013.

### 2026-12-08 — FE-INT-03-E: billing workbench (OP011) wired to the live API (branch `feature/fe-int-03e-billing`)

- FE-INT-03-D (warehouse, PR #18) merged as `2b90c2b`; the live bundle was checked for `/ops/warehouse`.
- New `/ops/billing` (live menu: Operations → Billing workbench, gated by `operations.billing.view`):
  - **Unbilled charges:** filters (direction for vendor-cost holders, customer/vendor, warehouse, job, state, source, currency), paged; tick charges of one party and currency → **Prepare invoice**: quantities per charge in a line grid → server preview (amounts, subtotal, VAT pending FIN-001, warnings) → **Reserve for invoicing** with the preview fingerprint and an idempotency key.
  - **Charge page:** source links, corrections, reservations, invoice allocations; **Correct** (quantity, reason, source; amount override only with `override_apply` and evidence).
  - **Obligations & recurring:** list and create obligations (searchable customer, vendor, warehouse, service, currency, charge type, billing frequency, storage rate); generate recurring charges.
  - **Preparations:** recent on this device + open by id; preparation page with reserved charges and **Cancel preparation** (releases reservations).
  - **History**, **Contribution** (with the server's "not statutory profit" note) and **Exceptions** (read-only).
- FIN-001: nothing here posts to the ledger or creates an invoice; a banner says so on every billing page.
- New lookups: pricing charge types, billing frequencies and storage rates.
- Backend issues raised: API-ISS-014.
- Traceability: OP011.01–.07, OP012.01 → API WIRED (126 API WIRED, 5 VERIFIED, 2 UI ONLY, 283 NOT STARTED).
- Checks: format, lint, typecheck clean; unit 201/201; build OK; e2e 172 passed, 2 skipped (3 new billing tests).
- Next gate: pricing, then commercial (enquiries, quotations, contracts, projects, sales orders), accounts (within FIN-001), documents/reports/portals. Ask Antigravity for the AENIX ledger/continuity entries for FE-INT-03-D/E and responses to API-ISS-010…014; accountant review of the billing correction override (API-ISS-014 item 6).

### 2026-12-08 — FE-INT-02-B: pricing (M031–M036, M089) wired to the live API (branch `feature/fe-int-02b-pricing`)

- FE-INT-03-E (billing, PR #19) merged as `aa3bdaf`; the live bundle was checked for `/ops/billing`.
- New live menu items under Masters: **Selling rate cards**, **Buying rate cards**, **Price lists**, **Rate lookup** (each gated by its `pricing.*.view` permission).
  - **Rate cards / price lists** (`/pricing/$kind`): searchable customer/vendor filter, status filter, paging; **New** (rates are added on the next screen).
  - **Card page**: **Add rate** (searchable service and unit, optional route/equipment conditions; stamp sent in the query as the API requires), **Edit** (new version), **Deactivate**, price-list **Assign customer** / **Remove**, rates table and **Version history** (`pricing.history.view`).
  - **Rate lookup** (D8): service, customer or vendor, date and conditions → match status and candidates. Several matches are shown side by side; nothing is auto-picked (RATE-001 not approved). **Request override** (D9, `pricing.override`) records a request only.
- Pricing configuration through the generic master engine (`/data/...`, group "Pricing"): charge types (M035), billing frequencies (M036), billing profiles (M089), storage rates (M033) and handling rates (M034), each with create/edit/deactivate/activate; documented basis/direction values offered as choices.
- Billing currency lookup fixed to the currency `isoCode`.
- Backend issues raised: API-ISS-015.
- Traceability: M031–M036, M089 → API WIRED (133 API WIRED, 276 NOT STARTED).
- Checks: format, lint, typecheck clean; unit 201/201; build OK; e2e 176 passed, 2 skipped (4 new pricing tests).
- Next gate: commercial (enquiries, quotations, contracts, projects, sales orders), accounts (within FIN-001), documents/reports/portals. Ask Antigravity for the AENIX ledger/continuity entries for FE-INT-03-D/E and FE-INT-02-B, responses to API-ISS-010…015, and the RATE-001 decision.

### 2026-12-09 — FE-INT-02-D: identity grants & approvals for backend handoff v1.6 (branch `feature/fe-int-02-d-admin-approval-v16`)

- FE-INT-05-C (PR #26) merged as `d62e3ec`; the live bundle was checked for `/finance/docs`.
- AENIX `main` moved to `433978c` (BACKEND-ADMIN-APPROVAL-FIX-001-v1): contract `1.0.0-p12-002`, 849 paths, two new routes (`/users/{id}/bound-grants/batch`, `/privilege-requests/{id}/cancel`). `src/shared/contract/schemas.json` re-synced (665 schemas).
- User page → **Permissions** tab (was “Scoped permissions”):
  - **Grant permissions** dialog: search, module filter, “select all shown”, per-module select.
  - Scope defaults to the whole company (`Company`/`DEFAULT`); a branch, warehouse, customer, vendor or job can be chosen instead. Optional role; allow or deny, with a warning that deny is not removal.
  - Already-granted permissions are marked and cannot be picked again.
  - Security permissions (`identity.*`) cannot be ticked. They show **Ask for approval** and go to independent approval; a notice appears when no independent approver exists yet (`bootstrapRequired`).
  - One permission → single grant (201); several → batch. On a batch failure the screen shows what was granted, which permission stopped it and why, and keeps only the unsent ones selected (non-atomic batch).
  - Revoked grants hidden by default (“Show revoked”).
- **Privilege approvals:**
  - Status filter, with pending requests first.
  - **Cancel request** (requester or approval administrator).
  - Approve/Reject hidden on requests you raised or that are about you, with an explanation.
  - Cancelled status shown.
- Error bodies now keep `createdCount`/`bootstrapRequired` (problem-details `extra`).
- Backend issues raised: API-ISS-018.
- Traceability: FE-INT-02-D row added → API WIRED.
- Checks: format, lint, typecheck clean; unit 201/201; build OK; e2e 203 passed, 2 skipped (3 new grant/approval tests).
- Next gate: runtime acceptance of handoff v1.6 scenarios ID-A01…A15 on the live API (needs the independent approver bootstrapped by the server owner), then accounts part 4. Ask Antigravity for the ledger entries for FE-INT-02-D and FE-INT-05-A/B/C and responses to API-ISS-010…018.

### 2026-12-09 — FE-INT-05-C: accounts part 3 — financial documents up to approval (branch `feature/fe-int-05c-accounts-documents`)

- FE-INT-05-B (PR #25) merged as `4d39ea6`; the live bundle was checked for `/finance/reports`.
- New live screens (`/finance/docs/$kind` and `/finance/docs/$kind/$id`), linked from the Finance workbench (**Documents**) and the menu (Accounts → **Sales invoice**, **Purchase invoice**, **Receipt voucher**, **Payment voucher**, **Journal voucher**); each gated by its `.view` permission:
  - **Registers** for sales invoices, purchase invoices, customer receipts, vendor payments and journal vouchers: party picker, number search, status, dates (no dates for purchase invoices — the API has none), paging, party names.
  - **Forms** (large dialog, searchable pickers, line grids, live estimates):
    - sales invoice: direct or advance, with evidence reference and reason; one VAT pick per line.
    - purchase invoice: intake with the vendor's original file, non-PO reason, reverse charge, cost centre per line.
    - receipt and vendor payment: funding lines and allocations to the party's open invoices, over-allocation check, excess handling.
    - journal voucher: debit/credit lines with a live balance check; control accounts not offered.
    - Edit re-uses the same forms and keeps billing, PO and job links on the lines.
  - **Detail**: header, lines/funding/allocations (open-item numbers), approval history.
    - Actions offered only from the statuses and with the permissions the server allows: Edit, Submit, Approve, Cancel (reason required for invoices).
    - Segregation of duties: the preparer of a vendor payment or journal voucher is told another person must approve.
    - **Posting preview** shows readiness, blockers, warnings and the proposed ledger lines.
- Not offered: `/post`, `/reverse`, PO matching and variance resolution, from-billing invoices (prepared in the billing workbench) — FIN-001 / later slices. e2e asserts `/post` and `/reverse` are never called.
- Shared fix: LineGrid error list wrapped so the alert role no longer hides the list semantics (axe `listitem`).
- Backend issues raised: API-ISS-017 item 13.
- Traceability: FE-INT-05-C row added → API WIRED.
- Checks: format, lint, typecheck clean; unit 201/201; build OK; e2e 200 passed, 2 skipped (6 new document tests).
- Next gate: accounts part 4 — banking (cheques, bank reconciliation), opening balances, contra vouchers, credit/debit notes, refunds, advances (where the API exists and FIN-001 allows); then documents, notifications, dashboards, portals. Ask Antigravity for the ledger entries for FE-INT-05-A/B/C, responses to API-ISS-010…017 and default finance role grants.

### 2026-12-09 — FE-INT-05-B: accounts part 2 — financial reports, receivables, payables, VAT (branch `feature/fe-int-05b-accounts-reports`)

- FE-INT-05-A (PR #24) merged as `49e0824`; the live bundle was checked for `/finance` and `/finance/periods`.
- New live screens (read only; each tab gated by its finance permission), linked from the Finance workbench and the menu (Accounting management → **Financial reports**; Receivables & payables → **Customer account**, **Vendor account**; Tax & closing → **VAT management**, **VAT reconciliation**):
  - **Financial reports** (`/finance/reports`): trial balance (with zero-balance option and balanced check), profit & loss (cost centre, optional comparison period with variance), balance sheet, account statement (any account, running balance, paged), reconciliations (nine control accounts, VAT control, FX control), cash & bank funding.
  - **Receivables** (`/finance/receivables`): ageing with customer names and totals, open items by state, customer statement with credit exposure and holds.
  - **Payables** (`/finance/payables`): ageing with advances/credits, open items (paged, due-before), vendor statement per currency, completed work not yet invoiced.
  - **VAT** (`/finance/vat`): return periods and the VAT register (period, direction, dates; page VAT total).
- Not offered: VAT return preparation/approval/submission and every posting or payment flow (FIN-001).
- Backend issues raised: API-ISS-017 item 12.
- Traceability: FE-INT-05-B row added → API WIRED.
- Checks: format, lint, typecheck clean; unit 201/201; build OK; e2e 194 passed, 2 skipped (3 new report tests).
- Next gate: accounts part 3 — document entry up to approval (sales/purchase invoices, receipts, payments, journals) with posting held behind FIN-001; then documents, notifications, reports/dashboards, portals. Ask Antigravity for the ledger entries for FE-INT-05-A/B, responses to API-ISS-010…017 and default finance role grants.

### 2026-12-09 — FE-INT-05-A: accounts part 1 — set-up, years & periods, journal register (branch `feature/fe-int-05a-accounts-setup`)

- FE-INT-04-C (contracts and projects, PR #23) merged as `045d2ac`; the live bundle was checked for `/crm/contracts`.
- AENIX `main` moved to `f43148c` (API glossary v1.5, documentation only); `contracts/openapi/openapi-v1.json` is unchanged from `6b001de`.
- New live menu: Accounts → **Finance workbench** (`/finance`), Accounting management → **General ledger** (journal register), **Chart of accounts**, **Cost centres**; Banking → **Bank & cash accounts**, **Payment methods**; Tax & closing → **Month-end closing** (years & periods). Every item is gated by its finance permission.
  - **Workbench:** FIN-001 banner from setup-readiness, payables summary (`/accounts/dashboard`), links to ledger screens and every accounts set-up master the user may see.
  - **Set-up masters (generic engine, group "Accounts"):** account groups, chart of accounts, cost centres (create, edit as full replace, deactivate with a required reason); document numbering, accounts exchange rates, payment methods, company bank & cash accounts (create only; the server has no update).
  - **Financial years & periods:** years (create with suggested dates, edit, close with a reason); periods per year (create with the next number, code, month name and dates suggested), **Closing check** (preview + readiness side by side), **Change status** offering only Open→Soft/Hard close, Soft closed→Hard close/Reopen (reopen needs `finance.period.reopen` and a reason), Reopened→Soft/Hard close.
  - **Journal register:** filters for year, dates, source event, account, cost centre, currency; journal detail with lines (account and cost-centre names resolved).
- Fix: the master **Exchange rates** screen no longer offers "New". The contract's create schema does not match the master handler (500), so rates are entered under Accounts → Exchange rates (API-ISS-017 item 1).
- The engine now enforces a reason on deactivation where the server requires one (`reasonRequired`).
- Backend issues raised: API-ISS-017.
- Traceability: M007, M061, M062, M066, M067, M069, M070, M081 → API WIRED; M060 note updated.
- Checks: format, lint, typecheck clean; unit 201/201; build OK; e2e 191 passed, 2 skipped (5 new accounts tests).
- Next gate: accounts part 2 (financial reports, receivables/payables read views, VAT register), then documents up to approval with posting kept behind FIN-001. Ask Antigravity for the AENIX ledger/continuity entries for FE-INT-04-A/B/C and FE-INT-05-A, responses to API-ISS-010…017, and default role grants so finance and commercial menus appear for the System Administrator.

### 2026-12-09 — FE-INT-04-C: commercial part 3 — contracts and customer projects (branch `feature/fe-int-04c-contracts-projects`)

- FE-INT-04-B (sales orders, PR #22) merged as `8e73f05`; the live bundle was checked for `/crm/sales-orders`.
- New live menu: Sales → **Customer contracts** (`/crm/contracts`) and **Customer projects** (`/crm/projects`).
  - **Contracts:** list by customer/status and a **Renewals due** view; **New contract** or **From quotation** (approved/accepted). Detail: add services priced from the agreed rate or by hand with a reason (no "price later"), add package, edit, commercial setup, **Change status** (activate needs a service; permission per target), **amendments** (price or terms) with submit → approve/reject (fingerprint) → activate and edit, **renewals** (new period, optional new prices per service, new terms/payment days) with the same flow, **documents** (add, verify/reject), overview (counts, linked projects, server note), versions, status history.
  - **Projects:** list with search/customer/status; **New project** (contract optional, checked to be the same customer; estimated cost only with `cost_manage`, otherwise sent as null; margin only with `cost_view`); detail with milestones (add, update with completion date and status), **Change status** following the server's lifecycle (closing is not offered), edit, status history.
- Not offered (backend not ready): contract and project billing history (FIN-001), enhanced contract lines, legacy contract amend.
- Backend issues raised: API-ISS-016 item 11.
- Traceability: OP004.01–.07, OP004.09, OP005.01–.05 → API WIRED; OP004.08, OP005.06 blocked by FIN-001.
- Checks: format, lint, typecheck clean; unit 201/201; build OK; e2e 186 passed, 2 skipped (4 new contract/project tests).
- Next gate: accounts (FE-INT-05, within FIN-001), then documents/reports/dashboards/notifications/portals. Ask Antigravity for the AENIX ledger/continuity entries for FE-INT-04-A/B/C and responses to API-ISS-010…016.

### 2026-12-09 — FE-INT-04-B: commercial part 2 — sales orders (branch `feature/fe-int-04b-sales-orders`)

- FE-INT-04-A (commercial part 1, PR #21) merged as `ba2a5d5`; the live bundle was checked for `/crm/enquiries`.
- New live menu: Sales → **Sales orders** (`/crm/sales-orders`).
  - **List:** search, customer, source, status and execution filters.
  - **New sales order** (direct) and **From quotation**: choose an accepted quotation and see what is left per line; order all of it or part of it (checked against what is left; idempotent).
  - **Detail:** add a line that looks up the agreed rate, or takes a manual price with a reason (`manual_price` only), or "price later"; edit (lines not from a quotation) and remove lines; add a package; edit; **Confirm** (only when every line is priced); **Cancel** with a reason.
  - **Amendments** on confirmed orders: a type-specific form (rate, quantity, cancel remainder, add service, terms), then **Submit**, **Approve / reject** (content fingerprint sent), **Activate**.
  - **Tabs:** execution by line, billing (FIN-001 message; amounts "Not available"), versions, status history.
- The quotation line dialog was extracted as `PricedLineDialog` and is shared by quotations and sales orders.
- Backend issues raised: API-ISS-016 item 10.
- Traceability: OP006.01–.06 → API WIRED (160 API WIRED, 249 NOT STARTED).
- Checks: format, lint, typecheck clean; unit 201/201; build OK; e2e 182 passed, 2 skipped (3 new sales-order tests).
- Next gate: commercial part 3 (contracts, projects); then accounts (FIN-001), documents/reports/portals. Ask Antigravity for the AENIX ledger/continuity entries for FE-INT-04-A/B and responses to API-ISS-010…016.

### 2026-12-09 — FE-INT-04-A: commercial part 1 — enquiries, quotations, commercial setup (branch `feature/fe-int-04a-commercial`)

- FE-INT-02-B (pricing, PR #20) merged as `fe62100`; the live bundle was checked for `/pricing/selling`.
- New live menu: Sales → **Enquiries** (`/crm/enquiries`) and **Quotations** (`/crm/quotations`); Masters → **Enquiry pipelines** (`/crm/pipelines`).
  - **Enquiries:** search, customer, pipeline, status and follow-up-due filters; list or **stage board** per pipeline. **New enquiry** for a customer or a prospect with requested services in a grid. Detail: edit, add service, **Move stage** (Lost asks for the reason, Won needs a customer), change status, **Log activity**, **Schedule follow-up** / **Complete**, stage history, **Convert to quotation** (idempotent).
  - **Quotations:** list by customer/status; **New quotation**; detail with **Add line** that looks up the agreed rate (customer rate card or price list), offers a choice when several apply, or takes a manual price with a reason (`manual_price` only) or "price later"; **Add package**; **Submit**, **Approve / reject** (content fingerprint sent), **Record acceptance**, **New revision**, **Cancel**; tabs for preview (print), revisions, approvals, status history.
  - **Pipelines:** stages edited in a grid (code, name, type Open/Won/Lost, order, win %, follow-up days), starter stages offered.
- Commercial setup through the generic engine (`/data/...`, group "Commercial"): enquiry sources, enquiry types, activity types, commercial terms, payment terms, contract types, contract amendment types, project types; lost reasons and incoterms as lookups.
- Backend issues raised: API-ISS-016.
- Traceability: OP002.01–.05, OP003.01–.05, M019–M024, M026, M027, M086–M088 → API WIRED (154 API WIRED, 255 NOT STARTED).
- Checks: format, lint, typecheck clean; unit 201/201; build OK; e2e 179 passed, 2 skipped (3 new commercial tests).
- Next gate: commercial part 2 (sales orders), part 3 (contracts, projects); then accounts (FIN-001), documents/reports/portals. Ask Antigravity for the AENIX ledger/continuity entries for FE-INT-02-B and FE-INT-04-A and responses to API-ISS-010…016.

### 2026-12-09 — FE-INT-04-D: quotation & sales-order document pages; automatic document numbers (branch `feature/fe-int-04-d-quotation-editor`)

- User feedback addressed: new quotation and sales order were master-style popups with no service lines, and every create form asked the user to type the document number.
- **New quotation** (`/crm/quotations/new`), laid out like the prototype (`max-w-5xl` cards, sticky total bar, Ctrl+S / Ctrl+Enter / Alt+N):
  - Customer & contact: searchable customer, customer card, contact picker that fills attention/email/phone, optional enquiry link.
  - Details: dates, validity quick buttons, currency, payment terms taken from the customer.
  - Price lines: searchable service and unit, the agreed rate found automatically per line (`/quotations/select-rate`), candidate rates to choose from, manual price with reason (permission-gated), or "price later".
  - Totals and terms. **Save draft** or **Submit for approval** (create with inline `lines`, then `/submit`).
- **New sales order** (`/crm/sales-orders/new`), the same pattern:
  - Primary contact and default address pre-filled (`customerContactId`/`customerAddressId`).
  - PO/external refs, expected service date, route (transport mode/origin/destination), inline priced lines, notes.
  - **Save draft** or **Confirm sales order** (create, then `/confirm`).
- Shared `PricedLines.tsx` (line table, rate lookup, totals, customer detail).
- **Automatic document numbers** (`docNumber.ts`, `AutoNumberField`, `mutateNumbered`, `ActionSpec.autoNumber`):
  - Users no longer type numbers for quotations, sales orders (direct and from quotation), enquiries, contracts, projects, contract and sales-order amendments, jobs, purchase orders and PO vendor replacement.
  - The number is assigned on save as `PREFIX-YYMMDD-HHMMSS`, with a retry if it is already taken.
  - Trips, dedicated reservations, product lists, GRNs and outbound requests are numbered by the server (field hidden, `null` sent).
  - Backend issue raised: API-ISS-019 (server-side numbering series).
- Traceability: FE-INT-04-D row → API WIRED.
- Checks: format, lint, typecheck clean; unit 205/205; build OK; e2e 203 passed, 2 skipped.
- Next gate: accounts part 4 (contra vouchers, opening balances, refunds, vendor bank accounts, bank reconciliation — non-posting steps only; cheques/advances read-only; credit-note approve held per spec anomaly). Ask Antigravity for the ledger entry for FE-INT-04-D and a response to API-ISS-019.

### 2026-12-09 — FE-INT-04-E: new enquiry as a full page (branch `feature/fe-int-04-e-enquiry-page`)

- FE-INT-04-D (PR #28) merged as `fd449d2`; the live bundle was checked.
- **New enquiry** (`/crm/enquiries/new`) replaces the popup:
  - customer card with a contact picker that fills name/email/phone, or a new prospect;
  - details (automatic number, dates, subject, description, pipeline, source, type);
  - services requested (one line ready to fill);
  - follow-up;
  - sticky Cancel / Create enquiry bar (Ctrl+S).
- Traceability: FE-INT-04-D row covers it.
- Checks: format, lint, typecheck clean; unit 205/205; build OK; e2e 203 passed, 2 skipped.

### 2026-12-09 — FE-INT-01-C: several authenticator apps and new recovery codes (branch `feature/fe-int-01-c-mfa-devices`)

- FE-INT-04-E (PR #30) merged as `cf34815`.
- Source: AENIX handoff `docs/handoff/FRONTEND-IMPLEMENTATION-v1` at `99ffc21` (BACKEND-MFA-MULTIDEVICE-001/002). Contract re-synced: 1.0.0-p12-002, 675 schemas.
- **Sign-in security** (`/account/security`, account menu, staff only):
  - list of authenticator apps with status, last used, and "N of max in use";
  - add an app: name + fresh code (or recovery code) → QR/key → code from the new app; closing midway cancels the pending setup;
  - rename; remove with a fresh code, optional reason and a warning that other sessions are signed out; the last active app cannot be removed;
  - new recovery codes, shown once, Done only after "I have saved my recovery codes".
- MFA secrets are never cached or stored (`gcTime: 0`, no retry).
- Checks: format, lint, typecheck clean; unit 205/205; build OK; e2e 205 passed, 2 skipped.
- Next gate: live acceptance with an operator account; ledger entry for FE-INT-01-C from Antigravity.

### 2026-12-09 — UX-AUDIT-001: screen-by-screen UX audit and fixes (branch `ux/screen-audit-v1`)

- FE-INT-01-C (PR #31) merged as `ed53360`.
- Reports: `docs/ux/AUDIT-COMMERCIAL.md`, `docs/ux/AUDIT-OPERATIONS.md`, `docs/ux/AUDIT-FINANCE-ADMIN-SHARED.md` (findings per screen, fixed or deferred with reason).
- Shared: plain field labels (no UTC/code/Json suffixes), readable coloured status badges, money with its own currency, safe calendar dates, better search pickers, keyboard-openable table rows, retry and create buttons in error/empty states.
- Commercial: readable dates and filters, next-step notes per document, confirmations on cancel/remove, new contract form, enquiry activity dialog.
- Operations: one action form with plain validation, required-field note, local "today" dates, danger styling and "Keep …" on cancel dialogs, auto-picked single trip line.
- Admin/masters/pricing: permission descriptions with tick-all per module, names instead of ids, whole-row open, country/currency pickers on setup.
- No endpoint, DTO, permission or finance rule added; nothing calls `/post` or `/reverse`.
- Next gate: owner review on live; accounts part 4 (FE-INT-05-D).

### 2026-12-09 — FE-INT-05-D: accounts part 4 — banking, contra, opening balances, refunds (branch `feature/fe-int-05-d-accounts`)

- Based on `main` `1a3d139` (FE-INT-04-E). Backend reference `433978c`.
- New live screens, linked from the Finance workbench (**Banking, refunds & opening balances**) and the menu (Accounts → Contra voucher, Opening balances, Customer/Vendor refunds, Customer/Vendor advances, Bank statements, PDC payable; Accounting → Bank reconciliation; Collections → PDC; Banking & cheques → Vendor bank accounts). Each is gated by its `.view` permission:
  - **Contra vouchers** (`/finance/contra-vouchers`): paged register with account, status and date filters; create (accounts must differ, bank charges need an expense account, destination amount only between currencies); Submit, Approve, Cancel with the document stamp. The preparer is told another person must approve.
  - **Opening balances** (`/finance/opening-balances`): batch with year, period, opening date and lines (GL, customer/vendor open items, advances, bank/cash; only opening-eligible accounts offered); live debit/credit check; Edit (returns the batch to Draft), Submit only when balanced, Approve (SoD hint), Cancel.
  - **Customer and vendor refunds**: prepare from an advance/security deposit or a credit balance, capped by what is left; bank account filtered by currency; Approve and Cancel. Customer refund approve has no server SoD, so the dialog warns the preparer (API-ISS-020 item 5).
  - **Vendor bank accounts**: list per vendor (inactive optional), add, change (material changes clear verification), Verify with evidence and optional default (maker-checker hint), Deactivate with a reason.
  - **Bank statements** (import with the opening + lines = closing check; paged statement lines) and **Bank reconciliation** sessions: start, find suggestions, match (suggested or manual against journal lines of the bank's GL account), undo a match with a reason, Approve (SoD), Close, Reopen with a reason. The stamp is always sent. Sessions opened on the device are remembered (ids only) because there is no session list (API-ISS-020 item 1).
  - **Received cheques, issued cheques, customer advances, vendor advances**: read-only registers and details with history.
- Not offered (FIN-001 or no contract): `/post`, `/reverse` (other than undoing a bank match, which is reconciliation metadata), bank adjustments, advance allocation and restriction transfer, prior-tax consumption, cheque actions, customer credit notes (API-ISS-020 item 4). e2e asserts none of these are called.
- Backend issues raised: **API-ISS-020** (16 items).
- Traceability: FE-INT-05-D row added → API WIRED.
- Checks: format, lint, typecheck clean; unit 237/237; build OK; e2e 214 passed, 2 skipped (new `production-accounts-d.spec.ts` 9/9). Fixed in the shared Dialog: hiding a dialog on purpose (to show a follow-up dialog) no longer counts as the user closing it.
- Next gate: accountant review of the refund, opening-balance and reconciliation screens; then documents, notifications, dashboards, portals. Ask Antigravity for the ledger entry for FE-INT-05-D and responses to API-ISS-020 (credit-note document-type check first).

### 2026-12-09 — FE-INT-07-A: notifications and automation monitoring (branch `feature/fe-int-07-a-notifications-automation`)

- Based on `chore/e2e-port-base` `45cd71b` (main `c121b70` + PW_PORT_BASE). Source: AENIX handoff `docs/handoff/FRONTEND-IMPLEMENTATION-v1` at `99ffc21` (`api/notifications.md` 13 ops, `api/automation.md` 17 ops), contract 1.0.0-p12-002.
- **Notification bell** (production top bar, staff with `notifications.view`): unread count polled every 60 s and on window focus, latest 8, mark one / all read, "View all notifications". The prototype bell is unchanged.
- **Inbox** (`/notifications`): All / Unread (the only server filter), paging, mark read, mark all read, "Open" only when the notification targets a connected in-app screen (API paths such as document downloads are never followed).
- **My preferences** (`/notifications/preferences`): kind × channel switch grid, Security/legal kinds locked on, sticky Save / Discard bar; read-only without `notifications.manage` (API-ISS-021 item 3).
- **Notification set-up** (`/admin/notification-setup`, `notifications.templates.view`): templates (category filter, create / new version with the server's placeholder checks, preview — HTML in a sandboxed iframe) and rules (create/edit with event picker, template picker, days before expiry, active dates).
- **Notification deliveries** (`/admin/notification-deliveries`, `notifications.deliveries.view`): status filter, paging, "Record outcome" for unconfirmed deliveries with confirmation. Message bodies are never shown.
- **Automation monitor** (`/admin/automation`, `automation.dashboard.view`; each tab gated by its own view code): health cards and subsystems, workers, jobs (create; Run now with confirmation), schedules (plain-English times, create with a Dubai-time picker, pause with confirmation, resume), runs (status/job filter, attempts, retry, cancel with confirmation), missed runs (decide Run once / Skip), failed work (retry with notes). Billing (`billing.*`) and unknown handlers are never run, retried, scheduled, resumed or "run once" from here (FIN-001, API-ISS-021 item 8); payload-requiring jobs are not started here (item 9).
- Menu: Administration → Notification set-up, Notification deliveries, Automation monitor. LIVE_ROUTES added for the four paths.
- Backend issues raised: **API-ISS-021** (12 items). Traceability: 7 rows (bell, inbox, preferences, M083, M084, deliveries, automation) → API WIRED.
- Checks (PW_PORT_BASE=4300): format:check clean; lint clean; typecheck clean; unit 249/249 (47 files, +12 new); build OK; e2e `production-notifications` 7/7 plus `production.spec.ts`, `production-mfa-devices`, `production-identity-admin` — 23 passed (no `production-smoke`/`production-live` specs exist in this base). Full e2e suite not run in this package (lead runs it).
- Next gate: live acceptance with an administrator account; Antigravity ledger entry for FE-INT-07-A and answers to API-ISS-021 (finance flag on jobs and own-preference permission first).

### 2026-12-10 — FE-INT-07-C: reports and dashboards (branch `feature/fe-int-07-c-reports-dashboards`)

- Based on `chore/e2e-port-base` (`main` `c121b70` + PW_PORT_BASE). Backend reference `99ffc21`, contract `1.0.0-p12-002`.
- New live screens (`src/features/insights/`), each gated by its server permission (UX only):
  - **Reports** (`/reports`, `reports.catalogue.view`): server catalogue grouped by area with search; restricted reports show the server's reason, reports the user may not run show "No access"; finance area links to the existing **Financial reports** (`/finance/reports`, unchanged). The prototype keeps its sample `/reports` page; real mode renders the centre.
  - **Report runner** (`/reports/$reportCode`): filter form generated from the report's declared filters (date fields, searchable pickers for customers, vendors, employees, services, divisions, cost centres, warehouses, vehicles, drivers, currencies, contracts, projects, jobs, financial years, products); From/To check; results typed by the server columns; **totals only from the server** (currency, grand, comparison, reconciliation difference — never added up on screen); drill-down with expected vs actual totals and reconciliation status (report level; row level when rows carry ids); export in the formats the API lists (blob download, sanitised file name, object URL revoked); queued large export; saved filters (save, default on open, favourite, apply, delete with confirmation); schedules for the report (list, runs, create daily/weekly/monthly/once with period mode and format).
  - **Management exceptions** (`/reports/exceptions`), **KPI definitions** (`/reports/kpis`), **Scheduled reports** (`/reports/schedules`).
  - **Dashboards** (`/dashboards/$code`: executive, commercial, operations, procurement, fleet, warehouse, billing, finance; `dashboards.<code>.view`): KPI cards (restricted/unavailable said in words, never 0/NaN/∞), movement coloured by favourable direction, drill-down links, accessible SVG bar/line charts with a data table, period and comparison choice, per-user preferences (GET/PUT: default period, comparison, hidden figures).
  - **Live home**: "This month at a glance" (executive KPIs) for users with `dashboards.executive.view`.
- Shared files: `src/shared/api/http.ts` (new `apiFile` binary helper appended), `src/app/live.ts` (routes, Insights extras, Dashboards group), `src/app/router.tsx` (one import + one spread), `src/features/reports/routes.tsx` (prototype/live switch), `src/features/live/LiveHome.tsx` (one line), `tests/e2e/mock-api.ts` (one block gated on `state.reporting`).
- Backend issues raised: **API-ISS-023** (9 items: filter metadata, ids in rows, presets, backend-shaped routes, Content-Disposition not exposed, export-job status, schedule lifecycle/run download, recipients, status codes).
- Traceability: FE-INT-07-C row added → API WIRED.
- Checks (PW_PORT_BASE=4320): format, lint, typecheck clean; unit 250/250; build OK; e2e `production-reports-dashboards` 6/6, with `production.spec`, `production-mfa-devices`, `prototype-crawl`: 104 passed.
- Next gate: live verification with reporting roles; ask Antigravity for the FE-INT-07-C ledger entry and responses to API-ISS-023 (expose Content-Disposition, ids in report rows first).

### 2026-12-09 — FE-INT-07-B: documents — output, templates, branding, attachments, exports (branch `feature/fe-int-07-b-documents`)

- Based on `main` `c121b70` + `chore/e2e-port-base` (`45cd71b`). Source: AENIX handoff `docs/handoff/FRONTEND-IMPLEMENTATION-v1/api/documents.md` at `99ffc21` (25 operations) and backend source (DocumentEndpoints.cs, DocumentDtosAndInterfaces.cs, DocumentGenerationAndExportService.cs, DocumentAdminService.cs, AutomationEndpoints.cs:291).
- **Documents** (`/documents`, menu Overview → Documents, `documents.history.view`): generated documents with document and record filters (server-side), download, paging; **document page** (`/documents/$artifactId`) with details, all copies of the same record, Download, Reprint (reason asked, optional on the server), Share in portal (customer/vendor copies only, party chosen from a searchable list, folder, end date), Stop sharing (reason required), Send by email (two-step confirmation); **Exports** tab with history and a new XLSX/CSV export (stock statement requires a customer); **Attachments** tab demonstrating the reusable panel.
- **Reusable pieces for other screens** (documented in the component headers): `GenerateDocumentDialog` (document, copy, language, layout, record search, Preview, Generate with an idempotency key, Prepare in background via `/generation-jobs`, Download) and `AttachmentsPanel` (JSON Base64 upload per the contract — there is no multipart form — download, withdraw with reason). No other team's folder was edited.
- **Document settings** (`/admin/documents`, menu Administration → Document settings, tabs gate themselves): document types (list, create/edit), letterhead & branding (logo PNG/JPG ≤ 2 MB with its pixel size, English/Arabic header and footer, payment instructions, terms, default), layouts (list with filters, create draft with allowlisted fields, layout page with versions, edit draft, preview with sample data or a chosen record, make a version active/default).
- Files: new `apiFile` in `src/shared/api/http.ts` (Blob with the server's content type, same cookie/CSRF/correlation/error handling); names sanitised; object URLs revoked. Previews: PDF/image through a short-lived object URL in an iframe/img; HTML only in `<iframe sandbox="" srcdoc>`; nothing is injected into the app DOM (e2e proves a script in an HTML preview does not run).
- Backend issues raised: **API-ISS-022** (12 items: no attachment list, no share/delivery reads, no new template version endpoint, type list needs settings permission, OpenAPI gaps, CORS exposure of Content-Disposition, no stamps on upserts, machine codes in messages, optional reprint reason, record search, no re-download of exports, metadata read needs download right).
- Traceability: FE-INT-07-B row added → API WIRED.
- Shared files touched: `src/shared/api/http.ts` (append only), `src/app/router.tsx` (1 import, 1 spread), `src/app/live.ts` (2 LIVE_ROUTES, Overview extra item, Administration item, 2 icon imports), `tests/e2e/mock-api.ts` (1 import, 1 optional state field, 1 gated block calling `tests/e2e/mock-documents.ts`).
- Checks (PW_PORT_BASE=4310): format, lint, typecheck clean; unit 253/253 (new `files.test.ts` 16); build OK; e2e `production-documents production.spec production-mfa-devices` 22 passed (new `production-documents.spec.ts` 9/9). Full e2e suite not run in this package (lead runs it).
- Next gate: owner review; live verification with a printing-enabled account; wire `GenerateDocumentDialog` / `AttachmentsPanel` into job, order and invoice screens; ask Antigravity for the ledger entry for FE-INT-07-B and responses to API-ISS-022 (attachment list and new template version first).

### 2026-12-09 — FE-INT-07-D: data imports (branch `feature/fe-int-07-d-imports`)

- Based on `45cd71b` (e2e port base). Backend reference: AENIX `main` `Common/Imports` (read only).
- New live screens under **Operations → Data imports** (`operations.imports.view`) and **Masters → Import mapping profiles** (`master.import_mappings.view`):
  - **Import wizard** (`/imports/new`, needs `operations.imports.stage`): pick the kind of import (product list, goods receipt, outbound request, proof of delivery), customer, warehouse (vendor for GRN, recent dispatch for POD), upload a CSV/Excel file (sent as JSON with base64, as the API expects), see the detected sheet, header row, columns and sample rows; then match columns with dropdowns (auto-matched, required fields flagged, no JSON typing) or pick a saved profile; optionally save the matching as a profile; upload and check rows.
  - **Batch page** (`/imports/batches/$batchId`): totals, row table with problems shown in the right cell, only-problem filter, fix a row inline (reason required, only changed fields sent), match a POD row to a dispatch line (one line or a split that must add up), errors as CSV/Excel, original file download (blob, sanitised names, URL revoked), check again, confirm with a summary dialog, cancel with a reason.
  - **History** (`/imports`): status tabs, file search, kind filter.
  - **Mapping profiles** (`/imports/mappings*`): list, create from a sample file or column names with clean-up options, versions (save draft, check, activate, new draft from a version, deactivate profile).
- FIN-001: the four registered import kinds only create operational documents; confirm is offered only for those four and any other kind is blocked (API-ISS-024 item 9). Nothing calls `/post` or `/reverse` (e2e asserts this).
- Shared files: `src/shared/api/http.ts` (new `getBlob`), `src/app/router.tsx`, `src/app/live.ts` (routes and two menu entries), `tests/e2e/mock-api.ts` (one block gated on `MockState.imports`).
- Backend issues raised: **API-ISS-024** (11 items).
- Traceability: FE-INT-07-D row added → API WIRED.
- Checks (run 2026-12-10): format, lint, typecheck clean; unit 249/249; build OK; e2e `production-imports`, `production.spec`, `production-warehouse` 21/21 passed (`production-smoke` and `production-live` specs do not exist in this checkout). Full e2e suite not run in this package.
- Next gate: owner review of the import flow; Antigravity responses to API-ISS-024 (stamps in bodies, remap on revalidation, dispatch list). Ask for the matching AENIX ledger entry for FE-INT-07-D.

### 2026-12-09 — FE-INT-07-E: customer and vendor portals on the real portal API (branch `feature/fe-int-07-e-portals`)

- Based on `main` `45cd71b`. Binds to `/api/v1/portal` as the backend source and contract `1.0.0-p12-002` define it. Production builds use the live pages; prototype builds keep the prototype portal screens at the same paths.
- **Customer portal** (`/portal/*`): dashboard, enquiries (list, new), quotations (list, detail, accept/reject with confirmation and expected revision), contracts, projects, service orders, jobs, stock (CSV download, product list, release request), invoices with payment proof, statement and receipts, documents, messages, notifications, report a problem.
- **Vendor portal** (`/vendor-portal/*`): dashboard, purchase orders (accept/decline/ask with confirmation and expected version), jobs (work status with optional evidence), release orders (proof of delivery), invoice submission with file, payments, statement, documents, messages, notifications, report a problem. GRN upload is shown as not yet available (API-ISS-025 item 1).
- **Invitation acceptance** (`/accept-invitation`, public): the code is read once from `?token=` and removed from the address bar. It supports a new or an existing account and creates no session.
- **Portal administration** (`/admin/portal`, staff only, `portal.admin.view`): invitations, portal users (remove access, suspend, reactivate), shared documents, submissions inbox and detail (assign, two-step review, process; payload shown as text only). Every destructive action needs a confirmation, and a reason where the server takes one.
- Isolation: party scope comes only from `/portal/me`. Party headers are sent only after an explicit switch to one of the user's own memberships, and that choice is kept in memory only. Caches are partitioned per user and party and dropped on a switch. A 403 shows no data. Customer, vendor and staff routes are separated per actor in the live gate. Downloads use blobs with cleaned file names and revoked object URLs. No server HTML is rendered.
- Shared files touched: `src/shared/api/http.ts` (optional request headers, `apiDownload`), `src/app/router.tsx` (public route), `src/app/live.ts` (portal routes and menus, admin item), `src/features/live/LiveGate.tsx` (portal dashboards are no longer the static home), `tests/e2e/mock-api.ts` (one gated block that delegates to `tests/e2e/mock-portal.ts`).
- Backend issues raised: **API-ISS-025** (12 items). Traceability: FE-INT-07-E.C/.V/.S/.A → API WIRED.
- Checks (2026-12-10 run): format, lint and typecheck clean; unit 253/253 (new `portal-logic.test.ts`); build OK; e2e `production-portals production-smoke production-live production.spec production-identity-admin prototype` 157 passed, 2 skipped (new `production-portals.spec.ts` 11/11). The full e2e suite was not run in this package.
- Next gate: live check of the party headers and CORS with Antigravity, and their answers to API-ISS-025 (GRN warehouse id first). Ask Antigravity for the matching AENIX ledger entry for FE-INT-07-E.

### 2026-12-10 — FE-INT-07-F: print and export everywhere (branch `feature/print-everywhere`)

- Based on `main` `9040e91`. Owner request: a print option on every transaction line and detail page, same-page print, and Excel/CSV/PDF export on every detail screen.
- **Lists**: a compact printer icon per row (accessible name `Print <number>`, does not open the row) wherever the backend document resolver can serve the record. Lists that use `DataTable` with `exportName` get an "Export list" menu (Excel/CSV of the visible columns).
- **Detail pages**: one "Print" button and one "Export" menu in the header. When a backend document type exists, Print opens `GenerateDocumentDialog` with the type and record preset (the only active template is preselected), and "More print options" lists the other types plus "Print this page". When none exists, Print prints the page (`window.print()` with an A4 print stylesheet that hides app chrome and shows a company header line). Export gives Excel (.xlsx via `write-excel-file@4.1.1`, lazy-loaded), CSV (UTF-8 BOM, quoted, formula-injection guard) and PDF (server `/documents/preview` when a type exists and the user may preview, otherwise "PDF (via print)"). Exports read only what the page shows. File names are `<number or screen>-<yyyymmdd>.<ext>`, sanitised.
- Gating: Print shows only with `documents.generate` or `documents.preview` (financial types also need `documents.financial_report.print`); without them only page print and export remain. The server stays the authority.
- Mapping (code ← source id): quotation QUOTATION; sales order SALES*ORDER; contract CONTRACT; job JOB_CARD, JOB_COMPLETION_CERTIFICATE (completed), RESOURCE_ASSIGNMENT; PO PURCHASE_ORDER; fleet trip FLEET_TRIP_SHEET; release order RELEASE_ORDER and POD (release order id); POD page POD (releaseOrderId); warehouse stock STOCK_STATEMENT (customer id); sales invoice SALES_INVOICE / TAX_INVOICE (tax > 0) / CREDIT_NOTE; purchase invoice PURCHASE_INVOICE; JV document and journal register JOURNAL_VOUCHER (journal id); contra CONTRA_VOUCHER (transfer id); opening balance OPENING_BALANCE; bank reconciliation BANK_RECONCILIATION (session id); customer/vendor advances CUSTOMER*/VENDOR*ADVANCE_VOUCHER; VAT periods VAT_REGISTER (period id); receivables/payables CUSTOMER*/VENDOR_STATEMENT (party id).
- Page print and export only (no type the resolver can serve for that screen's id): enquiry; receipts, vendor payments, refunds; GRN, product list, outbound request, dispatch, transfer, count, adjustment, return; billing charge and preparation; cheques; financial reports (TB/P&L/BS need a financial-year id); ledgers; portal quotation/PO/statements (portal users cannot generate). FX_REVALUATION and FINANCIAL_CLOSING have no live screen. Editor ("new") pages are not records and are not covered.
- Backend issues raised: **API-ISS-026** (10 items). Traceability: FE-INT-07-F row added.
- Shared files touched: `src/shared/ui/DataTable.tsx` (`exportName`), `src/shared/ui/styles.css` (print rules), `src/shared/layout/AppShell.tsx` (print header), `Topbar.tsx` and `PrototypeBanner.tsx` (`data-app-chrome`), `src/features/documents/GenerateDocumentDialog.tsx` (single-template preselect); new `src/shared/export/*`, `src/shared/ui/MenuButton.tsx`, `src/features/documents/PrintButton.tsx`; dependency `write-excel-file` 4.1.1 (exact).
- Checks (PW_PORT_BASE=4350): format, lint, typecheck clean; unit 318/318 (54 files); build OK; full e2e suite 258 passed, 2 skipped (exit 0); rerun after final edits `production-print production-jobs` 9/9 (new `production-print.spec.ts` 5/5, axe included).
- Next gate: owner review; Antigravity responses to API-ISS-026 (receipt/payment/refund and GRN source tables first). Ask Antigravity for the matching AENIX ledger/continuity entry for FE-INT-07-F.

### 2026-12-10 — FE-INT-07-G: edit and remove lines on every transaction (branch `feature/line-edit`)

- Based on `feature/fe-int-07-f` `9b16bad` (print/export included). Owner request: "how do I edit an added service on a quotation, how do I delete a service — need an easy interface in every transaction section".
- **Shared pattern** (`src/shared/ui/LineItems.tsx`, `src/shared/ui/line-items.ts`): a pencil and a bin on each line row, named "Edit line n – <name>" / "Remove line n – <name>"; "Remove <name> from this <document>?" confirmation with Keep line / Remove line; server refusals shown inside the dialog; actions hidden without the update permission or outside the editable status; shown disabled (focusable, reason as tooltip and accessible description) where the API has no operation or the line is locked. Kept table-like (one actions column in the line table) so it can become the standard item table.
- **Wired:** sales order (edit via `PUT …/lines/{lineId}`, remove via `DELETE`; Draft only; quotation-sourced lines disabled for edit, as the server refuses); purchase order (existing line editor and `DELETE`, now on the shared pattern; Draft only); job services (edit via `PUT …/services/{id}`; completed/cancelled lines locked; remove disabled — no endpoint); sales invoice, purchase invoice and journal voucher drafts (one-line editor or remove confirmation that sends the full line set through the existing draft `PUT`; never post/reverse; last line / last two JV lines cannot be removed).
- **Not available (API-ISS-027):** quotation, contract and enquiry lines — pencil/bin disabled with the explanation. "Copy to new quotation" (`/crm/quotations/new?copyFrom=<id>`) prefills a new draft from a quotation (header, contact, terms, lines; agreed rates looked up again, unpriced lines stay "price later"); the user reviews and saves; nothing is cancelled automatically. Receipts/vendor payments keep the document Edit dialog. Warehouse, billing and fleet line documents unchanged (no line endpoints).
- **FE-06:** the quotation list shows the total only when every line is priced; otherwise "Partly priced (n of m lines priced)" or "Not priced yet" (list items carry their lines).
- Also fixed: the editor totals block put a `<p>` directly in a `<dl>` (axe definition-list) when lines were unpriced.
- Shared files touched: `tests/e2e/mock-api.ts` (one block gated on `MockState.lineEdit`: job service PUT, PO line PUT, one-shot server refusal), `src/features/commercial/routes.tsx` (`copyFrom` search), `tests/e2e/production-sales-orders.spec.ts` (new button names).
- Checks (PW_PORT_BASE=4360): format, lint, typecheck clean; unit 328/328 (new `line-items.test.ts` 10); build OK; e2e `production-line-edit production-sales-orders production-purchase-orders production-jobs production-commercial production-contracts production-accounts-docs production-print` 35/35 passed (new spec 6/6, axe included). `production.spec.ts` 10/11: "view-only users … unconnected screens say so" fails on the base too — `/enquiries` now redirects to `/crm/enquiries` (alias added in the base's live-findings merge); not touched here. `production-smoke`/`production-live` specs do not exist in this checkout. Full suite not run.
- Next gate: owner review of the line actions; Antigravity answers to API-ISS-027 (quotation line PUT/DELETE first). Ask Antigravity for the matching AENIX ledger/continuity entry for FE-INT-07-G.

### 2026-12-10 — UX-002-A: app shell, settings hub, home tabs and reports centre (branch `feature/ux-002-a`)

- Based on `feature/fe-int-07-f` `e06b542`. Scope: UX spec sections 1 (app shell), 2 (home), 6 (reports centre) and 7 (menu wording). All URLs unchanged.
- **Sidebar** (`src/app/live-menu.ts`, `Sidebar.tsx`): modules Home, Items & pricing, Sales, Operations, Purchases, Banking, Accountant, Reports, Documents; groups expand/collapse (open state remembered in `localStorage` as a UI preference, try/catch; the module holding the current page opens itself). Short labels: Enquiries, Quotations, Contracts, Projects, Sales orders, Invoices, Payments received, Bills, Payments made. A "+" on items that have their own create screen (enquiry, quotation, sales order). Collapsed mode is an 84px icon rail with labels; groups open a flyout. Items and modules are filtered by each screen's existing permission (UX only).
- **Top bar** (`Topbar.tsx`): collapse toggle, scoped search ("Search in <screen>", `/` to focus, mirrors into the page's list search; otherwise opens the command palette with the query), Jump to (Ctrl K), company name, Quick add menu grouped by module, notifications bell, Settings gear, account menu (name, roles, Settings, Sign-in security, Sign out).
- **Settings hub** `/settings` (`SettingsHubPage.tsx`, `settings-catalog.ts`): every configuration screen grouped into 11 sections, searchable, permission-filtered; About this system moved here. Masters used daily (customers, vendors, services, chart of accounts, cost centres, bank accounts, exchange rates) stay in the modules.
- **Home** `/home`: "Hello, <name>" with the company name; tabs Dashboard (KPIs, your modules, create, dashboards), Getting started (set-up progress from `/master/setup-readiness`, bank step from `/accounts/company-bank-accounts`; restricted categories hidden), Recent updates (latest notifications). Tabs the user cannot use are hidden.
- **Reports centre** `/reports`: left panel Home, Favourites, Scheduled reports, Management exceptions, KPI definitions, Financial reports, categories and Dashboards; "Search reports"; table Report name and Category (no last run: not in the catalogue). Favourites are report codes kept in this browser only.
- Backend issues raised: **API-ISS-028** (5 items: no bank account count in readiness, restricted counts look like 0, no last run in the catalogue, no favourites API, no create deep links outside sales). Traceability: 4 UX-002-A rows.
- Shared files touched: `src/app/navigation.ts` (`NavGroup.icon/to`, `NavItem.create`), `src/app/live.ts` (menu now from `live-menu.ts`, `/settings` live route), `src/shared/layout/AppShell.tsx`, `Sidebar.tsx`, `Topbar.tsx`, `CommandPalette.tsx` (`initialQuery`), `tests/e2e/mock-api.ts` (`setupReadiness`), `tests/e2e/helpers.ts` (`openMenu`), and 20 production specs whose menu clicks or labels changed (menu items now inside expandable modules; configuration screens reached through Settings). Not touched: `DataTable.tsx`, `ListToolbar.tsx`, list and detail pages.
- Checks (PW_PORT_BASE=4300): format, lint, typecheck clean; unit 324/324 (55 files); build OK; e2e run in chunks because a single run exceeds the 10-minute command limit: production 134/134 (new `production-ux-shell.spec.ts` 7/7, axe included), prototype 132 passed, 2 skipped. Screenshots at 1440x900 and 390x844 reviewed.
- Follow-up for the list-page package: accept a "new" search parameter (e.g. `?new=1`) on contract, purchase order, job and finance document lists so Quick add can cover them.
- Next gate: owner review of the new shell. Ask Antigravity for the matching AENIX ledger/continuity entry for UX-002-A and responses to API-ISS-028.

### 2026-12-10 — UX-002-B: one list pattern for every live list (branch `feature/ux-002-b`)

- Based on `feature/fe-int-07-f` (`e06b542`). Presentation only: URLs, query parameters, permissions and API calls are unchanged; no new endpoints, DTOs or permission codes.
- New shared `src/shared/ui/ListPage.tsx`: the title is a view selector (a native select inside the heading, mapped to the existing status/active filters; heading names now read e.g. "All quotations"), one primary "New …" button (a "New" menu where a page creates several things), a "More actions" menu (page-specific items such as "New sales order from a quotation", Import where it exists, Export list Excel/CSV, Print list, Refresh list), a compact Filter popover in the table's first header cell (count badge, Clear filters, Done; replaces the big filter cards), a search button in the last header cell (in-table search row; server search where the page had one, client search over the visible rows otherwise), and a friendly empty state with "Add the first …" (or "Show everything" when a view, search or filter is narrowing the list).
- `DataTable` reads the list context: card framing, filter and search cells, export registration, list paddings, empty state. Tables nested in cells or in other tabs are isolated with `ListChromeReset`. Per-row print icons and pagination from FE-INT-07-F are kept (print icon shows on row hover/focus on pointer devices). Column order on transaction lists: Date · Number (link) · Reference · Party · Status · … · Amount (right-aligned); small screens show the number with party/date underneath and the amount with status.
- Screens converted: enquiries, quotations, contracts, projects, sales orders (Sales); jobs, purchase orders, fleet (trips tab + header), warehouse (header + inbound, outbound, stock, movements, discrepancies tabs), billing (header + workbench, obligations, history tabs) (Operations); finance document lists (all `/finance/docs/$kind`), journal register, contra vouchers, received/issued cheques, customer/vendor advances, opening balances, vendor bank accounts, bank statements, customer/vendor refunds (Accounts); every generic master list, customer categories, rate cards (Masters/Pricing). Not converted in this package (admin/workbench screens kept as they were): documents, imports history and mapping profiles, notification deliveries, users, roles, access admin, automation, periods, pipelines, PO variances, invoice matching.
- Shared files touched: `src/shared/ui/ListPage.tsx` (new), `src/shared/ui/DataTable.tsx`, `src/shared/ui/MenuButton.tsx` (`chevron` prop). List number links use `text-brand` (the previously undefined `text-link` class elsewhere is untouched).
- e2e selectors updated (behaviour unchanged): `production-print` (Export list now under More actions; new CSV column order), `production-contracts` and `production-sales-orders` ("from a quotation" under More actions), `production-accounts-docs` and `production-accounts-d` (search button then search box), `production-accounts` (journal dates inside the Filter popover), `production.spec` (Inactive view via the Status select), `production-warehouse` (New menu items, Import file under More actions).
- Screenshots (1440×900 and 390×844, with data and empty) of quotations, sales orders, jobs, sales invoices and customers were reviewed during the package (not committed).
- Checks (2026-12-11, PW_PORT_BASE=4310): format, lint, typecheck clean; unit 318/318 (54 files); build OK; e2e `--project production` 127/127 passed; e2e `prototype` 132 passed, 2 skipped.
- Next gate: owner UX review; merge with FE-INT-07-G on `QuotationsPage.tsx` (amount cell "Partly priced / Not priced yet") is the expected conflict. No API issue raised (API-ISS-029 not needed). Ask for the matching AENIX ledger/continuity entry for UX-002-B.

### 2026-12-11 — UX-002-C: document-style forms and detail pages (branch `feature/ux-002-c`)

- Based on `feature/ux-002-b-live` (`9f8b539`). Commits `5f65930`, `f8fa623` and the docs/fix commit that carries this entry. Presentation only: every API call, permission check, status rule, FIN-001 restriction and URL is unchanged; no `/post` or ledger `/reverse` call is made; no new endpoints, DTOs or permission codes.
- New shared blocks: `src/shared/ui/DocumentForm.tsx` (`DocumentForm`, `FormSection`, `FormRow`, `TotalsPanel`, sticky `FormFooter`: Save as draft · Save and submit/confirm (only when the user holds the permission and the existing API chain exists) · Cancel), `src/shared/ui/ItemTable.tsx` (Item/service details · Quantity · Rate · Amount where the DTO has them, per-row bin, "Add new row"), `src/shared/ui/DocumentHeader.tsx` (back link, number + status badge, Edit · Print · one primary workflow action, everything else under "More actions"; `DocumentSummary`, `DocumentSection`). Label-left rows come from CSS on `.doc-form [data-field]` (180px label column from md, required labels in brand red, stacked on phones). `AutoNumberField` reads "Generated when saved".
- Other shared files touched: `Field.tsx` (data markers), `styles.css`, `MenuButton.tsx` (danger/divider/title items), `DataTable.tsx` (`relative` scroll wrapper — fixes a phone-width horizontal overflow from sr-only header text), `PrintButton.tsx` (`usePrintExport` hook so print/export items can live in the More menu; `PrintExportActions` kept for unconverted pages).
- Screens: editors — new/edit quotation, new/edit sales order, finance document dialogs (sales invoice, bill, credit note, receipt, vendor payment, journal etc.: Save as draft / Save and submit, totals panel with "VAT calculated when saved" — no client VAT rule), new job and new PO dialogs (label-left, wider dialog). Detail headers — enquiry, quotation, contract, project, sales order, job, PO, every finance document page, contra, customer/vendor advance. Enquiry create form and contract/project header dialogs keep their previous layout (not converted).
- Deliberate behaviour/label changes in specs: "Create draft" → "Save as draft"; "Add line" in editors → "Add new row"; Copy/New renewal/Posting preview/Cancel/Export/Vendor copy moved under "More actions"; finance totals show Sub total + "VAT: Calculated when saved" instead of a client-estimated VAT; quotation detail lines moved from a tab into the Items section.
- New e2e `tests/e2e/production-ux-forms.spec.ts` (label-left geometry, required marker, auto number, item table add/remove row, totals, footer actions, detail header ≤3 visible buttons + More, phone stacking without horizontal scroll, axe).
- Screenshots (1440×900 and 390×844) of new quotation, quotation detail, new sales order, sales order detail, job detail, PO detail, new sales invoice, invoice detail and receipt were reviewed during the package (not committed).
- Checks (2026-12-11, PW_PORT_BASE=4320): format, lint, typecheck clean; unit 334/334 (56 files); build OK; e2e `--project=production` chunks: ux-forms + commercial + line-edit + print + accounts-docs + contracts 26/26; accounts (all four) + projects 23/23; purchase-orders + jobs + sales-orders + documents 20/20; prototype-desktop + prototype-mobile 132 passed, 2 skipped.
- Next gate: owner UX review of the document layout. No API issue raised (API-ISS-029 not needed). Ask for the matching AENIX ledger/continuity entry for UX-002-C.

### 2026-12-11 — FE-INT-08: backend handoff v1.7 / API glossary v1.6 (branch `feature/fe-int-08-v17`)

- Based on `main` (`003be76`). Contract refreshed to AENIX `94aa4aa` (`openapi-v1.json` `1.0.0-p12-002`, 1120 schemas). Commits: `8db5735`…`55ba203` on `feature/fe-int-08-v17` (13 commits), squash-merged to `main` as `eedaaa9` (PR #46); deployed and verified live. No `/post`, ledger `/reverse` or non-dry-run billing execution is called; production builds keep no sample data.
- Quotations: line edit and remove (`PUT`/`DELETE …/lines/{lineId}`, Draft only, LIVE-008); priced subtotal shown apart from an incomplete total; Submit blocked while lines are unpriced. Revision history is non-blocking (LIVE-042: one request, quiet inline note on error).
- Masters: eight reference masters (fuel, maintenance, vehicle, equipment, packaging types, product categories, banks, lost reasons — create-only), read-only Incoterms, master exchange-rate create with `CreateMasterExchangeRateRequest`; all listed in Settings by group.
- Receivables: credit policies list (`/finance/credit-policies`) and a credit-policy section on the customer detail.
- Billing: charges show eligibility, review state and reserved/allocated/available; new "Completed-job check" tab (read-only preview, **dry run only**); handling charge single or per-UOM results; storage direction choice.
- Warehouse inbound register shows the linked GRN. Getting started shows server missing prerequisites and ready/incomplete service counts. Dashboards use the 200 default preferences (FE-04) and explain restricted/empty sections (FE-03). Reports centre locked rows say "Ask your administrator for access." (FE-05). SoD refusals show one friendly message. Bills show the vendor's invoice number as the title (FE-07). `/accounts/journals` and other live aliases resolve from the root not-found (FE-02). FE-01 documented (Pages already serves the app as `404.html`; the 404 status cannot be changed on Pages).
- Docs: `docs/integration/API-DISCREPANCIES.md` (re-check of API-ISS-019…028 against v1.7, new API-ISS-029), `docs/API-DEPENDENCIES.md` (update note).
- Tests: new unit tests (quote lines, charge results/dry run, inbound register, getting started, report logic, SoD mapping); new e2e `tests/e2e/production-v17.spec.ts`; mock API block `v17` per contract.
- Checks: format:check, lint, typecheck clean; unit 59 files / 354 tests passed; build OK; e2e 279 passed, 2 skipped (existing mobile-only skips), 0 failed (6.0m); EXIT 0.
- Next gate: owner review of the PR; backend answers on API-ISS-029 (LIVE-042 fix, `availableAmount` maintenance, reference master updates, fuel-type null handling). Ask for the matching AENIX ledger/continuity entry for FE-INT-08.

### 2026-12-12 — UX-003: one-click Print and icon row actions (branch `feature/quick-print`)

- Based on `main` (`0b98c02`). Code commit `efa0e26`; this entry in the follow-up docs commit. No new endpoints, DTOs or permission codes; uses `POST /documents/generate`, `GET /documents/artifacts/{id}/download` and the cached `GET /documents/types` (only with `documents.type.view`). `/documents/preview` is not used for printing (the server watermarks previews "DRAFT PREVIEW", DocumentGenerationAndExportService.cs:74).
- Print = one click (`src/features/documents/quick-print.ts`, `useQuickPrint`): final PDF, English, company default layout (`templateId` null), `isDraftPreview` false, fresh idempotency key per click; audience Customer → Vendor → Internal from the type's `supportedAudiences`; PDF printed from a hidden `iframe[data-quick-print]` (new-tab fallback; URL revoked after 60 s). Needs `documents.generate` + `documents.download`; otherwise Print opens the existing dialog (preview-only users). Busy spinner, repeated clicks ignored, errors as a toast.
- Detail headers (`usePrintExport`): Print + chevron menu "More print options" (Print options…, Download PDF, other documents such as the completion certificate — one click, Print this page). The "More actions" menu keeps only the exports. The dialog's Generate ("Generate and print") prints and closes when opened from a record; the Documents centre keeps its ready step.
- Row actions: new shared `src/shared/ui/RowActions.tsx` (32px icon buttons, aria-label/title "<Action> <record>", CSS focus tooltip, destructive red on hover, ⋯ menu above four actions, fixed order, no row navigation). Applied to generic masters, customer categories, warehouse locations, pipelines, notification rules, price-list customers, customer contacts/addresses and document mappings, periods/years, bank-rec remembered sessions, user scopes/assignments/grants/portal links, portal invitations and members, and the prototype masters/services/rates/locations/chart of accounts. Workflow decisions (approve/reject, submit, start/complete, automation retry/cancel) stay as text buttons.
- Tests: unit `quick-print.test.ts`, `RowActions.test.tsx`, `PrintButton.test.tsx` (one-click case); e2e `production-print.spec.ts` rewritten (one-click row and header print assert generate with `isDraftPreview: false`, artifact download and the print iframe; Print options… dialog with preview; Download PDF; preview-only fallback); `production-accounts.spec.ts` exact locators.
- Checks (2026-12-12, PW_PORT_BASE=4340): format:check, lint, typecheck clean; unit 61 files / 370 tests passed; build OK; e2e 280 passed, 2 skipped (existing mobile-only skips), 0 failed (6.7m); EXIT 0.
- Next gate: owner review of one-click print on a real printer (browser PDF viewer required; otherwise the PDF opens in a new tab). Ask for the matching AENIX ledger/continuity entry for UX-003.

### UX-007 — top search opens its results panel on click (2026-12-12)

- User feedback: the top search needed typing and Enter. Now clicking or focusing it (or "/") opens a results panel at once. On a list page, typing filters that list live, and matching screens and actions show below as you type. Click a result, or ↑↓ then Enter; Esc or a click outside closes the panel.
- `src/shared/layout/Topbar.tsx` (ScopedSearch is now an ARIA combobox with a listbox) and `CommandPalette.tsx` (`paletteEntries` / `matchEntries` shared with the Ctrl K palette; all typed words must match).
- e2e: `production-ux-shell.spec.ts` gains a top-search test, and the settings test asserts the panel opens on focus (axe clean).

### 2026-12-12 — UX-005: one Print dialog with layout and language (branch `feature/print-dialog`)

- Based on `main` (`3412d2e`). Code commit `9abc602`; this entry in the follow-up docs commit. No new endpoints, DTOs or permission codes: `POST /documents/generate`, `GET /documents/artifacts/{id}/download`, `POST /documents/preview` (optional preview only), `GET /documents/templates` (only with `documents.template.view`; language filtered client-side because the contract has no language query) and the cached `GET /documents/types`.
- Owner request: one popup to pick the layout and language, then print — no second popup. Print on a record (detail header or list-row printer icon) opens `src/features/documents/PrintDialog.tsx` ("Print <number>", size md): Layout (company default first, labelled "(default)"; plain text when there is only one option or without `documents.template.view`), Language (English / Arabic / English and Arabic), a small "Copy for" select (preselected Customer → Vendor → Internal) and a ghost "Preview (watermarked draft)" toggle. Footer: Cancel · Download PDF · Print (focused once choices load; Enter prints, also from a select). Print generates the final PDF (`isDraftPreview` false, chosen `templateId` or null for the default, fresh idempotency key), fetches it, prints from the hidden `iframe[data-quick-print]` and closes the dialog. Errors show inline. Users without `documents.generate` + `documents.download` get Preview only with a note.
- Remembered choice: `src/features/documents/print-choice.ts` stores `{templateId, language, audience}` per type in `localStorage` `aenix.print.<TYPE>` (try/catch, values only, validated on read; a layout that no longer exists falls back to the company default).
- Removed: `useQuickPrint` / `canQuickPrint` / `quickRequest`, the chevron menu's "Print options…" and "Download PDF" (the chevron keeps other documents, e.g. "Print completion certificate", and "Print this page"), and the record mode of `GenerateDocumentDialog` (now Documents centre only; its ready step with Download is unchanged). "More actions" exports unchanged.
- Tests: unit `print-choice.test.ts` (read/validate/write, layout options, fallback, request body), `quick-print.test.ts`, `PrintButton.test.tsx`; e2e `production-print.spec.ts` rewritten (row and detail Print open the dialog, layout/language options incl. Arabic, Print sends the chosen template/language with `isDraftPreview` false, artifact download, print iframe, dialog closes; reopening preselects the remembered choice and Enter prints; stale layout falls back; Download PDF saves `%PDF`; preview; completion certificate; preview-only user; axe).
- Checks (2026-12-12, PW_PORT_BASE=4360): format:check, lint, typecheck clean; unit 62 files / 375 tests passed; build OK; e2e 280 passed, 2 skipped (existing mobile-only skips), 0 failed (10.9m); EXIT 0.
- Next gate: owner review of the Print dialog. Ask for the matching AENIX ledger/continuity entry for UX-005.

### 2026-12-12 — UX-004: coloured decision buttons (branch `feature/decision-buttons`)

- Based on `main` (`3412d2e`). Code commit `1a34786`; this entry in the follow-up docs commit. Visual and labelling only: no API calls, permission codes, confirmations or behaviour changed.
- New shared `src/shared/ui/DecisionButton.tsx`: one fixed map of action → icon + tone (Approve ✓ / Start ▶ / Complete / Verify = success; Reject ✕ / Cancel ⊘ = danger; Submit ➤ = info blue, because brand red equals danger; Retry / Release / Post / Close = neutral). 32px, soft tinted background with the existing `success`/`danger`/`info` tokens (axe clean), visible focus ring, word always visible on desktop, icon only below `sm` (aria-label + title kept), named "<Action> <record>" where a record label exists, clicks never reach the row. `decisionIcon()` gives detail headers the same icons: `DocumentHeader` primary Approve/Reject and the bank-rec, refund and opening-balance header Approve.
- Applied to: privilege approvals (plus an Open icon to the user, then Approve, Reject, Cancel request), approvals inbox (prototype), fleet expenses (Submit/Approve/Reject), maintenance (Start/Complete/Close), fleet documents and trip POD (Verify/Reject), trip bookings (Release), automation runs (Retry/Cancel) and failed work (Retry), PO amendments (Submit/Approve) and fulfilments (Verify), outbound reservations (Release), job service lines (Start/Complete), contract documents (Verify), enquiry activities (Complete), sales-order amendments (Submit, Approve / reject), prototype expenses/debit notes/stock movements (Post).
- Tests: unit `DecisionButton.test.tsx`; e2e `production-identity-admin.spec.ts` asserts visible words, icons, names and axe on the privilege queue; `production-fleet.spec.ts` and `production-purchase-orders.spec.ts` locators now include the record.
- Checks (2026-12-12, PW_PORT_BASE=4350): format:check, lint, typecheck clean; unit 62 files / 374 tests passed; build OK; e2e 280 passed, 2 skipped (existing mobile-only skips), 0 failed (11.0m); EXIT 0.
- Next gate: owner review of the decision-button look (screenshot of the privilege approvals queue). Ask for the matching AENIX ledger/continuity entry for UX-004.

### 2026-12-12 — UX-006: row actions on every list (branch `feature/row-actions-all`)

- Based on `main` (`3412d2e`). The SHA is in the commit that carries this entry. No new endpoints, DTOs or permission codes. Each action appears only when the contract has the endpoint, the user holds the permission and the record's status allows it. Every Edit rule is the same expression the detail page uses (often shared code). Cancel and other workflow decisions stay on the detail page. Nothing posts (FIN-001).
- Shared: `RowActions` gains `search` (link search parameters) and `node` (a ready-made control such as the row's Print button; always visible), plus `actionsColumn()`, the trailing "Actions" column (always shown, also on phones). `DataTable` puts the search button in that column's header. New `src/shared/ui/edit-link.tsx`: `validateEditSearch` and `OpenEditorFromLink`. A row's Edit link opens the detail page with `?edit=true`; the page opens its existing editor once (or does nothing if the rule refuses) and removes the parameter. New `src/features/ops-shared/row-print.tsx` (`usePrintRowAction`) moves the UX-003 Print icon into the cluster. Redundant `aria-label="Open …"` on number links was removed: the Open icon carries that name now.
- Inventory (screen → actions → endpoint / permission):
  - Buying/selling rate cards, price lists → Open · Edit (header editor dialog in place, `PUT …/{id}`, `pricing.*.manage`) · Deactivate (confirmed, `POST …/{id}/deactivate`, manage, not Inactive). No activate/copy/new-version endpoint exists, so none is shown (reactivation stays via Edit → status).
  - Enquiries → Open · Edit (`PUT /commercial/enquiries/{id}`, `commercial.enquiry.manage`).
  - Quotations → Open · Edit (Draft, `quotation.manage`) · Print. Contracts → Open · Edit (Draft, `contract.manage`) · Print. Projects → Open · Edit (`project.manage`). Sales orders → Open · Edit (Draft, `sales_order.manage`) · Print.
  - Jobs → Open · Edit (Draft, `operations.job.manage`) · Print. Purchase orders → Open · Edit (Draft, `po_manage`) · Print. Trips → Open · Edit (Draft/Scheduled, `trip_manage`; `TRIP_EDITABLE` shared) · Print. Warehouse inbound/outbound → Open (no edit/delete endpoint).
  - Finance documents (all `/finance/docs/$kind`) → Open · Edit (`k.from.edit` status + `k.perm.edit`; the detail page also honours `permittedActions`) · Print. Opening balances → Open · Edit (Draft/Submitted/Approved, prepare) · Print. Contra vouchers → Open · Print (no PUT). Customer/vendor advances → Open · Print (read only). Customer/vendor refunds → Open (no PUT/DELETE).
  - Vendor bank accounts → Open · Edit (`PUT`, active + manage) · Deactivate (confirmed with reason).
  - Users → Open · Edit (`identity.users.manage`) · Deactivate/Activate (confirmed; never on yourself). Roles → Open · Edit (custom roles, `identity.roles.manage`) · Delete (confirmed, `DELETE /identity/roles/{id}`). Import mapping profiles → Open · Deactivate (confirmed, `mappingsManage`, not Deactivated).
  - Already done in UX-003 and unchanged: generic masters (Open · Edit · Activate/Deactivate), customer categories, pipelines, notification rules, periods/years, portal admin.
- Not given row actions, deliberately: journal register, cheques received/issued (read-only registers), ledgers, reports, VAT, credit policies (no PUT), audit/deliveries logs, report schedules, billing workbench and fleet registers (workflow decisions, UX-004), document settings lists (`src/features/documents/*` belongs to UX-005), prototype-only screens. There are no DELETE endpoints for transaction headers, so no transaction row has Delete.
- Phone width: lists show a compact table with the actions column kept visible, not cards. Screenshots (desktop + 390px) were reviewed and not committed.
- Tests: unit `RowActions.test.tsx` (+3: node slot, actionsColumn, validateEditSearch); new e2e `production-row-actions.spec.ts` (buying rate card Edit opens the existing editor and saves with the stamp; Deactivate confirms, and Back sends nothing; a viewer sees Open only; quotations Edit only on Draft and it opens the detail editor; master Deactivate confirms; axe). The mock adds a `rowActions` block (buying-rate-card PUT and deactivate). Exact locators were updated in `production-accounts-d`, `production-identity-admin` and `production-jobs`.
- Next gate: owner UX review. Ask for the matching AENIX ledger/continuity entry for UX-006.

### UX-005b — print dialog layout fix (2026-12-12)

- Owner feedback: the dialog mixed plain text (Layout), a large select (Language), a small inline select (Copy for) and a floating preview link.
- Now one consistent form. Layout, Language and Copy for are the same labelled `SelectField` on one grid: Layout spans the full width, and Language and Copy for share the second row. Layout is always a select, even when only the company default exists.
- Preview is a ghost button at the footer's left, with Cancel, Download PDF and Print on the right. On phones the buttons stack with Print first.
- `src/features/documents/PrintDialog.tsx`; `production-print.spec.ts` locators updated.

### 2026-12-14 — UX-008-A: entry screens step 1, shared behaviour (branch `feature/entry-fa`)

- Based on `main` (`c8ab6d4`). Code commits `ffe39c2`, `e1fdf14`; this entry in the docs commit after them. Front-end only: no new endpoints, DTOs, permission codes or finance rules; nothing is stored in web storage.
- **Labels above fields** everywhere on one responsive grid (`.form-grid`: 1 column on phones, 2 from 768px; notes, textareas and the summary span the row). The label-left variants were removed. Optional fields say "(optional)" (`aria-hidden`, so accessible names stay unchanged); there are no asterisks. `FormRow`, `FormSection`, `FieldShell`, `ComboboxField` and the master-data/ops field inputs only gained props (`name`, `optional`, `inactive`, `labelAside`).
- **Validation as you go** (`src/shared/ui/form-validation.ts`, `FormValidation.tsx`): a field is checked when it loses focus, and again on every change after that. The message shows under the field with `aria-invalid`/`aria-describedby`. On save, the error summary ("N things need fixing") takes focus, and each of its links focuses its field (line cells too, as `lines.<n>.<field>`). ProblemDetails `errors` (e.g. `$.Lines[0].Quantity`) map to the same fields and summary.
- **Keyboard:** Ctrl/Cmd+S saves the draft, Ctrl/Cmd+Enter runs the primary action, and Esc cancels; when the form has changes, Esc first asks "Discard changes?" (`ConfirmDialog` / `useDiscardGuard`, also on a dialog's X). Shortcuts do nothing while a select, menu or listbox is open, or while a nested dialog is open. Button titles show the keys, and a small hint line under the footer buttons shows them on desktop only.
- **Spreadsheet line items** (`ItemTable`, `PricedLines`, ops `LineGrid`):
  - Tab moves across cells. Enter on the last cell of the last row adds a row and focuses its first cell. Shift+Enter adds a row below. Ctrl+Backspace removes an empty row.
  - Pasting cells copied from Excel fills across and down, adds rows as needed, parses numbers and matches services/units, then shows the toast "Pasted N rows".
  - Rows can be reordered (drag handle, or Alt+↑/↓ on the handle) only on quotations and sales orders, where line order is meaningful. On grids without reordering, Alt+↓ adds a row. "+ Add new row" and the bin remain.
- **Forms wired:** quotation editor, sales-order editor; finance dialogs (sales invoice, purchase invoice, receipt / vendor payment settlement, journal voucher); job create; PO create (direct and from assignments); master-data generic master and contract forms; prototype master dialog.
- **Tests:**
  - Unit: `grid-paste.test.ts`, `grid-keys.test.ts` and `form-validation.test.tsx` (helpers, hook, summary, server errors, ItemTable keys/reorder/paste).
  - New e2e `production-entry-forms.spec.ts`: blur validation, the summary link focusing its field, Ctrl+S draft, Esc "Discard changes?", pasting 3 rows, Enter on the last cell adding a row, and axe.
  - Locators updated in the `production-ux-forms`, `-commercial`, `-sales-orders`, `-accounts-docs`, `-jobs`, `-purchase-orders` and `-masters` specs.
- **Screenshots** (quotation editor desktop + 390px, error summary, finance dialog, master form) were reviewed and not committed.
- Checks (2026-12-14, PW_PORT_BASE=4300): format:check, lint, typecheck clean; unit 66 files / 414 tests passed; build OK; e2e 292 passed, 2 skipped (existing mobile-only skips), 0 failed (7.3m); EXIT 0.
- **Next gate:** owner UX review of the entry screens; then UX-008-B. Ask for the matching AENIX ledger/continuity entry for UX-008-A.

### 2026-12-14 — UX-008-B: entry screens, step 1 (branch `feature/entry-fb`, merged with UX-008-A on `release/entry-step1`)

- Based on `main` (`c8ab6d4`). SHAs are in the commits that carry this entry. No new endpoints, DTO fields or permission codes. On `release/entry-step1` it sits on top of UX-008-A (`83f2de7`).
- **Merge with UX-008-A** (`release/entry-step1`):
  - The quotation and sales-order editors keep A's field names, validation, error summary, keyboard footer and spreadsheet lines. They add B's `CustomerPick`, smart defaults, numbered sections and the validity chips. "Valid until" starts empty, so it is now a validation rule ("Choose how long the quotation is valid").
  - B's screens use A's layout: enquiry new/edit, contract new/from-quotation/edit and project new/edit.
    - Labels sit above fields on the `.form-grid` 2-column grid. The primary choice (customer, quotation, subject, contract/project name) takes the full row.
    - "(optional)" is shown and there are no asterisks.
    - A's `FormFooter` gives Ctrl+S, Ctrl+Enter and Esc with "Discard changes?". The forms use `useDirty`.
    - Validation uses `useFormValidation`, with the error summary and per-field messages. The old single-message alerts were removed.
  - `FormExtras`:
    - `DateField` and `ReadOnlyField` pass `name`, `optional` and `inactive`.
    - `MoreDetails` lays its fields on the form grid.
    - `Segmented` takes the field-column width. No label-left classes remain.
  - The enquiry "Services requested" grid has column minimum widths: Service 13rem, What is needed 12rem, Quantity 6.5rem, Unit 9rem and Needed on 10rem. These come from the new `minWidth` on `GridCol`/`ItemColumn` and the `LineGrid` table minimum width. Below that the grid scrolls sideways inside its card. Grid pickers say "Search…" instead of the truncated "Type to search…".
- Standard document layout (numbered sections, sticky `FormFooter`) on the screens that still used the old style:
  - The new enquiry form (`/crm/enquiries/new`) is in the new layout. Its sections are 1 Customer (an "Existing customer / New prospect" segmented switch), 2 Details, 3 Services requested, 4 Follow-up, plus a collapsed "More details" (source, enquiry type, branch). Enquiries have no draft status, so the footer has a single "Save enquiry".
  - Enquiry edit is now a page (`/crm/enquiries/$id/edit`, `PUT /enquiries/{id}`, UpdateEnquiryRequest; owner and branch kept).
  - Contract new, contract from a quotation and draft edit are now one page (`/crm/contracts/new[?from=quotation]`, `/crm/contracts/$id/edit`), with the same three calls as before. `ContractHeaderDialog` was removed.
  - Project new and edit are now a page (`/crm/projects/new`, `/crm/projects/$id/edit`, Create/UpdateCustomerProjectRequest), replacing the generated dialog. The estimated cost is shown only with `project.cost_manage`, as before. The contract list is filtered to the chosen customer.
  - List-row Edit links point at the edit pages. Old `?edit=true` links redirect to them, or are dropped when the user may not edit.
- The quotation and sales-order editors now use the same numbered sections. New shared helpers are in `src/shared/ui/FormExtras.tsx`: `NumberedSection`, `MoreDetails`, `Segmented`, `DateField` with preset chips and `ReadOnlyField`.
- Smart defaults (`entry-defaults.ts`):
  - Payment terms come from `CustomerDto.paymentTermsDays`, falling back to `creditDays`.
  - The primary contact is prefilled.
  - The sales order prefills the default billing address (`addressType = Billing`).
  - The document currency comes from `CompanyDto.currencyCode`, with the earlier AED as fallback.
  - "Valid until" starts empty, with 7/15/30-day chips, because no validity setting exists.
  - The last branch chosen on an enquiry is remembered per user (localStorage, id only, try/catch).
  - Gaps are recorded as API-ISS-030.
- `CustomerPick` (enquiry, quotation, sales order, contract and project) shows code · name with a detail line (city, country, credit days). The user can choose "+ Create new customer", which opens the existing customer `MasterForm` in a dialog and selects the new customer once it is saved. The Combobox gained an optional `action` entry and now opens upwards near the bottom of the window. `MasterForm` gained an optional `onCreated`.
- Tests:
  - New unit test `entry-defaults.test.ts`.
  - New e2e spec `production-entry-screens.spec.ts`. It covers the enquiry prospect switch, save and branch memory; the quotation customer prefill and company currency; the validity chips; "+ Create new customer"; and contract and project header editing on their pages. Axe is clean on each.
  - Updated `production-commercial`, `production-contracts`, `production-ux-forms` and `production-line-edit` specs.
- Checks on `feature/entry-fb` alone (2026-12-14, PW_PORT_BASE=4310): unit 64 files / 387 tests passed; e2e 289 passed, 2 skipped; EXIT 0.
- Checks after the merge on `release/entry-step1` (2026-12-14, PW_PORT_BASE=4310): format:check, lint and typecheck clean; unit 67 files / 419 tests passed; build OK; e2e 297 passed, 2 skipped (existing mobile-only skips), 0 failed (7.6m); EXIT 0. A new e2e test covers the enquiry's labels above fields, the error summary, the Unit column width and the sideways scroll on a phone. `production-entry-forms` now expects 5 problems, because "Valid until" is empty, and picks a validity chip before Ctrl+S.
- Screenshots after the merge, desktop 1280 and 390px at 2×: enquiry new, quotation new with a customer, the error summary, contract edit and project new. They were reviewed against the form consistency rules and not committed.
- Next gate: owner UX review (screenshots at 1280 and 390px). Merged with UX-008-A on `release/entry-step1`; owner review of that branch, then a PR to `main`. Ask for the matching AENIX ledger/continuity entry for UX-008-B.

### 2026-12-16 — NAV-001: Masters in the sidebar; Settings kept in the side menu (branch `feat/masters-menu`)

- Owner feedback: "where is masters … all master not visible" and "keep setting in side menu".
- New `/data` page (AllMastersPage): every master the user may view (64 registry masters + customer categories),
  grouped by area, with a filter box. The sidebar gets a **Masters** item, shown only to users holding any master
  view code; the old `/masters` address redirects there.
- Settings is a side-menu item in the live build too (bottom of the sidebar) and stays highlighted on settings
  sub-screens; the top-bar gear was removed as a duplicate (Settings stays in the profile menu).
- Login from phones (owner report, same day): the CSRF/session cookies are third-party on `tsforcetech.github.io`
  and iOS browsers drop them. Fix needs the app on a `flowb.io` address (DNS + backend CORS); awaiting owner choice.
- Next gate: owner check of the Masters page; ask for the matching AENIX ledger entry.

### 2026-12-17 — COST-001: internal cost & margin on quotation and sales-order lines (branch `feat/line-margin`)

- Owner meeting: "how have we given cost in quotation, sales order …" and "select vendor line-wise".
- Each line shows estimated cost, the vendor it comes from, margin and margin % (red when a loss); an internal
  panel under the totals shows the document's estimated cost and margin ("internal, not printed", show/hide
  remembered per browser). Source: lowest active buying rate for the same service, unit and currency on the
  document date, else the service's standard cost. Display only — nothing is sent to the server or printed.
  Shown only to users with `pricing.buying_rate.view`.
- Saving the vendor and cost per line needs backend fields: handoff addendum BE-129…BE-132.
- Checks on `feat/line-margin` (2026-12-17, PW_PORT_BASE=4621): format:check, lint, typecheck clean; unit 69 files /
  429 tests passed; build OK; e2e 299 passed, 2 skipped, 1 failed (the new cost test saved without customer and
  validity). Test fixed; `production-entry-screens` re-run 7/7 passed. CI re-runs the full suite.
- Next gate: owner check; backend BE-129/BE-130; ask for the matching AENIX ledger entry.

### 2026-12-17 — UX-009: entry dialogs as a side drawer (branch `feat/side-drawer`)

- Owner: "instead of this popup keep a side drawer so the screen height is full, easy entry"; "keep size to 60%".
- `Dialog` sizes md/lg/xl now open as a full-height drawer from the right: 60% of the width on desktop, 80% on a
  tablet, full width on a phone. The form's save bar stays pinned at the bottom. Small (sm) confirmations stay centred.
  The change applies to every entry popup (about 75 screens) through the one shared component.
- Fix: the collapsed rail's module flyout (e.g. Sales) was drawn under the page table. The sidebar now sits on its
  own layer (`z-30`).
- New e2e `production-drawer` (drawer position and size, save bar in view; flyout on top). The drawer slides in
  without a fade, so axe contrast checks never see half-transparent text.
- Handoff addendum (c): BE-143 default vendor on the service master (not in the contract).
- Checks (PW_PORT_BASE=4811): format, lint, typecheck clean; unit 423 passed; build OK; e2e 298 passed, 2 skipped,
  2 failed (the new drawer test measured mid-slide; one axe check caught the fade). Both fixed and re-run: 8/8 passed.
- Next gate: owner check on live; backend BE-143; ask for the matching AENIX ledger entry.

### 2026-12-17 — QUOTE-FAST: a storage quotation in seconds (branch `feat/quote-fast`)

- Owner: "within seconds we need to give one quotation … easy interface." Base: `feat/line-margin`, merged with main
  (COST-001, UX-009 side drawer).
- One price box per line (quotation and sales order): the agreed rate fills it; with no agreed rate the service's
  standard selling price fills it at once (`StandardServicePrice`). Typing over makes it manual with an optional reason
  (a default "Edited from rate …" is sent). "Price later" / "Price now" sit under the box. No pricing-mode select.
- Cost & margin: the unit cost is an editable box per line (prefilled from the lowest vendor rate, else the standard
  cost); margin and the panel follow it live. Internal estimate, not saved (BE-130); still gated by
  `pricing.buying_rate.view`; no cost or margin in any request body (e2e).
- Proposal section on the new quotation: "Start from" templates (ambient, chiller, dry CBM, bulk sq ft, blank) fill
  requirements, facility, scope, conditions, documents, terms and the standard lines (services matched by name; the
  rest listed as "Not in your services"). Collapsible one-line summaries; character counters; save blocked over
  2,000 characters. Saved as text in `remarks` / `commercialTerms` (`proposal-format.ts`) until BE-133…BE-140; the
  detail page shows the sections. API-ISS-031.
- Fix: Ctrl+S / Ctrl+Enter were blocked while focus sat on an open section's show/hide toggle (`data-disclosure`).
- Discounts: not built — no contract field (BE-144); never faked through the unit price.
- Checks (2026-12-17, PW_PORT_BASE=4711, on the commit after merge `d10a274`): format:check, lint, typecheck clean;
  unit 71 files / 447 tests passed; build OK; e2e 308 passed, 2 skipped, 0 failed.
- Next gate: owner check; backend BE-130, BE-133…BE-140, BE-144 and the manual-over-agreed-rate rule
  (API-ISS-031 item 4); ask for the matching AENIX ledger entry.

### 2026-12-17 — DISC-001: discounts, service defaults on lines, package edit (branch `feat/discounts`)

- Owner: "how do we mention discounts in quotation and all screens … keep industry standards"; "not only package, on
  all quotations they can give a discount"; "if I select a service anywhere, auto-load the default cost and pricing";
  "why is edit not available here" (service packages).
- Invoices (sales and purchase): the line Discount takes an amount or "10%". The percentage is worked out from
  quantity × rate when the cell is left; only `discountAmount` is sent.
- Invoices: picking a service fills the line's description, unit and VAT (when empty) and the rate. Sales invoices
  use `standardSellingPrice`; purchase invoices use `standardCost`, which the server only returns with
  `master.service.cost_view`. Every value stays editable.
- Quotation "Add package": discount as % or amount (both fields of `AddQuotationPackageRequest`).
- Service packages: a pencil on each active row opens the package straight in its edit form (new version with
  reason).
- Handoff addendum (d) BE-144…BE-152: line discount on quotation, sales-order and contract lines (P0); fix the
  package discount, which is stored but not returned or deducted (P0); document discount; carry-through to the
  invoice (P0); discount limits and approval; VAT on net (accountant sign-off); print; customer default discount;
  credit-note discounts. The frontend does not fake a line discount by lowering the unit price.
- Checks (PW_PORT_BASE=4911): format, lint, typecheck clean; unit 70 files / 431 tests passed; build OK; e2e 302
  passed, 2 skipped, 0 failed; EXIT 0.
- Next gate: backend BE-144/145/147; quotation and sales-order discount UI once published; ask for the matching
  AENIX ledger entry.

### 2026-12-18 — DOC-WHF-001 warehouse, stock-keeping and finance gap study (handoff addendum g)

- Instruction: the owner shared the packing list, operation (stock) tracker, finance tracker and a multi-site storage
  invoice support, and asked for a complete backend handoff: three unit levels, production date, origin, SOH and
  comparison, finance tracking, vendor details, quotation points and an easy quote screen.
- Branch `docs/warehouse-finance`: new `docs/integration/WAREHOUSE-FINANCE-GAP-2026-12-18.md`; addendum (g)
  BE-168 … BE-199 in `BACKEND-HANDOFF-FINAL-2026-12-14.md`; next gate updated. Docs only; no customer data in the repo.
- Next gate: backend P0 items BE-168/169/171/172/178/182/185/187/188/193/199; frontend next package: SOH and
  movement screens and the item form on today's contract. Ask for the matching AENIX ledger entry.

### 2026-12-18 — WH-ITEM-SOH items with three pack levels and stock on hand

- Instruction: the owner asked to build the stock-on-hand and item screens now (after the warehouse gap study, addendum g).
- Branch `feat/items-soh`:
  - `/ops/warehouse/items`: items per stock-owning customer with pack levels (base → case → pallet), barcode, origin,
    HS code, tracking and on-hand; "New item" drawer saves the product (`POST /operations/warehouse/masters/products`)
    and each pack level as a direct conversion to the base unit (`POST /master/uom-conversions`), because the server
    converts with one direct conversion (`ConvertToBaseUomAsync`); item drawer shows levels, adds a level and lists stock.
  - `/ops/warehouse/stock`: stock on hand by item or by batch in "12 PLT + 35 CTN + 4 PCS", pallets, reserved, free,
    not usable, nearest expiry with 30-day warning; filters customer, warehouse, expiry window, condition; export.
  - Menu entries under Operations; links from the Warehouse stock tab and setup panel.
  - Pallet/case split is display only (`packs.ts`); the server keeps the base unit until BE-168/BE-169. Production date
    and origin per batch wait for BE-171/BE-172.
- Next gate: owner review on live; backend BE-168…BE-173 to replace the client-side split and add batch attributes.

### 2026-12-19 — QUICK-QUOTE, enquiry board, compact empty sections (branch `feat/quick-quote`)

- **Quick quote** `/crm/quotations/quick` (OP003.01, `commercial.quotation.manage`). One screen:
  1. customer, with contact and payment terms filled in;
  2. type cards (the five templates);
  3. volume with its unit, period chips and validity chips (7 / 15 / 30 days);
  4. priced lines with cost and margin.
  - Sticky footer shows the total, the monthly storage estimate (per-day rate × volume × 30) and "Save" / "Save and submit".
  - Same request as the full editor: one `POST /commercial/quotations` with the lines inline, the proposal as text in `remarks` / `commercialTerms`, then optional submit.
  - After saving: Print / PDF (server QUOTATION document), Open quotation, New quick quote.
  - Entry points: a "Quick quote" button on the quotations list and Sales → Quick quote in the menu.
- **Enquiry stage board as a Kanban** (`EnquiryBoard.tsx`):
  - pipelines are tabs on top, and the default pipeline opens on its own (no "choose a pipeline" screen);
  - dragging a card moves it with `POST /enquiries/{id}/stage-transition`; Won and Lost open the Move stage form first;
  - one click on a card opens the enquiry; each card has a keyboard Move button.
- **DataTable**: an empty table inside a page section is now one dashed line (title, short hint, optional action), not column headers over a blank area. Enquiry services, activities and stage history have hints.
- **Not possible from the frontend:** quotation and sales-order PDFs in the company proposal design. `EnterprisePdfRenderer.cs` is a fixed hand-drawn layout and has no template body. Next package: a browser print view in that design, plus a backend item for the renderer.
- Tests: new `production-quick-quote.spec.ts` (2 tests). Full gate result recorded in the PR.

### 2026-12-19 — PRINT-BRAND: quotation and sales-order printouts in the company design (branch `feat/proposal-print`)

- "Print / PDF" is now the visible Print button on the quotation and sales-order pages (`branded-print-hook.ts`, `branded-print.ts`, `usePrintExport({ primaryAction })`). The server document moves to the button's menu as "Print (system layout)…", so the header still has at most four visible buttons. It opens the document in a new tab and starts printing; "Save as PDF" in the print dialog gives the file.
- The layout follows the owner's Storage Proposal PDFs:
  - logo (`CompanyDto.logoUrl`, https or same-site only) and company block, repeated on every page;
  - Issue Date (14-Dec-2026 style), red underlined title, "Prepared For" box with the customer and the reference (number, revision, valid until);
  - red numbered sections; Inclusions / Exclusions table; commercial table with a red header; minimum billing, invoice date and payment terms;
  - required documents, general terms, notes, customer acceptance with two signature blocks;
  - "Confidential — for the addressee only" footer.
- Quotations with proposal sections print as STORAGE PROPOSAL (rates table without quantities, as in the owner's PDFs). Other quotations print as QUOTATION with quantities, amounts and the total.
- Sales orders print as SALES ORDER: order details, services ordered with quantities and total, notes, acceptance.
- All text is escaped, and only data already on the record is printed. Users without document permissions also get it: it prints only what the page already shows.
- Backend: BE-200 (addendum h) asks for the same design in the server renderer, so that copies are archived and numbered.
- Tests: `branded-print.test.ts` (4 tests); `production-branded-print.spec.ts` (1 test); `production-print.spec.ts` updated for the new menu.

### 2026-12-19 — PRINT-BRAND follow-up: page numbers and 5% VAT (branch `feat/print-page-vat`)

- "Page x of y" at the bottom right of every printed page, using a CSS `@page` margin box. Chrome and Edge print it. Other browsers need "Headers and footers" turned on in their print settings.
- The rates line now reads "exclusive of 5% VAT", and the total row "excluding 5% VAT", as the owner asked. This is printed text only: no VAT is calculated. Taking the rate from the VAT master instead of the text is part of BE-200.
- The list row Print icon on Quotations and Sales orders now opens the company-design printout as well (`useBrandedRowPrint`).
  - The tab opens inside the click, then the record is read with the detail GET and written into it.
  - The system layout stays on the record's Print menu, and `production-print.spec.ts` tests the server dialog from there.
  - Lists of other document types are unchanged.

### 2026-12-19 — PRINT-BRAND: Aenix logo on printouts (branch `feat/print-logo`)

- Company-design printouts (quotation, storage proposal, sales order) show the Aenix logo with the tagline, taken from the owner's proposal PDF (`src/assets/aenix-logo-print.png`, 14 KB, inlined so the print tab needs no network). The company record's `logoUrl` is used instead when it is set.
- "Print this page" (every other screen) shows the same logo in its print-only header.
- Rates in tables with quantities and amounts print with two decimals.
- Sales-order printout checked against the design: order details, services ordered with total, notes, acceptance, page x of y.
- The server "system layout" PDF cannot show a logo: `EnterprisePdfRenderer` draws no images. This is covered by BE-200 (addendum h).

### 2026-12-19 — Menu: one Quotations entry (branch `fix/menu-quick-quote`)

- The owner found two menu items confusing, so "Quick quote" is removed from the Sales menu. Quick quote is opened from the "Quick quote" button on the Quotations list; the route `/crm/quotations/quick` is unchanged.
- Gate on ff9e2e9: unit 74 files / 460 passed; e2e 313 passed, 2 skipped (8.5m).

### 2026-12-19 — Quotation lines: direct price entry when there is no agreed rate (branch `fix/quote-direct-price`)

- The owner noted most services have no approved rate yet, and the "manual price" reason box made typing a price look like an exception. Now, when a line has no agreed rate and no standard price, the price is simply typed: the hint reads "No agreed rate — type the price for this quotation." and, once typed, "Price entered for this quotation". No reason box appears.
- The reason box still appears only when a typed price overrides an agreed rate or the standard price. The contract is unchanged: the line is still sent as `rateSourceType: Manual` with the default reason "Price entered by hand" (the server requires a reason); the `manual_price` permission still applies.
- New e2e: `production-quote-fast` "with no agreed rate and no standard price the price is simply typed — no reason box".
- Next gate: merge after CI; backend ledger entry requested for both entries above.

### 2026-12-19 — Small forms open as a centred popup (branch `fix/small-dialogs`)

- The owner found short forms (e.g. "Deactivate X" with only "Reason (optional)") odd as a 60% side drawer. `Dialog` now measures a md dialog when it opens: with 3 fields or fewer and no table it is a small centred popup; longer entry forms stay as the side drawer. `sm` dialogs stay centred; an explicit `variant` always wins.
- e2e: `production-row-actions` asserts the generic master Deactivate dialog is centred and not a drawer; `production-drawer` still asserts "New service" is a drawer.
- Next gate: merge after CI; backend ledger entry requested.

### 2026-12-19 — More action forms as small popups (branch `fix/small-dialogs-2`)

- Owner asked for Move stage and all similar action forms to be small popups. The `Dialog` threshold for a centred popup is raised from 3 to 6 fields (md dialogs, no table): follow-up, complete activity, convert to quotation, cancel/approve/reject and similar now open centred. Long entry forms (e.g. New service) stay as the side drawer.
- e2e: `production-commercial` asserts Move stage and Schedule follow-up are not drawers; `production-drawer` still asserts New service is a drawer.
- Next gate: merge after CI; backend ledger entry requested.

### 2026-12-21 — DELTA-1221 step A: contract synced to backend 5d7d4cf (branch `feat/delta-1221-contract`)

- Backend Dec-21 delta (13 packages, V000056) received: `FE-BE-HANDOFF-DELTA-2026-12-21.md`, `FE-TEST-DELTA-2026-12-21.md`, `docs/handoff/FRONTEND-DEVELOPMENT-2026-12-21/` at AENIX cfa4c21.
- D01 (runtime) checked 2026-12-21 06:44 UTC: `/health/live` Healthy; `/health/ready` Ready (Migrations=56, Worker Active=1); `/api/v1/meta/version` commit `5d7d4cfc43055762ce4aef7c2b01e79d0dc94186`, contract 1.0.0-p12-002 — matches the candidate.
- `contracts/openapi/openapi-v1.json` replaced with the canonical file at 5d7d4cf (git blob 5c9b78cf); `src/shared/contract/schemas.json` regenerated (1,201 schemas). Typecheck clean.
- `quote-lines.test.ts`: the line body is now checked as a subset of the contract (all required fields sent, no unknown keys); new optional fields (discounts, cost, vendor, charge kind) are omitted so the server keeps them.
- Next: per-BE-ID inventory (Already integrated / Needs correction / Not integrated / Blocked) and PRs in the handoff order A–D.

### 2026-12-21 — DELTA-1221 BE-153: agreed rate is fixed on quotation lines (branch `fix/agreed-rate-locked`)

- Backend 5d7d4cf (`CommercialService.ResolveAndValidateLinePricingAsync`) rejects a Manual price with 400 when the customer has an agreed selling rate (negotiated or price list) unless an approved `pricingOverrideAuditId` is attached. The frontend typed over agreed rates and sent Manual with an auto reason, which now fails.
- Price box on quotation / quick quote / sales-order lines: an agreed rate is read-only (title explains the override); the service's standard price and "no agreed rate" lines stay directly typable (Manual + default reason, still accepted). The line dialog refuses Manual when a rate was found. Line checks block a manual price over an agreed rate with an explanation.
- Next (BE-153 PR-B): override request → approve → apply on a saved quotation (`POST /pricing/overrides`, `/approve`, `/reject`, line PUT with `rateSourceType` Override).
- e2e: `production-quote-fast` (agreed rate read-only; standard price typed over), `production-commercial` (line 2 uses a service without an agreed rate), `production-entry-screens` (cost & margin test without an agreed rate); mock `noAgreedRate` list.
- Generated forms (master, ops and contract forms) hide optional record-reference fields the delta added without a picker (e.g. "Customer project" on rate cards), via `isOrphanReference` in `src/shared/contract/schema.ts`. The saved value still round-trips on edit. Pickers come with the matching BE packages (BE-186 project/site, BE-129 vendor, BE-158 bank, BE-156/157 contact/branch).

### 2026-12-21 — DELTA-1221 quick fixes (branch `fix/delta-quick-fixes`)

- BE-018: user edit — blank phone now keeps the saved number (server keeps an omitted/null phone); the contract's "Clear phone number" box removes it. Dialog text updated.
- BE-009: POD print uses the POD record id and is offered only once the POD is verified; POD removed from the release-order print menu (the server returns 404 for a release-order id, 409 when not verified).
- BE-160: "Tax invoice" print is offered only for posted invoices with tax (the server also checks the TRN).
- BE-006: customer refunds follow segregation of duties (the preparer cannot approve; server 409).
- BE-007: services can be edited without cost rights; cost fields stay hidden and the server keeps them. The "Editing is limited" notice is removed.
- BE-005: fuel types / maintenance types no longer force the optional class/unit fields.
- BE-169 (stock on hand) moves to the warehouse batch: `/stock/available` has no server quantities; the page needs `/stock/balances` or `/stock/lots`.
- e2e updated: production-parties (service edit without cost rights), production-accounts-d (customer refund preparer cannot approve).

### 2026-12-21 — DELTA-1221 platform / workbench (branch `feat/delta-platform`, base e6934a2)

- BE-008 invitations, BE-071 document email deliveries, BE-087 notification deliveries share one reading of delivery outcomes (`src/features/notifications/delivery-state.ts`): Queued ≠ Accepted by provider ≠ Delivered ≠ Outcome unknown; retry/resend only where the server allows it, never for an ambiguous outcome. 409s on retry/run are explained (`PostConfirm`).
- BE-010/052/053: server-paged preparations (browser-kept list no longer shown), preparation lines/warnings/linked invoices, paged history with linked invoices, billing exception assign/resolve, read-only billing-ledger panel on sales order, contract and job.
- BE-039: new central exceptions register `/ops/exceptions` (one menu line, one route line, one live-route entry). Assign only — the contract has no resolve for this register.
- BE-011 hard-close open-controls check; BE-014 dashboard `isDefault`; BE-017 incomplete services list.
- BE-075: typed report filters from `filterMetadata`; "Open record" by resourceType/resourceId.
- BE-086/088: automation "System events" (outbox) with retry; "Kinds of work" (handler catalogue); Run now idempotency key and duplicate-run 409 message. No automation was run against live.
- e2e: `production-delta-platform` (7 tests) with mocks in `tests/e2e/mocks/platform.ts`.
- Not covered by e2e (unit tests only): BE-014, BE-017, BE-011, BE-075 runner, BE-071 document page, BE-053 ledger panel on SO/contract/job.
- Next gate: lead merge + full e2e; retest D02/D08/D09/D11/D12/D13 on Development; backend ledger entry requested.

### 2026-12-21 — DELTA-1221 commercial pricing (branch `feat/delta-pricing`, base e6934a2)

- BE-153: "Request a different price" on saved agreed-rate quotation lines (POST `/pricing/overrides`, Selling, quotation id, rate card/line/version), override status on the line (GET `/pricing/overrides?sourceDocumentType=Quotation&sourceDocumentId=`), new **Price overrides** page (`/pricing/overrides`, menu Items & pricing; approve/reject with reason, `pricing.override.approve`; 409 shown as returned), "Apply approved price" (line PUT `rateSourceType` Override + `pricingOverrideAuditId`, price = proposed rate). The backend has no self-approval rule; the page only marks "Requested by you".
- Line PUT now sends back the discount, planned vendor and visible cost: `UpdateQuotationLineAsync` clears them when omitted (`keptLineFields`).
- BE-144/145/146/147/151: line discount (type/value) and confirmed customer default discount in the line dialog; discount on the whole quotation; server totals block (sub total, line/document discount, net before VAT, VAT, total) on quotation, sales order and contract; `hasUnresolvedVat` badge; carried-forward discounts read-only on SO, contract and invoice lines.
- BE-129–132/143: planned vendor and saved estimated cost (vendor rate via buying lookup, standard cost, typed cost with reason for cost managers) in the quotation line dialog; server cost/profit/margin only when `costVisible` is true; service default vendor picker.
- BE-186: project/site pickers on selling rate cards and lines (scope shown); quotation line dialog sends project/site to select-rate and saves them on the line.
- BE-150: Print dialog "Net prices only" → `showNetPricesOnly`.
- Not done: document discount editing on SO/contract (display only); the new-quotation/quick-quote editors still show the unsaved client cost estimate; company-design (branded) printout totals untouched (proposal agent's area).
- Tests: unit `price-override`, `discounts`, `line-cost-save`, `print-choice`; e2e `production-delta-pricing` (8) + net-prices step in `production-print`; mocks in `tests/e2e/mocks/pricing.ts`.
- Next gate: lead's full e2e run; AENIX ledger/continuity entry requested; live retest D21/D22/D27/D30.

### 2026-12-22 — DELTA-1221 finance (branch `feat/delta-finance`, base e6934a2)

- BE-155/156/157/158/164: sales invoice form (create + draft edit) sends service period (header and lines), customer contact, issuing branch, remittance bank (masked, approved / currency / branch filtered) and customer project; emptied values send the contract's `clear…` flags (project has none). Detail page reads back the server snapshots (bank number masked). `src/features/finance/invoice-extras.ts`, `InvoiceExtraFields.tsx`.
- BE-158: Remittance accounts page (`/finance/remittance-accounts`, `finance.funding_account.manage`); full details only inside the editor, never cached.
- BE-159: plain messages for `UnsafeAnnexureArtifact` / `ArtifactUnavailable`; "Create sales invoice" on a reserved customer billing preparation (`POST /sales-invoices/from-billing`).
- BE-006: customer credit notes (create from a posted invoice, submit, independent approve, detail, print); credit notes in the sales invoice register open their own page. No posting (FIN-001).
- BE-002: PO VAT code from VAT rates, mixed-code check. BE-019: contra FX override gated by `finance.fx_override`; reason readbacks. BE-058: server reconciliation list with Resume; imported statements list and statement page.
- Checks: format, lint, typecheck clean; unit 75 files / 469 tests passed; e2e `production-delta-finance` + `production-accounts-d` 24 passed; earlier run of accounts-docs / accounts / billing / portals / purchase-orders / line-edit passed (accounts-d bank test then fixed by a sessions list in the mock).
- Next gate: lead runs the full e2e suite and live retest D-xx; AENIX ledger entry requested.

### 2026-12-21 — DELTA-1221 warehouse operations (branch `feat/delta-wh-ops`, base `e6934a2`)

- BE-045: eight server-paged warehouse document lists (`/ops/warehouse/documents/$kind`, also the Warehouse → Documents tab); the browser-local recent list (`recent.ts`) is removed. Status filter offers the values the server returned (no published status list).
- BE-047: GRN verification history; discrepancy category pickers from `GET /discrepancy-categories`. BE-178: receiving exceptions on the GRN (one batch idempotency key + per-line client keys kept across retries; 409 offers "Send as a new submission"), exception → service mappings in Setup, "Create charge" only after a confirm step. BE-179/183: damage report and period stock statement (ops + customer portal, server XLSX/CSV export). BE-180/181: dispatch driver/phone/delivery note/release status; export packing list documents. BE-182: vendor/customer stock statement import types, reconciliation list/detail, three-way, create stock count. BE-185: multi-site storage page (Preview = `persistRun:false`, then Save for review, then Confirm with fingerprint), annexure, vendor daily pallet import; the single-site screen stays and is labelled. BE-042: job warehouse context lists documents.
- Tests: unit `delta-api.test.ts`; e2e `production-delta-wh-ops` (10 tests, mocks in `tests/e2e/mocks/wh-ops.ts`).
- Not done: dispatch line measurements (BE-177 agent), POD print id (BE-009), exception photo upload.
- Next gate: lead review/PR; backend ledger entry requested.

### 2026-12-21 — DELTA-1221 warehouse products and stock (branch `feat/delta-wh-stock`, BE-168..177, BE-184)

- Items: pack levels come from `ProductMaster.packLevels` and are saved in the same POST/PUT (`ProductPackLevelInput[]`); the old per-level `POST /master/uom-conversions` calls and the browser pack maths (`packs.ts`, `stock-data.ts`) are removed. Edit item (PUT with `concurrencyStamp`, 409 shown) and Deactivate (stamp + reason). Extended fields (BE-170) and per-level weights/size/CBM (BE-177).
- Stock on hand reads `GET /stock/balances` and shows the server `displayQuantity` / `palletEquivalent`; totals across several stock lines are shown in the base unit (pallet equivalents are summed, never recomputed).
- New pages (permission-gated menu + route entries, `stock_inquiry`): Lots & expiry (`/stock/lots`, receipt provenance, near-expiry `expiringWithinDays`), Pallets (`/pallets`, register needs `inbound_receive`), Stock ageing (`/stock/ageing`), Shelf-life rules (`/masters/shelf-life-settings`, edit `master_manage`, approve `master_approve`).
- Lines: production dates, origin/HS overrides, pallet and container references, measured weights/CBM with override reason on PL / GRN / verify / outbound; GRN delivery details (BE-176) on the form and detail page; verify can split a line into pallets (sum must equal counted).
- Backend gap to raise: `operations.warehouse.master_manage`, `master_approve` and `inbound_receive` are checked by WarehouseEndpoints.cs but are not seeded by any migration up to V000056, so nobody can register pallets or change shelf-life rules until they are granted.
- Tests: unit `stock-logic.test.ts`; e2e `production-delta-wh-stock` (7 tests) with mock handlers in `tests/e2e/mocks/wh-stock.ts`; `production-items-soh` removed (superseded).
- Next gate: lead runs the full e2e suite and merges; backend ledger entry requested; live retest D14–D18, D22.

### 2026-12-22 — DELTA-1221 quotation proposal and templates (branch `feat/delta-proposal`, BE-199, 133–142)

- Structured proposal: the editor, quick quote and a new "Edit proposal" page save `proposalDetails`, ordered `commercialTermClauses`, `requiredDocuments` (customer requirements + document types from the master), `warehouseId` and `remittanceBankAccountId`; the 2,000-character limit is gone. Older quotations are read back from their free text (`fromText` fallback) and replaced on save (`clear*` flags, `remarks` emptied).
- Quick quote and editor save in one POST with `templateId`, lines (with `chargeKind` / `rateDisplayText`) and template packages. "Duplicate quotation" (`POST …/duplicate`), acceptance signatory (name, position, date) and "Save as template" on the quotation.
- Server quotation templates replace the four built-in ones; new Settings page `/crm/quotation-templates` (list, create, edit, activate/deactivate; `commercial.config.view/manage`).
- Remittance bank: masked list only (`finance.funding_account.select`, Bank accounts only). Quotation and sales-order printouts render the structured sections, masked bank, documents, numbered clauses and signatory.
- Partial: BE-136 charge kind is not editable on already-saved lines (line pricing is another package).
- e2e: new `production-delta-proposal` (4) + mock `tests/e2e/mocks/proposal.ts`; `production-quote-fast`, `production-quick-quote`, `production-branded-print`, `production-line-edit` updated for server templates.
- Next gate: review/merge after CI; backend ledger entry requested.

### DELTA-1221 C — combined delta release (2026-12-22)

Six packages (pricing, proposal, finance, warehouse stock, warehouse operations, platform) built in parallel on `e6934a2` and merged into `feat/delta-all` on top of `4e33829` (PR 72). Full gate on the combined tree: format, lint, typecheck clean; Vitest 85 files / 530 tests passed; build OK; Playwright 357 passed, 2 skipped (9.9m). Still open: BE-136 charge kind on saved lines (partial); backend asks recorded in the data-reset/permissions request (missing `operations.warehouse.master_manage` / `master_approve` / `inbound_receive`, override self-approval, exceptions resolve endpoint). Next gate: D01–D40 retest on Development; AENIX ledger/continuity entry requested.

## HELP-001 — in-app help guide (2026-12-23)

- Top-bar "?" button on every staff screen opens help for that screen (where, what, steps, permission); full searchable guide at `/help` (account menu → Help guide). Static text only, no API calls; registered in `live.ts`.
- Content: `src/features/help/help-content.ts`; route → screen map `help-routes.ts` (longest prefix; `/data/*` falls back to Masters). Unit tests check every mapped name exists.
- Finding: `UpdateEnquiryRequest` has no `pipelineId` — an enquiry saved without a pipeline can never get one. Backend request raised; frontend adds a Pipeline field to Edit once the contract has it.
- Gate: format, lint, typecheck clean; Vitest 86 files / 533 tests; build OK; Playwright 357 passed, 2 skipped.

## GAP-B — finance read-only and cheque steps (2026-12-25)

- Branch `feat/gap-fin` from `main` `2f20001`. Bound to AENIX `openapi-latest` (API `1.0.0-p12-002`); permission codes taken from the endpoint source on AENIX `main` `e1c9d4b` (the OpenAPI document names none).
- Financial reports: new tabs Collections (`GET /accounts/reports/customer-collections`, `finance.collection.view`), Advance balances (`/reports/advance-balances`, `finance.advance.view`), Realised FX (`/reports/realized-fx`, `finance.collection.view`), Unbilled & deferred (`/revenue-recognition/unbilled` and `/deferred`, `finance.revenue.review`). The Reconciliations tab adds AR & revenue and customer settlement controls (`finance.reconciliation.view`) and the AP settlement control (`finance.ap_settlement.view`).
- VAT: Tax facts section (`/tax/sales-facts`, `/tax/purchase-facts`, `finance.tax.review`) with side, tax period and party filters.
- Pro-forma: "New pro-forma" on Sales invoices (`POST /accounts/pro-forma`, `finance.proforma.manage`) and a detail page `/finance/pro-forma/$id` (`GET`, `finance.sales_invoice.view`). No list endpoint exists, so pro-formas are reached from the create flow.
- Cheques: Move custody and Present to bank on received cheques (`finance.pdc.custody`, `finance.pdc.present`); Hand over and Mark presented on issued cheques (`finance.issued_pdc.handover`, `finance.issued_pdc.present`). The backend services only change status and add an event (no journal), checked in `ReceivedChequeService` / `IssuedChequeService` on AENIX `main`.
- Not wired (FIN-001: they post, recognise revenue or create an invoice): cheque clear / bounce / replace / cancel, `pro-forma/{id}/convert`, `revenue-recognition/recognize`, `revenue-recognition/deferred/earn`.
- Tests: unit `gap-b-api.test.ts`; e2e `production-gap-finance` (6 tests incl. axe) with mocks in `tests/e2e/mocks/finance-gap.ts`; help entries updated (Invoices, Cheques, VAT, Financial reports).
- Next gate: lead review and PR; accountant review of the report labels; AENIX ledger/continuity entry requested.

## GAP-A — conversions (2026-12-25)

Branch `feat/gap-conv` from `2f20001`. Three conversion endpoints from AENIX `contracts/openapi` wired (request bodies built in `src/features/commercial/conversions.ts`, every required key sent):

- `POST /api/v1/operations/jobs/from-sales-order` (`CreateJobFromSalesOrderRequest`) — sales order detail, More actions → Create job. Shown on a Confirmed order with `operations.job.convert` + `operations.job.allocate`; `lineAllocations: null` (server allocates the remaining quantity of every line); auto job number; opens the new job.
- `POST /api/v1/commercial/sales-orders/from-contract` (`PrepareSalesOrderFromContractRequest`) — contract detail, More actions → Create sales order (Active contract with lines, `commercial.sales_order.convert`). Small centred dialog: order date, service date (inside the contract period), quantity per contract line; opens the new order.
- `POST /api/v1/operations/jobs/from-contract` (`CreateJobFromContractRequest`) — contract detail, More actions → Create job (Active contract, `operations.job.convert`); same dialog.
- Permission codes are the ones JobEndpoints.cs / SalesOrderEndpoints.cs check (seeded in V000020); the server stays the authority. The responses (`JobDto`, `SalesOrderDto`) carry no "existing conversion" flag, so an idempotent replay simply opens the returned record.
- Help text updated (Sales orders, Contracts, Jobs). Tests: unit `conversions.test.ts` (bodies checked against the published schemas); e2e `production-conversions` (3) with mock handlers in `tests/e2e/mock-api.ts`.

## GAP-C — warehouse outputs and billing runs (2026-12-25)

Branch `feat/gap-wh` from `main` 2f20001. Contract: AENIX `contracts/openapi/openapi-v1.json` (same as the repo copy). Permission codes are the ones the backend endpoints check (read from AENIX `WarehouseEndpoints.cs`, `StorageBillingEndpoints.cs`, `AutomationEndpoints.cs`; not in the OpenAPI document).

- Warehouse outputs: `GET /operations/warehouse/customer-outputs/{outputId}` (`customer_grn_output`) and `GET …/delivery-outputs/{outputId}` (`delivery_output`). No list or detail DTO carries an output id, so the GRN "Customer GRN" and POD "Delivery confirmation" actions now open `OutputDialog`, which reads the saved record back by the id the generate POST returned (number, versions, PDF status, evidence counts, frozen snapshot fields).
- Release order: "Vendor view" button (`outbound_view`) opens `GET …/release-orders/{releaseId}/vendor-view`, with `vendorId` = the release's `operatorVendorId` when set.
- Capacity & billing tab: "Rebuild occupancy" (`POST …/occupancy/reconstruct`, server checks `usage_view`). Default is preview (`persistSnapshots: false`, the contract default); saving snapshots asks a second time. Shows daily points, segment count and server limitations.
- Billing workbench `/ops/billing`: "Automation runs" tab (`billing.automation.view`) — `GET /billing/automation-runs?page&pageSize` (bare array, so paging is newer/older) and `GET …/{runId}/items` in a drawer. "Run now" (`billing.automation.run`) → `POST …/run`. The request has **no dry-run/preview flag** in the contract, so the dialog says so and needs an explicit acknowledgement; `prorationPolicyMode` is never sent (FIN-001). Run types from the service: ContractRecurring, WarehouseStorage, HandlingOperational.
- Not done: contract selector on Run now (no contract lookup wired; `contractId` sent as null); PDF download of outputs (no endpoint).
- Backend asks: describe `ReconstructOccupancyRequest` / `RunRecurringBillingRequest` in the contract (permission, run-type enum); a dry-run option for billing runs; a list of outputs per GRN/POD so saved outputs can be reopened later.
- Tests: unit `gap-wh-logic.test.ts`, `automation-runs.test.ts`; e2e `production-gap-c` (2, axe) with mock `tests/e2e/mocks/gap-c.ts`.
- Gate (on this branch): format, lint, typecheck clean; Vitest 88 files / 540 tests passed; build OK; Playwright 363 passed, 2 skipped (11.5m).
- Next gate: lead review and merge; AENIX ledger/continuity entry requested.

## DOC-EDIT-1 — one-screen edit for quotations and sales orders (2026-12-28)

Branch `feat/doc-one-edit` from `main` `310a9e1`. Bound to `openapi-latest` (no new endpoints, DTOs or permission codes).

- **Edit = the New screen, filled in.** `/crm/quotations/$id/edit` and `/crm/sales-orders/$id/edit` reuse `QuotationEditorPage` / `SalesOrderEditorPage` in edit mode: header, proposal (quotation) and the full lines grid (add, change, remove rows) with the same pricing (agreed rate locked, manual price + reason, price later, standard price, cost hint when the user may see cost). Registered in `live.ts` with `commercial.quotation.manage` / `commercial.sales_order.manage` (the live-route matcher now understands a `$id` segment). The detail page's Edit button, a list row's Edit and old `?edit=true` links all open it.
- **Read-only after saving** (not in the update requests), shown with "Can’t be changed after saving": quotation customer, enquiry link, number and date; sales-order customer, number, order date and currency. Quotation currency is editable (it is in `UpdateQuotationRequest`); changing it re-prices and resends every line.
- **Saved prices stand.** A saved row keeps its saved price (agreed rate, standard price, approved override with its `pricingOverrideAuditId`) and is not looked up again until its service, unit, quantity or price mode changes. Untouched rows are not sent.
- **One Save** (`doc-edit-sequence.ts`, unit-tested; state in `useDocEdit.tsx`): PUT header (skipped when unchanged; the quotation proposal is sent only when it changed) → DELETE removed lines → PUT changed lines → POST new lines, one at a time. Header PUT and line DELETE return the document, so its stamp is chained; line POST/PUT return only the line, so the document is read again (GET) for the next stamp. The button shows "Saving 3 of 5…". On a failure the run stops, the screen names the change that failed with the server's message, reloads the document, moves the saved steps into the baseline and keeps the unsaved edits — Save again sends only what is left. Success: toast "Quotation saved" / "Sales order saved", queries invalidated, back to the detail page.
- Quotation line PUTs resend what the grid does not edit (line discount, planned vendor, cost, charge details, project/site) as saved (`quoteLineBody` + kept metadata). Sales-order line PUTs resend `billingProfileId`, `executionMethodCode`, `transportMode`, `expectedServiceDate` (as the old line dialog did). A sales-order row given another service becomes remove + add (the line PUT has no `serviceId`). Sales-order lines copied from a quotation are listed read-only with Remove/Keep (price and quantity stay as quoted).
- **Draft only** (quotation `Draft`, sales order `Draft`, the statuses the existing screens and the server allow). Otherwise there is no Edit button and the edit address shows "Only a draft … can be changed" with a link back.
- **Leaving with unsaved changes** (Cancel, Esc, menu, breadcrumb, Back, closing the tab) asks "Discard changes?" (`LeaveGuard`, router blocker).
- **Detail pages, one way to edit.** Sales order: the header-only edit dialog, Add line, the line pencil and the bin are gone — Edit does all of it. Quotation: the header-only dialog and the bin are gone; the line pencil and Add line stay because they carry what the grid does not edit (line discount and the customer's default discount, project/site, planned vendor, cost). Non-edit actions are unchanged (submit, approve, accept, send, cancel, revision, duplicate, copy, add package, discount on total, request/apply approved price, Edit proposal, print, create job, amendments).
- Mock API: sales-order line POST/PUT now answer with the line (as the contract says); line ids stay unique after removals.
- Tests: unit `doc-edit-sequence.test.ts` (10); e2e `production-doc-edit` (4: quotation and sales-order edit with header + change + delete + add in one Save asserting request order and stamps, non-Draft hides Edit, axe). Updated: `production-line-edit` (sales order via the Edit screen incl. a refused DELETE that stops the save and a retry), `production-sales-orders` (quoted lines on the Edit screen), `production-row-actions` (row Edit opens the edit screen), `production-v17` (a quotation line is removed through Edit). Help text updated (Quotations, Sales orders).
- Gate (on this branch): format, lint, typecheck clean; Vitest 91 files / 557 tests passed; build OK; Playwright 372 passed, 2 skipped (8.4m).
- Next gate: lead review and PR; AENIX ledger/continuity entry requested for the backend asks below.
- **Backend asks (AENIX):** (1) an atomic whole-document update (`PUT /quotations/{id}` and `PUT /sales-orders/{id}` accepting the full line set, or a batch endpoint) so one Save is one transaction instead of a sequence that can stop half-way; (2) return the document's new `concurrencyStamp` from line POST/PUT (today only the line DTO, so the screen must GET in between); (3) `UpdateSalesOrderLineRequest` with `serviceId` (changing a service is remove + add today); (4) confirm whether omitted discount / vendor / cost fields on `UpdateSalesOrderLineRequest` are kept (the screen does not send them, as before).

## ENQ-EDIT-1 — one-screen enquiry edit (2026-12-28)

Branch `feat/enquiry-one-edit` from `main` 310a9e1. Owner complaint: editing an enquiry was split between the Edit page (header) and one-at-a-time "Add service" dialogs. Contract: AENIX `contracts/openapi` (same as the repo copy); no new endpoints, fields or permission codes.

- `/crm/enquiries/$id/edit` is now one screen with one Save: contact person/email/phone, subject, description, needed by and branch (all in `UpdateEnquiryRequest`; owner kept as is); read-only customer/prospect, source, enquiry type and pipeline with "Can't be changed after saving yet"; saved services listed read-only ("Changing or removing saved services isn't available yet" — no update/delete endpoint, API-ISS-027); a grid for new services reusing the create form's `requirementCols`, `blankRequirement`, `REQUIREMENT_GRID_MIN` and row rules.
- Save (`src/features/commercial/enquiry-edit-save.ts`): `PUT /enquiries/{id}` only when the header changed (its `EnquiryDto` response gives the next stamp), then `POST /enquiries/{id}/requirements` per filled new row, in order. The POST answers `EnquiryServiceRequirementDto` (no stamp), so the stamp is read again with `GET /enquiries/{id}/enhanced` before each next row. The button shows "Saving 2 of 3…". The first failure stops the run: saved rows move to the locked list, the failed and later rows stay in the grid, and the message names the row. Full success: toast "Enquiry saved" and back to the detail page. The form is keyed by enquiry id (not stamp) so a reload after a partial save keeps unsaved rows. Dirty guard as before.
- Detail page: header Edit is the main way; "Add service" kept, with a one-line pointer to Edit. Help (Enquiries) updated.
- Mock: `PUT` enquiry now checks the stamp; requirement POST uses the seeded service name; `enquiryRejectService` makes a requirement POST fail.
- Tests: unit `enquiry-edit-save.test.ts` (6: header skipped when unchanged, stamps chained, stamp re-read when the PUT has none, stop on failure); e2e `production-enquiry-edit` (2, axe): edit subject + two services in one save with chained stamps then shown on the detail page; failure on the second row keeps it in the grid and a retry sends only that row.
- Gate (on this branch): format, lint, typecheck clean; Vitest 91 files / 553 tests passed; build OK; Playwright 370 passed, 2 skipped (10.0m).
- Next gate: lead review and PR; AENIX ledger/continuity entry requested; backend ask (API-ISS-027) for requirement update/delete so saved services can be edited too.

## ENQ-FULL-1 — full enquiry edit and deletes (2026-12-28)

Branch `feat/enq-delete-fulledit` from `main` `c9b59ce`. Bound to AENIX `main` `803bfd5` (`BACKEND-FE-DEC28-COMMERCIAL-001`, `docs/handoff/FE-BE-HANDOFF-DEC28-COMMERCIAL-001.md`): full `UpdateEnquiryRequest`, `DELETE /commercial/enquiries/{id}` and `DELETE /commercial/quotations/{id}` (soft delete, `?concurrencyStamp=`), permission codes `commercial.enquiry.delete` / `commercial.quotation.delete` taken from `CommercialEndpoints.cs`. Owner asks: test enquiries must be deletable; editing must be one screen, not "click Edit for the name, click Add for a service".

- **Edit = the New enquiry screen, filled in.** `/crm/enquiries/$id/edit` now has the same layout and pickers as New enquiry: existing customer / new prospect toggle (customer card, contact picker, a newly chosen customer fills its primary contact), contact, subject, description, needed by, pipeline, every service in the grid (change any row, remove rows, add rows; saved rows keep their id), next action, follow-up date, and source / type / branch under More details. Enquiry number and date are read-only.
- **One request, atomic** (`enquiry-edit-save.ts`, unit-tested): one `PUT /enquiries/{id}` with the whole header, the stamp and the complete `requirements` list (saved rows with `id`, new rows `id: null`, removed rows absent; fields the grid does not show — transport mode, origin/destination, cargo/warehouse requirements, remarks — are sent back as saved). On a refusal (400/409/412/422) the server's reason is shown, "Nothing was saved", and every edit stays on screen. The old header-PUT-then-POST-per-row sequence and its partial-save handling are gone.
- **Server rules surfaced:** pipeline is read-only with "Can't be changed after the enquiry has moved stage" when stage history exists (a stale view still gets the server's 409 reason); a converted, Quoted, Closed or Cancelled enquiry shows "This enquiry can't be changed" on the edit address. Null keeps the saved value for customer/source/type/pipeline/follow-up date on the server, so those can be changed but not cleared; next action can be cleared.
- **Detail page, one way to edit:** the "Add service" button, its pointer note and the disabled pencil/bin on service rows are removed; Edit does it all. Pipeline and stage show on the detail page once assigned via Edit (existing behaviour).
- **Delete:** bin on enquiry and quotation list rows and "Delete enquiry" / "Delete quotation" under More actions, each with "Delete ENQ-…? It will be removed from all lists." (`DeleteDocument.tsx`, shared `ConfirmDialog` gained `errorTitle`). Shown only with the delete permission; enquiry hidden once converted (`convertedQuotationId` or Quoted), quotation only when Draft. A 409 (linked quotation/sales order/contract/job, stale stamp) is shown in the dialog with the server's reason. On success: toast, back to the list, commercial queries refreshed.
- Help (Enquiries, Quotations): full edit and delete steps; removed "The pipeline can only be chosen when the enquiry is created…" and "saved services can't be changed yet". `API-DISCREPANCIES.md` API-ISS-027 row updated (enquiry requirements resolved).
- Mock API: enquiry `PUT` does full reconciliation (unknown id 400, pipeline change after stage history 409, blocked states 409, customer/prospect switch, first stage on pipeline assignment); enquiry `DELETE` (409 when a quotation is linked); quotation `DELETE` (409 unless Draft or when a sales order is linked).
- Tests: unit `enquiry-edit-save.test.ts` (6: ids kept, new rows `id: null`, removed rows absent, hidden fields kept, empty list, prospect switch, delete/edit rules, server reason); e2e `production-enquiry-edit` (6, axe): full edit changing customer + source + pipeline + next action, editing one service, removing one and adding one in a single PUT (body asserted); refused save keeps edits and changes nothing; pipeline read-only after a stage move; delete enquiry from the list and from the detail page, linked enquiry refused with the server reason, delete Draft quotation then the enquiry; converted enquiry and non-Draft quotation offer no Delete; no Delete without the permissions.
- Gate (on this branch): format, lint, typecheck clean; Vitest 92 files / 563 tests passed; build OK; Playwright 378 passed, 2 skipped (8.7m).
- **Deployment prerequisite (Development):** apply `V000058__commercial_soft_delete_and_permissions.sql`, run admin permission reconcile (`Aenix.Setup.Cli admin-reconcile-full-permissions`) so administrators get `commercial.enquiry.delete` / `commercial.quotation.delete`, and republish `Aenix.Api`. Until then Delete is hidden (no permission), and an old API ignores the new PUT fields (service, customer, source and pipeline changes would not be saved).
- Next gate: lead review and PR; AENIX ledger/continuity entry requested for ENQ-FULL-1.

## PROSPECT-1 — prospect enquiries no longer taken for customer enquiries (2026-12-28)

- Cause: the API returns `customerId = 00000000-0000-0000-0000-000000000000` for a prospect enquiry (`CommercialRepository` maps `(Guid?)r.CustomerId ?? Guid.Empty`). The frontend treated that as a customer, so it offered Convert and Won/customer-required stage moves, and the server then refused them.
- Fix: `dropEmptyIds` in `commercial-api.ts` reads the all-zero id as null on every commercial GET (record, list, page) and on the enquiry edit PUT reply. The Move stage dialog now stops a prospect before a Won stage, or a stage whose `requiredFieldsJson` lists `CustomerId`, with one message: click Edit and choose an existing customer.
- Backend ask (handoff C10): return `customerId: null` for prospects instead of `Guid.Empty`.

## R3-COM — atomic quotation/SO save, charge fields, cost permissions, override self-approval (2026-12-30)

Branch `feat/r3-com` from `main` `6373174`. Bound to AENIX `main` `38d52f3` (`contracts/openapi/openapi-v1.json`, every operation with `x-permission`) and the consolidated backend handoff of 2026-12-29 (§3.2, §4, §5, Appendix C `BACKEND-FE-DEC28-COMMERCIAL-002`/`-R1`/`-R2`, Appendix E). Semantics checked against `CommercialService.UpdateQuotationFullAsync`, `SalesOrderService.UpdateSalesOrderFullAsync` and `CommercialCostCalculator` at `38d52f3`.

- **B3 one atomic Save.** `/crm/quotations/$id/edit` and `/crm/sales-orders/$id/edit` now send ONE `PUT /commercial/quotations/{id}/full` (`UpdateQuotationFullRequest`) or `PUT /commercial/sales-orders/{id}/full` (`UpdateSalesOrderFullRequest`) with the header, one concurrency stamp and the complete `lines` collection (saved id → update, left out → removed, `id: null` → added). Builders in `doc-full-save.ts` (unit-tested). 200: the response DTO replaces the cached document (totals read from it). 400/403/404/409/422: "Could not save: <server reason>", "Nothing was saved", every edit stays; 409 adds "Reload the latest version" (re-opens the editor on the fresh document). No sequential fallback; `doc-edit-sequence.ts` and its partial-save handling are deleted, `useDocEdit.tsx` is now `useFullSave` + `FullSaveFailureNote` + `LockedLinesTable` + `LeaveGuard`.
- **What is sent, per server semantics:** the seven cost fields are left out for any line whose cost was not changed (masked cost is never echoed); quotation lines always carry their current discount (the server takes it as sent), SO lines send discount/vendor/project/site only when changed (null keeps; a removed SO discount is sent as 0 %); charge metadata only when changed ("" clears a text; a saved minimum charge cannot be removed — the screen says so). Customer stays read-only; the SO request has no header currency. SO lines from a quotation **or contract** are kept/removed only and sent with their saved commercial fields; a row given another service on a saved SO line replaces the line (the server cannot change a line's service). Quotation service-package lines (`rateSourceType = ServicePackage`) are kept/removed only, sent with their saved price, no rate card, no discount, no cost (the package keeps its discount); removing only part of a fixed-price package is refused by the server with its reason.
- **B4 + folding the line dialogs into Edit.** Each grid line has "Line details" (expandable row): line discount and the customer default discount (BE-151), charge type / rate shown as / minimum charge / charging period (quotations), customer project and site (also sent to the agreed-rate lookup; a change re-prices the line), planned vendor and estimated cost (`LineCostSection`). With that, the quotation page's per-line pencil, Add line and their dialogs are removed — Edit is the one way to change lines. Kept on the page: Apply approved price / Request a different price (override flow), Discount on total, Add package and Edit proposal. The quotation page now also shows minimum charge and charging period under the line.
- **Permissions:** manual price input only with `commercial.quotation.manual_price` / `commercial.sales_order.manual_price` (unchanged gate, verified); cost shown only when the document's `costVisible === true` (false/null = hidden, not zero); a typed cost only with `commercial.project.cost_manage` or `operations.job.cost_manage`. Cost view codes per the corrected handoff (`pricing.buying_rate.view`, `commercial.project.cost_view`, `operations.job.cost_view`) were already in `line-cost-save.ts`; the internal _estimate_ panel stays on `pricing.buying_rate.view` because it reads buying-rate cards, which need that permission.
- **C8 self-approval:** on Price overrides, Approve is disabled on the signed-in user's own request (`actorUserId === session userId`) with "Another approver must approve your own request." (also as its accessible description); Reject stays. A 403 `PriceOverrideSelfApprovalForbidden` is shown with the same message (`problem-details.ts`).
- **Enquiries (§4.2) verified, no change:** the enquiry edit already sends one PUT with the complete `requirements` list (stable ids, `[]` clears) and the all-zero customer id is read as none.
- Help (Quotations, Sales orders, Price overrides) updated.
- Mock API: `/full` endpoints for quotations and sales orders (Draft only, duplicate/foreign ids 400, inactive service 400, manual price/cost permission 403, source-linked line change 400, stale stamp 409; nothing changes on any refusal); the one-shot `lineEdit.rejectNext` refusal also covers `/full`; price-override approve answers 403 `PriceOverrideSelfApprovalForbidden` for the requester.
- Tests: unit `doc-full-save.test.ts`; e2e `production-doc-edit` (quotation and SO one PUT with body; refused save keeps edits and changes nothing; 409 Reload; line details discount + charge fields; manual price locked without permission; axe), `production-delta-pricing` (discount/default discount, vendor-rate cost with cost fields omitted on the unchanged line, masked cost, project/site lookup — all on the Edit screen; C8 self-approval), `production-line-edit`, `production-v17` updated to one PUT.
- Gate (on this branch, before commit): format, lint, typecheck clean; Vitest 93 files / 569 tests passed; build OK; Playwright 384 passed, 2 skipped (15.4m), exit 0. The list reporter drew a ✘ mark on five permission-denial tests (`production-delta-pricing:212`, `production-delta-wh-ops:52/291/358`, `production-documents:531`) although the summary counted them as passed; three of them run again alone passed.
- **Not possible through `/full` (backend semantics):** clearing a saved minimum charge, planned vendor, customer project or site (null keeps); partially removing a fixed-price package; editing package lines; changing a saved SO line's service in place. The screen explains each. A quotation that already has a manual-price line may be refused by the server on save for a user without `commercial.quotation.manual_price` (the line goes back as Manual).
- Next gate: lead review and PR; AENIX ledger/continuity entry requested for R3-COM.

## R3-CON — pro-forma register, output history, vendor GRN upload (2026-12-30)

Branch `feat/r3-con` from `main` `6373174`. Bound to AENIX `main` `38d52f3` (`contracts/openapi/openapi-v1.json`, `x-permission` on every operation) and the CONTRACT-001/R1–R3 handoff (C3, C4, C5). Backend source read only.

- **C3 pro-forma register** — `/finance/pro-forma` (Sales → Pro-forma invoices, after Invoices; `finance.sales_invoice.view`). `GET /accounts/pro-forma` with server filtering, sorting and paging: status view (Draft / Issued / Converted / Cancelled), search, Filter → customer, issued from/to, sort by (number, issue date, valid until, status, total, customer) and order; 25 per page. Columns: number, issued, valid until, customer, status, net, estimated VAT, total with currency, source. A singular source id is set only when every line shares it, so no id shows "See detail" (never "unlinked"). Row / Open → existing detail `/finance/pro-forma/$id`. "New pro-forma" on the register (`finance.proforma.manage`) and still on Sales invoices. Conversion not offered (FIN-001). Helpers `pro-forma-list.ts` (unit-tested).
- **C4 stored output history** — GRN and POD pages get an Outputs panel: `GET /operations/warehouse/grns/{id}/customer-outputs` (`operations.warehouse.customer_grn_output`) and `.../pods/{id}/customer-outputs` (`operations.warehouse.delivery_output`); number, version, GRN version, file, generated, type, PDF status; empty → "No generated outputs". Open reopens the saved copy in the existing output dialog through the returned `retrievalPath` (used only when it is the read-back route for that id, else the known route by id). Listing never generates; no PDF download is offered (stored content type is JSON).
- **C5 vendor portal GRN upload** — `/vendor-portal/grn` replaces the "not available" notice. Warehouse picker from `GET /portal/vendor/warehouse/authorized-warehouses` (`portal.vendor.warehouse.view`) with the relation explained; job picker from `GET /portal/vendor/jobs?warehouseId=…` (`portal.vendor.job.view`, separate query, cleared on warehouse change), required when `requiresJobId`. `POST /portal/vendor/warehouse/grn-uploads` (`portal.vendor.grn.upload`) with warehouseId, jobId (null when none), referenceNumber, quantity, uomCode, notes, attachmentDocumentId (optional, existing `POST /portal/documents/upload` against the Job, or the Warehouse when no job; uploaded once and reused on retry) and a per-form idempotency key reused on retry. 201 → "submitted for review — stock is not received until the warehouse confirms." 400/403 show the server's reason with a plain lead for `JobIdRequiredForWarehouseGrn`, `UnauthorizedWarehouseGrn`, `UnauthorizedJobAssignment`. No job permission on a job-only warehouse → access message, no workaround.
- Vendor Jobs (unfiltered `/portal/vendor/jobs`) unchanged except rows keyed by job + PO and a Purchase order column (PO number from the vendor's PO list when visible). Work status stays on that list only. `ReleaseOrder.warehouseId` / `VendorJob.warehouseId` typed (nullable).
- Help: Invoices, new Pro-forma invoices screen (route mapped), Warehouse (Outputs), Customer and vendor portals (GRN upload, jobs).
- Tests: unit `pro-forma-list.test.ts`, `output-history.test.ts`, `vendor-grn.test.ts`; e2e `production-r3-con` (5, axe) with mocks `tests/e2e/mocks/r3-con.ts`: register menu + paging + status + date/sort + reopen + empty; no permission; GRN/POD output history + reopen + empty + no generate; vendor direct warehouse without job with a lost answer retried under the same key; job-only warehouse requires the job, job cleared on warehouse change, server refusal reason shown, retry succeeds.
- Not possible / open: a GrnOperator-only warehouse is not in the backend's portal document ownership rule for `Warehouse` (`PortalSourceOwnershipResolver`), so attaching a file there without a job may be refused by the server (the refusal is shown; the GRN can still be sent without the file). Runtime acceptance waits for the owner's confirmation that the final R3 Aenix.Api is published to Development.
- Gate (on this branch): format, lint, typecheck clean; Vitest 96 files / 578 tests passed; build OK; Playwright 382 passed, 1 failed, 2 skipped (12.5m) — the failure was `production-entry-screens` "contract and project headers…" (two toasts "Project saved as draft" / "Project saved" matched at once, unrelated timing), which passed when rerun alone.
- Next gate: lead review and PR; AENIX ledger/continuity entry requested for R3-CON.

## R3-OPS — billing preview, exception resolution, conversion replay, job retry (2026-12-30)

Branch `feat/r3-ops` from `main` `6373174`. Bound to AENIX `main` `38d52f3` (`BACKEND-FE-DEC28-OPERATIONS-BILLING-001` incl. R1–R4; contract `contracts/openapi/openapi-v1.json` at that commit; every operation's `x-permission` checked). No new endpoints, DTOs or permission codes invented; the vendored contract copy and `schemas.json` are not changed (the new forms are hand-built from the published DTOs).

- **C2 billing automation preview** (Billing workbench → Automation runs → Run now): the dialog now previews first — `POST /billing/automation-runs/run` with `dryRun: true` (`billing.automation.run`). The preview shows "Preview only — nothing has been created", the counts, `warnings`, `currencyTotals` (net / VAT / gross per currency) and `previewItems` grouped by `outcome` in contract order (Would be charged, Already billed, Not eligible, Missing set-up, Financial policy not approved, Failed checks). "Run billing" (`dryRun: false`) appears only after a preview of the same choices, stays disabled until "I have checked the preview…" is ticked, and is never sent on its own. Changing any choice hides it with "The choices changed since the last preview". `prorationPolicyMode` is still never sent.
- **C6 exception resolution** (`/ops/exceptions`): "Resolve" is offered only when the server marks the exception `canResolveIndependently` (today: Billing), it is open with a stamp, and the user holds the source's permission from the resolve operation's `x-permission.conditionalRules` (Billing → `operations.billing.exception_manage`; the assign permission `operations.warehouse.discrepancy_resolve` does not grant it). The dialog sends `ResolveCentralExceptionRequest` (`concurrencyStamp`, `reason`, `resolutionNotes`, `evidenceReference`) and needs a reason or notes, like the server. Open exceptions that must be resolved at source (warehouse receiving/dispatch, purchases, portal, or an older server without the metadata) show "Resolve on source screen" linking to the record, or "Resolved in <area>" when the record has no screen here. The server's `resolutionGuidance` / `requiredResolutionRoute` text (API paths) is not shown to users.
- **C7 conversion replay**: sales order → Create job and contract → Create job read `wasExistingConversion`; when true the toast says "This job was already created — opening it." and the existing job opens (`jobReplayMessage` in `conversions.ts`; `ActionSpec.doneFor` lets an ActionDialog pick its toast from the answer).
- **C9 job retry**: `mutateNumbered` builds every attempt from the same form values, so a "number taken" retry resends the same request with the same idempotency key and only a new number — matching the v2 fingerprint that no longer includes the job number. The direct job create's fingerprint still includes the number (`JobService` `CreateDirectJob` hash), so `JobCreateForm` now pins the number (`NumberPin`): a resubmit from the same form resends the last number sent with the same key instead of a new time-based number.
- Help: Billing workbench (preview first), Exceptions (resolve here vs on source screen), Sales orders and Contracts (Create job replay line).
- Mocks: new `tests/e2e/mocks/ops-billing-r3.ts` (dry-run preview with no writes, source-conditional resolve with 403/409/400 rules, taken job numbers and replayed conversions), wired into `mock-api.ts` ahead of the platform and GAP-C mocks; the shared conversion mock now answers `wasExistingConversion: false`.
- Tests: unit `automation-runs.test.ts` (dryRun body, inputs key, preview grouping), `exceptions-api.test.ts` (resolve offer rules, body, problems), new `mutate-numbered.test.ts` (same key across number retries, stop rules, pinned resubmit, replay message). E2E: new `production-ops-r3.spec.ts` (preview shows grouped candidates and totals and stores nothing, changed choices block the run, acknowledged real run; a server ignoring `dryRun` is reported with no second run; billing resolve with body asserted and source links for other domains; assign-only user gets no Resolve; axe), `production-conversions.spec.ts` (taken number retried with the same key and identical body; SO and contract replay message and no second job), `production-gap-c.spec.ts` (Run now now previews before the real run).
- Gate (on this branch, `PW_PORT_BASE=6170`): format, lint, typecheck clean; Vitest 94 files / 576 tests passed; build OK; Playwright 383 passed, 2 skipped, 1 failed (12.5m) — the failure was `production-entry-screens.spec.ts:262` (unrelated: two toasts, "Project saved as draft" and "Project saved", visible at once → strict-mode match); rerun alone it passed.
- Not possible from the frontend: showing what the real run _will_ create beyond the preview (the preview is informational; source data can change before the run, as the handoff states).
- Next gate: lead review and PR; AENIX ledger/continuity entry requested for R3-OPS against `38d52f3`. Deployment prerequisite: republish `Aenix.Api` and `Aenix.Worker` from `38d52f3` (no migrations). An older API ignores `dryRun` and runs billing: the dialog then says "The server ran billing instead of previewing it" and offers no second run, but publish the backend first.

## R3-PERM — permission gates aligned to x-permission (2026-12-30)

Branch `feat/r3-perm` from `main` `6373174`. Bound to AENIX `main` `38d52f3` (`contracts/openapi/openapi-v1.json`: 1,136 operations, every one with `x-permission`; `permission-scope-matrix.json` from the same commit). Backend handoff 2026-12-29 §6.1 (C1) and §3.1. No new endpoints, DTOs or codes.

- **Generated operation map.** `node scripts/gen-operation-permissions.mjs <openapi.json>` writes `src/shared/auth/operation-permissions.json` (`METHOD /path → [authMode, required, anyOf, conditionalRules?]` for all 1,136 operations, plus the 441 codes the contract names; ~158 KB formatted). Run `npx prettier --write` on it afterwards. The repo's reference copy `contracts/openapi/openapi-v1.json` is older (no `x-permission`) and was left untouched.
- **`src/shared/auth/operation-permissions.ts`:** `canCall(principal, method, path)` = ALL `required` and (empty `anyOf` or ANY `anyOf`), wildcards as `hasPermission`; unknown operations and no principal are denied; authenticated-only (empty lists) still needs a signed-in principal; portal-only operations need the portal actor. `canCallBranch` applies `conditionalRules` (value side only, case-insensitive). `expectedGate` / `gateMismatch` turn an operation list into the menu gate it implies. `gateAllows` (shared permissions) evaluates `permission` + `anyPermission` for routes, menu and Settings.
- **Routes declare their operation.** `LiveRoute.api` lists the operations a screen opens with; `LiveRoute.anyPermission` added (LiveGate honours it). 146 of 184 live routes declare an operation; every staff route that carries a gate does (test-enforced). Aggregate screens (home, settings, help, `/data`, `/setup`, `/documents`, `/finance`, `/dashboards`, portal routes) keep their own per-section gates. Shared any-of lists live in `src/app/gates.ts`.
- **Fixed (gate vs contract):** Rate lookup menu `pricing.price_list.view` → any of the five codes (route was ungated, now the same); Price overrides route ungated → any of `pricing.override` / `pricing.selling_rate.view`; Payables menu/route → any of `finance.ap_settlement.view` / `finance.ap.view`; Financial reports menu (`finance.statement.view` only) and route (ungated) → any of the eight tab codes; Portal access Settings link → any of `identity.parties.bind` / `identity.users.view`; Document settings → any of template/type/branding view; Automation monitor → any of the six tab view codes; Document numbering → any of `finance.invoice.view` / `master.company.view` (`MasterResource.viewAny`, used by the generic master screen, masters index and menu). 12 warehouse screens that fell under `/ops/warehouse` (`operations.warehouse.view`) now have their own routes with the list's code: the eight document lists, reconciliations, period statement, damage report (`inbound_view`), multi-site storage billing (`storage_calculate`). Help: Privilege approvals `identity.privilege.approve` (not in the contract) → `identity.approvals.manage`; rate lookup, payables, financial reports and portal access help updated.
- **Rate lookup** (`RateLookupPage`, `rate-lookup-access.ts`): rate types offered come from the contract branches — Buying only with `pricing.buying_rate.view`; Selling with any of `pricing.selling_rate.view`, `pricing.price_list.view`, `commercial.quotation.manage`, `commercial.quotation.view`; a buying-only user never sees Selling and the reverse. rateType is matched case-insensitively and a type the user may not use is refused before any call. Override request button = `canCall(POST /pricing/overrides)`.
- **Audit** (`node scripts/audit-permissions.mjs [--json] [--calls]`): code literals vs contract, route/menu/Settings gates vs declared operations (loaded through Vite), master registry view/manage vs GET/POST, call sites resolved to contract paths (575 found, 570 resolved; the rest are dynamic bases), optional per-file review list. Result after the fixes: 0 findings in the failing checks (exit 0). Before: 1 invented code (help), 8 menu/Settings/route gate mismatches, plus the 12 warehouse screens and the rate-lookup branches above. One code is known unpublished: `documents.financial_report.print` (enforced in `DocumentGenerationAndExportService` but missing from `x-permission` of `POST /documents/generate`) — kept, backend ask.
- **Handed to other packages (not edited here):** r3-com — `LineCostSection.tsx` "Find buying rate" shows whenever cost is visible (`pricing.buying_rate.view` OR project/job cost view) but the Buying branch needs `pricing.buying_rate.view` alone (gate with `rateLookupTypes` / `canCallBranch(..., 'Buying')`); `SalesOrderEditorPage.tsx`, `ContractPage.tsx`, `QuotationPage.tsx` gate selling rate lookups on `commercial.quotation.view` only (Selling branch accepts four codes). r3-ops — `ExceptionsRegisterPage` resolve must follow `conditionalRules` per `sourceDomain` (Billing / Warehouse / Procurement / Portal codes); the route itself is authenticated-only. r3-con — none found in route/menu gates (pro-forma `finance.sales_invoice.view`, GRN/POD outputs and vendor portal codes match the contract).
- Tests: unit `operation-permissions.test.ts` (12: ALL / ANY / empty-required / unknown / portal actor / wildcard / branches / gate helpers), `live-permissions.test.ts` (8: every code in live/menu/settings exists in the contract, every route gate equals its operation, every gated staff route declares one, menu and Settings equal their route, filterNav hiding), `rate-lookup-access.test.ts` (4). e2e `production-permissions` (5, axe): buying-only, selling-only, both on rate lookup; menu hides items and addresses are refused for a user lacking codes; no-code user. Updated `production-pricing` (no-permission user now meets the route's Access denied).
- Existing e2e updated where the route now refuses before the page's own message: `production-delta-pricing` (overrides without codes), `production-delta-wh-ops` (GRN list, multi-site storage, reconciliations without their codes), `production-documents` (document settings without view codes).
- Gate (on this branch): format, lint, typecheck clean; Vitest 96 files / 592 tests passed; build OK; Playwright 383 passed, 2 skipped (10.7m). `node scripts/audit-permissions.mjs`: 0 findings.
- Next gate: lead review and PR; merge order with r3-com / r3-con / r3-ops (they touch `production-delta-pricing.spec.ts` area and commercial screens listed above). AENIX ledger/continuity entry requested for R3-PERM; backend ask: publish `documents.financial_report.print` in `x-permission` of `POST /documents/generate`.

## R3 integration (2026-12-30): R3-COM + R3-CON + R3-OPS + R3-PERM

- Merged feat/r3-com (9d96934), feat/r3-con (01b756f), feat/r3-ops (2929076, guard 7ff8951) and feat/r3-perm (ec6fc1d) on main 6373174. Backend contract: AENIX 38d52f3.
- Cross-package permission fixes from the R3-PERM audit:
  - Sales order editor and contract rate lookup now use the Selling branch: any of four codes.
  - "Vendor rate" cost source is offered only with `pricing.buying_rate.view`, because the Buying branch is refused otherwise.
  - The audit reports 0 findings.
- Billing preview guard: the Development API reports commit 3b7524c, which predates `dryRun` and would create real charges for a preview. The Run now dialog stays closed until `/meta/version` names a commit outside the known pre-preview list.
- Backend asks:
  - publish Aenix.Api/Worker 38d52f3 (no migration);
  - `documents.financial_report.print` is missing from the x-permission of POST /documents/generate;
  - the vendor GRN attachment on a GrnOperator-only warehouse is refused by PortalSourceOwnershipResolver;
  - C10: return null customerId for prospects.

## DEC30-CHK — consolidated handoff verification (2026-12-31)

Branch `feat/dec30-chk` from `main` `2eef0fd` (R3 merged). Bound to AENIX `1121f58` (`openapi` at that commit, backend source read only) and the consolidated frontend handoff of 2026-12-30 (§3, §4 FE-02 … FE-08, §5.2, Part II). Handoff text was checked against the contract and source; where they differ, source wins. No new endpoints, DTOs or permission codes.

Checklist (✅ already correct · 🔧 fixed here · ⛔ not possible from the frontend):

- §3.1/3.2 common rules
  - ✅ 401 clears every cached query and the session; RequireSession returns to sign-in, which reloads `auth/me`; writes are never replayed (`src/app/providers.tsx:36-39`, `src/shared/api/http.ts:143-146`, mutations `retry: false`).
  - ✅ 403 is shown as an authorization message, not a field error (`problem-details.ts` `userMessageFor` 403; field errors come only from `errors`, `FormValidation.tsx`).
  - ✅ 404 / any error on a detail read shows the error instead of cached data (`EnquiryPage.tsx:95`, `ContractPage.tsx:159`, `Loadable` in `ops-ui.tsx`); 401 also clears the cache.
  - ✅ Duplicate Save/Run disabled while pending (`useDocEdit.tsx:38`, `EnquiryForm.tsx:304`, `Button busy` → disabled; billing Preview/Run `busy`).
  - ✅ ProblemDetails `{detail, errorCode}` and identity `{error, code}` both normalised; the body's `correlationId` is kept, else the response header's (`problem-details.ts:38,63`); new unit test covers both shapes.
  - ✅ null shown as "—", not 0 (`ops-ui.tsx` `d()`, billing preview amount/quantity cells).
- FE-02 enquiry
  - ✅ One PUT with the complete `requirements` list (saved id = update, `id: null` = add, left out = removed, `[]` clears) (`enquiry-edit-save.ts:134`); the FE never omits the list, so "omitted = unchanged" is not relied on.
  - ✅ Pipeline selector only while there is no stage history (`EnquiryForm.tsx:607`); create leaves the pipeline to the server default.
  - ✅ Delete with the stamp as an encoded query value (`DeleteDocument.tsx:34`, `URLSearchParams`), confirmation, rows removed after success.
  - ✅ Prospect sends `customerId: null` (`enquiry-edit-save.ts:124`); the Company:DEFAULT scope is enforced by the server.
- FE-03 ✅ one `PUT …/full`; lines `[]` allowed on a quotation edit (`QuotationEditorPage.tsx:373`); unchanged cost fields left out; four charge fields sent when changed and reloaded from the answer (`doc-full-save.ts`, e2e `production-doc-edit`).
- FE-04
  - ✅ Pro-forma query uses `dateFrom`/`dateTo` (`pro-forma-list.ts:83-84`, unit test).
  - ✅ Outputs listed with GET only, never generate; 🔧 the stored **content type** is now a column next to the PDF status (`GapWhViews.tsx` OutputsPanel; e2e `production-r3-con` asserts `application/json`).
  - ✅ Vendor GRN per R3 precedence: authorized warehouses, `requiresJobId`, separate `jobs?warehouseId=` selector, general jobs list unchanged (`VendorLive.tsx:672-801`).
- FE-05 billing preview
  - ✅ `dryRun` always explicit: `true` for Preview, `false` for Run billing (`automation-runs.ts` `runBody`; unit test checks both).
  - 🔧 Filters per run type (source `RecurringBillingAutomationService`): Contract recurring — customer **and contract** (new Contract picker, shown with `commercial.contract.view`, from `GET /commercial/contracts`); Warehouse storage — customer and warehouse; Handling — customer. A filter the chosen type does not read is no longer sent (before, a warehouse chosen for storage was still sent after switching to handling).
  - 🔧 A preview (zero id / `isPreview` / status Preview) is never treated as a stored run: no Items button, the items dialog never opens, `runItemsPath` refuses the zero id (`isPersistedRun`).
  - ✅ Generic `ExecutionRestricted` rows are text only (no links anywhere in preview tables).
  - 🔧 A 403 "Access denied for requested customer/contract/warehouse" now says which filter was refused, that nothing was previewed/created and that it is not widened (before: the generic "no permission" text).
  - ✅ Server-version guard kept; 🔧 its unit test now allows `1121f58`.
- FE-06 exceptions
  - 🔧 New **Resolution details** row action: area, status, resolution mode (plain words), where it is resolved (this register or the source record link), required permission (and whether the user holds it), the server's `requiredResolutionRoute` and guidance.
  - 🔧 Resolve uses the server's `requiredResolutionPermission` when present (contract rule as fallback).
  - 🔧 A 409 from the source workflow ("cannot be resolved directly…") now says to resolve on the source screen with a link; another 409 says it changed or was already resolved (before: the generic "changed by someone else").
  - 🔧 After success every `['ops', …]` query is refreshed — the register and the source views (billing workbench) — not only the register.
- FE-07 conversions
  - ✅ Key kept across number-taken retries and while the dialog is open (R3).
  - 🔧 The key now stays with the source (sales order → job, contract → job, contract → sales order) in memory until the server confirms, so closing and reopening after a lost answer/timeout resends the same key (`conversionKey`/`settleConversion`).
  - 🔧 A 400 "IdempotencyKey was already used with different …" / legacy "cannot be reliably verified" now shows "This was already sent once with different details, so nothing new was created. Server reason: …", and a **Start a separate conversion** button — the only way to get a new key. Nothing is retried automatically.
  - ✅ Replay wording "This job was already created — opening it." and the original job opens; a new job says "created".
- FE-08
  - ✅ Override self-approval (R3): Approve disabled for `actorUserId === userId`, 403 code mapped (`OverridesPage.tsx:83,190`).
  - ✅ DEC-019: "Forgot password?" only says to contact the administrator; the `forgot-password`/`reset-password` endpoints are not called, no email is claimed and no token is shown (`LoginPage.tsx:219-225`).
  - ✅ FIN-001: pro-forma conversion, posting and similar actions are not offered (`ProFormaPages.tsx`, billing runs never post).
  - ⛔ Not changed here (out of this package): staff **Invite user** in identity admin says "The person gets an email to set their own password" (`UsersPage.tsx`); under DEC-019 delivery is not accepted. Handed to the identity-admin package.
- ⛔ The changed-payload 400 does not carry the original job id, so the screen cannot open that job directly; it points the user to the record's jobs.
- ⛔ A full page reload loses the in-memory conversion key (kept out of web storage on purpose); after a reload the server-side checks (nothing left to allocate) still apply.
- ⛔ §5.2 UAT runtime evidence (live Development at 1121f58) is not produced from here: tests run against the simulated API only.

- Help: Billing workbench (filters per run type, refused filter), Exceptions (Resolution details), Contracts and Sales orders (Start a separate conversion).
- Tests: unit `automation-runs.test.ts` (+3), `preview-support.test.ts` (1121f58), `exceptions-api.test.ts` (+2), `conversions.test.ts` (+1), `problem-details.test.ts` (+2). E2E new `production-dec30.spec.ts` (4, axe) with `tests/e2e/mocks/dec30.ts`; `production-r3-con` content type assertion. `node scripts/audit-permissions.mjs`: 0 findings.
- Gate (on this branch, `PW_PORT_BASE=6530`, before commit): format, lint, typecheck clean; Vitest 101 files / 621 tests passed; build OK; Playwright 404 passed, 2 skipped (12.0m), exit 0.
- Next gate: lead review and PR; AENIX ledger/continuity entry requested for DEC30-CHK against `1121f58`.

## DEC30-ADM — direct admin save, approval fallback only (2026-12-31)

Branch `feat/dec30-adm` from `main` `2eef0fd`. Bound to AENIX `1121f58` (`openapi-v1.json`, identical to `38d52f3` for identity). Handoff 2026-12-30 Part II §5 (BACKEND-ADMIN-SIMPLIFICATION-002 / A1-FOLLOWUP, R1, R2). Error codes and bodies (`{ error, code }`) confirmed in `IdentityEndpoints.cs`, `PrivilegeAuthorizationService.cs`, `BoundGrantService.cs` at `1121f58`. No new endpoints, DTOs or codes.

- **No client-side high-risk gate.** `needsIndependentApproval` is removed. High-risk and `identity.*` permissions can be picked in Grant permissions; System Administrator / Management / Finance Approver roles are saved like any other role. `isHighRisk` is only a "High risk" badge. The up-front "Ask for approval" buttons on every role are gone.
- **Save is the default:** `PUT /identity/users/{id}/roles` (complete list, `[]` removes all for ordinary users), `PUT /identity/roles/{id}/permissions` (complete list, held codes keep their place), `POST .../bound-grants` / `.../bound-grants/batch` (Allow "give access" vs Deny "restrict" clearly labelled), create/invite with initial `roles` (new `NewUserDialog`: staff-only role checkboxes, `roles: null` when none).
- **Approval fallback only:** `access-rules.ts` `describeAccessError` maps codes to plain language and keeps the server text. "Ask for approval" (`POST /identity/privilege-requests`) appears only after a 403 `HighRiskRoleRequiresApproval` (prefilled with the refused role, parsed from the server text or the newly added roles) or `HighRiskGrantRequiresApproval` (prefilled with the failing permission and scope). `SelfEscalationForbidden`, `ScopeDelegationExceeded`, `DelegationAuthorityRequired`, `CrossCompanyScopeDenied`, `IncompatibleUserCategory`, `UnauthorizedGrantor`, `BoundGrantNotFound` (404), `BoundGrantAlreadyRevoked` (409) are explained with no approval offer.
- **Self and protected identities:** own roles and grants are read-only with an explanation; an own explicit deny shows "Another administrator must remove this" (no revoke). Another user's deny is removed with "Remove restriction" (own confirmation text, non-danger button), distinct from "Revoke" of an allow. Protected `System` identities: roles read-only, no role list is ever sent (not even `[]`), no grant changes.
- **After a save:** identity queries are refreshed (unchanged `useOpsWrite` invalidation) and the screen says "This user's sessions were ended; they must sign in again to get the new access." 401 keeps the existing session-expiry flow.
- **DEC-019:** the Invite dialog and its success message no longer claim an email is sent ("An invitation is created. Email delivery isn't confirmed yet — give the person their sign-in details another way if they don't receive it."). No token is shown.
- Routes: only `/identity/privilege-requests` and `/identity/roles/{id}/permissions` are used; no stale `/privilege-approvals` or `/api/v1/roles/` calls existed.
- A11y: role matrix "Tick all" / "Clear" accessible names now contain the visible text (axe `label-content-name-mismatch`).
- Help: Users, Roles & permissions, Privilege approvals rewritten for direct save.
- Tests: unit `access-rules.test.ts` (18: code → message/offer, role list and body builders incl. `[]` and System identity, refused-role detection, permission list builder). E2E new `production-admin-002.spec.ts` (8, axe) with rules in `tests/e2e/mocks/admin-002.ts` wired into the identity mock: system admin assigns System Administrator in one PUT with no privilege request and then `[]`; company admin gets ScopeDelegationExceeded (message, server text, no offer); actor without delegation gets HighRiskRoleRequiresApproval → Ask for approval → request posted; own deny not removable; other user's deny removed directly, then 409 explained; protected system identity read-only; role permission save with a high-risk code direct; create with initial roles, refused role explained. Updated `production-identity-admin.spec.ts` (approval only after refusal, invite wording) and `production-identity-grants.spec.ts` (security permission pickable; approval after HighRiskGrantRequiresApproval).
- Mock simplification: ordinary roles and operational grants are accepted without `identity.privilege.delegate` (the real server answers DelegationAuthorityRequired there).
- Not possible from the frontend: an approval request for a role-permission change — `CreatePrivilegeApprovalRequest` needs a `targetUserId` and only role/grant request types, so a 403 `HighRiskPermissionRequiresApproval` on the role matrix is explained without an offer. A refused initial role during create/invite cannot be sent for approval (no user exists yet); the dialog says to create the user without it and ask from the Roles tab.
- Gate (on this branch, `PW_PORT_BASE=6500`): format, lint, typecheck clean; Vitest 102 files / 631 tests passed; build OK; Playwright 408 passed, 2 skipped (9.1m).
- Next gate: lead review and PR. AENIX ledger/continuity entry requested for DEC30-ADM against `1121f58`.
