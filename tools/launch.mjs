// Новинка з крафтами: перший день торгів. Creamy Bowl, покращення вийшли 26.12.2026; 27.12 о 12:28 за Києвом покращити можна за 25 зірок, тоді й підуть основні продажі.
// Перевірка на старті Myth Mask (31.10–01.11, теж 250 тис. штук і крафти з першого дня; єдиний схожий випадок, лише продажі Portals):
// звичайні моделі за перший день після комісії дали близько нуля; ордер на чорний фон на 8% нижче чверті найдешевших продажів за 3 год ловився у половині спроб і у 74–100% давав плюс того ж дня, на 12% — завжди в плюс, але рідше.
// За 3–4 тижні чорні подешевшали на чверть, тому радимо продавати в день покупки, а опівночі замовкаємо.
import { nk } from './black.mjs';
import { parseSales, topsOf, best, body, nameOf, mineOf } from './orders.mjs';
const H = 36e5, WIN = 3 * H, DAY = 24 * H, LESS = .92, MIN = 5, GAP = 3 * H, MAX = 5, E = encodeURIComponent, CH = { mrkt: 'mrktnotification', portals: 'portals_notifications' };
const BD = { b: 'Black', o: 'Onyx Black' }, q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor((s.length - 1) * p)]; }, f = v => (Math.abs(v) >= 100 ? Math.round(v) : Math.round(v * 10) / 10).toLocaleString('ru-RU').replace('-', '−'), esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
// stop — далі ордерів не радимо: чорні маски, спіймані після 20:00, у середньому давали −1% того ж вечора і −3% наступного дня.
// min — коли покращення коштує найменше: до того ціни завищені, тож ордерів не радимо і тих продажів у ціну не беремо
// top — легендарні моделі, які виходять лише з крафту
export const NEW = { top: ['Sweet Elegance', 'Candy Dish', 'Lost Souls', 'Soot Sprites', 'Royal Peacock', 'Black Caviar'], c: 'Creamy Bowl', min: Date.parse('2026-12-27T12:28:00+02:00'), stop: Date.parse('2026-12-27T20:00:00+02:00'), till: Date.parse('2026-12-28T00:00:00+02:00') };
// за ким стежимо зараз: далі нові колекції підставляє радар (radar.mjs), а NEW лишається за Creamy Bowl — з ним працюють «Улучшения» й «Лента»
let CUR = NEW; export const use = n => { CUR = n || NEW; }, current = () => CUR;
const getPage = u => fetch(u, { signal: AbortSignal.timeout(10000) }).then(r => r.ok ? r.text() : '');

// продажі новинки з публічних каналів: останні 20 усіх і останні 20 на чорному, по кожному маркету
export async function read(c, page = getPage) {
  return (await Promise.all(Object.entries(CH).flatMap(([mk, ch]) => [c, c + ' Black'].map(async w => parseSales(await page('https://t.me/s/' + ch + '?q=' + E(w)).catch(() => '')).filter(x => nk(x.c) === nk(c) && x.p > 0 && x.t).map(x => ({ ...x, mk })))))).flat();
}
// w.s — [час, маркет, ціна, фон, номер]: чорні за 3 години і 40 останніх звичайних. Канал інколи публікує продаж двічі
export function add(w, L, now) {
  w.s ||= []; for (const x of [...L].sort((a, b) => a.t - b.t)) { const b = Object.keys(BD).find(k => nk(BD[k]) === nk(x.b)) || ''; if (!w.s.some(y => y[4] === x.slug && y[2] === x.p && Math.abs(y[0] - x.t) < 12e4)) w.s.push([x.t, x.mk, x.p, b, x.slug]); if (!w.t0 || x.t < w.t0) w.t0 = x.t;
    if (!b && x.m) { const M = (w.m ||= {})[x.m] ||= [], no = +x.slug.match(/\d+$/)?.[0], t = Math.round(x.t / 6e4); if (!M.some(y => y[2] === no && y[1] === x.p)) { M.push([t, x.p, no]); M.sort((y, z) => y[0] - z[0]); if (M.length > 10) M.shift(); } } }
  w.s.sort((a, b) => a[0] - b[0]); const reg = w.s.filter(x => !x[3]).slice(-40); w.s = [...w.s.filter(x => x[3] && x[0] > now - WIN).slice(-150), ...reg].sort((a, b) => a[0] - b[0]); return w;
}
// план такого самого вигляду, як у orders.mjs, тож кнопка «Поставил», стеження за ордером і картка колекції працюють і для новинки
export function hot(w, b, now) {
  const a = w.s.filter(x => x[3] === b && x[0] > Math.max(now - WIN, CUR.min) && x[0] <= now); if (a.length < MIN) return null; const y = q(a.map(x => x[2]), .25); if (y < 25) return null; const of = mk => a.filter(x => x[1] === mk).map(x => x[2]).sort((x, z) => x - z);
  return { c: w.c, b: BD[b], y, day: y, max: Math.floor(y * LESS * 100) / 100, calm: true, n: a.length * DAY / WIN, low: Math.min(...a.map(x => x[2])), mk: { mrkt: of('mrkt'), portals: of('portals') }, hot: true };
}
// дорогі моделі: на звичайному фоні за 6 годин продали від 4 разів і хоча б на 30% дорожче за найдешевші.
// На старті масок ордери саме на такі моделі були надто ризиковані (від −45%), а от чорні з такою моделлю йшли по 160–1000 замість звичайних 140: у 14 випадках із 18 хоча б удвічі дорожче
export function models(w, now) { const reg = w.s?.filter(x => !x[3]).map(x => x[2]) || [], fl = reg.length >= 5 ? q(reg, .1) : 0; if (!fl) return []; return Object.entries(w.m || {}).map(([m, L]) => { const a = L.filter(x => x[0] * 6e4 > Math.max(now - 6 * H, CUR.min)).map(x => x[1]); return { m, n: a.length, y: a.length >= 4 ? q(a, .25) : 0 }; }).filter(x => x.y >= fl * 1.3).sort((a, b) => b.y - a.y); }
export const rare = (w, m, now) => { const x = models(w, now).find(z => nk(z.m) === nk(m)); return x || (CUR.top.some(z => nk(z) === nk(m)) ? { m, top: true } : null); };
// рядок до картки покупки: модель дорога, тож ціна «як у всіх» для неї замала
export function hint(st, g, now = Date.now()) { const w = st.nw; if (!w?.t0 || nk(w.c) !== nk(g.c) || !g.m || over(now)) return ''; const x = rare(w, g.m, now), blk = Object.values(BD).some(z => nk(z) === nk(g.bd || g.b)); return x ? `\n\n<b>Модель ${esc(g.m)} дорогая</b>${x.top ? ', легендарная из крафта' : blk ? '' : `: такие продают от ${f(x.y)}`}\n` + (blk ? 'На чёрном такие у масок стоили обычно вдвое дороже и больше. По общей цене не отдавай' : 'По общему флору не отдавай') : ''; }
export const over = now => now > CUR.till;
const clk = now => new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Kyiv', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(now));
// одне повідомлення з ордерами: ціна в ньому оновлюється тихо, а нове зі звуком приходить лише для нового фону або коли ціна за 3 години змінилась на 8%
function order(st, w, tops, X, now) {
  const k = nk(w.c), R = Object.keys(BD).filter(b => X.P[k + '-' + b] && tops?.[b]).map(b => { const p = X.P[k + '-' + b], o = mineOf(st.o, p), s = o ? null : best(p, tops[b]); return { b, p, o, s, v: o ? -o.p : s ? s.p : 0 }; }), A = R.filter(x => x.s); if (!R.length) return null; const D = models(w, now).slice(0, 5);
  const ping = (w.n || 0) < MAX && A.some(x => !w.adv?.[x.b] || now - w.at >= GAP && Math.abs(x.s.p / w.adv[x.b] - 1) >= .08), moved = R.some(x => { const z = w.sig?.[x.b]; return z === undefined || (z > 0) !== (x.v > 0) || (z < 0) !== (x.v < 0) || Math.abs(x.v - z) > Math.abs(z) * .015; }); if (!ping && !(w.msg && moved)) return null;
  const v = { text: R.map(x => `<b>${esc(nameOf(x.p))}</b>\n` + (x.o ? `Твой ордер стоит: ${f(x.o.p)}` : x.s ? body(x.p, x.s) : 'Сейчас ставить нечего, чужие ордера слишком высоко')).join('\n\n') + (D.length ? `\n\n<b>Дорогие модели</b>, обычный фон\n${D.map(x => `${esc(x.m)} от ${f(x.y)}`).join(', ')}\nНа чёрном с такой моделью цена выше, по общей не отдавай` : '') + `\n\n<i>Цена на ${clk(now)}, обновляю сам</i>`, reply_markup: { inline_keyboard: A.map(x => [{ text: `Поставил ${BD[x.b]}: ${x.s.p.toFixed(2)}`, callback_data: `o:${k}-${x.b}:${x.s.mk === 'mrkt' ? 'm' : 'p'}:${x.s.p}` }]) } };
  return { v, ping, done: id => { w.sig = Object.fromEntries(R.map(x => [x.b, x.v])); if (!ping) return; w.msg = id; w.at = now; w.n = (w.n || 0) + 1; w.adv = { ...w.adv, ...Object.fromEntries(A.map(x => [x.b, x.s.p])) }; } };
}
// що сказати зараз. tops — { b: перші ордери, o: … }; out — разові повідомлення, card — повідомлення з ордерами, X — плани для C
export function step(st, w, tops, now) {
  const out = [], k = nk(w.c), X = { P: {}, T: {} }, reg = w.s.filter(x => !x[3]).map(x => x[2]), low = reg.length ? q(reg, .1) : 0; if (!w.t0 || over(now)) return { out, X };
  if (low) X.T[k] = { c: w.c, now: low, n: 999, wk: 0 }; const say = (v, set, back) => { set(); out.push({ v, undo: back }); };
  if (!w.a && w.s.length >= 3) { const bl = w.s.filter(x => x[3] === 'b').map(x => x[2]); say({ text: `<b>${esc(w.c)}: торги начались</b>\n` + [low ? `Обычные от <b>${f(low)}</b>` : '', bl.length ? `на чёрном от <b>${f(Math.min(...bl))}</b>` : ''].filter(Boolean).join(', ') + (now < CUR.min ? `\nПока дорого, ордера ставь после ${clk(CUR.min)}. Цену на чёрный пришлю.` : '\nЦену ордера на чёрный пришлю, когда наберётся продаж.') }, () => { w.a = 1; }, () => { w.a = 0; }); }
  const late = now >= CUR.stop; if (!late) for (const b of Object.keys(BD)) { const p = hot(w, b, now); if (p) X.P[k + '-' + b] = p; }
  const card = late ? w.msg ? { v: { text: `<b>${esc(w.c)}</b>\nНа сегодня хватит, новые ордера не ставь: чёрные уже дорогие.` }, done: () => { w.msg = 0; } } : null : order(st, w, tops, X, now);
  const G = (st.g || []).filter(g => nk(g.c) === k); if (!w.ev && G.length && late) say({ text: `<b>${esc(w.c)} лучше продать сегодня</b>\n` + G.slice(0, 6).map(g => { const b = Object.keys(BD).find(z => nk(BD[z]) === nk(g.bd || g.b)) || '', x = g.m && rare(w, g.m, now), y = x ? b ? 0 : x.y : b ? hot(w, b, now)?.y : low; return esc(g.n) + (x && !y ? `: модель ${esc(g.m)} дорогая, по общей цене не отдавай` : '') + (y ? `: такие продают от <b>${f(y)}</b>` : ''); }).join('\n') + '\n\nУ масок чёрные через неделю стоили дешевле, чем в первый день.' }, () => { w.ev = 1; }, () => { w.ev = 0; });
  return { out, X, card };
}
// плани й назва новинки поверх звичайних: свіжі дані ринку їх не стирають, а після першої доби все йде за загальними правилами
export function apply(C) { for (const m of ['P', 'T']) { if (!C[m]) continue; for (const k of C.old?.[m] || []) if (!C.X?.[m]?.[k] && (C[m][k]?.hot || m === 'T' && C[m][k]?.n === 999)) delete C[m][k]; Object.assign(C[m], C.X?.[m] || {}); } C.old = { P: Object.keys(C.X?.P || {}), T: Object.keys(C.X?.T || {}) }; }
export async function launch(C, { gs, send, edit = async () => true, del = async () => {}, store, on = () => true, page = getPage, pause = +(process.env.NEWGAP || 60) * 1000, clock = Date.now }) {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  while (on() && clock() < CUR.till) {
    let w = C.st.nw?.c === CUR.c ? C.st.nw : null;
    try {
      const L = await read(CUR.c, page), now = clock(), first = L.length && !w; if (first) w = C.st.nw = { c: CUR.c };
      if (w && !over(now)) {
        add(w, L, now); const tops = {}; for (const b of Object.keys(BD)) { const p = hot(w, b, now); if (!p) continue; const t = await topsOf(p, z => gs(z, 3e4)); if (t) w.gs = 1; else if (w.gs) continue; tops[b] = t || {}; if (C.B) C.B[nk(w.c) + '-' + b] = { ...tops[b], t: now }; } // Satellite дізнається про нову колекцію не одразу: доти ордерів просто не видно
        const { out, X, card } = step(C.st, w, tops, now); C.X = X; apply(C); let n = 0; for (const x of out) if (await send(x.v)) n++; else x.undo();
        if (card?.ping) { const old = w.msg, id = await send(card.v); if (id) { card.done(id); n++; if (old) await del(old); } } else if (card && await edit(w.msg, card.v)) card.done();
        if (n) console.log('новинка: повідомлень', n); if (out.length || card || first) store(); // самі продажі збережуться разом із рештою стану
      }
    } catch (e) { console.log('новинка: помилка', e.message); }
    await sleep(w ? pause : pause * 2);
  }
  if (clock() >= CUR.till) { C.X = null; apply(C); }
}
