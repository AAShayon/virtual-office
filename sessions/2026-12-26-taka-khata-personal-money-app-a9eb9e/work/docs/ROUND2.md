Taka Khata app er round 2: shob screen. Hisab ar storage (js/dates, calc, schema, memory-store, demo-data, google-auth, sheets-store) already ache ar porikkhito; ogulo bodlabe na, shudhu import korbe.

docs/PRD.md er section 4, 6, 7, 8 final. Protyek builder age ogulo ar js/calc.js, js/schema.js er export gulo porbe.

Bhag (ei order e):
1. Designer: index.html, css/app.css, icon.svg, manifest.webmanifest (display: "browser"), js/html.js, js/charts.js, js/i18n.js.
   - js/html.js: html`...` tagged template, je protita value nije theke escape kore (nested html ar array chara), ar raw() shudhu icon er jonno. js/icons o eikhane: SVG icon(name).
   - js/i18n.js: t(key, vars), setLang('bn'|'en'), getLang(), money(paisa), num(n), dateLabel(iso), monthLabel('YYYY-MM'). Bangla bhasha Bangla horofe, Bangla shonkhay, 1,00,000 dhoroner comma, ৳. Bhasha shohoj, manush jebhabe bole. Views er dorkari shob key ei file e.
   - js/charts.js: dayBars, categoryBars, yearBars - SVG string dey, kono library na. Bar max 24px chowra, data-end e 4px gol, baseline e shoja; grid 1px; income blue #257de0 (dark #338ced), expense orange #f47230 (dark #e76624); duita series thakle legend; hover/focus/tap e tooltip; lekha series er rong e na. Rong CSS variable diye.
   - Look: PRD 7 er halkhata. Aj er limit card = laal kapor er khata molat, dhar diye shada shutar shelai (dashed line). Baki shob shanto, shada/neutral. Light ar dark, system font. Gradient, glass, emoji icon, boro shadow, protita jinish e card - egula na.
2. Senior engineer: js/forms.js (add/edit entry, due, repayment, fixed cost dialog; native <dialog>), js/app.js (state, hash route, store bachai, auth, error, language/theme, save er por shathe shathe notun hisab).
3. Developer: js/views.js (Welcome, setup, Aj, Khata, Dhar-baki, Report, Settings - shudhu data theke HTML string banay, event handle kore na; button e data-action, data-id).

Contract: views.js export kore welcome(state), setup(state), home(state), ledger(state), dues(state), report(state), settings(state), guide(state). state = { data, today, plan, lang, theme, demo, month, year, filter, reportMode, sheetUrl, clientId, email, busy }. app.js e ekta delegated click ar ekta submit listener; data-action nam gulo: nav, add, edit, delete, repay, pay-fixed, add-due, edit-due, add-fixed, edit-fixed, month-prev, month-next, year-prev, year-next, filter, report-mode, demo, sign-in, sign-out, show-guide, save-client-id, save-setup, set-lang, set-theme, reload.

Security: index.html e CSP meta: default-src 'none'; script-src 'self' https://accounts.google.com/gsi/client; style-src 'self' https://accounts.google.com/gsi/style; img-src 'self' data:; connect-src https://www.googleapis.com https://sheets.googleapis.com https://accounts.google.com/gsi/; frame-src https://accounts.google.com/gsi/; manifest-src 'self'; base-uri 'none'; form-action 'none'. Tai HTML e style="..." ar inline script cholbe na: width/height SVG attribute diye. Google script shudhu Sign-in chaple load hobe. localStorage e shudhu lang, theme, clientId, email hint. Page onno site er iframe e khulle kichu dekhabe na.
Sign-in popup khulte click er moddhei signIn() dakte hobe (kono await er age na). Token shesh hoye gele save er age dhore abar sign-in chaite hobe, form er lekha jeno haray na. Save cholakalin button bondho, jate duibar save na hoy. Delete er age jigges korbe.
Google setup guide (guide view) e link: https://console.cloud.google.com/projectcreate , https://console.cloud.google.com/apis/library/sheets.googleapis.com , https://console.cloud.google.com/apis/library/drive.googleapis.com , https://console.cloud.google.com/auth/overview , https://console.cloud.google.com/auth/audience (Publish app) , https://console.cloud.google.com/auth/clients (Web application, Authorized JavaScript origin = location.origin). Shohoj dhape.

360px e kichu bahire jabe na, 900px theke side bar ar dui column. Touch 44px. Keyboard ar screen reader e chole. Ami nije browser e khule dekhbo.

Round 1 er duita jinish Senior engineer thik korbe (test shoho):
a) js/google-auth.js: prepare() jog korbe, ja shudhu Google script age theke load kore. Prothom click e script load hote deri hole browser popup atke dey. app.js clientId thakle Welcome screen e prepare() dakbe.
b) js/schema.js: ochena category "other" hobe, row bad jabe na. Ar store load() er data te skipped: number thakbe, koyta row pora jay nai (deleted row gona hobe na). 0 er beshi hole Aj screen e shotorkota dekhabe, jate limit bhul mone na hoy.
