# Round 4: corrections from the MD's browser test

The app works. Fix only what is listed; do not redesign. Read only the files named.

## Task A (files: js/views.js functions welcome, limitCard, home, dueRow; js/i18n.js; css/app.css; js/demo-data.js)
1. **Main number.** When a month is overspent, the red card still says "আজ খরচ করতে পারবেন ৳১,৬৫১", which is false. The big number becomes what can still be spent today: `plan.shortfall > 0 ? 0 : Math.max(0, plan.leftToday)`, label "আজ আর খরচ করতে পারবেন" / "You can still spend today". The two small numbers below it: "আজকের লিমিট" / "Today's limit" (`plan.todayLimit`, and 0 when `plan.shortfall > 0`) and "আজ খরচ হয়েছে" (`plan.spentToday`). The warnings stay as they are.
2. **Whole taka for estimates.** `projectedSave` and `paceDaily` are shown rounded to whole taka (display only, calc.js stays).
3. **Demo notice** on Aj is too tall on a phone and pushes the limit down. Make it one quiet line: the text with a plain link-style button "ডেমো থেকে বের হোন", no grey box, touch height still 44px. Reduce the space between the title, the date and the card so that on a 360x740 phone the whole red card and the first row of stats are visible.
4. **Save button on phones.** In the add form the Save button is below the edge of a 360x740 screen. Make `.form-actions` in the dialog stick to the bottom (position: sticky, surface background, thin top line), so Save is always visible while the fields scroll under it. It must not cover the last field when scrolled to the end.
5. **Welcome** looks bare. Put the app's identity at the top: a red khata cover block like the one on Aj (same red, white thread stitch, square spine side, no gradient or shadow) with the name "টাকা খাতা" and the line `app.tagline`; language chips above it, the rest below. Both buttons must be visible at 360x740 without scrolling.
6. **Demo names in Bangla**, because the interface is Bangla by default: বাসা ভাড়া, ইন্টারনেট, বাড়িতে পাঠানো, রাকিব, নাদিয়া, শুভ, করিম স্টোর, and the notes (বেতন, ফ্রিল্যান্স কাজ, জমা, জমা থেকে তোলা). Amounts and dates stay the same.
7. **Dues**: 8px space between the progress text and the buttons under it.

Tests must stay valid (`test/memory-store.test.js` and others may look at demo data ids and amounts, not names). Light and dark both.

## Task B (file: README.md, about 40 lines)
Simple English with a short Banglish summary at the top. What the app does, demo link placeholder `https://aashayon.github.io/taka-khata/#demo`, privacy (data only in the user's own Google Sheet, scope `drive.file`, token in memory only, nothing financial in the repository), how to run locally (`python3 -m http.server`), `npm test`, one line per file in js/, and where the client ID goes (`js/config.js`, or the guide screen in the app). Read only docs/PRD.md sections 4 to 6. State nothing as tested.
