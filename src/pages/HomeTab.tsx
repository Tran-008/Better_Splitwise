import { useMemo } from 'react';
import type {
  Friend,
  Group,
  LedgerEntry,
  SimplifiedTransfer,
} from '../types.ts';
import { computeBalances, isActiveExpense } from '../engine/balances.ts';
import { formatPaise } from '../engine/money.ts';
import { Avatar } from '../components/Avatar.tsx';
import { QrIcon } from '../components/Icons.tsx';

interface HomeTabProps {
  friends: Friend[];
  groups: Group[];
  entries: LedgerEntry[];
  activeUserId: string;
  activeGroupId: string;
  onSelectGroup: (groupId: string) => void;
  onOpenSettle: (transfer: SimplifiedTransfer, groupId: string) => void;
  onOpenEntry: (entry: LedgerEntry) => void;
  onGoToHistory: () => void;
  onOpenAdd: () => void;
}

export function HomeTab({
  friends,
  groups,
  entries,
  activeUserId,
  activeGroupId,
  onSelectGroup,
  onOpenSettle,
  onOpenEntry,
  onGoToHistory,
  onOpenAdd,
}: HomeTabProps) {
  const friendsById = useMemo(
    () => new Map(friends.map((f) => [f.id, f])),
    [friends],
  );

  const activeGroup = groups.find((g) => g.id === activeGroupId);
  const simplifyDebts = activeGroup ? activeGroup.simplifyDebts : true;

  const balances = useMemo(
    () => computeBalances(entries, activeGroupId, simplifyDebts),
    [entries, activeGroupId, simplifyDebts],
  );

  const myNetPaise = balances.netByMember[activeUserId] ?? 0;

  const myTransfers = useMemo(
    () =>
      balances.transfers.filter(
        (t) => t.fromId === activeUserId || t.toId === activeUserId,
      ),
    [balances.transfers, activeUserId],
  );

  const otherTransfers = useMemo(
    () =>
      balances.transfers.filter(
        (t) => t.fromId !== activeUserId && t.toId !== activeUserId,
      ),
    [balances.transfers, activeUserId],
  );

  const recentEntries = useMemo(() => {
    return entries
      .filter((e) => {
        if (activeGroupId !== 'all' && e.groupId !== activeGroupId) return false;
        if (e.kind === 'expense') return !e.deletedAt;
        return !e.revertedAt;
      })
      .sort((a, b) => {
        const ta = new Date(a.kind === 'expense' ? a.occurredAt : a.settledAt).getTime();
        const tb = new Date(b.kind === 'expense' ? b.occurredAt : b.settledAt).getTime();
        return tb - ta;
      })
      .slice(0, 5);
  }, [entries, activeGroupId]);

  const firstOwedTransfer = myTransfers.find((t) => t.fromId === activeUserId);
  const effectiveGroupIdForSettle =
    activeGroupId === 'all' ? (groups[0]?.id ?? 'g_squad') : activeGroupId;

  const nameOf = (id: string) =>
    id === activeUserId ? 'You' : (friendsById.get(id)?.name ?? 'Friend');

  return (
    <div className="space-y-4">
      {/* Group Selector Pills */}
      <div className="no-scrollbar flex gap-2 overflow-x-auto pb-0.5">
        <button
          type="button"
          onClick={() => onSelectGroup('all')}
          className={`min-h-[38px] shrink-0 rounded-full border px-3.5 text-xs font-medium transition-colors ${
            activeGroupId === 'all'
              ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
              : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
          }`}
        >
          All Groups
        </button>
        {groups.map((g) => {
          const active = activeGroupId === g.id;
          return (
            <button
              key={g.id}
              type="button"
              onClick={() => onSelectGroup(g.id)}
              className={`min-h-[38px] shrink-0 rounded-full border px-3.5 text-xs font-medium transition-colors ${
                active
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
              }`}
            >
              {g.emoji} {g.name}
            </button>
          );
        })}
      </div>

      {/* Hero Running Tab Balance Card */}
      <section className="rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-card)]">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-[var(--text-secondary)]">
              {activeGroup ? `${activeGroup.emoji} ${activeGroup.name} · ` : ''}Net Running Tab
            </p>
            <p
              className={`tabular-nums mt-1.5 text-3xl font-bold tracking-tight ${
                myNetPaise > 0
                  ? 'text-[var(--positive)]'
                  : myNetPaise < 0
                    ? 'text-[var(--danger)]'
                    : 'text-[var(--text-primary)]'
              }`}
            >
              {myNetPaise === 0
                ? '₹0'
                : formatPaise(Math.abs(myNetPaise))}
            </p>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              {myNetPaise > 0
                ? 'Friends owe you overall'
                : myNetPaise < 0
                  ? 'You owe overall'
                  : 'All settled up cleanly'}
            </p>
          </div>

          {firstOwedTransfer ? (
            <button
              type="button"
              onClick={() =>
                onOpenSettle(firstOwedTransfer, effectiveGroupIdForSettle)
              }
              className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-2xl bg-[var(--accent)] px-4 text-xs font-semibold text-[var(--accent-fg)] active:opacity-90"
            >
              <QrIcon size={16} />
              <span>Settle Up</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenAdd}
              className="inline-flex min-h-[44px] shrink-0 items-center rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3.5 text-xs font-semibold text-[var(--text-primary)] active:bg-[var(--bg-subtle)]"
            >
              + Add Bill
            </button>
          )}
        </div>

        {simplifyDebts && balances.transfers.length > 0 && (
          <p className="mt-3 border-t border-[var(--border-hairline)] pt-2.5 text-[11px] text-[var(--text-muted)]">
            Debt simplification active — collapsed into {balances.transfers.length}{' '}
            {balances.transfers.length === 1 ? 'transfer' : 'transfers'}.
          </p>
        )}
      </section>

      {/* Your Transfers */}
      <section className="space-y-2">
        <h2 className="px-1 text-xs font-semibold tracking-wide text-[var(--text-secondary)] uppercase">
          Your Running Balances
        </h2>

        {myTransfers.length === 0 ? (
          <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-5 text-center">
            <p className="text-sm font-medium text-[var(--text-primary)]">
              No pending transfers
            </p>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              Tap + Bill below whenever you split chai, food, or rides.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[var(--border-hairline)] overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
            {myTransfers.map((t) => {
              const youOwe = t.fromId === activeUserId;
              const peerId = youOwe ? t.toId : t.fromId;
              const peer = friendsById.get(peerId);
              if (!peer) return null;

              return (
                <div
                  key={`${t.fromId}-${t.toId}`}
                  className="flex items-center justify-between gap-3 px-4 py-3"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <Avatar name={peer.name} color={peer.color} />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                        {youOwe ? `You owe ${peer.name}` : `${peer.name} owes you`}
                      </p>
                      <p
                        className={`tabular-nums text-xs font-semibold ${
                          youOwe ? 'text-[var(--danger)]' : 'text-[var(--positive)]'
                        }`}
                      >
                        {formatPaise(t.amountPaise)}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onOpenSettle(t, effectiveGroupIdForSettle)}
                    className={`min-h-[42px] shrink-0 rounded-xl px-3.5 text-xs font-semibold transition-colors ${
                      youOwe
                        ? 'bg-[var(--accent)] text-[var(--accent-fg)] active:opacity-90'
                        : 'border border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--text-primary)] active:bg-[var(--bg-subtle)]'
                    }`}
                  >
                    {youOwe ? 'Pay Now' : 'Settle'}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Other Squad Transfers */}
      {otherTransfers.length > 0 && (
        <section className="space-y-2">
          <h2 className="px-1 text-xs font-semibold tracking-wide text-[var(--text-secondary)] uppercase">
            Between Squadmates
          </h2>
          <div className="divide-y divide-[var(--border-hairline)] overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
            {otherTransfers.map((t) => (
              <div
                key={`${t.fromId}-${t.toId}`}
                className="flex items-center justify-between gap-3 px-4 py-2.5"
              >
                <p className="min-w-0 truncate text-xs text-[var(--text-secondary)]">
                  <span className="font-semibold text-[var(--text-primary)]">
                    {nameOf(t.fromId)}
                  </span>{' '}
                  owes{' '}
                  <span className="font-semibold text-[var(--text-primary)]">
                    {nameOf(t.toId)}
                  </span>
                </p>
                <div className="flex shrink-0 items-center gap-2.5">
                  <span className="tabular-nums text-xs font-semibold text-[var(--text-primary)]">
                    {formatPaise(t.amountPaise)}
                  </span>
                  <button
                    type="button"
                    onClick={() => onOpenSettle(t, effectiveGroupIdForSettle)}
                    className="min-h-[34px] rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-2.5 text-[11px] font-medium text-[var(--text-primary)]"
                  >
                    Settle
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Recent Activity */}
      <section className="space-y-2">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-xs font-semibold tracking-wide text-[var(--text-secondary)] uppercase">
            Recent Bills &amp; Settlements
          </h2>
          <button
            type="button"
            onClick={onGoToHistory}
            className="text-xs font-medium text-[var(--accent)]"
          >
            See all
          </button>
        </div>

        {recentEntries.length === 0 ? (
          <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-4 text-center text-xs text-[var(--text-secondary)]">
            No bills logged yet in this view.
          </div>
        ) : (
          <div className="divide-y divide-[var(--border-hairline)] overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
            {recentEntries.map((entry) => {
              if (isActiveExpense(entry)) {
                const yourPaid =
                  entry.payers.find((p) => p.memberId === activeUserId)?.amountPaise ?? 0;
                const yourShare =
                  entry.shares.find((s) => s.memberId === activeUserId)?.amountPaise ?? 0;
                const yourImpact = yourPaid - yourShare;
                const primaryPayer = nameOf(entry.payers[0]?.memberId ?? '');

                return (
                  <button
                    key={entry.id}
                    type="button"
                    onClick={() => onOpenEntry(entry)}
                    className="flex min-h-[56px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors active:bg-[var(--bg-elevated)]"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                        {entry.note || entry.category}
                      </p>
                      <p className="mt-0.5 truncate text-xs text-[var(--text-secondary)]">
                        {entry.payers.length > 1
                          ? `${entry.payers.length} paid`
                          : `${primaryPayer} paid`}{' '}
                        {formatPaise(entry.totalPaise)} · {entry.category}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      {yourImpact === 0 ? (
                        <span className="text-xs text-[var(--text-muted)]">Not in split</span>
                      ) : (
                        <>
                          <p
                            className={`tabular-nums text-xs font-semibold ${
                              yourImpact > 0
                                ? 'text-[var(--positive)]'
                                : 'text-[var(--danger)]'
                            }`}
                          >
                            {yourImpact > 0
                              ? `Lent ${formatPaise(yourImpact)}`
                              : `Owe ${formatPaise(-yourImpact)}`}
                          </p>
                          <p className="tabular-nums text-[10px] text-[var(--text-muted)]">
                            Share {formatPaise(yourShare)}
                          </p>
                        </>
                      )}
                    </div>
                  </button>
                );
              }

              // Settlement
              if (entry.kind === 'settlement') {
                const timeStr = new Date(entry.settledAt).toLocaleTimeString('en-IN', {
                  hour: 'numeric',
                  minute: '2-digit',
                });
                return (
                  <button
                    key={entry.id}
                    type="button"
                    onClick={() => onOpenEntry(entry)}
                    className="flex min-h-[54px] w-full items-center justify-between gap-3 px-4 py-3 text-left active:bg-[var(--bg-elevated)]"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-[var(--text-primary)]">
                        {nameOf(entry.fromId)} paid {nameOf(entry.toId)}
                      </p>
                      <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                        Settled via UPI · {timeStr}
                      </p>
                    </div>
                    <span className="tabular-nums shrink-0 text-sm font-semibold text-[var(--positive)]">
                      {formatPaise(entry.amountPaise)}
                    </span>
                  </button>
                );
              }

              return null;
            })}
          </div>
        )}
      </section>
    </div>
  );
}
