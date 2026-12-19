// Навчання на продажах. Щоразу, коли приходять нові продажі, правила перевіряються заново на минулому:
// «якби о T поставив ордер за X і потім виставив за Y — чи спрацювало б?» Порада потрапляє в додаток,
// лише якщо на минулих продажах вона давала плюс. Параметри для кожної перевірки беруться тільки з того, що було ДО неї.
import fs from 'node:fs';

const q = (a, p) => a[Math.min(a.length - 1, Math.floor(a.length * p))]; // a — відсортований
const r2 = v => Math.round(v * 100) / 100;
export const CFG = { FEE: 0.02, LOOK: 24 * 60, STEP: 120, FILL: 6 * 60, SELL: 12 * 60, MIN: 8, BAND: 1.12, LO: 50, HI: 500,
  QB: [.1, .25, .4], QS: [.5, .65, .8], K: 6 };

// «звичайні» продажі: без чорних фонів і без рідкісних моделей (усе, що помітно дорожче за дешевий край)
export function band(a, C = CFG) {
  if (a.length < C.MIN) return null;
  const s = a.map(x => x.p).sort((x, y) => x - y), lo = q(s, .1), b = s.filter(p => p >= lo * .9 && p <= lo * C.BAND);
  return b.length >= C.MIN ? { b, top: lo * C.BAND, lo } : null;
}

// що сталося б із порадою, даною о t: [результат TON, хв до покупки, хв до продажу] | null — ще зарано судити | 0 — ордер не спрацював
export function outcome(S, t, X, Y, top, end, C = CFG) {
  if (t + C.FILL + C.SELL > end) return null; // судимо лише після повного строку: інакше швидкі вдачі видно раніше за невдачі
  const f = S.find(x => x.t > t && x.t <= t + C.FILL && x.p <= X);
  if (!f) return 0;
  // продаж: двоє покупців заплатили не менше за Y за звичайний подарунок (перший міг узяти чужий лот)
  let k = 0;
  for (const x of S) { if (x.t <= f.t) continue; if (x.t > f.t + C.SELL) break; if (x.p <= top && x.p >= Y && ++k === 2) return [Y * (1 - C.FEE) - X, f.t - t, x.t - f.t]; }
  // не продалось за час — виходимо за дешевою ціною цього ж часу
  const e = S.filter(x => x.t > f.t && x.t <= f.t + C.SELL && x.p <= top).map(x => x.p).sort((a, b) => a - b);
  return [(e.length ? q(e, .1) : X * .95) * (1 - C.FEE) - X, f.t - t, C.SELL];
}

export function learn(D, C = CFG) {
  const bk = new Set(D.bds.map((b, i) => /^(black|onyx black)$/i.test(b) ? i : -1).filter(i => i >= 0));
  const G = {}; let end = 0, beg = Infinity;
  for (const x of D.s) { end = Math.max(end, x[0]); beg = Math.min(beg, x[0]); if (bk.has(x[5])) continue; const k = x[2] + '|' + x[1]; (G[k] || (G[k] = [])).push({ t: x[0], p: x[4] }); }
  for (const k in G) G[k].sort((a, b) => a.t - b.t);
  const V = []; for (const b of C.QB) for (const s of C.QS) V.push([b, s]);
  // 1) усі перевірки: (ринок, час, варіант) → результат
  const T = [], per = {};
  for (const k in G) {
    const S = G[k], R = per[k] = [];
    for (let t = end; t > beg + 6 * 60; t -= C.STEP) {
      const B = band(S.filter(x => x.t <= t && x.t > t - C.LOOK), C); if (!B || B.lo < C.LO || B.lo > C.HI) continue;
      R.push({ t, v: V.map(([b, s]) => { const X = r2(q(B.b, b) + .01), Y = r2(q(B.b, s)); return { X, Y, o: Y * (1 - C.FEE) > X ? outcome(S, t, X, Y, B.top, end, C) : t + C.FILL + C.SELL > end ? null : '-' }; }) }); // '-' — різниця замала, порада не давалася б
    }
    R.reverse(); for (const r of R) T.push([k, r]);
  }
  T.sort((a, b) => a[1].t - b[1].t);
  // 2) який варіант обрати на момент t: середній результат завершених до t перевірок цієї колекції + спільний досвід усіх
  const val = o => o === 0 || o === '-' ? 0 : o[0], HOR = C.FILL + C.SELL;
  const pick = (k, t) => {
    const g = V.map(() => [0, 0]), me = V.map(() => [0, 0]);
    for (const [kk, r] of T) { if (r.t + HOR > t) break; r.v.forEach((v, i) => { if (v.o === null) return; const rel = val(v.o) / v.X * 100; g[i][0] += rel; g[i][1]++; if (kk === k) { me[i][0] += rel; me[i][1]++; } }); }
    let bi = -1, bs = -Infinity; V.forEach((_, i) => { if (!g[i][1]) return; const s = (me[i][0] + C.K * g[i][0] / g[i][1]) / (me[i][1] + C.K); if (s > bs) { bs = s; bi = i; } });
    return bi < 0 ? null : { i: bi, s: bs };
  };
  // 3) чесна перевірка: порада о t обрана лише за тим, що було відомо до t
  const tips = [], all = { n: 0, fill: 0, win: 0, sum: 0, pct: 0 }, gate = { ...all }, hb = [0, 1, 2, 3].map(() => [0, 0, 0]); // hb — по 6-годинних блоках UTC: [спрацювало, у плюс, сума %]
  // «перевірена» колекція: від 8 спрацьованих ордерів, ≥80% у плюс, плюс у середньому й за останні 4 —
  // слабше правило (3 і 60%) не витримало просідання ринку 17 грудня
  const sum = a => a.reduce((s, x) => s + x, 0), good = a => a.length >= 8 && a.filter(x => x > 0).length / a.length >= .8 && sum(a) > 0 && sum(a.slice(-4)) > 0;
  for (const k in per) {
    const past = []; // [коли стало відомо, результат]
    const R = per[k]; if (!R.length) continue; const h = { n: 0, fill: 0, win: 0, sum: 0, pct: 0, hrs: [] };
    for (const r of R) { const p = pick(k, r.t); if (!p || p.s <= 0) continue; const v = r.v[p.i]; if (v.o === null || v.o === '-') continue;
      const g = good(past.filter(z => z[0] <= r.t && z[1] !== 0).map(z => z[1])); past.push([r.t + HOR, v.o === 0 ? 0 : v.o[0]]);
      if (g) { gate.n++; if (v.o !== 0) { gate.fill++; gate.sum += v.o[0]; gate.pct += v.o[0] / v.X * 100; if (v.o[0] > 0) gate.win++; const z = hb[Math.floor(r.t / 360) % 4]; z[0]++; if (v.o[0] > 0) z[1]++; z[2] += v.o[0] / v.X * 100; } }
      h.n++; if (v.o !== 0) { h.fill++; h.sum += v.o[0]; h.pct += v.o[0] / v.X * 100; if (v.o[0] > 0) { h.win++; h.hrs.push((v.o[1] + v.o[2]) / 60); } } }
    for (const z of ['n', 'fill', 'win', 'sum', 'pct']) all[z] += h[z];
    const r = R[R.length - 1], p = pick(k, end + 1); if (r.t < end || !p) continue;
    const [c, m] = k.split('|').map(Number), v = r.v[p.i];
    h.hrs.sort((a, b) => a - b);
    tips.push({ c: D.cols[c], m: m ? 'portals' : 'mrkt', x: v.X, y: v.Y, pr: r2(v.Y * (1 - C.FEE) - v.X), n: h.n, f: h.fill, w: h.win, avg: h.fill ? r2(h.sum / h.fill) : null,
      h: h.hrs.length ? Math.round(q(h.hrs, .5)) : null, d: G[k].filter(x => x.t > end - 24 * 60).length, s: r2(p.s), ok: good(past.filter(z => z[1] !== 0).map(z => z[1])) ? 1 : 0 });
  }
  return { at: new Date(end * 6e4).toISOString(), from: new Date(beg * 6e4).toISOString(), all: { ...all, sum: r2(all.sum), pct: r2(all.pct) }, gate: { ...gate, sum: r2(gate.sum), pct: r2(gate.pct) }, hb, tips };
}

// Дешеві (25–50 TON) і дорожчі (50–500) колекції вчаться окремо: поводяться вони по-різному
export function learnAll(D) {
  const a = learn(D, { ...CFG, LO: 25, HI: 49.99 }), b = learn(D), add = k => Object.fromEntries(Object.keys(b[k]).map(z => [z, r2(a[k][z] + b[k][z])]));
  const key = x => x.c + '|' + x.m, have = new Set(b.tips.map(key));
  return { ...b, all: add('all'), gate: add('gate'), gates: [a.gate, b.gate], hb: b.hb.map((z, i) => z.map((v, j) => r2(v + a.hb[i][j]))), tips: [...b.tips, ...a.tips.filter(x => !have.has(key(x)))] };
}

if (process.argv[1] && process.argv[1].endsWith('learn.mjs')) {
  const L = learnAll(JSON.parse(fs.readFileSync(process.argv[2], 'utf8')));
  console.log(L.from, '→', L.at, 'усі', L.all, 'перевірені', L.gate, L.gates);
  console.table(L.tips.sort((a, b) => (b.avg ?? -9) * b.f - (a.avg ?? -9) * a.f).slice(0, 30));
}
