// «Флор падает»: стежимо за купленим подарунком до продажу. Стояв найдешевшим, а хтось виставив дешевше — пишемо, за скільки перевиставити.
// Якщо не перевиставив, а флор упав ще на 3% — пишемо знову, але не частіше разу на годину.
import { nk, isBlack } from './black.mjs';
import { slugOf } from './mine.mjs';
import { under } from './bought.mjs';
const E = encodeURIComponent, MKN = { mrkt: 'MRKT', portals: 'Portals' }, H = 36e5, TWICE = +(process.env.TWICE || 50) * 1000, esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const f = v => (Math.round(v * 100) / 100).toLocaleString('ru-RU').replace('-', '−'), f1 = v => (v > 0 ? '+' : '') + (Math.round(v * 10) / 10).toLocaleString('ru-RU').replace('-', '−');
const P = x => +x?.normalizedPrice || 0, split = (r, slug, ok = () => true) => { const L = (Array.isArray(r) ? r : []).filter(x => P(x) > 0), me = L.find(x => nk(x.slug) === slug); return { me, L: L.filter(x => nk(x.slug) !== slug && ok(x)).map(P).sort((a, b) => a - b) }; };
// колекція в MRKT: їхній застосунок сам шукає її за назвою без пробілів і знаків
export const colLink = c => 'https://t.me/mrkt/app?startapp=market_' + String(c).normalize('NFKD').toLowerCase().replace(/[^a-z0-9]/g, '');
// g.l = { mk, p, grp, first, a, t }: де виставлений, за скільки і серед кого був першим (f — уся колекція, m — модель, b — чорний фон); a — від якої чужої ціни рахуємо падіння, t — коли писали. Свідомо поставив дорожче — мовчимо, доки флор не впаде на 3%
export async function undercut(gs, g, name = g.c, now = Date.now()) {
  const slug = nk(slugOf(g)), blk = isBlack(g.bd || g.b || ''), bd = g.bd || g.b; if (!slug || !blk && !g.m) return null;
  const wide = blk ? 'b' : 'f', back = blk ? '?backdrops=' + E(bd) : '', side = g.m ? (back ? back + '&' : '?') + 'models=' + E(g.m) : back, on = x => !blk || nk(x.backdropName) === nk(bd), ok = x => on(x) && (!g.m || nk(x.modelName) === nk(g.m) && (blk || !isBlack(x.backdropName))); let at = null, bad = false;
  for (const mk of g.l?.mk === 'portals' ? ['portals', 'mrkt'] : ['mrkt', 'portals']) { const r = await gs(`search/${mk}/${E(name)}${side}`); if (!Array.isArray(r)) { bad = true; continue; } const s = split(r, slug, ok); if (s.me) { at = { mk, p: P(s.me), G: { [g.m ? 'm' : wide]: s.L } }; break; } }
  if (!at) { if (!bad) delete g.l; return null; } // не виставлений
  if (g.m) { const s = split(await gs(`search/${at.mk}/${E(name)}${back}`), slug, on); if (!s.L.length) return null; at.G[wide] = s.L; } // без цін колекції порівнювати ні з чим
  const low = k => at.G[k]?.[0] ?? Infinity, first = k => at.G[k] && at.p <= low(k) + .005, was = g.l, same = was?.mk === at.mk && at.G[was.grp] && at.p <= was.p + .005 && !first(was.grp), k0 = wide, late = !was && at.G[k0] && !first(k0) && at.p <= low(k0) * 1.01;
  // з ким порівнюємо: чорний — зі своїм фоном, біля флору — з усією колекцією, дорожчу модель — з такою самою (на чорному дорожча та, що стоїть від 25% вище за фон)
  const base = !g.m || at.p <= low(wide) * (blk ? 1.25 : 1.06) ? wide : 'm', grp = first(base) ? base : '';
  if (late) { g.l = { mk: at.mk, p: at.p, grp: k0, first: 1, w: now }; return null; } // виставив під флор, але підрізали ще до першої перевірки
  const lost = same && (was.first || was.a && low(was.grp) <= was.a * .97);
  if (grp && !same) { g.l = { mk: at.mk, p: at.p, grp, first: 1, ...(was?.t ? { t: was.t } : {}) }; return null; }
  if (!lost) { if (same) { delete was.w; return null; } if (was?.first && was.mk === at.mk && !at.G[was.grp]) return null; g.l = { mk: at.mk, p: at.p, grp: base, first: 0, a: low(base) < Infinity ? low(base) : 0, ...(was?.t ? { t: was.t } : {}) }; return null; } // маркет не відповів, сам підняв ціну або й не був першим
  const L = at.G[was.grp], n = L.filter(x => x < at.p - .005).length;
  was.w ||= now; if (now - was.w < (n === 1 && L[0] < at.p * .95 ? H / 2 : TWICE)) return null; // щойно продані лоти ще хвилину висять у списку, тож перевіряємо двічі; один дуже дешевий зазвичай одразу забирають — чекаємо пів години
  if (was.t && now - was.t < H) return null;
  const u = under(at.mk, L[0]), d = u.get - g.buy, who = was.grp === 'b' ? 'на фоне ' + esc(bd) : was.grp === 'm' ? 'с моделью ' + esc(g.m) + (blk ? ' на ' + esc(bd) : '') : 'в коллекции'; g.l = { mk: at.mk, p: at.p, grp: was.grp, first: 0, t: now, a: L[0] };
  return { text: `<b>Флор падает: ${esc(g.n)}</b>\n${MKN[at.mk]}: у тебя ${f(at.p)}, ${who} уже есть за ${f(L[0])}\n` + (d > 0 ? `Перевыставь за <code>${u.ask.toFixed(2)}</code>: <b>${f1(d)} TON</b>` : `Чтобы снова стать первым, нужно <code>${u.ask.toFixed(2)}</code>, но это уже <b>${f1(d)} TON</b>. Лучше подожди.`),
    reply_markup: { inline_keyboard: [[{ text: 'Скопировать ' + u.ask.toFixed(2), copy_text: { text: u.ask.toFixed(2) } }], [{ text: 'Открыть коллекцию в MRKT', url: colLink(name) }]] } };
}
