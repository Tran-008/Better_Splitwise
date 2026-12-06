import type { ExpenseRecord, Friend, Group } from '../types.ts';
import { formatPlainInrDecimal } from './money.ts';
import { escapeCsvCell } from '../security/validation.ts';

export function buildSpendCsv(
  expenses: ExpenseRecord[],
  userId: string,
  friendsById: Map<string, Friend>,
  groupsById: Map<string, Group>,
): string {
  const header = [
    'Date',
    'Group',
    'Category',
    'Note',
    'Bill Total (INR)',
    'Your Share (INR)',
    'You Paid (INR)',
    'Paid By',
    'Split Method',
  ].map(escapeCsvCell);

  const rows = expenses.map((bill) => {
    const yourShare = bill.shares.find((s) => s.memberId === userId)?.amountPaise ?? 0;
    const youPaid = bill.payers.find((p) => p.memberId === userId)?.amountPaise ?? 0;
    const paidByNames = bill.payers
      .map((p) => friendsById.get(p.memberId)?.name ?? 'Unknown')
      .join(' & ');
    const groupName = groupsById.get(bill.groupId)?.name ?? 'Squad';
    const dateStr = new Date(bill.occurredAt).toLocaleString('en-IN', {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });

    return [
      dateStr,
      groupName,
      bill.category,
      bill.note || bill.category,
      formatPlainInrDecimal(bill.totalPaise),
      formatPlainInrDecimal(yourShare),
      formatPlainInrDecimal(youPaid),
      paidByNames,
      bill.splitMethod,
    ]
      .map(escapeCsvCell)
      .join(',');
  });

  return [header.join(','), ...rows].join('\r\n');
}

export function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
