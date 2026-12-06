import { useEffect, useMemo, useState } from 'react';
import type {
  AppState,
  BudgetConfig,
  ExpenseRecord,
  LedgerEntry,
  SimplifiedTransfer,
  TabId,
  ThemeMode,
} from './types.ts';
import { localStorageAdapter } from './storage/adapter.ts';
import { createBlankState, createDemoState } from './storage/seed.ts';
import { downloadTextFile } from './engine/csv.ts';
import { BottomNav } from './components/BottomNav.tsx';
import { InstallBanner } from './components/InstallBanner.tsx';
import { AddExpenseSheet } from './components/AddExpenseSheet.tsx';
import { UpiSettleSheet } from './components/UpiSettleSheet.tsx';
import { BillDetailSheet } from './components/BillDetailSheet.tsx';
import { HomeTab } from './pages/HomeTab.tsx';
import { HistoryTab } from './pages/HistoryTab.tsx';
import { StatsTab } from './pages/StatsTab.tsx';
import { SquadTab } from './pages/SquadTab.tsx';

const AVATAR_PALETTE = [
  '#0D9488',
  '#2563EB',
  '#D97706',
  '#7C3AED',
  '#DB2777',
  '#059669',
];

function uid(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

export function App() {
  const [state, setState] = useState<AppState>(() => localStorageAdapter.load());
  const [activeTab, setActiveTab] = useState<TabId>('home');

  const [addSheetOpen, setAddSheetOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<ExpenseRecord | null>(null);
  const [settleTarget, setSettleTarget] = useState<{
    transfer: SimplifiedTransfer;
    groupId: string;
  } | null>(null);
  const [detailEntry, setDetailEntry] = useState<LedgerEntry | null>(null);

  // Persist every state change atomically
  useEffect(() => {
    localStorageAdapter.save(state);
  }, [state]);

  // Apply theme attribute & PWA status-bar theme-color dynamically
  useEffect(() => {
    const resolved: 'light' | 'dark' =
      state.theme === 'system'
        ? window.matchMedia('(prefers-color-scheme: dark)').matches
          ? 'dark'
          : 'light'
        : state.theme;

    document.documentElement.setAttribute('data-theme', resolved);
    const meta = document.getElementById('meta-theme-color');
    if (meta) {
      meta.setAttribute('content', resolved === 'dark' ? '#0B0F17' : '#F6F8FA');
    }
  }, [state.theme]);

  const friendsById = useMemo(
    () => new Map(state.friends.map((f) => [f.id, f])),
    [state.friends],
  );
  const groupsById = useMemo(
    () => new Map(state.groups.map((g) => [g.id, g])),
    [state.groups],
  );

  const activeUser = friendsById.get(state.activeUserId) ?? state.friends[0];

  const handleSaveExpense = (
    payload: Omit<ExpenseRecord, 'id' | 'kind' | 'createdAt' | 'createdById'>,
    editingId?: string,
  ) => {
    const nowIso = new Date().toISOString();

    if (editingId) {
      setState((prev) => ({
        ...prev,
        entries: prev.entries.map((entry) =>
          entry.id === editingId && entry.kind === 'expense'
            ? {
                ...entry,
                ...payload,
                updatedAt: nowIso,
                updatedById: prev.activeUserId,
              }
            : entry,
        ),
      }));
      setEditingExpense(null);
      return;
    }

    const newExpense: ExpenseRecord = {
      ...payload,
      id: uid('exp'),
      kind: 'expense',
      createdAt: nowIso,
      createdById: state.activeUserId,
    };

    setState((prev) => ({
      ...prev,
      entries: [newExpense, ...prev.entries],
    }));
  };

  const handleDeleteExpense = (entryId: string) => {
    const nowIso = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      entries: prev.entries.map((e) =>
        e.id === entryId && e.kind === 'expense'
          ? { ...e, deletedAt: nowIso, deletedById: prev.activeUserId }
          : e,
      ),
    }));
  };

  const handleMarkAsPaid = (payload: {
    groupId: string;
    fromId: string;
    toId: string;
    amountPaise: number;
    note: string;
    upiIdUsed: string;
  }) => {
    const nowIso = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      entries: [
        {
          id: uid('set'),
          kind: 'settlement',
          groupId: payload.groupId,
          fromId: payload.fromId,
          toId: payload.toId,
          amountPaise: payload.amountPaise,
          note: payload.note,
          settledAt: nowIso,
          createdById: prev.activeUserId,
          upiIdUsed: payload.upiIdUsed,
        },
        ...prev.entries,
      ],
    }));
  };

  const handleRevertSettlement = (entryId: string) => {
    const nowIso = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      entries: prev.entries.map((e) =>
        e.id === entryId && e.kind === 'settlement' && !e.revertedAt
          ? { ...e, revertedAt: nowIso, revertedById: prev.activeUserId }
          : e,
      ),
    }));
  };

  const handleAddFriend = (name: string, upiId: string) => {
    const id = uid('u');
    const color = AVATAR_PALETTE[state.friends.length % AVATAR_PALETTE.length];
    setState((prev) => ({
      ...prev,
      friends: [
        ...prev.friends,
        { id, name, upiId, color, createdAt: new Date().toISOString() },
      ],
      // Automatically include new friend in the primary squad if present
      groups: prev.groups.map((g, idx) =>
        idx === 0 && !g.memberIds.includes(id)
          ? { ...g, memberIds: [...g.memberIds, id] }
          : g,
      ),
    }));
  };

  const handleUpdateFriend = (id: string, name: string, upiId: string) => {
    setState((prev) => ({
      ...prev,
      friends: prev.friends.map((f) =>
        f.id === id ? { ...f, name, upiId } : f,
      ),
    }));
  };

  const handleUpdateFriendUpi = (friendId: string, upiId: string) => {
    setState((prev) => ({
      ...prev,
      friends: prev.friends.map((f) =>
        f.id === friendId ? { ...f, upiId } : f,
      ),
    }));
  };

  const handleAddGroup = (name: string, emoji: string, memberIds: string[]) => {
    const id = uid('g');
    setState((prev) => ({
      ...prev,
      activeGroupId: id,
      groups: [
        ...prev.groups,
        {
          id,
          name,
          emoji,
          memberIds,
          simplifyDebts: true,
          createdAt: new Date().toISOString(),
        },
      ],
    }));
  };

  const handleToggleGroupSimplify = (groupId: string) => {
    setState((prev) => ({
      ...prev,
      groups: prev.groups.map((g) =>
        g.id === groupId ? { ...g, simplifyDebts: !g.simplifyDebts } : g,
      ),
    }));
  };

  const handleSaveBudget = (budget: BudgetConfig) => {
    setState((prev) => ({ ...prev, budget }));
  };

  const handleChangeTheme = (theme: ThemeMode) => {
    setState((prev) => ({ ...prev, theme }));
  };

  const handleExportBackup = () => {
    const json = localStorageAdapter.exportJson(state);
    downloadTextFile(
      `better-splitwise-backup-${new Date().toISOString().slice(0, 10)}.json`,
      json,
      'application/json',
    );
  };

  const handleImportBackup = (raw: string) => {
    const next = localStorageAdapter.importJson(raw);
    setState(next);
  };

  const tabTitles: Record<TabId, string> = {
    home: 'Squad Tab',
    history: 'Activity & Bills',
    stats: 'Spend Analytics',
    squad: 'Squad & Settings',
  };

  return (
    <div className="app-shell">
      {/* Sticky Safe-Area Header */}
      <header className="safe-top sticky top-0 z-20 border-b border-[var(--border-hairline)] bg-[var(--bg-app)]">
        <div className="mx-auto flex max-w-lg items-center justify-between px-4 pb-3">
          <div>
            <h1 className="text-lg font-bold tracking-tight text-[var(--text-primary)]">
              {tabTitles[activeTab]}
            </h1>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab('squad')}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--text-secondary)]"
          >
            <span
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: activeUser?.color ?? '#0D9488' }}
            />
            <span className="max-w-[110px] truncate">{activeUser?.name}</span>
          </button>
        </div>
      </header>

      {/* Main Scrollable Content (padded above fixed BottomNav) */}
      <main className="mx-auto w-full max-w-lg flex-1 px-4 pt-4 pb-28">
        <InstallBanner />

        {activeTab === 'home' && (
          <HomeTab
            friends={state.friends}
            groups={state.groups}
            entries={state.entries}
            activeUserId={state.activeUserId}
            activeGroupId={state.activeGroupId}
            onSelectGroup={(groupId) =>
              setState((prev) => ({ ...prev, activeGroupId: groupId }))
            }
            onOpenSettle={(transfer, groupId) =>
              setSettleTarget({ transfer, groupId })
            }
            onOpenEntry={(entry) => setDetailEntry(entry)}
            onGoToHistory={() => setActiveTab('history')}
            onOpenAdd={() => {
              setEditingExpense(null);
              setAddSheetOpen(true);
            }}
          />
        )}

        {activeTab === 'history' && (
          <HistoryTab
            entries={state.entries}
            friends={state.friends}
            groups={state.groups}
            activeUserId={state.activeUserId}
            activeGroupId={state.activeGroupId}
            onOpenEntry={(entry) => setDetailEntry(entry)}
            onRevertSettlement={handleRevertSettlement}
          />
        )}

        {activeTab === 'stats' && (
          <StatsTab
            entries={state.entries}
            friends={state.friends}
            groups={state.groups}
            activeUserId={state.activeUserId}
            activeGroupId={state.activeGroupId}
            budget={state.budget}
            onSaveBudget={handleSaveBudget}
          />
        )}

        {activeTab === 'squad' && (
          <SquadTab
            friends={state.friends}
            groups={state.groups}
            activeUserId={state.activeUserId}
            theme={state.theme}
            isDemoSeeded={state.isDemoSeeded}
            onChangeActiveUser={(id) =>
              setState((prev) => ({ ...prev, activeUserId: id }))
            }
            onAddFriend={handleAddFriend}
            onUpdateFriend={handleUpdateFriend}
            onAddGroup={handleAddGroup}
            onToggleGroupSimplify={handleToggleGroupSimplify}
            onChangeTheme={handleChangeTheme}
            onExportBackup={handleExportBackup}
            onImportBackup={handleImportBackup}
            onClearDemoData={() => setState(createBlankState())}
            onResetDemoData={() => setState(createDemoState())}
          />
        )}
      </main>

      {/* Fixed Thumb-Zone Bottom Bar */}
      <BottomNav
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onOpenAdd={() => {
          setEditingExpense(null);
          setAddSheetOpen(true);
        }}
      />

      {/* Add / Edit Expense Sheet */}
      <AddExpenseSheet
        open={addSheetOpen}
        onClose={() => {
          setAddSheetOpen(false);
          setEditingExpense(null);
        }}
        friends={state.friends}
        groups={state.groups}
        activeUserId={state.activeUserId}
        activeGroupId={state.activeGroupId}
        editingExpense={editingExpense}
        onSaveExpense={handleSaveExpense}
      />

      {/* 1-Tap Trust-Based UPI QR Settlement Sheet */}
      <UpiSettleSheet
        open={Boolean(settleTarget)}
        onClose={() => setSettleTarget(null)}
        fromMember={
          settleTarget ? (friendsById.get(settleTarget.transfer.fromId) ?? null) : null
        }
        toMember={
          settleTarget ? (friendsById.get(settleTarget.transfer.toId) ?? null) : null
        }
        suggestedAmountPaise={settleTarget?.transfer.amountPaise ?? 0}
        groupId={settleTarget?.groupId ?? state.groups[0]?.id ?? 'g_squad'}
        onUpdateFriendUpi={handleUpdateFriendUpi}
        onMarkAsPaid={handleMarkAsPaid}
      />

      {/* Bill / Settlement Detail & Audit Sheet */}
      <BillDetailSheet
        entry={detailEntry}
        onClose={() => setDetailEntry(null)}
        friendsById={friendsById}
        groupsById={groupsById}
        activeUserId={state.activeUserId}
        onEditExpense={(entryId) => {
          const found = state.entries.find(
            (e): e is ExpenseRecord => e.id === entryId && e.kind === 'expense',
          );
          if (found) {
            setEditingExpense(found);
            setAddSheetOpen(true);
          }
        }}
        onDeleteExpense={handleDeleteExpense}
        onRevertSettlement={handleRevertSettlement}
      />
    </div>
  );
}
