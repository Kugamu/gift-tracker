// Стрічка нового морозива на Black у групі або каналі користувача: нові лоти, покупки, оцінка моделі, ордер для швидкого фліпу та обсяг MRKT і Portals кожні 15 хвилин.
// Підключає лише власник бота: додає його в групу чи канал, Telegram надсилає my_chat_member. Поки нічого не підключено, запитів немає.
// Джерела (перевірка 27.12): на Black близько 450 лотів, а маркет віддає 50 найдешевших, тож дешеві дивимось кожні 30 секунд, решту — по 14 моделей за раз, повне коло 4 хвилини.
// Рейтинг моделі — скільки підписок у Satellite на неї стежать (filters-load), місце серед моделей колекції.
import { nk, lotLink } from './black.mjs';
import { NEW } from './launch.mjs';
import { topsOf } from './orders.mjs';
import { under } from './bought.mjs';
import { part, score, verdict } from './lots.mjs';
const E = encodeURIComponent, MIN = 6e4, H = 36e5, MKN = { mrkt: 'MRKT', portals: 'Portals', telegram: 'Telegram', tonnel: 'Tonnel', fragment: 'Fragment', getgems: 'Getgems', marketapp: 'Marketapp' }, mkn = m => MKN[m] || String(m || '').replace(/^./, z => z.toUpperCase());
export const COL = NEW.c, BD = 'Black', CHUNK = 14, NET = 2, DROP = .03, LATE = 15 * MIN;
const f = v => ((Math.abs(v) >= 100 ? Math.round(v) : Math.round(v * 10) / 10) + 0).toLocaleString('ru-RU').replace('-', '−'), f2 = v => (Math.round(v * 100) / 100).toLocaleString('ru-RU'), sg = v => (Math.round(v * 10) > 0 ? '+' : '') + f(v), esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const med = a => { const s = [...a].sort((x, y) => x - y), n = s.length; return n % 2 ? s[n >> 1] : (s[n / 2 - 1] + s[n / 2]) / 2; }, q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor((s.length - 1) * p)]; }, w = (n, a, b, c) => n % 10 === 1 && n % 100 !== 11 ? a : n % 10 > 1 && n % 10 < 5 && (n % 100 < 12 || n % 100 > 14) ? b : c, times = n => `${n} ${w(n, 'раз', 'раза', 'раз')}`, pc = v => (v > 0 ? '+' : '−') + Math.abs(Math.round(v * 100)) + '%';
const span = ms => { const m = Math.max(1, Math.round(ms / MIN)); return m < 60 ? m + ' мин' : m < 1440 ? Math.round(m / 60) + ' ч' : Math.round(m / 1440) + ' дн'; }, clk = t => new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Kyiv', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(t)), hour = t => +clk(t).slice(0, 2);

// ---- підключення ----
export const parseRoom = t => /^\/?(?:лента|стрічка|канал|группа|група|feed)(?:@\w+)?$/i.test(String(t || '').trim());
const HOW = '<b>Лента Creamy Bowl на Black</b>\nНовые лоты, покупки, ордер для быстрого флипа и объём продаж каждые 15 минут. Всё приходит в твою группу или канал, а не сюда.';
export function roomView(st, me) {
  const r = st.rm, b = (k, t) => ({ text: `${t}: ${r[k] ? 'вкл' : 'выкл'}`, callback_data: 'h:' + k }), u = me?.username;
  if (r?.id) return { text: `${HOW}\n\nСейчас пишу в «${esc(r.title)}».${r.err ? '\n<b>Не получается отправить.</b> Дай боту право публиковать сообщения.' : ''}`, reply_markup: { inline_keyboard: [[b('l', 'Лоты'), b('s', 'Покупки')], [b('o', 'Ордера'), b('v', 'Объём')], [{ text: 'Отключить ленту', callback_data: 'h:x' }]] } };
  if (me && me.can_join_groups === false) return { text: `${HOW}\n\nСейчас боту запрещено вступать в группы. Открой @BotFather, команда /setjoingroups, выбери бота и нажми Enable. Потом снова напиши «лента».` };
  return { text: `${HOW}\n\n1. Создай группу или канал\n2. Нажми кнопку ниже, выбери его и подтверди\n\nБольше ничего не нужно, лента начнётся сама.`, reply_markup: { inline_keyboard: u ? [[{ text: 'Добавить в группу', url: `https://t.me/${u}?startgroup=lenta` }], [{ text: 'Добавить в канал', url: `https://t.me/${u}?startchannel&admin=post_messages` }]] : [] } };
}
const fresh = (chat, now) => ({ id: chat.id, title: String(chat.title || 'группа').slice(0, 60), on: now, l: 1, s: 1, o: 1, v: 1, sent: [] });
// my_chat_member: бота додали, прибрали або змінили права. Чужі групи ігноруємо: підключити може лише власник
export function join(C, u, now = Date.now()) {
  const chat = u?.chat, s = u?.new_chat_member?.status, r = C.st.rm; if (!chat || !/^(group|supergroup|channel)$/.test(chat.type)) return null; const same = r?.id === chat.id;
  if (/^(left|kicked)$/.test(s)) { if (!same) return null; delete C.st.rm; return { text: `Меня убрали из «${esc(chat.title)}», лента остановлена. Подключить снова: «лента».` }; }
  if (String(u.from?.id) !== String(C.chat) || !/^(member|administrator)$/.test(s) || chat.type === 'channel' && u.new_chat_member.can_post_messages === false) return null;
  if (same) { r.err = 0; return null; } C.st.rm = fresh(chat, now); C.rw = 1; return { text: `Готово, пишу в «${esc(C.st.rm.title)}».\nНастроить или отключить: «лента».` };
}
// запасний шлях: власник написав /start прямо в групі
export const hello = (C, m, now = Date.now()) => /^(group|supergroup)$/.test(m?.chat?.type) && String(m.from?.id) === String(C.chat) && /^\/(start|lenta)\b/i.test(m.text || '') ? join(C, { chat: m.chat, from: m.from, new_chat_member: { status: 'member' } }, now) : null;
export function toggleRoom(st, k) { const r = st.rm; if (!r) return false; if (k === 'x') delete st.rm; else if (/^[lsov]$/.test(k)) r[k] = r[k] ? 0 : 1; else return false; return true; }

// ---- збір ----
export const runtime = () => ({ live: new Map(), S: [], sid: new Set(), top: {}, i: 0, q: [], tg: null });
const lot = (x, mk) => ({ s: x.slug, p: +x.normalizedPrice, m: x.modelName || '', mk, t: Date.parse(x.createdAt) || 0, id: x.giftId, link: x.link });
// один зріз: models — кілька моделей або нічого (50 найдешевших). Повертає події: l — новий лот, d — ціну знизили
export function merge(R, mk, list, models, now, on) {
  const out = [], got = new Set(), L = list.filter(x => x?.slug && +x.normalizedPrice > 0 && nk(x.backdropName) === nk(BD)).map(x => lot(x, mk)), cap = mk === 'telegram' ? 100 : 50, max = L.length ? Math.max(...L.map(x => x.p)) : 0, all = list.length < cap, first = mk === 'telegram' && !R.tg, Z = models && new Set(models.map(nk));
  for (const x of L) { const k = mk + ':' + x.s; got.add(k); const o = R.live.get(k), same = o && o.t === x.t;
    if (same) { if (x.p <= o.ref * (1 - DROP) && now - (o.d || 0) > 30 * MIN) { out.push({ k: 'd', x, was: o.ref }); o.d = now; o.ref = x.p; } else if (x.p > o.ref) o.ref = x.p; o.p = x.p; continue; }
    const z = { ...x, ref: x.p, seen: now }; R.live.set(k, z); if (mk === 'telegram' ? !first && !R.tg.has(x.s) && (R.tgAll || x.p < R.tgMax) : x.t > Math.max(on, now - LATE)) out.push({ k: 'l', x: z }); if (mk === 'telegram') (R.tg ||= new Set()).add(x.s); }
  // чого в зрізі вже немає, те купили або зняли. Якщо відповідь обрізана, судимо лише про дешевші за останній у ній
  for (const [k, o] of R.live) if (o.mk === mk && !got.has(k) && (!Z || Z.has(nk(o.m))) && (all || o.p < max)) { R.live.delete(k); (R.gone ||= new Map()).set(o.s, o); }
  if (mk === 'telegram') { R.tg ||= new Set(); R.tgAll = all; R.tgMax = max; } if (R.gone?.size > 400) for (const k of [...R.gone.keys()].slice(0, 200)) R.gone.delete(k); return out;
}
export async function sales(R, post, now, on, pages = 5) {
  const out = []; let cur = null; for (let i = 0; i < (R.S.length ? pages : 10); i++) { const r = await post('history/' + E(COL), { backdrops: [BD], sortBy: 'date', pageSize: 20, ...(cur ? { cursor: cur } : {}) }); if (!Array.isArray(r?.content)) { if (!i) return null; break; } let old = false;
    for (const x of r.content) { const t = Date.parse(x.soldAt), id = x.slug + ':' + x.soldAt; if (R.sid.has(id)) { old = true; continue; } R.sid.add(id); if (!(t > 0) || !(+x.normalizedPrice > 0) || x.kind === 'lucky_buy' || x.gamble === true) continue; const z = { id, s: x.slug, t, p: +x.normalizedPrice, m: x.modelName || '', mk: x.market }; R.S.push(z); if (t > Math.max(on, now - LATE)) out.push({ k: 's', x: z }); }
    cur = r.nextCursor; if (old || !cur) break; }
  R.S.sort((a, b) => a.t - b.t); if (R.S.length > 700) for (const x of R.S.splice(0, R.S.length - 700)) R.sid.delete(x.id); return out.sort((a, b) => a.x.t - b.x.t);
}
// усі продажі на Black від старих до нових: з market.json — те, що було до запуску бота, далі — наживо
export function all(R, D) { const P = part(D, COL), b = P ? P.bds.findIndex(x => nk(x) === nk(BD)) : -1, t0 = R.S[0]?.t ?? Infinity, a = P ? P.s.filter(x => x[5] === b && x[0] * MIN < t0).map(x => ({ t: x[0] * MIN, p: x[4], m: P.mods[x[3]], mk: x[1] ? 'portals' : 'mrkt' })).sort((x, y) => x.t - y.t) : []; return [...a, ...R.S]; }

// ---- оцінка ----
// Звичайна ціна моделі: рівень 20 останніх продажів на Black × надбавка моделі, але не дорожче за середину трьох її останніх продажів.
// Перевірка на першому дні торгів (420 продажів, 27.12): де вийшло «чисто від 2 TON», за 6 годин таку модель хоч раз продали з плюсом у 97% випадків. Формула за добу тут не годиться: ціна падала на чверть за день
export function usual(A, m) { if (A.length < 10) return null; const L = med(A.slice(-20).map(x => x.p)), own = []; for (let i = A.length - 1; i >= 0 && own.length < 8; i--) if (nk(A[i].m) === nk(m)) own.push(i); const n = own.length; if (!n) return { p: L, n, rough: true, prem: null }; const prem = Math.exp(med(own.map(i => Math.log(A[i].p / med(A.slice(Math.max(0, i - 10), i + 11).map(x => x.p))))) * n / (n + 1)), last = med(own.slice(0, 3).map(i => A[i].p)); return { p: n >= 3 ? Math.min(L * prem, last) : L * prem, n, rough: n < 3, prem: prem - 1 }; }
export const floor = R => { const a = [...R.live.values()].map(x => x.p); return a.length ? Math.min(...a) : 0; };
// місце моделі серед інших за кількістю підписок у Satellite
export function rating(H1, m) { const by = H1 && Object.entries(H1[Object.keys(H1).find(k => nk(k) === nk(COL))]?.byModel || {}).map(([a, n]) => [a, +n]); if (!by?.length) return null; const n = by.find(x => nk(x[0]) === nk(m))?.[1] ?? 0, place = by.filter(x => x[1] > n).length + 1, of = Math.max(by.length, place); return { n, place, of, v: Math.max(1, Math.round(1 + 9 * (of - place) / Math.max(1, of - 1))) }; }
export function judge(R, A, x) { const u = usual(A, x.m); if (!u) return null; const near = [...R.live.values()].filter(z => z.s !== x.s && nk(z.m) === nk(x.m)).map(z => z.p).sort((a, b) => a - b), net = under(x.mk === 'mrkt' ? 'mrkt' : 'portals', Math.min(u.p + .01, near[0] || Infinity)).get - x.p; return { ...u, near, net, score: score(net, x.p, u.n, u.prem ?? 0, u.rough) }; }

// ---- вигляд ----
const link = s => 'https://t.me/nft/' + E(s), card = s => ({ url: link(s), show_above_text: true, prefer_large_media: true });
function model(R, m) {
  const r = rating(R.heat, m), rare = R.rare?.[nk(m)], base = R.mf?.[nk(m)], low = R.mf && Math.min(...Object.values(R.mf)), L = [r && `Рейтинг Satellite: <b>${r.place}-е</b> место из ${r.of}, ${r.n} ${w(r.n, 'подписка', 'подписки', 'подписок')}`, base > 0 && `Без чёрного фона от <b>${f(base)}</b>${low > 0 && base >= low * 1.15 ? `, в ${f(base / low)} раза дороже самых дешёвых` : ''}`].filter(Boolean);
  return { rare: rare ? ` ${f(rare)}%` : '', text: L.length ? `\n\n<b>Оценка модели${r ? `: ${r.v} из 10` : ''}</b>\n<blockquote>${L.join('\n')}</blockquote>` : '' };
}
// ордер на всю колекцію теж претендує на Black, але коштує в рази дешевше (27.12 на Portals ордер на Black зняли, лишився на колекцію: 80,5 → 8,94) — це означає, що чужих на Black там немає
export const near = (R, v) => v > 0 && v >= .5 * (floor(R) || 0);
export const orderLine = R => { const K = ['mrkt', 'portals'].filter(k => R.top[k] > 0), a = K.map(k => near(R, R.top[k]) ? `${MKN[k]} <b>${f2(R.top[k])}</b>` : `на ${MKN[k]} нет`); return K.some(k => near(R, R.top[k])) ? `Ордера на Black: ${a.join(', ')}` : ''; };
export function lotMsg(R, A, e) {
  const x = e.x, j = judge(R, A, x), fl = floor(R), M = model(R, x.m), good = j && j.net >= NET && !j.rough, L = [fl > 0 && (x.p <= fl + .005 ? '<b>Самый дешёвый на Black</b>' : `Флор Black <b>${f(fl)}</b>, этот на ${Math.round((x.p / fl - 1) * 100)}% дороже`), j && (j.near.length ? `Такая модель ещё от <b>${f(j.near[0])}</b>, всего ${j.near.length}` : R.full && 'Других таких на Black нет'), j && `Обычно берут за <b>${f(j.p)}</b>${j.rough ? ', примерно' : ''}`, orderLine(R)].filter(Boolean);
  return { good, v: { text: `<b>${e.k === 'd' ? 'Снизили до' : 'Выставили за'} ${f2(x.p)} TON</b>, ${mkn(x.mk)}${e.k === 'd' ? `\nБыло ${f2(e.was)}` : ''}\n<b>${esc(x.m)}</b>${M.rare}, ${BD}\n${COL} #${esc(x.s.split('-').pop())}\n<blockquote>${L.join('\n')}</blockquote>` + (j ? `\n<b>${verdict(j)}</b>${`: ${sg(j.net)} TON, если перепродать`}` : '') + M.text,
    link_preview_options: card(x.s), reply_markup: { inline_keyboard: [[{ text: 'Открыть лот', url: lotLink({ giftId: x.id, market: x.mk, slug: x.s, link: x.link }) }]] } } };
}
export function soldMsg(R, A, e, now) {
  const x = e.x, o = [...R.live.values()].find(z => z.s === x.s) || R.gone?.get(x.s), i = A.findIndex(z => z.id === x.id), u = usual(i > 0 ? A.slice(0, i) : A, x.m), M = model(R, x.m), top = R.top[x.mk], bid = top > 0 && Math.abs(x.p / top - 1) <= .006 && !(o && Math.abs(x.p / o.p - 1) <= .006), hr = A.filter(z => z.t > now - H), d = u && !u.rough ? x.p / u.p - 1 : null, fl = floor(R);
  const L = [bid && 'Похоже, сработал ордер', d != null && (Math.abs(d) < .02 ? 'Обычная цена этой модели' : `На ${Math.abs(Math.round(d * 100))}% ${d > 0 ? 'дороже' : 'дешевле'} обычной цены модели`), o?.t && x.t > o.t && !bid && `Продался за ${span(x.t - o.t)}`, hr.length > 1 && `За час купили <b>${hr.length}</b>, обычно по <b>${f(med(hr.map(z => z.p)))}</b>`, fl > 0 && `Флор Black <b>${f(fl)}</b>`].filter(Boolean);
  return { v: { text: `<b>Купили за ${f2(x.p)} TON</b>, ${mkn(x.mk)}\n<b>${esc(x.m)}</b>${M.rare}, ${BD}\n${COL} #${esc(x.s.split('-').pop())}\n` + (L.length ? `<blockquote>${L.join('\n')}</blockquote>` : '') + M.text, link_preview_options: card(x.s) } };
}

// ---- ордер для швидкого фліпу ----
// Мета — якомога більше спійманих подарунків, з яких кожен звичайний ще дає плюс. Ціна — частка від чверті найдешевших з 12 останніх продажів (спокійний ринок — 24 за добу).
// Перевірка на Creamy Bowl Black 27.12 (усі спіймані, продаж за 90 хв, на одному маркеті): 0,94 і ордер 10 хв — 6 на годину, з плюсом 85%; 0,96 — 8, 79%; 0,98 — 11, 72%; 1,0 — 14, 50%.
// Довго тримати не можна: ціна падала весь день, і при 0,96 за 20 хв з плюсом 63%, за годину вже 50%. Тому порада живе недовго, а про зниження бот пише одразу.
// Увечері першого дня чорні маски після 20:00 давали −1%, тому тоді ще нижче.
export const QUICK = { wild: .96, fall: .94, late: .91, calm: .99 }, MODE = { wild: .91, fall: .89, late: .87, calm: .97 };
const down = v => Math.floor(v * 100 + 1e-6) / 100;
export function safe(A, now) {
  const d = A.filter(x => x.t > now - 24 * H && x.t <= now), h = d.length >> 1, long = d.length >= 16 && now - A[0].t > 24 * H, calm = long && Math.abs(med(d.slice(h).map(x => x.p)) / med(d.slice(0, h).map(x => x.p)) - 1) <= .04, a = (calm ? d.slice(-24) : d.filter(x => x.t > now - 3 * H).slice(-12)).map(x => x.p); if (a.length < 10) return null;
  const c1 = d.filter(x => x.t > now - H).map(x => x.p), c2 = d.filter(x => x.t <= now - H && x.t > now - 2 * H).map(x => x.p), ch = c1.length >= 5 && c2.length >= 5 ? med(c1) / med(c2) - 1 : null, mode = calm ? 'calm' : now >= NEW.stop && now < NEW.stop + 12 * H ? 'late' : ch != null && ch <= -.04 ? 'fall' : 'wild', b = q(a, .25);
  return { mode, quick: down(b * QUICK[mode]), max: down(b * MODE[mode]), y: med(d.slice(-16).map(x => x.p)), ch };
}
// best — ціна, за якою ловиться найбільше і звичайна модель ще дає від 2 TON; low — рідше, зате з більшим запасом
export function flip(R, A, now) {
  const s = safe(A, now); if (!s || !(R.top.mrkt > 0 || R.top.portals > 0)) return null; const fl = floor(R), win = s.mode === 'calm' ? 12 * H : H, C1 = []; let C2 = [], lim = 0;
  for (const mk of ['mrkt', 'portals']) { const t = R.top[mk]; if (!(t > 0)) continue; const lo = (Math.floor(t * 100 + 1e-6) + 1) / 100, u = under(mk, Math.min(s.y + .01, fl || Infinity)), top = Math.min(s.quick, down(u.get - NET)), Z = A.filter(x => x.t > now - win && x.t <= now && x.mk === mk && x.p <= top + 1e-6).map(x => x.p); lim = Math.max(lim, top); if (lo > top) continue;
    const add = (C, p) => { const n = Z.filter(v => v <= p + 1e-6).length; C.push({ mk, p, u, n, net: u.get - p, t }); }; add(C1, Math.max(lo, Z.length ? Math.ceil(Math.max(...Z) * 100 - 1e-6) / 100 : top)); /* так дешево ще не продавали — ціна межі: ловиться рідко (27.12: у 20% за 20 хв), зате з плюсом */ for (const p of new Set([lo, ...Z.map(v => Math.ceil(v * 100 - 1e-6) / 100)])) if (p >= lo && p <= s.max) add(C2, p); C2 = C2.filter(x => x.n); }
  const best = C1.sort((a, b) => b.n - a.n || b.net - a.net)[0] || null, low = C2.sort((a, b) => b.net * Math.sqrt(b.n) - a.net * Math.sqrt(a.n))[0]; return { ...s, win, lim, best, low: best && low && low.p <= best.p * .97 ? low : null };
}
// Цінні моделі: на Black їх продають помітно дорожче за рівень. v — обережна ціна: найнижча з недавніх, перерахована на теперішній рівень; till — докуди є сенс ставити окремий ордер.
// Один продаж рахуємо, лише якщо модель дорога і без фону або її люблять у Satellite. У загальний ордер вони майже не потрапляють (27.12: 1 із 171 дешевих продажів), тому ловити їх треба окремо
export function valued(R, A, now) {
  const d = A.filter(x => x.t > now - 24 * H), g = {}; if (d.length < 20) return { L: [], rare: null }; const L0 = med(d.slice(-20).map(x => x.p)), low = R.mf ? Math.min(...Object.values(R.mf)) : 0;
  const V = d.map((x, i) => { const w = d.slice(Math.max(0, i - 12), i + 13).map(z => z.p); return { ...x, r: x.p / med(w), cheap: x.p <= q(w, .25) }; }); for (const x of V) if (x.m) (g[x.m] ||= []).push(x);
  const L = Object.entries(g).map(([m, a]) => { const r = a.map(x => x.r), n = a.length, lo = n >= 5 ? q(r, .25) : Math.min(...r), h = rating(R.heat, m), known = R.mf?.[nk(m)] >= low * 2 && low > 0 || h && h.v >= 8; return { m, n, lo, ok: n >= 3 ? med(r) >= 1.15 && lo >= 1.08 : lo >= 1.25 && (n > 1 || known), v: L0 * lo, till: Math.floor(L0 * lo * .8) }; }).filter(x => x.ok).sort((a, b) => b.n - a.n || b.v - a.v), S = new Set(L.map(x => x.m)), ch = V.filter(x => x.cheap);
  return { L, rare: ch.length >= 20 ? { n: ch.filter(x => S.has(x.m)).length, of: ch.length } : null };
}
export function tipMsg(R, A, F, now) {
  const b = F.best, V = valued(R, A, now), main = Math.max(b?.p || 0, R.top.mrkt || 0, R.top.portals || 0), D = V.L.filter(x => x.till >= main * 1.05 && !((R.ord?.[x.m] || 0) >= x.v * .85)).slice(0, 5), hrs = F.win === H ? 'час' : '12 часов';
  const foot = (F.ch != null && Math.abs(F.ch) >= .03 ? `\nЦена за час ${pc(F.ch)}` : '') + (F.mode === 'late' ? '\nВечер первого дня: у масок чёрные в это время дешевели, поэтому беру с запасом' : '') + (D.length ? `\n\n<b>Ценные модели</b>, ставь отдельно: модель и ${BD}\n<blockquote>${D.map(x => `${esc(x.m)}: до <code>${x.till}</code>, продают от <b>${f(x.v)}</b>`).join('\n')}</blockquote>${V.rare ? `\nВ общий ордер они попадают редко: ${V.rare.n} из ${V.rare.of} дешёвых продаж за сутки` : ''}` : '') + `\n\n<i>На ${clk(now)}, обновляю сам. Это расчёт по продажам, не гарантия</i>`;
  if (!b) return { text: `<b>Сейчас ордер для флипа не ставь</b>\n${COL}, ${BD}\n<blockquote>${orderLine(R) ? orderLine(R).replace('Ордера на Black', 'Чужие') + '\n' : ''}Плюс от ${NET} TON остаётся только до <b>${f2(F.lim)}</b></blockquote>\nНапишу, когда будет смысл${foot}` };
  const c = F.low, copy = p => ({ text: `Скопировать ${p.toFixed(2)}`, copy_text: { text: p.toFixed(2) } });
  return { text: `<b>Ордер для быстрого флипа</b>\n${COL}, ${BD}\n<blockquote>Ставь <code>${b.p.toFixed(2)}</code> на ${MKN[b.mk]}, ${near(R, b.t) ? `чужой стоит ${f2(b.t)}` : `чужих на ${BD} там нет`}\nПродавай, вписывай <code>${b.u.ask.toFixed(2)}</code>: <b>${sg(b.net)} TON</b> чистыми\n${b.n ? `Так дёшево за ${hrs} продали <b>${times(b.n)}</b>` : `Так дёшево за ${hrs} не продавали, может не сработать`}</blockquote>` + (c ? `\nРеже, но выгоднее: <code>${c.p.toFixed(2)}</code> на ${MKN[c.mk]}, <b>${sg(c.net)} TON</b>, ${times(c.n)} за ${hrs}` : '') + `\nЕсли перебили, выше <code>${F.lim.toFixed(2)}</code> не поднимай${F.mode === 'calm' ? '' : '\nДержи не дольше 15–20 минут, потом сверь цену здесь'}${foot}`,
    reply_markup: { inline_keyboard: [[copy(b.p), ...(c ? [copy(c.p)] : [])]] } };
}
// що робити з порадою: new — нове повідомлення (старе прибираємо), edit — тихо оновити цифри
export function tipPlan(z, F, now) { const p = F.best?.p || 0, mk = F.best?.mk || '', up = F.best?.n === 0 ? 'quiet' : 'loud'; if (!z?.id) return p ? up : 'quiet'; if (!!p !== !!z.p) return p ? now - z.t > 5 * MIN ? up : '' : now - z.t > 10 * MIN ? 'quiet' : 'edit'; if (p && p < z.p * .97 && now - z.t > 4 * MIN) return 'loud'; if (p && now - z.t > 10 * MIN && (mk !== z.mk || Math.abs(p / z.p - 1) >= .03)) return up; if (now - z.t > H) return 'quiet'; return now - z.e > 2 * MIN ? 'edit' : ''; }

// ---- обсяг за 15 хвилин ----
export const QUART = 15 * MIN; const cnt = n => `${n} ${w(n, 'продажа', 'продажи', 'продаж')}`;
// end — межа чверті години. Рахуємо лише MRKT і Portals; якщо дві чверті поспіль порожньо, мовчимо
export function volMsg(A, end) {
  const cut = (a, b) => A.filter(x => (x.mk === 'mrkt' || x.mk === 'portals') && x.t >= a && x.t < b), sum = a => a.reduce((s, x) => s + x.p, 0), of = (a, k) => a.filter(x => x.mk === k), W = cut(end - QUART, end), P = cut(end - 2 * QUART, end - QUART), hr = cut(end - H, end); if (!W.length && !P.length) return null;
  const v = sum(W), p = sum(P), d = p > 0 ? v / p - 1 : null, big = k => sum(of(hr, k)) / sum(hr);
  return { text: `<b>Объём за 15 минут: ${f(v)} TON</b>\n${COL}, ${BD}, ${clk(end - QUART)}–${clk(end)}\n<blockquote>${['mrkt', 'portals'].map(k => `${MKN[k]} <b>${f(sum(of(W, k)))} TON</b>, ${cnt(of(W, k).length)}`).join('\n')}</blockquote>` +
    [d != null && (Math.abs(d) < .1 ? 'Примерно как в прошлые 15 минут' : `На ${Math.abs(Math.round(d * 100))}% ${d > 0 ? 'больше' : 'меньше'}, чем в прошлые 15 минут`), W.length >= 3 && `Обычно брали по <b>${f(med(W.map(x => x.p)))}</b>${P.length >= 3 ? `, до этого по ${f(med(P.map(x => x.p)))}` : ''}`, hr.length > W.length && `За час <b>${f(sum(hr))} TON</b>: MRKT ${Math.round(big('mrkt') * 100)}%, Portals ${Math.round(big('portals') * 100)}%`].filter(Boolean).map(x => '\n' + x).join('') };
}

// ---- цикл ----
export async function room(C, { gs, tg, send, store, on = () => true, clock = Date.now, step = +(process.env.ROOMSTEP || 30) * 1000, gap = +(process.env.ROOMGAP || 3200) }) {
  const sleep = ms => new Promise(r => setTimeout(r, ms)); let R = null, who = 0, said = 0;
  // відправка в групу: не більше 20 повідомлень за хвилину дозволяє Telegram. Немає прав — кажемо власнику один раз
  const out = async (method, body) => { const r = C.st.rm; if (!r) return null; const z = await tg(method, { chat_id: r.id, ...(method === 'deleteMessage' ? {} : { parse_mode: 'HTML', link_preview_options: { is_disabled: true } }), ...body }), to = z.json?.parameters?.migrate_to_chat_id; if (to && C.st.rm === r) { r.id = to; store(); return out(method, body); }
    if (z.ok) { r.bad = 0; if (r.err) r.err = 0; return z.json.result; } if (method === 'sendMessage' && (z.status === 403 || z.status === 400)) { r.bad = (r.bad || 0) + 1; if (r.bad >= 2 && !r.err && C.st.rm === r) { r.err = 1; store(); console.log('стрічка групи: немає доступу', z.status); await send({ text: `Не могу писать в «${esc(r.title)}». Проверь, что бот там есть и ему разрешено публиковать. Настройки: «лента».` }); } } return null; };
  const flush = async () => { while (on()) { const r = C.st.rm, e = R?.q.shift(); if (!e || !r) { await sleep(300); continue; } if (R.q.length > 25) { const L = [e, ...R.q.splice(0, 14)], now = clock(); await out('sendMessage', { disable_notification: true, text: `<b>${COL}, ${BD}</b>, сразу ${L.length}\n<blockquote>${L.map(z => `${z.k === 's' ? 'Купили' : z.k === 'd' ? 'Снизили' : 'Выставили'} <b>${f(z.x.p)}</b>  <a href="${link(z.x.s)}">${esc(z.x.m)}</a>, ${mkn(z.x.mk)}`).join('\n')}</blockquote>` }); L.forEach(z => done(r, z)); await sleep(gap); continue; }
    try { const A = all(R, C.M), z = e.k === 's' ? soldMsg(R, A, e, clock()) : lotMsg(R, A, e), h = hour(clock()); if (await out('sendMessage', { ...z.v, disable_notification: !z.good || h < 8 })) done(r, e); } catch (x) { console.log('стрічка групи: помилка', x.message); } await sleep(gap); } };
  const key = e => (e.k === 's' ? 's' + e.x.id : e.k + e.x.mk + e.x.s + (e.k === 'd' ? Math.round(e.x.p) : e.x.t)), done = (r, e) => { r.sent = [...(r.sent || []), key(e)].slice(-250); }; flush();
  while (on()) {
    const r = C.st.rm, t0 = Date.now(); C.rw = 0;
    if (r && !r.err) try {
      if (!R || who !== r.id) { const h = R; R = runtime(); who = r.id; if (h) for (const k of ['heat', 'rare', 'mf', 'names', 'ht', 'mt']) R[k] = h[k]; }
      if (!r.hi && await out('sendMessage', { text: `<b>Лента подключена</b>\n${COL} на ${BD}: новые лоты, покупки с оценкой модели, ордер для быстрого флипа и объём MRKT и Portals каждые 15 минут.` })) { r.hi = 1; store(); console.log('стрічка групи: підключено'); }
      const now = clock(), ev = [], gone = () => C.st.rm !== r || !on();
      if (!r.err && r.hi) {
        if (!(now - R.ht < 2 * H)) { const v = await gs('filters-load'), c = await gs('gift/collection/' + E(COL)); if (v) R.heat = v; if (Array.isArray(c?.models)) R.rare = Object.fromEntries(c.models.map(x => [nk(x.name), x.rarityPermille / 10])); R.ht = v ? now : now - 1.9 * H; }
        if (!(now - R.mt < 10 * MIN)) { const v = await gs(`history/models-floors?collectionName=${E(COL)}&market=mrkt`); if (v && Object.keys(v).length) { R.mf = Object.fromEntries(Object.entries(v).map(([m, p]) => [nk(m), +p])); R.names = Object.keys(v); } R.mt = now; }
        const base = `?backdrops=${E(BD)}`, n = R.names || [], parts = []; // перший раз — одразу всі моделі, щоб знати всі лоти, далі по одній частині
        do { if (n.length) parts.push(n.slice(R.i, R.i + CHUNK)); R.i = R.i + CHUNK < n.length ? R.i + CHUNK : 0; } while (!R.full && R.i); if (n.length) R.full = 1;
        for (const mk of ['mrkt', 'portals']) for (const m of [null, ...parts]) { const L = await gs(`search/${mk}/${E(COL)}${base}${m ? '&models=' + E(m.join(',')) : ''}`); if (Array.isArray(L)) ev.push(...merge(R, mk, L, m, now, r.on)); }
        if (!(now - R.tt < 60e3)) { R.tt = now; const L = await gs(`search/tg/${E(COL)}${base}`); if (Array.isArray(L) && L.length) ev.push(...merge(R, 'telegram', L, null, now, r.on)); }
        const S = await sales(R, gs.post, now, r.on), T = await topsOf({ c: COL, b: BD }, gs); if (T) R.top = T; const seen = new Set(r.sent), sold = new Set((S || []).map(e => e.x.s));
        if (gone()) { await sleep(200); continue; } for (const e of [...(r.l ? ev.filter(e => !sold.has(e.x.s)) : []), ...(r.s && S || [])]) if (!seen.has(key(e))) { seen.add(key(e)); R.q.push(e); }
        if (!said) { said = 1; console.log('стрічка групи: лотів', R.live.size, 'продажів', R.S.length, 'моделей', n.length); }
        // обсяг — через хвилину після межі чверті, щоб останні продажі встигли зʼявитись в історії
        const A = all(R, C.M), sl = Math.floor((now - MIN) / QUART); if (S && r.vt !== sl) { const v = r.vt && r.v ? volMsg(A, sl * QUART) : null; r.vt = sl; store(); if (v) await out('sendMessage', { ...v, disable_notification: true }); }
        if (r.o && R.S.length && !(now - R.ot < 10 * MIN)) { R.ot = now; const O = {}; for (const x of valued(R, A, now).L.slice(0, 7)) { const L = await gs(`history/orders?collection=${E(COL)}&model=${E(x.m)}&backdrop=${E(BD)}`); if (Array.isArray(L)) O[x.m] = Math.max(0, ...L.map(o => +o.normalizedPrice || 0)); } R.ord = O; }
        const F = r.o && R.S.length ? flip(R, A, now) : null, z = r.tip, how = F ? tipPlan(z, F, now) : ''; if (how) { const v = tipMsg(R, A, F, now); if (how === 'edit') { await out('editMessageText', { message_id: z.id, ...v }); z.e = now; } else { const m = await out('sendMessage', { ...v, disable_notification: how !== 'loud' || hour(now) < 8 }); if (m) { if (z?.id) await out('deleteMessage', { message_id: z.id }); r.tip = { id: m.message_id, t: now, e: now, p: F.best?.p || 0, mk: F.best?.mk || '' }; store(); } } }
      }
    } catch (e) { console.log('стрічка групи: помилка', e.message); }
    else if (!r) R = null; while (Date.now() - t0 < step && !C.rw && on()) await sleep(200);
  }
}
