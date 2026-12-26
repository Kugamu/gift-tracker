// Картка після покупки: наскільки вона вдала, флори обох маркетів і ціна під флор, яку можна скопіювати дотиком.
// На MRKT 2% зверху платить покупець: флор 196 він бачить уже з комісією, тож вписувати треба 196/1,02. На Portals 2% знімають із продавця.
import { nk, isBlack } from './black.mjs';
import { hint } from './launch.mjs';
import { net, span, rate } from './own.mjs';
const E = encodeURIComponent, MKN = { mrkt: 'MRKT', portals: 'Portals' }, esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const f = v => (Math.round(v * 100) / 100).toLocaleString('ru-RU').replace('-', '−'), f1 = v => (v > 0 ? '+' : '') + (Math.round(v * 10) / 10).toLocaleString('ru-RU').replace('-', '−'), down = v => Math.floor(v * 100 + 1e-6) / 100;
export const under = (mk, floor) => { const seen = floor - .01, ask = mk === 'mrkt' ? down(seen / 1.02) : down(seen); return { mk, floor, ask, get: mk === 'mrkt' ? ask : ask * .98 }; };
export const grade = pc => pc >= 8 ? 'отличная покупка' : pc >= 3 ? 'хорошая покупка' : pc >= 0 ? 'слабая, почти без заработка' : 'дорого, сейчас это минус';
// друга ціна для тих, хто готовий чекати. Перевірка на тижні, де часто продають: за 2 доби звичайна ціна доростала на 2% у 72% випадків (чорний фон на 3% — у 63%), на 5% — лише у 20%.
// Якщо не дочекався, середня втрата проти продажу одразу близько 1% (чорний — 2%). pl — план колекції з orders.mjs
export const patient = (g, pl, top, blk) => { if (!pl || pl.hot || !pl.calm || pl.low < 21.5 || pl.n < (blk ? 8 : 30)) return null; const k = blk ? 1.03 : 1.02, ask = down(top.ask * k), get = (top.mk === 'mrkt' ? ask : ask * .98) - (top.cost || 0); return { ask, get, of: blk ? 6 : 7 }; };
// перенести подарунок на інший маркет: вивід 0,6 TON і 25 зірок за передачу (так платить користувач), зірка — близько $0,015.
// Перевірка на тижні: Portals на руки дорожчий у середньому лише на 1%, а різниця тримається недовго — перенос за порогом 2% давав близько +1 TON і окупався у 70% випадків, на свіжій половині тижня у 55%.
// Тому окремих сповіщень про це немає, лише чесний підрахунок у картці та в «Мои»
export const moveCost = () => .6 + 25 * .015 / (rate() || .75);
const OTHER = { mrkt: 'portals', portals: 'mrkt' }, home = g => { const m = g.l?.mk || g.bm; return OTHER[m] ? m : ''; };
const better = (here, there, pl, to, blk) => !!pl?.mk && pl.mk[to].length >= (blk ? 8 : 20) && there - here >= Math.max(1, here * .02), rarer = (pl, from, to) => { const k = pl.mk[from].length / pl.mk[to].length; return k >= 1.2 ? `, но продают там в ${f1(k).replace('+', '')} раза реже` : ''; };
// рядок для «Мои»: F — флори { mrkt: {ключ: ціна}, portals: … }, p — за скільки радимо продати
export function moveLine(g, F, pl, p) {
  const from = home(g), to = OTHER[from], a = F?.[from]?.[nk(g.c)], b = F?.[to]?.[nk(g.c)]; if (!(a > 0 && b > 0) || isBlack(g.bd || g.b || '') || !(p <= a * 1.06)) return '';
  const u = under(to, b), here = under(from, a).get, there = u.get - moveCost(); return better(here, there, pl, to) ? `На ${MKN[to]} за <code>${u.ask.toFixed(2)}</code> получишь на <b>${f1(there - here).replace('+', '')} TON</b> больше уже с выводом${rarer(pl, from, to)}` : '';
}
// null — маркети не відповіли
export async function buyCard(gs, g, name = g.c, P = null) {
  const blk = isBlack(g.bd || g.b || ''), bd = g.bd || g.b, own = nk(g.slug || g.n), low = async (mk, p) => { const r = await gs(`search/${mk}/${E(name)}${p}`); return Array.isArray(r) ? Math.min(...r.filter(x => nk(x.slug) !== own && +x.normalizedPrice > 0 && (!blk || nk(x.backdropName) === nk(bd)) && (!p.includes('models=') || nk(x.modelName) === nk(g.m))).map(x => +x.normalizedPrice)) : Infinity; };
  const side = blk ? '?backdrops=' + E(bd) : '', md = g.m ? (side ? side + '&' : '?') + 'models=' + E(g.m) : '', [a, b, c, d] = await Promise.all([low('mrkt', side), low('portals', side), md ? low('mrkt', md) : Infinity, md ? low('portals', md) : Infinity]);
  const L = [['mrkt', a], ['portals', b]].filter(x => x[1] < Infinity).map(x => under(...x)), at = home(g), pl = Object.values(P || {}).find(x => nk(x.c) === nk(g.c) && nk(x.b) === nk(blk ? bd : '')); if (!L.length) return null;
  for (const x of L) if (at && x.mk !== at) { x.cost = moveCost(); x.get -= x.cost; } L.sort((x, y) => (y.mk === at) - (x.mk === at) || y.get - x.get); // спершу там, де подарунок уже лежить
  const top = L[0], fl = Math.min(a, b), m = Math.min(c, d), old = (g.mt || 0) - (g.bt || 0), dear = m < Infinity && m > fl * 1.05, w = dear ? null : patient(g, pl, top, blk);
  return { text: `<b>${esc(g.n)}</b>\nКупил за <b>${f(g.buy)}</b>${old > 864e5 ? `, ${span(old)} назад` : ''}: <b>${grade((top.get / g.buy - 1) * 100)}</b>\n\n`
    + L.map(x => `<b>${MKN[x.mk]}</b>, флор${blk ? ' ' + esc(bd) : ''} ${f(x.floor)}\nПоставь <code>${x.ask.toFixed(2)}</code>: <b>${f1(x.get - g.buy)} TON</b>${x.cost ? ' уже с выводом' : ''}${x.cost && x.get > top.get && pl?.mk?.[x.mk].length ? rarer(pl, at, x.mk) : ''}`).join('\n\n') + (w ? `\n\n<b>Готов ждать 2 дня?</b>\nПоставь <code>${w.ask.toFixed(2)}</code> на ${MKN[top.mk]}: <b>${f1(w.get - g.buy)} TON</b>, получается в ${w.of} случаях из 10` : '') + (pl?.hot ? '\n\n<b>Это новинка, лучше продай сегодня</b>' : '') + (dear ? `\n\nМодель ${esc(g.m)} дороже: от ${f(m)}` : ''),
    reply_markup: { inline_keyboard: [L.map(x => ({ text: `${MKN[x.mk]} ${x.ask.toFixed(2)}`, copy_text: { text: x.ask.toFixed(2) } })), ...(w ? [[{ text: `Подождать: ${w.ask.toFixed(2)}`, copy_text: { text: w.ask.toFixed(2) } }]] : [])] } };
}
// відповідь бота на «купил»: картка, а якщо маркети мовчать — звичайний рядок
export async function dress(gs, st, slug, text, P) { if (!/^(Записал|Исправил)/.test(text)) return text; const g = (st.g || []).find(x => nk(x.slug) === nk(slug)); const v = g && await buyCard(gs, g, g.c, P).catch(() => null) || text, h = g ? hint(st, g) : ''; return !h ? v : v.text ? { ...v, text: v.text + h } : v + h; }
