import test from 'node:test';
import assert from 'node:assert/strict';
import { todayDhaka, daysInMonth, lastDay, addMonths, isDate, serialToDate } from '../js/dates.js';

test('todayDhaka: 00:01 in Dhaka is the new day while UTC is still on the old one', () => {
  assert.equal(todayDhaka(new Date('2026-12-10T18:01:00Z')), '2026-12-11');
});

test('todayDhaka: 23:59 in Dhaka is still the old day', () => {
  assert.equal(todayDhaka(new Date('2026-12-10T17:59:00Z')), '2026-12-10');
});

test('todayDhaka: month and year change at Dhaka midnight', () => {
  assert.equal(todayDhaka(new Date('2026-12-31T17:59:00Z')), '2026-12-31');
  assert.equal(todayDhaka(new Date('2026-12-31T18:01:00Z')), '2027-01-01');
  assert.equal(todayDhaka(new Date('2028-02-28T18:01:00Z')), '2028-02-29');
});

test('todayDhaka: defaults to now', () => {
  assert.ok(isDate(todayDhaka()));
});

test('daysInMonth and lastDay: 28, 29, 30 and 31 days', () => {
  for (const [month, days] of [
    ['2026-02', 28], ['2028-02', 29], ['2000-02', 29], ['2100-02', 28],
    ['2026-04', 30], ['2026-01', 31], ['2026-12', 31],
  ]) {
    assert.equal(daysInMonth(month), days, month);
    assert.equal(lastDay(month), `${month}-${days}`, month);
  }
});

test('addMonths: crosses years both ways', () => {
  assert.equal(addMonths('2026-12', 1), '2027-01');
  assert.equal(addMonths('2026-01', -1), '2025-12');
  assert.equal(addMonths('2026-06', 0), '2026-06');
  assert.equal(addMonths('2026-12', -12), '2025-12');
  assert.equal(addMonths('2026-03', 25), '2028-04');
});

test('isDate: only real calendar dates', () => {
  for (const good of ['2026-12-31', '2028-02-29', '2026-01-01']) assert.equal(isDate(good), true, good);
  for (const bad of ['2026-02-29', '2026-02-30', '2026-04-31', '2026-13-01', '2026-00-10', '2026-01-00',
    '2026-1-1', '26-01-01', '2026-01-01T00:00', ' 2026-01-01', '', 'x', null, undefined, 46382]) {
    assert.equal(isDate(bad), false, String(bad));
  }
});

test('serialToDate: Google Sheets serial numbers', () => {
  assert.equal(serialToDate(1), '1899-12-31');
  assert.equal(serialToDate(25569), '1970-01-01');
  assert.equal(serialToDate(46382), '2026-12-26');
  assert.equal(serialToDate(46382.75), '2026-12-26');
  assert.equal(serialToDate(NaN), null);
  assert.equal(serialToDate(1e12), null);
});
