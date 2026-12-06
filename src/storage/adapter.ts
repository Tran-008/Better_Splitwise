import type { AppState } from '../types.ts';
import { createBlankState, createDemoState } from './seed.ts';
import { isValidUpiVpa, sanitizeDisplayName, sanitizeText } from '../security/validation.ts';

const STORAGE_KEY = 'better_splitwise_state_v1';

export interface StorageAdapter {
  load(): AppState;
  save(state: AppState): void;
  exportJson(state: AppState): string;
  importJson(raw: string): AppState;
}

function validateAndMigrateState(raw: unknown): AppState | null {
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as Partial<AppState>;
  if (candidate.version !== 1) return null;
  if (!Array.isArray(candidate.friends) || candidate.friends.length === 0) return null;
  if (!Array.isArray(candidate.groups) || candidate.groups.length === 0) return null;
  if (!Array.isArray(candidate.entries)) return null;

  const friends = candidate.friends
    .filter((f) => f && typeof f.id === 'string' && typeof f.name === 'string')
    .map((f) => ({
      id: f.id,
      name: sanitizeDisplayName(f.name) || 'Friend',
      upiId: typeof f.upiId === 'string' && isValidUpiVpa(f.upiId) ? f.upiId.trim() : '',
      color: typeof f.color === 'string' ? f.color : '#0D9488',
      createdAt: typeof f.createdAt === 'string' ? f.createdAt : new Date().toISOString(),
    }));

  if (friends.length === 0) return null;
  const friendIds = new Set(friends.map((f) => f.id));

  const groups = candidate.groups
    .filter((g) => g && typeof g.id === 'string' && typeof g.name === 'string')
    .map((g) => ({
      id: g.id,
      name: sanitizeText(g.name, 40) || 'Squad',
      emoji: typeof g.emoji === 'string' ? g.emoji.slice(0, 4) : '👥',
      memberIds: Array.isArray(g.memberIds)
        ? g.memberIds.filter((id) => friendIds.has(id))
        : friends.map((f) => f.id),
      simplifyDebts: g.simplifyDebts !== false,
      createdAt: typeof g.createdAt === 'string' ? g.createdAt : new Date().toISOString(),
    }));

  if (groups.length === 0) return null;

  const activeUserId = friendIds.has(candidate.activeUserId ?? '')
    ? (candidate.activeUserId as string)
    : friends[0].id;

  const activeGroupId =
    candidate.activeGroupId === 'all' ||
    groups.some((g) => g.id === candidate.activeGroupId)
      ? (candidate.activeGroupId as string)
      : groups[0].id;

  return {
    version: 1,
    activeUserId,
    activeGroupId,
    theme:
      candidate.theme === 'light' || candidate.theme === 'dark' || candidate.theme === 'system'
        ? candidate.theme
        : 'dark',
    friends,
    groups,
    entries: candidate.entries,
    budget: {
      weeklyCapPaise:
        typeof candidate.budget?.weeklyCapPaise === 'number' &&
        candidate.budget.weeklyCapPaise > 0
          ? Math.round(candidate.budget.weeklyCapPaise)
          : null,
      monthlyCapPaise:
        typeof candidate.budget?.monthlyCapPaise === 'number' &&
        candidate.budget.monthlyCapPaise > 0
          ? Math.round(candidate.budget.monthlyCapPaise)
          : null,
    },
    isDemoSeeded: Boolean(candidate.isDemoSeeded),
  };
}

export const localStorageAdapter: StorageAdapter = {
  load(): AppState {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const seeded = createDemoState();
        this.save(seeded);
        return seeded;
      }
      const parsed = validateAndMigrateState(JSON.parse(raw));
      if (parsed) return parsed;
    } catch {
      // Corrupt or blocked storage falls back safely
    }
    return createBlankState();
  },

  save(state: AppState): void {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota exceeded gracefully
    }
  },

  exportJson(state: AppState): string {
    return JSON.stringify(state, null, 2);
  },

  importJson(raw: string): AppState {
    const parsed = validateAndMigrateState(JSON.parse(raw));
    if (!parsed) {
      throw new Error('Invalid backup file format.');
    }
    this.save(parsed);
    return parsed;
  },
};
