// Пампи: колекцію раптом почали купувати, і ціна вже пішла вгору. Дивимось на всі колекції від 20 TON — у дешевших +10% зʼїдають комісія й перенесення.
// Продажі — POST history/all-collections, раз на хвилину лише нові (27.12, ніч: ~32 на хвилину, тобто 2 сторінки; свіжі за 20 секунд). market.json для цього запізнюється до 20 хвилин.
// Правило: за 20, 30 або 60 хвилин купили щонайменше 25 різних подарунків і в 6 разів більше звичайного, ціна вища за попередні 6 годин на 3–15%. Понад 15% — це майже завжди партія дорогих моделей, а не ріст колекції.
// Перевірка на тижні продажів 20–27.12 (шість варіантів порогів, цей дав найменше зайвого): 12 алертів, обидва пампи Voodoo Doll спіймані в перші 20–30 хвилин; через добу ціна була вища ніж на 2% у 7 випадках із 10, через 3 години — у 4 з 11. Тиждень один, тож це не гарантія.
import { nk } from './black.mjs';
import { usual, lots, level, orders, topLine, mrkt } from './mkt.mjs';
const MIN = 6e4, H = 36e5, esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'), f = v => (Math.abs(v) >= 100 ? Math.round(v) : Math.round(v * 10) / 10).toLocaleString('ru-RU'), q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor((s.length - 1) * p)]; };
export const WIN = [20, 30, 60], TIMES = 6, LEAST = 25, UP = .03, TOP = .15, FLOOR = 20, QUIET = 6 * H, PAGES = 15, FIRST = 40; // FIRST — після перезапуску дочитуємо минуле: 40 сторінок це ~20 хвилин продажів і ~25 секунд, інакше 20 хвилин нічого б не бачили
const day = t => new Intl.DateTimeFormat('ru-RU', { timeZone: 'Europe/Kyiv', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(t));

// нові продажі всіх колекцій. F.s — [час, ключ, ціна, подарунок] за годину, F.from — з якого часу знаємо всі
export async function pull(F, post, now, pages = PAGES, begin = FIRST) {
  F.s ||= new Map(); let cur = null, old = false, ok = false, low = now; const first = !F.from;
  for (let i = 0; i < (first ? begin : pages) && !old; i++) {
    const r = await post('history/all-collections', { sortBy: 'date', pageSize: 20, ...(cur ? { cursor: cur } : {}) }), L = r?.content; if (!Array.isArray(L)) break; ok = true;
    for (const x of L) { const t = Date.parse(x.soldAt), id = x.slug + ':' + x.soldAt; if (!(t > 0)) continue; if (F.s.has(id) || t < now - H) { old = true; continue; } low = Math.min(low, t); F.s.set(id, /^(mrkt|portals)$/.test(x.market) && x.kind !== 'lucky_buy' && x.gamble !== true && +x.normalizedPrice > 0 ? [t, nk(x.collectionName), +x.normalizedPrice, x.slug, x.collectionName] : [t]); }
    cur = r.nextCursor; if (!cur) break;
  }
  if (ok && old && first) F.from = now - H; else if (ok && !old) F.from = low; // до вже баченого не дійшли: старіше за low знаємо не все
  for (const [id, x] of F.s) if (now - x[0] > H) F.s.delete(id); return ok;
}
// ціна колекції до сплеску: нижня чверть продажів за 6 годин. Продажі від 20 TON — з market.json
export function before(D, i, t0) { const a = D.s.filter(x => x[2] === i && x[1] < 2 && x[0] * MIN < t0 && x[0] * MIN >= t0 - 6 * H).map(x => x[4]); return a.length >= 5 ? q(a, .25) : 0; }
export function floorOf(D, i) { const v = Object.values(D.h || {}).map(h => h[i]).filter(Boolean).map(a => Math.min(...[a[0] && a[2], a[3] && a[5]].filter(x => x > 0))).filter(isFinite); return v.length ? q(v, .5) : 0; }
// усі пампи просто зараз
export function find(F, D, now) {
  const G = {}; for (const x of F.s?.values() || []) if (x[1]) (G[x[1]] ||= []).push(x); const out = []; if (!D?.cols || !F.from) return out;
  for (const [k, a] of Object.entries(G)) {
    if (new Set(a.map(x => x[3])).size < LEAST) continue; const i = D.cols.findIndex(c => nk(c) === k), use = i >= 0 ? usual(D, D.cols[i]) : 0; if (use < .3 || floorOf(D, i) < FLOOR) continue;
    for (const w of WIN) { const t0 = now - w * MIN; if (F.from > t0 + MIN) break; const L = a.filter(x => x[0] >= t0), n = new Set(L.map(x => x[3])).size; if (n < LEAST || n < TIMES * use * w / 60) continue;
      const r = L.filter(x => now - x[0] <= 15 * MIN), p = q((r.length >= 4 ? r : L).map(x => x[2]), .25), was = before(D, i, t0), d = was ? p / was - 1 : 0; if (d < UP || d > TOP) continue; out.push({ k, c: D.cols[i], n, w, use: use * w / 60, p, was }); break; }
  }
  return out.sort((x, y) => y.n / y.use - x.n / x.use);
}
export function card(x, fl, tops) {
  const t = Math.max(tops?.mrkt || 0, tops?.portals || 0), ol = topLine(tops);
  return { text: `<b>${esc(x.c)}: памп</b>\n<blockquote>Купили <b>${x.n}</b> за ${x.w} мин, обычно ${x.use < 1 ? 'меньше 1' : f(x.use)}\nЦена <b>${f(x.p)}</b>, была ${f(x.was)}${fl ? `\nЛоты от <b>${f(fl)}</b>` : ''}${ol ? '\n' + ol : ''}</blockquote>\n${t ? `Ордер поймает, только если он выше чужих: от <code>${((Math.floor(t * 100 + 1e-6) + 1) / 100).toFixed(2)}</code>\n` : ''}Гарантии нет: часть таких скачков откатывается за пару часов`,
    reply_markup: { inline_keyboard: [[{ text: 'Следить за рынком', callback_data: 'y:' + x.k }, { text: 'Открыть на MRKT', url: mrkt(x.c) }], [{ text: 'Новые лоты с оценкой', callback_data: `j:${x.k}:n` }], [{ text: 'Не присылать пампы', callback_data: 'y:_:0' }]] } };
}
export const parsePump = t => { const m = /^\/?(?:памп|пампы|пампи|pump|pumps)(?:\s+(вкл|выкл|викл|увімк|вимк|on|off)\S*)?$/i.exec(String(t || '').trim()); return m ? /^(вкл|увімк|on)/i.test(m[1] || '') ? 'on' : m[1] ? 'off' : 'l' : null; };
export const setPump = (st, on) => { (st.pm ||= {}).off = on ? 0 : 1; };
export function pumpView(st) { const u = st.pm || {}, L = (u.l || []).slice(-5).reverse(); return { text: '<b>Пампы</b>\n' + (u.off ? 'Алерты выключены.' : 'Слежу за всеми коллекциями от 20 TON. Напишу, когда покупать стали в 6 раз больше обычного и цена уже растёт.') + (L.length ? '\n\n<b>Последние</b>\n' + L.map(x => `${esc(x[1])}, ${day(x[0])}, цена была ${f(x[2])}`).join('\n') : ''), reply_markup: { inline_keyboard: [[{ text: u.off ? 'Включить' : 'Выключить', callback_data: 'y:_:' + (u.off ? 1 : 0) }]] } }; }

export async function pumps(C, { gs, send, store, on = () => true, clock = Date.now, pause = +(process.env.PUMPGAP || 60) * 1000 }) {
  const sleep = ms => new Promise(r => setTimeout(r, ms)), F = C.pf ||= {}; let bad = 0, said = 0;
  while (on()) {
    try {
      const now = clock(), u = C.st.pm ||= {};
      if (!u.off) {
        if (!await pull(F, gs.post, now)) { if (++bad % 30 === 1) console.log('памп: продажі не прийшли'); } else { bad = 0; if (!said) { said = 1; console.log('памп: дивлюсь, продажів', F.s.size); } }
        for (const x of find(F, C.M, now)) {
          const a = u.a ||= {}; if (now - (a[x.k] || 0) < QUIET || now - (C.st.mk?.[x.k]?.a?.s || 0) < QUIET) continue; const m = {}; await lots(m, x.c, gs, now, sleep); const O = await orders(C, x.k, x.c, gs, now); if (u.off || !on()) break;
          if (await send(card(x, level(m), O['']), true)) { a[x.k] = now; for (const k in a) if (now - a[k] > QUIET) delete a[k]; u.l = [...(u.l || []), [now, x.c, x.p]].slice(-10); store(); console.log('памп: алерт'); }
        }
      } else { F.from = 0; F.s?.clear(); }
    } catch (e) { console.log('памп: помилка', e.message); }
    await sleep(pause);
  }
}
