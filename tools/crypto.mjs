// Розділ «Крипта»: одна відповідь по кожній монеті (тренд угору чи вниз), рівень, де вона зміниться, і рамки на завтра й на тиждень. Відкриті дані Kraken, без ключів; запити лише коли відкрили розділ.
// Перевірка на двох роках (TON, BTC, ETH, SOL, BNB, XRP): рамка на 80% справджувалась на день у 79–81% випадків, на тиждень у 74–81%.
// Напрям не вгадав жоден із 7 сигналів (тренд 7 і 30 днів, учорашній рух, відскок після −5%, страх, жадібність, BTC учора): 45–55%. Тому «вгору чи вниз» на завтра не прогнозуємо.
// Правило тренду: тримати монету, лише поки день закрився вище середньої за 50 днів. 15 монет, січень 2025 – грудень 2026, комісія 0,3% за угоду: краще за просте тримання у 13 і 14 монет із 15 (перша й друга половина),
// просадка 39% проти 68% і 32% проти 56%. Але у плюс саме правило вийшло лише у 6 і 4 монет: це захист від падіння, а не спосіб заробити. Те саме дали середні за 20 і 100 днів.
// «Брати найсильніші монети» не працює: топ-3 за тиждень чи місяць був не кращий за всі разом. Показуємо стан правила, а не пораду купувати.
import { loadHist, steady } from './entry.mjs';
export const COINS = [['TON', 'TONUSD', /^(?:ton|тон|toncoin|тонкоин)$/i], ['BTC', 'XBTUSD', /^(?:btc|биткоин|біткоїн|биток|биткоїн|bitcoin)$/i], ['ETH', 'ETHUSD', /^(?:eth|эфир|ефір|ethereum)$/i], ['SOL', 'SOLUSD', /^(?:sol|солана|solana)$/i], ['BNB', 'BNBUSD', /^(?:bnb|бнб)$/i], ['XRP', 'XRPUSD', /^(?:xrp|рипл|ріпл)$/i],
  ['DOGE', 'DOGEUSD', /^(?:doge|доги|доге)$/i], ['ADA', 'ADAUSD', /^(?:ada|кардано)$/i], ['TRX', 'TRXUSD', /^(?:trx|трон|tron)$/i], ['LINK', 'LINKUSD', /^chainlink$/i], ['AVAX', 'AVAXUSD', /^avax$/i], ['LTC', 'LTCUSD', /^(?:ltc|лайткоин|лайткоїн)$/i], ['SUI', 'SUIUSD', /^sui$/i], ['DOT', 'DOTUSD', /^dot$/i], ['XLM', 'XLMUSD', /^xlm$/i]];
const DAY = 864e5, MAIN = 4, TOP = 6, MA = 50, av = a => a.reduce((x, y) => x + y, 0) / a.length, q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor((s.length - 1) * p)]; };
const num = (v, d) => v.toLocaleString('ru-RU', { minimumFractionDigits: d, maximumFractionDigits: d }).replace(/\u00a0/g, ' '), dg = v => v >= 1000 ? 0 : v >= 100 ? 1 : v >= 10 ? 2 : 3;
export const usd = v => num(v, dg(v)), range = (a, b) => { const d = Math.max(0, dg(b) - (b >= 1000 ? 0 : 1)), r = v => b >= 1e4 ? Math.round(v / 100) * 100 : v; return num(r(a), d) + '–' + num(r(b), d); }, pc = v => (Math.abs(v) < .05 ? '0' : (v > 0 ? '+' : '−') + num(Math.abs(v), Math.abs(v) >= 9.95 ? 0 : 1)) + '%';
export function parseCrypto(t) { const s = String(t || '').trim().replace(/^\//, ''); if (/^(?:крипта|крипто|crypto|криптовалют[аи])$/i.test(s)) return 'main'; return COINS.find(c => c[2].test(s))?.[0] || null; }

// a — завершені дні {d, c, h, l}; рамка на k днів уперед: власні минулі рухи за рік, поділені на тодішню хитавицю й помножені на нинішню
const lr = (a, i, k = 1) => Math.log(a[i].c / a[i - k].c), volAt = a => a.map((_, i) => i < 14 ? 0 : Math.sqrt(av(Array.from({ length: 14 }, (_, z) => lr(a, i - z) ** 2))));
export function band(a, V, i, k, N = 365) { const R = []; for (let j = Math.max(15, i - N); j <= i - k; j++) if (V[j] > 0) R.push(lr(a, j + k, k) / V[j]); return R.length < 60 ? null : [q(R, .1) * V[i], q(R, .9) * V[i]]; }
export function hits(a, V, k, days = 90) { let n = 0, h = 0; for (let i = a.length - days - k; i < a.length - k; i++) { if (i < 80) continue; const b = band(a, V, i, k), r = lr(a, i + k, k); if (!b) continue; n++; if (r >= b[0] && r <= b[1]) h++; } return n >= 60 ? h / n * 100 : null; }
// стан правила за останнім закритим днем; lvl — вище якої ціни має закритись сьогоднішній день, щоб монета була «вгору»; rule і hold — що дало б правило і просте тримання за всю історію
export function trend(a) {
  const c = a.map(x => x.c), m = i => av(c.slice(i - MA + 1, i + 1)), on = i => c[i] > m(i), n = c.length - 1; let v = 1, h = 1, p = false; for (let i = MA; i < n; i++) { const z = on(i), r = c[i + 1] / c[i]; if (z !== p) { v *= .997; p = z; } if (p) v *= r; h *= r; }
  let since = 0; while (since < n - MA && on(n - since - 1) === on(n)) since++; return { up: on(n), lvl: av(c.slice(-(MA - 1))), since: since + 1, rule: (v - 1) * 100, hold: (h - 1) * 100, years: (n - MA) / 365 };
}
export function look(name, raw) {
  const now = +raw.at(-1)[4], a = raw.slice(0, -1).map(x => ({ d: Math.floor(x[0] / 86400), c: +x[4], h: +x[2], l: +x[3] })); if (!(now > 0) || a.length < 120) return null;
  const V = volAt(a), i = a.length - 1, f = k => { const b = band(a, V, i, k); return b && { lo: now * Math.exp(b[0]), hi: now * Math.exp(b[1]), hit: hits(a, V, k) }; }, back = k => (now / a[a.length - k].c - 1) * 100, ma = av(a.slice(-50).map(x => x.c));
  return { name, now, d1: back(1), d7: back(7), d30: back(30), day: f(1), week: f(7), ma: (now / ma - 1) * 100, tr: trend(a) };
}
// ціни подарунків від 20 TON за місяць у TON і в доларах: середина по колекціях, де історія цін порівнянна (steady)
// обидва кінці місяця беремо серединою за 5 днів: за один день число стрибало на 5–6%
export function gifts(DIR, ton) {
  try {
    const H = Object.values(loadHist(DIR).d), T = Object.fromEntries(ton.map(x => [Math.floor(x[0] / 86400), +x[4]])), e = Math.max(...H.flatMap(h => Object.keys(h).map(Number))), b = e - 30, mid = (h, d) => { const z = [-2, -1, 0, 1, 2].map(k => h[d + k]).filter(v => v > 0); return z.length ? z.length > 1 ? q(z, .5) : z[0] : 0; }, avg = d => { const z = [-2, -1, 0, 1, 2].map(k => T[d + k]).filter(v => v > 0); return z.length ? av(z) : 0; };
    const R = H.filter(h => steady(h, b)).map(h => mid(h, e) / (mid(h, b) || NaN)).filter(x => x > 0 && x < 5), t = avg(e) / avg(b); return R.length >= 15 && t > 0 && t < 99 ? { ton: (q(R, .5) - 1) * 100, usd: (q(R, .5) * t - 1) * 100, rate: (t - 1) * 100 } : null;
  } catch (e) { return null; }
}

const js = u => fetch(u, { signal: AbortSignal.timeout(8000) }).then(r => r.ok ? r.json() : null).catch(() => null), mem = {};
export async function load(now = Date.now()) {
  await Promise.all([...COINS.map(async ([n, p], i) => { if (now - (mem[n]?.t || 0) < (i < TOP ? 12e4 : 18e5)) return; if (i >= TOP) await new Promise(r => setTimeout(r, (i - TOP) * 60)); const j = await js('https://api.kraken.com/0/public/OHLC?interval=1440&pair=' + p), a = j && Object.values(j.result || {})[0]; if (Array.isArray(a) && a.length > 120) mem[n] = { t: now, a }; }),
  ]);
  const X = {}; for (const [n] of COINS) if (mem[n] && now - mem[n].t < 72e5) { const m = mem[n]; if (m.of !== m.a) { m.x = look(n, m.a); m.of = m.a; } if (m.x) X[n] = m.x; } return { X, ton: mem.TON?.a };
}
const btn = (n, cur) => ({ text: (n === cur ? '• ' : '') + n, callback_data: 'c:' + n });
const kb = (cur, up = []) => { const L = [...COINS.slice(0, TOP).map(c => c[0]), ...up.filter(n => !COINS.slice(0, TOP).some(c => c[0] === n)).slice(0, 3)]; if (cur && !L.includes(cur)) L.push(cur); const R = []; for (let i = 0; i < L.length; i += 3) R.push(L.slice(i, i + 3).map(n => btn(n, cur))); return { inline_keyboard: [...R, [{ text: 'Ордер на подарок', callback_data: 'q:0' }, { text: cur ? 'Вся крипта' : 'Обновить', callback_data: 'c:main' }]] }; };
// округлені ціни для читання: 0,74; 60; 1 577; 49 400
const nice = v => v >= 1e4 ? num(Math.round(v / 100) * 100, 0) : num(v, v >= 10 ? 0 : v >= .5 ? 2 : 3), pc0 = v => { const r = Math.round(v); return (r > 0 ? '+' : r < 0 ? '−' : '') + Math.abs(r) + '%'; }, days = n => n + ' ' + (n % 10 === 1 && n % 100 !== 11 ? 'день' : n % 10 > 1 && n % 10 < 5 && (n % 100 < 12 || n % 100 > 14) ? 'дня' : 'дней');
const NONE = { text: 'Цены сейчас не пришли, нажми «Обновить» через минуту.', reply_markup: { inline_keyboard: [[{ text: 'Обновить', callback_data: 'c:main' }]] } };
// Текст: спершу висновок, далі ціни й «Что делать» (вибір користувача 26.12.2026). По крипті — що каже правило тренду, без особистих порад; по подарунках — ордери
export function mainView({ X }, g = null) {
  const A = Object.values(X).filter(Boolean), L = COINS.slice(0, MAIN).map(c => X[c[0]]).filter(Boolean), T = X.TON, B = X.BTC; if (!L.length) return NONE;
  const up = A.filter(x => x.tr.up).sort((x, y) => y.ma - x.ma), n = up.length, share = n / A.length, names = up.slice(0, 5).map(x => x.name).join(', ') + (n > 5 ? ' и другие' : '');
  const wait = [T, B].filter(x => x && !x.tr.up).map(x => `${x.name} выше <b>${nice(x.tr.lvl)} $</b>`).join(' или '), crypto = n ? `по тренду сейчас держат ${names}${n < A.length ? ', с остальными ждут' : ''}.` : `по тренду сейчас ждут${wait ? `, а покупают, когда ${wait}` : ''}.`;
  const gift = !g ? 'ставь ордера кнопкой ниже.' : g.usd > -7 ? `ставь ордера кнопкой ниже. За месяц в долларах они ${g.usd > 7 ? `подорожали на ${Math.round(g.usd)}%` : 'удержали цену'}${T && T.d30 < -5 ? `, а TON упал на ${Math.round(-T.d30)}%` : ''}.` : `с ордерами осторожнее, за месяц в долларах они подешевели на ${Math.round(-g.usd)}%.`;
  return { text: `<b>Крипта ${share >= .6 ? 'растёт' : share <= .4 && !B?.tr.up ? 'падает' : 'топчется на месте'}</b>\n${n ? `Из ${A.length} монет ${n % 10 === 1 && n % 100 !== 11 ? 'растёт' : 'растут'} ${n}: ${names}.` : `Из ${A.length} монет сейчас не растёт ни одна.`}\n\n`
    + L.map(x => `<b>${x.name}</b> ${nice(x.now)} $, за месяц ${pc0(x.d30)}`).join('\n') + `\n\n<b>Что делать</b>\n<b>Крипта:</b> ${crypto}\n<b>Подарки:</b> ${gift}\n\n<i>По крипте это правило тренда, а не личный совет. Бережёт от падений, но прибыль не обещает.</i>`, reply_markup: kb('', up.map(x => x.name)) };
}
export function coinView({ X }, n, g = null) {
  const x = X[n]; if (!x) return NONE; const t = x.tr, up = Object.values(X).filter(z => z?.tr.up).map(z => z.name), [lo, hi] = x.day ? range(x.day.lo, x.day.hi).split('–') : [];
  return { text: `<b>${n} ${t.up ? 'растёт' : 'падает'} уже ${days(t.since)}</b>\nСейчас <b>${nice(x.now)} $</b>, за месяц ${pc0(x.d30)}` + (lo ? `\nЗавтра, скорее всего, от <b>${lo}</b> до <b>${hi} $</b>` : '')
    + `\n\n<b>Что делать</b>\n${t.up ? `По тренду сейчас держат, а продают, когда цена ниже <b>${nice(t.lvl)} $</b>.` : `По тренду сейчас ждут, а покупают, когда цена выше <b>${nice(t.lvl)} $</b>.`}\nЗа 2 года так вышло ${pc0(t.rule)}, а просто держать ${pc0(t.hold)}.`
    + (g && n === 'TON' ? `\n\nПодарки за месяц в долларах ${Math.abs(g.usd) <= 7 ? 'почти не изменились' : g.usd > 0 ? `подорожали на ${Math.round(g.usd)}%` : `подешевели на ${Math.round(-g.usd)}%`}.` : '') + '\n\n<i>Это правило тренда, а не личный совет.</i>', reply_markup: kb(n, up) };
}
export const cryptoView = async (n, DIR) => { const D = await load(), g = D.ton && DIR ? gifts(DIR, D.ton) : null; return n === 'main' || !COINS.some(c => c[0] === n) ? mainView(D, g) : coinView(D, n, g); };
