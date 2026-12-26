import test from 'node:test';
import assert from 'node:assert/strict';
import { createMemoryStore } from '../js/memory-store.js';
import { emptyData } from '../js/schema.js';

const entry = (id, amount = 1000) => ({ id, date: '2026-12-11', type: 'expense', amount, category: 'food', note: '', fixedId: '' });

test('save inserts and gives a missing id', async () => {
  const store = createMemoryStore();
  const saved = await store.save('Entries', entry(''));
  assert.ok(saved.id);
  assert.equal(saved.deleted, false);
  assert.deepEqual((await store.load()).entries, [saved]);
});

test('save updates by id', async () => {
  const store = createMemoryStore();
  await store.save('Entries', entry('a'));
  await store.save('Entries', entry('a', 2500));
  const { entries } = await store.load();
  assert.equal(entries.length, 1);
  assert.equal(entries[0].amount, 2500);
});

test('remove is a soft delete', async () => {
  const store = createMemoryStore();
  await store.save('Entries', entry('a'));
  await store.save('Entries', entry('b'));
  await store.remove('Entries', 'a');
  assert.deepEqual((await store.load()).entries.map((e) => e.id), ['b']);
  // The row is still there, so removing again is not "notfound".
  await store.remove('Entries', 'a');
  await assert.rejects(store.remove('Entries', 'zzz'), { code: 'notfound' });
});

test('duplicate id: the last row wins', async () => {
  const store = createMemoryStore({ ...emptyData(), entries: [entry('a', 100), entry('a', 200)] });
  const { entries } = await store.load();
  assert.equal(entries.length, 1);
  assert.equal(entries[0].amount, 200);
});

test('callers cannot change stored rows by reference', async () => {
  const initial = { ...emptyData(), entries: [entry('a')] };
  const store = createMemoryStore(initial);
  initial.entries[0].amount = 1;
  const input = entry('b');
  const saved = await store.save('Entries', input);
  input.amount = 2;
  saved.amount = 3;
  const first = await store.load();
  first.entries[0].amount = 4;
  first.entries.pop();
  first.settings.goal = 5;
  const second = await store.load();
  assert.deepEqual(second.entries.map((e) => e.amount), [1000, 1000]);
  assert.equal(second.settings.goal, 0);
});

test('saveSettings merges a partial update', async () => {
  const store = createMemoryStore();
  await store.saveSettings({ salary: 4000000 });
  await store.saveSettings({ goal: 600000 });
  const { settings } = await store.load();
  assert.equal(settings.salary, 4000000);
  assert.equal(settings.goal, 600000);
});

test('load reports no skipped rows', async () => {
  assert.equal((await createMemoryStore().load()).skipped, 0);
});

test('unknown tab throws code unknown', async () => {
  await assert.rejects(createMemoryStore().save('Nope', {}), { code: 'unknown' });
});
