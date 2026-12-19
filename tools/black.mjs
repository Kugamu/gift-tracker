// Чорний фон: скільки зазвичай платять і чи є на модель ажіотаж.
export const nk = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
// Посилання одразу на лот у маркеті (Satellite не завжди віддає link)
export const lotLink = x => x.giftId && x.market === 'mrkt' ? 'https://t.me/mrkt/app?startapp=' + encodeURIComponent(x.giftId)
  : x.giftId && x.market === 'portals' ? 'https://t.me/portals/market?startapp=gift_' + encodeURIComponent(x.giftId)
  : x.link || (x.slug ? 'https://t.me/nft/' + encodeURIComponent(x.slug) : '');
export const isBlack = b => /^(black|onyx black)$/i.test(b || '');

// Продажі на чорному фоні за 7 днів, окремо Black і Onyx Black: [колекція, фон, n, p25, медіана, p75]; і по моделі: [колекція, модель, фон, n, медіана, найдорожчий].
// Детальна історія містить лише 20–1000 TON, тож беремо колекції, де найдешевший чорний помітно вище 20 — інакше ціна була б завищена.
export function blackStats(D) {
  const c = {}, m = {}, r2 = v => Math.round(v * 100) / 100, s = a => a.sort((x, y) => x - y), q = (a, p) => a[Math.min(a.length - 1, Math.floor(a.length * p))];
  for (const x of D.s) { const b = D.bds[x[5]]; if (!isBlack(b)) continue; (c[x[2] + '|' + b] ||= []).push(x[4]); (m[x[2] + '|' + x[3] + '|' + b] ||= []).push(x[4]); }
  const bk = [], bm = [];
  for (const [k, a] of Object.entries(c)) { s(a); if (a.length < 5 || a[0] < 25) continue; const [i, b] = k.split('|'); bk.push([D.cols[i], b, a.length, r2(q(a, .25)), r2(q(a, .5)), r2(q(a, .75))]); }
  const okc = new Set(bk.map(x => x[0] + '|' + x[1]));
  for (const [k, a] of Object.entries(m)) { s(a); const [i, j, b] = k.split('|'); if (okc.has(D.cols[i] + '|' + b)) bm.push([D.cols[i], D.mods[j], b, a.length, r2(a[(a.length - 1) >> 1]), a[a.length - 1]]); }
  return { bk, bm };
}

// Ажіотаж моделі: число підписок у Gift Satellite. avg — середнє по моделях колекції, place — місце від найпопулярнішої.
export function heat(load, col, model) {
  const key = Object.keys(load || {}).find(k => nk(k) === nk(col)); if (!key) return null;
  const by = load[key].byModel || {}, v = Object.values(by).map(Number); if (!v.length) return null;
  const mk = Object.keys(by).find(k => nk(k) === nk(model)), n = mk ? +by[mk] : 0;
  return { n, avg: v.reduce((a, b) => a + b, 0) / v.length, place: v.filter(x => x > n).length + 1, of: v.length };
}

// Вчимось, наскільки дорожче продають модель залежно від ажіотажу (у скільки разів він вищий за середній по колекції).
// Множник — нижня чверть: 75% таких продажів були дорожчі. Лише від 30 продажів у групі.
export const STEPS = [2, 1.5, 1];
export function heatFactors(D, S, load) {
  const g = STEPS.map(() => []), memo = {};
  for (const x of D.s) { const b = D.bds[x[5]]; if (!isBlack(b)) continue; const c = D.cols[x[2]], r = S.bk.find(z => z[0] === c && z[1] === b); if (!r) continue;
    const k = x[2] + '|' + x[3], h = memo[k] === undefined ? (memo[k] = heat(load, c, D.mods[x[3]])) : memo[k]; if (!h || !h.avg) continue; const i = STEPS.findIndex(t => h.n / h.avg >= t); if (i >= 0) g[i].push(x[4] / r[4]); }
  return g.map((v, i) => { v.sort((a, b) => a - b); return v.length >= 30 ? [STEPS[i], v.length, Math.round(v[Math.floor(v.length * .25)] * 100) / 100, Math.round(v[v.length >> 1] * 100) / 100] : [STEPS[i], v.length, 1, 1]; });
}

// Опорна ціна. Головне — реальні продажі цієї ж моделі на цьому ж фоні: від 3 — їх медіана; 1–2 замало, тож беремо нижчу з цін: їх медіана або звичайна ціна чорного в колекції.
// Якщо таких не було — медіана чорного × множник за ажіотаж, але не вище верхньої чверті чорних цієї колекції:
// надбавка за ажіотаж є не в кожній колекції.
export function blackRef(S, hf, h, col, model, bd) {
  const a = (S.bm || []).find(x => x[0] === col && nk(x[1]) === nk(model) && nk(x[2]) === nk(bd)), c = (S.bk || []).find(x => x[0] === col && nk(x[1]) === nk(bd));
  if (a && a[3] >= 3) return { p: a[4], n: a[3], own: true };
  if (!c || !h || !h.avg) return null;
  const f = hf.find(z => h.n / h.avg >= z[0]); if (!f) return null;
  const top = Math.min(c[4] * Math.max(1, f[2]), c[5]);
  return a ? { p: Math.round(Math.min(a[4], top) * 100) / 100, n: a[3], own: true } : { p: Math.round(top * 100) / 100, n: c[2], own: false };
}

// Чи влучає прогноз: для кожного продажу чорного з ажіотажем рахуємо опорну ціну лише з попередніх продажів
export function backtest(D, load, hf) {
  const s = D.s.filter(x => isBlack(D.bds[x[5]])).sort((a, b) => a[0] - b[0]), out = { own3: [], own12: [], col: [] };
  for (let i = Math.floor(s.length / 2); i < s.length; i++) {
    const x = s[i], c = D.cols[x[2]], m = D.mods[x[3]], bd = D.bds[x[5]], h = heat(load, c, m); if (!h || !h.avg || h.n < h.avg) continue;
    const r = blackRef(blackStats({ ...D, s: s.slice(0, i).filter(z => z[2] === x[2] && z[5] === x[5]) }), hf, h, c, m, bd); if (r) out[r.own ? (r.n >= 3 ? 'own3' : 'own12') : 'col'].push(x[4] / r.p);
  }
  return Object.fromEntries(Object.entries(out).map(([k, v]) => { v.sort((a, b) => a - b); const q = p => v.length ? Math.round(v[Math.floor(v.length * p)] * 100) / 100 : null; return [k, { n: v.length, p10: q(.1), p25: q(.25), med: q(.5), above95: v.length ? Math.round(v.filter(z => z >= .95).length / v.length * 100) : null }]; }));
}
