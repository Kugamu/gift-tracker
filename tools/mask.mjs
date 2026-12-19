// Маски (Myth Mask) на чорному фоні: звичайна ціна за 48 годин, ціни моделей і ордер, перевірений на минулих продажах.
const s = a => [...a].sort((x, y) => x - y), q = (a, p) => s(a)[Math.floor((a.length - 1) * p)], r2 = v => Math.round(v * 100) / 100;
const FEE = 0.02, LOOK = 1440, FILL = 720, SELL = 1440;

// ордер за 25% цін доби, продаж за 60%; null — замало продажів або різниця менша за 2%
export function maskOrder(A, t) {
  const h = A.filter(x => x[0] <= t && x[0] > t - LOOK).map(x => x[4]); if (h.length < 8) return null;
  const x = r2(q(h, .25) + .01), y = r2(q(h, .6)), pr = r2(y * (1 - FEE) - x);
  return pr >= x * .02 ? { x, y, pr, top: q(h, .5) * 1.2 } : null;
}
// що було б після поради о t: 0 — ордер не спрацював, інакше результат у TON (продаж — лише якщо двоє заплатили не менше y)
function result(A, t, o) {
  const f = A.find(x => x[0] > t && x[0] <= t + FILL && x[4] <= o.x); if (!f) return 0;
  const n = A.filter(x => x[0] > f[0] && x[0] <= f[0] + SELL && x[4] <= o.top).map(x => x[4]);
  return n.filter(p => p >= o.y).length >= 2 ? o.pr : (n.length ? q(n, .2) : o.x * .95) * (1 - FEE) - o.x;
}
// звичайна ціна маски: рівень фону за 48 год; дорожча модель — за її власними продажами (від 3). Те саме правило в index.html (mskRef)
export function maskRef(Z, model) {
  const nk = v => String(v || '').toLowerCase().replace(/[^a-z0-9]/g, ''), o = Z.mods.find(m => nk(m[0]) === nk(model));
  return o && o[1] >= 3 && o[2] > Z.md * 1.15 ? { p: o[2], n: o[1], own: true } : { p: Z.md, n: Z.n, own: false };
}
export function maskStats(D) {
  const c = D.cols.indexOf('Myth Mask'), out = {}; if (c < 0) return out;
  const end = D.s.reduce((a, x) => Math.max(a, x[0]), 0);
  for (const b of ['Black', 'Onyx Black']) {
    const bi = D.bds.indexOf(b), A = D.s.filter(x => x[2] === c && x[5] === bi).sort((x, y) => x[0] - y[0]), last = A.filter(x => x[0] > end - 2880).map(x => x[4]); if (last.length < 10) continue;
    const M = {}, ord = {}; for (const x of A) (M[D.mods[x[3]]] ||= []).push(x[4]);
    for (const m of [0, 1]) {
      const S = A.filter(x => x[1] === m); if (!S.length) continue; let n = 0, f = 0, w = 0, sum = 0;
      for (let t = S[0][0] + LOOK; t <= end - FILL - SELL; t += 180) { const o = maskOrder(S, t); if (!o) continue; n++; const r = result(S, t, o); if (r) { f++; sum += r; if (r > 0) w++; } }
      const o = maskOrder(S, end); ord[m ? 'portals' : 'mrkt'] = { ...(o ? { x: o.x, y: o.y, pr: o.pr } : {}), n, f, w, avg: f ? r2(sum / f) : null, ok: f >= 6 && w / f >= .8 && sum > 0 ? 1 : 0 };
    }
    out[b] = { n: last.length, md: r2(q(last, .5)), lo: r2(q(last, .25)), ord, mods: Object.entries(M).map(([k, v]) => [k, v.length, r2(q(v, .5))]) };
  }
  return out;
}
