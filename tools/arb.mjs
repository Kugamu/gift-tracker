// Перенос між маркетами: лот на MRKT або Portals дешевший, ніж чужий ордер на іншому маркеті. Купити, вивести, закинути туди й злити в ордер.
// Проба 27.12: 127 колекцій, 1232 моделі, виставлені дешевше за недавні продажі, 400 перевірених ордерів — у плюс після комісій жодної, найближча −0,6 TON. Тобто це рідкісні хвилини, коли хтось виставив дешево, і стежити треба постійно.
// Стрічки нових лотів по всіх колекціях у Satellite немає, тому: 1) по колу беремо найдешевші лоти кожної моделі (models-floors) і лоти на Black; 2) ордери питаємо лише там, де лот дешевший за недавні продажі на другому маркеті;
// 3) чим ближче до плюса, тим частіше перевіряємо; 4) перед алертом заново дивимось сам лот, ордер під нього і чи відкритий вивід. Окремі черги запитів, разом близько 90 на хвилину — нижче лімітів Satellite.
// Telegram як перший маркет не беремо: чи можна одразу передати куплений там подарунок, перевірити не вдалося.
import { nk, lotLink } from './black.mjs';
import { topOf } from './orders.mjs';
import { moveCost } from './bought.mjs';
const E = encodeURIComponent, MIN = 6e4, H = 36e5, FEE = .02, BD = 'Black', MK = ['mrkt', 'portals'], OTHER = { mrkt: 'portals', portals: 'mrkt' }, MKN = { mrkt: 'MRKT', portals: 'Portals' }, HOME = { mrkt: 'https://t.me/mrkt/app', portals: 'https://t.me/portals/market' };
export const LEAST = 2, CHOICE = [1, 2, 5], RICH = 700, AGAIN = 6 * H;
const f = v => ((Math.abs(v) >= 100 ? Math.round(v) : Math.round(v * 10) / 10) + 0).toLocaleString('ru-RU').replace('-', '−'), f2 = v => (Math.round(v * 100) / 100).toLocaleString('ru-RU'), sg = v => (Math.round(v * 10) > 0 ? '+' : '') + f(v), esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor((s.length - 1) * p)]; }, day = t => new Intl.DateTimeFormat('ru-RU', { timeZone: 'Europe/Kyiv', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(t));
// скільки лишиться: ордер мінус 2% маркета, мінус лот, мінус вивід і передача
export const gain = (order, lot, cost = moveCost()) => order * (1 - FEE) - lot - cost;
export const least = st => CHOICE.includes(st.ab?.min) ? st.ab.min : LEAST;

// ---- недавні продажі: докуди взагалі може сягати ордер ----
const base = new WeakMap();
export function sales(D) {
  if (!D?.s) return { n: {}, b: {}, v: {} }; if (base.has(D)) return base.get(D); const r = { n: {}, b: {}, v: {} }, K = D.cols.map(nk), M = D.mods.map(nk), bl = D.bds.findIndex(x => nk(x) === 'black'), ox = D.bds.findIndex(x => nk(x) === 'onyxblack'); let end = 0; for (const x of D.s) if (x[0] > end) end = x[0];
  for (const x of D.s) { if (x[1] > 1 || end - x[0] > 2880 || x[5] === ox) continue; const c = K[x[2]], k = c + '|' + M[x[3]] + '|' + (x[5] === bl ? 'b' : ''); r.n[c] = (r.n[c] || 0) + 1; if (x[5] === bl) r.b[c] = (r.b[c] || 0) + 1; (r.v[k] ||= { mrkt: [], portals: [] })[MK[x[1]]].push(x[4]); }
  base.set(D, r); return r;
}
// найбільше, на що можна сподіватись на маркеті to: верхня чверть недавніх продажів, але не вище за найдешевший лот там. Продажів немає — орієнтир лише лот, якщо він не захмарний
export function cap(S, x, to) { const v = S.v[x.k]?.[to] || [], there = x.p[to], here = x.p[OTHER[to]]; if (v.length) return Math.min(q(v, .75), there || Infinity); return there && here && there <= here * 2 ? there * .95 : 0; }

// ---- що і коли питати ----
export const fresh = () => ({ X: new Map(), O: new Map(), due: {}, checked: 0 });
const key = (c, m, b) => nk(c) + '|' + nk(m) + '|' + (b ? 'b' : '');
// нові ціни лотів колекції: rows — { mrkt: {модель: ціна}, portals: … }
export function put(R, c, b, rows) { const pre = nk(c) + '|', seen = new Set(); for (const mk of MK) for (const [m, p] of Object.entries(rows[mk] || {})) { const k = key(c, m, b), x = R.X.get(k) || { k, c, m, b, p: {} }; if (!seen.has(k)) { x.p = {}; seen.add(k); } if (+p > 0) x.p[mk] = +p; R.X.set(k, x); } for (const [k, x] of R.X) if (k.startsWith(pre) && !!x.b === !!b && !seen.has(k)) R.X.delete(k); }
// черга колекцій: найживіші 30 — раз на 3 хвилини, решта — раз на 10; Black — де його купують, раз на 8
export function nextCol(R, D, now) {
  const S = sales(D), C = [...(D?.cols || [])].sort((a, b) => (S.n[nk(b)] || 0) - (S.n[nk(a)] || 0)); let best = null;
  C.forEach((c, i) => { for (const b of (S.b[nk(c)] || 0) >= 3 ? ['', BD] : ['']) { const k = nk(c) + (b ? '|b' : ''), w = (now - (R.due[k] || 0)) / ((b ? 8 : i < 30 ? 3 : 10) * MIN), v = R.due[k] ? w : 1e6 - i - (b ? 40 : 0); if (v >= 1 && (!best || v > best.v)) best = { c, b, k, v }; } }); return best;
}
// який ордер спитати: спершу майже плюсові, далі ще не бачені (найдешевші проти продажів), потім решта
export function nextOrder(R, S, now, min, cost = moveCost()) {
  let best = null; for (const x of R.X.values()) { const o = R.O.get(x.k), age = o ? now - o.t : Infinity; for (const a of MK) { const p = x.p[a], to = OTHER[a]; if (!(p >= 3 && p <= RICH)) continue; let v = 0;
    if (o) { const g = o[to] ? gain(o[to], p, cost) : -p, wait = g >= Math.min(1, min) ? 45e3 : g >= -.05 * p ? 4 * MIN : g >= -.15 * p ? 20 * MIN : 90 * MIN, w = age / wait; if (w < 1) continue; if (g < -.05 * p && gain(cap(S, x, to), p, cost) < 1) continue; v = g >= 0 ? 1e6 + g : g >= -.05 * p ? 1e4 * w : w; }
    else { const g = gain(cap(S, x, to), p, cost); if (g < 1) continue; v = 100 + g / p + (S.v[x.k]?.[to].length ? 10 : 0); }
    if (!best || v > best.v) best = { x, a, to, v }; } } return best;
}
// найближче до плюса просто зараз
export function closest(R, cost = moveCost()) { let r = null; if (R) for (const x of R.X.values()) { const o = R.O.get(x.k); if (o) for (const a of MK) if (x.p[a] >= 3 && x.p[a] <= RICH && o[OTHER[a]]) { const g = gain(o[OTHER[a]], x.p[a], cost); if (!r || g > r.g) r = { x, a, g }; } } return r; }

const ordersOf = async (gs, x, bd) => { const r = await gs('history/orders?collection=' + E(x.c) + '&model=' + E(x.m) + (bd ? '&backdrop=' + E(bd) : '')); return Array.isArray(r) ? r : null; };
// остання перевірка: сам лот, ордер саме під його модель і фон, чи відкритий вивід. no — уже не вигідно, null — Satellite не відповів (одна відмова — питаємо ще раз)
export async function verify(x, a, ask, min, wait = 1200) {
  const gs = async p => await ask(p) ?? (await new Promise(r => setTimeout(r, wait)), await ask(p));
  const to = OTHER[a], L = await gs(`search/${a}/${E(x.c)}?models=${E(x.m)}${x.b ? '&backdrops=' + E(x.b) : ''}`), l = Array.isArray(L) && L.find(z => z?.slug && +z.normalizedPrice > 0 && nk(z.modelName) === nk(x.m) && z.isLocked !== true); if (!Array.isArray(L)) return null; if (!l) return { g: -1e3, no: 1 };
  const r = await ordersOf(gs, x, l.backdropName || x.b); if (!r) return null; const o = topOf(r, { mk: to, m: x.m, b: l.backdropName || x.b }), z = r.find(v => v.market === to && Math.abs(+v.normalizedPrice - o) < 1e-6), p = +l.normalizedPrice, g = o ? gain(o, p) : -p; if (!(g >= min)) return { g, no: 1 };
  const w = await gs(`search/all/${E(x.c)}?models=${E(x.m)}&excludeMaintenance=true`), shut = w?.withdrawBlocked; if (a === 'mrkt' ? shut?.mrkt === true : l.onchain === true && shut?.portalsOnchain === true) return { g, no: 1, shut: 1 };
  return { g, p, o, a, to, slug: l.slug, c: x.c, m: x.m, b: l.backdropName || x.b || '', n: to === 'mrkt' ? +z?.quantity || 0 : 0, sc: z?.scope, lot: { giftId: l.giftId, market: a, slug: l.slug, link: l.link } };
}

// ---- вигляд ----
const FOR = { model: 'на эту модель', backdrop: 'на этот фон', collection: 'на всю коллекцию', combo: 'на модель с фоном' };
export function card(r, S, there) {
  const v = S?.v?.[key(r.c, r.m, nk(r.b) === 'black')]?.[r.to] || [], sold = v.length >= 2 ? q(v, .5) : 0, back = sold ? `там такие покупают обычно за <b>${f(sold)}</b>` : there ? `там такие стоят от <b>${f(there)}</b>` : '';
  return { text: `<b>Перенос: ${sg(r.g)} TON чистыми</b>\n<b>${esc(r.m)}</b>${r.b ? ', ' + esc(r.b) : ''}\n${esc(r.c)} #${esc(r.slug.split('-').pop())}\n<blockquote>Купи на ${MKN[r.a]} за <b>${f2(r.p)}</b>\nСлей в ордер на ${MKN[r.to]} за <b>${f2(r.o)}</b>\nКомиссия и перенос <b>${f(r.o - r.p - r.g)}</b>, уже вычел</blockquote>\nОрдер ${FOR[r.sc] || 'чужой'}${r.n ? `, осталось ${r.n}` : ''}. Перед покупкой проверь, что он ещё стоит.\nЕсли снимут, пока переносишь${back ? ': ' + back : ', придётся продавать обычным лотом'}`,
    link_preview_options: { url: 'https://t.me/nft/' + E(r.slug), show_above_text: true, prefer_large_media: true }, reply_markup: { inline_keyboard: [[{ text: `Купить на ${MKN[r.a]}`, url: lotLink(r.lot) }], [{ text: `Проверить ордер на ${MKN[r.to]}`, url: HOME[r.to] }]] } };
}
export const parseArb = t => { const m = /^\/?(?:перенос|переносы|переноси|арбитраж|арбітраж|arb)(?:\s+(вкл|выкл|викл|увімк|вимк|on|off)\S*)?$/i.exec(String(t || '').trim()); return m ? /^(вкл|увімк|on)/i.test(m[1] || '') ? 'on' : m[1] ? 'off' : 'l' : null; };
export function setArb(st, v) { const u = st.ab ||= {}; if (v === 'on' || v === 'off') u.off = v === 'off' ? 1 : 0; else if (CHOICE.includes(+v)) u.min = +v; else return false; return true; }
export function arbView(st, R) {
  const u = st.ab || {}, m = least(st), L = (u.l || []).slice(-5).reverse(), z = u.off ? null : closest(R), b = v => ({ text: (v === m ? '• ' : '') + 'от +' + v, callback_data: 'a:' + v });
  return { text: '<b>Перенос между маркетами</b>\n' + (u.off ? 'Алерты выключены.' : `Ищу модели, обычные и на Black, которые на одном маркете дешевле ордера на другом. Напишу, когда чистыми выходит от <b>+${m} TON</b>.`) + (z ? `\n\nБлиже всего сейчас: ${esc(z.x.c)}, ${esc(z.x.m)}${z.x.b ? ', ' + z.x.b : ''}, <b>${sg(z.g)} TON</b>` : u.off ? '' : '\n\nСобираю цены, это до 10 минут.') + (L.length ? '\n\n<b>Последние</b>\n' + L.map(x => `${esc(x[1])}, ${esc(x[2])}: ${sg(x[3])} TON, ${day(x[0])}`).join('\n') : ''),
    reply_markup: { inline_keyboard: u.off ? [[{ text: 'Включить', callback_data: 'a:on' }]] : [CHOICE.map(b), [{ text: 'Выключить', callback_data: 'a:off' }]] } };
}

// ---- цикли ----
export async function arb(C, { floors, orders, gs, send, store, on = () => true, clock = Date.now, idle = 3000 }) {
  const sleep = ms => new Promise(r => setTimeout(r, ms)); C.ab = fresh(); let said = 0, none = 0; const off = () => C.st.ab?.off || !C.M?.s;
  const lots = async () => { while (on()) { if (off()) { await sleep(idle); continue; } try { const R = C.ab, t = nextCol(R, C.M, clock()); if (!t) { if (!said) { said = 1; console.log('перенос: моделей', R.X.size, 'ордерів перевірено', R.checked); } await sleep(idle); continue; } const rows = {};
    for (const mk of MK) { if (!t.b) rows[mk] = await floors(`history/models-floors?collectionName=${E(t.c)}&market=${mk}`); else { const L = await floors(`search/${mk}/${E(t.c)}?backdrops=${BD}`); if (Array.isArray(L)) { rows[mk] = {}; for (const x of L) if (nk(x?.backdropName) === 'black' && +x.normalizedPrice > 0 && !(rows[mk][x.modelName] <= +x.normalizedPrice)) rows[mk][x.modelName] = +x.normalizedPrice; } } }
    R.due[t.k] = clock(); if (rows.mrkt && rows.portals) { put(R, t.c, t.b, rows); none = 0; } else if (++none % 40 === 1) console.log('перенос: ціни не прийшли'); } catch (e) { console.log('перенос: помилка', e.message); await sleep(idle); } } };
  const check = async () => { while (on()) { if (off()) { await sleep(idle); continue; } try {
    const R = C.ab, now = clock(), min = least(C.st), n = nextOrder(R, sales(C.M), now, min); if (!n) { await sleep(idle); continue; } const { x } = n, r = await ordersOf(orders, x, x.b); R.checked++; if (!r) { R.O.set(x.k, { ...(R.O.get(x.k) || {}), t: now }); continue; }
    R.O.set(x.k, { mrkt: topOf(r, { mk: 'mrkt', m: x.m, b: x.b }), portals: topOf(r, { mk: 'portals', m: x.m, b: x.b }), t: now });
    for (const a of MK) { const to = OTHER[a], p = x.p[a], o = R.O.get(x.k)[to]; if (!(p > 0) || !o || gain(o, p) < 1 || now - (x.v || 0) < 3 * MIN) continue; x.v = now; const z = await verify(x, a, gs, 1); if (!z) { x.v = now - 2.5 * MIN; R.O.get(x.k).t = 0; console.log('перенос: перевірка не відповіла'); continue; } if (z.no) { console.log('перенос: був плюс, уже немає', z?.shut ? '(вивід закрито)' : ''); continue; }
      const u = C.st.ab ||= {}, sent = u.a ||= {}, was = sent[z.slug]; console.log('перенос: знайшов від +1'); if (u.off || !on() || z.g < Math.max(min, z.p * .01) || was && now - was[0] < AGAIN && z.g < was[1] + 2) continue;
      if (await send(card(z, sales(C.M), x.p[to]))) { sent[z.slug] = [now, z.g]; for (const k in sent) if (now - sent[k][0] > AGAIN) delete sent[k]; u.l = [...(u.l || []), [now, z.c, z.m, Math.round(z.g * 10) / 10]].slice(-10); store(); console.log('перенос: алерт'); } }
  } catch (e) { console.log('перенос: помилка', e.message); await sleep(idle); } } };
  await Promise.all([lots(), check()]);
}
