// Пости про крилаті ракети: рішення «що писати», без мережі. Джерело — ракети, які ВЖЕ на мапі (сервер перевірив тривогу й канали).
// Одна хвиля — один пост, далі правимо його. Новий — лише коли хвиля нова або ракети пішли в зовсім інший бік (правка людей не сповіщає).
const TN = { x101: 'Х-101', x55: 'Х-55', kalibr: 'Калібр', x69: 'Х-59/69' };
const SEEN = 30000, STALE = 8 * 60000, WAVE = 20 * 60000, EDIT = 60000, TURN = 10 * 60000, END = 5 * 60000, NEAR = 40, FAR = 120;
const km = (a, b) => Math.hypot((a[0] - b[0]) * 111.2, (a[1] - b[1]) * 111.2 * Math.cos(a[0] * Math.PI / 180));
const esc = v => String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const hm = t => new Intl.DateTimeFormat('uk-UA', { timeZone: 'Europe/Kyiv', hour: '2-digit', minute: '2-digit' }).format(t);
const body = G => G.map(g => '• ' + g.n + (g.tn ? ' ' + g.tn : '') + (g.g ? ' → ' + esc(g.g) : ', курс уточнюється') + (g.g && g.eta >= 2 && g.eta <= 90 ? ' · ~' + g.eta + ' хв' : ''));
export function cruiseText(w) {
  if (w.off) return '⚪️ <b>Крилатих ракет на мапі більше немає</b>\nОстанні бачили о ' + hm(w.l) + '. Відбій дають лише офіційні канали.';
  const L = body(w.G), more = L.length - 6;
  return '🔴 <b>' + (w.rep ? 'Ще крилаті ракети' : 'Крилаті ракети') + ': ' + w.n + ' на мапі</b>\n' + L.slice(0, 6).join('\n') + (more > 0 ? '\n• інші напрямки: ' + more : '')
    + '\n\nСтаном на ' + hm(w.te) + ', кількість і курс можуть змінюватись.\nБудьте в укритті 🙏';
}
// list: [{ h, ty, k — скільки разів її підтвердили, tu — останній допис про неї, wp: [[lat,lng,назва]…], p, v км/с }]; S: { w, seen } змінюється тут. Повертає { w, edit } або null
export function cruisePlan(list, S, now) {
  const seen = S.seen = S.seen || {}, ids = new Set(list.map(b => String(b.h)));
  for (const h of Object.keys(seen)) if (!ids.has(h)) delete seen[h];
  // лише підтверджені: два й більше дописів, видно пів хвилини, про неї ще пишуть
  const live = list.filter(b => now - (seen[b.h] = seen[b.h] || now) >= SEEN && b.k >= 2 && now - b.tu < STALE);
  let w = S.w;
  if (!live.length) {
    if (w && w.mid && !w.off && now - w.l > END) { w.off = 1; return { w, edit: true }; }
    return null;
  }
  const by = new Map();
  for (const b of live) {
    const q = b.wp[b.wp.length - 1], g = q ? String(q[2] || '').split(',')[0].trim() : '';
    let d = 0, a = b.p; for (const x of b.wp) { d += km(a, x); a = x; }
    const o = by.get(g) || by.set(g, { g, ll: q ? [q[0], q[1]] : null, n: 0, eta: Infinity, t: {} }).get(g);
    o.n++; if (b.v > 0) o.eta = Math.min(o.eta, Math.round(d / b.v / 60)); o.t[TN[b.ty] || ''] = 1;
  }
  let G = [...by.values()].sort((a, b) => !a.ll - !b.ll || b.n - a.n);
  // Бориспіль і Бровари поруч із Києвом — один напрямок
  G = G.reduce((R, g) => { const o = g.ll && R.find(r => r.ll && km(r.ll, g.ll) < NEAR); if (o) { o.n += g.n; o.eta = Math.min(o.eta, g.eta); Object.assign(o.t, g.t); } else R.push(g); return R; }, []);
  for (const g of G) { const t = Object.keys(g.t); g.tn = t.length === 1 ? t[0] : ''; delete g.t; }
  const key = G.map(g => g.n + g.tn + '→' + g.g).sort().join('|'), said = (w && w.said) || [], add = G.filter(g => g.ll).map(g => g.ll);
  const fresh = (o) => (S.w = Object.assign({ t: now, te: now, l: now, n: live.length, G, key, said: add }, o));
  if (!w || w.off || now - w.l > WAVE) return { w: fresh({ rep: w && now - w.l < 3 * 3600000 ? 1 : 0 }), edit: false };
  w.l = now;
  if (!w.mid) { Object.assign(w, { te: now, n: live.length, G, key, said: add }); return { w, edit: false }; }   // минулого разу не надіслалось
  if (now - w.t >= TURN && add.some(ll => said.every(s => km(s, ll) > FAR))) return { w: fresh({ rep: w.rep, said: said.concat(add) }), edit: false };
  if (key === w.key || now - w.te < EDIT) return null;
  Object.assign(w, { te: now, n: live.length, G, key }); return { w, edit: true };
}
