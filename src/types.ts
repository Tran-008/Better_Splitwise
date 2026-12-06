export type ExpenseCategory =
  | 'Food'
  | 'Chai/Snacks'
  | 'Fuel/Ride'
  | 'Hangout'
  | 'Groceries'
  | 'Stay/Rent'
  | 'Other';

export const EXPENSE_CATEGORIES: readonly ExpenseCategory[] = [
  'Food',
  'Chai/Snacks',
  'Fuel/Ride',
  'Hangout',
  'Groceries',
  'Stay/Rent',
  'Other',
] as const;

export type SplitMethod = 'equal' | 'exact' | 'percent' | 'shares';
export type RecurringCadence = 'none' | 'weekly' | 'monthly';
export type ThemeMode = 'system' | 'light' | 'dark';

export interface Friend {
  id: string;
  name: string;
  upiId: string;
  color: string;
  createdAt: string;
}

export interface Group {
  id: string;
  name: string;
  emoji: string;
  memberIds: string[];
  simplifyDebts: boolean;
  createdAt: string;
}

export interface ExpensePayer {
  memberId: string;
  amountPaise: number;
}

export interface ExpenseShare {
  memberId: string;
  amountPaise: number;
  /** Stores percentage (e.g. 25) or share count (e.g. 2) when splitMethod is percent/shares */
  rawWeight?: number;
}

export interface ExpenseRecord {
  id: string;
  kind: 'expense';
  groupId: string;
  totalPaise: number;
  category: ExpenseCategory;
  note: string;
  occurredAt: string;
  createdAt: string;
  createdById: string;
  updatedAt?: string;
  updatedById?: string;
  splitMethod: SplitMethod;
  payers: ExpensePayer[];
  shares: ExpenseShare[];
  recurring?: RecurringCadence;
  deletedAt?: string;
  deletedById?: string;
}

export interface SettlementRecord {
  id: string;
  kind: 'settlement';
  groupId: string;
  fromId: string;
  toId: string;
  amountPaise: number;
  note: string;
  settledAt: string;
  createdById: string;
  upiIdUsed: string;
  revertedAt?: string;
  revertedById?: string;
  revertReason?: string;
}

export type LedgerEntry = ExpenseRecord | SettlementRecord;

export interface BudgetConfig {
  weeklyCapPaise: number | null;
  monthlyCapPaise: number | null;
}

export interface AppState {
  version: 1;
  activeUserId: string;
  activeGroupId: string;
  theme: ThemeMode;
  friends: Friend[];
  groups: Group[];
  entries: LedgerEntry[];
  budget: BudgetConfig;
  isDemoSeeded: boolean;
}

export interface SimplifiedTransfer {
  fromId: string;
  toId: string;
  amountPaise: number;
}

export type TabId = 'home' | 'history' | 'stats' | 'squad';
