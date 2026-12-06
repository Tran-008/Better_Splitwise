import type {
  ExpenseRecord,
  LedgerEntry,
  SettlementRecord,
  SimplifiedTransfer,
} from '../types.ts';

export interface BalanceSummary {
  /** Net balance per memberId in paise: +ve means they are owed money, -ve means they owe money */
  netByMember: Record<string, number>;
  /** Minimal or pairwise settlement transfers */
  transfers: SimplifiedTransfer[];
}

export function isActiveExpense(entry: LedgerEntry): entry is ExpenseRecord {
  return entry.kind === 'expense' && !entry.deletedAt;
}

export function isActiveSettlement(entry: LedgerEntry): entry is SettlementRecord {
  return entry.kind === 'settlement' && !entry.revertedAt;
}

/**
 * Computes net balance for every participant across active entries in a group (or 'all').
 */
export function computeBalances(
  entries: LedgerEntry[],
  groupId: string | 'all',
  simplifyDebts: boolean,
): BalanceSummary {
  const netByMember: Record<string, number> = {};
  const pairwise: Record<string, Record<string, number>> = {};

  const addNet = (id: string, delta: number) => {
    netByMember[id] = (netByMember[id] ?? 0) + delta;
  };

  const addPairwise = (debtor: string, creditor: string, amount: number) => {
    if (debtor === creditor || amount === 0) return;
    pairwise[debtor] ??= {};
    pairwise[debtor][creditor] = (pairwise[debtor][creditor] ?? 0) + amount;
  };

  for (const entry of entries) {
    if (groupId !== 'all' && entry.groupId !== groupId) continue;

    if (isActiveExpense(entry)) {
      for (const payer of entry.payers) {
        addNet(payer.memberId, payer.amountPaise);
      }
      for (const share of entry.shares) {
        addNet(share.memberId, -share.amountPaise);
      }

      // Pairwise attribution proportional to payers when simplifyDebts is off
      if (!simplifyDebts && entry.totalPaise > 0) {
        for (const share of entry.shares) {
          if (share.amountPaise <= 0) continue;
          let remainingShare = share.amountPaise;
          entry.payers.forEach((payer, idx) => {
            const portion =
              idx === entry.payers.length - 1
                ? remainingShare
                : Math.round((share.amountPaise * payer.amountPaise) / entry.totalPaise);
            remainingShare -= portion;
            if (portion > 0 && share.memberId !== payer.memberId) {
              addPairwise(share.memberId, payer.memberId, portion);
            }
          });
        }
      }
    } else if (isActiveSettlement(entry)) {
      // fromId paid toId: fromId's net goes up, toId's net goes down
      addNet(entry.fromId, entry.amountPaise);
      addNet(entry.toId, -entry.amountPaise);

      if (!simplifyDebts) {
        // Reduces debt fromId -> toId (or adds reverse if overpaid)
        addPairwise(entry.toId, entry.fromId, entry.amountPaise);
      }
    }
  }

  if (simplifyDebts) {
    return {
      netByMember,
      transfers: simplifyFromNetBalances(netByMember),
    };
  }

  // Collapse bidirectional pairwise edges into net pairwise transfers
  const transfers: SimplifiedTransfer[] = [];
  const members = Object.keys(netByMember).sort();
  for (let i = 0; i < members.length; i++) {
    for (let j = i + 1; j < members.length; j++) {
      const a = members[i];
      const b = members[j];
      const aOwesB = pairwise[a]?.[b] ?? 0;
      const bOwesA = pairwise[b]?.[a] ?? 0;
      const diff = aOwesB - bOwesA;
      if (diff > 0) {
        transfers.push({ fromId: a, toId: b, amountPaise: diff });
      } else if (diff < 0) {
        transfers.push({ fromId: b, toId: a, amountPaise: -diff });
      }
    }
  }

  transfers.sort((a, b) => b.amountPaise - a.amountPaise);
  return { netByMember, transfers };
}

/**
 * Deterministic greedy min-cash-flow solver.
 * Guarantees minimum or near-minimum number of UPI transfers while preserving exact paise conservation.
 */
export function simplifyFromNetBalances(
  netByMember: Record<string, number>,
): SimplifiedTransfer[] {
  const creditors: { id: string; amount: number }[] = [];
  const debtors: { id: string; amount: number }[] = [];

  for (const [id, net] of Object.entries(netByMember)) {
    if (net > 0) creditors.push({ id, amount: net });
    else if (net < 0) debtors.push({ id, amount: -net });
  }

  const sortDesc = (a: { id: string; amount: number }, b: { id: string; amount: number }) =>
    b.amount !== a.amount ? b.amount - a.amount : a.id.localeCompare(b.id);

  creditors.sort(sortDesc);
  debtors.sort(sortDesc);

  const transfers: SimplifiedTransfer[] = [];
  let ci = 0;
  let di = 0;

  while (ci < creditors.length && di < debtors.length) {
    const c = creditors[ci];
    const d = debtors[di];
    const pay = Math.min(c.amount, d.amount);
    if (pay > 0) {
      transfers.push({
        fromId: d.id,
        toId: c.id,
        amountPaise: pay,
      });
    }
    c.amount -= pay;
    d.amount -= pay;
    if (c.amount === 0) ci++;
    if (d.amount === 0) di++;
  }

  return transfers;
}
