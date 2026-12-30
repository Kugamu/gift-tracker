// Живий ефір: нові лоти, продажі й виграші Lucky Buy, а ще миттєві алерти MRKT про S, S+, монохроми й цінні моделі дешевше їхньої ціни.
// Джерело — Satellite. Списку нових лотів там немає (перевірка 29.12: сортування не діє, search віддає 50 найдешевших на запит), тому цінні моделі складаємо в запити так, щоб усе варте уваги вміщалось у ці 50 (queue.mjs).
// MRKT забороняє автоматичні запити до себе, тож напряму його не чіпаємо.
// Lucky Buy: Satellite пише такий виграш окремим записом kind=lucky_buy зі сплаченою сумою, а за 0,1 с поруч — звичайний продаж за повну ціну (29.12: 86 виграшів за годину, пара є в кожного).
// Публікує гілку live: n/<слот>.json — останні хвилини, b/<слот>.json — остання година, w/<слот>.json — виграші за добу, h/<година>.json — завершені години. raw.githubusercontent.com тримає кожен шлях 5 хвилин, тому імена щоразу нові.
import fs from 'node:fs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { nk, isBlack, lotLink } from './black.mjs';
import { topOf } from './orders.mjs';
// ніч для «Live» коротша, ніж для повідомлень: з 3 до 8 за Києвом. О першій ночі людина ще дивиться стрічку (30.12)
const night = t => { const h = +new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Kyiv', hour: '2-digit', hour12: false }).format(t) % 24; return h >= 3 && h < 8; };
import { GAP, PER, WIDE, memo, wants, plan, restore, carry, learn, split, next, floors, pathOf, blackOf } from './queue.mjs';
import { pack, unpack, keyOf, slugOf, SET, clean, judge, plus, DEAL, LEAST, FEE } from './ev.mjs';
const E = encodeURIComponent, SEC = 1e3, MIN = 6e4, H = 36e5, CAP = 50, LATE = 15 * MIN, BLK = 'Black,Onyx Black';
// GitHub просить не більше 6 записів на хвилину в одне сховище, тож частіше ніж раз на 10 с не можна
export const SLOT = 10 * SEC, BACK = 6.5 * MIN, KEEP = 75 * MIN;
const med = a => { const s = [...a].sort((x, y) => x - y), n = s.length; return n ? n % 2 ? s[n >> 1] : (s[n / 2 - 1] + s[n / 2]) / 2 : 0; }, r2 = v => Math.round(v * 100) / 100, key = (c, m) => nk(c) + '|' + nk(m), numOf = x => +x.number || +String(x.slug || '').split('-').pop() || 0;

// ---- що знаємо про ціни: тири (tiers.json), найдешевші лоти моделей (models.json), монохромні пари (mono.json) ----
export function book(T, M, MONO = {}) {
  const K = { c: new Map(), m: new Map(), f: new Map(), mono: [], pair: new Map(), t: T.t };
  T.c.forEach(([c, t, base, floor, vol, b, o]) => K.c.set(nk(c), { c, t, base, floor, vol, b, o })); for (const [i, m, t, v, n, x, w, b, o] of T.m) K.m.set(key(T.c[i][0], m), { c: T.c[i][0], m, t, v, n, x, w, b, o });
  for (const [i, m, p] of M?.m || []) K.f.set(key(M.c[i], m), p); for (const [c, z] of Object.entries(MONO)) for (const [m, L] of Object.entries(z)) for (const x of L) { const [b, sc] = Array.isArray(x) ? x : [x, 65]; K.mono.push([c, m, b]); K.pair.set(key(c, m) + '|' + nk(b), sc); }
  return K;
}
// тир подарунка: тир моделі, а Black і Onyx Black піднімають цінну модель на сходинку. v — скільки такий зазвичай коштує, own — чи ціну видно з власних продажів, ref — найдешевша модель без завищених лотів.
// Чорних цінних моделей продають рідко, тож без власних продажів беремо чорний цієї колекції, помножений на корінь із того, у скільки разів модель дорожча за звичайну (188 моделей, 29.12: похибка в середині +9%, у 80% випадків від −20% до +60%)
export function rate(K, x) {
  const k = key(x.c, x.m), z = K.m.get(k), c = K.c.get(nk(x.c)), blk = isBlack(x.b), on = /^onyx/i.test(x.b || ''), t = z ? Math.min(3, z.t + (blk && z.t ? 1 : 0)) : 0, f = K.f.get(k) || 0, top = z ? z.v : (c?.base || 0) * 1.4;
  const mine = blk ? (on ? z?.o : z?.b) || 0 : z?.v || 0, v = blk ? blackOf(z, c, on) : mine;
  return { t, mt: z?.t || 0, n: z?.n || 0, w: z?.w || 0, x: z?.x || 0, v, own: blk ? mine > 0 : (z?.n || 0) > 0, f, ref: f && top ? Math.min(f, top) : f || (z ? z.v : 0), ct: c?.t || 0, cf: c?.floor || 0, blk, mono: K.pair.has(k + '|' + nk(x.b)), sc: K.pair.get(k + '|' + nk(x.b)) || 0 };
}
export const dress = (K, x) => { const z = rate(K, x); return Object.assign(x, { t4: z.t, val: z.mt > 0 && z.n > 0, mono: z.mono, y: z.v, f: z.ref }); };

// ---- налаштування алертів: сторінка «Live», вкладка «Алерты», або слово «Алерты» в чаті ----
export const setOf = st => clean(st?.lv?.s);
// запис зі сторінки: {l:1, n:мітка, s:{…}}; null — це не наше
export function readLive(C, data) { let j; try { j = JSON.parse(data); } catch (e) { return null; } if (!j || j.l !== 1 || !j.s || typeof j.s !== 'object') return null; const u = C.st.lv ||= {}; u.s = clean(j.s); u.id = String(j.n || '').slice(0, 20); return liveView(C.st, true); }
export const liveData = st => ({ lv: { ...setOf(st), n: st.lv?.id || '' } });
export const parseLive = t => { const m = /^\/?(?:алерты|алерти|алерт|эфир|ефір|live|alerts)(?:\s+(вкл|выкл|викл|увімк|вимк|on|off)\S*)?$/i.exec(String(t || '').trim()); return m ? /^(вкл|увімк|on)/i.test(m[1] || '') ? 'on' : m[1] ? 'off' : 'l' : null; };
export function setLive(st, k) { const s = setOf(st), u = st.lv ||= {}; if (k === 'on' || k === 'off') s.on = k === 'on' ? 1 : 0; else if (['sp', 's', 'pl', 'x', 'm'].includes(k)) s[k] = s[k] ? 0 : 1; else if (/^lo\d+$/.test(k)) s.lo = +k.slice(2); else return false; u.s = clean(s); return true; }
const f = v => ((Math.abs(v) >= 100 ? Math.round(v) : Math.round(v * 10) / 10) + 0).toLocaleString('ru-RU').replace('-', '−'), f2 = v => (Math.round(v * 100) / 100).toLocaleString('ru-RU'), sg = v => (v > 0 ? '+' : '') + f(v), esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'), w = (n, a, b, c) => n % 10 === 1 && n % 100 !== 11 ? a : n % 10 > 1 && n % 10 < 5 && (n % 100 < 12 || n % 100 > 14) ? b : c, pc = v => Math.round(v * 100);
export function liveView(st, saved = false) {
  const s = setOf(st), b = (k, t) => ({ text: `${t}: ${s[k] ? 'да' : 'нет'}`, callback_data: 'z:' + k }), day = (st.lv?.d || []).filter(t => Date.now() - t * MIN < 24 * H).length, L = [s.sp && 'S+', s.s && 'S'].filter(Boolean).join(' и ');
  const say = [L && `${L}: ${s.pl ? `только в плюс, от +${LEAST} TON после комиссии` : s.ov >= 999 ? 'за любую цену' : s.ov ? `не дороже обычной цены больше чем на ${f(s.ov)}%` : 'не дороже обычной цены'}`, s.x && 'Ценная модель дешевле своей цены: присылаю как S+', s.m && `Монохром: от ${f(s.ml)} TON, до +${f(s.mo)}% к флору ${s.mb === 'c' ? 'коллекции' : 'модели'}`, s.cs && 'Обычные лоты дорогих коллекций у флора'].filter(Boolean);
  return { text: `<b>${saved ? 'Алерты настроены' : 'Алерты MRKT'}</b>\n` + (!s.on ? 'Сейчас выключены.' : !say.length ? 'Всё выключено, присылать нечего.' : `<blockquote>${say.join('\n')}</blockquote>\nЦена: ${s.lo ? `от <b>${f(s.lo)}</b>` : 'от нуля'}${s.hi ? ` до <b>${f(s.hi)}</b>` : ''} TON${s.c.length ? `, ${s.c.length} ${w(s.c.length, 'коллекция', 'коллекции', 'коллекций')}` : ''}${day ? `\nЗа сутки прислал: ${day}` : ''}`) + '\n\nТонкая настройка: кнопка «Live», вкладка «Алерты».',
    reply_markup: { inline_keyboard: s.on ? [[b('sp', 'S+'), b('s', 'S')], ...(L ? [[b('pl', 'S и S+ только в плюс')]] : []), [b('x', 'Дешевле цены'), b('m', 'Монохром')], [20, 50, 100].map(v => ({ text: (s.lo === v ? '• ' : '') + 'от ' + v, callback_data: 'z:lo' + v })), [{ text: 'Выключить', callback_data: 'z:off' }]] : [[{ text: 'Включить', callback_data: 'z:on' }]] } };
}

// ---- про що писати ----
// саме правило — judge у ev.mjs, спільне зі сторінкою; тут додаємо, що про цей подарунок знаємо
// монохром, дорожчий за дозволені +mo%, теж беремо на перевірку (far): якщо такі самі купують ще дорожче, це знахідка
const wide = (x, s) => s.on && s.m && s.mb !== 'c' && x.mono && x.mk === 'mrkt' && x.p >= s.ml && !(s.hi && x.p > s.hi) && !(s.c.length && !s.c.includes(nk(x.c))) && x.f > 0 && x.p <= x.f * WIDE;
// плюс (s.pl) тут ще не вимагаємо: останні продажі часто дорожчі за нашу «звичайну ціну», тож остаточно вирішує sure()
export function pick(K, x, s) { const j = judge(x, { ...s, pl: 0 }, K.c.get(nk(x.c))), far = !j && wide(x, s), k = j || (far ? 'm' : ''); if (!k) return null; const z = { ...rate(K, x), ...(far ? { far: 1 } : {}) }; return { ...z, k, gain: x.y ? x.y / FEE - x.p : 0, ...(k === 'm' && s.mb === 'c' ? { ref: z.cf, col: 1 } : {}) }; }
// перед відправкою дивимось на сам лот, інші лоти цієї моделі, її останні продажі й ордер. gone — лот уже забрали
export async function facts(x, { gs, post }, now = Date.now(), K = null) {
  const mb = x.mono && K ? K.mono.filter(z => key(z[0], z[1]) === key(x.c, x.m)).map(z => z[2]) : [], isM = b => mb.some(z => nk(z) === nk(b));
  const q = `models=${E(x.m)}` + (isBlack(x.b) ? '&backdrops=' + E(BLK) : ''), [L, S, O, M] = await Promise.all([gs(`search/mrkt/${E(x.c)}?${q}`), post('history/' + E(x.c), { models: [x.m], ...(isBlack(x.b) ? { backdrops: BLK.split(',') } : {}), sortBy: 'date', pageSize: 10 }), gs(`history/orders?collection=${E(x.c)}&model=${E(x.m)}`), mb.length ? post('history/' + E(x.c), { models: [x.m], backdrops: mb, sortBy: 'date', pageSize: 10 }) : null]), F = { sold: [], less: 0, low: 0, next: 0, ord: 0 };
  if (Array.isArray(L)) { const P = L.filter(z => +z?.normalizedPrice > 0 && nk(z.modelName) === nk(x.m)), me = P.find(z => z.slug === x.s), o = P.filter(z => z.slug !== x.s).map(z => +z.normalizedPrice).sort((a, b) => a - b); if (!me && (L.length < CAP || x.p < +L.at(-1).normalizedPrice)) return { gone: 1 }; if (me) { F.p = +me.normalizedPrice; F.id = me.giftId; F.lock = me.isLocked === true; } F.less = o.filter(p => p < x.p - 1e-9).length; F.low = o[0] || 0; F.next = o.find(p => p >= x.p - 1e-9) || 0; F.seen = 1; if (mb.length) { const a = P.filter(z => z.slug !== x.s && isM(z.backdropName)).map(z => +z.normalizedPrice).sort((a, b) => a - b); F.mn = a.length; F.ml = a[0] || 0; } }
  const real = z => +z?.normalizedPrice > 0 && z.kind !== 'lucky_buy' && z.gamble !== true && nk(z.modelName) === nk(x.m) && z.slug !== x.s; if (Array.isArray(M?.content)) F.ms = M.content.filter(z => real(z) && isM(z.backdropName)).map(z => [r2(+z.normalizedPrice), now - Date.parse(z.soldAt)]).sort((a, b) => a[1] - b[1]);
  if (Array.isArray(S?.content)) F.sold = S.content.filter(real).map(z => [r2(+z.normalizedPrice), now - Date.parse(z.soldAt), !isBlack(x.b) || nk(z.backdropName) === nk(x.b) ? 1 : 0, mb.length && isM(z.backdropName) ? 1 : 0]).sort((a, b) => a[1] - b[1]); if (Array.isArray(O)) F.ord = topOf(O, { mk: 'mrkt', m: x.m, b: isBlack(x.b) ? x.b : '' }); return F;
}
// звичайна ціна з урахуванням щойно побачених продажів: якщо останні пройшли дешевше, віримо їм, якщо дорожче — піднімаємо не більше ніж на чверть. Коли своєї ціни не було, а лише оцінка, продажі важать більше за неї:
// 29.12 Police Box на Onyx за 23 TON здавалась дорогою, хоча останні такі пішли по 74, 110 і 63. На чорному спершу дивимось на той самий фон, Black чи Onyx
export function usual(z, F) {
  const a = F.sold.filter(s => s[1] < 45 * 24 * H), own = a.filter(s => s[2]), L = (own.length >= 2 ? own : a).slice(0, 5).map(s => s[0]), m = med(L); if (!L.length) return z.v; if (!z.own) return L.length >= 2 ? m : Math.max(Math.min(z.v, m), m * .85);
  return L.length >= 3 ? Math.min(m, z.v * 1.25) : Math.min(z.v, Math.max(m, z.v * .6));
}
// остаточне рішення, коли вже видно останні продажі й сусідні лоти: null — писати не варто. Вигідним лот є тоді, коли він найдешевший і навіть під наступним лотом лишає щонайменше LEAST
// скільки платять саме за монохроми цієї моделі: середина останніх пʼяти продажів за 45 днів, щонайменше двох
export const usualMono = F => { const L = (F.ms || []).filter(s => s[1] < 45 * 24 * H).slice(0, 5).map(s => s[0]); return L.length > 1 ? med(L) : 0; };
// скільки зазвичай доплачують за збіг кольору: 472 продажі монохромів проти звичайних фонів тих самих моделей, 23–30.12. Що дорожча модель, то менша доплата: від 60 TON навіть за точний збіг у середині лише +7%
export const extra = (sc, p = 0) => p >= 60 ? sc >= 85 ? .07 : .05 : sc >= 85 ? .2 : sc >= 75 ? .13 : .05;
// чого чекати, коли самих монохромів цієї моделі не продавали: звичайні фони плюс доплата
const plain = F => { const L = F.sold.filter(s => !s[3] && s[1] < 45 * 24 * H).slice(0, 5).map(s => s[0]); return L.length > 2 ? med(L) : 0; };
function mono(x, z, F, s) {
  const f = !z.col && F.low ? Math.min(z.ref || F.low, F.low) : z.ref, vm = usualMono(F), own = vm ? 0 : plain(F), est = own * (1 + extra(z.sc, own)), v = vm || est, gain = v ? Math.min(v, F.ml || Infinity) / FEE - x.p : 0, base = { ...z, k: 'm', ref: f, vm, est, gain };
  if (s.pl && z.t > 1 && !plus(gain, x.p)) return null; if (vm && x.p <= vm * DEAL && gain >= LEAST) return { ...base, good: 1 }; return !z.far && f > 0 && x.p <= f * (1 + s.mo / 100) + 1e-9 ? base : null;
}
export function sure(x, z, F, s) {
  if (z.k === 'c') return z; if (z.k === 'm') return mono(x, z, F, s); const r = firmly(x, z, F, s); if (!z.mono || !s.m || x.p < s.ml || r?.k === 'x') return r;
  const m = mono(x, s.mb === 'c' ? { ...z, far: 1 } : z, F, s); return m?.good || !r ? m : r; // цінна модель на своєму фоні: якщо як монохром вона вигідна, важливіше це
}
function firmly(x, z, F, s) {
  const v = usual(z, F), sell = Math.min(v, F.next || Infinity), gain = v ? sell / FEE - x.p : 0, firm = z.own || F.sold.length > 1 || x.p <= v * .75, lead = !F.less || x.p <= F.low * 1.03; if (s.pl && !(firm && lead && plus(gain, x.p))) return null;
  if (s.x && z.mt > 0 && firm && lead && x.p <= v * DEAL && gain >= LEAST) return { ...z, k: 'x', v, gain }; if (!(z.t === 3 && s.sp || z.t === 2 && s.s)) return null;
  return s.ov >= 999 || x.p <= v * (1 + s.ov / 100) + 1e-9 ? { ...z, k: 's', v, gain } : null;
}
const ago = ms => ms < H ? Math.max(1, Math.round(ms / MIN)) + ' мин назад' : ms < 24 * H ? Math.round(ms / H) + ' ч назад' : ms < 48 * H ? 'вчера' : Math.round(ms / H / 24) + ' ' + w(Math.round(ms / H / 24), 'день', 'дня', 'дней') + ' назад';
const TN = ['', 'A', 'S', 'S+'];
// z — рішення sure(): уже з уточненою ціною
export function card(x, z, F = { sold: [] }) {
  if (z.k === 'm') return monoCard(x, z, F);
  const v = z.v, gain = z.gain || 0, S = F.sold.slice(0, 3), head = { x: `S+ дешевле своей цены: ${f2(x.p)} TON`, s: `${TN[z.t]} на MRKT: ${f2(x.p)} TON`, c: `${esc(x.c)}: ${f2(x.p)} TON` }[z.k];
  const L = [x.k === 'd' && (x.g ? `Было <b>${f2(x.g)}</b>, цену снизили` : 'Продавец поменял цену'), v ? `Обычно ${z.blk ? 'такие на чёрном' : 'эта модель'} по <b>${f(v)}</b>` : '', F.seen ? F.less ? `Дешевле на MRKT ещё ${F.less}, от <b>${f2(F.low)}</b>` : F.next ? `Дешевле нет, следующий лот <b>${f2(F.next)}</b>` : 'Других таких на MRKT нет' : '',
    S.length ? `Покупали: ${S.map(s => `<b>${f(s[0])}</b> ${ago(s[1])}`).join(', ')}` : F.seen ? 'Недавних продаж нет' : '', F.ord && `Лучший ордер <b>${f2(F.ord)}</b>`, F.twins?.length && `Сразу выставили ещё ${F.twins.length}: ${F.twins.slice(0, 4).map(f2).join(', ')}`, F.lock && 'Вывести с маркета пока нельзя'].filter(Boolean);
  const end = z.k === 'x' ? `<b>Выгодно:</b> по обычной цене выйдет <b>${sg(gain)} TON</b>` : z.k === 'c' ? 'Лот у самого флора коллекции' : gain >= LEAST ? `Запас до обычной цены <b>${sg(gain)} TON</b>` : x.p <= v * .95 && F.next ? `Ниже обычной цены, но рядом лот за ${f2(F.next)}, дороже него быстро не продать` : x.p <= v * 1.02 ? 'Цена обычная, быстро перепродать в плюс не выйдет' : `Дороже обычной на ${pc(x.p / v - 1)}%, торопиться незачем`;
  return { text: `<b>${head}</b>\n<b>${esc(x.c)} #${x.no}</b>\n${esc(x.m)}, ${esc(x.b)}${z.mono ? ', монохром' : ''}\n<blockquote>${L.join('\n')}</blockquote>\n${end}`, link_preview_options: { url: 'https://t.me/nft/' + E(x.s), show_above_text: true, prefer_large_media: true }, reply_markup: { inline_keyboard: [[{ text: 'Открыть на MRKT', url: lotLink({ market: 'mrkt', giftId: F.id || x.id, slug: x.s }) }]] } };
}
// монохром: головне — наскільки фон збігається, скільки просять понад флор і скільки за такі платять
function monoCard(x, z, F) {
  const over = z.ref ? x.p / z.ref - 1 : 0, sold = L => L.slice(0, 3).map(s => `<b>${f(s[0])}</b> ${ago(s[1])}`).join(', '), S = F.sold.filter(s => !s[3]);
  const L = [x.k === 'd' && (x.g ? `Было <b>${f2(x.g)}</b>, цену снизили` : 'Продавец поменял цену'), z.sc > 65 && `Совпадение с фоном <b>${z.sc}%</b>`, `Флор ${z.col ? 'коллекции' : 'этой модели'} <b>${f2(z.ref)}</b>, этот ${over > .005 ? `дороже на ${pc(over)}%` : over < -.005 ? `дешевле на ${pc(-over)}%` : 'по той же цене'}`,
    F.mn ? `Ещё монохромы на MRKT: ${F.mn}, от <b>${f2(F.ml)}</b>` : F.mn === 0 && 'Других таких монохромов на MRKT нет', F.ms?.length && `Такие покупали: ${sold(F.ms)}`, S.length && `На других фонах: ${sold(S)}`, F.ord && `Лучший ордер <b>${f2(F.ord)}</b>`, F.twins?.length && `Сразу выставили ещё ${F.twins.length}: ${F.twins.slice(0, 4).map(f2).join(', ')}`, F.lock && 'Вывести с маркета пока нельзя'].filter(Boolean);
  const end = z.good ? `<b>Выгодно:</b> по цене таких монохромов выйдет <b>${sg(z.gain)} TON</b>` : z.vm && x.p > z.vm * 1.02 ? `Такие берут дешевле, по ${f(z.vm)}. Торопиться незачем` : z.vm ? 'Цена обычная для такого фона, быстро перепродать в плюс не выйдет' : z.est && z.gain >= LEAST ? `<b>Похоже на выгоду:</b> на таком фоне эта модель стоит около ${f(z.est)}, выйдет примерно <b>${sg(z.gain)} TON</b>` : z.est && F.ml && F.ml < z.est ? `Рядом такой же фон за ${f2(F.ml)}, дороже него быстро не продать` : z.est ? `На таком фоне эта модель стоит около ${f(z.est)}. Торопиться незачем` : 'Продаж почти нет, цену проверить не по чему';
  return { text: `<b>${z.good ? 'S+ монохром дешевле своей цены' : z.t > 1 ? TN[z.t] + ', монохром' : 'Монохром'}: ${f2(x.p)} TON</b>\n<b>${esc(x.c)} #${x.no}</b>\n${esc(x.m)}, ${esc(x.b)}\n<blockquote>${L.join('\n')}</blockquote>\n${end}`, link_preview_options: { url: 'https://t.me/nft/' + E(x.s), show_above_text: true, prefer_large_media: true }, reply_markup: { inline_keyboard: [[{ text: 'Открыть на MRKT', url: lotLink({ market: 'mrkt', giftId: F.id || x.id, slug: x.s }) }]] } };
}
// коли лотів багато відразу, шлемо одним повідомленням, щоб не засипати чат
export const many = L => ({ text: `<b>Сразу ${L.length} ${w(L.length, 'лот', 'лота', 'лотов')} на MRKT</b>\n<blockquote>${L.slice(0, 20).map(({ x, z }) => `<b>${f2(x.p)}</b>  <a href="https://t.me/nft/${E(x.s)}">${esc(x.c)}, ${esc(x.m)}</a>  ${z.k === 'x' ? `S+, обычно ${f(z.v)}` : z.k === 'm' ? z.good ? `S+, монохром, такие по ${f(z.vm)}` : 'монохром' : TN[z.t] || ''}`).join('\n')}</blockquote>` });

// ---- лоти: що нового в зрізі ----
export const runtime = (since = 0) => ({ live: new Map(), EV: new Map(), W: [], sid: new Map(), last: new Map(), G: [], since, lag: [], lag2: [], n: {} });
export const add = (R, e, now) => { const k = keyOf(e), o = R.EV.get(k); if (o && !e.up) return false; const { up, ...x } = e; R.EV.set(k, { ...x, a: now }); return true; };
// list — відповідь search. Нове — те, що виставили після R.since; ціну міряємо проти власної памʼяті. Лот, якого ще не бачили, але його щойно змінили, — «нова ціна» без старої
export function see(R, K, list, now, mk0) {
  const out = []; for (const l of list) {
    const mk = l?.market || mk0, p = +l?.normalizedPrice; if (!(p > 0) || !l.slug || mk !== 'mrkt' && mk !== 'portals') continue; const id = mk + ':' + l.slug, t = mk === 'portals' && +l.eventAt > 0 ? +l.eventAt : Date.parse(l.createdAt) || 0, up = Date.parse(l.updatedAt) || 0, o = R.live.get(id), base = Math.max(R.since, now - LATE);
    const e = k => dress(K, { k, t: k === 'l' ? t : now, c: l.collectionName, m: l.modelName || '', b: l.backdropName || '', no: numOf(l), s: l.slug, p, mk, id: l.giftId, lock: l.isLocked === true, g: 0 });
    if (o && o.t === t) { if (p < o.ref * .97) { out.push({ ...e('d'), g: o.ref }); o.ref = p; } else if (p > o.ref) o.ref = p; o.p = p; o.at = now; continue; }
    // боти на Portals щохвилини знімають лот і ставлять знову за ту саму ціну: 30.12 таких було 965 із 1735. Це не новина; дешевший хоча б на 3% — уже зниження
    if (o && now - o.at < 3 * H && p < o.ref * 1.03) { const was = o.ref, cut = p < was * .97; Object.assign(o, { t, p, at: now, ...(cut ? { ref: p } : {}) }); if (cut && t > base && t < now + 2 * MIN) out.push({ ...e('l'), k: 'd', g: was }); continue; }
    R.live.set(id, { t, p, ref: p, at: now });
    if (t > base && t < now + 2 * MIN) { out.push(e('l')); if (mk === 'mrkt' && t > R.since + MIN) (out.at(-1).t4 > 1 ? R.lag : R.lag2).push(now - t); } else if (mk === 'mrkt' && up > base && up - t > 90 * SEC && up < now + MIN) out.push(e('d')); }
  if (R.live.size > 6e4) for (const [k, o] of R.live) if (now - o.at > 3 * H) R.live.delete(k); if (R.lag.length > 400) R.lag = R.lag.slice(-200); if (R.lag2.length > 400) R.lag2 = R.lag2.slice(-200); return out;
}

// ---- продажі й Lucky Buy ----
const HOLD = 4 * SEC, PAIR = 5 * SEC, same = (a, b) => a.s === b.s && Math.abs(a.t - b.t) < PAIR;
export function sales(R, K, list, now) {
  const Z = list.filter(x => x?.slug && +x.normalizedPrice > 0 && Date.parse(x.soldAt) > 0).map(x => ({ s: x.slug, t: Date.parse(x.soldAt), c: x.collectionName, m: x.modelName || '', b: x.backdropName || '', no: numOf(x), p: r2(+x.normalizedPrice), mk: x.market, id: x.giftId || '', lb: x.kind === 'lucky_buy' })).sort((a, b) => a.t - b.t), wins = Z.filter(x => x.lb), out = []; let known = 0;
  for (const { lb, id: gid, ...x } of Z) { const id = x.s + ':' + x.t + (lb ? 'w' : ''); if (R.sid.has(id)) { known++; continue; }
    if (lb) { R.sid.set(id, now); const e = dress(K, { ...x, k: 'w', id: gid, g: Z.find(y => !y.lb && same(x, y))?.p || R.big?.get(x.s) || 0 }); R.W.push(e); out.push(e); continue; }
    if (wins.some(y => same(x, y)) || R.W.some(y => same(x, y))) { R.sid.set(id, now); continue; } if (x.mk === 'mrkt' && now - x.t < HOLD) continue; // щойно: другий запис, «виграш», міг ще не дійти. Візьмемо наступного разу
    R.sid.set(id, now); const z = R.last.get(x.s); R.last.set(x.s, [x.t, x.p]); if (z && x.mk === 'portals' && x.t - z[0] < 10 * MIN && x.p >= 8 * z[1]) continue; // перекидання грошей: подарунок купили по 10 TON і за хвилину «продали» по 250, це не ціна
    const e = dress(K, { ...x, k: 's', g: 0 }), won = R.W.findLast(y => y.s === x.s && !y.r && x.t > y.t + PAIR); out.push(e); if (won) { won.id = gid || (x.mk === (won.r?.[2] || won.mk) ? won.id : ''); won.r = [x.p, x.t, x.mk]; out.push({ ...won, up: 1 }); } }
  if (R.sid.size > 2e4) for (const [k, t] of R.sid) if (now - t > H) R.sid.delete(k); if (R.last.size > 2e4) for (const [k, z] of R.last) if (now - z[0] > 20 * MIN) R.last.delete(k); R.W = R.W.filter(x => now - x.t < 24 * H); out.known = known; return out;
}
// Сторінки історії від найновішої. Продажі MRKT доходять сюди із запізненням до 105 с, тож новий запис лежить глибше за вже відомі (проба 29.12: половина далі 19-го місця, десята частина далі 42-го).
// Тому завжди читаємо дві сторінки, а deep — усі останні дві хвилини, хоч би скільки відомого трапилось дорогою
export async function history(R, K, post, now, { pages = 3, deep = false } = {}) {
  const all = []; let cur = null; for (let i = 0; i < pages; i++) { const r = await post('history/all-collections', { sortBy: 'date', pageSize: 20, ...(cur ? { cursor: cur } : {}) }); if (!Array.isArray(r?.content)) { if (!i) return null; break; } all.push(...r.content); cur = r.nextCursor; const t = Date.parse(r.content.at(-1)?.soldAt), known = r.content.some(x => R.sid.has(x.slug + ':' + Date.parse(x.soldAt))); if (!cur || !(t >= Math.max(R.since - MIN, now - 20 * MIN)) || known && (deep ? t < now - 2 * MIN : i > 0)) break; }
  return sales(R, K, all, now);
}

// ---- файли гілки live ----
// уночі публікуємо раз на 30 секунд: лише слоти, кратні трьом. Сторінка рахує так само
export const after = (slot, dark) => dark ? (Math.floor(slot / 3) + 1) * 3 : slot + 1;
export const hourOf = t => new Date(t).toISOString().slice(0, 13).replace(/\D/g, '');
export function files(R, now, { slot, next, was = {} }) {
  const L = [...R.EV.values()], F = { [`n/${slot}.json`]: pack(L.filter(e => e.a > now - BACK).sort((a, b) => b.t - a.t).slice(0, 1200), now, { nx: next }) }, five = Math.floor(now / (5 * MIN)); let big = 0;
  if (was.five !== five) { big = 1; F[`b/${five}.json`] = pack(L.filter(e => e.t > now - KEEP).sort((a, b) => b.t - a.t), now, { nx: next, h: was.h || [] }); F[`w/${five}.json`] = pack([...R.W].sort((a, b) => b.t - a.t).slice(0, 3000), now); }
  const h0 = Math.floor((now - 4 * MIN) / H) * H - H; if (was.hour !== h0 && !was.h?.includes(hourOf(h0)) && L.some(e => e.t >= h0 && e.t < h0 + H)) F[`h/${hourOf(h0)}.json`] = pack(L.filter(e => e.t >= h0 && e.t < h0 + H).sort((a, b) => b.t - a.t), now); return { F, five, hour: h0, big };
}

// ---- робота ----
// gs, post — запити з кнопок і перевірки перед алертом; lots, cols, hist — власні черги, щоб не гальмувати чат. dir — тека збирача «Инструменты»: звідти тири й флори
export async function lives(C, { gs, lots, cols, hist, send, store, on = () => true, ready = () => true, clock = Date.now, dir = process.env.LIVE_BOOK || 's/w', out = process.env.LIVE_DIR || 'l', push = process.env.PUSH_URL, fast = 1, mono = new URL('../mono-s.json', import.meta.url), log = console.log }) {
  const sleep = ms => new Promise(r => setTimeout(r, ms / fast)), run = promisify(execFile), git = async (...a) => (await run('git', a, { cwd: out, maxBuffer: 1 << 28, timeout: 60000, encoding: 'buffer' })).stdout, rd = p => JSON.parse(fs.readFileSync(p, 'utf8')); // адреса містить токен, тож помилок git не друкуємо
  let K = null, KT = 0, MONO = {}; try { MONO = rd(mono); } catch (e) {}
  const R = C.lr = runtime(clock() - MIN), M4 = C.lq = memo(), was = {}; let saved = null;
  // ---- памʼять: те, що вже лежить у гілці live ----
  if (push) { fs.mkdirSync(out, { recursive: true }); try { if (!fs.existsSync(out + '/.git')) await git('init', '-q'); if (String(await git('ls-remote', push, 'refs/heads/live')).trim()) { await git('fetch', '-q', '--depth=1', push, 'live'); await git('read-tree', 'FETCH_HEAD'); await git('checkout-index', '-a', '-f'); } } catch (e) { log('live: гілка live не прочиталась'); } 
    const last = d => { try { return fs.readdirSync(`${out}/${d}`).sort((a, b) => parseInt(a) - parseInt(b)).slice(-1).map(x => rd(`${out}/${d}/${x}`))[0]; } catch (e) { return null; } }, n = last('n'), b = last('b'), v = last('w'); try { saved = rd(out + '/s.json'); } catch (e) {} const t = Math.max(n?.t || 0, b?.t || 0);
    if (t && clock() - t < 6 * H) { R.since = Math.max(t - 30 * SEC, clock() - LATE); for (const j of [b, n]) if (j) for (const e of unpack(j)) { e.s = slugOf(e.c, e.no); R.EV.set(keyOf(e), { ...e, a: 0 }); } } if (v) { R.W = unpack(v).map(e => ({ ...e, s: slugOf(e.c, e.no) })); for (const e of n ? unpack(n) : []) if (e.k === 'w' && !R.W.some(x => keyOf(x) === keyOf(e))) R.W.push({ ...e, s: slugOf(e.c, e.no) }); }
    try { was.h = fs.readdirSync(out + '/h').map(x => x.slice(0, 10)).sort(); } catch (e) { was.h = []; } log(`live: памʼять ${t ? Math.round((clock() - t) / SEC) + ' с тому' : 'порожня'}, подій ${R.EV.size}, виграшів ${R.W.length}`); }
  // ---- тири й ціни: раз на хвилину дивимось, чи збирач уже має новіші ----
  const load = () => { try { const p = dir + '/tiers.json', m = fs.statSync(p).mtimeMs; if (K && m === KT) return; const T = rd(p); if (!(T.c?.length && T.m?.length)) return; const M = rd(dir + '/models.json'); K = C.lk = book(T, M, MONO); KT = m; if (!R.said) { R.said = 1; log(`live: тири є, моделей S+ ${T.m.filter(x => x[2] === 3).length}, S ${T.m.filter(x => x[2] === 2).length}`); } } catch (e) {} };
  const T0 = clock(), slow = () => night(clock()) ? 2 : 1, cnt = k => { R.n[k] = (R.n[k] || 0) + 1; };
  // ---- алерти ----
  const Q = [], told = C.lt ||= new Map(), same = q => key(q.x.c, q.x.m) + (isBlack(q.x.b) ? q.x.b : '') + (q.z.k === 'm' ? '|m' : ''); const take = L => { const now = clock(); for (const e of L) { cnt(e.k); add(R, e, now); if (e.k !== 'l' && e.k !== 'd') continue; const s = setOf(C.st), z = K && pick(K, e, s); if (!z) continue; cnt('a' + z.k); const u = C.st.lv ||= {}, sent = u.a ||= {}, o = sent[e.s]; if (o && now - o[0] < 24 * H && e.p > o[1] * .95) continue; if (!Q.some(q => q.x.s === e.s)) Q.push({ x: { ...e }, z, t: now }); } };
  const tell = async (v, L) => { const id = await send(v); if (!id) return false; const now = clock(), u = C.st.lv ||= {}, a = u.a ||= {}; for (const { x } of L) a[x.s] = [now, x.p]; for (const k in a) if (now - a[k][0] > 24 * H) delete a[k]; u.d = [...(u.d || []).filter(t => now - t * MIN < 24 * H), ...L.map(() => Math.round(now / MIN))].slice(-2000); (C.st.msgs ||= []).push({ id, t: Date.now() }); cnt('sent'); store(); return true; };
  const alerts = async () => { while (on()) { if (!Q.length || !setOf(C.st).on) { if (Q.length) Q.length = 0; await sleep(300); continue; } if (!ready()) { await sleep(1000); continue; } try {
    if (Q.length > 7 && setOf(C.st).pl) { const s = setOf(C.st), L = Q.splice(0).filter(q => judge(q.x, s, K?.c.get(nk(q.x.c))) || q.z.far && !(q.z.t > 1)); Q.push(...L); if (!Q.length) continue; } // у списку продажів не перевіряємо, тож беремо лише те, що в плюс уже за нашими цінами
    if (Q.length > 7) { const L = Q.splice(0, 20).filter(q => !q.z.far); if (L.length) await tell(many(L), L); await sleep(4000); continue; } // забагато одразу: одним списком
    const q = Q.shift(), F = await facts(q.x, { gs, post: gs.post }, clock(), K); if (F.gone) { cnt('gone'); continue; } if (F.p) q.x.p = F.p; const z = sure(q.x, q.z, F, setOf(C.st)); if (!z) { cnt('weak'); continue; } q.z = z;
    // одну модель часто виставляють пачкою за однією ціною (29.12: 5 лотів TON Core по 46,91 за хвилину). Такі — одним повідомленням, а повтор за пів години за ту саму ціну чи дорожче не пишемо
    const id = same(q), o = told.get(id); if (z.k !== 'x' && !z.good && o && clock() - o[0] < 30 * MIN && q.x.p >= o[1] * .995) { cnt('again'); continue; } const T2 = Q.filter(y => same(y) === id && y.x.p >= q.x.p * .995); for (const y of T2) Q.splice(Q.indexOf(y), 1); F.twins = T2.map(y => y.x.p).sort((a, b) => a - b);
    if (await tell(card(q.x, z, F), [q, ...T2]) && told.set(id, [clock(), q.x.p])) log('live: алерт', q.z.k, 'через', Math.round((clock() - q.x.t) / SEC), 'с після лота'); await sleep(1500); } catch (e) { log('live: алерт не вийшов', e.message); await sleep(2000); } } };
  // ---- лоти: дві смуги запитів, у кожній першою йде група, що найдовше чекає (queue.mjs) ----
  const sig = s => [s.lo, s.ov, s.mo, s.mb].join('|'); let planned = 0, plans = 0, what = ''; const replan = () => {
    const now = clock(), s = setOf(C.st), W = wants(K, s), F = floors(K), was = new Map(R.G.filter(g => g.k === 'c').map(g => [g.c, g.at])), old = R.G.filter(g => g.k !== 'c'); for (const g of F) g.at = was.get(g.c) || 0;
    const P = !old.length && saved?.g?.length ? restore(saved.g, W, M4, K, now) : plan(W, M4, K, now, F.reduce((a, g) => a + GAP.a / SEC / g.per, 0)); if (old.length) carry(P.G, old); R.G = [...P.G, ...F]; R.u = P.u; planned = now; plans++; what = K.t + sig(s); };
  const due = () => K && (!plans || what !== K.t + sig(setOf(C.st)) && clock() - planned > 30 * SEC || clock() - planned > (plans < 3 ? 6 : 15) * MIN);
  const laneLoop = async (lane, ask) => { while (on()) { try { if (lane === 'm' && due()) replan(); const now = clock(), g = K && next(R.G, lane, now, slow()); if (!g) { await sleep(250); continue; } g.at = now; const r = await ask(pathOf(g)), L = Array.isArray(r) ? r : r?.items, t = clock(), again = () => { g.at = t - (g.per || PER[g.k]) * SEC * slow() + 3 * SEC; }; cnt('q' + lane);
    if (!Array.isArray(L)) { cnt('bad' + lane); again(); await sleep(lane === 'm' ? 1200 : 300); continue; } take(see(R, K, L, t, 'mrkt')); if (r.failedMarkets?.includes('mrkt')) { cnt('hole'); again(); continue; } if (!learn(M4, g, L, t)) { cnt('part'); split(R.G, g, M4, K, t); } } catch (e) { log('live: помилка', e.message); await sleep(1000); } } };
  const histLoop = async () => { let n = 0; while (on()) { const t = clock(); if (K) try { const deep = n++ % 6 === 0, L = await history(R, K, hist.post, clock(), { pages: R.sid.size ? deep ? 8 : 3 : 12, deep }); if (!L) cnt('bad'); else take(L); } catch (e) { log('live: помилка', e.message); } await sleep(Math.max(500, 4 * SEC * slow() - (clock() - t))); } };
  // ---- публікація: по межах слотів, щоб сторінка знала, що й коли просити ----
  let sum = 0; const publish = async () => { const now = clock(), slot = Math.floor(now / SLOT), next = after(slot, night(now)); for (const [k, e] of R.EV) if (e.t < now - 135 * MIN) R.EV.delete(k); const r = files(R, now, { slot, next, was });
    for (const [f, v] of Object.entries(r.F)) { const s = JSON.stringify(v); sum += s.length; fs.mkdirSync(out + '/' + f.split('/')[0], { recursive: true }); fs.writeFileSync(out + '/' + f, s); } if (r.F[`h/${hourOf(r.hour)}.json`]) was.h = [...new Set([...(was.h || []), hourOf(r.hour)])].sort().slice(-24); was.five = r.five; was.hour = r.hour;
    if (r.big) fs.writeFileSync(out + '/s.json', JSON.stringify({ t: now, g: R.G.filter(g => g.L).map(g => [g.k, g.lane, g.bd || '', g.c || '', g.L.map(x => x.m)]) })); const old = { n: slot - 36, b: r.five - 2, w: r.five - 2, h: +(was.h?.[0] || 0) }; for (const [d, m] of Object.entries(old)) try { for (const x of fs.readdirSync(`${out}/${d}`)) if (parseInt(x) < m) fs.rmSync(`${out}/${d}/${x}`); } catch (e) {}
    await git('add', '-A'); const tree = String(await git('write-tree')).trim(), id = String(await git('-c', 'user.name=github-actions[bot]', '-c', 'user.email=41898282+github-actions[bot]@users.noreply.github.com', 'commit-tree', tree, '-m', 'Live')).trim(); await git('push', '-qf', push, id + ':refs/heads/live'); cnt('pub'); return next; };
  const pubLoop = async () => { let at = (Math.floor(clock() / SLOT) + 1) * SLOT; while (on()) { if (clock() < at) { await sleep(Math.min(1000, at - clock())); continue; } let next = after(Math.floor(clock() / SLOT), night(clock())); if (K && push) try { next = await publish(); } catch (e) { cnt('nopub'); } at = Math.max(next, after(Math.floor(clock() / SLOT), night(clock()))) * SLOT; } };
  const talkLoop = async () => { let t = clock(); while (on()) { load(); if (clock() - t > 30 * MIN || !R.first && clock() - t > 5 * MIN) { t = clock(); R.first = 1; const mid = A => { const l = A.splice(0).sort((a, b) => a - b); return l.length ? `${Math.round(l[l.length >> 1] / SEC)}/${Math.round(l[Math.floor(l.length * .9)] / SEC)} с (${l.length})` : '—'; }; log(`live: ${Object.entries(R.n).map(([k, v]) => k + ' ' + v).join(', ')} · лотів у памʼяті ${R.live.size}, груп ${['s', 'k', 'a', 'f', 'o'].map(k => k + R.G.filter(x => x.k === k).length).join(' ')}, смуги ${(R.u || []).map(x => x.toFixed(1)).join('/')}, неповних ${R.G.filter(x => x.full === false).length} · затримка лота S і S+ ${mid(R.lag)}, решти ${mid(R.lag2)} · ${Math.round(sum / 1024)} КБ`); R.n = {}; sum = 0; } await sleep(K ? 20 * SEC : 3 * SEC); } };
  // відповідь іде близько 2 с, довше за паузу між запитами: з одним циклом на смугу запити 29.12 йшли вдвічі рідше, ніж можна. Паузи тримає satellite(), тож частіше за дозволене не буде
  await Promise.all([talkLoop(), alerts(), laneLoop('m', lots), laneLoop('m', lots), laneLoop('a', cols), laneLoop('a', cols), laneLoop('a', cols), histLoop(), pubLoop()]);
}
