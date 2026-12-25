// Поради по подарунках користувача («мои») і що купити на суму («баланс 130»). Дані особисті: у журнал нічого звідси не пишемо.
// Чого тут немає: прогнозу ціни. Перевірка на 50 днях історії: після падіння чи росту ціна далі рухалась однаково, тож «почекай» — лише коли продаж зараз дав би мінус.
import { nk, isBlack, lotLink } from './black.mjs';
import { refAt } from './deals-ref.mjs';
const DAY = 1440, FEE = .02, E = encodeURIComponent, med = a => { const s = [...a].sort((x, y) => x - y), n = s.length; return n % 2 ? s[n >> 1] : (s[n / 2 - 1] + s[n / 2]) / 2; };
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'), f = v => (Math.abs(v) >= 100 ? Math.round(v) : Math.round(v * 10) / 10).toLocaleString('ru-RU').replace('-', '−'), sg = v => (Math.round(v * 10) > 0 ? '+' : '') + f(v);
const days = n => n + ' ' + (n % 10 === 1 && n % 100 !== 11 ? 'день' : n % 10 > 1 && n % 10 < 5 && (n % 100 < 12 || n % 100 > 14) ? 'дня' : 'дней'), MKN = { mrkt: 'MRKT', portals: 'Portals' };
export const slugOf = g => { if (g.slug) return g.slug; const m = String(g.n).match(/#\s*(\d+)/); return m ? g.c.replace(/[^A-Za-z0-9]/g, '') + '-' + m[1] : ''; };
// продажі такого самого: колекція + модель, на чорному — ще й фон. Звичайна ціна і скільки купують за добу
export function usual(D, g) {
  const end = D.s.reduce((a, x) => Math.max(a, x[0]), 0), c = nk(g.c), m = nk(g.m || ''), blk = isBlack(g.bd || g.b || ''), b = nk(g.bd || g.b || ''); if (!m) return null;
  const a = D.s.filter(x => nk(D.cols[x[2]]) === c && nk(D.mods[x[3]]) === m && (blk ? nk(D.bds[x[5]]) === b : !isBlack(D.bds[x[5]]))).map(x => [x[0], x[4]]).sort((x, y) => x[0] - y[0]);
  const r = refAt(a, end + 1, { days: 7, minN: 3 }); return r && { p: r.p, day: a.filter(x => x[0] > end - 7 * DAY).length / 7 };
}
// порада: r — звичайна ціна, next — найдешевший такий самий лот, order — найкращий ордер, held — скільки днів тримає (null — невідомо)
export function advice(g, r, next, order, held) {
  if (!r) return { k: 'none' }; const net = p => p * (1 - FEE) - g.buy, ask = Math.max(r.p * .93, Math.min(r.p, next > 0 ? next * .995 : Infinity)), per = Math.max(1, Math.round(1 / r.day)), min = Math.max(1, g.buy * .03);
  if (order > 0 && net(order) >= min && order >= ask * .97) return { k: 'order', p: order, net: net(order) };
  const stuck = held != null && held >= Math.max(4, per * 3); if (stuck) { const p = ask * .97; return { k: 'stuck', p, net: net(p), held, per }; }
  return net(ask) >= min ? { k: 'sell', p: ask, net: net(ask) } : { k: 'wait', p: ask, net: net(ask) };
}
const line = (g, a) => `<b>${esc(g.n)}</b>\n` + (a.k === 'none' ? 'Мало продаж, цену не посчитать'
  : a.k === 'order' ? `Продай сразу в ордер за <b>${f(a.p)}</b>: <b>${sg(a.net)} TON</b>`
  : a.k === 'sell' ? `Продавай за <b>${f(a.p)}</b>: <b>${sg(a.net)} TON</b>`
  : a.k === 'stuck' ? `Завис: у тебя ${days(a.held)}, а такие покупают ${a.per > 1 ? 'раз в ' + days(a.per) : 'каждый день'}\nБыстро продать можно за <b>${f(a.p)}</b>: <b>${sg(a.net)} TON</b>`
  : `Пока подожди: сейчас за ${f(a.p)} выйдет ${sg(a.net)} TON`);
const RANK = { order: 0, sell: 1, stuck: 2, wait: 3, none: 4 };
// all — показати всі (команда «мои»); інакше лише ті, з якими треба щось зробити
export function mineText(L, all) { const S = L.filter(x => all || RANK[x.a.k] < 3).sort((x, y) => RANK[x.a.k] - RANK[y.a.k] || y.a.net - x.a.net); return S.length ? '<b>Твои подарки</b>\n\n' + S.slice(0, 15).map(x => line(x.g, x.a)).join('\n\n') : all ? 'Не вижу твоих подарков. Пришли «купил» и ссылку на подарок.' : null; }
const near = (mk, r) => (Array.isArray(r) ? r : []).map(x => ({ ...x, market: x.market || mk, p: +x.normalizedPrice })).filter(x => x.p > 0);
export async function checkMine(gs, D, G, api, now = Date.now(), late = () => false) {
  const L = [], memo = {}; for (const g of G) {
    if (late()) break; const slug = slugOf(g); g.at ||= now;
    if (!g.m && slug) { const j = await gs('gift/by-slug/' + E(slug)); if (j?.modelName) { g.m = j.modelName; g.bd = j.backdropName || ''; } }
    const r = usual(D, g); let next = 0, order = 0;
    if (r) { const blk = isBlack(g.bd || g.b || ''), b = g.bd || g.b || '', k = [g.c, g.m, blk ? b : ''].join('|');
      memo[k] ||= await (async () => { const lots = []; let ok = true; for (const mk of ['portals', 'mrkt']) { const q = await gs(`search/${mk}/${api(g.c)}?models=${E(g.m)}${blk ? '&backdrops=' + E(b) : ''}`); if (!Array.isArray(q)) ok = false; lots.push(...near(mk, q).filter(x => nk(x.modelName) === nk(g.m) && (blk ? nk(x.backdropName) === nk(b) : !isBlack(x.backdropName)))); }
        const o = await gs(`history/orders?collection=${api(g.c)}&model=${E(g.m)}${blk ? '&backdrop=' + E(b) : ''}`); return { lots: ok ? lots : [], o: near('', o).filter(z => !(z.symbols || []).length && (blk || !(z.backdrops || []).length)).reduce((a, z) => Math.max(a, z.p), 0) }; })();
      next = memo[k].lots.filter(x => String(x.slug).toLowerCase() !== slug.toLowerCase()).reduce((a, x) => Math.min(a, x.p), Infinity); if (next === Infinity) next = 0; order = memo[k].o; }
    L.push({ g, a: advice(g, r, next, order, Math.floor((now - (g.d || g.at)) / 864e5)) });
  } return L;
}
export const parseMine = t => /^\/?(?:мои|мої|мои подарки|мої подарунки|moi)(?:@\w+)?$/i.test(String(t || '').trim());
export function parseBal(t) { const m = /^\/?(?:баланс|balance|bal)(?:@\w+)?[\s_:]*(\d{1,6}(?:[.,]\d+)?)?(?:\s*(?:ton|тон))?$/i.exec(String(t || '').trim()); return m ? { b: m[1] ? parseFloat(m[1].replace(',', '.')) : 0 } : null; }
// L — колекції з rank() з найкращими ордерами (entry.mjs); lot(c) — найдешевший лот колекції зараз або null
export async function balText(b, L, sellOf, lot) {
  if (!(b > 0)) return 'Напиши сумму, например «баланс 130».';
  const A = L.filter(x => x.hi <= b).map(x => ({ x, pr: sellOf(x) * (1 - FEE) - x.hi })).filter(z => z.pr >= 1).map(z => ({ ...z, k: Math.min(3, Math.floor(b / z.x.hi)) })).sort((a, c) => c.pr * c.k - a.pr * a.k).slice(0, 3);
  if (!A.length) return `<b>На ${f(b)} TON</b>\n\nСейчас подходящего нет, лучше подождать.`; const o = [], lots = await Promise.all(A.map(z => lot(z.x.c)));
  for (const [i, { x, pr, k }] of A.entries()) { const l = lots[i], ok = l && l.p <= x.hi, u = ok && lotLink(l); o.push(`<b>${esc(x.c)}</b>\nКупи до <b>${f(x.hi)}</b>, продай ${x.o?.p > x.now ? `в ордер за <b>${f(x.o.p)}</b> (${MKN[String(x.o.mk).toLowerCase()] || esc(x.o.mk)})` : `за <b>${f(x.now)}</b>`}\nЗаработок: от <b>${f(pr)} TON</b>${k > 1 ? `, хватит на ${k} шт` : ''}\n${ok ? `Есть лот за <b>${u ? `<a href="${esc(u)}">${f(l.p)}</a>` : f(l.p)}</b>` : l ? `Сейчас самый дешёвый ${f(l.p)}, подожди лот дешевле` : 'Лоты проверить не удалось'}`); }
  return `<b>На ${f(b)} TON</b>\n\n${o.join('\n\n')}`;
}
