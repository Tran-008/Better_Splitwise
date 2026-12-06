import { useEffect, useMemo, useState } from 'react';
import {
  EXPENSE_CATEGORIES,
  type ExpenseCategory,
  type ExpensePayer,
  type ExpenseRecord,
  type ExpenseShare,
  type Friend,
  type Group,
  type RecurringCadence,
  type SplitMethod,
} from '../types.ts';
import {
  formatPaise,
  formatPlainInrDecimal,
  parseInrToPaise,
  splitByWeightsPaise,
  splitEquallyPaise,
} from '../engine/money.ts';
import { sanitizeText } from '../security/validation.ts';
import { triggerSubtleHaptic } from '../utils/platform.ts';
import { Avatar } from './Avatar.tsx';
import { BottomSheet } from './BottomSheet.tsx';
import { CheckIcon } from './Icons.tsx';

interface AddExpenseSheetProps {
  open: boolean;
  onClose: () => void;
  friends: Friend[];
  groups: Group[];
  activeUserId: string;
  activeGroupId: string;
  editingExpense?: ExpenseRecord | null;
  onSaveExpense: (
    payload: Omit<ExpenseRecord, 'id' | 'kind' | 'createdAt' | 'createdById'>,
    editingId?: string,
  ) => void;
}

function toLocalDateTimeInput(iso?: string): string {
  const d = iso ? new Date(iso) : new Date();
  const off = d.getTimezoneOffset();
  const local = new Date(d.getTime() - off * 60000);
  return local.toISOString().slice(0, 16);
}

export function AddExpenseSheet({
  open,
  onClose,
  friends,
  groups,
  activeUserId,
  activeGroupId,
  editingExpense,
  onSaveExpense,
}: AddExpenseSheetProps) {
  const defaultGroupId =
    activeGroupId !== 'all' ? activeGroupId : (groups[0]?.id ?? 'g_squad');

  const [groupId, setGroupId] = useState(defaultGroupId);
  const [amountInput, setAmountInput] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('Food');
  const [note, setNote] = useState('');
  const [occurredAtInput, setOccurredAtInput] = useState(toLocalDateTimeInput());
  const [splitMethod, setSplitMethod] = useState<SplitMethod>('equal');
  const [multiPayerMode, setMultiPayerMode] = useState(false);
  const [singlePayerId, setSinglePayerId] = useState(activeUserId);
  const [multiPayerAmounts, setMultiPayerAmounts] = useState<Record<string, string>>({});
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [customInputs, setCustomInputs] = useState<Record<string, string>>({});
  const [recurring, setRecurring] = useState<RecurringCadence>('none');
  const [showMoreOptions, setShowMoreOptions] = useState(false);

  const selectedGroup = groups.find((g) => g.id === groupId) ?? groups[0];
  const groupMembers = useMemo(() => {
    const idSet = new Set(selectedGroup?.memberIds ?? friends.map((f) => f.id));
    const list = friends.filter((f) => idSet.has(f.id));
    return list.length > 0 ? list : friends;
  }, [friends, selectedGroup]);

  useEffect(() => {
    if (!open) return;

    if (editingExpense) {
      setGroupId(editingExpense.groupId);
      setAmountInput(
        editingExpense.totalPaise % 100 === 0
          ? String(editingExpense.totalPaise / 100)
          : formatPlainInrDecimal(editingExpense.totalPaise),
      );
      setCategory(editingExpense.category);
      setNote(editingExpense.note);
      setOccurredAtInput(toLocalDateTimeInput(editingExpense.occurredAt));
      setSplitMethod(editingExpense.splitMethod);
      setRecurring(editingExpense.recurring ?? 'none');
      setShowMoreOptions(
        Boolean(editingExpense.recurring && editingExpense.recurring !== 'none'),
      );

      if (editingExpense.payers.length > 1) {
        setMultiPayerMode(true);
        const map: Record<string, string> = {};
        editingExpense.payers.forEach((p) => {
          map[p.memberId] = formatPlainInrDecimal(p.amountPaise);
        });
        setMultiPayerAmounts(map);
      } else {
        setMultiPayerMode(false);
        setSinglePayerId(editingExpense.payers[0]?.memberId ?? activeUserId);
        setMultiPayerAmounts({});
      }

      setSelectedIds(editingExpense.shares.map((s) => s.memberId));
      const customMap: Record<string, string> = {};
      editingExpense.shares.forEach((s) => {
        if (editingExpense.splitMethod === 'exact') {
          customMap[s.memberId] =
            s.amountPaise % 100 === 0
              ? String(s.amountPaise / 100)
              : formatPlainInrDecimal(s.amountPaise);
        } else if (
          editingExpense.splitMethod === 'percent' ||
          editingExpense.splitMethod === 'shares'
        ) {
          customMap[s.memberId] = String(s.rawWeight ?? 1);
        }
      });
      setCustomInputs(customMap);
    } else {
      const targetGroup =
        groups.find((g) => g.id === defaultGroupId) ?? groups[0];
      const memberIds = targetGroup?.memberIds ?? friends.map((f) => f.id);
      setGroupId(targetGroup?.id ?? defaultGroupId);
      setAmountInput('');
      setCategory('Chai/Snacks');
      setNote('');
      setOccurredAtInput(toLocalDateTimeInput());
      setSplitMethod('equal');
      setMultiPayerMode(false);
      setSinglePayerId(
        memberIds.includes(activeUserId) ? activeUserId : (memberIds[0] ?? activeUserId),
      );
      setMultiPayerAmounts({});
      setSelectedIds(memberIds);
      setCustomInputs({});
      setRecurring('none');
      setShowMoreOptions(false);
    }
  }, [open, editingExpense, activeUserId, defaultGroupId, friends, groups]);

  const totalPaise = parseInrToPaise(amountInput) ?? 0;

  // Compute live shares + validation
  const splitEvaluation = useMemo(() => {
    if (totalPaise <= 0) {
      return { valid: false, shares: [] as ExpenseShare[], statusText: 'Enter bill amount' };
    }
    if (selectedIds.length === 0) {
      return { valid: false, shares: [] as ExpenseShare[], statusText: 'Select at least 1 person' };
    }

    if (splitMethod === 'equal') {
      const shares = splitEquallyPaise(totalPaise, selectedIds);
      return { valid: true, shares, statusText: '' };
    }

    if (splitMethod === 'exact') {
      const shares: ExpenseShare[] = selectedIds.map((memberId) => ({
        memberId,
        amountPaise: parseInrToPaise(customInputs[memberId] ?? '', true) ?? 0,
      }));
      const sum = shares.reduce((acc, s) => acc + s.amountPaise, 0);
      const diff = totalPaise - sum;
      if (diff === 0) {
        return { valid: true, shares, statusText: 'Exact match ✓' };
      }
      return {
        valid: false,
        shares,
        statusText:
          diff > 0
            ? `${formatPaise(diff)} remaining to assign`
            : `${formatPaise(-diff)} over total`,
      };
    }

    if (splitMethod === 'percent') {
      const entries = selectedIds.map((memberId) => {
        const raw = Number.parseFloat(customInputs[memberId] ?? '');
        const pct = Number.isFinite(raw) && raw > 0 ? Math.round(raw * 100) : 0; // basis points
        return { memberId, weight: pct, rawPct: Number.isFinite(raw) ? raw : 0 };
      });
      const sumBps = entries.reduce((acc, e) => acc + e.weight, 0);
      if (sumBps !== 10000) {
        const diffPct = (10000 - sumBps) / 100;
        return {
          valid: false,
          shares: [],
          statusText:
            diffPct > 0
              ? `${diffPct.toFixed(1).replace(/\.0$/, '')}% remaining (must equal 100%)`
              : `${Math.abs(diffPct).toFixed(1).replace(/\.0$/, '')}% over 100%`,
        };
      }
      const shares = splitByWeightsPaise(totalPaise, entries).map((s, idx) => ({
        ...s,
        rawWeight: entries[idx]?.rawPct ?? 0,
      }));
      return { valid: true, shares, statusText: '100% assigned ✓' };
    }

    // Shares (1x, 2x, etc.)
    const entries = selectedIds.map((memberId) => {
      const raw = Number.parseFloat(customInputs[memberId] ?? '1');
      const w = Number.isFinite(raw) && raw > 0 ? raw : 0;
      return { memberId, weight: Math.round(w * 100), rawCount: w };
    });
    const totalWeight = entries.reduce((acc, e) => acc + e.weight, 0);
    if (totalWeight <= 0) {
      return { valid: false, shares: [], statusText: 'Assign at least 1 share' };
    }
    const shares = splitByWeightsPaise(totalPaise, entries).map((s, idx) => ({
      ...s,
      rawWeight: entries[idx]?.rawCount ?? 1,
    }));
    return { valid: true, shares, statusText: '' };
  }, [totalPaise, selectedIds, splitMethod, customInputs]);

  // Payers validation
  const payerEvaluation = useMemo(() => {
    if (!multiPayerMode) {
      return {
        valid: totalPaise > 0 && Boolean(singlePayerId),
        payers: totalPaise > 0 ? [{ memberId: singlePayerId, amountPaise: totalPaise }] : [],
        statusText: '',
      };
    }
    const payers: ExpensePayer[] = groupMembers
      .map((m) => ({
        memberId: m.id,
        amountPaise: parseInrToPaise(multiPayerAmounts[m.id] ?? '', true) ?? 0,
      }))
      .filter((p) => p.amountPaise > 0);

    const sum = payers.reduce((acc, p) => acc + p.amountPaise, 0);
    const diff = totalPaise - sum;
    if (totalPaise > 0 && diff === 0) {
      return { valid: true, payers, statusText: 'Paid total matches ✓' };
    }
    return {
      valid: false,
      payers,
      statusText:
        diff > 0
          ? `Payers need ${formatPaise(diff)} more`
          : `Payers are ${formatPaise(-diff)} over`,
    };
  }, [multiPayerMode, singlePayerId, multiPayerAmounts, groupMembers, totalPaise]);

  const canSubmit = splitEvaluation.valid && payerEvaluation.valid;

  const toggleMember = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const selectAllMembers = () => {
    const allIds = groupMembers.map((m) => m.id);
    const allSelected = allIds.every((id) => selectedIds.includes(id));
    setSelectedIds(allSelected ? [activeUserId].filter((id) => allIds.includes(id)) : allIds);
  };

  const handleGroupChange = (nextGroupId: string) => {
    setGroupId(nextGroupId);
    const g = groups.find((x) => x.id === nextGroupId);
    if (g) {
      setSelectedIds(g.memberIds);
      if (!g.memberIds.includes(singlePayerId)) {
        setSinglePayerId(g.memberIds[0] ?? activeUserId);
      }
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;

    const occurredIso = occurredAtInput
      ? new Date(occurredAtInput).toISOString()
      : new Date().toISOString();

    triggerSubtleHaptic();
    onSaveExpense(
      {
        groupId,
        totalPaise,
        category,
        note: sanitizeText(note, 100),
        occurredAt: occurredIso,
        splitMethod,
        payers: payerEvaluation.payers,
        shares: splitEvaluation.shares.filter((s) => s.amountPaise > 0),
        recurring,
      },
      editingExpense?.id,
    );
    onClose();
  };

  const shareByMemberId = new Map(
    splitEvaluation.shares.map((s) => [s.memberId, s.amountPaise]),
  );

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={editingExpense ? 'Edit Bill' : 'Add Bill'}
      subtitle={selectedGroup ? `${selectedGroup.emoji} ${selectedGroup.name}` : undefined}
      footer={
        <button
          type="submit"
          form="add-expense-form"
          disabled={!canSubmit}
          className="flex min-h-[48px] w-full items-center justify-center rounded-2xl bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--accent-fg)] transition-opacity disabled:cursor-not-allowed disabled:opacity-40 active:opacity-90"
        >
          {editingExpense
            ? 'Save Changes'
            : totalPaise > 0
              ? `Split ${formatPaise(totalPaise)}`
              : 'Enter Amount'}
        </button>
      }
    >
      <form id="add-expense-form" onSubmit={handleSubmit} className="space-y-4">
        {/* 1. Giant Fast Amount Input */}
        <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-4 py-3 text-center">
          <label
            htmlFor="bill-amount-input"
            className="block text-[11px] font-medium tracking-wide text-[var(--text-secondary)] uppercase"
          >
            Total Bill Amount (INR)
          </label>
          <div className="mt-1 flex items-center justify-center gap-1">
            <span className="text-2xl font-semibold text-[var(--text-secondary)]">₹</span>
            <input
              id="bill-amount-input"
              type="text"
              inputMode="decimal"
              autoFocus={!editingExpense}
              placeholder="0"
              value={amountInput}
              onChange={(e) => {
                const v = e.target.value.replace(/[^0-9.]/g, '');
                if ((v.match(/\./g) ?? []).length <= 1) setAmountInput(v);
              }}
              className="tabular-nums w-44 bg-transparent text-center text-3xl font-bold text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)]"
            />
          </div>
          {totalPaise > 0 && selectedIds.length > 0 && splitMethod === 'equal' && (
            <p className="tabular-nums mt-1 text-xs text-[var(--text-secondary)]">
              {formatPaise(Math.floor(totalPaise / selectedIds.length))} / person (
              {selectedIds.length} {selectedIds.length === 1 ? 'person' : 'people'})
            </p>
          )}
        </div>

        {/* 2. 1-Tap Category Pills */}
        <div>
          <span className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
            Category
          </span>
          <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5">
            {EXPENSE_CATEGORIES.map((cat) => {
              const active = category === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`min-h-[38px] shrink-0 rounded-full border px-3.5 text-xs font-medium transition-colors ${
                    active
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        </div>

        {/* 3. Who Paid */}
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--text-secondary)]">
              Who Paid?
            </span>
            {groupMembers.length > 1 && (
              <button
                type="button"
                onClick={() => setMultiPayerMode((v) => !v)}
                className="text-xs font-medium text-[var(--accent)]"
              >
                {multiPayerMode ? 'Single Payer' : '+ Multiple Payers'}
              </button>
            )}
          </div>

          {!multiPayerMode ? (
            <div className="no-scrollbar flex gap-2 overflow-x-auto pb-0.5">
              {groupMembers.map((member) => {
                const active = singlePayerId === member.id;
                return (
                  <button
                    key={member.id}
                    type="button"
                    onClick={() => setSinglePayerId(member.id)}
                    className={`flex min-h-[44px] shrink-0 items-center gap-2 rounded-2xl border px-3 py-1.5 text-xs font-medium transition-colors ${
                      active
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                    }`}
                  >
                    <Avatar name={member.name} color={member.color} size="sm" />
                    <span>{member.id === activeUserId ? 'You' : member.name}</span>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="space-y-2 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-3">
              {groupMembers.map((member) => (
                <div key={member.id} className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Avatar name={member.name} color={member.color} size="sm" />
                    <span className="text-xs font-medium text-[var(--text-primary)]">
                      {member.id === activeUserId ? 'You' : member.name}
                    </span>
                  </div>
                  <div className="flex items-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1.5">
                    <span className="mr-1 text-xs text-[var(--text-secondary)]">₹</span>
                    <input
                      type="text"
                      inputMode="decimal"
                      placeholder="0"
                      value={multiPayerAmounts[member.id] ?? ''}
                      onChange={(e) =>
                        setMultiPayerAmounts((prev) => ({
                          ...prev,
                          [member.id]: e.target.value.replace(/[^0-9.]/g, ''),
                        }))
                      }
                      className="tabular-nums w-20 bg-transparent text-right text-sm font-medium text-[var(--text-primary)] outline-none"
                    />
                  </div>
                </div>
              ))}
              {payerEvaluation.statusText && (
                <p
                  className={`text-xs font-medium ${
                    payerEvaluation.valid ? 'text-[var(--positive)]' : 'text-[var(--warning)]'
                  }`}
                >
                  {payerEvaluation.statusText}
                </p>
              )}
            </div>
          )}
        </div>

        {/* 4. Split Method & Who Was There */}
        <div>
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--text-secondary)]">
              Who Was There? ({selectedIds.length})
            </span>
            <button
              type="button"
              onClick={selectAllMembers}
              className="text-xs font-medium text-[var(--accent)]"
            >
              {groupMembers.every((m) => selectedIds.includes(m.id))
                ? 'Only Me'
                : 'Select All'}
            </button>
          </div>

          {/* Split Method Segmented Tabs */}
          <div className="mb-2.5 grid grid-cols-4 gap-1 rounded-xl bg-[var(--bg-elevated)] p-1">
            {(
              [
                ['equal', 'Equal'],
                ['exact', 'Exact ₹'],
                ['percent', '%'],
                ['shares', 'Shares'],
              ] as const
            ).map(([method, label]) => (
              <button
                key={method}
                type="button"
                onClick={() => setSplitMethod(method)}
                className={`min-h-[36px] rounded-lg text-xs font-semibold transition-colors ${
                  splitMethod === method
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Member Chips / Inputs */}
          {splitMethod === 'equal' ? (
            <div className="flex flex-wrap gap-2">
              {groupMembers.map((member) => {
                const checked = selectedIds.includes(member.id);
                const sharePaise = shareByMemberId.get(member.id);
                return (
                  <button
                    key={member.id}
                    type="button"
                    onClick={() => toggleMember(member.id)}
                    className={`flex min-h-[44px] items-center gap-2 rounded-2xl border px-3 py-1.5 text-xs font-medium transition-colors ${
                      checked
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] opacity-75'
                    }`}
                  >
                    <Avatar name={member.name} color={member.color} size="sm" />
                    <div className="text-left">
                      <div className="leading-tight">
                        {member.id === activeUserId ? 'You' : member.name}
                      </div>
                      {checked && totalPaise > 0 && sharePaise !== undefined && (
                        <div className="tabular-nums text-[10px] text-[var(--accent)]">
                          {formatPaise(sharePaise)}
                        </div>
                      )}
                    </div>
                    {checked && <CheckIcon size={14} className="text-[var(--accent)]" />}
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="space-y-2 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-3">
              {groupMembers.map((member) => {
                const checked = selectedIds.includes(member.id);
                const computedShare = shareByMemberId.get(member.id);
                return (
                  <div key={member.id} className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => toggleMember(member.id)}
                      className="flex min-h-[40px] flex-1 items-center gap-2 text-left"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        readOnly
                        className="h-4 w-4 accent-[var(--accent)]"
                      />
                      <Avatar name={member.name} color={member.color} size="sm" />
                      <div>
                        <span className="text-xs font-medium text-[var(--text-primary)]">
                          {member.id === activeUserId ? 'You' : member.name}
                        </span>
                        {checked && computedShare !== undefined && splitMethod !== 'exact' && (
                          <span className="tabular-nums ml-2 text-[11px] text-[var(--text-secondary)]">
                            ({formatPaise(computedShare)})
                          </span>
                        )}
                      </div>
                    </button>

                    {checked && (
                      <div className="flex items-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1.5">
                        {splitMethod === 'exact' && (
                          <span className="mr-1 text-xs text-[var(--text-secondary)]">₹</span>
                        )}
                        <input
                          type="text"
                          inputMode="decimal"
                          placeholder={splitMethod === 'shares' ? '1' : '0'}
                          value={
                            customInputs[member.id] ??
                            (splitMethod === 'shares' ? '1' : '')
                          }
                          onChange={(e) =>
                            setCustomInputs((prev) => ({
                              ...prev,
                              [member.id]: e.target.value.replace(/[^0-9.]/g, ''),
                            }))
                          }
                          className="tabular-nums w-20 bg-transparent text-right text-sm font-medium text-[var(--text-primary)] outline-none"
                        />
                        {splitMethod === 'percent' && (
                          <span className="ml-1 text-xs text-[var(--text-secondary)]">%</span>
                        )}
                        {splitMethod === 'shares' && (
                          <span className="ml-1 text-xs text-[var(--text-secondary)]">x</span>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}

              {splitEvaluation.statusText && (
                <p
                  className={`pt-1 text-xs font-medium ${
                    splitEvaluation.valid ? 'text-[var(--positive)]' : 'text-[var(--warning)]'
                  }`}
                >
                  {splitEvaluation.statusText}
                </p>
              )}
            </div>
          )}
        </div>

        {/* 5. Optional Note + Expandable Date/Group/Recurring */}
        <div className="space-y-2.5">
          <input
            type="text"
            maxLength={100}
            placeholder="Add a short note (e.g. Tapri chai, Biryani)..."
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="min-h-[44px] w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3.5 text-sm text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)] focus:border-[var(--accent)]"
          />

          <button
            type="button"
            onClick={() => setShowMoreOptions((v) => !v)}
            className="text-xs font-medium text-[var(--text-secondary)]"
          >
            {showMoreOptions ? 'Hide group, date & recurring ▲' : 'Group, date & recurring ▼'}
          </button>

          {showMoreOptions && (
            <div className="grid grid-cols-1 gap-2.5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-3 sm:grid-cols-2">
              {groups.length > 1 && (
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-[var(--text-secondary)]">
                    Group
                  </label>
                  <select
                    value={groupId}
                    onChange={(e) => handleGroupChange(e.target.value)}
                    className="min-h-[42px] w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-sm text-[var(--text-primary)]"
                  >
                    {groups.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.emoji} {g.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="mb-1 block text-[11px] font-medium text-[var(--text-secondary)]">
                  Date & Time
                </label>
                <input
                  type="datetime-local"
                  value={occurredAtInput}
                  onChange={(e) => setOccurredAtInput(e.target.value)}
                  className="min-h-[42px] w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-sm text-[var(--text-primary)]"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-[11px] font-medium text-[var(--text-secondary)]">
                  Recurring Expense
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['none', 'weekly', 'monthly'] as const).map((cadence) => (
                    <button
                      key={cadence}
                      type="button"
                      onClick={() => setRecurring(cadence)}
                      className={`min-h-[38px] rounded-xl border text-xs font-medium capitalize ${
                        recurring === cadence
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                          : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {cadence === 'none' ? 'One-time' : cadence}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </form>
    </BottomSheet>
  );
}
