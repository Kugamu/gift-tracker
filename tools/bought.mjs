// Картка після покупки: наскільки вона вдала, флори обох маркетів і ціна під флор, яку можна скопіювати дотиком.
// На MRKT 2% зверху платить покупець: флор 196 він бачить уже з комісією, тож вписувати треба 196/1,02. На Portals 2% знімають із продавця.
import { nk, isBlack } from './black.mjs';
import { net, span } from './own.mjs';
const E = encodeURIComponent, MKN = { mrkt: 'MRKT', portals: 'Portals' }, esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const f = v => (Math.round(v * 100) / 100).toLocaleString('ru-RU').replace('-', '−'), f1 = v => (v > 0 ? '+' : '') + (Math.round(v * 10) / 10).toLocaleString('ru-RU').replace('-', '−'), down = v => Math.floor(v * 100 + 1e-6) / 100;
export const under = (mk, floor) => { const seen = floor - .01, ask = mk === 'mrkt' ? down(seen / 1.02) : down(seen); return { mk, floor, ask, get: mk === 'mrkt' ? ask : ask * .98 }; };
export const grade = pc => pc >= 8 ? 'отличная покупка' : pc >= 3 ? 'хорошая покупка' : pc >= 0 ? 'слабая, почти без заработка' : 'дорого, сейчас это минус';
// null — маркети не відповіли
export async function buyCard(gs, g, name = g.c) {
  const blk = isBlack(g.bd || g.b || ''), bd = g.bd || g.b, own = nk(g.slug || g.n), low = async (mk, p) => { const r = await gs(`search/${mk}/${E(name)}${p}`); return Array.isArray(r) ? Math.min(...r.filter(x => nk(x.slug) !== own && +x.normalizedPrice > 0 && (!blk || nk(x.backdropName) === nk(bd)) && (!p.includes('models=') || nk(x.modelName) === nk(g.m))).map(x => +x.normalizedPrice)) : Infinity; };
  const side = blk ? '?backdrops=' + E(bd) : '', md = g.m ? (side ? side + '&' : '?') + 'models=' + E(g.m) : '', [a, b, c, d] = await Promise.all([low('mrkt', side), low('portals', side), md ? low('mrkt', md) : Infinity, md ? low('portals', md) : Infinity]);
  const L = [['mrkt', a], ['portals', b]].filter(x => x[1] < Infinity).map(x => under(...x)).sort((x, y) => y.get - x.get); if (!L.length) return null;
  const top = L[0], fl = Math.min(a, b), m = Math.min(c, d), old = (g.mt || 0) - (g.bt || 0);
  return { text: `<b>${esc(g.n)}</b>\nКупил за <b>${f(g.buy)}</b>${old > 864e5 ? `, ${span(old)} назад` : ''}: <b>${grade((top.get / g.buy - 1) * 100)}</b>\n\n`
    + L.map(x => `<b>${MKN[x.mk]}</b>, флор${blk ? ' ' + esc(bd) : ''} ${f(x.floor)}\nПоставь <code>${x.ask.toFixed(2)}</code>: <b>${f1(x.get - g.buy)} TON</b>`).join('\n\n') + (m < Infinity && m > fl * 1.05 ? `\n\nМодель ${esc(g.m)} дороже: от ${f(m)}` : ''),
    reply_markup: { inline_keyboard: [L.map(x => ({ text: `${MKN[x.mk]} ${x.ask.toFixed(2)}`, copy_text: { text: x.ask.toFixed(2) } }))] } };
}
// відповідь бота на «купил»: картка, а якщо маркети мовчать — звичайний рядок
export async function dress(gs, st, slug, text) { if (!/^(Записал|Исправил)/.test(text)) return text; const g = (st.g || []).find(x => nk(x.slug) === nk(slug)); return g && await buyCard(gs, g).catch(() => null) || text; }
