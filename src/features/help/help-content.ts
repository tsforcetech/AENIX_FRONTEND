/**
 * In-app help (HELP-001): one entry per live screen — where to open it, what it is for, the steps to use it and
 * the permission it needs. Text only; permission names are shown for guidance, the server authorises every call.
 */
export interface HelpScreen {
  /** Screen name. */
  n: string;
  /** Where to open it. */
  p: string;
  /** What it does. */
  w: string;
  /** Steps. */
  s: string[];
  /** Permission needed. */
  perm: string;
}
export interface HelpModule {
  id: string;
  name: string;
  intro: string;
  screens: HelpScreen[];
}

export const HELP_MODULES: HelpModule[] = [
  {
    id: 'home',
    name: 'Home',
    intro: 'Your starting page after sign-in.',
    screens: [
      {
        n: 'Home',
        p: 'Side menu → Home',
        w: 'Shows your tasks, recent records, quick links and dashboard tiles for the areas you work in.',
        s: [
          'Click a tile to open the list behind it.',
          'Use Customise to choose and arrange tiles; the app remembers your layout.',
          'Use the + New button at the top to start a new document.',
        ],
        perm: '(everyone)',
      },
    ],
  },
  {
    id: 'pricing',
    name: 'Items & pricing',
    intro:
      'What you sell and at what price: services, packages, price lists, rate cards and price overrides.',
    screens: [
      {
        n: 'Services',
        p: 'Items & pricing → Services',
        w: 'The services you bill: storage, handling, transport and so on, with unit, VAT type, standard price and, for authorised users, cost and default vendor.',
        s: [
          'Click New service, enter name, category, unit and VAT type.',
          'Set a standard price. It fills in automatically on quotations when there is no agreed rate.',
          'Edit or deactivate from the row icons. Deactivated services stay on old documents.',
        ],
        perm: 'master.service.view / manage',
      },
      {
        n: 'Service packages',
        p: 'Items & pricing → Service packages',
        w: 'Bundles of services sold together, with an optional package discount.',
        s: [
          'New package → add services and quantities.',
          'Set the package discount; it is spread across the lines on the quotation.',
        ],
        perm: 'master.package.view / manage',
      },
      {
        n: 'Price lists',
        p: 'Items & pricing → Price lists',
        w: 'General selling prices that apply to all or a group of customers.',
        s: [
          'New price list → choose currency and validity dates.',
          'Add lines per service with unit and rate.',
          'Submit and approve before it is used.',
        ],
        perm: 'pricing.price_list.view / manage',
      },
      {
        n: 'Selling rate cards',
        p: 'Items & pricing → Selling rate cards',
        w: 'Agreed rates for a specific customer, and optionally for one of their projects or sites.',
        s: [
          'New rate card → pick the customer (and project/site if the rate applies only there).',
          'Add service lines with rate, unit and minimum charge.',
          'Approve. Quotations for that customer then use these rates automatically and lock the price.',
        ],
        perm: 'pricing.selling_rate.view / manage',
      },
      {
        n: 'Buying rate cards',
        p: 'Items & pricing → Buying rate cards',
        w: 'Rates your vendors charge you. Used to work out cost and margin on quotations.',
        s: [
          'New rate card → pick the vendor.',
          'Add service lines with buying rate.',
          'Approve. Planned vendors on quotation lines pull cost from here.',
        ],
        perm: 'pricing.buying_rate.view / manage',
      },
      {
        n: 'Rate lookup',
        p: 'Items & pricing → Rate lookup',
        w: 'Check which rate applies to a customer and service on a date, and why.',
        s: [
          'Choose customer, service and date.',
          'The result shows the winning rate and its source (rate card, price list or standard price).',
          'Buying rates need the buying rate view permission. Selling rates need selling rate view, price list view or quotation view/manage. You only see the rate types you may look up.',
        ],
        perm: 'buying: pricing.buying_rate.view; selling: pricing.selling_rate.view, pricing.price_list.view or commercial.quotation.view / manage',
      },
      {
        n: 'Price overrides',
        p: 'Items & pricing → Price overrides',
        w: "Requests to quote a different price than the customer's agreed rate, and their approval.",
        s: [
          'On a saved quotation line with an agreed rate, click Request a different price, enter the price and reason.',
          'An approver opens Price overrides, filters Requested, and clicks Approve or Reject with a reason.',
          'Back on the quotation, click Apply approved price on that line.',
          'You cannot approve your own request: Approve is turned off on it with "Another approver must approve your own request". You can still Reject it.',
        ],
        perm: 'pricing.override / pricing.override.approve',
      },
    ],
  },
  {
    id: 'sales',
    name: 'Sales',
    intro: 'Customers, the sales pipeline, quotations, contracts, sales orders, invoices and money received.',
    screens: [
      {
        n: 'Customers',
        p: 'Sales → Customers',
        w: 'Customer master: legal name, TRN, addresses, contacts, credit terms, documents and default discount.',
        s: [
          'New customer → name, type, TRN, currency, payment terms.',
          'Add contacts and addresses on the customer page.',
          'Attach trade licence and other required documents.',
        ],
        perm: 'master.customer.view / manage',
      },
      {
        n: 'Enquiries',
        p: 'Sales → Enquiries (+ New enquiry)',
        w: 'Leads and customer requests, shown as a board by pipeline stage or as a list.',
        s: [
          'New enquiry → customer (or prospect), source, type, what they need, and pick the Pipeline (below Needed by).',
          'An enquiry without a pipeline has no Move stage: open Edit and pick one. The pipeline can be changed until the enquiry first moves stage. Mark a pipeline as default so new enquiries get it.',
          'Pick the pipeline at the top; drag a card or use Move stage to progress it.',
          'Open an enquiry to log activities, then click Create quotation.',
          'Edit opens the same screen as New enquiry: change the customer or prospect, contact, source, type, pipeline, follow-up and every service (change, remove or add rows), then Save once. Nothing is saved if the server refuses; your changes stay on screen.',
          'Delete (bin on the list row, or More → Delete enquiry) removes a test or mistaken enquiry from every list. It is not offered once the enquiry is converted, and the server refuses while a quotation or sales order is linked: delete the draft quotation first.',
        ],
        perm: 'commercial.enquiry.view / manage / delete / pipeline_move',
      },
      {
        n: 'Quotations',
        p: 'Sales → Quotations (+ New quotation)',
        w: 'Priced offers with lines, discounts, a structured proposal, terms and a branded PDF.',
        s: [
          'New quotation (or Quick quote) → customer, then pick a template if you have one.',
          'Add services: the agreed rate fills in and is locked; with no agreed rate, type the price.',
          'Add whole-quotation discount, proposal sections, terms, required documents and pay-to bank.',
          'Edit opens the full screen (Draft only): change details, proposal and lines. Under each line, Line details holds its discount (and the customer default discount), charge type, "rate shown as", minimum charge and charging period, project and site, planned vendor and estimated cost.',
          'Save once: everything is saved together. If the server refuses anything, nothing is saved, the reason is shown and your changes stay on screen. If someone else changed the quotation meanwhile, click Reload the latest version.',
          'Service package lines keep the package price: keep or remove a whole package together.',
          'A typed (manual) price needs the manual price permission. Cost shows only if you may see cost; typing a cost needs cost management.',
          "Submit → approve → send. Record Accepted with the signatory's name, position and date.",
          'Use Duplicate to copy a quotation, or Save as template to reuse it.',
          'Delete (bin on the list row, or More → Delete quotation) removes a Draft quotation from every list. Submitted or later quotations, and drafts linked to a sales order, contract or job, cannot be deleted: cancel them instead.',
        ],
        perm: 'commercial.quotation.view / manage / delete / approve',
      },
      {
        n: 'Contracts',
        p: 'Sales → Contracts',
        w: 'Long-term agreements with a customer: rates, validity, amendments and billing ledger.',
        s: [
          'Create from an accepted quotation, or new.',
          'Use Amend for changes; the history stays.',
          'The Overview tab shows the billing summary.',
          'On an active contract, More actions → Create sales order or Create job: enter the service date and a quantity per service. If that job was already created, it says so and opens it. If the server says it already received this conversion with other details, check the existing jobs; Start a separate conversion only if you want another.',
        ],
        perm: 'commercial.contract.view / manage; sales_order.convert; operations.job.convert',
      },
      {
        n: 'Projects',
        p: 'Sales → Projects',
        w: 'Customer projects or sites that group quotations, rates, jobs and invoices.',
        s: [
          'New project → customer, name, site.',
          'Pick the project on rate cards, quotations and invoices to keep them together.',
        ],
        perm: 'commercial.project.view / manage',
      },
      {
        n: 'Sales orders',
        p: 'Sales → Sales orders (+ New sales order)',
        w: 'Confirmed orders, created from a quotation or directly. They drive jobs and billing.',
        s: [
          'Create from an accepted quotation, or New sales order.',
          'Check lines and discounts carried from the quotation.',
          "Edit opens the full screen (Draft only): change details and lines; Line details holds a line's discount, project and site, planned vendor and estimated cost. Lines from a quotation or contract keep their agreed price and quantity: keep or remove them.",
          'Save once: everything is saved together or nothing is; on a refusal your changes stay on screen with the reason.',
          'Confirm; the Billing tab shows what has been invoiced.',
          'On a confirmed order, More actions → Create job makes a draft job with the remaining quantities and opens it. If that job was already created, it says so and opens it. If the server says it already received this conversion with other details, check the existing jobs; Start a separate conversion only if you want another.',
        ],
        perm: 'commercial.sales_order.view / manage; operations.job.convert + allocate',
      },
      {
        n: 'Invoices',
        p: 'Sales → Invoices',
        w: 'Sales invoices with service period, contact, branch and TRN, pay-to bank and project.',
        s: [
          'New invoice, or Create sales invoice from a billing preparation.',
          'Fill service period, contact, branch and pay-to bank; lines can carry their own period.',
          'Submit → approve → post. Print Invoice; the tax invoice appears once posted with VAT.',
          'For a posted invoice: More actions → Create credit note.',
          'New pro-forma gives the customer a priced document with estimated VAT; it is not a tax invoice and does not post.',
          'Sales → Pro-forma invoices lists every pro-forma.',
        ],
        perm: 'finance.sales_invoice.view / prepare / approve',
      },
      {
        n: 'Pro-forma invoices',
        p: 'Sales → Pro-forma invoices (+ New pro-forma)',
        w: 'Every pro-forma invoice, filtered and sorted on the server. A pro-forma is not a tax invoice and never posts.',
        s: [
          'Pick a status in the title, search by number, customer or evidence, or use Filter for customer, issue dates and sort order.',
          'Click a row (or Open) to see the pro-forma and its lines.',
          'Source shows the sales order, contract, job or project when every line shares one; "See detail" means none or several — the detail page shows each line.',
          'New pro-forma creates one. Converting a pro-forma to an invoice is not available here.',
        ],
        perm: 'finance.sales_invoice.view; finance.proforma.manage to create',
      },
      {
        n: 'Payments received',
        p: 'Sales → Payments received',
        w: 'Customer receipts, matched against open invoices.',
        s: [
          'New receipt → customer, amount, method, bank.',
          'Allocate to open invoices.',
          'Submit and approve.',
        ],
        perm: 'finance receipts view / manage',
      },
      {
        n: 'Customer advances',
        p: 'Sales → Customer advances',
        w: 'Money received before an invoice exists.',
        s: ['Record the advance, then apply it to invoices later.'],
        perm: 'finance customer advance',
      },
      {
        n: 'Customer refunds',
        p: 'Sales → Customer refunds',
        w: 'Paying money back to a customer. Needs a second person to approve.',
        s: ['New refund → customer, amount, reason.', 'Submit. Another user with approve rights approves.'],
        perm: 'finance customer refund view / prepare / approve',
      },
      {
        n: 'Receivables',
        p: 'Sales → Receivables',
        w: 'Who owes what, by age band, with statements.',
        s: ['Filter by customer or age.', 'Open a customer to see open items and print a statement.'],
        perm: 'finance.ar.view',
      },
      {
        n: 'Credit policies',
        p: 'Sales → Credit policies',
        w: 'Credit limits and terms per customer or category.',
        s: ['Set limit and days; orders over the limit are flagged.'],
        perm: 'finance.ar.view',
      },
    ],
  },
  {
    id: 'ops',
    name: 'Operations',
    intro: 'Jobs, fleet, warehouse, billing workbench and the exceptions register.',
    screens: [
      {
        n: 'Jobs',
        p: 'Operations → Jobs',
        w: 'A job is the work order: what is done for the customer, linked to the sales order.',
        s: [
          'Create from a sales order, or New job.',
          'From a confirmed sales order or an active contract, use More actions → Create job there; the new job opens as a draft.',
          'The Fleet, warehouse & billing tab lists linked GRNs, dispatches, trips and the billing ledger.',
          'Close the job when the work is complete.',
        ],
        perm: 'operations.job.view / manage',
      },
      {
        n: 'Fleet & trips',
        p: 'Operations → Fleet & trips',
        w: 'Trips, vehicles, drivers, fuel and maintenance.',
        s: ['New trip → vehicle, driver, route, job.', 'Record start, end, fuel and expenses.'],
        perm: 'operations.fleet.trip_view',
      },
      {
        n: 'Warehouse',
        p: 'Operations → Warehouse',
        w: 'The warehouse workspace: receiving (GRN), outbound, stock, setup and the Documents tab.',
        s: [
          'Choose the warehouse at the top.',
          'Inbound: product list → GRN → verify (count, split into pallets, record exceptions).',
          'Outbound: request → release order → dispatch (driver, phone, delivery note) → proof of delivery.',
          'Customer GRN / delivery confirmation open the saved copy; a release order has a Vendor view; Capacity & billing → Rebuild occupancy previews first (saving snapshots asks again).',
          'A GRN or POD lists its saved outputs under Outputs (number, version, file, generated time, PDF status); Open reads the saved copy and never creates a new one. "No generated outputs" means none yet.',
        ],
        perm: 'operations.warehouse.view',
      },
      {
        n: 'Stock on hand',
        p: 'Operations → Stock on hand',
        w: 'Current stock per item, in base unit, packs and pallets as the server calculates them.',
        s: [
          'Search an item; click a row to see its stock lines.',
          'Lots expiring soon are counted at the top.',
        ],
        perm: 'operations.warehouse.stock_inquiry',
      },
      {
        n: 'Lots & expiry',
        p: 'Operations → Lots & expiry',
        w: 'Every lot with production and expiry dates, origin, HS code, pallet, location and receipts.',
        s: [
          'Filter Expiring within N days for a near-expiry list.',
          'Open the GRN a lot came from by its link.',
        ],
        perm: 'operations.warehouse.stock_inquiry',
      },
      {
        n: 'Pallets',
        p: 'Operations → Pallets',
        w: 'Pallets / LPNs and their status.',
        s: [
          'Register pallets, or split a GRN line into pallets during verification.',
          'Needs the warehouse master-manage permission to register.',
        ],
        perm: 'operations.warehouse.stock_inquiry / master_manage',
      },
      {
        n: 'Stock ageing',
        p: 'Operations → Stock ageing',
        w: 'How long stock has been held, in age bands, as of a date.',
        s: ['Pick the as-of date; lots with no receipt date show under Unknown.'],
        perm: 'operations.warehouse.stock_inquiry',
      },
      {
        n: 'Items',
        p: 'Operations → Items',
        w: 'Warehouse products with pack levels (piece, carton, pallet), weights, sizes, CBM and shelf-life days.',
        s: [
          'New item → code, name, customer, base unit.',
          'Add pack levels with how many of the level below each holds.',
          'Edit or deactivate from the item page. Shelf-life rules are reached from here.',
        ],
        perm: 'operations.warehouse.view / master_manage',
      },
      {
        n: 'Warehouse documents',
        p: 'Operations → Warehouse documents',
        w: 'Server lists of GRNs, product lists, outbound requests, release orders, dispatches, proofs of delivery and more.',
        s: ['Pick the document type in the tabs, filter by status or date, open a record.'],
        perm: 'operations.warehouse.grn_view',
      },
      {
        n: 'Stock reconciliation',
        p: 'Operations → Stock reconciliation',
        w: 'Compare a vendor or customer stock statement with system stock.',
        s: [
          'Import the statement under Data imports (vendor/customer stock statement).',
          'Open the reconciliation and review differences.',
          'Create stock count to physically check the differences.',
        ],
        perm: 'operations.warehouse.stock_inquiry',
      },
      {
        n: 'Stock statement',
        p: 'Operations → Stock statement',
        w: 'Opening, in, out and closing stock for a period, per customer.',
        s: ['Choose customer and period; export to Excel or CSV.'],
        perm: 'operations.warehouse.stock_inquiry',
      },
      {
        n: 'Damage report',
        p: 'Operations → Damage report',
        w: 'Monthly damage and discrepancy report, also available to customers in their portal.',
        s: ['Pick month and customer; print or export.'],
        perm: 'operations.warehouse.inbound_view',
      },
      {
        n: 'Multi-site storage billing',
        p: 'Operations → Multi-site storage billing',
        w: 'Storage charges across several warehouses, with an annexure.',
        s: [
          'Preview first: nothing is saved.',
          'Save for review, then Confirm charges (or Reject / Ask for correction).',
          'Import vendor daily pallets if the vendor supplies them.',
        ],
        perm: 'operations.warehouse.storage_calculate',
      },
      {
        n: 'Billing workbench',
        p: 'Operations → Billing workbench',
        w: 'Prepares invoices from completed work: billable items, preparations, history and exceptions.',
        s: [
          'Review billable items, create a preparation.',
          'Resolve billing exceptions (assign, resolve).',
          'Create sales invoice from a reserved preparation.',
          'Automation runs: see each billing run and its items. Run now (billing.automation.run) previews first — the preview shows what would be charged and creates nothing; tick the confirmation and Run billing to create the charges. Contract recurring can be limited to a customer and a contract, storage to a customer and a warehouse, handling to a customer; a customer, contract or warehouse you may not bill is refused, never widened.',
        ],
        perm: 'operations.billing.view',
      },
      {
        n: 'Exceptions',
        p: 'Operations → Exceptions',
        w: 'One register of exceptions from across the system.',
        s: [
          'Filter by area, status, severity, owner, customer, warehouse or date.',
          'Assign or reassign an owner.',
          'Billing exceptions: Resolve here with a reason or notes (operations.billing.exception_manage).',
          'Receiving, dispatch, purchase and portal exceptions: Resolve on source screen opens the record to resolve it there.',
          'Resolution details shows where an exception is resolved and the permission that needs.',
        ],
        perm: 'operations.warehouse.outbound_view; resolve: operations.billing.exception_manage',
      },
    ],
  },
  {
    id: 'purchases',
    name: 'Purchases',
    intro: 'Vendors, purchase orders, bills and payments to vendors.',
    screens: [
      {
        n: 'Vendors',
        p: 'Purchases → Vendors',
        w: 'Vendor master: name, TRN, contacts, bank accounts and categories.',
        s: ['New vendor → name, category, TRN, payment terms.'],
        perm: 'master.vendor.view / manage',
      },
      {
        n: 'Purchase orders',
        p: 'Purchases → Purchase orders',
        w: 'Orders to vendors with lines and VAT code picked from VAT rates.',
        s: [
          "New PO → vendor, lines, VAT code (all lines must match the order's code).",
          'Submit → approve → send to vendor.',
        ],
        perm: 'operations.procurement.po_view / manage',
      },
      {
        n: 'Bills',
        p: 'Purchases → Bills',
        w: 'Vendor invoices received, with the original attached.',
        s: ['New bill → vendor, invoice number and date, attach the PDF.', 'Submit and approve.'],
        perm: 'finance purchase invoice view / prepare',
      },
      {
        n: 'Vendor invoice matching',
        p: 'Purchases → Vendor invoice matching',
        w: 'Match vendor bills to POs and receipts.',
        s: ['Pick the bill, match lines, review differences.'],
        perm: 'operations.procurement.invoice_match_prepare',
      },
      {
        n: 'Purchase variances',
        p: 'Purchases → Purchase variances',
        w: 'Price and quantity differences between PO, receipt and bill.',
        s: ['Review and explain each variance.'],
        perm: 'operations.procurement.po_view',
      },
      {
        n: 'Payments made, Vendor advances, Vendor refunds',
        p: 'Purchases → …',
        w: 'Paying vendors, advances paid before a bill, and refunds from vendors.',
        s: ['New payment → vendor, amount, bank, allocate to bills.', 'Submit and approve.'],
        perm: 'finance vendor payment / advance / refund',
      },
      {
        n: 'Payables',
        p: 'Purchases → Payables',
        w: 'What you owe, by vendor and age.',
        s: ['Filter by vendor; open to see open bills.'],
        perm: 'finance.ap_settlement.view (ageing, open items, statement) or finance.ap.view (completed, not invoiced)',
      },
    ],
  },
  {
    id: 'banking',
    name: 'Banking',
    intro: 'Bank and cash accounts, statements, reconciliation and cheques.',
    screens: [
      {
        n: 'Bank & cash accounts',
        p: 'Banking → Bank & cash accounts',
        w: "Your company's bank and cash accounts. Numbers are masked.",
        s: ['New account → bank, currency, type, ledger account.'],
        perm: 'finance.funding_account.select',
      },
      {
        n: 'Remittance accounts',
        p: 'Banking → Remittance accounts',
        w: 'Which bank accounts may be printed as pay-to on quotations and invoices.',
        s: ['Open an account to edit its remittance details; full details show only while editing.'],
        perm: 'finance.funding_account.manage',
      },
      {
        n: 'Bank statements',
        p: 'Banking → Bank statements',
        w: 'Import bank statements and see imported ones.',
        s: ['Import a statement file, then open it to see its lines.'],
        perm: 'finance bank reconciliation view',
      },
      {
        n: 'Bank reconciliation',
        p: 'Banking → Bank reconciliation',
        w: 'Match statement lines with system entries.',
        s: ['Start a session or Resume an open one.', 'Match lines; finish when the difference is zero.'],
        perm: 'finance.bank_rec.view / match',
      },
      {
        n: 'Cheques received, Cheques issued, Contra, Vendor bank accounts',
        p: 'Banking → …',
        w: "Post-dated cheques in and out, transfers between your own accounts, and vendors' bank details.",
        s: [
          'Record the cheque or transfer, then deposit, clear or bounce it as it happens.',
          'A contra between currencies may use an exchange-rate override only with the FX override permission.',
          'On a cheque: Move custody, Present to bank (received) or Hand over / Mark presented (issued) record the step only; clearing and bouncing post and wait for sign-off.',
        ],
        perm: 'finance cheque / contra / vendor bank',
      },
    ],
  },
  {
    id: 'accountant',
    name: 'Accountant',
    intro:
      'Journals, chart of accounts, VAT, periods and financial reports. Posting rules need accountant sign-off.',
    screens: [
      {
        n: 'Finance workbench',
        p: 'Accountant → Finance workbench',
        w: 'Documents waiting for you: to prepare, approve or post.',
        s: ['Open a document from the queue and act on it.'],
        perm: 'finance.invoice.view',
      },
      {
        n: 'Journals and Journal register',
        p: 'Accountant → Journals / Journal register',
        w: 'Manual journal vouchers and the full register of entries.',
        s: [
          'New journal → balanced debit and credit lines, reason.',
          "The preparer can't approve their own journal.",
        ],
        perm: 'finance journal view / prepare',
      },
      {
        n: 'Chart of accounts, Cost centres',
        p: 'Accountant → …',
        w: 'The account structure and cost centres used on every entry.',
        s: ["Changes need the accountant's approval."],
        perm: 'finance.invoice.view',
      },
      {
        n: 'Opening balances',
        p: 'Accountant → Opening balances',
        w: 'Balances carried in when you start using AENIX.',
        s: ['Enter per account, customer and vendor; submit and approve.'],
        perm: 'finance opening balance',
      },
      {
        n: 'VAT',
        p: 'Accountant → VAT',
        w: 'VAT return figures and VAT on documents.',
        s: [
          'Choose the period and review boxes.',
          'Tax facts lists the sales and purchase VAT facts per period and party (finance.tax.review).',
        ],
        perm: 'finance.vat.view',
      },
      {
        n: 'Periods & closing',
        p: 'Accountant → Periods & closing',
        w: 'Financial years and monthly periods: open, soft close, hard close.',
        s: ['A hard close is refused while AP, AR or GL controls are still open; the screen says which.'],
        perm: 'finance.invoice.view',
      },
      {
        n: 'Exchange rates',
        p: 'Accountant → Exchange rates',
        w: 'Daily rates between currencies.',
        s: ['Add the rate per currency and date.'],
        perm: 'finance.journal.view',
      },
      {
        n: 'Financial reports',
        p: 'Accountant → Financial reports',
        w: 'Trial balance, profit and loss, balance sheet, ledgers.',
        s: [
          'Pick the report and period; export or print.',
          'Also: collections, advance balances, realised FX, unbilled and deferred revenue, and settlement reconciliations (read only).',
        ],
        perm: 'each tab has its own: finance.statement.view, journal, reconciliation, collection, advance, revenue review, VAT or AP settlement view',
      },
    ],
  },
  {
    id: 'masters',
    name: 'Masters',
    intro:
      'Lists the rest of the app picks from. All open from the side menu → Masters, grouped by area, with a search box.',
    screens: [],
  },
  {
    id: 'settings',
    name: 'Settings',
    intro: 'Company-wide set-up. Open the gear in the side menu.',
    screens: [
      {
        n: 'Company profile & setup status',
        p: 'Settings → Organisation',
        w: 'Company details, branches, and a checklist of set-up still missing, including services with incomplete set-up.',
        s: ['Work through the setup status list; each item links to its screen.'],
        perm: '(admin)',
      },
      {
        n: 'Users',
        p: 'Settings → Users & access → Users',
        w: 'Staff and portal accounts.',
        s: [
          'Create (with a password) or Invite user (they set their own password); you can tick staff roles straight away.',
          'Open a user → Roles → tick → Save roles. Saving ends their sessions; they sign in again to get the new access.',
          'Permissions tab: Grant (allow) or Deny (restrict). Remove restriction lifts a deny on someone else; you cannot change your own access.',
          'If the server says you lack the authority, the message explains why; Ask for approval appears only when a second admin can approve it.',
        ],
        perm: 'identity.users.view / manage',
      },
      {
        n: 'Roles & permissions',
        p: 'Settings → Users & access → Roles & permissions',
        w: 'Roles and the permissions each role grants.',
        s: [
          'New role, or open one → tick permissions → Save permissions. High risk is only a label: authorized admins save directly.',
          'Users holding the role are signed out and get the new access at their next sign-in.',
        ],
        perm: 'identity.roles.view / manage',
      },
      {
        n: 'Privilege approvals',
        p: 'Settings → Users & access → Privilege approvals',
        w: 'Requests raised when the server refused a high-risk role or security permission because the admin had no delegation authority.',
        s: ["Open a request, check it, Approve or Reject. You can't approve your own."],
        perm: 'identity.approvals.manage',
      },
      {
        n: 'Portal access, Portal administration',
        p: 'Settings → Users & access',
        w: 'Customer and vendor portal users and invitations.',
        s: [
          'Invite a portal user; the email status shows Queued, Delivered or Outcome unknown. Resend is hidden while unknown.',
        ],
        perm: 'identity.users.view or identity.parties.bind / portal.admin.view',
      },
      {
        n: 'Security audit, Sign-in security',
        p: 'Settings → Users & access',
        w: 'Who did what in user admin; your own two-step sign-in and recovery codes.',
        s: ['Turn on two-step sign-in and save your recovery codes.'],
        perm: 'identity.audit.view / (everyone)',
      },
      {
        n: 'Enquiry pipelines',
        p: 'Settings → Sales & customers → Enquiry pipelines',
        w: 'The stages enquiries move through.',
        s: ['New pipeline → add stages in order, mark won and lost stages.', 'Set one as default.'],
        perm: 'commercial.config.view / manage',
      },
      {
        n: 'Quotation templates',
        p: 'Settings → Sales & customers → Quotation templates',
        w: 'Reusable proposals with sections, services, packages and validity.',
        s: [
          'New template, or Save as template from a quotation.',
          'Activate it to make it available when creating quotations.',
        ],
        perm: 'commercial.config.view / manage',
      },
      {
        n: 'Taxes, Regional & currency, Accounting set-up, Items & billing set-up, Transport & fleet, Documents & printing',
        p: 'Settings → each card',
        w: 'Shortcuts to the masters behind each area: VAT types and rates, currencies, units, numbering, payment methods, charge types, billing profiles, vehicles, routes, document types, print layouts.',
        s: ['Open the card and the master you need.'],
        perm: 'per master',
      },
      {
        n: 'Notifications & automation',
        p: 'Settings → Notifications & automation',
        w: 'Your notifications, notification set-up and preferences, delivery history and the automation monitor (kinds of work, runs, system events).',
        s: [
          'Choose which notifications you get and by which channel; mandatory ones are locked.',
          'Retry a failed delivery or system event from its row.',
        ],
        perm: 'notifications.view / automation.dashboard.view',
      },
      {
        n: 'Data imports',
        p: 'Settings → Data import',
        w: 'Bring in customers, items, product lists, stock statements and more from Excel or CSV.',
        s: [
          'Choose the import type, upload, map columns (save the mapping as a profile), check, then import.',
        ],
        perm: 'operations.imports.view',
      },
    ],
  },
  {
    id: 'reports',
    name: 'Reports & documents',
    intro: 'Analysis and every generated document in one place.',
    screens: [
      {
        n: 'Reports',
        p: 'Side menu → Reports',
        w: 'Report catalogue with filters per report and drill-through to records.',
        s: ['Pick a report, fill its filters, run.', 'Click Open record on a row to go to the document.'],
        perm: 'reports catalogue',
      },
      {
        n: 'Documents',
        p: 'Side menu → Documents',
        w: 'Every PDF the system has produced, with email delivery history.',
        s: ['Search by number or type; download again.', 'A failed email delivery can be retried.'],
        perm: 'documents.history.view',
      },
      {
        n: 'Customer and vendor portals',
        p: 'Separate portal sign-in',
        w: 'Customers see their documents, stock, damage report and stock statement; vendors see their POs, jobs, release orders and payments, and send goods received notes.',
        s: [
          'Invite them from Settings → Portal administration.',
          'Vendors: Goods received notes → choose one of your warehouses; where it is linked to you only through a job, choose the job too. Submitting sends it for review — stock is not received until the warehouse confirms.',
          'Vendors: Jobs shows one row per job and purchase order; status updates are for PO-linked jobs.',
        ],
        perm: 'portal roles',
      },
    ],
  },
];

export const HELP_MASTERS: Record<string, string[]> = {
  Organisation: ['Branches', 'Business divisions', 'Departments', 'Designations', 'Employees', 'Warehouses'],
  'Parties & services': [
    'Customers',
    'Vendors',
    'Company types',
    'Industries',
    'Customer categories',
    'Vendor categories',
    'Services',
    'Service categories',
    'Service packages',
    'Product categories',
    'Packaging types',
    'Execution methods',
  ],
  Commercial: [
    'Enquiry sources',
    'Enquiry types',
    'Activity types',
    'Lost reasons',
    'Payment terms',
    'Commercial terms',
    'Incoterms',
    'Contract types',
    'Contract amendment types',
    'Project types',
  ],
  Pricing: ['Charge types', 'Billing frequencies', 'Billing profiles', 'Handling rates', 'Storage rates'],
  Tax: ['VAT types', 'VAT rates'],
  Accounts: [
    'Chart of accounts',
    'Account groups',
    'Cost centres',
    'Banks',
    'Company bank & cash accounts',
    'Payment methods',
    'Document numbering',
    'Exchange rates (accounts)',
  ],
  'Geography & currency': [
    'Countries',
    'States / emirates',
    'Cities',
    'Currencies',
    'Exchange rates',
    'Units of measure',
    'UOM conversions',
  ],
  'Transport & fleet': [
    'Vehicles',
    'Vehicle types',
    'Drivers',
    'Driver allowance types',
    'Equipment',
    'Equipment types',
    'Fuel types',
    'Maintenance types',
    'Routes',
    'Transport locations / ports',
    'Cost allocation profiles',
  ],
  Documents: [
    'Document types',
    'Document categories',
    'Document print formats',
    'Party document requirements',
  ],
};

export const HELP_FLOW: [string, string][] = [
  ['Enquiry', 'Log the request, move it through pipeline stages'],
  ['Quotation', 'Price it, add proposal, submit, approve, send, accept'],
  ['Sales order', 'Confirm the order (from the quotation or new)'],
  ['Job', 'Do the work: warehouse, fleet, services'],
  ['Billing', 'Workbench turns completed work into a preparation'],
  ['Invoice', 'Create, approve, post, print the tax invoice'],
  ['Payment', 'Record the receipt and allocate it to the invoice'],
];

export const HELP_GLOSSARY: [string, string][] = [
  [
    'Agreed rate',
    'A customer-specific rate from a rate card or price list. It fills in automatically and is locked on the quotation.',
  ],
  [
    'Standard price',
    "The service's default price, used when the customer has no agreed rate. You may type over it.",
  ],
  ['Price override', 'An approved exception to the agreed rate for one quotation line.'],
  ['GRN', 'Goods received note: the record of goods arriving in the warehouse.'],
  ['Release order', 'Instruction to release goods from the warehouse for dispatch.'],
  ['POD', 'Proof of delivery: signed confirmation the goods arrived. Prints once verified.'],
  ['Lot', 'A batch of an item with the same production/expiry date and origin.'],
  ['Pallet / LPN', 'A pallet and its licence-plate number used to track it.'],
  ['FEFO', 'First expiry, first out: the server picks lots expiring soonest first.'],
  ['Billing preparation', 'A reserved group of billable charges ready to become an invoice.'],
  ['Credit note', 'Reduces a posted invoice; tied to the original invoice lines.'],
  ['Segregation of duties', "The person who prepares a sensitive document can't approve it."],
  [
    'Privilege request',
    'A request to grant a high-risk role or permission, approved by a second administrator.',
  ],
  ['Hard close', 'Locking a period so no more entries can post into it.'],
];
