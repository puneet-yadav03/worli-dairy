/**
 * UI-hint only. Authoritative offer math runs inside Postgres RPCs.
 */
export function computeRechargeBonusPreview(
  amountPaise: number,
  minRechargePaise: number,
  bonusPaise: number
): number {
  if (amountPaise >= minRechargePaise) {
    return bonusPaise;
  }
  return 0;
}

export function computeIntroPriceDiscountPreview(
  unitPricePaise: number,
  quantity: number,
  introUnitPricePaise: number,
  maxUnitsPerDay: number
): number {
  const cappedQty = Math.max(0, Math.min(quantity, maxUnitsPerDay));
  const perUnitDiscount = Math.max(0, unitPricePaise - introUnitPricePaise);
  return cappedQty * perUnitDiscount;
}
