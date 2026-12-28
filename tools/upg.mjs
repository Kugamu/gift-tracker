// Щойно покращені подарунки на чорному (Black і Onyx Black): кому написати й скільки запропонувати. Creamy Bowl — за своїм правилом ціни (level), решта — за загальними планами.
// Нові подарунки Satellite дописує в кінець списку gift/list/all-collections за секунди після покращення (28.12: найновіший номер був там через 0,1 хв), тож досить дивитись кінець списку кожного фону.
// Темп: у перший день масок на Black було ~1700 покращень, у пік 378 за годину; Creamy Bowl 28.12 — 6–18 за годину. Тому шлемо найкращий за останні хвилини, а не всі:
// чат не засмічується, а за десятки повідомлень незнайомим Telegram обмежує акаунт. Бот сам людям нічого не пише.
// Про власника й кнопки до нього — owner.mjs. ownerType «hidden» у Satellite — це «відоме лише імʼя», а не «профіль сховано»: чи можна натиснути на власника, видно тільки в картці. Тому є кнопка «Другой подарок».
// Колекції користувач обирає на сторінці upg.html (кнопка «Улучшения»): u.c — ключі вибраних, порожньо — усі; u.g — легендарні крафти (legend.mjs).
// see.tg для пошуку власника не використовуємо (27.12): бота @seetgbot більше немає, а скуповування нижче флору їхні правила вважають скамом і банять. Кнопку на @PriceNFTbot користувач відхилив.
import { nk } from './black.mjs';
import { NEW, rare } from './launch.mjs';
import { blackPrice } from './mine.mjs';
import { topsOf } from './orders.mjs';
import { crafts } from './legend.mjs';
import { deal, esc, f, getPage, hello, holder, HOW, idOf, link, reach, who } from './owner.mjs';
export { hello };
const E = encodeURIComponent, MIN = 6e4, H = 36e5, BD = ['Black', 'Onyx Black'], SIZE = 100, q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor((s.length - 1) * p)]; };
export const GAP = 10 * MIN, HOTGAP = 2 * MIN, FRESH = 15 * MIN, KEEP = 3 * H;
const born = x => parseInt(String(x._id).slice(0, 8), 16) * 1000, isNew = c => nk(c) === nk(NEW.c);
export const ago = ms => { const m = Math.max(0, Math.round(ms / MIN)); return m < 1 ? 'только что' : m < 60 ? m + ' мин назад' : Math.floor(m / 60) + ' ч назад'; };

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
  const L = out.map(x => ({ slug: x.slug, c: x.collectionName, no: x.number, m: x.modelName, b: x.backdropName, t: born(x) })).filter(x => x.slug && x.t > S.at - 2 * MIN); if (L.length) S.at = Math.max(S.at, ...L.map(x => x.t)); return L;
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
// власник: null — писати нікому (маркет, блокчейн, подарунок уже спалили або він зі скрафту: такий власник ціну знає)
const man = h => { if (h?.k !== 'man' || h.crafted) return null; const { k, ...o } = h; return o; };
export const owner = async (x, ask, page = getPage) => man(await holder(x, ask, page));
// відповідь памʼятаємо 5 хвилин у самому записі. undefined — Satellite не відповів двічі (28.12 так буває з кожним сьомим запитом): тоді не викреслюємо подарунок, а питаємо наступного разу
export const ownerOf = async (x, ask, page = getPage) => { if (!x.ow || Date.now() - x.ow.t > 5 * MIN) { const h = await holder(x, ask, page) || await holder(x, ask, page); if (!h) return; x.ow = { t: Date.now(), o: man(h) }; } return x.ow.o; };
// чужий ордер на цей фон: туди подарунок можна продати одразу. Дешевший за 80% звичайної ціни — це ордер на всю колекцію, а дорога модель коштує більше за нього; таких не показуємо
async function dress(z, ask) { if (z && z.a.lv && !z.a.dear) { const T = await topsOf({ c: z.x.c, b: z.x.b }, p => ask(p, 2 * MIN)), t = Math.max(T?.mrkt || 0, T?.portals || 0); if (t >= z.a.lv * .8) z.a.top = t; } return z; }
// алерт: картка подарунка згори, далі лише те, що треба для рішення. Вода прибрана на прохання 27.12
export const card = (x, a, o, test = false) => ({
  text: `<b>${esc(x.c)} #${x.no}</b>, ${x.b}\nМодель: ${esc(x.m)}\nВладелец: ${who(o)}\n<blockquote>Предложи <b>${f(a.start)}</b>, не дороже <b>${f(a.max)}</b>\nПродают от <b>${f(a.y)}</b>${a.top ? `, ордер сейчас <b>${f(a.top)}</b>` : ''}\nПрибыль от <b>${f(a.net)} TON</b></blockquote>` + (a.dear ? a.lv ? `\nМодель дорогая: обычные на этом фоне от ${f(a.lv)}` : '\nМодель дорогая, продавай выше' : '') + (o.u ? '' : HOW) + (test ? '\n<i>Это тестовый алерт</i>' : ''),
  link_preview_options: { url: link(x.slug), prefer_large_media: true, show_above_text: true },
  reply_markup: { inline_keyboard: reach(x, a, o, [{ text: 'Другой подарок', callback_data: 'n:x' }]) },
});
// вибрані колекції; порожньо — усі
const mine = C => { const c = C.st.up?.c; return c?.length ? x => c.includes(nk(x.c)) : () => true; };
// відповідь сторінки upg.html: { u: 1, c: [назви], off }. Приходить від клієнта, тож беремо лише те, що схоже на назви
export function setUp(st, data) { let j; try { j = JSON.parse(data); } catch (e) { return null; } if (!j || j.u !== 1) return null; const u = st.up ||= {}; u.off = j.off ? 1 : 0; u.v = 1; if (j.g === 0 || j.g === 1) u.g = j.g; if (u.g === 0) delete u.lg; if (!j.off) { const L = [...new Map((Array.isArray(j.c) ? j.c : []).filter(z => typeof z === 'string' && z.length < 40 && nk(z)).slice(0, 200).map(z => [nk(z), z])).entries()]; u.c = L.map(z => z[0]); u.cn = L.slice(0, 4).map(z => z[1]); } return saved(st); }
const more = [[{ text: 'Показать свежие', callback_data: 'n:l:n' }]];
export const saved = st => { const u = st.up || {}, n = u.c?.length || 0, g = u.g !== 0; return u.off ? { text: g ? '<b>Готово</b>\nПишу только о легендарных крафтах.' : 'Алерты об улучшениях и крафтах выключены.' } : { text: '<b>Готово</b>\n' + (n ? `Слежу за: ${(u.cn || []).map(esc).join(', ')}${n > (u.cn || []).length ? ` и ещё ${n - u.cn.length}` : ''}` : 'Слежу за всеми коллекциями') + '. Напишу, когда прибыль будет от 5 TON.\n' + (g ? 'О каждом легендарном крафте тоже напишу.' : 'О легендарных крафтах не пишу.'), reply_markup: { inline_keyboard: more } }; };
// список на запит: до 5 найсвіжіших, де є кому писати
export async function listUp(C, ask, now = Date.now(), page = getPage) {
  const sw = [{ text: 'Обновить', callback_data: 'n:l' }], off = C.st.up?.off, ok = mine(C), U = Object.values(C.U || {}).filter(x => now - x.t < H && ok(x)), A = U.map(x => ({ x, a: offer(C, x, now) })).filter(z => z.a).sort((p, q) => q.a.dear - p.a.dear || q.x.t - p.x.t).slice(0, 7);
  const R = (await Promise.all(A.map(async z => ({ ...z, o: await ownerOf(z.x, ask, page) })))).filter(z => z.o).sort((p, q) => !!q.o.u - !!p.o.u || !!q.o.id - !!p.o.id).slice(0, 5), wait = now < NEW.min && U.some(z => isNew(z.c));
  if (!R.length) return { text: `<b>Свежие на чёрном</b>\nЗа последний час выгодных нет.${wait ? ` По ${NEW.c} цену покажу после 12:28.` : ''}\n${off ? 'Алерты выключены, включить можно кнопкой «Улучшения».' : 'Появится, напишу сам.'}`, reply_markup: { inline_keyboard: [sw] } };
  const K = R.map((z, i) => z.o.u ? { text: `Написать ${i + 1}`, url: `https://t.me/${z.o.u}?text=${E(hello(z.x, z.a, z.o))}` } : { text: `Текст ${i + 1}`, copy_text: { text: hello(z.x, z.a, z.o).slice(0, 256) } });
  return { text: '<b>Свежие на чёрном</b>\n\n' + R.map((z, i) => `${i + 1}. <a href="${link(z.x.slug)}">${esc(z.x.c)} #${z.x.no}</a>, ${z.x.b}\nВладелец: ${who(z.o)}, ${ago(now - z.x.t)}\nПредложи <b>${f(z.a.start)}</b>, прибыль от <b>${f(z.a.net)}</b>`).join('\n\n'), reply_markup: { inline_keyboard: [K.slice(0, 3), K.slice(3), sw].filter(r => r.length) } };
}
export const parseUp = t => { if (/^\/?(?:тест|test)$/i.test(String(t || '').trim())) return 't'; const m = /^\/?(?:улучшения|улучшение|улучшили|покращення|свежие|свіжі)(?:\s+(вкл|выкл|викл|on|off)\S*)?$/i.exec(String(t || '').trim()); return m ? /^(вкл|on)/i.test(m[1] || '') ? 'on' : m[1] ? 'off' : 'l' : null; };
export const toggle = (st, on) => { Object.assign(st.up ||= {}, { off: on ? 0 : 1, g: on ? 1 : 0, v: 1 }); if (!on) delete st.up.lg; }; // без списку після ввімкнення крафти починаються з чистого аркуша, а не сиплються всі пропущені
// 28.12 користувач попросив саме Creamy Bowl на чорному й легендарні крафти: один раз вмикаємо їх, навіть якщо раніше все вимкнули або вибрали інші колекції
export const adopt = u => { if (u.v) return false; const k = nk(NEW.c); u.v = 1; u.g = 1; if (u.off) Object.assign(u, { off: 0, c: [k], cn: [NEW.c] }); else if (u.c?.length && !u.c.includes(k)) { u.c = [k, ...u.c]; u.cn = [NEW.c, ...(u.cn || [])].slice(0, 4); } return true; };

// найкращий із черги: спершу дорогі моделі, далі найсвіжіші; одному власнику — раз на добу. Серед перших кількох беремо того, до кого точно можна дістатись. next — користувач просить іншого просто зараз
export async function choose(C, ask, now, page, next = false) {
  const u = C.st.up ||= {}, sent = new Set((u.s || []).map(z => z[0])), had = new Set((u.s || []).filter(z => now - z[2] < 24 * H && z[1]).map(z => z[1])), wait = next ? 1e15 : now - (u.at || 0), ok = [], ok1 = mine(C);
  const Q = Object.values(C.U || {}).filter(x => !x.no1 && ok1(x) && !sent.has(x.slug) && now - x.t < (next ? H : FRESH)).map(x => ({ x, a: offer(C, x, now) })).filter(z => z.a && wait >= (z.a.dear ? HOTGAP : GAP)).sort((p, q) => q.a.dear - p.a.dear || q.x.t - p.x.t);
  for (const z of Q.slice(0, 5)) { const o = await ownerOf(z.x, ask, page); if (o === undefined) continue; if (!o || had.has(idOf(o))) { z.x.no1 = 1; continue; } if (o.u) return { ...z, o }; ok.push({ ...z, o }); if (ok.length > 2) break; }
  return ok.find(z => z.a.dear) || ok.find(z => z.o.id) || ok[0] || null;
}
const note = (u, z, now) => { u.s = [...(u.s || []), [z.x.slug, idOf(z.o), now]].slice(-150); };
// «Другой подарок»: те саме повідомлення показує наступний
export async function another(C, ask, now = Date.now(), page = getPage) { const z = await dress(await choose(C, ask, now, page, true), ask); if (!z) return { text: '<b>Других выгодных пока нет</b>\nПоявится, напишу сам.', reply_markup: { inline_keyboard: [[{ text: 'Проверить ещё раз', callback_data: 'n:x' }]] } }; note(C.st.up, z, now); return card(z.x, z.a, z.o); }
// тестовий алерт: останній справжній подарунок на чорному, для якого є ціна. Беремо зі сторінки за кілька днів, бо вночі свіжих може не бути
export async function sample(C, ask, gs, now, page) {
  const get = p => ask(`gift/list/all-collections?backdrops=Black&pageSize=${SIZE}&page=${p}`), a = await get(0), n = +a?.page?.totalElements || 0; if (!n) return null; const P = Math.floor((n - 1) / SIZE), r = P ? await get(P) : a, q = P && r?.content?.length < 50 ? await get(P - 1) : null;
  const L = [...(q?.content || []), ...(r?.content || [])].reverse().map(x => ({ slug: x.slug, c: x.collectionName, no: x.number, m: x.modelName, b: x.backdropName, t: born(x) })); let k = 0;
  for (const x of L) { const a = offer(C, x, now); if (!a || k++ > 6) continue; const o = await ownerOf(x, gs, page); if (o) return card(x, a, o, true); } return null;
}
export async function upgrades(C, { gs, send, del = async () => {}, store, on = () => true, page = getPage, pause = +(process.env.UPGAP || 10) * 1000, clock = Date.now }) {
  const sleep = ms => new Promise(r => setTimeout(r, ms)), F = {}, list = paced(gs, sleep), due = {}, post = []; C.U ||= {}; let i = 0, bad = 0, tries = 0, asked = false, miss = 0; if (adopt(C.st.up ||= {})) store();
  while (on()) {
    try {
      const b = BD[i++ % 2], L = await fresh(F, b, list, clock()), now = clock(), u = C.st.up ||= {}; if (!L) { if (++bad % 30 === 1) console.log('улучшення: список не прийшов'); } else { bad = 0; for (const x of L) C.U[x.slug] ||= x; }
      for (const k in C.U) if (now - C.U[k].t > H) delete C.U[k]; let ch = false; const stale = z => now - z[1] > (z[2] || KEEP);
      const old = (u.m || []).filter(stale); for (const z of old) await del(z[0]); if (old.length) { u.m = u.m.filter(z => !stale(z)); ch = true; } // давні алерти прибираємо самі: подарунок уже або куплений, або виставлений
      if (!u.off) { const z = await dress(await choose(C, gs, now, page), gs); if (z && !u.off && mine(C)(z.x)) { const id = await send(card(z.x, z.a, z.o)); if (id) { u.at = now; note(u, z, now); u.m = [...(u.m || []), [id, now, ...(z.a.lv && !z.a.dear ? [H] : [])]]; ch = true; console.log('улучшення: алерт'); } else z.x.no1 = 1; } }
      if (u.g !== 0) { const r = await crafts(C, { ask: list, gs, page, now, due }); if (r) { ch = true; post.push(...(r.out || [])); console.log(`крафти: ${r.c}, легендарних ${r.n}${r.first ? ', запамʼятав' : ', нових ' + r.N.length}`); } }
      while (post.length) { const id = u.g === 0 ? -1 : await send(post[0]); if (!id && ++miss < 5) break; miss = 0; post.shift(); if (id > 0) { u.m = [...(u.m || []), [id, now, 12 * H]]; ch = true; } } // Telegram не прийняв — пробуємо ще
      if (C.again) { C.again = 0; tries = 0; u.t = 0; asked = true; } // слово «Тест» у чаті
      if (u.t !== 3 && C.st.kb >= 8 && Object.keys(C.P || {}).length && tries++ < 3) { const v = await sample(C, list, gs, now, page), id = v && await send(v); if (id) { u.t = 3; asked = false; u.m = [...(u.m || []), [id, now]]; ch = true; } else if (tries >= 3 && asked) { asked = false; await send({ text: 'Тест не получился, попробуй через пару минут.' }); } console.log('улучшення: тестовий алерт', id ? 'надіслано' : 'не вийшов'); }
      if (ch) store();
    } catch (e) { console.log('улучшення: помилка', e.message); }
    await sleep(pause);
  }
}
