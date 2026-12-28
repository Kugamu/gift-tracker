// Легендарні крафти: пишемо про кожен новий, у будь-якій колекції й на будь-якому фоні (прохання 28.12), з ціною. Кнопка в чат є лише там, де чат справді відкриється; решту знайденого віддаємо у список «Владельцы» (upg.mjs).
// Крафт лишає номер першого з витрачених подарунків (core.telegram.org/api/gifts: the first gift's id will be reused), тож запис у Satellite має давню дату і в кінці списку його не видно.
// Тому беремо повний список легендарних моделей колекції і дивимось, чого раніше не було. Creamy Bowl — раз на хвилину, інші колекції — раз на 10 хвилин: там такий крафт буває раз на тиждень і рідше.
import { nk } from './black.mjs';
import { NEW } from './launch.mjs';
import { deal, esc, f, holder, how, link, reach, who } from './owner.mjs';
const E = encodeURIComponent, MIN = 6e4, H = 36e5, DAY = 24 * H, SIZE = 100, MKN = { mrkt: 'MRKT', portals: 'Portals' }, q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor((s.length - 1) * p)]; };
// список на 28.12.2026; свіжий (з рівнем кожної моделі) щодня пише mods-list.mjs, бот бере його з mods.json
export const LEGEND = {
  'Creamy Bowl': NEW.top, 'Hoarse Horse': ['Amber Sunstone', 'Astral Strider', 'Conquest', 'Dark Steed', 'Death', 'Famine', 'Jersey Devil', 'Night Mare', 'Qilin', 'Sleipnir', 'War'], 'Resistance Dog': ['Aura', 'Designer Dog', 'Guard Dog', 'Ice Walker', 'Satoshi', 'Yin Yang'],
  'Myth Mask': ['Bitcoinicle', 'Fatality'], 'Desk Calendar': ['Celestial Map', 'Day of Mars', 'Loki’s Day', 'May the Fourth', 'Óðinsdagr'], 'Jingle Bells': ['Dragon Lantern', 'Golden Dice', 'Hot Cherry', 'Maneki Neko'],
};
export const legends = C => C.leg && Object.keys(C.leg).length ? { ...LEGEND, ...C.leg } : LEGEND;
export const FAST = +(process.env.LGGAP || 60) * 1000, SLOW = 10 * FAST, MANY = 3;
// подарунок міг піти в новий крафт і стати іншою легендарною, тож памʼятаємо номер разом із моделлю
const key = x => x.number + nk(x.modelName).slice(0, 3);
// повний список; лічильник у відповіді відстає, тому читаємо, доки сторінка повна
export async function pull(ask, c, models) { const out = []; for (let p = 0; p < 15; p++) { const r = await ask(`gift/list/${E(c)}?models=${E(models.join(','))}&pageSize=${SIZE}&page=${p}`); if (!Array.isArray(r?.content)) return null; out.push(...r.content); if (r.content.length < SIZE) break; } const M = new Set(models.map(nk)); return out.filter(x => x?.slug && M.has(nk(x.modelName))); }
// що нового з минулої перевірки. Перший раз лише запамʼятовуємо: коли їх скрафтили, невідомо.
// Порожній список уперше перепитуємо: якщо це збій, а не справді порожньо, потім усі давні крафти здалися б новими
export async function step(C, ask, now, due) {
  const u = C.st.up ||= {}, L = legends(C), c = Object.keys(L).filter(z => !(now < due[z])).sort((a, b) => (due[a] || 0) - (due[b] || 0))[0]; if (!c) return null; // спершу та, що чекає найдовше
  const k = nk(c), A = await pull(ask, c, L[c]), lg = u.lg ||= {}; if (!A || lg[k] == null && !A.length && (due['?' + c] = !due['?' + c])) { due[c] = now + FAST; return null; }
  (C.LA ||= []).push(...A); const old = lg[k] == null ? null : new Set(lg[k].split(' ').filter(Boolean)), N = old ? A.filter(x => !old.has(key(x))) : [], hot = nk(c) === nk(NEW.c) && now < NEW.till + 14 * DAY || now - (u.ln?.[k] || 0) < 2 * DAY; due[c] = now + (hot || N.length ? FAST : SLOW);
  if (old && !N.length) return null; lg[k] = [...new Set([...(old || []), ...A.map(key)])].filter(Boolean).join(' '); if (N.length) (u.ln ||= {})[k] = now;
  return { c, first: !old, n: A.length, N: N.map(x => ({ slug: x.slug, c: x.collectionName || c, no: x.number, m: x.modelName, b: x.backdropName || '', t: now, leg: 1, g: { ownerName: x.ownerName, ownerId: x.ownerId, burned: x.burned, crafted: true } })) };
}
// ціна моделі: чверть найдешевших із 8 останніх продажів, але не дорожче за найдешевший лот. Продажі на око нижчі за 40% звичайних — передача своїм або розіграш, їх не рахуємо
export async function worth(x, gs, now = Date.now()) {
  const p = `${E(x.c)}?models=${E(x.m)}`, h = gs.post ? await gs.post('history/' + E(x.c), { models: [x.m], sortBy: 'date', pageSize: 20 }) : null, lots = [];
  for (const mk of ['mrkt', 'portals']) { const r = await gs(`search/${mk}/${p}`, 6e4); if (Array.isArray(r)) lots.push(...r.filter(z => +z.normalizedPrice > 0 && nk(z.modelName) === nk(x.m)).map(z => ({ p: +z.normalizedPrice, mk, s: z.slug }))); }
  let S = (h?.content || []).filter(z => +z.normalizedPrice > 0 && nk(z.modelName) === nk(x.m) && z.kind !== 'lucky_buy' && z.gamble !== true && now - Date.parse(z.soldAt) < 14 * DAY).map(z => +z.normalizedPrice); if (S.length) { const m = q(S, .5); S = S.filter(v => v >= m * .4).slice(0, 8); }
  const own = lots.find(z => z.s === x.slug), low = Math.min(...lots.filter(z => z.s !== x.slug).map(z => z.p)), lot = low < Infinity ? low : 0, sale = S.length >= 3 ? q(S, .25) : 0, y = sale ? Math.min(sale, lot || Infinity) : 0;
  return { y, n: S.length, last: S[0] || 0, low: lot, own, a: y ? deal(y, true) : null };
}
export const card = (x, w, o, more = []) => {
  const a = w.a, man = o?.k === 'man', L = [w.own && `Уже выставлен за <b>${f(w.own.p)}</b> на ${MKN[w.own.mk]}`, a && !w.own && `Предложи <b>${f(a.start)}</b>, не дороже <b>${f(a.max)}</b>`, w.y ? `Такие продают от <b>${f(w.y)}</b>` : w.last ? `Последний такой продали за <b>${f(w.last)}</b>` : 'Такие ещё почти не продавали', w.low > 0 && !(w.y && Math.abs(w.low / w.y - 1) < .01) && `Самый дешёвый лот <b>${f(w.low)}</b>`, a && !w.own && `Прибыль от <b>${f(a.net)} TON</b>`].filter(Boolean);
  return { text: `<b>Легендарный крафт</b>\n<b>${esc(x.c)} #${x.no}</b>${x.b ? `, ${esc(x.b)}` : ''}\nМодель: ${esc(x.m)}\n${man ? `Владелец: ${who(o)}` : o?.k === 'market' ? 'Уже на маркете' : 'Владельца не видно'}\n<blockquote>${L.join('\n')}</blockquote>${man ? how(o) : ''}`,
    link_preview_options: { url: link(x.slug), prefer_large_media: true, show_above_text: true }, reply_markup: { inline_keyboard: man ? reach(x, w.own ? null : a, o, more) : [[{ text: 'Открыть подарок', url: link(x.slug), style: 'primary' }, ...more]] } };
};
// після довгої перерви нових може бути багато: тоді одним списком
export const pack = L => ({ text: `<b>Новые легендарные крафты: ${L.length}</b>\n<blockquote>${L.slice(0, 20).map(x => `<a href="${link(x.slug)}">${esc(x.c)} #${x.no}</a>, ${esc(x.m)}${x.b ? `, ${esc(x.b)}` : ''}`).join('\n')}</blockquote>${L.length > 20 ? `\nИ ещё ${L.length - 20}` : ''}\nКому из владельцев можно написать, покажет кнопка «Владельцы»` });
// один крок: null — нового немає; інакше готові повідомлення
export async function crafts(C, { ask, gs, page, now, due }) {
  const r = await step(C, ask, now, due); if (!r) return null; if (r.N.length > MANY) return { ...r, out: [pack(r.N)] }; const out = [], alt = [...(C.W?.values() || [])].some(z => z.x.leg && !z.sold && !z.gone && !C.sw?.sl?.has('l' + z.x.slug)) ? [{ text: 'Кому написать', callback_data: 'n:g:0' }] : [];
  for (const x of r.N) { const o = await holder(x, gs, page) || await holder(x, gs, page); if (o?.k === 'burned') continue; out.push(card(x, await worth(x, gs, now), o, o?.u || o?.id || o?.d ? [] : alt)); } return { ...r, out };
}
