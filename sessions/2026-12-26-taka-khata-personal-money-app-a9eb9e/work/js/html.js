// html`...` escapes every interpolated value. Only nested html`` results, arrays of
// them and raw() pass through. Always put attribute values inside quotes.
// null, undefined and false render as nothing (for aria-pressed etc. pass String(flag)).
// The result is an object: use String(result) or element.innerHTML = result.
// Never join results with + or .join(); interpolate the array itself.

class Html {
  constructor(value) { this.value = value; }
  toString() { return this.value; }
}

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escape = (value) => String(value).replace(/[&<>"']/g, (c) => ESCAPES[c]);

function render(value) {
  if (value instanceof Html) return value.value;
  if (Array.isArray(value)) return value.map(render).join('');
  if (value === null || value === undefined || value === false) return '';
  return escape(value);
}

export function html(strings, ...values) {
  return new Html(strings.reduce((out, part, i) => out + render(values[i - 1]) + part));
}

// Only for the fixed icon markup below. Never pass user text.
export const raw = (markup) => new Html(String(markup));

const ICONS = {
  home: '<path d="M4 11 12 4l8 7M6 10v10h12V10"/>',
  ledger: '<path d="M6 3h12v18H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM4 19a2 2 0 0 1 2-2h12M9 8h6"/>',
  add: '<path d="M12 5v14M5 12h14"/>',
  dues: '<path d="M4 8h14l-4-4M20 16H6l4 4"/>',
  report: '<path d="M5 20v-7M12 20V4M19 20v-11M3 20h18"/>',
  settings: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
  edit: '<path d="m4 20 4-1L19 8l-3-3L5 16zM14 7l3 3"/>',
  delete: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/>',
  repay: '<path d="m9 7-5 5 5 5M4 12h11a5 5 0 0 1 5 5v1"/>',
  check: '<path d="m5 12 5 5 9-10"/>',
  alert: '<path d="M12 4 2 20h20zM12 10v4M12 17v.5"/>',
  prev: '<path d="m14 6-6 6 6 6"/>',
  next: '<path d="m10 6 6 6-6 6"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  external: '<path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6"/>',
  income: '<path d="M12 4v14M6 12l6 6 6-6"/>',
  expense: '<path d="M12 20V6M6 12l6-6 6 6"/>',
  savings: '<path d="M7 4h10M8 4v3l-2 3v10h12V10l-2-3V4M9 14h6"/>',
  sign_out: '<path d="M10 4H5v16h5M9 12h11M16 8l4 4-4 4"/>',
  reload: '<path d="M19 12a7 7 0 1 1-2-5l3 3M20 4v6h-6"/>',
};

// icon(name) -> decorative SVG; put the words next to it or an aria-label on the button.
export function icon(name) {
  return raw(`<svg class="icon" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${Object.hasOwn(ICONS, name) ? ICONS[name] : ''}</svg>`);
}
