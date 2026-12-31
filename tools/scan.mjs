// Збирач для сторінки «Инструменты» (scan.html): На срок, Smart Bid, Order Sniper, Dump Detector, Whale Tracker, Floor Scanner, Arbitrage Finder.
// node tools/scan.mjs s — іде поруч із ботом (bot.yml) окремим процесом: якщо впаде, бот цього не помітить. Лише ринкові дані, нічого особистого.
// Публікує гілку scan: scan.json — усе, що видно одразу; models.json — флори всіх моделей; c/<колекція>.json — продажі й ордери однієї колекції; state.json — памʼять збирача.
// Ще tiers.json — тири моделей і колекцій (tier.mjs) для живого ефіру, past.json — давніші продажі рідкісних моделей, з яких тири й рахуються: кожну колекцію питаємо раз на добу.
// deep.json і deepb.json — уся історія колекцій для сторінки «Анализ» (hist.mjs): звичайні фони й Black, теж раз на добу.
// Флори Telegram і onchain не беремо: у Satellite вони застарілі, на 30% нижчі, хоча справжні продажі там за тією ж ціною (проба 29.12).
import fs from 'node:fs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { pathToFileURL } from 'node:url';
import { nk, isBlack } from './black.mjs';
import { plans, rival } from './orders.mjs';
import { prices } from './mods-list.mjs';
import { satellite } from './sat.mjs';
import { FEE, DAYS, kind, best, sell, chance, up, first } from './bid.mjs';
import { board, doubt, ordinary, past, sound, usually } from './tier.mjs';
import { places, next, notice, shown as freed } from './spot.mjs';
import { snap, rising, calm, wanted, check as proof } from './want.mjs';
import { dates, recent, launches } from './radar.mjs';
import { TERMS, kinds, note as jot, settle, terms } from './term.mjs';
import { body, row as histRow, add as histAdd, daily, join, start, blend } from './hist.mjs';

const MIN = 6e4, H = 36e5, DAY = 1440, E = encodeURIComponent, MK = ['mrkt', 'portals'], BD = { b: 'Black', o: 'Onyx Black' }, FQ = { '': '', b: '&black=true', o: '&onyxBlack=true' };
const LOW = 21.5; // у market.json є лише продажі від 20 TON: що торгується дешевше, оцінюємо за найдешевшими продажами по годинах
const q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor((s.length - 1) * p)]; }, med = a => q(a, .5), r2 = v => Math.round(v * 100) / 100, pc = v => Math.round(v * 1000) / 10, min0 = (...a) => { const L = a.filter(v => v > 0); return L.length ? Math.min(...L) : 0; };
export const keyOf = (c, m = '', b = '') => nk(c) + '|' + nk(m) + '|' + b;

// ---- продажі: ключ → [[хвилина, ціна, маркет], …] від новіших; Black і Onyx Black окремо від решти фонів ----
export function index(D) {
  const S = new Map(), put = (k, v) => { const a = S.get(k); if (a) a.push(v); else S.set(k, [v]); }, C = D.cols.map(nk), M = D.mods.map(nk);
  for (const x of [...D.s].sort((a, b) => b[0] - a[0])) { const b = D.bds[x[5]], z = isBlack(b) ? /^onyx/i.test(b) ? 'o' : 'b' : '', v = [x[0], x[4], x[1]]; put(C[x[2]] + '||' + z, v); if (M[x[3]]) put(C[x[2]] + '|' + M[x[3]] + '|' + z, v); }
  return S;
}
// найдешевший продаж кожної години на кожному маркеті за 7 діб: є для всіх колекцій, і дешевших за 20 TON теж. L — [[годин тому, ціна, маркет], …] від новіших, n — продажів за добу, N — за дві доби на кожному маркеті
export function hourly(D) {
  const ks = Object.keys(D.h || {}).sort().reverse(), t0 = ks.length ? Date.parse(ks[0] + ':00:00Z') : 0, R = {};
  for (const k of ks) { const ago = Math.round((t0 - Date.parse(k + ':00:00Z')) / H); for (const [i, a] of Object.entries(D.h[k])) { const L = R[nk(D.cols[i])] ||= { L: [], n: 0, N: [0, 0] }; if (a[0]) L.L.push([ago, a[2], 0]); if (a[3]) L.L.push([ago, a[5], 1]); if (ago < 24) L.n += a[0] + a[3]; if (ago < 48) { L.N[0] += a[0]; L.N[1] += a[3]; } } }
  return R;
}
// ціна колекції в часі: середина найдешевших продажів кожної години. Один випадковий дешевий продаж її не зрушить.
// За добу вона збігається з обережною ціною продажу (43 колекції, розбіжність −1…+3%), тож нею оцінюємо й ті колекції, де всіх продажів не видно
export const level = (L, ago, w = 3, least = 2) => { const B = {}; for (const x of L) if (x[0] >= ago && x[0] < ago + w) B[x[0]] = Math.min(B[x[0]] ?? Infinity, x[1]); const v = Object.values(B); return v.length >= least ? med(v) : 0; };

// ---- що вміємо оцінити: колекція, чорний фон, модель, модель на чорному ----
const asc = (a, end, days) => [0, 1].map(i => a.filter(x => x[2] === i && x[0] > end - days * DAY).map(x => x[1]).sort((x, y) => x - y));
// продажі змінюються раз на 5–15 хвилин, флори частіше: важку частину рахуємо один раз на кожні нові дані
const MEM = new WeakMap(), basis = D => { let v = MEM.get(D); if (!v) MEM.set(D, v = { S: index(D), R: prices(D), P: plans(D), HL: hourly(D), end: D.s.reduce((a, x) => Math.max(a, x[0]), 0), names: new Map(D.mods.map(m => [nk(m), m])) }); return v; };
// F: n — назви колекцій за ключем, ''|b|o — [флори MRKT, флори Portals]; MF[колекція] = [моделі MRKT, моделі Portals]; BL[колекція] = { b, o } — те саме на чорному
export function scopes(D, F, MF = {}, BL = {}) {
  const { S, R, P, HL, end, names: MN } = basis(D), X = new Map(), fl = (T, c) => [0, 1].map(i => T?.[i]?.[c] || 0), name = F.n;
  for (const c of Object.keys(name)) for (const b of ['', 'b', 'o']) {
    const f = fl(F[b], c), low = min0(...f), hl = HL[c]; if (!low) continue; const a = S.get(c + '||' + b) || [], p = P[c + (b ? '-' + b : '')], o = { c: name[c], m: '', b, k: kind('', b), y: 0, f, low: [[], []], n: 0, tr: 0 }; X.set(c + '||' + b, o);
    if (low >= LOW && (p || b)) { const w = a.map(x => x[1]), d = a.filter(x => x[0] > end - DAY).map(x => x[1]), dd = a.filter(x => x[0] <= end - DAY && x[0] > end - 2 * DAY).map(x => x[1]); o.low = asc(a, end, DAYS.c); o.fr = asc(a, end, DAYS.c / 2); o.n = a.filter(x => x[0] > end - 2 * DAY).length / 2; if (!b && hl) o.n = hl.n;
      o.tr = d.length >= 6 && dd.length >= 6 ? q(d, .25) / q(dd, .25) - 1 : 0; o.y = p ? p.y : w.length >= 4 ? Math.min(med(w.slice(0, 5)), med(w)) : 0; } // ціна вже обережна: 90% продажів наступної доби не дешевші (1418 перевірок за тиждень), ще одна знижка «бо падає» лише псує
    else if (!b && hl) { o.y = level(hl.L, 0, 24, 8); [o.low, o.fr] = [48, 24].map(h => [0, 1].map(i => hl.L.filter(x => x[2] === i && x[0] < h).map(x => x[1]).sort((x, z) => x - z))); o.N = hl.N; o.n = hl.n; const w = level(hl.L, 24, 24, 8); o.tr = o.y && w ? o.y / w - 1 : 0; }
  }
  for (const [k, a] of S) {
    const [c, m, b] = k.split('|'); if (!m || !name[c]) continue; const w = a.filter(x => x[0] > end - DAYS.m * DAY), v = R[c]?.[m]?.[b === 'b' ? 1 : b === 'o' ? 2 : 0] || 0; if (!v || w.length < (b ? 2 : 4) || Math.min(...w.map(x => x[1])) < LOW) continue;
    const f = b ? fl(BL[c]?.[b], m) : fl(MF[c], m), low = b ? min0(...fl(F[b], c)) : min0(...f); if (low && low < LOW) continue; // частина продажів дешевша за 20 TON, їх не видно, і ціна вийшла б завищеною
    const l5 = med(w.slice(0, 5).map(x => x[1])), all = med(w.map(x => x[1])); X.set(k, { c: name[c], m: MN.get(m) || m, b, k: kind(m, b), y: Math.min(Math.abs(v), l5), f, low: asc(w, end, DAYS.m), fr: asc(w, end, DAYS.m / 2), n: w.length / DAYS.m, tr: w.length >= 8 ? l5 / all - 1 : 0, ...(v < 0 ? { rough: 1 } : {}) });
  }
  return { X, S, R, HL, end, names: MN };
}

const FRESH = 60, LIVE = { c: 10, k: 4, m: 3, x: 1.5 }; // продажів на добу: рідше — потім довго продавати
// ---- перші ордери. T: ключ → [хвилина, MRKT, Portals]. Найближчі до заробітку питаємо частіше ----
export const pathOf = x => 'history/orders?collection=' + E(x.c) + (x.m ? '&model=' + E(x.m) : '') + (x.b ? '&backdrop=' + E(BD[x.b]) : '');
export const tops = (L, x) => MK.map(mk => L.filter(z => rival(z, { mk, m: x.m, b: x.b ? BD[x.b] : '' })).reduce((a, z) => Math.max(a, +z.normalizedPrice || 0), 0));
export const topOf = (T, x, now, age) => { const c = nk(x.c) + '|'; return first(k => T.get(c + k), nk(x.m), x.b, now / MIN, age); };
// Скільки хвилин відповідь ще свіжа: що показуємо людині — 10–15, місце з заробітком — 14–30, далеке від нього — довше, рідкісне — утричі довше.
// Модель черги на 6 годин (29.12): показані місця перевірені 7–13 хвилин тому, а зі старим порядком десята частина була б тригодинної давнини
const rare = x => x.n < LIVE[x.k] || !!x.rough, room = (x, t) => Math.max(...[0, 1].map(i => t[i] ? (sell(x, i) * (1 - FEE) - t[i]) / t[i] : -1));
export const every = (x, g, shown) => (shown ? 10 : g > .02 ? 14 : g > 0 ? 22 : g > -.06 ? 35 : 60) * (!x.m ? 1 : shown ? 1.5 : g > 0 ? 2.2 : 3) * (rare(x) && !shown ? 3 : 1);
// seldom — черга рідкісних: їх продають мало, у загальній черзі до них ніколи не дійшло б. Спершу ті, де колекція жвава й ціна вища
export function pickOrder(X, T, now, { wait, shown, seldom } = {}) {
  let r = null; const M = now / MIN; for (const [k, x] of X) {
    if (wait?.get(k) > now || seldom && !rare(x)) continue; const o = T.get(k); let v;
    if (seldom) v = o ? (M - o[0]) / 600 : 2 + Math.min(.9, x.y * (X.get(nk(x.c) + '||')?.n || 0) / 2e5);
    else if (!o) v = (x.k === 'c' ? 9 : rare(x) ? x.m ? 1 : 3 : x.k === 'k' ? 7 : 3) + Math.min(1.9, x.y * x.n / 4e3);
    else { const top = shown?.has(k); v = (M - o[0]) / every(x, room(x, topOf(T, x, now, DAY).t), top); if (top && v >= 1) v *= 3; }
    if (v >= 1 && !(r?.v >= v)) r = { k, x, v };
  } return r;
}

// ---- Order Sniper: куди стати, щоб спрацювало і лишився заробіток ----
export function sniper(X, T, now, max = 60) {
  const L = [], per = {}; for (const x of X.values()) {
    if (rare(x)) continue; const o = topOf(T, x, now, FRESH); if (!o.at || (x.m || x.b) && !o.own) continue; const s = { ...x, t: o.t }, R = [0, 1].filter(i => s.t[i] > 0).map(i => best(s, i)).filter(z => z && z.net >= .5 && z.roi >= .02 && z.p >= 3); if (!R.length) continue;
    const z = R.sort((a, b) => b.v - a.v)[0]; L.push({ x, o, z, v: z.v * Math.min(1, Math.sqrt(x.n / 12)) * (x.tr < -.03 ? .6 : 1) });
  }
  return L.sort((a, b) => b.v - a.v).filter(l => (per[l.x.c] = (per[l.x.c] || 0) + 1) <= 6).slice(0, max).map(({ x, o, z }) => ({ c: x.c, m: x.m, b: x.b, i: z.i, x: z.x, y: r2(z.y), net: r2(z.net), p: Math.round(z.p), t: o.t[z.i], n: Math.round(x.n * 10) / 10, ...(x.tr < -.03 ? { tr: pc(x.tr) } : {}), at: Math.round(o.at) }));
}

// ---- Dump Detector ----
// модель: два останні продажі щонайменше на 8% нижчі за середину попередніх 4 діб. Падіння глибші за 45% — майже завжди чиясь гра цінами до того, а не обвал.
// Повернулась — коли середина наступних продажів знову не нижча за 97% старої ціни. 29.12 за тиждень так вийшло лише в 14% випадків, тому ордер рахуємо від нової ціни
export const DROP = .08; const HOLD = 12 * 60, DEEP = .45;
export function falls(a, end, depth = DAY) { // a — продажі від новіших
  const A = [...a].reverse(), out = []; for (let i = 5; i < A.length; i++) { const t = A[i][0]; if (t <= end - depth || t - A[i - 1][0] > HOLD) continue; const w = A.slice(0, i - 1).filter(x => x[0] > t - 4 * DAY).map(x => x[1]); if (w.length < 5) continue; const now = Math.max(A[i][1], A[i - 1][1]), was = med(w); if (now > was * (1 - DROP) || now < was * (1 - DEEP)) continue; const next = A.slice(i + 1).filter(x => x[0] <= t + DAY).map(x => x[1]); out.push({ t, now, was, back: next.length > 0 && med(next) >= was * .97, next: next.length, last: next.length ? med(next.slice(-3)) : now }); i++; }
  return out;
}
export function dumps(I, F, Hs, now) {
  const { X, S, HL, end } = I, L = [], names = F.n; let seen = 0, back = 0;
  for (const [k, a] of S) { const [c, m, b] = k.split('|'); if (!m || b || !names[c] || a.length < 7 || Math.min(...a.map(x => x[1])) < LOW) continue; const x = X.get(k);
    for (const f of falls(a, end - DAY, 5 * DAY)) if (f.next) { seen++; if (f.back) back++; } // як закінчились давніші падіння: у них уже минула доба
    const f = falls(a, end).at(-1); if (!f || !x) continue; L.push({ k: 'm', c: names[c], m: x.m, d: pc(f.last / f.was - 1), was: r2(f.was), now: r2(f.last), t: f.t, s: f.back ? 2 : f.last > f.now * 1.03 ? 1 : 0, n: a.filter(z => z[0] > end - DAY).length }); }
  const mood = [0, 0, 0]; // дешевшають, стоять, дорожчають за добу
  for (const [c, n] of Object.entries(names)) { const x = change(c, F, Hs, HL, now); if (x.d24 == null) continue; mood[x.d24 <= -1.5 ? 0 : x.d24 >= 1.5 ? 2 : 1]++;
    const w = [[1, x.d1, -2], [6, x.d6, -3], [24, x.d24, -5]].filter(z => z[1] != null && z[1] <= z[2] && x.w[z[0]].every(v => v * 100 <= z[2] / 2)).sort((a, b) => a[1] / a[2] < b[1] / b[2] ? 1 : -1)[0]; if (w && x.p >= 3 && (HL[c]?.n || 0) >= 5) L.push({ k: 'c', c: n, m: '', d: w[1], h: w[0], was: r2(x.p / (1 + w[1] / 100)), now: r2(x.p), t: Math.round(now / MIN), s: w[0] > 1 && x.d1 != null && x.d1 >= 1 ? 1 : 0, n: HL[c].n }); }
  L.sort((a, b) => (a.s === 2) - (b.s === 2) || a.d - b.d); return { L: L.filter(x => x.s < 2 || x.t > end - 12 * 60).slice(0, 90), mood, seen, back };
}

// ---- памʼять про флори: t — хвилини, c — [флори MRKT, флори Portals] колекції на той час; моделі — знімок найнижчої ціни раз на 4 години ----
export function remember(Hs, F, MF, now) {
  Hs.t ||= []; Hs.c ||= {}; Hs.mt ||= []; Hs.m ||= {}; const m = Math.round(now / MIN); Hs.t.push(m); for (const c of Object.keys(F.n)) { const z = Hs.c[c] ||= [[], []]; z.forEach((a, i) => { while (a.length < Hs.t.length - 1) a.push(0); a.push(F[''][i]?.[c] || 0); }); } for (const z of Object.values(Hs.c)) for (const a of z) while (a.length < Hs.t.length) a.push(0);
  // свіжі три години — кожен знімок, давніші — один на годину, далі двох діб не тримаємо
  const keep = []; let h = null; Hs.t.forEach((t, i) => { const ago = m - t, k = Math.floor(t / 60); if (ago > 49 * 60) return; if (ago <= 180 || k !== h) keep.push(i); if (ago > 180) h = k; }); if (keep.length < Hs.t.length) { Hs.t = keep.map(i => Hs.t[i]); for (const c of Object.keys(Hs.c)) Hs.c[c] = Hs.c[c].map(a => keep.map(i => a[i])); }
  const full = Object.keys(MF).length >= Object.keys(F.n).length * .9; if (full && !(m - (Hs.mt.at(-1) || 0) < 230)) { Hs.mt.push(m); const n = Hs.mt.length; for (const [c, z] of Object.entries(MF)) for (const k of new Set([...Object.keys(z[0] || {}), ...Object.keys(z[1] || {})])) { const a = (Hs.m[c] ||= {})[k] ||= []; while (a.length < n - 1) a.push(0); a.push(min0(z[0]?.[k], z[1]?.[k])); }
    const cut = Hs.mt.findIndex(t => m - t <= 29 * 60); if (cut > 0) Hs.mt = Hs.mt.slice(cut); for (const z of Object.values(Hs.m)) for (const k of Object.keys(z)) { if (cut > 0) z[k] = z[k].slice(cut); if (!z[k].some(Boolean)) delete z[k]; } }
}
const near = (Hs, c, now, h, j) => { const t = now / MIN - h * 60, a = Hs.c?.[c]?.[j]; if (!a) return 0; let r = 0, d = Math.max(12, h * 12); Hs.t.forEach((x, i) => { const e = Math.abs(x - t); if (a[i] && e <= d) { d = e; r = a[i]; } }); return r; };
export const agoM = (Hs, c, m, now) => { const t = now / MIN - DAY; let r = 0, d = 200; (Hs.mt || []).forEach((x, i) => { const e = Math.abs(x - t), v = Hs.m?.[c]?.[m]?.[i]; if (v && e <= d) { d = e; r = v; } }); return r; };
// зміна ціни колекції на кожному маркеті окремо: за флорами, а поки памʼяті мало — за найдешевшими продажами годин (середина щонайменше з трьох годин, тож один випадковий продаж нічого не міняє)
const mid = v => { const s = [...v].sort((a, b) => a - b); return s[s.length >> 1]; }, hours = (L, j, ago, w) => L.filter(x => x[2] === j && x[0] >= ago && x[0] < ago + w).map(x => x[1]);
export function change(c, F, Hs, HL, now) {
  const L = HL[c]?.L || [], sales = (h, w = 3) => [0, 1].map(j => { for (const z of [w, 2 * w]) { const a = hours(L, j, 0, z), b = hours(L, j, h, z); if (a.length >= 3 && b.length >= 3) return mid(a) / mid(b) - 1; } return null; }), by = h => { const f = [0, 1].map(j => { const p = F[''][j]?.[c], z = near(Hs, c, now, h, j); return p && z ? p / z - 1 : null; }); return (f.some(v => v != null) ? f : h < 6 ? [] : sales(h)).filter(v => v != null); }, avg = v => v.length ? pc(v.reduce((a, x) => a + x, 0) / v.length) : null;
  const w = { 1: by(1), 6: by(6), 24: by(24) }; return { p: min0(F[''][0]?.[c], F[''][1]?.[c]), d1: avg(w[1]), d6: avg(w[6]), d24: avg(w[24]), d7: avg(sales(156, 12).filter(v => v != null)), w };
}
export const line = L => { const v = []; for (let i = 27; i >= 0; i--) v.push(r2(level(L, i * 6, 6)) || v.at(-1) || 0); return v; }; // тиждень, точка на 6 годин; нулі на початку — колекції ще не було

// ---- Whale Tracker: покупки від 100 TON з giftwhalefeed ----
// Той самий подарунок за добу часто перепродають кілька разів (29.12 — чотири з десяти покупок), тож подарунок рахуємо раз, а котрий це продаж за добу, пишемо поруч
export function whales(W, now) {
  const s = (W?.s || []).filter(x => !/lucky/i.test(x[7])).sort((a, b) => a[1] - b[1] || a[0] - b[0]), m = now / MIN, G = new Map(), id = x => nk(x[2]) + '#' + x[3]; for (const x of s) { const a = G.get(id(x)); if (a) a.push(x); else G.set(id(x), [x]); }
  const C = [...G.values()].map(a => { const z = a.at(-1); return { z, r: a.filter(x => x[1] > z[1] - DAY).length }; }), sum = a => Math.round(a.reduce((v, x) => v + x[6], 0)), hrs = s.length ? Math.max(6, (m - s[0][1]) / 60) : 72, D1 = C.filter(x => x.z[1] > m - DAY), H1 = C.filter(x => x.z[1] > m - 60);
  // скуповують: різних подарунків цієї колекції (3 год) чи моделі (12 год) щонайменше вдвічі більше, ніж зазвичай
  const crowd = (key, h, least) => { const K = new Map(); for (const x of s) { const w = Math.floor((m - x[1]) / 60 / h), k = key(x), o = K.get(k) || K.set(k, { a: new Map(), u: new Set() }).get(k); o.u.add(w + '#' + x[3]); if (!w) o.a.set(x[3], x); } return [...K.values()].map(o => ({ a: [...o.a.values()], n: o.a.size, use: o.u.size / hrs * h })).filter(z => z.n >= least && z.n >= 2 * z.use).sort((x, y) => y.n / y.use - x.n / x.use); };
  const row = (z, h) => { const L = [...z.a].sort((x, y) => y[1] - x[1]); return { c: L[0][2], n: z.n, h, use: Math.round(z.use * 10) / 10, sum: sum(L), lo: r2(Math.min(...L.map(x => x[6]))), t: L[0][1], g: L.slice(0, 5).map(x => [x[4], x[5], r2(x[6])]) }; };
  const out = ({ z: x, r }) => [x[1], x[2], x[3], x[4], x[5], r2(x[6]), x[7], x[9] ? pc(x[8] / x[9] - 1) : null, r];
  return { h: [H1.length, sum(H1.map(x => x.z))], d: [D1.length, sum(D1.map(x => x.z))], col: crowd(x => nk(x[2]), 3, 4).slice(0, 8).map(z => row(z, 3)), mod: crowd(x => nk(x[2]) + '|' + nk(x[4]), 12, 4).slice(0, 8).map(z => ({ ...row(z, 12), m: z.a[0][4] })), s: [...C].sort((a, b) => b.z[1] - a.z[1] || b.z[0] - a.z[0]).slice(0, 200).map(out), top: [...D1].sort((a, b) => b.z[6] - a.z[6]).slice(0, 8).map(out) };
}

// ---- Arbitrage Finder: купити на одному маркеті, продати на іншому. cost — вивід і передача ----
export function routes(I, T, now, cost) {
  const out = []; for (const [k, x] of I.X) {
    if (x.rough) continue; const o = topOf(T, x, now, FRESH); if (!o.at || (x.m || x.b) && !o.own) continue; const last = [0, 1].map(i => { const v = (I.S.get(k) || []).filter(z => z[2] === i && z[0] > I.end - DAYS[x.k] * DAY).slice(0, x.m ? 5 : 12).map(z => z[1]); return v.length < (x.m ? 4 : 6) ? 0 : x.m ? med(v) : q(v, .25); });
    for (const a of [0, 1]) { const b = 1 - a, f = x.f[a], t = o.t[b];
      if (f && t) out.push({ w: 'l', k, x, a, p: f, y: t, net: t * (1 - FEE) - f - cost, at: o.at }); // лот віддати одразу в чужий ордер
      // ордером купити тут, а виставити там, де такі справді дорожчі: ціна — не вище за останні продажі й найдешевший лот на тому маркеті
      const y0 = min0(last[a] || x.y, x.f[a] * .995), y1 = last[b] && x.f[b] ? Math.min(last[b], x.f[b] * .995, (x.y || y0) * 1.08) : 0, p = up(Math.max(o.t[a] + .01, y0 * .84)); if (!y1 || !y0 || !o.t[a] || x.n < LIVE[x.k]) continue; const net = y1 * (1 - FEE) - p - cost, stay = y0 * (1 - FEE) - p; if (net < stay + .3 || net < .5) continue;
      out.push({ w: 'o', k, x, a, p, y: y1, net, stay, at: o.at, ch: chance({ ...x, y: x.y || y0 }, a, p) }); }
  } return out.sort((a, b) => b.net / b.p - a.net / a.p);
}
// у списку: спершу перевірений плюс, далі найближчі до нього. Плюс, якого ще не перевірили наживо, не показуємо
export function market2(R, V, now) {
  const M = now / MIN, row = (r, v) => ({ w: r.w, c: r.x.c, m: r.x.m, b: r.x.b, a: r.a, p: r2(v ? v.p : r.p), y: r2(v ? v.y : r.y), net: r2(v ? v.net : r.net), at: Math.round(v ? v.t : r.at), ...(r.w === 'o' ? { ch: Math.round(r.ch) } : {}) }), l = [], n = {};
  for (const r of R.filter(x => x.w === 'l')) { const v = V.get(vk(r)), ok = v && M - v.t <= 25; if (ok && v.gone || r.net > 0 && !ok) continue; const z = row(r, ok ? v : null); if (z.net < -.25 * z.p || (n[z.c] = (n[z.c] || 0) + 1) > 4) continue; l.push(z); }
  const o = {}; return { l: l.sort((a, b) => (b.net > 0) - (a.net > 0) || b.net / b.p - a.net / a.p).slice(0, 24), o: R.filter(x => x.w === 'o' && x.ch >= 5).sort((a, b) => b.ch * b.net / b.p - a.ch * a.net / a.p).filter(x => (o[x.x.c] = (o[x.x.c] || 0) + 1) <= 4).slice(0, 24).map(r => row(r)) };
}
export const vk = r => r.k + '|' + r.a;

// ---- файл однієї колекції для Smart Bid і Floor Scanner ----
export function card(c, I, F, MF, BL, T, Hs, now, NM = {}) {
  const S = I.S, pre = c + '|', name = NM[c] || {}, fl = (z, m) => [0, 1].map(i => r2(z?.[i]?.[m] || 0)), rr = I.R[c] || {}, M = new Map(), ids = []; const id = m => { if (!M.has(m)) { M.set(m, ids.length); ids.push(m); } return M.get(m); };
  for (const m of new Set([...Object.keys(MF[c]?.[0] || {}), ...Object.keys(MF[c]?.[1] || {})])) id(m); const s = [], y = {}, o = {};
  for (const [k, a] of S) { if (!k.startsWith(pre)) continue; const [, m, b] = k.split('|'); if (m) for (const x of a) if (x[0] > I.end - DAYS.m * DAY) s.push([I.end - x[0], x[1], x[2], id(m), b === 'b' ? 1 : b === 'o' ? 2 : 0]); }
  for (const [k, x] of I.X) if (k.startsWith(pre)) y[k.slice(pre.length)] = [r2(x.y), Math.round(x.n * 10) / 10, pc(x.tr), ...(x.rough ? [1] : [])];
  for (const [k, z] of T) if (k.startsWith(pre)) o[k.slice(pre.length)] = [Math.round(z[0]), z[1], z[2]];
  const trim = a => { while (a.length && !a.at(-1)) a.pop(); return a; }, hl = I.HL[c], cheap = min0(...[0, 1].map(i => F[''][i]?.[c])) < LOW || !s.length;
  return { e: I.end, n: F.n[c], f: ['', 'b', 'o'].flatMap(b => [0, 1].map(i => r2(F[b][i]?.[c] || 0))), m: ids.map(m => { const f = fl(MF[c], m), w = agoM(Hs, c, m, now), p = min0(...f); const k = [f, fl(BL[c]?.b, m), fl(BL[c]?.o, m)]; return trim([name[m] || I.names?.get(m) || m, ...f, w && p ? pc(p / w - 1) : 0, ...k[1], ...k[2], ...k.map((z, i) => min0(...z) && min0(...z) < LOW ? 0 : rr[m]?.[i] || 0)]); }), y, o, s: s.sort((a, b) => a[0] - b[0]).slice(0, 4000), ...(cheap && hl ? { h: hl.L.filter(x => x[0] < 96), N: hl.N } : {}), l: line(hl?.L || []) };
}

// ---- робота: одна черга запитів, найпростроченіша справа першою ----
const PER = { mk: 3 * MIN, fl: 4 * MIN, wh: 5 * MIN, pub: 5 * MIN, mf: 45 * MIN, bl: { b: 60 * MIN, o: 120 * MIN }, fr: 60 * MIN, chk: 10 * MIN, pa: 24 * 60 * MIN, wt: 120 * MIN, nw: 60 * MIN, sp: 3 * MIN, dp: 24 * 60 * MIN, db: 48 * 60 * MIN };
const kyiv = now => +new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Kyiv', hour: '2-digit', hourCycle: 'h23' }).format(new Date(now));
export async function main(OUT, { env = process.env, clock = Date.now, until = null } = {}) {
  const { GS_KEY, PUSH_URL } = env; if (!GS_KEY || !PUSH_URL) { console.log('інструменти: немає ключів'); return; }
  const GAP = +(env.SCAN_GAP ?? 1700), RUN = (+env.RUN_FOR || 18000) * 1000, T0 = clock(), W = OUT + '/w', run = promisify(execFile), sleep = ms => new Promise(r => setTimeout(r, ms)), hold = v => +(env.SCAN_FAST ? v / env.SCAN_FAST : v);
  const git = async (...a) => (await run('git', a, { cwd: W, maxBuffer: 1 << 28, timeout: 120000, encoding: 'buffer' })).stdout; // адреса містить токен, тож тексту помилок git ніде не друкуємо
  fs.mkdirSync(W + '/c', { recursive: true }); if (!fs.existsSync(W + '/.git')) await git('init', '-q');
  // ---- памʼять з минулого разу ----
  const Q = { T: new Map(), MF: {}, NM: {}, mt: {}, BL: {}, bt: {}, FR: {}, V: new Map(), Hs: {}, WH: {}, WC: {}, DT: [], NB: {} }; let F = null, D = null, I = null, whale = null, seen = '', ask = 0, bad = 0, G = null, PA = {}, WT = null, DP = null;
  // гілка є, але не читається — не починаємо з порожнього: наступна публікація стерла б історію цін. Через хвилину нас запустять знову
  let has = null; for (let i = 0; i < 4 && has === null; i++) { if (i) await sleep(hold(5000)); try { const h = String(await git('ls-remote', PUSH_URL, 'refs/heads/scan')).trim(); if (h) await git('fetch', '-q', '--depth=1', PUSH_URL, 'scan'); has = !!h; } catch (e) {} }
  if (has === null) { console.log('інструменти: гілка scan не читається'); return; }
  // памʼять одразу кладемо поруч: гілку щоразу замінюємо цілком, і публікація без state.json стерла б її, якщо бот перезапуститься раніше, ніж ми її збережемо
  if (has) try { const s = String(await git('show', 'FETCH_HEAD:state.json')), j = JSON.parse(s); Object.assign(Q, j, { T: new Map(j.T), V: new Map(j.V) }); fs.writeFileSync(W + '/state.json', s); } catch (e) { has = false; }
  for (const f of ['past.json', 'tiers.json']) if (has) try { const s = String(await git('show', 'FETCH_HEAD:' + f)), j = JSON.parse(s); if (f === 'past.json') { PA = j.c || {}; WT = j.w || null; } fs.writeFileSync(W + '/' + f, s); } catch (e) {}
  // уся історія колекцій: з гілки, а вперше — з початкового набору
  if (has) try { const a = JSON.parse(await git('show', 'FETCH_HEAD:deep.json')), b = JSON.parse(await git('show', 'FETCH_HEAD:deepb.json')); DP = { c: Object.fromEntries(Object.entries(a.c).map(([k, z]) => [k, { n: z.n, w: z.w, t: z.t, b: b.c[k]?.b || [], tb: b.c[k]?.t }])), g: a.g || [], cb: a.cb || [] }; } catch (e) {}
  try { DP = blend(start(JSON.parse(fs.readFileSync(new URL('../deep-seed.json', import.meta.url), 'utf8'))), DP); } catch (e) { DP ||= start({}); }
  console.log(has ? `інструменти: памʼять є, ордерів ${Q.T.size} · моделей у колекцій ${Object.keys(Q.MF).length}` : 'інструменти: памʼяті ще немає');
  const raw = satellite(GS_KEY, GAP), one = f => async (...a) => { if (GAP && kyiv(clock()) < 7) await sleep(GAP); ask++; const v = await f(...a); if (v == null) bad++; return v; }, gs = one(raw), post = one((p, b) => raw.post(p, b)); // уночі вдвічі рідше
  const W4 = { p: {}, l: Q.Sp || [] }, hot = satellite(GS_KEY, GAP && GAP * 1.8); let HOT = new Map(); delete Q.Sp;
  const E1 = clock, late = (t, per) => !(E1() - (t || 0) < hold(per)), wait = new Map(), due = { mk: 0, fl: 0, wh: 0, wt: 0, nw: 0, pub: 0 };
  // ---- справи ----
  async function market() { // продажі збирає market.yml; беремо, коли там щось нове
    const h = String(await git('ls-remote', PUSH_URL, 'refs/heads/data')).slice(0, 40); if (h.length !== 40 || h === seen) return; await git('fetch', '-q', '--depth=1', PUSH_URL, 'data'); D = JSON.parse(await git('show', 'FETCH_HEAD:market.json')); try { G = JSON.parse(await git('show', 'FETCH_HEAD:mods.json')); } catch (e) {} seen = h; I = null; }
  async function floors() { const G = { n: {} }; for (const b of ['', 'b', 'o']) { G[b] = []; for (const mk of MK) { const r = await gs('history/floors?market=' + mk + FQ[b]) || await gs('history/floors?market=' + mk + FQ[b]); if (!r || typeof r !== 'object') return false; G[b].push(Object.fromEntries(Object.entries(r).filter(([c, v]) => /[a-z]/i.test(c) && +v > 0).map(([c, v]) => { G.n[nk(c)] ||= c; return [nk(c), +v]; }))); } } if (Object.keys(G.n).length < 60 && F) return false; F = G; unlock(); return true; }
  // флор MRKT у дешевих колекціях — часто лот, який ще не можна вивести (29.12: у 9 із 18), і він нижчий за справжній на 1–8%. Беремо найдешевший вільний
  const unlock = () => { for (const [c, z] of Object.entries(Q.FR)) { const v = F[''][0][c]; if (v && z[0] > v && Math.abs(v / z[1] - 1) < .012 && !late(z[2], 3 * PER.fr)) F[''][0][c] = z[0]; } };
  async function free(c) { const L = await gs('search/mrkt/' + E(F.n[c])); if (!Array.isArray(L)) return void (Q.FR[c] = [Q.FR[c]?.[0] || 0, Q.FR[c]?.[1] || 0, E1() - hold(PER.fr) + 3 * MIN]); const P = L.filter(x => +x?.normalizedPrice > 0), all = min0(...P.map(x => +x.normalizedPrice)), f = min0(...P.filter(x => x.isLocked !== true).map(x => +x.normalizedPrice)); Q.FR[c] = [f || all, all, E1()]; if (all && f > all) F[''][0][c] = f; }
  async function models(c) { const z = []; for (const mk of MK) { const r = await gs(`history/models-floors?collectionName=${E(F.n[c])}&market=${mk}`); if (!r || typeof r !== 'object') { Q.mt[c] = E1() - hold(PER.mf) + 2 * MIN; return; } z.push(r); } const N = Q.NM[c] = {}; Q.MF[c] = z.map(r => Object.fromEntries(Object.entries(r).filter(([m, v]) => m && +v > 0).map(([m, v]) => { N[nk(m)] = m; return [nk(m), r2(+v)]; }))); Q.mt[c] = E1(); }
  // найдешевші 50 лотів на чорному: звідси флори моделей на чорному
  async function dark(c, b) { const r = []; for (const mk of MK) { const L = await gs(`search/${mk}/${E(F.n[c])}?backdrops=${E(BD[b])}`); if (!Array.isArray(L)) { (Q.bt[c] ||= {})[b] = E1() - hold(PER.bl[b]) + 4 * MIN; return; } const o = {}; for (const x of L) { const p = +x?.normalizedPrice, m = nk(x?.modelName); if (p > 0 && m && x.isLocked !== true && nk(x.backdropName) === nk(BD[b]) && !(o[m] <= p)) o[m] = r2(p); } r.push(o); } (Q.BL[c] ||= {})[b] = r; (Q.bt[c] ||= {})[b] = E1(); }
  async function order({ k, x }, ask = gs) { const L = await ask(pathOf(x)); if (!Array.isArray(L)) return void wait.set(k, E1() + 2 * MIN); const was = Q.T.get(k), z = [Math.round(E1() / MIN), ...tops(L, x).map(v => Math.round(v * 1e4) / 1e4)]; Q.T.set(k, z); if (notice(W4, k, x, was, z, E1() / MIN)) fs.writeFileSync(OUT + '/spot.json', JSON.stringify(freed(W4))); }
  // перенос «лот → ордер» показуємо лише після перевірки: сам лот (чи можна вивести) і ордер під нього просто зараз
  async function check(r) { const L = await gs(`search/${MK[r.a]}/${E(r.x.c)}${r.x.m || r.x.b ? '?' + [r.x.m && 'models=' + E(r.x.m), r.x.b && 'backdrops=' + E(BD[r.x.b])].filter(Boolean).join('&') : ''}`), O = Array.isArray(L) ? await gs(pathOf(r.x)) : null; if (!Array.isArray(O)) return; const t = tops(O, r.x), l = L.filter(z => z.isLocked !== true && +z.normalizedPrice > 0 && (!r.x.m || nk(z.modelName) === nk(r.x.m)) && (!r.x.b || nk(z.backdropName) === nk(BD[r.x.b]))).sort((a, b) => a.normalizedPrice - b.normalizedPrice)[0], M = E1() / MIN, y = t[1 - r.a]; Q.T.set(r.k, [Math.round(M), ...t]); Q.V.set(vk(r), l && y ? { t: M, p: +l.normalizedPrice, y, net: y * (1 - FEE) - l.normalizedPrice - cost() } : { t: M, gone: 1, net: -1 }); }
  // давніші продажі тих, кого цього тижня не продавали: без них тир рахувався б за найдешевшим лотом, а він у рідкісних часто завищений
  async function old(c) { const z = Q.MF[c], f = Object.fromEntries([...new Set([...Object.keys(z[0] || {}), ...Object.keys(z[1] || {})])].map(m => [m, min0(z[0]?.[m], z[1]?.[m])])), L = new Map(); for (const [m, r] of G?.c.find(x => nk(x[0]) === c)?.[3] || []) L.set(nk(m), { m, r }); for (const m of Object.keys(f)) if (!L.has(m)) L.set(m, { m: Q.NM[c]?.[m] || m, r: 20 });
    const ask1 = doubt([...L].map(([k, x]) => ({ ...x, f: f[k] || 0, y: sound(Math.abs(fresh().R[c]?.[k]?.[0] || 0), f[k] || 0, usually(Q.Hs.m?.[c]?.[k], f[k])) })), ordinary(f)), now = E1(), r = ask1.length ? await past(post, F.n[c], ask1, { now }) : { R: {} }, was = PA[c]?.m || {}; if (!r) { PA[c] = { m: was, t: now - hold(PER.pa) + 10 * MIN }; return; }
    PA[c] = { t: r.part ? now - hold(PER.pa) / 2 : now, m: Object.fromEntries(Object.entries(r.R).map(([m, a]) => [m, a.length ? a.map(x => [Math.round((now - x[0]) / MIN), x[1]]) : was[m] || []]).filter(x => x[1].length)) }; }
  // ще одна точка історії колекції: 20 останніх продажів
  async function deep(c, b) { const z = DP.c[c] ||= { n: F.n[c], w: [], b: [] }, now = E1(), r = histRow(await post('history/' + E(z.n), body(now, b)), now, b), k = b ? 'tb' : 't', per = b ? PER.db : PER.dp; if (!r) { z[k] = now - hold(per) + 20 * MIN; return; } z[k] = now; if (r.length) z[b ? 'b' : 'w'] = histAdd(z[b ? 'b' : 'w'], b ? r.slice(0, 4) : r); }
  async function wish() { const v = await gs('filters-load'); if (!v || typeof v !== 'object') { due.wt = E1() + hold(5 * MIN); return; } WT = Object.fromEntries(Object.entries(v).map(([c, z]) => [c, { noFilter: z?.noFilter || 0, byModel: z?.byModel || {} }])); const f = cheapest(); if (snap(Q.WH, WT, f, E1())) proof(Q.WC, calm(rising(Q.WH, WT, f, E1())), Q.WH, f, E1()); }
  const cheapest = () => Object.fromEntries(Object.entries(Q.MF).map(([c, z]) => [c, Object.fromEntries([...new Set([...Object.keys(z[0] || {}), ...Object.keys(z[1] || {})])].map(m => [m, min0(z[0]?.[m], z[1]?.[m])]))]));
  async function born() { const L = await dates(); if (!L) { due.nw = E1() + hold(5 * MIN); return; } Q.DT = recent(L, E1(), 100).slice(0, 6).map(x => [x.c, x.up, x.au]); }
  // обіг колекції за добу в TON: market.json рахує його погодинно
  const vol = () => { const V = {}, ks = Object.keys(D.h || {}).sort().slice(-24); for (const h of ks) for (const [i, a] of Object.entries(D.h[h])) { const c = nk(D.cols[i]); V[c] = (V[c] || 0) + a[1] + a[4]; } return V; };
  const tiers = now => { const V = vol(), X = I.X, C = {}; for (const c of Object.keys(F.n)) C[c] = { p: min0(F[''][0]?.[c], F[''][1]?.[c]), d: V[c] || 0, b: X.get(c + '||b')?.y || 0, o: X.get(c + '||o')?.y || 0 }; return board({ n: F.n, N: Q.NM, R: I.R, G, P: PA, W: WT, C, H: Q.Hs.m || {}, now, F: cheapest() }); };
  const gram = () => (Array.isArray(D?.ton) ? +D.ton.at(-1)?.[1] : +D?.ton) || 0; // у market.json це список [година, курс]
  const cost = () => .6 + 25 * .015 / (gram() || .75); // вивід і передача 25 зірок, як у bought.mjs
  const fresh = () => I ||= scopes(D, F, Q.MF, Q.BL);
  const turn = () => { // що з рідкого вже час оновити
    const L = []; for (const c of Object.keys(F.n)) { if (late(Q.mt[c], PER.mf)) L.push([(E1() - (Q.mt[c] || 0)) / PER.mf, () => models(c)]); for (const b of ['b', 'o']) if (min0(F[b][0]?.[c], F[b][1]?.[c]) >= LOW && late(Q.bt[c]?.[b], PER.bl[b])) L.push([(E1() - (Q.bt[c]?.[b] || 0)) / PER.bl[b], () => dark(c, b)]); const v = F[''][0]?.[c]; if (v && v < 25 && late(Q.FR[c]?.[2], PER.fr)) L.push([(E1() - (Q.FR[c]?.[2] || 0)) / PER.fr, () => free(c)]); if (G && Q.MF[c] && late(PA[c]?.t, PER.pa)) L.push([(E1() - (PA[c]?.t || 0)) / PER.pa, () => old(c)]); if (late(DP.c[c]?.t, PER.dp)) L.push([1 + (E1() - (DP.c[c]?.t || 0)) / PER.dp / 1e6, () => deep(c, '')]); if (min0(F.b[0]?.[c], F.b[1]?.[c]) && late(DP.c[c]?.tb, PER.db)) L.push([1 + (E1() - (DP.c[c]?.tb || 0)) / PER.dp / 1e6, () => deep(c, 'b')]); } /* історія нікуди не поспішає: нехай спершу йдуть флори */
    return L.sort((a, b) => b[0] - a[0])[0]?.[1]; };
  let R = [], shown = new Set(); const suspect = () => R.find(r => r.w === 'l' && r.net > -.2 && r.p <= 1500 && !(E1() / MIN - (Q.V.get(vk(r))?.t || 0) < hold(PER.chk) / MIN));
  // ---- публікація ----
  const was = new Map(), put = (f, v) => { const s = JSON.stringify(v); if (was.get(f) === s) return 0; was.set(f, s); fs.writeFileSync(W + '/' + f, s); return 1; }, state = () => put('state.json', { ...Q, Sp: W4.l, T: [...Q.T].filter(([, z]) => E1() / MIN - z[0] < DAY), V: [...Q.V].filter(([, z]) => E1() / MIN - z.t < 60) });
  // «На срок»: списки, журнал порад і скільки з них справдилось. Помилка тут не має зупинити решту
  const span = (cols, nw, now) => { try { const l = terms(I.X, (x, T) => topOf(Q.T, x, now, T > 7 ? 3 * FRESH : FRESH), kinds({ c: DP.c, g: DP.g }, { cols, nw })), m = now / MIN; Q.TJ = settle(Q.TJ || [], I.S, I.X, I.end, m, Q.TR ||= {}); jot(Q.TJ, l, I.X, m); Q.T0 ||= Math.floor(now / 864e5); return { l, r: Q.TR, d: Q.T0 }; } catch (e) { console.log('інструменти: на строк не вийшло', e.message); return null; } };
  async function publish() {
    const now = E1(); I = null; fresh(); R = routes(I, Q.T, now, cost()); const ch = {}, names = F.n, cols = Object.keys(names).map(c => { const x = ch[c] = change(c, F, Q.Hs, I.HL, now), t = ['', 'b', 'o'].flatMap(b => { const z = Q.T.get(c + '||' + b); return z ? [r2(z[1]), r2(z[2])] : [0, 0]; }); return [names[c], ['', 'b', 'o'].flatMap(b => [0, 1].map(i => r2(F[b][i]?.[c] || 0))), [x.d1, x.d6, x.d24, x.d7], I.HL[c]?.n || 0, line(I.HL[c]?.L || []), t]; }).filter(x => x[1].some(Boolean)).sort((a, b) => min0(...b[1]) - min0(...a[1]));
    const du = dumps(I, F, Q.Hs, now), ar = market2(R, Q.V, now), sn = sniper(I.X, Q.T, now), wh = whales(whale, now); HOT = places(I.X, new Set(Q.DT.filter(x => !x[2] && now - x[1] < 45 * DAY * MIN).map(x => nk(x[0])))); const ff = cheapest(), up = WT ? calm(rising(Q.WH, WT, ff, now)).slice(0, 60) : [], wt = { from: Q.WH.t?.[0] || 0, up: up.map(({ g, ch, ...x }) => ({ ...x, ch: pc(ch) })), top: WT ? wanted(WT, ff).slice(0, 40) : [], n: Q.WC.n || [0, 0, 0, 0] }, nw = launches(Q, D, I, F, now); const tm = span(cols, nw, now); shown = new Set([...sn, ...TERMS.flatMap(T => (tm?.l[T] || []).slice(0, 6)), ...ar.o, ...ar.l.filter(r => r.net > -.01 * r.p)].map(r => keyOf(r.c, r.m, r.b))); let n = put('scan.json', { t: now, ton: gram(), cost: r2(cost()), cols, sn, du, ar, wh, fr: freed(W4), wt, nw, ...(tm ? { tm } : {}) });
    const idx = Object.fromEntries(cols.map((x, i) => [nk(x[0]), i])), all = []; for (const [c, z] of Object.entries(Q.MF)) { if (idx[c] === undefined) continue; for (const m of new Set([...Object.keys(z[0]), ...Object.keys(z[1])])) { const p = min0(z[0][m], z[1][m]), a = agoM(Q.Hs, c, m, now), u = I.R[c]?.[m]?.[0] || 0; if (p) all.push([idx[c], Q.NM[c]?.[m] || m, p, z[0][m] === p ? 0 : 1, a ? pc(p / a - 1) : null, u > 0 && p >= LOW ? r2(u) : 0]); } }
    if (all.length) n += put('models.json', { t: now, c: cols.map(x => x[0]), m: all }); for (const c of Object.keys(names)) if (idx[c] !== undefined) n += put(`c/${c}.json`, card(c, I, F, Q.MF, Q.BL, Q.T, Q.Hs, now, Q.NM));
    { const d = Math.floor(now / 864e5), S = I.S.get('creamybowl||b'), gr = Math.round(gram() * 1e4) / 1e4; if (S) DP.cb = join(DP.cb, daily(S)); if (gr) DP.g = [...DP.g.filter(x => x[0] !== d), [d, gr]]; const E2 = Object.entries(DP.c); n += put('deep.json', { c: Object.fromEntries(E2.map(([k, z]) => [k, { n: z.n, w: z.w, t: z.t || 0 }])), g: DP.g, cb: DP.cb }); n += put('deepb.json', { c: Object.fromEntries(E2.filter(([, z]) => z.b.length).map(([k, z]) => [k, { b: z.b, t: z.tb || 0 }])) }); }
    n += state(); n += put('past.json', { c: PA, w: WT }); // тири — коли давні продажі зібрані майже для всіх: до того рідкісні виглядали б дорожчими, ніж є
    if (G && WT && Object.keys(names).filter(c => PA[c]?.t).length >= Object.keys(names).length * .9) n += put('tiers.json', tiers(now));
    // один коміт без історії; попередній лежить поруч, тож git надсилає лише те, що змінилось
    await git('add', '-A'); const tree = String(await git('write-tree')).trim(), id = String(await git('-c', 'user.name=github-actions[bot]', '-c', 'user.email=41898282+github-actions[bot]@users.noreply.github.com', 'commit-tree', tree, '-m', 'Інструменти')).trim(); await git('push', '-qf', PUSH_URL, id + ':refs/heads/scan');
    console.log(`інструменти: файлів ${n} · ордерів ${Q.T.size}/${I.X.size} · підбір ${sn.length} · на строк ${TERMS.map(T => tm?.l[T].length ?? '-').join('/')}, у журналі ${Q.TJ?.length || 0} · падінь ${du.L.length} · переносів ${ar.l.filter(x => x.net > 0).length}+${ar.o.length} · китів ${wh.d[0]} · запитів ${ask}, відмов ${bad} · ${Math.round((E1() - now) / 100) / 10} с`); ask = bad = 0;
  }
  async function big() { const f = OUT + '/whales.json'; if (!fs.existsSync(f)) try { await git('fetch', '-q', '--depth=1', PUSH_URL, 'deals'); fs.writeFileSync(f, await git('show', 'FETCH_HEAD:whales.json')); } catch (e) {} if (!env.SCAN_NOWHALES) try { await run('node', [new URL('./whales.mjs', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'), f], { timeout: 120000 }); } catch (e) {} try { whale = JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) {} }
  const job = async (k, per, f) => { due[k] = E1() + hold(per); try { return await f(); } catch (e) { due[k] = E1() + Math.min(hold(per), MIN); console.log('інструменти:', k, 'не вийшло', e.name === 'Error' && e.cmd ? '(git)' : e.message); } };
  let k = 0, asked = 0, extra = 0, ended = false; const alive = () => clock() - T0 < RUN && !(until && until({ Q, asked, extra, due }));
  // дорогі місця: окрема повільна смуга, коло за ~3 хвилини, уночі вдвічі довше (spot.mjs)
  const guard = (async () => { while (!ended) { const x = HOT.size ? next(W4, HOT, Q.T, E1(), hold(PER.sp) / MIN, k => wait.get(k) > E1()) : null; if (!x) { await sleep(Math.max(1, hold(2000))); continue; } try { if (!GAP) await sleep(15); else if (kyiv(E1()) < 7) await sleep(GAP * 1.8); ask++; extra++; await order(x, hot); } catch (e) { await sleep(hold(2000)); } } })();
  try { while (alive()) {
    const now = E1(); if (now >= due.mk) { await job('mk', PER.mk, market); continue; } if (now >= due.fl) { await job('fl', PER.fl, async () => { if (await floors()) { remember(Q.Hs, F, Q.MF, E1()); I = null; } else due.fl = E1() + hold(MIN); }); continue; }
    if (!D || !F) { await sleep(hold(5000)); continue; } if (now >= due.wh) { await job('wh', PER.wh, big); continue; } if (now >= due.wt) { await job('wt', PER.wt, wish); continue; } if (now >= due.nw) { await job('nw', PER.nw, born); continue; } if (now >= due.pub) { await job('pub', PER.pub, publish); continue; }
    k++; try { const f = k % 2 && turn(); if (f) { await f(); continue; } const s = k % 5 === 0 && suspect(); if (s) { await check(s); continue; } const X = fresh().X, z = asked % 10 === 9 && pickOrder(X, Q.T, now, { wait, seldom: true }) || pickOrder(X, Q.T, now, { wait, shown }); if (z) { await order(z); asked++; } else if (!turn()) await sleep(hold(2000)); } catch (e) { console.log('інструменти: помилка', e.message); await sleep(hold(2000)); }
  } } finally { ended = true; }
  await guard; if (D && F) await job('pub', PER.pub, publish); return Q;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main(process.argv[2] || 's');
