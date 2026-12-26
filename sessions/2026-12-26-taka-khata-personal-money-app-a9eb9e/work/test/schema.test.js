import test from 'node:test';
import assert from 'node:assert/strict';
import { TABS, toRow, fromRow, isSkipped, emptyData, newId } from '../js/schema.js';
import { demoData } from '../js/demo-data.js';

test('tabs, columns and order match the PRD', () => {
  assert.deepEqual(Object.entries(TABS).map(([tab, cols]) => `${tab}: ${cols.join(', ')}`), [
    'Entries: id, date, type, amount, category, note, fixedId, updatedAt, deleted',
    'Dues: id, date, kind, person, amount, dueDate, category, note, updatedAt, deleted',
    'Repayments: id, dueId, date, amount, note, updatedAt, deleted',
    'Fixed: id, name, amount, category, fromMonth, untilMonth, updatedAt, deleted',
    'Settings: id, value, updatedAt, deleted',
  ]);
});

test('rows are in taka, objects in paisa', () => {
  const row = ['e1', '2026-12-11', 'expense', 12.5, 'food', '=1+1', '', '', false];
  const obj = fromRow('Entries', row);
  assert.equal(obj.amount, 1250);
  assert.deepEqual(toRow('Entries', obj), row);
  assert.deepEqual(toRow('Settings', { id: 'goal', value: 600000 }), ['goal', 6000, '', false]);
  assert.equal(fromRow('Settings', ['goal', '']).value, 0);
  assert.equal(fromRow('Settings', ['goalFrom', '2026-12']).value, '2026-12');
});

test('hand-typed amounts and serial dates are accepted', () => {
  const obj = fromRow('Entries', ['e1', 46367, 'expense', '1,250', 'food']);
  assert.equal(obj.date, '2026-12-11');
  assert.equal(obj.amount, 125000);
});

test('deleted, id-less and invalid rows give null', () => {
  const good = ['e1', '2026-12-11', 'expense', 10, 'food', '', '', '', false];
  const change = (i, value) => good.map((cell, j) => (j === i ? value : cell));
  assert.ok(fromRow('Entries', good));
  for (const [i, value] of [[8, true], [8, 'TRUE'], [0, ''], [1, '2026-02-30'], [2, 'gift'], [3, -5], [3, 'abc']]) {
    assert.equal(fromRow('Entries', change(i, value)), null, `column ${i} = ${value}`);
  }
});

test('an unknown category becomes other and the row is kept', () => {
  const entry = (type, category) => fromRow('Entries', ['e1', '2026-12-11', type, 10, category]);
  assert.equal(entry('expense', 'salary').category, 'other');
  assert.equal(entry('expense', '').category, 'other');
  assert.equal(entry('income', 'food').category, 'other');
  assert.equal(entry('income', 'salary').category, 'salary');
  assert.equal(fromRow('Fixed', ['f1', 'Rent', 10, 'pets', '2026-12']).category, 'other');
});

test('isSkipped is true only for a filled, not deleted, unreadable row', () => {
  const good = ['e1', '2026-12-11', 'expense', 10, 'food', '', '', '', false];
  const change = (i, value) => good.map((cell, j) => (j === i ? value : cell));
  assert.equal(isSkipped('Entries', good), false);
  assert.equal(isSkipped('Entries', change(3, 'abc')), true);
  assert.equal(isSkipped('Entries', change(0, '')), true);
  assert.equal(isSkipped('Entries', []), false);
  assert.equal(isSkipped('Entries', ['', '', '']), false);
  for (const deleted of [true, 'TRUE']) {
    const row = change(3, 'abc');
    row[8] = deleted;
    assert.equal(isSkipped('Entries', row), false);
  }
});

test('emptyData and newId', () => {
  assert.deepEqual(emptyData(), {
    entries: [], dues: [], repayments: [], fixed: [], skipped: 0,
    settings: { salary: 0, salaryFrom: '', goal: 0, goalFrom: '', startDate: '', openingCash: 0, openingSavings: 0 },
  });
  assert.notEqual(newId(), newId());
});

const DAYS = ['2026-12-26', '2026-01-01', '2028-02-29', '2027-03-31'];
const KEYS = { Entries: 'entries', Dues: 'dues', Repayments: 'repayments', Fixed: 'fixed' };

test('every demo row passes validation and uses integer paisa', () => {
  for (const today of DAYS) {
    const data = demoData(today);
    for (const [tab, key] of Object.entries(KEYS)) {
      assert.ok(data[key].length > 0, key);
      assert.equal(new Set(data[key].map((r) => r.id)).size, data[key].length, `${key} ids`);
      for (const row of data[key]) {
        assert.ok(Number.isInteger(row.amount) && row.amount > 0, row.id);
        assert.deepEqual(fromRow(tab, toRow(tab, row)), row);
      }
    }
    for (const [id, value] of Object.entries(data.settings)) {
      if (typeof value === 'number') assert.ok(Number.isInteger(value), id);
      assert.equal(fromRow('Settings', toRow('Settings', { id, value })).value, value, id);
    }
  }
});

test('demo data covers the required cases and is deterministic', () => {
  for (const today of DAYS) {
    const data = demoData(today);
    assert.deepEqual(data, demoData(today));
    const has = (fn) => assert.ok(data.entries.some(fn));
    has((e) => e.category === 'salary');
    has((e) => e.category === 'freelance');
    has((e) => e.type === 'deposit');
    has((e) => e.fixedId !== '');
    assert.ok(data.entries.every((e) => e.date <= today));
    assert.deepEqual([...new Set(data.dues.map((d) => d.kind))].sort(), ['baki', 'borrowed', 'lent']);
    assert.ok(data.repayments.some((r) => r.amount < data.dues.find((d) => d.id === r.dueId).amount));
  }
});
