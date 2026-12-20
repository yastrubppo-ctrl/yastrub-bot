// Легенда карти на фото каналу. Будується прямо в боті (не залежить від index.html сайту).
// Кожен рядок — одна група цілей; кольорова смужка = колір значка на карті, щоб люди не плутали типи.
import fs from 'node:fs';

export const LEGEND_TITLE = 'Рух повітряних цілей над територією України';
export const LEGEND_NOTE = 'Мапа ґрунтується на інформації з відкритих джерел та не містить військову таємницю. Уся інформація, що зображена на мапі, є у відкритому доступі.';

// sec — заголовок розділу; c — колір групи (як у значків на карті)
export const LEGEND_ROWS = [
  { sec: 'Дрони' },
  { c: '#a0a0a0', ic: ['geran2'],                   t: 'Шахеди',              s: '150–200 км/год',  m: 'Герань-2 / Гербера' },
  { c: '#f26666', ic: ['geran3', 'geran4', 'geran5'], t: 'Реактивні дрони',   s: '400–650 км/год',  m: 'Герань-3 / Герань-4 / Герань-5' },
  { sec: 'Ракети' },
  { c: '#1e9bf0', ic: ['banderol', 'filin', 'k5k'], t: 'Малі крилаті ракети', s: '600–800 км/год',  m: 'Бандероль / Філін / Герань-5 К5-К' },
  { c: '#b03ad0', ic: ['x101', 'kalibr', 'x59'],    t: 'Крилаті ракети',      s: '800–1000 км/год', m: 'Х-101 / Калібр / Х-59 / Х-69 / Іскандер-К' },
  { c: '#00c853', ic: ['ballistic', 'kn23', 'kinzhal'], t: 'Балістичні ракети', s: '',                m: 'Іскандер-М / KN-23 / Кинджал' },
  { sec: 'Авіація' },
  { c: '#ff4fa8', ic: ['kab'],                      t: 'КАБ',                 s: '',                m: 'Керовані авіабомби' },
  { c: '#ff9800', ic: ['su34', 'su35', 'su57'],     t: 'Тактична авіація',    s: '',                m: 'Су-34 / Су-35 / Су-57 — носії КАБ' },
  { c: '#e53935', ic: ['tu95', 'tu160', 'tu22m3'],  t: 'Стратегічна авіація', s: '',                m: 'Ту-95 / Ту-160 / Ту-22М3 — носії ракет' },
];

// іконки лежать у bot/legend/ і йдуть у сторінку як data:-URI (на сайті картинки після збірки мають випадкові назви)
export function legendImgs(dir = new URL('./legend/', import.meta.url)) {
  const IMG = {};
  for (const f of fs.readdirSync(dir)) {
    const m = f.match(/^(.+)\.(svg|png)$/); if (!m) continue;
    IMG[m[1]] = 'data:image/' + (m[2] === 'svg' ? 'svg+xml' : 'png') + ';base64,' + fs.readFileSync(new URL(f, dir)).toString('base64');
  }
  return IMG;
}

// виконується в сторінці (page.evaluate)
export async function drawLegendInPage({ rows, title, note, imgs: IMG }) {
  const old = document.getElementById('tg-legend'); if (old) old.remove();
  const host = document.getElementById('map'); if (!host) return { ok: false, why: 'нема #map' };
  const FF = "Inter,system-ui,-apple-system,'Segoe UI',Arial,sans-serif";
  const ic = (k, sz) => '<img data-leg="1" src="' + (IMG[k] || '') + '" style="width:' + sz + 'px;height:' + sz + 'px;object-fit:contain;filter:drop-shadow(0 1px 2px rgba(0,0,0,.85))">';
  const el = document.createElement('div');
  el.id = 'tg-legend';
  el.style.cssText = 'position:absolute;left:0;bottom:0;z-index:99999;pointer-events:none;transform-origin:left bottom;width:312px;box-sizing:border-box;padding:11px 12px 10px;border-radius:12px;background:rgba(8,13,24,.86);border:1px solid rgba(255,255,255,.14);box-shadow:0 6px 22px rgba(0,0,0,.55);color:#fff;font-family:' + FF + ';';
  let h = '<div style="font:800 13px/1.18 ' + FF + ';letter-spacing:.03em;text-transform:uppercase;margin-bottom:4px">' + title + '</div>' +
          '<div style="font:500 8px/1.3 ' + FF + ';color:rgba(255,255,255,.55);margin-bottom:6px">' + note + '</div>';
  rows.forEach(r => {
    if (r.sec) {
      h += '<div style="font:800 8.5px/1 ' + FF + ';letter-spacing:.12em;text-transform:uppercase;color:rgba(255,255,255,.45);margin:5px 0 3px">' + r.sec + '</div>';
      return;
    }
    h += '<div style="display:flex;align-items:center;gap:8px;margin:0 0 2px;padding:2px 6px 2px 0;border-radius:7px;background:linear-gradient(90deg,' + r.c + '26,rgba(255,255,255,0) 75%)">' +
         '<div style="align-self:stretch;width:3px;flex:0 0 3px;border-radius:2px;background:' + r.c + '"></div>' +
         '<div style="display:flex;align-items:center;gap:1px;width:74px;flex:0 0 74px">' + r.ic.map(k => ic(k, 21)).join('') + '</div>' +
         '<div style="min-width:0">' +
         '<div style="font:700 10.5px/1.2 ' + FF + ';color:' + r.c + ';filter:brightness(1.25)">' + r.t + (r.s ? ' <span style="color:rgba(255,255,255,.6);font-weight:500;font-size:9px">· ' + r.s + '</span>' : '') + '</div>' +
         '<div style="font:500 9px/1.2 ' + FF + ';color:rgba(255,255,255,.78)">' + r.m + '</div></div></div>';
  });
  // позначки на карті — дві колонки в один рядок
  const sym = (pic, t, m) => '<div style="display:flex;align-items:center;gap:6px;flex:1 1 0;min-width:0">' + pic +
    '<div style="font:600 9.5px/1.2 ' + FF + '">' + t + '<div style="font:500 8.5px/1.2 ' + FF + ';color:rgba(255,255,255,.7)">' + m + '</div></div></div>';
  h += '<div style="height:1px;background:rgba(255,255,255,.14);margin:6px 0 6px"></div><div style="display:flex;gap:8px;align-items:center">';
  // сектор попереду ракети (як «фари»)
  h += sym('<svg width="40" height="22" viewBox="0 0 40 22" style="flex:0 0 40px"><defs><linearGradient id="lgc" x1="0" x2="1"><stop offset="0" stop-color="#4fc8ff" stop-opacity=".6"/><stop offset="1" stop-color="#4fc8ff" stop-opacity="0"/></linearGradient></defs>' +
           '<path d="M5 11 L40 1 L40 21 Z" fill="url(#lgc)"/><path d="M5 11 L40 11" stroke="#bfeaff" stroke-width="1.2" stroke-dasharray="3 3" opacity=".8"/><circle cx="5" cy="11" r="2.5" fill="#4fc8ff"/></svg>',
           'Світлий сектор', 'куди летить ракета');
  // пуск: аватарка аеродрому з червоною обводкою
  h += sym('<div style="position:relative;width:30px;height:30px;flex:0 0 30px;display:flex;align-items:center;justify-content:center">' +
           '<div style="width:20px;height:20px;box-sizing:border-box;background:#1e90ff;border:2px solid #fff;border-radius:5px;display:flex;align-items:center;justify-content:center">' +
           '<img data-leg="1" src="' + (IMG.bpl || '') + '" style="width:70%;height:70%;object-fit:contain"></div>' +
           '<div style="position:absolute;inset:0;box-sizing:border-box;border:3px solid #ff1a1a;border-radius:8px;box-shadow:0 0 7px 2px rgba(255,26,26,.85)"></div></div>',
           'Червона рамка', 'був пуск звідси');
  h += '</div>';
  el.innerHTML = h;
  host.appendChild(el);
  const sc = 0.85 * Math.max(0.6, Math.min(host.clientWidth / 1280, host.clientHeight / 900));   // 0.85 — щоб не зачіпати південно-західний край України
  el.style.left = Math.round(14 * sc) + 'px'; el.style.bottom = Math.round(14 * sc) + 'px'; el.style.transform = 'scale(' + sc + ')';
  const imgs = [...el.querySelectorAll('img[data-leg]')];
  await Promise.race([Promise.all(imgs.map(im => im.complete ? 0 : new Promise(r => { im.onload = im.onerror = r; }))), new Promise(r => setTimeout(r, 8000))]);
  let bad = 0; imgs.forEach(im => { if (!(im.complete && im.naturalWidth > 0)) { bad++; im.style.display = 'none'; } });   // битий/відсутній файл — ховаємо
  const bb = el.getBoundingClientRect();
  return { ok: true, icons: imgs.length, broken: bad, box: [Math.round(bb.left), Math.round(bb.top), Math.round(bb.width), Math.round(bb.height)] };
}

export function legendArgs() {
  return { rows: LEGEND_ROWS, title: LEGEND_TITLE, note: LEGEND_NOTE, imgs: legendImgs() };
}
