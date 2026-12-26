# Amar cha-er dokaner jonno ekta choto one-page website banao: menu te 4 ta cha da

## Round 1

### MD briefs the CEO

**CEO:** Bujhechi: cha-er dokaner one-page site — Bangla menu-te 4 ta cha dam shoho, ekta button-e total dam, ar mobile-e bhalo dekhabe. Team hire kore design, build, QA ar security check korabo, tarpor ready site apnar kache dibo.

**Goal:** Build a small, mobile-friendly Bangla one-page website for the tea shop that lists 4 teas with prices and shows the total price when a button is clicked.

- Bangla menu with 4 teas and prices
- Button click shows total price
- Mobile-friendly responsive layout
- Single one-page site

### CEO builds the team

### Internal meeting

**Nusrat:** MD er asol dorkar: Bangla one-page menu-te 4 ta cha dam shoho, button chaple total dam, ar mobile-e sundor dekhawa. Ekta jinis asprosta: total kivabe hobe — protita cha 1 cup dhore, naki customer quantity bachte parbe? Amar assumption: menu theke je cha select korben, protita 1 cup, button e sei total dekhabe. CEO-er plan thik ache.

**Mim:** Amar plan: ekta choto menu card layout — prottek cha-r naam, dam, ar +/- dia quantity, mobile-e ek column-e stack. Button-e chotle total dam boro kore dekhabe. Ekta warm cha-rong theme (maroon/cream), Bangla font Hind Siliguri use korbo. Nusrat-er quantity idea-ta nichchi — eta beshi user-friendly.

**Tanvir:** Duita file: index.html ar style.css — JS inline, zero dependency. 4 cha ekta Bangla array theke render hobe; default quantity 1, Mim-er +/- thakbe, button e total dekhabe. Risk: Hind Siliguri Google Fonts CDN block hole text fallback Bangla font e jabe.

**Sabbir:** Main security point: no inline JS if a strict CSP is ever added, and keep prices/quantities in one source so user input can't inject HTML. Tanvir's setup looks safe. Hind Siliguri from Google Fonts leaks visitor requests to Google—self-host it instead. Risk is low overall.

**Farzana:** Ami prothome total dam-er calculation test korbo — quantity × dam, +/- er edge case (0, beshi) shoho, karon eta-i MD er main dorkar. Tarpor 360px mobile-e layout check, ar Sabbir-er kotha mote inline JS na thakle CSP test pass hobe.

**Rafi:** Ami kaj ei bhabe bhag korbo: Tanvir age menu data ar total-er logic banabe, Mim mobile layout, Sabbir-er kotha mote font self-host korbo ar JS alada file-e rakhbo, Farzana sesh-e calculation ar 360px test korbe. Prothome total dam thik kora, tarpor design.

**CEO:** Siddhanto: menu-te 4 ta cha, Bangla naam ar dam; protitar default 1 cup, +/- diye quantity. Button e total = quantity × dam. Alada JS file, self-hosted Bangla font, inline JS nei. Age calculation ar 360px test, tarpor design. Kaj shuru hok.

### Project Manager writes the board

### Team at work

**Tanvir:** index.html ar script.js banalam: lang="bn", viewport, 4 ta cha card (নাম, ৳ দাম, +/- , quantity default 1, 0-er niche jay na), textContent, inline JS/CDN nei. style.css link ache, file ta T3-e banbe. Kichhui run kori ni, tai ekhono test hoyni.

**Tanvir:** script.js-e calculateTotal (pure function, teas array ar state theke jog, 0 quantity bad) ar updateTotal add korechi; #total-btn click-e textContent diye "মোট: ৳X" dekhay. index.html-e already #total-btn ar #total chhilo, tai change lage ni. Kichhui run kori ni, tai ekhono test hoyni.

**Mim:** style.css banalam t1/t2-r class/id use kore (.tea-card, .qty-btn, #total-btn, #total). 360px-e ek column, overflow-x hidden, 44px tap target, maroon/cream theme, Bangla font stack — kono @import/CDN/inline style nai. Kono browser-e run kori ni, tai test howa hoy nai.

**Tanvir:** index.html finalize korechi: meta description, theme-color, title ar Bangla heading-e dokaner naam placeholder ([দোকানের নাম]) add korechi; relative style.css link ar defer script.js link thik ache, kono inline script/style ba external dependency nei. script.js-e menu data ar total logic ek source-ei ache, duplicate nai, tai change lage ni. style.css-e hat di ni. Kichhui run kori ni, tai ekhono test hoyni.

## Board

- [ ] R1-T1 Create single page and 4-tea Bangla menu (Tanvir, review) - focus: Bangla menu with 4 teas and prices
- [ ] R1-T2 Show total price on button click (Tanvir, review) - focus: Button click shows total price
- [ ] R1-T3 Mobile-first responsive Bangla styling (Mim, review) - focus: Mobile-friendly responsive layout
- [ ] R1-T4 Finalize local-only single-page wiring (Tanvir, review) - focus: Single one-page site
