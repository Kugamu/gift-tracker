// «купил https://t.me/nft/DeskCalendar-11» — бот сам знаходить останню покупку цього номера в публічних каналах продажів, а потім чекає на наступну: це і є продаж.
// Дані особисті: у журнал пишемо лише кількість. st.g — що є зараз, st.done — продане.
import { createCipheriv, randomBytes } from 'node:crypto';
import { nk } from './black.mjs';
import { flow, recalc, extraIn } from './bal.mjs';
const H = 36e5, DAY = 24 * H, SOON = .5 * H, E = encodeURIComponent;
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'), f = v => (Math.abs(v) >= 100 ? Math.round(v) : Math.round(v * 10) / 10).toLocaleString('ru-RU').replace('-', '−'), sg = v => (Math.round(v * 10) > 0 ? '+' : '') + f(v);
const w = (n, a, b, c) => n % 10 === 1 && n % 100 !== 11 ? a : n % 10 > 1 && n % 10 < 5 && (n % 100 < 12 || n % 100 > 14) ? b : c;
export const span = ms => { const m = Math.max(1, Math.round(ms / 6e4)), h = Math.round(m / 60), d = Math.round(h / 24); return m < 60 ? `${m} мин` : h < 48 ? `${h} ${w(h, 'час', 'часа', 'часов')}` : `${d} ${w(d, 'день', 'дня', 'дней')}`; };
// MRKT показує ціну разом із 2% покупця, тож продавець отримує її поділену на 1,02; на Portals 2% знімають із продавця
export const net = (p, mk) => mk === 'mrkt' ? p / 1.02 : p * .98;
const strip = s => s.replace(/<br\/?>/g, '\n').replace(/<[^>]+>/g, '').replace(/&#0?39;/g, "'").replace(/&amp;/g, '&');
const getPage = u => fetch(u, { signal: AbortSignal.timeout(10000) }).then(r => r.ok ? r.text() : '');
export const keyOf = s => { const m = String(s).match(/^(.*?)[-\s#]+(\d+)$/); return m ? nk(m[1]) + '-' + +m[2] : ''; };
// усі продажі цього номера, від нових до старих; undefined — не вдалося перевірити
export async function sales(name, no, page = getPage) {
  const R = await Promise.all([['mrkt', 'mrktnotification'], ['portals', 'portals_notifications']].map(async ([mk, ch]) => { const h = await page('https://t.me/s/' + ch + '?q=' + E(name.replace(/[’']s\b/g, '') + ' ' + no)).catch(() => ''); if (!h) return null;
    return [...h.matchAll(/tgme_widget_message_text[^>]*>([\s\S]*?)<\/div>[\s\S]*?datetime="([^"]+)"/g)].map(m => { const s = strip(m[1]), n = s.match(/Gift Sold\s*([^\n#]+?)\s*#(\d+)/), p = s.match(/Price:\s*([\d.,]+)/); return n && p && n[2] === String(no) && nk(n[1]) === nk(name) && !/pinned «/.test(s) ? { p: +p[1].replace(/,/g, ''), mk, t: Date.parse(m[2]) } : null; }).filter(z => z && z.p > 0 && z.t); }));
  return R.includes(null) ? undefined : R.flat().sort((a, b) => b.t - a.t).filter((x, i, a) => !a.slice(i + 1).some(y => y.mk === x.mk && y.p === x.p && x.t - y.t < 12e4)); // один продаж канал інколи публікує двічі (до 4% постів)
}
// Подарунок за посиланням. Спершу Satellite: знає кожну колекцію й відповідає одразу (28.12 перевірив усі 126). Сторінка t.me — запасна: після пʼяти за хвилину Telegram віддає серверу порожню,
// без назви, і бот через це писав «Не вижу подарка». undefined — ніхто не відповів, спробуємо ще; null — такого подарунка немає
export async function gift(slug, page = getPage, gs = null) {
  const p = 'gift/by-slug/' + E(slug), j = gs && (await gs(p) || await gs(p)); if (j?.collectionName && j.number != null) return { c: j.collectionName, no: String(j.number), m: j.modelName || '', bd: j.backdropName || '' };
  const h = await page('https://t.me/nft/' + E(slug)).catch(() => ''), name = h && h.match(/og:title" content="([^"]*)/)?.[1]; if (!name) return undefined; const n = strip(name).match(/^(.+?) #(\d+)$/); if (!n) return null;
  const t = strip(h.replace(/<\/t[dh]>/g, ' ')).replace(/\s+/g, ' '), g = (a, b) => t.match(new RegExp(` ${a} (.{1,60}?) [\\d.]+% ${b} `))?.[1] || ''; return { c: n[1], no: n[2], m: g('Model', 'Backdrop'), bd: g('Backdrop', 'Symbol') };
}
// «купил ссылка», «купил ссылка 52», «купил Desk Calendar #11 за 52», «продал ссылка 60», «удали ссылка»; кілька посилань — кілька рядків
export function parseOwn(text) {
  const s = String(text || '').trim(), v = s.match(/^\/?(купил[аи]?|купив|купила|куплено|продал[аи]?|продав|продано|удали(?:ть)?|видали(?:ти)?)(?![\p{L}])/iu); if (!v) return null; const k = /^к/i.test(v[1]) ? 'buy' : /^п/i.test(v[1]) ? 'sell' : 'del', o = [], num = x => { const p = parseFloat(String(x || '').replace(',', '.')); return p > 0 && p < 1e6 ? p : 0; };
  for (const l of s.slice(v[0].length).split('\n')) { const u = [...l.matchAll(/(?:https?:\/\/)?(?:t|telegram)\.me\/nft\/([A-Za-z0-9]+-\d+)[^\s]*/gi)];
    if (u.length) u.forEach((m, i) => { const rest = l.slice(m.index + m[0].length, u[i + 1]?.index ?? l.length).match(/^\s*(?:за|по|[-–—:])?\s*(\d+(?:[.,]\d+)?)/i); o.push({ k, slug: m[1], p: num(rest?.[1]) }); });
    else { const m = l.match(/([A-Za-z][A-Za-z0-9’' .-]*?)\s*#\s*(\d+)(?:\s*(?:за|по|[-–—:])?\s*(\d+(?:[.,]\d+)?))?/i); if (m) o.push({ k, slug: m[1].replace(/[^A-Za-z0-9]/g, '') + '-' + m[2], p: num(m[3]) }); } }
  return o.length ? o.slice(0, 10) : [{ k, slug: '' }];
}
// нова команда в черзі. Ту саму ще раз, поки перша чекає, вдруге не записуємо: лишаємо останню, а ціну, якщо в ній її немає, беремо з попередньої
export function enqueue(st, L) { for (const z of L) { const Q = st.todo ||= [], i = z.slug ? Q.findIndex(x => x.k === z.k && nk(x.slug) === nk(z.slug)) : -1; if (i >= 0) { const [o] = Q.splice(i, 1); if (!z.p) z.p = o.p; } Q.push(z); } }
// курс TON у доларах: останні ~10 днів погодинно з market.json, старіше — денний курс Kraken, запамʼятований у st.td
let HT = [], TD = {}; const dayK = t => Math.floor(t / DAY), hourly = t => { let r = 0; for (const [h, v] of HT) { if (h > t) break; r = v; } return r; };
export const rate = () => HT.at(-1)?.[1] || 0; // курс зараз
export const tonAt = t => t > 0 ? hourly(t) || TD[dayK(t)] || 0 : 0;
export async function loadTon(st, ton, get = u => fetch(u, { signal: AbortSignal.timeout(15000) }).then(r => r.json())) {
  HT = (ton || []).map(x => [Date.parse(x[0] + ':00:00Z'), x[1]]); TD = st.td ||= {}; const need = [...(st.g || []), ...(st.done || [])].map(x => x.bt).filter(t => t > 0 && !hourly(t) && !TD[dayK(t)]); if (!need.length) return;
  try { const j = await get('https://api.kraken.com/0/public/OHLC?interval=1440&pair=TONUSD'), a = Object.values(j.result || {})[0]; if (Array.isArray(a)) for (const x of a) if (need.some(t => dayK(t) === dayK(x[0] * 1000))) TD[dayK(x[0] * 1000)] = +x[4]; } catch (e) {}
}
// заробіток у доларах: за курсом у день купівлі й у день продажу; null — курс невідомий
export const usd = r => { const a = tonAt(r.bt), b = tonAt(r.t); return a && b ? r.net * b - r.buy * a : null; };
const us = v => v == null ? '' : `, ${v < 0 ? '−' : '+'}$${f(Math.abs(v))}`;
const newId = () => randomBytes(6).toString('hex');
const nameOf = g => g.c + ' #' + g.no, same = (g, slug) => (g.slug ? keyOf(g.slug) : keyOf(g.n)) === keyOf(slug);
const HELP = 'Не вижу подарка. Напиши так:\nкупил https://t.me/nft/DeskCalendar-11', NONE = s => `Не нашёл подарок <b>${esc(s)}</b>. Проверь ссылку и пришли ещё раз.`;
export const SLOW = 'Telegram сейчас не отвечает. Запишу сам, как только ответит, писать ещё раз не нужно.';
function close(st, g, s, now) { const r = { i: g.id || newId(), src: g.src, s: g.slug || g.c.replace(/[^A-Za-z0-9]/g, '') + '-' + (g.n.match(/(\d+)\s*$/)?.[1] || ''), mk: s.mk || '', n: g.n, k: keyOf(g.slug || g.n), ...(g.b ? { b: g.b } : {}), buy: g.buy, sell: s.p, net: s.own ? s.p : net(s.p, s.mk), bt: g.bt || 0, ...(g.bm ? { bm: g.bm } : {}), t: s.t }; st.g = st.g.filter(x => x !== g); (st.done ||= []).push(r); st.done = st.done.slice(-300);
  return `Продано: <b>${esc(g.n)}</b>, ${f(s.p)} TON, <b>${sg(r.net - r.buy)}</b>${us(usd(r))}`; }
// наскільки ціна поста відрізняється від моєї; MRKT інколи показує її разом із 2% покупця
const off = (x, buy) => Math.min(Math.abs(x.p / buy - 1), x.mk === 'mrkt' ? Math.abs(x.p / 1.02 / buy - 1) : 1);
// відповідь на одну команду; undefined — канали не відповіли, спробуємо наступного разу
export async function doOwn(st, a, now = Date.now(), page = getPage, gs = null) {
  st.g ||= []; if (!a.slug) return HELP; const have = st.g.find(g => same(g, a.slug));
  if (a.k === 'del') { if (!have) return 'Такого подарка в списке нет.'; st.g = st.g.filter(g => g !== have); if (have.id) st.del = [...(st.del || []), have.id].slice(-50); return `Убрал: <b>${esc(have.n)}</b>`; }
  if (a.k === 'sell') { if (!have) return 'Такого подарка в списке нет. Сначала добавь его: «купил» и ссылка.'; if (a.p) return close(st, have, { p: a.p, t: now, own: true }, now); const s = await sales(have.c, (have.slug || have.n).match(/(\d+)$/)[1], page); if (!s) return undefined; const z = have.bt && s.filter(x => x.t > have.bt).at(-1); return z ? close(st, have, z, now) : 'Продажу в каналах не нашёл. Напиши с ценой, которую получил:\nпродал ' + `https://t.me/nft/${esc(a.slug)} 60`; }
  const G = await gift(a.slug, page, gs); if (G === undefined) return undefined; if (!G) return NONE(a.slug); const L = await sales(G.c, G.no, page); if (!L) return undefined; const z = L[0], mt = a.t || now;
  const near = a.p && L.filter(x => off(x, a.p) < .03 && Math.abs(x.t - mt) < 3 * DAY).sort((x, y) => off(x, a.p) - off(y, a.p))[0], s = near || (a.p ? null : z);
  if (!s && !a.p) return `Не нашёл покупку <b>${esc(nameOf(G))}</b>. Пришли с ценой:\nкупил https://t.me/nft/${esc(a.slug)} 52`;
  const g = { id: have?.id || newId(), n: nameOf(G), c: G.c, slug: a.slug, m: G.m, bd: G.bd, b: /^(onyx )?black$/i.test(G.bd) ? G.bd : '', buy: a.p || s.p, t: 0, bt: s ? s.t : mt, d: s ? s.t : mt, at: mt, mt, src: 1, ask: a.p ? 1 : 0, ...(s ? { bm: s.mk } : {}), /* де куплений, там і лежить */ ...(near ? { pd: off(near, a.p) } : {}) };
  st.g = [...st.g.filter(x => x !== have), g].slice(-40); const old = s && mt - s.t > DAY;
  return `Записал: <b>${esc(g.n)}</b>, ${f(g.buy)} TON${old ? ', куплен ' + span(mt - s.t) + ' назад' : ''}`; // давню покупку позначаємо: ціна могла бути ще попереднього власника
}
// чи продали щось із мого: наступна покупка цього номера після моєї
export async function watch(st, now = Date.now(), page = getPage, late = () => false, only = null) {
  const out = [], L = (st.g || []).filter(g => (g.slug || /#\s*\d+/.test(g.n)) && g.c && (!only || only.has(keyOf(g.slug || g.n)))), k = L.length && !only ? (st.wi || 0) % L.length : 0, Q = [...L.slice(k), ...L.slice(0, k)];
  for (const g of Q) {
    if (late()) break; const s = await sales(g.c, (g.slug || g.n).match(/(\d+)\s*$/)[1], page); if (!only) st.wi = (st.wi || 0) % L.length + 1; if (!s || !st.g.includes(g)) continue; // поки чекали, продаж міг записати інший прохід
    // подарунок зі списку застосунку: своєї покупки ще не знаємо — шукаємо за ціною, інакше рахуємо від кінця наступного дня
    if (!g.bt) { const b = s.find(x => Math.abs(x.p / g.buy - 1) < .03 && (!g.d || Math.abs(x.t - g.d) < 2.5 * DAY)); g.bt = b ? b.t : g.d ? g.d + 1.5 * DAY : now; }
    // до 25.12 продаж майже за ціну покупки міг зійти за запізнілий пост про саму покупку — повертаємо справжню дату покупки
    if (g.fix && g.ask && g.pd === undefined) { const c = s.find(x => x.t === g.bt), b = s.filter(x => x.t < g.bt && x.t <= g.mt + SOON && g.mt - x.t < 3 * DAY && off(x, g.buy) < .03).sort((x, y) => off(x, g.buy) - off(y, g.buy))[0]; if (c && b && off(b, g.buy) <= off(c, g.buy)) { g.bt = g.d = b.t; g.pd = off(b, g.buy); } }
    const z = s.filter(x => x.t > g.bt).at(-1); if (!z) continue;
    if (g.src && !g.fix && !g.ask && g.mt - g.bt > SOON && z.t > g.mt - SOON && z.t - g.mt < SOON / 3 || g.ask && !g.fix && off(z, g.buy) < .03 && off(z, g.buy) + .002 < (g.pd ?? 1) && z.t - g.mt < SOON) { const was = g.buy; g.fix = 1; g.bt = g.d = z.t; if (!g.ask) { g.buy = z.p; out.push(`Исправил: <b>${esc(g.n)}</b>, ${f(z.p)} TON вместо ${f(was)}`); } continue; } // пост про мою ж покупку вийшов пізніше за повідомлення
    out.push(close(st, g, z, now));
  } return out;
}
// стрічки обох каналів щохвилини: чи є там мої подарунки. seen — номер останнього прочитаного поста; сторінка вміщує близько хвилини, тож догортаємо до нього
export async function feed(st, seen, page = getPage) {
  const mine = new Set((st.g || []).map(g => keyOf(g.slug || g.n)).filter(Boolean)), hit = new Set(); if (!mine.size) { delete seen.mrktnotification; delete seen.portals_notifications; return hit; }
  await Promise.all(['mrktnotification', 'portals_notifications'].map(async ch => {
    const last = seen[ch]; let top = 0, before = 0;
    for (let i = 0; i < (last ? 8 : 1); i++) {
      const h = await page('https://t.me/s/' + ch + (before ? '?before=' + before : '')).catch(() => ''), ids = [...h.matchAll(/data-post="[^"\/]+\/(\d+)"/g)].map(m => +m[1]); if (!ids.length) { if (!i) return; break; }
      for (const m of h.matchAll(/(?:t|telegram)\.me\/nft\/([A-Za-z0-9]+-\d+)/gi)) { const k = keyOf(m[1]); if (mine.has(k)) hit.add(k); } top ||= Math.max(...ids); before = Math.min(...ids); if (!last || before <= last + 1) break;
    }
    seen[ch] = top;
  })); return hit;
}
// список із застосунку не стирає те, що додано повідомленням, і не повертає вже продане
export const keep = (old, app, done = []) => { const mine = (old || []).filter(g => g.src), ks = new Set(mine.map(g => keyOf(g.slug))); return [...app.filter(g => { const k = keyOf(g.n); return !k || !ks.has(k) && !done.some(z => z.k === k && (!g.d || g.d <= z.t)); }), ...mine].slice(-40); };

// ---- угоди для застосунку: app.enc у публічній гілці, AES-256-GCM; ключ бачать лише бот (my.enc) і застосунок (посилання з чату) ----
export const newKey = () => randomBytes(32).toString('base64url');
export function sealApp(obj, key) { const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', Buffer.from(key, 'base64url'), iv); return Buffer.concat([iv, c.update(JSON.stringify(obj), 'utf8'), c.final(), c.getAuthTag()]).toString('base64'); }
// a — подарунок прийшов зі списку застосунку: там він уже є, тож лише позначаємо продаж. r — курс TON у доларах на той момент
// баланс названо, а різницю ще не пораховано (попереднього не було): застосунок покаже, що прибуток неповний, і спитає сам
export const lost = st => !!st.base?.s && !st.base.n && !(st.adj || []).some(x => x.t === st.base.at);
export function appData(st) {
  const at = tonAt;
  // b — різниці балансу (дрібні угоди без запису), k — які подарунки застосунку бот знає, f — вільні TON за останнім названим балансом
  const A = (st.adj || []).slice(-30), ext = { ...(A.length ? { b: A.map(x => ({ i: x.i, v: x.v, t: x.t, a: x.at, f: x.fr, r: at(x.t) })), k: (st.g || []).filter(g => !g.src).map(g => keyOf(g.slug || g.n)).filter(Boolean) } : {}), ...(st.base?.s ? { f: [st.free, st.base.at, ...(lost(st) ? [1] : [])] } : {}) };
  const buy = x => ({ i: x.id || x.i, s: x.slug || x.s, n: x.n, p: x.buy, t: x.bt || 0, r: at(x.bt || 0), ...(x.src ? {} : { a: 1 }) });
  return { v: 1, tn: HT.at(-1)?.[1] || 0, d: [...(st.g || []).filter(g => g.src).map(buy), ...(st.done || []).filter(x => x.i).slice(-100).map(x => ({ ...buy(x), x: { p: x.mk === 'portals' ? x.sell : +x.net.toFixed(4), m: x.mk === 'portals' ? 'cut' : 'top', t: x.t, r: at(x.t) } }))], del: st.del || [], ...ext };
}
export const parseLink = t => /^\/?(?:приложение|застосунок|додаток|app)$/i.test(String(t || '').trim());
export function linkMsg(key) { const u = 'https://kugamu.github.io/gift-tracker/#bk=' + key; return { text: 'Подключи приложение один раз, дальше сделки будут появляться там сами.', reply_markup: { inline_keyboard: [[{ text: 'Подключить в Telegram', web_app: { url: u } }], [{ text: 'В браузере', url: u }, { text: 'Скопировать код', copy_text: { text: 'bk=' + key } }]] } }; }

// «цель» або «цель 500»: скільки є, скільки заробив і коли з таким темпом дійде. price(g) — ціна подарунка зараз або 0
export function parseGoal(t) { const m = /^\/?(?:цель|ціль|goal)(?:[\s_:]+(\d{1,6}(?:[.,]\d+)?))?(?:\s*(?:ton|тон))?$/i.exec(String(t || '').trim()); return m ? { v: m[1] ? parseFloat(m[1].replace(',', '.')) : 0 } : null; }
const term = d => { const n = Math.ceil(d), m = Math.round(d / 30); return n < 60 ? `${n} ${w(n, 'дня', 'дней', 'дней')}` : `${m} ${w(m, 'месяца', 'месяцев', 'месяцев')}`; };
export function goalText(st, price, now = Date.now()) {
  const G = st.goal || 500, inG = (st.g || []).reduce((a, g) => a + (price(g) || g.buy), 0), has = st.free != null, tot = inG + (st.free || 0), S = (st.done || []).filter(x => now - x.t < 14 * DAY), ad = d => extraIn(st, now - d * DAY, now), first = Math.min(now, ...S.map(x => x.t), ...(st.adj || []).filter(x => now - x.t < 14 * DAY).map(x => x.fr)), span = Math.max(3, Math.min(14, (now - first) / DAY)), wk = S.filter(x => now - x.t < 7 * DAY), sum = a => a.reduce((k, x) => k + x.net - x.buy, 0), pd = (sum(S) + ad(14)) / span, W = sum(wk) + ad(7), has7 = wk.length || Math.abs(ad(7)) >= .05, U = wk.map(usd), u = has7 && !U.includes(null) && (rate() || !ad(7)) ? U.reduce((a, b) => a + b, 0) + ad(7) * rate() : null, left = G - tot;
  return `<b>Цель ${f(G)} TON</b>\n` + (has ? `Сейчас: <b>${f(tot)}</b>, осталось ${f(Math.max(0, left))}\n` : `В подарках: <b>${f(inG)}</b>. Чтобы посчитать всё, напиши свободные TON: «баланс 130»\n`) + (has7 ? `За 7 дней: <b>${sg(W)} TON</b>${us(u)}\n` : 'За 7 дней продаж нет\n')
    + (!has ? '' : left <= 0 ? 'Цель достигнута' : S.length < 3 && !(st.adj || []).some(x => now - x.t < 14 * DAY) ? 'Срок посчитаю после трёх продаж' : pd <= 0 ? 'С таким темпом цель не приближается' : `С таким темпом ещё около ${term(left / pd)}`);
}
// підсумок тижня в неділю ввечері; null — за тиждень нічого не було
export function weekText(st, price, now = Date.now()) {
  const D = (st.done || []).filter(x => x.buy > 0 && x.net > 0), cut = (a, b) => D.filter(x => now - x.t >= a * DAY && now - x.t < b * DAY), W = cut(0, 7), sum = a => a.reduce((k, x) => k + x.net - x.buy, 0), got = (st.g || []).filter(g => now - (g.bt || g.at || 0) < 7 * DAY).length, ad = extraIn(st, now - 7 * DAY, now), adW = extraIn(st, now - 14 * DAY, now - 7 * DAY), small = Math.abs(ad) >= .05; if (!W.length && !got && !small) return null;
  const U = W.map(usd), u = W.length && !U.includes(null) ? U.reduce((a, b) => a + b, 0) : null, B = [...W].sort((a, b) => b.net - b.buy - a.net + a.buy)[0], was = cut(7, 14), G = st.goal || 500, tot = st.free != null ? (st.g || []).reduce((a, g) => a + (price(g) || g.buy), 0) + st.free : null;
  return '<b>Итоги недели</b>\n' + (W.length ? `${W.length} ${w(W.length, 'продажа', 'продажи', 'продаж')}: <b>${sg(sum(W))} TON</b>${us(u)}\n` + (W.length > 1 && B.net > B.buy ? `Лучшая: ${esc(B.n)}, <b>${sg(B.net - B.buy)}</b>\n` : '') + '' : `Продаж не было${got ? `, купил ${got}` : ''}\n`) + (small ? `Мелкие сделки без записи: <b>${sg(ad)} TON</b>\n` : '') + (was.length || Math.abs(adW) >= .05 ? `Неделей раньше: ${sg(sum(was) + adW)} TON\n` : '')
    + (tot == null ? 'Напиши свободные TON, например «баланс 130», и покажу, сколько до цели.' : tot >= G ? `Цель ${f(G)} TON достигнута` : `До цели ${f(G)}: сейчас <b>${f(tot)}</b>, осталось ${f(G - tot)}`);
}
// вільні TON: сума, яку назвав користувач, мінус пізніші покупки, плюс пізніші продажі. Рахуємо щоразу з угод, тож виправлення й видалення враховуються самі
export function setFree(st, v, now = Date.now()) { st.base = { v, at: now, s: 1 }; st.free = v; }
export function free(st, now = Date.now()) {
  recalc(st, now); if (!st.base) { if (st.free == null) return; st.base = { v: st.free, at: now }; } const { v, at } = st.base;
  st.free = Math.max(0, Math.round((v + flow(st, at)) * 100) / 100);
}
// покупки без команди: новий подарунок у профілі користувача (getUserGifts) — записуємо, якщо його купили на маркеті за останні 3 дні.
// names — усі унікальні подарунки профілю зараз; перший раз лише запамʼятовуємо. Подарунки, що лежать на маркеті, тут не видно
export async function fromProfile(st, names, now = Date.now(), page = getPage, late = () => false, gs = null) {
  const out = [], cur = names.map(keyOf); if (!st.pr) { st.pr = cur; return out; }
  const known = new Set(st.pr), keep = new Set(cur.filter(k => known.has(k)));
  for (const s of names.filter(x => !known.has(keyOf(x)))) {
    const k = keyOf(s); if ((st.g || []).some(g => same(g, s))) { keep.add(k); continue; } if (late() || out.length >= 5) continue;
    const was = st.g || [], t = await doOwn(st, { k: 'buy', slug: s, t: now }, now, page, gs); if (t === undefined) continue; keep.add(k);
    const g = st.g.find(x => same(x, s)); if (!g) continue; g.bm = 'tg'; // лежить у профілі
    if (now - g.bt > 3 * DAY || (st.done || []).some(d => keyOf(d.s) === k && d.t >= g.bt)) st.g = was; else out.push(t);
  }
  st.pr = [...keep]; return out;
}
