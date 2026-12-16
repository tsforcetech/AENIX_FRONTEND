import {
  ArrowDownToLine,
  ArrowLeftRight,
  ArrowUpFromLine,
  Banknote,
  BarChart3,
  BookMarked,
  BookOpen,
  Boxes,
  Building,
  Building2,
  Calculator,
  CalendarCheck,
  CalendarClock,
  CalendarRange,
  CarFront,
  CheckCheck,
  ClipboardList,
  Coins,
  CreditCard,
  Database,
  FileMinus,
  FilePlus,
  FileSignature,
  FileSpreadsheet,
  FileText,
  Files,
  FolderKanban,
  HandCoins,
  Handshake,
  History,
  Home,
  Hourglass,
  Landmark,
  ListChecks,
  Lock,
  MessageSquareText,
  Percent,
  PhoneCall,
  PieChart,
  PlusCircle,
  Receipt,
  Repeat,
  Scale,
  Settings,
  ShoppingBag,
  ShoppingCart,
  Split,
  Tags,
  Target,
  TrendingDown,
  TriangleAlert,
  Truck,
  Undo2,
  Upload,
  UserRound,
  Wallet,
  Warehouse,
  type LucideIcon,
} from 'lucide-react';

export interface NavItem {
  label: string;
  to: string;
  icon: LucideIcon;
  /** Real mode: server permission code required to show this item (UX only; the API enforces). */
  permission?: string;
  /** Real mode: show the item when the user holds ANY of these codes (UX only; the API enforces). */
  anyPermission?: readonly string[];
  /** Screen not built yet: shown as "Soon" and not clickable until its work package lands. */
  pending?: boolean;
  /** Phase in DEVELOPMENT-STAGES that delivers the real (API-backed) module. */
  phase: number;
  /** Quick-create: the screen has its own "new" form at `to` (shown as a "+" beside the item). */
  create?: { label: string; to: string; permission?: string };
}

export interface NavGroup {
  label: string;
  /** Secondary group shown collapsed until opened (Accounts sub-groups). */
  collapsible?: boolean;
  /**
   * Live module (UX-002): shown with this icon at the top level. A module with `to` is a single link;
   * otherwise it is an expandable group whose children are text-only.
   */
  icon?: LucideIcon;
  to?: string;
  items: NavItem[];
}

export const staffNavigation: NavGroup[] = [
  {
    label: 'Overview',
    items: [
      { label: 'Dashboard', to: '/home', icon: Home, phase: 10 },
      { label: 'My work', to: '/my-work', icon: ListChecks, phase: 10, pending: true },
      { label: 'Approvals', to: '/approvals', icon: CheckCheck, phase: 10 },
    ],
  },
  {
    label: 'Sales',
    items: [
      { label: 'Enquiries', to: '/enquiries', icon: MessageSquareText, phase: 3 },
      { label: 'Quotations', to: '/quotations', icon: FileText, phase: 3 },
      { label: 'Customer contracts', to: '/contracts', icon: FileSignature, phase: 3 },
      { label: 'Customer projects', to: '/projects', icon: FolderKanban, phase: 3, pending: true },
      { label: 'Sales orders', to: '/sales-orders', icon: ShoppingCart, phase: 3 },
    ],
  },
  {
    label: 'Operations',
    items: [
      { label: 'Jobs (work orders)', to: '/work-orders', icon: Truck, phase: 4 },
      { label: 'Purchase orders', to: '/purchase-orders', icon: ShoppingBag, phase: 4 },
      { label: 'Fleet', to: '/fleet', icon: CarFront, phase: 4 },
      { label: 'Warehouse', to: '/warehouse', icon: Warehouse, phase: 5 },
      { label: 'Billing workbench', to: '/billing', icon: Calculator, phase: 6, pending: true },
      { label: 'Exceptions & claims', to: '/variances', icon: TriangleAlert, phase: 5 },
    ],
  },
  {
    label: 'Accounts',
    items: [
      { label: 'Finance workbench', to: '/accounts', icon: Landmark, phase: 8, pending: true },
      { label: 'Sales invoice', to: '/invoices', icon: Receipt, phase: 7 },
      { label: 'Purchase invoice', to: '/vendor-bills', icon: ClipboardList, phase: 7 },
      { label: 'Receipt voucher', to: '/collections', icon: Wallet, phase: 7 },
      { label: 'Payment voucher', to: '/payments', icon: Banknote, phase: 7 },
      { label: 'Contra voucher', to: '/accounts/contra', icon: ArrowLeftRight, phase: 8, pending: true },
      { label: 'Journal voucher', to: '/accounts/journals', icon: BookOpen, phase: 8, pending: true },
      { label: 'Credit note', to: '/accounts/credit-notes', icon: FileMinus, phase: 7, pending: true },
      { label: 'Debit note', to: '/accounts/debit-notes', icon: FilePlus, phase: 7, pending: true },
      { label: 'Expense voucher', to: '/expenses', icon: CreditCard, phase: 8 },
    ],
  },
  {
    label: 'Receivables & payables',
    collapsible: true,
    items: [
      {
        label: 'Receipt allocation',
        to: '/accounts/receipt-allocation',
        icon: Split,
        phase: 7,
        pending: true,
      },
      {
        label: 'Payment allocation',
        to: '/accounts/payment-allocation',
        icon: Split,
        phase: 7,
        pending: true,
      },
      {
        label: 'Customer advance',
        to: '/accounts/customer-advances',
        icon: HandCoins,
        phase: 7,
        pending: true,
      },
      { label: 'Vendor advance', to: '/accounts/vendor-advances', icon: HandCoins, phase: 7, pending: true },
      {
        label: 'Advance allocation',
        to: '/accounts/advance-allocation',
        icon: Split,
        phase: 7,
        pending: true,
      },
      { label: 'Customer refund', to: '/accounts/customer-refunds', icon: Undo2, phase: 7, pending: true },
      { label: 'Vendor refund', to: '/accounts/vendor-refunds', icon: Undo2, phase: 7, pending: true },
      {
        label: 'Customer account',
        to: '/accounts/customer-accounts',
        icon: UserRound,
        phase: 7,
        pending: true,
      },
      { label: 'Vendor account', to: '/accounts/vendor-accounts', icon: UserRound, phase: 7, pending: true },
      { label: 'Collection management', to: '/collections/follow-up', icon: PhoneCall, phase: 7 },
    ],
  },
  {
    label: 'Banking & cheques',
    collapsible: true,
    items: [
      { label: 'Bank reconciliation', to: '/accounting/bank-reconciliation', icon: Scale, phase: 8 },
      { label: 'PDC receivable', to: '/collections/pdc', icon: CalendarClock, phase: 8 },
      { label: 'PDC payable', to: '/accounts/pdc-payable', icon: CalendarClock, phase: 8, pending: true },
      {
        label: 'Cheque deposit',
        to: '/accounts/cheque-deposit',
        icon: ArrowDownToLine,
        phase: 8,
        pending: true,
      },
      {
        label: 'Cheque clearance',
        to: '/accounts/cheque-clearance',
        icon: CheckCheck,
        phase: 8,
        pending: true,
      },
      {
        label: 'Cheque bounce / return',
        to: '/accounts/cheque-returns',
        icon: Undo2,
        phase: 8,
        pending: true,
      },
      {
        label: 'Bank statement import',
        to: '/accounts/bank-statements',
        icon: FileSpreadsheet,
        phase: 8,
        pending: true,
      },
      { label: 'Petty cash', to: '/accounts/petty-cash', icon: Coins, phase: 8, pending: true },
    ],
  },
  {
    label: 'Accounting management',
    collapsible: true,
    items: [
      {
        label: 'Opening balance',
        to: '/accounts/opening-balances',
        icon: BookMarked,
        phase: 8,
        pending: true,
      },
      { label: 'General ledger', to: '/accounting', icon: BookOpen, phase: 8 },
      { label: 'Accrued vendor costs', to: '/accounting/accruals', icon: Hourglass, phase: 8 },
      {
        label: 'Unbilled revenue',
        to: '/accounts/unbilled-revenue',
        icon: Hourglass,
        phase: 8,
        pending: true,
      },
      {
        label: 'Job & resource costing',
        to: '/accounts/job-costing',
        icon: PieChart,
        phase: 8,
        pending: true,
      },
      { label: 'Cost allocation', to: '/accounts/cost-allocation', icon: Split, phase: 8, pending: true },
      { label: 'Fixed assets', to: '/fixed-assets', icon: Building, phase: 8 },
      {
        label: 'Depreciation',
        to: '/fixed-assets/depreciation',
        icon: TrendingDown,
        phase: 8,
        pending: true,
      },
      { label: 'Prepaid expenses', to: '/accounts/prepaid', icon: CalendarRange, phase: 8, pending: true },
      {
        label: 'Accrued expenses',
        to: '/accounts/accrued-expenses',
        icon: CalendarRange,
        phase: 8,
        pending: true,
      },
      { label: 'Recurring transactions', to: '/accounts/recurring', icon: Repeat, phase: 8, pending: true },
      { label: 'Currency revaluation', to: '/accounts/revaluation', icon: Coins, phase: 8, pending: true },
      { label: 'Budgets', to: '/accounts/budgets', icon: Target, phase: 8, pending: true },
    ],
  },
  {
    label: 'Tax & closing',
    collapsible: true,
    items: [
      { label: 'VAT management', to: '/accounts/vat', icon: Percent, phase: 8, pending: true },
      {
        label: 'VAT reconciliation',
        to: '/accounts/vat-reconciliation',
        icon: Scale,
        phase: 8,
        pending: true,
      },
      { label: 'VAT return', to: '/accounting/vat-return', icon: FileText, phase: 8 },
      { label: 'Month-end closing', to: '/accounting/period-close', icon: CalendarCheck, phase: 8 },
      { label: 'Year-end closing', to: '/accounts/year-end', icon: CalendarCheck, phase: 8, pending: true },
      { label: 'Period lock / reopen', to: '/accounts/period-lock', icon: Lock, phase: 8, pending: true },
    ],
  },
  {
    label: 'Masters',
    items: [
      { label: 'All masters', to: '/masters', icon: Database, phase: 2 },
      { label: 'Customers', to: '/customers', icon: Building2, phase: 2 },
      { label: 'Vendors', to: '/vendors', icon: Handshake, phase: 2 },
      { label: 'Services & rates', to: '/services', icon: Tags, phase: 2 },
    ],
  },
  {
    label: 'Insights',
    items: [
      { label: 'Reports', to: '/reports', icon: BarChart3, phase: 10 },
      { label: 'Audit log', to: '/audit', icon: History, phase: 10 },
    ],
  },
];

export const settingsNav: NavItem = { label: 'Settings', to: '/settings', icon: Settings, phase: 1 };

export const customerPortalNavigation: NavGroup[] = [
  {
    label: 'Customer portal',
    items: [
      { label: 'Dashboard', to: '/portal', icon: Home, phase: 9 },
      { label: 'New service request', to: '/portal/requests/new', icon: PlusCircle, phase: 9, pending: true },
      { label: 'Quotations', to: '/portal/approvals', icon: FileText, phase: 9 },
      { label: 'Contracts', to: '/portal/contracts', icon: FileSignature, phase: 9, pending: true },
      { label: 'My jobs', to: '/portal/jobs', icon: Truck, phase: 9, pending: true },
      { label: 'Upload product list', to: '/portal/product-lists', icon: Upload, phase: 9, pending: true },
      { label: 'My stock', to: '/portal/stock', icon: Boxes, phase: 9, pending: true },
      { label: 'Release request', to: '/portal/releases', icon: ArrowUpFromLine, phase: 9, pending: true },
      { label: 'Documents', to: '/portal/documents', icon: Files, phase: 9, pending: true },
      { label: 'Invoices & statement', to: '/portal/invoices', icon: Receipt, phase: 9 },
    ],
  },
];

export const vendorPortalNavigation: NavGroup[] = [
  {
    label: 'Vendor portal',
    items: [
      { label: 'Dashboard', to: '/vendor-portal', icon: Home, phase: 9 },
      {
        label: 'Purchase orders',
        to: '/vendor-portal/purchase-orders',
        icon: ShoppingBag,
        phase: 9,
        pending: true,
      },
      { label: 'Assigned jobs', to: '/vendor-portal/assignments', icon: Truck, phase: 9 },
      { label: 'Update work status', to: '/vendor-portal/status', icon: ListChecks, phase: 9, pending: true },
      { label: 'Upload GRN', to: '/vendor-portal/grn', icon: ArrowDownToLine, phase: 9, pending: true },
      {
        label: 'Release orders',
        to: '/vendor-portal/releases',
        icon: ArrowUpFromLine,
        phase: 9,
        pending: true,
      },
      { label: 'Upload POD', to: '/vendor-portal/pod', icon: Upload, phase: 9, pending: true },
      {
        label: 'Submit invoice',
        to: '/vendor-portal/invoices',
        icon: ClipboardList,
        phase: 9,
        pending: true,
      },
      { label: 'Documents', to: '/vendor-portal/documents', icon: Files, phase: 9, pending: true },
      { label: 'Payment statement', to: '/vendor-portal/bills', icon: Banknote, phase: 9 },
    ],
  },
];
