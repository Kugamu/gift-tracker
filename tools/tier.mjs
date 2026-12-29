// Тири B, A, S, S+ для моделей і колекцій. Спільне для збирача (scan.mjs), живої стрічки (live.mjs) і сторінки (live.html).
// Модель: у скільки разів вона дорожча за звичайний подарунок своєї колекції, з поправкою на рейтинг Satellite (так попросив користувач 29.12: «ціна моделі та рейтинг моделі в сателіт»).
// Колекція: ціна, обіг і той самий рейтинг проти інших колекцій.
// Лише за найдешевшим лотом рахувати не можна: 29.12 у моделей із флором ×6 і вище продажі були на рівні ×1, бо висів один завищений лот. Тому спершу продажі, а флор — лише стеля.
import { nk } from './black.mjs';
export const TIERS = ['B', 'A', 'S', 'S+'], CUT = [1.4, 2.5, 5], DAY = 864e5;
export const tierOf = k => CUT.reduce((a, c, i) => k >= c ? i + 1 : a, 0);
const q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor((s.length - 1) * p)] : 0; }, med = a => { const s = [...a].sort((x, y) => x - y), n = s.length; return n ? n % 2 ? s[n >> 1] : (s[n / 2 - 1] + s[n / 2]) / 2 : 0; }, r2 = v => Math.round(v * 100) / 100;

// продажу не було зовсім: віримо флору не більше, ніж зазвичай коштує така рідкість (дев'яносто відсотків моделей дешевші, 29.12)
const CAP = [[0, 8], [2, 12], [5, 4], [10, 1.9], [15, 1.45], [1e9, 1.3]], cap = r => CAP.find(x => r <= x[0])[1];
// У market.json лише продажі від 20 TON. Якщо модель стоїть дешевше, там видно самі винятки, а найгірший із них — перекидання грошей: на Portals подарунок купують по 10 TON і за хвилину «продають» по 250 (29.12: 43 рази за добу). Це не ціна
export const LOW = 21.5, sound = (y, f, g = 0) => { const t = Math.max(f, g); return t && t < LOW ? 0 : y; };
// s — продажі моделі [[мс тому, ціна], …] від новіших; y — звичайна ціна за тиждень, якщо її вже порахували; f — найдешевший лот; g — яким він зазвичай був за добу; base — звичайний подарунок колекції; r — рідкість у ‰, 0 — крафт
// Стеля — найдешевший лот, але не нижче за звичний: щойно виставлений зливний лот не має знизити ціну моделі, інакше саме його ми й проґавимо
export function worth({ s = [], y = 0, f = 0, g = 0, r = 20, base }) {
  const top = Math.max(f, g), u = sound(y, f, g), near = s.filter(x => x[0] < 45 * DAY).slice(0, 5).map(x => x[1]), old = s.slice(0, 3).map(x => x[1]), v = u || (near.length >= 2 ? med(near) : near[0] || med(old)), n = u ? 3 : near.length || (old.length ? .5 : 0);
  if (v) return { v: r2(top ? Math.min(v, top) : v), n };
  return top ? { v: r2(Math.min(top, cap(r) * base)), n: 0 } : { v: 0, n: 0 };
}
// звичайний подарунок: чверть моделей дешевші. Дорогі моделі на неї не впливають, а один зливний лот не занизить
export const ordinary = F => q(Object.values(F).filter(v => v > 0), .25);

// рейтинг Satellite — скільки людей чекають саме цю модель (filters-load), n; avg — середнє в колекції. Удвічі більший за середній важить як ціна ×1,25.
// Межі потрібні обидві: дуже дорогих моделей чекають мало (Scared Cat Obelisk коштує ×11, а чекають 16 проти середніх 18), і рейтинг не має їх опускати
export const lift = (n, avg) => Math.min(1.5, Math.max(.8, ((n + 3) / (avg + 3)) ** .35));

// ---- колекції: місце за ціною, за грошима, що обертаються за добу, і за рейтингом Satellite ----
// Головне — ціна (.7): Plush Pepe продають рідко, але це все одно найвищий тир. Тири — за місцем: S+ перші 8%, S до 24%, A до 52%
export const CCUT = [.52, .24, .08];
export function cols(L) { // L: [{ c, p — ціна, d — оборот за добу в TON, w — скільки людей її чекають }]
  const place = f => { const s = [...L].sort((a, b) => f(a) - f(b)), m = new Map(); s.forEach((x, i) => m.set(x, i / Math.max(1, s.length - 1))); return m; }, P = place(x => x.p || 0), V = place(x => x.d || 0), W = place(x => x.w || 0);
  const S = L.map(x => ({ ...x, v: .7 * P.get(x) + .2 * V.get(x) + .1 * W.get(x) })), at = new Map([...S].sort((a, b) => b.v - a.v).map((x, i) => [x, i / S.length])); return S.map(x => ({ ...x, t: CCUT.reduce((a, c, i) => at.get(x) < c ? i + 1 : a, 0) }));
}

export const usually = (a, f = 0) => { const L = (a || []).filter(v => v > 0); return L.length >= 2 ? med([...L, ...(f ? [f] : [])]) : 0; };

// ---- усе разом: рядки для tiers.json ----
// n — { ключ: назва колекції }, F — найдешевші лоти моделей { ключ: { модель: ціна } }, N — справжні назви моделей, R — звичайні ціни за тиждень { ключ: { модель: [будь-який фон, Black, Onyx] } } (відʼємна — приблизна),
// G — mods.json (рідкість, усі моделі), P — давніші продажі { ключ: { m: { модель: [[хвилина, ціна], …] } } }, W — filters-load, C — { ключ: { p — флор, d — оборот, b, o — звичайні ціни на Black і Onyx } }
// H — якими були найдешевші лоти моделей протягом доби { ключ: { модель: [ціна, …] } }
export function board({ n, F, N = {}, R = {}, G, P = {}, W = {}, C, H = {}, now }) {
  const min = now / 6e4, rows = [], CL = [], mods = Object.fromEntries((G?.c || []).map(x => [nk(x[0]), x[3]])), load = Object.fromEntries(Object.entries(W || {}).map(([c, z]) => [nk(c), z]));
  for (const [c, name] of Object.entries(n)) {
    const z = C[c]; if (!(z?.p > 0)) continue; const f = F[c] || {}, base = ordinary(f) || z.p, L = new Map(), by = Object.fromEntries(Object.entries(load[c]?.byModel || {}).map(([m, v]) => [nk(m), +v || 0]));
    for (const [m, r] of mods[c] || []) L.set(nk(m), { m, r }); for (const m of Object.keys(f)) if (!L.has(m)) L.set(m, { m: N[c]?.[m] || m, r: 20 }); const sum = Object.values(by).reduce((a, v) => a + v, 0), avg = sum / Math.max(1, L.size), i = CL.length, cnt = [0, 0, 0, 0];
    for (const [k, x] of L) { const u = Math.abs(R[c]?.[k]?.[0] || 0), s = (P[c]?.m?.[k] || []).map(a => [(min - a[0]) * 6e4, a[1]]), w = worth({ s, y: u, f: f[k] || 0, g: usually(H[c]?.[k], f[k]), r: x.r, base }); if (!w.v) { cnt[0]++; continue; } const h = by[k] || 0, K = w.v / base * lift(h, avg), t = tierOf(K); cnt[t]++;
      if (t) rows.push([i, x.m, t, w.v, w.n, Math.round(w.v / base * 10) / 10, h, r2(Math.abs(R[c]?.[k]?.[1] || 0)), r2(Math.abs(R[c]?.[k]?.[2] || 0)), x.r]); }
    CL.push({ c: name, p: z.p, d: z.d || 0, w: sum + (+load[c]?.noFilter || 0), row: [base, r2(z.p), Math.round(z.d || 0), r2(z.b || 0), r2(z.o || 0), cnt] });
  }
  return { t: now, c: cols(CL).map(x => [x.c, x.t, ...x.row, Math.round(x.v * 100)]), m: rows.sort((a, b) => b[2] - a[2] || b[3] - a[3]) };
}

// ---- давніші продажі: кого питати й що запамʼятати ----
// кандидати: схожі на дорожчі за звичайний, а продажів за тиждень замало
export const doubt = (M, base) => M.filter(x => !x.y && (x.f >= base * 1.3 || !x.f && x.r <= 5)).sort((a, b) => (b.f || 1e9) - (a.f || 1e9)).slice(0, 100).map(x => x.m);
// post — POST history/<колекція>; повертає { модель: [[мс тому, ціна], …] }. Спершу всі разом, потім окремо ті, кого серед останніх продажів не було
export async function past(post, c, models, { pages = 2, now = Date.now(), E = encodeURIComponent } = {}) {
  const R = Object.fromEntries(models.map(m => [nk(m), []])), seen = new Set(); let asked = 0;
  for (let W = models, k = 0; k < 2 && W.length; k++, W = models.filter(m => !R[nk(m)].length)) { let cur = null; for (let i = 0; i < pages; i++) { const r = await post('history/' + E(c), { models: W, sortBy: 'date', pageSize: 20, ...(cur ? { cursor: cur } : {}) }); asked++; if (!Array.isArray(r?.content)) return asked > 1 ? { R, asked, part: 1 } : null;
    for (const x of r.content) { const p = +x.normalizedPrice, a = R[nk(x.modelName)], t = now - Date.parse(x.soldAt), id = x.slug + x.soldAt; if (!a || !(p > 0) || x.kind === 'lucky_buy' || x.gamble === true || seen.has(id)) continue; seen.add(id); a.push([t, r2(p)]); } cur = r.nextCursor; if (!cur) break; } }
  for (const a of Object.values(R)) { a.sort((x, y) => x[0] - y[0]); a.length = Math.min(a.length, 6); } return { R, asked };
}
