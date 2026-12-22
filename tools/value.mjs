// Цінні моделі на чорному фоні: новий лот, модель якого в рейтингу Gift Satellite (число підписок) середня або вища.
// Ціна не важлива — вигідно чи ні, пише сама картка. Топ-5 моделей колекції — за будь-яку ціну, решта — від MIN TON.
import { nk, heat } from './black.mjs';
export const MIN = 50, MID = .9; // MID — та сама межа, що й «Интерес к модели: средний» у картці
export const isTop = h => !!h && h.n > 0 && h.place <= 5;
export const isValue = (h, p) => isTop(h) || (!!h && h.avg > 0 && h.n / h.avg >= MID && p >= MIN);
// all, N — ті самі, що в nice.mjs; викликати ДО niceNew: побачене запамʼятовує він. skip — лоти, про які вже пишемо.
// N.wait — нові, що не вмістились за раз: надішлемо наступного разу, якщо ще продаються
export function valueNew(N, all, load, now, max, skip = new Set()) {
  N.seen ||= {}; N.known ||= {}; N.wait ||= {}; const out = [], memo = {};
  for (const z of all) {
    const s = z.x.slug, p = +z.x.normalizedPrice; if (skip.has(s)) { delete N.wait[s]; continue; }
    if (!N.known[nk(z.c) + '|' + nk(z.x.backdropName) + '|' + z.mk] || (N.seen[s] && !N.wait[s])) continue;
    const k = z.c + '|' + z.x.modelName, h = k in memo ? memo[k] : (memo[k] = heat(load, z.c, z.x.modelName));
    if (isValue(h, p) && !out.some(o => o.x.slug === s)) out.push({ ...z, p, h });
  }
  out.sort((a, b) => isTop(b.h) - isTop(a.h) || b.h.n / b.h.avg - a.h.n / a.h.avg);
  for (const [i, z] of out.entries()) if (i < max) delete N.wait[z.x.slug]; else N.wait[z.x.slug] ||= now;
  for (const [s, t] of Object.entries(N.wait)) if (now - t > 6 * 36e5) delete N.wait[s];
  return { fresh: out.slice(0, max), left: Math.max(0, out.length - max) };
}
