// Перевірка порад: запамʼятовуємо кожен порадений ордер і через 2 доби дивимось на справжні продажі, чи він би спіймався і чи був би в плюс.
// Чужих ордерів заднім числом не бачимо, тож це «якби стояв першим». Ще — статистика угод і години, коли дешево продають.
import { nk } from './black.mjs';
import { extra } from './bal.mjs';
const DAY = 864e5, q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor((s.length - 1) * p)]; }, med = a => q(a, .5), esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const f = v => (Math.abs(v) >= 100 ? Math.round(v) : Math.round(v * 10) / 10).toLocaleString('ru-RU').replace('-', '−'), sg = v => (Math.round(v * 10) > 0 ? '+' : '') + f(v), w = (n, a, b, c) => n + ' ' + (n % 10 === 1 && n % 100 !== 11 ? a : n % 10 > 1 && n % 10 < 5 && (n % 100 < 12 || n % 100 > 14) ? b : c);
// L — підбір [{k, p: план, s: {mk, p}}]; одне місце — не частіше разу на добу
export function record(st, L, now = Date.now()) { st.rec ||= []; for (const x of L) if (!st.rec.some(r => r.k === x.k && r.mk === x.s.mk && now - r.t < DAY)) st.rec.push({ k: x.k, c: x.p.c, b: x.p.b, mk: x.s.mk, p: x.s.p, t: now }); st.rec = st.rec.filter(r => now - r.t < 30 * DAY).slice(-300); }
export function settle(st, D, now = Date.now()) {
  const Q = (st.rec || []).filter(r => r.f === undefined && now - r.t > 2 * DAY + 18e5); if (!Q.length) return 0; const beg = D.s.reduce((a, x) => Math.min(a, x[0]), Infinity), end = D.s.reduce((a, x) => Math.max(a, x[0]), 0); let n = 0;
  for (const r of Q) { const t = r.t / 6e4; if (t < beg) { r.f = -1; continue; } if (end < t + 2 * 1440) continue; // даних ще або вже немає
    const a = D.s.filter(x => nk(D.cols[x[2]]) === nk(r.c) && (r.b ? nk(D.bds[x[5]]) === nk(r.b) : !/^(onyx )?black$/i.test(D.bds[x[5]] || ''))).sort((x, y) => x[0] - y[0]), h = a.find(x => x[0] > t && x[0] <= t + 1440 && x[1] === (r.mk === 'mrkt' ? 0 : 1) && x[4] <= r.p + .001); r.f = h ? 1 : 0; n++;
    if (h) { const l = a.filter(x => x[0] > h[0] + 20 && x[0] <= h[0] + 1440).map(x => x[4]); if (l.length >= 3) r.g = +(q(l, .25) * .98 - r.p).toFixed(2); } }
  return n;
}
export function score(st) { const R = (st.rec || []).filter(r => r.f >= 0), F = R.filter(r => r.f), G = F.filter(r => r.g !== undefined); return { n: R.length, f: F.length, g: G.length, plus: G.filter(r => r.g > 0).length }; }
export const proofLine = st => { const s = score(st); return s.n < 5 ? '' : `Из ${s.n} советов за сутки поймалось бы ${s.f}` + (s.g ? `, в плюс ${s.plus} из ${s.g}` : ''); };
// місця, де поради двічі поспіль закінчились мінусом, більше не показуємо (поки ці записи не старші за два тижні)
export function losers(st, now = Date.now()) { const M = {}; for (const r of st.rec || []) if (r.g !== undefined && now - r.t < 14 * DAY) (M[r.k] ||= []).push(r.g); return new Set(Object.keys(M).filter(k => M[k].length >= 2 && M[k].slice(-2).every(g => g <= 0))); }

// шість годин поспіль, коли дешево продають найчастіше; радимо лише якщо це видно в обох половинах тижня
const hourOf = (() => { const F = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Kyiv', hour: '2-digit', hour12: false }), M = {}; return m => { const h = Math.floor(m / 60); return M[h] ??= +F.format(new Date(h * 36e5)) % 24; }; })();
export function hours(D, wide = 6) {
  const G = {}, end = D.s.reduce((a, x) => Math.max(a, x[0]), 0); for (const x of D.s) if (end - x[0] < 7 * 1440) (G[x[2] + '|' + (/^(onyx )?black$/i.test(D.bds[x[5]] || '') ? x[5] : '') + '|' + Math.floor((end - x[0]) / 1440)] ||= []).push(x);
  const A = [Array(24).fill(0), Array(24).fill(0)]; for (const [k, a] of Object.entries(G)) { if (a.length < 24) continue; const P = a.map(x => x[4]), y = q(P, .25); if (y < 25 || q(P, .02) < 21.5) continue; for (const x of a) if (x[4] <= y * .96) A[+k.split('|')[2] < 3.5 ? 1 : 0][hourOf(x[0])]++; }
  const sum = a => a.reduce((x, y) => x + y, 0), part = (a, h) => { let s = 0; for (let i = 0; i < wide; i++) s += a[(h + i) % 24]; return s / (sum(a) || 1) / (wide / 24); }, all = A[0].map((v, i) => v + A[1][i]); if (sum(A[0]) < 60 || sum(A[1]) < 60) return null;
  let b = 0; for (let h = 1; h < 24; h++) if (part(all, h) > part(all, b)) b = h; return part(A[0], b) >= 1.25 && part(A[1], b) >= 1.25 ? { from: b, to: (b + wide) % 24, x: part(all, b) } : null;
}
const hold = ms => { const h = ms / 36e5; return h < 1 ? w(Math.max(1, Math.round(h * 60)), 'минуту', 'минуты', 'минут') : h < 48 ? w(Math.round(h), 'час', 'часа', 'часов') : w(Math.round(h / 24), 'день', 'дня', 'дней'); };
export const parseStats = t => /^\/?(?:статистика|стат|stats)$/i.test(String(t || '').trim());
export function statsText(st, D) {
  const S = (st.done || []).filter(x => x.buy > 0 && x.net > 0), G = {}; for (const x of S) (G[String(x.n).replace(/\s*#.*$/, '') + (x.b ? ', фон ' + x.b : '')] ||= []).push(x);
  const L = Object.entries(G).map(([c, a]) => ({ c, n: a.length, s: a.reduce((k, x) => k + x.net - x.buy, 0), h: med(a.filter(x => x.bt > 0 && x.t > x.bt).map(x => x.t - x.bt)) })).sort((a, b) => b.s - a.s), one = x => `${esc(x.c)}: <b>${sg(x.s)} TON</b>, ${w(x.n, 'сделка', 'сделки', 'сделок')}${x.h ? ', обычно за ' + hold(x.h) : ''}`;
  const up = L.filter(x => x.s > 0).slice(0, 5), dn = L.filter(x => x.s < -.05).slice(-3).reverse(), h = D && hours(D), p = proofLine(st), wait = (st.rec || []).filter(r => r.f === undefined).length, ad = extra(st), small = Math.abs(ad) >= .05, sum = S.reduce((k, x) => k + x.net - x.buy, 0);
  return ['<b>Статистика</b>\n' + (S.length ? `${w(S.length, 'сделка', 'сделки', 'сделок')}, всего <b>${sg(sum + ad)} TON</b>` : small ? `Всего <b>${sg(ad)} TON</b>` : 'Закрытых сделок пока нет') + (small ? `\nИз них мелкие, без записи: <b>${sg(ad)} TON</b>` : ''), up.length && '<b>Где зарабатываешь</b>\n' + up.map(one).join('\n'), dn.length && '<b>Где теряешь</b>\n' + dn.map(one).join('\n'),
    h && `<b>Когда держать ордера первыми</b>\nС ${h.from} до ${h.to}: дёшево продают в ${f(h.x)} раза чаще обычного`, '<b>Мои советы по ордерам</b>\n' + (p || `Проверяю каждый через 2 дня${wait ? `, сейчас жду ${wait}` : ''}`)].filter(Boolean).join('\n\n');
}
