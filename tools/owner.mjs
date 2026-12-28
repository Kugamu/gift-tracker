// Кому написати й скільки запропонувати: спільне для алертів про улучшення (upg.mjs) і легендарні крафти (legend.mjs).
// Telegram віддає або акаунт власника, або саме лише імʼя (core.telegram.org/constructor/starGiftUnique, поле owner_name). У застосунку таке імʼя — простий текст, чат із нього не відкрити.
// У Bot API власника немає зовсім, на t.me/nft імʼя без посилання. Кнопка tg://user?id= для людини, яка боту не писала, не працює: Telegram її не приймає.
// Перевірка 28.12 на всіх 3 860 чорних Creamy Bowl: акаунт видно у 139 подарунків; у 106 імен є @нік, і за 82 з них сторінка людини з тим самим або схожим іменем (решта — канали й боти); ще частина імен сама є ніком.
// Усім іншим написати неможливо. Звичайні імена на кшталт Marko не вгадуємо: це могла б бути інша людина. Бот сам людям нічого не пише.
const E = encodeURIComponent, FEE = .02, MOVE = 1.1, MINP = 5, START = .88, LESS = .92, LOW = .85;
export const BANK = /mrkt|portals|tonnel|getgems|relayer|market|\bbank\b/i;
export const f = v => (Math.abs(v) >= 100 ? Math.round(v) : Math.round(v * 10) / 10).toLocaleString('ru-RU').replace('-', '−'), esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'), link = s => 'https://t.me/nft/' + E(s);
const cut = (s, n) => { const a = [...String(s)]; return a.length > n ? a.slice(0, n - 1).join('') + '…' : a.join(''); };
export const flat = s => String(s ?? '').replace(/\s+/g, ' ').trim();
const text = s => flat(s.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&#0?39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&'));
export const getPage = u => fetch(u, { signal: AbortSignal.timeout(8000) }).then(r => r.ok ? r.text() : '');
// імена бувають із самих невидимих знаків; за відкритим акаунтом джерело імені не дає — воно є в самому подарунку
export const who = o => /[^\p{C}\p{Z}\p{M}\u115F\u1160\u2800\u3164\uFFA0]/u.test(o.name) ? esc(cut(o.name, 40)) : o.id ? 'имя видно в подарке' : 'без имени';
// одному власнику не пропонуємо двічі на добу; у стані тримаємо лише короткий відбиток, а не імʼя чи номер
export const idOf = o => { const s = o.key || flat(o.name).toLowerCase(); if (!s) return ''; let a = 5381; for (const c of s) a = (a * 33 ^ c.codePointAt(0)) >>> 0; return a.toString(36); };

// ціна: ордер на 8–12% нижче дешевої чверті продажів — перевірене правило з launch.mjs; MOVE — перенести подарунок на маркет; менше 5 TON прибутку не показуємо (прохання 27.12).
// Де 5 TON вимагають знижки понад 15%, власник не віддасть: такі (дешевші за ~47 TON) не шлемо. top — чужий ордер, дешевше за який власник не віддасть
export function deal(y, dear = false, top = 0) { const top5 = y * (1 - FEE) - MOVE - MINP, max = Math.floor(Math.min(y * LESS, top5)), start = Math.max(Math.floor(Math.min(y * START, max * .96)), Math.ceil(top + .01)); return start > max || top5 < y * LOW ? null : { start, max, y, net: y * (1 - FEE) - MOVE - max, dear: !!dear }; }

// ---- нік ----
// p — людина сама поставила в імʼя @нік або t.me/нік; інакше імʼя саме схоже на нік (є цифра або _)
export const nickOf = n => { const a = n.match(/(?<![\w.])(?:@|t\.me\/)([A-Za-z]\w{3,31})\b(?!\.\w)/i)?.[1]; return a ? { u: a, p: 1 } : /^(?=\w*[\d_])[A-Za-z]\w{4,31}$/.test(n) ? { u: n } : null; };
const like = (t, n) => t.toLowerCase().split(/[^\p{L}\p{N}]+/u).some(w => w.length > 2 && n.toLowerCase().includes(w));
// нік, за яким відкриється чат саме з ним; '' — не він, канал або бот («Send Message» є лише в людей); null — t.me не відповів
export async function nick(name, page = getPage) {
  const n = flat(name), c = nickOf(n); if (!c || /bot$/i.test(c.u)) return ''; const h = await Promise.resolve(page('https://t.me/' + c.u)).catch(() => ''); if (!h) return null;
  const t = text(h.match(/tgme_page_title[^>]*>([\s\S]*?)<\/div>/)?.[1] || ''); return t && /Send Message/.test(h) && (t === n || c.p && like(t, n)) ? c.u : '';
}
// власник на сторінці подарунка: { name } або { chain } (блокчейн); null — сторінка прийшла без таблиці. Частіше 5–7 разів на хвилину t.me віддає її порожньою (28.12), тож ще одна спроба за 2 секунди
export async function cell(slug, page = getPage, again = 1) {
  const c = (await Promise.resolve(page(link(slug))).catch(() => '') || '').match(/<th>Owner<\/th><td>([\s\S]*?)<\/td>/)?.[1]; if (c) return /tgme_gift_owner_address/.test(c) ? { chain: 1 } : { name: text(c) };
  if (!again) return null; await new Promise(r => setTimeout(r, +(process.env.PGAP ?? 2000))); return cell(slug, page, again - 1);
}
// те саме імʼя: порівнюємо лише літери й цифри
export const same = (a, b) => { const n = s => flat(s).toLowerCase().replace(/[^\p{L}\p{N}]/gu, ''); return n(a) === n(b); };
// хто тримає: k — man (людина), market, chain (блокчейн), burned (спалили), none (не видно). crafted — подарунок зі скрафту. x.g — запис зі списку: у ньому про власника те саме, що й в окремому запиті.
// Сторінка подарунка свіжіша за запис: якщо імʼя там інше, у записі лишився попередній власник, і його акаунт уже не підходить
export async function holder(x, ask, page = getPage) {
  const g = x.g?.ownerName || x.g?.ownerId ? x.g : await ask('gift/by-slug/' + E(x.slug)); if (!g) return null; if (g.burned) return { k: 'burned' }; const more = { ...(g.crafted ? { crafted: true } : {}) }, rec = flat(g.ownerName);
  const c = await cell(x.slug, page); if (c?.chain) return { k: 'chain', ...more }; const name = c?.name || rec, id = !!g.ownerId && !(c && rec && !same(c.name, rec)); if (!name && !id) return { k: 'none', ...more };
  if (BANK.test(name)) return { k: 'market', ...more }; const u = await nick(name, page); return { k: 'man', name, ...(id ? { id, key: 'i' + g.ownerId } : {}), ...(u ? { u } : {}), ...more };
}

// ---- повідомлення й кнопки ----
// готовий текст: кириличне імʼя — російською, інакше англійською. Без ціни, коли її не порахувати
export const hello = (x, a, o) => { const ru = /[а-яёіїєґ]/i.test(o?.name || ''), g = `${x.c} #${x.no}`; return ru ? `Привет! Увидел твой ${g}${x.leg ? `, модель ${x.m}` : ' на чёрном фоне'}. ${a ? `Продашь за ${a.start} TON?` : 'Продашь? Какая цена?'}` : `Hi! I saw your ${g}${x.leg ? `, ${x.m}` : ` on ${x.b}`}. ${a ? `Would you sell it for ${a.start} TON?` : 'Would you sell it, and for how much?'}`; };
export const chat = (x, a, o) => `https://t.me/${o.u}?text=${E(hello(x, a, o))}`;
// нік відомий — одразу чат із готовим текстом; відкритий акаунт — скопіювати текст і натиснути на імʼя в подарунку; інакше написати не можна, тож і не обіцяємо
export const reach = (x, a, o, more = []) => {
  const g = { text: 'Открыть подарок', url: link(x.slug) }; if (o?.u) return [[{ text: 'Написать владельцу', url: chat(x, a, o), style: 'primary' }], [g, ...more]];
  return o?.id ? [[{ text: '1. Скопировать сообщение', copy_text: { text: hello(x, a, o).slice(0, 256) } }], [{ ...g, text: '2. Открыть подарок', style: 'primary' }], ...(more.length ? [more] : [])] : [[g, ...more]];
};
export const how = o => o.u ? '' : o.id ? '\nВ подарке нажми на имя владельца и вставь сообщение в чат' : '\nВидно только имя. Если в подарке оно не нажимается, написать владельцу нельзя';
