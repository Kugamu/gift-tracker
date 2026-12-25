// Ордери: користувач купує лише ордерами, лотів з ринку не бере (25.12). Де поставити, за скільки, чи перебили, чи спрацював.
// Перевірка 25.12 на 76 тис. продажів за тиждень (кроком 4 год, ціна колекції рівна два дні): ордер на колекцію, що спрацював, дав плюс у 95–97%, на чорний фон — 79–89%.
// За нерівної ціни мінуси доходили до −50%, ордери на моделі спрацьовували у 2% спроб — тому їх не радимо. Усе це без гарантії: чужі ордери тоді ми не бачили.
import { nk, isBlack } from './black.mjs';
const DAY = 1440, FEE = .02, E = encodeURIComponent, MKN = { mrkt: 'MRKT', portals: 'Portals' }, MK = ['mrkt', 'portals'], URL = { mrkt: 'https://t.me/mrkt/app', portals: 'https://t.me/portals/market' };
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'), f = v => (Math.abs(v) >= 100 ? Math.round(v) : Math.round(v * 10) / 10).toLocaleString('ru-RU').replace('-', '−'), f2 = v => (Math.round(v * 100) / 100).toLocaleString('ru-RU'), q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor((s.length - 1) * p)]; }, up = v => Math.ceil(v * 100 - 1e-6) / 100;
export const nameOf = x => x.c + (x.b ? ', фон ' + x.b : ''), pathOf = x => 'history/orders?collection=' + E(x.c) + (x.m ? '&model=' + E(x.m) : '') + (x.b ? '&backdrop=' + E(x.b) : '');
const has = (l, v) => (l || []).some(x => nk(x?.name ?? x) === nk(v));
// чужий ордер конкурує з моїм, якщо закриває всі подарунки, які закриває мій
export const rival = (z, o) => z.market === o.mk && !(z.symbols || []).length && (!(z.models || []).length || o.m && has(z.models, o.m)) && (!(z.backdrops || []).length || o.b && has(z.backdrops, o.b));
export const topOf = (R, o) => R.filter(z => rival(z, o)).reduce((a, z) => Math.max(a, +z.normalizedPrice || 0), 0);

// план: y — за скільки реально продати, max — дорожче ордер не ставити, mk — скільки разів за 2 доби на маркеті продали не дорожче за max
const planKey = (c, b) => nk(c) + (b ? '-' + (/^onyx/i.test(b) ? 'o' : 'b') : '');
export function plan(c, b, a, end) {
  const d1 = a.filter(x => x[0] > end - DAY).map(x => x[1]), d2 = a.filter(x => x[0] > end - 2 * DAY), dd = d2.filter(x => x[0] <= end - DAY).map(x => x[1]), base = d1.length >= 6 ? d1 : d2.map(x => x[1]); if (base.length < 6) return null;
  const y = q(base, .25), h = a.filter(x => x[0] > end - 360).map(x => x[1]), q6 = h.length >= 3 ? q(h, .25) / y : 1, t = dd.length >= 5 ? y / q(dd, .25) : 0, calm = t > .95 && t < 1.08 && q6 > .97 && q6 < 1.1 && q(base, .5) / q(base, .1) < 1.25, max = y * (1 - FEE) - Math.max(1.5, y * (b ? .05 : .03)), mk = {};
  MK.forEach((m, i) => { const L = d2.filter(x => x[2] === i && x[1] <= max).map(x => x[1]).sort((x, z) => x - z); mk[m] = { n: L.length, low: L[Math.min(1, L.length - 1)] || 0 }; });
  return { c, b, y, max, calm, n: d1.length, mk };
}
export function plans(D) {
  const G = {}; for (const x of D.s) { const c = D.cols[x[2]], b = D.bds[x[5]], k = isBlack(b) ? b : ''; (G[planKey(c, k)] ||= { c, b: k, a: [] }).a.push([x[0], x[4], x[1]]); }
  const end = D.s.reduce((a, x) => Math.max(a, x[0]), 0), P = {}; for (const [k, g] of Object.entries(G)) { g.a.sort((x, z) => x[0] - z[0]); const p = plan(g.c, g.b, g.a, end); if (p && p.y >= 30 && p.y <= 500) P[k] = p; } return P;
}
// куди стати на маркеті: першим, але не нижче за ціну, по якій там справді продають. null — місця з заробітком немає
export function place(p, mk, top) { const m = p.mk[mk]; if (!p.calm || !m?.n || !(top >= 0)) return null; const x = up(Math.max(top + .01, m.low)); return x <= p.max ? { mk, p: x, net: p.y * (1 - FEE) - x, top } : null; }
export const watchable = P => Object.entries(P).filter(([, p]) => p.calm && MK.some(m => p.mk[m].n)).sort((a, b) => b[1].mk.mrkt.n + b[1].mk.portals.n - a[1].mk.mrkt.n - a[1].mk.portals.n).map(x => x[0]);
export const best = (p, B) => B && MK.map(m => place(p, m, B[m])).filter(Boolean).sort((a, b) => b.net - a.net)[0] || null;

// ---- тексти ----
const times = n => `${n} ${n % 10 === 1 && n % 100 !== 11 ? 'раз' : n % 10 > 1 && n % 10 < 5 && (n % 100 < 12 || n % 100 > 14) ? 'раза' : 'раз'}`;
const body = (p, s) => `Ордер <b>${f2(s.p)}</b> на ${MKN[s.mk]}, продай за <b>${f(p.y)}</b>\nЗаработок: <b>+${f(s.net)} TON</b>`;
const put = (k, s) => ({ text: `Я поставил ${f2(s.p)}`, callback_data: `o:${k}:${s.mk === 'mrkt' ? 'm' : 'p'}:${s.p}` });
export function orderMsg(p, k, s, fol) { return { text: `<b>Ставь ордер: ${esc(nameOf(p))}</b>\n${body(p, s)}\nТак дёшево за 2 дня продали ${times(p.mk[s.mk].n)}`, link_preview_options: { is_disabled: true }, reply_markup: { inline_keyboard: [[{ text: 'Открыть ' + MKN[s.mk], url: URL[s.mk], style: 'success' }, put(k, s)], ...(p.b ? [] : [[{ text: fol ? 'Не следить' : 'Следить', callback_data: 'g:' + k }]])] } }; }
// добірка «Вход» і «Баланс»: лише ті, де просто зараз можна стати першим із заробітком
export function listMsg(P, B, free = 0) {
  const L = Object.entries(P).map(([k, p]) => ({ k, p, s: best(p, B[k]) })).filter(x => x.s && (!free || x.s.p <= free)).sort((a, b) => b.s.net * Math.min(5, b.p.mk[b.s.mk].n) - a.s.net * Math.min(5, a.p.mk[a.s.mk].n)).slice(0, 4), head = `<b>${free ? `Ордера на ${f(free)} TON` : 'Какие ордера поставить'}</b>\n\n`;
  if (!L.length) return { text: head + (Object.keys(B).length ? 'Сейчас выгодных нет: чужие ордера стоят слишком высоко. Напишу сам, когда появится место.' : 'Ещё собираю ордера, спроси через пару минут.') };
  return { text: head + L.map(x => `<b>${esc(nameOf(x.p))}</b>\n${body(x.p, x.s)}`).join('\n\n'), reply_markup: { inline_keyboard: L.map(x => [{ ...put(x.k, x.s), text: `Поставил: ${nameOf(x.p)}, ${f2(x.s.p)}` }]) } };
}
export function stateLine(p, B) { if (!p) return ''; if (!p.calm) return 'Цена сейчас скачет, ордер лучше не ставить'; const s = best(p, B); if (s) return `Ставь ордер <b>${f2(s.p)}</b> на ${MKN[s.mk]}: <b>+${f(s.net)} TON</b>`; const t = B && Math.max(...MK.map(m => B[m] || 0)); return t > 0 ? `Первый ордер уже <b>${f2(t)}</b>, ${t >= p.max ? 'дорого, подожди' : 'но так дёшево почти не продают'}` : ''; }

// ---- мої ордери ----
export const oid = () => Math.random().toString(36).slice(2, 7);
export function addOrder(st, o, now = Date.now()) { st.o ||= []; const same = st.o.find(x => nk(x.c) === nk(o.c) && nk(x.b) === nk(o.b) && !x.m && x.mk === o.mk); if (same) { Object.assign(same, { p: o.p, s: 0, v: 0, miss: 0, at: now }); return same; } const x = { id: oid(), c: o.c, mk: o.mk, p: o.p, b: o.b || '', m: '', at: now }; st.o = [...st.o, x].slice(-20); return x; }
export function parseOrder(t) { const m = /^\/?(?:ордер|order)\s+(.+?)\s+(\d{1,5}(?:[.,]\d{1,2})?)(?:\s*(?:ton|тон))?(?:\s+(?:на\s+)?(mrkt|мркт|portals|порталс?))?$/i.exec(String(t || '').trim()); if (!m) return null; const b = /[\s,]+(?:фон\s+)?(onyx black|onyx|black|чёрный|черный|оникс)$/i.exec(m[1]); return { q: b ? m[1].slice(0, b.index) : m[1], b: b ? (/^on|оник/i.test(b[1]) ? 'Onyx Black' : 'Black') : '', p: parseFloat(m[2].replace(',', '.')), mk: /^[pп]/i.test(m[3] || '') ? 'portals' : 'mrkt' }; }
export function ordersMsg(st) { const L = st.o || []; if (!L.length) return { text: 'Твоих ордеров не вижу. Нажми «Я поставил» под советом или напиши:\nордер Loot Bag 181,5' }; return { text: '<b>Твои ордера</b>\n\n' + L.map(o => `<b>${esc(nameOf(o))}</b>${o.m ? ', ' + esc(o.m) : ''}\n${f2(o.p)} на ${MKN[o.mk]}${o.s ? `, <b>перебили: ${f2(o.top)}</b>` : o.v ? ', первый' : ''}`).join('\n\n'), reply_markup: { inline_keyboard: L.filter(o => o.id).map(o => [{ text: `Снял: ${nameOf(o)}, ${f2(o.p)}`, callback_data: 'x:' + o.id }]) } }; }
// R — свіжий список ордерів. Повертає {out} — перебили, {gone} — ордер зник (спрацював або знятий)
export function checkOrder(o, R, p) {
  o.id ||= oid(); const L = R.filter(z => rival(z, o)).map(z => +z.normalizedPrice || 0).filter(x => x > 0), top = Math.max(0, ...L), here = L.some(x => Math.abs(x - o.p) < .006), deep = L.some(x => x < o.p - .006); if (!top) return null; o.top = top;
  if (here) { o.v = 1; o.miss = 0; } else if (o.v && deep && ++o.miss >= 2) return { gone: true }; // список ордерів буває обрізаний: зник — лише коли видно й дешевші
  if (top <= o.p + .001) { o.s = 0; return null; } if (o.s) return null; o.s = 1;
  const x = up(top + .01), ok = p && !o.m && x <= p.max;
  return { out: { text: `<b>Твой ордер перебили: ${esc(nameOf(o))}</b>${o.m ? '\n' + esc(o.m) : ''}\n` + (ok ? `Подними до <b>${f2(x)}</b>, продашь за <b>${f(p.y)}</b>: <b>+${f(p.y * (1 - FEE) - x)} TON</b>` : `Первый теперь <b>${f2(top)}</b>, у тебя ${f2(o.p)}` + (p && !o.m ? `\nВыше <b>${f2(p.max)}</b> не поднимай: заработка не будет` : '')), reply_markup: { inline_keyboard: [[...(ok ? [{ text: `Поднял до ${f2(x)}`, callback_data: `u:${o.id}:${x}`, style: 'success' }] : []), { text: 'Снял', callback_data: 'x:' + o.id }]] } } };
}
// яка покупка закрила мій ордер: продаж тієї самої колекції за моєю ціною після since. MRKT інколи показує ціну разом із 2% покупця
export function parseSales(h) { return [...String(h).matchAll(/tgme_widget_message_text[^>]*>([\s\S]*?)<\/div>[\s\S]*?datetime="([^"]+)"/g)].map(m => { const s = m[1].replace(/<br\/?>/g, '\n').replace(/<[^>]+>/g, '').replace(/&#0?39;/g, "'").replace(/&amp;/g, '&'), n = s.match(/Gift Sold\s*([^\n#]+?)\s*#(\d+)/), p = s.match(/Price:\s*([\d.,]+)/), b = s.match(/Backdrop:\s*([^(\n]+?)\s*\(/); return n && p ? { c: n[1], slug: n[1].replace(/[^A-Za-z0-9]/g, '') + '-' + n[2], n: `${n[1]} #${n[2]}`, p: +p[1].replace(/,/g, ''), b: b?.[1] || '', t: Date.parse(m[2]) } : null; }).filter(Boolean); }
export async function findFill(o, since, page = u => fetch(u, { signal: AbortSignal.timeout(10000) }).then(r => r.ok ? r.text() : '').catch(() => '')) {
  const h = await page('https://t.me/s/' + (o.mk === 'mrkt' ? 'mrktnotification' : 'portals_notifications') + '?q=' + E(o.c.replace(/[’']s\b/g, ''))); if (!h) return null;
  const L = parseSales(h).filter(x => nk(x.c) === nk(o.c) && x.t > since && (!o.b || nk(x.b) === nk(o.b)) && (Math.abs(x.p - o.p) < .011 || o.mk === 'mrkt' && Math.abs(x.p - o.p * 1.02) < .02)); return [...new Map(L.map(x => [x.slug, x])).values()];
}
