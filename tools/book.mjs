// Записник ордерів: на сторінці orders.html (кнопка «Ордера») користувач сам відмічає, що поставив: колекція, модель, фон, ціна, скільки. Бот стежить і нічого не ставить.
// Перебиті й зниклі ордери йдуть одним повідомленням, яке оновлюється само: ордерів буває багато, а чат має лишатися чистим.
// Дані особисті: у журнал — лише кількість, на сторінку — зашифрованими (app.enc).
import { nk, isBlack } from './black.mjs';
import { addOrder, keyOf, nameOf, pathOf, topOf, isMine } from './orders.mjs';
import { usual } from './mine.mjs';
import { part } from './lots.mjs';
import { see, ladder, past, below } from './near.mjs';
import { covers } from './cap.mjs';
const MIN = 6e4, GAP = 10 * MIN, WAIT = +(process.env.BWAIT || 20) * 1000, FEE = .02, SHOW = 8;
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'), f = v => (Math.abs(v) >= 100 ? Math.round(v) : Math.round(v * 10) / 10).toLocaleString('ru-RU').replace('-', '−'), f2 = v => (Math.round(v * 100) / 100).toLocaleString('ru-RU'), fx = v => (+v).toLocaleString('ru-RU', { maximumFractionDigits: 9 }), up = v => Math.ceil(v * 100 - 1e-6) / 100;
const w = (n, a, b, c) => n % 10 === 1 && n % 100 !== 11 ? a : n % 10 > 1 && n % 10 < 5 && (n % 100 < 12 || n % 100 > 14) ? b : c, ords = n => `${n} ${w(n, 'ордер', 'ордера', 'ордеров')}`;
const full = o => esc(nameOf(o)) + (o.mk === 'portals' ? ', Portals' : ''), what = o => o.m || (o.b ? 'любая модель' : 'вся коллекция'), brief = o => esc([what(o), o.b, o.mk === 'portals' ? 'Portals' : ''].filter(Boolean).join(', ')), clip = s => s.length > 24 ? s.slice(0, 23) + '…' : s;

// ---- запис зі сторінки: {o:1, n:мітка, s:{колекція:[[модель, фон, ціна, скільки, 1 — Portals, 1 — без алерту], …]}}; ціна 0 — прибрати ----
const real = (L, v) => (L || []).find(x => nk(x) === nk(v)), clean = v => String(v || '').replace(/[<>&|\n]/g, '').trim().slice(0, 40);
export function readBook(C, data, now = Date.now()) {
  let j; try { j = JSON.parse(data); } catch (e) { return null; } if (!j || j.o !== 1 || !j.s || typeof j.s !== 'object') return null;
  const st = C.st, D = C.M || {}, add = [], gone = [], al = []; let bad = 0, over = 0;
  for (const [cn, L] of Object.entries(j.s).slice(0, 130)) for (const a of (Array.isArray(L) ? L : []).slice(0, 200)) {
    const c = real(D.cols, cn) || (D.cols ? '' : clean(cn)), m = a?.[0] ? real(D.mods, a[0]) || clean(a[0]) : '', b = a?.[1] ? real(D.bds, a[1]) || clean(a[1]) : '', p = Math.round(a?.[2] * 1e9) / 1e9, q = Math.min(99, Math.max(1, Math.round(a?.[3]) || 1)), o = { c, m, b, mk: a?.[4] ? 'portals' : 'mrkt', p, q, na: a?.[5] ? 1 : 0 };
    if (!c || !(p >= 0 && p < 1e5)) { bad++; continue; } const h = (st.o || []).find(x => keyOf(x) === keyOf(o)); if (!p) { if (h) { st.o = st.o.filter(x => x !== h); gone.push(h); } continue; }
    if (h && !h.g && h.p === p && (h.q || 1) === q) { if ((h.na || 0) !== o.na) { h.na = o.na; if (h.s === 1) h.hd = 1; al.push(h); } continue; } // змінили лише алерт; про те, що вже перебито, людина знає
    const z = addOrder(st, o, now); if (z) { z.pg = 1; add.push(z); if (C.seen) delete C.seen[z.id]; } else over++;
  }
  st.on = String(j.n || '').slice(0, 20); return { add, gone, al, bad, over };
}
// перший погляд одразу після запису. Вищий ордер тут не «перебили»: людина його й так бачить, тож окремо про нього не пишемо, доки ордер не побуває першим
export function first(o, R) { const t = topOf(R, o); if (!t) return; o.top = t; if (isMine(t, o)) { o.v = 1; o.s = 0; } else if (t > o.p) o.s = 2; }
const state = o => o.g ? 'не вижу на маркете' : o.s === 1 ? `перебили: <b>${fx(o.top)}</b>` : o.s === 2 ? `выше есть ${fx(o.top)}` : o.v ? 'первый' : '';
const groups = L => { const G = {}; for (const o of L) (G[nk(o.c)] ||= []).push(o); return Object.values(G); }, line = (o, t = state(o)) => `${brief(o)}: <b>${fx(o.p)}</b>${o.q > 1 ? ` × ${o.q}` : ''}${t ? ', ' + t : ''}`, table = (L, t) => groups(L).map(a => `<b>${esc(a[0].c)}</b>\n` + a.map(o => line(o, t?.(o))).join('\n')).join('\n\n');
export async function saved(C, r, gs) {
  const st = C.st, L = r.add; await Promise.all(L.slice(0, SHOW).map(async o => { let R = await gs(pathOf(o)); if (!Array.isArray(R)) R = await gs(pathOf(o)); if (Array.isArray(R)) { first(o, R); see(o, R); (C.seen ||= {})[o.id] = Date.now(); } }));
  const sw = v => { const A = r.al.filter(o => !!o.na === v), z = v ? 'выключил' : 'включил'; return !A.length ? '' : A.length === 1 ? `Алерт ${z}: <b>${full(A[0])}</b>` : `Алерты ${z} для ${ords(A.length).replace(/ов$|а$/, 'ов')}`; };
  const t = [L.length ? `<b>Записал ${ords(L.length)}</b>\n\n` + table(L.slice(0, 30), (o => (state(o) || 'пока не вижу, проверю ещё') + (o.na ? ', без алерта' : ''))) + (L.length > 30 ? `\n\nи ещё ${L.length - 30}` : '') : '', r.gone.length ? (r.gone.length === 1 ? `Убрал: <b>${full(r.gone[0])}</b>` : `Убрал ${ords(r.gone.length)}`) : '', sw(false), sw(true), r.bad ? `Не разобрал: ${r.bad}` : '', r.over ? `Список полный, не поместилось: ${r.over}. Убери лишние и добавь снова.` : ''].filter(Boolean);
  if (L.length && !st.bh) { st.bh = 1; t.push('Слежу за ними. Напишу, если перебьют или ордер сработает.'); } return { text: t.join('\n\n') || 'Изменений нет.' };
}

// ---- порада: за скільки таке продають. Колекція й чорні фони — з плану підбору, модель — з її продажів за тиждень, і лише коли їх досить ----
export function planOf(C, o) {
  if (!o.m) return Object.values(C.P || {}).find(x => nk(x.c) === nk(o.c) && nk(x.b) === nk(isBlack(o.b) ? o.b : '')) || null;
  const P = C.M?.s && part(C.M, o.c), r = P?.s.length && usual(P, { c: o.c, m: o.m, bd: o.b }); if (!r || r.rough || r.day * 7 < 4) return null;
  return { c: o.c, b: o.b, m: o.m, y: r.p, day: r.p, max: Math.min(r.p * (1 - FEE) - .5, r.p * (1 - FEE) / 1.02) };
}

// ---- одне повідомлення про все, що змінилось ----
const over = st => (st.o || []).filter(o => o.s === 1 && !o.g && !o.na && !o.hd && !covers(st, o)), lost = st => (st.o || []).filter(o => o.g && o.v && !o.ga);
export function newsView(C) {
  const st = C.st, O = over(st), G = lost(st), n = O.length + G.length; if (!n) return null;
  const one = o => { const p = planOf(C, o), x = up(o.top + .01), d = n < 4 && below(o, st); return `<b>${full(o)}</b>\nПервый теперь <b>${fx(o.top)}</b>, у тебя ${fx(o.p)}${d ? `, ниже ${fx(d)}` : ''}` + (!p ? '' : x <= p.max ? `\nПодними до <b>${f2(x)}</b>, продашь за <b>${f(p.y)}</b>: <b>+${f(p.y * (1 - FEE) - x)} TON</b>` : p.max >= o.p + .01 ? `\nВыше <b>${f2(p.max)}</b> не поднимай: заработка не будет` : `\nВыше поднимать невыгодно: обычно продают за ${f(p.y)}`); };
  const A = O.slice(0, SHOW), B = G.slice(0, SHOW - A.length), rest = n - A.length - B.length, text = [O.length ? (O.length === 1 ? '<b>Твой ордер перебили</b>' : `<b>Перебили ${ords(O.length)}</b>`) + '\n\n' + A.map(one).join('\n\n') : '', B.length ? (G.length === 1 ? '<b>Не вижу ордер на маркете</b>' : `<b>Не вижу на маркете ${ords(G.length)}</b>`) + '\n\n' + B.map(o => `${full(o)}: ${fx(o.p)}`).join('\n') + '\n\nЕсли сработал, пришли ссылку на подарок. Если снял, убери из списка.' : '', rest > 0 ? `Ещё ${rest} смотри кнопкой «Ордера» внизу.` : ''].filter(Boolean).join('\n\n');
  const kb = [...A.map(o => { const p = planOf(C, o), x = up(o.top + .01), t = `Поднял до ${f2(x)}`; return !p || x <= p.max ? { text: n > 1 ? `${clip(o.m || o.c)}: ${t.toLowerCase()}` : t, callback_data: `u:${o.id}:${x}` } : { text: n > 1 ? `Снял: ${clip(o.m || o.c)}` : 'Снял', callback_data: 'x:' + o.id }; }), ...B.map(o => ({ text: `Убрать: ${clip(o.m || o.c)}, ${fx(o.p)}`, callback_data: 'x:' + o.id }))].map(z => [z]);
  if (n === 1 && O.length && /^u:/.test(kb[0][0].callback_data)) kb[0].push({ text: 'Снял', callback_data: 'x:' + O[0].id }); kb.push([{ text: 'Скрыть', callback_data: 'v:h' }, ...(n === 1 && O.length ? [{ text: 'Больше не писать', callback_data: 'v:' + O[0].id }] : [])]);
  return { ids: [...O, ...G].map(o => o.id), text, reply_markup: { inline_keyboard: kb } };
}
const sig = v => { let h = 5381; for (const c of v.text + JSON.stringify(v.reply_markup)) h = (h * 33 ^ c.charCodeAt(0)) >>> 0; return h.toString(36); }, msg = ({ text, reply_markup }) => ({ text, reply_markup });
export const NONE = { text: 'Перебитых ордеров сейчас нет.' };
// нове — новим повідомленням унизу (старе прибираємо), не частіше ніж раз на 10 хвилин; ціни в ньому оновлюємо тихо
export async function news(C, { send, edit, del, store }, now = Date.now()) {
  const st = C.st, v = newsView(C), b = st.ob; if (!v) { C.nw = 0; if (b) { await edit(b.id, NONE); C.st.ob = null; store(); } return; }
  const neu = v.ids.some(i => !b?.ids.includes(i)); if (!neu) C.nw = 0; else { C.nw ||= now; // чекаємо сусідні ордери, щоб написати один раз
    if (now - C.nw >= WAIT && !(b && now - b.t < GAP)) { const id = await send(msg(v)); if (!id) return; if (b) await del(b.id); C.st.ob = { id, t: now, e: now, ids: v.ids, x: sig(v) }; C.nw = 0; store(); console.log('мої ордери: змін', v.ids.length); return; } }
  if (b && sig(v) !== b.x && now - b.e > 2 * MIN) { await edit(b.id, msg(v)); b.x = sig(v); b.e = now; b.ids = b.ids.filter(i => v.ids.includes(i)); store(); }
}
// «Скрыть»: ці зміни людина вже бачила — мовчимо, доки ордер знову не стане першим
export function hide(st) { for (const o of over(st)) o.hd = 1; for (const o of lost(st)) o.ga = 1; const id = st.ob?.id || 0; st.ob = null; return id; }
// після кнопки під спільним повідомленням: показуємо решту
export function rest(C, now = Date.now()) { const v = newsView(C), b = C.st.ob; if (!v || !b) { C.st.ob = null; return null; } b.ids = b.ids.filter(i => v.ids.includes(i)); b.x = sig(v); b.e = now; return msg(v); }

// ---- список: у чат текстом і на сторінку ----
export function listBook(st) {
  const L = st.o || []; if (!L.length) return { text: 'Ордеров пока нет. Нажми «Ордера» внизу, выбери модель и фон и впиши цену: буду следить.\n\nИли напиши: ордер Loot Bag 181,5' };
  return { text: `<b>Твои ордера: ${L.length}</b>\nВсего на ${f(L.reduce((a, o) => a + o.p * (o.q || 1), 0))} TON\n\n` + table(L.slice(0, 60), o => [state(o), o.na ? 'без алерта' : ''].filter(Boolean).join(', ')) + (L.length > 60 ? `\n\nи ещё ${L.length - 60}` : '') + '\n\nДобавить и изменить: кнопка «Ордера» внизу.' };
}
// 0 — перевіряю, 1 — перший, 2 — перебили, 3 — вищий був від початку, 4 — не видно
export const code = o => o.g ? 4 : o.s === 1 ? 2 : o.s === 2 ? 3 : o.v ? 1 : 0;
// далі: 1 — без алерту, сусідні ордери [ціна, для кого, хвилина], хто був найвищим раніше [ціна, для кого, хвилина, 1 — вже немає] (near.mjs)
export const bookData = st => ({ o: (st.o || []).map(o => { const a = [o.c, o.m || '', o.b || '', o.p, o.q || 1, o.mk === 'portals' ? 'p' : '', code(o), o.top || 0, o.na || 0, ladder(o), past(o)]; while (a.length > 8 && !(a.at(-1)?.length ?? a.at(-1))) a.pop(); return a; }), on: st.on || '', ot: st.ot || 0 });
