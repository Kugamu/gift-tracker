// Колекції: список кнопками, картка, «слежу» і живе стеження за ордерами (правила — orders.mjs)
import fs from 'node:fs';
import { nk } from './black.mjs';
import { analyse, byCol, loadHist } from './entry.mjs';
import { doOwn } from './own.mjs';
import { dress } from './bought.mjs';
import { oid, watchable, best, stateLine, orderMsg, listMsg, nameOf, pathOf, rival, checkOrder, findFill } from './orders.mjs';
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
  const [, lo, hi] = BANDS[band] || BANDS.a, L = Object.entries(T).filter(([, x]) => x.now >= lo && x.now < hi).sort((a, b) => b[1].n - a[1].n), P = Math.max(1, Math.ceil(L.length / PAGE)), p = Math.max(0, Math.min(P - 1, page)), kb = [...(Object.keys(st.fol || {}).length ? [[{ text: `Слежу: ${Object.keys(st.fol).length}`, callback_data: 'w' }]] : []), Object.entries(BANDS).map(([k, x]) => ({ text: k === band ? `• ${x[0]}` : x[0], callback_data: `l:${k}:0` }))], S = L.slice(p * PAGE, (p + 1) * PAGE);
  for (let i = 0; i < S.length; i += 2) kb.push(S.slice(i, i + 2).map(([k, x]) => ({ text: `${st.fol?.[k] ? '✓ ' : ''}${f(x.now)}  ${x.c}`, callback_data: `k:${k}:${band}:${p}` })));
  if (P > 1) kb.push([{ text: '‹', callback_data: `l:${band}:${(p + P - 1) % P}` }, { text: `${p + 1} из ${P}`, callback_data: 'n' }, { text: '›', callback_data: `l:${band}:${(p + 1) % P}` }]);
  return { text: '<b>Коллекции</b>\nРядом цена в TON, сверху те, что чаще покупают.', reply_markup: { inline_keyboard: kb } };
}
const lines = (P, B, k) => [[k, ''], [k + '-b', 'На фоне Black: '], [k + '-o', 'На фоне Onyx Black: ']].map(([z, t]) => { const l = stateLine(P[z], B[z]); return l && t + (t ? l[0].toLowerCase() + l.slice(1) : l); }).filter(Boolean);
export function cardView(T, P, B, st, k, band = 'a', page = 0) {
  const x = T[k], back = { text: 'К списку', callback_data: `l:${band}:${page}` }; if (!x) return { text: 'За сутки по этой коллекции мало продаж, цену ордера не посчитать.', reply_markup: { inline_keyboard: [[back]] } }; const on = !!st.fol?.[k], L = lines(P, B, k), s = best(P[k] || { mk: {} }, B[k]);
  return { text: `<b>${esc(x.c)}</b>\nПродают от <b>${f(x.now)}</b>\n\n${L.length ? L.join('\n') : 'Место для ордера ещё проверяю. Нажми «Следить», и я напишу, когда оно появится.'}${on ? '\n\nСлежу. Напишу, когда можно ставить ордер.' : ''}`,
    reply_markup: { inline_keyboard: [...(s ? [[{ text: `Я поставил ${s.p}`, callback_data: `o:${k}:${s.mk === 'mrkt' ? 'm' : 'p'}:${s.p}` }]] : []), [{ text: on ? 'Не следить' : 'Следить', callback_data: `f:${k}:${band}:${page}`, ...(on ? {} : { style: 'success' }) }, { text: 'Подробнее', callback_data: `i:${k}` }], [back]] } };
}
export function mineView(T, P, B, st) {
  const L = Object.entries(st.fol || {}); if (!L.length) return { text: 'Пока ни за чем не слежу. Выбери коллекцию и нажми «Следить».', reply_markup: { inline_keyboard: [[{ text: 'Выбрать коллекцию', callback_data: 'l:a:0:n' }]] } };
  return { text: '<b>Слежу</b>\n\n' + L.slice(0, 25).map(([k, c]) => `<b>${esc(c)}</b>\n${lines(P, B, k)[0] || 'Ещё проверяю'}`).join('\n\n'), reply_markup: { inline_keyboard: [...L.slice(0, 30).map(([k, c]) => ({ text: c, callback_data: `k:${k}:a:0` })).reduce((a, b, i) => (i % 2 ? a.at(-1).push(b) : a.push([b]), a), []), [{ text: 'Добавить', callback_data: 'l:a:0:n' }]] } };
}
export function follow(T, st, k, on) { st.fol ||= {}; if (on) st.fol[k] = T[k]?.c || k; else delete st.fol[k]; }

// ---- живе стеження ----
// один запит на 3 секунди: свої ордери — раз на хвилину, решта часу — по колу всі колекції й чорні фони, де ордер має сенс
export async function live(C, { gs, send, store, on = () => true, step = 3000, busy = () => false }) {
  const sleep = ms => new Promise(r => setTimeout(r, ms)); let i = 0;
  while (on()) {
    try {
      if (busy() || !C.P) { await sleep(400); continue; }
      const now = Date.now(), o = (C.st.o || []).find(x => now - (C.seen[x.id] || 0) > 6e4);
      if (o) { o.id ||= oid(); const r = await gs(pathOf(o)); if (Array.isArray(r)) await mine(C, o, r, send, store); C.seen[o.id] = now; }
      else { const fol = Object.keys(C.st.fol || {}).flatMap(k => [k, k + '-b', k + '-o']).filter(k => C.P[k]), Q = [...new Set([...fol, ...watchable(C.P)])]; if (Q.length) { const k = Q[i++ % Q.length]; await look(C, k, gs, send, store); if (i % Q.length === 0) C.full = true; } }
      await daily(C, send, store);
    } catch (e) { console.log('стеження: помилка', e.message); }
    await sleep(step);
  }
}
export async function look(C, k, gs, send, store, now = Date.now()) {
  const p = C.P[k], r = p && await gs(pathOf(p)); if (!Array.isArray(r)) return false;
  const B = C.B[k] = {}; for (const mk of ['mrkt', 'portals']) B[mk] = Math.max(0, ...r.filter(z => rival(z, { mk, b: p.b })).map(z => +z.normalizedPrice || 0));
  const s = best(p, B), st = C.st, fol = !!st.fol?.[k.replace(/-[bo]$/, '')]; if (!s || (st.o || []).some(o => nk(o.c) === nk(p.c) && nk(o.b) === nk(p.b) && !o.m)) return false;
  if (!fol && st.free >= 40 && s.p > st.free) return false;
  // не засмічуємо чат: про одне місце — раз на 8 годин (за чим стежиш — на 2), решти сигналів не більше 8 на добу
  const S = st.sig ||= {}; for (const [a, v] of Object.entries(S)) if (now - v.t > 864e5 || !a.startsWith('o:')) delete S[a]; const a = S['o:' + k]; if (a && now - a.t < (fol ? 2 : 8) * 36e5 || !fol && Object.values(S).filter(v => !v.fol).length >= 8) return false;
  const id = await send(orderMsg(p, k, s, fol)); if (!id) return false; S['o:' + k] = { t: now, ...(fol ? { fol: 1 } : {}) }; (st.msgs ||= []).push({ id, t: now }); store(); console.log('сигнал: ордер'); return true;
}
// мій ордер: перебили — кажемо, до якої ціни піднімати; зник і в каналі є така сама покупка — записуємо подарунок
export async function mine(C, o, r, send, store, now = Date.now(), fill = findFill, own = doOwn) {
  const p = o.m ? null : Object.values(C.P).find(x => nk(x.c) === nk(o.c) && nk(x.b) === nk(o.b)), e = checkOrder(o, r, p); if (o.v && !o.miss) o.sn = now; if (!e) return;
  if (e.out) { if (!await send(e.out)) o.s = 0; store(); return; }
  const L = await fill(o, (o.sn || now) - 18e4); if (!L) return; const st = C.st; let text = `Ордер <b>${esc(nameOf(o))}</b> за ${o.p} больше не стоит.\nЕсли он сработал, пришли ссылку на подарок.`, kb = null;
  if (L.length === 1 && !(st.g || []).some(g => nk(g.slug) === nk(L[0].slug))) { const t = await own(st, { k: 'buy', slug: L[0].slug, p: o.p, t: now }); if (!t) return; if (/^Записал/.test(t)) { const v = C.gs ? await dress(C.gs, st, L[0].slug, t) : t; text = `<b>Ордер сработал</b>\n\n${v.text || t}`; kb = [...(v.reply_markup?.inline_keyboard || []), [{ text: 'Это не мой', callback_data: 'd:' + L[0].slug }]]; } }
  st.o = st.o.filter(x => x !== o); await send({ text, ...(kb ? { reply_markup: { inline_keyboard: kb } } : {}) }); store(); console.log('мій ордер: зник');
}
// раз на день після 10:00 за Києвом — які ордери поставити
async function daily(C, send, store) {
  const k = o => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Kyiv', ...o }).format(new Date()), day = k({}); if (!C.full || C.st.od === day || +k({ hour: '2-digit', hour12: false }) < 10) return;
  C.st.od = day; const v = listMsg(C.P, C.B, C.st.free >= 40 ? C.st.free : 0); if (v.reply_markup) await send(v); store();
}
