// «Спрос»: кого в Satellite почали чекати більше, а ціна ще стоїть (так попросив користувач 30.12).
// filters-load показує лише, скільки людей чекають модель зараз, без історії. Тож історію збираємо самі: знімок двічі на добу, чотири доби.
// Чи ростуть потім такі ціни, наперед не відомо, тому збирач сам себе перевіряє: що стало з ціною відібраних за три доби проти решти моделей
import { nk } from './black.mjs';
const MIN = 6e4, DAY = 1440, r1 = v => Math.round(v * 10) / 10;
export const EVERY = 11.5 * 60, KEEP = 9, LOW = 30, HIGH = 1500, MORE = .25, LEAST = 4, FLAT = .05, WAIT = 3 * DAY;
// H: t — хвилини знімків, w — { 'колекція|модель': [скільки чекають, …] }, p — те саме з найдешевшим лотом. W — filters-load, F — { колекція: { модель: ціна } }
export function snap(H, W, F, now) {
  H.t ||= []; H.w ||= {}; H.p ||= {}; const m = Math.round(now / MIN); if (m - (H.t.at(-1) ?? -1e9) < EVERY) return false; H.t.push(m); const n = H.t.length, put = (o, k, v) => { const a = o[k] ||= []; while (a.length < n - 1) a.push(0); a.push(v); };
  for (const [c, z] of Object.entries(W || {})) for (const [name, v] of Object.entries(z?.byModel || {})) { const k = nk(c) + '|' + nk(name), p = F[nk(c)]?.[nk(name)] || 0; if (H.w[k] || p >= LOW && p <= HIGH) { put(H.w, k, +v || 0); put(H.p, k, r1(p)); } }
  const cut = Math.max(0, n - KEEP); H.t = H.t.slice(cut); for (const o of [H.w, H.p]) for (const k of Object.keys(o)) { while (o[k].length < n) o[k].push(0); o[k] = o[k].slice(cut); if (!o[k].some(Boolean)) delete o[k]; } return true;
}
// зростання: зараз проти знімка 1–3 доби тому, беремо найбільше. now — теперішні числа, F — теперішні ціни
export function rising(H, W, F, now) {
  const m = now / MIN, out = []; for (const [c, z] of Object.entries(W || {})) for (const [name, v] of Object.entries(z?.byModel || {})) {
    const k = nk(c) + '|' + nk(name), a = H.w?.[k], p = F[nk(c)]?.[nk(name)] || 0; if (!a || p < LOW || p > HIGH) continue; let r = null;
    H.t.forEach((t, i) => { const d = m - t, was = a[i], q = H.p[k]?.[i]; if (d < 20 * 60 || d > 3.3 * DAY || !was || !q) return; const g = (+v - was) / was; if (+v - was >= LEAST && g >= MORE && !(r?.g >= g)) r = { c, m: name, n: +v, was, g, d: Math.round(d / 60), p: r1(p), q }; }); if (r) out.push({ ...r, ch: r.p / r.q - 1 });
  } return out.sort((a, b) => b.g * Math.sqrt(b.n) - a.g * Math.sqrt(a.n));
}
export const calm = L => L.filter(x => x.ch >= -.15 && x.ch <= FLAT);
// кого чекають найбільше проти своєї колекції: видно одразу, без історії
export function wanted(W, F) { const L = []; for (const [c, z] of Object.entries(W || {})) { const M = Object.entries(z?.byModel || {}), avg = M.reduce((a, x) => a + (+x[1] || 0), 0) / Math.max(1, M.length); for (const [name, v] of M) { const p = F[nk(c)]?.[nk(name)] || 0; if (p >= 50 && p <= HIGH && +v >= 15) L.push({ c, m: name, n: +v, avg: Math.round(avg), p: r1(p) }); } } return L.sort((a, b) => b.n / (b.avg + 3) * Math.sqrt(b.n) - a.n / (a.avg + 3) * Math.sqrt(a.n)); }
// самоперевірка. C.l — [[ключ, хвилина, ціна], …] відібрані, C.n — [відібраних перевірено, з них подорожчали від 2%, решти перевірено, з них подорожчали]
export function check(C, L, H, F, now) {
  C.l ||= []; C.n ||= [0, 0, 0, 0]; const m = Math.round(now / MIN), at = k => { const [c, x] = k.split('|'); return F[c]?.[x] || 0; }, done = C.l.filter(x => m - x[1] >= WAIT); if (done.length) { let all = 0, up = 0; const i = H.t.findIndex(t => Math.abs(m - t - WAIT) <= 8 * 60); if (i >= 0) for (const [k, a] of Object.entries(H.p)) { const p = at(k); if (a[i] && p) { all++; if (p >= a[i] * 1.02) up++; } }
    for (const [k, , p] of done) { const v = at(k); if (v) { C.n[0]++; if (v >= p * 1.02) C.n[1]++; } } if (all) { C.n[2] += all; C.n[3] += up; } C.l = C.l.filter(x => m - x[1] < WAIT); }
  const have = new Set(C.l.map(x => x[0])); for (const x of L.slice(0, 30)) { const k = nk(x.c) + '|' + nk(x.m); if (!have.has(k)) C.l.push([k, m, x.p]); } return C;
}
