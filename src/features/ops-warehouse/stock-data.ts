import { useMemo } from 'react';
import { useSession } from '@/shared/auth/session';
import { hasPermission } from '@/shared/permissions/permissions';
import { packLevels, type PackLevel, type UomConversion } from './packs';
import { WH, WH_PERM, useWhGet, withQuery, type AvailableStock } from './wh-api';

/** ProductMaster (contract 1.0.0-p12-002). */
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
  lengthCm?: number | null;
  widthCm?: number | null;
  heightCm?: number | null;
  weightKg?: number | null;
  packagingTypeId?: string | null;
  trackBatch: boolean;
  trackExpiry: boolean;
  trackSerial: boolean;
  originCountryCode?: string | null;
  hsCode?: string | null;
  isActive: boolean;
}

export const CONVERSIONS = '/api/v1/master/uom-conversions';

/** Items, their pack levels and their stock lines for one customer (or all customers). */
export function useStockData(customerId: string, warehouseId = '') {
  const { principal } = useSession();
  const canStock = hasPermission(principal, WH_PERM('stock_inquiry'));
  const canRestricted = hasPermission(principal, WH_PERM('restricted_stock_view'));
  const canConv = hasPermission(principal, 'master.reference.view');
  const items = useWhGet<ItemMaster[]>(
    withQuery(`${WH}/masters/products`, { customerId: customerId || undefined }),
  );
  const conversions = useWhGet<UomConversion[]>(CONVERSIONS, canConv);
  const stock = useWhGet<AvailableStock[]>(
    withQuery(`${WH}/stock/available`, {
      customerId: customerId || undefined,
      warehouseId: warehouseId || undefined,
      includeRestricted: canRestricted ? 'true' : undefined,
    }),
    canStock,
  );
  const levels = useMemo(() => {
    const m = new Map<string, PackLevel[]>();
    for (const p of items.data ?? []) m.set(p.id, packLevels(p.id, p.baseUomCode, conversions.data));
    return m;
  }, [items.data, conversions.data]);
  const levelsOf = (productId: string, baseUom: string) =>
    levels.get(productId) ?? [{ uom: baseUom.toUpperCase(), perBase: 1 }];
  return { items, conversions, stock, levelsOf, canStock, canRestricted, canConv };
}

/** Stock lines that count as usable (good condition, not expired). */
export const isGood = (s: AvailableStock) => s.conditionCode === 'GOOD' && !s.isExpired;
