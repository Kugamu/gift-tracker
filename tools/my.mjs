// Особисті сповіщення: «твій ордер перебили» і «подарунок дійшов до цілі / подешевшав».
// Аппка готує текст «#мої …», користувач надсилає його боту; його читає talk.mjs, а дані лежать у my.enc гілки bot.
// Репозиторій публічний, тому my.enc зашифровано (AES-256-GCM, ключ виводиться з BOT_TOKEN), а в журнал не пишемо нічого особистого.
import fs from 'node:fs';
import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'node:crypto';
import { nk } from './black.mjs';
import { parseCfg, cfgText } from './cfg.mjs';
import { dress, moveLine } from './bought.mjs';
import { parseEntry, facts } from './entry.mjs';
import { record, settle, proofLine, losers, parseStats, statsText } from './proof.mjs';
import { fresh as clean, quiet, rival, parseOrder, addOrder, listMsg, budgetMsg, choose, nameOf } from './orders.mjs';
export { rival };
import { readBook, saved as booked, listBook, hide, rest } from './book.mjs';
import { parseOwn, doOwn, enqueue, SLOW, watch, keep, newKey, parseLink, linkMsg, loadTon, parseGoal, goalText, setFree, free, fromProfile, weekText } from './own.mjs';
import { parseCols, find, listView, cardView, cardTops, mineView, follow } from './cols.mjs';
import { parseCrypto, cryptoView } from './crypto.mjs';
import { parseUp, setUp, status, isPick, KB } from './upg.mjs';
import { parseMkt, findCol, setMkt, start, stop, gone, full as full5 } from './mkt.mjs';
import { parsePump, pumpView, setPump } from './pump.mjs';
import { parseArb, arbView, setArb } from './arb.mjs';
import { parseRoom, roomView, join, hello, toggleRoom } from './room.mjs';
import { parseLive, liveView, setLive, readLive } from './live.mjs';
import { parseRadar, radarView, setRadar } from './radar.mjs';
import { parseSpot, spotView, setSpot } from './spot.mjs';
import { parseCap, setCap, offView } from './cap.mjs';
import { load, listView as lotsView, lotView, lotsMsg, lotOf, parseLots, keyOf as lotKey, quiet as quietLots } from './lots.mjs';
import { parseMine, parseBal, checkMine, mineText, sure } from './mine.mjs';
import { parseUpd, askBal, update, answer, tap } from './bal.mjs';

const num = s => { const v = parseFloat(String(s || '').replace(/[\s\u00a0\u202f]/g, '').replace(',', '.')); return v > 0 && v < 1e6 ? v : 0; };
const esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const f2 = v => (Math.round(v * 100) / 100).toLocaleString('ru-RU', { maximumFractionDigits: 2 });
const MKN = { mrkt: 'MRKT', portals: 'Portals' };

const keyOf = (token, salt) => scryptSync(token, salt, 32);
export function seal(obj, token) { const salt = randomBytes(16), iv = randomBytes(12), c = createCipheriv('aes-256-gcm', keyOf(token, salt), iv), b = Buffer.concat([c.update(JSON.stringify(obj), 'utf8'), c.final()]); return Buffer.concat([salt, iv, c.getAuthTag(), b]).toString('base64'); }
export function unseal(s, token) { const b = Buffer.from(s, 'base64'), d = createDecipheriv('aes-256-gcm', keyOf(token, b.subarray(0, 16)), b.subarray(16, 28)); d.setAuthTag(b.subarray(28, 44)); return JSON.parse(Buffer.concat([d.update(b.subarray(44)), d.final()]).toString('utf8')); }

// рядки: «ордер | колекція | mrkt | 160,01 | фон | модель» і «подарунок | назва | колекція | купив | ціль | фон»; null — це не наше повідомлення
export function parseMy(text) {
  const L = String(text || '').split('\n').map(x => x.trim()); if (!/^#мої\b|^#мої$/i.test(L[0]) && L[0].toLowerCase() !== '#мої') return null;
  const o = [], g = [];
  for (const l of L.slice(1)) {
    const p = l.split('|').map(x => x.trim().slice(0, 60));
    if (p[0] === 'ордер' && p[1] && MKN[p[2]] && num(p[3])) o.push({ c: p[1], mk: p[2], p: num(p[3]), b: p[4] || '', m: p[5] || '' });
    else if (p[0] === 'подарунок' && p[1] && p[2] && num(p[3])) g.push({ n: p[1], c: p[2], buy: num(p[3]), t: num(p[4]), b: p[5] || '', d: Date.parse(p[6]) || 0 });
  }
  return { o: o.slice(0, 20), g: g.slice(0, 40) };
}
const gk = g => `${g.n}|${g.buy}|${g.t}`;
// нові дані замінюють старі, але памʼять про вже надіслане лишається для незмінних рядків
export function merge(st, d) {
  const G = new Map((st.g || []).map(x => [gk(x), x]));
  const z = { o: [...(st.o || [])] }; for (const x of d.o) addOrder(z, x); // записане на сторінці «Ордера» список із застосунку не стирає
  return { ...st, o: z.o, g: d.g.map(x => G.has(gk(x)) ? { ...G.get(gk(x)), d: x.d || G.get(gk(x)).d || 0 } : x) };
}
export function giftMsg(g, p, now) {
  if (!(p > 0)) return null;
  const line = `\n\nФлор${g.b ? ' на ' + esc(g.b) : ''}: <b>${f2(p)} TON</b>\nКупил: <b>${f2(g.buy)} TON</b>`;
  if (!g.r || now - g.rt > 864e5 || p > g.r) { g.r = p; g.rt = now; }
  if (g.t && p < g.t * .97) g.up = 0;
  if (g.t && p >= g.t && !g.up) { g.up = 1; g.r = p; g.rt = now; return `<b>Подарок дошёл до цели</b>\n${esc(g.n)}${line}\nЦель: <b>${f2(g.t)} TON</b>`; }
  if (p <= g.r * .92) { const was = g.r; g.r = p; g.rt = now; return `<b>Подарок резко подешевел</b>\n${esc(g.n)}${line}\nБыло: <b>${f2(was)} TON</b> (−${Math.round((1 - p / was) * 100)}%)`; }
  return null;
}

const HINT = 'Не понял. Нажми кнопку внизу, напиши название коллекции или пришли ссылку на подарок.';
const HELLO = '<b>Что умею</b>\n«Live»: новые лоты, продажи и Lucky Buy прямо сейчас, тиры моделей и коллекций, алерты про S и S+\n«Инструменты»: Smart Bid, Order Sniper, Dump Detector, Whale Tracker, Floor Scanner и Arbitrage Finder на одном экране\n«Анализ»: вся история коллекции, прогноз на месяц и ответ, входить или нет\n«Юзернеймы»: крутые и недорогие имена с Fragment, до какой цены их брать, проверка любого имени и генератор ников с чёрным фоном\n«Подобрать ордер»: назови бюджет, покажу, куда поставить\n«Ордера»: запиши, что стоит на маркете: модель, фон и цену, напишу, если перебьют или сработает\n«Рынок»: выбери коллекции, слежу за ценой, ордерами, лотами, продажами и крафтами\n«Лоты»: новые лоты с моделью и фоном, нажми на лот и увидишь оценку\n«Перенос»: лоты Creamy Bowl на Black, которые можно купить на одном маркете и слить в ордер дороже на другом, напишу сам\n«Лента»: лоты, покупки, ордера и объём по Creamy Bowl на Black в твоей группе или канале\n«Пампы»: пишу, когда коллекцию резко начали покупать\n«Новинки»: пишу, когда откроют улучшения новой коллекции и куда тогда ставить ордер\n«Места»: пишу, когда на дорогом месте исчез первый ордер\n«Кеп»: первый ордер Durov’s Cap на Portals, пишу о каждом изменении, даже на 0,01\n«Коллекции»: ордер в нужной коллекции\n«Мои»: за сколько продавать твои подарки\n«Баланс»: сколько у тебя свободно\n«Апдейт баланс 180»: сравню с записями и добавлю разницу в прибыль, мелкие сделки записывать не нужно\n«Статистика»: где и когда ты зарабатываешь\n«Крипта»: TON, BTC и другие монеты, прогноз на день и неделю\n«Улучшения»: пришлю каждый новый легендарный крафт Creamy Bowl и топ-10 моделей на чёрном\n\nКупил подарок? Просто пришли ссылку на него.';
// «подобрать ордер», «ордера 150», «бюджет 150»: 0 — спитати бюджет, null — не наша команда
export function parseBudget(t) { const m = /^\/?(?:подобрать(?:\s+ордера?)?|підібрати(?:\s+ордер)?|бюджет|pick)(?:\s+(?:до\s+)?(\d{1,5}(?:[.,]\d+)?))?(?:\s*(?:ton|тон))?$/i.exec(t) || /^\/?(?:ордера|ордери|вход|вхід)\s+(?:до\s+)?(\d{1,5}(?:[.,]\d+)?)(?:\s*(?:ton|тон))?$/i.exec(t); return m ? parseFloat((m[1] || '0').replace(',', '.')) : /^\/?(?:вход|вхід|vhod|entry)$/i.test(t) ? 0 : null; }
// один прохід. C = { DIR, token, chat, GS_KEY, st, dirty }; msgs — нові повідомлення; tick — чергова перевірка ордерів і продажів, full — ще й флорів та денних порад
export async function pass(C, msgs = [], { tick = false, full = false } = {}) {
  const { tgSend, hush, keysFor } = await import('./tg.mjs'), { DIR, token, chat, GS_KEY } = C, KEYS = keysFor(C.st.ak ||= newKey());
  const sleep = ms => new Promise(r => setTimeout(r, ms)), T0 = Date.now(), late = () => Date.now() - T0 > 100e3 || tick && C.hurry; // hurry: під час планової перевірки прийшло повідомлення — спершу відповідаємо
  const gs = Object.assign(p => C.gs(p, tick ? 0 : p.startsWith('history/orders') ? 3e5 : 3e4), { post: C.gs?.post }), market = () => C.M ||= JSON.parse(fs.readFileSync(DIR + '/market.json', 'utf8')); let said = 0;
  let st = C.st, bal = null; const save = () => { C.st = st; C.dirty = true; };
  const say = async (text, soft, more = {}) => { const w = said + 300 - Date.now(); if (w > 0) await sleep(w); const r = await tgSend(token, 'sendMessage', { chat_id: chat, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true }, reply_markup: KEYS, ...(soft ? hush() : {}), ...more }); said = Date.now(); return r.ok; }, T = C.T || {}, P = C.P || {}, B = C.B || {}, show = v => say('', false, v);
  const card = async (k, b, p) => { await cardTops(P, B, k, z => C.gs(z, 6e4)); return cardView(T, P, B, st, k, b, p); }, offers = async cap => { const L = await choose(P, B, cap, z => C.gs(z, 3e4), st.o, losers(st)); record(st, L); save(); console.log('підбір: знайдено', L.length); return listMsg(L, cap, proofLine(st)); };

  // унікальні подарунки в профілі власника чату; null — Telegram не відповів повністю
  const profile = async () => { const o = []; let off = ''; for (let i = 0; i < 10; i++) { const r = await tgSend(token, 'getUserGifts', { user_id: +chat, exclude_unlimited: true, exclude_limited_upgradable: true, exclude_limited_non_upgradable: true, offset: off, limit: 100 }); if (!r.ok || !Array.isArray(r.json.result?.gifts)) { console.log('профіль: Telegram', r.status, r.json.description || ''); return null; } o.push(...r.json.result.gifts.filter(x => x.type === 'unique' && x.gift?.name).map(x => x.gift.name)); off = r.json.result.next_offset; if (!off) return o; } return null; };

  const me = async () => C.me ||= (await tgSend(token, 'getMe', {})).json?.result; // імʼя бота для посилань «додати в групу»
  // натиснута кнопка під повідомленням: змінюємо те саме повідомлення, щоб не засмічувати чат
  const press = async c => {
    const mine = String(c.message?.chat?.id) === String(chat) && String(c.from?.id) === String(chat), [a, k, b = 'a', p = '0', fresh] = String(c.data || '').split(':'), done = text => tgSend(token, 'answerCallbackQuery', { callback_query_id: c.id, ...(text ? { text } : {}) }); if (!mine) return done();
    const edit = v => tgSend(token, 'editMessageText', { chat_id: chat, message_id: c.message.message_id, parse_mode: 'HTML', link_preview_options: { is_disabled: true }, ...v }), own = z => enqueue(st, [{ ...z, t: Date.now() }]);
    if (a === 'l') { done(); const v = listView(T, st, k, +b || 0); return p === 'n' ? show(v) : edit(v); }
    if (a === 'k') { done(); return edit(await card(k, b, +p || 0)); }
    if (a === 'c') { done(); return edit(await cryptoView(k, DIR)); }
    // «Улучшения»: s — перемикач, on і off — усе разом. Решта — кнопки давнього списку «Владельцы», його більше немає: список стає цим екраном, а давній алерт не чіпаємо
    if (a === 'n') { const set = k === 's' ? setUp(st, b) : /^o(n|ff)$/.test(k) && setUp(st, k); if (set) save(); done(set ? 'Готово' : k === 'l' ? '' : 'Списка больше нет, о каждом подарке пишу отдельно'); return set || /^[pgolc]$/.test(k) ? edit(status(C)) : undefined; }
    if (a === 'y') { // ринок колекції: y:ключ — стежити й показати внизу, :r — оновити, :o — ордер, :x — не стежити
      if (k === '_') { setPump(st, b === '1'); save(); done(b === '1' ? 'Включил' : 'Выключил'); return /^Памп/.test(c.message.text || '') ? edit(pumpView(st)) : show(pumpView(st)); }
      const w = st.mk?.[k]; if (b === 'b') { done(); const m = C.ml?.[k]; if (m) m.scr = 0; if (!w) return edit(gone(findCol(C, k) || k)); if (m?.last) return edit(m.last); if (m) m.now = 1; C.wake = 1; return; } if (b === 'o') { done(); return show(await card(k)); } if (b === 'x') { const z = stop(C, k); save(); done('Больше не слежу'); return edit(gone(z?.c || findCol(C, k) || k)); }
      if (b === 'r' && w) { const m = C.ml?.[k]; if (m && Date.now() - m.at < 15e3) return done('Уже свежее'); if (m) m.now = 1; C.wake = 1; return done('Обновляю'); } const n = w?.c || findCol(C, k); if (!n) return done('Не нашёл коллекцию'); if (!start(C, n)) { done(); return show(full5); } if (/Больше не слежу/.test(c.message.text || '')) st.mk[k].id = c.message.message_id; save(); return done('Слежу за рынком');
    }
    if (a === 'j' || a === 'e') { // нові лоти: j:ключ:сторінка:лише з плюсом:оновити, j:ключ:n — новим повідомленням, j:ключ:x — закрити; e:подарунок:сторінка:лише з плюсом — картка лота
      const key = a === 'e' ? lotKey(k) : k, w = st.mk?.[key], home = w?.id === c.message.message_id, only = p === '1', name = w?.c || findCol(C, key); if (b === 'x') { done(); return tgSend(token, 'deleteMessage', { chat_id: chat, message_id: c.message.message_id }); }
      if (!name) return done('Не нашёл коллекцию'); done(a === 'e' ? 'Считаю оценку' : 'Собираю лоты'); if (home) ((C.ml ||= {})[key] ||= {}).scr = Date.now(); const put = b === 'n' ? show : edit, x = await load(C, name, C.gs, Date.now(), fresh === '1'); if (!x) return put(quietLots(name));
      if (a === 'j') return put(lotsView(x, +b || 0, only, home)); const L = lotOf(x, k); return edit(L ? await lotView(C, x, L, { gs: C.gs, at: +b || 0, only }) : lotsView(x, 0, only, home)); // лота вже немає в списку — показуємо свіжий список
    }
    if (a === 'a') { if (!setArb(st, k)) return done('Обнови список'); save(); done(k === 'off' ? 'Выключил' : 'Готово'); return edit(arbView(st, C.ab)); }
    if (a === 'h') { if (!toggleRoom(st, k)) return done('Лента уже отключена'); C.rw = 1; save(); done(k === 'x' ? 'Отключил' : 'Готово'); return edit(roomView(st, await me())); }
    if (a === 'r') { // r:n — новинки, r:f — місце звільнилось. Під алертом кнопка лише вимикає, сам алерт лишається
      const on = b === '1', V = k === 'n' ? radarView : k === 'f' ? spotView : null; if (!V) return done(); (k === 'n' ? setRadar : setSpot)(st, on); save(); done(on ? 'Включил' : 'Выключил'); return /^(Новинки|Освободилось)(\n|$)/.test(c.message.text || '') ? edit(V(st)) : show(V(st)); }
    if (a === 'cp') { const on = k === '1', u = setCap(C, on), old = c.message.message_id; if (on) { if (u.id && u.id !== old) tgSend(token, 'deleteMessage', { chat_id: chat, message_id: u.id }); u.id = old; } save(); done(on ? 'Слежу' : 'Выключил'); return on ? undefined : edit(offView()); } // увімкнули: цикл надішле свіже повідомлення, а це прибере
    if (a === 'z') { if (!setLive(st, k)) return done('Обнови список'); save(); done(k === 'off' ? 'Выключил' : 'Готово'); return edit(liveView(st)); }
    if (a === 'w') { done(); return edit(mineView(T, st)); }
    if (a === 'ub') { const r = tap(st, k, b); if (r.v) save(); done(r.no || ''); return r.v && (r.edit ? edit(r.v) : show(r.v)); }
    if (a === 'q') { done(); if (!(+k > 0)) { st.bud = Date.now(); save(); return edit(budgetMsg(st.free)); } st.bud = 0; await edit({ text: `Смотрю ордера до ${f2(+k)} TON…` }); return edit(await offers(+k)); }
    if (a === 'o') { const x = P[k]; if (!x) return done('Обнови список'); if (!addOrder(st, { c: x.c, b: x.b, mk: b === 'p' ? 'portals' : 'mrkt', p: +p })) return done('Список ордеров полный'); save(); done('Слежу за ордером'); return say(`Ордер записал: <b>${esc(nameOf(x))}</b>, ${f2(+p)}. Напишу, если перебьют или сработает.`); }
    if (a === 'u' || a === 'x') { const o = (st.o || []).find(z => z.id === k); if (!o) return done('Такого ордера уже нет'); if (a === 'u') { Object.assign(o, { p: +b, ...clean(), pg: 0, at: Date.now() }); if (C.seen) delete C.seen[o.id]; } else st.o = st.o.filter(z => z !== o); const more = st.ob?.id === c.message.message_id && rest(C); save(); done(a === 'u' ? `Теперь ${f2(+b)}` : 'Убрал'); return edit(more || { text: a === 'u' ? `Ордер <b>${esc(nameOf(o))}</b> теперь ${f2(+b)}. Слежу дальше.` : `Ордер <b>${esc(nameOf(o))}</b> убрал.` }); }
    if (a === 'v') { const o = k !== 'h' && (st.o || []).find(z => z.id === k); if (o) o.na = 1; hide(st); save(); done(o ? 'Алерт для этого ордера выключил' : 'Скрыл'); return tgSend(token, 'deleteMessage', { chat_id: chat, message_id: c.message.message_id }); }
    if (a === 'f') { const on = !st.fol?.[k]; follow(T, st, k, on); done(on ? 'Добавил' : 'Убрал'); save(); return edit(cardView(T, P, B, st, k, b, +p || 0)); }
    if (a === 'g') { const on = !st.fol?.[k]; follow(T, st, k, on); done(on ? 'Добавил в избранное' : 'Убрал из избранного'); save(); const kb = c.message.reply_markup?.inline_keyboard?.map(r => r.map(z => z.callback_data === c.data ? { ...z, text: on ? 'Убрать из избранного' : 'В избранное' } : z)); return kb && tgSend(token, 'editMessageReplyMarkup', { chat_id: chat, message_id: c.message.message_id, reply_markup: { inline_keyboard: kb } }); }
    if (a === 'i') { done(); return say(`<b>${esc(T[k]?.c || k)}</b>\n` + (await facts(DIR, T[k]?.c || k, market()).catch(() => '') || 'Данных пока мало.')); }
    if (a === 'b' || a === 's' || a === 'd') { own({ k: { b: 'buy', s: 'sell', d: 'del' }[a], slug: k, p: a === 'b' ? parseFloat(b) || 0 : 0 }); if (a === 'b') st.msgs = (st.msgs || []).filter(z => z.id !== c.message.message_id); return done('Записываю'); }
    return done();
  };

  // 1) нові повідомлення
  if (msgs.length) {
    let got = null, set = null, cap = null; const asks = [], views = [];
    for (const x of msgs) {
      st.off = x.update_id + 1; if (x.callback_query) { await press(x.callback_query); continue; } const jo = x.my_chat_member ? join(C, x.my_chat_member) : hello(C, x.message); if (jo) { save(); views.push(jo); } if (x.my_chat_member) { save(); continue; } const wa = x.message?.web_app_data?.data; if (wa && String(x.message.chat?.id) === String(chat)) { const r = readBook(C, wa), v = r ? await booked(C, r, z => C.gs(z)) : readLive(C, wa) || (isPick(wa) ? status(C) : setMkt(C, wa)); if (v) { save(); if (v.text) views.push(v); } continue; } const t = x.message?.text; if (!t || String(x.message.chat?.id) !== String(chat)) continue;
      if (/^\/?(?:инструменты?|інструменти?|tools)$/i.test(t.trim())) { views.push({ text: 'Открой кнопкой «Инструменты» внизу.', reply_markup: KEYS }); continue; }
      if (/^\/?(?:юзернейм(?:ы|и)?|юз(?:ы|и)?|ники|usernames?)$/i.test(t.trim())) { views.push({ text: 'Открой кнопкой «Юзернеймы» внизу.', reply_markup: KEYS }); continue; }
      const up = parseUp(t); if (up === 't') { C.again = 1; views.push({ text: 'Сейчас пришлю тестовый алерт.' }); continue; } if (up) { if (setUp(st, up)) save(); views.push(status(C)); continue; }
      const cr = parseCrypto(t); if (cr) { views.push(await cryptoView(cr, DIR)); continue; }
      const pm = parsePump(t); if (pm) { if (pm !== 'l') setPump(st, pm === 'on'); save(); views.push(pumpView(st)); continue; }
      const ar = parseArb(t); if (ar) { if (ar !== 'l') setArb(st, ar); save(); views.push(arbView(st, C.ab)); continue; }
      const rd = parseRadar(t); if (rd) { if (rd !== 'l') setRadar(st, rd === 'on'); save(); views.push(radarView(st)); continue; }
      const sf = parseSpot(t); if (sf) { if (sf !== 'l') setSpot(st, sf === 'on'); save(); views.push(spotView(st)); continue; }
      const cp = parseCap(t); if (cp) { if (cp === 'off' || cp === 'l' && st.cp?.off) { const u = setCap(C, false); if (u.id) tgSend(token, 'deleteMessage', { chat_id: chat, message_id: u.id }); u.id = 0; views.push(offView()); } else setCap(C, true); save(); continue; }
      const lv = parseLive(t); if (lv) { if (lv !== 'l') setLive(st, lv); save(); views.push({ ...liveView(st) }); continue; }
      if (parseRoom(t)) { views.push(roomView(st, await me())); continue; }
      const lt = parseLots(t); if (lt) { views.push(await lotsMsg(C, lt.q, C.gs)); continue; }
      const mk = parseMkt(t); if (mk) { const c = mk.q && findCol(C, mk.q), all = Object.values(st.mk || {}); if (c) { if (!start(C, c)) views.push(full5); } else if (mk.q || !all.length) views.push({ text: mk.q ? 'Не нашёл такую коллекцию. Выбери её кнопкой «Рынок».' : 'Выбери коллекции кнопкой «Рынок» внизу, буду за ними следить.', reply_markup: KEYS }); else for (const w of all) start(C, w.c); save(); continue; }
      const nb = parseUpd(t), at = x.message.date * 1000 || Date.now(), uv = nb ? nb.b == null ? askBal(st) : update(st, nb.b, at) : answer(st, t, at); if (uv) { save(); views.push(uv); continue; } // «апдейт баланс»: різницю із записами рахуємо як прибуток дрібних угод
      const bare = /^\d{1,5}(?:[.,]\d+)?(?:\s*(?:ton|тон))?$/i.test(t.trim()), g = bare && Date.now() - (st.bud || 0) < 6e5 ? parseFloat(t.replace(',', '.')) : parseBudget(t.trim()); if (g != null) { cap = g; st.bud = g > 0 ? 0 : Date.now(); continue; } // число після «какой бюджет» — це бюджет, а не баланс
      if (parseStats(t)) { let D = null; try { D = market(); settle(st, D); } catch (e) {} views.push({ text: statsText(st, D) }); continue; }
      const d = parseMy(t), c = parseCfg(t), e = parseEntry(t), w = parseOwn(t), b = parseBal(t) || (bare ? { b: parseFloat(t.replace(',', '.')) } : null), q = parseGoal(t), m = parseMine(t), l = parseLink(t), z = parseOrder(t);
      if (d) got = d; if (c) set = { ...set, ...c, bad: c.bad }; if (e && !asks.some(z => z.q === e.q)) asks.push(e); if (m) st.ask = true; if (l) st.link = 0;
      if (w) enqueue(st, w.map(z => ({ ...z, t: x.message.date * 1000 || Date.now() }))); if (b) bal = { ...b, t: x.message.date * 1000 }; if (q) { st.askGoal = 1; if (q.v > 0) st.goal = q.v; }
      if (d || c || e || w || b || q || m || l) continue;
      if (z || /^\/?(?:ордера|ордери|orders)$/i.test(t.trim())) { const c = z && find(T, z.q); if (z && !c) views.push({ text: 'Не нашёл такую коллекцию. Напиши, например: ордер Loot Bag 181,5' }); else views.push(!z ? { ...listBook(st), reply_markup: KEYS } : addOrder(st, { c: T[c].c, b: z.b, mk: z.mk, p: z.p }) ? { text: `Ордер записал: <b>${esc(nameOf({ c: T[c].c, b: z.b }))}</b>, ${f2(z.p)}. Напишу, если перебьют или сработает.`, reply_markup: KEYS } : { text: 'Список полный: 100 ордеров. Убери лишние кнопкой «Ордера».', reply_markup: KEYS }); continue; }
      const v = parseCols(t), nft = /(?:t|telegram)\.me\/nft\/([A-Za-z0-9]+-\d+)/i.exec(t), k = v?.q ? find(T, v.q) : !v && !nft && find(T, t);
      if (/^\/start/.test(t)) views.push({ text: HELLO, reply_markup: KEYS }); else if (v?.k === 'list') views.push(listView(T, st)); else if (v?.k === 'mine') views.push(mineView(T, st));
      else if (nft) { const have = (st.g || []).some(g => nk(g.slug || g.n) === nk(nft[1])); views.push({ text: 'Что сделать с этим подарком?', reply_markup: { inline_keyboard: [have ? [{ text: 'Я продал', callback_data: 's:' + nft[1] }, { text: 'Убрать', callback_data: 'd:' + nft[1] }] : [{ text: 'Я купил', callback_data: 'b:' + nft[1] }]] } }); }
      else if (k) { if (v) follow(T, st, k, v.k === 'on'); views.push(await card(k)); } else views.push({ text: v?.q ? 'Не нашёл такую коллекцию. Выбери её кнопкой «Коллекции».' : HINT, reply_markup: KEYS });
    }
    save();
    if (bal?.b > 0) setFree(st, bal.b, bal.t || Date.now());
    for (const v of views.slice(0, 5)) await show(v);
    if (set) { let c = {}; try { c = JSON.parse(fs.readFileSync(DIR + '/cfg.json', 'utf8')); } catch (e) {} if (set.mono != null) { c.mono = set.mono; fs.writeFileSync(DIR + '/cfg.json', JSON.stringify(c)); } await say(cfgText(c, set.bad)); console.log('налаштування: відповів'); }
    if (got) { const old = st.g; st = merge(st, got); st.g = keep(old, st.g, st.done); await say(`<b>Принял</b>\nОрдера: <b>${got.o.length}</b>\nПодарки: <b>${got.g.length}</b>`); save(); console.log('мої: дані оновлено'); }
    for (const e of asks.slice(0, 3)) { const k = find(T, e.q); await show(k ? await card(k) : { text: 'Не нашёл такую коллекцию. Выбери её кнопкой «Коллекции».' }); }
    if (cap != null) await show(cap > 0 ? GS_KEY ? await offers(cap) : { text: 'Сейчас не могу проверить ордера.' } : budgetMsg(st.free));
  }
  // «купил»/«продал» і нові продажі. Що канал не показав — наступного разу, але не довше доби; відповіді чекають у st.out, доки не дійдуть
  { const left = [], had = st.todo?.length; st.out ||= []; let M = null; try { M = market(); } catch (e) {} await loadTon(st, M?.ton); for (const a of st.todo || []) { let t; if (!late()) try { t = await doOwn(st, a, undefined, undefined, GS_KEY ? gs : null); } catch (e) { console.log('мої угоди: помилка'); } if (t) st.out.push(a.k === 'buy' && GS_KEY ? await dress(gs, st, a.slug, t, P, M) : t); else if (Date.now() - a.t < 864e5) left.push(a); else st.out.push('Каналы продаж не ответили. Пришли «купил» и ссылку ещё раз.'); }
    const slow = left.filter(a => !a.w); if (slow.length) { for (const a of slow) a.w = 1; st.out.push(SLOW); console.log('мої угоди: чекаю на Telegram'); } // мовчати не можна: людина думає, що бот зламався, і пише знову
    st.todo = left; if (tick && st.g?.length && !late()) try { st.out.push(...await watch(st, Date.now(), undefined, late)); } catch (e) { console.log('мої продажі: помилка'); }
    if (tick && !late()) try { const N = await profile(); if (N) for (const t of await fromProfile(st, N, Date.now(), undefined, late, GS_KEY ? gs : null)) { const g = st.g.find(z => t.includes(esc(z.n))); st.out.push(g && GS_KEY ? await dress(gs, st, g.slug, t, P, M) : t); } } catch (e) { console.log('профіль: помилка'); }
    free(st);
    if (st.askGoal) { st.out.push(goalText(st, sure(M))); st.askGoal = 0; }
    if (tick || had || st.g?.length || st.out.length) save(); let n = 0; while (st.out.length && await (typeof st.out[0] === 'string' ? say(st.out[0]) : show(st.out[0]))) { st.out.shift(); n++; save(); } if (n) console.log('мої угоди: повідомлень', n);
    if (!st.ak) st.ak = newKey(); if (!st.link) { const r = await tgSend(token, 'sendMessage', { chat_id: chat, ...linkMsg(st.ak), ...hush() }); if (r.ok) st.link = 1; console.log('застосунок: посилання', r.status); save(); }
    // нова клавіатура приходить один раз разом із цим повідомленням; алерти «Улучшений» чекають на нього
    if ((st.kb || 0) < KB && await say('<b>Новая кнопка «Анализ»</b>\nВыбери коллекцию: увидишь всю историю цены и капитализации, прогноз на месяц и ответ, входить или нет.', true)) { st.kb = KB; save(); } }
  if (tick) try { const n = settle(st, market()); if (n) console.log('поради: перевірено', n); if (Date.now() - (st.rq || 0) > 6 * 36e5) { const L = quiet(P, B); if (L.length) { record(st, L); st.rq = Date.now(); } } } catch (e) { console.log('поради: помилка'); }
  // підсумок тижня: у неділю з 20:00 за Києвом, один раз
  if (tick) { const K = o => new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Kyiv', ...o }).format(new Date()), day = K({}); if (K({ weekday: 'short' }) === 'Sun' && +K({ hour: '2-digit', hour12: false }) >= 20 && st.wk !== day) { let M = null; try { M = market(); } catch (e) {} const t = weekText(st, sure(M)); if (!t || await say(t)) { st.wk = day; save(); if (t) console.log('підсумок тижня: надіслано'); } } }
  if (!GS_KEY) return;
  if (bal) { const b = bal.b > 0 ? bal.b : st.free || 0; if (b > 0) await say(`Свободно <b>${f2(b)} TON</b>`, false, { reply_markup: { inline_keyboard: [[{ text: 'Подобрать ордер на эту сумму', callback_data: 'q:' + b }]] } }); else await say('Напиши, сколько у тебя свободных TON, например 130.'); }
  if (st.ask && !st.g?.length) { await say(mineText([], true)); st.ask = false; save(); }
  if (!tick && !st.ask || !(st.o?.length || st.g?.length)) return;

  // Satellite знає колекцію лише за точною назвою, з пробілами й апострофом; на «VintageCigar» відповідає порожнім списком
  let cols = []; try { cols = market().cols || []; } catch (e) {}
  const out = [], api = c => encodeURIComponent(cols.find(x => nk(x) === nk(c)) || c);
  // 3) подарунки — лише на повній перевірці, раз на 15 хвилин
  if (full && st.g?.length) {
    const F = {}; for (const mk of ['portals', 'mrkt']) { const r = await gs('history/floors?market=' + mk); for (const k in r || {}) if (+r[k] > 0) (F[nk(k)] ||= []).push(+r[k]); }
    const memo = {};
    for (const g of st.g) {
      if (late()) break;
      let p;
      if (g.b) { // рідкісний фон: свій флор, з обох маркетів, інакше не порівнюємо
        const k = g.c + '|' + g.b;
        if (!(k in memo)) { const v = []; for (const mk of ['portals', 'mrkt']) { const r = await gs(`search/${mk}/${api(g.c)}?backdrops=${encodeURIComponent(g.b)}`); if (!Array.isArray(r)) { v.length = 0; break; } v.push(...r.filter(x => nk(x.backdropName) === nk(g.b)).map(x => +x.normalizedPrice).filter(x => x > 0)); } memo[k] = v.length ? Math.min(...v) : 0; }
        p = memo[k];
      } else p = (F[nk(g.c)] || []).length === 2 ? Math.min(...F[nk(g.c)]) : 0; // один маркет не відповів — порівняння було б хибним
      const was = { ...g }, t = giftMsg(g, p, Date.now()); if (t) out.push([t, () => { for (const k of ['r', 'rt', 'up']) g[k] = was[k]; }]);
    }
  }
  // 4) поради по подарунках: раз на день після 10:00 за Києвом — лише ті, з якими щось робити; «мои» — усі одразу
  const kyiv = o => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Kyiv', ...o }).format(new Date()), day = kyiv({}), due = full && st.adv !== day && +kyiv({ hour: '2-digit', hour12: false }) >= 10;
  if (st.g?.length && (st.ask || due && !C.hurry)) {
    try { const D = market(), L = await checkMine(gs, D, st.g, api, Date.now(), () => Date.now() - T0 > 160e3 || tick && C.hurry && !st.ask), cut = tick && C.hurry && !st.ask, FL = {}; if (!cut) { for (const mk of ['mrkt', 'portals']) { const r = await gs('history/floors?market=' + mk); for (const k in r || {}) (FL[mk] ||= {})[nk(k)] = +r[k]; } for (const x of L) if (x.a.p) x.mv = moveLine(x.g, FL, Object.values(P).find(z => nk(z.c) === nk(x.g.c) && !z.b), x.a.p); }
      const t = !cut && mineText(L, st.ask), was = [st.adv, st.ask]; if (cut) throw Error('перервано'); st.adv = due ? day : st.adv; st.ask = false; if (t) out.push([t, () => { [st.adv, st.ask] = was; }, was[1]]); } catch (e) { console.log('мої поради: помилка'); }
  }
  let sent = 0; for (const [t, undo, asked] of out) (await say(t, !asked)) ? sent++ : undo();
  save(); if (out.length) console.log('мої: сповіщень', sent, 'з', out.length);
}
