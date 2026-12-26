import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseAmount, outstanding, monthPlan, monthReport, yearReport, dueTotals, savingsBalance,
} from '../js/calc.js';

const tk = (taka) => taka * 100;

const entry = (date, type, taka, category = '', fixedId = '') =>
  ({ id: `${date}-${type}-${taka}-${category}`, date, type, amount: tk(taka), category, note: '', fixedId });
const spend = (date, taka, category = 'food') => entry(date, 'expense', taka, category);
const income = (date, taka, category = 'salary') => entry(date, 'income', taka, category);
const due = (id, kind, date, taka, dueDate = '') =>
  ({ id, date, kind, person: 'Karim', amount: tk(taka), dueDate, category: '', note: '' });
const repay = (dueId, date, taka) => ({ id: `${dueId}-${date}-${taka}`, dueId, date, amount: tk(taka), note: '' });
const fixedCost = (id, taka, fromMonth = '2026-01', untilMonth = '') =>
  ({ id, name: id, amount: tk(taka), category: 'home', fromMonth, untilMonth });

const makeData = ({ settings = {}, ...rest } = {}) => ({
  entries: [], dues: [], repayments: [], fixed: [], ...rest,
  settings: {
    salary: 0, salaryFrom: '2026-01', goal: 0, goalFrom: '2026-01',
    startDate: '', openingCash: 0, openingSavings: 0, ...settings,
  },
});

// Checks only the listed names, with the expected values written in taka.
const checkTaka = (plan, expected) => {
  for (const [name, taka] of Object.entries(expected)) assert.equal(plan[name], tk(taka), name);
};

// ---------- 3.4 worked example ----------

const example = (extra = []) => makeData({
  settings: { salary: tk(40000), goal: tk(6000), startDate: '2026-01-01' },
  entries: [income('2026-12-01', 40000), income('2026-12-05', 8000, 'freelance'), spend('2026-12-06', 8500), ...extra],
  fixed: [fixedCost('rent', 18000)],
  dues: [due('l', 'lent', '2026-12-03', 2000), due('b', 'borrowed', '2026-11-10', 3000, '2026-12-25')],
});

test('3.4 worked example before spending today', () => {
  const plan = monthPlan(example(), '2026-12-11');
  assert.equal(plan.daysLeft, 21);
  checkTaka(plan, {
    salary: 40000, cashIn: 48000, fixed: 18000, savings: 6000, lentOut: 2000, paidBack: 0, dueReserve: 3000,
    pool: 19000, spentOther: 8500, spentToday: 0, todayLimit: 500, leftToday: 500, remaining: 10500,
  });
});

test('3.4 worked example after spending 710 today', () => {
  const plan = monthPlan(example([spend('2026-12-11', 710)]), '2026-12-11');
  checkTaka(plan, {
    pool: 19000, spentOther: 8500, spentToday: 710, todayLimit: 500, leftToday: -210,
    remaining: 9790, tomorrowLimit: 489, canSave: 15790, shortfall: 0,
  });
  // 3.2: 9,210 taka over 11 days, to the nearest paisa.
  assert.equal(plan.paceDaily, 83727);
  assert.equal(plan.projectedSave, 1579000 - 83727 * 20);
});

// ---------- contract ----------

test('monthPlan returns exactly the names in the contract', () => {
  assert.deepEqual(Object.keys(monthPlan(makeData(), '2026-12-11')).sort(), [
    'salary', 'cashIn', 'fixed', 'savings', 'lentOut', 'paidBack', 'dueReserve', 'pool', 'spentOther', 'spentToday',
    'daysLeft', 'todayLimit', 'leftToday', 'remaining', 'tomorrowLimit', 'canSave', 'paceDaily', 'projectedSave',
    'shortfall', 'limitWithoutGoal', 'unsavedGoal', 'fixedItems',
  ].sort());
});

test('every money result is an integer, and the input is not changed', () => {
  const data = makeData({
    settings: { salary: 1234567, goal: 100003, openingCash: 777, startDate: '2026-12-02' },
    entries: [
      { ...spend('2026-12-04', 1), amount: 33333 }, { ...spend('2026-12-11', 1), amount: 10001 },
      { ...entry('2026-12-05', 'deposit', 1), amount: 701 },
    ],
    dues: [{ ...due('b', 'baki', '2026-12-03', 1, '2026-12-20'), amount: 5555 }],
    repayments: [{ ...repay('b', '2026-12-06', 1), amount: 1111 }],
    fixed: [{ ...fixedCost('rent', 1), amount: 99999 }],
  });
  const before = structuredClone(data);
  const { fixedItems, ...numbers } = monthPlan(data, '2026-12-11');
  for (const [name, value] of Object.entries(numbers)) assert.ok(Number.isInteger(value), `${name} = ${value}`);
  for (const item of fixedItems) assert.ok(Number.isInteger(item.paid) && Number.isInteger(item.left));
  assert.equal(numbers.todayLimit % 100, 0);
  assert.equal(numbers.tomorrowLimit % 100, 0);
  assert.equal(numbers.limitWithoutGoal % 100, 0);
  assert.deepEqual(data, before);
});

// ---------- 3.1 daily limit ----------

test('months of 28, 29, 30 and 31 days', () => {
  for (const [month, days] of [['2026-02', 28], ['2028-02', 29], ['2026-04', 30], ['2026-12', 31]]) {
    const data = makeData({ settings: { salary: tk(days * 100) } });
    const first = monthPlan(data, `${month}-01`);
    assert.equal(first.daysLeft, days, month);
    checkTaka(first, { todayLimit: 100 });
    assert.equal(monthPlan(data, `${month}-10`).daysLeft, days - 9, month);
    assert.equal(monthPlan(data, `${month}-${days}`).daysLeft, 1, month);
  }
});

test('last day of the month: no tomorrow limit', () => {
  const plan = monthPlan(makeData({
    settings: { salary: tk(1000) }, entries: [spend('2026-12-05', 400), spend('2026-12-31', 100)],
  }), '2026-12-31');
  assert.equal(plan.daysLeft, 1);
  assert.equal(plan.tomorrowLimit, null);
  checkTaka(plan, { todayLimit: 600, leftToday: 500, remaining: 500, canSave: 500, projectedSave: 500 });
});

test('limits are floored to whole taka', () => {
  const plan = monthPlan(makeData({ settings: { salary: 100099 } }), '2026-12-29');
  assert.equal(plan.todayLimit, 33300); // 1,000.99 / 3
  assert.equal(plan.tomorrowLimit, 50000); // 1,000.99 / 2
  assert.equal(plan.remaining, 100099);
});

test('zero income: empty data gives zeros', () => {
  const { fixedItems, daysLeft, ...money } = monthPlan(makeData(), '2026-12-11');
  assert.deepEqual(fixedItems, []);
  assert.equal(daysLeft, 21);
  for (const [name, value] of Object.entries(money)) assert.equal(value, 0, name);
});

test('zero income with spending: limit stays 0', () => {
  const plan = monthPlan(makeData({ entries: [spend('2026-12-11', 100)] }), '2026-12-11');
  checkTaka(plan, { cashIn: 0, todayLimit: 0, leftToday: -100, remaining: -100, shortfall: 100, tomorrowLimit: 0 });
});

test('salary is the larger of expected and received', () => {
  const plan = (received, settings = {}) => monthPlan(makeData({
    settings: { salary: tk(40000), ...settings }, entries: received ? [income('2026-12-01', received)] : [],
  }), '2026-12-11');
  checkTaka(plan(0), { salary: 40000, cashIn: 40000 });
  checkTaka(plan(30000), { salary: 40000 });
  checkTaka(plan(45000), { salary: 45000 });
  checkTaka(plan(0, { salaryFrom: '2027-01' }), { salary: 0 });
  checkTaka(plan(30000, { salaryFrom: '2027-01' }), { salary: 30000 });
  checkTaka(plan(0, { salaryFrom: '2026-12' }), { salary: 40000 });
});

test('freelance and other income count only once received', () => {
  const data = makeData({
    entries: [income('2026-12-11', 500, 'freelance'), income('2026-12-10', 200, 'other'),
      income('2026-12-12', 900, 'freelance'), income('2026-11-30', 700, 'freelance')],
  });
  checkTaka(monthPlan(data, '2026-12-11'), { salary: 0, cashIn: 700 });
  checkTaka(monthPlan(data, '2026-12-12'), { cashIn: 1600 });
});

test('fixed costs: planned or paid, whichever is larger, plus payments for removed ones', () => {
  const plan = monthPlan(makeData({
    fixed: [fixedCost('rent', 1000), fixedCost('net', 500), fixedCost('later', 9000, '2027-01'),
      fixedCost('ended', 8000, '2026-01', '2026-11'), fixedCost('ending', 70, '2026-12', '2026-12')],
    entries: [
      entry('2026-12-02', 'expense', 1200, 'home', 'rent'), entry('2026-12-03', 'expense', 200, 'bills', 'net'),
      entry('2026-12-04', 'expense', 150, 'bills', 'gone'), entry('2026-12-05', 'expense', 30, 'bills', 'ended'),
      entry('2026-11-02', 'expense', 999, 'home', 'rent'),
    ],
  }), '2026-12-11');
  checkTaka(plan, { fixed: 1200 + 500 + 70 + 150 + 30, spentOther: 0 });
  assert.deepEqual(plan.fixedItems.map(({ id, paid, left }) => [id, paid, left]),
    [['rent', tk(1200), 0], ['net', tk(200), tk(300)], ['ending', 0, tk(70)]]);
  assert.equal(plan.fixedItems[0].name, 'rent');
});

test('savings: the larger of goal and deposits, minus withdrawals', () => {
  const plan = (entries, settings = {}) =>
    monthPlan(makeData({ settings: { goal: tk(6000), ...settings }, entries }), '2026-12-11');
  checkTaka(plan([]), { savings: 6000, unsavedGoal: 6000 });
  checkTaka(plan([entry('2026-12-02', 'deposit', 2000)]), { savings: 6000, unsavedGoal: 4000 });
  checkTaka(plan([entry('2026-12-02', 'deposit', 7000), entry('2026-12-03', 'withdraw', 1000)]),
    { savings: 6000, unsavedGoal: 0 });
  checkTaka(plan([entry('2026-12-02', 'deposit', 2000)], { goalFrom: '2027-01' }), { savings: 2000, unsavedGoal: 0 });
});

test('money lent: out when given, back only when returned', () => {
  const plan = (repayments) => monthPlan(makeData({
    settings: { salary: tk(10000) }, dues: [due('l', 'lent', '2026-12-02', 2000, '2026-12-20')], repayments,
  }), '2026-12-11');
  checkTaka(plan([]), { lentOut: 2000, cashIn: 10000, dueReserve: 0, pool: 8000 });
  checkTaka(plan([repay('l', '2026-12-05', 500)]), { cashIn: 10500, paidBack: 0, pool: 8500 });
  checkTaka(plan([repay('l', '2026-12-05', 500), repay('l', '2026-12-06', 1500)]), { cashIn: 12000, pool: 10000 });
  checkTaka(plan([repay('l', '2026-12-12', 500)]), { cashIn: 10000 });
});

test('borrowed money: due this month cancels out, due later raises the pool', () => {
  const plan = (dueDate, repayments = []) => monthPlan(makeData({
    settings: { salary: tk(10000) }, dues: [due('b', 'borrowed', '2026-12-02', 5000, dueDate)], repayments,
  }), '2026-12-11');
  checkTaka(plan('2026-12-31'), { cashIn: 15000, dueReserve: 5000, pool: 10000 });
  checkTaka(plan('2027-01-01'), { cashIn: 15000, dueReserve: 0, pool: 15000 });
  checkTaka(plan('2026-12-31', [repay('b', '2026-12-05', 2000)]), { paidBack: 2000, dueReserve: 3000, pool: 10000 });
  checkTaka(plan('2026-12-31', [repay('b', '2026-12-05', 5000)]), { paidBack: 5000, dueReserve: 0, pool: 10000 });
  checkTaka(plan('2026-12-31', [repay('b', '2026-12-20', 5000)]), { paidBack: 0, dueReserve: 5000, pool: 10000 });
});

test('baki: reserved when due this month or overdue, no cash comes in', () => {
  const plan = (dueDate, repayments = []) => monthPlan(makeData({
    settings: { salary: tk(10000) }, dues: [due('k', 'baki', '2026-11-20', 900, dueDate)], repayments,
  }), '2026-12-11');
  checkTaka(plan('2026-12-20'), { cashIn: 10000, dueReserve: 900, pool: 9100 });
  checkTaka(plan('2026-11-25'), { dueReserve: 900 });
  checkTaka(plan('2027-01-05'), { dueReserve: 0, pool: 10000 });
  checkTaka(plan(''), { dueReserve: 0 });
  checkTaka(plan('2026-12-20', [repay('k', '2026-12-05', 400)]), { paidBack: 400, dueReserve: 500, pool: 9100 });
  checkTaka(plan('2026-12-20', [repay('k', '2026-12-05', 900)]), { paidBack: 900, dueReserve: 0, pool: 9100 });
});

test('future expenses count in the limit but not in the pace', () => {
  const plan = monthPlan(makeData({
    settings: { salary: tk(10000) }, entries: [spend('2026-12-01', 1100), spend('2026-12-20', 500)],
  }), '2026-12-11');
  checkTaka(plan, { spentOther: 1600, remaining: 8400, paceDaily: 100, projectedSave: 8400 - 100 * 20 });
});

// ---------- start month ----------

test('start month: opening cash counts, older entries do not move cash', () => {
  const data = makeData({
    settings: { startDate: '2026-12-10', openingCash: tk(5000) },
    entries: [income('2026-12-05', 9000, 'freelance'), spend('2026-12-08', 1000), spend('2026-12-10', 300),
      entry('2026-12-04', 'deposit', 800)],
    dues: [due('l', 'lent', '2026-12-03', 2000)],
  });
  const plan = monthPlan(data, '2026-12-12');
  checkTaka(plan, {
    cashIn: 5000, lentOut: 0, savings: 0, pool: 5000, spentOther: 300, remaining: 4700,
    paceDaily: 100, canSave: 4700, projectedSave: 4700 - 100 * 19,
  });
  checkTaka(monthPlan(data, '2027-01-05'), { cashIn: 0, pool: 0 });
});

test('start month: an old loan brings no cash but is still owed, and coming back counts', () => {
  const plan = monthPlan(makeData({
    settings: { startDate: '2026-12-10', openingCash: tk(5000) },
    dues: [due('b', 'borrowed', '2026-12-05', 1000, '2026-12-20'), due('l', 'lent', '2026-10-01', 700)],
    repayments: [repay('b', '2026-12-08', 300), repay('l', '2026-12-11', 200)],
  }), '2026-12-12');
  checkTaka(plan, { cashIn: 5200, paidBack: 0, dueReserve: 700, pool: 4500 });
});

// ---------- 3.3 overspending ----------

test('overspending: limit 0, shortfall, and the limit without the goal', () => {
  const plan = (deposit) => monthPlan(makeData({
    settings: { salary: tk(10000), goal: tk(3000) },
    entries: [spend('2026-12-05', 8000), ...(deposit ? [entry('2026-12-02', 'deposit', deposit)] : [])],
  }), '2026-12-22');
  checkTaka(plan(0), {
    remaining: -1000, todayLimit: 0, leftToday: 0, tomorrowLimit: 0, shortfall: 1000,
    unsavedGoal: 3000, limitWithoutGoal: 200, canSave: 2000,
  });
  checkTaka(plan(1000), { unsavedGoal: 2000, limitWithoutGoal: 100 });
  checkTaka(plan(3000), { unsavedGoal: 0, limitWithoutGoal: 0, shortfall: 1000 });
});

// ---------- 3.5 reports ----------

const reportData = makeData({
  settings: { salary: tk(99999), openingSavings: tk(1000) },
  entries: [
    income('2026-02-01', 40000), income('2026-02-03', 5000, 'freelance'),
    spend('2026-02-01', 100), spend('2026-02-28', 50), spend('2026-02-28', 25, 'transport'),
    entry('2026-02-10', 'deposit', 3000), entry('2026-02-11', 'withdraw', 500),
    spend('2026-03-01', 70), spend('2025-12-31', 999), entry('2025-12-01', 'deposit', 200),
  ],
  dues: [due('k', 'baki', '2026-01-20', 900), due('b', 'borrowed', '2026-02-02', 2000), due('l', 'lent', '2026-02-02', 600)],
  repayments: [repay('k', '2026-02-05', 400), repay('b', '2026-02-06', 500), repay('l', '2026-02-07', 100)],
});

test('monthReport: only what happened, baki repayments are an expense', () => {
  const report = monthReport(reportData, '2026-02');
  const { byDay, ...rest } = report;
  assert.deepEqual(rest, {
    income: tk(45000), incomeBy: { salary: tk(40000), freelance: tk(5000), other: 0 },
    expense: tk(575), byCategory: { food: tk(150), transport: tk(25), baki: tk(400) },
    deposits: tk(3000), withdrawals: tk(500), saved: tk(2500), net: tk(44425),
  });
  assert.equal(byDay.length, 28);
  assert.equal(byDay[0], tk(100));
  assert.equal(byDay[4], tk(400));
  assert.equal(byDay[27], tk(75));
  assert.equal(byDay.reduce((a, b) => a + b, 0), report.expense);
});

test('yearReport: 12 months and totals', () => {
  const report = yearReport(reportData, 2026);
  assert.equal(report.months.length, 12);
  assert.equal(report.months[0].month, '2026-01');
  assert.equal(report.months[11].month, '2026-12');
  assert.deepEqual(report.months[1], { month: '2026-02', ...monthReport(reportData, '2026-02') });
  checkTaka(report, { income: 45000, expense: 645, saved: 2500, net: 44355 });
  assert.deepEqual(Object.keys(report).sort(), ['expense', 'income', 'months', 'net', 'saved']);
});

test('savingsBalance: opening plus all deposits minus all withdrawals', () => {
  assert.equal(savingsBalance(reportData), tk(1000 + 3000 + 200 - 500));
  assert.equal(savingsBalance(makeData()), 0);
});

test('outstanding: partial, full, never below 0, only its own repayments', () => {
  const loan = due('b', 'borrowed', '2026-12-01', 1000);
  assert.equal(outstanding(loan, []), tk(1000));
  assert.equal(outstanding(loan, [repay('b', '2026-12-02', 300), repay('x', '2026-12-02', 50)]), tk(700));
  assert.equal(outstanding(loan, [repay('b', '2026-12-02', 300), repay('b', '2026-12-03', 700)]), 0);
  assert.equal(outstanding(loan, [repay('b', '2026-12-02', 1500)]), 0);
});

test('dueTotals: what I get and what I owe', () => {
  assert.deepEqual(dueTotals(reportData), { receivable: tk(500), payable: tk(500 + 1500) });
  assert.deepEqual(dueTotals(makeData()), { receivable: 0, payable: 0 });
});

// ---------- parseAmount ----------

test('parseAmount: accepted text', () => {
  for (const [text, paisa] of [
    ['500', 50000], ['12.5', 1250], ['19.99', 1999], ['0.01', 1], ['1,00,000', 10000000], ['৳ 1,234.50', 123450],
    ['১,২৩৪.৫০', 123450], ['৳৫০০', 50000], ['500 ৳', 50000], [' 1 000 ', 100000], ['1000000000', 100000000000],
  ]) assert.equal(parseAmount(text), paisa, text);
});

test('parseAmount: rejected text', () => {
  for (const text of ['', ' ', '৳', '0', '0.00', '০', '-5', '৳-5', '+5', 'abc', '12abc', '1.234', '1.2.3', '1.2,3',
    '1e3', ',5', 'Infinity', '1000000000.01', '9'.repeat(400), null, undefined]) {
    assert.equal(parseAmount(text), null, String(text));
  }
});
