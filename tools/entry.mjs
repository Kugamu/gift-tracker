// «Цена входа»: не дорожче за скільки брати лот, щоб після комісії лишився плюс, і чи є сенс ставити ордер. Раз на день сам і на команду «вход» / «вход Vintage Cigar» (my.mjs).
// Рахуємо від справжніх продажів, а не від прогнозу: перевірка 24.12 показала, що «падіння», «дно», обсяг і обвал TON росту не передбачають,
// а купівля на 3–5% нижче дешевого краю здебільшого давала плюс. Це саме лоти: ордери на колекцію зазвичай стоять вище, і нижчий ордер не спрацює. Графіки, капіталізація і новини — довідка.
// d/hist.json: {d: {колекція: {день: ціна}}, sent: 'дата'}; початок історії — hist-seed.json (Portals з 30.10.2026)
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { nk, isBlack } from './black.mjs';
import { tgSend } from './tg.mjs';
const DAY = 1440, FEE = .02, LOW = .05, HIGH = .03, LO = 40, HI = 500, HOUR = 9, q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor((s.length - 1) * p)]; };
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'), f = v => (Math.abs(v) >= 100 ? Math.round(v) : Math.round(v * 10) / 10).toLocaleString('ru-RU').replace('-', '−'), sg = v => (v > 0 ? '+' : '') + f(v), pct = v => { const r = Math.round(v); return (r > 0 ? '+' : r < 0 ? '−' : '') + Math.abs(r) + '%'; };
const w3 = (n, a, b, c) => n % 10 === 1 && n % 100 !== 11 ? a : n % 10 > 1 && n % 10 < 5 && (n % 100 < 12 || n % 100 > 14) ? b : c, W = (a, x, y) => a.filter(z => z[0] > x && z[0] <= y).map(z => z[1]), last = D => D.s.reduce((a, x) => Math.max(a, x[0]), 0);
const js = u => fetch(u, { signal: AbortSignal.timeout(20000) }).then(r => r.ok ? r.json() : null).catch(() => null);

// ---- історія ----
export function loadHist(DIR) { try { const h = JSON.parse(fs.readFileSync(DIR + '/hist.json', 'utf8')); if (h?.d) return h; } catch (e) {} return JSON.parse(fs.readFileSync(new URL('../hist-seed.json', import.meta.url), 'utf8')); }
export const byCol = D => { const o = {}; for (const x of D.s) if (!isBlack(D.bds[x[5]])) (o[D.cols[x[2]]] ||= []).push([x[0], x[4]]); for (const a of Object.values(o)) a.sort((x, y) => x[0] - y[0]); return o; };
// дописуємо закінчені дні, яких ще немає; дешевші за 21 TON пропускаємо: у даних є лише продажі від 20 TON
export function addDays(H, G, end) { const today = Math.floor(end / DAY); let n = 0; for (const [c, a] of Object.entries(G)) for (let d = today - 6; d < today; d++) { if (H.d[c]?.[d]) continue; const w = W(a, d * DAY - 1, (d + 1) * DAY - 1); if (w.length < 8) continue; const p = q(w, .2); if (p < 21) continue; (H.d[c] ||= {})[d] = +p.toFixed(2); n++; } return n; }
const at = (h, d) => { for (const k of [0, -1, 1, -2, 2]) if (h?.[d + k]) return h[d + k]; return null; };

// ---- розрахунок ----
// як відпрацював би ордер на 3% нижче дешевого краю за останній тиждень: купівля за добу, продаж за дві доби за нижньою чвертю цін
export function tryOut(a, end, beg) { const r = { n: 0, fill: 0, plus: 0, g: [] }; for (let t = beg + DAY; t <= end - 3 * DAY; t += 180) { const b = W(a, t - DAY, t); if (b.length < 10) continue; r.n++; const X = q(b, .15) * (1 - HIGH), hit = a.find(z => z[0] > t && z[0] <= t + DAY && z[1] <= X); if (!hit) continue; const s = W(a, hit[0] + 30, hit[0] + 2 * DAY); if (s.length < 5) { r.n--; continue; } r.fill++; const g = (q(s, .25) * (1 - FEE) / X - 1) * 100; r.g.push(g); if (g > 0) r.plus++; } r.med = r.g.length ? q(r.g, .5) : null; return r; }
export function analyse(c, a, H, end, beg, P, T) {
  const d1 = W(a, end - DAY, end); if (d1.length < 10) return null; const now = q(d1, .15), day = Math.floor(end / DAY), h = H.d[c] || {}, old = at(h, day - 50), wk = q(W(a, beg, beg + DAY), .15), all = Object.entries(h).map(([d, p]) => [+d, p]);
  const lo = now * (1 - LOW), hi = now * (1 - HIGH), t = T && T[day - 50] && T.now ? T.now / T[day - 50] : null, mx = all.length ? Math.max(now, ...all.map(x => x[1])) : null, mn = all.length ? Math.min(now, ...all.map(x => x[1])) : null;
  return { c, now, n: d1.length, lo, hi, wk: wk ? (now / wk - 1) * 100 : null, d50: old ? (now / old - 1) * 100 : null, u50: old && t ? (now / old * t - 1) * 100 : null, mn, mx, days: all.length ? day - Math.min(...all.map(x => x[0])) : 0, sup: P?.sup, list: P?.list, cap: P?.sup && T?.now ? now * P.sup * T.now : null, r: tryOut(a, end, beg) };
}
// кращі для щоденної добірки: ордер на них справді спрацьовував і давав плюс; ті, що різко злетіли, не радимо
export const rank = A => A.filter(x => x.now >= LO && x.now <= HI && x.n >= 30 && x.r.n >= 12 && x.r.fill >= 5 && x.r.plus / x.r.fill >= .8 && !(x.wk > 25)).sort((a, b) => b.r.plus / b.r.n * b.r.med - a.r.plus / a.r.n * a.r.med);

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
export const topNews = L => { const seen = {}; return L.filter(x => TOPIC.test(head(x.s))).sort((a, b) => b.v - a.v).filter(x => (seen[x.ch] = (seen[x.ch] || 0) + 1) <= 1).slice(0, 4); };
// Satellite часто каже «забагато запитів», бо паралельно йдуть швидкі алерти: пробуємо до трьох разів, але не довше за until
export async function bestOrder(gs, c, until = Date.now() + 40e3) { let r = null; for (let i = 0; gs && i < 3 && !Array.isArray(r) && Date.now() < until; i++) { if (i) await new Promise(z => setTimeout(z, 3000 * i)); r = await gs('history/orders?collection=' + encodeURIComponent(c)); }
  if (!Array.isArray(r)) { console.log('ордери не взялись:', c); return null; } const o = r.filter(z => +z.normalizedPrice > 0 && !z.models?.length && !z.backdrops?.length && !z.symbols?.length).sort((a, b) => b.normalizedPrice - a.normalizedPrice)[0]; return o ? { p: +o.normalizedPrice, mk: { mrkt: 'MRKT', portals: 'Portals' }[o.market] || o.market } : null; }

// ---- тексти ----
const money = v => v >= 1e6 ? '$' + (Math.round(v / 1e5) / 10).toLocaleString('ru-RU') + ' млн' : '$' + Math.round(v / 1e3) + ' тыс';
const won = r => r.n >= 12 ? (r.fill ? `По такой цене кто-то купил в ${r.fill} ${w3(r.fill, 'случае', 'случаях', 'случаях')} из ${r.n}` : `По такой цене никто не купил`) : '';
// продати можна не дешевше за найкращий ордер; перебити його вигідно, лише якщо після комісії лишається плюс від дешевого краю
export const sellOf = x => Math.max(x.now, x.o?.p || 0), left = x => x.now * (1 - FEE) - x.o.p;
const ord = x => !x.o ? 'Лучший ордер: не удалось проверить\n' : `Лучший ордер: <b>${f(x.o.p)}</b> · ${esc(x.o.mk)}\n${left(x) > x.now * .01 ? `Свой ордер: чуть выше, останется около <b>${sg(left(x))} TON</b>` : 'Свой ордер ставить невыгодно: перебьёшь, и плюса не останется'}\n`;
const main = x => `<b>${esc(x.c)}</b>\nСейчас: <b>${f(x.now)} TON</b>, ${x.n} ${w3(x.n, 'продажа', 'продажи', 'продаж')} за сутки\n<b>Цена входа: бери лот до ${f(x.hi)} TON</b>, хорошо от ${f(x.lo)}\nПродать: ${x.o?.p > x.now ? 'сразу в ордер' : 'около'} <b>${f(sellOf(x))}</b>, после комиссии ${sg(sellOf(x) * (1 - FEE) - x.hi)}…${sg(sellOf(x) * (1 - FEE) - x.lo)} TON\n${ord(x)}`;
const crypto = A => A.T ? `TON <b>$${A.T.now.toFixed(2).replace('.', ',')}</b>, за неделю ${pct(A.T.d7)}${A.B ? ` · BTC за неделю ${pct(A.B.d7)}` : ''}` : '';
const NOTE = 'Это статистика прошлых продаж, а не гарантия.';
export function cardText(x, A, N) {
  const m = mentions(N, x.c).slice(0, 3); return main(x) + `\n<b>График</b>\n<blockquote>${[x.wk != null && `За неделю: <b>${pct(x.wk)}</b>`, x.d50 != null && `За 50 дней: <b>${pct(x.d50)}</b> в TON${x.u50 != null ? `, <b>${pct(x.u50)}</b> в долларах` : ''}`, x.days >= 20 && `За ${x.days} дн.: от <b>${f(x.mn)}</b> до <b>${f(x.mx)}</b> TON`].filter(Boolean).join('\n') || 'мало данных'}</blockquote>\n<b>Коллекция</b>\n<blockquote>${[x.sup && `Всего <b>${x.sup.toLocaleString('ru-RU')}</b> шт${x.list ? `, выставлено <b>${x.list}</b>` : ''}`, x.cap && `Капитализация: <b>${money(x.cap)}</b>`].filter(Boolean).join('\n') || 'нет данных'}</blockquote>\n`
    + (won(x.r) ? `<b>Проверка за неделю</b>\n<blockquote>${won(x.r)}</blockquote>\n` : '') + (x.wk > 25 ? '<b>Осторожно:</b> за неделю сильно выросла, может откатиться.\n' : '') + (m.length ? `<b>Пишут в каналах</b>\n<blockquote>${m.map(p => `<a href="${p.url}">${esc(head(p.s))}</a>`).join('\n')}</blockquote>\n` : '') + `\n${crypto(A)}\n${NOTE}`;
}
export function dayText(L, A, N) {
  const nw = topNews(N); return `<b>Цена входа на сегодня</b>\n${crypto(A)}\n\n` + (L.length ? L.map(x => main(x) + `<blockquote>${[x.wk != null && `Неделя ${pct(x.wk)}`, x.d50 != null && `50 дней ${pct(x.d50)}${x.u50 != null ? ` (в $ ${pct(x.u50)})` : ''}`].filter(Boolean).join(' · ')}${x.sup ? `\n${x.sup.toLocaleString('ru-RU')} шт${x.cap ? ', ' + money(x.cap) : ''}` : ''}\nПроверка за неделю: ${won(x.r).toLowerCase()}</blockquote>`).join('\n') : 'Сегодня подходящих коллекций нет, лучше подождать.\n')
    + (nw.length ? `\n<b>Новости за сутки</b>\n<blockquote>${nw.map(p => `<a href="${p.url}">${esc(head(p.s))}</a>`).join('\n')}</blockquote>` : '') + `\n${NOTE}\nПодробнее: напиши «вход» и название, например «вход Vintage Cigar».`;
}
// «вход», «цена входа», /vhod — добірка; «вход Vintage Cigar» — одна колекція; null — не наша команда
export function parseEntry(text) { const m = /^\/?(?:цена входа|ціна входу|вход|вхід|vhod|entry)(?:@\w+)?(?:[\s_:]+(.{1,40}))?$/i.exec(String(text || '').trim()); return m ? { q: (m[1] || '').trim() } : null; }
export async function answer(DIR, ask, gs) {
  const D = JSON.parse(fs.readFileSync(DIR + '/market.json', 'utf8')), G = byCol(D), H = loadHist(DIR), end = last(D), beg = D.s.reduce((a, x) => Math.min(a, x[0]), end); addDays(H, G, end);
  const [A, N] = await Promise.all([around(), news()]), one = c => analyse(c, G[c], H, end, Math.max(beg, end - 7 * DAY), A.P[nk(c)], A.T);
  if (ask) { const k = nk(ask), n = Object.keys(G), hit = n.find(c => nk(c) === k) || (k.length > 2 && n.filter(c => nk(c).includes(k)).sort((a, b) => a.length - b.length)[0]); if (!hit) return `Не нашёл «${esc(ask)}». Напиши название как на маркете, например «вход Vintage Cigar». Есть коллекции от 20 до 1000 TON.`; const x = one(hit); if (!x) return `<b>${esc(hit)}</b>\nЗа сутки слишком мало продаж, цену входа считать не из чего.`; x.o = await bestOrder(gs, hit); return cardText(x, A, N); }
  const L = rank(Object.keys(G).map(one).filter(Boolean)).slice(0, 8); const until = Date.now() + 80e3; for (const x of L) x.o = await bestOrder(gs, x.c, until);
  return dayText(L.sort((a, b) => (b.o ? sellOf(b) * (1 - FEE) / b.hi : 0) - (a.o ? sellOf(a) * (1 - FEE) / a.hi : 0)).slice(0, 4), A, N); // спершу ті, де дорожче викуплять зараз
}

async function run() {
  const DIR = process.argv[2] || 'd', { BOT_TOKEN, CHAT_ID, GS_KEY } = process.env, DRY = process.env.DRY === 'true', H = loadHist(DIR);
  const D = JSON.parse(fs.readFileSync(DIR + '/market.json', 'utf8')), n = addDays(H, byCol(D), last(D)), save = () => { if (!DRY) fs.writeFileSync(DIR + '/hist.json', JSON.stringify(H)); }; console.log('історія: колекцій', Object.keys(H.d).length, '· нових днів', n); save();
  const day = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Kyiv' }).format(new Date()), hour = +new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Kyiv', hour: '2-digit', hour12: false }).format(new Date()) % 24;
  if (!DRY && (H.sent === day || hour < HOUR)) { console.log('ціна входу: сьогодні вже була або ще рано'); return; }
  const gs = GS_KEY && (async p => { try { const r = await fetch('https://gift-satellite.dev/api/' + p, { headers: { Authorization: 'Token ' + GS_KEY }, signal: AbortSignal.timeout(15000) }); if (!r.ok) console.log('Satellite', r.status); await new Promise(z => setTimeout(z, 1600)); return r.ok ? await r.json() : null; } catch (e) { return null; } });
  const text = await answer(DIR, '', gs); if (DRY || !BOT_TOKEN || !CHAT_ID) { console.log(text, '\n—\n' + await answer(DIR, 'Vintage Cigar', gs)); return; }
  const r = await tgSend(BOT_TOKEN, 'sendMessage', { chat_id: CHAT_ID, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true } }); console.log('ціна входу: надіслано', r.status, r.ok ? '' : r.json.description || ''); if (r.ok) { H.sent = day; save(); }
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) await run();
