import { useMemo, useState } from 'react';
import type { BudgetConfig, Friend, Group, LedgerEntry } from '../types.ts';
import {
  computeSpendAnalytics,
  getPresetDateRange,
  type StatsRangePreset,
} from '../engine/analytics.ts';
import { buildSpendCsv, downloadTextFile } from '../engine/csv.ts';
import { formatPaise, parseInrToPaise } from '../engine/money.ts';
import { SpendChart } from '../components/SpendChart.tsx';
import { DownloadIcon } from '../components/Icons.tsx';

interface StatsTabProps {
  entries: LedgerEntry[];
  friends: Friend[];
  groups: Group[];
  activeUserId: string;
  activeGroupId: string;
  budget: BudgetConfig;
  onSaveBudget: (next: BudgetConfig) => void;
}

function toDateInput(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function StatsTab({
  entries,
  friends,
  groups,
  activeUserId,
  activeGroupId,
  budget,
  onSaveBudget,
}: StatsTabProps) {
  const [preset, setPreset] = useState<StatsRangePreset>('week');
  const defaultWeek = useMemo(() => getPresetDateRange('week'), []);
  const [customStart, setCustomStart] = useState(toDateInput(defaultWeek.start));
  const [customEnd, setCustomEnd] = useState(toDateInput(defaultWeek.end));
  const [editingBudget, setEditingBudget] = useState(false);
  const [weeklyInput, setWeeklyInput] = useState(
    budget.weeklyCapPaise ? String(Math.round(budget.weeklyCapPaise / 100)) : '',
  );
  const [monthlyInput, setMonthlyInput] = useState(
    budget.monthlyCapPaise ? String(Math.round(budget.monthlyCapPaise / 100)) : '',
  );

  const range = useMemo(() => {
    if (preset === 'week' || preset === 'month') {
      return getPresetDateRange(preset);
    }
    const start = new Date(`${customStart}T00:00:00`);
    const end = new Date(`${customEnd}T23:59:59`);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || start > end) {
      return getPresetDateRange('month');
    }
    return { start, end };
  }, [preset, customStart, customEnd]);

  const analytics = useMemo(
    () =>
      computeSpendAnalytics(
        entries,
        activeUserId,
        activeGroupId,
        range.start,
        range.end,
      ),
    [entries, activeUserId, activeGroupId, range],
  );

  const friendsById = useMemo(
    () => new Map(friends.map((f) => [f.id, f])),
    [friends],
  );
  const groupsById = useMemo(
    () => new Map(groups.map((g) => [g.id, g])),
    [groups],
  );

  // Active budget cap corresponding to current view (week vs month)
  const relevantCapPaise =
    preset === 'week'
      ? budget.weeklyCapPaise
      : preset === 'month'
        ? budget.monthlyCapPaise
        : (budget.monthlyCapPaise ?? budget.weeklyCapPaise);

  const budgetRatio =
    relevantCapPaise && relevantCapPaise > 0
      ? analytics.actualSpendPaise / relevantCapPaise
      : 0;
  const budgetPct = Math.min(100, Math.round(budgetRatio * 100));
  const budgetColor =
    budgetRatio >= 1
      ? 'var(--danger)'
      : budgetRatio >= 0.75
        ? 'var(--warning)'
        : 'var(--positive)';

  const handleSaveBudget = (e: React.FormEvent) => {
    e.preventDefault();
    const w = weeklyInput.trim() ? parseInrToPaise(weeklyInput) : null;
    const m = monthlyInput.trim() ? parseInrToPaise(monthlyInput) : null;
    onSaveBudget({ weeklyCapPaise: w, monthlyCapPaise: m });
    setEditingBudget(false);
  };

  const handleExportCsv = () => {
    const csv = buildSpendCsv(
      analytics.filteredExpenses,
      activeUserId,
      friendsById,
      groupsById,
    );
    const filename = `splitwise-spend-${toDateInput(range.start)}-to-${toDateInput(range.end)}.csv`;
    downloadTextFile(filename, csv, 'text/csv;charset=utf-8');
  };

  return (
    <div className="space-y-4">
      {/* Period Switcher */}
      <div className="flex items-center justify-between gap-2">
        <div className="grid flex-1 grid-cols-3 gap-1 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1">
          {(
            [
              ['week', 'This Week'],
              ['month', 'This Month'],
              ['custom', 'Custom'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setPreset(id)}
              className={`min-h-[38px] rounded-xl text-xs font-semibold transition-colors ${
                preset === id
                  ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <button
          type="button"
          disabled={analytics.filteredExpenses.length === 0}
          onClick={handleExportCsv}
          aria-label="Export CSV"
          className="inline-flex min-h-[46px] shrink-0 items-center gap-1.5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 text-xs font-semibold text-[var(--text-primary)] disabled:opacity-40 active:bg-[var(--bg-elevated)]"
        >
          <DownloadIcon size={15} />
          <span>CSV</span>
        </button>
      </div>

      {preset === 'custom' && (
        <div className="grid grid-cols-2 gap-2 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3">
          <div>
            <label className="mb-1 block text-[11px] text-[var(--text-secondary)]">
              From
            </label>
            <input
              type="date"
              value={customStart}
              onChange={(e) => setCustomStart(e.target.value)}
              className="min-h-[40px] w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-2.5 text-sm text-[var(--text-primary)]"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] text-[var(--text-secondary)]">
              To
            </label>
            <input
              type="date"
              value={customEnd}
              onChange={(e) => setCustomEnd(e.target.value)}
              className="min-h-[40px] w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-2.5 text-sm text-[var(--text-primary)]"
            />
          </div>
        </div>
      )}

      {/* Crucial Accuracy Split: Your Actual Share vs Fronted for Friends */}
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
          <p className="text-[11px] font-medium text-[var(--text-secondary)]">
            Your Actual Spend
          </p>
          <p className="tabular-nums mt-1 text-2xl font-bold text-[var(--text-primary)]">
            {formatPaise(analytics.actualSpendPaise)}
          </p>
          <p className="mt-1 text-[11px] text-[var(--text-muted)]">
            Only your split shares ({analytics.billCount} bills)
          </p>
        </div>

        <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
          <p className="text-[11px] font-medium text-[var(--text-secondary)]">
            Fronted for Friends
          </p>
          <p className="tabular-nums mt-1 text-2xl font-bold text-[var(--accent)]">
            {formatPaise(analytics.frontedForFriendsPaise)}
          </p>
          <p className="tabular-nums mt-1 text-[11px] text-[var(--text-muted)]">
            Total paid out: {formatPaise(analytics.totalPaidOutPaise)}
          </p>
        </div>
      </div>

      {/* Private Personal Budget Cap */}
      <section className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-xs font-semibold text-[var(--text-primary)]">
              Private {preset === 'week' ? 'Weekly' : 'Monthly'} Budget Cap
            </h2>
            {relevantCapPaise ? (
              <p className="tabular-nums mt-0.5 text-xs text-[var(--text-secondary)]">
                {formatPaise(analytics.actualSpendPaise)} of{' '}
                {formatPaise(relevantCapPaise)} ({Math.round(budgetRatio * 100)}%)
              </p>
            ) : (
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                No limit set — tap Set Cap to track your spend.
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={() => setEditingBudget((v) => !v)}
            className="min-h-[36px] rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 text-xs font-medium text-[var(--text-primary)]"
          >
            {editingBudget ? 'Cancel' : relevantCapPaise ? 'Edit Cap' : 'Set Cap'}
          </button>
        </div>

        {relevantCapPaise && !editingBudget && (
          <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]">
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${budgetPct}%`,
                backgroundColor: budgetColor,
              }}
            />
          </div>
        )}

        {editingBudget && (
          <form onSubmit={handleSaveBudget} className="mt-3 space-y-2.5 border-t border-[var(--border-hairline)] pt-3">
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-[11px] text-[var(--text-secondary)]">
                  Weekly Cap (₹)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  placeholder="2500"
                  value={weeklyInput}
                  onChange={(e) => setWeeklyInput(e.target.value.replace(/[^0-9.]/g, ''))}
                  className="tabular-nums min-h-[42px] w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-[var(--text-secondary)]">
                  Monthly Cap (₹)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  placeholder="10000"
                  value={monthlyInput}
                  onChange={(e) => setMonthlyInput(e.target.value.replace(/[^0-9.]/g, ''))}
                  className="tabular-nums min-h-[42px] w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]"
                />
              </div>
            </div>
            <button
              type="submit"
              className="min-h-[42px] w-full rounded-xl bg-[var(--accent)] text-xs font-semibold text-[var(--accent-fg)]"
            >
              Save Personal Caps
            </button>
          </form>
        )}
      </section>

      {/* Lightweight SVG Bar Chart */}
      <section className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-xs font-semibold text-[var(--text-primary)]">
            Daily Spend Trend
          </h2>
          <div className="flex items-center gap-3 text-[10px] text-[var(--text-secondary)]">
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-xs bg-[var(--accent)]" />
              Your Share
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-xs bg-[var(--text-muted)] opacity-45" />
              Fronted
            </span>
          </div>
        </div>

        <SpendChart buckets={analytics.buckets} />
      </section>

      {/* Category Breakdown */}
      <section className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
        <h2 className="mb-3 text-xs font-semibold text-[var(--text-primary)]">
          By Category (Your Share)
        </h2>

        {analytics.categories.length === 0 ? (
          <p className="py-3 text-center text-xs text-[var(--text-secondary)]">
            No personal spend recorded in this period.
          </p>
        ) : (
          <div className="space-y-3">
            {analytics.categories.map((item) => (
              <div key={item.category}>
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[var(--text-primary)]">
                    {item.category}{' '}
                    <span className="text-[var(--text-muted)]">({item.billCount})</span>
                  </span>
                  <span className="tabular-nums font-semibold text-[var(--text-primary)]">
                    {formatPaise(item.actualSpendPaise)}{' '}
                    <span className="text-[var(--text-secondary)]">({item.percent}%)</span>
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]">
                  <div
                    className="h-full rounded-full bg-[var(--accent)]"
                    style={{ width: `${Math.max(4, item.percent)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
