// Поради по подарунках користувача («мои») і що купити на суму («баланс 130»). Дані особисті: у журнал нічого звідси не пишемо.
// Чого тут немає: прогнозу ціни. Перевірка на 50 днях історії: після падіння чи росту ціна далі рухалась однаково, тож «почекай» — лише коли продаж зараз дав би мінус.
import { nk, isBlack, lotLink } from './black.mjs';
import { refAt } from './deals-ref.mjs';
const DAY = 1440, FEE = .02, E = encodeURIComponent, med = a => { const s = [...a].sort((x, y) => x - y), n = s.length; return n % 2 ? s[n >> 1] : (s[n / 2 - 1] + s[n / 2]) / 2; };
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'), f = v => (Math.abs(v) >= 100 ? Math.round(v) : Math.round(v * 10) / 10).toLocaleString('ru-RU').replace('-', '−'), sg = v => (Math.round(v * 10) > 0 ? '+' : '') + f(v);
const days = n => n + ' ' + (n % 10 === 1 && n % 100 !== 11 ? 'день' : n % 10 > 1 && n % 10 < 5 && (n % 100 < 12 || n % 100 > 14) ? 'дня' : 'дней'), MKN = { mrkt: 'MRKT', portals: 'Portals' };
export const slugOf = g => { if (g.slug) return g.slug; const m = String(g.n).match(/#\s*(\d+)/); return m ? g.c.replace(/[^A-Za-z0-9]/g, '') + '-' + m[1] : ''; };
// Чорний фон: рівень цього фону в колекції зараз × надбавка моделі за 7 днів (що менше продажів моделі, то ближче до рівня).
// Перевірка 25.12 на 5 тижнях і 36 фонах: до 10% від справжнього продажу 75–83% замість 66–75%, і вже не занижує на 4–5%. Історія довша за 7 днів точності не додає. На звичайних фонах така формула не краща.
// n — скільки таких самих продали за тиждень; менше трьох — ціна приблизна (rough): близько 6 з 10 у межах 10%.
// Моделі не продавали на чорному, а на звичайних фонах вона дорожча на 15%+ — тут рівень фону промахується у 7–9 випадках з 10, тож ціни не даємо
// sell — радимо, за скільки продати, а не чи купувати. Для дорогої моделі (продавали від 1,4 рівня) формула вище занижує: наступний продаж виходив дорожчим на 16–20% (253 випадки за 21–28.12), а там,
// де модель дорога й на звичайних фонах, — у півтора раза. Середина трьох останніх продажів вгадує майже без зсуву: у межах 20% — 64–69% випадків замість 46–48%.
// Один-єдиний продаж, не підтверджений звичайними фонами, може бути випадковим: беремо середнє між двома формулами. Для купівлі лишаємо обережну
const DEAR = 1.15, TOP = 1.4;
export function blackPrice(D, g, end, sell = false) {
  const c = nk(g.c), m = nk(g.m || ''), b = nk(g.bd || g.b || ''), W = D.s.filter(x => x[0] > end - 7 * DAY && nk(D.cols[x[2]]) === c), a = W.filter(x => nk(D.bds[x[5]]) === b).sort((x, y) => x[0] - y[0]), own = a.filter(x => nk(D.mods[x[3]]) === m), n = own.length; if (a.length < 5) return null;
  const level = (t, back, fwd) => { let z = []; for (const w of [1, 2, 4, 7]) { z = a.filter(x => x[0] >= t - back * w && x[0] <= t + fwd * w); if (z.length >= 8) break; } return med(z.map(x => x[4])); }, now = level(end, DAY, 0);
  if (!n) { const r = W.filter(x => !isBlack(D.bds[x[5]])), k = r.filter(x => nk(D.mods[x[3]]) === m); if (r.length >= 20 && k.length >= 2 && med(k.map(x => x[4])) > med(r.map(x => x[4])) * DEAR) return null; }
  const R = own.slice(-15).map(x => x[4] / level(x[0], DAY / 2, DAY / 2)), v = R.map(Math.log); let p = n ? now * Math.exp(med(v) * v.length / (v.length + 1)) : now;
  if (sell && n && med(R) >= TOP) { const raw = Math.min(now * med(R.slice(-3)), med(own.slice(-3).map(x => x[4]))), r = W.filter(x => !isBlack(D.bds[x[5]])).map(x => x[4]), k = W.filter(x => !isBlack(D.bds[x[5]]) && nk(D.mods[x[3]]) === m).map(x => x[4]); p = Math.max(p, n > 1 || r.length >= 20 && k.length >= 2 && med(k) > med(r) * 1.3 ? raw : Math.sqrt(raw * p)); }
  return { p: Math.round(p * 100) / 100, day: n / 7, n, rough: n < 3 };
}
// продажі такого самого: колекція + модель, на чорному — ще й фон. Звичайна ціна і скільки купують за добу
export function usual(D, g, sell = false) {
  const end = D.s.reduce((a, x) => Math.max(a, x[0]), 0), c = nk(g.c), m = nk(g.m || ''), blk = isBlack(g.bd || g.b || ''); if (!m) return null; if (blk) return blackPrice(D, g, end, sell);
  const W = D.s.filter(x => nk(D.cols[x[2]]) === c && !isBlack(D.bds[x[5]])), a = W.filter(x => nk(D.mods[x[3]]) === m).map(x => [x[0], x[4]]).sort((x, y) => x[0] - y[0]);
  const r = refAt(a, end + 1, { days: 7, minN: 3 }); return r && { p: r.p, day: a.filter(x => x[0] > end - 7 * DAY).length / 7, ...(r.n >= 4 && r.p >= med(W.map(x => x[4])) * 1.25 ? { rich: 1 } : {}) }; // rich — дорога модель: на 10% дорожче протягом 2 діб купували у 75% випадків (bought.mjs)
}
// для «Цель» і підсумку тижня: приблизну ціну не беремо, тоді рахуємо за ціною покупки
export const sure = D => g => { const r = D && usual(D, g, true); return r && !r.rough ? r.p : 0; };
// порада: r — звичайна ціна, next — найдешевший такий самий лот, order — найкращий ордер, held — скільки днів тримає (null — невідомо)
export function advice(g, r, next, order, held) {
  if (!r) return { k: 'none' }; const net = p => p * (1 - FEE) - g.buy, ask = Math.max(r.p * .93, Math.min(r.p, next > 0 ? next * .995 : Infinity)), per = Math.max(1, Math.round(1 / r.day)), min = Math.max(1, g.buy * .03);
  if (r.rough) return { k: 'rough', p: ask, net: net(ask), n: r.n, ...(next > ask * DEAR ? { lot: next } : {}) }; // за приблизною ціною нічого не радимо, лише показуємо
  if (order > 0 && net(order) >= min && order >= ask * .97) return { k: 'order', p: order, net: net(order) };
  const stuck = held != null && held >= Math.max(3, per * 3); if (stuck) { const p = ask * .97; return { k: 'stuck', p, net: net(p), held, per, ...(order > 0 ? { o: order, on: net(order) } : {}) }; }
  const hi = r.rich ? Math.max(ask, Math.min(r.p * 1.1, next > 0 ? next * .995 : Infinity)) : ask; return net(hi) >= min ? { k: 'sell', p: hi, net: net(hi), ...(hi > ask * 1.02 ? { two: 1 } : {}) } : { k: 'wait', p: ask, net: net(ask) };
}
const line = (g, a) => `<b>${esc(g.n)}</b>\n` + (a.k === 'none' ? 'Мало продаж, цену не посчитать'
  : a.k === 'rough' ? `Примерно <b>${f(a.p)}</b>: <b>${sg(a.net)} TON</b>\n<i>${a.n ? `Неточно: за неделю таких продали всего ${a.n}` : 'Неточно: таких за неделю не продавали, считал по этому фону'}</i>${a.lot ? `\nСамый дешёвый такой же сейчас ${f(a.lot)}` : ''}`
  : a.k === 'order' ? `Продай сразу в ордер за <b>${f(a.p)}</b>: <b>${sg(a.net)} TON</b>`
  : a.k === 'sell' ? `Продавай за <b>${f(a.p)}</b>: <b>${sg(a.net)} TON</b>${a.two ? '\n<i>За 2 дня это получается в 7 случаях из 10</i>' : ''}`
  : a.k === 'stuck' ? `Завис: у тебя ${days(a.held)}, а такие покупают ${a.per > 1 ? 'раз в ' + days(a.per) : 'каждый день'}\n${a.o >= a.p * .97 ? '' : `Снизь до <b>${f(a.p)}</b>: <b>${sg(a.net)} TON</b>${a.o ? '\n' : ''}`}${a.o ? `${a.o >= a.p * .97 ? 'Лучше сразу отдай' : 'Или сразу отдай'} в ордер за <b>${f(a.o)}</b>: <b>${sg(a.on)} TON</b>` : ''}`
  : `Пока подожди: сейчас за ${f(a.p)} выйдет ${sg(a.net)} TON`);
const RANK = { order: 0, sell: 1, stuck: 2, wait: 3, rough: 4, none: 5 };
// all — показати всі (команда «мои»); інакше лише ті, з якими треба щось зробити
export function mineText(L, all) { const S = L.filter(x => all || RANK[x.a.k] < 3).sort((x, y) => RANK[x.a.k] - RANK[y.a.k] || y.a.net - x.a.net); return S.length ? '<b>Твои подарки</b>\n\n' + S.slice(0, 15).map(x => line(x.g, x.a) + (x.mv ? '\n' + x.mv : '')).join('\n\n') : all ? 'Не вижу твоих подарков. Пришли «купил» и ссылку на подарок.' : null; }
const near = (mk, r) => (Array.isArray(r) ? r : []).map(x => ({ ...x, market: x.market || mk, p: +x.normalizedPrice })).filter(x => x.p > 0);
export async function checkMine(gs, D, G, api, now = Date.now(), late = () => false) {
  const L = [], memo = {}; for (const g of G) {
    if (late()) break; const slug = slugOf(g); g.at ||= now;
    if (!g.m && slug) { const j = await gs('gift/by-slug/' + E(slug)); if (j?.modelName) { g.m = j.modelName; g.bd = j.backdropName || ''; } }
    const r = usual(D, g, true); let next = 0, order = 0;
    if (r) { const blk = isBlack(g.bd || g.b || ''), b = g.bd || g.b || '', k = [g.c, g.m, blk ? b : ''].join('|');
      memo[k] ||= await (async () => { const lots = []; let ok = true; for (const mk of ['portals', 'mrkt']) { const q = await gs(`search/${mk}/${api(g.c)}?models=${E(g.m)}${blk ? '&backdrops=' + E(b) : ''}`); if (!Array.isArray(q)) ok = false; lots.push(...near(mk, q).filter(x => nk(x.modelName) === nk(g.m) && (blk ? nk(x.backdropName) === nk(b) : !isBlack(x.backdropName)))); }
        const o = await gs(`history/orders?collection=${api(g.c)}&model=${E(g.m)}${blk ? '&backdrop=' + E(b) : ''}`); return { lots: ok ? lots : [], o: near('', o).filter(z => !(z.symbols || []).length && (blk || !(z.backdrops || []).length)).reduce((a, z) => Math.max(a, z.p), 0) }; })();
      next = memo[k].lots.filter(x => String(x.slug).toLowerCase() !== slug.toLowerCase()).reduce((a, x) => Math.min(a, x.p), Infinity); if (next === Infinity) next = 0; order = memo[k].o; }
    L.push({ g, a: advice(g, r, next, order, Math.floor((now - (g.d || g.at)) / 864e5)) });
  } return L;
}
export const parseMine = t => /^\/?(?:мои|мої|мои подарки|мої подарунки|moi)(?:@\w+)?$/i.test(String(t || '').trim());
export function parseBal(t) { const m = /^\/?(?:баланс|balance|bal)(?:@\w+)?[\s_:]*(\d{1,6}(?:[.,]\d+)?)?(?:\s*(?:ton|тон))?$/i.exec(String(t || '').trim()); return m ? { b: m[1] ? parseFloat(m[1].replace(',', '.')) : 0 } : null; }
