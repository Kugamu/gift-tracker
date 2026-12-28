// Кому написати й скільки запропонувати: спільне для алертів про улучшення (upg.mjs) і легендарні крафти (legend.mjs).
// Чат із власником одним натиском можливий, лише коли його нік видно в імені: t.me/nft дає саме імʼя без посилання, у Bot API власника немає зовсім (перевірка 27–28.12).
// На 112 власниках 28.12: @нік в імені мають 4, імʼя саме є ніком (цифра або _) і сторінка збігається — ще 2. Звичайні імена на кшталт Marko не вгадуємо: це могла б бути інша людина.
// Решта — через подарунок: у застосунку натиск на імʼя власника відкриває чат (iPhone) або профіль (Android). Бот сам людям нічого не пише.
const E = encodeURIComponent, FEE = .02, MOVE = 1.1, MINP = 5, START = .88, LESS = .92, LOW = .85, BANK = /mrkt|portals|tonnel|getgems|relayer|market|\bbank\b/i;
export const f = v => (Math.abs(v) >= 100 ? Math.round(v) : Math.round(v * 10) / 10).toLocaleString('ru-RU').replace('-', '−'), esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'), link = s => 'https://t.me/nft/' + E(s);
const cut = (s, n) => { const a = [...String(s)]; return a.length > n ? a.slice(0, n - 1).join('') + '…' : a.join(''); }, text = s => s.replace(/<[^>]+>/g, '').replace(/&#0?39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
export const getPage = u => fetch(u, { signal: AbortSignal.timeout(8000) }).then(r => r.ok ? r.text() : '');
// імена бувають із самих невидимих знаків
export const who = o => /[^\p{C}\p{Z}\p{M}\u115F\u1160\u2800\u3164\uFFA0]/u.test(o.name) ? esc(cut(o.name, 40)) : 'без имени', idOf = o => o.name.toLowerCase();

// ціна: ордер на 8–12% нижче дешевої чверті продажів — перевірене правило з launch.mjs; MOVE — перенести подарунок на маркет; менше 5 TON прибутку не показуємо (прохання 27.12).
// Де 5 TON вимагають знижки понад 15%, власник не віддасть: такі (дешевші за ~47 TON) не шлемо. top — чужий ордер, дешевше за який власник не віддасть
export function deal(y, dear = false, top = 0) { const top5 = y * (1 - FEE) - MOVE - MINP, max = Math.floor(Math.min(y * LESS, top5)), start = Math.max(Math.floor(Math.min(y * START, max * .96)), Math.ceil(top + .01)); return start > max || top5 < y * LOW ? null : { start, max, y, net: y * (1 - FEE) - MOVE - max, dear: !!dear }; }

// хто тримає: k — man (людина), market, chain (блокчейн), burned (спалили), none (не видно). crafted — подарунок зі скрафту
export async function holder(x, ask, page = getPage) {
  const g = await ask('gift/by-slug/' + E(x.slug)); if (!g) return null; if (g.burned) return { k: 'burned' }; let name = String(g.ownerName || '').trim(); const id = !!g.ownerId, more = { ...(g.crafted ? { crafted: true } : {}) };
  if (!name) { const c = (await page(link(x.slug)).catch(() => '')).match(/<th>Owner<\/th><td>([\s\S]*?)<\/td>/)?.[1] || ''; if (/tgme_gift_owner_address/.test(c)) return { k: 'chain', ...more }; if (!c && !id) return { k: 'none', ...more }; name = text(c); }
  if (BANK.test(name)) return { k: 'market', ...more }; const o = { k: 'man', name, ...(id ? { id } : {}), ...more }, u = name.match(/@([A-Za-z]\w{4,31})\b/)?.[1] || (/^(?=\w*[\d_])[A-Za-z]\w{5,31}$/.test(name) ? name : '');
  if (u) { const h = await page('https://t.me/' + u).catch(() => ''), t = text(h.match(/tgme_page_title[^>]*>([\s\S]*?)<\/div>/)?.[1] || ''); if (t && t === text(name) && /Send Message/.test(h)) o.u = u; } return o;
}

// готовий текст: кириличне імʼя — російською, інакше англійською. Без ціни, коли її не порахувати
export const hello = (x, a, o) => { const ru = /[а-яёіїєґ]/i.test(o?.name || ''), g = `${x.c} #${x.no}`; return ru ? `Привет! Увидел твой ${g}${x.leg ? `, модель ${x.m}` : ' на чёрном фоне'}. ${a ? `Продашь за ${a.start} TON?` : 'Продашь? Какая цена?'}` : `Hi! I saw your ${g}${x.leg ? `, ${x.m}` : ` on ${x.b}`}. ${a ? `Would you sell it for ${a.start} TON?` : 'Would you sell it, and for how much?'}`; };
// кнопки до власника. Нік відомий — одразу чат із готовим текстом; інакше два кроки: скопіювати текст і відкрити подарунок
export const reach = (x, a, o, more = []) => o?.u ? [[{ text: 'Написать владельцу', url: `https://t.me/${o.u}?text=${E(hello(x, a, o))}`, style: 'primary' }], [{ text: 'Открыть подарок', url: link(x.slug) }, ...more]]
  : [[{ text: '1. Скопировать сообщение', copy_text: { text: hello(x, a, o).slice(0, 256) } }], [{ text: '2. Открыть подарок', url: link(x.slug), style: 'primary' }], ...(more.length ? [more] : [])];
export const HOW = '\nВ подарке нажми на имя владельца, там можно ему написать';
