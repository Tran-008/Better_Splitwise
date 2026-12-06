import assert from 'node:assert/strict';
import test from 'node:test';
import {
  formatPaise,
  formatPlainInrDecimal,
  parseInrToPaise,
  splitByWeightsPaise,
  splitEquallyPaise,
} from '../src/engine/money.ts';
import { computeBalances, simplifyFromNetBalances } from '../src/engine/balances.ts';
import { computeSpendAnalytics } from '../src/engine/analytics.ts';
import { escapeCsvCell, isValidUpiVpa, sanitizeText } from '../src/security/validation.ts';
import { buildUpiPaymentUri } from '../src/security/upi.ts';

test('parseInrToPaise & formatting avoid floating-point drift', () => {
  assert.equal(parseInrToPaise('180'), 18000);
  assert.equal(parseInrToPaise('₹1,250.50'), 125050);
  assert.equal(parseInrToPaise('19.9'), 1990);
  assert.equal(parseInrToPaise('0'), null);
  assert.equal(parseInrToPaise('-10'), null);
  assert.equal(formatPaise(125050), '₹1,250.50');
  assert.equal(formatPaise(18000), '₹180');
  assert.equal(formatPlainInrDecimal(18050), '180.50');
});

test('splitEquallyPaise distributes indivisible remainder deterministically & sums exactly', () => {
  const shares = splitEquallyPaise(10000, ['u_c', 'u_a', 'u_b']);
  const total = shares.reduce((acc, s) => acc + s.amountPaise, 0);
  assert.equal(total, 10000);
  assert.equal(shares.find((s) => s.memberId === 'u_a')?.amountPaise, 3334);
  assert.equal(shares.find((s) => s.memberId === 'u_b')?.amountPaise, 3333);
  assert.equal(shares.find((s) => s.memberId === 'u_c')?.amountPaise, 3333);
});

test('splitByWeightsPaise conserves exact total paise across shares & percentages', () => {
  const shares = splitByWeightsPaise(10001, [
    { memberId: 'u_1', weight: 1 },
    { memberId: 'u_2', weight: 2 },
    { memberId: 'u_3', weight: 3 },
  ]);
  const total = shares.reduce((acc, s) => acc + s.amountPaise, 0);
  assert.equal(total, 10001);
});

test('simplifyFromNetBalances collapses multi-hop debt cleanly', () => {
  // A owes B 100, B owes C 100 -> A pays C 100 in 1 transfer
  const transfers = simplifyFromNetBalances({
    u_a: -10000,
    u_b: 0,
    u_c: 10000,
  });
  assert.deepEqual(transfers, [
    { fromId: 'u_a', toId: 'u_c', amountPaise: 10000 },
  ]);
});

test('computeBalances respects settlements and reverted settlements', () => {
  const entries = [
    {
      id: 'e1',
      kind: 'expense',
      groupId: 'g1',
      totalPaise: 40000,
      category: 'Food',
      note: 'Lunch',
      occurredAt: '2026-12-06T10:00:00.000Z',
      createdAt: '2026-12-06T10:00:00.000Z',
      createdById: 'u1',
      splitMethod: 'equal',
      payers: [{ memberId: 'u1', amountPaise: 40000 }],
      shares: [
        { memberId: 'u1', amountPaise: 20000 },
        { memberId: 'u2', amountPaise: 20000 },
      ],
    },
    {
      id: 's1',
      kind: 'settlement',
      groupId: 'g1',
      fromId: 'u2',
      toId: 'u1',
      amountPaise: 15000,
      note: 'Part pay',
      settledAt: '2026-12-06T11:00:00.000Z',
      createdById: 'u2',
      upiIdUsed: 'u1@okicici',
    },
    {
      id: 's2',
      kind: 'settlement',
      groupId: 'g1',
      fromId: 'u2',
      toId: 'u1',
      amountPaise: 5000,
      note: 'Accidental tap',
      settledAt: '2026-12-06T11:05:00.000Z',
      createdById: 'u2',
      upiIdUsed: 'u1@okicici',
      revertedAt: '2026-12-06T11:06:00.000Z',
      revertedById: 'u2',
    },
  ];

  const summary = computeBalances(entries, 'g1', true);
  assert.equal(summary.netByMember.u1, 5000);
  assert.equal(summary.netByMember.u2, -5000);
  assert.deepEqual(summary.transfers, [
    { fromId: 'u2', toId: 'u1', amountPaise: 5000 },
  ]);
});

test('computeSpendAnalytics separates Actual Spend from Fronted for Friends', () => {
  const entries = [
    {
      id: 'e1',
      kind: 'expense',
      groupId: 'g1',
      totalPaise: 100000,
      category: 'Food',
      note: 'Dinner',
      occurredAt: '2026-12-06T12:00:00.000Z',
      createdAt: '2026-12-06T12:00:00.000Z',
      createdById: 'u1',
      splitMethod: 'equal',
      payers: [{ memberId: 'u1', amountPaise: 100000 }],
      shares: [
        { memberId: 'u1', amountPaise: 25000 },
        { memberId: 'u2', amountPaise: 75000 },
      ],
    },
    {
      id: 's1',
      kind: 'settlement',
      groupId: 'g1',
      fromId: 'u2',
      toId: 'u1',
      amountPaise: 75000,
      note: '',
      settledAt: '2026-12-06T13:00:00.000Z',
      createdById: 'u2',
      upiIdUsed: 'u1@okicici',
    },
  ];

  const stats = computeSpendAnalytics(
    entries,
    'u1',
    'all',
    new Date('2026-12-01T00:00:00.000Z'),
    new Date('2026-12-31T23:59:59.999Z'),
  );
  assert.equal(stats.actualSpendPaise, 25000);
  assert.equal(stats.frontedForFriendsPaise, 75000);
  assert.equal(stats.totalPaidOutPaise, 100000);
});

test('Security: VPA validation, UPI injection blocking, and CSV neutralization', () => {
  assert.equal(isValidUpiVpa('aman.verma@okaxis'), true);
  assert.equal(isValidUpiVpa('bad@123'), false);
  assert.equal(isValidUpiVpa('a@b'), false);

  const uri = buildUpiPaymentUri({
    vpa: 'aman.verma@okaxis',
    payeeName: 'Aman &am=1',
    amountPaise: 18050,
    note: 'Chai &tn=hack',
  });
  assert.ok(uri.startsWith('upi://pay?pa=aman.verma%40okaxis'));
  const parsedParams = new URLSearchParams(uri.split('?')[1]);
  assert.equal(parsedParams.get('am'), '180.50');
  assert.equal(parsedParams.get('cu'), 'INR');
  assert.equal(parsedParams.get('pn'), 'Aman am1');
  assert.equal(parsedParams.get('tn'), 'Chai tnhack');

  assert.equal(sanitizeText('<script>alert(1)</script> Chai'), 'scriptalert(1)/script Chai');
  assert.equal(escapeCsvCell('=CMD("calc")'), '"\'=CMD(""calc"")"');
});
