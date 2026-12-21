import { useSession } from '@/shared/auth/session';
import { hasPermission } from '@/shared/permissions/permissions';
import type { PackLevel } from './stock-logic';
import { WH, WH_PERM, useWhGet, withQuery } from './wh-api';

/**
 * Warehouse products and stock — DELTA-1221 (backend 5d7d4cf, contract openapi-v1.json):
 *   BE-168/170/177 product master with `packLevels[]`, extended fields, PUT + deactivate with stamp;
 *   BE-169 server multi-level quantities (`levelQuantities`, `displayQuantity`, `palletEquivalent`);
 *   BE-173/175 `/stock/lots` with receipt provenance and `expiringWithinDays`;
 *   BE-174 `/pallets`; BE-175 `/masters/shelf-life-settings`; BE-184 `/stock/ageing`.
 * Permission codes are the ones WarehouseEndpoints.cs checks; the server stays the authority.
 */

type Num = number | string;

/** ProductMaster (contract). */
export interface ItemMaster {
  id: string;
  stockOwnerCustomerId: string;
  internalProductCode?: string | null;
  customerSku: string;
  description: string;
  productCategoryId?: string | null;
  barcode?: string | null;
  baseUomCode: string;
  defaultReceiptUomCode?: string | null;
  defaultReleaseUomCode?: string | null;
  lengthCm?: Num | null;
  widthCm?: Num | null;
  heightCm?: Num | null;
  weightKg?: Num | null;
  packagingTypeId?: string | null;
  handlingProfileId?: string | null;
  trackBatch: boolean;
  trackExpiry: boolean;
  trackSerial: boolean;
  originCountryCode?: string | null;
  hsCode?: string | null;
  brand?: string | null;
  netContentValue?: Num | null;
  netContentUom?: string | null;
  secondaryCode?: string | null;
  storageClass?: string | null;
  commodity?: string | null;
  shelfLifeDays?: Num | null;
  minRemainingShelfLifeDaysAtReceipt?: Num | null;
  minRemainingShelfLifeDaysAtRelease?: Num | null;
  isActive: boolean;
  concurrencyStamp?: string;
  packLevels?: PackLevel[] | null;
}

/** PackLevelQuantity (contract). */
export interface LevelQuantity {
  level: Num;
  levelType: string;
  uomCode: string;
  conversionFactorToBase: Num;
  wholeQuantity: Num;
  exactQuantity: Num;
}

/** WarehouseStockBalance (contract): one stock identity with server quantities. */
export interface StockBalance {
  stockIdentityId: string;
  stockOwnerCustomerId: string;
  warehouseId: string;
  productId: string;
  conditionCode: string;
  baseUomCode: string;
  physicalOnHand: Num;
  eligibleQuantity: Num;
  heldQuantity: Num;
  damagedQuantity: Num;
  quarantinedQuantity: Num;
  expiredQuantity: Num;
  reservedQuantity: Num;
  availableQuantity: Num;
  levelQuantities?: LevelQuantity[];
  displayQuantity?: string;
  palletEquivalent?: Num | null;
}

/** LotReceiptProvenanceDto (contract). */
export interface LotReceipt {
  grnId: string | null;
  grnNumber: string | null;
  receiptAllocationId: string | null;
  receiptDateUtc: string | null;
  netReceivedBaseQuantity: Num;
}

/** LotStockBalanceDto (contract). */
export interface LotBalance {
  stockIdentityId: string;
  customerId: string;
  customerCode: string;
  customerName: string;
  productId: string;
  customerSku: string;
  productDescription: string;
  batchLot: string | null;
  productionDate: string | null;
  expiryDate: string | null;
  originCountryCode: string | null;
  hsCode: string | null;
  receiptDateUtc: string | null;
  grnId: string | null;
  grnNumber: string | null;
  warehouseId: string;
  warehouseName: string;
  warehouseLocationId: string | null;
  locationCode: string | null;
  palletReference: string | null;
  conditionCode: string;
  baseUomCode: string;
  physicalOnHand: Num;
  reservedQuantity: Num;
  availableQuantity: Num;
  levelQuantities: LevelQuantity[];
  displayQuantity: string;
  palletEquivalent: Num | null;
  firstReceiptDateUtc?: string | null;
  firstGrnId?: string | null;
  firstGrnNumber?: string | null;
  hasMultipleReceipts?: boolean;
  receiptProvenance?: LotReceipt[];
}

export interface Paged<T> {
  items: T[];
  totalCount: Num;
  page: Num;
  pageSize: Num;
}

/** StockAgeingRowDto (contract). */
export interface AgeingRow {
  stockIdentityId: string;
  customerId: string;
  customerName: string;
  warehouseId: string;
  warehouseName: string;
  productId: string;
  customerSku: string;
  description: string;
  batchLot: string | null;
  palletReference: string | null;
  productionDate: string | null;
  expiryDate: string | null;
  receiptDateUtc: string | null;
  daysInWarehouse: Num | null;
  ageBucket: string;
  remainingShelfLifeDays: Num | null;
  shelfLifeBucket: string | null;
  baseUomCode: string;
  physicalOnHand: Num;
  reservedQuantity: Num;
  availableQuantity: Num;
  firstReceiptDateUtc?: string | null;
  hasMultipleReceipts?: boolean;
  ageingBasis?: string | null;
}

/** WarehousePallet (contract). */
export interface Pallet {
  id: string;
  customerId: string;
  warehouseId: string;
  warehouseLocationId: string | null;
  palletCode: string;
  storageUnitBarcode: string | null;
  palletType: string;
  status: string;
  sourceGrnId: string | null;
  currentStockIdentityId: string | null;
  netWeightKg: Num | null;
  grossWeightKg: Num | null;
  volumeCbm: Num | null;
  lengthCm?: Num | null;
  widthCm?: Num | null;
  heightCm?: Num | null;
  remarks: string | null;
  concurrencyStamp: string;
  createdAtUtc: string;
}

/** CustomerShelfLifeSetting (contract). */
export interface ShelfLifeSetting {
  id: string;
  customerId: string;
  productId: string | null;
  minRemainingShelfLifeDaysAtReceipt: Num | null;
  minRemainingShelfLifeDaysAtRelease: Num | null;
  isApproved: boolean;
  approvedAtUtc: string | null;
  isActive: boolean;
  concurrencyStamp: string;
  updatedAtUtc?: string;
}

export const PRODUCTS = `${WH}/masters/products`;
export const productPath = (id: string, sub = '') => `${PRODUCTS}/${encodeURIComponent(id)}${sub}`;

/** Items for a customer (or all customers). */
export const useItems = (customerId: string, enabled = true) =>
  useWhGet<ItemMaster[]>(withQuery(PRODUCTS, { customerId: customerId || undefined }), enabled);

/** Stock balances with server quantities (`stock_inquiry`). */
export const useBalances = (
  q: { customerId?: string; warehouseId?: string; productId?: string },
  enabled = true,
) =>
  useWhGet<StockBalance[]>(
    withQuery(`${WH}/stock/balances`, {
      customerId: q.customerId || undefined,
      warehouseId: q.warehouseId || undefined,
      productId: q.productId || undefined,
    }),
    enabled,
  );

export interface LotQuery {
  customerId?: string;
  warehouseId?: string;
  productId?: string;
  batchLot?: string;
  conditionCode?: string;
  expiringWithinDays?: string;
  palletReference?: string;
  page?: number;
  pageSize?: number;
}

export const useLots = (q: LotQuery, enabled = true) =>
  useWhGet<Paged<LotBalance>>(
    withQuery(`${WH}/stock/lots`, {
      customerId: q.customerId || undefined,
      warehouseId: q.warehouseId || undefined,
      productId: q.productId || undefined,
      batchLot: q.batchLot?.trim() || undefined,
      conditionCode: q.conditionCode || undefined,
      expiringWithinDays: q.expiringWithinDays || undefined,
      palletReference: q.palletReference?.trim() || undefined,
      page: String(q.page ?? 1),
      pageSize: String(q.pageSize ?? 50),
    }),
    enabled,
  );

/** Who may do what here (codes from WarehouseEndpoints.cs). */
export function useStockCan() {
  const { principal } = useSession();
  const can = (p: string) => hasPermission(principal, WH_PERM(p));
  return {
    view: can('view'),
    manage: can('manage'),
    stock: can('stock_inquiry'),
    restricted: can('restricted_stock_view'),
    /** POST /pallets checks `inbound_receive`. */
    registerPallet: can('inbound_receive'),
    /** PUT /masters/shelf-life-settings checks `master_manage`; approving also `master_approve`. */
    shelfManage: can('master_manage'),
    shelfApprove: can('master_approve'),
  };
}

export const PALLET_STATUSES = ['Available', 'InStock', 'InTransit', 'Dispatched'];
