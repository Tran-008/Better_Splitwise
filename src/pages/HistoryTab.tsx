import { useMemo, useState } from 'react';
import {
  EXPENSE_CATEGORIES,
  type ExpenseCategory,
  type Friend,
  type Group,
  type LedgerEntry,
} from '../types.ts';
import { formatPaise } from '../engine/money.ts';
import { SearchIcon, UndoIcon } from '../components/Icons.tsx';

interface HistoryTabProps {
  entries: LedgerEntry[];
  friends: Friend[];
  groups: Group[];
  activeUserId: string;
  activeGroupId: string;
  onOpenEntry: (entry: LedgerEntry) => void;
  onRevertSettlement: (id: string) => void;
}

type HistoryFilter = 'all' | 'expenses' | 'settlements' | 'reverted';

export function HistoryTab({
  entries,
  friends,
  groups,
  activeUserId,
  activeGroupId,
  onOpenEntry,
  onRevertSettlement,
}: HistoryTabProps) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<HistoryFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<ExpenseCategory | 'all'>('all');

  const friendsById = useMemo(
    () => new Map(friends.map((f) => [f.id, f])),
    [friends],
  );
  const groupsById = useMemo(
    () => new Map(groups.map((g) => [g.id, g])),
    [groups],
  );

  const nameOf = (id: string) =>
    id === activeUserId ? 'You' : (friendsById.get(id)?.name ?? 'Friend');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();

    return entries
      .filter((entry) => {
        if (activeGroupId !== 'all' && entry.groupId !== activeGroupId) return false;

        if (entry.kind === 'expense') {
          if (entry.deletedAt && filter !== 'reverted') return false;
          if (filter === 'settlements') return false;
          if (filter === 'reverted' && !entry.deletedAt) return false;
          if (categoryFilter !== 'all' && entry.category !== categoryFilter) return false;

          if (!q) return true;
          const payerNames = entry.payers
            .map((p) => friendsById.get(p.memberId)?.name ?? '')
            .join(' ')
            .toLowerCase();
          return (
            entry.note.toLowerCase().includes(q) ||
            entry.category.toLowerCase().includes(q) ||
            payerNames.includes(q)
          );
        }

        // Settlement
        if (filter === 'expenses') return false;
        if (categoryFilter !== 'all') return false;
        if (filter === 'reverted') {
          if (!entry.revertedAt) return false;
        } else if (filter === 'settlements') {
          if (entry.revertedAt) return false;
        }

        if (!q) return true;
        const fromName = (friendsById.get(entry.fromId)?.name ?? '').toLowerCase();
        const toName = (friendsById.get(entry.toId)?.name ?? '').toLowerCase();
        return (
          fromName.includes(q) ||
          toName.includes(q) ||
          entry.note.toLowerCase().includes(q) ||
          entry.upiIdUsed.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const ta = new Date(a.kind === 'expense' ? a.occurredAt : a.settledAt).getTime();
        const tb = new Date(b.kind === 'expense' ? b.occurredAt : b.settledAt).getTime();
        return tb - ta;
      });
  }, [entries, activeGroupId, filter, categoryFilter, query, friendsById]);

  return (
    <div className="space-y-3">
      {/* Search Bar */}
      <div className="relative">
        <SearchIcon
          size={17}
          className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-[var(--text-muted)]"
        />
        <input
          type="search"
          placeholder="Search bills, notes, friends..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="min-h-[44px] w-full rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] pr-4 pl-10 text-sm text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)] focus:border-[var(--accent)]"
        />
      </div>

      {/* Filter Pills + Category */}
      <div className="flex items-center gap-2">
        <div className="no-scrollbar flex flex-1 gap-1.5 overflow-x-auto">
          {(
            [
              ['all', 'All'],
              ['expenses', 'Bills'],
              ['settlements', 'Settled'],
              ['reverted', 'Reverted'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFilter(id)}
              className={`min-h-[36px] shrink-0 rounded-full border px-3 text-xs font-medium ${
                filter === id
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <select
          aria-label="Filter by category"
          value={categoryFilter}
          onChange={(e) =>
            setCategoryFilter(e.target.value as ExpenseCategory | 'all')
          }
          className="min-h-[36px] shrink-0 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--text-secondary)]"
        >
          <option value="all">Category: All</option>
          {EXPENSE_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>

      {/* Ledger List */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-8 text-center text-xs text-[var(--text-secondary)]">
          No matching bills or settlements found.
        </div>
      ) : (
        <div className="divide-y divide-[var(--border-hairline)] overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
          {filtered.map((entry) => {
            const group = groupsById.get(entry.groupId);

            if (entry.kind === 'expense') {
              const dateLabel = new Date(entry.occurredAt).toLocaleString('en-IN', {
                month: 'short',
                day: 'numeric',
                hour: 'numeric',
                minute: '2-digit',
              });
              const yourShare =
                entry.shares.find((s) => s.memberId === activeUserId)?.amountPaise ?? 0;
              const payerLabel =
                entry.payers.length > 1
                  ? `${entry.payers.length} payers`
                  : `${nameOf(entry.payers[0]?.memberId ?? '')} paid`;

              return (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => onOpenEntry(entry)}
                  className="flex min-h-[60px] w-full items-center justify-between gap-3 px-4 py-3 text-left active:bg-[var(--bg-elevated)]"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`truncate text-sm font-semibold ${
                          entry.deletedAt
                            ? 'line-through text-[var(--text-muted)]'
                            : 'text-[var(--text-primary)]'
                        }`}
                      >
                        {entry.note || entry.category}
                      </span>
                      {entry.deletedAt && (
                        <span className="rounded bg-[var(--danger-soft)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--danger)]">
                          Deleted
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 truncate text-xs text-[var(--text-secondary)]">
                      {payerLabel} · {entry.shares.length} split · {dateLabel}
                      {group ? ` · ${group.emoji}` : ''}
                    </p>
                  </div>

                  <div className="shrink-0 text-right">
                    <p className="tabular-nums text-sm font-semibold text-[var(--text-primary)]">
                      {formatPaise(entry.totalPaise)}
                    </p>
                    {yourShare > 0 && (
                      <p className="tabular-nums text-[11px] text-[var(--text-secondary)]">
                        You: {formatPaise(yourShare)}
                      </p>
                    )}
                  </div>
                </button>
              );
            }

            // Settlement row with clean Undo / Revert option
            const timeLabel = new Date(entry.settledAt).toLocaleString('en-IN', {
              month: 'short',
              day: 'numeric',
              hour: 'numeric',
              minute: '2-digit',
            });

            return (
              <div
                key={entry.id}
                className="flex min-h-[60px] items-center justify-between gap-3 px-4 py-3"
              >
                <button
                  type="button"
                  onClick={() => onOpenEntry(entry)}
                  className="min-w-0 flex-1 text-left"
                >
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`truncate text-sm font-medium ${
                        entry.revertedAt
                          ? 'line-through text-[var(--text-muted)]'
                          : 'text-[var(--text-primary)]'
                      }`}
                    >
                      {nameOf(entry.fromId)} paid {nameOf(entry.toId)}
                    </span>
                    {entry.revertedAt && (
                      <span className="rounded bg-[var(--danger-soft)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--danger)]">
                        Reverted
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 truncate text-xs text-[var(--text-secondary)]">
                    {timeLabel}
                    {entry.note ? ` · ${entry.note}` : ''}
                  </p>
                </button>

                <div className="flex shrink-0 items-center gap-2">
                  <span
                    className={`tabular-nums text-sm font-semibold ${
                      entry.revertedAt
                        ? 'line-through text-[var(--text-muted)]'
                        : 'text-[var(--positive)]'
                    }`}
                  >
                    {formatPaise(entry.amountPaise)}
                  </span>

                  {!entry.revertedAt && (
                    <button
                      type="button"
                      onClick={() => onRevertSettlement(entry.id)}
                      aria-label="Undo settlement"
                      title="Undo / Revert"
                      className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] active:bg-[var(--bg-subtle)]"
                    >
                      <UndoIcon size={15} />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
