// Calendar helpers. Dates are 'YYYY-MM-DD' text and months 'YYYY-MM' text, so they compare as strings.

const DAY_MS = 86400000;
const SHEETS_EPOCH = Date.UTC(1899, 11, 30);

const dhaka = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Asia/Dhaka', calendar: 'gregory', numberingSystem: 'latn',
  year: 'numeric', month: '2-digit', day: '2-digit',
});

export function todayDhaka(now = new Date()) {
  const parts = Object.fromEntries(dhaka.formatToParts(now).map((p) => [p.type, p.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

export function daysInMonth(month) {
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

export function lastDay(month) {
  return `${month}-${daysInMonth(month)}`;
}

export function addMonths(month, n) {
  const [y, m] = month.split('-').map(Number);
  const index = y * 12 + (m - 1) + n;
  const year = Math.floor(index / 12);
  return `${String(year).padStart(4, '0')}-${String(index - year * 12 + 1).padStart(2, '0')}`;
}

export function isDate(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const date = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === s;
}

// Google Sheets counts days from 1899-12-30; a fraction is the time of day. Not a usable date: null.
export function serialToDate(n) {
  if (typeof n !== 'number' || !Number.isFinite(n)) return null;
  const date = new Date(SHEETS_EPOCH + Math.floor(n) * DAY_MS);
  if (Number.isNaN(date.getTime())) return null;
  const iso = date.toISOString().slice(0, 10);
  return isDate(iso) ? iso : null;
}
