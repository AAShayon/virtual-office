# Round 3: three small, separate tasks

Each task lists the only files to read. Do not read others, do not redesign. Write each file once. js/views.js, js/html.js, js/i18n.js, js/charts.js, css/app.css and index.html are finished; use them as they are (the comment blocks at the top of js/views.js and inside index.html say what app.js must do). If a word is missing in js/i18n.js, use the closest existing key.

## Task A: small corrections (files: js/google-auth.js, js/schema.js, js/sheets-store.js, js/memory-store.js, js/views.js line `eaten`, and their tests)
1. google-auth: add `async prepare()`: loads the Google script if it is not there, swallows errors, never opens a window. `signIn()` must reach `requestAccessToken()` without any await when the script is already loaded, so the browser still counts it as the user's click.
2. schema.fromRow: an unknown income, expense or fixed-cost category becomes `other`; the row is kept.
3. `load()` data gets `skipped`: how many rows (after "last row of an id wins") are not deleted but could not be read. Rows with no cells filled do not count; a row with content but no id does. Export `isSkipped(tab, array)` from schema.js for it. memory-store returns 0. `emptyData()` has `skipped: 0`.
4. views.js: `eaten = Math.min(plan.shortfall, plan.unsavedGoal)`.
5. Add tests for 1 to 3; keep the existing tests valid.

## Task B: js/forms.js (read: js/html.js, the `form.`, `field.`, `common.`, `confirm.`, `error.` keys of js/i18n.js, js/calc.js exports, the comment block of js/views.js, and in css/app.css only the classes sheet, sheet-head, field, chips, form-actions, error-text, check)
Exports:
- `openForm(kind, { data, today, item, onSave })`, kind is `entry`, `due`, `repay`, `fixed` or `pay-fixed`. Draws the form in `#dialog`, calls `showModal()`. `item` is the object to edit (or the due to repay, or the fixed cost to pay); without it, a new one.
  - entry: type chips (expense first and preselected), amount focused, category chips for expense (food first) and income, no category for deposit and withdraw, date (default today, `max` = today), note. Editing keeps `id` and `fixedId`.
  - due: kind chips lent/borrowed/baki, person (required), amount, date (max today), due date (optional, not before date; for a new baki the last day of this month is prefilled), category for baki only, note. Amount may not go below what is already repaid.
  - repay: amount prefilled with the outstanding amount, "full" button, date (max today, not before the due's date), note; at most the outstanding amount.
  - fixed: name, amount, category chips, from month (default this month), until month (optional, not before from).
  - pay-fixed: amount prefilled with what is left, date; saves an `Entries` expense with `fixedId`, the fixed cost's category and its name as note.
- On submit: check, show each error under its field with `aria-invalid` and focus the first one. If valid, call `onSave(tab, obj)` **synchronously inside the submit handler, with no await before it**. While it runs the submit button is disabled and reads `common.saving`; a second submit is ignored, and Esc and Cancel do nothing. On success close the dialog. On failure keep the dialog and everything typed, and show `t('error.' + (error.code || 'unknown'))`.
- `confirmBox(message, onYes)`: same dialog, Cancel and a red Delete button. `onYes` is called and handled exactly like `onSave`.
- `readSetup(form, { data, today, fromSettings })` returns `{ error: { name, message } | null, settings, fixed }`. Money fields may be empty or 0 (= 0); anything else goes through `parseAmount`. First-time setup: `startDate = today`; `salaryFrom` is next month if `salaryReceived` is ticked, else this month; the same for `goalFrom` with `goalDone`; fixed rows with a name and an amount become `{ name, amount, category: 'bills', fromMonth, untilMonth: '' }` with next month if `fixedPaid` is ticked; a row with only one of the two is an error. From settings: `startDate` unchanged, `salaryFrom` and `goalFrom` from the fields, `fixed` empty.
- Focus returns to the button that opened the dialog. Chips are radio inputs or buttons with `aria-pressed`, all reachable by keyboard. No inline style or script. All text goes through html``.

## Task C: js/app.js (read: index.html, the comment block and the `data-action` names in js/views.js, the export lists in PRD section 6, and this file. Task B gives the forms contract, do not wait for the file)
- If `window.top !== window.self`, show nothing and stop.
- State and routes: hash `#home`, `#ledger`, `#dues`, `#report`, `#settings`, `#guide`, `#setup`, `#welcome`, and `#demo`, which opens demo mode directly. Without data only welcome and guide are reachable.
- One delegated click listener, one submit listener (both also cover repeated clicks while busy). `draw()` puts the view's string into `#view`, updates `aria-current`, `data-i18n` and `data-i18n-label` texts, `document.documentElement.lang` and the hidden states of `#topbar`, `#nav`, `#demo-badge`. On a change of screen, scroll to the top and focus `#view`; on a redraw of the same screen keep the scroll position.
- Client ID: `localStorage.clientId || CLIENT_ID` from config.js. When there is one and we are on Welcome, call `auth.prepare()`. Accept only `/^[\w-]+\.apps\.googleusercontent\.com$/`; after saving go to Welcome.
- sign-in: `auth.signIn()` first, synchronously in the click; then `store.load()`; then setup if `settings.startDate` is empty, else home. While loading show `common.loading`.
- After every sign-in fetch `https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)` with the Bearer token, for `email` and the hint in localStorage; ignore a failure.
- `change(work)`: the one way to write. If not in demo and `!auth.valid()`, call `auth.signIn()` synchronously first, then `work()`. After a successful save update `state.data` in memory (insert, replace or remove, also settings), recompute `plan` with `monthPlan(data, todayDhaka())`, redraw, toast. Do not reload the whole sheet after each save.
- delete: find which list holds the id. Deleting a due also removes its repayments, repayments first. Deleting a fixed cost keeps its past payments.
- save-setup: use `readSetup`; save the fixed costs first and `saveSettings` last, so that an interrupted setup starts again; on a retry do not save a fixed cost twice (keep the ids made in the first try).
- demo: `createMemoryStore(demoData(today))`. sign-out: forget token, data and email hint, back to Welcome.
- When the page becomes visible again: if the Dhaka date changed, recompute; if the data is older than 60 seconds, not in demo, the token is valid and no dialog is open, load again quietly.
- Errors outside a dialog go to `#banner` with the text for their code, cleared by the next success. localStorage may throw; the app must still work.
- Language and theme are kept in localStorage; without a saved theme follow the device.
- Nothing about money is ever written to localStorage, the URL or the console.
