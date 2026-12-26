# Taka Khata

Banglish: Taka Khata ekta simple personal money app. Ei app din er kharcher limit dekhay, khoroch, dhar-baki ar fixed khoroch rakhe. Apnar data thake apnar nijer Google Sheet e.

Demo: https://aashayon.github.io/taka-khata/#demo

## What it does

Taka Khata is a small personal money app in Bangla and English.

- Shows how much you can spend today for the current month.
- Tracks income, expenses, deposits and withdrawals.
- Tracks dues: money you lent, money you borrowed, and purchases on credit (baki).
- Tracks fixed monthly costs and savings goals.
- Shows monthly and yearly reports.

## Privacy

- Your data is stored only in your own Google Sheet, named `Taka Khata`.
- The only Google scope is `https://www.googleapis.com/auth/drive.file`. The app can only see files it created.
- The access token is kept in a JavaScript variable in memory only. It is never saved to localStorage, sessionStorage, the URL or the console. After a reload you sign in again.
- localStorage holds only language, theme, client ID and an account email hint.
- Nothing financial is stored in this repository.

## Run locally

No build step and no dependencies. Plain ES modules.

```
python3 -m http.server
```

Then open http://localhost:8000 in your browser. The app works from a subfolder too, because all paths are relative.

## Tests

```
npm test
```

This runs `node --test` on the files in `test/`.

## Google client ID

The app needs a Google OAuth web client ID. It is public by design, so it is not a secret. Put your own client ID in `js/config.js`, or enter it on the guide screen in the app. Do not commit a real client ID or any personal email into this repository.

## Files in js/

- `dates.js`: date helpers (today in Dhaka time, month arithmetic, date checks).
- `calc.js`: money rules and reports. Pure functions, no `Date.now`.
- `schema.js`: sheet tab columns and row conversion.
- `memory-store.js`: in-memory store for demo and tests.
- `demo-data.js`: sample data for the last 12 months.
- `google-auth.js`: Google sign-in and token handling.
- `sheets-store.js`: reads and writes the Google Sheet.
- `i18n.js`: Bangla and English text.
- `html.js`: HTML escaping for every value shown.
- `charts.js`: chart drawing.
- `forms.js`: add and edit forms.
- `views.js`: screen rendering.
- `app.js`: app start and wiring.
- `config.js`: app settings, including the client ID.
