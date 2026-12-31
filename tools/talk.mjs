// Розмова з ботом: постійно слухає чат і відповідає за секунди. Єдиний, хто читає getUpdates і змінює my.enc, app.enc та cfg.json (гілка bot).
// node tools/talk.mjs b d — b: стан бота, d: свіжі дані ринку з гілки data. Працює RUN_FOR секунд, далі його змінює наступний запуск (bot.yml).
import fs from 'node:fs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { pass, seal, unseal } from './my.mjs';
import { bookData } from './book.mjs';
import { loadTon, sealApp, appData, feed, watch, free } from './own.mjs';
import { tgSend, tidy, hush } from './tg.mjs';
import { table, live } from './cols.mjs';
import { warm } from './entry.mjs';
import { plans } from './orders.mjs';
import { satellite } from './sat.mjs';
import { launch, apply } from './launch.mjs';
import { radar } from './radar.mjs';
import { spots } from './spot.mjs';
import { upgrades, KB } from './upg.mjs';
import { markets } from './mkt.mjs';
import { pumps } from './pump.mjs';
import { room } from './room.mjs';
import { arb } from './arb.mjs';
import { lives, liveData } from './live.mjs';
import { GAP } from './queue.mjs';
import { sift } from './guard.mjs';
import { caps } from './cap.mjs';
import { regain, lost } from './bal.mjs';

const [, , OUT = 'b', DIR = 'd'] = process.argv, { BOT_TOKEN, CHAT_ID, GS_KEY, PUSH_URL, GITHUB_SHA, GITHUB_OUTPUT } = process.env;
if (!BOT_TOKEN || !CHAT_ID || !PUSH_URL) { console.log('немає ключів — розмову вимкнено'); process.exit(0); }
const RUN = (+process.env.RUN_FOR || 18000) * 1000, POLL = +(process.env.POLL || 50), FEED = +(process.env.FEED || 45) * 1000, T0 = Date.now(), sleep = ms => new Promise(r => setTimeout(r, ms)), read = (f, z) => { try { return fs.readFileSync(f, 'utf8'); } catch (e) { return z; } };
const run = promisify(execFile), git = async (a, cwd) => (await run('git', a, { cwd, maxBuffer: 1 << 28, timeout: 60000, encoding: 'buffer' })).stdout; // не блокуємо чат, поки працює git
fs.mkdirSync(OUT, { recursive: true }); fs.mkdirSync(DIR, { recursive: true });

// стан, який не розшифрувався, не перезаписуємо: краще зупинитись, ніж стерти угоди
const C = { DIR, token: BOT_TOKEN, chat: CHAT_ID, GS_KEY, gs: satellite(GS_KEY), st: {}, B: {}, seen: {}, P: null, T: null, M: null }, enc = read(OUT + '/my.enc');
if (enc) try { C.st = unseal(enc, BOT_TOKEN); } catch (e) { console.log('стан не розшифрувався — зупиняюсь'); process.exit(1); }
if (read(OUT + '/cfg.json')) fs.copyFileSync(OUT + '/cfg.json', DIR + '/cfg.json');

async function market() { try { await git(['fetch', '-q', '--depth=1', 'origin', 'data']); for (const f of ['market.json', 'hist.json']) { const b = await git(['show', 'FETCH_HEAD:' + f]); const j = JSON.parse(b); fs.writeFileSync(DIR + '/' + f, b); if (f === 'market.json') C.M = j; } try { C.leg = JSON.parse(await git(['show', 'FETCH_HEAD:mods.json'])).l; } catch (e) {} C.T = table(DIR, C.M); C.P = plans(C.M); apply(C); warm(); return true; } catch (e) { console.log('дані ринку не оновились'); return false; } }
const outdated = async () => { try { const h = String(await git(['ls-remote', 'origin', 'refs/heads/main'])).slice(0, 40); return !!GITHUB_SHA && h.length === 40 && h !== GITHUB_SHA; } catch (e) { return false; } };
// зберігаємо у фоні, по одному разу; номер останнього повідомлення не рахуємо за зміну — його памʼятає й сам Telegram
const snap = () => [JSON.stringify({ ...C.st, off: 0 }), C.st.ak ? JSON.stringify({ ...appData(C.st), ...bookData(C.st), ...liveData(C.st) }) : '', read(DIR + '/cfg.json', '')]; let was = '', kept = '', job = null, bad = false;
// ордери перевіряємо весь час, і службові поля (коли бачили, хто поруч) міняються щохвилини: разом зі станом зберігаємо, але заради них самих ще раз поспіль не записуємо
const core = () => JSON.stringify({ ...C.st, off: 0, ot: 0, cp: 0, o: (C.st.o || []).map(({ sn, nt, l, n, lt, top, miss, gt, pm, lq, w, ch, ...x }) => x) }) + read(DIR + '/cfg.json', '');
async function push() {
  for (let i = 0; i < 4; i++) {
    const S = snap(), now = S.join('\n'), [, app, cfg] = S, main = core(); if (now === was || i && !bad && main === kept) return; if (i) await sleep(i * 1000);
    fs.writeFileSync(OUT + '/my.enc', seal(C.st, BOT_TOKEN)); if (app) fs.writeFileSync(OUT + '/app.enc', sealApp(JSON.parse(app), C.st.ak)); if (cfg) fs.writeFileSync(OUT + '/cfg.json', cfg);
    try {
      fs.rmSync(OUT + '/.git', { recursive: true, force: true }); await git(['init', '-q'], OUT); await git(['checkout', '-q', '-b', 'bot'], OUT); await git(['add', ...['my.enc', 'app.enc', 'cfg.json'].filter(f => fs.existsSync(OUT + '/' + f))], OUT);
      await git(['-c', 'user.name=github-actions[bot]', '-c', 'user.email=41898282+github-actions[bot]@users.noreply.github.com', 'commit', '-qm', 'Стан бота'], OUT); await git(['push', '-qf', PUSH_URL, 'bot'], OUT); was = now; kept = main; bad = false;
    } catch (e) { bad = true; } // адреса містить токен, тож помилку не друкуємо
  }
  if (bad) console.log('стан не зберігся, спробую ще');
}
const store = () => job ||= push().catch(() => console.log('стан не зберігся')).finally(() => { job = null; });
const flush = async () => { while (job) await job; await store(); };
let busy = 0; const go = async (m, o) => { busy++; try { await pass(C, m, o); } catch (e) { console.log('помилка проходу:', e.message); } busy--; store(); };
const send = async (v, loud) => { // loud — зі звуком і вночі: про пампи так просив користувач 27.12
  const r = await tgSend(BOT_TOKEN, 'sendMessage', { chat_id: CHAT_ID, parse_mode: 'HTML', link_preview_options: { is_disabled: true }, ...v, ...(loud ? {} : hush()) }); return r.ok ? r.json.result.message_id : 0; };

const edit = async (id, v) => { const r = await tgSend(BOT_TOKEN, 'editMessageText', { chat_id: CHAT_ID, message_id: id, parse_mode: 'HTML', link_preview_options: { is_disabled: true }, ...v }); return r.ok || r.status === 400; }, del = id => tgSend(BOT_TOKEN, 'deleteMessage', { chat_id: CHAT_ID, message_id: id }); // 400 — повідомлення вже видалили або воно таке саме

const wh = await tgSend(BOT_TOKEN, 'getWebhookInfo', {}); if (wh.ok && wh.json.result?.url) { console.log('у бота є вебхук — не читаю'); process.exit(0); }
for (let i = 0; i < 5 && !await market(); i++) await sleep(5000);
// баланс, записаний без різниці: попередній беремо з власних давніх станів у гілці bot (розшифровуємо тут же, у журнал — нічого)
if (lost(C.st)) try {
  await loadTon(C.st, C.M?.ton);
  const R = /github\.com\/([^/]+\/[^/]+?)(?:\.git)?$/.exec(PUSH_URL)?.[1], K = /x-access-token:([^@]+)@/.exec(PUSH_URL)?.[1], get = (u, h = {}) => fetch(u, { headers: h, signal: AbortSignal.timeout(10000) });
  const list = async () => { const r = R && await get(`https://api.github.com/repos/${R}/activity?ref=refs/heads/bot&per_page=100&time_period=day`, { Accept: 'application/vnd.github+json', ...(K ? { Authorization: 'Bearer ' + K } : {}) }), out = []; let q = r; for (let i = 0; q?.ok && i < 12; i++) { out.push(...(await q.json()).map(x => ({ sha: x.after, t: Date.parse(x.timestamp) }))); if (out.at(-1)?.t < C.st.base.at - 864e5) break; const n = /<([^>]+)>;\s*rel="next"/.exec(q.headers.get('link') || '')?.[1]; if (!n) break; q = await get(n, { Accept: 'application/vnd.github+json', ...(K ? { Authorization: 'Bearer ' + K } : {}) }); } return out; };
  const v = await regain(C.st, { list, load: async s => { const r = await get(`https://raw.githubusercontent.com/${R}/${s}/my.enc`); try { return r.ok ? unseal(await r.text(), BOT_TOKEN) : null; } catch (e) { return null; } } }); console.log('різниця балансу:', v ? lost(C.st) ? 'спитав' : 'дописав' : 'не знайшов'); if (v) { (C.st.out ||= []).push(v); store(); }
} catch (e) { console.log('різниця балансу: помилка'); }
console.log('слухаю'); let alive = true; if (GS_KEY) live(C, { gs: C.gs, send, edit, del, store, on: () => alive, busy: () => busy > 0 });
// мої продажі — щохвилини зі стрічки каналів, незалежно від розмови
(async () => { const seen = {}; while (alive) { try { const k = await feed(C.st, seen); if (k.size) { const L = await watch(C.st, Date.now(), undefined, undefined, k); for (const t of L) if (!await send({ text: t })) (C.st.out ||= []).push(t); if (L.length) { free(C.st); console.log('продаж зі стрічки:', L.length); store(); } } } catch (e) { console.log('стрічка: помилка', e.message); } await sleep(FEED); } })();
// нові подарунки й відкриті покращення (radar.mjs); перший день торгів знайденої новинки веде launch.mjs
radar(C, { send, store, on: () => alive, launch: () => launch(C, { gs: C.gs, send, edit, del, store, on: () => alive }) }).catch(e => console.log('радар: зупинився', e.message));
// перший ордер Durov’s Cap на Portals: повідомлення на кожну зміну (cap.mjs); своя черга, щоб довгий підбір у чаті не затримував
if (GS_KEY) caps(C, { gs: satellite(GS_KEY), send, edit, del, on: () => alive }).catch(e => console.log('кеп: зупинився', e.message));
// на дорогому місці зник перший ордер: дивиться збирач (scan.mjs), сюди передає файлом (spot.mjs)
if (GS_KEY) spots(C, { file: 's/spot.json', send, store, on: () => alive }).catch(e => console.log('місце звільнилось: зупинилось', e.message));
// новий Creamy Bowl: легендарні крафти й топ-10 моделей на чорному, кожен окремим повідомленням (upg.mjs)
if (GS_KEY) upgrades(C, { gs: C.gs, send, del, store, on: () => alive }).catch(e => console.log('улучшення: зупинилось', e.message));
// ринок вибраних колекцій: одне повідомлення на колекцію, оновлюється само (mkt.mjs)
if (GS_KEY) markets(C, { gs: C.gs, send, edit, del, store, on: () => alive }).catch(e => console.log('ринок: зупинився', e.message));
// пампи по всіх колекціях від 20 TON (pump.mjs)
if (GS_KEY) pumps(C, { gs: C.gs, send, store, on: () => alive }).catch(e => console.log('памп: зупинився', e.message));
// нове морозиво на Black: стрічка в групі або каналі, куди користувач додав бота (room.mjs)
if (GS_KEY) room(C, { gs: C.gs, tg: (m, b) => tgSend(BOT_TOKEN, m, b), send, store, on: () => alive }).catch(e => console.log('стрічка групи: зупинилась', e.message));
// лот на одному маркеті дешевший за ордер на іншому (arb.mjs); свої дві черги запитів, щоб не гальмувати чат
if (GS_KEY) { const g = +(process.env.ARBGAP || 1) ; arb(C, { floors: satellite(GS_KEY, 1150 * g), orders: satellite(GS_KEY, 1500 * g), gs: C.gs, send, store, on: () => alive }).catch(e => console.log('перенос: зупинився', e.message)); }
// «Live»: стрічка і миттєві алерти MRKT про S, S+, монохроми й цінні моделі дешевше ціни (live.mjs); свої три черги, щоб не гальмувати чат
if (GS_KEY) { const g = +(process.env.LIVEGAP || 1); lives(C, { gs: C.gs, lots: satellite(GS_KEY, GAP.m * g), cols: satellite(GS_KEY, GAP.a * g), hist: satellite(GS_KEY, 620 * g), send, store, on: () => alive, ready: () => (C.st.kb || 0) >= KB }).catch(e => console.log('ефір: зупинився', e.message)); }
let fresh = null, tick = 0, full = 0, retry = Date.now(), n = 0;
const poll = () => tgSend(BOT_TOKEN, 'getUpdates', { offset: C.st.off || 0, timeout: Math.max(0, Math.min(POLL, Math.round((T0 + RUN - Date.now()) / 1000))), allowed_updates: ['message', 'callback_query', 'my_chat_member'] });
while (Date.now() - T0 < RUN) {
  // раз на 5 хвилин: свіжі ціни, ордери, продажі; раз на 15 — флори й поради. Чат слухаємо й тоді: нове повідомлення перериває перевірку
  const due = Date.now() - tick > 3e5;
  if (due && tick) { if (await outdated()) { console.log('є нова версія — передаю зміну'); break; } fresh = market(); }
  C.hurry = false; const wait = poll().then(u => { if (u.json?.result?.length && sift(C, u.json.result).own.length) C.hurry = true; return u; });
  if (due) { await fresh; C.st.msgs = await tidy(BOT_TOKEN, CHAT_ID, C.st.msgs); const f = Date.now() - full > 9e5; await go([], { tick: true, full: f }); const again = C.hurry ? 24e4 : 0; tick = Date.now() - again; if (f) full = C.hurry ? 0 : Date.now(); retry = Date.now(); }
  else if ((C.st.todo?.length || (C.st.kb || 0) < KB) && Date.now() - retry > 6e4) { retry = Date.now(); await go([]); } // канал не відповів — пробуємо ще; або час розповісти про нове
  const u = await wait;
  if (!u.ok) { console.log('getUpdates', u.status); if (u.status === 401) process.exit(1); await sleep(5000); continue; }
  const all = u.json.result || []; if (!all.length) continue; const { own: L, out, off } = sift(C, all); if (all.length > L.length) console.log('чужих повідомлень', all.length - L.length); // лише кількість: журнал відкритий
  for (const c of out) tgSend(BOT_TOKEN, 'leaveChat', { chat_id: c }); if (!L.length) { C.st.off = off; continue; }
  if (L.some(x => x.message && String(x.message.chat?.id) === String(CHAT_ID))) tgSend(BOT_TOKEN, 'sendChatAction', { chat_id: CHAT_ID, action: 'typing' });
  const t = Date.now(); await go(L); if (C.st.off > L.at(-1).update_id) C.st.off = off; console.log('повідомлень', L.length, '· відповів за', ((Date.now() - t) / 1000).toFixed(1), 'с'); n += L.length;
}
alive = false; await flush(); console.log('кінець зміни · повідомлень', n); if (GITHUB_OUTPUT) fs.appendFileSync(GITHUB_OUTPUT, 'next=1\n'); process.exit(0);
