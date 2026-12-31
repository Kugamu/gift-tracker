// «Кеп»: перший (найвищий) ордер на Durov’s Cap на Portals. Пишемо про кожну зміну, хоч на 0,01, — так просив користувач 31.12: боти перебивають одразу, а свій ордер вписувати він не хоче.
// Свого ордера бот не знає й не вгадує: Satellite віддає лише найвищу ціну, без власника. Бот нічого не ставить і не міняє.
// Кожна зміна — нове повідомлення (щоб прийшло сповіщення), а попереднє прибираємо: у чаті завжди одне.
import { nk } from './black.mjs';
import { pathOf, topOf } from './orders.mjs';
export const COL = 'Durov’s Cap', FEE = .02, KEEP = 6;
const EPS = 5e-10, MIN = 6e4, esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'), fx = v => (+v).toLocaleString('ru-RU', { maximumFractionDigits: 9 }), f1 = v => (Math.round(Math.abs(v) * 10) / 10).toLocaleString('ru-RU'), up = v => Math.ceil(v * 100 - 1e-6) / 100;
const clk = t => new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Kyiv', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(t));
export const parseCap = t => { const m = /^\/?(?:дуров\S*\s+)?(?:кеп|кепка)(?:\s+(вкл|выкл|викл|увімк|вимк|on|off)\S*)?$/i.exec(String(t || '').trim()); return m ? /^(вкл|увімк|on)/i.test(m[1] || '') ? 'on' : m[1] ? 'off' : 'l' : null; };
// 31.12 увечері користувач вирішив не торгувати на Portals і попросив вимкнути: тепер стежимо, лише коли ввімкнено (on) кнопкою «Следить» або «кеп вкл».
export const works = u => !!u?.on && !u.off;
// go — надіслати свіже повідомлення внизу чату, щойно цикл дійде
export function setCap(C, on) { const u = C.st.cp ||= {}; if (on) { delete u.off; u.on = 1; u.go = 1; } else { u.off = 1; delete u.on; delete u.go; } C.cw = 1; return u; }
// про цей ордер пише «Кеп», тож спільне повідомлення «перебили» (book.mjs) про нього мовчить
export const covers = (st, o) => works(st.cp) && o.mk === 'portals' && !o.m && !o.b && nk(o.c) === nk(COL);

// l — найдешевший чужий лот. sell — за скільки виставити, max — ордер, з яким виходить рівно в нуль після комісії
export function sums(u) { if (!(u.l > 0 && u.t > 0)) return null; const sell = Math.round(u.l * 100 - 1) / 100, max = Math.floor(sell * (1 - FEE) * 100 + 1e-6) / 100, x = up(u.t + .01); return { sell, max, x, net: sell * (1 - FEE) - x }; }
export function view(u) {
  const s = sums(u), d = u.w ? u.t - u.w : 0, ok = s && s.x <= s.max + 1e-9, old = (u.h || []).slice(1, 4);
  const text = `<b>${COL}: ${fx(u.t)}</b>\n` + (d ? `Было ${fx(u.w)}, стало ${d > 0 ? 'выше' : 'ниже'} на ${fx(Math.abs(d))}` : 'Первый ордер на Portals. Напишу о каждом изменении, даже на 0,01')
    + (!s ? '' : `\n<blockquote>${ok ? `Встать первым: <code>${s.x.toFixed(2)}</code>\nПродать за ${fx(s.sell)}: ${s.net < .05 ? 'в ноль' : `<b>+${f1(s.net)} TON</b>`}\nВыше ${fx(s.max)} не ставь, будет минус` : `Перебивать невыгодно: выше <b>${fx(s.max)}</b> будет минус\nПродать сейчас можно за ${fx(s.sell)}`}</blockquote>`)
    + (old.length ? `${s ? '' : '\n'}\n<i>Раньше: ${old.map(([m, p]) => `${fx(p)} в ${clk(m * MIN)}`).join(', ')}</i>` : '') + (u.no ? `\n\nPortals не отвечает с ${clk(u.no)}, цена могла измениться` : '');
  return { text, reply_markup: { inline_keyboard: [[...(ok ? [{ text: `Скопировать ${s.x.toFixed(2)}`, copy_text: { text: s.x.toFixed(2) } }] : []), { text: 'Открыть Portals', url: 'https://t.me/portals/market' }], [{ text: 'Выключить', callback_data: 'cp:0' }]] } };
}
export const offView = () => ({ text: `<b>${COL}</b>\nЗа первым ордером не слежу.`, reply_markup: { inline_keyboard: [[{ text: 'Следить', callback_data: 'cp:1' }]] } });

export async function caps(C, { gs, send, edit, del, on = () => true, clock = Date.now, step = +(process.env.CAPSTEP || 1e4), lots = MIN, again = 1500, lost = 5 * MIN }) {
  const sleep = ms => new Promise(r => setTimeout(r, ms)), name = () => C.M?.cols?.find(c => nk(c) === nk(COL)) || COL, later = () => { C.sv = Math.min(C.sv || Infinity, clock() + MIN); };
  const top = async () => { const R = await gs(pathOf({ c: name() })); return Array.isArray(R) ? topOf(R, { mk: 'portals' }) : 0; };
  const floor = async () => { const R = await gs('search/portals/' + encodeURIComponent(name())); if (!Array.isArray(R)) return 0; const own = new Set((C.st.g || []).map(g => nk(g.slug || g.n))); return R.filter(x => +x?.normalizedPrice > 0 && !own.has(nk(x.slug))).reduce((a, x) => Math.min(a, +x.normalizedPrice), Infinity); };
  let lt = 0, ed = 0, gone = 0, shown = '', n = 0;
  { const u = C.st.cp; if (u?.id && !works(u) && !u.off) { u.off = 1; await edit(u.id, offView()); later(); console.log('кеп: вимкнено'); } } // останній алерт у чаті не має вдавати, що ми ще стежимо
  while (on()) {
    const t0 = clock(); C.cw = 0;
    try {
      const u = C.st.cp ||= {}, live = () => on() && C.st.cp === u && works(u);
      if (live()) {
        let p = await top(); if (p && u.t && p < u.t - EPS) { await sleep(again); p = await top(); } // нижче — перепитуємо: ордер міг зникнути лише з однієї відповіді
        const now = clock(); if (!lt || now - lt >= lots) { const l = lt && p && Math.abs(p - u.t) > EPS ? 0 : await floor(); if (l && l < Infinity) { u.l = l; lt = now; } } // ціна вже змінилась — спершу сповіщення, лот дочекається наступного кола
        if (!live()) continue;
        if (p) {
          gone = 0; const neu = !u.t || Math.abs(p - u.t) > EPS;
          if (neu || u.go) {
            const z = { ...u, no: 0, ...(neu ? { w: u.t || 0, t: p, h: [[Math.round(now / MIN), p], ...(u.h || [])].slice(0, KEEP) } : {}) }, v = view(z), id = await send(v);
            if (id) { const old = u.id; Object.assign(u, z, { id }); delete u.go; if (!live()) await edit(id, offView()); else { shown = JSON.stringify(v); ed = now; } if (old) await del(old); later(); if (n++ % 20 === 0) console.log('кеп: змін першого ордера', n); }
          } else if (u.id) { u.no = 0; const v = view(u), s = JSON.stringify(v); if (s !== shown && now - ed >= MIN) { await edit(u.id, v); shown = s; ed = now; later(); } } // змінився найдешевший лот — оновлюємо тихо
        } else { gone ||= now; if (u.go && now - gone >= 2 * step) { const id = await send({ text: `<b>${COL}</b>\nPortals пока не отвечает. Напишу, как только увижу первый ордер.` }); if (id) { const old = u.id; u.id = id; delete u.go; if (old) await del(old); later(); } } else if (u.id && !u.no && now - gone >= lost) { u.no = gone; const v = view(u); await edit(u.id, v); shown = JSON.stringify(v); ed = now; console.log('кеп: маркет не відповідає'); } }
      }
    } catch (e) { console.log('кеп: помилка', e.message); }
    do await sleep(Math.min(200, step)); while (on() && !C.cw && clock() - t0 < step);
  }
}
