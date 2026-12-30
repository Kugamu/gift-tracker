// Радар новинок: нова колекція або відкриті покращення (так попросив користувач 30.12). Джерело — відкритий API GiftChanges: там час, коли Telegram увімкнув покращення, зʼявляється за хвилини.
// Перший день торгів веде launch.mjs: радар лише підставляє йому нову колекцію.
// Найдешевше покращення — рівно через 16 годин після відкриття: так було і в Myth Mask (31.10, 15:09 → 07:09 UTC), і в Creamy Bowl (26.12, 18:28 → 10:28 UTC)
import { nk } from './black.mjs';
import { use, over } from './launch.mjs';
import { PATH, along, LOWEST } from './path.mjs';
const MIN = 6e4, H = 36e5, DAY = 24 * H, API = 'https://api.changes.tg/', E = encodeURIComponent, esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'), q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor((s.length - 1) * p)]; };
export const CHEAP = 16 * H, START = 9.4 * H; // START — середина часу від відкриття до жвавих торгів чорними у шести виходах 2026 року (5–13 годин)
const clk = t => new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Kyiv', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(t)), dm = t => new Intl.DateTimeFormat('ru-RU', { timeZone: 'Europe/Kyiv', day: 'numeric', month: 'long' }).format(new Date(t));
const w = (n, a, b, c) => n % 10 === 1 && n % 100 !== 11 ? a : n % 10 > 1 && n % 10 < 5 && (n % 100 < 12 || n % 100 > 14) ? b : c;
const json = u => fetch(u, { signal: AbortSignal.timeout(15000) }).then(r => r.ok ? r.json() : null);

// [{ id, c — назва (лише коли вже можна покращити), rel, up — мс, au — роздали через аукціон }]
export async function dates(get = json) { const L = await get(API + 'dates').catch(() => null); if (!Array.isArray(L) || L.length < 100) return null; return L.filter(x => x?.id).map(x => ({ id: String(x.id), c: x.name || '', rel: (+x.releasedAt || 0) * 1e3, up: x.upgradable && x.name ? (+x.upgradableAt || 0) * 1e3 : 0, au: x.auction ? 1 : 0 })); }
export const recent = (L, now, days = 75) => L.filter(x => x.up && now - x.up < days * DAY).sort((a, b) => b.up - a.up);
// скільки місяців зазвичай чекали на покращення: виходи за останній рік, без аукціонів — там покращення одразу
export function usualWait(L, now) { const a = L.filter(x => x.up && !x.au && now - x.up < 365 * DAY && x.up - x.rel > 5 * DAY).map(x => (x.up - x.rel) / DAY / 30.4); return a.length >= 5 ? [Math.round(q(a, 0)), Math.round(q(a, 1))] : null; }

// що змінилось. Перший раз лише запамʼятовуємо: про старе не пишемо. Лист скоротився (джерело збоїть) — нічого не забуваємо
export function look(st, L, now) {
  const u = st.rd ||= {}, first = !u.id, ids = new Set(u.id || []), up = new Set(u.up || []), out = [];
  for (const x of L) { const k = x.id.slice(-8); if (!ids.has(k)) { ids.add(k); if (!first && !x.up && now - x.rel < 3 * DAY) out.push({ k: 'new', x }); } if (x.up && !up.has(k)) { up.add(k); if (!first && now - x.up < 2 * DAY) out.push({ k: 'up', x }); } }
  u.id = [...ids]; u.up = [...up]; return out;
}
// новинка для launch.mjs. Після «дешевої» години радимо 7,5 години, замовкаємо ще через чотири: на старті масок куплене пізніше того ж вечора вже не окупалось
export const plan = (x, top = []) => ({ auto: 1, c: x.c, up: x.up, top, min: x.up + CHEAP, stop: x.up + CHEAP + 7.5 * H, till: x.up + CHEAP + 11.5 * H });

const off = [{ text: 'Не присылать новинки', callback_data: 'r:n:0' }];
export function upCard(x, g = {}, now = Date.now()) {
  const n = g.top?.length || 0, craft = g.crafts == null ? '' : g.crafts ? `Крафты есть${n ? `, легендарных моделей ${n}` : ''}` : 'Крафтов нет', link = { url: `https://t.me/nft/${x.c.replace(/[^A-Za-z0-9]/g, '')}-1`, show_above_text: true, prefer_large_media: true }, head = `<b>Открыли улучшения: ${esc(x.c)}</b>${craft ? '\n' + craft : ''}\n`;
  if (x.au) return { text: head + '<blockquote>Подарок раздали через аукцион, продавать его могут сразу\nПохожий Hoarse Horse за первые два дня подешевел на 20%</blockquote>\nПервые два дня лучше не покупай.', link_preview_options: link, reply_markup: { inline_keyboard: [off] } };
  const cheap = x.up + CHEAP; return { text: head + `<blockquote>Дешевле всего улучшать ${now < cheap ? 'будет' : 'можно'} с <b>${clk(cheap)}</b>, до этого цены завышены\nЧёрный фон после прошлых выходов: за неделю <b>−16%</b>, за месяц <b>−35%</b></blockquote>\n${now < cheap ? `<b>До ${clk(cheap)} не покупай.</b> Потом пришлю цену ордера на Black, если там есть заработок.` : 'Пришлю цену ордера на Black, если там есть заработок.'} Продавай в тот же день, не держи.`, link_preview_options: link, reply_markup: { inline_keyboard: [off] } };
}
export const newCard = wait => ({ text: `<b>В Telegram новый подарок</b>\nУлучшений пока нет${wait ? `, у прошлых их открывали через ${wait[0]}–${wait[1]} ${w(wait[1], 'месяц', 'месяца', 'месяцев')}` : ''}. Напишу, когда откроют.`, reply_markup: { inline_keyboard: [off] } });
export const parseRadar = t => { const m = /^\/?(?:новинки|новинка|радар|radar)(?:\s+(вкл|выкл|викл|увімк|вимк|on|off)\S*)?$/i.exec(String(t || '').trim()); return m ? /^(вкл|увімк|on)/i.test(m[1] || '') ? 'on' : m[1] ? 'off' : 'l' : null; };
export const setRadar = (st, on) => { (st.rd ||= {}).off = on ? 0 : 1; };
export function radarView(st, now = Date.now()) {
  const u = st.rd || {}, L = (u.l || []).slice(0, 4), a = L.find(x => !x[2]), low = a && a[1] + START + LOWEST * DAY;
  return { text: '<b>Новинки</b>\n' + (u.off ? 'Алерты выключены.' : 'Проверяю раз в 5 минут. Напишу, когда выйдет новый подарок и когда откроют улучшения.') + (L.length ? `\n<blockquote>${L.map(([c, t]) => { const d = Math.round((now - t) / DAY); return `${esc(c)}: <b>${dm(t)}</b>, ${d ? `${d} ${w(d, 'день', 'дня', 'дней')} назад` : 'сегодня'}`; }).join('\n')}</blockquote>` : '') + (low > now ? `\nЧёрный фон обычно дешевле всего через месяц после выхода. У ${esc(a[0])} это около <b>${dm(low)}</b>.` : ''), reply_markup: { inline_keyboard: [[{ text: u.off ? 'Включить' : 'Выключить', callback_data: 'r:n:' + (u.off ? 1 : 0) }]] } };
}
// моделі нової колекції: чи є крафти і які легендарні
export async function about(c, get = json) { const r = await get(API + 'gift/' + E(c)).catch(() => null), M = r?.models; if (!Array.isArray(M) || !M.length) return {}; return { crafts: M.filter(m => m.crafted).length, top: M.filter(m => m.rarityTier === 'legendary').map(m => m.name) }; }

// launch — перший день торгів (launch.mjs); запускаємо його лише для колекцій, які знайшов радар
export async function radar(C, { send, store, launch, on = () => true, get = json, clock = Date.now, pause = +(process.env.RADARGAP || 300) * 1000 }) {
  const sleep = ms => new Promise(r => setTimeout(r, ms)); let run = null, bad = 0; const begin = n => { use(n); run ||= Promise.resolve(launch()).catch(e => console.log('новинка: зупинилась', e.message)).finally(() => { run = null; use(null); }); };
  if (C.st.rd?.n && clock() < C.st.rd.n.till) begin(C.st.rd.n);
  while (on()) {
    try {
      const L = await dates(get), now = clock(); if (!L) { if (++bad % 12 === 1) console.log('радар: дати не прийшли'); } else {
        bad = 0; const first = !C.st.rd?.id, before = JSON.stringify(C.st.rd || {}), F = look(C.st, L, now), u = C.st.rd; u.l = recent(L, now).slice(0, 6).map(x => [x.c, x.up, x.au]); if (first) console.log('радар: запамʼятав подарунків', L.length);
        for (const { k, x } of F) {
          const g = k === 'up' ? await about(x.c, get) : {}, ok = u.off || await send(k === 'up' ? upCard(x, g, now) : newCard(usualWait(L, now)), k === 'up'); if (!ok) { const id = x.id.slice(-8); k === 'up' ? u.up = u.up.filter(z => z !== id) : u.id = u.id.filter(z => z !== id); continue; } // Telegram не прийняв — скажемо наступного разу
          console.log('радар:', k === 'up' ? 'відкрили покращення' : 'новий подарунок'); if (k !== 'up' || x.au || u.off) continue; const n = plan(x, g.top); if (now >= n.till || run) continue; u.n = n; begin(n);
        }
        if (u.n && now >= u.n.till) delete u.n; if (JSON.stringify(u) !== before) store();
      }
    } catch (e) { console.log('радар: помилка', e.message); }
    await sleep(pause);
  }
}
const SEED = { mythmask: 134 }; // вийшла раніше, ніж почали запамʼятовувати: 19 чорних на третю добу з довгої історії Portals
// для сторінки: останні виходи й де зараз їхній чорний фон. b0 — нижня чверть чорних за 46–58-му годину після відкриття (36–48-ма година торгів), збирач запамʼятовує її, поки продажі ще видно
export function launches(Q, D, I, F, now) {
  const at = D.bds.findIndex(b => /^black$/i.test(b)), flo = c => { const v = [0, 1].map(i => F['']?.[i]?.[c] || 0).filter(Boolean); return v.length ? Math.min(...v) : 0; };
  return (Q.DT || []).map(([c, up, au]) => { const k = nk(c), ci = D.cols.findIndex(z => nk(z) === k), a = (up + 46 * H) / MIN, b = (up + 58 * H) / MIN; if (!Q.NB[k] && !au && ci >= 0 && at >= 0 && now / MIN > b && I.end - 6.5 * 1440 < a) { const S = D.s.filter(x => x[2] === ci && x[5] === at && x[0] >= a && x[0] < b).map(x => x[4]); if (S.length >= 8) Q.NB[k] = q(S, .25); }
    const x = I.X.get(k + '||b'); return { c, up, au, f: flo(k), b: x ? Math.round(x.y * 100) / 100 : 0, n: x ? Math.round(x.n * 10) / 10 : 0, b0: Q.NB[k] || SEED[k] || 0 }; }).filter(x => x.f || now - x.up < 7 * DAY);
}
export { nk, over, PATH, along };
