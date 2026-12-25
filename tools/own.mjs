// «купил https://t.me/nft/DeskCalendar-11» — бот сам знаходить останню покупку цього номера в публічних каналах продажів, а потім чекає на наступну: це і є продаж.
// Дані особисті: у журнал пишемо лише кількість. st.g — що є зараз, st.done — продане.
import { nk } from './black.mjs';
const H = 36e5, DAY = 24 * H, SOON = .5 * H, E = encodeURIComponent, MKN = { mrkt: 'MRKT', portals: 'Portals' };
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
export async function gift(slug, page = getPage) {
  const h = await page('https://t.me/nft/' + E(slug)).catch(() => ''); if (!h) return undefined; const n = strip(h.match(/og:title" content="([^"]*)/)?.[1] || '').match(/^(.+?) #(\d+)$/); if (!n) return null;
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
const nameOf = g => g.c + ' #' + g.no, same = (g, slug) => (g.slug ? keyOf(g.slug) : keyOf(g.n)) === keyOf(slug);
const HELP = 'Не вижу подарка. Напиши так:\nкупил https://t.me/nft/DeskCalendar-11';
function close(st, g, s, now) { const r = { n: g.n, k: keyOf(g.slug || g.n), buy: g.buy, sell: s.p, net: s.own ? s.p : net(s.p, s.mk), bt: g.bt || 0, t: s.t }; st.g = st.g.filter(x => x !== g); (st.done ||= []).push(r); st.done = st.done.slice(-300);
  const mon = st.done.filter(x => now - x.t < 30 * DAY), sum = mon.reduce((a, x) => a + x.net - x.buy, 0);
  return `<b>Продано: ${esc(g.n)}</b>\nКупил за <b>${f(g.buy)}</b>, продал за <b>${f(s.p)}</b>${s.mk ? ` (${MKN[s.mk]})` : ''}\nЗаработок: <b>${sg(r.net - r.buy)} TON</b>${r.bt ? ' за ' + span(s.t - r.bt) : ''}` + (mon.length > 1 ? `\nЗа 30 дней: <b>${sg(sum)} TON</b>, продаж ${mon.length}` : ''); }
// відповідь на одну команду; undefined — канали не відповіли, спробуємо наступного разу
export async function doOwn(st, a, now = Date.now(), page = getPage) {
  st.g ||= []; if (!a.slug) return HELP; const have = st.g.find(g => same(g, a.slug));
  if (a.k === 'del') { if (!have) return 'Такого подарка в списке нет.'; st.g = st.g.filter(g => g !== have); return `<b>${esc(have.n)}</b>: убрал из списка.`; }
  if (a.k === 'sell') { if (!have) return 'Такого подарка в списке нет. Сначала добавь его: «купил» и ссылка.'; if (a.p) return close(st, have, { p: a.p, t: now, own: true }, now); const s = await sales(have.c, (have.slug || have.n).match(/(\d+)$/)[1], page); if (!s) return undefined; const z = have.bt && s.filter(x => x.t > have.bt).at(-1); return z ? close(st, have, z, now) : 'Продажу в каналах не нашёл. Напиши с ценой, которую получил:\nпродал ' + `https://t.me/nft/${esc(a.slug)} 60`; }
  const G = await gift(a.slug, page); if (G === undefined) return undefined; if (!G) return HELP; const L = await sales(G.c, G.no, page); if (!L) return undefined; const z = L[0], mt = a.t || now;
  const near = a.p && L.find(x => Math.abs(x.p / a.p - 1) < .03 && Math.abs(x.t - mt) < 3 * DAY), s = near || (a.p ? null : z);
  if (!s && !a.p) return `<b>${esc(nameOf(G))}</b>\nПокупку в каналах не нашёл. Напиши с ценой:\nкупил https://t.me/nft/${esc(a.slug)} 52`;
  const g = { n: nameOf(G), c: G.c, slug: a.slug, m: G.m, bd: G.bd, b: /^(onyx )?black$/i.test(G.bd) ? G.bd : '', buy: a.p || s.p, t: 0, bt: s ? s.t : mt, d: s ? s.t : mt, at: mt, mt, src: 1, ask: a.p ? 1 : 0 };
  st.g = [...st.g.filter(x => x !== have), g].slice(-40); const old = s && mt - s.t > DAY;
  return `<b>Записал: ${esc(g.n)}</b>\nКупил за <b>${f(g.buy)} TON</b>${s ? ` (${MKN[s.mk]}), ${span(Math.max(6e4, mt - s.t))} назад` : ''}` + (old ? `\nЭто последняя покупка, которую нашёл. Если цена другая, напиши:\nкупил https://t.me/nft/${esc(a.slug)} 52` : '') + '\nКогда продашь, напишу сам.';
}
// чи продали щось із мого: наступна покупка цього номера після моєї
export async function watch(st, now = Date.now(), page = getPage, late = () => false) {
  const out = [], L = (st.g || []).filter(g => (g.slug || /#\s*\d+/.test(g.n)) && g.c), k = L.length ? (st.wi || 0) % L.length : 0, Q = [...L.slice(k), ...L.slice(0, k)].slice(0, 15); st.wi = k + Q.length;
  for (const g of Q) {
    if (late()) break; const s = await sales(g.c, (g.slug || g.n).match(/(\d+)\s*$/)[1], page); if (!s) continue;
    // подарунок зі списку застосунку: своєї покупки ще не знаємо — шукаємо за ціною, інакше рахуємо від кінця наступного дня
    if (!g.bt) { const b = s.find(x => Math.abs(x.p / g.buy - 1) < .03 && (!g.d || Math.abs(x.t - g.d) < 2.5 * DAY)); g.bt = b ? b.t : g.d ? g.d + 1.5 * DAY : now; }
    const z = s.filter(x => x.t > g.bt).at(-1); if (!z) continue;
    if (g.src && !g.fix && g.mt - g.bt > SOON && Math.abs(z.t - g.mt) < SOON || g.ask && !g.fix && Math.abs(z.p / g.buy - 1) < .03 && z.t - g.mt < SOON) { const was = g.buy; g.fix = 1; g.bt = g.d = z.t; if (!g.ask) { g.buy = z.p; out.push(`<b>${esc(g.n)}</b>\nНашёл покупку свежее: <b>${f(z.p)} TON</b>, было ${f(was)}. Исправил.`); } continue; } // пост про мою ж покупку вийшов пізніше за повідомлення
    out.push(close(st, g, z, now));
  } return out;
}
// список із застосунку не стирає те, що додано повідомленням, і не повертає вже продане
export const keep = (old, app, done = []) => { const mine = (old || []).filter(g => g.src), ks = new Set(mine.map(g => keyOf(g.slug))); return [...app.filter(g => { const k = keyOf(g.n); return !k || !ks.has(k) && !done.some(z => z.k === k && (!g.d || g.d <= z.t)); }), ...mine].slice(-40); };
