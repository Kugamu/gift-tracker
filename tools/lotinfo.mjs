// Усе, що треба для сповіщення про лот: такі самі лоти, покупки моделі, ордери, рідкість. Чого не вдалося взяти — лишаємо undefined.
import { nk, lotLink } from './black.mjs';
const E = encodeURIComponent, num = r => r.map(z => ({ z, p: +z.normalizedPrice })).filter(o => o.p > 0);
// gs(path, body?) — запит до Satellite; D — market.json; late() — час вичерпано, більше нічого не питаємо
export function lotInfo({ gs, sleep, load, D, late = () => false, page = u => fetch(u, { signal: AbortSignal.timeout(10000) }).then(r => r.ok ? r.text() : '') }) {
  const memo = {}, once = (k, f) => k in memo ? memo[k] : (memo[k] = f()), ask = async (p, b) => { if (late()) return null; const r = await gs(p, b); await sleep(550); return r; };
  const name = c => Object.keys(load || {}).find(k => nk(k) === nk(c)) || c;
  // лоти з обох маркетів; якщо якийсь не відповів — undefined, бо найдешевший міг бути саме там
  const lots = (c, b, m) => once(['l', c, b, m || ''].join('|'), async () => {
    const out = []; for (const mk of ['portals', 'mrkt']) { const r = await ask(`search/${mk}/${E(name(c))}?backdrops=${E(b)}${m ? '&models=' + E(m) : ''}`); if (!Array.isArray(r)) return undefined; out.push(...num(r).filter(({ z }) => nk(z.backdropName) === nk(b) && (!m || nk(z.modelName) === nk(m))).map(({ z, p }) => ({ p, mk: z.market || mk, slug: z.slug, url: lotLink({ ...z, market: z.market || mk }) }))); }
    return out.sort((x, y) => x.p - y.p);
  });
  const sales = (c, b, m) => once(['s', c, b, m || ''].join('|'), async () => {
    const r = await ask('history/' + E(name(c)), { ...(m ? { models: [m] } : {}), backdrops: [b], pageSize: 20 }); if (!Array.isArray(r?.content)) return undefined;
    return num(r.content).filter(({ z }) => nk(z.backdropName) === nk(b) && (!m || nk(z.modelName) === nk(m))).map(({ z, p }) => ({ p, mk: z.market, m: z.modelName, t: Date.parse(z.soldAt) })).filter(x => x.t).sort((x, y) => y.t - x.t).filter((x, i, a) => x.p > a.map(v => v.p).sort((u, v) => u - v)[a.length >> 1] * .3); // передачі за символічну ціну — не покупки
  });
  const orders = (c, b, m) => once(['o', c, b, m].join('|'), async () => {
    const r = await ask(`history/orders?collection=${E(name(c))}&model=${E(m)}&backdrop=${E(b)}`); return Array.isArray(r) ? num(r).map(({ z, p }) => ({ p, mk: z.market, n: +z.quantity || 0, mod: !!z.models?.length, bd: !!z.backdrops?.length, sy: z.symbols || [] })).sort((x, y) => y.p - x.p) : undefined;
  });
  let end = 0;
  const day = (c, b) => { if (!D) return null; end ||= D.s.reduce((a, x) => Math.max(a, x[0]), 0); return D.s.filter(x => x[0] > end - 1440 && nk(D.cols[x[2]]) === nk(c) && nk(D.bds[x[5]]) === nk(b)).length; };
  async function rare(x) {
    if (!x.slug || late()) return {}; const G = await ask('gift/by-slug/' + E(x.slug)), t = (await page('https://t.me/nft/' + E(x.slug)).catch(() => '')).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' '), g = (a, b) => (t.match(new RegExp(` ${a} (.{1,60}?) ([\\d.]+)% ${b} `)) || []).slice(1);
    const sy = g('Symbol', 'Quantity'); return { crafted: G && 'crafted' in G ? !!G.crafted : null, mo: g('Model', 'Backdrop')[1], bd: g('Backdrop', 'Symbol')[1], sy: sy[0] || x.symbolName, syp: sy[1] };
  }
  // за скільки продавали саме цей подарунок: публічні канали продажів пишуть його номер. undefined — не вдалося перевірити
  const strip = s => s.replace(/<br\/?>/g, '\n').replace(/<[^>]+>/g, '').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
  async function hist(x) {
    const no = (String(x.slug || '').match(/-(\d+)$/) || [])[1], c = D && D.cols.find(k => nk(k) === nk(x.collectionName)); if (!no || !c || late()) return undefined;
    const R = await Promise.all([['mrkt', 'mrktnotification'], ['portals', 'portals_notifications']].map(async ([mk, ch]) => { const h = await page('https://t.me/s/' + ch + '?q=' + E(c.replace(/[’']s\b/g, '') + ' ' + no)).catch(() => ''); if (!h) return null;
      return [...h.matchAll(/tgme_widget_message_text[^>]*>([\s\S]*?)<\/div>[\s\S]*?datetime="([^"]+)"/g)].map(m => { const s = strip(m[1]), n = s.match(/Gift Sold\s*([^\n#]+?)\s*#(\d+)/), p = s.match(/Price:\s*([\d.,]+)/); return n && p && n[2] === no && nk(n[1]) === nk(c) && !/pinned «/.test(s) ? { p: +p[1].replace(',', ''), mk, t: Date.parse(m[2]) } : null; }).filter(z => z && z.p > 0 && z.t); }));
    return R.includes(null) ? undefined : R.flat().sort((a, b) => b.t - a.t);
  }
  return async x => {
    const c = x.collectionName, m = x.modelName, b = x.backdropName, not = l => l && l.filter(z => z.slug !== x.slug); if (!c || !m || !b) return {};
    const all = not(await lots(c, b)), same = not(await lots(c, b, m)), own = await sales(c, b, m), oth = own && !own.length ? ((await sales(c, b)) || []).filter(z => nk(z.m) !== nk(m)) : [], or = await orders(c, b, m);
    return { floor: all && all[0] ? all[0].p : null, lots: same, own, oth, orders: or && or.filter(o => !o.sy.length || o.sy.some(s => nk(s) === nk(x.symbolName))), hist: await hist(x), x: { ...await rare(x), day: day(c, b) } }; // ордер на інший візерунок цьому лоту не підходить
  };
}
