// Скільки реально дають за модель на звичайному (не чорному) фоні — для алертів вигідних лотів 100–200 TON.
import { nk, isBlack } from './black.mjs';
export const FEE = 0.02, LO = 100, HI = 200;
const q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor((s.length - 1) * p)]; };
// продажі моделей: ключ «колекція|модель» → [[хв, ціна]] від старіших до новіших, без чорних фонів
export function salesByModel(D) {
  const o = {}; for (const x of [...D.s].sort((a, b) => a[0] - b[0])) { if (isBlack(D.bds[x[5]])) continue; (o[nk(D.cols[x[2]]) + '|' + nk(D.mods[x[3]])] ||= []).push([x[0], x[4]]); }
  return o;
}
// обережна ціна: середина продажів за 5 днів (від 4), але не вища за середину трьох останніх. null — даних мало.
// Перевірка на продажах 16–22.12: поріг 3% — 56 випадків, 78% продали дорожче за добу; 5% — 35 випадків, 90%
export function refAt(list, t, { days = 5, minN = 4, pct = .5 } = {}) {
  const a = []; for (let i = (list || []).length - 1; i >= 0; i--) { const [m, p] = list[i]; if (m >= t) continue; if (m < t - days * 1440) break; a.push(p); }
  if (a.length < minN) return null;
  return { p: Math.round(Math.min(q(a, pct), q(a.slice(0, 3), .5)) * 100) / 100, n: a.length, days, lo: Math.min(...a), last: a[0] };
}
// заробіток після комісії; next — найдешевший інший такий самий лот, дорожче за нього не продати
export const gain = (p, ref, next) => Math.min(ref.p, next ?? Infinity) * (1 - FEE) - p;
