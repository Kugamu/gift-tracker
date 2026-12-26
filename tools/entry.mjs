// Історія денних цін колекцій (hist.json) і довідка про колекцію для бота. Де ставити ордери — orders.mjs.
// Рахуємо від справжніх продажів, а не від прогнозу: перевірка 24.12 показала, що «падіння», «дно», обсяг і обвал TON росту не передбачають,
// а купівля на 3–5% нижче дешевого краю здебільшого давала плюс. Це саме лоти: ордери на колекцію зазвичай стоять вище, і нижчий ордер не спрацює. Графіки, капіталізація і новини — довідка.
// d/hist.json: {d: {колекція: {день: ціна}}, sent: 'дата'}; початок історії — hist-seed.json (Portals з 30.10.2026)
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { nk, isBlack } from './black.mjs';
const DAY = 1440, FEE = .02, LOW = .05, HIGH = .03, q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor((s.length - 1) * p)]; };
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'), f = v => (Math.abs(v) >= 100 ? Math.round(v) : Math.round(v * 10) / 10).toLocaleString('ru-RU').replace('-', '−'), sg = v => (v > 0 ? '+' : '') + f(v), pct = v => { const r = Math.round(v); return (r > 0 ? '+' : r < 0 ? '−' : '') + Math.abs(r) + '%'; };
const w3 = (n, a, b, c) => n % 10 === 1 && n % 100 !== 11 ? a : n % 10 > 1 && n % 10 < 5 && (n % 100 < 12 || n % 100 > 14) ? b : c, W = (a, x, y) => a.filter(z => z[0] > x && z[0] <= y).map(z => z[1]), last = D => D.s.reduce((a, x) => Math.max(a, x[0]), 0);
const js = u => fetch(u, { signal: AbortSignal.timeout(20000) }).then(r => r.ok ? r.json() : null).catch(() => null);

// ---- історія ----
export function loadHist(DIR) { try { const h = JSON.parse(fs.readFileSync(DIR + '/hist.json', 'utf8')); if (h?.d) return h; } catch (e) {} return JSON.parse(fs.readFileSync(new URL('../hist-seed.json', import.meta.url), 'utf8')); }
// з 23.12.2026 історія рахується з продажів від 20 TON, а не з флорів: у дешевших колекцій ціна тоді «підстрибнула» у 1,3–2,7 раза, у дорожчих збіглась (±1%).
// Тож порівнювати дні по різні боки від цієї дати можна лише для тих, хто вже коштував від 20 TON
const SW = Date.UTC(2026, 11, 22) / 864e5;
export const steady = (h, from) => from > SW || (h?.[SW] ?? h?.[SW - 1] ?? 0) >= 20;
export const byCol = D => { const o = {}; for (const x of D.s) if (!isBlack(D.bds[x[5]])) (o[D.cols[x[2]]] ||= []).push([x[0], x[4]]); for (const a of Object.values(o)) a.sort((x, y) => x[0] - y[0]); return o; };
// дописуємо закінчені дні, яких ще немає; дешевші за 21 TON пропускаємо: у даних є лише продажі від 20 TON
export function addDays(H, G, end) { const today = Math.floor(end / DAY); let n = 0; for (const [c, a] of Object.entries(G)) for (let d = today - 6; d < today; d++) { if (H.d[c]?.[d]) continue; const w = W(a, d * DAY - 1, (d + 1) * DAY - 1); if (w.length < 8) continue; const p = q(w, .2); if (p < 21) continue; (H.d[c] ||= {})[d] = +p.toFixed(2); n++; } return n; }
const at = (h, d) => { for (const k of [0, -1, 1, -2, 2]) if (h?.[d + k]) return h[d + k]; return null; };

// ---- розрахунок ----
// як відпрацював би ордер на 3% нижче дешевого краю за останній тиждень: купівля за добу, продаж за дві доби за нижньою чвертю цін
export function tryOut(a, end, beg) { const r = { n: 0, fill: 0, plus: 0, g: [] }; for (let t = beg + DAY; t <= end - 3 * DAY; t += 180) { const b = W(a, t - DAY, t); if (b.length < 10) continue; r.n++; const X = q(b, .15) * (1 - HIGH), hit = a.find(z => z[0] > t && z[0] <= t + DAY && z[1] <= X); if (!hit) continue; const s = W(a, hit[0] + 30, hit[0] + 2 * DAY); if (s.length < 5) { r.n--; continue; } r.fill++; const g = (q(s, .25) * (1 - FEE) / X - 1) * 100; r.g.push(g); if (g > 0) r.plus++; } r.med = r.g.length ? q(r.g, .5) : null; return r; }
export function analyse(c, a, H, end, beg, P, T) {
  const d1 = W(a, end - DAY, end); if (d1.length < 10) return null; const now = q(d1, .15), day = Math.floor(end / DAY), h = H.d[c] || {}, old = steady(h, day - 50) ? at(h, day - 50) : null, wk = q(W(a, beg, beg + DAY), .15), all = Object.entries(h).map(([d, p]) => [+d, p]);
  const lo = now * (1 - LOW), hi = now * (1 - HIGH), t = T && T[day - 50] && T.now ? T.now / T[day - 50] : null, mx = all.length ? Math.max(now, ...all.map(x => x[1])) : null, mn = all.length ? Math.min(now, ...all.map(x => x[1])) : null;
  return { c, now, n: d1.length, lo, hi, wk: wk ? (now / wk - 1) * 100 : null, d50: old ? (now / old - 1) * 100 : null, u50: old && t ? (now / old * t - 1) * 100 : null, mn, mx, days: all.length ? day - Math.min(...all.map(x => x[0])) : 0, sup: P?.sup, list: P?.list, cap: P?.sup && T?.now ? now * P.sup * T.now : null, r: tryOut(a, end, beg) };
}

// ---- довкола: крипта, кількість, ордери, новини ----
export async function around() {
  const k = async p => { const j = await js('https://api.kraken.com/0/public/OHLC?interval=1440&pair=' + p), a = j && Object.values(j.result || {})[0]; if (!Array.isArray(a)) return null; const o = {}; for (const x of a) o[Math.floor(x[0] / 86400)] = +x[4]; o.now = +a.at(-1)[4]; o.d1 = (o.now / +a.at(-2)[4] - 1) * 100; o.d7 = (o.now / +a.at(-8)[4] - 1) * 100; return o; };
  const [T, B, C] = await Promise.all([k('TONUSD'), k('XBTUSD'), js('https://portal-market.com/api/collections?limit=500')]), SU = JSON.parse(fs.readFileSync(new URL('../supply.json', import.meta.url), 'utf8')).total || {}, P = {};
  for (const c of C?.collections || []) P[nk(c.name)] = { sup: SU[c.short_name] || c.supply || 0, list: c.listed_count || 0 }; return { T, B, P };
}
const CH = ['gift_charts', 'digest_magazine', 'savin_gift', 'danya_savin', 'alinainvesting', 'leanhustle_crypto', 'toncoin', 'telegram'];
export function parsePosts(html, ch) { return html.split('data-post="').slice(1).map(x => { const t = (x.match(/tgme_widget_message_text[^>]*>([\s\S]*?)<\/div>/) || [])[1], d = (x.match(/datetime="([^"]+)"/) || [])[1], id = (x.match(/^[^"\/]+\/(\d+)/) || [])[1]; if (!t || !d || !id) return null; const v = (x.match(/tgme_widget_message_views">([\d.]+)([KM]?)/) || []); return { ch, url: `https://t.me/${ch}/${id}`, t: Date.parse(d), v: +(v[1] || 0) * ({ K: 1e3, M: 1e6 }[v[2]] || 1), s: t.replace(/<br\/?>/g, '\n').replace(/<[^>]+>/g, '').replace(/&#33;/g, '!').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&#036;/g, '$').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim() }; }).filter(Boolean); }
const TOPIC = /подар|gift|nft|telegram|телеграм|дуров|durov|opensea|fragment|\bton\b|\btoncoin\b|\bgram\b/i, ADS = /розыгрыш|разыгр|реклам|erid|промокод|казино|адвент|giveaway|розіграш/i;
export async function news(now = Date.now()) { const L = (await Promise.all(CH.map(c => fetch('https://t.me/s/' + c, { signal: AbortSignal.timeout(15000) }).then(r => r.ok ? r.text() : '').then(h => parsePosts(h, c)).catch(() => [])))).flat(); return L.filter(x => now - x.t < 864e5 && !ADS.test(x.s)); }
export const mentions = (L, c) => L.filter(x => nk(x.s).includes(nk(c)));
const head = s => { const l = s.split('\n').map(x => x.replace(/^[^\p{L}\d"«]+/u, '').trim()).find(x => x.length > 12) || s; return l.length > 80 ? l.slice(0, 80).replace(/\s+\S*$/, '') + '…' : l; };

// ---- тексти ----
const money = v => v >= 1e6 ? '$' + (Math.round(v / 1e5) / 10).toLocaleString('ru-RU') + ' млн' : '$' + Math.round(v / 1e3) + ' тыс';
const link = p => `<a href="${p.url}">${esc(head(p.s))}</a>`;
export function cardText(x, N) {
  const m = mentions(N, x.c)[0], g = [x.wk != null && `за неделю ${pct(x.wk)}`, x.d50 != null && `за 50 дней ${pct(x.d50)}`].filter(Boolean).join(', ');
  return (g ? `Цена ${g}` : '') + (x.sup ? `\nВсего ${x.sup.toLocaleString('ru-RU')} шт${x.cap ? `, капитализация ${money(x.cap)}` : ''}` : '') + (x.wk > 25 ? '\n<b>Осторожно:</b> сильно выросла, может откатиться' : '') + (m ? `\nНовость: ${link(m)}` : '');
}
// «вход», «цена входа», /vhod — добірка; «вход Vintage Cigar» — одна колекція; null — не наша команда
export function parseEntry(text) { const m = /^\/?(?:цена входа|ціна входу|вход|вхід|vhod|entry)(?:@\w+)?(?:[\s_:]+(.{1,40}))?$/i.exec(String(text || '').trim()); return m ? { q: (m[1] || '').trim() } : null; }
// крипта й новини змінюються повільно: у постійному боті беремо їх з памʼяті до 10 хвилин
const mem = {}, memo = (k, fn) => mem[k] && Date.now() - mem[k].t < 6e5 ? mem[k].v : (mem[k] = { t: Date.now(), v: fn().catch(e => { delete mem[k]; throw e; }) }).v;
export const warm = () => Promise.all([memo('a', around), memo('n', () => news())]).catch(() => {});
// довідка про колекцію під карткою: зміна ціни, кількість, новина
export async function facts(DIR, c, D = JSON.parse(fs.readFileSync(DIR + '/market.json', 'utf8'))) {
  const G = byCol(D), H = loadHist(DIR), end = last(D), beg = D.s.reduce((a, x) => Math.min(a, x[0]), end); addDays(H, G, end);
  const [A, N] = await Promise.all([memo('a', around), memo('n', () => news())]), x = G[c] && analyse(c, G[c], H, end, Math.max(beg, end - 7 * DAY), A.P[nk(c)], A.T); return x ? cardText(x, N) : '';
}
async function run() {
  const DIR = process.argv[2] || 'd', DRY = process.env.DRY === 'true', H = loadHist(DIR);
  const D = JSON.parse(fs.readFileSync(DIR + '/market.json', 'utf8')), n = addDays(H, byCol(D), last(D)), save = () => { if (!DRY) fs.writeFileSync(DIR + '/hist.json', JSON.stringify(H)); }; console.log('історія: колекцій', Object.keys(H.d).length, '· нових днів', n); save();
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) await run();
