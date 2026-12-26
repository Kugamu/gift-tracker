// Щойно покращені подарунки на чорному (Black і Onyx Black) у всіх колекціях: кому написати й скільки запропонувати.
// Satellite дописує нові подарунки в кінець списку gift/list/all-collections, тож досить дивитись останню сторінку кожного фону (перевірка 26.12: 0,5 с на запит, порядок за часом).
// Темп: у перший день масок на Black було ~1700 покращень, у пік 378 за годину. Тому шлемо найкращий за останні хвилини, а не всі:
// чат не засмічується, а за десятки повідомлень незнайомим Telegram обмежує акаунт. Бот сам людям нічого не пише.
// Власника видно лише за іменем: t.me/nft посилання на людину не дає, getUniqueGift у Bot API власника не повертає, а payments.getUniqueStarGift доступний тільки акаунтам людей (перевірка 27.12).
// ownerType «hidden» у Satellite — це «відоме лише імʼя», а не «профіль сховано»: чи можна натиснути на власника, видно тільки в картці. Тому є кнопка «Профиль скрыт, дай другой».
// Якщо в імені є @нік і сторінка ніка має те саме імʼя — даємо кнопку одразу в чат.
import { nk } from './black.mjs';
import { NEW, rare } from './launch.mjs';
const E = encodeURIComponent, MIN = 6e4, H = 36e5, BD = ['Black', 'Onyx Black'], SIZE = 100, BANK = /mrkt|portals|tonnel|getgems|relayer|market|\bbank\b/i;
const START = .88, LESS = .92, FEE = .02, MOVE = 1.1; // ордер на 8–12% нижче дешевої чверті продажів — перевірене правило з launch.mjs; MOVE — перенести подарунок на маркет
export const GAP = 10 * MIN, HOTGAP = 2 * MIN, FRESH = 15 * MIN, KEEP = 3 * H;
const f = v => (Math.abs(v) >= 100 ? Math.round(v) : Math.round(v * 10) / 10).toLocaleString('ru-RU').replace('-', '−'), esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'), cut = (s, n) => { const a = [...String(s)]; return a.length > n ? a.slice(0, n - 1).join('') + '…' : a.join(''); };
const born = x => parseInt(String(x._id).slice(0, 8), 16) * 1000, link = s => 'https://t.me/nft/' + E(s), isNew = c => nk(c) === nk(NEW.c);
const text = s => s.replace(/<[^>]+>/g, '').replace(/&#0?39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
// імена бувають із самих невидимих знаків
const who = o => /[^\p{C}\p{Z}\p{M}\u115F\u1160\u2800\u3164\uFFA0]/u.test(o.name) ? esc(cut(o.name, 40)) : 'без имени', idOf = o => o.name.toLowerCase();
const getPage = u => fetch(u, { signal: AbortSignal.timeout(8000) }).then(r => r.ok ? r.text() : '');
export const ago = ms => { const m = Math.max(0, Math.round(ms / MIN)); return m < 1 ? 'только что' : m < 60 ? m + ' мин назад' : Math.floor(m / 60) + ' ч назад'; };

// gift/list приймає один запит на секунду: коли сторінка й наступна йшли через 0,55 с, друга діставала відмову (27.12: 55 збоїв за 24 хв). Тому пауза після кожної відповіді й одна повторна спроба
export const paced = (ask, sleep = ms => new Promise(r => setTimeout(r, ms)), gap = 1200) => { let last = 0; return async p => { for (let i = 0; ; i++) { if (last) await sleep(gap * (i + 1)); const r = await ask(p); last = 1; if (Array.isArray(r?.content) || i) return r; } }; };
// нові подарунки одного фону: від останньої сторінки назад, доки не дійдемо до вже баченого часу
export async function fresh(F, b, ask, now = Date.now()) {
  const S = F[b] ||= { n: 0, at: now - 30 * MIN }, get = p => ask(`gift/list/all-collections?backdrops=${E(b)}&pageSize=${SIZE}&page=${p}`), last = n => Math.max(0, Math.floor((n - 1) / SIZE)), tot = r => +r?.page?.totalElements || 0;
  let p = last(S.n), r = await get(p); if (!Array.isArray(r?.content) || !tot(r)) return null; S.n = tot(r); // памʼятаємо одразу, щоб після збою не починати з першої сторінки
  for (let i = 0; i < 2 && last(tot(r)) !== p; i++) { p = last(tot(r)); r = await get(p); if (!Array.isArray(r?.content)) return null; }
  S.n = tot(r); const out = [...r.content]; for (let i = 0; i < 4 && p > 0 && r.content.length && born(r.content[0]) > S.at; i++) { r = await get(--p); if (!Array.isArray(r?.content)) break; out.unshift(...r.content); }
  const L = out.map(x => ({ slug: x.slug, c: x.collectionName, no: x.number, m: x.modelName, b: x.backdropName, t: born(x) })).filter(x => x.slug && x.t > S.at - 2 * MIN); if (L.length) S.at = Math.max(S.at, ...L.map(x => x.t)); return L;
}
// скільки запропонувати: start — з чого почати, max — вище не давати. null — ціни не знаємо або заробити нема на чому
export function offer(C, x, now = Date.now()) {
  if (isNew(x.c) && (now < NEW.min || now >= NEW.stop && now <= NEW.till)) return null; const k = nk(x.c) + '-' + (/^onyx/i.test(x.b) ? 'o' : 'b'), p = C.P?.[k]; if (!p || !p.calm || p.n < 8) return null;
  const d = isNew(x.c) && C.st?.nw?.t0 && now <= NEW.till ? rare(C.st.nw, x.m, now) : null, B = C.B?.[k], top = B && now - B.t < 30 * MIN ? Math.max(B.mrkt || 0, B.portals || 0) : 0; // чужий ордер власник може взяти одразу, тож дешевше не віддасть
  const max = Math.floor(d ? p.y : p.y * LESS), start = Math.max(Math.floor(p.y * START), Math.ceil(top + .01)), net = p.y * (1 - FEE) - MOVE - (d ? p.y * LESS : max); return start > max || net < 2 ? null : { start, max, y: p.y, net, dear: !!d };
}
// відповідь памʼятаємо 5 хвилин у самому записі
export const ownerOf = async (x, ask, page) => { if (!x.ow || Date.now() - x.ow.t > 5 * MIN) x.ow = { t: Date.now(), o: await owner(x, ask, page) }; return x.ow.o; };
// власник: null — писати нікому (маркет, блокчейн, подарунок уже спалили або він зі скрафту: такий власник ціну знає)
export async function owner(x, ask, page = getPage) {
  const g = await ask('gift/by-slug/' + E(x.slug)); if (!g || g.burned || g.crafted) return null; let name = String(g.ownerName || '').trim(); const id = !!g.ownerId;
  if (!name) { const c = (await page(link(x.slug)).catch(() => '')).match(/<th>Owner<\/th><td>([\s\S]*?)<\/td>/)?.[1] || ''; if (/tgme_gift_owner_address/.test(c) || !c && !id) return null; name = text(c); }
  if (BANK.test(name)) return null; const o = { name, ...(id ? { id } : {}) }, u = name.match(/@([A-Za-z]\w{4,31})\b/)?.[1];
  if (u) { const h = await page('https://t.me/' + u).catch(() => ''), t = text(h.match(/tgme_page_title[^>]*>([\s\S]*?)<\/div>/)?.[1] || ''); if (t && t === text(name) && /Send Message/.test(h)) o.u = u; }
  return o;
}
// готовий текст: кириличне імʼя — російською, інакше англійською
export const hello = (x, a, o) => /[а-яёіїєґ]/i.test(o?.name || '') ? `Привет! Увидел твой ${x.c} #${x.no} на чёрном фоне. Продашь за ${a.start} TON?` : `Hi! I saw your ${x.c} #${x.no} on ${x.b}. Would you sell it for ${a.start} TON?`;
export const card = (x, a, o, now = Date.now()) => ({
  text: `<b>Улучшили на чёрном</b>\n${esc(x.c)} #${x.no}, ${x.b}\nМодель: ${esc(x.m)}\nВладелец: <b>${who(o)}</b>\nКогда: ${ago(now - x.t)}\n\nПредложи <b>${f(a.start)} TON</b>, выше <b>${f(a.max)}</b> не давай\n` + (a.dear ? `Обычные чёрные продают от ${f(a.y)}, а эта модель дорогая: по общей цене не отдавай` : `Такие продают от ${f(a.y)}, выйдет от <b>+${f(a.net)} TON</b>`) + (o.u ? '' : '\n\n<i>В карточке нажми на имя владельца. Не нажимается: профиль скрыт, написать нельзя.</i>'),
  link_preview_options: { url: link(x.slug), prefer_small_media: true },
  reply_markup: { inline_keyboard: [o.u ? [{ text: 'Написать владельцу', url: `https://t.me/${o.u}?text=${E(hello(x, a, o))}` }] : [{ text: 'Скопировать сообщение', copy_text: { text: hello(x, a, o).slice(0, 256) } }], [{ text: 'Открыть подарок', url: link(x.slug) }], ...(o.u ? [] : [[{ text: 'Профиль скрыт, дай другой', callback_data: 'n:x' }]]), [{ text: 'Ещё свежие', callback_data: 'n:l:n' }, { text: 'Выключить', callback_data: 'n:off' }]] },
});
// список на запит: до 5 найсвіжіших, де є кому писати
export async function listUp(C, ask, now = Date.now(), page = getPage) {
  const on = !C.st.up?.off, sw = [{ text: 'Обновить', callback_data: 'n:l' }, { text: on ? 'Выключить алерты' : 'Включить алерты', callback_data: on ? 'n:off' : 'n:on' }], U = Object.values(C.U || {}).filter(x => now - x.t < H).map(x => ({ x, a: offer(C, x, now) })), A = U.filter(z => z.a).sort((p, q) => q.a.dear - p.a.dear || q.x.t - p.x.t).slice(0, 7);
  const R = (await Promise.all(A.map(async z => ({ ...z, o: await ownerOf(z.x, ask, page) })))).filter(z => z.o).sort((p, q) => !!q.o.u - !!p.o.u || !!q.o.id - !!p.o.id).slice(0, 5), wait = now < NEW.min && U.some(z => isNew(z.x.c));
  if (!R.length) return { text: `<b>Улучшения на чёрном</b>\n${U.length ? `За час улучшили ${U.length}, но брать пока нечего.` : 'За последний час подходящих не было.'}${wait ? `\nПо ${NEW.c} цену покажу после 12:28.` : ''}\n${on ? 'Как появится выгодный, напишу сам.' : 'Алерты сейчас выключены.'}`, reply_markup: { inline_keyboard: [sw] } };
  const K = R.map((z, i) => z.o.u ? { text: `Написать ${i + 1}`, url: `https://t.me/${z.o.u}?text=${E(hello(z.x, z.a, z.o))}` } : { text: `Текст ${i + 1}`, copy_text: { text: hello(z.x, z.a, z.o).slice(0, 256) } });
  return { text: '<b>Свежие на чёрном</b>\n\n' + R.map((z, i) => `${i + 1}. <a href="${link(z.x.slug)}">${esc(z.x.c)} #${z.x.no}</a>, ${z.x.b}\n${esc(z.x.m)}${z.a.dear ? ', <b>дорогая модель</b>' : ''}, ${ago(now - z.x.t)}\nВладелец: <b>${who(z.o)}</b>\nПредложи <b>${f(z.a.start)}</b>, выше ${f(z.a.max)} не давай`).join('\n\n') + '\n\n<i>Скопируй текст, открой подарок и нажми на имя владельца. Не нажимается: профиль скрыт.</i>', reply_markup: { inline_keyboard: [K.slice(0, 3), K.slice(3)].filter(r => r.length).concat([sw]) } };
}
export const parseUp = t => { const m = /^\/?(?:улучшения|улучшение|улучшили|покращення|свежие|свіжі)(?:\s+(вкл|выкл|викл|on|off)\S*)?$/i.exec(String(t || '').trim()); return m ? /^(вкл|on)/i.test(m[1] || '') ? 'on' : m[1] ? 'off' : 'l' : null; };
export const toggle = (st, on) => { (st.up ||= {}).off = on ? 0 : 1; };

// найкращий із черги: спершу дорогі моделі, далі найсвіжіші; одному власнику — раз на добу. Серед перших кількох беремо того, до кого точно можна дістатись. next — користувач просить іншого просто зараз
export async function choose(C, ask, now, page, next = false) {
  const u = C.st.up ||= {}, sent = new Set((u.s || []).map(z => z[0])), had = new Set((u.s || []).filter(z => now - z[2] < 24 * H && z[1]).map(z => z[1])), wait = next ? 1e15 : now - (u.at || 0), ok = [];
  const Q = Object.values(C.U || {}).filter(x => !x.no1 && !sent.has(x.slug) && now - x.t < (next ? H : FRESH)).map(x => ({ x, a: offer(C, x, now) })).filter(z => z.a && wait >= (z.a.dear ? HOTGAP : GAP)).sort((p, q) => q.a.dear - p.a.dear || q.x.t - p.x.t);
  for (const z of Q.slice(0, 5)) { const o = await ownerOf(z.x, ask, page); if (!o || had.has(idOf(o))) { z.x.no1 = 1; continue; } if (o.u) return { ...z, o }; ok.push({ ...z, o }); if (ok.length > 2) break; }
  return ok.find(z => z.a.dear) || ok.find(z => z.o.id) || ok[0] || null;
}
const note = (u, z, now) => { u.s = [...(u.s || []), [z.x.slug, idOf(z.o), now]].slice(-150); };
// «Профиль скрыт, дай другой»: те саме повідомлення показує наступний подарунок
export async function another(C, ask, now = Date.now(), page = getPage) { const z = await choose(C, ask, now, page, true); if (!z) return { text: '<b>Улучшения на чёрном</b>\nДругих выгодных за последний час нет. Появится, напишу сам.', reply_markup: { inline_keyboard: [[{ text: 'Обновить', callback_data: 'n:x' }, { text: 'Выключить', callback_data: 'n:off' }]] } }; note(C.st.up, z, now); return card(z.x, z.a, z.o, now); }
export async function upgrades(C, { gs, send, del = async () => {}, store, on = () => true, page = getPage, pause = +(process.env.UPGAP || 10) * 1000, clock = Date.now }) {
  const sleep = ms => new Promise(r => setTimeout(r, ms)), F = {}, list = paced(gs, sleep); C.U ||= {}; let i = 0, bad = 0;
  while (on()) {
    try {
      const b = BD[i++ % 2], L = await fresh(F, b, list, clock()), now = clock(), u = C.st.up ||= {}; if (!L) { if (++bad % 30 === 1) console.log('улучшення: список не прийшов'); } else { bad = 0; for (const x of L) C.U[x.slug] ||= x; }
      for (const k in C.U) if (now - C.U[k].t > H) delete C.U[k]; let ch = false;
      const old = (u.m || []).filter(z => now - z[1] > KEEP); for (const z of old) await del(z[0]); if (old.length) { u.m = u.m.filter(z => now - z[1] <= KEEP); ch = true; } // давні алерти прибираємо самі: подарунок уже або куплений, або виставлений
      if (!u.off) { const z = await choose(C, gs, now, page); if (z) { const id = await send(card(z.x, z.a, z.o, clock())); if (id) { u.at = now; note(u, z, now); u.m = [...(u.m || []), [id, now]]; ch = true; console.log('улучшення: алерт'); } else z.x.no1 = 1; } }
      if (ch) store();
    } catch (e) { console.log('улучшення: помилка', e.message); }
    await sleep(pause);
  }
}
