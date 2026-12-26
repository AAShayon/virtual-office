// In-memory store with the same interface as the Sheets store (PRD section 6).
import { emptyData, newId } from './schema.js';

const KEYS = { Entries: 'entries', Dues: 'dues', Repayments: 'repayments', Fixed: 'fixed' };

function fail(code, message) {
  return Object.assign(new Error(message), { code });
}

export function createMemoryStore(initialData = emptyData()) {
  // One Map per tab: a repeated id keeps only the last row.
  const tables = {};
  for (const [tab, key] of Object.entries(KEYS)) {
    tables[tab] = new Map((initialData[key] ?? []).map((row) => [row.id, structuredClone(row)]));
  }
  const settings = { ...emptyData().settings, ...initialData.settings };

  function table(tab) {
    if (!Object.hasOwn(KEYS, tab)) throw fail('unknown', `Unknown tab: ${tab}`);
    return tables[tab];
  }

  return {
    async load() {
      const data = emptyData();
      for (const [tab, key] of Object.entries(KEYS)) {
        data[key] = structuredClone([...tables[tab].values()].filter((row) => !row.deleted));
      }
      data.settings = { ...settings };
      return data;
    },

    async save(tab, obj) {
      const rows = table(tab);
      const row = {
        ...structuredClone(obj),
        id: obj.id || newId(),
        updatedAt: new Date().toISOString(),
        deleted: false,
      };
      rows.set(row.id, row);
      return structuredClone(row);
    },

    // Soft delete: the row is kept and marked.
    async remove(tab, id) {
      const row = table(tab).get(id);
      if (!row) throw fail('notfound', `No row ${id} in ${tab}`);
      row.deleted = true;
      row.updatedAt = new Date().toISOString();
    },

    async saveSettings(partial) {
      for (const key of Object.keys(settings)) {
        if (partial[key] !== undefined) settings[key] = partial[key];
      }
    },
  };
}
