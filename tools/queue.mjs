// Черга запитів для «Live»: які лоти треба бачити й якими запитами їх побачити найшвидше.
// Satellite не дає списку нових лотів: кожен запит віддає 50 найдешевших. Тож беремо цінні моделі й для кожної — ціну need, до якої лот іще цікавий, і складаємо моделі в запити так, щоб усе до need вміщалось у 50.
// Дві смуги з окремими лімітами: m — search/mrkt (самі лоти MRKT, але ліміт спільний із ботом і, схоже, із сайтом Satellite, яким користується людина), a — search/all (утричі більше чужих лотів, зато вдвічі швидше й ніхто не заважає).
// Модель можна питати разом з усіма колекціями (спільний запит) або в запиті своєї колекції. Перше вигідне для рідкісних назв, друге — для таких, що є в багатьох колекціях (Unicorn, Ghost Rider): там лоти однойменних дешевих моделей з'їдають усі 50 місць.
import { nk } from './black.mjs';
const E = encodeURIComponent, MIN = 6e4, CAP = 50, FILL = 42, MAXN = 70, MAXU = 1900, BLK = 'Black,Onyx Black';
// монохром дивимось аж до +60% над флором моделі: за точний збіг кольору платять у середині +23%, кожен четвертий продаж — від +60% (156 продажів, 23–30.12). Чи вартий він своїх грошей, вирішують продажі (sure у live.mjs)
export const WIDE = 1.6;
// лоти S і S+ показуємо в стрічці й тоді, коли вони дорожчі, ніж треба для алерта: до +30% від звичайної ціни. +60% сповільнило б алерти на третину
export const SEE = 30;
export const FEED = 18; // дешевші цінні моделі не показуємо й не питаємо, хіба людина сама поставила нижчу межу
// пауза між запитами смуги, мс. На 1200 повторна спроба сайту Satellite (через 700 мс) завжди потрапляє у вільне вікно
export const GAP = { m: 1200, a: 600 };
// як часто хочемо бачити групу, с: s — S і S+, k — цінні на чорному, a — A, дешевші за свою ціну, f — цінні моделі, дешевші за межу людини (лише для стрічки), o — монохроми, c — біля флору колекції
export const PER = { s: 40, k: 100, a: 170, f: 330, o: 100 }, CPER = i => i < 20 ? 120 : i < 60 ? 360 : 900;
const has = (a, p) => { let i = 0, j = a.length; while (i < j) { const h = i + j >> 1; a[h] <= p + 1e-9 ? i = h + 1 : j = h; } return i; };

// ---- що треба бачити ----
// чорна ціна моделі: з її продажів або оцінка (та сама, що в rate у live.mjs)
export const blackOf = (z, c, on) => { const mine = (on ? z?.o : z?.b) || 0, cb = (on ? c?.o : c?.b) || 0; return mine || Math.max(z?.v || 0, cb * Math.sqrt(Math.max(1, (z?.v || 0) / (c?.base || 1e9)))); };
export function wants(K, s) {
  const lo = s.lo || 0, feed = Math.min(FEED, lo || FEED), up = (s.ov >= 999 ? 1.5 : 1 + Math.max(s.ov, SEE) / 100) * 1.02, W = { s: [], a: [], f: [], k: [], o: [] };
  for (const z of K.m.values()) {
    const c = nk(z.c), m = nk(z.m), x = { c, C: z.c, m, M: z.m }, top = z.v * up; let see = 0;
    if (z.t > 1 && top >= feed) { see = top; (top >= lo ? W.s : W.f).push({ ...x, need: top }); } else if (z.t === 1 && z.v * .92 >= feed) { see = z.v * .92; (see >= lo ? W.a : W.f).push({ ...x, need: see }); }
    const col = K.c.get(c), b = Math.max(blackOf(z, col, false), blackOf(z, col, true)) * up; if (b >= Math.max(feed, lo * .9) && b > see) W.k.push({ ...x, need: b });
  }
  const mo = Math.max(1 + (s.mo || 0) / 100, s.mb === 'c' ? 1 : WIDE) * 1.03, ml = s.ml || 0; for (const [c, m, b] of K.mono) { const f = Math.min(K.f.get(nk(c) + '|' + nk(m)) || 0, s.mb === 'c' ? K.c.get(nk(c))?.floor || 0 : Infinity), need = f * mo; if (s.m && f > 0 && need >= Math.max(FEED, ml)) W.o.push({ c: nk(c), C: c, m: nk(m), M: m, need, b }); }
  return W;
}

// ---- скільки лотів вернеться ----
// Памʼять: усі бачені лоти (чужі маркети теж — вони займають місця) і до якої ціни кожну модель уже видно повністю. Поки не бачили, оцінюємо: у моделі на MRKT зазвичай 2 лоти біля флору і не більше 7 загалом (проба 29.12, 1300 пар)
export const memo = () => ({ L: new Map(), cov: new Map() });
const share = 3.2, est = r => r < 1 ? .4 : Math.min(7, 2.2 + 7 * Math.log2(r));
const cid = (g, m) => `${g.lane}|${g.bd || ''}|${g.c || ''}|${m}`;
export function learn(Q, g, list, now) {
  const top = list.length < CAP ? Infinity : Math.max(...list.map(x => +x.normalizedPrice || 0)); for (const x of list) if (+x.normalizedPrice > 0 && x.slug) Q.L.set((x.market || 'mrkt') + ':' + x.slug, { c: nk(x.collectionName), m: nk(x.modelName), b: nk(x.backdropName), p: +x.normalizedPrice, k: (x.market || 'mrkt') === 'mrkt', at: now });
  if (g.L) for (const x of g.L) Q.cov.set(cid(g, x.m), { top, at: now }); g.n = list.length; g.top = top; g.full = !g.L || top >= Math.max(...g.L.map(x => x.need)) - 1e-9;
  if (Q.L.size > 5e4) for (const [k, x] of Q.L) if (now - x.at > 20 * MIN) Q.L.delete(k); return g.full;
}
// лічильник на одне планування: скільки лотів дешевших за p дасть модель m у запиті такого вигляду
export function counter(Q, K, now, old = 20 * MIN) {
  const I = new Map(), put = (k, p) => { const a = I.get(k); a ? a.push(p) : I.set(k, [p]); }, isB = b => b === 'black' || b === 'onyxblack', cs = new Map(); for (const [k, f] of K.f) { const [c, m] = k.split('|'); (cs.get(m) || cs.set(m, []).get(m)).push([c, f]); }
  for (const x of Q.L.values()) { if (now - x.at > old) continue; for (const l of x.k ? ['m', 'a'] : ['a']) { put(`${l}||${x.c}|${x.m}`, x.p); put(`${l}|||${x.m}`, x.p); if (isB(x.b)) put(`${l}|${BLK}||${x.m}`, x.p); put(`${l}|${x.b}||${x.m}`, x.p); } } for (const a of I.values()) a.sort((x, y) => x - y);
  return (g, m, p) => { const bk = g.bd === BLK ? BLK : g.bd ? nk(g.bd) : '', got = has(I.get(`${g.lane}|${bk}|${g.c || ''}|${m}`) || [], p), seen = z => { const v = Q.cov.get(cid(z, m)); return v && now - v.at < old && v.top >= p; }; if (seen(g) || g.lane === 'm' && (seen({ ...g, lane: 'a' }) || g.c && (seen({ ...g, c: '' }) || seen({ ...g, c: '', lane: 'a' })))) return got; // MRKT видно і в запиті по всіх маркетах, колекцію — і в спільному
     let n = 0; for (const [c, f] of cs.get(m) || []) if (!g.c || c === g.c) n += est(p / (f || p)); if (g.lane === 'a') n *= share; if (g.bd === BLK) n *= .08; else if (g.bd) n *= .025; return Math.max(got, n); };
}

// ---- складання запитів ----
const len = L => L.reduce((a, x) => a + E(x.M).length + 3, 0);
// моделі за зростанням need: доки лоти всіх назв до найбільшої need вміщаються, це один запит
export function pack(L, n, g0) {
  const out = []; let g = null; for (const x of [...L].sort((a, b) => a.need - b.need)) { if (g) { const load = g.L.reduce((a, z) => a + n(g0, z.m, x.need), 0) + n(g0, x.m, x.need); if (load > FILL || g.L.length >= MAXN || len(g.L) + E(x.M).length > MAXU) g = null; } if (!g) out.push(g = { ...g0, L: [], at: 0, n: -1 }); g.L.push(x); } return out;
}
const names = L => { const m = new Map(); for (const x of L) { const o = m.get(x.m); if (o) { o.need = Math.max(o.need, x.need); o.cs.push(x); } else m.set(x.m, { ...x, cs: [x] }); } return [...m.values()]; };
const util = (G, l) => G.reduce((a, g) => a + (g.lane === l ? GAP[l] / 1e3 / (g.per || PER[g.k]) : 0), 0);
// Кожну колекцію або питаємо окремо (смугою m чи a), або віддаємо у спільні запити. w — у скільки разів місце в смузі m дорожче, ніж у a: пробуємо кілька значень і беремо те, де обидві смуги завантажені найрівніше
export function plan(W, Q, K, now, extra = 0) {
  const n = counter(Q, K, now), fix = [...pack(names(W.k), n, { k: 'k', lane: 'm', bd: BLK })], mono = new Map(); for (const x of W.o) (mono.get(x.b) || mono.set(x.b, []).get(x.b)).push(x); for (const [b, L] of mono) fix.push(...pack(names(L), n, { k: 'o', lane: 'a', bd: b }));
  const opt = []; for (const k of ['s', 'a', 'f']) { const by = new Map(); for (const x of W[k]) (by.get(x.c) || by.set(x.c, []).get(x.c)).push(x); for (const [c, L] of by) opt.push({ k, L, m: pack(L, n, { k, lane: 'm', c, C: L[0].C }), a: pack(L, n, { k, lane: 'a', c, C: L[0].C }), pool: L.reduce((a, x) => a + Math.max(n({ lane: 'm' }, x.m, x.need), FILL / MAXN), 0) / FILL }); }
  let best = null; for (const w of [.5, .7, 1, 1.4, 2, 2.8, 4, 5.6, 8]) { const G = [...fix], pool = { s: [], a: [], f: [] }; for (const o of opt) { const m = o.m.length * w, a = o.a.length, p = o.pool * w; if (p <= m && p <= a) pool[o.k].push(...o.L); else G.push(...(a <= m ? o.a : o.m)); } for (const k of ['s', 'a', 'f']) G.push(...pack(names(pool[k]), n, { k, lane: 'm' })); const u = [util(G, 'm'), util(G, 'a') + extra], v = Math.max(...u) + Math.min(...u) * .05; if (!best || v < best.v) best = { v, G, u, w }; }
  return { G: best.G.map(g => ({ ...g })), u: best.u, w: best.w };
}
// після перезапуску: беремо вивчений поділ, що лежить у гілці live, а чого в ньому нема, складаємо заново
export function restore(old, W, Q, K, now) {
  const left = Object.fromEntries(Object.entries(W).map(([k, L]) => [k, new Set(L)])), out = [], by = (k, f) => { const m = new Map(); for (const x of left[k]) (m.get(f(x)) || m.set(f(x), []).get(f(x))).push(x); return m; };
  for (const own of [true, false]) { const I = {}; for (const [k, lane, bd, c, L] of old) { if (!left[k] || !!c !== own) continue; const f = own ? x => x.c + '|' + x.m : k === 'o' ? x => x.b + '|' + x.m : x => x.m, m = I[k] ||= by(k, f), Z = []; for (const n of L) { const id = own ? c + '|' + n : k === 'o' ? bd + '|' + n : n, z = (m.get(id) || []).filter(x => left[k].has(x)); if (!z.length) continue; for (const x of z) left[k].delete(x); Z.push(...(own ? z : names(z))); } if (Z.length) out.push({ k, lane, ...(bd ? { bd } : {}), ...(own ? { c, C: Z[0].C } : {}), L: Z, at: 0, n: -1 }); } }
  const P = plan(Object.fromEntries(Object.entries(left).map(([k, s]) => [k, [...s]])), Q, K, now), G = [...out, ...P.G]; return { G, u: [util(G, 'm'), util(G, 'a')] };
}
// групі після нового плану лишаємо час останньої перевірки її моделей, щоб коло не починалось спочатку
export function carry(G, old) { const at = new Map(); for (const g of old) for (const x of g.L) at.set(g.k + '|' + (g.bd || '') + '|' + (g.c || '') + '|' + x.m, g.at); for (const g of old) for (const x of g.L) for (const z of x.cs || [x]) { const k = g.k + '|' + (g.bd || '') + '|' + z.c + '|' + x.m; if (!at.has(k)) at.set(k, g.at); } for (const g of G) g.at = Math.min(...g.L.map(x => Math.min(...(x.cs || [x]).map(z => at.get(g.k + '|' + (g.bd || '') + '|' + (g.c || '') + '|' + x.m) ?? at.get(g.k + '|' + (g.bd || '') + '|' + z.c + '|' + x.m) ?? 0)))); return G; }
// відповідь не дійшла до need: ділимо групу за тим, що вже знаємо; модель, яка й сама не вміщається у спільний запит, питаємо по колекціях
export function split(G, g, Q, K, now) {
  const i = G.indexOf(g); if (i < 0 || !g.L) return []; const g0 = { k: g.k, lane: g.lane, ...(g.bd ? { bd: g.bd } : {}), ...(g.c ? { c: g.c, C: g.C } : {}) }; let N = [];
  if (g.L.length > 1) { const n = counter(Q, K, now); N = pack(g.L, n, g0); if (N.length < 2) { const L = [...g.L].sort((a, b) => a.need - b.need), h = L.length >> 1; N = [L.slice(0, h), L.slice(h)].map(L => ({ ...g0, L, at: 0, n: -1 })); } }
  else if (!g.c && !g.bd && g.L[0].cs) N = g.L[0].cs.map(x => ({ k: g.k, lane: 'a', c: x.c, C: x.C, L: [x], at: 0, n: -1 })); else if (g.c && g.lane === 'a') N = [{ ...g0, lane: 'm', L: g.L, at: 0, n: -1 }]; if (!N.length) return [];
  for (const z of N) z.at = z.L.every(x => x.need <= g.top) ? now : now - PER[g.k] * 1e3; G.splice(i, 1, ...N); return N;
}
export const pathOf = g => `search/${g.lane === 'a' ? 'all' : 'mrkt'}/${g.C ? E(g.C) : 'all-collections'}${g.L || g.bd ? '?' : ''}${g.bd ? 'backdrops=' + E(g.bd) + (g.L ? '&' : '') : ''}${g.L ? 'models=' + E(g.L.map(x => x.M).join(',')) : ''}`;
// чия черга: група, яка найдовше чекає відносно свого строку
export function next(G, lane, now, slow = 1) { let b = null, v = 1; for (const g of G) { if (g.lane !== lane) continue; const r = (now - g.at) / ((g.per || PER[g.k]) * 1e3 * slow); if (r >= v) { v = r; b = g; } } return b; }
// біля флору кожної колекції, всі маркети: звідси звичайні лоти стрічки
export const floors = K => [...K.c.values()].sort((a, b) => b.vol - a.vol).map((x, i) => ({ k: 'c', lane: 'a', c: nk(x.c), C: x.c, per: CPER(i), at: 0, n: -1 }));
