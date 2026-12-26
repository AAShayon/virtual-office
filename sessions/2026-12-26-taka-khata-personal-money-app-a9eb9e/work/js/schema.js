// Sheet layout and row <-> object conversion (PRD sections 3, 5 and 6).
import { isDate, serialToDate } from './dates.js';
import { parseAmount } from './calc.js';

export const TABS = {
  Entries: ['id', 'date', 'type', 'amount', 'category', 'note', 'fixedId', 'updatedAt', 'deleted'],
  Dues: ['id', 'date', 'kind', 'person', 'amount', 'dueDate', 'category', 'note', 'updatedAt', 'deleted'],
  Repayments: ['id', 'dueId', 'date', 'amount', 'note', 'updatedAt', 'deleted'],
  Fixed: ['id', 'name', 'amount', 'category', 'fromMonth', 'untilMonth', 'updatedAt', 'deleted'],
  Settings: ['id', 'value', 'updatedAt', 'deleted'],
};

const INCOME = ['salary', 'freelance', 'other'];
const EXPENSE = ['food', 'transport', 'home', 'bills', 'mobile', 'health', 'family', 'education', 'shopping', 'fun', 'other'];
const TYPES = ['expense', 'income', 'deposit', 'withdraw'];
const KINDS = ['lent', 'borrowed', 'baki'];
const MONEY_SETTINGS = ['salary', 'goal', 'openingCash', 'openingSavings'];
const MONTH_SETTINGS = ['salaryFrom', 'goalFrom'];
const MAX_PAISA = 1_000_000_000 * 100;

export function emptyData() {
  return {
    entries: [], dues: [], repayments: [], fixed: [], skipped: 0,
    settings: { salary: 0, salaryFrom: '', goal: 0, goalFrom: '', startDate: '', openingCash: 0, openingSavings: 0 },
  };
}

export function newId() {
  return crypto.randomUUID();
}

export function toRow(tab, obj) {
  return TABS[tab].map((column) => {
    if (column === 'deleted') return obj.deleted === true;
    const value = obj[column] ?? '';
    const isMoney = column === 'amount' || (column === 'value' && MONEY_SETTINGS.includes(obj.id));
    return isMoney && value !== '' ? value / 100 : value;
  });
}

const text = (v) => String(v ?? '').trim();

// A cell that Sheets turned into a date arrives as a serial number.
function date(v) {
  const s = typeof v === 'number' && v >= 1 && v <= 2958465 ? serialToDate(v) : text(v);
  return isDate(s) ? s : null;
}

function month(v) {
  const s = typeof v === 'number' ? (date(v) ?? '').slice(0, 7) : text(v);
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(s) ? s : null;
}

// Taka (number or hand-typed text) to paisa; null unless above zero and within the limit.
function money(v) {
  if (typeof v !== 'number') return parseAmount(text(v));
  const paisa = Math.round(v * 100);
  return paisa > 0 && paisa <= MAX_PAISA ? paisa : null;
}

const optional = (v, parse) => (text(v) === '' ? '' : parse(v));

function settingValue(id, v) {
  if (MONEY_SETTINGS.includes(id)) {
    if (text(v) === '' || v === 0 || /^[0০]+(\.[0০]{1,2})?$/.test(text(v))) return 0;
    return money(v);
  }
  if (MONTH_SETTINGS.includes(id)) return optional(v, month);
  if (id === 'startDate') return optional(v, date);
  return null;
}

// Each check returns the typed fields, using null for anything invalid.
const READERS = {
  Entries(r) {
    const type = TYPES.includes(text(r.type)) ? text(r.type) : null;
    const category = text(r.category);
    const allowed = type === 'income' ? INCOME : type === 'expense' ? EXPENSE : null;
    return {
      date: date(r.date), type, amount: money(r.amount),
      category: !allowed || allowed.includes(category) ? category : 'other',
      note: text(r.note), fixedId: text(r.fixedId),
    };
  },
  Dues(r) {
    return {
      date: date(r.date), kind: KINDS.includes(text(r.kind)) ? text(r.kind) : null,
      person: text(r.person), amount: money(r.amount), dueDate: optional(r.dueDate, date),
      category: text(r.category), note: text(r.note),
    };
  },
  Repayments(r) {
    return { dueId: text(r.dueId) || null, date: date(r.date), amount: money(r.amount), note: text(r.note) };
  },
  Fixed(r) {
    const category = text(r.category);
    return {
      name: text(r.name), amount: money(r.amount),
      category: category === '' || EXPENSE.includes(category) ? category : 'other',
      fromMonth: month(r.fromMonth), untilMonth: optional(r.untilMonth, month),
    };
  },
  Settings(r) {
    return { value: settingValue(text(r.id), r.value) };
  },
};

export function fromRow(tab, array) {
  const raw = Object.fromEntries(TABS[tab].map((column, i) => [column, array[i]]));
  const id = text(raw.id);
  if (!id || text(raw.deleted).toUpperCase() === 'TRUE') return null;
  const fields = READERS[tab](raw);
  if (Object.values(fields).includes(null)) return null;
  return { id, ...fields, updatedAt: text(raw.updatedAt), deleted: false };
}

// A row with content that is not deleted but cannot be read.
export function isSkipped(tab, array) {
  if (array.every((cell) => text(cell) === '')) return false;
  const deleted = text(array[TABS[tab].indexOf('deleted')]).toUpperCase() === 'TRUE';
  return !deleted && fromRow(tab, array) === null;
}
