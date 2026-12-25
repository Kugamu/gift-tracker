// Колекції: список кнопками, картка колекції, «слежу» і сигнали, коли можна зайти.
// Сигнал — лот, дешевший за нижній край цін доби (0.15 продажів, без чорних фонів). Перевірка 25.12 на 76 тис. продажів за тиждень:
// −3% і більше — потім усі 116 таких покупок можна було продати в плюс (медіана +4,3%), −1…−3% — лише три з чотирьох. Росту ціни не передбачаємо.
import fs from 'node:fs';
import { nk, isBlack, lotLink } from './black.mjs';
import { analyse, byCol, loadHist, rank } from './entry.mjs';
const DAY = 1440, FEE = .02, HIGH = .97, ALL = .96, PAGE = 14, E = encodeURIComponent, MKN = { mrkt: 'MRKT', portals: 'Portals' };
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'), f = v => (Math.abs(v) >= 100 ? Math.round(v) : Math.round(v * 10) / 10).toLocaleString('ru-RU').replace('-', '−'), q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor((s.length - 1) * p)]; };

// таблиця колекцій: T[ключ] = { c, now, hi, n, wk, good, calm }; good — ціна входу перевірена продажами, calm — останні 6 годин ціна не падає
export function table(DIR) {
  const D = JSON.parse(fs.readFileSync(DIR + '/market.json', 'utf8')), G = byCol(D), H = loadHist(DIR), end = D.s.reduce((a, x) => Math.max(a, x[0]), 0), beg = Math.max(D.s.reduce((a, x) => Math.min(a, x[0]), end), end - 7 * DAY), T = {}, A = [];
  for (const [c, a] of Object.entries(G)) { const x = analyse(c, a, H, end, beg, null, null); if (!x) continue; const h = a.filter(z => z[0] > end - 360).map(z => z[1]); A.push(x); T[nk(c)] = { c, now: x.now, hi: x.now * HIGH, n: x.n, wk: x.wk, good: false, calm: h.length < 4 || q(h, .15) >= x.now * .98 }; }
  rank(A).forEach((x, i) => Object.assign(T[nk(x.c)], { good: true, i })); return T;
}
export const find = (T, s) => { const k = nk(s); if (k.length < 3) return null; if (T[k]) return k; return Object.keys(T).filter(x => x.includes(k)).sort((a, b) => a.length - b.length)[0] || null; };

// ---- команди й кнопки ----
export function parseCols(t) {
  const s = String(t || '').trim(); if (/^\/?(?:коллекции|колекції|список|cols)$/i.test(s)) return { k: 'list' }; if (/^\/?(?:слежу|стежу|следить|watch)$/i.test(s)) return { k: 'mine' };
  const m = /^(следи(?:ть)?|стеж(?:ити)?|не следи(?:ть)?|не стеж(?:ити)?)(?:\s+за)?\s+(.{2,40})$/i.exec(s); return m ? { k: /^не/i.test(m[1]) ? 'off' : 'on', q: m[2] } : null;
}
export const BANDS = { a: ['Все', 0, 1e9], b: ['до 60', 0, 60], c: ['60–150', 60, 150], d: ['от 150', 150, 1e9] };
export function listView(T, st, band = 'a', page = 0) {
  const [, lo, hi] = BANDS[band] || BANDS.a, L = Object.entries(T).filter(([, x]) => x.now >= lo && x.now < hi).sort((a, b) => b[1].n - a[1].n), P = Math.max(1, Math.ceil(L.length / PAGE)), p = Math.max(0, Math.min(P - 1, page)), kb = [Object.entries(BANDS).map(([k, x]) => ({ text: k === band ? `• ${x[0]}` : x[0], callback_data: `l:${k}:0` }))], S = L.slice(p * PAGE, (p + 1) * PAGE);
  for (let i = 0; i < S.length; i += 2) kb.push(S.slice(i, i + 2).map(([k, x]) => ({ text: `${st.fol?.[k] ? '✓ ' : ''}${f(x.now)}  ${x.c}`, callback_data: `k:${k}:${band}:${p}` })));
  if (P > 1) kb.push([{ text: '‹', callback_data: `l:${band}:${(p + P - 1) % P}` }, { text: `${p + 1} из ${P}`, callback_data: 'n' }, { text: '›', callback_data: `l:${band}:${(p + 1) % P}` }]);
  return { text: '<b>Коллекции</b>\nРядом цена в TON, сверху те, что чаще покупают.', reply_markup: { inline_keyboard: kb } };
}
const low = (F, k) => Object.entries(F?.[k] || {}).filter(x => x[1] > 0).sort((a, b) => a[1] - b[1])[0];
const state = (x, l) => !l ? '' : l[1] <= x.hi ? `Сейчас от <b>${f(l[1])}</b> (${MKN[l[0]]}): <b>можно заходить</b>` : `Сейчас от <b>${f(l[1])}</b> (${MKN[l[0]]}): дорого, подожди`;
export function cardView(T, F, st, k, band = 'a', page = 0) {
  const x = T[k]; if (!x) return { text: 'За сутки по этой коллекции мало продаж, цену входа не посчитать.', reply_markup: { inline_keyboard: [[{ text: 'К списку', callback_data: `l:${band}:${page}` }]] } }; const on = !!st.fol?.[k], s = state(x, low(F, k));
  return { text: `<b>${esc(x.c)}</b>\nКупи до <b>${f(x.hi)}</b>, продай за <b>${f(x.now)}</b>${s ? '\n' + s : ''}${x.wk > 25 ? '\nСильно выросла за неделю, может откатиться' : ''}${on ? '\n\nСлежу. Напишу, когда появится дешёвый лот.' : ''}`,
    reply_markup: { inline_keyboard: [[{ text: on ? 'Не следить' : 'Следить', callback_data: `f:${k}:${band}:${page}`, ...(on ? {} : { style: 'success' }) }, { text: 'Подробнее', callback_data: `i:${k}` }], [{ text: 'К списку', callback_data: `l:${band}:${page}` }]] } };
}
export function mineView(T, F, st) {
  const L = Object.entries(st.fol || {}); if (!L.length) return { text: 'Пока ни за чем не слежу. Выбери коллекцию и нажми «Следить».', reply_markup: { inline_keyboard: [[{ text: 'Выбрать коллекцию', callback_data: 'l:a:0:n' }]] } };
  return { text: '<b>Слежу</b>\n\n' + L.slice(0, 30).map(([k, c]) => { const x = T[k]; return `<b>${esc(c)}</b>\n` + (x ? state(x, low(F, k)) || `Купи до <b>${f(x.hi)}</b>` : 'Мало продаж за сутки'); }).join('\n\n'), reply_markup: { inline_keyboard: [...L.slice(0, 30).map(([k, c]) => ({ text: c, callback_data: `k:${k}:a:0` })).reduce((a, b, i) => (i % 2 ? a.at(-1).push(b) : a.push([b]), a), []), [{ text: 'Добавить', callback_data: 'l:a:0:n' }]] } };
}
export function follow(T, st, k, on) { st.fol ||= {}; if (on) st.fol[k] = T[k]?.c || k; else delete st.fol[k]; }

// ---- сигнал ----
// lots — звичайні лоти колекції на одному маркеті. Продаємо не дорожче за нижній край цін доби і не дорожче за сусідній лот
export function signal(x, lots, { fol = false, free = 0 } = {}) {
  const L = lots.filter(z => z.p > 0 && !isBlack(z.backdropName)).sort((a, b) => a.p - b.p), z = L[0]; if (!z || z.p > x.now * (fol ? HIGH : ALL)) return null;
  if (!fol && (!x.good || !x.calm || free > 0 && z.p > free)) return null;
  const next = L.find(y => y.p > x.now * HIGH), sell = Math.min(x.now, next ? next.p * .995 : x.now), net = sell * (1 - FEE) - z.p; if (net < Math.max(fol ? 1 : 1.5, z.p * (fol ? .01 : .02))) return null;
  return { z, sell, net, more: L.filter(y => y.p <= x.now * HIGH).length };
}
export function signalMsg(x, k, s, st) {
  const nft = 'https://t.me/nft/' + E(s.z.slug), l = lotLink(s.z), on = !!st.fol?.[k];
  return { text: `<b>Можно заходить: ${esc(x.c)}</b>\nКупи за <b>${f(s.z.p)}</b> (${MKN[s.z.market] || s.z.market}), продай за <b>${f(s.sell)}</b>\nЗаработок: <b>+${f(s.net)} TON</b>${s.more > 1 ? `\nТаких дешёвых лотов: <b>${s.more}</b>` : ''}\n\n${nft}`, link_preview_options: { url: nft, prefer_large_media: true, show_above_text: true },
    reply_markup: { inline_keyboard: [[{ text: 'Открыть на ' + (MKN[s.z.market] || 'маркете'), url: l || nft, style: 'success' }], [{ text: 'Я купил', callback_data: `b:${s.z.slug}:${Math.round(s.z.p * 100) / 100}` }, { text: on ? 'Не следить' : 'Следить', callback_data: `g:${k}` }]] } };
}

// ---- живе стеження ----
// Флори всіх колекцій — раз на хвилину (по одному запиту на маркет), далі перевіряємо лише кандидатів і по колу ті, за якими стежимо: один запит на 3 секунди
export async function live(C, { gs, send, store, warm = null, on = () => true, step = 3000, busy = () => false }) {
  const sleep = ms => new Promise(r => setTimeout(r, ms)), seen = {}; let at = 0, i = 0, Q = []; C.F ||= {};
  while (on()) {
    try {
      if (busy() || !C.T) { await sleep(500); continue; }
      if (Date.now() - at > 6e4) { at = Date.now();
        const P = await fetch('https://portal-market.com/api/collections?limit=500', { signal: AbortSignal.timeout(15000) }).then(r => r.ok ? r.json() : null).catch(() => null), M = await gs('history/floors?market=mrkt'), N = {};
        for (const c of P?.collections || []) if (+c.floor_price > 0) (N[nk(c.name)] ||= {}).portals = +c.floor_price; for (const k in M || {}) if (+M[k] > 0) (N[nk(k)] ||= {}).mrkt = +M[k];
        for (const k of Object.keys({ ...C.F, ...N })) C.F[k] = { ...(C.F[k] || {}), ...(N[k] || {}) };
        for (const [k, x] of Object.entries(C.T)) for (const mk of ['portals', 'mrkt']) { const p = N[k]?.[mk], id = k + mk + p; if (!(p > 0) || p > x.now * (C.st.fol?.[k] ? HIGH : ALL) || !C.st.fol?.[k] && !(x.good && x.calm) || Date.now() - (seen[id] || 0) < 18e5) continue; seen[id] = Date.now(); Q.push([k, mk]); }
        Q = Q.slice(-20); for (const [id, t] of Object.entries(seen)) if (Date.now() - t > 36e5) delete seen[id];
      }
      // найкращі ордери кандидатів тримаємо свіжими, щоб «Вход» і «Баланс» відповідали одразу
      const G = Object.values(C.T).filter(x => x.good).sort((a, b) => a.i - b.i), W = [...new Set([...G.slice(0, 8), ...(C.st.free > 0 ? G.filter(x => x.hi <= C.st.free).slice(0, 6) : [])])].map(x => 'history/orders?collection=' + E(x.c)), old = warm && !Q.length && W.find(p => warm.age(p) > 2e5); if (old) { await warm(old); await sleep(step); continue; }
      let job = Q.shift(); if (!job) { const R = Object.keys(C.st.fol || {}).filter(k => C.T[k]).flatMap(k => [[k, 'portals'], [k, 'mrkt']]); if (R.length) job = R[i++ % R.length]; }
      if (job) await check(C, job[0], job[1], gs, send, store);
    } catch (e) { console.log('стеження: помилка', e.message); }
    await sleep(step);
  }
}
export async function check(C, k, mk, gs, send, store, now = Date.now()) {
  const x = C.T[k], r = x && await gs('search/' + mk + '/' + E(x.c)); if (!Array.isArray(r)) return false;
  const L = r.map(z => ({ ...z, market: z.market || mk, p: +z.normalizedPrice })).filter(z => z.slug && z.p > 0), own = new Set((C.st.g || []).map(g => nk(g.slug || g.n))); if (L.length) (C.F[k] ||= {})[mk] = Math.min(...L.map(z => z.p));
  const s = signal(x, L.filter(z => !own.has(nk(z.slug))), { fol: !!C.st.fol?.[k], free: C.st.free >= 40 ? C.st.free : 0 }); if (!s) return false;
  // один лот — один раз (знову лише дешевшим на 3%); одна колекція — не частіше, ніж раз на годину, якщо лот не дешевший
  const S = C.st.sig ||= {}; for (const [a, v] of Object.entries(S)) if (now - v.t > 864e5) delete S[a]; const a = S['l' + nk(s.z.slug)], b = S['c' + k]; if (a && s.z.p > a.p * .97 || b && now - b.t < 36e5 && s.z.p > b.p * .97) return false;
  const id = await send(signalMsg(x, k, s, C.st)); if (!id) return false; S['l' + nk(s.z.slug)] = S['c' + k] = { p: s.z.p, t: now }; (C.st.msgs ||= []).push({ id, t: now }); store(); console.log('сигнал надіслано'); return true;
}
