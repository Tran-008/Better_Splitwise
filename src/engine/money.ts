import type { ExpenseShare } from '../types.ts';

export const MAX_BILL_PAISE = 100_000_000; // ₹10,00,000 safety upper bound per bill
export const UPI_P2P_LIMIT_PAISE = 10_000_000; // ₹1,00,000 standard NPCI P2P limit

const INR_WHOLE_FMT = new Intl.NumberFormat('en-IN', {
  maximumFractionDigits: 0,
});

const INR_DEC_FMT = new Intl.NumberFormat('en-IN', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/**
 * Parses a human INR string (e.g. "180", "1,250.50", "₹45.5") into exact integer paise.
 * Returns null if invalid, <= 0, or above MAX_BILL_PAISE.
 */
export function parseInrToPaise(raw: string, allowZero = false): number | null {
  const cleaned = raw.replace(/[₹,\s]/g, '').trim();
  if (!cleaned) return null;
  if (!/^\d{1,8}(\.\d{1,2})?$/.test(cleaned)) return null;

  const [rupeePart, paisePart = ''] = cleaned.split('.');
  const rupees = Number.parseInt(rupeePart, 10);
  const paise = Number.parseInt(paisePart.padEnd(2, '0'), 10);
  if (!Number.isSafeInteger(rupees) || !Number.isSafeInteger(paise)) return null;

  const total = rupees * 100 + paise;
  if (!allowZero && total <= 0) return null;
  if (allowZero && total < 0) return null;
  if (total > MAX_BILL_PAISE) return null;
  return total;
}

/**
 * Formats integer paise into Indian-grouped INR text.
 * Uses whole rupees when paise % 100 === 0 unless forceDecimals is true.
 */
export function formatPaise(
  paise: number,
  options: {
    showSign?: boolean;
    forceDecimals?: boolean;
    includeSymbol?: boolean;
  } = {},
): string {
  const { showSign = false, forceDecimals = false, includeSymbol = true } = options;
  const safe = Math.round(paise);
  const abs = Math.abs(safe);
  const sign = safe < 0 ? '-' : showSign && safe > 0 ? '+' : '';
  const symbol = includeSymbol ? '₹' : '';

  if (!forceDecimals && abs % 100 === 0) {
    return `${sign}${symbol}${INR_WHOLE_FMT.format(abs / 100)}`;
  }
  return `${sign}${symbol}${INR_DEC_FMT.format(abs / 100)}`;
}

/**
 * Formats integer paise as an ungrouped 2-decimal string ("180.00") safe for UPI & clipboard paste.
 */
export function formatPlainInrDecimal(paise: number): string {
  const abs = Math.max(0, Math.round(paise));
  const rupees = Math.floor(abs / 100);
  const rem = abs % 100;
  return `${rupees}.${String(rem).padStart(2, '0')}`;
}

/**
 * Deterministic equal split in integer paise.
 * Sorts memberIds lexicographically when assigning remainder paise so the split
 * is reproducible regardless of selection order, while ensuring exact sum === totalPaise.
 */
export function splitEquallyPaise(
  totalPaise: number,
  memberIds: string[],
): ExpenseShare[] {
  const uniqueIds = Array.from(new Set(memberIds));
  if (uniqueIds.length === 0 || totalPaise <= 0) return [];

  const n = uniqueIds.length;
  const base = Math.floor(totalPaise / n);
  const remainder = totalPaise % n;

  // Deterministic ordering by memberId for remainder allocation
  const sortedForRemainder = [...uniqueIds].sort();
  const extraSet = new Set(sortedForRemainder.slice(0, remainder));

  return uniqueIds.map((memberId) => ({
    memberId,
    amountPaise: base + (extraSet.has(memberId) ? 1 : 0),
  }));
}

/**
 * Largest-remainder (Hamilton) integer apportionment across arbitrary positive weights
 * (used for both Shares and Percentages so shares ALWAYS sum exactly to totalPaise).
 */
export function splitByWeightsPaise(
  totalPaise: number,
  entries: { memberId: string; weight: number }[],
): ExpenseShare[] {
  const valid = entries.filter((e) => e.weight > 0);
  if (valid.length === 0 || totalPaise <= 0) return [];

  const totalWeight = valid.reduce((acc, e) => acc + e.weight, 0);
  if (totalWeight <= 0) return [];

  const provisional = valid.map((e) => {
    const exactNumerator = totalPaise * e.weight;
    const floorVal = Math.floor(exactNumerator / totalWeight);
    const rem = exactNumerator % totalWeight;
    return {
      memberId: e.memberId,
      weight: e.weight,
      floorVal,
      rem,
    };
  });

  const allocated = provisional.reduce((acc, p) => acc + p.floorVal, 0);
  let leftover = totalPaise - allocated;

  // Give +1 paisa to largest fractional remainders (tie-break deterministically by memberId)
  const sortedIndices = provisional
    .map((_, idx) => idx)
    .sort((a, b) => {
      if (provisional[b].rem !== provisional[a].rem) {
        return provisional[b].rem - provisional[a].rem;
      }
      return provisional[a].memberId.localeCompare(provisional[b].memberId);
    });

  for (let i = 0; i < sortedIndices.length && leftover > 0; i++) {
    provisional[sortedIndices[i]].floorVal += 1;
    leftover -= 1;
  }

  return provisional.map((p) => ({
    memberId: p.memberId,
    amountPaise: p.floorVal,
    rawWeight: p.weight,
  }));
}
