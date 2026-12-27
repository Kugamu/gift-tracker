// Чужі ордери поруч із моїм: хто перебив, хто дихає в спину і коли зʼявився. Лише показуємо, рішень тут немає.
// Satellite віддає тільки найвищий ордер на маркеті, тож «сусідів» збираємо з двох джерел:
// 1) ширші умови: ця модель з будь-яким фоном, будь-яка модель на цьому фоні, вся колекція — раз на 15 хвилин, відповіді спільні для всіх моїх ордерів колекції;
// 2) памʼять бота: під час кожної перевірки видно найвищу ціну; зʼявилась нова — записуємо, коли. Час — з точністю до перевірки.
import { nk } from './black.mjs';
import { pathOf, rival, isMine } from './orders.mjs';
const EPS = 5e-10, SIDE = 9e5, KEEP = 8, min = t => Math.floor(t / 6e4), same = (a, b) => Math.abs(a - b) < EPS;
// для кого ордер: 0 — вся колекція, 1 — ця модель, 2 — цей фон, 3 — модель на цьому фоні
export const scope = z => ((z.models || []).length ? 1 : 0) + ((z.backdrops || []).length ? 2 : 0), mineScope = o => (o.m ? 1 : 0) + (o.b ? 2 : 0);
const top = (R, o) => R.filter(z => rival(z, o) && +z.normalizedPrice > 0).reduce((a, z) => !a || +z.normalizedPrice > a.p ? { p: +z.normalizedPrice, s: scope(z) } : a, null);

// l: [ціна, для кого, хвилина появи (0 — стояв раніше, ніж ми почали дивитись), 1 — уже немає]; lt — найвища ціна минулого разу
export function see(o, R, now = Date.now()) {
  const z = top(R, o); if (!z) return false; const was = o.lt || 0, L = o.l || []; let ch = false; o.lt = z.p;
  for (const x of L) if (!x[3] && x[0] > z.p + EPS) { x[3] = 1; ch = true; } // дорожчих за найвищий не буває: зняли або спрацювали
  if (isMine(z.p, o) || L.some(x => !x[3] && same(x[0], z.p))) return ch;
  // хтось піднімає потроху — це той самий ордер: оновлюємо рядок, а не засмічуємо список
  const a = L[0], t = was && z.p > was ? min(now) : 0; if (t && a && !a[3] && a[2] && a[1] === z.s && z.p < a[0] * 1.02 && t - a[2] < 60) { a[0] = z.p; a[2] = t; } else o.l = [[z.p, z.s, t, 0], ...L].slice(0, KEEP);
  return true;
}
const wider = o => [o.m && o.b && { c: o.c, m: o.m, b: '' }, o.m && o.b && { c: o.c, m: '', b: o.b }, (o.m || o.b) && { c: o.c, m: '', b: '' }].filter(Boolean);
export const stale = (o, now = Date.now(), age = SIDE) => now - (o.nt || 0) > age;
// n: {для кого: [ціна, хвилина появи]}
export async function around(o, gs, now = Date.now(), age = 6e5) {
  const W = wider(o), N = {}, first = !o.nt; let ok = !W.length; for (const w of W) { const R = await gs(pathOf(w), age); if (!Array.isArray(R)) continue; ok = true; const z = top(R, { ...w, mk: o.mk }); if (z && !(N[z.s] > z.p)) N[z.s] = z.p; }
  if (!ok) return false; const was = o.n || {}, n = {}; for (const [s, p] of Object.entries(N)) n[s] = was[s] && same(was[s][0], p) ? was[s] : [p, first ? 0 : min(now)]; o.nt = now - now % 6e4; const ch = JSON.stringify(n) !== JSON.stringify(was); o.n = n; return ch;
}
// що стоїть зараз: [ціна, для кого, хвилина], спершу дорожчі; свого тут немає
export function ladder(o) {
  const L = (o.l || []).filter(x => !x[3] && same(x[0], o.lt)).map(x => x.slice(0, 3)), K = new Map(); for (const x of [...L, ...Object.entries(o.n || {}).map(([s, x]) => [x[0], +s, x[1]])]) { if (isMine(x[0], o) && x[1] === mineScope(o)) continue; const k = x[1] + '|' + x[0]; if (!K.has(k)) K.set(k, x); }
  return [...K.values()].sort((a, b) => b[0] - a[0]);
}
// хто був найвищим раніше: [ціна, для кого, хвилина, 1 — точно вже немає], спершу свіжі. Без позначки — можливо, ще стоїть: нижчі за найвищий маркет не показує
export const past = o => (o.l || []).filter(x => x[2] && !(same(x[0], o.lt) && !x[3]) && !isMine(x[0], o)).slice(0, 4).map(x => x.slice(0, 3 + !!x[3]));
// перший чужий нижче за мій — для короткого рядка в чаті; мої ж ширші ордери чужими не рахуємо
const ours = (st, o, x) => (st?.o || []).some(z => z !== o && z.mk === o.mk && nk(z.c) === nk(o.c) && isMine(x[0], z) && mineScope(z) === x[1] && (!z.m || nk(z.m) === nk(o.m)) && (!z.b || nk(z.b) === nk(o.b)));
export const below = (o, st) => ladder(o).find(x => x[0] < o.p - 1e-6 && !ours(st, o, x))?.[0] || 0;
// «перебив» мій же ширший ордер (скажімо, на всю колекцію) — це не новина
export const mineToo = (st, o) => (st.o || []).some(x => x !== o && x.mk === o.mk && nk(x.c) === nk(o.c) && (!x.m || nk(x.m) === nk(o.m)) && (!x.b || nk(x.b) === nk(o.b)) && same(x.p, o.top || 0));
