import assert from 'node:assert/strict';
import { cruisePlan, cruiseText } from './cruise-post.mjs';
const T = 1798236255000, V = [49.23, 28.47, 'Вінниця'], K = [47.9, 33.39, 'Кривий Ріг'], Ky = [50.45, 30.52, 'Київ'], Br = [50.51, 30.79, 'Бровари'];
let now = T; const m = (h, wp, o = {}) => ({ h, ty: 'x101', k: 3, tu: now, v: 0.2, p: [50, 32], wp: wp ? [wp] : [], ...o });
const run = (L, S, dt) => { now += dt; return cruisePlan(L().map(x => x), S, now); };
// пост — лише після пів хвилини на мапі й двох дописів
let S = {}, L = () => [m('a', V), m('b', V)];
assert.equal(run(L, S, 0), null); let r = run(L, S, 31000); assert.equal(r.edit, false); assert.equal(r.w.n, 2); r.w.mid = 5;
assert.match(cruiseText(r.w), /^🔴 <b>Крилаті ракети: 2 на мапі<\/b>\n• 2 Х-101 → Вінниця · ~\d+ хв\n\nСтаном на \d\d:\d\d/);
assert.equal(run(L, S, 3000), null);                                                        // повторів немає
const S1 = {}; run(() => [m('z', V, { k: 1 })], S1, 0); assert.equal(run(() => [m('z', V, { k: 1 })], S1, 60000), null);   // один допис — не пост
// стало більше — правка, не частіше разу на хвилину
L = () => [m('a', V), m('b', V), m('c', V)]; run(L, S, 1000); assert.equal(run(L, S, 20000), null); r = run(L, S, 20000); assert.equal(r.edit, true); assert.equal(r.w.n, 3); assert.equal(r.w.mid, 5);
// новий далекий напрямок: до 10 хв — правка, потім — новий пост
L = () => [m('a', V), m('b', K)]; r = run(L, S, 61000); assert.equal(r.edit, true); assert.match(cruiseText(r.w), /Кривий Ріг/);
const S2 = { w: { t: now - 11 * 60000, te: now - 90000, l: now, mid: 9, n: 1, key: '', said: [[49.23, 28.47]] }, seen: { a: 1, b: 1 } };
r = run(L, S2, 1000); assert.equal(r.edit, false); assert.equal(r.w.n, 2); r.w.mid = 10; assert.equal(run(L, S2, 700000), null);   // про нього вже сказали
// Бровари й Київ — один напрямок
const S3 = {}; L = () => [m('a', Ky), m('b', Br), m('c', null)]; run(L, S3, 0); r = run(L, S3, 31000); assert.match(cruiseText(r.w), /• 2 Х-101 → Київ.*\n• 1 Х-101, курс уточнюється/);
// не надіслалось — ще раз
assert.equal(run(L, S3, 3000).edit, false); S3.w.mid = 1;
// зникли — один раз правимо; повернулись — «Ще крилаті»
assert.equal(run(() => [], S3, 60000), null); r = run(() => [], S3, 250000); assert.equal(r.edit, true); assert.match(cruiseText(r.w), /більше немає/); assert.equal(run(() => [], S3, 60000), null);
run(L, S3, 60000); r = run(L, S3, 31000); assert.equal(r.edit, false); assert.match(cruiseText(r.w), /Ще крилаті ракети/);
console.log('cruise-post ok');
