/**
 * Delivery destinations and per-governorate shipping fees. Shared by the checkout form and the server,
 * so a governorate that is not listed here cannot be ordered to, and the fee shown at checkout is the
 * fee the server sends to `create_order_atomic` (which rejects the order if the client total differs).
 *
 * Fee tiers (owner instruction 2026-11-16):
 *  - 90 EGP:  Alexandria and Beheira (incl. Kafr El Dawwar)
 *  - 110 EGP: beyond Alexandria/Beheira up to and including Cairo (Delta, Qalyubia, Cairo, Giza)
 *  - 120 EGP: beyond Cairo (Canal, Matrouh, Upper Egypt, Red Sea, New Valley, Sinai) — owner confirmed 2026-11-16
 *
 * `cities`: dropdown at checkout. A city not in the list can be typed ("Other city"), so the server
 * accepts any city text once the governorate is valid; listed cities get their canonical spelling.
 */
export type DeliveryCity = { value: string; en: string; ar: string };
export type DeliveryGovernorate = {
  value: string;
  en: string;
  ar: string;
  /** EGP per order. */
  feeEgp: number;
  cities: DeliveryCity[];
};

/** cities: "English|Arabic;English|Arabic;..." (main cities/markaz; "Other city" covers the rest). */
const g = (value: string, en: string, ar: string, feeEgp: number, cities: string): DeliveryGovernorate => ({
  value,
  en,
  ar,
  feeEgp,
  cities: cities.split(';').map((pair) => {
    const [cityEn, cityAr] = pair.split('|');
    return { value: cityEn, en: cityEn, ar: cityAr };
  }),
});

export const DELIVERY_GOVERNORATES: DeliveryGovernorate[] = [
  g('alexandria', 'Alexandria', 'الإسكندرية', 90, 'Alexandria|الإسكندرية;Borg El Arab|برج العرب;New Borg El Arab|برج العرب الجديدة;El Amreya|العامرية;King Mariout|كينج مريوط'),
  g('beheira', 'Beheira', 'البحيرة', 90, 'Damanhour|دمنهور;Kafr El Dawwar|كفر الدوار;Rashid|رشيد;Edku|إدكو;Abu El Matamir|أبو المطامير;Abu Hummus|أبو حمص;Delengat|الدلنجات;Mahmoudiyah|المحمودية;Rahmaniyah|الرحمانية;Itay El Barud|إيتاي البارود;Hosh Issa|حوش عيسى;Shubrakhit|شبراخيت;Kom Hamada|كوم حمادة;Badr|بدر;Wadi El Natrun|وادي النطرون;El Nubariya|النوبارية'),

  g('matrouh', 'Matrouh', 'مطروح', 120, 'Marsa Matrouh|مرسى مطروح;El Hamam|الحمام;El Alamein|العلمين;El Dabaa|الضبعة;North Coast|الساحل الشمالي;Sidi Barrani|سيدي براني;El Salloum|السلوم;Siwa|سيوة'),
  g('kafr_el_sheikh', 'Kafr El Sheikh', 'كفر الشيخ', 110, 'Kafr El Sheikh|كفر الشيخ;Desouk|دسوق;Fuwwah|فوه;Metoubes|مطوبس;Baltim|بلطيم;Burullus|البرلس;Sidi Salem|سيدي سالم;Qallin|قلين;Biyala|بيلا;El Hamool|الحامول;El Reyad|الرياض'),
  g('gharbia', 'Gharbia', 'الغربية', 110, 'Tanta|طنطا;El Mahalla El Kubra|المحلة الكبرى;Kafr El Zayat|كفر الزيات;Zefta|زفتى;El Santa|السنطة;Samannoud|سمنود;Basyoun|بسيون;Qutur|قطور'),
  g('menoufia', 'Menoufia', 'المنوفية', 110, 'Shebin El Kom|شبين الكوم;Menouf|منوف;Sadat City|مدينة السادات;Ashmoun|أشمون;El Bagour|الباجور;Quesna|قويسنا;Berket El Sabaa|بركة السبع;Tala|تلا;El Shohada|الشهداء;Sers El Layan|سرس الليان'),
  g('dakahlia', 'Dakahlia', 'الدقهلية', 110, 'Mansoura|المنصورة;Talkha|طلخا;Mit Ghamr|ميت غمر;Dekernes|دكرنس;Aga|أجا;Sinbillawin|السنبلاوين;El Manzala|المنزلة;Belqas|بلقاس;Sherbin|شربين;Mit Salsil|ميت سلسيل;Gamasa|جمصة;El Matareya|المطرية;Nabaroh|نبروه;Minyet El Nasr|منية النصر;Temay El Amdid|تمي الأمديد;Bani Ebeid|بني عبيد;El Gamaliya|الجمالية'),
  g('damietta', 'Damietta', 'دمياط', 110, 'Damietta|دمياط;New Damietta|دمياط الجديدة;Ras El Bar|رأس البر;Faraskur|فارسكور;Kafr Saad|كفر سعد;El Zarqa|الزرقا;Kafr El Battikh|كفر البطيخ;Ezbet El Borg|عزبة البرج'),
  g('sharqia', 'Sharqia', 'الشرقية', 110, 'Zagazig|الزقازيق;10th of Ramadan|العاشر من رمضان;Belbeis|بلبيس;Minya El Qamh|منيا القمح;Abu Hammad|أبو حماد;Abu Kabir|أبو كبير;Faqous|فاقوس;El Husseiniya|الحسينية;Hihya|ههيا;Kafr Saqr|كفر صقر;Diyarb Negm|ديرب نجم;Mashtool El Souk|مشتول السوق;El Ibrahimiya|الإبراهيمية;Awlad Saqr|أولاد صقر;El Qanayat|القنايات;San El Hagar|صان الحجر'),
  g('qalyubia', 'Qalyubia', 'القليوبية', 110, 'Banha|بنها;Shubra El Kheima|شبرا الخيمة;Qalyub|قليوب;El Qanater El Khayreya|القناطر الخيرية;El Khanka|الخانكة;El Obour|العبور;Khosous|الخصوص;Kafr Shukr|كفر شكر;Toukh|طوخ;Shibin El Qanater|شبين القناطر;Qaha|قها'),
  g('cairo', 'Cairo', 'القاهرة', 110, 'Nasr City|مدينة نصر;Heliopolis|مصر الجديدة;New Cairo|القاهرة الجديدة;Maadi|المعادي;Downtown|وسط البلد;Zamalek|الزمالك;Shubra|شبرا;Ain Shams|عين شمس;El Marg|المرج;El Matareya|المطرية;El Salam|السلام;El Nozha|النزهة;Hadayek El Kobba|حدائق القبة;Abbassia|العباسية;El Zeitoun|الزيتون;Mokattam|المقطم;Sayeda Zeinab|السيدة زينب;Old Cairo|مصر القديمة;El Basatin|البساتين;Dar El Salam|دار السلام;Helwan|حلوان;15th of May City|مدينة 15 مايو;El Shorouk|الشروق;Badr City|مدينة بدر;Madinaty|مدينتي;El Rehab|الرحاب;New Administrative Capital|العاصمة الإدارية الجديدة'),
  g('giza', 'Giza', 'الجيزة', 110, 'Giza|الجيزة;Dokki|الدقي;Mohandessin|المهندسين;Agouza|العجوزة;Haram|الهرم;Faisal|فيصل;Imbaba|إمبابة;Boulaq El Dakrour|بولاق الدكرور;Omraniya|العمرانية;El Warraq|الوراق;6th of October|السادس من أكتوبر;Sheikh Zayed|الشيخ زايد;Hadayek El Ahram|حدائق الأهرام;Kerdasa|كرداسة;Abu Rawash|أبو رواش;Ausim|أوسيم;Manshiyat El Qanater|منشأة القناطر;Badrashin|البدرشين;Hawamdiya|الحوامدية;El Ayyat|العياط;El Saf|الصف;Atfih|أطفيح;El Wahat El Bahariya|الواحات البحرية'),
  g('port_said', 'Port Said', 'بورسعيد', 120, 'Port Said|بورسعيد;Port Fouad|بورفؤاد'),
  g('ismailia', 'Ismailia', 'الإسماعيلية', 120, 'Ismailia|الإسماعيلية;Fayed|فايد;El Qantara Sharq|القنطرة شرق;El Qantara Gharb|القنطرة غرب;El Tal El Kebir|التل الكبير;Abu Suwir|أبو صوير;El Qassasin|القصاصين'),
  g('suez', 'Suez', 'السويس', 120, 'Suez|السويس;El Arbaeen|الأربعين;Ataka|عتاقة;El Ganayen|الجناين;Faisal|فيصل;Ain Sokhna|العين السخنة'),

  g('fayoum', 'Fayoum', 'الفيوم', 120, 'Fayoum|الفيوم;New Fayoum|الفيوم الجديدة;Sinnuris|سنورس;Itsa|إطسا;Tamiya|طامية;Ibsheway|إبشواي;Yousef El Seddik|يوسف الصديق'),
  g('beni_suef', 'Beni Suef', 'بني سويف', 120, 'Beni Suef|بني سويف;New Beni Suef|بني سويف الجديدة;El Wasta|الواسطى;Nasser|ناصر;Ihnasia|إهناسيا;Biba|ببا;Somosta|سمسطا;El Fashn|الفشن'),
  g('minya', 'Minya', 'المنيا', 120, 'Minya|المنيا;New Minya|المنيا الجديدة;Mallawi|ملوي;Samalut|سمالوط;Maghagha|مغاغة;Beni Mazar|بني مزار;Matai|مطاي;Abu Qurqas|أبو قرقاص;Deir Mawas|دير مواس;El Adwa|العدوة'),
  g('assiut', 'Assiut', 'أسيوط', 120, 'Assiut|أسيوط;New Assiut|أسيوط الجديدة;Dairut|ديروط;Manfalut|منفلوط;El Qusiya|القوصية;Abnub|أبنوب;Abu Tig|أبو تيج;El Ghanayem|الغنايم;Sahel Selim|ساحل سليم;El Badari|البداري;Sodfa|صدفا;El Fath|الفتح'),
  g('sohag', 'Sohag', 'سوهاج', 120, 'Sohag|سوهاج;New Sohag|سوهاج الجديدة;Akhmim|أخميم;Girga|جرجا;Tahta|طهطا;Tema|طما;El Maragha|المراغة;El Balyana|البلينا;Dar El Salam|دار السلام;Juhayna|جهينة;El Monshah|المنشاة;Saqultah|ساقلتة;El Usayrat|العسيرات'),
  g('qena', 'Qena', 'قنا', 120, 'Qena|قنا;New Qena|قنا الجديدة;Nag Hammadi|نجع حمادي;Qus|قوص;Deshna|دشنا;Abu Tesht|أبو تشت;Farshut|فرشوط;Qift|قفط;Naqada|نقادة;El Waqf|الوقف'),
  g('luxor', 'Luxor', 'الأقصر', 120, 'Luxor|الأقصر;New Tiba|طيبة الجديدة;Esna|إسنا;Armant|أرمنت;El Qurna|القرنة;El Bayadiya|البياضية;El Zeiniya|الزينية;El Tod|الطود'),
  g('aswan', 'Aswan', 'أسوان', 120, 'Aswan|أسوان;New Aswan|أسوان الجديدة;Kom Ombo|كوم أمبو;Edfu|إدفو;Daraw|دراو;Nasr El Nuba|نصر النوبة;Kalabsha|كلابشة;Abu Simbel|أبو سمبل'),
  g('red_sea', 'Red Sea', 'البحر الأحمر', 120, 'Hurghada|الغردقة;El Gouna|الجونة;Safaga|سفاجا;El Quseir|القصير;Marsa Alam|مرسى علم;Ras Gharib|رأس غارب;Shalateen|الشلاتين;Halayeb|حلايب'),
  g('new_valley', 'New Valley', 'الوادي الجديد', 120, 'Kharga|الخارجة;Dakhla|الداخلة;Farafra|الفرافرة;Paris|باريس;Balat|بلاط'),
  g('north_sinai', 'North Sinai', 'شمال سيناء', 120, 'El Arish|العريش;Bir El Abd|بئر العبد;Sheikh Zuweid|الشيخ زويد;Rafah|رفح;El Hasana|الحسنة;Nakhl|نخل'),
  g('south_sinai', 'South Sinai', 'جنوب سيناء', 120, 'Sharm El Sheikh|شرم الشيخ;Dahab|دهب;Nuweiba|نويبع;Taba|طابا;El Tor|الطور;Saint Catherine|سانت كاترين;Ras Sedr|رأس سدر;Abu Rudeis|أبو رديس;Abu Zenima|أبو زنيمة'),
];

export const MIN_DELIVERY_FEE = Math.min(...DELIVERY_GOVERNORATES.map((x) => x.feeEgp));
export const MAX_DELIVERY_FEE = Math.max(...DELIVERY_GOVERNORATES.map((x) => x.feeEgp));

export function enabledGovernorates(): DeliveryGovernorate[] {
  return DELIVERY_GOVERNORATES;
}

export function findGovernorate(value: string): DeliveryGovernorate | undefined {
  const key = value.trim().toLowerCase();
  return key ? DELIVERY_GOVERNORATES.find((x) => x.value === key) : undefined;
}

/** Shipping fee in EGP for a governorate key, or null when it is not served. */
export function deliveryFeeFor(governorate: string): number | null {
  return findGovernorate(governorate)?.feeEgp ?? null;
}

const MAX_CITY_LEN = 50;

/**
 * Resolves a destination to the label stored in `orders.city` and its fee, or null when not served.
 * The governorate sets the fee; the city is the listed spelling when it matches, otherwise the typed text.
 * Label: the city alone when it equals the governorate name ("Alexandria"), else "City, Governorate".
 * `governorate` may be empty for checkout pages loaded before the field existed: only "Alexandria" resolves.
 */
export function resolveDelivery(governorate: string, city: string): { city: string; feeEgp: number } | null {
  const cityText = city.replace(/\s+/g, ' ').trim().slice(0, MAX_CITY_LEN).trim();
  if (!cityText) return null;
  const gov = governorate.trim()
    ? findGovernorate(governorate)
    : (cityText.toLowerCase() === 'alexandria' ? findGovernorate('alexandria') : undefined);
  if (!gov) return null;
  const listed = gov.cities.find((c) => c.value.toLowerCase() === cityText.toLowerCase());
  const name = listed?.en ?? cityText;
  return { city: name.toLowerCase() === gov.en.toLowerCase() ? gov.en : `${name}, ${gov.en}`, feeEgp: gov.feeEgp };
}
