// Google Sheets store (PRD sections 4 to 6). Same interface as the memory store, plus url().
import { TABS, emptyData, fromRow, isSkipped, newId, toRow } from './schema.js';

const DRIVE = 'https://www.googleapis.com/drive/v3/files';
const SHEETS = 'https://sheets.googleapis.com/v4/spreadsheets';
const FILE_QUERY = "appProperties has { key='app' and value='taka-khata' } and trashed = false";
const NEW_FILE = {
  name: 'Taka Khata',
  mimeType: 'application/vnd.google-apps.spreadsheet',
  appProperties: { app: 'taka-khata' },
};
const KEYS = { Entries: 'entries', Dues: 'dues', Repayments: 'repayments', Fixed: 'fixed' };
const ALL_TABS = Object.keys(TABS);

const text = (v) => String(v ?? '').trim();
const letter = (columnNumber) => String.fromCharCode(64 + columnNumber);
const lastColumn = (tab) => letter(TABS[tab].length);
const query = (pairs) => pairs.map(([key, value]) => `${key}=${encodeURIComponent(value)}`).join('&');

function fail(code, message) {
  return Object.assign(new Error(message), { code });
}

// Turns a refused request into one of the shared error codes, without quoting Google's answer.
async function refused(response) {
  const { status } = response;
  if (status === 401) return fail('auth', 'Sign in to Google again');
  if (status === 404) return fail('notfound', 'The Google Sheet was not found');
  if (status === 429) return fail('quota', 'Google is receiving too many requests, try again in a minute');
  if (status !== 403) return fail('unknown', `Google could not complete the request (${status})`);

  const error = (await response.json().catch(() => null))?.error;
  const reasons = [...(error?.errors ?? []), ...(error?.details ?? [])].map((item) => item.reason).join(' ');
  if (/quota|limitExceeded/i.test(reasons)) return fail('quota', 'A Google limit was reached');
  if (/SERVICE_DISABLED|accessNotConfigured/.test(reasons)) {
    return fail('unknown', 'The Google Drive or Sheets API is not turned on for this client ID');
  }
  return fail('auth', 'This Google account has no permission for the sheet');
}

export function createSheetsStore({ getToken, fetch = globalThis.fetch }) {
  let fileId = '';
  let ready = false; // the file has all tabs and headers
  let last = Promise.resolve();

  // One operation at a time, so two quick saves cannot add the same id twice or create two files.
  function inOrder(work) {
    const run = last.then(work);
    last = run.catch(() => {});
    return run;
  }

  async function request(method, url, body) {
    let token = '';
    try {
      token = await getToken();
    } catch {
      // Handled below as a missing token.
    }
    if (!token) throw fail('auth', 'Sign in to Google again');

    const headers = { Authorization: `Bearer ${token}` };
    if (body) headers['Content-Type'] = 'application/json';
    let response;
    try {
      response = await fetch(url, { method, headers, cache: 'no-store', body: body && JSON.stringify(body) });
    } catch {
      throw fail('network', 'Could not reach Google');
    }
    if (!response.ok) throw await refused(response);
    try {
      return await response.json();
    } catch {
      throw fail('network', 'The answer from Google was incomplete');
    }
  }

  const sheetUrl = (rest) => `${SHEETS}/${encodeURIComponent(fileId)}${rest}`;

  async function readRanges(ranges, majorDimension) {
    const params = query([
      ...ranges.map((range) => ['ranges', range]),
      ['majorDimension', majorDimension],
      ['valueRenderOption', 'UNFORMATTED_VALUE'],
    ]);
    const { valueRanges } = await request('GET', sheetUrl(`/values:batchGet?${params}`));
    return valueRanges.map((range) => range.values ?? []);
  }

  // data: [{ range, values }]
  const writeRanges = (data) =>
    request('POST', sheetUrl('/values:batchUpdate'), { valueInputOption: 'RAW', data });

  const appendRows = (tab, values) =>
    request(
      'POST',
      sheetUrl(`/values/${encodeURIComponent(`${tab}!A1`)}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`),
      { values },
    );

  async function findFile() {
    let pageToken = '';
    do {
      const params = [
        ['q', FILE_QUERY], ['orderBy', 'createdTime'], ['pageSize', '10'], ['fields', 'nextPageToken,files(id)'],
      ];
      if (pageToken) params.push(['pageToken', pageToken]);
      const page = await request('GET', `${DRIVE}?${query(params)}`);
      if (page.files?.length) return page.files[0].id;
      pageToken = page.nextPageToken; // Drive may return an empty page before the one with the file
    } while (pageToken);
    return '';
  }

  // Drive search can lag behind a file made moments ago, so check the known file before making another.
  async function knownFileIsUsable() {
    if (!fileId) return false;
    try {
      const file = await request('GET', `${DRIVE}/${encodeURIComponent(fileId)}?fields=trashed`);
      return !file.trashed;
    } catch (error) {
      if (error.code === 'notfound') return false;
      throw error;
    }
  }

  async function openFile() {
    const found = await findFile();
    if (found) fileId = found;
    else if (!(await knownFileIsUsable())) fileId = (await request('POST', `${DRIVE}?fields=id`, NEW_FILE)).id;

    const { sheets = [] } = await request('GET', sheetUrl(`?${query([['fields', 'sheets.properties.title']])}`));
    const titles = sheets.map((sheet) => sheet.properties.title);
    const missing = ALL_TABS.filter((tab) => !titles.includes(tab));
    if (missing.length) {
      await request('POST', sheetUrl(':batchUpdate'), {
        requests: missing.map((title) => ({ addSheet: { properties: { title } } })),
      });
    }
  }

  // Header updates for tabs without a complete header. Stops if row 1 holds something else,
  // because columns in another order would be read and written wrongly.
  function missingHeaders(tables) {
    const updates = [];
    ALL_TABS.forEach((tab, i) => {
      const header = (tables[i][0] ?? []).map(text);
      const columns = TABS[tab];
      if (header.some((cell, c) => cell && cell.toLowerCase() !== columns[c].toLowerCase())) {
        throw fail('unknown', `Row 1 of the tab ${tab} must be: ${columns.join(', ')}`);
      }
      if (columns.some((_, c) => !header[c])) {
        updates.push({ range: `${tab}!A1:${lastColumn(tab)}1`, values: [columns] });
      }
    });
    return updates;
  }

  // The last row of an id wins, even if that row is deleted. Rows without an id stay apart,
  // keyed by their position (a number, so it cannot clash with an id).
  function parseRows(tab, rows) {
    const byId = new Map(rows.slice(1).map((row, i) => [text(row[0]) || i, row]));
    const latest = [...byId.values()];
    return {
      rows: latest.map((row) => fromRow(tab, row)).filter(Boolean),
      skipped: latest.filter((row) => isSkipped(tab, row)).length,
    };
  }

  async function read() {
    ready = false;
    await openFile();
    const tables = await readRanges(ALL_TABS.map((tab) => `${tab}!A:${lastColumn(tab)}`), 'ROWS');
    const headers = missingHeaders(tables);
    if (headers.length) await writeRanges(headers);
    ready = true;

    const data = emptyData();
    ALL_TABS.forEach((tab, i) => {
      const { rows, skipped } = parseRows(tab, tables[i]);
      data.skipped += skipped;
      if (tab !== 'Settings') data[KEYS[tab]] = rows;
      else for (const { id, value } of rows) data.settings[id] = value;
    });
    return data;
  }

  // Reads column A now and returns a lookup from id to row number (0 if absent).
  async function rowFinder(tab) {
    if (!ready) await read();
    const [columns] = await readRanges([`${tab}!A:A`], 'COLUMNS');
    const ids = (columns[0] ?? []).map(text);
    return (id) => {
      const index = text(id) ? ids.lastIndexOf(text(id)) : 0;
      return index > 0 ? index + 1 : 0; // index 0 is the header
    };
  }

  async function writeRows(tab, objects) {
    const rowOf = await rowFinder(tab);
    const updates = [];
    const added = [];
    for (const object of objects) {
      const row = rowOf(object.id);
      const values = toRow(tab, object);
      if (row) updates.push({ range: `${tab}!A${row}:${lastColumn(tab)}${row}`, values: [values] });
      else added.push(values);
    }
    if (updates.length) await writeRanges(updates);
    if (added.length) await appendRows(tab, added);
  }

  function checkTab(tab) {
    if (!Object.hasOwn(KEYS, tab)) throw fail('unknown', `Unknown tab: ${tab}`);
  }

  return {
    async load() {
      return inOrder(read);
    },

    async save(tab, obj) {
      checkTab(tab);
      const row = {
        ...structuredClone(obj),
        id: obj.id || newId(),
        updatedAt: new Date().toISOString(),
        deleted: false,
      };
      await inOrder(() => writeRows(tab, [row]));
      return row;
    },

    // Soft delete: only the last two columns, updatedAt and deleted, change.
    async remove(tab, id) {
      checkTab(tab);
      await inOrder(async () => {
        const row = (await rowFinder(tab))(id);
        if (!row) throw fail('notfound', `No row ${id} in ${tab}`);
        const first = letter(TABS[tab].indexOf('updatedAt') + 1);
        await writeRanges([
          { range: `${tab}!${first}${row}:${lastColumn(tab)}${row}`, values: [[new Date().toISOString(), true]] },
        ]);
      });
    },

    async saveSettings(partial) {
      const updatedAt = new Date().toISOString();
      const rows = Object.keys(emptyData().settings)
        .filter((id) => partial[id] !== undefined)
        .map((id) => ({ id, value: partial[id], updatedAt, deleted: false }));
      if (rows.length) await inOrder(() => writeRows('Settings', rows));
    },

    // Link to the spreadsheet; empty until the first load.
    url() {
      return fileId && `https://docs.google.com/spreadsheets/d/${encodeURIComponent(fileId)}/edit`;
    },
  };
}
