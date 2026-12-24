// Текст сповіщення про лот (вигляд узгоджено з користувачем 20.12): ціна, флор, заробіток, ордери, покупки, такі самі лоти, швидкість продажу, подарунок.
// d: { c, m, b, p, mk, floor, lots:[{p,mk,url}], own:[{p,mk,t}], oth:[{p,mk,t,m}], orders:[{p,mk,n,mod,bd}], ref:{p,own}, h:{n,avg}, x:{crafted,mo,bd,sy,syp,day}, gold, test }
// undefined у lots/own/orders/floor — не вдалося перевірити, порожній список або null — справді немає
const FEE = 0.02, DAY = 864e5, esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export const f2 = v => (Math.round(v * 100) / 100).toLocaleString('ru-RU');
const f1 = v => (Math.round(v * 10) / 10).toLocaleString('ru-RU'), f0 = v => v >= 100 ? String(Math.round(v)) : f1(v), sg = v => (v >= 0 ? '+' : '−') + f1(Math.abs(v)); // від 100 TON — без копійок
const MN = { mrkt: 'MRKT', portals: 'Portals', telegram: 'Telegram', tonnel: 'Tonnel' }, mn = m => MN[String(m).toLowerCase()] || esc(m);
const med = a => { const s = [...a].sort((x, y) => x - y), n = s.length; return n % 2 ? s[n >> 1] : (s[n / 2 - 1] + s[n / 2]) / 2; };
const ago = (t, now) => { const m = Math.max(1, Math.round((now - t) / 6e4)); return m < 60 ? m + ' мин' : m < 1440 ? Math.round(m / 60) + ' ч' : Math.round(m / 1440) + ' дн'; };
const pc = (a, b) => { const v = Math.round((a / b - 1) * 100); return v ? (v > 0 ? '+' : '−') + Math.abs(v) + '%' : 'столько же'; };
const w = (n, a, b, c) => n % 10 === 1 && n % 100 !== 11 ? a : n % 10 > 1 && n % 10 < 5 && (n % 100 < 12 || n % 100 > 14) ? b : c;

// за скільки реально продати: звичайна ціна моделі (від 3 покупок за 14 днів: старіші ціни вже не показові), інакше — ціна, за якою бот знайшов лот; не дорожче за найдешевший такий самий
export function profit(d, now = Date.now()) {
  const rec = (d.own || []).filter(x => now - x.t < 14 * DAY).slice(0, 8), usual = rec.length >= 3 ? med(rec.map(x => x.p)) : null, base = usual ?? d.ref?.p ?? null, next = d.lots && d.lots[0], min = Math.max(1, d.p * .03), fast = !!d.orders?.[0] && d.orders[0].p * (1 - FEE) - d.p >= min; // fast — вигідно одразу віддати в ордер
  if (base == null) return { usual, sell: null, pr: null, good: fast };
  const sell = next ? Math.min(base, next.p) : base, pr = sell * (1 - FEE) - d.p;
  return { usual, sell, pr, guess: usual == null && !d.ref.own, good: fast || pr >= min, mid: pr > -min || base * (1 - FEE) - d.p >= min };
}
// позначка зверху. Средне — приблизно в нуль (±3%, від 1 TON) або вигідно за звичайною ціною, але поруч стоїть такий самий дешевий лот
export const verdict = F => F.good ? '🟢 Выгодно' : F.pr == null ? '⚪️ Мало данных' : F.mid ? '🟡 Средне' : '🔴 Невыгодно';
function speed(d, now) {
  if (!d.own) return [];
  const wk = d.own.filter(x => now - x.t < 7 * DAY), n = wk.length, cap = d.own.length >= 20 && n === d.own.length; // історія віддає не більше 20 покупок: тоді рахуємо за час, який вони покривають
  const rate = n / (cap ? Math.max(.25, (now - Math.min(...wk.map(x => x.t))) / DAY) : 7), r = Math.round(rate), per = Math.round(1 / rate), ps = wk.map(x => x.p);
  return [!n ? '<b>Медленно</b>: за неделю такую не купили ни разу' : rate >= 2 ? `<b>Быстро</b>: покупают ~${r} ${w(r, 'раз', 'раза', 'раз')} в день` : rate >= .75 ? '<b>Нормально</b>: покупают примерно раз в день' : `<b>Медленно</b>: покупают раз в ${per} ${w(per, 'день', 'дня', 'дней')}`,
    d.own.length && `Последняя покупка: <b>${ago(d.own[0].t, now)} назад</b>`,
    n > 1 && `${cap ? `В последних ${n} покупках` : 'За неделю'} платили от <b>${f0(Math.min(...ps))}</b> до <b>${f0(Math.max(...ps))}</b>`,
    !n && d.x?.day && `Все ${esc(d.c)} на ${esc(d.b)}: <b>${d.x.day}</b> ${w(d.x.day, 'покупка', 'покупки', 'покупок')} за сутки`];
}
export function card(d, now = Date.now()) {
  const F = profit(d, now), B = esc(d.b), X = d.x || {}, L = d.lots, O = d.orders, mine = d.own && d.own.length > 0, buy = (mine ? d.own : d.oth || []).slice(0, 5), NO = 'не удалось проверить';
  const block = (t, a, none) => `\n<b>${t[0]}</b>${t[1] || ''}\n` + (a && a.length ? `<blockquote>${a.join('\n')}</blockquote>` : (a ? none : NO) + '\n');
  const pp = v => v ? ` <b>${String(v).replace('.', ',')}%</b>` : '', hy = d.h && d.h.avg ? d.h.n / d.h.avg : null;
  const fast = [...speed(d, now), hy != null && `Интерес к модели: <b>${hy >= 1.1 ? 'выше среднего' : hy <= .9 ? 'ниже среднего' : 'средний'}</b>`].filter(Boolean);
  const gift = [[X.mo && 'Модель' + pp(X.mo), X.bd && 'Фон' + pp(X.bd), X.sy && 'Узор ' + esc(X.sy) + pp(X.syp)].filter(Boolean).join(' · '), X.crafted == null ? '' : X.crafted ? 'Скрафчен' : 'Не скрафчен'].filter(Boolean);
  return (d.test ? '<b>ТЕСТ, не совет покупать</b>\n' : '') + `<b>${verdict(F)}</b>\n\n<b>${f0(d.p)} TON</b> · ${mn(d.mk)}${d.gold ? ' · <b>золотая модель</b>' : ''}${d.mono != null ? ` · <b>монохром</b>, ${Math.round(d.mono) < 0 ? '−' : '+'}${Math.abs(Math.round(d.mono))}% к цене модели` : ''}${d.h && d.h.n > 0 && d.h.place <= 5 ? ` · <b>ТОП-${d.h.place} модель</b>` : ''}\n<b>${[d.c, d.m, d.b].filter(Boolean).map(esc).join(' · ')}</b>\n`
    + (d.floor ? `Флор ${B}: <b>${f0(d.floor)}</b> (лот ${pc(d.p, d.floor)})\n` : '') + (F.pr != null ? `Если продать за ${f0(F.sell)}${F.guess ? ' (цена других моделей)' : ''}: <b>${sg(F.pr)} TON</b>\n` : '')
    + block(['Ордера', O && O.length ? ' · продать сразу' : ''], O && O.slice(0, 4).map(o => `<b>${f0(o.p)}</b> · ${mn(o.mk)} · ${o.mod ? 'на эту модель' : o.bd ? 'на ' + B : 'на коллекцию'}${o.n > 1 ? ` · ${o.n} шт` : ''} · <b>${sg(o.p * (1 - FEE) - d.p)}</b>`), 'не нашёл')
    + block([mine || !d.own ? 'Покупали' : 'Покупали другие на ' + B, F.usual ? ` · обычно <b>${f0(F.usual)}</b>` : ''], d.own && buy.map(x => `<b>${f0(x.p)}</b> · ${mine || !x.m ? mn(x.mk) : esc(x.m)} · ${ago(x.t, now)}`), 'не нашёл')
    + (d.hist && d.hist.length ? block(['Этот самый подарок', (k => k > 1 ? ` · продали <b>${k}</b> ${w(k, 'раз', 'раза', 'раз')} за сутки` : '')(d.hist.filter(z => now - z.t < DAY).length)], d.hist.slice(0, 3).map(z => `<b>${f0(z.p)}</b> · ${mn(z.mk)} · ${ago(z.t, now)}`)) : '') // за скільки продавали саме цей номер
    + block(['Продают', L && L.length ? ` · ещё <b>${L.length}</b>` : ''], L && L.slice(0, 5).map(l => `<b>${l.url ? `<a href="${esc(l.url)}">${f0(l.p)}</a>` : f0(l.p)}</b> · ${mn(l.mk)} · ${pc(l.p, d.p)}`), 'других таких нет')
    + (fast.length ? block(['Быстро ли продастся'], fast) : '') + (gift.length ? block(['Подарок'], gift) : '');
}
// чи варто надсилати (24.12: «тільки вигідні»). Лише два випадки: ордер уже зараз дає плюс, або такі самі подарунки реально купують дорожче.
// null — не надсилати. MOVE — вивести подарунок на інший маркет, якщо ордер стоїть там
const MOVE = .6;
export function worth(d, now = Date.now()) {
  const own = d.own || [], usual = own.filter(x => now - x.t < 14 * DAY).slice(0, 8), wk = own.filter(x => now - x.t < 7 * DAY).length, pays = o => o.p * (1 - FEE) - d.p - (String(o.mk).toLowerCase() === String(d.mk).toLowerCase() ? 0 : MOVE);
  const o = [...(d.orders || [])].sort((a, b) => pays(b) - pays(a))[0]; if (o && pays(o) >= Math.max(1, d.p * .03)) return { sell: o.p, pr: pays(o), order: o, wk };
  if (usual.length < 3 || wk < 2 || !d.lots) return null; const sell = Math.min(med(usual.map(x => x.p)), d.lots[0]?.p ?? Infinity), pr = sell * (1 - FEE) - d.p; return pr >= Math.max(1.5, d.p * .05) ? { sell, pr, wk } : null;
}
// коротке сповіщення: що купити, за скільки продати, скільки лишиться
export function shortCard(d, W, now = Date.now()) {
  return `<b>${[d.c, d.m, d.b].filter(Boolean).map(esc).join(' · ')}</b>\nКупи за <b>${f0(d.p)}</b> (${mn(d.mk)}), продай ${W.order ? `сразу в ордер за <b>${f0(W.sell)}</b> (${mn(W.order.mk)})` : `за <b>${f0(W.sell)}</b>`}\nЗаработок: <b>${sg(W.pr)} TON</b>`
    + (W.order ? '\nПеред покупкой проверь, что ордер ещё стоит' : `\nЗа неделю купили ${W.wk >= 20 ? 'больше 20' : W.wk} ${W.wk >= 20 ? 'раз' : w(W.wk, 'раз', 'раза', 'раз')}, последний ${ago(d.own[0].t, now)} назад`);
}
