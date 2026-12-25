import assert from 'node:assert/strict';
import { ballPlan, ballText } from './ball-post.mjs';
const T = 1798236255000, m = (g, o = {}) => ({ h: 'b|' + g + '|' + (o.t || T) / 1000 + '|' + (o.i || 0), ty: 'ballistic', tn: 'Балістика', s: 'Воронежчина', g, eta: 180, ...o });
const W = {}; let r = ballPlan([m('Київ')], W, T + 3000);
assert.equal(r.length, 1); assert.equal(r[0].edit, false); assert.match(ballText(r[0].w), /Балістика → Київ[\s\S]*1 ракета з Воронежчини · ~3 хв/); r[0].w.mid = 7;
assert.equal(ballPlan([m('Київ')], W, T + 6000).length, 0);                                   // повторів немає
r = ballPlan([m('Київ'), m('Київ, Троєщина', { i: 1 })], W, T + 9000); assert.equal(r.length, 1); assert.equal(r[0].edit, true); assert.equal(r[0].w.n, 2);   // друга — той самий пост
assert.equal(ballPlan([m('Київ, ДВРЗ', { h: 'b|Київ|' + (T / 1000 + 60) + '|0' })], W, T + 60000).length, 0);   // «та сама ракета» з новим номером
r = ballPlan([m('Київ', { t: T + 420000 })], W, T + 421000); assert.equal(r[0].edit, false); assert.match(ballText(r[0].w), /Ще балістика/);   // нова хвиля
assert.equal(ballPlan([m('Суми')], {}, T + 600000).length, 0);                                 // стара після перезапуску
assert.equal(ballPlan([m('Київ', { ty: 'x69' })], {}, T).length, 0);                           // крилаті — не балістика
const V = {}; r = ballPlan([m('Прилуки')], V, T); r[0].w.mid = 9; r = ballPlan([{ ...m('Прилуки'), g: 'Київ' }], V, T + 20000); assert.equal(r[0].edit, true); assert.equal(r[0].w.mid, 9); assert.equal(Object.keys(V).join(), 'Київ');
const B = {}; r = ballPlan([m('Київ', { ll: [50.45, 30.52] })], B, T); r[0].w.mid = 1; assert.equal(ballPlan([m('Бровари', { ll: [50.51, 30.79] })], B, T + 170000 - 60000).length, 0);
const F = {}; ballPlan([m('Суми')], F, T); assert.equal(ballPlan([m('Суми')], F, T + 3000).length, 1);   // не надіслалось — ще раз
console.log('✓ пости про балістику');
