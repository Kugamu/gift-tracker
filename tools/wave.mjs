// «Начали скупать»: за годину продажів у рази більше, ніж зазвичай, а ціна колекції вже рушила вгору, але ще не злетіла.
// Перевірка на 17–23.12: 19 сплесків, за добу 6 разів +3% і більше, 4 рази дешевше — сигнал слабкий, тому в повідомленні чесно пишемо, що було після попередніх.
import { isBlack } from './black.mjs';
export const K = 4, MIN = 15, UP = [1, 12], QUIET = 720; // у K разів, не менше MIN продажів, ціна +UP%, не частіше ніж раз на QUIET хв
const q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor((s.length - 1) * p)]; }, W = (a, f, t) => a.filter(x => x[0] > f && x[0] <= t);
const P = a => a.map(x => x[4]), DAY = 1440;
export function byCol(D) { const o = {}; for (const x of D.s) if (!isBlack(D.bds[x[5]])) (o[x[2]] ||= []).push(x); for (const k in o) { o[k].sort((a, b) => a[0] - b[0]); if (q(P(o[k]), .02) < 21) delete o[k]; } return o; } // історія є лише від 20 TON
// сплеск колекції в момент t або null
export function waveAt(a, t, beg) {
  const h = W(a, t - 60, t); if (h.length < MIN) return null; const from = Math.max(beg, t - 60 - 3 * DAY), hrs = (t - 60 - from) / 60; if (hrs < 20) return null;
  const rate = W(a, from, t - 60).length / hrs, p0 = P(W(a, t - 420, t - 60)); if (h.length < rate * K || p0.length < 6) return null;
  const n30 = W(a, t - 30, t), now = q(P(n30.length >= 6 ? n30 : h), .25), up = (now / q(p0, .25) - 1) * 100; return up < UP[0] || up > UP[1] ? null : { h, n: h.length, rate, now, up };
}
export function waves(D, sent = {}) {
  const C = byCol(D), end = D.s.reduce((a, x) => Math.max(a, x[0]), 0), beg = D.s.reduce((a, x) => Math.min(a, x[0]), Infinity), out = [];
  for (const [c, a] of Object.entries(C)) { const name = D.cols[c]; if (end - (sent[name] || 0) < QUIET) continue; const w = waveAt(a, end, beg); if (w) out.push({ c: name, t: end, ...w }); }
  if (out.length) { const past = history(C, beg, end); for (const w of out) w.past = past; } return out.sort((a, b) => b.n / b.rate - a.n / a.rate);
}
// що було за добу після схожих сплесків за час, який є в даних
export function history(C, beg, end) {
  const r = { n: 0, up: 0, dn: 0 };
  for (const a of Object.values(C)) for (let t = beg + DAY, last = -1e9; t <= end - 1560; t += 15) { if (t - last < QUIET) continue; const w = waveAt(a, t, beg); if (!w) continue; last = t; const z = P(W(a, t + 1320, t + 1560)); if (z.length < 5) continue; const v = (q(z, .25) / w.now - 1) * 100; r.n++; if (v >= 3) r.up++; else if (v < 0) r.dn++; }
  return r;
}
const f = v => (v >= 100 ? String(Math.round(v)) : (Math.round(v * 10) / 10).toLocaleString('ru-RU')), esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;'), w3 = (n, a, b, c) => n % 10 === 1 && n % 100 !== 11 ? a : n % 10 > 1 && n % 10 < 5 && (n % 100 < 12 || n % 100 > 14) ? b : c;
export function waveText(D, w) {
  const M = {}; for (const x of w.h) (M[x[3]] ||= []).push(x[4]); const top = Object.entries(M).filter(([m, a]) => D.mods[m] && a.length > 1).sort((a, b) => b[1].length - a[1].length).slice(0, 3), mk = w.h.filter(x => x[1] === 0).length, p = w.past;
  return `<b>Начали скупать</b>\n\n<b>${esc(w.c)}</b>\nЗа час: <b>${w.n} ${w3(w.n, 'продажа', 'продажи', 'продаж')}</b>, обычно ${Math.max(1, Math.round(w.rate))}\nЦена: <b>${f(w.now)} TON</b>, за 6 часов <b>+${f(w.up)}%</b>\nMRKT <b>${mk}</b> · Portals <b>${w.n - mk}</b>\n`
    + (top.length ? `\n<b>Что берут</b>\n<blockquote>${top.map(([m, a]) => `${esc(D.mods[m])} · <b>${a.length}</b> шт · от <b>${f(Math.min(...a))}</b>`).join('\n')}</blockquote>\n` : '')
    + (p && p.n >= 5 ? `\n<b>Что было дальше</b>\n<blockquote>За неделю таких всплесков: <b>${p.n}</b>\nЧерез сутки дороже на 3% и больше: <b>${p.up}</b>\nДешевле: <b>${p.dn}</b></blockquote>` : '');
}
