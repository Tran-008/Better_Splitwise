import type { ExpenseCategory, ExpenseRecord, LedgerEntry } from '../types.ts';
import { EXPENSE_CATEGORIES } from '../types.ts';
import { isActiveExpense } from './balances.ts';

export type StatsRangePreset = 'week' | 'month' | 'custom';

export interface SpendBucket {
  key: string;
  label: string;
  actualSpendPaise: number;
  frontedPaise: number;
}

export interface CategoryBreakdownItem {
  category: ExpenseCategory;
  actualSpendPaise: number;
  percent: number;
  billCount: number;
}

export interface SpendAnalytics {
  actualSpendPaise: number;
  totalPaidOutPaise: number;
  frontedForFriendsPaise: number;
  billCount: number;
  categories: CategoryBreakdownItem[];
  buckets: SpendBucket[];
  filteredExpenses: ExpenseRecord[];
}

export function getPresetDateRange(preset: 'week' | 'month', now = new Date()): {
  start: Date;
  end: Date;
} {
  const end = new Date(now);
  end.setHours(23, 59, 59, 999);

  const start = new Date(now);
  start.setHours(0, 0, 0, 0);

  if (preset === 'week') {
    // Monday as start of week
    const day = start.getDay();
    const diffToMon = day === 0 ? 6 : day - 1;
    start.setDate(start.getDate() - diffToMon);
  } else {
    start.setDate(1);
  }

  return { start, end };
}

function toLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function computeSpendAnalytics(
  entries: LedgerEntry[],
  userId: string,
  groupId: string | 'all',
  startDate: Date,
  endDate: Date,
): SpendAnalytics {
  const startMs = startDate.getTime();
  const endMs = endDate.getTime();

  const filteredExpenses = entries
    .filter((entry): entry is ExpenseRecord => {
      if (!isActiveExpense(entry)) return false;
      if (groupId !== 'all' && entry.groupId !== groupId) return false;
      const t = new Date(entry.occurredAt).getTime();
      return t >= startMs && t <= endMs;
    })
    .sort((a, b) => new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime());

  let actualSpendPaise = 0;
  let totalPaidOutPaise = 0;
  let frontedForFriendsPaise = 0;

  const catTotals: Record<ExpenseCategory, { paise: number; count: number }> = {
    Food: { paise: 0, count: 0 },
    'Chai/Snacks': { paise: 0, count: 0 },
    'Fuel/Ride': { paise: 0, count: 0 },
    Hangout: { paise: 0, count: 0 },
    Groceries: { paise: 0, count: 0 },
    'Stay/Rent': { paise: 0, count: 0 },
    Other: { paise: 0, count: 0 },
  };

  const dayMap = new Map<string, { actual: number; fronted: number }>();

  for (const bill of filteredExpenses) {
    const userShare =
      bill.shares.find((s) => s.memberId === userId)?.amountPaise ?? 0;
    const userPaid =
      bill.payers.find((p) => p.memberId === userId)?.amountPaise ?? 0;
    const fronted = Math.max(0, userPaid - userShare);

    actualSpendPaise += userShare;
    totalPaidOutPaise += userPaid;
    frontedForFriendsPaise += fronted;

    if (userShare > 0) {
      catTotals[bill.category].paise += userShare;
      catTotals[bill.category].count += 1;
    }

    const key = toLocalDateKey(new Date(bill.occurredAt));
    const prev = dayMap.get(key) ?? { actual: 0, fronted: 0 };
    dayMap.set(key, {
      actual: prev.actual + userShare,
      fronted: prev.fronted + fronted,
    });
  }

  const categories: CategoryBreakdownItem[] = EXPENSE_CATEGORIES.map((category) => {
    const item = catTotals[category];
    return {
      category,
      actualSpendPaise: item.paise,
      percent:
        actualSpendPaise > 0
          ? Math.round((item.paise / actualSpendPaise) * 100)
          : 0,
      billCount: item.count,
    };
  })
    .filter((c) => c.actualSpendPaise > 0)
    .sort((a, b) => b.actualSpendPaise - a.actualSpendPaise);

  // Build continuous buckets across the date range (group into weeks if > 14 days)
  const daySpan = Math.max(
    1,
    Math.ceil((endMs - startMs) / (1000 * 60 * 60 * 24)),
  );
  const buckets: SpendBucket[] = [];

  if (daySpan <= 14) {
    const cursor = new Date(startDate);
    cursor.setHours(0, 0, 0, 0);
    while (cursor.getTime() <= endMs) {
      const key = toLocalDateKey(cursor);
      const val = dayMap.get(key) ?? { actual: 0, fronted: 0 };
      const label = cursor.toLocaleDateString('en-IN', {
        weekday: daySpan <= 7 ? 'short' : undefined,
        day: daySpan > 7 ? 'numeric' : undefined,
      });
      buckets.push({
        key,
        label,
        actualSpendPaise: val.actual,
        frontedPaise: val.fronted,
      });
      cursor.setDate(cursor.getDate() + 1);
    }
  } else {
    // Group into 4-6 weekly/chunk buckets so the SVG chart stays crisp on mobile
    const bucketSizeDays = Math.ceil(daySpan / 6);
    const cursor = new Date(startDate);
    cursor.setHours(0, 0, 0, 0);
    while (cursor.getTime() <= endMs) {
      const bucketStart = new Date(cursor);
      let actual = 0;
      let fronted = 0;
      for (let i = 0; i < bucketSizeDays && cursor.getTime() <= endMs; i++) {
        const key = toLocalDateKey(cursor);
        const val = dayMap.get(key);
        if (val) {
          actual += val.actual;
          fronted += val.fronted;
        }
        cursor.setDate(cursor.getDate() + 1);
      }
      buckets.push({
        key: toLocalDateKey(bucketStart),
        label: bucketStart.toLocaleDateString('en-IN', {
          day: 'numeric',
          month: 'short',
        }),
        actualSpendPaise: actual,
        frontedPaise: fronted,
      });
    }
  }

  return {
    actualSpendPaise,
    totalPaidOutPaise,
    frontedForFriendsPaise,
    billCount: filteredExpenses.length,
    categories,
    buckets,
    filteredExpenses,
  };
}
