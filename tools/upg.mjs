// Новий Creamy Bowl: окреме повідомлення про кожен подарунок, який щойно улучшили або скрафтили. Два види: k 'l' — легендарна модель на будь-якому фоні, k 't' — модель із топ-10 на чорному (Black чи Onyx Black).
// 28.12 користувач: список «Владельцы» незручний, «відправляй отдельними алертами, легендарні крафти тільки морозива… і топ 10 самиш цінних моделей на чорному по сателіту», «легендарні крафти на будь-якому фоні».
// Тому ні списку, ні інших колекцій тут більше немає (останній варіант із ними — коміт d96d161).
// Satellite дописує новий подарунок за секунди. Але крафт лишає номер і дату першого з витрачених подарунків (core.telegram.org/api/gifts: the first gift's id will be reused), тож у кінці списку його не видно.
// Тому щоразу беремо повний список потрібних моделей (їх десятки) і дивимось, чого раніше не було. Лічильник totalElements відстає до 15 хвилин, тож читаємо, доки сторінка повна.
// Написати можна небагатьом: Telegram ховає акаунти (owner.mjs). Про нові пишемо все одно, але без звуку; улучшених раніше надсилаємо лише тоді, коли чат справді відкриється.
// Бот сам людям нічого не пише. Багато повідомлень незнайомим поспіль — привід для скарг, за які Telegram обмежує акаунт.
// see.tg для пошуку власника не використовуємо (27.12): бота @seetgbot більше немає, а скуповування нижче флору їхні правила вважають скамом і банять. Кнопку на @PriceNFTbot користувач відхилив.
import { nk, isBlack } from './black.mjs';
import { NEW } from './launch.mjs';
import { pathOf, topOf } from './orders.mjs';
import { BANK, cell, deal, esc, f, flat, getPage, hash, holder, how, link, nickOf, reach, who } from './owner.mjs';
const E = encodeURIComponent, MIN = 6e4, H = 36e5, DAY = 24 * H, SIZE = 100, COL = NEW.c, BD = ['Black', 'Onyx Black'], MKN = { mrkt: 'MRKT', portals: 'Portals' }, SW = { l: 'g', t: 'b' };
const q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor((s.length - 1) * p)]; }, med = a => { const s = [...a].sort((x, y) => x - y), n = s.length; return n % 2 ? s[n >> 1] : (s[n / 2 - 1] + s[n / 2]) / 2; };
// KB — з якого знайомства починаємо слати; GAP — пауза між давніми подарунками; LIVE і QUIET — скільки живе повідомлення з чатом і без; CHECK — як часто перевіряємо, чи подарунок ще в тієї самої людини
export const KB = 21, TOP = 10, GAP = 90e3, LIVE = 40 * H, QUIET = 12 * H, CHECK = 30 * MIN, REST = 10 * MIN, MANY = 25;

// gift/list приймає один запит на секунду: коли сторінка й наступна йшли через 0,55 с, друга діставала відмову (27.12: 55 збоїв за 24 хв). Тому пауза після кожної відповіді й одна повторна спроба
export const paced = (ask, sleep = ms => new Promise(r => setTimeout(r, ms)), gap = 1200) => { let last = 0; return async p => { for (let i = 0; ; i++) { if (last) await sleep(gap * (i + 1)); const r = await ask(p); last = 1; if (Array.isArray(r?.content) || i) return r; } }; };

// ---- топ-10 на чорному ----
// продажі морозива на одному фоні, від давніх до нових; before — середина 20 продажів перед i-м, тобто скільки тоді коштував звичайний
const memo = new WeakMap(), rows = (D, b) => { let Z = memo.get(D); if (!Z) memo.set(D, Z = {}); return Z[b] ||= (() => { const i = D.cols.findIndex(z => nk(z) === nk(COL)), j = D.bds.findIndex(z => nk(z) === nk(b)); return D.s.filter(z => z[2] === i && z[5] === j && z[4] > 0).sort((p, r) => p[0] - r[0]).map(z => ({ t: z[0] * MIN, p: z[4], m: D.mods[z[3]] })); })(); };
const before = (A, i) => med(A.slice(Math.max(0, i - 20), Math.max(i, 1)).map(z => z.p));
export const legs = C => C.leg?.[COL]?.length ? C.leg[COL] : NEW.top; // свіжий список легендарних щодня пише mods-list.mjs
// Цінність моделі — у скільки разів дорожче за звичайний Creamy Bowl на Black її продавали: середина трьох останніх продажів, кожен відносно ціни того моменту (чорні за дві доби подешевшали зі 108 до 80).
// Перевірка 28.12 на 1 412 продажах: через 12 годин у десятці лишилися 8 з 10. Продавали лише 1–2 рази — беремо, коли модель дорожча й на інших фонах: один дивний продаж не робить її цінною.
// rare — на чорному ще не продавали, а на звичайних фонах вона від 4 разів дорожча за найдешевші: усі три такі моделі, які на чорному вже продали, стоять у десятці.
// Дані ринку живуть 7 днів, тож відносну ціну памʼятаємо в u.pr. C.fl — найдешевші лоти кожної моделі на будь-якому фоні
export function tops(C) {
  const D = C.M, F = C.fl || {}; if (!D?.s?.length || C.top?.D === D && C.top.F === F) return C.top; const A = rows(D, 'Black'); if (A.length < 20) return C.top;
  const g = {}, P = (C.st.up ||= {}).pr ||= {}; A.forEach((z, i) => (g[z.m] ||= []).push(z.p / before(A, i))); for (const [m, v] of Object.entries(g)) P[m] = [Math.round(med(v.slice(-3)) * 100) / 100, v.length];
  const no = new Set(legs(C).map(nk)), had = new Set(Object.keys(P).map(nk)), fl = Object.fromEntries(Object.entries(F).map(([m, v]) => [nk(m), v])), lv = before(A, A.length), low = Math.min(...Object.values(F).filter(v => v > 0)), L = Object.entries(P).filter(([m, [, n]]) => !no.has(nk(m)) && (n > 2 || !(fl[nk(m)] < low * 1.3))).map(([m, [r, n]]) => ({ m, p: r * lv, n })).sort((a, b) => b.p - a.p).slice(0, TOP);
  return C.top = { D, F, L, rare: Object.keys(F).filter(m => !had.has(nk(m)) && !no.has(nk(m)) && F[m] >= low * 4).sort((a, b) => F[b] - F[a]) };
}

// ---- що нового ----
export async function pull(ask, models, bds) { const out = [], M = new Set(models.map(nk)); for (let p = 0; p < 15; p++) { const r = await ask(`gift/list/${E(COL)}?models=${E(models.join(','))}${bds ? '&backdrops=' + E(bds.join(',')) : ''}&pageSize=${SIZE}&page=${p}`); if (!Array.isArray(r?.content)) return null; out.push(...r.content); if (r.content.length < SIZE) break; } return out.filter(x => x?.slug && !x.burned && M.has(nk(x.modelName)) && (!bds || bds.includes(x.backdropName))); }
// подарунок міг піти в новий крафт і стати іншою моделлю, тож памʼятаємо номер разом із нею
const key = x => x.number + nk(x.modelName).slice(0, 3);
// Чого не було минулого разу. Уперше, а також коли модель щойно потрапила в десятку, лише запамʼятовуємо: коли їх улучшили, невідомо.
// Самі нові в памʼять додає done, уже після повідомлення: перезапуск посередині нічого не губить. Понад MANY одразу — це збій списку, а не крафти
export function news(u, k, A, models) {
  if (!A.length) return []; const K = u.k ||= {}, M = u.km ||= {}, old = K[k] == null ? null : new Set(K[k].split(' ')), was = new Set((M[k] || '').split(' ')); let N = old ? A.filter(x => !old.has(key(x)) && was.has(nk(x.modelName))) : [];
  if (N.length > MANY) { console.log('улучшення: забагато нових одразу', N.length); N = []; } const set = new Set([...(old || []), ...A.map(key)]); for (const x of N) set.delete(key(x)); K[k] = [...set].join(' '); M[k] = models.map(nk).join(' '); return N;
}
const done = (u, k, x) => { u.k[k] += ' ' + key(x); };
const born = r => parseInt(String(r._id).slice(0, 8), 16) * 1000 || 0, xOf = (r, k) => ({ k, slug: r.slug, t: born(r), c: r.collectionName || COL, no: r.number, m: r.modelName, b: r.backdropName || '', cr: !!r.crafted, g: r, ...(k === 'l' ? { leg: 1 } : {}) });

// ---- ціна ----
// Продажі тієї самої моделі (для топ-10 — на тому самому фоні й перераховані на сьогоднішню ціну фону): чверть найдешевших із 8 останніх, але не дорожче за найдешевший лот.
// Перевірка 28.12 на моделях, дорожчих за звичайні в 1,6 раза: далі продавали не дешевше у 90% випадків на Black і у 82% на Onyx Black. Продавали 1–2 рази — 80% найнижчої ціни: 86% і 67%.
// Продажі на око нижчі за 40% звичайних — передача своїм або розіграш, їх не рахуємо. top — найкращий ордер: дешевше за нього власник не віддасть
export async function worth(C, x, gs, now = Date.now()) {
  const top = x.k === 't', side = `${E(COL)}?models=${E(x.m)}${top ? '&backdrops=' + E(x.b) : ''}`, ok = z => +z.normalizedPrice > 0 && nk(z.modelName) === nk(x.m) && (!top || nk(z.backdropName) === nk(x.b)), lots = [];
  const h = await gs.post?.('history/' + E(COL), { models: [x.m], ...(top ? { backdrops: [x.b] } : {}), sortBy: 'date', pageSize: 20 }), O = await gs(pathOf({ c: COL, m: x.m, b: x.b }), MIN);
  for (const mk of Object.keys(MKN)) { const r = await gs(`search/${mk}/${side}`, MIN); if (Array.isArray(r)) lots.push(...r.filter(ok).map(z => ({ p: +z.normalizedPrice, mk, s: z.slug }))); }
  const A = top && C.M?.s ? rows(C.M, x.b) : [], at = t => { const i = A.findIndex(z => z.t >= t); return before(A, i < 0 ? A.length : i); }, lv = A.length >= 20 ? at(Infinity) : 0, live = Array.isArray(h?.content);
  let S = live ? h.content.filter(z => ok(z) && z.kind !== 'lucky_buy' && z.gamble !== true && now - Date.parse(z.soldAt) < 14 * DAY).map(z => ({ t: Date.parse(z.soldAt), p: +z.normalizedPrice })) : A.filter(z => nk(z.m) === nk(x.m)).reverse(); if (S.length) { const m = med(S.map(z => z.p)); S = S.filter(z => z.p >= m * .4); }
  const v = S.slice(0, 8).map(z => lv ? z.p * lv / at(z.t) : z.p), own = lots.find(z => z.s === x.slug), low = Math.min(...lots.filter(z => z.s !== x.slug).map(z => z.p)), y = Math.min(v.length > 2 ? q(v, .25) : top && v.length ? Math.min(...v) * .8 : 0, low), best = Array.isArray(O) ? Math.max(...Object.keys(MKN).map(mk => topOf(O, { mk, m: x.m, b: x.b }))) : 0;
  const odd = !top && isBlack(x.b); return { n: S.length, S: S.slice(0, 2).map(z => z.p), y, low: low < Infinity ? low : 0, own, top: best, fail: !live && !S.length, odd, a: y && !odd ? deal(y, true, best) : null, cheap: S.length > 2 && !deal(y, true) }; // odd — легендарна на чорному: ціни звичайних фонів для неї замалі
}

// Власника Satellite записує один раз: після продажу в записі лишається попередній, а у скрафчених — той, хто улучшив перший із витрачених подарунків. Його акаунт уже не підходить, а імені поруч немає, тож зі сторінкою не порівняти.
// Тому питаємо продажі саме цього номера. Перевірка 28.12 на скрафчених: продавали після запису — на сторінці щоразу вже інша людина, не продавали — у 4 з 5 та сама. null — Satellite не відповів
export async function resold(x, gs) { const r = await gs.post?.('history/' + E(COL), { number: String(x.no), sortBy: 'date', pageSize: 20 }); return Array.isArray(r?.content) ? r.content.some(z => z.slug === x.slug && Date.parse(z.soldAt) > x.t) : null; }

// ---- повідомлення ----
const can = o => !!(o?.u || o?.id || o?.d), sign = n => hash(flat(n).toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')).toString(36); // sign — короткий відбиток імені: саме імʼя у стан не пишемо
export function card(C, x, w, o, { fresh = false, test = false } = {}) {
  const top = x.k === 't', i = top && C.top ? C.top.L.findIndex(z => nk(z.m) === nk(x.m)) : -1, open = can(o), a = open && !w.own ? w.a : null, fl = top && !w.n && C.fl?.[x.m];
  const ord = w.top && `Лучший ордер <b>${f(w.top)}</b>`, L = [w.own && `Уже выставлен за <b>${f(w.own.p)}</b> на ${MKN[w.own.mk]}`, a && `Предложи <b>${f(a.start)}</b>, не дороже <b>${f(a.max)}</b>`,
    w.n > 2 ? `Продают от <b>${f(w.y)}</b>` : w.n ? `Продавали ${w.n === 1 ? '1 раз' : '2 раза'}: ${w.S.map(v => `<b>${f(v)}</b>`).join(' и ')}` : w.fail ? '' : top ? `На ${x.b} такую ещё не продавали${fl ? `, на обычных фонах от <b>${f(fl)}</b>` : ''}` : 'Такие ещё не продавали',
    [!w.odd && ord, w.low && `${w.top && !w.odd ? 'лот' : 'Лот'} от <b>${f(w.low)}</b>`].filter(Boolean).join(', '), w.odd && (w.n || w.low) && 'Это цены обычных фонов, на чёрном дороже', w.odd && ord, a && `Прибыль от <b>${f(a.net)} TON</b>`].filter(Boolean);
  const title = !top ? fresh ? 'Новый легендарный крафт' : 'Легендарный крафт' : !fresh ? 'Топ-модель на чёрном' : x.cr ? 'Скрафтили топ-модель на чёрном' : 'Улучшили топ-модель на чёрном', man = o?.k === 'man' ? `\nВладелец: ${who(o)}${open ? '' : ', аккаунт скрыт'}` : o?.k !== 'market' ? '\nВладельца не видно' : w.own ? '' : '\nУже на маркете';
  return { text: `<b>${title}</b>\n<b>${esc(x.c)} #${x.no}</b>${x.b ? ', ' + esc(x.b) : ''}\nМодель: ${esc(x.m)}${i < 0 ? '' : `, №${i + 1} в топ-10`}${man}` + (L.length ? `\n<blockquote>${L.join('\n')}</blockquote>` : '') + (open ? how(o) : '') + (test ? '\n<i>Это тестовый алерт</i>' : ''),
    link_preview_options: { url: link(x.slug), prefer_large_media: true, show_above_text: true }, reply_markup: { inline_keyboard: reach(x, a, open ? o : null) }, ...(open || test ? {} : { disable_notification: true }) };
}
// готове повідомлення; null — не шлемо, 'later' — сторінка подарунка не відкрилась, спробуємо ще. fresh — щойно улучшили або скрафтили; last — далі не чекаємо.
// Дешеві, де 5 TON не заробити, пропускаємо: на Onyx Black такою буває й модель із десятки. Про кожен новий легендарний пишемо завжди
export async function alert(C, x, { gs, page = getPage, now = Date.now(), fresh = false, last = false, test = false }) {
  const o = await holder(x, gs, page); if (o?.k === 'burned') return null; if (!o?.pg && !last && !test) return 'later';
  if (o?.id && !o.u && !o.d) { const s = await resold(x, gs); if (s === null && !last && !test) return 'later'; if (s !== false) delete o.id; } const open = can(o); if (!open && !test && (!fresh || C.st.up?.h === 0)) return null;
  const w = await worth(C, x, gs, now); if (!test && (x.k === 't' && w.cheap || !fresh && (w.own || w.n > 2 && !w.a && !w.odd))) return null; return { v: card(C, x, w, o, { fresh, test }), open, by: o?.pg ? sign(o.name) : '' };
}

// ---- чат ----
export const parseUp = t => { if (/^\/?(?:тест|test)$/i.test(String(t || '').trim())) return 't'; const m = /^\/?(?:улучшения|улучшение|улучшили|покращення|крафты|крафти|свежие|свіжі|владельцы|владелец|власники|кому (?:можно )?(?:на)?писать)(?:\s+(вкл|выкл|викл|on|off)\S*)?$/i.exec(String(t || '').trim()); return m ? /^(вкл|on)/i.test(m[1] || '') ? 'on' : m[1] ? 'off' : 'l' : null; };
// перемикачі: g — легендарні, b — топ-10 на чорному, h — чи писати, коли власник прихований; on і off — усе разом. Вимкнений вид забуває, що бачив: після ввімкнення не посиплеться пропущене
export function setUp(st, k) { const u = st.up ||= {}; if (k === 'on' || k === 'off') u.g = u.b = k === 'on' ? 1 : 0; else if (/^[gbh]$/.test(k)) u[k] = u[k] === 0 ? 1 : 0; else return false; for (const [z, s] of Object.entries(SW)) if (u[s] === 0 && u.k) delete u.k[z]; return true; }
// відповідь старої сторінки вибору колекцій (upg.html без ?m=1): її кнопки в чаті більше немає, але відкрита сторінка ще може її надіслати
export const isPick = data => { try { return JSON.parse(data)?.u === 1; } catch (e) { return false; } };
export function status(C) {
  const u = C.st.up || {}, T = C.top, b = (k, t) => ({ text: `${t}: ${u[k] === 0 ? 'нет' : 'да'}`, callback_data: 'n:s:' + k });
  return { text: '<b>Улучшения Creamy Bowl</b>\nПишу сразу, как улучшат или скрафтят: легендарную модель на любом фоне и модель из топ-10 на чёрном.' + (T?.L.length ? `\n\n<b>Топ-10 на чёрном по Satellite</b>\n<blockquote>${T.L.map((z, i) => `${i + 1}. ${esc(z.m)} ${z.n < 3 ? '~' : ''}${f(z.p)}`).join('\n')}</blockquote>${T.L.some(z => z.n < 3) ? '\n~ продавали всего 1–2 раза' : ''}${T.rare.length ? `\nИ очень дорогие, которых на чёрном ещё не продавали: ${T.rare.slice(0, 3).map(esc).join(', ')}${T.rare.length > 3 ? ` и ещё ${T.rare.length - 3}` : ''}` : ''}` : '') + '\n\nВладельцу можно написать: приходит со звуком. Аккаунт скрыт или ночь: без звука.',
    reply_markup: { inline_keyboard: [[b('g', 'Легендарные'), b('b', 'Топ-10')], [b('h', 'Со скрытым владельцем')]] } };
}
// 28.12: старий стан (вибрані колекції, показані люди) не потрібен. Лишаємо памʼять легендарних, щоб не пропустити крафт за час оновлення, переглянуті сторінки (u.pg, по 4 знаки на подарунок) і старі повідомлення, які ще треба прибрати
const code = s => (hash(s) % 36 ** 4).toString(36).padStart(4, '0');
export function adopt(u) { if (u.v === 2) return false; const l = u.lg?.[nk(COL)], { pg, m } = u; for (const k of Object.keys(u)) delete u[k]; Object.assign(u, { v: 2, g: 1, b: 1, h: 1 }, l && { k: { l }, km: { l: NEW.top.map(nk).join(' ') } }, pg && { pg }, m?.length && { m }); return true; }

// давній подарунок, на який ще не дивились: 2 — у записі видно акаунт або нік, 1 — людину може назвати сторінка подарунка, 0 — написати нікому (крафт стирає рядок «кому подарували»)
const way = r => { const n = flat(r.ownerName); return BANK.test(n) ? 0 : r.ownerId || nickOf(n) ? 2 : r.crafted ? 0 : 1; };
export async function upgrades(C, { gs, send, del = async () => {}, store, on = () => true, page = getPage, pause = +(process.env.UPGAP || 10) * 1000, clock = Date.now }) {
  const sleep = ms => new Promise(r => setTimeout(r, ms)), list = paced(gs, sleep), S = { l: [], t: [], ps: null, wait: new Map(), fl: 0 }; let bad = 0, told = 0;
  const seen = r => { const u = C.st.up, k = code(r.slug); if (!S.ps.has(k)) { S.ps.add(k); u.pg = ((u.pg || '') + k).slice(-2e4); } }, own = r => !!C.chat && String(r.ownerId) === String(C.chat), rest = r => (S.wait.get(r.slug)?.t || 0) > clock();
  const next = () => { const L = [...S.l.map(r => [r, 'l']), ...S.t.map(r => [r, 't'])].filter(([r]) => !S.ps.has(code(r.slug)) && !own(r) && !rest(r)); return L.find(([r]) => way(r) === 2) || L.find(([r]) => way(r) === 1); };
  const post = async (z, r) => { const id = await send(z.v); if (id) { const u = C.st.up; u.m = [...(u.m || []), z.open ? [id, clock(), LIVE, r.slug, z.by] : [id, clock(), QUIET]]; console.log('улучшення: алерт', z.open ? 'з чатом' : 'без чату'); } return id; };
  while (on()) {
    try {
      const u = C.st.up ||= {}, was = JSON.stringify(u); adopt(u); S.ps ||= new Set((u.pg || '').match(/.{4}/g));
      if (clock() >= S.fl) { const F = await gs(`history/models-floors?collectionName=${E(COL)}`), ok = F && !Array.isArray(F) && Object.keys(F).length > 20; if (ok) C.fl = F; S.fl = clock() + (ok ? H : 5 * MIN); }
      const T = tops(C), go = (C.st.kb || 0) >= KB, jobs = [{ k: 'l', models: legs(C) }, T && { k: 't', models: [...T.L.map(z => z.m), ...T.rare], bds: BD }]; for (const k of ['l', 't']) if (u[SW[k]] === 0) S[k] = [];
      for (const { k, models, bds } of jobs.filter(j => j && u[SW[j.k]] !== 0)) {
        const A = await pull(list, models, bds); if (!A) { if (++bad % 30 === 1) console.log('улучшення: список не прийшов'); continue; } bad = 0; if (u[SW[k]] === 0) continue; S[k] = A; // вимкнули, доки список ішов
        for (const r of news(u, k, A, models)) {
          if (!go || !on() || u[SW[k]] === 0) break; if (own(r)) { seen(r); done(u, k, r); continue; } // до знайомства мовчимо, але й не забуваємо
          const n = S.wait.get(r.slug)?.n || 0, z = await alert(C, xOf(r, k), { gs, page, now: clock(), fresh: true, last: n > 1 }); if (u[SW[k]] === 0) break; if (z === 'later' || z && !await post(z, r) && n < 8) { S.wait.set(r.slug, { n: n + 1, t: Infinity }); continue; } // Telegram не прийняв — пробуємо ще
          S.wait.delete(r.slug); seen(r); done(u, k, r);
        }
      }
      // улучшені раніше: по одному, лише де відкриється чат. Сторінка не прийшла — повернемось за REST
      const h = go && on() && clock() - (u.at || 0) >= GAP && next(); if (h) { const [r, k] = h, z = await alert(C, xOf(r, k), { gs, page, now: clock() }); if (z === 'later' || z && u[SW[k]] !== 0 && !await post(z, r)) S.wait.set(r.slug, { n: 0, t: clock() + REST }); else { seen(r); if (z) u.at = clock(); } }
      // прибираємо за собою: строк вийшов або подарунок уже в іншого
      const old = (u.m || []).filter(z => clock() - z[1] > (z[2] || 3 * H)); for (const z of old) await del(z[0]); if (old.length) u.m = u.m.filter(z => !old.includes(z));
      const c = (u.m || []).find(z => z[3] && clock() - (z[5] || z[1]) > CHECK); if (c) { c[5] = clock(); const g = await cell(c[3], page, 0); if (g && !g.chain && !c[4]) c[4] = sign(g.name); if (g && (g.chain || BANK.test(g.name) || sign(g.name) !== c[4])) { await del(c[0]); u.m = u.m.filter(z => z !== c); console.log('улучшення: подарунок пішов, алерт прибрано'); } }
      if (C.again) { C.again = 0; let ok = 0; for (const r of [...S.t, ...S.l].filter(r => !own(r)).sort((p, z) => way(z) - way(p) || z.number - p.number).slice(0, 4)) { const z = await alert(C, xOf(r, S.t.includes(r) ? 't' : 'l'), { gs, page, now: clock(), test: true }); if (z?.v && (ok = await post(z, r))) break; } if (!ok) await send({ text: 'Тест не получился, попробуй через пару минут.' }); } // слово «Тест» у чаті
      C.upok = true; if (clock() - told > 30 * MIN) { told = clock(); console.log(`улучшення: легендарних ${S.l.length}, топ-10 на чорному ${S.t.length}, ще не дивились ${[...S.l, ...S.t].filter(r => way(r) && !S.ps.has(code(r.slug))).length}, топ: ${(T?.L || []).map(z => z.m + ' ' + Math.round(z.p)).join(', ')}`); }
      if (JSON.stringify(u) !== was) store();
    } catch (e) { console.log('улучшення: помилка', e.message); }
    await sleep(pause);
  }
}
