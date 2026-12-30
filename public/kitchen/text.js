// Every word on screen, in both languages.
const ar = {
  app: 'مطبخي', other: 'English', hello: 'ماذا نأكل اليوم؟', helloText: 'اقتراحات للأكل وقائمة تسوّق مشتركة.', google: 'الدخول بحساب Google', signFail: 'لم يكتمل الدخول. حاول مرة أخرى.',
  noAccess: 'هذا الحساب غير مضاف بعد', noAccessText: 'اطلب ممّن أرسل لك التطبيق أن يضيف هذا العنوان، ثم اضغط «حاول مجدداً»:', retry: 'حاول مجدداً', signOut: 'خروج', offline: 'لا يوجد إنترنت. كل ما تغيّره محفوظ وسيُرسل لاحقاً.', failed: 'تغيير واحد لم يُحفظ. حاول مرة أخرى.', needNet: 'هذا يحتاج إلى إنترنت. حاول مرة أخرى.',
  eat: 'الأكل', week: 'الأسبوع', list: 'التسوّق', breakfast: 'فطور', lunch: 'غداء', dinner: 'عشاء', quick: 'سريع', noMeat: 'بدون لحم', have: 'مما عندي', others: 'اقترح غيرها', all: 'كل الأكلات', addDish: 'أضف أكلة', none: 'لا توجد أكلات تناسب هذه الاختيارات.',
  today: 'اليوم', tomorrow: 'غداً', chosen: 'أكلة اليوم', cook: 'سنأكلها اليوم', missing: 'ناقص', haveAll: 'كل المكوّنات موجودة', addMissing: 'أضف الناقص إلى التسوّق', ingredients: 'المكوّنات', tapHave: 'اضغط على ما هو موجود في البيت.', inHome: 'موجود', edit: 'تعديل', close: 'إغلاق', planned: 'اخترنا {x}.', added: 'أُضيف إلى قائمة التسوّق: {n}', nothingToAdd: 'كل شيء موجود أو على القائمة.',
  choose: 'اختر', fill: 'اختر لي غداء الأسبوع', weekShop: 'أضف مكوّنات الأسبوع إلى التسوّق', filled: 'تم اختيار الغداء.', remove: 'إزالة', search: 'ابحث',
  addItem: 'ماذا ينقصنا؟', add: 'أضف', usual: 'المعتاد', empty: 'القائمة فارغة.', emptyText: 'اكتب ما ينقصكم، أو أضف مكوّنات من أي أكلة.', bought: 'اشتريناه', clear: 'انتهى التسوّق، احذف ما اشتريناه', qty: 'الكمية', qtyHint: 'مثلاً: ٢ كيلو', section: 'القسم', isUsual: 'نشتريه دائماً', save: 'حفظ', cancel: 'إلغاء', share: 'أرسل القائمة',
  dishName: 'اسم الأكلة', when: 'متى نأكلها؟', isQuick: 'سريعة التحضير', isMeat: 'فيها لحم أو دجاج أو سمك', addIng: 'أضف مكوّناً', needName: 'اكتب اسم الأكلة.', needMeal: 'اختر فطور أو غداء أو عشاء.', del: 'حذف الأكلة', sure: 'اضغط مرة أخرى للحذف', newDish: 'أكلة جديدة', editDish: 'تعديل الأكلة',
  settings: 'الإعدادات', avoid: 'أكل نتجنّبه', avoidText: 'لن نقترح أي أكلة فيها هذه المكوّنات.', people: 'من يستعمل التطبيق', peopleText: 'أضف عنوان Gmail. يرى صاحبه هذا التطبيق فقط.', gmail: 'عنوان Gmail', joined: 'دخل', waiting: 'لم يدخل بعد', badMail: 'اكتب عنواناً صحيحاً.', install: 'ثبّت التطبيق على الهاتف',
  s: { veg: 'خضار', fruit: 'فواكه', meat: 'لحوم وسمك', dairy: 'ألبان وبيض', bread: 'خبز', pantry: 'مونة', spice: 'بهارات', home: 'تنظيف', other: 'غير ذلك' },
};
const en = {
  app: 'Kitchen', other: 'العربية', hello: 'What shall we eat today?', helloText: 'Meal ideas and a shared shopping list.', google: 'Continue with Google', signFail: 'Sign in did not finish. Try again.',
  noAccess: 'This account is not added yet', noAccessText: 'Ask the person who sent you the app to add this address, then tap Try again:', retry: 'Try again', signOut: 'Sign out', offline: 'No internet. Your changes are saved and will be sent later.', failed: 'One change could not be saved. Try again.', needNet: 'This needs the internet. Try again.',
  eat: 'Eat', week: 'Week', list: 'Shopping', breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', quick: 'Quick', noMeat: 'No meat', have: 'What I have', others: 'Show others', all: 'All dishes', addDish: 'Add a dish', none: 'No dishes match these choices.',
  today: 'Today', tomorrow: 'Tomorrow', chosen: 'Chosen for today', cook: 'Eat this today', missing: 'Missing', haveAll: 'You have everything', addMissing: 'Add what is missing to shopping', ingredients: 'Ingredients', tapHave: 'Tap what you have at home.', inHome: 'At home', edit: 'Change', close: 'Close', planned: '{x} is chosen.', added: 'Added to shopping: {n}', nothingToAdd: 'Everything is at home or on the list.',
  choose: 'Choose', fill: 'Choose lunches for the week', weekShop: 'Add the week to shopping', filled: 'Lunches are chosen.', remove: 'Remove', search: 'Search',
  addItem: 'What do we need?', add: 'Add', usual: 'The usual', empty: 'The list is empty.', emptyText: 'Type what you need, or add ingredients from any dish.', bought: 'Bought', clear: 'Shopping done, remove what is bought', qty: 'Amount', qtyHint: 'For example: 2 kg', section: 'Section', isUsual: 'We always buy it', save: 'Save', cancel: 'Cancel', share: 'Send the list',
  dishName: 'Name of the dish', when: 'When do you eat it?', isQuick: 'Quick to make', isMeat: 'Has meat, chicken or fish', addIng: 'Add an ingredient', needName: 'Type the name of the dish.', needMeal: 'Choose breakfast, lunch or dinner.', del: 'Delete dish', sure: 'Tap again to delete', newDish: 'New dish', editDish: 'Change dish',
  settings: 'Settings', avoid: 'Foods to avoid', avoidText: 'Dishes with these are never suggested.', people: 'Who can use this app', peopleText: 'Add a Gmail address. That person sees this app only.', gmail: 'Gmail address', joined: 'Has signed in', waiting: 'Not signed in yet', badMail: 'Type a valid address.', install: 'Install on this phone',
  s: { veg: 'Vegetables', fruit: 'Fruit', meat: 'Meat and fish', dairy: 'Dairy and eggs', bread: 'Bread', pantry: 'Pantry', spice: 'Spices', home: 'Cleaning', other: 'Other' },
};
export let lang = (() => { try { return localStorage.getItem('kitchen.lang') || 'ar'; } catch { return 'ar'; } })();
export const setLang = l => { lang = l; localStorage.setItem('kitchen.lang', l); };
export const t = (k, v = {}) => (lang === 'ar' ? ar : en)[k].replace(/\{(\w)\}/g, (_, n) => v[n]);
export const section = k => (lang === 'ar' ? ar : en).s[k];
export const SECTIONS = Object.keys(en.s);
export const name = x => x ? (lang === 'ar' ? x.ar || x.en : x.en || x.ar) : '';
// "أ" and "ا", "ة" and "ه", accents and capitals are treated as the same when searching.
export const plain = s => s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f\u064b-\u065f\u0670\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/\s+/g, ' ').trim();
export const same = (x, text) => plain(x.ar) === plain(text) || plain(x.en) === plain(text);
export const finds = (x, text) => plain(x.ar + ' ' + x.en).includes(plain(text));
