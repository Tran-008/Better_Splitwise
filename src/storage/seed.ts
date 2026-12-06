import type { AppState } from '../types.ts';

const now = Date.now();
const hoursAgo = (h: number) => new Date(now - h * 60 * 60 * 1000).toISOString();
const daysAgo = (d: number) => new Date(now - d * 24 * 60 * 60 * 1000).toISOString();

export function createDemoState(): AppState {
  return {
    version: 1,
    activeUserId: 'u_you',
    activeGroupId: 'g_squad',
    theme: 'dark',
    isDemoSeeded: true,
    budget: {
      weeklyCapPaise: 250000, // ₹2,500
      monthlyCapPaise: 1000000, // ₹10,000
    },
    friends: [
      {
        id: 'u_you',
        name: 'You (Rahul)',
        upiId: 'rahul.k@okicici',
        color: '#0D9488',
        createdAt: daysAgo(30),
      },
      {
        id: 'u_aman',
        name: 'Aman',
        upiId: 'aman.verma@okaxis',
        color: '#2563EB',
        createdAt: daysAgo(30),
      },
      {
        id: 'u_priya',
        name: 'Priya',
        upiId: 'priya.nair@ybl',
        color: '#D97706',
        createdAt: daysAgo(29),
      },
      {
        id: 'u_kabir',
        name: 'Kabir',
        upiId: 'kabir.sharma@oksbi',
        color: '#7C3AED',
        createdAt: daysAgo(28),
      },
    ],
    groups: [
      {
        id: 'g_squad',
        name: 'Daily Squad',
        emoji: '☕',
        memberIds: ['u_you', 'u_aman', 'u_priya', 'u_kabir'],
        simplifyDebts: true,
        createdAt: daysAgo(30),
      },
      {
        id: 'g_goa',
        name: 'Weekend Ride',
        emoji: '🛵',
        memberIds: ['u_you', 'u_aman', 'u_kabir'],
        simplifyDebts: true,
        createdAt: daysAgo(12),
      },
    ],
    entries: [
      {
        id: 'exp_1',
        kind: 'expense',
        groupId: 'g_squad',
        totalPaise: 72000, // ₹720
        category: 'Food',
        note: 'Biryani & kebabs dinner',
        occurredAt: hoursAgo(4),
        createdAt: hoursAgo(4),
        createdById: 'u_aman',
        splitMethod: 'equal',
        payers: [{ memberId: 'u_aman', amountPaise: 72000 }],
        shares: [
          { memberId: 'u_you', amountPaise: 18000 },
          { memberId: 'u_aman', amountPaise: 18000 },
          { memberId: 'u_priya', amountPaise: 18000 },
          { memberId: 'u_kabir', amountPaise: 18000 },
        ],
      },
      {
        id: 'exp_2',
        kind: 'expense',
        groupId: 'g_squad',
        totalPaise: 16000, // ₹160
        category: 'Chai/Snacks',
        note: 'Tapri chai & bun maska',
        occurredAt: hoursAgo(18),
        createdAt: hoursAgo(18),
        createdById: 'u_you',
        splitMethod: 'equal',
        payers: [{ memberId: 'u_you', amountPaise: 16000 }],
        shares: [
          { memberId: 'u_you', amountPaise: 4000 },
          { memberId: 'u_aman', amountPaise: 4000 },
          { memberId: 'u_priya', amountPaise: 4000 },
          { memberId: 'u_kabir', amountPaise: 4000 },
        ],
      },
      {
        id: 'exp_3',
        kind: 'expense',
        groupId: 'g_squad',
        totalPaise: 30000, // ₹300
        category: 'Fuel/Ride',
        note: 'Auto split to metro',
        occurredAt: daysAgo(2),
        createdAt: daysAgo(2),
        createdById: 'u_aman',
        splitMethod: 'equal',
        payers: [{ memberId: 'u_aman', amountPaise: 30000 }],
        shares: [
          { memberId: 'u_you', amountPaise: 10000 },
          { memberId: 'u_aman', amountPaise: 10000 },
          { memberId: 'u_kabir', amountPaise: 10000 },
        ],
      },
      {
        id: 'exp_4',
        kind: 'expense',
        groupId: 'g_squad',
        totalPaise: 48000, // ₹480
        category: 'Hangout',
        note: 'Bowling & arcade',
        occurredAt: daysAgo(3),
        createdAt: daysAgo(3),
        createdById: 'u_priya',
        splitMethod: 'equal',
        payers: [{ memberId: 'u_priya', amountPaise: 48000 }],
        shares: [
          { memberId: 'u_you', amountPaise: 12000 },
          { memberId: 'u_aman', amountPaise: 12000 },
          { memberId: 'u_priya', amountPaise: 12000 },
          { memberId: 'u_kabir', amountPaise: 12000 },
        ],
      },
      {
        id: 'exp_5',
        kind: 'expense',
        groupId: 'g_goa',
        totalPaise: 90000, // ₹900
        category: 'Fuel/Ride',
        note: 'Scooter petrol full tank',
        occurredAt: daysAgo(5),
        createdAt: daysAgo(5),
        createdById: 'u_you',
        splitMethod: 'equal',
        payers: [{ memberId: 'u_you', amountPaise: 90000 }],
        shares: [
          { memberId: 'u_you', amountPaise: 30000 },
          { memberId: 'u_aman', amountPaise: 30000 },
          { memberId: 'u_kabir', amountPaise: 30000 },
        ],
      },
      {
        id: 'set_1',
        kind: 'settlement',
        groupId: 'g_squad',
        fromId: 'u_kabir',
        toId: 'u_priya',
        amountPaise: 12000,
        note: 'Bowling share via GPay',
        settledAt: daysAgo(2),
        createdById: 'u_kabir',
        upiIdUsed: 'priya.nair@ybl',
      },
    ],
  };
}

export function createBlankState(): AppState {
  const ts = new Date().toISOString();
  return {
    version: 1,
    activeUserId: 'u_you',
    activeGroupId: 'g_squad',
    theme: 'dark',
    isDemoSeeded: false,
    budget: {
      weeklyCapPaise: null,
      monthlyCapPaise: null,
    },
    friends: [
      {
        id: 'u_you',
        name: 'You',
        upiId: '',
        color: '#0D9488',
        createdAt: ts,
      },
    ],
    groups: [
      {
        id: 'g_squad',
        name: 'Daily Squad',
        emoji: '☕',
        memberIds: ['u_you'],
        simplifyDebts: true,
        createdAt: ts,
      },
    ],
    entries: [],
  };
}
