/**
 * Money helpers. All authoritative currency math uses integer paise.
 */
export function formatPaise(paise: number, showDecimals = false): string {
  const sign = paise < 0 ? '-' : '';
  const abs = Math.abs(Math.round(paise));
  const rupees = abs / 100;
  if (!showDecimals && abs % 100 === 0) {
    return `${sign}₹${(abs / 100).toLocaleString('en-IN')}`;
  }
  return `${sign}₹${rupees.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })}`;
}

export function rupeesToPaise(rupees: number): number {
  return Math.round(rupees * 100);
}
