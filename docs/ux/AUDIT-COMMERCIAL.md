# UX audit — Commercial / CRM (live API screens)

Scope: `src/features/commercial/**` (live, API-bound). Prototype screens under `src/features/{quotations,sales-orders,enquiries,contracts,projects}` were used as the design reference and not changed. Branch `ux/commercial-audit`, based on `1a3d139` (FE-INT-04-E).

Rules kept: no new endpoints, DTO fields, permission codes or finance rules — every request body below uses only fields already in `src/shared/contract/schemas.json` and already sent by the previous code. No shared files were edited.

## Cross-cutting fixes

| Finding                                                                                        | Fix                                                                                                                                                                                             |
| ---------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dates shown as raw ISO (`2026-12-09`) everywhere                                               | New `day()` / `span()` helpers in `commercial-api.ts` (business locale and time zone, e.g. "9 Dec 2026"); applied to lists, summaries, badges, history tables, renewal labels                   |
| Money formatted with the browser's locale                                                      | `money()` now uses `BUSINESS_LOCALE` (en-AE) so amounts read the same for everyone                                                                                                              |
| Empty lists were a bare "No …"                                                                 | `emptyText()` (local `commercial-ui.tsx`): filtered lists say "Nothing matches these filters" with **Clear filters**; unfiltered lists explain what belongs there and offer the create action   |
| No "what now?" guidance on records                                                             | `NextStep` note under the summary on enquiry, quotation, sales order, contract and project pages, driven by status                                                                              |
| Primary action was always "Add line", even when the real next step was Submit/Confirm/Activate | Primary button now follows the next step (Add line while empty/unpriced → Submit / Confirm / Change status once ready)                                                                          |
| Destructive actions looked like ordinary actions or ran with no confirmation                   | Cancel quotation / Cancel order use the `danger` style and explain that it cannot be undone; removing a sales-order line and deactivating a pipeline now ask for confirmation (`ConfirmDialog`) |
| Internal issue codes in user text ("API-ISS-016")                                              | Removed and reworded in plain English                                                                                                                                                           |
| Status filter options showed raw codes (`In_Progress`)                                         | All status/source filters use `words()`                                                                                                                                                         |

## Screen by screen

### Enquiries list (`EnquiriesPage`)

- Findings: raw dates; empty state without action; no way to reset five filters.
- Fixed: formatted dates (list and stage board); empty state with **New enquiry** or **Clear filters**.
- Deferred: none.

### New enquiry (`EnquiryForm` / `NewEnquiryPage`)

- Already in prototype style (cards, sticky bar, shortcuts, searchable lookups, plain alerts). No change.

### Enquiry detail (`EnquiryPage`)

- Findings: _Schedule follow-up_ used the generated form, which showed two fields both labelled "Activity type" (id + text) and a "Scheduled at UTC" field; _Log activity_ asked for a free-text type with no help; stage history had no visible heading; lost reason shown as a code; no guidance for prospects (Convert is hidden without a customer, with no explanation).
- Fixed: hand-built `ActivityDialog` for log and schedule (Type with suggestions, Notes, "Planned for" local date-time, "Next due date"/"Follow up on"); same request bodies as before (`activityType: 'FollowUp'` for follow-ups). Stage history under a "Stage history" heading. Lost reason shown by name (lookup). `NextStep`: prospect → link a customer first; no services → add them; otherwise → Convert to quotation. Dates formatted.
- Deferred: _Edit_, _Add service_, _Change status_, _Complete activity_ still use generated forms (labels are acceptable: "Requirement description", "Estimated quantity" — see shared suggestion 1).

### Quotations list (`QuotationsPage`)

- Findings: raw status codes in filter, raw dates, amount column did not say it excludes VAT, empty state without action, unused ActionDialog wiring.
- Fixed: all of the above; "Amount (before VAT)". Removed the dead dialog.
- Deferred: free-text search — `GET /quotations` publishes no search parameter (not invented).

### New quotation (`QuotationEditorPage`)

- Already rebuilt. Fixed: the "For enquiry" picker now shows number · subject · readable date instead of number · ISO date.

### Quotation detail (`QuotationPage`)

- Findings: up to seven equal-weight header buttons; Submit secondary even when it is the next step; Cancel looked like Edit; unpriced-line note referenced an API issue code and was hard to follow; no guidance after approval/acceptance (how do I order it?).
- Fixed: next-step primary; Cancel as `danger` with a cannot-be-undone description; plain unpriced note; `NextStep` per status, and on Accepted links to Sales orders / Contracts ("From quotation"). Dates formatted.
- Deferred: Edit quotation still generated ("Payment terms days"); see suggestion 1.

### Sales orders list (`SalesOrdersPage`) and "From quotation" dialog

- Findings: raw source/status codes in filters, raw dates, empty state without action, dead ActionDialog; dialog labels "Customer PO" / "Service date" differed from the order page; empty quotation list gave no reason.
- Fixed: all of the above; empty state offers **Order a quotation** and **New sales order**; dialog hint when no accepted quotations exist; labels aligned with the editor ("Customer PO reference", "Expected service date").

### New sales order (`SalesOrderEditorPage`)

- Already rebuilt; no change.

### Sales order detail (`SalesOrderPage`)

- Findings: **Remove** deleted a line immediately with no confirmation; Confirm secondary even when ready; Cancel order looked ordinary; no guidance on what happens after confirmation.
- Fixed: remove-line confirmation; next-step primary; Cancel as `danger`; `NextStep` (add lines → price → confirm; confirmed → jobs come from Operations, use amendments). Dates formatted.
- Deferred: Edit order and Edit line still generated forms (acceptable labels).

### Contracts list (`ContractsPage`)

- Findings: _New contract_ and _From quotation_ used generated forms with 13 fields and labels like "Fuel surcharge pct", "Contract description", "Effective to"; no customer payment-terms default; raw period dates.
- Fixed: new `ContractHeaderDialog` (one plain, grouped form for new / from quotation / edit): Customer with customer card, Currency, "Starts on"/"Ends on" with quick 6 months / 1 year / 2 years, "Payment terms (days)" taken from the customer, an optional "Storage and surcharges" group ("Fuel surcharge (%)", "Minimum monthly storage charge (AED)", "Free storage days"), "Terms and conditions", "Description", "Internal remarks"; plain validation in `role="alert"`. From quotation shows the chosen quotation's customer, services, total and payment days. Request bodies unchanged in shape (`CreateContractRequest`, `CreateContractFromQuotationRequest`, `UpdateContractRequest`). Empty state with action; readable periods; "Ending within (days)" is a number input.
- Considered and not done: a full contract page. Lines are added on the contract page after creation, so the header fits a dialog well.

### Contract detail (`ContractPage`)

- Findings: Edit used the generated form; "Commercial setup" description cited API-ISS-016; no guidance from Draft to Active; raw dates in header badge, amendments, renewals, documents, history.
- Fixed: Edit uses `ContractHeaderDialog`; plain setup description; `NextStep` (add prices → activate; active → amend/renew until end date); primary button follows the next step; dates formatted (renewal row labels now read "renewal to 8 Dec 2028").
- Deferred: Commercial setup and Add document remain generated ("Is confidential", "Signed evidence reference") — suggestion 1.

### Projects list / detail (`ProjectsPage`, `ProjectPage`)

- Findings: raw dates; "Est." abbreviations; empty state without action; no guidance from Draft; milestone **Status** is a free-text box.
- Fixed: dates, full column names, empty state with action, `NextStep` on Draft.
- Deferred: milestone status stays free text — the contract publishes no milestone status list, so offering a fixed list would invent values (ask Antigravity to publish the enum). The New/Edit project form remains generated ("Project manager employee") — suggestion 1.

### Enquiry pipelines (`PipelinesPage`)

- Findings: Deactivate ran immediately; empty state without action.
- Fixed: deactivate confirmation explaining the effect; empty state with **New pipeline**.
- Deferred: "Colour" is free text in the stage grid (needs a colour cell kind in `LineGrid`).

### Add line dialog (`PricedLineDialog`)

- Fixed: picking a service pre-fills the customer-facing description with the service name; plainer "price later" and manual-price hints that fit quotations, orders and contracts.
- Deferred: the rate is found with a "Find rate" button; the document pages look it up automatically (`PricedLines`). Could be unified later.

## e2e specs changed

- `tests/e2e/production-contracts.spec.ts`: the renewal accessible names and the header period now use readable dates; the spec formats the expected date with `Intl.DateTimeFormat('en-AE', { dateStyle: 'medium', timeZone: 'Asia/Dubai' })`. All other labels/buttons used by the three specs were kept (Contract name, Customer, Create contract matches "Create", Quotation, Notes, Next due date, Schedule, Remove …).
- `production-commercial.spec.ts`, `production-sales-orders.spec.ts`: no change needed.

## Shared component suggestions (for the shared owner)

1. **Label overrides in `ActionSpec` / `ContractForm`** (`labels?: Record<string, string>`, `hints?: Record<string, string>`): the generated forms derive labels from DTO names ("Payment terms days", "Is confidential", "Project manager employee", "Requirement description"). With overrides most remaining dialogs could stay generated and still read plainly.
2. **`humanize`**: map `Pct` → "%", drop a leading "Is ", map `Utc` fields to local date-time inputs (convert on submit) and never show "UTC".
3. **`ConfirmDialog`, `NextStep` and `emptyText`** (now in `features/commercial/commercial-ui.tsx`) belong in `src/shared/ui` for every area.
4. **`DataTable`**: an `emptyAction` prop, so the call to action is not placed inside the description paragraph.
5. **Date display**: a shared `formatDay()` for date-only API values (the commercial `day()` helper) and use it in `ops-ui` `d()`/`dt()` callers.
6. **`LineGrid`**: a colour cell kind (pipelines) and a free-text-with-suggestions kind.
7. API request to Antigravity: publish the project milestone status values and a search parameter on `GET /quotations`.

## Verification

`pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test` (205 passed) and `pnpm build` pass. `pnpm test:e2e` was not run here (fixed ports shared with parallel agents); the lead runs it after merging.
