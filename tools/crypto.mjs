// Розділ «Крипта»: ціни, рамки на завтра й на тиждень, що видно по ринку. Відкриті дані Kraken і Fear & Greed, без ключів; запити лише коли відкрили розділ.
// Перевірка на двох роках (TON, BTC, ETH, SOL, BNB, XRP): рамка на 80% справджувалась на день у 79–81% випадків, на тиждень у 74–81%.
// Напрям не вгадав жоден із 7 сигналів (тренд 7 і 30 днів, учорашній рух, відскок після −5%, страх, жадібність, BTC учора): 45–55%. Тому «вгору чи вниз» не прогнозуємо і «купи/продай» не радимо.
import { loadHist, steady } from './entry.mjs';
export const COINS = [['TON', 'TONUSD', /^(?:ton|тон|toncoin|тонкоин)$/i], ['BTC', 'XBTUSD', /^(?:btc|биткоин|біткоїн|биток|биткоїн|bitcoin)$/i], ['ETH', 'ETHUSD', /^(?:eth|эфир|ефір|ethereum)$/i], ['SOL', 'SOLUSD', /^(?:sol|солана|solana)$/i], ['BNB', 'BNBUSD', /^(?:bnb|бнб)$/i], ['XRP', 'XRPUSD', /^(?:xrp|рипл|ріпл)$/i]];
const DAY = 864e5, MAIN = 4, av = a => a.reduce((x, y) => x + y, 0) / a.length, q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor((s.length - 1) * p)]; };
const num = (v, d) => v.toLocaleString('ru-RU', { minimumFractionDigits: d, maximumFractionDigits: d }).replace(/\u00a0/g, ' '), dg = v => v >= 1000 ? 0 : v >= 100 ? 1 : v >= 10 ? 2 : 3;
export const usd = v => num(v, dg(v)), range = (a, b) => { const d = Math.max(0, dg(b) - (b >= 1000 ? 0 : 1)), r = v => b >= 1e4 ? Math.round(v / 100) * 100 : v; return num(r(a), d) + '–' + num(r(b), d); }, pc = v => (Math.abs(v) < .05 ? '0' : (v > 0 ? '+' : '−') + num(Math.abs(v), Math.abs(v) >= 9.95 ? 0 : 1)) + '%';
export function parseCrypto(t) { const s = String(t || '').trim().replace(/^\//, ''); if (/^(?:крипта|крипто|crypto|криптовалют[аи])$/i.test(s)) return 'main'; return COINS.find(c => c[2].test(s))?.[0] || null; }

// a — завершені дні {d, c, h, l}; рамка на k днів уперед: власні минулі рухи за рік, поділені на тодішню хитавицю й помножені на нинішню
const lr = (a, i, k = 1) => Math.log(a[i].c / a[i - k].c), volAt = a => a.map((_, i) => i < 14 ? 0 : Math.sqrt(av(Array.from({ length: 14 }, (_, z) => lr(a, i - z) ** 2))));
export function band(a, V, i, k, N = 365) { const R = []; for (let j = Math.max(15, i - N); j <= i - k; j++) if (V[j] > 0) R.push(lr(a, j + k, k) / V[j]); return R.length < 60 ? null : [q(R, .1) * V[i], q(R, .9) * V[i]]; }
export function hits(a, V, k, days = 90) { let n = 0, h = 0; for (let i = a.length - days - k; i < a.length - k; i++) { if (i < 80) continue; const b = band(a, V, i, k), r = lr(a, i + k, k); if (!b) continue; n++; if (r >= b[0] && r <= b[1]) h++; } return n >= 60 ? h / n * 100 : null; }
export function look(name, raw, B = null) {
  const now = +raw.at(-1)[4], a = raw.slice(0, -1).map(x => ({ d: Math.floor(x[0] / 86400), c: +x[4], h: +x[2], l: +x[3] })); if (!(now > 0) || a.length < 120) return null;
  const V = volAt(a), i = a.length - 1, f = k => { const b = band(a, V, i, k); return b && { lo: now * Math.exp(b[0]), hi: now * Math.exp(b[1]), hit: hits(a, V, k) }; }, back = k => (now / a[a.length - k].c - 1) * 100, m = [...a.slice(-30), { h: +raw.at(-1)[2], l: +raw.at(-1)[3] }], usual = q(V.slice(-180).filter(Boolean), .5), ma = av(a.slice(-50).map(x => x.c));
  let r = null; if (B) { const M = new Map(B.slice(0, -1).map((x, j, z) => [Math.floor(x[0] / 86400), j ? Math.log(x[4] / z[j - 1][4]) : null])), X = [], Y = []; for (let j = a.length - 90; j < a.length; j++) { const b = M.get(a[j].d); if (b != null) { X.push(b); Y.push(lr(a, j)); } } if (X.length > 60) { const mx = av(X), my = av(Y); r = av(X.map((x, z) => (x - mx) * (Y[z] - my))) / Math.sqrt(av(X.map(x => (x - mx) ** 2)) * av(Y.map(y => (y - my) ** 2))); } }
  return { name, now, d1: back(1), d7: back(7), d30: back(30), day: f(1), week: f(7), lo: Math.min(...m.map(x => x.l)), hi: Math.max(...m.map(x => x.h)), ma: (now / ma - 1) * 100, vol: V[i] / usual, r };
}
// слабкий — падає за місяць і нижче середньої за 50 днів; зростає — навпаки
export const mood = x => x.d30 < -5 && x.ma < 0 ? 'слабый' : x.d30 > 5 && x.ma > 0 ? 'растёт' : 'без направления';
const FEAR = v => v < 25 ? 'сильный страх' : v < 45 ? 'страх' : v <= 55 ? 'спокойное' : v <= 75 ? 'жадность' : 'сильная жадность';
// ціни подарунків від 20 TON за місяць у TON і в доларах: середина по колекціях, де історія цін порівнянна (steady)
export function gifts(DIR, ton) { try { const H = Object.values(loadHist(DIR).d), days = [...new Set(H.flatMap(h => Object.keys(h).map(Number)))].sort((x, y) => x - y), e = days.at(-1), b = days.filter(d => d <= e - 30).at(-1); if (!b || e - b > 40) return null; const R = H.filter(h => steady(h, b)).map(h => (h[e] ?? h[e - 1]) / h[b]).filter(x => x > 0 && x < 5), T = new Map(ton.map(x => [Math.floor(x[0] / 86400), +x[4]])), t = T.get(e) / T.get(b); return R.length >= 20 && t > 0 ? { ton: (q(R, .5) - 1) * 100, usd: (q(R, .5) * t - 1) * 100, rate: (t - 1) * 100 } : null; } catch (e) { return null; } }

const js = u => fetch(u, { signal: AbortSignal.timeout(8000) }).then(r => r.ok ? r.json() : null).catch(() => null), mem = {};
export async function load(now = Date.now()) {
  await Promise.all([...COINS.map(async ([n, p]) => { if (now - (mem[n]?.t || 0) < 12e4) return; const j = await js('https://api.kraken.com/0/public/OHLC?interval=1440&pair=' + p), a = j && Object.values(j.result || {})[0]; if (Array.isArray(a) && a.length > 120) mem[n] = { t: now, a }; }),
    (async () => { if (now - (mem.fg?.t || 0) < 36e5) return; const j = await js('https://api.alternative.me/fng/?limit=1'), v = +j?.data?.[0]?.value; if (v >= 0) mem.fg = { t: now, v }; })()]);
  const X = {}; for (const [n] of COINS) if (mem[n] && now - mem[n].t < 36e5) X[n] = look(n, mem[n].a, n === 'BTC' ? null : mem.BTC?.a); return { X, fg: mem.fg && now - mem.fg.t < 2 * DAY ? mem.fg.v : null, ton: mem.TON?.a };
}
const kb = cur => ({ inline_keyboard: [COINS.slice(0, 3), COINS.slice(3)].map(r => r.map(([n]) => ({ text: (n === cur ? '• ' : '') + n, callback_data: 'c:' + n }))).concat([[{ text: cur ? 'Весь рынок' : 'Обновить', callback_data: 'c:main' }]]) });
const NONE = { text: 'Биржа сейчас не отвечает, нажми ещё раз через минуту.', reply_markup: { inline_keyboard: [[{ text: 'Обновить', callback_data: 'c:main' }]] } };
export function mainView({ X, fg }) {
  const L = COINS.slice(0, MAIN).map(c => X[c[0]]).filter(Boolean), b = X.BTC; if (!L.length) return NONE;
  return { text: '<b>Крипта</b>\n' + (b ? `Рынок ${mood(b)}: BTC за неделю ${pc(b.d7)}, за месяц ${pc(b.d30)}\n` : '') + (fg != null ? `Настроение: ${FEAR(fg)}, ${fg} из 100\n` : '') + '\n' + L.map(x => `<b>${x.name} ${usd(x.now)} $</b>, сегодня ${pc(x.d1)}` + (x.day ? `\nдо завтра ${range(x.day.lo, x.day.hi)}` : '')).join('\n\n') + '\n\n<i>В такие рамки цена попадает 8 дней из 10. Вверх или вниз, заранее не угадать.</i>', reply_markup: kb() };
}
export function coinView({ X, fg, ton }, n, DIR) {
  const x = X[n]; if (!x) return NONE; const g = n === 'TON' && ton && DIR ? gifts(DIR, ton) : null, near = (x.now / x.lo - 1) * 100, far = (x.hi / x.now - 1) * 100;
  const see = [`Тренд: ${{ 'слабый': 'вниз', 'растёт': 'вверх', 'без направления': 'без направления' }[mood(x)]}, цена ${Math.abs(x.ma) < 1 ? 'около средней' : (x.ma < 0 ? 'ниже' : 'выше') + ` средней за 50 дней на ${num(Math.abs(x.ma), 0)}%`}`,
    `Качает ${x.vol > 1.25 ? 'сильнее обычного, резкие движения вероятнее' : x.vol < .8 ? 'слабее обычного' : 'как обычно'}`, `Дно месяца ${usd(x.lo)}, верх ${usd(x.hi)}`, ...(x.r != null ? [x.r > .75 ? 'Почти всегда ходит вслед за BTC' : x.r > .45 ? 'Часто ходит вслед за BTC, но не всегда' : 'Ходит сам по себе, не за BTC'] : [])];
  const tip = [near < 5 ? `Рядом дно месяца: ниже ${usd(x.lo)} будет новый минимум` : far < 5 ? `Рядом верх месяца: выше ${usd(x.hi)} будет новый максимум` : '', fg != null && fg < 20 ? 'Сильный страх роста не обещает: после таких дней BTC через неделю рос примерно в половине случаев' : '', g ? `Подарки от 20 TON за месяц: в TON ${pc(g.ton)}, а в долларах ${pc(g.usd)}. ${g.ton > 5 && g.rate < -5 ? (g.usd < g.ton / 2 ? 'Большая часть' : 'Часть') + ' роста в TON это падение самого TON' : g.rate > 5 ? 'TON за это время вырос сам' : 'Курс почти не повлиял'}` : ''].filter(Boolean);
  return { text: `<b>${n} ${usd(x.now)} $</b>\nСегодня ${pc(x.d1)}, неделя ${pc(x.d7)}, месяц ${pc(x.d30)}\n\n<b>Прогноз</b>, проверен на 90 днях\n` + [x.day && `До завтра: <b>${range(x.day.lo, x.day.hi)}</b>${x.day.hit ? ` (сбылось в ${Math.round(x.day.hit)}%)` : ''}`, x.week && `За неделю: <b>${range(x.week.lo, x.week.hi)}</b>${x.week.hit ? ` (сбылось в ${Math.round(x.week.hit)}%)` : ''}`].filter(Boolean).join('\n') + `\n\n<b>Что видно</b>\n${see.join('\n')}` + (tip.length ? `\n\n<b>На что смотреть</b>\n${tip.join('\n')}` : '') + '\n\n<i>Это статистика, а не совет покупать или продавать.</i>', reply_markup: kb(n) };
}
export const cryptoView = async (n, DIR) => { const D = await load(); return n === 'main' || !COINS.some(c => c[0] === n) ? mainView(D) : coinView(D, n, DIR); };
