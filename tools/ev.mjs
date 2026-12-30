// Події живого ефіру: спільне для бота (live.mjs) і сторінки (live.js).
// Подія: k — l новий лот, d нова ціна лота, s продаж, w виграш у Lucky Buy; t — коли сталося (мс); c, m, b — колекція, модель, фон; no — номер; p — ціна (для w — скільки заплатили); mk — маркет;
// t4 — тир подарунка, val — сама модель цінна (A і вище) і її ціну видно з продажів, mono — фон у колір моделі, lock — поки не можна вивести з маркету; y — скільки такий зазвичай коштує, f — флор моделі без завищених лотів; g — стара ціна (d) або повна ціна (w); r — перепродали: [ціна, коли, маркет]; id — подарунок на маркеті, для посилання (l, d і w; у w — там, де він зараз)
export const KIND = ['l', 'd', 's', 'w'], MKS = ['mrkt', 'portals', 'telegram', ''], TIER = ['B', 'A', 'S', 'S+'];
const nk = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, ''), r2 = v => Math.round((+v || 0) * 100) / 100;
export const slugOf = (c, no) => String(c).replace(/[^A-Za-z0-9]/g, '') + '-' + no, keyOf = e => e.k + '|' + nk(e.c) + '-' + e.no + '|' + Math.floor(e.t / 1e3), black = b => /^(black|onyx black)$/i.test(b || '');
// файл: назви один раз, події — короткі рядки. Час — цілі секунди від t0, тож з різних файлів та сама подія читається однаково
export function pack(L, now, more = {}) {
  const t0 = Math.floor(now / 1e3), D = [[], [], []], I = D.map(() => new Map()), id = (j, v) => { let i = I[j].get(v); if (i === undefined) I[j].set(v, i = D[j].push(v) - 1); return i; }, sec = t => t0 - Math.floor(t / 1e3);
  const e = L.map(x => { const mk = MKS.indexOf(x.mk), a = [KIND.indexOf(x.k), sec(x.t), id(0, x.c), id(1, x.m || ''), id(2, x.b || ''), x.no, r2(x.p), mk < 0 ? 3 : mk, (x.t4 || 0) | (x.mono ? 4 : 0) | (x.lock ? 8 : 0) | (x.val ? 16 : 0), r2(x.y), r2(x.f), r2(x.g)]; if (x.k === 'w' ? x.r : (x.k === 'l' || x.k === 'd') && x.id) a.push(...(x.k === 'w' ? [r2(x.r[0]), sec(x.r[1]), Math.max(0, MKS.indexOf(x.r[2]))] : [x.id])); return a; });
  const W = L.filter(x => x.k === 'w').map(x => x.id || ''); // окремо від рядків, щоб стара сторінка читала файл як раніше
  return { v: 1, t: now, c: D[0], m: D[1], b: D[2], e, ...(W.some(Boolean) ? { i: W } : {}), ...more };
}
export function unpack(j) {
  const t0 = Math.floor(j.t / 1e3), at = s => (t0 - s) * 1e3; let wn = 0;
  return (j.e || []).map(a => { const k = KIND[a[0]], x = { k, t: at(a[1]), c: j.c[a[2]], m: j.m[a[3]], b: j.b[a[4]], no: a[5], p: a[6], mk: MKS[a[7]], t4: a[8] & 3, mono: !!(a[8] & 4), lock: !!(a[8] & 8), val: !!(a[8] & 16), y: a[9], f: a[10], g: a[11] }; if (k === 'w') { const i = j.i?.[wn++]; if (i) x.id = i; if (a.length > 12) x.r = [a[12], at(a[13]), MKS[a[14]]]; } else if (a[12]) x.id = a[12]; return x; });
}
// на скільки відсотків ціна відрізняється від звичайної (або, якщо її немає, від найдешевшого лота моделі); null — порівняти ні з чим
export const vs = (e, by = 'y') => { const z = by === 'y' ? e.y : e.f, p = e.k === 'w' ? e.g : e.p; return z > 0 && p > 0 ? (p / z - 1) * 100 : null; };
// фільтр стрічки. Порожній список — «будь-що». k — види подій, mk — маркети, t — тири моделей, c — колекції, m — моделі «колекція|модель», b — фони, mono — лише монохром, any — досить одного з: sp (S+), s (S), m (монохром), lo, hi — ціна, u — не дорожче звичайної на u%, fl — не дорожче найдешевшого лота моделі на fl%
export function pass(e, F) {
  const has = (L, v) => !L?.length || L.includes(v), p = e.k === 'w' ? e.g : e.p; if (!has(F.k, e.k) || !has(F.mk, e.mk) || !has(F.t, e.t4) || !has(F.c, nk(e.c)) || F.lo && p < F.lo || F.hi && p > F.hi) return false;
  if (F.any?.length && !F.any.some(k => k === 'm' ? e.mono : e.t4 === (k === 'sp' ? 3 : 2))) return false;
  if (F.m?.length && F.m.some(x => x.startsWith(nk(e.c) + '|')) && !F.m.includes(nk(e.c) + '|' + nk(e.m))) return false;
  if (F.b?.length || F.mono) if (!(F.mono && e.mono || F.b?.includes(nk(e.b)))) return false;
  if (F.u != null && F.u !== '') { const d = vs(e); if (d == null || d > +F.u + 1e-9) return false; } if (F.fl != null && F.fl !== '') { const d = vs(e, 'f'); if (d == null || d > +F.fl + 1e-9) return false; } return true;
}

// ---- алерти: одне правило для бота і для сторінки, яка показує, що прийшло б із такими налаштуваннями ----
// sp, s — лоти S+ і S; x — цінна модель дешевша за свою ціну; m — монохром; cs — звичайні лоти колекцій S і S+ біля флору; lo, hi — ціна; ov — на скільки % лот S може бути дорожчим за звичайну ціну, 999 — будь-який;
// ml — монохроми від якої ціни; mo — на скільки % монохром дорожчий за флор; mb — флор чого: m моделі, c колекції; c — лише ці колекції
// pl — S і S+ (і монохроми таких моделей) лише тоді, коли перепродаж дає плюс: 30.12 користувач попросив «тільки плюсові». За добу зі 113 лотів 59 стояли дорожче звичайної ціни; звичайні монохроми це не чіпає
// Межа 50 TON: від 20 на MRKT за добу виставляють близько 200 таких лотів, від 50 — близько 60 (29.12), а чат має лишатись читабельним
export const SET = { on: 1, sp: 1, s: 1, pl: 1, x: 1, m: 1, cs: 0, lo: 50, hi: 0, ov: 10, ml: 50, mo: 10, mb: 'm', c: [] };
const lim = (v, a, b, d) => { const n = Math.round(+v * 100) / 100; return Number.isFinite(n) ? Math.min(b, Math.max(a, n)) : d; };
export function clean(s) { const o = { ...SET, ...s }; return { ...Object.fromEntries(['on', 'sp', 's', 'pl', 'x', 'm', 'cs'].map(k => [k, o[k] ? 1 : 0])), lo: lim(o.lo, 0, 1e5, SET.lo), hi: lim(o.hi, 0, 1e6, 0), ov: lim(o.ov, 0, 999, SET.ov), ml: lim(o.ml, 0, 1e5, SET.ml), mo: lim(o.mo, 0, 100, SET.mo), mb: o.mb === 'c' ? 'c' : 'm', c: [...new Set((Array.isArray(o.c) ? o.c : []).map(nk).filter(Boolean))].slice(0, 150) }; }
// x — цінна модель хоча б на 10% дешевша за свою ціну і з плюсом від 2 TON: користувач просив надсилати такі як S+. FEE: покупець на MRKT платить на 2% більше, ніж вписав продавець. col — {t тир, floor флор} колекції
// plus — чистий прибуток, заради якого варто писати: від 2 TON і від 5% ціни. Менше — це похибка самої «звичайної ціни»
export const DEAL = .9, LEAST = 2, EDGE = .05, FEE = 1.02, gainOf = e => e.y > 0 ? e.y / FEE - e.p : 0, plus = (gain, p) => gain >= LEAST && gain >= p * EDGE - 1e-9;
export function judge(e, s, col) {
  if (!s.on || e.mk !== 'mrkt' || !(e.p > 0) || s.hi && e.p > s.hi || s.c.length && !s.c.includes(nk(e.c))) return ''; const up = 1e-9, big = e.p >= s.lo, ok = !s.pl || !(e.t4 > 1) || e.val && plus(gainOf(e), e.p);
  if (big && s.x && e.val && e.p <= e.y * DEAL && gainOf(e) >= LEAST) return 'x'; if (big && ok && (e.t4 === 3 && s.sp || e.t4 === 2 && s.s) && (s.ov >= 999 || e.p <= e.y * (1 + s.ov / 100) + up)) return 's';
  const f = s.mb === 'c' ? col?.floor : e.f; if (ok && s.m && e.mono && f > 0 && e.p >= s.ml && e.p <= f * (1 + s.mo / 100) + up) return 'm'; return big && s.cs && col?.t >= 2 && col.floor > 0 && e.p <= col.floor * 1.03 + up ? 'c' : '';
}
