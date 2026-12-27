// Перенос між маркетами: лише Creamy Bowl на Black (так попросив користувач 27.12: спершу всі колекції, далі три морозива, потім тільки ця), лот на MRKT або Portals дешевший за чужий ордер на іншому. Купити, вивести, закинути туди й злити в ордер.
// Перша версія дивилась усі колекції: 27.12 на ~400 ордерів у плюс після комісій не було жодної моделі, найближча −0,6 TON. Тепер одна колекція, зате лоти раз на 15 секунд, а ордер на весь Black — щоразу разом із ними.
// Маркет віддає 50 найдешевших лотів, решту беремо частинами по 14 моделей. Ордер на модель із фоном буває вищий за загальний, тому кожну модель питаємо окремо: чим ближче до плюса, тим частіше.
// Перед алертом заново дивимось сам лот, ордер під нього, чи відкритий вивід і почім там купують просто зараз — на випадок, якщо ордер знімуть дорогою. Окремі черги, разом близько 50 запитів на хвилину.
// Telegram як перший маркет не беремо: чи можна одразу передати куплений там подарунок, перевірити не вдалося.
import { nk, lotLink } from './black.mjs';
import { topOf } from './orders.mjs';
import { moveCost } from './bought.mjs';
import { net } from './own.mjs';
import { merge } from './room.mjs';
import { colLink } from './undercut.mjs';
const E = encodeURIComponent, MIN = 6e4, H = 36e5, FEE = .02, BD = 'Black', MK = ['mrkt', 'portals'], OTHER = { mrkt: 'portals', portals: 'mrkt' }, MKN = { mrkt: 'MRKT', portals: 'Portals' }, home = (mk, c) => mk === 'mrkt' ? colLink(c) : 'https://t.me/portals/market';
export const COLS = ['Creamy Bowl'], LEAST = 2, CHOICE = [1, 2, 5], RICH = 700, AGAIN = 6 * H, CHUNK = 14, FULL = 50, PAUSE = 3 * MIN;
const f = v => ((Math.abs(v) >= 100 ? Math.round(v) : Math.round(v * 10) / 10) + 0).toLocaleString('ru-RU').replace('-', '−'), f2 = v => (Math.round(v * 100) / 100).toLocaleString('ru-RU'), sg = v => (Math.round(v * 10) > 0 ? '+' : '') + f(v), esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const med = a => { const s = [...a].sort((x, y) => x - y), n = s.length; return n % 2 ? s[n >> 1] : (s[n / 2 - 1] + s[n / 2]) / 2; }, day = t => new Intl.DateTimeFormat('ru-RU', { timeZone: 'Europe/Kyiv', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(t));
// скільки лишиться: ордер мінус 2% маркета, мінус лот, мінус вивід і передача
export const gain = (order, lot, cost = moveCost()) => order * (1 - FEE) - lot - cost;
export const least = st => CHOICE.includes(st.ab?.min) ? st.ab.min : LEAST;

// ---- що знаємо ----
// L — лоти колекції; X — найдешевший лот кожної моделі на кожному маркеті; O — ордер на модель і Black, G — на весь Black; V — коли востаннє перевіряли плюс і який він був: гірший чи такий самий чекає 3 хвилини, кращий перевіряємо одразу
export const fresh = () => ({ L: {}, X: new Map(), O: new Map(), G: {}, V: new Map(), due: {}, checked: 0, top: null });
const key = (c, m) => nk(c) + '|' + nk(m);
export function items(R) { const X = new Map(); for (const c of COLS) for (const z of R.L[c]?.live.values() || []) { if (!z.m || R.L[c].lock.has(z.s)) continue; const k = key(c, z.m), x = X.get(k) || { k, c, m: z.m, p: {} }; if (!(x.p[z.mk] <= z.p)) x.p[z.mk] = z.p; X.set(k, x); } return X; }
export const known = (R, x, to) => Math.max(R.O.get(x.k)?.[to] || 0, R.G[x.c]?.[to] || 0);
// один обхід колекції: 50 найдешевших на кожному маркеті, ще 14 моделей із дорожчих (перший раз — усі) і ордер на весь Black. false — ціни не прийшли
export async function look(R, c, floors, orders, now) {
  const Z = R.L[c] ||= { live: new Map(), lock: new Set(), names: [], nt: 0, i: 0, full: 0 }, more = {}, twice = async (g, p) => await g(p) ?? await g(p); let ok = 0; // Satellite відхиляє до 15% запитів — одну відмову повторюємо
  const take = async (mk, m) => { const L = await twice(floors, `search/${mk}/${E(c)}?backdrops=${BD}${m ? '&models=' + E(m.join(',')) : ''}`); if (!Array.isArray(L)) return; ok++; for (const z of L) if (z?.slug) z.isLocked === true ? Z.lock.add(z.slug) : Z.lock.delete(z.slug); merge(Z, mk, L, m, now, Infinity); return L.length >= FULL; };
  if (!(now - Z.nt < 6 * H)) { const N = new Set(Z.names); let n = 0; for (const mk of MK) { const r = await twice(floors, `history/models-floors?collectionName=${E(c)}&market=${mk}`); if (r) n++; for (const m of Object.keys(r || {})) N.add(m); } Z.names = [...N]; if (n === MK.length && N.size) Z.nt = now; }
  for (const mk of MK) more[mk] = await take(mk, null);
  if (Z.names.length && (more.mrkt || more.portals)) { do { const m = Z.names.slice(Z.i, Z.i + CHUNK); for (const mk of MK) if (more[mk]) await take(mk, m); Z.i = Z.i + CHUNK < Z.names.length ? Z.i + CHUNK : 0; } while (!Z.full && Z.i); Z.full = 1; }
  const r = await twice(orders, 'history/orders?collection=' + E(c) + '&backdrop=' + BD); if (Array.isArray(r)) { const was = R.G[c] || {}, is = R.G[c] = Object.fromEntries(MK.map(mk => [mk, topOf(r, { mk, b: BD })]));
    // загальний ордер зняли (27.12 на Portals за хвилину 80,5 → 8,95) — у моделей, де найкращим був саме він, його теж більше немає
    for (const mk of MK) if (is[mk] < was[mk]) for (const [k, o] of R.O) if (k.startsWith(nk(c) + '|') && o[mk] === was[mk]) o[mk] = is[mk]; }
  R.X = items(R); return ok > 0;
}
// чия черга: Creamy Bowl торгують найжвавіше — раз на крок, решту раз на два
export function nextCol(R, now, step) { let best = null; for (const c of COLS) { const v = (now - (R.due[c] || 0)) / (c === COLS[0] ? step : 2 * step); if (v >= 1 && (!best || v > best.v)) best = { c, v }; } return best?.c || null; }
// ордер на яку модель спитати: спершу де вже видно плюс, далі ще не бачені, потім решта — чим ближче до плюса, тим частіше
export function nextOrder(R, now, cost = moveCost()) {
  let best = null; for (const x of R.X.values()) { const o = R.O.get(x.k); for (const a of MK) { const p = x.p[a]; if (!(p > 0 && p <= RICH)) continue; const t = known(R, x, OTHER[a]), g = t ? gain(t, p, cost) : -p; let v;
    if (g >= 1) { const w = R.V.get(x.k); if (w && now - w.t < PAUSE && g < w.g + .5) continue; v = 1e6 + g; } else if (!o) v = 1e3 + g / p; else { v = (now - o.t) / (g >= -.05 * p ? MIN : g >= -.15 * p ? 3 * MIN : 10 * MIN); if (v < 1) continue; }
    if (!best || v > best.v) best = { x, a, v, g }; } } return best;
}
// найближче до плюса просто зараз
export function closest(R, cost = moveCost()) { let r = null; if (R) for (const x of R.X.values()) for (const a of MK) { const p = x.p[a], o = known(R, x, OTHER[a]); if (!(p > 0 && p <= RICH) || !o) continue; const g = gain(o, p, cost); if (!r || g > r.g) r = { x, a, p, o, g }; } return r; }

const ordersOf = async (gs, x) => { const r = await gs('history/orders?collection=' + E(x.c) + '&model=' + E(x.m) + '&backdrop=' + BD); return Array.isArray(r) ? r : null; };
// остання перевірка: сам лот, ордер саме під його модель і фон, чи відкритий вивід. no — уже не вигідно, null — Satellite не відповів (одна відмова — питаємо ще раз)
export async function verify(x, a, ask, min, wait = 1200) {
  const gs = async p => await ask(p) ?? (await new Promise(r => setTimeout(r, wait)), await ask(p)), to = OTHER[a], L = await gs(`search/${a}/${E(x.c)}?models=${E(x.m)}&backdrops=${BD}`); if (!Array.isArray(L)) return null;
  const l = L.find(z => z?.slug && +z.normalizedPrice > 0 && nk(z.modelName) === nk(x.m) && nk(z.backdropName) === nk(BD) && z.isLocked !== true); if (!l) return { g: -1e3, no: 1 };
  const r = await ordersOf(gs, x); if (!r) return null; const o = topOf(r, { mk: to, m: x.m, b: BD }), z = r.find(v => v.market === to && Math.abs(+v.normalizedPrice - o) < 1e-6), p = +l.normalizedPrice, g = o ? gain(o, p) : -p; if (!(g >= min)) return { g, no: 1 };
  const w = await gs(`search/all/${E(x.c)}?models=${E(x.m)}&excludeMaintenance=true`), shut = w?.withdrawBlocked; if (a === 'mrkt' ? shut?.mrkt === true : l.onchain === true && shut?.portalsOnchain === true) return { g, no: 1, shut: 1 };
  return { g, p, o, a, to, slug: l.slug, c: x.c, m: x.m, n: to === 'mrkt' ? +z?.quantity || 0 : 0, sc: z?.scope, lot: { giftId: l.giftId, market: a, slug: l.slug, link: l.link } };
}
// за скільки піде звичайним лотом, якщо ордер знімуть: останні 20 покупок Black (ця модель, якщо її брали хоч двічі), але не дорожче за найдешевший лот на тому маркеті — інакше його не помітять. ask — покупок немає, знаємо лише, почім виставлено
export async function lately(r, post, R) { const h = post ? await post('history/' + E(r.c), { backdrops: [BD], sortBy: 'date', pageSize: 20 }) : null, S = (h?.content || []).filter(x => +x?.normalizedPrice > 0 && x.kind !== 'lucky_buy' && x.gamble !== true && MK.includes(x.market)), at = S.filter(x => x.market === r.to), own = at.filter(x => nk(x.modelName) === nk(r.m)), P = a => med(a.map(x => +x.normalizedPrice)),
    Z = R?.L[r.c], low = m => Math.min(...[...(Z?.live.values() || [])].filter(v => v.mk === r.to && !Z.lock.has(v.s) && (!m || nk(v.m) === nk(m))).map(v => v.p)), mine = low(r.m); if (own.length >= 2) return { p: Math.min(P(own), mine) };
  const sold = narrow(r) ? 0 : at.length >= 3 ? P(at) : S.length >= 3 ? P(S) : 0, l = narrow(r) ? mine : low(); return sold ? { p: Math.min(sold, l) } : l < Infinity ? { p: l, ask: 1 } : null; }

// ордер на модель годиться лише для неї, решта — для будь-якого лота на Black. Скільки ще лотів дають не менше min під той самий ордер
const narrow = z => /model|combo/.test(z.sc || '');
export function same(R, z, min) { const Z = R.L[z.c], L = [...(Z?.live.values() || [])].filter(v => v.mk === z.a && v.s !== z.slug && !Z.lock.has(v.s) && (!narrow(z) || nk(v.m) === nk(z.m)) && gain(z.o, v.p) >= min).map(v => v.p); return { n: L.length, p: Math.min(...L) }; }

// ---- вигляд ----
const FOR = { model: 'на эту модель', backdrop: 'на весь Black', collection: 'на всю коллекцию', combo: 'на эту модель на Black' };
export function card(r, back, more) {
  const left = back ? net(back.p, r.to) - r.p - moveCost() : 0;
  return { text: `<b>Перенос: ${sg(r.g)} TON чистыми</b>\n<b>${esc(r.m)}</b>, ${BD}\n${esc(r.c)} #${esc(r.slug.split('-').pop())}\n<blockquote>Купи на ${MKN[r.a]} за <b>${f2(r.p)}</b>\nСлей в ордер на ${MKN[r.to]} за <b>${f2(r.o)}</b>\nКомиссия и перенос <b>${f(r.o - r.p - r.g)}</b>, уже вычел</blockquote>\nОрдер ${FOR[r.sc] || 'чужой'}${r.n ? `, осталось ${r.n}` : ''}. Перед покупкой проверь, что он ещё стоит.${more?.n ? `\nПод него подходят ещё лоты: <b>${more.n}</b>, от <b>${f2(more.p)}</b>` : ''}\nЕсли снимут, пока переносишь: ${back?.ask ? `там такие стоят от <b>${f(back.p)}</b>` : back ? `обычным лотом уйдёт примерно за <b>${f(back.p)}</b>, выйдет <b>${sg(left)} TON</b>` : 'придётся продавать обычным лотом'}`,
    link_preview_options: { url: 'https://t.me/nft/' + E(r.slug), show_above_text: true, prefer_large_media: true }, reply_markup: { inline_keyboard: [[{ text: `Купить на ${MKN[r.a]}`, url: lotLink(r.lot) }], [{ text: `Проверить ордер на ${MKN[r.to]}`, url: home(r.to, r.c) }]] } };
}
export const parseArb = t => { const m = /^\/?(?:перенос|переносы|переноси|арбитраж|арбітраж|arb)(?:\s+(вкл|выкл|викл|увімк|вимк|on|off)\S*)?$/i.exec(String(t || '').trim()); return m ? /^(вкл|увімк|on)/i.test(m[1] || '') ? 'on' : m[1] ? 'off' : 'l' : null; };
export function setArb(st, v) { const u = st.ab ||= {}; if (v === 'on' || v === 'off') u.off = v === 'off' ? 1 : 0; else if (CHOICE.includes(+v)) u.min = +v; else return false; return true; }
export function arbView(st, R) {
  const u = st.ab || {}, m = least(st), L = (u.l || []).filter(x => COLS.includes(x[1])).slice(-5).reverse(), z = u.off ? null : closest(R), many = COLS.length > 1, b = v => ({ text: (v === m ? '• ' : '') + 'от +' + v, callback_data: 'a:' + v });
  return { text: '<b>Перенос между маркетами</b>\n' + (u.off ? 'Алерты выключены.' : `Только ${COLS.join(', ')} на Black. Напишу, когда лот на одном маркете дешевле ордера на другом и чистыми выходит от <b>+${m} TON</b>.`) + (z ? `\n\n<b>Ближе всего сейчас: ${sg(z.g)} TON</b>\n<blockquote>${many ? esc(z.x.c) + ', ' : ''}${esc(z.x.m)}\nЛот <b>${f2(z.p)}</b> на ${MKN[z.a]}, ордер <b>${f2(z.o)}</b> на ${MKN[OTHER[z.a]]}</blockquote>` : u.off ? '' : '\n\nСобираю цены, это около минуты.') + (L.length ? (z ? '\n' : '\n\n') + '<b>Последние</b>\n' + L.map(x => `${many ? esc(x[1]) + ', ' : ''}${esc(x[2])}: ${sg(x[3])} TON, ${day(x[0])}`).join('\n') : ''),
    reply_markup: { inline_keyboard: u.off ? [[{ text: 'Включить', callback_data: 'a:on' }]] : [CHOICE.map(b), [{ text: 'Выключить', callback_data: 'a:off' }]] } };
}

// ---- цикли ----
export async function arb(C, { floors, orders, gs, send, store, on = () => true, clock = Date.now, idle = 1000, step = 15e3 }) {
  const sleep = ms => new Promise(r => setTimeout(r, ms)), off = () => !!C.st.ab?.off; C.ab = fresh(); let said = 0, none = 0, hour = clock();
  const lots = async () => { while (on()) { const R = C.ab, now = clock(), c = off() ? null : nextCol(R, now, step); if (!c) { await sleep(idle); continue; } R.due[c] = now;
    try { if (await look(R, c, floors, orders, now)) none = 0; else { R.due[c] = clock() - (c === COLS[0] ? 1 : 2) * step + Math.min(step, 5e3); if (++none % 40 === 1) console.log('перенос: ціни не прийшли'); } const z = closest(R); if (z && (R.top == null || z.g > R.top)) R.top = z.g;
      if (!said && COLS.every(k => R.due[k])) { said = 1; console.log('перенос: лотів', COLS.map(k => R.L[k]?.live.size || 0).join('+'), 'моделей', R.X.size); } if (now - hour > H) { hour = now; console.log('перенос: за годину найближче', R.top?.toFixed(1), 'ордерів перевірено', R.checked); R.top = null; R.checked = 0; } } catch (e) { console.log('перенос: помилка', e.message); await sleep(idle); } } };
  const check = async () => { while (on()) { const R = C.ab, now = clock(), n = off() ? null : nextOrder(R, now); if (!n) { await sleep(idle); continue; } try {
    const { x } = n, r = await ordersOf(orders, x); R.checked++; if (!r) { R.O.set(x.k, { ...(R.O.get(x.k) || {}), t: now }); if (n.g >= 1) R.V.set(x.k, { t: now - PAUSE + 30e3, g: n.g }); continue; }
    const o = { mrkt: topOf(r, { mk: 'mrkt', m: x.m, b: BD }), portals: topOf(r, { mk: 'portals', m: x.m, b: BD }), t: now }; R.O.set(x.k, o); if (n.g >= 1) R.V.set(x.k, { t: now, g: n.g });
    for (const a of MK) { const p = x.p[a], t = o[OTHER[a]], w = p > 0 && t ? gain(t, p) : 0; if (w < 1) continue; R.V.set(x.k, { t: now, g: w }); const z = await verify(x, a, gs, 1); if (!z) { R.V.set(x.k, { t: now - PAUSE + 30e3, g: w }); console.log('перенос: перевірка не відповіла'); continue; } if (z.no) { console.log('перенос: був плюс, уже немає', z.shut ? '(вивід закрито)' : ''); continue; }
      const u = C.st.ab ||= {}, sent = u.a ||= {}, was = sent[z.slug], one = 'o:' + nk(z.c) + '|' + z.to + '|' + (narrow(z) ? nk(z.m) : ''), last = sent[one]; console.log('перенос: знайшов від +1'); if (u.off || !on() || z.g < least(C.st) || was && now - was[0] < AGAIN && z.g < was[1] + 2 || last && now - last[0] < 15 * MIN && z.g < last[1] + 2) continue; // під один ордер — один алерт на 15 хвилин, інші лоти в ньому перелічені числом
      if (await send(card(z, await lately(z, gs.post, R), same(R, z, least(C.st))))) { sent[z.slug] = sent[one] = [now, z.g]; for (const k in sent) if (now - sent[k][0] > AGAIN) delete sent[k]; u.l = [...(u.l || []), [now, z.c, z.m, Math.round(z.g * 10) / 10]].slice(-10); store(); console.log('перенос: алерт'); } }
  } catch (e) { console.log('перенос: помилка', e.message); await sleep(idle); } } };
  await Promise.all([lots(), check()]);
}
