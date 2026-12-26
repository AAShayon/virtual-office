# Taka Khata - personal money app

## Round 1

### MD briefs the CEO

**CEO:** Round 1 shuru korchi: shudhu logic ar data storage, kono screen na. Tinta kaj, duijon builder. Hisab ar schema eksathe cholbe; Google Sheets er kaj schema.js ready holei shuru hobe, karon seta oi file import kore. Sheshe apni node --test chaliye dekhben.

**Goal:** PRD onujayi Taka Khata r hisab logic ar data storage layer, test shoho, kono screen ba dependency chhara toiri kora.

- Hisab PRD section 3 ar 8.1 er shathe hubohu milbe, shob taka integer paisa
- Schema, memory store ar demo data PRD er column ar function er nam mene cholbe
- Google auth ar Sheets storage nirapod, token shudhu Authorization header e
- Kono dependency, screen, HTML, CSS ba README na; plain ES module ar node --test

### CEO builds the team

### Internal meeting

**Tanvir:** PRD final. Formula, column, file ar function er nam ekta o bodlabe na. Kothao osposhto lagle builder nije niyom banabe na, report e likhe janabe.

**Rafiq:** Tanvir er kotha thik. Shobcheye boro jhuki calc.js: rounding ar mash er shesh din. Ami age worked example er number test e boshabo, tarpor code likhbo.

**Sadia:** Sheets store schema.js er column order er upor daray. Tai age schema shesh korbo, tarpor Sheets dhorbo. Rafiq er file e haat dibo na, package.json o or.

**Mitu:** Sadia, memory store ar Sheets store er behavior ek hote hobe. Duplicate id, soft delete, missing tab, 401 ar network error er test e asol fol check korte hobe, shudhu call hoyeche kina na.

**Imran:** Mitu r 401 case e jog kori: token URL, error message, log ba localStorage e jabe na. Test e protita request er URL o check korte hobe. CLIENT_ID khali thakbe.

**Nusrat:** Tinta kaj, duijon builder, file alada, tai songhorsho nei. Hisab ar schema eksathe shuru hobe, Sheets schema r pore. Screen er kono kaj ei round e dhukbe na.

**CEO:** Rafiq hisab korbe, Sadia age schema ar memory store, tarpor Google Sheets. PRD te osposhto kichu thakle builder report e janabe, nije bodlabe na. Token shudhu header e. Protyeke nijer test chaliye asol fol janabe.

### Project Manager puts up the board

### Team at work

**Sadia:** schema, memory-store, demo-data, duita test likhechi; run hoyni. dates.js, calc.js lagbe. PRD osposhto: updatedAt format (ISO dhorechi), deposit/withdraw category (check kori na), khali dueDate (allow korechi).

**Rafiq:** Kaj shesh, kintu ekhono run kora hoyni, amar command chalanor upay nei. package.json, js/dates.js, js/calc.js ar duita test file banalam. Worked example er shob number test e ache. Cholate hobe: node --test test/dates.test.js test/calc.test.js

PRD te ja osposhto, rule bodlaini:
- 8.1: Dhaka 23:59 e UTC te shob shomoy eki tarikh, alada hoy shudhu 00:01 e. Duitai test korechi.
- paceDaily er rounding lekha nei. Nearest paisa dhorechi.
- limitWithoutGoal e shudhu "floor" lekha. Whole taka dhorechi.
- salaryFrom ba goalFrom khali thakle ki hobe lekha nei. Shob mash e count korechi.
- Bhobishsher tarikh er deposit ar dhar dewa ekhoni count hoy, withdrawal hoy na. Bhobishsher borrowed taka ashar age reserve o hoy na.
- savingsBalance e "all deposits" hubohu rekhechi, tai startDate er ager depos
[cut]

**Sadia:** Google auth, Sheets store, config ar duita test file likhechi. Kono test run hoyni. js/dates.js ar js/calc.js o lagbe. Token shudhu Authorization header e.

PRD te osposhto:
- Bhul row chupchap bad pore, user jane na.
- Row 1 er header onnorokom hole ki hobe lekha nei; ami error dei.
- signOut e permission revoke hobe kina lekha nei; ami shudhu token bhuli.

### QA and security check the work

**Mitu:** Code ar test pore dekhechi, kichu chalai nai. Tin tai criteria mile, exploit korar moto security durbolota pai nai. Test pass kora ekhono baki, MD nije chalaben. Asol Google account diye o test hoy nai.

### CEO reports to the MD

**CEO:** Round 1 er hisab, data storage ar Google Sheets er code ready. Age js/calc.js khulun, tarpor project folder e node --test chalan. Ami shudhu code ar test pore miliyechi, test chalai nai, tai pass korbe kina apni chaliye nishchit hoben. Asol Google sign-in ba asol Sheet diye kichu test hoy nai, shudhu nokol API er test lekha ache. Kono screen ekhono nai.

## Round 2

### MD briefs the CEO

**CEO:** Round 2 tin ta kaje bhag korlam. Designer age base ar style banabe, tarpor senior engineer ar developer eksathe forms, app ar screen banabe. Hisab er formula keu dhorbe na. Shesh hole apni phone ar desktop size e khule dekhben.

**Goal:** Taka Khata app er shob screen banano, jate demo mode e puro app browser e chole, hisab er formula na bodle.

- Demo mode e puro app shuru theke shesh porjonto cholbe
- docs/ROUND2.md er contract ar docs/PRD.md section 4, 6, 7, 8 hubohu mana
- Hisab er formula, column, file ar function er nam bodlabe na
- Phone ar desktop dui size ei porishkar dekhabe
- prepare() ar skipped shongshodhon test shoho

### CEO builds the team

### Internal meeting

**Nusrat:** Kaj 1 er export er upor baki duita kaj darabe. Tai designer age shesh korbe, tarpor Rafiq ar Sadia eksathe cholbe. Keu onner file dhorbe na.

**Tanvir:** Nusrat er shathe ekmot, kintu file bhag korlei hobe na. Protyek builder age docs/ROUND2.md ar PRD section 4, 6, 7, 8 puro porbe, nahole screen ar niyom milbe na.

**Farhana:** Tanvir er kotha mene html.js, i18n.js ar charts.js er export contract er nam ei rakhbo. Layout age phone er jonno, tarpor desktop.

**Rafiq:** Farhana er export thik thakle ami forms ar app jore debo. Jhuki holo prepare() ar skipped er bodol e purono test bhanga, tai notun test shoho puro node --test chalabo.

**Sadia:** Rafiq er app.js er jonno boshe thakbo na, contract dhore views.js likhbo. Shob songkhya calc.js theke nebo, views e notun kono hisab likhbo na.

**Mitu:** Sadia ar Rafiq alada likhle jorar jaygay bhul thakte pare. Je pore shesh korbe, she demo mode er protita screen ar form er import ar nam miliye dekhbe.

**Imran:** Form er lekha note ba nam shorashori HTML e boshle script dhukte pare. html.js e escape thakbe, forms ar views shetai use korbe. Token kothao save ba log hobe na.

**CEO:** Tin ta kaj, alada file e. Designer age, tarpor engineer ar developer eksathe. ROUND2.md er contract final. User er lekha shob text escape hobe. calc.js ar dates.js keu bodlabe na. Pore je shesh korbe she jora miliye dekhbe.

### Project Manager puts up the board

### Team at work

**Farhana:** Sat ta file banalam, ekhono run hoy nai. Contract e id, class, chart signature chilo na; ami thik korechi: index.html comment, app.css ar charts.js er upore lekha. Forms/views shegulo dekhe use korben.

**Sadia:** js/views.js-e sob screen likhechi; run kora hoyni. app.js nei, tai naam milano baki. Rafiq upor-er note dekhben, bisheshoto settings-save. calc.js-e na thakay duita chhoto hisab views-e: goal-eaten, due-paid.

### QA and security check the work

**Mitu:** R2-T1 ar R2-T3 pass, security te exploit korar moto kichu pai nai. Shudhu file pore bichar korechi, kichu chalai nai. js/app.js ar js/forms.js ekhono folder e nai, tai app ekhono khulbe na.

### CEO reports to the MD

**CEO:** Round 2 shesh hoyni, app ekhono cholbe na.

Ready: base, style, bhasha, chart ar aat ta screen er code.

Fail: Kaj 2 budget ($1) shesh hoye theme geche. js/forms.js ar js/app.js nei, prepare() ar skipped shongshodhon o baki. Tai index.html ekhon khule dekhar dorkar nei; Kaj 2 er por otai khulben.

Kono test ba browser e chalano hoyni, shudhu code pora hoyeche. Choto shomossha: goal chhara joma te "lokkho" lekhata thik na.

Kaj 2 chhoto bhage abar korte chai. Budget baraben?

## Round 3

### MD briefs the CEO

**CEO:** Round 3 e thik tin ta task: Sadia Task A, Rafiq Task B, tarpor Task C. A ar B eksathe cholbe. Budget $1, ager bar ei kaj $1 e atke giyechilo, tai jhuki ache. C shesh hole apni browser e chaliye dekhben.

**Goal:** docs/ROUND3.md er Task A, B ar C shesh kore Taka Khata app ke demo mode e browser e cholar moto kora.

- Thik tin ta task: A, B, C, ar kichu na
- docs/ROUND3.md er brief hubohu mana
- Budget choto: file ekbar pora, ekbar lekha
- A ar B eksathe, C shudhu B er por
- MD nije browser e app chaliye dekhte parben

### CEO builds the team

### Internal meeting

**Nusrat:** Ager bar ek boro kaj e budget shesh hoyechilo. Ebar tin bhag thik ache. A ar B alada file, eksathe choluk. C shudhu B er por.

**Tanvir:** Brief docs/ROUND3.md e ache, tai task e notun kore niyom likhbo na. Duita alada version hole builder bhul korbe. Hisab er formula ekdom bodlabe na.

**Rafiq:** Nusrat er sathe ekmot. forms.js age shesh hole app.js e ami or asol export dhore jora dibo, andaj e na. Kom file porle budget o bachbe.

**Sadia:** Ami shudhu Task A er file dhorbo, forms.js ba app.js chhobo na. Tahole Rafiq er sathe kono file niye dhakka lagbe na. Test o shathe likhbo.

**Farhana:** Screen ar style er code ager round e ready. Rafiq jeno ager class ar helper i byabohar kore, notun style na banay. Amar alada kaj lagbe na.

**Mitu:** Ager round e kono test chalano hoyni. Tai je ja chalabe shudhu tai report korbe. Na chalale shoja likhbe je chalano hoyni, MD jeno bhul na bojhen.

**Imran:** Form er lekha user er deya, tai screen e dekhanor age escape korte hobe. Google token shudhu Authorization header e thakbe, kothao save ba log hobe na.

**CEO:** Tin ta task i thakbe. Sadia Task A ar Rafiq Task B eksathe shuru korbe, Task C B er por. Protyeke shudhu nijer ongsho ar okhaner file porbe, ekbar porbe, ekbar likhbe. Ja chalano hoyni ta report e shoja lekha thakbe.

### Project Manager puts up the board

### Team at work

**Sadia:** Bodlechi: js/google-auth.js, js/schema.js, js/sheets-store.js, js/views.js (eaten line), ar charti test file. memory-store.js bodlano lageni; forms.js, app.js chhuini. Test chalano hoyni. calc.js-e unsavedGoal ache kina jachai korini.

**Rafiq:** js/forms.js banalam, onno file bodlaini. Export: openForm, confirmBox, readSetup. Run ba test kora hoyni. Onuman: tab nam Entries, Dues, Repayments, Fixed; notun lekhar id store/app dibe. Egulo schema-r sathe milano dorkar.

**Rafiq:** js/app.js banalam, onno file chhuini. Kichhui run ba test kora hoyni. MD server diye khule #demo-te dekhben: sign-in chhara Aj screen, lekha jog, bodlano, mocha. Google sign-in, Sheet-e save ar store-er notun id neowa jachai hoyni.

### QA and security check the work

**Mitu:** Tin ta task e pass, security teo exploit korar moto kichu pai nai. Shudhu code pore dekhechi, kichu chalai nai. Builder der report ar ager version amar kache nai, tai test er fol ar 'onno file bodlay nai' confirm korte pari nai.

### CEO reports to the MD

**CEO:** Taka Khata round 3 er code ready: choto shongshodhon, form ar app.js. Work folder e terminal khule python3 -m http.server 8000 chalan, tarpor browser e http://localhost:8000/#demo khulun. index.html e double-click korle app cholbe na. QA shudhu code pore dekheche; browser, Google sign-in ba automatic test chalay nai. Asol Google Sheet er jonno age app er guide dekhe Client ID boshate hobe.

## Round 4

### MD briefs the CEO

**CEO:** Round 4 e thik duita task dicchi: Farhana screen er shongshodhon korbe, Sadia README.md likhbe, duijon eksathe. Dujonei shudhu docs/ROUND4.md er nijer ongsho mene cholbe. Shesh hole apni browser e abar dekhe niben.

**Goal:** docs/ROUND4.md e lekha screen er shongshodhon shesh kora ar README.md toiri kora, onno kichu na bodle.

- docs/ROUND4.md er Task A er protita screen shongshodhon kora
- docs/ROUND4.md er Task B onujayi README.md lekha
- Nijer Task ongsho ar okhane lekha file chara onno file na pora, onno kichu na bodlano
- Duita task alada file e, eksathe cholbe

### CEO builds the team

### Internal meeting

**Nusrat:** Budget $1, ar Round 2 te budget shesh hoye kaj theme gechilo. Tai thik duita task, file ekbar pora, ekbar lekha.

**Tanvir:** Nusrat er shathe ekmot. MD nije app chaliye list likhechen, tai docs/ROUND4.md i shesh kotha. Nijer theke notun kichu jog kora jabe na.

**Farhana:** Ami Task A er protita point dhore shudhu oi jaygatuku thik korbo. Puro file notun kore likhbo na, jate cholonto screen na bhange.

**Rafiq:** Farhana, function er nam, export ar form er field er nam bodlaben na. Ogulo app.js, forms.js ar views.js er moddhe jora, bodlale app theme jabe.

**Sadia:** Ami shudhu README.md likhbo, tai Farhana r shathe file niye dhakka lagbe na. Task B te ja ache tar baire kono dabi likhbo na.

**Mitu:** Protita point er pashe kon file e ki bodleche ta report e chai. Test na chalale sheta shoja likhte hobe, pass bola jabe na.

**Imran:** README te asol Client ID, token ba email jeno na thake. Screen e user er lekha dekhanor shomoy ekhonkar escape kora bad deya jabe na.

**CEO:** Duita task, eksathe: Farhana Task A, Sadia Task B. Shudhu docs/ROUND4.md er nijer ongsho ar okhaner file. Chhoto edit, nam ar export oporibortito, README te kono gopon tothyo na. Ja chalano hoyni ta report e shoja bola hobe.

### Project Manager puts up the board

### Team at work

**Sadia:** I created README.md in the project root, covering each Task B point in ROUND4.md: a Banglish summary, demo link, privacy, local run, tests, client ID location, and one line per js/ file. I did not change any other file. Nothing is run or tested yet. The file is about 65 lines, not 40. The `npm test` wording and port 8000 are not checked against package.json.

**Farhana:** 1 views.js, i18n.js: main number
2 views.js: whole taka
3 views.js, app.css: demo line
4 app.css: sticky Save
5 views.js, app.css: welcome
6 demo-data.js: Bangla names
7 app.css: 8px

Test, browser, 360x740, light/dark chalai ni.

### QA and security check the work

**Mitu:** Code pore dekhechi, kichu chalaini. README pass. Task A er 7 ta point code e ache, kintu sticky Save bar er karone save fail korle error lekha screen er niche dhaka pore. CSS e chhoto ekta fix lagbe.

### Fixing what the checks found

**Farhana:** 1 views.js, i18n.js: main number
2 views.js: whole taka
3 views.js, app.css: demo line
4 app.css: sticky Save; ebar save error Save bar er thik upore
5 views.js, app.css: welcome
6 demo-data.js: Bangla names
7 app.css: 8px

Test, browser, 360x740, light/dark chalai ni.

### QA and security check the fixes

**Mitu:** I read the code; all 7 Task A points are there and I found no exploitable weakness. Nothing was run. I never saw Farhana's report, and with no diff, 'no other file changed' rests on file order only.

### CEO reports to the MD

**CEO:** Round 4 er screen er 7 ta shongshodhon code e ache. Dekhte work folder e python3 -m http.server chaliye browser e index.html#demo khulun. QA shudhu code pore dekheche: app, npm test, phone er 360x740 screen, light/dark kichui chalano hoyni. Mash e beshi khoroch hole warning er karone nicher shongkha gulo screen er baire jete pare, phone e dekhe nin. README.md ei QA te dekha hoyni.

## Board

- [x] R1-T1 Date ar hisab er logic, test shoho (Rafiq, done) - focus: Hisab PRD section 3 ar 8.1 er shathe hubohu milbe, shob taka integer paisa
- [x] R1-T2 Schema, memory store ar demo data (Sadia, done) - focus: Schema, memory store ar demo data PRD er column ar function er nam mene cholbe
- [x] R1-T3 Google auth ar Sheets store, fake fetch test shoho (Sadia, done) - focus: Google auth ar Sheets storage nirapod, token shudhu Authorization header e
- [x] R2-T1 App er base, style, bhasha ar chart (Farhana, done) - focus: Phone ar desktop dui size ei porishkar dekhabe
- [ ] R2-T2 Forms, app er control, prepare() ar skipped (Rafiq, failed) - focus: prepare() ar skipped shongshodhon test shoho
- [x] R2-T3 Shob screen er views (Sadia, done) - focus: Demo mode e puro app shuru theke shesh porjonto cholbe
- [x] R3-T1 Task A: choto shongshodhon, test shoho (Sadia, done) - focus: docs/ROUND3.md er brief hubohu mana
- [x] R3-T2 Task B: js/forms.js (Rafiq, done) - focus: Budget choto: file ekbar pora, ekbar lekha
- [x] R3-T3 Task C: js/app.js (Rafiq, done) - focus: MD nije browser e app chaliye dekhte parben
- [x] R4-T1 Task A: screen er shongshodhon (Farhana, done) - focus: docs/ROUND4.md er Task A er protita screen shongshodhon kora
- [x] R4-T2 Task B: README.md (Sadia, done) - focus: docs/ROUND4.md er Task B onujayi README.md lekha
