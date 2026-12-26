// Words and number formats. t() returns plain text (html`` escapes it).
// Numbers passed in vars are localised; strings are inserted as they are.
// Key groups: type.<entry type>, cat.<category>, kind.<due kind>, error.<store code>.

let lang = 'bn';

export function setLang(next) { if (next === 'bn' || next === 'en') lang = next; }
export function getLang() { return lang; }

const digits = (s) => (lang === 'bn' ? s.replace(/\d/g, (d) => String.fromCharCode(0x09e6 + Number(d))) : s);
const group = (s) => s.replace(/\B(?=(\d\d)*\d{3}$)/g, ','); // 1,00,000

// Numbers under 10,000 get no comma, so years and counts read naturally.
export function num(n) {
  if (typeof n !== 'number') return digits(String(n ?? ''));
  const [whole, fraction] = String(Math.abs(n)).split('.');
  const text = (Math.abs(n) >= 10000 ? group(whole) : whole) + (fraction ? `.${fraction}` : '');
  return (n < 0 ? '-' : '') + digits(text);
}

export function money(paisa) {
  const value = Math.round(Math.abs(paisa || 0));
  const rest = value % 100;
  const text = group(String(Math.floor(value / 100))) + (rest ? `.${String(rest).padStart(2, '0')}` : '');
  return `${paisa < 0 && value ? '-' : ''}৳${digits(text)}`;
}

const MONTHS = {
  bn: ['জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন', 'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর'],
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
};

export function monthLabel(month) {
  const [y, m] = String(month ?? '').split('-');
  const name = MONTHS[lang][Number(m) - 1];
  return name ? `${name} ${digits(y)}` : '';
}

export function dateLabel(iso) {
  const [y, m, d] = String(iso ?? '').split('-');
  const name = MONTHS[lang][Number(m) - 1];
  return name && d ? `${digits(String(Number(d)))} ${name} ${digits(y)}` : '';
}

// key: [Bangla, English]
const WORDS = {
  'app.name': ['টাকা খাতা', 'Taka Khata'],
  'app.tagline': ['আজ কত খরচ করতে পারবেন, আর এই মাসে কত জমবে', 'What you can spend today and save this month'],
  'app.noscript': ['অ্যাপটি চালাতে JavaScript চালু করুন।', 'Turn on JavaScript to use the app.'],
  'nav.label': ['মূল মেনু', 'Main menu'],
  'nav.home': ['আজ', 'Today'],
  'nav.ledger': ['খাতা', 'Ledger'],
  'nav.add': ['লিখুন', 'Add'],
  'nav.dues': ['ধার-বাকি', 'Dues'],
  'nav.report': ['রিপোর্ট', 'Report'],
  'nav.settings': ['সেটিংস', 'Settings'],

  'demo.badge': ['ডেমো', 'Demo'],
  'demo.note': ['এগুলো নমুনা হিসাব। কিছুই জমা থাকবে না।', 'This is sample data. Nothing is kept.'],
  'demo.exit': ['ডেমো থেকে বের হোন', 'Leave demo'],

  'welcome.title': ['আপনার টাকার হালখাতা', 'Your money ledger'],
  'welcome.text': ['খরচ লিখে রাখুন। আজ কত খরচ করা যাবে, খাতা নিজেই বলে দেবে।', 'Note what you spend. The ledger tells you how much you can spend today.'],
  'welcome.point1': ['প্রতিদিনের খরচ, আয় আর জমা', 'Daily spending, income and savings'],
  'welcome.point2': ['কাকে ধার দিলেন, কার কাছে বাকি', 'Who owes you and whom you owe'],
  'welcome.point3': ['মাস আর বছরের হিসাব', 'Monthly and yearly reports'],
  'welcome.google': ['Google দিয়ে শুরু', 'Start with Google'],
  'welcome.demo': ['ডেমো দেখুন', 'Try the demo'],
  'welcome.privacy': ['হিসাব থাকে আপনার নিজের Google Sheet-এ।', 'Your data stays in your own Google Sheet.'],

  'common.save': ['রাখুন', 'Save'],
  'common.saving': ['রাখা হচ্ছে…', 'Saving…'],
  'common.cancel': ['বাতিল', 'Cancel'],
  'common.close': ['বন্ধ করুন', 'Close'],
  'common.edit': ['বদলান', 'Edit'],
  'common.delete': ['মুছুন', 'Delete'],
  'common.add': ['যোগ করুন', 'Add'],
  'common.back': ['ফিরে যান', 'Back'],
  'common.reload': ['আবার আনুন', 'Reload'],
  'common.loading': ['খাতা খোলা হচ্ছে…', 'Opening your ledger…'],
  'common.optional': ['না দিলেও চলবে', 'Optional'],
  'common.yes': ['হ্যাঁ', 'Yes'],
  'common.no': ['না', 'No'],
  'common.total': ['মোট', 'Total'],
  'common.today': ['আজ', 'Today'],
  'common.yesterday': ['গতকাল', 'Yesterday'],
  'common.prevMonth': ['আগের মাস', 'Previous month'],
  'common.nextMonth': ['পরের মাস', 'Next month'],
  'common.prevYear': ['আগের বছর', 'Previous year'],
  'common.nextYear': ['পরের বছর', 'Next year'],

  'field.type': ['কী লিখবেন', 'Type'],
  'field.kind': ['কী ধরনের', 'Kind'],
  'field.amount': ['কত টাকা', 'Amount'],
  'field.category': ['কিসের জন্য', 'Category'],
  'field.date': ['তারিখ', 'Date'],
  'field.note': ['নোট', 'Note'],
  'field.name': ['নাম', 'Name'],
  'field.person': ['কার সাথে', 'Person or shop'],
  'field.dueDate': ['কবের মধ্যে দিতে হবে', 'Due date'],
  'field.fromMonth': ['কোন মাস থেকে', 'From month'],
  'field.untilMonth': ['কোন মাস পর্যন্ত', 'Until month'],
  'field.untilHint': ['ফাঁকা রাখলে চলতে থাকবে', 'Leave empty to keep it going'],

  'type.expense': ['খরচ', 'Expense'],
  'type.income': ['আয়', 'Income'],
  'type.deposit': ['জমা রাখলাম', 'Saved'],
  'type.withdraw': ['জমা থেকে তুললাম', 'Took from savings'],

  'cat.food': ['খাবার', 'Food'],
  'cat.transport': ['যাতায়াত', 'Transport'],
  'cat.home': ['বাসা', 'Home'],
  'cat.bills': ['বিল', 'Bills'],
  'cat.mobile': ['মোবাইল', 'Mobile'],
  'cat.health': ['চিকিৎসা', 'Health'],
  'cat.family': ['পরিবার', 'Family'],
  'cat.education': ['পড়াশোনা', 'Education'],
  'cat.shopping': ['কেনাকাটা', 'Shopping'],
  'cat.fun': ['ঘোরাঘুরি', 'Fun'],
  'cat.other': ['অন্যান্য', 'Other'],
  'cat.salary': ['বেতন', 'Salary'],
  'cat.freelance': ['ফ্রিল্যান্স', 'Freelance'],
  'cat.baki': ['বাকি শোধ', 'Shop dues paid'],

  'kind.lent': ['ধার দিয়েছি', 'I lent'],
  'kind.borrowed': ['ধার নিয়েছি', 'I borrowed'],
  'kind.baki': ['বাকিতে কিনেছি', 'Bought on credit'],

  'setup.title': ['শুরুর হিসাব', 'Starting figures'],
  'setup.intro': ['যা জানা আছে দিন। সবই ফাঁকা রাখা যায়, পরে সেটিংস থেকে বদলানো যাবে।', 'Fill in what you know. Everything can be left empty and changed later in Settings.'],
  'setup.salary': ['মাসের বেতন', 'Monthly salary'],
  'setup.salaryReceived': ['এই মাসের বেতন কি পেয়ে গেছেন?', 'Have you received this month’s salary?'],
  'setup.openingCash': ['এখন হাতে কত আছে', 'Cash in hand now'],
  'setup.goal': ['মাসে কত জমাতে চান', 'Monthly savings goal'],
  'setup.goalDone': ['এই মাসের জমা কি হয়ে গেছে?', 'Have you already saved for this month?'],
  'setup.openingSavings': ['এ পর্যন্ত মোট জমা', 'Savings so far'],
  'setup.fixed': ['প্রতি মাসের বাঁধা খরচ', 'Monthly fixed costs'],
  'setup.fixedHint': ['যেমন বাসা ভাড়া, ইন্টারনেট', 'Such as rent or internet'],
  'setup.fixedPaid': ['এই মাসে দেওয়া হয়ে গেছে', 'Already paid this month'],
  'setup.addFixed': ['আরেকটা খরচ', 'Another cost'],
  'setup.start': ['খাতা শুরু করুন', 'Start the ledger'],

  'home.todayLimit': ['আজকের লিমিট', 'Today’s limit'],
  'home.spentToday': ['আজ খরচ হয়েছে', 'Spent today'],
  'home.leftToday': ['আজ আর খরচ করতে পারবেন', 'You can still spend today'],
  'home.overToday': ['আজ {amount} বেশি খরচ হয়েছে', 'Over today’s limit by {amount}'],
  'home.tomorrow': ['কালকের লিমিট', 'Tomorrow’s limit'],
  'home.lastDay': ['আজ মাসের শেষ দিন', 'Last day of the month'],
  'home.daysLeft': ['মাসের আর {days} দিন (আজসহ)', 'Days left, with today: {days}'],
  'home.canSave': ['আর খরচ না করলে জমবে', 'Savings if you spend no more'],
  'home.projected': ['এভাবে চললে মাস শেষে জমবে', 'Savings at this pace'],
  'home.pace': ['গড়ে দিনে খরচ {amount}', 'Average spend per day: {amount}'],
  'home.calc': ['হিসাবটা যেভাবে হলো', 'How this is worked out'],
  'home.salary': ['বেতন', 'Salary'],
  'home.cashIn': ['মোট হাতে আসা টাকা (বেতনসহ)', 'Total money in (with salary)'],
  'home.fixed': ['বাঁধা খরচ', 'Fixed costs'],
  'home.savings': ['জমার জন্য রাখা', 'Set aside for savings'],
  'home.lentOut': ['ধার দিয়েছেন', 'Lent out'],
  'home.paidBack': ['ধার ও বাকি শোধ', 'Repaid by you'],
  'home.dueReserve': ['এই মাসে দিতে হবে', 'Still to pay this month'],
  'home.pool': ['এই মাসে খরচের টাকা', 'Spending money this month'],
  'home.spentOther': ['আজকের আগে খরচ', 'Spent before today'],
  'home.remaining': ['এখন বাকি আছে', 'Remaining now'],
  'home.formula': ['({amount}) ÷ {days} দিন', '({amount}) ÷ {days} days'],
  'home.over': ['এই মাসের টাকা শেষ', 'This month’s money is used up'],
  'home.shortfall': ['{amount} কম পড়ছে', 'Short by {amount}'],
  'home.goalEaten': ['জমার লক্ষ্য থেকে {amount} চলে যাচ্ছে', '{amount} of your savings goal is used up'],
  'home.withoutGoal': ['এই মাসে না জমালে দিনে {amount} খরচ করা যাবে', 'Skip saving this month and you can spend {amount} a day'],
  'home.skipped': ['শিটের {n}টা সারি পড়া যায়নি, তাই লিমিট ভুল হতে পারে।', 'Sheet rows that could not be read: {n}. The limit may be wrong.'],
  'home.fixedTitle': ['এই মাসের বাঁধা খরচ', 'This month’s fixed costs'],
  'home.pay': ['দিলাম', 'Paid it'],
  'home.paid': ['দেওয়া হয়েছে', 'Paid'],
  'home.toPay': ['{amount} বাকি', '{amount} to pay'],
  'home.latest': ['শেষ লেখাগুলো', 'Latest entries'],
  'home.empty': ['এখনো কিছু লেখা হয়নি। + চেপে প্রথম খরচ লিখুন।', 'Nothing yet. Press + to add your first expense.'],

  'ledger.title': ['খাতা', 'Ledger'],
  'ledger.all': ['সব', 'All'],
  'ledger.filter': ['কোনগুলো দেখবেন', 'Show'],
  'ledger.empty': ['এই মাসে কিছু লেখা নেই।', 'No entries this month.'],
  'ledger.daySpent': ['খরচ {amount}', 'Spent {amount}'],

  'dues.title': ['ধার-বাকি', 'Dues'],
  'dues.receivable': ['আমি পাব', 'Owed to me'],
  'dues.payable': ['আমাকে দিতে হবে', 'I owe'],
  'dues.add': ['ধার বা বাকি লিখুন', 'Add a loan or credit'],
  'dues.due': ['{date}-এর মধ্যে', 'Due {date}'],
  'dues.noDate': ['তারিখ ঠিক করা নেই', 'No due date'],
  'dues.overdue': ['তারিখ পার হয়ে গেছে', 'Overdue'],
  'dues.repay': ['ফেরত', 'Repay'],
  'dues.left': ['{amount} বাকি', '{amount} left'],
  'dues.progress': ['{total}-এর মধ্যে {paid} শোধ', '{paid} of {total} repaid'],
  'dues.history': ['ফেরতের হিসাব', 'Repayments'],
  'dues.settled': ['পুরো শোধ', 'Settled'],
  'dues.empty': ['কোনো ধার বা বাকি নেই।', 'No loans or credit.'],

  'report.title': ['রিপোর্ট', 'Report'],
  'report.month': ['মাস', 'Month'],
  'report.year': ['বছর', 'Year'],
  'report.income': ['আয়', 'Income'],
  'report.expense': ['খরচ', 'Expense'],
  'report.saved': ['জমা', 'Saved'],
  'report.net': ['আয় থেকে খরচ বাদে', 'Income minus expense'],
  'report.balance': ['মোট জমা আছে', 'Savings balance'],
  'report.byCategory': ['কিসে কত খরচ', 'Spending by category'],
  'report.byDay': ['কোন দিন কত খরচ', 'Spending per day'],
  'report.byMonth': ['মাসে মাসে আয় আর খরচ', 'Income and expense by month'],
  'report.table': ['সংখ্যাগুলো', 'The numbers'],
  'report.empty': ['দেখানোর মতো কিছু নেই।', 'Nothing to show.'],

  'form.addEntry': ['নতুন হিসাব', 'New entry'],
  'form.editEntry': ['হিসাব বদলান', 'Edit entry'],
  'form.addDue': ['নতুন ধার বা বাকি', 'New loan or credit'],
  'form.editDue': ['ধার বা বাকি বদলান', 'Edit loan or credit'],
  'form.repay': ['ফেরত লিখুন', 'Record a repayment'],
  'form.addFixed': ['নতুন বাঁধা খরচ', 'New fixed cost'],
  'form.editFixed': ['বাঁধা খরচ বদলান', 'Edit fixed cost'],
  'form.payFixed': ['বাঁধা খরচ দিলাম', 'Pay fixed cost'],
  'form.full': ['পুরোটা', 'Full amount'],
  'form.required': ['এই ঘরটা পূরণ করুন।', 'Fill in this field.'],
  'form.badAmount': ['টাকার অঙ্কটা ঠিক করে লিখুন।', 'Enter a valid amount.'],
  'form.badDate': ['তারিখটা ঠিক নেই।', 'That date is not valid.'],
  'form.future': ['সামনের তারিখ দেওয়া যাবে না।', 'The date cannot be in the future.'],
  'form.tooMuch': ['সর্বোচ্চ {amount} দেওয়া যাবে।', 'At most {amount}.'],
  'form.belowRepaid': ['ইতিমধ্যে {amount} শোধ হয়েছে, তার কম হবে না।', '{amount} is already repaid; it cannot be less.'],
  'form.badMonths': ['শেষ মাস শুরুর মাসের আগে হতে পারে না।', 'The end month cannot be before the start month.'],

  'confirm.delete': ['এটা মুছে ফেলবেন?', 'Delete this?'],
  'confirm.deleteDue': ['এই ধার বা বাকি আর তার ফেরতগুলো মুছে ফেলবেন?', 'Delete this due and its repayments?'],
  'toast.saved': ['রাখা হয়েছে', 'Saved'],
  'toast.deleted': ['মুছে ফেলা হয়েছে', 'Deleted'],

  'settings.title': ['সেটিংস', 'Settings'],
  'settings.money': ['টাকার হিসাব', 'Money'],
  'settings.saveMoney': ['বদল রাখুন', 'Save changes'],
  'settings.startDate': ['হিসাব শুরু {date}', 'Ledger started {date}'],
  'settings.fixed': ['বাঁধা খরচ', 'Fixed costs'],
  'settings.noFixed': ['কোনো বাঁধা খরচ নেই।', 'No fixed costs.'],
  'settings.language': ['ভাষা', 'Language'],
  'settings.theme': ['রং', 'Theme'],
  'settings.light': ['আলো', 'Light'],
  'settings.dark': ['অন্ধকার', 'Dark'],
  'settings.sheet': ['Google Sheet খুলুন', 'Open the Google Sheet'],
  'settings.signOut': ['সাইন আউট', 'Sign out'],
  'settings.signIn': ['সাইন ইন', 'Sign in'],
  'settings.account': ['অ্যাকাউন্ট', 'Account'],
  'settings.guide': ['Google সেটআপের নিয়ম', 'Google setup guide'],

  'guide.title': ['Google-এর সাথে জোড়া লাগান', 'Connect to Google'],
  'guide.intro': ['একবারই করতে হবে। ধাপে ধাপে করুন।', 'You only do this once. Follow the steps.'],
  'guide.project': ['একটা নতুন project বানান।', 'Create a new project.'],
  'guide.sheets': ['Google Sheets API চালু (Enable) করুন।', 'Enable the Google Sheets API.'],
  'guide.drive': ['Google Drive API চালু (Enable) করুন।', 'Enable the Google Drive API.'],
  'guide.consent': ['অ্যাপের নাম আর আপনার ইমেইল দিন, Audience-এ External বাছুন।', 'Enter an app name and your email, and choose External as the audience.'],
  'guide.publish': ['Publish app চাপুন, নাহলে ৭ দিন পর অনুমতি শেষ হয়ে যাবে।', 'Press Publish app, or the permission ends after 7 days.'],
  'guide.client': ['Web application ধরনের client বানান। Authorized JavaScript origin-এ নিচের ঠিকানাটা দিন।', 'Create a Web application client. Use the address below as the Authorized JavaScript origin.'],
  'guide.paste': ['Client ID কপি করে এখানে বসান।', 'Copy the client ID and paste it here.'],
  'guide.open': ['পাতাটা খুলুন', 'Open the page'],
  'guide.clientId': ['Client ID', 'Client ID'],
  'guide.saveId': ['ID রাখুন', 'Save ID'],
  'guide.badId': ['Client ID ঠিক মনে হচ্ছে না।', 'That does not look like a client ID.'],

  'error.auth': ['আবার সাইন ইন করুন। আপনার লেখা হারাবে না।', 'Please sign in again. What you typed is kept.'],
  'error.network': ['ইন্টারনেট পাওয়া যাচ্ছে না। আবার চেষ্টা করুন।', 'No connection. Try again.'],
  'error.notfound': ['শিট বা লেখাটা পাওয়া যায়নি। আবার আনুন।', 'The sheet or entry was not found. Reload.'],
  'error.quota': ['Google একটু থামতে বলছে। এক মিনিট পরে চেষ্টা করুন।', 'Google asks us to slow down. Try again in a minute.'],
  'error.unknown': ['কিছু একটা গোলমাল হয়েছে। আবার চেষ্টা করুন।', 'Something went wrong. Try again.'],
};

export function t(key, vars = {}) {
  if (!Object.hasOwn(WORDS, key)) return key;
  return WORDS[key][lang === 'bn' ? 0 : 1].replace(/\{(\w+)\}/g, (match, name) => {
    if (!Object.hasOwn(vars, name)) return match;
    return typeof vars[name] === 'number' ? num(vars[name]) : String(vars[name]);
  });
}
