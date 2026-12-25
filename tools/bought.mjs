// Картка після покупки: наскільки вона вдала, флори обох маркетів і ціна під флор, яку можна скопіювати дотиком.
// На MRKT 2% зверху платить покупець: флор 196 він бачить уже з комісією, тож вписувати треба 196/1,02. На Portals 2% знімають із продавця.
import { nk, isBlack } from './black.mjs';
import { net, span } from './own.mjs';
const E = encodeURIComponent, MKN = { mrkt: 'MRKT', portals: 'Portals' }, esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const f = v => (Math.round(v * 100) / 100).toLocaleString('ru-RU').replace('-', '−'), f1 = v => (v > 0 ? '+' : '') + (Math.round(v * 10) / 10).toLocaleString('ru-RU').replace('-', '−'), down = v => Math.floor(v * 100 + 1e-6) / 100;
export const under = (mk, floor) => { const seen = floor - .01, ask = mk === 'mrkt' ? down(seen / 1.02) : down(seen); return { mk, floor, ask, get: mk === 'mrkt' ? ask : ask * .98 }; };
export const grade = pc => pc >= 8 ? 'отличная покупка' : pc >= 3 ? 'хорошая покупка' : pc >= 0 ? 'слабая, почти без заработка' : 'дорого, сейчас это минус';
// друга ціна для тих, хто готовий чекати. Перевірка на тижні, де часто продають: за 2 доби звичайна ціна доростала на 2% у 72% випадків (чорний фон на 3% — у 63%), на 5% — лише у 20%.
// Якщо не дочекався, середня втрата проти продажу одразу близько 1% (чорний — 2%). pl — план колекції з orders.mjs
export const patient = (g, pl, top, blk) => { if (!pl || !pl.calm || pl.low < 21.5 || pl.n < (blk ? 8 : 30)) return null; const k = blk ? 1.03 : 1.02, ask = down(top.ask * k), get = top.mk === 'mrkt' ? ask : ask * .98; return { ask, get, of: blk ? 6 : 7 }; };
// null — маркети не відповіли
export async function buyCard(gs, g, name = g.c, P = null) {
  const blk = isBlack(g.bd || g.b || ''), bd = g.bd || g.b, own = nk(g.slug || g.n), low = async (mk, p) => { const r = await gs(`search/${mk}/${E(name)}${p}`); return Array.isArray(r) ? Math.min(...r.filter(x => nk(x.slug) !== own && +x.normalizedPrice > 0 && (!blk || nk(x.backdropName) === nk(bd)) && (!p.includes('models=') || nk(x.modelName) === nk(g.m))).map(x => +x.normalizedPrice)) : Infinity; };
  const side = blk ? '?backdrops=' + E(bd) : '', md = g.m ? (side ? side + '&' : '?') + 'models=' + E(g.m) : '', [a, b, c, d] = await Promise.all([low('mrkt', side), low('portals', side), md ? low('mrkt', md) : Infinity, md ? low('portals', md) : Infinity]);
  const L = [['mrkt', a], ['portals', b]].filter(x => x[1] < Infinity).map(x => under(...x)).sort((x, y) => y.get - x.get); if (!L.length) return null;
  const top = L[0], fl = Math.min(a, b), m = Math.min(c, d), old = (g.mt || 0) - (g.bt || 0), dear = m < Infinity && m > fl * 1.05, w = dear ? null : patient(g, Object.values(P || {}).find(x => nk(x.c) === nk(g.c) && nk(x.b) === nk(blk ? bd : '')), top, blk);
  return { text: `<b>${esc(g.n)}</b>\nКупил за <b>${f(g.buy)}</b>${old > 864e5 ? `, ${span(old)} назад` : ''}: <b>${grade((top.get / g.buy - 1) * 100)}</b>\n\n`
    + L.map(x => `<b>${MKN[x.mk]}</b>, флор${blk ? ' ' + esc(bd) : ''} ${f(x.floor)}\nПоставь <code>${x.ask.toFixed(2)}</code>: <b>${f1(x.get - g.buy)} TON</b>`).join('\n\n') + (w ? `\n\n<b>Готов ждать 2 дня?</b>\nПоставь <code>${w.ask.toFixed(2)}</code> на ${MKN[top.mk]}: <b>${f1(w.get - g.buy)} TON</b>, получается в ${w.of} случаях из 10` : '') + (dear ? `\n\nМодель ${esc(g.m)} дороже: от ${f(m)}` : ''),
    reply_markup: { inline_keyboard: [L.map(x => ({ text: `${MKN[x.mk]} ${x.ask.toFixed(2)}`, copy_text: { text: x.ask.toFixed(2) } })), ...(w ? [[{ text: `Подождать: ${w.ask.toFixed(2)}`, copy_text: { text: w.ask.toFixed(2) } }]] : [])] } };
}
// відповідь бота на «купил»: картка, а якщо маркети мовчать — звичайний рядок
export async function dress(gs, st, slug, text, P) { if (!/^(Записал|Исправил)/.test(text)) return text; const g = (st.g || []).find(x => nk(x.slug) === nk(slug)); return g && await buyCard(gs, g, g.c, P).catch(() => null) || text; }
