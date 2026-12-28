// Колекції: список кнопками, картка, «слежу» і живе стеження за ордерами (правила — orders.mjs)
import fs from 'node:fs';
import { nk } from './black.mjs';
import { analyse, byCol, loadHist } from './entry.mjs';
import { doOwn } from './own.mjs';
import { dress } from './bought.mjs';
import { undercut } from './undercut.mjs';
import { oid, best, maybe, mineOf, stateLine, topsOf, nameOf, pathOf, checkOrder, findFill } from './orders.mjs';
import { news, planOf, code } from './book.mjs';
import { see, around, stale, mineToo } from './near.mjs';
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
// стан зберігаємо не після кожної дрібниці: зміна статусу — за 20 секунд, чужі ордери поруч — за 2 хвилини
const later = (C, now, ms) => { C.sv = Math.min(C.sv || Infinity, now + ms); };
const OGAP = +(process.env.OGAP || 60) * 1000, GAP = +(process.env.GAP || 300) * 1000; // як часто дивимось на кожен свій подарунок
// крок на 5 секунд: свої ордери — раз на хвилину (коли їх понад 24, то рідше: по 2,5 секунди на кожен), раз на 15 хвилин — сусідні ордери (near.mjs), свої подарунки (чи не підрізали) — раз на 5 хвилин, решта часу — перші ордери там, де місце можливе, щоб підбір відповідав одразу. Сам бот про них не пише
export async function live(C, { gs, send, edit = async () => {}, del = async () => {}, store, on = () => true, step = 5000, busy = () => false }) {
  const sleep = ms => new Promise(r => setTimeout(r, ms)); let i = 0, n = 0;
  while (on()) {
    try {
      if (busy() || !C.P) { await sleep(400); continue; }
      const now = Date.now(), O = C.st.o || [], age = x => now - (C.seen[x.id ||= oid()] || 0), gap = Math.max(OGAP, O.length * 2500), due = O.filter(x => age(x) > gap).sort((a, b) => age(b) - age(a)).slice(0, O.length > 12 ? 3 : 1);
      for (const o of due) {
        const r = await gs(pathOf(o)); C.seen[o.id] = Array.isArray(r) ? now : now - gap + 15e3; if (!Array.isArray(r) || !C.st.o.includes(o)) continue; // відмовили — питаємо ще раз за 15 секунд
        const s0 = o.s; if (see(o, r, now)) later(C, now, 12e4); await mine(C, o, r, send, store); C.st.ot = now - now % 6e4;
        if (C.st.o.includes(o) && (stale(o, now) || o.s === 1 && s0 !== 1 && stale(o, now, 12e4)) && await around(o, gs, now)) later(C, now, 12e4);
      }
      if (O.length) await news(C, { send, edit, del, store });
      if (C.sv && now >= C.sv) { C.sv = 0; store(); }
      if (due.length && n++ % 2 === 0) { await sleep(step); continue; } // ордерів багато — через раз лишаємо місце іншому
      const gift = (C.st.g || []).find(x => now - (C.seen['g:' + x.n] || 0) > GAP);
      if (gift) { const k = 'g:' + gift.n; C.seen[k] = now; const c = C.M?.cols?.find(x => nk(x) === nk(gift.c)) || gift.c, v = await undercut(gs, gift, c); if (v) { if (!await send(v)) { gift.l.first = 1; delete gift.l.t; } console.log('підрізали: повідомив'); store(); } else if (gift.l?.w && now - gift.l.w < 6e4) C.seen[k] = now - GAP + Math.min(6e4, GAP); }
      else { const Q = Object.keys(C.P).filter(k => maybe(C.P[k])), k = Q[i++ % Q.length], t = k && await topsOf(C.P[k], gs); if (t) C.B[k] = { ...t, t: Date.now() }; }
    } catch (e) { console.log('стеження: помилка', e.message); }
    await sleep(step);
  }
}
// мій ордер. Перебили — збираємо в одне повідомлення (book.mjs). Зник або залишилось менше — шукаємо покупку за моєю ціною: одна — записуємо подарунок, кілька — питаємо, котрий мій.
// Не знайшли — 10 хвилин перевіряємо ще, бо канал відстає, а тоді кажемо, що ордера не видно. Зі списку сам не зникає: людина могла поповнити баланс, і він повернеться
export async function mine(C, o, r, send, store, now = Date.now(), fill = findFill, own = doOwn) {
  let st = C.st; const was = code(o), e = checkOrder(o, r, planOf(C, o), now); if (o.v && !o.miss && !o.g) o.sn = now - now % 6e4; if (!e) { if (code(o) !== was) later(C, now, 2e4); return; }
  if (e.out) { if (!await send(e.out)) e.undo?.(); return store(); } if (e.over) { if (mineToo(st, o)) o.s = 2; return later(C, now, 2e4); }
  const all = e.part || o.q || 1, L = await fill(o, (o.sn || now) - 18e4, undefined, C.gs); if (!L) return; st = C.st; // поки питали, список могли змінити
  // купівлю міг уже записати інший прохід (профіль, посилання від людини) — тоді ордер теж сповнений; fs — покупки, які цьому ордеру вже зараховано
  const has = x => [...(st.g || []), ...(st.done || []).map(d => ({ slug: d.s }))].some(g => nk(g.slug) === nk(x.slug)), A = L.filter(x => !o.fs?.includes(nk(x.slug))), K = A.filter(has).slice(0, all), need = all - K.length, N = need ? A.filter(x => !has(x)) : [], title = `<b>${esc(nameOf(o))}</b> за ${o.p.toLocaleString('ru-RU')}`; let got = K.length; const mark = x => { o.fs = [...(o.fs || []), nk(x.slug)].slice(-20); }; K.forEach(mark);
  if (N.length > need) { await send({ text: `Ордер ${title} сработал, но за эту цену купили сразу несколько. Какой твой?`, reply_markup: { inline_keyboard: N.slice(0, 5).map(x => [{ text: x.n || x.slug, callback_data: `b:${x.slug}:${o.p}` }]) } }); got = all; }
  else for (const x of N) { const t = await own(st, { k: 'buy', slug: x.slug, p: o.p, t: now }, now, undefined, C.gs); if (!t) break; if (!/^Записал/.test(t)) continue; const z = st.g?.find(g => nk(g.slug) === nk(x.slug)); if (z) z.bm = o.mk; const v = C.gs ? await dress(C.gs, st, x.slug, t, C.P, C.M) : t; got++; mark(x);
    const left = (o.q || 1) - got; await send({ text: `<b>Ордер сработал</b>${left > 0 ? `, осталось купить ${left}` : ''}\n\n${v.text || t}`, reply_markup: { inline_keyboard: [...(v.reply_markup?.inline_keyboard || []), [{ text: 'Это не мой', callback_data: 'd:' + x.slug }]] } }); }
  if (got) { console.log('мій ордер: спрацював'); o.q = (o.q || 1) - got; o.lq = o.pm = o.gt = 0; if (o.q < 1) C.st.o = C.st.o.filter(x => x !== o); else if (e.gone) { o.g = now; o.ga = 1; } return store(); }
  if (e.part) { if ((o.pm = (o.pm || 0) + 1) > 4) o.lq = 0; return; } // продажу так і не побачили: можливо, людина сама зменшила кількість
  o.gt ||= now; if (now - o.gt >= 6e5) { o.g = now; o.gt = 0; store(); console.log('мій ордер: не видно'); }
}
