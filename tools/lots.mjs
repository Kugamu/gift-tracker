// Нові лоти колекції: список з моделлю й фоном, а за дотиком — картка лота з цінністю моделі, оцінкою і вердиктом. Усе вантажимо лише тоді, коли користувач це відкрив.
// Маркет віддає 50 найдешевших на запит, тож беремо три зрізи: найдешевші, дорожчі моделі та чорні фони. Лот, дорожчий за всіх у своєму зрізі, може не потрапити.
// Перевірка оцінки на продажах 20–27.12 (24 тис. випадків, ціну моделі рахували лише з минулих продажів): за 2 доби продати з плюсом можна було при 9–10 у 92–97%, при 7–8 — у 82–85%, при 1–3 — у 43–60%.
// Чорний фон, де модель за тиждень продали менше трьох разів, — лише 52–56% навіть за розрахункового плюса, тому там «рискованно».
import { nk, isBlack, heat, lotLink } from './black.mjs';
import { refAt } from './deals-ref.mjs';
import { usual, blackPrice } from './mine.mjs';
import { pathOf, topOf } from './orders.mjs';
import { under, moveCost } from './bought.mjs';
import { findCol } from './mkt.mjs';
const E = encodeURIComponent, MIN = 6e4, H = 36e5, DAY = 24 * H, MKN = { mrkt: 'MRKT', portals: 'Portals' }, BL = ['Black', 'Onyx Black'];
export const NET = 2, PER = 8, TTL = 10 * MIN, MAXL = 40;
const f = v => ((Math.abs(v) >= 100 ? Math.round(v) : Math.round(v * 10) / 10) + 0).toLocaleString('ru-RU').replace('-', '−'), sg = v => (Math.round(v * 10) > 0 ? '+' : '') + f(v), esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'), med = a => { const s = [...a].sort((x, y) => x - y), n = s.length; return n % 2 ? s[n >> 1] : (s[n / 2 - 1] + s[n / 2]) / 2; };
const ago = ms => { const m = Math.max(1, Math.round(ms / MIN)); return m < 60 ? m + ' мин' : m < 1440 ? Math.round(m / 60) + ' ч' : Math.round(m / 1440) + ' дн'; }, w = (n, a, b, c) => n % 10 === 1 && n % 100 !== 11 ? a : n % 10 > 1 && n % 10 < 5 && (n % 100 < 12 || n % 100 > 14) ? b : c;
const getPage = u => fetch(u, { signal: AbortSignal.timeout(9000) }).then(r => r.ok ? r.text() : '');
export const keyOf = slug => nk(String(slug).split('-')[0]);
export const parseLots = t => { const m = /^\/?(?:новые\s+лоты|нові\s+лоти|лоты|лоти|lots)(?:\s+(.{2,40}))?$/i.exec(String(t || '').trim()); return m ? { q: m[1] || '' } : null; };

// ---- що знаємо без запитів ----
const parts = new WeakMap(), low = new WeakMap(); // продажі однієї колекції з market.json (від 20 TON, 7 днів)
export function part(D, c) { if (!D?.s) return null; const k = nk(c), m = parts.get(D) || parts.set(D, {}).get(D); if (k in m) return m[k]; const i = D.cols.findIndex(x => nk(x) === k); return m[k] = i < 0 ? null : { cols: D.cols, mods: D.mods, bds: D.bds, h: D.h, i, s: D.s.filter(x => x[2] === i) }; }
// дешевших за 20 TON продажів у даних немає: якщо колекція дешева, середня ціна за ними завищена
export function cheap(P) { if (!P) return true; if (low.has(P)) return low.get(P); const a = Object.values(P.h || {}).map(h => h[P.i]).filter(Boolean).map(a => Math.min(...[a[0] && a[2], a[3] && a[5]].filter(x => x > 0))).filter(isFinite), v = !a.length || med(a) < 21; low.set(P, v); return v; }
const plain = P => P.s.filter(x => !isBlack(P.bds[x[5]]));
// на скільки модель дорожча за звичайну ціну колекції, без чорних фонів. null — замало продажів
export function prem(P, m) { if (!P || cheap(P)) return null; const a = plain(P), b = a.filter(x => nk(P.mods[x[3]]) === nk(m)); return a.length >= 20 && b.length >= 2 ? med(b.map(x => x[4])) / med(a.map(x => x[4])) - 1 : null; }
export function dear(P) { if (!P) return []; const g = {}; for (const x of plain(P)) (g[P.mods[x[3]]] ||= []).push(x[4]); const all = Object.values(g).flat(); if (!all.length) return []; const l = cheap(P) ? 0 : med(all) * 1.08; return Object.entries(g).filter(([m, a]) => m && !m.includes(',') && med(a) >= l).sort((a, b) => b[1].length - a[1].length).slice(0, 40).map(x => x[0]); }
export const same = (a, b) => nk(a.m) === nk(b.m) && (isBlack(a.b) || isBlack(b.b) ? nk(a.b) === nk(b.b) : true);
// чорний фон: не дорожче за середину трьох останніх продажів такого самого. Перевірка на 1642 продажах: серед лотів «чисто від 2 TON» з плюсом закінчились 84% замість 80%, а зайвих плюсів на чверть менше
const careful = (p, last) => last.length >= 3 ? Math.min(p, med(last.slice(-3))) : p;
function fair(P, c, x) { const r = usual(P, { c, m: x.m, bd: x.b }), blk = isBlack(x.b); if (!r || r.rough || cheap(P) && !(blk && r.p >= 40)) return 0; return blk ? careful(r.p, P.s.filter(z => nk(P.bds[z[5]]) === nk(x.b) && nk(P.mods[z[3]]) === nk(x.m)).sort((a, b) => a[0] - b[0]).map(z => z[4])) : r.p; }
// приблизний чистий заробіток для списку: звичайна ціна моделі, але не дорожче за сусідній такий самий лот. 0 — менше 2 TON або даних мало (у дешевих колекціях їх майже немає: 27.12 усі такі плюси виявились хибними)
export function guess(P, c, x, pool, memo = {}) { const k = x.m + '|' + (isBlack(x.b) ? x.b : ''), p = P ? k in memo ? memo[k] : memo[k] = fair(P, c, x) : 0; if (!p) return 0; const next = Math.min(...pool.filter(z => z.s !== x.s && same(z, x)).map(z => z.p)), net = under(x.mk, Math.min(p + .01, next)).get - x.p; return net >= NET ? net : 0; }

// ---- список ----
const toLot = (x, mk) => ({ s: x.slug, p: +x.normalizedPrice, m: x.modelName || '', b: x.backdropName || '', mk: MKN[x.market] ? x.market : mk, t: Date.parse(x.createdAt) || 0, id: x.giftId, link: x.link });
export const real = x => x?.slug && +x.normalizedPrice > 0 && x.kind !== 'lucky_buy' && x.gamble !== true, toSale = x => ({ t: Date.parse(x.soldAt), p: +x.normalizedPrice, m: x.modelName || '', b: x.backdropName || '', mk: x.market });
export async function load(C, c, gs, now = Date.now(), force = false) {
  const k = nk(c), A = C.nl ||= {}, old = A[k]; if (old && now - old.t < (force ? 15e3 : TTL)) return old;
  const P = part(C.M, c), dm = dear(P), Q = ['', ...(dm.length ? ['?models=' + E(dm.join(','))] : []), '?backdrops=' + E(BL.join(','))], pool = new Map(), fl = {}; let any = false;
  const [S] = await Promise.all([gs.post?.('history/' + E(c), { sortBy: 'date', pageSize: 20 }), ...Q.flatMap(z => Object.keys(MKN).map(async mk => { const r = await gs(`search/${mk}/${E(c)}${z}`, force ? 15e3 : 6e4); if (!Array.isArray(r)) return; any = true; for (const x of r) if (real(x)) { const l = toLot(x, mk); pool.set(l.s, l); if (!z) fl[mk] = Math.min(fl[mk] || Infinity, l.p); } }))]);
  if (!any) return old || null; const all = [...pool.values()], day = all.filter(x => x.t && now - x.t < DAY).sort((a, b) => b.t - a.t), memo = {}; for (const x of day) x.g = guess(P, c, x, all, memo);
  const x = { t: now, c, k, fl, L: day.slice(0, MAXL), G: day.filter(z => z.g).slice(0, MAXL), S: (S?.content || []).filter(real).map(toSale).filter(z => z.t).sort((a, b) => b.t - a.t) }; A[k] = x; for (const z in A) if (now - A[z].t > H) delete A[z]; return x;
}
// G — усі лоти за добу, де видно чистий заробіток від 2 TON, а не лише серед найновіших
const pick = (x, only) => only ? x.G : x.L, row = (p, x, t) => `<b>${f(p)}</b>  ${esc(x.m)}, ${esc(x.b)}, ${t}`;
// home — список відкрито в повідомленні «Рынок», тож звідси є дорога назад
export function listView(x, page = 0, only = false, home = false, now = Date.now()) {
  const L = pick(x, only), n = Math.max(1, Math.ceil(L.length / PER)), i = Math.min(Math.max(0, page), n - 1), Z = L.slice(i * PER, i * PER + PER), good = x.G.length, o = only ? 1 : 0, B = Z.map((z, j) => ({ text: String(i * PER + j + 1), callback_data: `e:${z.s}:${i}:${o}` })), nav = [];
  if (i > 0) nav.push({ text: 'Новее', callback_data: `j:${x.k}:${i - 1}:${o}` }); if (i < n - 1) nav.push({ text: 'Старее', callback_data: `j:${x.k}:${i + 1}:${o}` });
  const fl = Object.keys(MKN).filter(mk => x.fl[mk]).map(mk => `${MKN[mk]} от <b>${f(x.fl[mk])}</b>`).join(', ');
  return { text: `<b>${esc(x.c)}</b>, новые лоты${fl ? '\n' + fl : ''}` + (x.S.length ? `\n\n<b>Последние продажи</b>\n<blockquote>${x.S.slice(0, 5).map(z => row(z.p, z, ago(now - z.t))).join('\n')}</blockquote>` : '')
    + `\n\n<b>${only ? `Лоты от +${NET} TON` : 'Выставили'}</b>\n` + (Z.length ? `<blockquote>${Z.map((z, j) => `${i * PER + j + 1}. ${row(z.p, z, ago(now - z.t))}${z.g ? `, <b>${sg(z.g)}</b>` : ''}`).join('\n')}</blockquote>\n<i>Нажми номер, покажу оценку лота${Z.some(z => z.g) ? '\nЧисло с плюсом: примерный заработок в TON' : ''}</i>` : 'Сейчас таких нет.'),
    reply_markup: { inline_keyboard: [...(B.length ? [B.slice(0, 4), B.slice(4)].filter(r => r.length) : []), ...(nav.length ? [nav] : []), [...(good || only ? [{ text: only ? 'Все лоты' : `Только от +${NET} TON: ${good}`, callback_data: `j:${x.k}:0:${1 - o}` }] : []), { text: 'Обновить', callback_data: `j:${x.k}:0:${o}:1` }], [home ? { text: 'К рынку', callback_data: `y:${x.k}:b` } : { text: 'Закрыть', callback_data: `j:${x.k}:x` }]] } };
}

export const lotOf = (x, slug) => [...x.L, ...x.G].find(z => z.s === slug);

// ---- картка лота ----
const cut = (v, a, b) => Math.max(a, Math.min(b, v));
// оцінка 1–10: заробіток після комісії, відсоток, скільки продажів за тиждень, цінність моделі. rough — ціна приблизна
export function score(net, p, n, pr, rough) { let s = 5 + cut(net / 2, -3, 2) + cut(net / p / .05, -1, 1.5) + (n >= 8 ? 1 : n >= 6 ? 0 : -1) + (pr >= .05 ? .5 : 0); if (net < NET || rough) s = Math.min(s, 6); if (net < 0) s = Math.min(s, 4); return cut(Math.round(s), 1, 10); }
export const verdict = r => !r ? 'Мало данных' : r.net >= NET ? r.rough || r.score < 7 ? 'Плюс есть, но рискованно' : r.score >= 9 ? 'Очень выгодно' : 'Выгодно' : r.net >= 0 ? 'Почти в ноль' : 'Невыгодно';
// ціна продажу: звичайна ціна моделі (на чорному — рівень фону × надбавка моделі), але не дорожче за найдешевший такий самий лот
export function rate(P, c, x, S, next, now = Date.now()) {
  const blk = isBlack(x.b), a = S.filter(z => /^(mrkt|portals)$/.test(z.mk) && same(z, x)), m = a.length ? med(a.map(z => z.p)) : 0, l = a.filter(z => z.p > m * .3).map(z => [z.t / MIN, z.p]).sort((u, v) => u[0] - v[0]), t = now / MIN + 1;
  let r = null; if (blk && P) { const e = P.s.reduce((u, z) => Math.max(u, z[0]), 0), b = blackPrice(P, { c, m: x.m, bd: x.b }, e); if (b) r = { p: careful(b.p, l.map(z => z[1])), n: b.n, rough: b.rough }; } if (!r) { const q = !blk && refAt(l, t) || refAt(l, t, { days: 14, minN: 2 }); if (q) r = { p: q.p, n: q.n, rough: blk || q.days > 5 }; } if (!r) return { l };
  const pr = prem(P, x.m), u = under(x.mk, Math.min(r.p + .01, next || Infinity)), net = u.get - x.p; return { l, usual: r.p, sell: Math.min(r.p, next ? next - .01 : Infinity), get: u.get, net, rough: !!r.rough, pr, score: score(net, x.p, r.n, pr ?? 0, r.rough) };
}
const HEAT = 6 * H; async function loadHeat(C, gs, now) { const h = C.nh; if (h && now - h.t < HEAT) return h.v; const v = await gs('filters-load'); if (v) C.nh = { t: now, v }; return v || h?.v; }
const rare = h => { const t = String(h || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' '), g = (a, b) => (t.match(new RegExp(` ${a} (.{1,60}?) ([\\d.]+)% ${b} `)) || [])[2]; return { m: g('Model', 'Backdrop'), b: g('Backdrop', 'Symbol') }; };
function speed(l, now, cap) { const a = l.filter(z => z[0] * MIN > now - 7 * DAY), n = a.length; if (!n) return 'За неделю не купили ни разу'; const r = n / (cap && n === l.length ? Math.max(.25, (now / MIN - a[0][0]) / 1440) : 7), d = Math.round(r), e = Math.round(1 / r); return r >= 1.5 ? `Покупают примерно ${d} ${w(d, 'раз', 'раза', 'раз')} в день` : r >= .75 ? 'Покупают примерно раз в день' : `Покупают раз в ${e} ${w(e, 'день', 'дня', 'дней')}`; }
export async function lotView(C, x, L, { gs, page = getPage, now = Date.now(), at = 0, only = false }) {
  const c = x.c, blk = isBlack(L.b), P = part(C.M, c), side = `?models=${E(L.m)}${blk ? '&backdrops=' + E(L.b) : ''}`, o = only ? 1 : 0, all = pick(x, only), i = all.findIndex(z => z.s === L.s), step = (z, t) => z && { text: t, callback_data: `e:${z.s}:${Math.floor(all.indexOf(z) / PER)}:${o}` };
  const kb = (top = []) => ({ inline_keyboard: [...top, [step(all[i - 1], 'Предыдущий'), step(all[i + 1], 'Следующий')].filter(Boolean), [{ text: 'К списку', callback_data: `j:${x.k}:${at}:${o}` }]].filter(r => r.length) });
  const [A, B, h, O, pg, hl] = await Promise.all([gs(`search/mrkt/${E(c)}${side}`, 6e4), gs(`search/portals/${E(c)}${side}`, 6e4), gs.post?.('history/' + E(c), { models: [L.m], ...(blk ? { backdrops: [L.b] } : {}), sortBy: 'date', pageSize: 20 }), gs(pathOf({ c, m: L.m, b: L.b }), 6e4), page('https://t.me/nft/' + E(L.s)).catch(() => ''), loadHeat(C, gs, now)]);
  const own = L.mk === 'mrkt' ? A : B, me = Array.isArray(own) && own.find(z => z.slug === L.s), name = `<b>${esc(c)} #${esc(L.s.split('-').pop())}</b>`; if (Array.isArray(own) && own.length < 50 && !me) { x.L = x.L.filter(z => z !== L); x.G = x.G.filter(z => z !== L); return { text: `${name}\n${esc(L.m)}, ${esc(L.b)}\n\nЭтот лот уже купили или сняли с продажи.`, reply_markup: { inline_keyboard: [[{ text: 'К списку', callback_data: `j:${x.k}:${at}:${o}` }]] } }; }
  if (me) L.p = +me.normalizedPrice; const near = [...(A || []), ...(B || [])].filter(real).map(z => toLot(z)).filter(z => z.s !== L.s && same(z, L)).map(z => z.p).sort((a, b) => a - b), S = (h?.content || []).filter(real).map(toSale).filter(z => z.t && same(z, L)).sort((a, b) => b.t - a.t), r = rate(P, c, L, S, near[0], now), ok = r.usual > 0;
  const top = {}; for (const mk of Object.keys(MKN)) { const t = Array.isArray(O) ? topOf(O, { mk, b: L.b, m: L.m }) : 0; if (t > 0) top[mk] = t; } const q = Object.entries(top).map(([mk, t]) => ({ mk, t, net: t * .98 - L.p - (mk === L.mk ? 0 : moveCost()) })).sort((a, b) => b.net - a.net)[0]; if (ok && q?.net > Math.max(0, r.net)) { r.own = r.net; r.net = q.net; r.rough = false; r.score = score(q.net, L.p, 8, r.pr ?? 0); }
  const R = rare(pg), pc = v => v ? ` ${String(v).replace('.', ',')}%` : '', ht = heat(hl, c, L.m), hy = ht?.avg ? ht.n / ht.avg : 0, base = r.pr ?? (cheap(P) && ok && !blk && x.S.length >= 10 ? r.usual / med(x.S.filter(z => !isBlack(z.b)).map(z => z.p)) - 1 : null), kind = base == null ? '' : base >= .25 ? 'очень ценная' : base >= .05 ? 'ценная' : 'обычная';
  const sum = [ok && `Продать за <b>${f(r.sell)}</b>${r.rough ? ' (цена примерная)' : ''}: <b>${sg(r.own ?? r.net)} TON</b> чистыми`, near.length ? `Такие же лоты от <b>${f(near[0])}</b>, всего ${near.length >= 50 ? 'больше 50' : near.length}` : A && B ? 'Других таких лотов нет' : '', q && `Сразу в ордер за <b>${f(q.t)}</b> на ${MKN[q.mk]}: <b>${sg(q.net)} TON</b>`].filter(Boolean);
  const mod = [base != null && Math.abs(base) >= .02 && `На ${Math.abs(Math.round(base * 100))}% ${base > 0 ? 'дороже' : 'дешевле'} обычной цены коллекции`, h && speed(r.l, now, h.content?.length >= 20), hy && `Интерес к модели ${hy >= 1.1 ? 'высокий' : hy <= .9 ? 'низкий' : 'средний'}${ht.place <= 5 && ht.n > 0 ? `, топ-${ht.place} в коллекции` : ''}`].filter(Boolean);
  // свій ордер на модель: вище за чужі, але так, щоб лишилось від 2 TON
  const mk = Object.entries(top).filter(z => z[0] === 'mrkt')[0] || Object.entries(top)[0], cap = ok && !r.rough ? Math.floor((under(L.mk, Math.min(r.usual + .01, near[0] || Infinity)).get - NET) * 100) / 100 : 0, lo = mk ? (Math.floor(mk[1] * 100 + 1e-6) + 1) / 100 : 0, ord = !cap || !lo ? '' : lo <= cap ? `\n\n<b>Ордер на ${esc(L.m)}${blk ? ', ' + esc(L.b) : ''}</b>\nНа ${MKN[mk[0]]} от <code>${lo.toFixed(2)}</code> до <code>${cap.toFixed(2)}</code>, тогда заработок от ${NET} TON` : `\n\nОрдером от +${NET} TON уже не взять: чужой стоит ${f(mk[1])}`;
  return { text: `${name}\n<b>${esc(L.m)}</b>${pc(R.m)}, <b>${esc(L.b)}</b>${pc(R.b)}\n\n<b>${f(L.p)} TON</b> на ${MKN[L.mk]}, ${ago(now - L.t)} назад\n\n<b>${verdict(ok ? r : null)}${ok ? `, ${r.score} из 10` : ''}</b>\n` + (sum.length ? `<blockquote>${sum.join('\n')}</blockquote>` : '')
    + (mod.length ? `\n\n<b>Модель${kind ? ' ' + kind : ''}</b>\n<blockquote>${mod.join('\n')}</blockquote>` : '') + (S.length ? `\n\n<b>Последние продажи модели</b>\n<blockquote>${S.slice(0, 5).map(z => `<b>${f(z.p)}</b>  ${esc(z.b)}, ${ago(now - z.t)}`).join('\n')}</blockquote>` : '') + ord,
    link_preview_options: { url: 'https://t.me/nft/' + E(L.s), show_above_text: true, prefer_large_media: true }, reply_markup: kb([[{ text: 'Открыть лот на ' + MKN[L.mk], url: lotLink({ giftId: L.id, market: L.mk, slug: L.s, link: L.link }) }]]) };
}
export const quiet = c => ({ text: `<b>${esc(c)}</b>\nМаркеты сейчас не отвечают, попробуй через минуту.` });
// «лоты» без назви: одна колекція в «Рынок» — одразу її, кілька — вибір
export async function lotsMsg(C, q, gs) {
  const W = Object.values(C.st.mk || {}), c = q ? findCol(C, q) : W.length === 1 ? W[0].c : null; if (c) { const x = await load(C, c, gs); return x ? listView(x) : quiet(c); }
  return !q && W.length ? { text: '<b>Новые лоты</b>\nВыбери коллекцию.', reply_markup: { inline_keyboard: W.map(z => [{ text: z.c, callback_data: `j:${nk(z.c)}:0:0` }]) } } : { text: q ? 'Не нашёл такую коллекцию. Напиши, например: лоты Voodoo Doll' : 'Напиши, например: лоты Voodoo Doll. Или выбери коллекции кнопкой «Рынок».' };
}
