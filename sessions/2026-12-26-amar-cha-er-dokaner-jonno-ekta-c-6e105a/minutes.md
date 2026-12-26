# Amar cha-er dokaner jonno ekta choto one-page website banao: menu te 4 ta cha da

## Round 1

### MD briefs the CEO

**CEO:** MD, apnar cha-er dokaner jonno ek page er site banabo, Bangla menu te char cha dam shoho, ek button e total dam, mobile e sundor dekhabe. Ek senior engineer banabe, tarpor QA ar security review hobe.

**Goal:** Deliver a Bangla, mobile-first one-page site for the cha shop with 4 priced items and one button that shows the total dam.

- Bangla text throughout
- 4 cha items with dam on the menu
- One button shows total dam
- Mobile-friendly responsive layout

### CEO builds the team

### Internal meeting

**Nusrat:** Menu te char cha: masala 15, doodh 25, lebu 20, kalo 10 taka, Bangla lekha. Naam ar dam ekta data list e thakuk, jate menu ar total button same source theke ashe.

**Tanvir:** BA-r point thik. Ami index.html, styles.css, script.js likhbo; menu ar total ek array theke render hobe, tai dam bodlale button o thik thakbe. Kono external library ba CDN chara offline cholbe.

**Farhana:** SWE offline bolechhe, tai ami 360px mobile e horizontal scroll, button tap size ar Bangla text readable kina check korbo; button chaple total thik dakhe kina.

**Imran:** QA-r mobile test er sathe ami dekbo kono external script ba CDN nei kina, karon setai main risk; ekta CSP meta tag diye static page aro safe hobe.

**Rafiq:** Sobai ekmat, scope chhoto rakhbo: ek page, char cha, ek total button, Bangla, mobile-first. Cart, order form ba payment ei round e na, ek delivery te finished product.

**CEO:** Team ekmat: ek jon SWE full page banabe, char cha ar ek total button, Bangla, mobile-first, bina external library. Designer/dev lagbe na karon parallel kaj nei. Board e ekta task, tarpor QA ar security review.

### Project Manager puts up the board

### Team at work

**Tanvir:** তিনটি ফাইল বানালাম: index.html (বাংলা হেডার, মেনু, মোট বাটন, CSP), styles.css (মোবাইল-ফার্স্ট, ৫২px বাটন), script.js (এক ITEMS অ্যারো থেকে মেনু ও ৭০ টাকার মোট)। এখনো চালিয়ে দেখা হয়নি।

### QA and security check the work

**Farhana:** Read index.html, script.js and styles.css. R1-T1 passes: menu and total come from one ITEMS list (15+25+20+10=৭০), CSP blocks external loads, and all output goes through textContent. Could not open or run the page here.

### CEO reports to the MD

**CEO:** The cha-er dokan page is ready: open index.html in a browser from the work folder. It shows the shop name, four cha items with Bangla prices, and the total button shows ৭০ টাকা. Security looks clean: no injection surface, no secrets, no third-party code, and the CSP blocks outside loads. I judged only by reading; nothing was opened, rendered, or tested at 360px, offline, or in any browser.

## Round 2

### MD briefs the CEO

**CEO:** README.md Banglish e lekha hoyeche: file list, kivabe khulben, ar dam bodlanor niyom. Ekjon developer likhbe, punoray notun manush lagbe na. Kaj sesh hole apnake pathiye dibo.

**Goal:** Ekta chhoto Banglish README.md banao jekhane project er file list, khola upay ar dam bodlanor niyom spashto thake.

- File list: index.html, styles.css, script.js
- Kivabe khulben: index.html browser e double-click
- Dam bodlanor niyom ar save-refresh kore total dekha
- Sadharon Banglish, chhoto o scannable

### CEO builds the team

### Internal meeting

**Nusrat:** Dui dik theke manush ase: dokandar dam bodlabe, customer khulbe. Tai README e sadharon Banglish hobe, jargon chara, ar tin proshner uttor: ki file, kivabe khulbo, dam kothay.

**Tanvir:** Dam gulo index.html e lekha, total script.js e hisheb hoy. Tai README e boli dam index.html e bodlan, save kore page refresh korle notun total dekhabe.

**Farhana:** Verify kora sahaj: price bodle save koro, page refresh koro, button chapo, notun total ashe kina dekho. Ei step ta README e ek line e thakle MD nije check korte parben.

**Imran:** README e kono password, link ba third-party code thaka uchit na. Sudhu file name ar niyom, tai safe — tao dhora chhoto rakho.

**Rafiq:** Ek page, chhoto, scannable. Beshi kichu na: file list, khola, dam. Ekjon developer likhlei hobe, notun hire lage na.

**CEO:** Ek tai task: swe1 likhbe README.md, level light. Dam bodlanor niyom index.html ar script.js duitai dekhe likhbe jate bhul instruction na jay. Sesh e save, refresh ar total button chapar verify step thakbe.

### Project Manager puts up the board

### Team at work

**Tanvir:** README.md banano hoyeche, 34 line, Banglish e. File list, khola, dam bodlanor step (save, refresh, total button verify) ache. Dam `index.html` e na, `script.js` er `ITEMS` e — tai instruction oi moto dewa. Kono external link/password/third-party code nei. Run kora hoyni.

### QA and security check the work

**Farhana:** R2-T1 pass ar secure. README Banglish e ache, tin tai file listed, browser e khola ar dam bodlanor step (save, refresh, total button verify) ache. Kono external link, password ba third-party code nei.

### CEO reports to the MD

**CEO:** README.md toiri, Banglish e ache; file list, khola ar dam bodlanor step (save, refresh, total button check) thik ache. Kono external link, password ba third-party code nei. index.html browser e khulo. Ami kichhu run korte parini, tai browser e dekhe nitum: menu ar total button kaj korche kina.

## Board

- [x] R1-T1 Build cha-er dokan one-page site (Tanvir, done) - focus: Bangla text throughout
- [x] R2-T1 Write Banglish README.md (Tanvir, done) - focus: File list: index.html, styles.css, script.js
