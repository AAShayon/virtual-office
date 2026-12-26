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

## Board

- [x] R1-T1 Date ar hisab er logic, test shoho (Rafiq, done) - focus: Hisab PRD section 3 ar 8.1 er shathe hubohu milbe, shob taka integer paisa
- [x] R1-T2 Schema, memory store ar demo data (Sadia, done) - focus: Schema, memory store ar demo data PRD er column ar function er nam mene cholbe
- [x] R1-T3 Google auth ar Sheets store, fake fetch test shoho (Sadia, done) - focus: Google auth ar Sheets storage nirapod, token shudhu Authorization header e
