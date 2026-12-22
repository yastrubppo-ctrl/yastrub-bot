// Терміновий пост про стратегів: лише свіжа подія й лише ті борти, яких вона справді стосується.
// Після перезапуску рушій відновлює годинної давності «пуск Ту-22М3» — це не привід писати про пуски з Ту-160, що ще в дорозі.
export const URGENT = { launch: 5, maneuver: 4, takeoff: 3, etaBorder: 2, rtb: 1 };
export const URGENT_MAX_MIN = 20;
const tu22 = g => /ту-?22/i.test(String(g.title || '')) && !/ту-?(?:95|160)/i.test(String(g.title || ''));

/** → { kind, act } : act — групи, про які пишемо (null — усі) */
export function stratKind(fresh, groups, now) {
  let kind = null, act = null;
  for (const e of fresh) {
    let k = e.k, a = null;
    if (k === 'launch' || k === 'maneuver' || k === 'etaBorder') {
      if (now - e.ts > URGENT_MAX_MIN * 60000) continue;
      if (k === 'launch') a = groups.filter(g => g.launched && g.state === 'launch');
      else if (k === 'maneuver') a = groups.filter(g => g.state === 'maneuver');
      else a = groups.filter(g => g.launched && g.state !== 'gone' && !tu22(g));   // «підліт КР до кордону» — лише після пуску зі стратегів
      if (!a.length) continue;
      if (k === 'etaBorder') k = 'launch';
    }
    if (URGENT[k] && (!kind || URGENT[k] > URGENT[kind])) { kind = k; act = a; }
  }
  return { kind, act };
}

/** Звіт сайту → лише названі групи; решта — одним рядком «у повітрі, пусків не було» */
export function stratText(html, kind, act, groups) {
  if (!act || (kind !== 'launch' && kind !== 'maneuver')) return html;
  const has = g => act.some(a => a.title === g.title && a.base === g.base), parts = String(html).split(/\n\n+/);
  let i = 0;
  const out = parts.filter(p => { if (!p.startsWith('🛩 ')) return true; const g = groups[i++]; return !g || has(g); });
  if (act.every(tu22)) out[0] = kind === 'launch' ? '🚀 <b>Пуски Х-22 / Х-32 з Ту-22М3</b>' : '🌀 <b>Пусковий маневр Ту-22М3</b>';
  const rest = groups.filter(g => !has(g) && !g.launched && (g.state === 'enroute' || g.state === 'hold'));
  if (rest.length) out.push('🛩 Ще в повітрі, пусків не було: ' + rest.map(g => g.title).join(', '));
  return out.join('\n\n');
}
