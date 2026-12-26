# Taka Khata: PRD

Personal money app. Mobile first, Bangla and English, ৳. Static site on GitHub Pages, data in the user's own Google Sheet.

## 1. Problem and user

One user in Dhaka with a monthly salary and irregular freelance income. Money goes to daily spending, bills, lending, borrowing, shop dues and savings, and no single place answers: **"Aj koto khoroch korte parbo, ar ei mash e koto jomate parbo?"**

Success: an expense is saved in under 10 seconds, and the daily limit on the first screen is always explained by numbers the user can check.

## 2. Scope

In: expenses, income (salary, freelance, other), savings deposits and withdrawals, money lent, money borrowed, shop dues (baki), partial repayments, monthly fixed costs, savings goal, daily limit, month and year reports, Google sign-in, Google Sheets storage, demo mode, Bangla/English, light/dark.

Out of v1: bank or bKash sync, several currencies, shared accounts, offline entry, receipts, reminders, investment advice, carrying one month's leftover into the next automatically.

Never assumed: salary, fixed costs, goal and opening balance start empty and are asked for on first use.

## 3. Money rules

All amounts are held as integer **paisa** in code (1 taka = 100). "Today" and the month always come from the timezone **Asia/Dhaka**, never the device's.

### 3.1 Daily limit (current month)

```
D          = days in this month
daysLeft   = D - today + 1                      (today counts)
salary     = max(expected salary, salary received this month)     expected counts only from settings.salaryFrom
cashIn     = opening cash (only in the start month) + salary + freelance and other income received
             + borrowed cash received + repayments received on money I lent
fixed      = for each fixed cost active this month: max(planned, paid this month), plus payments for removed fixed costs
savings    = max(goal, deposits this month) - withdrawals this month     goal counts only from settings.goalFrom
lentOut    = money I lent this month
paidBack   = repayments I made this month (on borrowed money and on baki)
dueReserve = what I still owe on dues whose due date is on or before this month's last day (overdue included)

pool           = cashIn - fixed - savings - lentOut - paidBack - dueReserve
spentOther     = everyday expenses this month, except today's
spentToday     = everyday expenses today
todayLimit     = max(0, floor to whole taka((pool - spentOther) / daysLeft))
leftToday      = todayLimit - spentToday                      (may be negative)
remaining      = pool - spentOther - spentToday               (may be negative)
tomorrowLimit  = max(0, floor to whole taka(remaining / (daysLeft - 1)))   null on the last day
```

"Everyday" expenses are expenses with no `fixedId`.

Choices:
- Freelance counts only once received, because it is irregular. Money lent out counts only once it comes back.
- Borrowed money is cash, so it raises the limit; a due date in this month reserves it again. The two cancel out unless it is repaid later.
- Baki is a purchase without cash. It lowers the limit when its due date falls in this month, and becomes an expense when it is paid.
- Entries dated before `settings.startDate` never move cash; they exist only as records (for example an old loan). `opening cash` already includes them.
- Cash in and repayments dated in the future do not count yet. Expenses dated in the future do count.

### 3.2 How much can be saved

```
canSave       = savings + remaining               if nothing more is spent this month
paceDaily     = (spentOther before today + spentToday) / days elapsed since max(1st, startDate), today included
projectedSave = canSave - paceDaily * (daysLeft - 1)
```

### 3.3 Overspending

`remaining < 0` means the month is over. The limit is 0 (never negative), `shortfall = -remaining`, and the app shows:
- how much of the savings goal the shortfall eats;
- `limitWithoutGoal = max(0, floor((remaining + unsavedGoal) / daysLeft))`, with `unsavedGoal = max(0, goal - deposits)`: what could be spent per day if the goal is dropped this month.

Nothing is carried over. If savings or a loan covered the gap, the user records a withdrawal or a borrowing.

### 3.4 Worked example (this is also a test)

11 December, 31 days, 21 days left. Salary 40,000, freelance received 8,000, fixed 18,000, goal 6,000, lent 2,000, borrowed earlier and due 25 December 3,000, spent before today 8,500.

```
pool       = 48,000 - 18,000 - 6,000 - 2,000 - 0 - 3,000 = 19,000
todayLimit = (19,000 - 8,500) / 21 = 500
```

Spending 710 today: leftToday = -210, remaining = 9,790, tomorrowLimit = floor(9,790 / 20) = 489, canSave = 6,000 + 9,790 = 15,790.

### 3.5 Reports (what really happened, no expected values)

- income = income entries. expense = expense entries + baki repayments (category `baki`).
- saved = deposits - withdrawals. net = income - expense.
- Month: totals, expense by category, expense per day. Year: the same per month, plus totals.
- Savings balance = opening savings + all deposits - all withdrawals.
- Outstanding on a due = amount - its repayments, never below 0. A repayment cannot exceed the outstanding amount.

## 4. Google and security

| | Google sign-in + Sheets API from the browser (**chosen**) | Apps Script web app |
|---|---|---|
| Who can read data | Only the signed-in Google account, enforced by Google | "Execute as me" plus "anyone" makes a public URL that needs its own password check |
| Permission | `drive.file`: only files this app made. Google lists it as non-sensitive | Script runs with the owner's access |
| Secrets | None. A web client ID is public by design | URL or password would have to live in the page |
| From another site | Supported by the API | Redirects to script.googleusercontent.com; browser calls are awkward |
| Setup | One Cloud project, one client ID | Paste and deploy a script |

Rules:
- Only scope: `https://www.googleapis.com/auth/drive.file`. No client secret anywhere.
- The access token lives in a JavaScript variable only. A reload needs one tap to sign in again. Never in localStorage, sessionStorage, URL or console.
- No financial data in browser storage or in the repository. localStorage may hold only: language, theme, client ID, account email hint.
- Anyone else who signs in gets a sheet of their own, never this user's.
- Strict CSP in a meta tag, no inline script or style, no third-party code except `https://accounts.google.com/gsi/client`, loaded only when Google sign-in is used.
- Every value shown is HTML-escaped. Sheet writes use `RAW`, so text such as `=IMPORTXML(...)` never becomes a formula.
- Google OAuth app must be "In production": in "Testing" the permission ends after 7 days.

## 5. Sheet

One spreadsheet named `Taka Khata`, found again through Drive `appProperties` `{app: "taka-khata"}`. Row 1 is the header. Amounts are plain numbers in **taka**, dates are text `YYYY-MM-DD`. A deleted row gets `deleted = TRUE` and stays in the sheet, so nothing is lost by mistake.

| Tab | Columns, in this order |
|---|---|
| `Entries` | id, date, type, amount, category, note, fixedId, updatedAt, deleted |
| `Dues` | id, date, kind, person, amount, dueDate, category, note, updatedAt, deleted |
| `Repayments` | id, dueId, date, amount, note, updatedAt, deleted |
| `Fixed` | id, name, amount, category, fromMonth, untilMonth, updatedAt, deleted |
| `Settings` | id, value, updatedAt, deleted |

- Entry `type`: `expense`, `income`, `deposit`, `withdraw`.
- Income categories: `salary`, `freelance`, `other`. Expense categories: `food`, `transport`, `home`, `bills`, `mobile`, `health`, `family`, `education`, `shopping`, `fun`, `other`. (`baki` appears in reports only.)
- Due `kind`: `lent` (I gave, I get back), `borrowed` (cash I took), `baki` (bought, not paid).
- Fixed `fromMonth`/`untilMonth` are `YYYY-MM`, inclusive; `untilMonth` may be empty.
- Settings ids: `salary`, `salaryFrom`, `goal`, `goalFrom`, `startDate`, `openingCash`, `openingSavings`.

## 6. Code contract

Plain ES modules, **no dependencies, no build step**. Works from a subfolder, so all paths are relative. Tests use `node --test`.

```
index.html  css/app.css  icon.svg  manifest.webmanifest  package.json (type: module, test script)
js/dates.js js/calc.js js/schema.js js/memory-store.js js/demo-data.js js/google-auth.js js/sheets-store.js
js/i18n.js js/html.js js/charts.js js/forms.js js/views.js js/app.js js/config.js
test/*.test.js
```

In memory, `data` is:

```js
{ entries: [], dues: [], repayments: [], fixed: [],   // objects with the columns above; amount in paisa; no deleted rows
  settings: { salary, salaryFrom, goal, goalFrom, startDate, openingCash, openingSavings } }
  // money in paisa (0 if empty), months 'YYYY-MM', startDate 'YYYY-MM-DD' or ''
```

- `dates.js`: `todayDhaka(now = new Date()) -> 'YYYY-MM-DD'`, `daysInMonth('YYYY-MM')`, `lastDay('YYYY-MM') -> 'YYYY-MM-DD'`, `addMonths('YYYY-MM', n)`, `isDate(s)` (real calendar dates only), `serialToDate(n)` (Google Sheets serial number to ISO).
- `calc.js` (pure, no Date.now): `parseAmount(text) -> paisa or null` (accepts Bangla digits, commas, spaces, ৳, at most 2 decimals; rejects zero, negatives, junk and anything above 1,000,000,000 taka), `outstanding(due, repayments)`, `monthPlan(data, today)` returning every name in 3.1 to 3.3 (`salary, cashIn, fixed, savings, lentOut, paidBack, dueReserve, pool, spentOther, spentToday, daysLeft, todayLimit, leftToday, remaining, tomorrowLimit, canSave, paceDaily, projectedSave, shortfall, limitWithoutGoal, unsavedGoal`) plus `fixedItems: [{...fixed, paid, left}]`, `monthReport(data, 'YYYY-MM')` returning `{income, incomeBy, expense, byCategory, byDay, deposits, withdrawals, saved, net}` (`byDay` is an array, one number per day), `yearReport(data, year)` returning `{months: [12 monthReports with month], income, expense, saved, net}`, `dueTotals(data) -> {receivable, payable}`, `savingsBalance(data)`.
- `schema.js`: `TABS` (tab name to column list), `toRow(tab, obj) -> array` (paisa to taka), `fromRow(tab, array) -> obj or null` (null for deleted rows, rows with no id, or invalid rows; accepts a date that Sheets turned into a serial number; hand-typed amounts may be strings), `emptyData()`, `newId()` (crypto.randomUUID).
- Stores share one interface, and the UI knows nothing else about storage: `load() -> data`, `save(tab, obj) -> obj` (insert or update by id), `remove(tab, id)`, `saveSettings(partial)`. All async. They throw `Error` with a `code` of `auth`, `network`, `notfound`, `quota` or `unknown`.
- `memory-store.js`: `createMemoryStore(initialData)`. `demo-data.js`: `demoData(today)`, believable sample data for the last 12 months relative to `today`, deterministic (no Math.random), in which today's limit is above 0.
- `google-auth.js`: `createAuth({clientId, hint, loadScript?, now?})` with `signIn()`, `token()` (a valid token or throws code `auth`), `valid()`, `signOut()`. Uses `google.accounts.oauth2.initTokenClient` with `prompt: ''`, checks `hasGrantedAllScopes`, handles `error_callback`, treats the token as expired 60 s early.
- `sheets-store.js`: `createSheetsStore({getToken, fetch = globalThis.fetch})`. `load()` finds the file (`trashed = false`, oldest first) or creates it, adds missing tabs and headers, then reads all tabs with one `values:batchGet` and `UNFORMATTED_VALUE`. If an id occurs twice, the last row wins. `save` finds the row by reading column A again before updating, so a sheet edited elsewhere is never overwritten in the wrong row. Also `url()` for the spreadsheet link.

## 7. Screens

Navigation: bottom bar on phones, side bar from 900 px. **Aj**, **Khata**, **+** (add), **Dhar-baki**, **Report**; settings from the header.

1. **Welcome**: what the app does, "Google diye shuru", "Demo dekho". With no client ID configured, the Google button opens a setup guide with links and a field for the client ID.
2. **First-time setup**: salary, "ei masher salary ki peye gecho?", cash in hand now, savings goal, "ei masher joma ki hoye geche?", savings so far, fixed costs with "ei mash e deya hoye geche". Sets `startDate` to today and the From months to this or next month. All can be left empty.
3. **Aj**: what can still be spent today as the main number (`max(0, leftToday)`, and 0 when the month is over), with today's limit and spent today beside it; tomorrow's limit; days left; what can be saved; the calculation line by line; this month's fixed costs with a "Dilam" button; latest entries. Clear overspent state.
4. **Khata**: entries of a month, by day, filter by type, edit and delete.
5. **Dhar-baki**: what I will get and what I owe, each due with progress, due date, overdue mark, "Ferot" for partial or full repayment, repayment history.
6. **Report**: month and year, totals, category bars, spending per day, income against expense per month, table of the numbers.
7. **Add**: type, amount, category, date (default today, no future dates), note. Expense takes amount, category, save.
8. **Settings**: everything from setup, fixed costs, language, theme, sheet link, sign out.

Look: a Bangladeshi *halkhata*, the red cloth-bound shop ledger. The limit card on **Aj** is the red cover with a white thread stitch along the edge; everything else is quiet, neutral and white or near-black. The red is the brand only; over-limit and overdue always carry an icon and words. System fonts. No gradients, no emoji as icons, no glass effects.

## 8. Acceptance

1. All tests pass, including the worked example, 28/29/30/31-day months, the last day of a month, zero income, overspending, partial and full repayments, the start month, and 23:59/00:01 Dhaka time while UTC is on another date.
2. Demo mode works fully without Google, and changing an entry changes the limit at once.
3. At 360 px and 1280 px nothing overflows; touch targets are at least 44 px; it works by keyboard.
4. No secret, token or personal data in the repository.
5. With the user's client ID, sign-in creates the sheet, and an entry saved in the app is in the sheet and still there after a reload.
