export function calculateShiprocketNetSubtotal(subtotal: number, discountAmount: number): number {
  const safeSubtotal = Number.isFinite(Number(subtotal)) ? Math.max(0, Number(subtotal)) : 0;
  const safeDiscount = Number.isFinite(Number(discountAmount)) ? Math.max(0, Number(discountAmount)) : 0;
  const netSubtotal = safeSubtotal - Math.min(safeSubtotal, safeDiscount);
  return Math.max(0, Math.round(netSubtotal * 100) / 100);
}

export function allocateShiprocketLineDiscounts(
  lines: Array<{ sellingPrice: number; units: number }>,
  discountAmount: number
): number[] {
  const lineTotalsPaise = lines.map(({ sellingPrice, units }) => {
    const lineTotal = Number(sellingPrice) * Number(units);
    return Number.isFinite(lineTotal) ? Math.max(0, Math.round(lineTotal * 100)) : 0;
  });
  const subtotalPaise = lineTotalsPaise.reduce((sum, amount) => sum + amount, 0);
  const safeDiscount = Number(discountAmount);
  const discountPaise = Number.isFinite(safeDiscount)
    ? Math.min(subtotalPaise, Math.max(0, Math.round(safeDiscount * 100)))
    : 0;

  if (subtotalPaise === 0 || discountPaise === 0) return lines.map(() => 0);

  const subtotalBig = BigInt(subtotalPaise);
  const discountBig = BigInt(discountPaise);
  const allocations = lineTotalsPaise.map((lineTotal) =>
    Number(discountBig * BigInt(lineTotal) / subtotalBig)
  );
  let remainingPaise = discountPaise - allocations.reduce((sum, amount) => sum + amount, 0);
  const remainderOrder = lineTotalsPaise
    .map((lineTotal, index) => ({
      index,
      remainder: (discountBig * BigInt(lineTotal)) % subtotalBig,
    }))
    .filter(({ index }) => allocations[index] < lineTotalsPaise[index])
    .sort((left, right) => {
      if (left.remainder === right.remainder) return left.index - right.index;
      return left.remainder > right.remainder ? -1 : 1;
    });

  for (const { index } of remainderOrder) {
    if (remainingPaise <= 0) break;
    allocations[index] += 1;
    remainingPaise -= 1;
  }

  return allocations.map((amount) => amount / 100);
}
