// Ордери: користувач купує лише ордерами, лотів з ринку не бере (25.12). Підбір — тільки на запит, під названий бюджет, і лише там, де часто продають.
// Перевірка 25.12 на тижні продажів. Ціна продажу — найнижча з трьох: сьогодні, вчора, останні 6 год (за сьогоднішньою після стрибка ціни у плюс було лише 33%). Запас від 2%.
// Колекції від 40 продажів на добу: ловились за добу у 33%, за дві — у 43%, у плюс усі 100. Чорні фони від 20 на добу: 42% і 49%, у плюс 21 з 22. Чорні 8–20 на добу: лише 13% за добу, у плюс ~80% — показуємо окремо як повільніші.
// У ліквідних колекціях перший ордер зазвичай стоїть майже на ціні продажу, тож місце є лише в кількох.
// Моделі ловились у 10% — їх не радимо. Комісії з ордера немає: у каналі продажі йдуть рівно за ціною ордера.
import { nk, isBlack } from './black.mjs';
const DAY = 1440, FEE = .02, E = encodeURIComponent, MKN = { mrkt: 'MRKT', portals: 'Portals' }, MK = ['mrkt', 'portals'], URL = { mrkt: 'https://t.me/mrkt/app', portals: 'https://t.me/portals/market' };
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'), f = v => (Math.abs(v) >= 100 ? Math.round(v) : Math.round(v * 10) / 10).toLocaleString('ru-RU').replace('-', '−'), f2 = v => (Math.round(v * 100) / 100).toLocaleString('ru-RU'), q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor((s.length - 1) * p)]; }, up = v => Math.ceil(v * 100 - 1e-6) / 100;
export const nameOf = x => x.c + (x.m ? ', ' + x.m : '') + (x.b ? ', фон ' + x.b : '');
export const pathOf = x => 'history/orders?collection=' + E(x.c) + (x.m ? '&model=' + E(x.m) : '') + (x.b ? '&backdrop=' + E(x.b) : '');
const has = (l, v) => (l || []).some(x => nk(x?.name ?? x) === nk(v));
// чужий ордер конкурує з моїм, якщо закриває всі подарунки, які закриває мій
export const rival = (z, o) => z.market === o.mk && !(z.symbols || []).length && (!(z.models || []).length || o.m && has(z.models, o.m)) && (!(z.backdrops || []).length || o.b && has(z.backdrops, o.b));
// Чий це ордер. Перебивають і на 0,001, і на 1 нано (проба 27.12: 150.001, 23.3601, 12.950000001), тож мій — лише рівно за моєю ціною; трохи нижче (24.999999999) — це округлення маркету
export const isMine = (p, o) => p > o.p - 1e-6 && p < o.p + 5e-10;
export const topOf = (R, o) => R.filter(z => rival(z, o)).reduce((a, z) => Math.max(a, +z.normalizedPrice || 0), 0);

// план: y — за скільки реально продати, max — дорожче ордер не ставити, n — продажів за добу, mk — ціни продажів за 2 доби на кожному маркеті
const planKey = (c, b) => nk(c) + (b ? '-' + (/^onyx/i.test(b) ? 'o' : 'b') : '');
export function plan(c, b, a, end) {
  const d2 = a.filter(x => x[0] > end - 2 * DAY), P = (lo, hi) => d2.filter(x => x[0] > end - lo && x[0] <= end - hi).map(x => x[1]), d = P(DAY, 0), dd = P(2 * DAY, DAY), h = P(360, 0); if (d.length < 4 || dd.length < 4) return null;
  const now = q(d, .25), was = q(dd, .25), y = Math.min(now, was, h.length >= 3 ? q(h, .25) : 1e9), calm = now / was > .9 && now / was < 1.25, max = Math.min(y * (1 - FEE) - .5, y * (1 - FEE) / 1.02), mk = {};
  MK.forEach((m, i) => { const L = d2.filter(x => x[2] === i); mk[m] = L.map(x => x[1]).sort((x, z) => x - z); }); return { c, b, y, max, calm, day: now, n: d2.length / 2, mk, low: q(d2.map(x => x[1]), .02) };
}
export function plans(D) {
  const G = {}; for (const x of D.s) { const c = D.cols[x[2]], b = D.bds[x[5]], k = isBlack(b) ? b : ''; (G[planKey(c, k)] ||= { c, b: k, a: [] }).a.push([x[0], x[4], x[1]]); }
  const end = D.s.reduce((a, x) => Math.max(a, x[0]), 0), P = {}; for (const [k, g] of Object.entries(G)) { g.a.sort((x, z) => x[0] - z[0]); const p = plan(g.c, g.b, g.a, end); if (p && p.y >= 25) P[k] = p; } return P;
}
// часто продають: колекція — від 40 на добу, чорний фон — від 20 (від 8 — повільніші)
export const liquid = p => p.n >= (p.b ? 8 : 40), slow = p => !!p.b && p.n < 20;
const SPEED = [[12, .8], [6, .6], [2, .4]]; // продажів не дорожче за ордер за 2 доби → частка спійманих за добу
// у даних лише продажі від 20 TON: якщо перші ордери далеко під «ціною продажу», то вона завищена, бо дешевих продажів ми не бачимо
export const honest = (p, top) => !!top && (!!p.hot || p.low >= 21.5 && Math.max(top.mrkt || 0, top.portals || 0) >= p.y * .8);
// новинка (launch.mjs): стати першим, але на 8–12% нижче дешевих продажів останніх 3 годин. Чужих ордерів не видно (blind) — на 8%: так ловиться частіше
const hotPick = (p, top, cap) => MK.filter(mk => p.mk[mk].length).map(mk => { const t = top[mk] || 0, x = t ? up(Math.max(t + .01, p.y * .88)) : p.max, net = p.y * (1 - FEE) - x; return { mk, p: x, net, n: p.mk[mk].filter(v => v <= x + 1e-6).length, s: Math.sqrt(Math.max(0, net)) * .5, slow: false, blind: !t }; }).filter(s => s.p <= p.max && s.p <= cap).sort((a, b) => a.blind - b.blind || p.mk[b.mk].length - p.mk[a.mk].length)[0] || null;
// куди стати: першим і там, де за 2 доби так дешево продали хоча б двічі. top — перші чужі ордери; cap — бюджет. null — місця немає
export function pick(p, top, cap = 1e9) {
  if (p?.hot) return top ? hotPick(p, top, cap) : null;
  if (!p || !p.calm || !liquid(p) || p.low < 21.5 || !top) return null; let r = null;
  for (const mk of MK) { const t = top[mk]; if (!(t >= 0)) continue; const lo = up(t + .01);
    for (const x of new Set([lo, ...p.mk[mk].filter(v => v > lo).map(up)])) { if (x > p.max || x > cap) continue; const n = p.mk[mk].filter(v => v <= x + 1e-6).length, w = SPEED.find(z => n >= z[0]); if (!w) continue; const net = p.y * (1 - FEE) - x, s = Math.sqrt(net) * w[1]; if (!r || s > r.s) r = { mk, p: x, net, n, s, slow: slow(p) }; } }
  return r;
}
export const maybe = (p, cap) => pick(p, { mrkt: 0, portals: 0 }, cap)?.s || 0; // чи можливе місце взагалі, якби чужих ордерів не було
export const best = (p, top, cap) => p && honest(p, top) ? pick(p, top, cap) : null;
// перші чужі ордери на обох маркетах; ask(шлях) → список або null. На маркеті порожньо — не знаємо, тому туди не радимо
export async function topsOf(p, ask) { const r = await ask(pathOf(p)); if (!Array.isArray(r)) return null; const o = {}; for (const mk of MK) { const t = topOf(r, { mk, b: p.b }); if (t > 0) o[mk] = t; } return o; }
// те саме без жодного запиту, лише з того, що бот щойно бачив, — щоб перевіряти свої поради, навіть коли їх не питали
export const quiet = (P, B, now = Date.now()) => Object.keys(P).filter(k => B[k] && now - B[k].t < 9e5).map(k => ({ k, p: P[k], s: best(P[k], B[k]) })).filter(x => x.s && !x.s.slow).sort((a, b) => b.s.s - a.s.s).slice(0, 4);
// мій ордер у цьому ж місці: свій не перебиваємо
export const mineOf = (own, p) => p && (own || []).find(o => !o.m && nk(o.c) === nk(p.c) && nk(o.b) === nk(p.b));
// підбір під бюджет: B — ордери, які бот бачив щойно; чого немає — питаємо, а найкращі перевіряємо ще раз просто зараз
export async function choose(P, B, cap, ask, own = [], skip = new Set(), now = Date.now()) {
  const Q = Object.keys(P).filter(k => !mineOf(own, P[k]) && !skip.has(k)).map(k => ({ k, p: P[k], s: maybe(P[k], cap) })).filter(x => x.s).sort((a, b) => b.s - a.s), old = Q.filter(x => !(B[x.k] && now - B[x.k].t < 9e5)).slice(0, 25);
  const upd = async x => { const t = await topsOf(x.p, ask); if (t) B[x.k] = { ...t, t: Date.now() }; }; await Promise.all(old.map(upd));
  const rank = c => Q.map(x => ({ ...x, s: best(x.p, B[x.k], c) })).filter(x => x.s).sort((a, b) => a.s.slow - b.s.slow || b.s.s - a.s.s); await Promise.all(rank(cap).slice(0, 6).filter(x => !old.includes(x) && now - B[x.k].t > 6e4).map(upd));
  const L = rank(cap).slice(0, 4); L.near = L.length ? null : Object.keys(P).filter(k => !mineOf(own, P[k]) && !skip.has(k)).map(k => ({ k, p: P[k], s: best(P[k], B[k]) })).filter(x => x.s).sort((a, b) => a.s.p - b.s.p)[0] || null; L.ok = Q.length === 0 || Q.some(x => B[x.k]); return L;
}

// ---- тексти ----
const times = n => `${n} ${n % 10 === 1 && n % 100 !== 11 ? 'раз' : n % 10 > 1 && n % 10 < 5 && (n % 100 < 12 || n % 100 > 14) ? 'раза' : 'раз'}`;
const put = (k, s) => ({ text: `Я поставил ${f2(s.p)}`, callback_data: `o:${k}:${s.mk === 'mrkt' ? 'm' : 'p'}:${s.p}` });
export const body = (p, s) => p.hot ? `${MKN[s.mk]}: ставь <code>${s.p.toFixed(2)}</code>, сейчас продают от <b>${f(p.y)}</b>\n<b>+${f(s.net)} TON</b>, если продать сегодня${s.blind ? '\nЧужих ордеров не вижу, проверь, что твой первый' : ''}` : `${MKN[s.mk]}: ставь <code>${s.p.toFixed(2)}</code>, продай за <b>${f(p.y)}</b>\n<b>+${f(s.net)} TON</b>, за 2 дня так дёшево продали ${times(s.n)}`;
const SLOW = '<i>Эти ловятся медленнее, могут висеть несколько дней:</i>';
export function budgetMsg(free = 0) { const b = v => ({ text: String(v), callback_data: 'q:' + v }); return { text: '<b>Какой бюджет на один ордер?</b>\nВыбери или напиши число.', reply_markup: { inline_keyboard: [[50, 100, 150].map(b), [200, 300, 500].map(b), ...(free >= 25 ? [[{ text: `Весь баланс: ${f(free)}`, callback_data: 'q:' + Math.floor(free * 100) / 100 }]] : [])] } }; }
export function listMsg(L, cap, foot = '') {
  const nav = [{ text: 'Обновить', callback_data: 'q:' + cap }, { text: 'Другой бюджет', callback_data: 'q:0' }], head = `<b>Ордера до ${f2(cap)} TON</b>\n\n`;
  if (!L.length) return { text: head + (!L.ok ? 'Маркеты не ответили, нажми «Обновить» через минуту.' : 'Сейчас ставить нечего: чужие ордера стоят так высоко, что заработка не останется.' + (L.near ? `\n\nБлижайший вариант: <b>${esc(nameOf(L.near.p))}</b> за ${f2(L.near.s.p)}.` : '')), reply_markup: { inline_keyboard: [nav] } };
  const one = x => `<b>${esc(nameOf(x.p))}</b>\n${body(x.p, x.s)}`, A = L.filter(x => !x.s.slow), R = L.filter(x => x.s.slow);
  return { text: head + [...A.map(one), ...(R.length ? [A.length ? SLOW : 'Быстрых сейчас нет. ' + SLOW, ...R.map(one)] : [])].join('\n\n') + (foot ? `\n\n<i>${foot}</i>` : ''), reply_markup: { inline_keyboard: [...L.map(x => [{ ...put(x.k, x.s), text: `Поставил: ${nameOf(x.p)}, ${f2(x.s.p)}` }]), nav] } };
}
export function stateLine(p, top) {
  if (!p || !top) return ''; if (!honest(p, top)) return p.b ? '' : 'Дешёвых продаж не вижу, цену ордера не посчитать'; const s = best(p, top); if (s) return body(p, s) + (s.slow ? '\nЛовится медленно' : '');
  const t = MK.filter(m => top[m]).map(m => `${MKN[m]} ${f2(top[m])}`).join(', '); return !liquid(p) ? 'Продают редко, ордер будет висеть долго' : !p.calm ? 'Цена сейчас скачет, ордер лучше не ставить' : `Заработка сейчас не будет, чужие ордера: ${t}`;
}

// ---- мої ордери ----
// прапорці стеження, які скидаємо разом із ціною: s — перебили (1) або вищий був від початку (2), hd — про це людина вже знає, v — бачили його, g/ga — не видно з якого часу і чи знає про це людина, gt — відколи шукаємо покупку,
// lq — залишок на MRKT, який точно мій, w/wd — невигідний з якого часу і чи казали, ch/cd — можна дешевше
export const fresh = () => ({ s: 0, hd: 0, v: 0, miss: 0, g: 0, ga: 0, gt: 0, lq: 0, pm: 0, w: 0, wd: 0, ch: 0, cd: 0 });
// найнижча ціна, за якої так дешево продають не рідше, ніж треба для тієї самої швидкості
const same = (p, mk, x) => { const n = SPEED.find(z => p.mk[mk].filter(v => v <= x + 1e-6).length >= z[0])?.[0]; return n ? up(p.mk[mk][n - 1]) : 1e9; };
export const oid = () => Math.random().toString(36).slice(2, 7);
// один ордер на місце: колекція + модель + фон + маркет. Повторний запис міняє ціну й кількість; na — не писати, коли перебили; null — список повний
export const MAXO = 100, keyOf = o => [o.c, o.m, o.b].map(nk).join('|') + '|' + o.mk;
export function addOrder(st, o, now = Date.now()) { st.o ||= []; const q = o.q || 1, same = st.o.find(x => keyOf(x) === keyOf(o)); if (same) { if (same.p !== o.p || same.g) Object.assign(same, { ...fresh(), at: now }); Object.assign(same, { p: o.p, q, lq: 0 }); if (o.na !== undefined) same.na = o.na ? 1 : 0; return same; } if (st.o.length >= MAXO) return null; const x = { id: oid(), c: o.c, mk: o.mk, p: o.p, b: o.b || '', m: o.m || '', q, na: o.na ? 1 : 0, at: now }; st.o = [...st.o, x]; return x; }
export function parseOrder(t) { const m = /^\/?(?:ордер|order)\s+(.+?)\s+(\d{1,5}(?:[.,]\d{1,9})?)(?:\s*(?:ton|тон))?(?:\s+(?:на\s+)?(mrkt|мркт|portals|порталс?))?$/i.exec(String(t || '').trim()); if (!m) return null; const b = /[\s,]+(?:фон\s+)?(onyx black|onyx|black|чёрный|черный|оникс)$/i.exec(m[1]); return { q: b ? m[1].slice(0, b.index) : m[1], b: b ? (/^on|оник/i.test(b[1]) ? 'Onyx Black' : 'Black') : '', p: parseFloat(m[2].replace(',', '.')), mk: /^[pп]/i.test(m[3] || '') ? 'portals' : 'mrkt' }; }
// R — свіжий список ордерів. Повертає {over} — перебили (пише book.mjs), {out} — порада, {gone} — ордер зник (спрацював або знятий), {part} — скількох із замовлених уже немає
export function checkOrder(o, R, p, now = Date.now()) {
  o.id ||= oid(); const Z = R.filter(z => rival(z, o)), L = Z.map(z => +z.normalizedPrice || 0).filter(x => x > 0), top = Math.max(0, ...L), at = Z.filter(z => isMine(+z.normalizedPrice, o)), here = at.length > 0, deep = L.some(x => x < o.p - 1e-6); if (!top) return null; o.top = top;
  if (here) { o.v = 1; o.miss = o.g = o.ga = o.gt = 0; const q = o.q || 1, n = at.length === 1 && o.mk === 'mrkt' ? at[0].quantity || 0 : 0; if (n === q) { o.lq = n; o.pm = 0; } else if (q > 1 && o.lq === q && n > 0 && n < q) return { part: q - n }; }
  else if (o.g) return null; else if (deep) { o.miss = (o.miss || 0) + 1; if (o.v && o.miss >= 2) return { gone: true }; if (!o.v && o.miss >= 3 && now - (o.at || 0) > 6e5) { o.g = now; return null; } } // список ордерів буває обрізаний: зник — лише коли видно й дешевші
  // «сними»: ордер уже не дає заробітку за цінами останньої доби, і так щонайменше годину. Перевірка на тижні: з таких, що потім спрацювали, у мінус пішла половина проти 12% зазвичай.
  // Поріг за «ціною продажу» (найнижчою з трьох) не годиться: після нього у плюс виходили 82%
  // Для моделі продажів менше, тож чекаємо на явний мінус — від 3%
  const get = p?.day > 0 ? p.day * (1 - FEE) - o.p : 1; if (get >= (o.wd ? o.p * .01 : o.m ? -o.p * .03 : 0)) o.w = o.wd = 0; else { o.w ||= now; if (o.wd) return null; if (now - o.w >= 36e5) { o.wd = 1;
    return { undo: () => { o.wd = 0; }, out: { text: `<b>Лучше сними ордер: ${esc(nameOf(o))}</b>\nСейчас обычно продают за <b>${f(p.day)}</b>, а твой ордер ${f2(o.p)}. Если сработает, ${get > -.05 ? 'заработка не будет' : `выйдет <b>${f(get)} TON</b>`}.` + (p.max > 0 ? `\nС заработком можно ставить не выше <b>${f2(Math.floor(p.max * 100) / 100)}</b>` : ''), reply_markup: { inline_keyboard: [[{ text: 'Снял', callback_data: 'x:' + o.id }]] } } }; } }
  if (top < o.p + 5e-10) { o.s = o.hd = 0; if (!p?.mk || o.m || !here) return null;
    // «можно дешевле»: другий ордер далеко, а за нижчою ціною продають так само часто. Чекаємо 10 хвилин, бо ордери часто переставляють
    const rest = [...L]; rest.splice(rest.findIndex(x => isMine(x, o)), 1); const next = Math.max(0, ...rest), x = Math.max(up(next + .01), same(p, o.mk, o.p)), many = R.some(z => rival(z, o) && isMine(+z.normalizedPrice, o) && z.quantity > (o.q || 1));
    if (!next || many || o.p - x < Math.max(1, o.p * .015)) { o.ch = 0; return null; } o.ch ||= now; if (now - o.ch < 6e5 || now - (o.cd || 0) < 432e5) return null; o.cd = now;
    return { undo: () => { o.cd = 0; }, out: { text: `<b>Можно дешевле: ${esc(nameOf(o))}</b>\nТы первый за ${f2(o.p)}, следующий ордер всего ${f2(next)}.\nОпусти до <code>${x.toFixed(2)}</code>: останешься первым и сэкономишь <b>${f(o.p - x)} TON</b>`, reply_markup: { inline_keyboard: [[{ text: `Опустил до ${f2(x)}`, callback_data: `u:${o.id}:${x}`, style: 'success' }]] } } }; }
  // записаний на сторінці (pg) і жодного разу не був першим — отже, його так і поставили, це не «перебили»
  o.ch = 0; if (o.s) return null; if (o.pg && !o.v) { o.s = 2; return null; } o.s = 1; return { over: true };
}
// яка покупка закрила мій ордер: продаж тієї самої колекції за моєю ціною після since. MRKT інколи показує ціну разом із 2% покупця
export function parseSales(h) { return [...String(h).matchAll(/tgme_widget_message_text[^>]*>([\s\S]*?)<\/div>[\s\S]*?datetime="([^"]+)"/g)].map(x => { const s = x[1].replace(/<br\/?>/g, '\n').replace(/<[^>]+>/g, '').replace(/&#0?39;/g, "'").replace(/&amp;/g, '&'), n = s.match(/Gift Sold\s*([^\n#]+?)\s*#(\d+)/), p = s.match(/Price:\s*([\d.,]+)/), b = s.match(/Backdrop:\s*([^(\n]+?)\s*\(/), m = s.match(/Model:\s*([^(\n]+?)\s*\(/); return n && p ? { c: n[1], slug: n[1].replace(/[^A-Za-z0-9]/g, '') + '-' + n[2], n: `${n[1]} #${n[2]}`, p: +p[1].replace(/,/g, ''), b: b?.[1] || '', m: m?.[1] || '', t: Date.parse(x[2]) } : null; }).filter(Boolean); }
// Канал показує лише останні пости колекції, тож спершу питаємо Satellite саме про цю модель і фон
export async function findFill(o, since, page = u => fetch(u, { signal: AbortSignal.timeout(10000) }).then(r => r.ok ? r.text() : '').catch(() => ''), gs = null) {
  const near = p => Math.abs(p - o.p) < .011 || o.mk === 'mrkt' && Math.abs(p - o.p * 1.02) < .02, one = L => [...new Map(L.map(x => [nk(x.slug), x])).values()], r = gs?.post && await gs.post('history/' + E(o.c), { ...(o.m ? { models: [o.m] } : {}), ...(o.b ? { backdrops: [o.b] } : {}), sortBy: 'date', pageSize: 20 }), S = Array.isArray(r?.content) ? r.content.filter(x => x.slug && x.market === o.mk && x.kind !== 'lucky_buy' && x.gamble !== true && Date.parse(x.soldAt) > since && near(+x.normalizedPrice)).map(x => ({ c: o.c, slug: x.slug, n: `${o.c} #${x.number || String(x.slug).split('-').pop()}`, p: +x.normalizedPrice, b: x.backdropName || '', m: x.modelName || '', t: Date.parse(x.soldAt) })) : null; if (S?.length) return one(S);
  const h = await page('https://t.me/s/' + (o.mk === 'mrkt' ? 'mrktnotification' : 'portals_notifications') + '?q=' + E(o.c.replace(/[’']s\b/g, ''))); if (!h) return S;
  return one(parseSales(h).filter(x => nk(x.c) === nk(o.c) && x.t > since && (!o.b || nk(x.b) === nk(o.b)) && (!o.m || nk(x.m) === nk(o.m)) && near(x.p)));
}
