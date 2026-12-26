// Money rules from docs/PRD.md section 3. Pure functions; every amount is integer paisa.
import { daysInMonth, lastDay } from './dates.js';

const MAX_PAISA = 1_000_000_000 * 100;

const sum = (list) => list.reduce((total, item) => total + item.amount, 0);
const monthOf = (date) => date.slice(0, 7);
const dayOf = (date) => Number(date.slice(8, 10));

// paisa / days, floored to whole taka, never negative
const dailyLimit = (paisa, days) => Math.max(0, Math.floor(paisa / (days * 100)) * 100);

export function parseAmount(text) {
  const clean = String(text ?? '')
    .replace(/[০-৯]/g, (digit) => String(digit.charCodeAt(0) - 0x09e6))
    .replace(/\s/g, '')
    .replace(/^৳|৳$/g, '');
  const match = /^(\d[\d,]*)(?:\.(\d{1,2}))?$/.exec(clean);
  if (!match) return null;
  const paisa = Number(match[1].replace(/,/g, '')) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
  return paisa > 0 && paisa <= MAX_PAISA ? paisa : null;
}

export function outstanding(due, repayments) {
  return Math.max(0, due.amount - sum(repayments.filter((r) => r.dueId === due.id)));
}

export function monthPlan(data, today) {
  const { entries, dues, repayments, settings } = data;
  const month = monthOf(today);
  const monthEnd = lastDay(month);
  const startDate = settings.startDate || '';

  // Entries before startDate never move cash. Cash in and repayments wait for their date;
  // money going out (expenses, deposits, lending) counts for the whole month.
  const inMonth = (x) => monthOf(x.date) === month && x.date >= startDate;
  const arrived = (x) => inMonth(x) && x.date <= today;

  const ofType = (type) => entries.filter((e) => e.type === type);
  const kindOf = new Map(dues.map((d) => [d.id, d.kind]));

  // An empty From month sets no lower bound.
  const expectedSalary = month >= (settings.salaryFrom || '') ? settings.salary || 0 : 0;
  const goal = month >= (settings.goalFrom || '') ? settings.goal || 0 : 0;

  const incomes = ofType('income').filter(arrived);
  const salary = Math.max(expectedSalary, sum(incomes.filter((e) => e.category === 'salary')));
  const opening = startDate && monthOf(startDate) === month ? settings.openingCash || 0 : 0;
  const repaid = repayments.filter(arrived);
  const cashIn = opening + salary
    + sum(incomes.filter((e) => e.category !== 'salary'))
    + sum(dues.filter((d) => d.kind === 'borrowed' && arrived(d)))
    + sum(repaid.filter((r) => kindOf.get(r.dueId) === 'lent'));

  const expenses = ofType('expense').filter(inMonth);
  const fixedPayments = expenses.filter((e) => e.fixedId);
  const fixedItems = data.fixed
    .filter((f) => (f.fromMonth || '') <= month && (!f.untilMonth || month <= f.untilMonth))
    .map((f) => {
      const paid = sum(fixedPayments.filter((e) => e.fixedId === f.id));
      return { ...f, paid, left: Math.max(0, f.amount - paid) };
    });
  const activeIds = new Set(fixedItems.map((f) => f.id));
  const fixed = fixedItems.reduce((total, f) => total + Math.max(f.amount, f.paid), 0)
    + sum(fixedPayments.filter((e) => !activeIds.has(e.fixedId)));

  const deposits = sum(ofType('deposit').filter(inMonth));
  const savings = Math.max(goal, deposits) - sum(ofType('withdraw').filter(arrived));
  const lentOut = sum(dues.filter((d) => d.kind === 'lent' && inMonth(d)));
  const paidBack = sum(repaid.filter((r) => ['borrowed', 'baki'].includes(kindOf.get(r.dueId))));

  // Repayments dated later are still owed today; borrowed cash that has not arrived is not owed yet.
  const repaidSoFar = repayments.filter((r) => r.date <= today);
  const dueReserve = dues
    .filter((d) => d.kind === 'baki' || (d.kind === 'borrowed' && d.date <= today))
    .filter((d) => d.dueDate && d.dueDate <= monthEnd)
    .reduce((total, d) => total + outstanding(d, repaidSoFar), 0);

  const everyday = expenses.filter((e) => !e.fixedId);
  const spentOther = sum(everyday.filter((e) => e.date !== today));
  const spentToday = sum(everyday.filter((e) => e.date === today));

  const daysLeft = daysInMonth(month) - dayOf(today) + 1;
  const pool = cashIn - fixed - savings - lentOut - paidBack - dueReserve;
  const todayLimit = dailyLimit(pool - spentOther, daysLeft);
  const remaining = pool - spentOther - spentToday;
  const canSave = savings + remaining;

  const countFrom = startDate > `${month}-01` ? startDate : `${month}-01`;
  const daysElapsed = countFrom <= today ? dayOf(today) - dayOf(countFrom) + 1 : 1;
  // Rounded to the nearest paisa so that it stays an integer.
  const paceDaily = Math.round(sum(everyday.filter((e) => e.date <= today)) / daysElapsed);

  const unsavedGoal = Math.max(0, goal - deposits);

  return {
    salary, cashIn, fixed, savings, lentOut, paidBack, dueReserve, pool, spentOther, spentToday, daysLeft,
    todayLimit,
    leftToday: todayLimit - spentToday,
    remaining,
    tomorrowLimit: daysLeft > 1 ? dailyLimit(remaining, daysLeft - 1) : null,
    canSave,
    paceDaily,
    projectedSave: canSave - paceDaily * (daysLeft - 1),
    shortfall: Math.max(0, -remaining),
    limitWithoutGoal: dailyLimit(remaining + unsavedGoal, daysLeft),
    unsavedGoal,
    fixedItems,
  };
}

export function monthReport(data, month) {
  const inMonth = (x) => monthOf(x.date) === month;
  const entries = data.entries.filter(inMonth);
  const incomeBy = { salary: 0, freelance: 0, other: 0 };
  const byCategory = {};
  const byDay = new Array(daysInMonth(month)).fill(0);

  for (const e of entries.filter((x) => x.type === 'income')) {
    const category = e.category || 'other';
    incomeBy[category] = (incomeBy[category] ?? 0) + e.amount;
  }

  const bakiIds = new Set(data.dues.filter((d) => d.kind === 'baki').map((d) => d.id));
  const costs = [
    ...entries.filter((e) => e.type === 'expense'),
    ...data.repayments.filter((r) => inMonth(r) && bakiIds.has(r.dueId)).map((r) => ({ ...r, category: 'baki' })),
  ];
  for (const cost of costs) {
    const category = cost.category || 'other';
    byCategory[category] = (byCategory[category] ?? 0) + cost.amount;
    byDay[dayOf(cost.date) - 1] += cost.amount;
  }

  const income = sum(entries.filter((e) => e.type === 'income'));
  const expense = sum(costs);
  const deposits = sum(entries.filter((e) => e.type === 'deposit'));
  const withdrawals = sum(entries.filter((e) => e.type === 'withdraw'));
  return {
    income, incomeBy, expense, byCategory, byDay, deposits, withdrawals,
    saved: deposits - withdrawals, net: income - expense,
  };
}

export function yearReport(data, year) {
  const months = Array.from({ length: 12 }, (_, i) => {
    const month = `${year}-${String(i + 1).padStart(2, '0')}`;
    return { month, ...monthReport(data, month) };
  });
  const total = (name) => months.reduce((acc, m) => acc + m[name], 0);
  return { months, income: total('income'), expense: total('expense'), saved: total('saved'), net: total('net') };
}

export function dueTotals(data) {
  const total = (dues) => dues.reduce((acc, d) => acc + outstanding(d, data.repayments), 0);
  return {
    receivable: total(data.dues.filter((d) => d.kind === 'lent')),
    payable: total(data.dues.filter((d) => d.kind === 'borrowed' || d.kind === 'baki')),
  };
}

export function savingsBalance(data) {
  const total = (type) => sum(data.entries.filter((e) => e.type === type));
  return (data.settings.openingSavings || 0) + total('deposit') - total('withdraw');
}
