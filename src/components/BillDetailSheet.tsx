import type { Friend, Group, LedgerEntry } from '../types.ts';
import { formatPaise } from '../engine/money.ts';
import { Avatar } from './Avatar.tsx';
import { BottomSheet } from './BottomSheet.tsx';
import { EditIcon, TrashIcon, UndoIcon } from './Icons.tsx';

interface BillDetailSheetProps {
  entry: LedgerEntry | null;
  onClose: () => void;
  friendsById: Map<string, Friend>;
  groupsById: Map<string, Group>;
  activeUserId: string;
  onEditExpense: (entryId: string) => void;
  onDeleteExpense: (entryId: string) => void;
  onRevertSettlement: (entryId: string) => void;
}

export function BillDetailSheet({
  entry,
  onClose,
  friendsById,
  groupsById,
  activeUserId,
  onEditExpense,
  onDeleteExpense,
  onRevertSettlement,
}: BillDetailSheetProps) {
  if (!entry) return null;

  const nameOf = (id: string) =>
    id === activeUserId ? 'You' : (friendsById.get(id)?.name ?? 'Friend');

  const group = groupsById.get(entry.groupId);

  if (entry.kind === 'settlement') {
    const from = friendsById.get(entry.fromId);
    const to = friendsById.get(entry.toId);
    const when = new Date(entry.settledAt).toLocaleString('en-IN', {
      dateStyle: 'medium',
      timeStyle: 'short',
    });

    return (
      <BottomSheet
        open
        onClose={onClose}
        title="Settlement Details"
        subtitle={group ? `${group.emoji} ${group.name}` : undefined}
        footer={
          !entry.revertedAt ? (
            <button
              type="button"
              onClick={() => {
                onRevertSettlement(entry.id);
                onClose();
              }}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl border border-[var(--danger)] bg-[var(--danger-soft)] text-sm font-semibold text-[var(--danger)] active:opacity-85"
            >
              <UndoIcon size={16} />
              <span>Undo / Revert Settlement</span>
            </button>
          ) : undefined
        }
      >
        <div className="space-y-4">
          <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-4 text-center">
            <p
              className={`tabular-nums text-3xl font-bold ${
                entry.revertedAt
                  ? 'line-through text-[var(--text-muted)]'
                  : 'text-[var(--positive)]'
              }`}
            >
              {formatPaise(entry.amountPaise)}
            </p>
            <p className="mt-1 text-sm font-medium text-[var(--text-primary)]">
              {nameOf(entry.fromId)} paid {nameOf(entry.toId)}
            </p>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">{when}</p>
          </div>

          <div className="space-y-2 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-3.5 text-xs">
            <div className="flex justify-between">
              <span className="text-[var(--text-secondary)]">Payer</span>
              <span className="font-medium text-[var(--text-primary)]">
                {from?.name ?? 'Unknown'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--text-secondary)]">Recipient</span>
              <span className="font-medium text-[var(--text-primary)]">
                {to?.name ?? 'Unknown'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--text-secondary)]">UPI ID</span>
              <span className="font-mono text-[var(--text-primary)]">
                {entry.upiIdUsed}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--text-secondary)]">Logged by</span>
              <span className="text-[var(--text-primary)]">
                {nameOf(entry.createdById)}
              </span>
            </div>
            {entry.note && (
              <div className="flex justify-between gap-4">
                <span className="text-[var(--text-secondary)]">Note</span>
                <span className="text-right text-[var(--text-primary)]">{entry.note}</span>
              </div>
            )}
            {entry.revertedAt && (
              <div className="mt-2 rounded-xl bg-[var(--danger-soft)] px-3 py-2 text-[var(--danger)]">
                Reverted by {nameOf(entry.revertedById ?? entry.createdById)} on{' '}
                {new Date(entry.revertedAt).toLocaleString('en-IN', {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                })}
              </div>
            )}
          </div>
        </div>
      </BottomSheet>
    );
  }

  // Expense details
  const when = new Date(entry.occurredAt).toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });

  return (
    <BottomSheet
      open
      onClose={onClose}
      title={entry.note || entry.category}
      subtitle={`${group ? `${group.emoji} ${group.name} · ` : ''}${entry.category}`}
      footer={
        !entry.deletedAt ? (
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => {
                onClose();
                onEditExpense(entry.id);
              }}
              className="flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-sm font-semibold text-[var(--text-primary)]"
            >
              <EditIcon size={16} />
              <span>Edit</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onDeleteExpense(entry.id);
                onClose();
              }}
              className="flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border border-[var(--danger)] bg-[var(--danger-soft)] text-sm font-semibold text-[var(--danger)]"
            >
              <TrashIcon size={16} />
              <span>Delete</span>
            </button>
          </div>
        ) : undefined
      }
    >
      <div className="space-y-4">
        <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-4 text-center">
          <p
            className={`tabular-nums text-3xl font-bold ${
              entry.deletedAt ? 'line-through text-[var(--text-muted)]' : 'text-[var(--text-primary)]'
            }`}
          >
            {formatPaise(entry.totalPaise)}
          </p>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            {when} · Split {entry.splitMethod}
            {entry.recurring && entry.recurring !== 'none' ? ` · Repeats ${entry.recurring}` : ''}
          </p>
        </div>

        {/* Paid By */}
        <div>
          <h3 className="mb-1.5 text-xs font-semibold tracking-wide text-[var(--text-secondary)] uppercase">
            Paid By
          </h3>
          <div className="space-y-1.5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-3">
            {entry.payers.map((p) => {
              const f = friendsById.get(p.memberId);
              return (
                <div key={p.memberId} className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Avatar name={f?.name ?? '?'} color={f?.color ?? '#64748b'} size="sm" />
                    <span className="text-sm font-medium text-[var(--text-primary)]">
                      {nameOf(p.memberId)}
                    </span>
                  </div>
                  <span className="tabular-nums text-sm font-semibold text-[var(--positive)]">
                    {formatPaise(p.amountPaise)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Each Person's Share */}
        <div>
          <h3 className="mb-1.5 text-xs font-semibold tracking-wide text-[var(--text-secondary)] uppercase">
            Split Breakdown
          </h3>
          <div className="space-y-1.5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-3">
            {entry.shares.map((s) => {
              const f = friendsById.get(s.memberId);
              return (
                <div key={s.memberId} className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Avatar name={f?.name ?? '?'} color={f?.color ?? '#64748b'} size="sm" />
                    <span className="text-sm text-[var(--text-primary)]">
                      {nameOf(s.memberId)}
                    </span>
                  </div>
                  <span className="tabular-nums text-sm font-medium text-[var(--text-primary)]">
                    {formatPaise(s.amountPaise)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <p className="text-center text-[11px] text-[var(--text-muted)]">
          Logged by {nameOf(entry.createdById)}
          {entry.updatedAt ? ` · Edited by ${nameOf(entry.updatedById ?? entry.createdById)}` : ''}
          {entry.deletedAt ? ` · Deleted by ${nameOf(entry.deletedById ?? entry.createdById)}` : ''}
        </p>
      </div>
    </BottomSheet>
  );
}
