import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TABS, emptyData, toRow } from '../js/schema.js';
import { createMemoryStore } from '../js/memory-store.js';
import { createSheetsStore } from '../js/sheets-store.js';

const TOKEN = 'secret-token-123';
const DRIVE_PATH = '/drive/v3/files';
const FILE_QUERY = "appProperties has { key='app' and value='taka-khata' } and trashed = false";

const lunch = {
  id: 'e1', date: '2026-12-11', type: 'expense', amount: 25050, category: 'food', note: 'Lunch', fixedId: '',
};
const row = (tab, obj) => toRow(tab, { updatedAt: '2026-12-11T06:00:00.000Z', ...obj });

// A small Google Drive and Sheets in memory. `intercept` may answer a request first, or throw.
function fakeGoogle() {
  const google = { files: [], calls: [], intercept: null, addFile, fetch };

  function addFile({ tabs = {}, createdTime = google.files.length + 1, ...rest } = {}) {
    const file = {
      id: `file-${google.files.length + 1}`, createdTime, trashed: false,
      appProperties: { app: 'taka-khata' }, tabs: { Sheet1: [], ...tabs }, ...rest,
    };
    google.files.push(file);
    return file;
  }

  const trim = (cells) => {
    const copy = cells.map((cell) => cell ?? '');
    while (copy.length && copy.at(-1) === '') copy.pop();
    return copy;
  };
  const columnIndex = (letter) => letter.charCodeAt(0) - 65;

  function readRange(file, range, dimension) {
    const [, tab, from, to] = /^(\w+)!([A-Z]):([A-Z])$/.exec(range);
    const rows = file.tabs[tab].map((cells) => trim(cells.slice(columnIndex(from), columnIndex(to) + 1)));
    if (dimension === 'ROWS') return { range, values: rows.length ? rows : undefined };
    assert.equal(from, to);
    const column = trim(rows.map((cells) => cells[0]));
    return { range, values: column.length ? [column] : undefined };
  }

  function writeRange(file, { range, values }) {
    const [, tab, from, first, to, last] = /^(\w+)!([A-Z])(\d+):([A-Z])(\d+)$/.exec(range);
    assert.equal(first, last);
    assert.equal(values.length, 1);
    assert.equal(values[0].length, columnIndex(to) - columnIndex(from) + 1);
    const cells = (file.tabs[tab][first - 1] ??= []);
    values[0].forEach((value, i) => { cells[columnIndex(from) + i] = value; });
  }

  async function fetch(url, options) {
    google.calls.push({ url, ...options });
    const early = google.intercept?.(url, options);
    if (early) return early;

    const { host, pathname, searchParams } = new URL(url);
    const path = decodeURIComponent(pathname);
    const body = options.body && JSON.parse(options.body);
    const action = `${options.method} ${host}`;

    if (action === 'GET www.googleapis.com' && path === DRIVE_PATH) {
      assert.equal(searchParams.get('q'), FILE_QUERY);
      assert.equal(searchParams.get('orderBy'), 'createdTime');
      const files = google.files
        .filter((file) => !file.trashed && file.appProperties.app === 'taka-khata')
        .sort((a, b) => a.createdTime - b.createdTime);
      return Response.json({ files: files.map(({ id }) => ({ id })) });
    }
    if (action === 'POST www.googleapis.com' && path === DRIVE_PATH) {
      return Response.json({ id: addFile(body).id });
    }
    const id = /(file-\d+)/.exec(path)?.[1];
    const file = google.files.find((candidate) => candidate.id === id);
    if (!file) return Response.json({ error: { code: 404 } }, { status: 404 });
    if (action === 'GET www.googleapis.com') return Response.json({ trashed: file.trashed });

    const rest = path.replace(`/v4/spreadsheets/${id}`, '');
    if (options.method === 'GET' && rest === '') {
      return Response.json({ sheets: Object.keys(file.tabs).map((title) => ({ properties: { title } })) });
    }
    if (options.method === 'GET' && rest === '/values:batchGet') {
      assert.equal(searchParams.get('valueRenderOption'), 'UNFORMATTED_VALUE');
      const valueRanges = searchParams.getAll('ranges')
        .map((range) => readRange(file, range, searchParams.get('majorDimension')));
      return Response.json({ valueRanges });
    }
    if (options.method === 'POST' && rest === ':batchUpdate') {
      for (const { addSheet } of body.requests) file.tabs[addSheet.properties.title] = [];
      return Response.json({});
    }
    if (options.method === 'POST' && rest === '/values:batchUpdate') {
      assert.equal(body.valueInputOption, 'RAW');
      body.data.forEach((data) => writeRange(file, data));
      return Response.json({});
    }
    const append = /^\/values\/(\w+)!A1:append$/.exec(rest);
    if (options.method === 'POST' && append) {
      assert.equal(searchParams.get('valueInputOption'), 'RAW');
      assert.equal(searchParams.get('insertDataOption'), 'INSERT_ROWS');
      file.tabs[append[1]].push(...body.values);
      return Response.json({});
    }
    throw new assert.AssertionError({ message: `Unexpected request: ${options.method} ${url}` });
  }

  return google;
}

const storeOf = (google) => createSheetsStore({ getToken: () => TOKEN, fetch: google.fetch });
const withHeaders = (tabs = {}) =>
  Object.fromEntries(Object.entries(TABS).map(([tab, columns]) => [tab, [[...columns], ...(tabs[tab] ?? [])]]));
const posts = (google) => google.calls.filter((call) => call.method === 'POST');
const isSearch = (url, options) => options.method === 'GET' && new URL(url).pathname === DRIVE_PATH;

test('the first load creates the file with every tab and header', async () => {
  const google = fakeGoogle();
  const store = storeOf(google);
  assert.equal(store.url(), '');
  assert.deepEqual(await store.load(), emptyData());

  assert.equal(google.files.length, 1);
  const [file] = google.files;
  assert.equal(file.name, 'Taka Khata');
  assert.equal(file.mimeType, 'application/vnd.google-apps.spreadsheet');
  assert.deepEqual(file.appProperties, { app: 'taka-khata' });
  for (const [tab, columns] of Object.entries(TABS)) assert.deepEqual(file.tabs[tab], [columns]);
  assert.equal(store.url(), 'https://docs.google.com/spreadsheets/d/file-1/edit');
});

test('a later visit finds the same file and its data, and writes nothing', async () => {
  const google = fakeGoogle();
  await storeOf(google).save('Entries', lunch);
  google.calls.length = 0;
  const { entries } = await storeOf(google).load();
  assert.equal(google.files.length, 1);
  assert.equal(entries.length, 1);
  assert.equal(entries[0].amount, 25050);
  assert.deepEqual(posts(google), []);
});

test('the oldest file that is not in the trash is used', async () => {
  const google = fakeGoogle();
  google.addFile({ createdTime: 1, trashed: true });
  google.addFile({ createdTime: 3 });
  google.addFile({ createdTime: 2, tabs: withHeaders() });
  const store = storeOf(google);
  await store.load();
  assert.match(store.url(), /file-3/);
});

test('an empty search page with a next page does not create a second file', async () => {
  const google = fakeGoogle();
  google.addFile({ tabs: withHeaders() });
  google.intercept = (url, options) =>
    isSearch(url, options) && !new URL(url).searchParams.get('pageToken')
      ? Response.json({ files: [], nextPageToken: 'next' })
      : null;
  await storeOf(google).load();
  assert.equal(google.files.length, 1);
});

test('a new file that search does not show yet is reused, unless it was trashed', async () => {
  const google = fakeGoogle();
  const store = storeOf(google);
  google.intercept = (url, options) => (isSearch(url, options) ? Response.json({ files: [] }) : null);
  await store.load();
  await store.load();
  assert.equal(google.files.length, 1);
  google.files[0].trashed = true;
  await store.load();
  assert.equal(google.files.length, 2);
});

test('a missing tab is added and the other tabs are kept', async () => {
  const google = fakeGoogle();
  const tabs = withHeaders({ Entries: [row('Entries', lunch)] });
  delete tabs.Dues;
  const file = google.addFile({ tabs });
  const data = await storeOf(google).load();
  assert.deepEqual(file.tabs.Dues, [TABS.Dues]);
  assert.equal(data.entries.length, 1);
});

test('an empty header is written; a different header stops without writing', async () => {
  const google = fakeGoogle();
  const file = google.addFile({ tabs: { ...withHeaders(), Entries: [[], row('Entries', lunch)] } });
  assert.equal((await storeOf(google).load()).entries.length, 1);
  assert.deepEqual(file.tabs.Entries[0], TABS.Entries);

  file.tabs.Entries[0] = ['id', 'type', 'date'];
  google.calls.length = 0;
  await assert.rejects(storeOf(google).load(), { code: 'unknown', message: /Entries/ });
  assert.deepEqual(posts(google), []);
});

test('save adds a row in schema order, in taka, as RAW', async () => {
  const google = fakeGoogle();
  const note = '=IMPORTXML("https://example.com","//a")';
  const saved = await storeOf(google).save('Entries', { ...lunch, id: undefined, note });
  assert.ok(saved.id);
  assert.equal(saved.deleted, false);
  assert.equal(saved.amount, 25050);
  assert.deepEqual(google.files[0].tabs.Entries, [
    TABS.Entries,
    [saved.id, '2026-12-11', 'expense', 250.5, 'food', note, '', saved.updatedAt, false],
  ]);
  const append = google.calls.find((call) => call.url.includes(':append'));
  assert.match(append.url, /valueInputOption=RAW&insertDataOption=INSERT_ROWS$/);
});

test('save updates the right row after the sheet was changed elsewhere', async () => {
  const google = fakeGoogle();
  const other = { ...lunch, id: 'e0', note: 'Other' };
  const file = google.addFile({ tabs: withHeaders({ Entries: [row('Entries', lunch)] }) });
  const store = storeOf(google);
  await store.load();
  file.tabs.Entries.splice(1, 0, row('Entries', other));
  await store.save('Entries', { ...lunch, amount: 30000 });
  assert.equal(file.tabs.Entries.length, 3);
  assert.deepEqual(file.tabs.Entries[1], row('Entries', other));
  assert.equal(file.tabs.Entries[2][0], 'e1');
  assert.equal(file.tabs.Entries[2][3], 300);
});

test('remove marks the row and keeps everything else in it', async () => {
  const google = fakeGoogle();
  const file = google.addFile({ tabs: withHeaders({ Entries: [row('Entries', lunch)] }) });
  const store = storeOf(google);
  await store.remove('Entries', 'e1');
  const cells = file.tabs.Entries[1];
  assert.equal(cells.at(-1), true);
  assert.notEqual(cells.at(-2), '2026-12-11T06:00:00.000Z');
  assert.deepEqual(cells.slice(0, -2), row('Entries', lunch).slice(0, -2));
  assert.deepEqual((await store.load()).entries, []);
});

test('remove of an unknown or empty id is notfound and writes nothing', async () => {
  const google = fakeGoogle();
  const file = google.addFile({ tabs: withHeaders({ Entries: [[], row('Entries', lunch)] }) });
  const store = storeOf(google);
  for (const id of ['nope', '', undefined, 'id']) {
    await assert.rejects(store.remove('Entries', id), { code: 'notfound' });
  }
  assert.equal(file.tabs.Entries[2].at(-1), false);
  assert.deepEqual(posts(google), []);
});

test('with a duplicate id the last row wins, for load, save and remove', async () => {
  const google = fakeGoogle();
  const first = row('Entries', { ...lunch, amount: 100 });
  const file = google.addFile({
    tabs: withHeaders({ Entries: [first, row('Entries', { ...lunch, amount: 200 })] }),
  });
  const store = storeOf(google);
  assert.deepEqual((await store.load()).entries.map((entry) => entry.amount), [200]);
  await store.save('Entries', { ...lunch, amount: 300 });
  assert.deepEqual(file.tabs.Entries.slice(1).map((cells) => cells[3]), [1, 3]);
  await store.remove('Entries', 'e1');
  assert.deepEqual(file.tabs.Entries[1], first);
  assert.deepEqual((await store.load()).entries, []);
});

test('load counts the rows it could not read', async () => {
  const google = fakeGoogle();
  const entry = (id, changes = {}) => row('Entries', { ...lunch, id, ...changes });
  const broken = (id) => entry(id).map((cell, i) => (i === 3 ? 'abc' : cell));
  const deleted = (cells) => cells.map((cell, i) => (i === cells.length - 1 ? true : cell));
  const odd = entry('odd', { category: 'pets' });
  google.addFile({
    tabs: withHeaders({
      Entries: [
        entry('e1'), broken('bad'), entry(''), entry(''), [], ['', '', ''], deleted(broken('gone')),
        broken('fixed-later'), entry('fixed-later'), broken('removed-later'), deleted(entry('removed-later')), odd,
      ],
      Dues: [['d1', 'not a date']],
      Settings: [['nonsense', 'x']],
    }),
  });
  const data = await storeOf(google).load();
  assert.deepEqual(data.entries.map((item) => item.id), ['e1', 'fixed-later', 'odd']);
  assert.equal(data.entries[2].category, 'other');
  assert.equal(data.skipped, 5); // bad, two without id, d1, nonsense
});

test('operations started together create one file and one row', async () => {
  const google = fakeGoogle();
  const store = storeOf(google);
  await Promise.all([store.load(), store.save('Entries', lunch), store.save('Entries', { ...lunch, amount: 500 })]);
  assert.equal(google.files.length, 1);
  assert.equal(google.files[0].tabs.Entries.length, 2);
  assert.equal(google.files[0].tabs.Entries[1][3], 5);
});

test('settings are added once, then updated, in taka', async () => {
  const google = fakeGoogle();
  const store = storeOf(google);
  await store.saveSettings({ salary: 4000000, salaryFrom: '2026-12', unknown: 'x' });
  await store.saveSettings({ salary: 4500000, goal: 600000 });
  const cells = google.files[0].tabs.Settings.slice(1).map(([id, value]) => [id, value]);
  assert.deepEqual(cells, [['salary', 45000], ['salaryFrom', '2026-12'], ['goal', 6000]]);
  const { settings } = await store.load();
  assert.deepEqual(settings, { ...emptyData().settings, salary: 4500000, salaryFrom: '2026-12', goal: 600000 });
});

test('it behaves like the memory store', async () => {
  async function run(store) {
    await store.save('Entries', lunch);
    await store.save('Entries', { ...lunch, id: 'e2' });
    await store.save('Entries', { ...lunch, note: 'Changed' });
    await store.save('Dues', {
      id: 'd1', date: '2026-12-01', kind: 'lent', person: 'Karim', amount: 200000, dueDate: '', category: '', note: '',
    });
    await store.save('Repayments', { id: 'r1', dueId: 'd1', date: '2026-12-05', amount: 50000, note: '' });
    await store.save('Fixed', {
      id: 'f1', name: 'Rent', amount: 1800000, category: 'home', fromMonth: '2026-12', untilMonth: '',
    });
    await store.remove('Entries', 'e2');
    await store.saveSettings({ goal: 600000, startDate: '2026-12-01' });
    await assert.rejects(store.save('Settings', { id: 'goal' }), { code: 'unknown' });
    await assert.rejects(store.remove('Nope', 'e1'), { code: 'unknown' });
    const data = await store.load();
    for (const list of [data.entries, data.dues, data.repayments, data.fixed]) {
      for (const item of list) {
        assert.ok(item.updatedAt);
        delete item.updatedAt;
      }
    }
    return data;
  }
  assert.deepEqual(await run(storeOf(fakeGoogle())), await run(createMemoryStore()));
});

test('refused requests get the shared error codes', async () => {
  const cases = [
    [401, {}, 'auth'],
    [403, { errors: [{ reason: 'insufficientPermissions' }] }, 'auth'],
    [403, { errors: [{ reason: 'userRateLimitExceeded' }] }, 'quota'],
    [403, { errors: [{ reason: 'storageQuotaExceeded' }] }, 'quota'],
    [403, { details: [{ reason: 'SERVICE_DISABLED' }] }, 'unknown'],
    [404, {}, 'notfound'],
    [429, {}, 'quota'],
    [500, {}, 'unknown'],
  ];
  for (const [status, error, code] of cases) {
    const google = fakeGoogle();
    google.intercept = () => Response.json({ error }, { status });
    await assert.rejects(storeOf(google).load(), { code }, `${status} ${JSON.stringify(error)}`);
  }
});

test('after a network error the same store works again', async () => {
  const google = fakeGoogle();
  const store = storeOf(google);
  google.intercept = () => { throw new TypeError('Failed to fetch'); };
  await assert.rejects(store.save('Entries', lunch), { code: 'network' });
  google.intercept = () => new Response('{"files":');
  await assert.rejects(store.load(), { code: 'network' });
  google.intercept = null;
  await store.save('Entries', lunch);
  assert.equal((await store.load()).entries.length, 1);
});

test('without a token nothing is sent and the code is auth', async () => {
  const google = fakeGoogle();
  for (const getToken of [() => { throw new Error('expired'); }, () => '']) {
    await assert.rejects(createSheetsStore({ getToken, fetch: google.fetch }).load(), { code: 'auth' });
  }
  assert.equal(google.calls.length, 0);
});

test('the token is only in the Authorization header', async (t) => {
  const seen = [];
  for (const method of ['log', 'info', 'warn', 'error', 'debug']) {
    t.mock.method(console, method, (...args) => seen.push(args));
  }
  const originals = ['localStorage', 'sessionStorage'].map((name) => [
    name, Object.getOwnPropertyDescriptor(globalThis, name),
  ]);
  for (const [name] of originals) {
    const value = { getItem: () => null, setItem: (...args) => seen.push(args) };
    Object.defineProperty(globalThis, name, { value, configurable: true });
  }

  const google = fakeGoogle();
  const store = storeOf(google);
  const errors = [];
  try {
    await store.load();
    await store.save('Entries', lunch);
    await store.save('Entries', { ...lunch, note: 'Changed' });
    await store.remove('Entries', 'e1');
    await store.saveSettings({ goal: 600000 });
    google.intercept = () => Response.json({ error: { message: TOKEN } }, { status: 401 });
    await store.load().catch((error) => errors.push(error));
    google.intercept = () => Response.json({ error: { message: TOKEN } }, { status: 500 });
    await store.load().catch((error) => errors.push(error));
    google.intercept = () => { throw new Error(`Bearer ${TOKEN}`); };
    await store.load().catch((error) => errors.push(error));
  } finally {
    for (const [name, descriptor] of originals) {
      delete globalThis[name];
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
    }
  }

  assert.ok(google.calls.length > 10);
  for (const { url, headers, body } of google.calls) {
    assert.equal(headers.Authorization, `Bearer ${TOKEN}`);
    assert.ok(!decodeURIComponent(url).includes(TOKEN));
    assert.ok(!(body ?? '').includes(TOKEN));
  }
  assert.equal(errors.length, 3);
  for (const error of errors) {
    assert.ok(!`${error.stack} ${JSON.stringify(error)} ${error.cause}`.includes(TOKEN));
  }
  assert.ok(!JSON.stringify(google.files).includes(TOKEN));
  assert.deepEqual(seen, []);
});
