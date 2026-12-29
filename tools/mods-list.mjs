// Довідник для сторінки «Ордера» (orders.html): колекції, моделі з рідкістю, фони з кольорами і звичайні ціни. Особистого тут нічого немає.
// Назви, рідкість і кольори — з api.changes.tg, раз на добу (автор просить лише видимий підпис, він унизу сторінки); ціни — з наших продажів, щозапуску.
// c: [колекція, ціна, новинка 0|1, [[модель, рідкість у ‰ (0 — крафт), звичайна ціна, на Black, на Onyx Black, назва файла картинки], …], ціна на Black, на Onyx Black]; відʼємна ціна моделі — приблизна
// l: {колекція: [легендарні моделі зі скрафту]} — для алертів про крафти (upg.mjs)
// node tools/mods-list.mjs d
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { nk, isBlack } from './black.mjs';
import { refAt } from './deals-ref.mjs';
import { blackPrice } from './mine.mjs';
import { market } from './upg-list.mjs';
import { plans } from './orders.mjs';
import { NEW } from './launch.mjs';
import { LOW } from './tier.mjs';
const DAY = 1440, API = 'https://api.changes.tg/', round = p => p >= 100 ? Math.round(p) : Math.round(p * 10) / 10;
const ask = p => fetch(API + p, { signal: AbortSignal.timeout(15000) }).then(r => r.ok ? r.json() : null).catch(() => null);

// моделі й фони; old — минулий довідник: чого зараз не віддали, беремо звідти
export async function names(cols, old = {}, get = ask) {
  const was = new Map((old.c || []).map(x => [nk(x[0]), x[3].map(m => [m[0], m[1], m[5]])])), M = new Map(), Q = [...cols], l = { ...old.l };
  await Promise.all([0, 1, 2].map(async () => { for (;;) { const c = Q.shift(); if (!c) return; const L = await get('models/' + encodeURIComponent(c) + '?sorted'), k = nk(c); if (!Array.isArray(L) || !L.length) { if (was.has(k)) M.set(k, was.get(k)); continue; }
    const seen = new Set(), o = [], top = L.filter(x => x.crafted && x.rarityTier === 'legendary').map(x => String(x.telegramName || x.name)); if (top.length) l[c] = top; else delete l[c]; for (const x of L) { const n = String(x.telegramName || x.name), z = nk(n); if (!z || seen.has(z)) continue; seen.add(z); o.push([n, x.crafted ? 0 : x.rarityPermille || 0, x.name === n ? undefined : x.name]); } M.set(k, o); } }));
  for (const [k, v] of was) if (!M.has(k)) M.set(k, v);
  const B = await get('backdrops'), hex = v => (v >>> 0).toString(16).padStart(6, '0'), top = b => /^black$/i.test(b) ? 0 : isBlack(b) ? 1 : 2;
  const b = Array.isArray(B) && B.length > 20 ? B.map(x => [x.name, hex(x.centerColor), hex(x.edgeColor)]).sort((x, y) => top(x[0]) - top(y[0]) || x[0].localeCompare(y[0])) : old.b || []; return { M, b, l };
}
// звичайні ціни моделей: [колекція][модель] → [будь-який фон, Black, Onyx Black]
export function prices(D) {
  const end = D.s.reduce((a, x) => Math.max(a, x[0]), 0), G = {}, R = {}; for (const x of D.s) if (x[0] > end - 7 * DAY) (G[x[2]] ||= []).push(x);
  for (const [i, W] of Object.entries(G)) { const o = R[nk(D.cols[i])] = {}, S = { cols: D.cols, mods: D.mods, bds: D.bds, s: W }, by = {}; for (const x of W) ((by[x[3]] ||= {})[isBlack(D.bds[x[5]]) ? D.bds[x[5]] : ''] ||= []).push([x[0], x[4]]);
    for (const [m, g] of Object.entries(by)) { const name = D.mods[m]; if (!name || name.includes(',')) continue; const a = (g[''] || []).sort((x, y) => x[0] - y[0]), r = a.length >= 3 && refAt(a, end + 1, { days: 7, minN: 3 }), v = [r ? round(r.p) : 0]; for (const b of ['Black', 'Onyx Black']) { const z = g[b] && blackPrice(S, { c: D.cols[i], m: name, bd: b }, end); v.push(z ? round(z.p) * (z.rough ? -1 : 1) : 0); } if (v.some(Boolean)) o[nk(name)] = v; } }
  return R;
}
// FL — найдешевші лоти моделей {колекція: {модель: ціна}}: модель, що стоїть дешевше за 20 TON, у market.json має лише випадкові дорогі продажі (див. LOW у tier.mjs), тож її ціна — сам лот, приблизна
export const cheap = (u, f) => u > 0 && f > 0 && f < LOW && u > f * 1.3 ? -round(f) : u;
export function build(D, N, now = Date.now(), FL = {}) {
  const fresh = now < NEW.till + 14 * 864e5, P = prices(D), PL = plans(D), top = market(D, fresh), have = new Set(top.map(x => nk(x[0]))), L = [...top, ...(D.cols || []).filter(c => c && !c.includes(',') && !have.has(nk(c))).sort().map(c => [c, 0])];
  return { b: N.b, l: N.l || {}, c: L.filter(x => N.M.get(nk(x[0]))?.length).map(([c, p, n]) => [c, p, n ? 1 : 0, N.M.get(nk(c)).map(([m, r, file]) => { const v = P[nk(c)]?.[nk(m)] || [0, 0, 0], a = [m, r, cheap(v[0], FL[nk(c)]?.[nk(m)]), v[1], v[2], file || 0]; while (a.length > 2 && !a.at(-1)) a.pop(); return a; }), ...['-b', '-o'].map(z => round(PL[nk(c) + z]?.y || 0))]) };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const d = process.argv[2] || 'd', D = JSON.parse(fs.readFileSync(d + '/market.json', 'utf8')), file = d + '/mods.json'; let old = {}; try { old = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) {}
  const cols = D.cols.filter(c => c && !c.includes(',')), known = new Set((old.c || []).map(x => nk(x[0]))), day = !old.l || !(Date.now() - old.t < 864e5), ask4 = day ? cols : cols.filter(c => !known.has(nk(c))), due = ask4.length > 0;
  const N = due ? await names(ask4, old) : { b: old.b, l: old.l, M: new Map(old.c.map(x => [nk(x[0]), x[3].map(m => [m[0], m[1], m[5]])])) }, S = await fetch('https://raw.githubusercontent.com/Kugamu/gift-tracker/scan/models.json', { signal: AbortSignal.timeout(15000) }).then(r => r.ok ? r.json() : null).catch(() => null), FL = {}; for (const [i, m, p] of S?.m || []) (FL[nk(S.c[i])] ||= {})[nk(m)] = p; const v = build(D, N, Date.now(), FL);
  if (v.c.length > 50 && v.b.length > 20) { fs.writeFileSync(file, JSON.stringify({ t: day ? Date.now() : old.t, ...v })); console.log('довідник: колекцій', v.c.length, '· моделей', v.c.reduce((a, x) => a + x[3].length, 0), day ? '· назви оновлено' : due ? '· питав ' + ask4.length : ''); } else console.log('довідник: не вийшло, лишаю старий');
}
