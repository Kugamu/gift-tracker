// Чорні подарунки (Black і Onyx Black), власнику яких можна написати: алерт про щойно покращений і список «Владельцы». Creamy Bowl — за своїм правилом ціни (level), решта — за загальними планами.
// 28.12 користувач: «зроби так щоб я міг відкрити чат з цією людиною та написати їй». Чат відкривається лише з тими, в кого видно акаунт або нік чи хто названий у рядку «кому подарували» (owner.mjs). Тому решту більше не шлемо,
// зате переглядаємо всіх, хто вже тримає чорний Creamy Bowl: акаунт та імʼя власника є просто в записах gift/list, тож на 3 900 подарунків досить 40 запитів (sweep).
// Дані про власника Satellite записує один раз, при появі подарунка: 28.12 окремий запит дав те саме у 289 із 289. За добу перепродали 936 із 3 870 чорних, ще третина доступних стояла на маркетах.
// Тому перед показом дивимось історію продажів (sales), чи подарунок не на маркеті (listed) і чи на t.me той самий власник (still).
// Того ж дня: «треба так щоб я міг написати любому, перевір як в боті бот трекер… і повтори». Той бот брав людину з рядка «кому подарували» і мовчки пропускав усіх, у кого його немає. Тепер так само (look), і в інших колекціях на чорному (pairs).
// Нові подарунки Satellite дописує в кінець списку gift/list/all-collections за секунди після покращення (28.12: найновіший номер був там через 0,1 хв), тож досить дивитись кінець списку кожного фону.
// Бот сам людям нічого не пише. Багато повідомлень незнайомим поспіль — привід для скарг, за які Telegram обмежує акаунт.
// Колекції користувач обирає на сторінці upg.html (кнопка «Улучшения»): u.c — ключі вибраних, порожньо — усі; u.g — легендарні крафти (legend.mjs).
// see.tg для пошуку власника не використовуємо (27.12): бота @seetgbot більше немає, а скуповування нижче флору їхні правила вважають скамом і банять. Кнопку на @PriceNFTbot користувач відхилив.
import { nk } from './black.mjs';
import { NEW, rare } from './launch.mjs';
import { blackPrice } from './mine.mjs';
import { topsOf } from './orders.mjs';
import { card as legCard, crafts, legends, worth } from './legend.mjs';
import { BANK, cell, chat, deal, esc, f, flat, getPage, hash, hello, how, idOf, link, nick, nickOf, reach, same, who } from './owner.mjs';
export { hello };
const E = encodeURIComponent, MIN = 6e4, H = 36e5, BD = ['Black', 'Onyx Black'], SIZE = 100, q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor((s.length - 1) * p)]; };
export const GAP = 3 * MIN, HOTGAP = MIN, FRESH = 15 * MIN, KEEP = 3 * H, SHOW = 5, PASS = H, OLD = 2 * H, FAR = 100, SEEN = 5000, KNOWN = 300, PART = 12;
const born = x => parseInt(String(x._id).slice(0, 8), 16) * 1000, isNew = c => nk(c) === nk(NEW.c);

// gift/list приймає один запит на секунду: коли сторінка й наступна йшли через 0,55 с, друга діставала відмову (27.12: 55 збоїв за 24 хв). Тому пауза після кожної відповіді й одна повторна спроба
export const paced = (ask, sleep = ms => new Promise(r => setTimeout(r, ms)), gap = 1200) => { let last = 0; return async p => { for (let i = 0; ; i++) { if (last) await sleep(gap * (i + 1)); const r = await ask(p); last = 1; if (Array.isArray(r?.content) || i) return r; } }; };
// нові подарунки одного фону: читаємо кінець списку, далі назад, доки не дійдемо до вже баченого часу.
// Лічильнику totalElements вірити не можна: 28.12 він відставав до 15 хвилин (147 898, коли записів було вже понад 148 200). Тому кінець шукаємо за самими сторінками: повна — є наступна, порожня — попередня
export async function fresh(F, b, ask, now = Date.now()) {
  const S = F[b] ||= { p: null, at: now - 30 * MIN }, ok = r => Array.isArray(r?.content), get = p => ask(`gift/list/all-collections?backdrops=${E(b)}&pageSize=${SIZE}&page=${p}`), last = r => Math.max(0, Math.floor(((+r?.page?.totalElements || 0) - 1) / SIZE));
  let p = S.p ?? 0, r = await get(p); if (!ok(r)) return null; if (S.p == null && last(r)) { p = last(r); r = await get(p); if (!ok(r)) return null; }
  for (let i = 0; i < 6 && !r.content.length && p > 0; i++) { p = Math.min(p - 1, last(r)); r = await get(p); if (!ok(r)) return null; }
  if (!r.content.length) return null; let lo = p; const out = [...r.content]; S.p = p; // памʼятаємо одразу, щоб після збою не починати з першої сторінки
  for (let i = 0; i < 6 && r.content.length >= SIZE; i++) { r = await get(p + 1); if (!ok(r) || !r.content.length) break; S.p = ++p; out.push(...r.content); }
  for (let i = 0; i < 4 && lo > 0 && born(out[0]) > S.at; i++) { r = await get(--lo); if (!ok(r) || !r.content.length) break; out.unshift(...r.content); }
  S.raw = out; const L = out.map(x => ({ slug: x.slug, c: x.collectionName, no: x.number, m: x.modelName, b: x.backdropName, t: born(x) })).filter(x => x.slug && x.t > S.at - 2 * MIN); if (L.length) S.at = Math.max(S.at, ...L.map(x => x.t)); return L;
}
// Creamy Bowl: ціни ще рухаються, тож загальний «спокійний» план для нього мовчить. Рівень — чверть найдешевших із 20 останніх продажів на цьому фоні.
// Перевірка 28.12 на 586 продажах за 20 годин: далі продавали не дешевше ніж на 2% нижче — 9 з 10, не нижче 5% — 98%. Модель із 3 своїми продажами: найдешевший із них,
// але не вище формули blackPrice і не нижче рівня (93% не нижче 5%). dear — модель на чверть дорожча за рівень, таких близько 10% продажів
const memo = new WeakMap();
export function level(D, x, now = Date.now()) {
  if (!D?.s?.length) return null; let Z = memo.get(D); if (!Z) memo.set(D, Z = {}); const c = nk(x.c), b = nk(x.b), m = nk(x.m), k = c + '|' + b;
  const A = Z[k] ||= (() => { const i = D.cols.findIndex(z => nk(z) === c), j = D.bds.findIndex(z => nk(z) === b); return D.s.filter(z => z[2] === i && z[5] === j && z[4] > 0).sort((p, r) => p[0] - r[0]); })();
  if (A.length < 20 || now - A.at(-20)[0] * MIN > 24 * H) return null;
  return Z[k + '|' + m] ||= (() => { const lv = q(A.slice(-20).map(z => z[4]), .25), own = A.filter(z => nk(D.mods[z[3]]) === m).slice(-3).map(z => z[4]), y = own.length < 3 ? lv : Math.max(lv, Math.min(blackPrice(D, { c: x.c, m: x.m, bd: x.b }, A.at(-1)[0])?.p || Infinity, ...own)); return { y, lv, dear: y >= lv * 1.25 }; })();
}
// скільки запропонувати: start — з чого почати, max — вище не давати. null — ціни не знаємо або заробити нема на чому
export function offer(C, x, now = Date.now()) {
  if (isNew(x.c)) { if (now < NEW.min || now >= NEW.stop && now <= NEW.till) return null; const r = now > NEW.till && level(C.M, x, now), d = r && deal(r.y, r.dear); if (r) return d && { ...d, lv: r.lv }; }
  const k = nk(x.c) + '-' + (/^onyx/i.test(x.b) ? 'o' : 'b'), p = C.P?.[k]; if (!p || !p.calm || p.n < 8) return null;
  const d = isNew(x.c) && C.st?.nw?.t0 && now <= NEW.till ? rare(C.st.nw, x.m, now) : null, B = C.B?.[k], top = B && now - B.t < 30 * MIN ? Math.max(B.mrkt || 0, B.portals || 0) : 0; // чужий ордер власник може взяти одразу, тож дешевше не віддасть
  return deal(p.y, !!d, top);
}
// ціна залежить лише від колекції, фону й моделі: за один прохід по довгому списку рахуємо її раз
const prices = (C, now) => { const M = new Map(); return x => { const k = x.c + '|' + x.b + '|' + x.m; if (!M.has(k)) M.set(k, offer(C, x, now)); return M.get(k); }; };
// чужий ордер на цей фон: туди подарунок можна продати одразу. Дешевший за 80% звичайної ціни — це ордер на всю колекцію, а дорога модель коштує більше за нього; таких не показуємо
async function dress(z, ask) { if (z.a?.lv && !z.a.dear) { const T = await topsOf({ c: z.x.c, b: z.x.b }, p => ask(p, 2 * MIN)), t = Math.max(T?.mrkt || 0, T?.portals || 0); if (t >= z.a.lv * .8) z.a.top = t; } return z; }
// алерт: картка подарунка згори, далі лише те, що треба для рішення. Вода прибрана на прохання 27.12
const NEXT = [{ text: 'Другой подарок', callback_data: 'n:x' }];
export const card = (x, a, o, more = NEXT, test = false) => ({
  text: `<b>${esc(x.c)} #${x.no}</b>, ${x.b}\nМодель: ${esc(x.m)}\nВладелец: ${who(o)}\n<blockquote>Предложи <b>${f(a.start)}</b>, не дороже <b>${f(a.max)}</b>\nПродают от <b>${f(a.y)}</b>${a.top ? `, ордер сейчас <b>${f(a.top)}</b>` : ''}\nПрибыль от <b>${f(a.net)} TON</b></blockquote>` + (a.dear ? a.lv ? `\nМодель дорогая: обычные на этом фоне от ${f(a.lv)}` : '\nМодель дорогая, продавай выше' : '') + how(o) + (test ? '\n<i>Это тестовый алерт</i>' : ''),
  link_preview_options: { url: link(x.slug), prefer_large_media: true, show_above_text: true },
  reply_markup: { inline_keyboard: reach(x, a, o, more) },
});

// ---- кому можна написати ----
// C.W — подарунки, з власником яких відкривається чат: { x, o, v — коли перевіряли маркети, sold — виставлений, gone — уже в іншого, pg — коли дивились сторінку }. У пам'яті, на диск не пишемо.
// C.sw — обхід: i, p — фон і сторінка; n — скільки повних обходів; q — імена, нік яких ще перевіряємо на t.me; nk — уже перевірені; pq — у записі лише імʼя, сторінку подарунка ще не дивились; ps — дивились, людини там немає
export const pool = C => { C.W ||= new Map(); return C.sw ||= { i: 0, p: 0, n: 0, done: 0, ready: false, q: new Map(), nk: new Map(), no: new Map(), pq: new Map(), ps: new Set() }; };
const xOf = (r, leg) => ({ slug: r.slug, c: r.collectionName, no: r.number, m: r.modelName, b: r.backdropName || '', t: born(r), ...(leg ? { leg: 1 } : {}) });
function put(C, r, leg, u) {
  const o = { name: flat(r.ownerName), key: r.ownerId ? 'i' + r.ownerId : 'u' + u.toLowerCase(), ...(r.ownerId ? { id: true } : {}), ...(u ? { u } : {}) }, z = C.W.get(r.slug); if (z) { z.o = z.o.key === o.key ? { ...z.o, ...o, name: o.name || z.o.name } : o; if (leg) z.x.leg = 1; return; }
  C.W.set(r.slug, { x: xOf(r, leg), o, v: 0, sold: 0 });
}
// записи gift/list: з ким можна звʼязатись. Скрафчені звичайні пропускаємо — такий власник ціну знає; легендарні (leg) беремо.
// Акаунт у давньому записі чужої колекції міг лишитись від попереднього власника, а її продажів ми не читаємо: такому не віримо, дивимось сторінку
export function take(C, L, leg = 0, now = Date.now()) {
  const S = pool(C); for (const r of L || []) {
    if (!r?.slug || !leg && (r.crafted || !BD.includes(r.backdropName)) || C.chat && String(r.ownerId) === String(C.chat)) continue;
    const n = flat(r.ownerName), off = r.burned || BANK.test(n), old = !leg && !isNew(r.collectionName) && now - born(r) > KEEP, c = off ? null : r.ownerId && !old ? {} : nickOf(n), u = c?.u && S.nk.get(n);
    if (!c || u === '') { if (!off && C.W.get(r.slug)?.o.r) continue; C.W.delete(r.slug); if (off) S.pq.delete(r.slug); else if (!leg && !S.pq.has(r.slug) && !S.ps.has(code(r.slug))) S.pq.set(r.slug, { x: xOf(r), n: 0 }); continue; }
    if (!c.u || u) { put(C, r, leg, u || ''); continue; } const Q = S.q.get(n) || []; if (!Q.some(z => z[0].slug === r.slug)) Q.push([r, leg]); S.q.set(n, Q);
  }
}
// чи нік веде саме до нього: по 4 сторінки разом, спершу найсвіжіші подарунки. t.me не відповів тричі — без нього
export async function names(C, page, max = 12) {
  const S = pool(C), L = [...S.q].sort((a, b) => born(b[1][0][0]) - born(a[1][0][0])).slice(0, max); for (let i = 0; i < L.length; i += 4) await Promise.all(L.slice(i, i + 4).map(async ([n, R]) => {
    const u = await nick(n, page), k = S.no.get(n) || 0; if (u === null && k < 2) { S.no.set(n, k + 1); return; } S.q.delete(n); S.nk.set(n, u || ''); if (u) for (const [r, leg] of R) put(C, r, leg, u); })); return L.length;
}
// ---- людина з рядка «кому подарували» ----
// Імені й ніка у стан не пишемо. u.k — знайдені подарунки, щоб після перезапуску не шукати знову; u.pg — уже переглянуті без людини, по 4 знаки на кожен
const code = s => (hash(s) % 36 ** 4).toString(36).padStart(4, '0'), man = c => ({ name: c.name, key: c.u ? 'u' + c.u.toLowerCase() : 'd' + c.name, d: 1, r: 1, ...(c.u ? { u: c.u } : {}) });
const seen = (C, slug) => { const S = pool(C), u = C.st.up ||= {}, k = code(slug); if (S.ps.has(k)) return; S.ps.add(k); u.pg = ((u.pg || '') + k).slice(-4 * SEEN); S.nw = (S.nw || 0) + 1; };
const forget = (C, slug) => { const u = C.st.up ||= {}; u.k = (u.k || []).filter(z => z[0] !== slug); seen(C, slug); };
export const restore = C => { const S = pool(C), u = C.st.up ||= {}; for (let i = 0; i < (u.pg || '').length; i += 4) S.ps.add(u.pg.slice(i, i + 4)); for (const [slug, c, no, m, b, t] of u.k || []) if (!C.W.has(slug)) C.W.set(slug, { x: { slug, c, no, m, b, t }, o: { name: '', key: 's' + slug, d: 1, r: 1 }, v: 0, sold: 0 }); };
const lone = C => [...C.W.values()].filter(z => !isNew(z.x.c) && !z.x.leg && !z.sold && !z.gone).length;
// Одна сторінка за раз: лише подарунки, на яких видно прибуток. Спершу щойно покращені, далі по черзі Creamy Bowl та інші колекції; дорогі моделі й новіші згори. hot — тільки щойно покращені.
// 0 — нема чого дивитись, −1 — сторінка порожня, 1 — людини немає, 2 — знайшли
export async function look(C, page = getPage, now = Date.now(), hot = false) {
  const S = pool(C), u = C.st.up ||= {}, ok = mine(C), full = lone(C) >= FAR, price = prices(C, now); let z = null, top = 0, far = 0;
  for (const q of S.pq.values()) { const n = isNew(q.x.c), f = now - q.x.t < FRESH; if (!f && (hot || !n && full)) continue; const a = resold(C, q.x) ? null : price(q.x); if (!a) continue; if (!n) far++; const k = 1 + (f ? ok(q.x) ? 8 : 4 : 0) + (n === !S.odd ? 2 : 0) + (a.dear ? 1 : 0) + q.x.t / 1e13; if (k > top) { top = k; z = q; } }
  if (!hot) S.dry = !far && !full; if (!z) return 0; const { x } = z, c = await cell(x.slug, page, 0); if (!c) { if (++z.n > 2) S.pq.delete(x.slug); return -1; }
  S.odd = isNew(x.c); S.pq.delete(x.slug); if (!c.d || BANK.test(c.name)) { seen(C, x.slug); return 1; }
  C.W.set(x.slug, { x, o: man(c), v: now, pg: now, sold: 0 }); u.k = [...(u.k || []).filter(q => q[0] !== x.slug), [x.slug, x.c, x.no, x.m, x.b, x.t]].slice(-KNOWN); return 2;
}
// Інші колекції на чорному, де прямо в людини можна купити з прибутком: по черзі, спершу вигідніші відносно ціни. З кожної за раз по 12 найновіших, яких ще не дивились (найновіші — на останніх сторінках списку); усе переглянули — відпочиваємо 6 годин
export async function pairs(C, list, now = Date.now()) {
  const S = pool(C), Z = S.far ||= { L: [], i: 0, no: new Set(), rest: 0 }; if (now < Z.rest) return 0; // no — вичерпані пари
  if (Z.i >= Z.L.length) { Z.i = 0; Z.L = Object.entries(C.P || {}).filter(([k, p]) => /-[bo]$/.test(k) && !isNew(p.c) && !Z.no.has(p.c + p.b)).map(([, p]) => ({ c: p.c, b: p.b, a: offer(C, { c: p.c, b: p.b, m: '' }, now) })).filter(z => z.a).sort((p, q) => q.a.net / q.a.max - p.a.net / p.a.max); if (!Z.L.length) { Z.rest = now + (Z.no.size ? 6 * H : 30 * MIN); Z.no.clear(); return 0; } }
  const z = Z.L[Z.i++], at = p => list(`gift/list/${E(z.c)}?backdrops=${E(z.b)}&pageSize=${SIZE}&page=${p}`); let r = await at(0), p = Math.max(0, Math.ceil((+r?.page?.totalElements || 0) / SIZE) - 1); if (r && p) r = await at(p); const N = []; let bad = false;
  for (let i = 0; i < 3; i++) { if (!Array.isArray(r?.content)) { bad = true; break; } N.push(...r.content.filter(x => x?.slug && !x.crafted && !x.burned && !BANK.test(flat(x.ownerName)) && !C.W.has(x.slug) && !S.pq.has(x.slug) && !S.ps.has(code(x.slug)))); if (N.length >= PART || --p < 0) break; r = await at(p); }
  const n = () => S.pq.size + S.q.size + C.W.size, had = n(); take(C, N.sort((a, b) => born(b) - born(a)).slice(0, PART), 0, now); const got = n() - had; if (!got && !bad) Z.no.add(z.c + z.b); return got; // got — скільки справді стало в чергу
}
// одна сторінка обходу всіх чорних Creamy Bowl
export async function sweep(C, list, now = Date.now()) {
  const S = pool(C), r = await list(`gift/list/${E(NEW.c)}?backdrops=${E(BD[S.i])}&pageSize=${SIZE}&page=${S.p}`); if (!Array.isArray(r?.content)) return false;
  take(C, r.content, 0, now); S.p++; if (r.content.length < SIZE) { S.p = 0; if (++S.i === BD.length) { S.i = 0; S.n++; S.done = now; } } return true;
}
// Продажі: власника Satellite записує один раз, тож після продажу в записі лишається попередній. S.sl — коли подарунок продали востаннє.
// b — усі чорні Creamy Bowl від старту (далі лише нові, раз на 10 хв); l:… — легендарні моделі: продали після крафту, то він уже в іншого
const feeds = C => [{ k: 'b', c: NEW.c, q: { backdrops: BD }, from: NEW.min, every: 10 * MIN, max: 200 }, ...(C.st.up?.g === 0 ? [] : Object.entries(legends(C)).map(([c, models]) => ({ k: 'l:' + c, c, q: { models }, from: 0, every: 2 * H, max: 15, leg: 'l' })))];
export async function sales(C, post, now = Date.now(), n = 8) {
  const S = pool(C); S.sl ||= new Map(); S.f ||= {}; if (!post) return false;
  for (const F of feeds(C)) { const z = S.f[F.k] ||= { stop: F.from, cur: null, top: 0, done: 0, i: 0 }; if (z.done && now - z.done < F.every) continue;
    for (;;) { if (n-- <= 0) return false; const r = await post('history/' + E(F.c), { ...F.q, sortBy: 'date', pageSize: 20, ...(z.cur ? { cursor: z.cur } : {}) }); if (!Array.isArray(r?.content)) return false; let old = !r.content.length;
      for (const x of r.content) { const t = Date.parse(x.soldAt), k = (F.leg || '') + x.slug; if (!(t > z.stop)) { old = true; continue; } z.top = Math.max(z.top, t); S.sl.set(k, Math.max(S.sl.get(k) || 0, t)); }
      z.cur = r.nextCursor; if (old || !z.cur || ++z.i >= F.max) { Object.assign(z, { stop: Math.max(z.stop, z.top), cur: null, i: 0, done: now }); break; } } }
  return true;
}
export const resold = (C, x) => { const s = C.sw?.sl; return !!s && (x.leg ? s.has('l' + x.slug) : (s.get(x.slug) || 0) > x.t); };
// чи не виставлений уже на маркеті. null — Satellite або якийсь маркет не відповів
export async function listed(C, z, ask, now = Date.now()) {
  const r = await ask(`search/all/${E(z.x.c)}?number=${z.x.no}`); if (!Array.isArray(r?.items)) return null; const on = r.items.some(v => v.slug === z.x.slug && v.market !== 'telegram');
  if (!on && r.failedMarkets?.length) return null; z.v = now; z.sold = on ? 1 : 0; return on;
}
// перед показом: на маркеті не стоїть і на сторінці подарунка той самий власник. Сторінка не відкрилась — віримо запису. Людину з рядка «кому подарували» маркети не перевіряють: стояв би там — власником був би маркет
export async function still(C, z, ask, page = getPage, now = Date.now(), again = 1) {
  if (!z.o.d && now - z.v > 10 * MIN) await listed(C, z, ask, now); if (z.sold || z.gone || resold(C, z.x)) return false;
  if (!(now - z.pg < 30 * MIN)) { const c = await cell(z.x.slug, page, again), o = z.o; if (c) { z.pg = now;
    if (c.d) { if (o.r) delete o.u; Object.assign(o, o.r ? man(c) : { name: c.name, d: 1, ...(c.u ? { u: c.u } : {}) }); } else if (o.r) { z.gone = 1; forget(C, z.x.slug); }
    else { delete o.d; if (c.chain || BANK.test(c.name) || !o.id && !same(c.name, o.name) && nickOf(c.name)?.u.toLowerCase() !== o.u.toLowerCase()) z.gone = 1; else if (o.id) { o.name = c.name; if (!o.u) { const u = await nick(c.name, page); if (u) o.u = u; } } } } } return !z.gone;
}
// усі подарунки, про які є сенс писати: ще в людини, не мої, і видно прибуток (для легендарних ціну рахуємо, коли їх відкривають). Дорогі моделі згори, далі найсвіжіші.
// leg: false — на чорному у вибраних колекціях, true — легендарні, 'o' — на чорному в решті колекцій, згори вигідніші відносно ціни
export function every(C, now = Date.now(), leg = false, ok1 = () => true) {
  const my = new Set((C.st.g || []).map(g => nk(g.slug || g.n))), ok = mine(C), g = leg === true, far = leg === 'o', price = prices(C, now), R = []; for (const z of C.W?.values() || []) { const x = z.x; if (z.sold || z.gone || !!x.leg !== g || !ok1(z) || resold(C, x) || my.has(nk(x.slug)) || !g && ok(x) === far) continue; const a = g ? null : price(x); if (g || a) R.push({ z, x, o: z.o, a: a && { ...a } }); }
  return R.sort((p, q) => g ? q.x.t - p.x.t : far ? q.a.net / q.a.max - p.a.net / p.a.max || q.x.t - p.x.t : q.a.dear - p.a.dear || (p.a.dear ? q.a.net - p.a.net : 0) || q.x.t - p.x.t);
}
// по одному подарунку на людину
export const people = (C, now, leg, ok1) => { const had = new Set(); return every(C, now, leg, ok1).filter(r => { const k = idOf(r.o); return !had.has(k) && had.add(k); }); };
const all = (C, now, ok1) => [false, true, 'o'].flatMap(leg => every(C, now, leg, ok1));
const view = async (C, r, ask, now, more) => r.x.leg ? legCard(r.x, await worth(r.x, ask, now), { k: 'man', ...r.o }, more) : card(r.x, (await dress(r, ask)).a, r.o, more);
const note = (u, r, now) => { u.s = [...(u.s || []).filter(z => z[0] !== r.x.slug), [r.x.slug, idOf(r.o), now]].slice(-400); };
// уже показані: для алертів — усі, для перегляду — від останнього «Показать сначала» (позначка z[3])
const unseen = (C, now, every) => { const s = (C.st.up?.s || []).filter(z => every || !z[3]), sent = new Set(s.map(z => z[0])), had = new Set(s.filter(z => now - z[2] < 24 * H && z[1]).map(z => z[1])); return r => !sent.has(r.x.slug) && !had.has(idOf(r.o)); };

// вибрані колекції; порожньо — усі
const mine = C => { const c = C.st.up?.c; return c?.length ? x => c.includes(nk(x.c)) : () => true; };
// відповідь сторінки upg.html: { u: 1, c: [назви], off }. Приходить від клієнта, тож беремо лише те, що схоже на назви
export function setUp(st, data) { let j; try { j = JSON.parse(data); } catch (e) { return null; } if (!j || j.u !== 1) return null; const u = st.up ||= {}; u.off = j.off ? 1 : 0; u.v = 1; if (j.g === 0 || j.g === 1) u.g = j.g; if (u.g === 0) delete u.lg; if (!j.off) { const L = [...new Map((Array.isArray(j.c) ? j.c : []).filter(z => typeof z === 'string' && z.length < 40 && nk(z)).slice(0, 200).map(z => [nk(z), z])).entries()]; u.c = L.map(z => z[0]); u.cn = L.slice(0, 4).map(z => z[1]); } return saved(st); }
const more = [[{ text: 'Кому написать', callback_data: 'n:p:0:n' }]];
export const saved = st => { const u = st.up || {}, n = u.c?.length || 0, g = u.g !== 0; return u.off ? { text: g ? '<b>Готово</b>\nПишу только о легендарных крафтах.' : 'Алерты об улучшениях и крафтах выключены.' } : { text: '<b>Готово</b>\n' + (n ? `Слежу за: ${(u.cn || []).map(esc).join(', ')}${n > (u.cn || []).length ? ` и ещё ${n - u.cn.length}` : ''}` : 'Слежу за всеми коллекциями') + '. Напишу, когда владельцу можно написать и прибыль от 5 TON.\n' + (g ? 'О каждом легендарном крафте тоже напишу.' : 'О легендарных крафтах не пишу.'), reply_markup: { inline_keyboard: more } }; };
// «Владельцы»: сторінка по 5 людей; leg — який саме список, див. every. Тих, кого показуємо, спершу перевіряємо, чи не виставили. Кнопка одразу в чат — лише коли на t.me той самий власник; інакше через картку, вона перевірить ще раз
const TABS = [['p', false], ['g', true], ['o', 'o']], tab = (C, k) => k === 'g' ? 'Легендарные' : k === 'o' ? 'Другие коллекции' : C.st.up?.c?.length === 1 && C.st.up.cn?.[0] || 'На чёрном';
export async function listUp(C, ask, now = Date.now(), p = 0, leg = false, page = getPage) {
  const S = pool(C), tried = new Set(), row = L => L.slice(p * SHOW, p * SHOW + SHOW), read = r => r.o.d ? !(now - r.z.pg < KEEP) : r.o.u && !r.z.pg; let A = people(C, now, leg);
  for (let i = 0; i < 4; i++) { p = Math.max(0, Math.min(p, Math.ceil(A.length / SHOW) - 1)); const V = row(A).filter(r => !tried.has(r.z) && (read(r) || !r.o.d && !(now - r.z.v < 30 * MIN))); if (!V.length) break; await Promise.all(V.map(r => { tried.add(r.z); return read(r) ? still(C, r.z, ask, page, now, 0) : listed(C, r.z, ask, now); })); A = people(C, now, leg); }
  const K = row(A), t = leg === 'o' ? 'o' : leg ? 'g' : 'p', sw = TABS.filter(z => z[0] !== t).map(([k, l]) => [k, people(C, now, l).length]).filter(z => z[1]).map(([k, n]) => ({ text: `${tab(C, k)}: ${n}`, callback_data: `n:${k}:0` })), off = C.st.up?.off && !leg ? '\n\nАлерты выключены, включить можно кнопкой «Улучшения».' : t === 'o' && K.length ? '\n\nСами алерты о них не приходят.' : '', on = t === 'o' && K.length ? [{ text: 'Присылать и о них', callback_data: 'n:all' }] : [];
  if (!K.length) return { text: S.ready ? `<b>Сейчас писать некому</b>\n${t === 'o' ? 'Список пополняется сам, загляни позже.' : 'Появится владелец, которому можно написать, пришлю сам.'}${off}` : '<b>Собираю список</b>\nПроверяю всех владельцев чёрных Creamy Bowl. Нажми «Обновить» минут через пять.', reply_markup: { inline_keyboard: [[{ text: 'Обновить', callback_data: `n:${t}:0` }], sw].filter(r => r.length) } };
  const B = K.map((r, i) => { const n = p * SHOW + i + 1; return r.o.u && r.z.pg ? { text: 'Написать ' + n, url: chat(r.x, r.a, r.o) } : { text: 'Открыть ' + n, callback_data: `n:c:${r.x.slug}:${t}${p}` }; }), nav = [p ? { text: 'Назад', callback_data: `n:${t}:${p - 1}` } : null, (p + 1) * SHOW < A.length ? { text: 'Дальше', callback_data: `n:${t}:${p + 1}` } : null].filter(Boolean);
  return { text: `<b>${t === 'g' ? 'Легендарные, кому можно написать' : t === 'o' ? 'Другие коллекции на чёрном, кому можно написать' : 'Кому можно написать'}: ${A.length}</b>\n\n` + K.map((r, i) => `${p * SHOW + i + 1}. <a href="${link(r.x.slug)}">${isNew(r.x.c) ? '' : esc(r.x.c) + ', '}${esc(r.x.m)} #${r.x.no}</a>${r.x.b ? `, ${esc(r.x.b)}` : ''}${r.a ? `\nПредложи <b>${f(r.a.start)}</b>, прибыль от <b>${f(r.a.net)}</b>` : ''}`).join(t === 'g' ? '\n' : '\n\n') + (S.ready ? '' : '\n\nСписок ещё собирается, скоро будет больше.') + off, reply_markup: { inline_keyboard: [B.slice(0, 3), B.slice(3), nav, sw, on].filter(r => r.length) } };
}
// подарунок зі списку: картка з кнопками до власника
export async function one(C, slug, back, ask, now = Date.now(), page = getPage) {
  const home = [{ text: 'К списку', callback_data: back }], r = all(C, now).find(r => r.x.slug === slug); if (!r || !await still(C, r.z, ask, page, now)) return { text: '<b>Этот подарок уже ушёл</b>\nЕго выставили на маркет или продали.', reply_markup: { inline_keyboard: [home] } };
  note(C.st.up ||= {}, r, now); return view(C, r, ask, now, home);
}
export const parseUp = t => { if (/^\/?(?:тест|test)$/i.test(String(t || '').trim())) return 't'; const m = /^\/?(?:улучшения|улучшение|улучшили|покращення|свежие|свіжі|владельцы|владелец|власники|кому (?:можно )?(?:на)?писать)(?:\s+(вкл|выкл|викл|on|off)\S*)?$/i.exec(String(t || '').trim()); return m ? /^(вкл|on)/i.test(m[1] || '') ? 'on' : m[1] ? 'off' : 'l' : null; };
export const allCols = st => { Object.assign(st.up ||= {}, { off: 0, c: [], cn: [], v: 1 }); return saved(st); }; // «Присылать и о них»: алерти про всі колекції на чорному
export const toggle = (st, on) => { Object.assign(st.up ||= {}, { off: on ? 0 : 1, g: on ? 1 : 0, v: 1 }); if (!on) delete st.up.lg; }; // без списку після ввімкнення крафти починаються з чистого аркуша, а не сиплються всі пропущені
// 28.12 користувач попросив саме Creamy Bowl на чорному й легендарні крафти: один раз вмикаємо їх, навіть якщо раніше все вимкнули або вибрали інші колекції
export const adopt = u => { if (u.v) return false; const k = nk(NEW.c); u.v = 1; u.g = 1; if (u.off) Object.assign(u, { off: 0, c: [k], cn: [NEW.c] }); else if (u.c?.length && !u.c.includes(k)) { u.c = [k, ...u.c]; u.cn = [NEW.c, ...(u.cn || [])].slice(0, 4); } return true; };

// найкращий зі щойно покращених: спершу дорогі моделі, далі найсвіжіші; одному власнику — раз на добу
export async function choose(C, ask, now, page = getPage) {
  const u = C.st.up ||= {}, wait = now - (u.at || 0), ok = unseen(C, now, true), Q = people(C, now, false, z => now - z.x.t < FRESH).filter(r => wait >= (r.a.dear ? HOTGAP : GAP) && ok(r)); for (const r of Q.slice(0, 5)) if (await still(C, r.z, ask, page, now)) return r; return null;
}
// «Другой подарок»: те саме повідомлення показує наступного власника, якого ще не бачили. all — почати спочатку
export async function another(C, ask, now = Date.now(), page = getPage, all = false) {
  const u = C.st.up ||= {}, S = pool(C); if (all) u.s = (u.s || []).map(z => [z[0], z[1], z[2], 1]); const ok = unseen(C, now), Q = people(C, now).filter(ok); for (const r of Q.slice(0, 7)) { if (await still(C, r.z, ask, page, now)) { note(u, r, now); return view(C, r, ask, now, NEXT); } }
  if (Q.length > 7) return { text: '<b>Эти подарки уже ушли</b>\nНажми ещё раз, покажу следующих.', reply_markup: { inline_keyboard: [NEXT] } };
  return S.ready && !Q.length && people(C, now).length ? { text: '<b>Ты посмотрел всех</b>\nПоявится новый владелец, которому можно написать, пришлю сам.', reply_markup: { inline_keyboard: [[{ text: 'Показать сначала', callback_data: 'n:z' }]] } }
    : { text: S.ready ? '<b>Других пока нет</b>\nПоявится, напишу сам.' : '<b>Собираю список</b>\nПопробуй минут через пять.', reply_markup: { inline_keyboard: [[{ text: 'Проверить ещё раз', callback_data: 'n:x' }]] } };
}
// тестовий алерт: перший зі списку, з ким справді відкривається чат
export async function sample(C, ask, now, page = getPage) { for (const r of people(C, now).slice(0, 6)) if (await still(C, r.z, ask, page, now)) return card(r.x, (await dress(r, ask)).a, r.o, NEXT, true); return null; }
export async function upgrades(C, { gs, send, del = async () => {}, store, on = () => true, page = getPage, pause = +(process.env.UPGAP || 10) * 1000, clock = Date.now }) {
  const sleep = ms => new Promise(r => setTimeout(r, ms)), F = {}, list = paced(gs, sleep), due = {}, post = [], S = pool(C), T0 = clock(); let i = 0, bad = 0, tries = 0, asked = false, miss = 0; if (adopt(C.st.up ||= {})) store();
  if (!C.st.up.h) { C.st.up.h = 1; C.st.up.s = (C.st.up.s || []).map(z => [z[0], '', z[2]]); } // раніше тут стояли імена власників, тепер короткі відбитки
  restore(C); let pages = 0, found = 0, told = T0; const page1 = r => { if (r) pages++; if (r === 2) found++; return r; };
  while (on()) {
    try {
      const b = BD[i++ % 2], L = await fresh(F, b, list, clock()), now = clock(), u = C.st.up ||= {}; if (!L) { if (++bad % 30 === 1) console.log('улучшення: список не прийшов'); } else { bad = 0; take(C, F[b].raw, 0, now); } await names(C, page);
      let ch = false, got = page1(await look(C, page, now, true)); if (got === 2) ch = true; const old = (u.m || []).filter(z => now - z[1] > (z[2] || KEEP)); for (const z of old) await del(z[0]); if (old.length) { u.m = u.m.filter(z => !old.includes(z)); ch = true; } // давні алерти прибираємо самі: подарунок лишається у «Владельцы»
      if (!u.off) { const r = await choose(C, gs, now, page), v = r && await view(C, r, gs, now, NEXT); if (v && !u.off && mine(C)(r.x)) { const id = await send(v); if (id) { u.at = now; note(u, r, now); u.m = [...(u.m || []), [id, now]]; ch = true; console.log('улучшення: алерт'); } } }
      if (u.g !== 0) { const r = await crafts(C, { ask: list, gs, page, now, due }); if (C.LA) { take(C, C.LA, 1, now); C.LA = null; } if (r) { ch = true; post.push(...(r.out || [])); console.log(`крафти: ${r.c}, легендарних ${r.n}${r.first ? ', запамʼятав' : ', нових ' + r.N.length}`); } }
      while (post.length) { const id = u.g === 0 ? -1 : await send(post[0]); if (!id && ++miss < 5) break; miss = 0; post.shift(); if (id > 0) { u.m = [...(u.m || []), [id, now, 12 * H]]; ch = true; } } // Telegram не прийняв — пробуємо ще
      // список «Владельцы»: перший обхід швидкий, далі раз на годину; виставлених на маркети відсіюємо потроху
      if (!S.ready || now - S.done > PASS) for (let j = S.n ? 1 : 5; j-- && on();) if (!await sweep(C, list, clock())) break;
      await sales(C, gs.post, clock());
      if (!S.ready && S.n && !S.q.size && (S.f.b?.done || now - T0 > 15 * MIN)) { S.ready = true; console.log(`владельцы: можна написати ${people(C, now).length}, легендарних ${people(C, now, true).length}, в інших колекціях ${people(C, now, 'o').length}`); }
      const V = z => !z.o.d && now - z.v > OLD, X = all(C, now, V).map(r => r.z).sort((p, q) => p.v - q.v); for (const z of X.slice(0, S.ready && X[0]?.v === 0 ? 10 : 4)) if (on()) await listed(C, z, gs, now);
      // Сторінки подарунків на t.me: одна за коло, частіше вона приходить порожньою. Щойно покращений уже дивились угорі; далі по черзі: чи в списку ті самі власники і де ще є люди
      const G = z => !z.pg && now - (z.pt || 0) > 10 * MIN; if (S.ready && !got) { if (!S.g?.length) S.g = all(C, now, G).slice(0, 5).map(r => r.z); const g = S.turn = !S.turn && S.g.shift(); if (g) { g.pt = now; pages++; await still(C, g, gs, page, now, 0); } else got = page1(await look(C, page, now)); if (S.dry) { S.dry = false; await pairs(C, list, now); } }
      if (got === 2 || S.nw >= 60) { ch = true; S.nw = 0; } if (now - told > 30 * MIN) { told = now; console.log(`владельцы: сторінок ${pages}, знайшов ${found}, у черзі ${S.pq.size}, можна написати ${people(C, now).length} + ${people(C, now, 'o').length}`); }
      if (C.again) { C.again = 0; tries = 0; u.t = 0; asked = true; } // слово «Тест» у чаті
      if (u.t !== 3 && C.st.kb >= 8 && (S.ready || asked) && tries++ < 3) { const v = await sample(C, gs, now, page), id = v && await send(v); if (id) { u.t = 3; asked = false; u.m = [...(u.m || []), [id, now]]; ch = true; } else if (tries >= 3 && asked) { asked = false; await send({ text: 'Тест не получился, попробуй через пару минут.' }); } console.log('улучшення: тестовий алерт', id ? 'надіслано' : 'не вийшов'); }
      if (ch) store();
    } catch (e) { console.log('улучшення: помилка', e.message); }
    await sleep(pause);
  }
}
