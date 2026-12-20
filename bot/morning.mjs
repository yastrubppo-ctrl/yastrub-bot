// Ранкове зведення ночі: цифри зі звіту Повітряних сил («У ніч на 20 грудня (з 18:00 19 грудня) противник атакував…»)
// + що бачила мапа за ніч (маршрути, пікова година, куди летіли). Бот шле його без звуку — один пост на ранок.
//   parseAirForce(text)            → { day, att, jet, bal, cr, down, hits, air, dirs } або null
//   pickAirForce(news, now)        → розібраний звіт за сьогоднішню ніч (канал kpszsu, останні 8 год) або null
//   formatMorning({ af, map, day }) → HTML для parse_mode HTML
const MON = ['січня', 'лютого', 'березня', 'квітня', 'травня', 'червня', 'липня', 'серпня', 'вересня', 'жовтня', 'листопада', 'грудня'];
const WN = { 'одн': 1, 'дв': 2, 'тр': 3, 'чотир': 4, "п'ят": 5, 'шіст': 6, 'сім': 7, 'вісім': 8, "дев'ят": 9, 'десят': 10 };
const num = s => { if (s == null) return null; if (/^\d+$/.test(s)) return +s; const k = Object.keys(WN).find(w => String(s).toLowerCase().replace(/[’ʼ`]/g, "'").startsWith(w)); return k ? WN[k] : null; };
const NUM = "(\\d+|одн\\p{L}*|дв\\p{L}*|тр\\p{L}*|чотир\\p{L}*|п['’ʼ]ят\\p{L}*|шіст\\p{L}*|сім\\p{L}*|вісім\\p{L}*|дев['’ʼ]ят\\p{L}*|десят\\p{L}*)";
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function parseAirForce(text) {
  const t = String(text || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');
  const dm = /у\s+ніч\s+на\s+(\d{1,2})\s+(\p{L}+)/iu.exec(t); if (!dm) return null;
  const att = /атакував\p{L}*[^.]*?(\d+)\s+ударн\p{L}*\s+(?:бпла|безпілотник)/iu.exec(t);
  const down = /збито\s*\/\s*подавлено\s+(\d+)/iu.exec(t);
  if (!att && !down) return null;
  const jet = /(?:бпла|безпілотник)[^()]{0,40}\((\d+)\s+(?:із|з)\s+них\s*[—–-]\s*реактивн/iu.exec(t);
  const bal = new RegExp(NUM + '\\s+балістичн\\p{L}*\\s+ракет', 'iu').exec(t);
  const cr = new RegExp(NUM + '\\s+(?:крилат|керован)\\p{L}*\\s+(?:авіаційн\\p{L}*\\s+)?ракет', 'iu').exec(t);
  const hits = /влучан\p{L}*[^.]{0,80}?на\s+(\d+)\s+локац/iu.exec(t);
  const air = /до\s+(\d+)\s+(?:ударн\p{L}*\s+)?(?:бпла|ворожих\s+бпла)\s+ще\s+в\s+повітрі|в\s+повітряному\s+просторі\s+(?:ще\s+)?до\s+(\d+)/iu.exec(t);
  const dr = /з(?:і)?\s+напрямк\p{L}*:?\s*([^.]+?)(?:\.\s|\.$)/iu.exec(t);
  const dirs = dr ? dr[1].replace(/(?:тот\s+)?ар\s+крим/giu, ',').replace(/(?:^|[^\p{L}])(?:рф|тот)(?![\p{L}])/giu, ',').split(/[,;—–]|\s-\s/u).map(x => x.replace(/^\s*(?:та|і)\s+/u, '').trim()).filter(x => x && x.length < 30) : [];
  return { day: +dm[1], mon: dm[2].toLowerCase(), att: att ? +att[1] : null, jet: jet ? +jet[1] : null, bal: bal ? num(bal[1]) : null, cr: cr ? num(cr[1]) : null,
    down: down ? +down[1] : null, hits: hits ? +hits[1] : null, air: air ? +(air[1] || air[2]) : null, dirs: [...new Set(dirs)].slice(0, 6) };
}

// звіт ПС саме за ніч на сьогодні (день місяця збігається), найсвіжіший
export function pickAirForce(news, now = Date.now()) {
  const day = +new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Kyiv', day: 'numeric' }).format(new Date(now));
  let best = null;
  for (const n of news || []) {
    if (String(n.channel || n.ch || '').toLowerCase() !== 'kpszsu') continue;
    const ts = Date.parse(n.date); if (!isFinite(ts) || now - ts > 8 * 3600e3 || ts - now > 600000) continue;
    const p = parseAirForce(n.textPlain || n.text); if (!p || p.day !== day) continue;
    if (!best || ts > best.ts) best = Object.assign(p, { ts });
  }
  return best;
}

const oshort = o => o === 'м. Київ' ? 'Київ' : String(o).replace(/ська область$/, 'щина').replace(/цька область$/, 'ччина').replace(/зька область$/, 'жжя').replace(/ область$/, '');

export function formatMorning({ af, map, day, mon, footerHtml }) {
  const L = ['🌅 <b>Ніч на ' + day + ' ' + (mon || '') + '</b>', ''];
  if (af) {
    if (af.att) L.push('🛵 Атакували <b>' + af.att + '</b> ударних БпЛА' + (af.jet ? ', з них ' + af.jet + ' реактивних' : ''));
    if (af.bal) L.push('🚀 Балістичних ракет: <b>' + af.bal + '</b>');
    if (af.cr) L.push('🚀 Крилатих ракет: <b>' + af.cr + '</b>');
    if (af.down) L.push('✅ Збито/подавлено: <b>' + af.down + '</b>');
    if (af.hits) L.push('💥 Влучання на ' + af.hits + ' локаціях');
    if (af.air) L.push('⏳ Атака ще триває: до ' + af.air + ' БпЛА в повітрі');
    if (af.dirs && af.dirs.length) L.push('🧭 Звідки запускали: ' + esc(af.dirs.join(', ')));
  }
  if (map && map.n) {
    if (af) L.push('');
    // кількість маршрутів на мапі ≠ кількість БпЛА (одна ціль — кілька відрізків), тож поруч із цифрами ПС — лише година й області
    if (map.peak) L.push('🕑 Найбільше цілей було о ' + String(map.peak[0]).padStart(2, '0') + ':00–' + String((map.peak[0] + 1) % 24).padStart(2, '0') + ':00');
    if (!af) L.push('🗺 Маршрутів на мапі за ніч: ' + map.n);
    if (map.obl && map.obl.length) L.push('📍 Куди летіли найбільше: ' + map.obl.slice(0, 5).map(([o]) => esc(oshort(o))).join(' · '));
  }
  if (!af && !(map && map.n)) return null;
  if (af) L.push('', '<i>Цифри атаки — за даними Повітряних сил.</i>');
  return L.join('\n') + (footerHtml ? '\n\n' + footerHtml : '');
}

export { MON };
