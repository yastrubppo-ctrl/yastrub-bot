// Пости про балістику: рішення «що писати», без мережі. Джерело — ракети, які ВЖЕ на мапі (сервер перевірив тривогу й канали).
// Одна хвиля на місто — один пост. Ракет стало більше — правимо той самий пост. Новий пост — лише коли попередня хвиля долетіла.
const TYPES = { iskander: 1, kn23: 1, kn24: 1, ballistic: 1, s400: 1, zircon: 1, oreshnik: 1, kinzhal: 1 };
const km = (a, b) => Math.hypot((a[0] - b[0]) * 111.2, (a[1] - b[1]) * 111.2 * Math.cos(a[0] * Math.PI / 180));
const GAP = 150000, OLD = 4 * 60000;
export const isBall = ty => !!TYPES[ty];
const plRak = n => { const d = n % 10, h = n % 100; return h > 10 && h < 20 ? 'ракет' : d === 1 ? 'ракета' : d >= 2 && d <= 4 ? 'ракети' : 'ракет'; };
const esc = v => String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const fromS = v => {
  const n = String(v || '').replace(/\s*\(.*\)\s*$/, '').trim(); if (!n || /рубіж|носі|море/i.test(n)) return /море/i.test(n) ? ' з моря' : '';
  return ' з ' + esc(n === 'Крим' ? 'Криму' : /ина$/.test(n) ? n.replace(/а$/, 'и') : n + 'а');
};
export function ballText(w) {
  const name = w.tn && w.tn !== 'Балістика' ? ' ' + esc(w.tn) : '';
  return '🔴 <b>' + (w.rep ? 'Ще балістика' : 'Балістика') + ' → ' + esc(w.g) + '</b>\n' + w.n + ' ' + plRak(w.n) + name + fromS(w.s) + (w.eta >= 60 ? ' · ~' + Math.round(w.eta / 60) + ' хв' : '') + '\n\nБудьте в укритті 🙏';
}
// list: [{ h, ty, tn, s, g, ll, eta }]; W: { місто: { t, l, n, mid } } — змінюється тут. Повертає [{ w, edit }]
export function ballPlan(list, W, now) {
  const by = new Map(), out = [];
  for (const x of list) {
    if (!isBall(x.ty) || !x.g) continue;
    const ts = +String(x.h).split('|')[2] * 1000; if (ts && now - ts > OLD) continue;   // стара ракета після перезапуску бота — не новина
    let g = String(x.g).split(',')[0].trim();   // «Київ, Троєщина» — це Київ
    // Бровари після «→ Київ» — та сама атака, а не нова
    if (!W[g] && x.ll) { const o = Object.values(W).find(o => o.ll && now - o.l <= GAP && km(o.ll, x.ll) < 60); if (o) g = o.g; }
    (by.get(g) || by.set(g, []).get(g)).push(x);
  }
  for (const [g, xs] of by) {
    let w = W[g]; const n = xs.length, eta = Math.min(...xs.map(x => x.eta == null ? Infinity : x.eta));
    // та сама ракета, лише мета уточнилась («Прилуки» → «Київ»): правимо пост, а не пишемо другий
    if (!w || now - w.l > GAP) {
      const old = Object.values(W).find(o => o.g !== g && o.mid && now - o.t < 60000 && xs.some(x => o.hs.includes(x.h)));
      if (old) { delete W[old.g]; w = W[g] = Object.assign(old, { g, ll: xs[0].ll, l: now, eta }); w.n = Math.max(w.n, n); w.hs = xs.map(x => x.h); out.push({ w, edit: true }); continue; }
      w = W[g] = { g, ll: xs[0].ll, t: now, l: now, n, eta, tn: xs[0].tn, s: xs[0].s, hs: xs.map(x => x.h), rep: w && now - w.t < 40 * 60000 ? 1 : 0 };
      out.push({ w, edit: false }); continue;
    }
    w.l = now; w.hs = xs.map(x => x.h);
    if (!w.mid) out.push({ w, edit: false });   // минулого разу не надіслалось
    else if (n > w.n || (xs[0].tn !== w.tn && xs[0].tn !== 'Балістика')) { w.n = Math.max(n, w.n); w.tn = xs[0].tn; w.eta = eta; out.push({ w, edit: true }); }
  }
  for (const k of Object.keys(W)) if (now - W[k].l > 3600000) delete W[k];
  return out;
}
