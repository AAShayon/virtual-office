// Sample data for demo mode: the last 12 months up to `today`, always the same for the same day.
import { addMonths, daysInMonth } from './dates.js';
import { emptyData } from './schema.js';

const DAILY = [
  [180, 'food'], [320, 'food'], [90, 'transport'], [450, 'food'],
  [150, 'transport'], [600, 'family'], [220, 'food'],
];
const EXTRAS = { 7: [500, 'mobile'], 14: [850, 'health'], 21: [1500, 'shopping'] };
const FIXED = [
  ['demo-rent', 'বাসা ভাড়া', 18000, 'home'],
  ['demo-net', 'ইন্টারনেট', 1200, 'bills'],
  ['demo-family', 'বাড়িতে পাঠানো', 5000, 'family'],
];

const paisa = (taka) => taka * 100;
const day = (month, d) => `${month}-${String(d).padStart(2, '0')}`;
const stamp = (date) => `${date}T00:00:00.000Z`;

export function demoData(today) {
  const data = emptyData();
  const thisMonth = today.slice(0, 7);
  const firstMonth = addMonths(thisMonth, -11);
  const startDate = day(firstMonth, 1);
  const ago = (n) => addMonths(thisMonth, -n);

  data.settings = {
    salary: paisa(60000), salaryFrom: firstMonth,
    goal: paisa(8000), goalFrom: firstMonth,
    startDate, openingCash: paisa(20000), openingSavings: paisa(50000),
  };

  data.fixed = FIXED.map(([id, name, taka, category]) => ({
    id, name, amount: paisa(taka), category, fromMonth: firstMonth, untilMonth: '',
    updatedAt: stamp(startDate), deleted: false,
  }));

  // Entries after today are left out.
  function entry(date, type, taka, category, note = '', fixedId = '') {
    if (date > today) return;
    data.entries.push({
      id: `demo-entry-${data.entries.length + 1}`, date, type, amount: paisa(taka), category,
      note, fixedId, updatedAt: stamp(date), deleted: false,
    });
  }

  for (let n = 11; n >= 0; n--) {
    const month = ago(n);
    entry(day(month, 1), 'income', 60000, 'salary', 'বেতন');
    if (n % 2 === 1) entry(day(month, 12), 'income', 8000 + (n % 3) * 2000, 'freelance', 'ফ্রিল্যান্স কাজ');
    entry(day(month, 2), 'deposit', 8000, '', 'জমা');
    if (n === 4) entry(day(month, 18), 'withdraw', 3000, '', 'জমা থেকে তোলা');
    for (const [id, name, taka, category] of FIXED) entry(day(month, 5), 'expense', taka, category, name, id);
    for (let d = 1; d <= daysInMonth(month); d++) {
      const [taka, category] = DAILY[(d + n) % DAILY.length];
      entry(day(month, d), 'expense', taka, category);
      if (EXTRAS[d]) entry(day(month, d), 'expense', ...EXTRAS[d]);
    }
  }

  const due = (id, date, kind, person, taka, dueDate, category = '') => ({
    id, date, kind, person, amount: paisa(taka), dueDate, category, note: '',
    updatedAt: stamp(date), deleted: false,
  });
  data.dues = [
    due('demo-lent', day(ago(2), 10), 'lent', 'রাকিব', 5000, day(ago(-1), 10)),
    due('demo-lent-new', day(thisMonth, 1), 'lent', 'নাদিয়া', 2000, day(ago(-1), 15)),
    due('demo-borrowed', day(ago(1), 8), 'borrowed', 'শুভ', 6000, day(thisMonth, daysInMonth(thisMonth))),
    due('demo-baki', day(thisMonth, 1), 'baki', 'করিম স্টোর', 1250, day(ago(-1), 5), 'food'),
  ];

  const repayment = (id, dueId, date, taka) => ({
    id, dueId, date, amount: paisa(taka), note: '', updatedAt: stamp(date), deleted: false,
  });
  data.repayments = [
    repayment('demo-repay-1', 'demo-lent', day(ago(1), 15), 2000),
    repayment('demo-repay-2', 'demo-borrowed', day(thisMonth, 1), 1000),
  ];

  return data;
}
