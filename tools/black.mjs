// Чорний фон: скільки зазвичай платять і чи є на модель ажіотаж.
export const nk = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
export const isBlack = b => /^(black|onyx black)$/i.test(b || '');

// Продажі на чорному фоні за 7 днів, окремо Black і Onyx Black: [колекція, фон, n, p25, медіана]; і по моделі від 3 продажів.
// Детальна історія містить лише 20–1000 TON, тож беремо колекції, де найдешевший чорний помітно вище 20 — інакше ціна була б завищена.
export function blackStats(D) {
  const c = {}, m = {}, r2 = v => Math.round(v * 100) / 100, s = a => a.sort((x, y) => x - y), q = (a, p) => a[Math.min(a.length - 1, Math.floor(a.length * p))];
  for (const x of D.s) { const b = D.bds[x[5]]; if (!isBlack(b)) continue; (c[x[2] + '|' + b] ||= []).push(x[4]); (m[x[2] + '|' + x[3] + '|' + b] ||= []).push(x[4]); }
  const bk = [], bm = [];
  for (const [k, a] of Object.entries(c)) { s(a); if (a.length < 5 || a[0] < 25) continue; const [i, b] = k.split('|'); bk.push([D.cols[i], b, a.length, r2(q(a, .25)), r2(q(a, .5))]); }
  for (const [k, a] of Object.entries(m)) { s(a); if (a.length < 3) continue; const [i, j, b] = k.split('|'); bm.push([D.cols[i], D.mods[j], b, a.length, r2(q(a, .5)), a[0]]); }
  return { bk, bm };
}

// Ажіотаж моделі: число підписок у Gift Satellite. avg — середнє по моделях колекції, place — місце від найпопулярнішої.
export function heat(load, col, model) {
  const key = Object.keys(load || {}).find(k => nk(k) === nk(col)); if (!key) return null;
  const by = load[key].byModel || {}, v = Object.values(by).map(Number); if (!v.length) return null;
  const mk = Object.keys(by).find(k => nk(k) === nk(model)), n = mk ? +by[mk] : 0;
  return { n, avg: v.reduce((a, b) => a + b, 0) / v.length, place: v.filter(x => x > n).length + 1, of: v.length };
}

// Опорна ціна: та сама модель на тому ж фоні (≥3 продажі), інакше дешева чверть чорних продажів колекції
export function blackRef(S, col, model, bd) {
  const a = (S.bm || []).find(x => x[0] === col && nk(x[1]) === nk(model) && nk(x[2]) === nk(bd)); if (a) return { p: a[4], n: a[3], own: true };
  const c = (S.bk || []).find(x => x[0] === col && nk(x[1]) === nk(bd)); return c ? { p: c[3], n: c[2], own: false } : null;
}
