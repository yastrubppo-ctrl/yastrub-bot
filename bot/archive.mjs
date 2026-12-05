// Архів повідомлень моніторингових каналів — «бібліотека» реальних текстів для навчання розпізнавання.
// Кожен запуск бота (кожні ~5 хв): читаємо публічні веб-версії каналів https://t.me/s/<канал> (останні ~20 постів
// кожного) + стрічку Dimap зі сторінки карти; нові пости дописуємо в state/news/РРРР-ММ-ДД.jsonl (дата — за Києвом).
// Список каналів сам поповнюється: кожен канал, що з'явився у стрічці Dimap, додається в state/news/channels.json.
// Файли старші за KEEP_DAYS видаляються. Адмінка сайту читає їх напряму з GitHub (репозиторій публічний).
import fs from 'node:fs';
import path from 'node:path';

const DIR = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', 'state', 'news');
const KEEP_DAYS = 21, CONC = 6, TIMEOUT = 9000;
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
const BASE_CH = ['kpszsu', 'strategicontrol', 'StrategicaviationT', 'StrategicAviation', 'kyiv_airdef', 'mon1tor_ua', 'stone_rat', 'radarrivne26',
  'rivne_radar', 'Ukrainian_Intelligence', 'sectorv666', 'kamenskoe_ppo', 'cherkasy_nebbo', 'PhantomChe', 'map_shahed', 'monitoring_zaxid',
  'ppopoltavanightfighters', 'povitryanatrivogaaa', 'kievinform_ua1', 'dnepr_front', 'cxidua', 'PoltavaRanger', 'ukraine_3CY_HUB',
  'temporis_odesa', 'raketa_trevoga', 'monitorwarr', 'horizon_of_war_Official', 'eyes_everywhere_ua', 'controlchernihiv',
  'UkraineRadar_24_7', 'Northern_Sich_ukr', 'war_monitor', 'radar_kyiv', 'kudy_letyt'];
const NAME = /^[A-Za-z][A-Za-z0-9_]{3,31}$/;
const OWN = /^yastrubppo$/i;

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", apos: "'", nbsp: ' ' };
const decode = s => String(s || '').replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
  if (e[0] === '#') { const c = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : +e.slice(1); return isFinite(c) ? String.fromCodePoint(c) : m; }
  return ENT[e.toLowerCase()] != null ? ENT[e.toLowerCase()] : m;
});
const plain = h => decode(String(h || '').replace(/<i class="emoji"[^>]*>(?:<b>)?([^<]*)(?:<\/b>)?<\/i>/g, '$1').replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]*>/g, '')).replace(/[ \t]+\n/g, '\n').trim();

export function parseChannel(html, name) {
  const title = plain(((/<div class="tgme_channel_info_header_title"[^>]*>\s*<span[^>]*>([\s\S]*?)<\/span>/.exec(html) || [])[1] || name));
  const out = [];
  for (const b of html.split('<div class="tgme_widget_message_wrap').slice(1)) {
    const post = (/data-post="([^"]+)"/.exec(b) || [])[1]; if (!post) continue;
    const date = (/<time[^>]*datetime="([^"]+)"/.exec(b) || [])[1] || null;
    const body = b.replace(/<a class="tgme_widget_message_reply[\s\S]*?<\/a>/, '');
    const m = /<div class="tgme_widget_message_text[^"]*"[^>]*>([\s\S]*?)<\/div>\s*(?:<div class="tgme_widget_message_(?:footer|link_preview|poll|document|reactions)|<div class="tgme_widget_message_bubble_tail|<\/div>)/.exec(body)
      || /<div class="tgme_widget_message_text[^"]*"[^>]*>([\s\S]*?)<\/div>/.exec(body);
    const text = m ? plain(m[1]) : '';
    if (!text || !date) continue;
    out.push({ id: 'tg:' + post, ch: name, title, date: new Date(date).toISOString(), text, url: 'https://t.me/' + post });
  }
  return out;
}
async function readChannel(name) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), TIMEOUT);
  try {
    const r = await fetch('https://t.me/s/' + encodeURIComponent(name), { headers: { 'user-agent': UA, 'accept-language': 'uk,en;q=0.8' }, signal: ctl.signal });
    if (!r.ok) return { name, ok: false, msgs: [] };
    return { name, ok: true, msgs: parseChannel(await r.text(), name) };
  } catch (e) { return { name, ok: false, msgs: [] }; } finally { clearTimeout(t); }
}
const kyivDay = iso => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Kyiv', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso));
const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } };
const norm = s => String(s || '').toLowerCase().replace(/[^\p{L}\d]+/gu, '').slice(0, 160);

// dimapNews: масив новин зі сторінки карти (window._dimapNewsHistory) — {id, channel, channelTitle, date, textPlain|text, url}
export async function archivePass(dimapNews = []) {
  fs.mkdirSync(DIR, { recursive: true });
  const chF = path.join(DIR, 'channels.json'), chans = new Set([...BASE_CH, ...readJson(chF, [])]);
  for (const n of dimapNews) if (n && n.channel && NAME.test(n.channel) && !OWN.test(n.channel)) chans.add(n.channel);
  const list = [...chans].filter(c => !OWN.test(c));
  // 1) пости з каналів (паралельно по CONC)
  const got = [], okCh = [];
  for (let i = 0; i < list.length; i += CONC) {
    const part = await Promise.all(list.slice(i, i + CONC).map(readChannel));
    for (const r of part) { if (r.ok) okCh.push(r.name); got.push(...r.msgs); }
  }
  // 2) стрічка Dimap (там бувають канали без веб-версії)
  for (const n of dimapNews) {
    if (!n || !n.date || OWN.test(n.channel || '')) continue;
    const text = String(n.textPlain || n.text || '').replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]*>/g, '').trim(); if (!text) continue;
    got.push({ id: 'dm:' + (n.id != null ? n.id : n.url), ch: n.channel || '', title: n.channelTitle || '', date: new Date(n.date).toISOString(), text, url: n.url || '', types: n.notificationTypes || undefined });
  }
  // 3) дописуємо нові (дедуплікація за id і за текстом того ж каналу)
  const byDay = {};
  for (const m of got) (byDay[kyivDay(m.date)] = byDay[kyivDay(m.date)] || []).push(m);
  let added = 0;
  for (const [day, arr] of Object.entries(byDay)) {
    const f = path.join(DIR, day + '.jsonl'), ids = new Set(), txt = new Set();
    if (fs.existsSync(f)) for (const l of fs.readFileSync(f, 'utf8').split('\n')) { if (!l) continue; try { const o = JSON.parse(l); ids.add(o.id); txt.add(o.ch + '|' + norm(o.text)); } catch (e) {} }
    const fresh = [];
    for (const m of arr.sort((a, b) => a.date.localeCompare(b.date))) {
      const k = m.ch + '|' + norm(m.text);
      if (ids.has(m.id) || txt.has(k)) continue;
      ids.add(m.id); txt.add(k); fresh.push(m);
    }
    if (fresh.length) { fs.appendFileSync(f, fresh.map(o => JSON.stringify(o)).join('\n') + '\n'); added += fresh.length; }
  }
  // 4) прибирання і зміст для адмінки
  const lim = Date.now() - KEEP_DAYS * 864e5, days = [];
  for (const fn of fs.readdirSync(DIR)) {
    const mm = /^(\d{4}-\d{2}-\d{2})\.jsonl$/.exec(fn); if (!mm) continue;
    if (Date.parse(mm[1]) < lim) { fs.unlinkSync(path.join(DIR, fn)); continue; }
    days.push({ day: mm[1], n: fs.readFileSync(path.join(DIR, fn), 'utf8').split('\n').filter(Boolean).length });
  }
  days.sort((a, b) => b.day.localeCompare(a.day));
  fs.writeFileSync(chF, JSON.stringify([...chans].filter(c => !BASE_CH.includes(c)).sort(), null, 0));
  fs.writeFileSync(path.join(DIR, 'index.json'), JSON.stringify({ updated: new Date().toISOString(), channels: okCh.length, of: list.length, days }, null, 0));
  return { added, channels: okCh.length, of: list.length };
}

// ручний запуск: node bot/archive.mjs
if (import.meta.url === 'file://' + process.argv[1]) archivePass().then(r => console.log('архів:', r));
