// Уся історія колекцій для сторінки «Анализ» (deep.html): скільки коштували, як жваво торгувались і скільки їх було. Просив користувач 30.12.
// Початок (deep-seed.json) зібрано 30.12 разовою пробою по тижнях, далі збирач (scan.mjs) раз на добу питає 20 останніх продажів кожної колекції. Так само пораховано й давнє, тож лінія не ламається.
// Рядок: [доба UTC, нижня чверть цін, середина, продажів за добу, найбільший номер подарунка]. Black і Onyx Black у звичайні ціни не беремо: вони в кілька разів дорожчі.
import { nk, isBlack } from './black.mjs';
export const DAY = 864e5, NEAR = 40, r2 = v => Math.round(v * 100) / 100;
const q = (a, p) => a[Math.floor((a.length - 1) * p)];
// перейти одразу до потрібного часу: курсор — це час і порожній номер (знайдено 29.12)
export const cursor = ms => btoa(JSON.stringify({ v: ms, ids: ['0'.repeat(24)] }));
export const body = (ms, b) => ({ sortBy: 'date', pageSize: 20, cursor: cursor(ms), ...(b ? { backdrops: ['Black'] } : {}) });
// відповідь → рядок. Lucky Buy не ціна; продажів за три тижні немає — точки немає
export function row(r, ms, b) {
  if (!Array.isArray(r?.content)) return null; const L = r.content.filter(x => +x.normalizedPrice > 0 && x.kind !== 'lucky_buy' && x.gamble !== true && Date.parse(x.soldAt) > ms - 21 * DAY), P = L.filter(x => b || !isBlack(x.backdropName)).map(x => +x.normalizedPrice).sort((x, y) => x - y); if (P.length < 3) return [];
  const span = Math.max(.02, (ms - Math.min(...r.content.map(x => Date.parse(x.soldAt)))) / 36e5); return [Math.floor(ms / DAY), r2(q(P, .25)), r2(q(P, .5)), r2(r.content.length / span * 24), Math.max(0, ...L.map(x => +x.number || 0))];
}
// новий рядок: за ту саму добу замінює, старіше за NEAR діб лишаємо по одному на тиждень
export function add(a, x) { const L = a.filter(z => z[0] !== x[0]); L.push(x); L.sort((p, z) => p[0] - z[0]); const end = L.at(-1)[0], seen = new Set(); return L.reverse().filter(z => { if (end - z[0] <= NEAR) return true; const w = Math.floor(z[0] / 7); if (seen.has(w)) return false; seen.add(w); return true; }).reverse(); }
// чорні продажі однієї колекції по київських добах: [[доба, середина, скільки], …] — для звірки прогнозу
export function daily(S, least = 5) { const B = new Map(); for (const [t, p] of S || []) { const d = Math.floor((t + 120) / 1440); (B.get(d) || B.set(d, []).get(d)).push(p); } return [...B].filter(x => x[1].length >= least).map(([d, a]) => { a.sort((x, y) => x - y); return [d, r2(q(a, .5)), a.length]; }).sort((x, y) => x[0] - y[0]); }
export function join(old, fresh) { const M = new Map((old || []).map(x => [x[0], x])), first = fresh[0]?.[0]; for (const x of fresh) if (x[0] !== first || !M.has(x[0])) M.set(x[0], x); return [...M.values()].sort((a, b) => a[0] - b[0]); } // перша доба вікна неповна: готове не псуємо
export const start = seed => ({ c: Object.fromEntries(Object.entries(seed.c || {}).map(([k, z]) => [nk(k), { n: z.n || k, w: z.w || [], b: z.b || [] }])), g: seed.g || [], cb: seed.cb || [] });
// зібране збирачем поверх початкової історії з файла: той самий день — береться свіжіше
export function blend(seed, live) { if (!live) return seed; const mix = (a, b) => [...new Map([...(a || []), ...(b || [])].map(x => [x[0], x])).values()].sort((x, y) => x[0] - y[0]), c = {}; for (const k of new Set([...Object.keys(seed.c), ...Object.keys(live.c)])) { const a = seed.c[k], b = live.c[k]; c[k] = a && b ? { ...a, ...b, w: mix(a.w, b.w), b: mix(a.b, b.b) } : a || b; } return { c, g: mix(seed.g, live.g), cb: mix(seed.cb, live.cb) }; }
