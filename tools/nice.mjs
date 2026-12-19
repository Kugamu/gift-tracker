// «Гарні» лоти за смаком користувача (15 оцінок 19.12): чорний фон, ажіотаж моделі не нижче середнього, ціна до ~+10% від звичайної.
import { nk, heat } from './black.mjs';
export const OVER = 1.105;
const q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor((s.length - 1) * p)]; };

// звичайна ціна: медіана колекції на цьому фоні за 48 годин (від 10 продажів); якщо модель має від 3 своїх продажів — за ними
export function tasteRef(D) {
  const end = D.s.reduce((a, x) => Math.max(a, x[0]), 0), G = {}, M = {}, key = (...a) => a.map(nk).join('|');
  for (const x of D.s) { const c = D.cols[x[2]], b = D.bds[x[5]]; if (x[0] > end - 2880) (G[key(c, b)] ||= []).push(x[4]); (M[key(c, D.mods[x[3]], b)] ||= []).push(x[4]); }
  return (c, m, b) => {
    const g = G[key(c, b)]; if (!g || g.length < 10) return null; const base = q(g, .5), o = M[key(c, m, b)] || [], om = o.length >= 3 ? q(o, .5) : null;
    return { p: Math.round((om == null ? base : om > base * 1.15 ? om : Math.min(om * 1.05, base)) * 100) / 100, own: o.length, day: g.length / 2 };
  };
}
// all: усі чорні лоти цього запуску {c, mk, x}; N = { seen: {slug: [ціна, година]}, known: {колекція|фон|маркет: 1} }
// новий = раніше не бачили або подешевшав від 5%; групу, яку бачимо вперше, лише запамʼятовуємо. max — найбільше за раз, решта наступного разу
export function niceNew(N, all, ref, load, now, max = 5) {
  N.seen ||= {}; N.known ||= {}; const hr = Math.floor(now / 36e5), flo = {}, gk = z => nk(z.c) + '|' + nk(z.x.backdropName), out = [];
  for (const z of all) { z.p = +z.x.normalizedPrice; flo[gk(z)] = Math.min(flo[gk(z)] ?? 1e9, z.p); }
  for (const z of all) {
    const o = N.seen[z.x.slug]; if (!N.known[gk(z) + '|' + z.mk] || (o && z.p > o[0] * .95)) continue;
    if (flo[gk(z)] < 22) continue; // історія містить лише продажі від 20 TON — для дешевших груп звичайна ціна завищена
    const h = heat(load, z.c, z.x.modelName); if (!h || !h.avg || h.n < h.avg) continue;
    const r = ref(z.c, z.x.modelName, z.x.backdropName); if (!r || z.p > r.p * OVER) continue;
    out.push({ ...z, h, r });
  }
  out.sort((a, b) => a.p / a.r.p - b.p / b.r.p);
  const uniq = out.filter((z, i) => out.findIndex(y => gk(y) === gk(z) && nk(y.x.modelName) === nk(z.x.modelName)) === i), wait = new Set(uniq.slice(max).map(z => z.x.slug));
  for (const z of all) if (!wait.has(z.x.slug)) N.seen[z.x.slug] = [Math.min(z.p, N.seen[z.x.slug]?.[0] ?? z.p), hr];
  for (const z of all) N.known[gk(z) + '|' + z.mk] = 1;
  for (const [k, v] of Object.entries(N.seen)) if (hr - v[1] > 72) delete N.seen[k];
  return uniq.slice(0, max);
}
