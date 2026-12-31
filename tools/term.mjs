// «На срок»: що взяти ордером на 1, 3, 7, 14 днів і на місяць. Просив користувач 31.12. Рахує збирач (scan.mjs), показує scan.html, нічого в чат.
// До 7 днів заробіток — різниця між ордером і продажем, далі — ріст ціни. Шанси — частки справжніх випадків, а не формула «з голови»:
// попередня формула (шанс за добу, помножений на швидкість продажів) обіцяла 87% там, де за два тижні продажів вийшло 24–30%.
import { FEE, most, odds, sell, under, up } from './bid.mjs';
import { nk } from './black.mjs';
import { calm, look } from './deep.mjs';
export const TERMS = [1, 3, 7, 14, 30], DAY = 1440, LIVE = { c: 10, k: 4, m: 3 }; // продажів на добу; модель саме на чорному за тиждень вдається обернути 1–10 разів зі 100, тож її не радимо
// ---- коло «ордер спрацював і подарунок продано» за T днів. Ордер раз на добу пересувають за ринком, продано — коли таку ціну заплатили двічі (першого покупця міг забрати чужий дешевший лот) ----
// 113 тисяч випадків, 17–31.12: [сталий, ln(1 + стільки разів тут продавали не дорожче), 10 × знижка від ціни продажу, ln(1 + усіх продажів), ln(1 + продажів на добу)]; перевірено на колекціях, яких крива не бачила
const W = {
  c: [{ 1: [-4.637, .879, -.852, .111, .503], 3: [-4.539, .9, -1.559, .116, .849], 7: [-4.157, .581, -1.239, -.077, 1.166] }, { 1: [-.765, 1.72, -.483, -.406, -.074], 3: [.031, 1.732, -1.216, -.711, .359], 7: [.171, 1.44, -1.77, -.636, .54] }],
  k: [{ 1: [-2.953, .584, -1.528, -.023, .435], 3: [-.646, .486, -1.833, -.04, .244], 7: [.797, .772, -1.842, .238, -.227] }, { 1: [-5.646, 1.134, -1.441, .638, .297], 3: [-2.302, 1.947, -2.103, -.271, .547], 7: [-.224, 1.528, -2.995, -.037, .27] }],
  m: [{ 1: [-4.454, .922, -1.845, .05, .388], 3: [-2.256, .877, -1.771, -.447, .835], 7: [-.574, .773, -1.721, -.911, 1.126] }, { 1: [-4.556, 1.44, -1.873, .379, -.713], 3: [-2.424, 1.518, -2.18, .672, -1.053], 7: [-.345, 1.322, -2.424, .22, -.892] }] };
// вище цих меж крива вже не справджувалась
const CAP = { c: [{ 1: 45, 3: 85, 7: 89 }, { 1: 40, 3: 77, 7: 79 }], k: [{ 1: 14, 3: 39, 7: 67 }, { 1: 8, 3: 21, 7: 34 }], m: [{ 1: 10, 3: 30, 7: 37 }, { 1: 5, 3: 14, 7: 28 }] };
export function spin(T, k, i, u, N, d, n) { const w = W[k]?.[i]?.[T]; if (!w) return 0; return Math.max(T === 7 ? spin(3, k, i, u, N, d, n) : T === 3 ? spin(1, k, i, u, N, d, n) : 0, Math.min(CAP[k][i][T], 100 / (1 + Math.exp(-(w[0] + w[1] * Math.log(1 + u) + w[2] * 10 * Math.max(0, d) + w[3] * Math.log(1 + N) + w[4] * Math.log(1 + n)))))); } // за довший строк шанс не менший
const r2 = v => Math.round(v * 100) / 100;
// найкраща ціна для строку: перший у черзі, далі — де шанс, помножений на заробіток, найбільший
export function turn(T, x, i, top) {
  const s = { ...x, t: [0, 0] }, y = sell(s, i), max = most(s, i), lo = up(Math.max(top + .01, y * .84)); if (!(top > 0) || !(max > 0) || lo > max) return null; let r = null; const C = [lo, max]; for (let d = .02; d < .16; d += .01) C.push(up(y * (1 - d))); for (const v of x.low[i]) { if (v > max) break; if (v >= lo) C.push(up(v)); }
  for (const p of C) { if (p < lo || p > max) continue; const net = y * (1 - FEE) - p, roi = net / p; if (net < .5 || roi < .02) continue; const P = spin(T, x.k, i, under(s, i, p), x.N?.[i] ?? x.low[i].length, 1 - p / (x.y || y), x.n), v = P * roi; if (!r || v > r.v + 1e-9 || v > r.v - 1e-9 && p < r.x) r = { i, x: p, y, net, roi, p: P, v }; }
  return r;
}
// ---- 14 днів і місяць: у скільки разів змінювалась ціна. 21 точка від найгіршого випадку до найкращого, історія з травня 2025 ----
// c — звичайні фони, h — дорожча пʼята частина колекцій, k — чорні, недорогі проти звичайних своєї колекції (нижні 40%), l — решта чорних. Нових і тих, що минулого місяця росли, не виділяємо: нічого не дало
// На 14 днів у чорних історія лише з липня, коли ринок ріс, тож беремо звичайні: на місяць вони йдуть однаково
const GROW = {
  14: { c: [.134, .74, .921, .954, .981, 1, 1.018, 1.035, 1.049, 1.063, 1.076, 1.088, 1.1, 1.113, 1.129, 1.144, 1.167, 1.19, 1.225, 1.278, 1.6], h: [.1, .72, .897, .936, .956, .976, .991, 1.003, 1.013, 1.026, 1.039, 1.052, 1.064, 1.075, 1.086, 1.102, 1.12, 1.14, 1.171, 1.224, 1.6] },
  30: { c: [.114, .688, .793, .939, .985, 1.015, 1.039, 1.061, 1.085, 1.112, 1.136, 1.162, 1.186, 1.216, 1.243, 1.278, 1.318, 1.361, 1.414, 1.492, 2], h: [.1, .71, .787, .914, .951, .977, 1, 1.021, 1.039, 1.053, 1.071, 1.088, 1.102, 1.117, 1.146, 1.172, 1.198, 1.224, 1.266, 1.329, 2], k: [.34, .732, .822, .89, .941, .987, 1.02, 1.05, 1.073, 1.097, 1.127, 1.154, 1.179, 1.206, 1.242, 1.286, 1.33, 1.395, 1.5, 1.68, 2.5], l: [.335, .707, .788, .85, .903, .95, .98, 1.012, 1.045, 1.071, 1.097, 1.122, 1.148, 1.187, 1.219, 1.262, 1.309, 1.374, 1.462, 1.647, 2.5] } };
GROW[14].k = GROW[14].c; GROW[14].l = GROW[14].h;
export const grown = (T, g, p) => { const a = GROW[T][g], z = p * 20, i = Math.min(19, Math.floor(z)); return a[i] + (a[i + 1] - a[i]) * (z - i); };
// скільки зі ста випадків ціна виростала більше ніж у r разів
export function above(T, g, r) { const a = GROW[T][g]; if (r <= a[0]) return 100; if (r >= a[20]) return 0; let i = 0; while (a[i + 1] < r) i++; return (1 - (i + (r - a[i]) / (a[i + 1] - a[i])) / 20) * 100; }
// яка група: null — нова колекція (перші 6 тижнів частіше дешевшають)
export function kinds(H, S) {
  const R = {}, A = []; for (const [k, z] of Object.entries(H.c)) { const v = look(k, { c: H.c, g: H.g }, S); if (!v || v.kind === 'new' || v.kind === 'young') continue; R[k] = { c: v.kind === 'base' ? 'c' : 'h' }; const b = calm(z.b).at(-1)?.[1], w = z.w.at(-1)?.[1]; if (b && w) A.push([k, b / w]); }
  A.sort((a, b) => a[1] - b[1]).forEach(([k, x], i) => { R[k].b = i < A.length * .4 ? 'k' : 'l'; R[k].x = Math.round(x * 10) / 10; }); return R;
}
// ордер першим у черзі, але не дорожче за звичайну ціну; продаж — через T днів за ціною, яка виросла як у середньому такому випадку
const SLOW = .7; // за два тижні 17–31.12 ордери спрацьовували на третину рідше, ніж обіцяє крива odds
export function wait(T, x, i, top, g) {
  if (!(top > 0) || !(x.y > 0)) return null; const p = up(Math.max(top + .01, x.y * .9)); if (p > x.y * 1.02) return null; const y = x.y * grown(T, g, .5), net = y * (1 - FEE) - p, roi = net / p, day = SLOW * odds(x.k, i, under(x, i, p), x.N?.[i] ?? x.low[i].length, 1 - p / x.y); if (net < .5 || roi < .02 || day < 9) return null;
  const P = above(T, g, p / (x.y * (1 - FEE))); return { i, x: p, y, net, roi, p: P, v: P * roi, d: day, bad: grown(T, g, .1) * x.y * (1 - FEE) / p - 1 };
}
// ---- списки ----
// top(x, T) → { t: [MRKT, Portals], at, own } — перший чужий ордер. K — групи з kinds. Дешевших за 22 TON не беремо: їхніх продажів джерело всіх не показує
const SIDE = .8; // на Portals торгують удвічі рідше, ніж на MRKT: за рівних умов радимо MRKT
const BAND = [[0, 50], [50, 150], [150, 500], [500, 1e9]]; // бюджет на сторінці: у кожному діапазоні й окремо на чорному має бути з чого вибрати
export function terms(X, top, K, max = 14) {
  const out = {}; for (const T of TERMS) {
    const L = []; for (const [k, x] of X) {
      if (x.rough || !(x.y >= 22) || !(x.n >= LIVE[x.k]) || T > 7 && (x.m || x.b === 'o')) continue; const o = top(x, T); if (!o.at || (x.m || x.b) && !o.own) continue; const c = nk(x.c), g = T > 7 && (x.b ? K[c]?.b : K[c]?.c); if (T > 7 && !g) continue;
      let b = null; for (const i of [0, 1]) { const z = T > 7 ? wait(T, x, i, o.t[i], g) : turn(T, x, i, o.t[i]); if (z && i) z.v *= SIDE; if (z && !(b && b.v >= z.v)) b = z; } if (b && b.p >= LEAST[T]) L.push({ k, w: b.v * Math.min(1, Math.sqrt(x.n / 12)), c: x.c, m: x.m, b: x.b, i: b.i, x: b.x, y: r2(b.y), net: r2(b.net), p: Math.round(b.p), n: Math.round(x.n * 10) / 10, at: Math.round(o.at), ...(T > 7 ? { d: Math.max(1, Math.round(1 / -Math.log(1 - Math.min(.95, b.d / 100)))), bad: Math.round(b.bad * 100), ...(x.b && K[c].x ? { q: K[c].x } : {}) } : {}) });
    }
    const per = {}, A = L.sort((a, b) => b.w - a.w).filter(l => (per[l.c] = (per[l.c] || 0) + 1) <= 2), take = new Set(BAND.flatMap(([a, b]) => { const z = A.filter(l => l.x > a && l.x <= b); return [...z.slice(0, max), ...z.filter(l => l.b === 'b').slice(0, 6)]; })); out[T] = A.filter(l => take.has(l)).map(({ w, k, ...l }) => l);
  } return out;
}
export const LEAST = { 1: 10, 3: 20, 7: 30, 14: 50, 30: 50 }; // рідше — радити нічого

// ---- чи справдилось: щодня записуємо перші поради кожного строку й дивимось, що сталося. Правила ті самі, за якими пораховано шанс ----
// запис: k — ключ, T, i — маркет, x, y, d — знижка від ціни продажу, p — обіцяний шанс, t — коли порадили, r — коли востаннє пересунули ордер, u — досі продажі переглянуто, f — коли спрацював, n — скільки разів потім заплатили таку ціну
const LAG = 20, BEST = 5;
export function note(J, R, X, m) {
  const day = Math.floor(m / DAY), had = new Set(J.filter(e => Math.floor(e.t / DAY) === day).map(e => e.T + ' ' + e.k)), cnt = {}; for (const e of J) if (Math.floor(e.t / DAY) === day) cnt[e.T] = (cnt[e.T] || 0) + 1;
  for (const T of TERMS) for (const l of (R[T] || []).slice(0, BEST)) { const k = nk(l.c) + '|' + nk(l.m) + '|' + l.b, y = X.get(k)?.y; if (!y || had.has(T + ' ' + k) || (cnt[T] || 0) >= BEST) continue; cnt[T] = (cnt[T] || 0) + 1; J.push({ T, k, i: l.i, x: l.x, y: r2(T > 7 ? y : l.y), d: Math.round((1 - l.x / y) * 1e4) / 1e4, p: l.p, t: Math.round(m), r: Math.round(m), u: Math.round(m), f: 0, n: 0 }); }
}
// S — продажі за ключем від новіших, end — час останнього продажу. Повертає записи, які ще тривають; підсумок додає в A: строк → [сталось, усього, сума обіцяного]
export function settle(J, S, X, end, m, A) {
  const till = Math.min(end - LAG, m); return J.filter(e => {
    const stop = e.t + e.T * DAY, L = (S.get(e.k) || []).filter(x => x[0] > e.u && x[0] <= Math.min(till, stop)).sort((a, b) => a[0] - b[0]); let done = 0;
    for (const [t, p, i] of L) { if (e.T <= 7 && !e.f) while (t - e.r >= DAY) { e.r += DAY; const y = X.get(e.k)?.y; if (y) { e.x = r2(y * (1 - e.d)); e.y = r2(y); } } if (i !== e.i) continue; if (!e.f) { if (p <= e.x) e.f = t; continue; } if (e.T <= 7 && p >= e.y && p <= e.y * 1.25 && ++e.n === 2) { done = 1; break; } }
    e.u = Math.max(e.u, Math.min(till, stop)); if (!done) { if (till < stop) return true; if (e.T > 7) { const y = X.get(e.k)?.y; if (!y) return m < stop + 2 * DAY; /* ціни так і не зʼявилось — не рахуємо зовсім */ done = y * (1 - FEE) > e.x ? 1 : 0; } }
    const a = A[e.T] ||= [0, 0, 0]; a[0] += done; a[1]++; a[2] = Math.round(a[2] + e.p); return false;
  });
}
