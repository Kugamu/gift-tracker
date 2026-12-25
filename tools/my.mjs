// Особисті сповіщення: «твій ордер перебили» і «подарунок дійшов до цілі / подешевшав».
// Аппка готує текст «#мої …», користувач надсилає його боту; його читає talk.mjs, а дані лежать у my.enc гілки bot.
// Репозиторій публічний, тому my.enc зашифровано (AES-256-GCM, ключ виводиться з BOT_TOKEN), а в журнал не пишемо нічого особистого.
import fs from 'node:fs';
import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'node:crypto';
import { nk } from './black.mjs';
import { parseCfg, cfgText } from './cfg.mjs';
import { parseEntry, answer, balance } from './entry.mjs';
import { parseOwn, doOwn, watch, keep, newKey, parseLink, linkMsg, loadTon, parseGoal, goalText, setFree, free, fromProfile } from './own.mjs';
import { parseCols, find, listView, cardView, mineView, follow } from './cols.mjs';
import { parseMine, parseBal, checkMine, mineText, usual } from './mine.mjs';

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
const has = (l, v) => (l || []).some(x => nk(x?.name ?? x) === nk(v));
// чужий ордер конкурує з моїм, якщо закриває всі подарунки, які закриває мій
export const rival = (z, o) => z.market === o.mk && !(z.symbols || []).length && (!(z.models || []).length || o.m && has(z.models, o.m)) && (!(z.backdrops || []).length || o.b && has(z.backdrops, o.b));

const ok = o => `${o.c}|${o.mk}|${o.p}|${o.b}|${o.m}`, gk = g => `${g.n}|${g.buy}|${g.t}`;
// нові дані замінюють старі, але памʼять про вже надіслане лишається для незмінних рядків
export function merge(st, d) {
  const O = new Map((st.o || []).map(x => [ok(x), x])), G = new Map((st.g || []).map(x => [gk(x), x]));
  return { ...st, o: d.o.map(x => O.get(ok(x)) || x), g: d.g.map(x => G.has(gk(x)) ? { ...G.get(gk(x)), d: x.d || G.get(gk(x)).d || 0 } : x) };
}
// top — найкращий чужий ордер; повідомляємо один раз, доки мій знову не стане першим
export function outbid(o, top) { if (!(top > 0)) return null; if (top <= o.p + .001) { o.s = 0; return null; } if (o.s) return null; o.s = 1; return `<b>Твой ордер перебили</b>\n${esc(o.c)}${o.m ? ', ' + esc(o.m) : ''}${o.b ? ', ' + esc(o.b) : ''}\n\nМаркет: <b>${MKN[o.mk]}</b>\nТвой: <b>${f2(o.p)} TON</b>\nЛучший: <b>${f2(top)} TON</b>`; }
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
const HELLO = '<b>Что умею</b>\n«Коллекции»: выбери, за чем следить, и я напишу, когда можно заходить\n«Мои»: за сколько продавать твои подарки\n«Баланс»: что купить на твою сумму\n\nКупил подарок? Просто пришли ссылку на него.';
// один прохід. C = { DIR, token, chat, GS_KEY, st, dirty }; msgs — нові повідомлення; tick — чергова перевірка ордерів і продажів, full — ще й флорів та денних порад
export async function pass(C, msgs = [], { tick = false, full = false } = {}) {
  const { tgSend, hush, KEYS } = await import('./tg.mjs'), { DIR, token, chat, GS_KEY } = C;
  const sleep = ms => new Promise(r => setTimeout(r, ms)), T0 = Date.now(), late = () => Date.now() - T0 > 100e3 || tick && C.hurry; // hurry: під час планової перевірки прийшло повідомлення — спершу відповідаємо
  const gs = async p => { try { const r = await fetch('https://gift-satellite.dev/api/' + p, { headers: { Authorization: 'Token ' + GS_KEY }, signal: AbortSignal.timeout(15000) }); await sleep(550); return r.ok ? await r.json() : null; } catch (e) { return null; } };
  let st = C.st, bal = null; const save = () => { C.st = st; C.dirty = true; };
  const say = async (text, soft, more = {}) => { const r = await tgSend(token, 'sendMessage', { chat_id: chat, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true }, reply_markup: KEYS, ...(soft ? hush() : {}), ...more }); await sleep(300); return r.ok; }, T = C.T || {}, show = v => say('', false, v);

  // унікальні подарунки в профілі власника чату; null — Telegram не відповів повністю
  const profile = async () => { const o = []; let off = ''; for (let i = 0; i < 10; i++) { const r = await tgSend(token, 'getUserGifts', { user_id: +chat, exclude_unlimited: true, exclude_limited_upgradable: true, exclude_limited_non_upgradable: true, offset: off, limit: 100 }); if (!r.ok || !Array.isArray(r.json.result?.gifts)) { console.log('профіль: Telegram', r.status, r.json.description || ''); return null; } o.push(...r.json.result.gifts.filter(x => x.type === 'unique' && x.gift?.name).map(x => x.gift.name)); off = r.json.result.next_offset; if (!off) return o; } return null; };

  // натиснута кнопка під повідомленням: змінюємо те саме повідомлення, щоб не засмічувати чат
  const press = async c => {
    const mine = String(c.message?.chat?.id) === String(chat) && String(c.from?.id) === String(chat), [a, k, b = 'a', p = '0', fresh] = String(c.data || '').split(':'), done = text => tgSend(token, 'answerCallbackQuery', { callback_query_id: c.id, ...(text ? { text } : {}) }); if (!mine) return done();
    const edit = v => tgSend(token, 'editMessageText', { chat_id: chat, message_id: c.message.message_id, parse_mode: 'HTML', link_preview_options: { is_disabled: true }, ...v }), own = z => (st.todo ||= []).push({ ...z, t: Date.now() });
    if (a === 'l') { done(); const v = listView(T, st, k, +b || 0); return p === 'n' ? show(v) : edit(v); }
    if (a === 'k') { done(); return edit(cardView(T, C.F, st, k, b, +p || 0)); }
    if (a === 'f') { const on = !st.fol?.[k]; follow(T, st, k, on); done(on ? 'Слежу' : 'Больше не слежу'); save(); return edit(cardView(T, C.F, st, k, b, +p || 0)); }
    if (a === 'g') { const on = !st.fol?.[k]; follow(T, st, k, on); done(on ? 'Слежу за коллекцией' : 'Больше не слежу'); save(); const kb = c.message.reply_markup?.inline_keyboard?.map(r => r.map(z => z.callback_data === c.data ? { ...z, text: on ? 'Не следить' : 'Следить' } : z)); return kb && tgSend(token, 'editMessageReplyMarkup', { chat_id: chat, message_id: c.message.message_id, reply_markup: { inline_keyboard: kb } }); }
    if (a === 'i') { done(); return say(await answer(DIR, T[k]?.c || k, GS_KEY ? gs : null).catch(() => 'Не получилось посчитать, попробуй ещё раз.')); }
    if (a === 'b' || a === 's' || a === 'd') { own({ k: { b: 'buy', s: 'sell', d: 'del' }[a], slug: k, p: a === 'b' ? parseFloat(b) || 0 : 0 }); if (a === 'b') st.msgs = (st.msgs || []).filter(z => z.id !== c.message.message_id); return done('Записываю'); }
    return done();
  };

  // 1) нові повідомлення
  if (msgs.length) {
    let got = null, set = null; const asks = [], views = [];
    for (const x of msgs) {
      st.off = x.update_id + 1; if (x.callback_query) { await press(x.callback_query); continue; } const t = x.message?.text; if (!t || String(x.message.chat?.id) !== String(chat)) continue;
      const d = parseMy(t), c = parseCfg(t), e = parseEntry(t), w = parseOwn(t), b = parseBal(t) || (/^\d{1,5}(?:[.,]\d+)?(?:\s*(?:ton|тон))?$/i.test(t.trim()) ? { b: parseFloat(t.replace(',', '.')) } : null), q = parseGoal(t), m = parseMine(t), l = parseLink(t);
      if (d) got = d; if (c) set = { ...set, ...c, bad: c.bad }; if (e && !asks.some(z => z.q === e.q)) asks.push(e); if (m) st.ask = true; if (l) st.link = 0;
      if (w) (st.todo ||= []).push(...w.map(z => ({ ...z, t: x.message.date * 1000 || Date.now() }))); if (b) bal = { ...b, t: x.message.date * 1000 }; if (q) { st.askGoal = 1; if (q.v > 0) st.goal = q.v; }
      if (d || c || e || w || b || q || m || l) continue;
      const v = parseCols(t), nft = /(?:t|telegram)\.me\/nft\/([A-Za-z0-9]+-\d+)/i.exec(t), k = v?.q ? find(T, v.q) : !v && !nft && find(T, t);
      if (/^\/start/.test(t)) views.push({ text: HELLO, reply_markup: KEYS }); else if (v?.k === 'list') views.push(listView(T, st)); else if (v?.k === 'mine') views.push(mineView(T, C.F, st));
      else if (nft) { const have = (st.g || []).some(g => nk(g.slug || g.n) === nk(nft[1])); views.push({ text: 'Что сделать с этим подарком?', reply_markup: { inline_keyboard: [have ? [{ text: 'Я продал', callback_data: 's:' + nft[1] }, { text: 'Убрать', callback_data: 'd:' + nft[1] }] : [{ text: 'Я купил', callback_data: 'b:' + nft[1] }]] } }); }
      else if (k) { if (v) follow(T, st, k, v.k === 'on'); views.push(cardView(T, C.F, st, k)); } else views.push({ text: v?.q ? 'Не нашёл такую коллекцию. Выбери её кнопкой «Коллекции».' : HINT, reply_markup: KEYS });
    }
    save();
    if (bal?.b > 0) setFree(st, bal.b, bal.t || Date.now());
    for (const v of views.slice(0, 5)) await show(v);
    if (set) { let c = {}; try { c = JSON.parse(fs.readFileSync(DIR + '/cfg.json', 'utf8')); } catch (e) {} if (set.mono != null) { c.mono = set.mono; fs.writeFileSync(DIR + '/cfg.json', JSON.stringify(c)); } await say(cfgText(c, set.bad)); console.log('налаштування: відповів'); }
    if (got) { const old = st.g; st = merge(st, got); st.g = keep(old, st.g, st.done); await say(`<b>Принял</b>\nОрдера: <b>${got.o.length}</b>\nПодарки: <b>${got.g.length}</b>`); save(); console.log('мої: дані оновлено'); }
    for (const e of asks.slice(0, 3)) { let t; try { t = await answer(DIR, e.q, GS_KEY ? gs : null); } catch (err) { t = 'Не получилось посчитать, попробуй ещё раз через несколько минут.'; console.log('вхід: помилка', err.message); } await say(t); console.log('вхід: відповів'); }
  }
  // «купил»/«продал» і нові продажі. Що канал не показав — наступного разу, але не довше доби; відповіді чекають у st.out, доки не дійдуть
  { const left = [], had = st.todo?.length; st.out ||= []; let M = null; try { M = JSON.parse(fs.readFileSync(DIR + '/market.json', 'utf8')); } catch (e) {} await loadTon(st, M?.ton); for (const a of st.todo || []) { let t; if (!late()) try { t = await doOwn(st, a); } catch (e) { console.log('мої угоди: помилка'); } if (t) st.out.push(t); else if (Date.now() - a.t < 864e5) left.push(a); else st.out.push('Каналы продаж не ответили. Пришли «купил» и ссылку ещё раз.'); }
    st.todo = left; if (tick && st.g?.length && !late()) try { st.out.push(...await watch(st, Date.now(), undefined, late)); } catch (e) { console.log('мої продажі: помилка'); }
    if (tick && !late()) try { const N = await profile(); if (N) st.out.push(...await fromProfile(st, N, Date.now(), undefined, late)); } catch (e) { console.log('профіль: помилка'); }
    free(st);
    if (st.askGoal) { st.out.push(goalText(st, g => M && usual(M, g)?.p)); st.askGoal = 0; }
    if (tick || had || st.g?.length || st.out.length) save(); let n = 0; while (st.out.length && await say(st.out[0])) { st.out.shift(); n++; save(); } if (n) console.log('мої угоди: повідомлень', n);
    if (!st.ak) st.ak = newKey(); if (!st.link) { const r = await tgSend(token, 'sendMessage', { chat_id: chat, ...linkMsg(st.ak), ...hush() }); if (r.ok) st.link = 1; console.log('застосунок: посилання', r.status); save(); }
    if (st.kb !== 2 && await say('Новые кнопки внизу. Нажми «Коллекции» и выбери, за чем следить.', true)) { st.kb = 2; save(); } }
  if (!GS_KEY) return;
  if (bal) { const own = !(bal.b > 0) && st.free > 0; let t; try { t = await balance(DIR, own ? st.free : bal.b, gs); if (own) t += '\n\nДругая сумма: напиши «баланс 150»'; } catch (e) { t = 'Не получилось посчитать, попробуй ещё раз через несколько минут.'; console.log('баланс: помилка'); } await say(t); console.log('баланс: відповів'); }
  if (st.ask && !st.g?.length) { await say(mineText([], true)); st.ask = false; save(); }
  if (!tick && !st.ask || !(st.o?.length || st.g?.length)) return;

  // Satellite знає колекцію лише за точною назвою, з пробілами й апострофом; на «VintageCigar» відповідає порожнім списком
  let cols = []; try { cols = JSON.parse(fs.readFileSync(DIR + '/market.json', 'utf8')).cols || []; } catch (e) {}
  const out = [], api = c => encodeURIComponent(cols.find(x => nk(x) === nk(c)) || c);
  // 2) ордери — щоразу
  const by = {}; for (const o of st.o || []) (by[[o.c, o.m, o.b].join('|')] ||= []).push(o);
  if (tick) for (const L of Object.values(by)) {
    if (late()) break;
    const a = L[0], r = await gs(`history/orders?collection=${api(a.c)}${a.m ? '&model=' + encodeURIComponent(a.m) : ''}${a.b ? '&backdrop=' + encodeURIComponent(a.b) : ''}`);
    if (!Array.isArray(r)) continue;
    for (const o of L) { const was = o.s, t = outbid(o, Math.max(0, ...r.filter(z => rival(z, o)).map(z => +z.normalizedPrice || 0))); if (t) out.push([t, () => { o.s = was; }]); }
  }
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
    try { const D = JSON.parse(fs.readFileSync(DIR + '/market.json', 'utf8')), L = await checkMine(gs, D, st.g, api, Date.now(), () => Date.now() - T0 > 160e3 || tick && C.hurry && !st.ask), cut = tick && C.hurry && !st.ask, t = !cut && mineText(L, st.ask), was = [st.adv, st.ask]; if (cut) throw Error('перервано'); st.adv = due ? day : st.adv; st.ask = false; if (t) out.push([t, () => { [st.adv, st.ask] = was; }, was[1]]); } catch (e) { console.log('мої поради: помилка'); }
  }
  let sent = 0; for (const [t, undo, asked] of out) (await say(t, !asked)) ? sent++ : undo();
  save(); if (out.length) console.log('мої: сповіщень', sent, 'з', out.length);
}
