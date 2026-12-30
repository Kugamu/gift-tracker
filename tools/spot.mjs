// «Освободилось»: найвищий ордер на цінному місці зник, наступний помітно нижчий — можна стати першим дешевше (так попросив користувач 30.12; він купує лише ордерами).
// Збирач (scan.mjs) стежить за кількома десятками дорогих і жвавих місць окремою смугою запитів і пише події в scan.json (сторінка) і поруч у spot.json; бот читає файл і надсилає алерти.
// Satellite віддає лише перший ордер, тож подія — це зміна між двома перевірками, підтверджена третьою
import fs from 'node:fs';
import { nk } from './black.mjs';
import { at, up, FEE } from './bid.mjs';
const MIN = 6e4, H = 36e5, esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'), r2 = v => Math.round(v * 100) / 100, f2 = v => (Math.round(v * 100) / 100).toLocaleString('ru-RU', { maximumFractionDigits: 2 }), f1 = v => f2(Math.abs(v) >= 100 ? Math.round(v) : Math.round(v * 10) / 10);
export const FALL = .03, STALE = 240, AGAIN = 1, KEEP = 360, LOW = 40, HIGH = 700; // падіння від 3%; порівнюємо з перевіркою не старішою за 4 години; повторна перевірка за хвилину; у списку — 6 годин; ціни місць
const LIVE = { c: 10, k: 4, m: 3, x: 1.5 }, MANY = { c: 12, k: 22, m: 20, x: 10 }, BN = { b: 'Black', o: 'Onyx Black' }, MKN = ['MRKT', 'Portals'];

// за якими місцями стежити: дорого й жваво, різні види ордерів, не більше чотирьох з однієї колекції. Моделі за ціною своєї колекції — те саме місце, їх пропускаємо.
// fresh — свіжі виходи (nk): там торгів найбільше, тож ідуть першими і до восьми місць
export function places(X, fresh = new Set()) {
  const own = x => { const b = x.m && X.get(nk(x.c) + '||' + x.b); return !b || x.y >= b.y * 1.08; }, v = x => x.y * Math.min(x.n, 15) * (fresh.has(nk(x.c)) ? 9 : 1);
  const n = {}, per = {}, out = new Map(); for (const [k, x] of [...X].filter(([, x]) => !x.rough && x.y >= LOW && x.y <= HIGH && x.n >= LIVE[x.k] && own(x)).sort((a, b) => v(b[1]) - v(a[1]))) { if ((n[x.k] || 0) >= MANY[x.k] || (per[x.c] || 0) >= (fresh.has(nk(x.c)) ? 8 : 4)) continue; n[x.k] = (n[x.k] || 0) + 1; per[x.c] = (per[x.c] || 0) + 1; out.set(k, x); } return out;
}
// яке місце перевірити наступним: спершу те, що щойно звільнилось (підтвердити), далі найдавніше
export function next(W, P, T, now, step, busy = () => false) { // busy — щойно не відповіло, повернемось пізніше, а смуга тим часом іде далі
  const M = now / MIN; for (const [k, z] of Object.entries(W.p)) if (M - z.at >= AGAIN && z.x && !busy(k.split('#')[0])) return { k: k.split('#')[0], x: z.x }; let r = null; for (const [k, x] of P) { if (busy(k)) continue; const a = M - (T.get(k)?.[0] ?? -1e9); if (a >= step && !(r?.a >= a)) r = { k, x, a }; } return r;
}
// Ордера на фон чи модель у найновіших колекцій на Portals не видно, там стоїть лише ордер на всю колекцію: його впізнаємо за тим, що він на чверть нижчий за сусідній маркет
// Зник ширший ордер (на всю колекцію) — він був першим одразу на кількох місцях, тож це одна подія, а не пʼять
// was, z — [хвилина, MRKT, Portals] до і після. Нуль — «не видно», а не «порожньо», тож за подію його не рахуємо
export function notice(W, k, x, was, z, M) {
  let hit = 0; for (const i of [0, 1]) {
    const id = k + '#' + i, b = z[1 + i], a = was?.[1 + i] || 0, e = W.l.find(v => v.id === id && !v.g), p = W.p[id]; if (!b || (x.m || x.b) && b < (z[2 - i] || 0) * .75 || b < x.y * .6) continue; if (e && b >= e.x - 1e-6) { e.g = Math.round(M); hit++; }
    if (p) { if (b > p.t * 1.004) delete W.p[id]; else if (M - p.at >= AGAIN * .9) { const r = spare(x, i, b, p.a); delete W.p[id]; if (r && !W.l.some(v => !v.g && v.c === x.c && v.i === i && v.id !== id && Math.abs(v.a / p.a - 1) < .004 && Math.abs(v.t / b - 1) < .004)) { W.l = [{ id, c: x.c, m: x.m, b: x.b, i, a: r2(p.a), t: b, x: r.x, y: r2(r.y), net: r2(r.net), p: Math.round(r.p), n: Math.round(x.n * 10) / 10, at: Math.round(M) }, ...W.l.filter(v => v.id !== id)]; hit++; } } continue; }
    if (a && !e && M - was[0] <= STALE && b <= a * (1 - FALL) && spare(x, i, b, a)) W.p[id] = { a, t: b, at: M, x };
  }
  const n = W.l.length; W.l = W.l.filter(v => M - v.at < KEEP).slice(0, 60); return hit > 0 || W.l.length < n;
}
// чи є тепер заробіток, якщо стати першим одразу над наступним ордером: від 1 TON і 2% чистими, і такі тут справді продають
export function spare(x, i, top, before) { const r = at(x, i, up(top + .01)); return r.y > 0 && r.x <= before * .985 && r.net >= 1 && r.roi >= .02 && r.p >= 5 ? r : null; }
export const shown = W => W.l.map(({ id, ...v }) => v);

// ---- бот ----
// у чат — лише найкраще: MRKT (там користувач тримає ордери; на Portals перші ордери зникають у десять разів частіше, 24 з 26 за 45 хвилин 30.12), від 50 TON,
// від 3 TON і 3% чистими, шанс від 10 зі 100 за добу, продають щодня, і не частіше ніж раз на 20 хвилин. Решта — у списку на сторінці
export const FROM = 50, ODDS = 10, NET = 3, ROI = .03, QUIET = 3 * H, REST = 20 * MIN, LATE = 8;
const nameOf = e => [e.m || e.c, e.m ? e.c : '', e.b ? BN[e.b] : ''].filter(Boolean), link = c => 'https://t.me/mrkt/app?startapp=market_' + String(c).normalize('NFKD').toLowerCase().replace(/[^a-z0-9]/g, '');
const mine = (st, e) => Math.max(0, ...(st.o || []).filter(o => nk(o.c) === nk(e.c) && nk(o.m) === nk(e.m) && nk(o.b) === nk(e.b ? BN[e.b] : '') && o.mk === (e.i ? 'portals' : 'mrkt')).map(o => +o.p || 0));
export function card(e, own = 0) {
  const [a, ...b] = nameOf(e); return { text: `<b>Освободилось первое место</b>\n<b>${esc(a)}</b>${b.length ? '\n' + esc(b.join(', ')) : ''}\n<blockquote>Первый ордер был <b>${f2(e.a)}</b>, теперь <b>${f2(e.t)}</b>${own ? `\nТвой ордер <b>${f2(own)}</b>` : ''}\nПродают за <b>${f1(e.y)}</b>, ${e.n >= 1 ? `${Math.round(e.n)} в день` : 'не каждый день'}\nСработает ${e.p} из 100 за сутки</blockquote>\n<b>Ставь <code>${f2(e.x)}</code> на ${MKN[e.i]}</b>, чистыми <b>+${f1(e.net)} TON</b>`,
    reply_markup: { inline_keyboard: [[{ text: `Открыть ${MKN[e.i]}`, url: e.i ? 'https://t.me/portals/market' : link(e.c) }], [{ text: 'Не присылать такие', callback_data: 'r:f:0' }]] } };
}
export const parseSpot = t => { const m = /^\/?(?:места|место|освободилось|звільнилось)(?:\s+(вкл|выкл|викл|увімк|вимк|on|off)\S*)?$/i.exec(String(t || '').trim()); return m ? /^(вкл|увімк|on)/i.test(m[1] || '') ? 'on' : m[1] ? 'off' : 'l' : null; };
export const setSpot = (st, on) => { (st.sf ||= {}).off = on ? 0 : 1; };
export function spotView(st, now = Date.now()) { const u = st.sf || {}, n = Object.values(u.a || {}).filter(t => now - t < 24 * H).length; return { text: '<b>Освободилось</b>\n' + (u.off ? 'Алерты выключены.' : `Напишу, когда на MRKT на дорогом месте от ${FROM} TON исчезнет первый ордер и встать первым станет дешевле.`) + (n ? `\nЗа сутки прислал: ${n}` : '') + '\n\nВсе места, и Portals тоже: «Инструменты», вкладка Sniper.', reply_markup: { inline_keyboard: [[{ text: u.off ? 'Включить' : 'Выключить', callback_data: 'r:f:' + (u.off ? 1 : 0) }]] } }; }
// кому надіслати: свіже, ще не зайняте, про це місце давно не писали, і мій ордер там не перший
export function due(st, L, now) { const u = st.sf || {}, M = now / MIN; return u.off || now - Math.max(0, ...Object.values(u.a || {})) < REST ? [] : L.filter(e => !e.g && !e.i && e.y >= FROM && e.p >= ODDS && e.n >= 1 && e.net >= NET && e.net >= e.x * ROI && M - e.at <= LATE && now - (u.a?.[[nk(e.c), nk(e.m), e.b, e.i].join('|')] || 0) >= QUIET && mine(st, e) < e.t - 1e-6).sort((a, b) => b.net * b.p - a.net * a.p).slice(0, 1); }
export async function spots(C, { file, send, store, on = () => true, clock = Date.now, pause = 5000, read = f => fs.readFileSync(f, 'utf8'), stat = f => fs.statSync(f).mtimeMs }) {
  const sleep = ms => new Promise(r => setTimeout(r, ms)); let was = 0;
  while (on()) { try { let m = 0; try { m = stat(file); } catch (e) {} if (m && m !== was) { const L = JSON.parse(read(file)); was = m; for (const e of due(C.st, L, clock())) { if (!await send(card(e, mine(C.st, e)))) continue; const u = C.st.sf ||= {}, a = u.a ||= {}; a[[nk(e.c), nk(e.m), e.b, e.i].join('|')] = clock(); for (const k in a) if (clock() - a[k] > 24 * H) delete a[k]; store(); console.log('місце звільнилось: алерт'); } } } catch (e) { console.log('місце звільнилось: помилка', e.message); } await sleep(pause); }
}
export { FEE };
