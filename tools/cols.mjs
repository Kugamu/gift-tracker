// Колекції: список кнопками, картка, «слежу» і живе стеження за ордерами (правила — orders.mjs)
import fs from 'node:fs';
import { nk } from './black.mjs';
import { analyse, byCol, loadHist } from './entry.mjs';
import { doOwn } from './own.mjs';
import { dress } from './bought.mjs';
import { undercut } from './undercut.mjs';
import { oid, best, maybe, mineOf, stateLine, topsOf, nameOf, pathOf, checkOrder, findFill } from './orders.mjs';
const DAY = 1440, PAGE = 14;
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'), f = v => (Math.abs(v) >= 100 ? Math.round(v) : Math.round(v * 10) / 10).toLocaleString('ru-RU').replace('-', '−'), q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor((s.length - 1) * p)]; };

// таблиця колекцій: T[ключ] = { c, now, n, wk }
export function table(DIR, D = JSON.parse(fs.readFileSync(DIR + '/market.json', 'utf8'))) {
  const G = byCol(D), H = loadHist(DIR), end = D.s.reduce((a, x) => Math.max(a, x[0]), 0), beg = Math.max(D.s.reduce((a, x) => Math.min(a, x[0]), end), end - 7 * DAY), T = {};
  for (const [c, a] of Object.entries(G)) { const x = analyse(c, a, H, end, beg, null, null); if (x) T[nk(c)] = { c, now: x.now, n: x.n, wk: x.wk }; } return T;
}
export const find = (T, s) => { const k = nk(s); if (k.length < 3) return null; if (T[k]) return k; return Object.keys(T).filter(x => x.includes(k)).sort((a, b) => a.length - b.length)[0] || null; };

// ---- команди й кнопки ----
export function parseCols(t) {
  const s = String(t || '').trim(); if (/^\/?(?:коллекции|колекції|список|cols)$/i.test(s)) return { k: 'list' }; if (/^\/?(?:слежу|стежу|следить|watch)$/i.test(s)) return { k: 'mine' };
  const m = /^(следи(?:ть)?|стеж(?:ити)?|не следи(?:ть)?|не стеж(?:ити)?)(?:\s+за)?\s+(.{2,40})$/i.exec(s); return m ? { k: /^не/i.test(m[1]) ? 'off' : 'on', q: m[2] } : null;
}
export const BANDS = { a: ['Все', 0, 1e9], b: ['до 60', 0, 60], c: ['60–150', 60, 150], d: ['от 150', 150, 1e9] };
export function listView(T, st, band = 'a', page = 0) {
  const [, lo, hi] = BANDS[band] || BANDS.a, L = Object.entries(T).filter(([, x]) => x.now >= lo && x.now < hi).sort((a, b) => b[1].n - a[1].n), P = Math.max(1, Math.ceil(L.length / PAGE)), p = Math.max(0, Math.min(P - 1, page)), kb = [...(Object.keys(st.fol || {}).length ? [[{ text: `Избранное: ${Object.keys(st.fol).length}`, callback_data: 'w' }]] : []), Object.entries(BANDS).map(([k, x]) => ({ text: k === band ? `• ${x[0]}` : x[0], callback_data: `l:${k}:0` }))], S = L.slice(p * PAGE, (p + 1) * PAGE);
  for (let i = 0; i < S.length; i += 2) kb.push(S.slice(i, i + 2).map(([k, x]) => ({ text: `${st.fol?.[k] ? '✓ ' : ''}${f(x.now)}  ${x.c}`, callback_data: `k:${k}:${band}:${p}` })));
  if (P > 1) kb.push([{ text: '‹', callback_data: `l:${band}:${(p + P - 1) % P}` }, { text: `${p + 1} из ${P}`, callback_data: 'n' }, { text: '›', callback_data: `l:${band}:${(p + 1) % P}` }]);
  return { text: '<b>Коллекции</b>\nРядом цена в TON, сверху те, что чаще покупают.', reply_markup: { inline_keyboard: kb } };
}
// ордери колекції та її чорних фонів — питаємо, коли картку відкрили
export async function cardTops(P, B, k, ask) { await Promise.all([k, k + '-b', k + '-o'].filter(z => P[z]).map(async z => { const t = await topsOf(P[z], ask); if (t) B[z] = { ...t, t: Date.now() }; })); }
export function cardView(T, P, B, st, k, band = 'a', page = 0) {
  const x = T[k], back = { text: 'К списку', callback_data: `l:${band}:${page}` }; if (!x) return { text: 'За сутки по этой коллекции мало продаж, цену ордера не посчитать.', reply_markup: { inline_keyboard: [[{ text: 'Следить за рынком', callback_data: `y:${k}` }, { text: 'Новые лоты', callback_data: `j:${k}:n` }], [back]] } };
  const on = !!st.fol?.[k], Z = [[k, ''], [k + '-b', 'Black'], [k + '-o', 'Onyx Black']].map(([z, t]) => { const o = mineOf(st.o, P[z]); return o ? { z, t, o, l: `Твой ордер стоит: ${o.p}` } : { z, t, l: stateLine(P[z], B[z]), s: best(P[z], B[z]) }; }).filter(z => z.l && (!z.t || z.s || z.o));
  const none = ![k, k + '-b', k + '-o'].some(z => P[z]) ? 'Дорогих продаж мало, ордер не посчитать.' : ![k, k + '-b', k + '-o'].some(z => B[z]) ? 'Маркеты не ответили, открой ещё раз через минуту.' : 'Сейчас ставить нечего: заработка не останется.';
  return { text: `<b>${esc(x.c)}</b>\n${Z[0]?.t ? '\n' : ''}${Z.length ? Z.map(z => (z.t ? `<b>Фон ${z.t}</b>\n` : '') + z.l).join('\n\n') : none}`,
    reply_markup: { inline_keyboard: [...Z.filter(z => z.s).map(z => [{ text: `Поставил${z.t ? ' ' + z.t : ''}: ${z.s.p}`, callback_data: `o:${z.z}:${z.s.mk === 'mrkt' ? 'm' : 'p'}:${z.s.p}` }]), [{ text: 'Следить за рынком', callback_data: `y:${k}` }, { text: 'Новые лоты', callback_data: `j:${k}:n` }], [{ text: on ? 'Убрать из избранного' : 'В избранное', callback_data: `f:${k}:${band}:${page}` }, { text: 'Подробнее', callback_data: `i:${k}` }], [back]] } };
}
export function mineView(T, st) {
  const L = Object.entries(st.fol || {}); if (!L.length) return { text: 'В избранном пусто. Открой коллекцию и нажми «В избранное».', reply_markup: { inline_keyboard: [[{ text: 'Выбрать коллекцию', callback_data: 'l:a:0:n' }]] } };
  return { text: '<b>Избранное</b>\nНажми на коллекцию, покажу ордер.', reply_markup: { inline_keyboard: [...L.slice(0, 30).map(([k, c]) => ({ text: (T[k] ? f(T[k].now) + '  ' : '') + c, callback_data: `k:${k}:a:0` })).reduce((a, b, i) => (i % 2 ? a.at(-1).push(b) : a.push([b]), a), []), [{ text: 'Добавить', callback_data: 'l:a:0:n' }]] } };
}
export function follow(T, st, k, on) { st.fol ||= {}; if (on) st.fol[k] = T[k]?.c || k; else delete st.fol[k]; }

// ---- живе стеження ----
const GAP = +(process.env.GAP || 300) * 1000; // як часто дивимось на кожен свій подарунок
// крок на 5 секунд: свої ордери — раз на хвилину, свої подарунки (чи не підрізали) — раз на 5 хвилин, решта часу — перші ордери там, де місце можливе, щоб підбір відповідав одразу. Сам бот про них не пише
export async function live(C, { gs, send, store, on = () => true, step = 5000, busy = () => false }) {
  const sleep = ms => new Promise(r => setTimeout(r, ms)); let i = 0;
  while (on()) {
    try {
      if (busy() || !C.P) { await sleep(400); continue; }
      const now = Date.now(), o = (C.st.o || []).find(x => now - (C.seen[x.id] || 0) > 6e4), gift = (C.st.g || []).find(x => now - (C.seen['g:' + x.n] || 0) > GAP);
      if (o) { o.id ||= oid(); const r = await gs(pathOf(o)); if (Array.isArray(r)) await mine(C, o, r, send, store); C.seen[o.id] = now; }
      else if (gift) { const k = 'g:' + gift.n; C.seen[k] = now; const c = C.M?.cols?.find(x => nk(x) === nk(gift.c)) || gift.c, v = await undercut(gs, gift, c); if (v) { if (!await send(v)) { gift.l.first = 1; delete gift.l.t; } console.log('підрізали: повідомив'); store(); } else if (gift.l?.w && now - gift.l.w < 6e4) C.seen[k] = now - GAP + Math.min(6e4, GAP); }
      else { const Q = Object.keys(C.P).filter(k => maybe(C.P[k])), k = Q[i++ % Q.length], t = k && await topsOf(C.P[k], gs); if (t) C.B[k] = { ...t, t: Date.now() }; }
    } catch (e) { console.log('стеження: помилка', e.message); }
    await sleep(step);
  }
}
// мій ордер: перебили — кажемо, до якої ціни піднімати; зник і в каналі є така сама покупка — записуємо подарунок
export async function mine(C, o, r, send, store, now = Date.now(), fill = findFill, own = doOwn) {
  const p = o.m ? null : Object.values(C.P).find(x => nk(x.c) === nk(o.c) && nk(x.b) === nk(o.b)), e = checkOrder(o, r, p, now); if (o.v && !o.miss) o.sn = now; if (!e) return;
  if (e.out) { if (!await send(e.out)) e.undo ? e.undo() : o.s = 0; store(); return; }
  const L = await fill(o, (o.sn || now) - 18e4); if (!L) return; const st = C.st; let text = `Ордер <b>${esc(nameOf(o))}</b> за ${o.p} больше не стоит.\nЕсли он сработал, пришли ссылку на подарок.`, kb = null;
  if (L.length === 1 && !(st.g || []).some(g => nk(g.slug) === nk(L[0].slug))) { const t = await own(st, { k: 'buy', slug: L[0].slug, p: o.p, t: now }); if (!t) return; if (/^Записал/.test(t)) { const z = st.g?.find(g => nk(g.slug) === nk(L[0].slug)); if (z) z.bm = o.mk; const v = C.gs ? await dress(C.gs, st, L[0].slug, t, C.P) : t; text = `<b>Ордер сработал</b>\n\n${v.text || t}`; kb = [...(v.reply_markup?.inline_keyboard || []), [{ text: 'Это не мой', callback_data: 'd:' + L[0].slug }]]; } }
  st.o = st.o.filter(x => x !== o); await send({ text, ...(kb ? { reply_markup: { inline_keyboard: kb } } : {}) }); store(); console.log('мій ордер: зник');
}
