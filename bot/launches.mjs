// Розбір новин про пуски БпЛА та балістики (укр + рос, із помилками і змішаними розкладками).
// Вихід: події { kind:'drone'|'ballistic', status:'launch'|'threat', site, region, groups, jet, droneType, missiles, note }

// ── Майданчики пусків БпЛА (id збігаються з shahedLaunchPads на карті) ──
const SITES = [
  { id: 'akhtarsk',  name: 'Приморсько-Ахтарськ', region: 'Краснодарський край', re: /приморс\p{L}*[-\s]?ахтар|прим[-.\s]?ахтар|ахтарс|ахтарк/u },
  { id: 'kursk',     name: 'Курськ',              region: 'Курська обл.',        re: /курськ|курск|курщин|халін|халин/u },
  { id: 'millerovo', name: 'Міллерово',           region: 'Ростовська обл.',     re: /м[іи]лл[еєэ]р[еоі]в/u },
  { id: 'donetsk',   name: 'Донецьк',             region: 'окупований',          re: /донецьк(?:а|у|ом|ому)?(?![\p{L}])(?!\s+обл)|донецк(?![\p{L}])/u },   // не «Донецька область»
  { id: 'gvard',     name: 'Гвардійське',         region: 'Крим',                re: /гвард[іие][йи]с[ь]?к/u },
  { id: 'chauda',    name: 'Чауда',               region: 'Крим',                re: /чауд/u },
  { id: 'orel',      name: 'Орел',                region: 'Орловська обл.',      re: /цимбулов|орловщин|(?:^|[^\p{L}])(?:орл(?:а|у|ом|і|е|ові)?|орел|орёл)(?![\p{L}])/u },   // не «Орлівка»
  { id: 'shatalovo', name: 'Шаталове',            region: 'Смоленська обл.',     re: /шатал[оа]в/u },
  { id: 'nyavlya',   name: 'Навля',               region: 'Брянська обл.',       re: /нявл|навл[яеі]/u },
  { id: 'berdyansk', name: 'Бердянськ',           region: 'окупований',          re: /бердянськ|бердянск/u },
  // без позначки на карті:
  { id: 'yeysk',     name: 'Єйськ',               region: 'Краснодарський край', re: /(?<!\p{L})(?:[єе][йи]ськ|ейск)/u },
  { id: 'saky',      name: 'Саки',                region: 'Крим',                re: /(?:^|[^\p{L}])сак(?:и|ів|ах|ам)?(?![\p{L}])/u },
  { id: 'bryansk',   name: 'Брянськ',             region: 'Брянська обл.',       re: /брянськ|брянск|брянщин/u },
  { id: 'mozdok',    name: 'Моздок',              region: 'Північна Осетія',     re: /моздок/u },
  { id: 'morozovsk', name: 'Морозовськ',          region: 'Ростовська обл.',     re: /морозовськ|морозовск/u },
  { id: 'engels',    name: 'Енгельс',             region: 'Саратовська обл.',    re: /енгельс|энгельс/u },
  // акваторія (пуски з моря): маркера аеродрому нема, на карті — тимчасова точка в морі; у доставці не бере участі
  { id: 'azov',      name: 'Азовське море',       region: 'акваторія',           re: /азовськ\p{L}*\s+мор|азовск\p{L}*\s+мор|акватор\p{L}*\s+азов/u },
];
const NO_DELIVERY = new Set(['azov']);
// Реактивні БпЛА (Герань-3/4/5) запускають лише з цих майданчиків. Якщо канал пише «реактивні з Брянщини / Курщини…» —
// це траса прольоту, а не місце пуску: переносимо пуск на найближчий «реактивний» майданчик, а старе місце пишемо як «через …».
const JET_SITES = new Set(['orel', 'donetsk', 'millerovo', 'akhtarsk', 'gvard']);
const JET_NOSITE = [['belgorod', 'orel', /[бб][єе]лгород/u], ['voronezh', 'millerovo', /воронеж|воронез/u]];
const JET_MAP = { bryansk: 'orel', nyavlya: 'orel', kursk: 'orel', shatalovo: 'orel', engels: 'millerovo', morozovsk: 'millerovo', mozdok: 'millerovo',
  yeysk: 'akhtarsk', azov: 'akhtarsk', berdyansk: 'akhtarsk', chauda: 'gvard', saky: 'gvard' };
const VIA_NAME = { bryansk: 'Брянську область', nyavlya: 'Брянську область', kursk: 'Курську область', shatalovo: 'Смоленську область', engels: 'Саратовську область', morozovsk: 'Ростовську область', mozdok: 'Осетію',
  belgorod: 'Бєлгородську область', voronezh: 'Воронезьку область',
  yeysk: 'Єйськ', azov: 'Азовське море', berdyansk: 'Бердянськ', chauda: 'Крим', saky: 'Крим' };
function jetFix(ev, events) {
  if (!ev || ev.kind !== 'drone' || !ev.site || JET_SITES.has(ev.site.id)) return;
  const jetOnly = ev.jet && !ev.normal, mixed = ev.jetN && ev.normal;
  if (!jetOnly && !mixed && !(ev.jet && ev.jetN && !ev.normal)) return;
  const to = SITES.find(x => x.id === (JET_MAP[ev.site.id] || 'orel'));
  if (!to) return;
  const via = VIA_NAME[ev.site.id] || ev.site.name;
  if (mixed) {   // «з Курська 10 звичайних, 8 реактивних» → звичайні лишаються з Курська, реактивні — з Орла через Курщину
    events.push(Object.assign({}, ev, { site: to, normal: null, jetN: ev.jetN, jet: true, via }));
    ev.jetN = null; ev.jet = false;
  } else { ev.site = to; ev.via = via; }
}   // у море нічого не «доставляють»

// ── Регіони для балістики («з Брянську» → Брянська область) ──
const REGIONS = [
  { id: 'kursk',     name: 'Курська область',       re: /курськ|курск|курщин/u },
  { id: 'bryansk',   name: 'Брянська область',      re: /брянськ|брянск|брянщин/u },
  { id: 'voronezh',  name: 'Воронезька область',    re: /воронеж|воронез/u },
  { id: 'belgorod',  name: 'Бєлгородська область',  re: /[бб][єе]лгород/u },
  { id: 'taganrog',  name: 'Ростовська область (Таганрог)', re: /таганрог/u },   // до загального «Ростов»
  { id: 'taganrog',  name: 'Ростовська область',    re: /ростов|м[іи]лл[еєэ]р[оеі]в|морозовськ|морозовск|каменськ-?\s?шахт|каменск-?\s?шахт/u },              // на карті один маркер — Таганрог
  { id: 'krasnodar', name: 'Краснодарський край',   re: /краснодар|[єе][йи]ськ|ейск|ахтарськ|ахтарск/u },
  { id: 'astrakhan', name: 'Астраханська область (Капустін Яр)', re: /астрахан|капуст[іи]н/u },
  { id: 'crimea',    name: 'Крим',                  re: /(?:^|[^\p{L}])крим|(?:^|[^\p{L}])крым/u },
  { id: 'smolensk',  name: 'Смоленська область',    re: /смоленськ|смоленск|смоленщин|шатал/u },
  { id: 'oryol',     name: 'Орловська область',     re: /орловськ|орловск|орловщин|(?:^|[^\p{L}])(?:орл(?:а|у|ом|і|е|ові)?|орел)(?![\p{L}])|цимбулов/u },
  { id: 'donetsk',   name: 'Донеччина (окупована)', re: /донецьк(?:а|у|ом|ому)?(?![\p{L}])(?!\s+обл)|донецк(?![\p{L}])/u },
];

const MISSILES = [
  ['Іскандер-М', /[іиi]скандер(?!-?\s?к(?![\p{L}]))/u],      // «Іскандер-К» — крилата, її не чіпаємо
  ['КН-23',      /[kк][нh]-?\s?23/u],
  ['Іскандер-К', /[іиi]скандер-?\s?к(?![\p{L}])/u],
  ['С-300',      /(?:^|[^\p{L}])[cс]-?\s?300/u],
  ['С-400',      /(?:^|[^\p{L}])[cс]-?\s?400/u],
  ['Кинджал',    /кинджал|кинжал|[хx]-?47/u],
  ['Циркон',     /[цз][иі]ркон/u],
  ['Точка-У',    /точк[аиіу]-?\s?[уu](?![\p{L}])|тот?чка-?у/u],
  ['Орєшнік',    /[оo]р[єе]шн[іи]к/u],
  ['Фатех',      /фат[еє]х|fath-?3/u],
];

// ── Словники розпізнавання ──
// «БР» як окреме слово = балістична ракета. С-300/С-400 рахуємо балістикою лише коли у реченні немає БпЛА (там це «типу С-300»).
const BALL_STRONG = /баліст|баллист|швидкісн\p{L}*\s+ц[іi]л|скоростн\p{L}*\s+ц[еі]л|(?:^|[^\p{L}])бр(?![\p{L}])|[іиi]скандер(?!-?\s?к(?![\p{L}]))|[kк][нh]-?\s?23|кинджал|кинжал|[хx]-?47|[цз][иі]ркон|точк[аиіу]-?\s?[уu](?![\p{L}])|[оo]р[єе]шн[іи]к|фат[еє]х/u;
const BALL_WEAK   = /(?:^|[^\p{L}])[cс]-?\s?(?:300|400)/u;
const JET_W       = /реактивн(?!\p{L}*\s+(?:систем|артил|снаряд))|(?:^|[^\p{L}])джет\p{L}*|(?:^|[^\p{L}])jet|швидкісн\p{L}*\s+(?:бпла|дрон|шахед|ударн|ціл)|скоростн\p{L}*\s+(?:бпла|дрон|шахед)|турбореактив|(?:герань|geran)-?\s?[345](?!\d)|(?:shahed|шахед)-?\s?238/u;
const DRONE_RE    = /джет|швидкісн\p{L}*\s+(?:бпла|дрон|шахед)|бпла|бпак|шахед|shahed|геран[ьеіяию]|geran|гербер|дрон|мопед|безп[іи]лот|беспилот|камікадзе|камикадзе|бандерол|banderol|реактивн(?!\p{L}*\s+(?:систем|артил|снаряд))/u;
const BANDEROL_RE = /бандерол|banderol/u;
const THREAT_RE   = /можлив|ймов[іи]рн|в[іі]рогідн|загроз|небезпек|возможн|вероятн|угроз|опасн|готу(?:ють|єтьс|ються|ют|є|ет)(?![\p{L}])|готу(?:єтьс|ется)|підготов|подготов|готов\p{L}*\s+(?:до|к)\s|очіку|ожида/u;
// «Перші Су-34 вилетіли з Енгельса» — літаки, а не шахеди
const PLANE_RE = /(?:^|[^\p{L}])(?:[сc][уy]|м[іи]г|ту)-?\s?\d{2}|літак|самол[её]т|(?:^|[^\p{L}])борт(?!ов)|винищувач|истребител|бомбардувальник|бомбардировщик|авіаці|авиаци|(?:^|[^\p{L}])каб(?:и|ів|ами|ов|ы)?(?![\p{L}])|авіабомб|авиабомб/u;
const LAUNCH_RE   = /(?:^|[^\p{L}])(?:пуск|запуск|запущен|запустил|запустили|запущено|стартува|стартов|старт(?![\p{L}])|взл[её]т|злет|злетіл|вилет|вилітає|виліт|вышл|вийшл|вийшов|випущен|випустил|кинул)/u;
const NEG_RE      = /(?:загроз|угроз|небезпек)\p{L}*[^.!?]{0,30}(?:знят|скасов|минул|отмен|снят)|(?:знят|скасов|отмен|снят)\p{L}*\s+(?:загроз|угроз)|отбой|(?:пуск|запуск)\p{L}*[^.!?]{0,40}(?:нем[аєе]|не\s+(?:було|зафікс|фікс))|без\s+нових\s+пуск|в[іи]дб[іо]й|відсутн|не\s+(?:зафіксов|фіксу|відбув|зафиксир|фиксир|було)|нем[аєе]є?\s+(?:пуск|запуск)|без\s+пуск/u;
// доставка / переміщення: «доставили шахеди залізницею», «прибув ешелон з БР», «доставка БР до Нявлі»
const STOCK_RE    = /(?:в|у)\s+готовност|в\s+наявност|наявн\p{L}*\s+(?:має|мають|є|перебува)|має\s+(?:в|у)\s+(?:готовн|наявн)|(?:запас|залишок)\p{L}*\s+(?:бпла|шахед|ракет|іскандер)/u;
const DELIV_RE    = /достав|дов[еі]з|дов[оі]з|зав[еі]з|зав[оі]з|прив[еі]з|прив[оі]з|підв[еі]з|підв[оі]з|подв[еоі]з|поставк|постачан|прибуття|прибыт|прибув|прибул|надійшов|надійшл|ешелон|эшелон|потяг|поезд|вагон|залізни[чц]|железнодорож|перекид|переброс|розвантаж|разгруз|парті(?:я|ї)\s+(?:шахед|бпла|ракет)/u;
const TRANSPORTS = [
  ['залізницею',    /ешелон|эшелон|потяг|поезд|вагон|залізни[чц]|железнодорож|(?:^|[^\p{L}])жд(?![\p{L}])|цистерн/u],
  ['автотранспортом', /фур|колон|автотранспорт|вантажів|грузовик|камаз|трейлер|тягач|автомоб/u],
  ['повітрям',      /літак|самол[её]т|ил-?76|іл-?76|борт|вертол/u],
  ['морем',         /судн|корабл|паром|порт(?![\p{L}])|морем/u],
];

// ── Емодзі НЕ враховуємо ──
// ⚠️ лишається лише як межа блоків повідомлення (невидимий роздільник U+2063), решта піктограм (🚆📦🇺🇦 …) стають пробілом.
// Тож і «🚆 Нявля — 40 шт», і «Нявля — 40 шт» розбираються однаково.
const BLOCK = '\u2063';
export function stripEmoji(s) {
  return String(s == null ? '' : s)
    .replace(/\u26A0\uFE0F?/gu, '\n' + BLOCK + '\n')
    .replace(/[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{1F3FB}-\u{1F3FF}\u200D\uFE0F\u20E3]/gu, ' ')
    .replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n');
}

// Нормалізація: нижній регістр, ё→е, апострофи, латинські «двійники» не чіпаємо (вони у регексах)
const norm = s => String(s || '').toLowerCase().replace(/ё/g, 'е').replace(/[’`ʼ]/g, "'");

const plural = n => (n % 10 === 1 && n % 100 !== 11) ? 'група'
  : ([2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100)) ? 'групи' : 'груп';

// Куди летять / що атакуватимуть: «атакувати Миколаївщину/Одещину», «на Одещину», «у бік Херсонщини»
const TARGET_REGIONS = [
  ['Миколаївщина', /миколаївщин|николаевщин|миколаївськ\p{L}*\s+обл/u], ['Одещина', /одещин|одесщин|одеськ\p{L}*\s+обл/u], ['Херсонщина', /херсонщин|херсонськ\p{L}*\s+обл/u],
  ['Запоріжжя', /запор[іi]зьк\p{L}*\s+обл|запорізщин/u], ['Дніпропетровщина', /дніпропетровщин|днепропетровщин|дніпропетровськ\p{L}*\s+обл|днепропетровск\p{L}*\s+обл/u], ['Харківщина', /харківщин|харьковщин|харківськ\p{L}*\s+обл|харьковск\p{L}*\s+обл/u],
  ['Полтавщина', /полтавщин|полтавськ\p{L}*\s+обл/u], ['Сумщина', /сумщин|сумськ\p{L}*\s+обл|сумск\p{L}*\s+обл/u],
  ['Чернігівщина', /чернігівщин|черниговщин|чернігівськ\p{L}*\s+обл/u], ['Київщина', /київщин|киевщин|київськ\p{L}*\s+обл|киевск\p{L}*\s+обл/u], ['Кіровоградщина', /кіровоградщин|кировоградщин|кіровоградськ\p{L}*\s+обл/u],
  ['Черкащина', /черкащин|черкаськ\p{L}*\s+обл/u], ['Вінниччина', /вінниччин|винничин|вінницьк\p{L}*\s+обл/u], ['Житомирщина', /житомирщин|житомирськ\p{L}*\s+обл/u],
  ['Львівщина', /львівщин|львовщин|львівськ\p{L}*\s+обл/u], ['Донеччина', /донеччин|донетчин/u], ['Хмельниччина', /хмельниччин|хмельницьк\p{L}*\s+обл/u], ['Рівненщина', /рівненщин|рівненськ\p{L}*\s+обл/u],
  ['Волинь', /волин/u], ['Тернопільщина', /тернопільщин/u], ['Прикарпаття', /франківщин|прикарпатт/u], ['Закарпаття', /закарпатт/u], ['Буковина', /буковин/u],
];
// міста-цілі («Балістика на Київ» → «Київ», а не вся область)
const TARGET_CITIES = [
  ['Київ', /(?:^|[^\p{L}])(?:київ|києв|киев)(?:а|у|і|ом|е)?(?![\p{L}])/u], ['Харків', /(?:^|[^\p{L}])(?:харків|харков|харьков)(?:а|у|і|ом|е)?(?![\p{L}])/u],
  ['Дніпро', /(?:^|[^\p{L}])(?:дніпр|днепр)(?:о|а|у|і|ом|е)?(?![\p{L}])/u], ['Одеса', /(?:^|[^\p{L}])(?:одес|одесс)(?:а|у|і|ою|е|ы)?(?![\p{L}])/u],
  ['Запоріжжя', /(?:^|[^\p{L}])(?:запоріжж|запорож)(?:я|і|ям|ье|ья|ью|ьем)?(?![\p{L}])/u], ['Миколаїв', /(?:^|[^\p{L}])(?:миколаїв|миколаєв|николаев)(?:а|у|і|ом|е)?(?![\p{L}])/u],
  ['Суми', /(?:^|[^\p{L}])сум(?:и|ах|ам|ами|ы)(?![\p{L}])/u], ['Чернігів', /(?:^|[^\p{L}])(?:чернігів|чернігов|чернигов)(?:а|у|і|ом|е)?(?![\p{L}])/u],
  ['Полтава', /(?:^|[^\p{L}])полтав(?:а|у|і|ою|е|ы)(?![\p{L}])/u], ['Херсон', /(?:^|[^\p{L}])херсон(?:а|у|і|ом|е)?(?![\p{L}])/u],
  ['Кременчук', /кременчу[кгц]/u], ['Кривий Ріг', /кривий\s+р[іо]г|кривого\s+рогу|кривой\s+рог|кривому\s+розі|кривом\s+роге/u], ['Павлоград', /павлоград/u],
  ['Краматорськ', /краматорськ|краматорск/u], ['Слов\'янськ', /слов'янськ|славянск/u], ['Ізюм', /ізюм|изюм/u], ['Куп\'янськ', /куп'янськ|купянск/u],
  ['Біла Церква', /біл\p{L}*\s+церкв|бел\p{L}*\s+церкв/u], ['Бровари', /бровар/u], ['Конотоп', /конотоп/u], ['Шостка', /шостк/u], ['Охтирка', /охтирк|ахтырк/u],
  ['Ніжин', /ніжин|нежин/u], ['Прилуки', /прилук/u], ['Нікополь', /нікопол|никопол/u], ['Кропивницький', /кропивниц|кіровоград(?!щин)/u], ['Черкаси', /черкас(?!ьк\p{L}*\s+обл)(?!щин)/u],
  ['Вінниця', /вінниц(?!ьк\p{L}*\s+обл)/u], ['Житомир', /житомир(?!щин|ськ)/u], ['Львів', /(?:^|[^\p{L}])(?:львів|львов)(?!щин|ськ)/u], ['Ізмаїл', /ізмаїл|измаил/u], ['Умань', /умань|умані/u],
];
const TARGET_TRIGGER = /(?:→|->|атакув\p{L}*|ударит\p{L}*|удар\p{L}*\s+по|ц[іе]л(?:ь|і|я|и|ью)(?![\p{L}])|ціллю|курсом\s+на|(?:у|в)\s+напрямк\p{L}*|в\s+направлени\p{L}*|(?:у|в)\s+б[іi]к|(?:^|[^\p{L}])(?:на|по|для))\s*[-—–:]?\s*([^.!?;]+)/u;
function targetsIn(t) {
  const re = new RegExp(TARGET_TRIGGER.source, 'gu'), out = [];
  let m, guard = 0;
  while ((m = re.exec(t)) && guard++ < 8) {
    re.lastIndex = m.index + m[0].length - m[1].length;   // наступний пошук — зсередини хвоста («ціль з Криму на Одесу» → далі знайде «на Одесу»)
    const tail = m[1].split(/(?:^|\s)(?:з|із|зі|с|со|из|від|от)\s/u)[0];   // «на Харків з Бєлгородської області» — після «з …» це вже звідки
    TARGET_CITIES.forEach(([n, r]) => { if (r.test(tail)) out.push(n); });
    TARGET_REGIONS.forEach(([n, r]) => { if (r.test(tail)) out.push(n); });
  }
  return [...new Set(out)];
}

const siteIn = t => SITES.filter(s => s.re.test(t));
const regionObjIn = t => REGIONS.find(r => r.re.test(t)) || null;
const regionIn = t => (regionObjIn(t) || {}).name || null;

// Невідомий майданчик: «з Ейська», «с Моздока» — беремо слово з великої літери після прийменника
const GENERIC_PLACE = /(?:^|[\s(])(?:з|із|с|со|из|від|от)\s+([A-ZА-ЯІЇЄҐ][\p{L}'\-]{3,}(?:\s+[A-ZА-ЯІЇЄҐ][\p{L}'\-]{3,})?)/u;

// ── Кількість БпЛА в тексті: «10 звичайних, 8 реактивних», «12 БпЛА», «3 групи» ──
// Повертає { normal, jet, unq }: normal/jet — числа з прямою вказівкою типу, unq — число без типу (лише «N БпЛА / шахедів / груп»).
const NOT_MORE = '(?!\\d|[:.]\\d)';   // не відкушувати частину числа і не брати час «22:00»
function droneCounts(st) {
  const num = re => { const m = re.exec(st); return m ? Number(m[1]) : null; };
  const jet = num(/(\d{1,3})\s*(?:шт\.?\s*)?(?:реактивн|jet)\p{L}*/u)
    ?? num(new RegExp('реактивн\\p{L}*(?:\\s+(?:бпла|шахед\\p{L}*|дрон\\p{L}*))?\\s*[-–—:(]?\\s*(\\d{1,3})' + NOT_MORE, 'u'));
  const normal = num(/(\d{1,3})\s*(?:шт\.?\s*)?(?:звичайн|поршнев|класичн)\p{L}*/u)
    ?? num(new RegExp('(?:звичайн|поршнев|класичн)\\p{L}*(?:\\s+(?:бпла|шахед\\p{L}*|дрон\\p{L}*))?\\s*[-–—:(]?\\s*(\\d{1,3})' + NOT_MORE, 'u'));
  const unq = num(/(\d{1,3})\+?\s*(?:бпла|шахед\p{L}*|shahed|дрон\p{L}*|бандерол\p{L}*|banderol|груп\p{L}*)/u) ?? num(/(?:^|[^\p{L}\d])(\d{1,3})\s*[хx×](?![\p{L}\d])/u);   // «3х з Брянська»
  return { normal, jet, unq };
}
// дописує кількості в подію (бере максимум, якщо одну й ту саму подію бачимо кілька разів)
function applyCounts(ev, st) {
  const c = droneCounts(st);
  const jetWord = JET_W.test(st);
  let normal = c.normal, jetN = c.jet;
  if (normal == null && jetN == null && c.unq != null) { if (jetWord) jetN = c.unq; else { normal = c.unq; ev.unk = true; } }   // «3 групи реактивних» → реактивні
  // «3 групи, реактивні»: окремий сегмент лише з типом (без числа) — число з попереднього сегмента належить реактивним
  if (jetWord && normal == null && jetN == null && ev.normal != null && ev.jetN == null) { ev.jetN = ev.normal; ev.normal = null; }
  if (normal != null) ev.normal = Math.max(ev.normal || 0, normal);
  if (jetN != null) ev.jetN = Math.max(ev.jetN || 0, jetN);
  if (/груп/u.test(st)) ev.unit = 'groups';
  if (jetWord) ev.jet = true;
}
const STARTED = /(?:^|[^\p{L}])(?:пуск|запуск|запущен|запуст|стартува|стартов|старт(?![\p{L}])|випущ|випуст|пуска)/u;
const TRANSIT = /(?:^|[^\p{L}])(?:на|в|у|повз|від|до|над|через|біля|мимо|возле)\s+(?!(?:[^.!?]{0,12}(?:аеродром|майданчик|локац))|даний|цей|данный)\p{L}{3,}|курс|район|транзит|летить|летят|летить|залет|заліт|заход|розтягн|прорв|прорив|рух(?![\p{L}])|далі/u;
const VIA_OBL = /брянськ(?:ої|а\s+обл|у)|брянск(?:ой|ая)|брянщин|курськ(?:ої|у)|курск(?:ой|ая)|курщин|орловщин|орловськ(?:ої|у)|орловск(?:ой|ая)|б[єе]лгород|воронеж|смоленщин/u;
const HAS_COUNT = /реактивн|звичайн|поршнев|класичн|\d{1,3}\s*(?:бпла|шахед|shahed|дрон|бандерол|banderol|груп)|(?:^|[^\p{L}\d])\d{1,3}\s*[хx×](?![\p{L}\d])/u;


// ── Доставка: «на Нявлю доставили ешелон з шахедами», «БР доставляють залізницею до Курська», «доставка 20 шахедів в Єйськ» ──
const DELIV_PLACE = /(?:^|[\s(])(?:[Дд]о|[Нн]а|[Вв]|[Уу]|[Вв]о|[Кк])\s+([A-ZА-ЯІЇЄҐ][\p{L}'\-]{3,}(?:\s+[A-ZА-ЯІЇЄҐ][\p{L}'\-]{3,})?)/u;
// «Мукачеве: прибув ешелон…», «Харків — 20 од.» — назва місця на початку рядка (без прийменника)
const LEAD_PLACE  = /^\s*([A-ZА-ЯІЇЄҐ][\p{L}'\-]{3,}(?:\s+[A-ZА-ЯІЇЄҐ][\p{L}'\-]{3,})?)\s*[:—–]/u;
const HEADER_WORD = /шахед|бпла|дрон|ракет|баліст|(?:^|[^\p{L}])бр(?![\p{L}])|бандерол|достав|ешелон|потяг|вагон|оновлен|увага|терміново|важлив|нове|нова|зведен|за добу|разом/u;
// Українські області й міста — це НІКОЛИ не пускова локація: такі події відкидаємо (навіть коли немає прийменника чи великої літери)
const UA_PLACE = /(?<![\p{L}])(?:харків|харьков|київ|киев|київщин|одес|одещин|миколаїв|херсон|запоріж|дніпр|полтав|сумщин|сумськ|сум(?:и|ах|ами)(?![\p{L}])|черніг|черкас|вінниц|вінничч|житомир|львів|львов|волин|рівн|луцьк|тернопіл|хмельниц|івано-франк|закарпат|мукачев|ужгород|чернівц|кропивниц|кіровоград|кременчу|кривий\s+р[іі]г|кривого\s+рогу|маріупол|мелітопол|бердичів|ізмаїл|чугуїв|куп'янськ|краматорськ|слов'янськ|покровськ|бахмут|авдіївк|павлоград|нікопол|генічеськ|каховк|донеччин|луганськ|луганщин)\p{L}*/u;
// майданчики біля моря: «морем» — лише туди (Орел, Курськ, Міллерово — далеко від моря)
const COAST = new Set(['akhtarsk', 'gvard', 'chauda', 'berdyansk', 'yeysk', 'saky', 'azov']);
function parseDelivery(clause, t, { ball, drone }) {
  const cargo = [];
  if (drone) cargo.push('shahed');
  if (ball) cargo.push('ballistic');
  if (!cargo.length) cargo.push('missile');
  const transport = (TRANSPORTS.find(([, re]) => re.test(t)) || [null])[0];
  const missiles = MISSILES.filter(([, re]) => re.test(t)).map(([n]) => n);
  const cm = /(\d{1,4})\+?\s*(?:шт\.?\s*)?(?:(?:балістичн|баллистич|крилат|реактивн|ударн|нов)\p{L}*\s+)?(?:бпла|шахед\p{L}*|shahed|дрон\p{L}*|геран\p{L}*|geran\p{L}*|ракет\p{L}*|бр(?![\p{L}])|[іиi]скандер\p{L}*|[kк][нh]-?\s?23|кинджал\p{L}*|вагон\p{L}*|ешелон\p{L}*|эшелон\p{L}*|одиниц\p{L}*|од(?![\p{L}])|ед(?![\p{L}])|штук\p{L}*|шт(?![\p{L}])|реактивн\p{L}*)/u.exec(t);
  const cm2 = !cm && (/(?:~|≈|близько|около|приблизно|орієнтовно|порядка|понад|более|більше)\s*(\d{1,4})(?![\d:.])/u.exec(t) || /\(\s*[~≈]?\s*(\d{1,4})\s*\)/u.exec(t));
  const count = cm ? Number(cm[1]) : cm2 ? Number(cm2[1]) : null;
  const unitWagons = !!(cm && /вагон/u.test(cm[0]));
  const unitTrains = !!(cm && /[еэ]шелон/u.test(cm[0]));
  const mm = /(?:герань|geran)-?\s?(\d(?:\s?\/\s?\d)*)/u.exec(t);
  const model = mm ? 'Герань-' + mm[1].replace(/\s/g, '') : null;
  const jet = /реактивн|jet/u.test(t) || (!!mm && mm[1].split('/').every(n => /^[345]$/.test(n.trim())));
  const base = { kind: 'delivery', status: 'delivery', cargo, transport, missiles, count, unitWagons, unitTrains, model, jet };
  // Доставка працює ТІЛЬКИ на пускові локації (SITES) та їхні регіони. Усе інше — відкидаємо.
  const sites = siteIn(t).filter(s => !NO_DELIVERY.has(s.id));
  // «8 балістичних у Таганрог/Міллерово» — одна партія в Ростовську область, а не дві по 8
  if (ball && sites.length === 1 && sites[0].id === 'millerovo' && /таганрог/u.test(t)) return [{ ...base, site: { id: null, name: 'Ростовська область (Таганрог, Міллерово)', region: null }, region: 'Ростовська область', regionId: 'taganrog' }];
  // «650 шахедів в Орел і Міллерово» — одна загальна кількість на кілька майданчиків: не множимо її на кожен
  if (sites.length) return sites.map(site => ({ ...base, site, region: site.region, count: sites.length > 1 ? null : count, transport: transport === 'морем' && !COAST.has(site.id) ? null : transport }));
  const ro = regionObjIn(t);
  if (ro) {
    if (!REGION_TO_SITES[ro.id]) return [];             // Воронеж, Бєлгород, Астрахань… — пускових майданчиків там нема             // Воронеж, Бєлгород, Астрахань… — пускових майданчиків там нема
    return [{ ...base, site: { id: null, name: ro.name, region: null }, region: ro.name, regionId: ro.id }];
  }
  // невідоме місце (Мукачеве, Харків, Харківщина…) — це не аеродром зі списку SITES: подію не створюємо
  if (UA_PLACE.test(t) || DELIV_PLACE.test(clause)) return [];
  const lead = LEAD_PLACE.exec(clause);
  if (lead && !HEADER_WORD.test(norm(lead[1]))) return [];
  return [{ ...base, site: { id: null, name: 'місце не уточнено', region: null }, region: null }];
}

// «Орел (Цимбулово) — 70 одиниць (Герань-4/5);» — пункт списку під заголовком доставки
const LIST_LINE = /^\s*[-•*–]?\s*([^—–:]{2,60}?)\s*[—–-]\s*(\d{1,4})\s*(?:од(?:иниц\p{L}*|\.)?|шт\.?|бпла)?\s*(?:\(([^)]*)\))?/u;
function extractDeliveryLists(text, events) {
  const keep = [];
  let ctx = null, ctxBlock = -1, bi = 0;
  for (const block of text.split(BLOCK)) {
    bi++;
    if (ctx && ctxBlock !== bi - 1) ctx = null;          // заголовок «…а саме:» діє і через порожній рядок, але не далі
    for (const line of block.split('\n')) {
      const t = norm(line);
      if (!t.trim()) continue;
      const drone = DRONE_RE.test(t), ball = BALL_STRONG.test(t) || (!drone && BALL_WEAK.test(t));
      if ((drone || ball) && DELIV_RE.test(t) && /:\s*$/.test(line.trim())) { ctx = { drone, ball }; ctxBlock = bi; continue; }
      if (DELIV_RE.test(t) && /:\s*$/.test(line.trim()) && /аеродром|майданчик|локаці|пусков/u.test(t)) { ctx = { drone: !/ракет/u.test(t), ball: /ракет/u.test(t) }; ctxBlock = bi; continue; }   // «На аеродроми доставлено:»   // заголовок списку
      const m = ctx && LIST_LINE.exec(line.replace(/^[\s\/|!❗️⚠️‼️]+/u, ''));
      if (m) {
        ctxBlock = bi;
        // «8 балістичних/гіперзвукових ракет + 7 крилатих ракет типу Іскандер-К» — сумуємо
        const plus = [...line.slice(line.indexOf(m[2]) + m[2].length).matchAll(/\+\s*(\d{1,4})/gu)].reduce((a, x) => a + Number(x[1]), 0);
        if (plus) m[2] = String(Number(m[2]) + plus);
        const synth = `${m[1]} — ${m[2]} од. ${m[3] || ''}`;
        const evs = parseDelivery(synth, norm(synth), ctx);
        evs.forEach(e => { e.count = Number(m[2]); });
        events.push(...evs);
        continue;
      }
      ctx = null;
      keep.push(line);
    }
    keep.push(BLOCK);
  }
  return keep.join('\n');
}

// напрямок пуску балістики, коли район не названо
function ballDir(t) {
  const D = [['північно-східний', /з\s+північного\s+сходу|с\s+северо-?востока|північно-східн\p{L}*\s+напрям|северо-восточн\p{L}*\s+направлени/u],
    ['північно-західний', /з\s+північного\s+заходу|с\s+северо-?запада|північно-західн\p{L}*\s+напрям/u],
    ['південно-східний', /з\s+південного\s+сходу|с\s+юго-?востока|південно-східн\p{L}*\s+напрям|юго-восточн\p{L}*\s+направлени/u],
    ['північний', /з\s+півночі|с\s+севера|(?:^|[^\p{L}-])північн\p{L}*\s+напрям|(?:^|[^\p{L}-])северн\p{L}*\s+направлени/u],
    ['східний', /зі?\s+сходу|с\s+востока|(?:^|[^\p{L}-])східн\p{L}*\s+напрям|(?:^|[^\p{L}-])восточн\p{L}*\s+направлени/u],
    ['південний', /з\s+півдня|с\s+юга|(?:^|[^\p{L}-])південн\p{L}*\s+напрям|(?:^|[^\p{L}-])южн\p{L}*\s+направлени|з\s+моря|з\s+криму\s+та\s+моря/u]];
  const f = D.find(([, re]) => re.test(t)); return f ? f[0] + ' напрямок' : null;
}
const RECAP_RE = /відбул\p{L}*\s+(?:\p{L}+\s+){0,2}пуск|пуски\s+(?:\p{L}+\s+){0,3}(?:відбулис|відбулися|були)|були\s+(?:зафіксован\p{L}*\s+)?пуски|зафіксован\p{L}*\s+пуски\s+(?:\p{L}+\s+){0,3}з\s/u;
const MIG31_RE = /м[іи]г-?\s?31|mig-?\s?31/u;
// кількість балістичних ракет: «8 балістичних», «2 БР», «4 Іскандерів», «ще одна балістика», «3х КН-23»
const BW = { 'одна': 1, 'одну': 1, 'один': 1, 'одного': 1, 'дві': 2, 'два': 2, 'двох': 2, 'две': 2, 'пара': 2, 'три': 3, 'трьох': 3, 'чотири': 4, 'четыре': 4, "п'ять": 5, 'пять': 5, 'шість': 6, 'шесть': 6 };
function ballCount(t) {
  const s = t.replace(/[kк][нh]-?\s?23/gu, 'кн23').replace(/[хx]-?\s?47\p{L}*/gu, 'кинджал').replace(/[cс]-?\s?[34]00/gu, 'с300').replace(/\d{1,2}[:.]\d{2}/g, ' ');
  const N = '(?:балістичн|баллистич|бр(?![\\p{L}])|ракет|[іиi]скандер|кн23|кинджал|кинжал|циркон|швидкісн|скоростн|балістик|баллистик|пуск|цил|ціл)';
  let m = new RegExp('(?:^|[^\\d\\p{L}])(\\d{1,2})\\s*(?:[хx×]\\s*)?(?:\\p{L}+\\s+)?' + N, 'u').exec(s);
  if (m && +m[1] > 0 && +m[1] <= 40) return +m[1];
  m = new RegExp('(?:^|[^\\p{L}])(одна|одну|один|одного|дві|два|двох|две|пара|три|трьох|чотири|четыре|п\'ять|пять|шість|шесть)\\s+(?:\\p{L}+\\s+)?' + N, 'u').exec(s);
  if (m) return BW[m[1]];
  if (/(?:^|[^\p{L}])(?:ще|еще|ещё)\s+(?:одна|одну|один)(?![\p{L}])/u.test(s)) return 1;
  return null;
}

// звіт про ЗАПАСИ цілим повідомленням: «Ворог здійснив накопичення … готовий до застосування. Брянська область — 18 балістичних…»
// (рядки зі списку не мають слів «накопичення/наявність», тож без цього кожен рядок ставав «пуском»)
const STOCK_MSG_RE = /накопичен|накоплен|зосереджен\p{L}*\s+(?:\p{L}+\s+){0,3}ракет|(?:в|у)\s+готовност|в\s+наявност|готов\p{L}*\s+до\s+застосуван|зберіга\p{L}*\s+(?:\p{L}+\s+){0,2}\d|трима\p{L}*\s+споряджен|арсенал/u;
function isStockMsg(t) {
  if (!STOCK_MSG_RE.test(t)) return false;
  // «пускових локаціях/майданчиках» — не пуск; справжній пуск у тому ж повідомленні — не звіт
  const rest = t.replace(/пусков\p{L}*\s+(?:локац|майданчик|площадк|позиц|установ)\p{L}*/gu, ' ');
  return !LAUNCH_RE.test(rest) && !/(?:^|[^\p{L}])(?:атакував|атакуют|атакують|летит|летить|курсом\s+на)/u.test(rest);
}
export function parseNews(rawText) {
  const events = [];
  if (isStockMsg(norm(stripEmoji(rawText)))) {   // запаси — облік у stock.js; тут лише можливі доставки зі списку
    extractDeliveryLists(stripEmoji(rawText), events);
    return events.filter(e => e.kind === 'delivery' && /достав|дов[еі]з|підв[еі]з|прибу/u.test(norm(rawText)));
  }
  const text = extractDeliveryLists(stripEmoji(rawText), events);
  // підліт: «Подлет после 22:00»
  const tm = /(?:подл[её]т|п[іи]дл[іи]т)\D{0,20}?(п[іи]сля|после|до)?\s*(\d{1,2})[:.](\d{2})/iu.exec(text);
  const tr = !tm && /(?:подл[её]т|п[іи]дл[іи]т)\D{0,12}?(?:через|за|~|≈|около|близько)\s*~?\s*(\d{1,3})\s*(?:хв|мин)/iu.exec(text);   // «підліт через ~40 хв»
  const note = tm ? ('підліт ' + (tm[1] ? (/до/i.test(tm[1]) ? 'до ' : 'після ') : 'близько ') + tm[2].padStart(2, '0') + ':' + tm[3])
    : tr ? ('підліт ~' + tr[1] + ' хв') : null;

  // кліни: розділяємо за ⚠️, крапками/знаками з пробілом, переносами та «+»
  const clauses = text.replace(/(\d)\s*гр\.?(?![\p{L}])/giu, '$1 груп').split(/\u2063+|\n|(?<!\d)\+|(?<!(?:^|\s)(?:од|обл|р-н|м|с|смт|ім|вул|ст|звч|звич)\.)(?<=[.!?])\s+/u).map(s => s.trim()).filter(Boolean);
  let lastEvs = [], ballCtx = false, ballOnly = null;   // ballOnly: «Балістика!» / «Швидкісна ціль!» окремим реченням — місце буде в наступному                                             // події останнього речення з БпЛА/БР — їм дописуємо «цілі» з наступного речення
  for (const clause of clauses) {
    const t = norm(clause).replace(/пусков\p{L}*\s+рубеж\p{L}*/gu, ' рубіж ');   // «борти будуть на пускових рубежах в Брянській області» — літаки, а не пуск БпЛА
    if (/накопич(?:ил|ен|ую|ує)/u.test(t) && !LAUNCH_RE.test(t) && !DELIV_RE.test(t)) continue;   // «накопичили 30 балістичних» — запас, а не пуск
    if (/(?:^|[^\p{L}])(?:якщо|если)\s.*(?:пуск|вил[іе]т|запуск)/u.test(t)) continue;   // міркування
    if (NEG_RE.test(t)) continue;                               // «відбій», «пусків не зафіксовано»
    // «Станом на сьогодні на Брянщині в готовності ~14 Іскандер-М…», «в наявності 310 реактивних БпЛА…» — це запаси, а не пуск/загроза (облік — у stock.js на сайті)
    if (STOCK_RE.test(t) && !LAUNCH_RE.test(t)) continue;
    if (/попереджен\p{L}*[^.!?]{0,80}не\s+отрим|не\s+отрим\p{L}*[^.!?]{0,40}попереджен|попереджен\p{L}*[^.!?]{0,40}(?:нема|відсутн)/u.test(t)) continue;
    if (ballOnly && t.length < 60 && !DRONE_RE.test(t) && !BALL_STRONG.test(t)) {
      const ro = regionObjIn(t.split(/→|->|—|–|\sна\s/u)[0]);
      if (ro) { const ev = { kind: 'ballistic', status: ballOnly, region: ro.name, regionId: ro.id, missiles: [], count: null, targets: targetsIn(t) }; events.push(ev); lastEvs = [ev]; ballOnly = null; continue; }
    }
    ballOnly = null;
    if (BALL_STRONG.test(t) && t.replace(/[^\p{L}\s]/gu, '').trim().split(/\s+/).length <= 3 && !regionObjIn(t) && !/(?:^|\s)(?:на|по|з|с|із)\s/u.test(t)) { ballOnly = THREAT_RE.test(t) ? 'threat' : 'launch'; continue; }
    // «Угроза баллистики с севера! Брянск» — короткий окремий рядок з регіоном уточнює балістику без регіону
    if (lastEvs.length && t.length < 28 && !LAUNCH_RE.test(t) && regionObjIn(t) && lastEvs.every(e => e.kind === 'ballistic' && !e.regionId)) {
      const ro = regionObjIn(t); lastEvs.forEach(e => { e.regionId = ro.id; e.region = ro.name; }); continue;
    }
    if (lastEvs.length && !DRONE_RE.test(t) && !BALL_STRONG.test(t) && (THREAT_RE.test(t) || /атакув|ударит|курсом|ц[іе]л(?:ь|і|я|и)(?![\p{L}])|напрям|направлен/u.test(t))) {
      const tg = targetsIn(t);                                  // «Ймовірно спробують атакувати Миколаївщину/Одещину.»
      if (tg.length) { lastEvs.forEach(e => { e.targets = [...new Set([...(e.targets || []), ...tg])]; }); continue; }
    }
    if (lastEvs.length && lastEvs.every(e => e.kind === 'drone') && JET_W.test(t) && !siteIn(t).length && !JET_NOSITE.some(([, , re]) => re.test(t)) && t.length < 90) {
      const extra = /серед\s+них|з\s+них|у\s+тому\s+числі|в\s+том\s+числе|частина|також|ще\s+(?:\d|один|одна|два)|і\s+реактив|та\s+реактив|\+/u.test(t) || lastEvs.some(e => e.droneType === 'shahed' && !e.jet) && !/^[^\p{L}\d]*(?:реактивн|швидкісн|джет)\p{L}*[^\p{L}\d]*$/u.test(t);
      const c = droneCounts(t), jn = c.jet ?? c.unq, tg = targetsIn(t);
      for (const e of lastEvs.slice()) {
        if (e.jet || e.via) { if (jn) e.jetN = Math.max(e.jetN || 0, jn); if (tg.length) e.targets = [...new Set([...(e.targets || []), ...tg])]; continue; }
        if (extra) {   // частина групи — реактивні: окремий рядок «з Орла через …», звичайні лишаються
          const j = { ...e, jet: true, normal: null, jetN: jn || null, targets: tg.length ? tg : e.targets, via: undefined };
          events.push(j); jetFix(j, events);
        } else {       // «Пуски з Брянська. Реактивні!» — уся група реактивна
          e.jet = true; if (jn) e.jetN = jn; else if (e.normal && !e.jetN) { e.jetN = e.normal; e.normal = null; }
          if (tg.length) e.targets = [...new Set([...(e.targets || []), ...tg])];
        }
      }
      continue;
    }
    // «Зафіксовано пуски з аеродрому Шаталово. / До 5х БпЛА.» — кількість наступним реченням
    if (lastEvs.length === 1 && lastEvs[0].kind === 'drone' && lastEvs[0].normal == null && lastEvs[0].jetN == null && t.length < 45 && !siteIn(t).length && /^[^\p{L}\d]*(?:(?:до|близько|приблизно|орієнтовно|десь|около)\s+)?~?\d{1,3}\s*(?:[-–]\s*\d{1,3}\s*)?[хx×]?\s*(?:бпла|шахед|груп|од|шт|герань|звичайн|реактивн)/u.test(t)) { applyCounts(lastEvs[0], t); if (lastEvs[0].jet && lastEvs[0].normal != null && !/звичайн/u.test(t)) { lastEvs[0].jetN = lastEvs[0].normal; lastEvs[0].normal = null; } continue; }
    const isThreat = THREAT_RE.test(t);
    const isLaunch = LAUNCH_RE.test(t);
    const prevBall = ballCtx; ballCtx = /ракетн\p{L}*\s+(?:небезпек|загроз|опасн)|балісти|баллисти/u.test(t) && !DRONE_RE.test(t);
    // «Пуски з Брянська, 2 групи» — без слова «шахед»: пускова локація БпЛА зі списку + пуск, без ознак ракет → це БпЛА
    const drone = DRONE_RE.test(t) || (isLaunch && !PLANE_RE.test(t) && !BALL_STRONG.test(t) && !/ракет|(?:^|[^\p{L}])кр(?![\p{L}])|крилат|калібр|х-?\d/u.test(t) && siteIn(t).length > 0)
      || (/(?:^|[^\p{L}])(?:ще\s+)?груп[аиу]?(?![\p{L}])/u.test(t) && !PLANE_RE.test(t) && !/ракет/u.test(t) && siteIn(t).length > 0);   // «Ще група з Приморська-Ахтарська»
    // «Ракета з Таганрогу курсом на Запоріжжя» — одиночна ракета з району пусків БР (не крилата) = балістика
    const fromM = /(?:^|\s)(?:з|із|с|со|из)\s+([^.!?,;()«»]+)/u.exec(t);
    const ballImplied = !drone && /(?:^|[^\p{L}])ракет/u.test(t) && !/крилат|калібр|калибр|(?:^|[^\p{L}])[хx]-?\s?\d{2}|[іиi]скандер-?\s?к(?![\p{L}])|циркон|онікс|оникс|кр(?![\p{L}])/u.test(t) && !!(fromM && regionObjIn(fromM[1]));
    const iskK = !drone && /[іиi]скандер-?\s?к(?![\p{L}])/u.test(t) && !!(fromM && regionObjIn(fromM[1]));   // «Іскандер-К з Курщини» — той самий комплекс, квадрат району пусків
    const ctxBall = prevBall && !drone && (isLaunch || isThreat) && !!(fromM && regionObjIn(fromM[1]));   // попереднє речення — «Ракетна небезпека!»
    const ball = BALL_STRONG.test(t) || ballImplied || iskK || ctxBall || (!drone && BALL_WEAK.test(t));
    const cargo = ball || drone || /ракет/u.test(t);
    // ── ДОСТАВКА (БР / шахеди): окремий тип події ──
    if (cargo && DELIV_RE.test(t) && /україн|зсу|партнер|сша(?![\p{L}])|patriot|петріот|пэтриот|atacms|атакмс|nasams|iris|f-?16|європ|евро|німеч|допомог|гуманітар|для\s+ппо|для\s+сил\s+оборон/u.test(t)) continue;   // поставки Україні — не про ворога
    if (cargo && DELIV_RE.test(t) && !(isLaunch && !/достав|ешелон|эшелон|потяг|поезд|вагон/u.test(t))) {
      // «Брянщина — 10 ракет, Воронежчина — 6 ракет» — кілька місць в одному реченні: кожне окремо, зі своєю кількістю
      const pairs = clause.match(/[—–-]\s*\d{1,4}\s/gu) || [];
      if (pairs.length > 1) {
        clause.split(/[,;]|\s(?:а|і|й|та)\s/u).forEach(seg => { const ts = norm(seg); if (/\d/.test(ts)) events.push(...parseDelivery(seg, ts, { ball, drone })); });
      } else events.push(...parseDelivery(clause, t, { ball, drone }));
      continue;
    }
    // Неявний пуск: канали часто пишуть без слова «пуск» — «Шахеди з Міллерово…», «Балістика з Курщини!», «Групи БпЛА з Курська…».
    // Рахуємо пуском, лише якщо після «з/із/с/из» стоїть відома пускова локація (для БпЛА) або регіон (для балістики).
    let implied = false;
    if (!isThreat && !isLaunch && (ball || drone)) {
      const fm = /(?:^|[\s(])(?:з|із|зі|с|со|из|від)\s+(?:район\p{L}*\s+|аеродром\p{L}*\s+|бок\p{L}*\s+|бік\p{L}*\s+)?([^.!?;()«»]+)/u.exec(t);
      if (fm && ((drone && siteIn(fm[1]).length) || (ball && !drone && regionObjIn(fm[1])))) implied = true;
      if (!implied && drone && !ball && /^\s*[^:—–]{3,40}?\s*[:—–]\s/u.test(t) && siteIn((/^\s*([^:—–]{3,40}?)\s*[:—–]\s/u.exec(t) || [])[1] || '').length && HAS_COUNT.test(t)) implied = true;   // «Брянськ: 4 реактивних»
      if (!implied && drone && !ball && JET_W.test(t) && JET_NOSITE.some(([, , re]) => re.test(t)) && /(?:^|\s)(?:з|із|зі|с|со|из)\s/u.test(t)) implied = true;   // «Реактивні з Бєлгородщини»
      if (!implied && ball && !drone && BALL_STRONG.test(t) && /(?:^|\s)(?:на|по|курсом\s+на)\s+\p{L}/u.test(t)) implied = true;
      if (!implied && ball && !drone && /^\s*[^:—–]{3,40}?\s*[:—–]\s/u.test(t) && regionObjIn((/^\s*([^:—–]{3,40}?)\s*[:—–]\s/u.exec(t) || [])[1] || '')) implied = true;   // «Курськ — пуск балістики»
      if (!implied && ball && !drone && MIG31_RE.test(t) && /кинджал|кинжал|[хx]-?47/u.test(t) && /(?:^|\s)(?:з|с)\s+м[іи]г/u.test(t)) implied = true;   // «Кинджали з МіГ-31К»   // «Балістика на Харків!» — вже в повітрі
    }
    if (!(isThreat || isLaunch || implied) || !(ball || drone)) continue;
    // дрон уже летить («реактивний з Брянської в район Городні», «вилетів на Брянщину», «5 шахедів з Міллерово на Харківщину») — це курс, а не пуск.
    // Без слова «пуск» пуском є лише сам майданчик («Шахеди з Міллерово», «Брянськ: 4 реактивних»), а не область, з якої дрон залітає
    if (drone && !ball && !STARTED.test(t) && (isThreat || isLaunch || implied) && (TRANSIT.test(t) || !/^\s*[^:—–]{3,40}?\s*[:—–]\s/u.test(t) && !/груп/u.test(t) && (VIA_OBL.test(t) || JET_W.test(t) && !siteIn(t).some(x => JET_SITES.has(x.id))))) { lastEvs = []; continue; }
    if (drone && ball && !isLaunch) continue;   // «загроза балістики з Брянська паралельно з БпЛА» — не про пуск дронів
    if (ball && drone && isLaunch && !isThreat) {                // «пуски шахедів та БР»: окремо додаємо балістику
      const where0 = /(?:^|\s)(?:з|із|с|со|из)\s+([^.!?,;()«»]+)/u.exec(t);
      const ros0 = []; for (const r of REGIONS) if (where0 && r.re.test(where0[1]) && !ros0.some(x => x.id === r.id)) ros0.push(r);
      const mis0 = MISSILES.filter(([, re]) => re.test(t)).map(([n]) => n);
      if (BALL_STRONG.test(t)) {
        if (!ros0.length) events.push({ kind: 'ballistic', status: 'launch', region: null, regionId: null, missiles: mis0 });
        else for (const ro of ros0) events.push({ kind: 'ballistic', status: 'launch', region: ro.name, regionId: ro.id, missiles: mis0 });
      }
    }
    const made = events.length;
    if (ball && !drone) {                         // ── БАЛІСТИКА ──
      const missiles = MISSILES.filter(([, re]) => re.test(t)).map(([n]) => n);
      // регіон беремо після «з/із/с/из» — щоб «типу С-300» не плутати з місцем
      const after = /(?:^|\s)(?:з|із|с|со|из)\s+([^.!?,;()«»]+)/u.exec(t);
      // «з Брянська та Курська» → по події на кожен регіон (кожен має свій квадрат на карті)
      const where = after ? after[1] : '';
      const ros = []; for (const r of REGIONS) if (r.re.test(where) && !ros.some(x => x.id === r.id)) ros.push(r);
      if (!ros.length) { const ld = /^\s*([^:—–]{3,40}?)\s*[:—–]\s/u.exec(t); const ro = ld && regionObjIn(ld[1]); if (ro) ros.push(ro); }
      const status = ((isLaunch || implied) && !isThreat) ? 'launch' : 'threat';
      // без конкретного району — напрямок («з півночі», «північно-східний напрямок») або носій (МіГ-31К); інакше лише якщо відома ціль
      const dir = ballDir(t);
      const carrier = MIG31_RE.test(t) ? 'з МіГ-31К' : null;
      const count = ballCount(t), targets = targetsIn(t);
      const base = { kind: 'ballistic', status, missiles, count, targets };
      if (carrier && !missiles.length) base.missiles = ['Кинджал'];
      if (!ros.length) events.push({ ...base, region: carrier || dir, regionId: null, carrier: carrier ? 'mig31' : null });
      else for (const ro of ros) events.push({ ...base, region: ro.name, regionId: ro.id });
      lastEvs = events.slice(made);
      continue;
    }
    if (drone) {                                  // ── БпЛА ──
      const droneAll = JET_W.test(t);
      // «реактивні» стоїть ПЕРЕД першим майданчиком і в реченні не згадано інших типів → стосується всіх майданчиків списку
      const jm0 = JET_W.exec(t), fs0 = Math.min(...SITES.map(x => { const m = x.re.exec(t); return m ? m.index : 1e9; }));
      const jetLead = !!jm0 && jm0.index < fs0 && !/звичайн|поршнев|класичн|(?:^|[^\p{L}])шахед|герань-?\s?2|geran-?\s?2/u.test(t.replace(JET_W, ' '));
      const segs = clause.split(/\s*[,;]\s*|\s+(?:та|и|і)\s+/u).filter(Boolean);
      // «Пуски 10 груп з Орла, Криму і Міллєрово»: число на початку — разом для всіх, Орлу його не приписуємо
      const s0 = norm(segs[0] || ''), f0 = siteIn(s0)[0], sum0 = !!f0 && HAS_COUNT.test(s0) && s0.search(/\d/) >= 0 && s0.search(/\d/) < s0.search(f0.re) && segs.length > 1 && segs.slice(1).every(sg => !/\d/.test(sg)) && segs.slice(1).some(sg => siteIn(norm(sg)).length || /(?:^|\s)крим/u.test(norm(sg)));
      let any = false, last = null, run = 0, open = [];   // run — скільки майданчиків підряд названо без числа
      for (const seg of segs) {
        const st = norm(seg);
        const sites = siteIn(st);
        let site = sites[0] || null;
        // Невідомі слова після «з/із/с» (Харківщини, Криму, Азовського, Мукачеве…) за майданчик НЕ вважаємо:
        // це регіони й міста, а не пускові локації. Майданчик — лише зі списку SITES.
        if (!site && JET_W.test(st)) {   // «Реактивні з Бєлгородщини» — майданчика там нема: пуск з Орла / Міллерово, а область — траса
          const jn = JET_NOSITE.find(([, , re]) => re.test(st));
          if (jn) { const to = SITES.find(x => x.id === jn[1]); const ev = { kind: 'drone', status: 'launch', site: to, via: VIA_NAME[jn[0]], groups: null, jet: true, droneType: 'shahed', possible: isThreat, targets: targetsIn(t), note, normal: null, jetN: null, unit: 'drones' };
            applyCounts(ev, st); if (ev.normal && !ev.jetN) { ev.jetN = ev.normal; ev.normal = null; } ev.jet = true; events.push(ev); last = ev; any = true; continue; }
        }
        if (!site) {            // «…з Міллерово, 8 реактивних» — сегмент без місця дописує кількість до попередньої події
          if (last && HAS_COUNT.test(st)) { if (run < 2 || !/\d/.test(st)) applyCounts(last, st); run = 0; }   // «з Шаталово та Курська, 10 груп» — 10 разом: жодному з них окремо не дописуємо
          continue;
        }
        const gm = /(\d{1,3})\s*груп/u.exec(st);
        const ev = {
          kind: 'drone', status: 'launch', site,
          groups: gm ? Number(gm[1]) : null,
          jet: JET_W.test(st) || (droneAll && (segs.length === 1 || segs.filter(sg => siteIn(norm(sg)).length).length === 1 || jetLead) && !/звичайн|поршнев|класичн/u.test(st)),   // «пуски реактивних з Орла 3 групи, Донецьк 3 групи» — «реактивних» на початку стосується всіх
          recap: RECAP_RE.test(t),   // «Відбулися пуски…» — підсумок уже відомих пусків
          droneType: BANDEROL_RE.test(t) ? 'banderol' : /shahed|шахед|герань|geran/u.test(t) ? 'shahed' : 'unknown',
          possible: isThreat,                       // «Можливі пуски …» — карта блимає як зазвичай, але в тексті підписано «можливі»
          targets: targetsIn(t),
          note,
          normal: null, jetN: null, unit: 'drones',
        };
        applyCounts(ev, st);
        if (sum0 && seg === segs[0]) { if (ev.jetN != null) ev.jet = true; ev.normal = ev.jetN = ev.groups = null; ev.unit = 'drones'; }
        if (run && (ev.normal != null || ev.jetN != null) && segs.filter(sg => /\d/.test(sg)).length === 1 && st.search(/\d/) > st.search(site.re)) { ev.normal = ev.jetN = ev.groups = null; ev.unit = 'drones'; }   // «з Орла, Міллерово та Гвардійського (10 груп)» — теж разом
        run = ev.normal != null || ev.jetN != null ? 0 : run + 1; open.push(ev);
        if (/\(\s*(?:йм\.?\s*)?(?:реактивн|звичайн)/u.test(st)) { if (JET_W.test(st)) open.forEach(e => { if (e.unk) { e.jet = true; e.jetN = e.normal; e.normal = null; e.unk = false; } }); open = []; }   // «Орла 3 групи, Гвардійське 2 групи (реактивні)» — дужки про обидва
        if (ev.jet && ev.normal != null && ev.jetN == null && !/звичайн|поршнев|класичн/u.test(st)) { ev.jetN = ev.normal; ev.normal = null; }   // «Гвардійське 2 групи» у списку реактивних
        events.push(ev);
        last = ev;
        jetFix(ev, events);
        any = true;
      }
      void any;
      lastEvs = events.slice(made);
    }
  }
  // реактивні — лише з «реактивних» майданчиків (після того, як усі кількості дописані)
  events.filter(e => e.kind === 'drone' && !e.via).forEach(e => jetFix(e, events));
  // «реактивні з Брянська 2 групи, Курська 3 групи» — обидва з Орла: в одному повідомленні це РІЗНІ групи → складаємо, траси перелічуємо
  for (let i = 0; i < events.length; i++) {
    const a = events[i]; if (a.kind !== 'drone' || !a.via || a._gone) continue;
    for (let j = i + 1; j < events.length; j++) {
      const b = events[j]; if (b.kind !== 'drone' || !b.via || b._gone || !b.site || b.site.id !== a.site.id || b.via === a.via || b.droneType !== a.droneType) continue;
      if (b.groups != null) a.groups = (a.groups || 0) + b.groups;
      if (b.jetN != null) a.jetN = (a.jetN || 0) + b.jetN;
      if (b.normal != null) a.normal = (a.normal || 0) + b.normal;
      a.via = a.via.replace(/ область$/, '') + ' та ' + b.via.replace(/ область$/, '') + (/ область$/.test(b.via) ? ' області' : '');
      if (b.targets && b.targets.length) a.targets = [...new Set([...(a.targets || []), ...b.targets])];
      b._gone = true;
    }
  }
  for (let i = events.length - 1; i >= 0; i--) if (events[i]._gone) events.splice(i, 1);
  // ── фільтр «маячні» ──
  // 1) підсумки/звіти про минулу атаку («У ніч на 26 листопада противник атакував… з Курської області. Збито…») — це не новий пуск і не загроза
  if (SUMMARY_RE.test(norm(text))) return events.filter(e => e.kind === 'delivery');
  if (isPlanMsg(norm(text))) return events.filter(e => e.kind === 'delivery' || (e.kind === 'drone' && e.possible && !e.groups));   // «ворог готує пуски шахедів з Ахтарська» — лишається «можливі пуски»
  // понад 12 балістичних з однієї області в одному дописі — це запаси або план («станом на сьогодні в Брянській області — 16»), а не пуск
  for (let i = events.length - 1; i >= 0; i--) if (events[i].kind === 'ballistic' && events[i].count > 12) events.splice(i, 1);
  // 2) балістика без району і без напрямку («Загроза балістики», «Балістика на Київ!», «Пуск балістики!») — не публікуємо: нема що показати
  return events.filter(e => !(e.kind === 'ballistic' && !e.region));
}
// Плани й прогнози («Ворог запланував масований удар… наявний ресурс: 29 балістичних з Брянської…», «Готується: …», «можливі цілі та озброєння») — це НЕ пуски й не тривога
const PLAN_MSG_RE = /(?:ворог|противник|рф|росі\p{L}*|росіян\p{L}*|враг)\s+(?:\p{L}+\s+){0,3}(?:заплан\p{L}*|плану\p{L}*|планир\p{L}*|готу(?:є|ють)\p{L}*|підготув\p{L}*|готовит\p{L}*|подготов\p{L}*|має\s+намір|намагатим\p{L}*)|(?:^|[^\p{L}])(?:готується|готуються|планується|заплановано)(?![\p{L}])|наявний\s+ресурс|загроз\p{L}*\s+на\s+(?:цю\s+)?ніч|(?:рашист|окупант|росіян)\p{L}*\s+підготув|буде\s+залучен|будуть\s+залучен|до\s+застосування\s+(?:\p{L}+\s+)?підгот|можлив\p{L}*\s+(?:ціл\p{L}*\s+(?:та|і|й)\s+озброєн|цілі\s+атак)|цілі\s+атак|(?:очікуємо|очікується|ожидаем|ожидается)\s+(?:\p{L}+\s+){0,2}(?:масован|комбінован|удар|атак|застосув)|протягом\s+(?:наступн\p{L}*\s+)?(?:ночі|доби|\d+\s*(?:-\s*\d+\s*)?год)/u;
function isPlanMsg(t) {
  if (PLAN_MSG_RE.test(t)) return true;
  // перелік трьох і більше видів озброєння з числами (разом 40+) без слова про здійснений пуск
  let n = 0, k = 0;
  for (const m of t.matchAll(/(?<![\d:.,-])(\d{1,3})\s*(?:[хx×]\s*)?(?:\p{L}+\s+){0,2}?(?:баліст|баллист|іскандер|искандер|ракет|крилат|калібр|циркон|кинджал|бандерол|борт|ударн|реактивн|[хx]-?\s?\d{2,3})/gu)) { n += +m[1]; k++; }
  return k >= 3 && n >= 40 && !/зафіксован\p{L}*\s+пуск|здійсн\p{L}*\s+пуск|відбул\p{L}*\s+пуск/u.test(t);
}
const SUMMARY_RE = /(?:^|[^\p{L}])(?:у|в)\s+ніч\s+(?:на|з)\s|(?:^|[^\p{L}])(?:в|у)\s+ночь\s+на\s|протягом\s+(?:ночі|доби|дня|минулої)|(?:ворог|противник|рф|росі\p{L}*)\s+(?:\p{L}+\s+){0,2}(?:атакував|атакувала|атакували|завдав|завдала|випустив|випустила|запустив|запустила|вдарив|вдарила|вдарили|обстріляв|обстріляла|обстріляли)(?![\p{L}])|станом\s+на\s+\d{1,2}[:.]\d{2}|(?:збито|збили|знешкоджено|подавлено|уражено)\s+(?:\p{L}+\s+){0,2}\d|повітрян\p{L}*\s+напад/u;

// ── Злиття подій одного повідомлення/запуску (максимум груп, об'єднання ракет) ──
// скільки насправді: найбільше число, яке підтвердив ще один канал («82 групи» в одного й «8» у решти → 8); пише лише один канал — його число
export function agreed(L) {
  const by = new Map(); L.forEach(([c, v]) => by.set(c, Math.max(by.get(c) || 0, v)));
  const s = [...by.values()].sort((a, b) => b - a); return s.length ? s[Math.min(1, s.length - 1)] : null;
}
export function mergeEvents(list) {
  const m = new Map();
  for (let e of list) {
    if (e.kind === 'drone' && e.possible) e = { ...e, groups: null, normal: null, jetN: null, unit: 'drones' };   // «~500 реактивних готують до пусків з Орла» — план: число не дописуємо до справжнього пуску
    const key = e.kind === 'drone' ? `drone|${e.site.id === 'bryansk' ? 'nyavlya' : e.site.id || e.site.name}` + (e.droneType === 'banderol' ? '|banderol' : '')
      : e.kind === 'delivery' ? (e.cargo.includes('ballistic') && (e.regionId === 'taganrog' || e.site.id === 'millerovo') ? 'deliv|ball|taganrog' : `deliv|${e.site.id || e.site.name}`)   // балістика в Ростовську: Таганрог, Міллерово чи просто область — одна партія
      : `bal|${e.status}|${e.region || 'any'}`;
    const o = m.get(key);
    if (!o) { m.set(key, { ...e, key, ...(e.kind === 'drone' ? { _v: [e] } : {}) }); continue; }
    if (o._v) { o._v.push(e); if (e.site.id === 'nyavlya') o.site = e.site; } else if (e.groups != null) o.groups = Math.max(o.groups || 0, e.groups);
    if (e.kind === 'drone') {
      o.possible = !!(o.possible && e.possible);
      o.recap = !!(o.recap && e.recap);                // підтверджений пуск перекриває «можливий»
      if (e.targets && e.targets.length) o.targets = [...new Set([...(o.targets || []), ...e.targets])];
    }
    if (e.jet) o.jet = true;
    if (e.note && !o.note) o.note = e.note;
    if (e.missiles) o.missiles = [...new Set([...(o.missiles || []), ...e.missiles])];
    if (e.kind === 'ballistic') {
      if (e.count != null) o.count = Math.max(o.count || 0, e.count);
      if (e.targets && e.targets.length) o.targets = [...new Set([...(o.targets || []), ...e.targets])];
    }
    if (e.kind === 'delivery') {
      o.cargo = [...new Set([...(o.cargo || []), ...(e.cargo || [])])];
      if (e.transport && !o.transport) o.transport = e.transport;
      if (e.count != null && (o.count == null || e.count > o.count)) { o.count = e.count; o.unitWagons = e.unitWagons; o.unitTrains = e.unitTrains; }
    }
  }
  // «загальну» тривогу без місця прибираємо, якщо є така сама з конкретним регіоном;
  // типи ракет із загальної тривоги додаємо до конкретних
  for (const o of m.values()) if (o._v) {
    // «32 БпЛА» і «24 групи» — різні одиниці: групи й штуки не змішуємо, перевага групам
    const gr = o._v.some(e => e.unit === 'groups' && (e.normal != null || e.jetN != null || e.groups != null)), L = o._v.filter(e => (e.unit === 'groups') === gr);
    // «3 групи» без типу і «3 групи реактивних» з того самого майданчика — ті самі, а не 3 + 3
    const hasJet = L.some(e => e.jetN != null), rows = L.map(e => e.unk && hasJet && e.jetN == null ? { ...e, jetN: e.normal, normal: null } : e);
    const val = f => agreed(rows.filter(e => e[f] != null).map(e => [e._ch || '', e[f]]));
    o.unit = gr ? 'groups' : 'drones'; o.normal = val('normal'); o.jetN = val('jetN'); o.groups = gr ? Math.max(o.normal || 0, o.jetN || 0) && (o.normal || 0) + (o.jetN || 0) || val('groups') : null;
    o.chs = new Set(o._v.map(e => e._ch || '')).size; delete o._v;
  }
  const out = [...m.values()];
  const located = out.filter(e => e.kind === 'ballistic' && e.status === 'threat' && e.region);
  const generic = out.filter(e => e.kind === 'ballistic' && e.status === 'threat' && !e.region);
  if (located.length && generic.length) {
    const mis = [...new Set(generic.flatMap(g => g.missiles || []))];
    located.forEach(e => { e.missiles = [...new Set([...(e.missiles || []), ...mis])]; });
    return out.filter(e => !generic.includes(e));
  }
  return out;
}

const rak = n => (n % 10 === 1 && n % 100 !== 11) ? 'ракета' : ([2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100)) ? 'ракети' : 'ракет';
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// ── Текст повідомлення для каналу ──
export function formatEvents(events, footerHtml) {
  const blocks = [];
  // балістика — першою: це найтерміновіше
  const hasLaunch = events.some(e => e.kind === 'ballistic' && e.status === 'launch');   // є пуск — «можливу загрозу» не дописуємо
  for (const status of hasLaunch ? ['launch'] : ['threat']) {
    const bs = events.filter(e => e.kind === 'ballistic' && e.status === status);
    if (!bs.length) continue;
    const onlyK = bs.every(e => (e.missiles || []).length && e.missiles.every(m => m === 'Іскандер-К'));   // крилаті «Іскандер-К» з тих самих комплексів
    const head = onlyK ? (status === 'launch' ? '🔴 <b>Пуск Іскандер-К</b>' : '🟡 Можливі пуски Іскандер-К') : status === 'launch' ? '🔴 <b>Пуск балістики</b>' : '🟡 Можлива загроза балістики';
    const lines = bs.map(b => {
      const mis = b.missiles && b.missiles.length ? b.missiles.join(' / ') : '';
      const n = b.count ? b.count : null;
      const what = n && mis ? n + '× ' + mis : n ? n + ' ' + rak(n) : mis;
      const place = b.carrier === 'mig31' ? '✈️ Носій: МіГ-31К' : '📍 ' + (b.region || '');
      return esc(place) + (what ? ' — ' + esc(what) : '') + (b.targets && b.targets.length ? ' → ' + esc(b.targets.join(' / ')) : '');
    });
    blocks.push(head + '\n' + lines.join('\n'));
  }
  const drones = events.filter(e => e.kind === 'drone');
  if (drones.length) {
    const types = new Set(drones.map(d => d.droneType));
    const allJet = drones.every(d => (d.jet || d.jetN) && !d.normal);
    const typeHead = allJet ? ' (реактивні)' : types.size === 1 && types.has('shahed') ? ' (Shahed)' : types.size === 1 && types.has('banderol') ? ' (Бандероль)' : '';
    const lines = drones.map(d => {
      const place = d.site.region ? `${d.site.name} (${d.site.region})` : d.site.name;
      const parts = [];
      if (types.size > 1 && d.droneType === 'banderol') parts.push('Бандероль');
      if (d.groups != null) parts.push(`${d.groups} ${plural(d.groups)}` + ((d.jet || d.jetN) && !d.normal ? ' реактивних' : ''));
      else if (d.normal || d.jetN) {                                   // «…з Курська, 3 групи» / «10 звичайних, 8 реактивних»
        const u = n => d.unit === 'groups' ? ' ' + plural(n) : '';
        if (d.normal) parts.push(`${d.normal}${u(d.normal)} звичайних`);
        if (d.jetN) parts.push(`${d.jetN}${u(d.jetN)} реактивних`);
      }
      if (d.jet && !d.jetN) parts.push('реактивні');
      if (d.via) parts.push('залітають через ' + d.via);
      if (d.possible) parts.push('можливі пуски');
      if (d.note) parts.push(d.note);
      return '📍 ' + esc(place) + (parts.length ? ' — ' + esc(parts.join(', ')) : '')
        + (d.targets && d.targets.length ? ' → ' + esc(d.targets.join(' / ')) : '');
    });
    blocks.push('🛵 <b>Пуски БпЛА' + typeHead + '</b>\n' + lines.join('\n'));
  }
  const dl = events.filter(e => e.kind === 'delivery');
  if (dl.length) {
    const CARGO = { shahed: 'БпЛА', ballistic: 'балістичні ракети', missile: 'ракети' };
    const lines = dl.map(d => {
      const place = d.site.region ? `${d.site.name} (${d.site.region})` : d.site.name;
      const cargo = (d.cargo || []).map(c => CARGO[c] || c).join(' + ');
      const det = [d.model ? d.model + (d.jet ? ', реактивні' : '') : d.jet ? 'реактивні' : (d.cargo || []).includes('shahed') ? 'Shahed' : null, (d.missiles || []).join(' / ') || null].filter(Boolean).join('; ');
      // доставка — завжди ПЛЮС до запасу на майданчику
      const cnt = d.count != null ? '+' + d.count + (d.unitWagons ? ' ваг.' : d.unitTrains ? ' ешел.' : '') + ' ' : '';
      return (d.transport === 'залізницею' ? '🚆 ' : d.transport === 'повітрям' ? '✈️ ' : d.transport === 'автотранспортом' ? '🚛 ' : '📦 ') + esc(place) + ' — ' + esc(cnt + cargo + (det ? ' (' + det + ')' : '') + (d.transport ? ', ' + d.transport : ''));
    });
    blocks.push('📦 Доставка на майданчики\n' + lines.join('\n'));
  }
  return blocks.length ? blocks.join('\n\n') + (footerHtml ? '\n\n' + footerHtml : '') : '';
}

// ── Що з новин варто публікувати зараз ──
// raw: [{ id, date, text }]; state.news.sent: { [key]: { t, g } }
// Повертає { events, stamps:[[key,{t,g}]], stats }. Нічого не змінює у state.
const TTL_MIN = { drone: 90, launch: 45, threat: 60, delivery: 180 };
// «Пуск балістики» — лише коли про нього пишуть щонайменше ДВА різні канали за 5 хв (або Повітряні Сили). Один канал часто поспішає:
// «Київ: балістика з Брянської» → за хвилину «працює ворожа ППО». Якщо вже двоє пишуть, що це робота ворожої ППО, — треба чотири.
// Непідтверджене не публікуємо й не запам'ятовуємо: щойно напише ще хтось, воно вийде на наступній передачі (за кілька секунд).
const ENEMY_AD_RE = /(?:працю|робот|работ)\p{L}*\s+(?:\p{L}+\s+){0,3}(?:ппо|пво|пеп\p{L}*|пев\p{L}*|пэв\p{L}*)(?![\p{L}])|в\s+режимі\s+(?:ппо|пев\p{L}*)|без\s+(?:пусків|швидкісних)/u;
const TALK_RE = /(?:^|[^\p{L}])(?:чу(?:ю|є|ємо|ли|л[аи])|кажуть|каже|пишуть|говор\p{L}*|думаю|гадаю|вважаю|считаю|здається|кажется|схоже|похоже|сподіва\p{L}*|надеюсь|боюсь|пам'?ят\p{L}*|нагад\p{L}*|напомин\p{L}*|прогноз\p{L}*|треба|потрібно|нужно|варто|стоит|щоб|чтобы|завтра|скоро|згодом|пізніше|позже|вночі|ночью|вранці|ввечері|вчора|учора|сьогодн\p{L}*|сегодня|реагу\p{L}*|готу\p{L}*|готов\p{L}*|чека\p{L}*|очіку\p{L}*|ожида\p{L}*|планує|планують|буде|будуть|будет|будут|піде|підуть|пойдет|пойдут|зможе|зможуть|може|можуть|может|могут|якщо|если|зазвичай|обычно|люблять|любят|коли|когда)(?![\p{L}])|(?:^|[^\p{L}])(?:після|после|ближче\s+до|ближе\s+к|не\s+раніше|не\s+раньше|починаючи\s+з|начиная\s+с)\s+\d{1,2}(?:[:.]\d{2}|\s*(?:год|ранку|ночі|утра|вечора))|(?:наступн|найближч|ближайш|следующ)\p{L}*\s+(?:\p{L}+\s+)?(?:годин|хвилин|час|минут|ніч|ноч)/u;
export const liveOnly = s => String(s || '').split(/(\n+|(?<=[.!?…‼❗])\s+)/u).map(q => q && TALK_RE.test(norm(q)) ? ' ' : q).join('');
export function confirmLaunches(events, enemyAd = new Set()) {
  const L = events.filter(e => e.kind === 'ballistic' && e.status === 'launch' && e._ch);
  const ok = e => {
    if (/kpszsu|повітрян\p{L}*\s+сил/u.test(e._ch)) return true;
    const same = L.filter(x => Math.abs(x._ts - e._ts) <= 5 * 60000 && (x.regionId === e.regionId || !x.regionId || !e.regionId || String(x.region || '').includes('напрямок') || String(e.region || '').includes('напрямок')));
    return new Set(same.map(x => x._ch)).size >= (enemyAd.size >= 2 ? 4 : 2);
  };
  return events.filter(e => !(e.kind === 'ballistic' && e.status === 'launch' && e._ch) || ok(e));
}
// Балістика — лише з цих двох каналів (як на мапі): решта пише «попередньо є виходи», «угроза / пуск» ще на етапі загрози.
// mapLaunch: «Пуск» з новин не публікуємо взагалі — про ракету пише ballSimPass, коли вона справді з'явилась на мапі.
export const BALL_CH = new Set(['kyiv_airdef', 'eradarrua']);
// Відбій загрози балістики: «Відбій загрози застосування балістичного озброєння [з півночі]», «відбій ракетної», «відбій загрози». dir: n — північ, s — південь, порожньо — усюди
export function ballOffIn(text, ch) {
  ch = String(ch || '').toLowerCase(); if (!/^(?:kyiv_airdef|eradarrua|kpszsu)$/.test(ch)) return null;
  let r = null;
  String(text || '').toLowerCase().replace(/<br\s*\/?>/g, '\n').replace(/<[^>]*>/g, ' ').split(/\n+|(?<=[.!?…])\s+/u).forEach(q => {
    if (!/(?:^|[^\p{L}])(?:відбій|отбой)(?![\p{L}])/u.test(q) || q.length > 160) return;
    if (/\?|(?:^|[^\p{L}])(?:буде|будет|очіку\p{L}*|чека\p{L}*|ожида\p{L}*|дай|дайте|давай\p{L}*|дава\p{L}*|клац\p{L}*|скоро|коли|якщо|щоб|зара|зараз|рано|не|без|до)(?![\p{L}])/u.test(q)) return;   // «буде відбій», «дай відбій», «не давали» — ще не відбій
    const bal = /балісти|балисти|швидкісн|скоростн|іскандер|искандер|циркон|кинджал|(?:^|[^\p{L}])ракетн\p{L}*/u.test(q), bare = ch !== 'kpszsu' && /^[^\p{L}]*(?:відбій|отбой)(?:\s+(?:загроз|угроз)\p{L}*)?[^\p{L}]*$/u.test(q);
    if (!bal && !bare) return;
    if (/(?:для|у|в|на|по)\s+\p{L}+(?:щин|ччин|ськ|цьк)\p{L}*/u.test(q)) return;   // відбій лише для однієї області
    const d = /північ|півноч|север|брянськ|брянщ|курськ|курщ|воронеж/u.test(q) ? 'n' : /півдн|південн|(?:^|[^\p{L}])юг|крим/u.test(q) ? 's' : '';
    if (!r || !d) r = { dir: r && r.dir !== d ? '' : d };
  });
  return r;
}
const southE = e => /crimea|krasnodar/.test(e.regionId || '') || /крим|півден|море|краснодар/iu.test(e.region || '');
export function pickNewEvents(raw, state, now, { maxAgeMin = 20, mapLaunch = false } = {}) {
  const sent = (state && state.news && state.news.sent) || {};
  const stats = { total: raw.length, fresh: 0, noDate: 0, parsed: 0 }, enemyAd = new Set();
  const events = [];
  for (const n of raw) {
    const ts = Date.parse(n.date);
    if (!isFinite(ts)) { stats.noDate++; continue; }            // без дати не ризикуємо повторами
    if (now - ts > maxAgeMin * 60000 || ts - now > 10 * 60000) continue;
    stats.fresh++;
    let ev = parseNews(n.text);
    // пуск балістики — лише якщо він є і без речень-розмов, прогнозів та порад («чую балістику після 22:35», «думаю…», «реагуємо на…»)
    if (ev.some(e => e.kind === 'ballistic' && e.status === 'launch') && !parseNews(liveOnly(n.text)).some(e => e.kind === 'ballistic' && e.status === 'launch')) ev = ev.filter(e => !(e.kind === 'ballistic' && e.status === 'launch'));
    if (n.ch) ev = ev.filter(e => e.kind !== 'ballistic' || (BALL_CH.has(String(n.ch).toLowerCase()) && !(mapLaunch && e.status === 'launch')));
    if (n.ch) ev.forEach(e => { e._ch = String(n.ch).toLowerCase(); e._ts = ts; });
    if (n.ch && ENEMY_AD_RE.test(norm(n.text)) && now - ts < 6 * 60000) enemyAd.add(String(n.ch).toLowerCase());
    stats.parsed += ev.length;
    events.push(...ev);
  }
  // після відбою загроза, про яку писали раніше, вже не актуальна
  const offs = raw.map(n => { const o = n.ch && ballOffIn(n.text, n.ch), ts = Date.parse(n.date); return o && ts <= now + 60000 && now - ts < 3 * 3600000 ? { ts, dir: o.dir } : null; }).filter(Boolean);
  const over = e => e.kind === 'ballistic' && e._ts && offs.some(o => o.ts > e._ts && (!o.dir || (o.dir === 's') === southE(e)));
  const merged = mergeEvents(confirmLaunches(events.filter(e => !over(e)), enemyAd));
  const out = [], stamps = [];
  for (const e of merged) {
    if (e.kind === 'delivery' && e.site.name === 'місце не уточнено') continue;   // доставку без місця не публікуємо (облік запасів на сайті рахується окремо)
    const ttl = (e.kind === 'drone' ? TTL_MIN.drone : TTL_MIN[e.status] || 60) * 60000;
    const prev = sent[e.key];
    // БпЛА: одна хвиля з майданчика — один пост. Ще раз — лише коли з'явилась кількість або її стало щонайменше вдвічі більше
    const dr = e.kind === 'drone', g = dr ? (e.normal || 0) + (e.jetN || 0) || e.groups || 0 : e.groups || 0;
    if (dr && !g && !e.possible && e.chs === 1 && e._ch) continue;   // один канал і без числа — чекаємо другого
    const more = dr && prev && prev.g ? g >= prev.g * 2 : g > ((prev && prev.g) || 0);
    const mis = (e.missiles || []).length;
    const moreMis = mis > ((prev && prev.m) || 0);              // з'явився новий тип ракети — це нова інформація
    const moreCnt = e.kind === 'delivery' && (e.count || 0) > ((prev && prev.c) || 0);   // доставка: число зросло (40 → 70)
    const confirmed = !!(prev && prev.p && !e.possible);          // було «можливі пуски», тепер — пуск
    if (prev && now - prev.t <= ttl && !more && !moreMis && !moreCnt && !confirmed) continue;   // уже публікували нещодавно
    if (e.recap && prev && now - prev.t <= 4 * 3600000 && !more && !moreCnt) continue;     // «Відбулися пуски…» — підсумок того, що вже публікували
    out.push(e);
    stamps.push([e.key, { t: now, g, m: mis, c: e.count || 0, p: e.possible ? 1 : 0 }]);
  }
  return { events: out, stamps, stats, active: merged, off: offs.filter(o => !o.dir).reduce((a, o) => Math.max(a, o.ts), 0) };
}

// ── Тригери для карти: що саме підсвітити блимаючим квадратиком ──
// drone → синій (точка пуску БпЛА), ballistic → червоний (регіон пуску балістики).
// Крилаті ракети / Ту-95 / стратегічні аеродроми сюди не потрапляють взагалі.
// threatToo=false — червоні квадрати лише для підтверджених пусків, без «загрози».
export function toMapTriggers(events, { threatToo = true } = {}) {
  const out = [], seen = new Set();
  for (const e of events || []) {
    let t = null;
    if (e.kind === 'drone' && e.site && e.site.id) t = { kind: 'drone', siteId: e.site.id };
    else if (e.kind === 'ballistic' && e.regionId && (threatToo || e.status === 'launch')) t = { kind: 'ballistic', regionId: e.regionId };
    if (!t) continue;
    const k = t.kind + '|' + (t.siteId || t.regionId);
    if (!seen.has(k)) { seen.add(k); out.push(t); }
  }
  return out;
}

// ── Окремі скріни пусків БпЛА ──
// Координати — з AIRBASES на сайті (де стоїть маркер аеродрому). Майданчики без маркера (Єйськ, Брянськ…) сюди не входять.
export const SITE_COORDS = {
  gvard: [45.112869, 33.976757], chauda: [45.002157, 35.839296], akhtarsk: [46.057578, 38.229532],
  berdyansk: [46.812301, 36.753085], donetsk: [48.073588, 37.727429], millerovo: [48.953259, 40.296037],
  kursk: [51.753603, 36.291073], nyavlya: [52.82544, 34.4996], orel: [52.97, 36.07],
  shatalovo: [54.334013, 32.47851], saky: [45.133333, 33.583333],
};
// Зони пусків без аеродрому (акваторії): на карті — тимчасова точка в морі, у доставці участі не беруть.
export const ZONE_COORDS = { azov: [46.25, 36.55] };
// events — це pick.active (злиті події). Повертає по одному завданню на аеродром, де відома кількість БпЛА.
export function toLaunchShots(events) {
  const out = [];
  for (const e of events || []) {
    if (e.kind !== 'drone' || !e.site || !(SITE_COORDS[e.site.id] || ZONE_COORDS[e.site.id])) continue;
    const normal = e.normal || 0, jetN = e.jetN || 0;
    if (!normal && !jetN) continue;
    const [lat, lng] = SITE_COORDS[e.site.id] || ZONE_COORDS[e.site.id];
    out.push({ key: e.key, siteId: e.site.id, name: e.site.name, region: e.site.region || null, lat, lng, normal, jetN, unit: e.unit || 'drones', note: e.note || null, droneType: e.droneType || null, possible: !!e.possible, via: e.via || null, targets: e.targets || [] });
  }
  return out;
}
// підпис до фото
export function formatShotCaption(j, footerHtml) {
  const unit = n => j.unit === 'groups' ? plural(n) : '';
  const parts = [];
  if (j.normal) parts.push(`${j.normal} ${unit(j.normal)} звичайних`.replace('  ', ' '));
  if (j.jetN) parts.push(`${j.jetN} ${unit(j.jetN)} реактивних`.replace('  ', ' '));
  const place = j.region ? `${j.name} (${j.region})` : j.name;
  const way = (j.via ? 'залітають через ' + j.via : '') + (j.targets && j.targets.length ? (j.via ? ' → ' : '→ ') + j.targets.join(' / ') : '');
  return '🚀 ' + (j.droneType === 'banderol' ? 'Пуск Бандеролей' : 'Пуск БпЛА') + ' — ' + esc(place) + '\n' + esc(parts.join(' + ')) + (way ? '\n' + esc(way) : '') + (j.note ? '\n' + esc(j.note) : '') + (footerHtml ? '\n\n' + footerHtml : '');
}


// ══════════════════════════════════════════════════════════════
// ── ОБЛІК ДОСТАВКИ ПО АЕРОДРОМАХ (для попапа на карті) ──
// Правила:
//  • числа з різних повідомлень за ОДИН день по одному місцю/типу не складаємо, а беремо як «оновлення загальної кількості»:
//    було 40, пізніше написали 70 → додаємо 30 (разом 70). Менше або те саме число (повтор з іншого каналу) ігноруємо.
//  • без вказаного місця («доставили 70 шахедів») ділимо порівну між усіма аеродромами з маркером на карті;
//  • лише область/регіон («в Крим», «на Брянщину») — ділимо між аеродромами цього регіону;
//  • вагони та ешелони рахуємо окремо від штук; значення з поділом/оцінкою позначаємо як «орієнтовні» (Est).
// ══════════════════════════════════════════════════════════════
const SITE_TO_MAP = { yeysk: 'akhtarsk', bryansk: 'nyavlya', morozovsk: 'millerovo' };   // майданчики без маркера → найближчий із маркером
const REGION_TO_SITES = {
  kursk: ['kursk'], bryansk: ['nyavlya'], oryol: ['orel'], smolensk: ['shatalovo'], krasnodar: ['akhtarsk'],
  crimea: ['gvard', 'chauda', 'saky'], donetsk: ['donetsk'], taganrog: ['millerovo'],
};
const kyivDay = ts => new Date(ts).toLocaleDateString('en-CA', { timeZone: 'Europe/Kyiv' });
const hashStr = s => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; };

// ділить n на ids порівну; залишок розкидає по колу (зсув залежить від salt, щоб «зайві» не діставались завжди першим)
function splitEven(n, ids, salt) {
  const k = ids.length, base = Math.floor(n / k), rem = n % k, off = hashStr(salt) % k;
  const out = ids.map(id => [id, base]);
  for (let i = 0; i < rem; i++) out[(off + i) % k][1] += 1;
  return out.filter(([, v]) => v > 0);
}

// куди віднести подію: масив id аеродромів, [] = «усі» (пул), null = місце відоме, але маркера на карті нема
function deliveryTargets(ev) {
  const sid = ev.site && ev.site.id;
  if (sid) { const m = SITE_COORDS[sid] ? sid : SITE_TO_MAP[sid]; return m ? { ids: [m], est: false, key: m } : null; }
  if (ev.regionId) { const ids = REGION_TO_SITES[ev.regionId]; return ids ? { ids, est: ids.length > 1, key: ev.regionId } : null; }
  if (ev.site && ev.site.name && ev.site.name !== 'місце не уточнено') return null;
  return { ids: Object.keys(SITE_COORDS), est: true, key: 'pool' };
}

// raw: [{ date, text }]. Повертає { today, bySite: { [siteId]: { days:{ 'YYYY-MM-DD': {drone,droneEst,ballistic,ballisticEst,missile,missileEst,wagons,trains} }, transports[], models[], lastTs, lastDelta } } }
export function aggregateDeliveries(raw, { now = Date.now(), days = 7 } = {}) {
  const from = now - days * 864e5;
  const items = (raw || []).map(n => ({ ts: Date.parse(n.date), text: stripEmoji(n.text) }))
    .filter(n => isFinite(n.ts) && n.ts >= from && n.ts <= now + 10 * 60000 && DELIV_RE.test(norm(n.text)))
    .sort((a, b) => a.ts - b.ts);
  const bySite = {}, groups = new Map();
  const site = id => bySite[id] || (bySite[id] = { days: {}, transports: [], models: [], lastTs: 0, lastDelta: 0 });
  const add = (id, day, metric, n) => { const d = site(id).days[day] || (site(id).days[day] = {}); d[metric] = (d[metric] || 0) + n; };
  const kindOf = ev => (ev.cargo || []).includes('shahed') ? 'drone' : (ev.cargo || []).includes('ballistic') ? 'ballistic' : 'missile', placed = new Set();
  for (const it of items) {
    it.ev = parseNews(it.text).filter(ev => ev.kind === 'delivery');
    for (const ev of it.ev) { const tg = deliveryTargets(ev); if (tg && tg.key !== 'pool') placed.add(kyivDay(it.ts) + '|' + kindOf(ev) + '|' + ev.count); }
  }
  for (const it of items) {
    const day = kyivDay(it.ts);
    for (const ev of it.ev) {
      const tg = deliveryTargets(ev);
      if (!tg) continue;
      const kind = kindOf(ev);
      const unit = ev.unitWagons ? 'wagons' : ev.unitTrains ? 'trains' : 'items';
      const metric = unit === 'items' ? kind : unit;
      if (tg.key !== 'pool') for (const id of tg.ids) {
        const s = site(id);
        if (ev.transport && !s.transports.includes(ev.transport)) s.transports.push(ev.transport);
        if (ev.model && !s.models.includes(ev.model)) s.models.push(ev.model);
        s.lastTs = Math.max(s.lastTs, it.ts);
      }
      if (ev.count == null) continue;
      if (tg.key === 'pool' && placed.has(day + '|' + kind + '|' + ev.count)) continue;   // без місця, але той самий обсяг того дня вже є з місцем — повтор
      const gk = day + '|' + metric + '|' + (tg.key === 'millerovo' ? 'taganrog' : tg.key);   // Міллерово = Ростовська область
      // кожна доставка — ПЛЮС (довезли 130 → +130); той самий обсяг того ж дня від іншого каналу — повтор, не рахуємо
      if ((metric === 'ballistic' && ev.count > 80) || (metric === 'missile' && ev.count > 120) || (metric === 'drone' && ev.count > 1000)) continue;   // нереальні числа (запаси/річні підсумки) — не доставка
      const g = groups.get(gk) || { seen: new Set(), max: 0 };
      if (g.seen.has(ev.count)) continue;
      g.seen.add(ev.count); groups.set(gk, g);
      const delta = ev.count; g.max += delta;
      const parts = tg.ids.length === 1 ? [[tg.ids[0], delta]] : splitEven(delta, tg.ids, gk + ':' + g.max);
      for (const [id, v] of parts) {
        add(id, day, metric + (tg.est && unit === 'items' ? 'Est' : ''), v);
        const s = site(id); s.lastTs = Math.max(s.lastTs, it.ts); s.lastDelta = v;
      }
    }
  }
  return { today: kyivDay(now), bySite };
}

// підсумок по одному аеродрому: { today:{...}, week:{...}, transports, models, lastTs, lastDelta }
export function siteSummary(agg, siteId) {
  const s = agg && agg.bySite[siteId];
  const sum = days => days.reduce((a, d) => { for (const k in d) a[k] = (a[k] || 0) + d[k]; return a; }, {});
  if (!s) return { today: {}, week: {}, transports: [], models: [], lastTs: 0, lastDelta: 0 };
  return { today: s.days[agg.today] || {}, week: sum(Object.values(s.days)), transports: s.transports, models: s.models, lastTs: s.lastTs, lastDelta: s.lastDelta };
}

// ══════════════════════════════════════════════════════════════
// ── ПІДСУМОК О 00:00 (загальна інформація до теплової карти) ──
// facts = midnightFacts(news, live, { now }):
//   news — [{ date, text }] новини за добу (рахуємо останні `hours` годин);
//   live — стан головної мапи зараз (window.__midnightState()): { drones, missiles, ballistic, strategic:{tu95:n,…}, ships:[{sea}] }
// Правила:
//   • на мапі є БпЛА → «БпЛА зафіксовані в повітряному просторі, можливі пуски протягом ночі», нема → «не зафіксовано»;
//   • були повідомлення про виліт стратегічної авіації (Ту-95/160/22М3, МіГ-31К) → «були зафіксовані вильоти»;
//   • балістика: пуски / загроза з новин за добу (+ балістика на мапі);
//   • флот у Чорному/Азовському (Каспійському) морі → «флот активний».
// ══════════════════════════════════════════════════════════════
const STRAT_TYPES = [
  ['Ту-95МС',  /ту-?\s?95/u], ['Ту-160', /ту-?\s?160/u], ['Ту-22М3', /ту-?\s?22/u], ['МіГ-31К', /м[іи]г-?\s?31/u],
];
const STRAT_RE   = /ту-?\s?95|ту-?\s?160|ту-?\s?22|м[іи]г-?\s?31|стратег\p{L}*\s+(?:авіац|авиац|бомбард)|стратегическ\p{L}*\s+авиац|(?:^|[^\p{L}])стратег(?:и|ів|ам|ами|ах|а)?(?![\p{L}])|(?:^|[^\p{L}])с\.\s?а\.?(?![\p{L}])/u;
const STRAT_OUT  = /виліт|вилет|вилітає|вилітіл|вилетіл|злет|зліт|взл[её]т|злетіл|підняли|піднялис|подн[яи]лис|(?:в|у)\s+повітр[іяї]|(?:в|у)\s+воздух|бойов\p{L}*\s+(?:курс|чергув)|на\s+курс/u;
const STRAT_TRAIN  = /тренуван|тренировк|навчальн|навчан|учени[йяеі]|учебн|патрулюв|патрулир|без\s+загроз|без\s+угроз|японськ\p{L}*\s+мор|охотськ\p{L}*\s+мор|берингов|баренцов|норвезьк\p{L}*\s+мор|тихо(?:му|го)\s+океан|арктик/u;
const STRAT_RELOC  = /передислок|перебаз|переліт|перелет|перегін|перегон|поверта\p{L}*\s+на\s+(?:ае\.?|аеродром)|повернувс\p{L}*\s+на\s+(?:ае\.?|аеродром)/u;
const STRAT_COMBAT = /рубеж|рубіж|пусков|маневр|(?:^|[^\p{L}])пуск|запуск|х-?\s?101|х-?\s?555|крилат|курс\p{L}*\s+на\s+захід|у\s+бік\s+україн|бойов/u;
const STRAT_END  = /відб[іи]й|посадк|повернул|повернув|приземл|сіл[иа]\s+на\s+аеродром/u;
const FLEET_RE   = /флот|корабл|корабел|ракетоносі|ракетоносц|носі\p{L}*\s+калібр|калібр|підводн|подводн|(?:^|[^\p{L}])нк(?![\p{L}])/u;
const FLEET_ON   = /вийш|вийд|вихід|вивед|вивели|акватор|(?:в|у)\s+мор[іе]|на\s+бойов|вахт/u;
const FLEET_OFF  = /нем[аєе]є?(?![\p{L}])|відсутн|не\s+вияв|не\s+зафікс|повернул|зайшл|в\s+базі|у\s+базі|на\s+базі|0\s+носі|відб[іи]й/u;
const SEAS = [['Чорного моря', /чорн\p{L}*\s+мор|черн\p{L}*\s+мор/u], ['Азовського моря', /азовськ|азовск/u], ['Каспійського моря', /каспі|каспи/u]];
const CLAUSE_SPLIT = /\u2063+|\n|\+|(?<!(?:^|\s)од\.)(?<=[.!?])\s+/u;

export function midnightFacts(news, live, { now = Date.now(), hours = 24 } = {}) {
  live = live || {};
  const strat = new Set(), seas = new Set(), evs = [], train = new Set(), reloc = new Set(), combat = new Set();
  let fleet = false;
  for (const n of news || []) {
    const ts = Date.parse(n.date);
    if (!isFinite(ts) || now - ts > hours * 3600e3 || ts - now > 10 * 60000) continue;
    const text = stripEmoji(n.text);
    evs.push(...parseNews(n.text).filter(e => e.kind === 'ballistic'));
    // стратегічна авіація: тип польоту визначаємо по ВСЬОМУ повідомленню (уточнення «здійснюють тренування» часто в наступному рядку)
    const full = norm(text);
    let msgKind = null;
    if (STRAT_RE.test(full) && !/(?:^|[^\p{L}])(?:можлив|ймовірн|загроз)\p{L}*\s+(?:виліт|вилет|злет)/u.test(full)) {
      const types = STRAT_TYPES.filter(([, re]) => re.test(full)).map(([nm]) => nm);
      if (STRAT_TRAIN.test(full)) { msgKind = 'train'; types.forEach(x => train.add(x)); }
      else if (STRAT_RELOC.test(full) && !STRAT_COMBAT.test(full)) { msgKind = 'reloc'; types.forEach(x => reloc.add(x)); }
      else if (STRAT_COMBAT.test(full) && !NEG_RE.test(full)) types.forEach(x => combat.add(x));
    }
    for (const clause of text.split(CLAUSE_SPLIT).map(x => x.trim()).filter(Boolean)) {
      const t = norm(clause);
      if (!msgKind && STRAT_RE.test(t) && STRAT_OUT.test(t) && !STRAT_END.test(t) && !NEG_RE.test(t)) {
        const found = STRAT_TYPES.filter(([, re]) => re.test(t)).map(([nm]) => nm);
        (found.length ? found : ['стратегічна авіація']).forEach(x => strat.add(x));
      }
      if (FLEET_RE.test(t) && !FLEET_OFF.test(t) && !NEG_RE.test(t)) {
        const sea = SEAS.filter(([, re]) => re.test(t)).map(([nm]) => nm);
        if (FLEET_ON.test(t) || (sea.length && /калібр|ракетоносі|ракетоносц/u.test(t))) { fleet = true; sea.forEach(x => seas.add(x)); }
      }
    }
  }
  const bal = mergeEvents(evs).filter(e => e.kind === 'ballistic');
  const uniq = a => [...new Set(a.filter(Boolean))];
  const liveStrat = Object.entries(live.strategic || {}).filter(([, v]) => v > 0);
  const ships = live.ships || [];
  ships.forEach(sh => { if (sh && sh.sea) seas.add(sh.sea); });
  return {
    air: { drones: live.drones || 0, missiles: live.missiles || 0, ballistic: live.ballistic || 0 },
    // «виліт» того самого типу, що й тренування/передислокація, без бойових ознак — це той самий політ (уточнили пізніше)
    strat: { departed: [...strat].filter(x => combat.has(x) || !(train.has(x) || reloc.has(x))), train: [...train], reloc: [...reloc], combat: [...combat], live: liveStrat },
    ballistic: {
      launches: uniq(bal.filter(e => e.status === 'launch').map(e => e.region || 'місце не уточнено')),
      threats: uniq(bal.filter(e => e.status === 'threat').map(e => e.region || 'місце не уточнено')),
      missiles: uniq(bal.flatMap(e => e.missiles || [])),
    },
    fleet: { active: fleet || ships.length > 0, seas: [...seas], live: ships.length },
    booms: Array.isArray(live.booms) ? live.booms.filter(b => b && b[0]) : null,   // [[місто, кількість епізодів]] — вибухи за добу
  };
}

const STRAT_LIVE_NAME = { tu95: 'Ту-95МС', tu160: 'Ту-160', tu22m3: 'Ту-22М3', tu22: 'Ту-22М3', mig31: 'МіГ-31К', sa: 'стратеги (тип не уточнено)' };
export function formatMidnight(f, { now = Date.now(), footerHtml } = {}) {
  const [y, m, d] = kyivDay(now).split('-');
  const L = ['🌙 Станом на 00:00, ' + d + '.' + m + '.' + y, ''];
  // повітряний простір
  L.push(f.air.drones > 0
    ? '🛵 БпЛА зафіксовані в повітряному просторі України (' + f.air.drones + '), можливі пуски протягом ночі.'
    : '✅ У повітряному просторі України БпЛА не зафіксовано.');
  if (f.air.missiles > 0) L.push('🚀 Ракети в повітряному просторі: ' + f.air.missiles + '.');
  // стратегічна авіація
  // уточнюємо, ЩО саме було: бойовий виліт / тренування / передислокація — а не просто «були вильоти»
  const sl = f.strat.live.map(([k, v]) => (STRAT_LIVE_NAME[k] || k) + (v > 1 ? ' ×' + v : ''));
  const tr = f.strat.train || [], rl = f.strat.reloc || [], cb = f.strat.combat || [];
  const dep = f.strat.departed.filter(x => x !== 'стратегічна авіація' || (!tr.length && !rl.length));
  const nm = a => a.filter(x => x !== 'стратегічна авіація');
  const lst = a => nm(a).length ? ' (' + esc(nm(a).join(', ')) + ')' : '';
  if (dep.length) L.push((cb.length ? '✈️🔴 Були зафіксовані бойові вильоти стратегічної авіації' : '✈️ Були зафіксовані вильоти стратегічної авіації') + lst(dep) + '.');
  if (tr.length) L.push('🎯 Стратегічна авіація проводила тренування' + lst(tr) + ' — без загрози для України.');
  if (rl.length) L.push('🔁 Передислокація стратегічної авіації' + lst(rl) + '.');
  if (sl.length) L.push('🛩 Зараз у повітрі: ' + esc(sl.join(', ')) + (!dep.length && tr.length ? ' (тренування).' : '.'));
  if (!dep.length && !tr.length && !rl.length && !sl.length) L.push('✈️ Вильотів стратегічної авіації не зафіксовано.');
  // балістика
  const b = f.ballistic, mis = b.missiles.length ? ' (' + esc(b.missiles.join(' / ')) + ')' : '';
  if (b.launches.length) L.push('🚀🔴 Були пуски балістики з: ' + esc(b.launches.join(', ')) + mis + '.');
  if (b.threats.length) L.push('🚨 Загроза застосування балістики: ' + esc(b.threats.join(', ')) + (b.launches.length ? '' : mis) + '.');
  if (f.air.ballistic > 0) L.push('🚀 Балістика в повітряному просторі: ' + f.air.ballistic + '.');
  if (!b.launches.length && !b.threats.length && !(f.air.ballistic > 0)) L.push('🟢 Загрози балістики не зафіксовано.');
  // вибухи за добу (з новин)
  if (f.booms) L.push(f.booms.length ? '💥 Вибухи за добу: ' + esc(f.booms.map(([n, c]) => n + (c > 1 ? ' (' + c + ')' : '')).join(', ')) + '.' : '💥 Вибухів за добу в новинах не зафіксовано.');
  // флот
  L.push(f.fleet.active
    ? '🚢 Флот активний — виведено в ' + (f.fleet.seas.length ? 'акваторію ' + esc(f.fleet.seas.join(' та ')) : 'море') + '.'
    : '⚓ Вихід флоту в море не зафіксовано.');
  return L.join('\n') + (footerHtml ? '\n\n' + footerHtml : '');
}

// ── ПРИКЛАДИ ПОВІДОМЛЕНЬ (без емодзі; з емодзі розбір працює так само — вони відкидаються) ──
// mins — «скільки хвилин тому» від now. Корисно для перевірки: node launches.mjs --demo
export function makeSampleNews(now = Date.now()) {
  const m = (mins, text, ch) => ({ id: 'demo' + mins + ch, date: new Date(now - mins * 60000).toISOString(), text, channel: ch });
  return [
    m(1700, 'На Курськ доставили 25 шахедів залізницею', 'канал А'),                                   // вчора → потрапить у «за 7 днів»
    m(320, 'Шахеди. На Нявлю доставили ешелон з шахедами, близько 40 одиниць', 'канал А'),
    m(300, 'Нявля: надійшов ешелон із шахедами, 40 шт.', 'канал Б'),                                    // повтор з іншого каналу — не дублюється
    m(260, 'Приморсько-Ахтарськ: доставка шахедів залізницею, 2 ешелони', 'канал А'),
    m(200, 'Доставили 40 шахедів, розподіляють по аеродромах', 'канал В'),                              // без місця → порівну між аеродромами
    m(90,  'Оновлення: доставлено вже 70 шахедів. Розвантаження триває', 'канал В'),                    // було 40, стало 70 → додаємо 30
    m(75,  'Доставка шахедів на аеродроми:\n- Орел (Цимбулово) — 70 одиниць (Герань-4/5);\n- Курськ (Халіно) — 30 одиниць\n- Міллерово — 20 одиниць', 'канал Г'),
    m(60,  'Іл-76 завіз 25 шахедів до Шаталового', 'канал А'),
    m(50,  'Донецьк: доставка 20 шахедів автотранспортом', 'канал Б'),
    m(25,  'Донецьк: доставили вже 35 шахедів', 'канал Б'),                                             // +15
    m(40,  'На Брянщину залізницею привезли БР Іскандер, 12 одиниць', 'канал А'),
    m(35,  'Залізницею в Крим доставили 30 шахедів', 'канал В'),                                        // область → між аеродромами Криму
    m(20,  '⚠️🚆 Бердянськ — прибув потяг з шахедами 🇷🇺, 15 одиниць ⚠️', 'канал А'),                    // емодзі відкидаються
    m(10,  'Пуск шахедів з Міллерово, 10 звичайних, 8 реактивних', 'канал А'),                          // це пуск, а не доставка — в облік не йде
  ];
}

// node launches.mjs --demo
if (typeof process !== 'undefined' && process.argv && process.argv[1] && /launches[^/\\]*\.mjs$/.test(process.argv[1]) && process.argv.includes('--demo')) {
  const now = Date.now(), agg = aggregateDeliveries(makeSampleNews(now), { now });
  for (const id of Object.keys(SITE_COORDS)) console.log(id.padEnd(10), JSON.stringify(siteSummary(agg, id).today), JSON.stringify(siteSummary(agg, id).transports));
}
