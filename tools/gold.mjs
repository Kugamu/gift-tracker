// Золоті моделі на чорному фоні: сповіщення, коли на маркеті зʼявляється новий такий лот.
import { nk, isBlack } from './black.mjs';
// назва з gold/midas/gilded/karat, крім тих, що насправді не золоті (біле, рожеве, блакитне золото, квітка, рибка…)
const YES = /gold|midas|gilded|karat/i, NO = /marigold|goldberry|goldfish|goldbud|retriever|(white|rose|blue|black|silver|sakura)\s?(gold|gilded)/i;
export const isGold = m => YES.test(m || '') && !NO.test(m || '');

export function goldNames(load, mods) {
  const s = new Set((mods || []).filter(isGold)); for (const c of Object.values(load || {})) for (const m of Object.keys(c.byModel || {})) if (isGold(m)) s.add(m);
  return [...s].sort();
}
// усі такі лоти на маркеті; видача обмежена 50, тож повну сторінку ділимо навпіл. null — не все вдалося перевірити
export async function goldLots(gs, mk, names, sleep) {
  const q = 'search/' + mk + '/all-collections?models=' + encodeURIComponent(names.join(',')) + '&backdrops=' + encodeURIComponent('Black,Onyx Black'), r = await gs(q); await sleep(600);
  if (!Array.isArray(r)) return null;
  if (r.length >= 50 && names.length > 1) { const h = names.length >> 1, a = await goldLots(gs, mk, names.slice(0, h), sleep), b = await goldLots(gs, mk, names.slice(h), sleep); return a && b ? [...a, ...b] : null; }
  return r.filter(x => x && x.slug && +x.normalizedPrice > 0 && isGold(x.modelName) && isBlack(x.backdropName)).map(x => ({ ...x, market: x.market || mk }));
}
// нові відносно минулих перевірок. G = { seen: {slug: час}, names: {назва+маркет: 1} } — уперше побачену назву лише запамʼятовуємо, без сповіщень
export function goldNew(G, mk, names, lots, now) {
  G.seen ||= {}; G.names ||= {}; const known = m => G.names[mk + '|' + nk(m)], out = lots.filter(x => !G.seen[x.slug] && known(x.modelName));
  const wait = new Set(out.slice(6).map(x => x.slug)); // більше 6 за раз — решту надішлемо наступного разу
  for (const x of lots) if (!wait.has(x.slug)) G.seen[x.slug] = now;
  for (const m of names) G.names[mk + '|' + nk(m)] = 1;
  for (const [k, t] of Object.entries(G.seen)) if (now - t > 14 * 864e5) delete G.seen[k];
  return out.slice(0, 6);
}
