// Розмова з ботом: постійно слухає чат і відповідає за секунди. Єдиний, хто читає getUpdates і змінює my.enc, app.enc та cfg.json (гілка bot).
// node tools/talk.mjs b d — b: стан бота, d: свіжі дані ринку з гілки data. Працює RUN_FOR секунд, далі його змінює наступний запуск (bot.yml).
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { pass, seal, unseal } from './my.mjs';
import { sealApp, appData } from './own.mjs';
import { tgSend, tidy, hush } from './tg.mjs';
import { table, live } from './cols.mjs';

const [, , OUT = 'b', DIR = 'd'] = process.argv, { BOT_TOKEN, CHAT_ID, GS_KEY, PUSH_URL, GITHUB_SHA, GITHUB_OUTPUT } = process.env;
if (!BOT_TOKEN || !CHAT_ID || !PUSH_URL) { console.log('немає ключів — розмову вимкнено'); process.exit(0); }
const RUN = (+process.env.RUN_FOR || 18000) * 1000, POLL = +(process.env.POLL || 50), T0 = Date.now(), sleep = ms => new Promise(r => setTimeout(r, ms)), read = (f, z) => { try { return fs.readFileSync(f, 'utf8'); } catch (e) { return z; } };
const git = (a, cwd) => execFileSync('git', a, { cwd, maxBuffer: 1 << 28, timeout: 60000, stdio: ['ignore', 'pipe', 'ignore'] });
fs.mkdirSync(OUT, { recursive: true }); fs.mkdirSync(DIR, { recursive: true });

// стан, який не розшифрувався, не перезаписуємо: краще зупинитись, ніж стерти угоди
const C = { DIR, token: BOT_TOKEN, chat: CHAT_ID, GS_KEY, st: {}, F: {}, T: null }, enc = read(OUT + '/my.enc');
if (enc) try { C.st = unseal(enc, BOT_TOKEN); } catch (e) { console.log('стан не розшифрувався — зупиняюсь'); process.exit(1); }
if (read(OUT + '/cfg.json')) fs.copyFileSync(OUT + '/cfg.json', DIR + '/cfg.json');

function market() { try { git(['fetch', '-q', '--depth=1', 'origin', 'data']); for (const f of ['market.json', 'hist.json']) { const b = git(['show', 'FETCH_HEAD:' + f]); JSON.parse(b); fs.writeFileSync(DIR + '/' + f, b); } C.T = table(DIR); return true; } catch (e) { console.log('дані ринку не оновились'); return false; } }
const outdated = () => { try { const h = String(git(['ls-remote', 'origin', 'refs/heads/main'])).slice(0, 40); return !!GITHUB_SHA && h.length === 40 && h !== GITHUB_SHA; } catch (e) { return false; } };
let was = '';
function store() {
  const app = C.st.ak ? JSON.stringify(appData(C.st)) : '', cfg = read(DIR + '/cfg.json', ''), now = JSON.stringify(C.st) + app + cfg; if (now === was) return;
  fs.writeFileSync(OUT + '/my.enc', seal(C.st, BOT_TOKEN)); if (app) fs.writeFileSync(OUT + '/app.enc', sealApp(JSON.parse(app), C.st.ak)); if (cfg) fs.writeFileSync(OUT + '/cfg.json', cfg);
  for (let i = 0; i < 3; i++) try {
    fs.rmSync(OUT + '/.git', { recursive: true, force: true }); git(['init', '-q'], OUT); git(['checkout', '-q', '-b', 'bot'], OUT); git(['add', ...['my.enc', 'app.enc', 'cfg.json'].filter(f => fs.existsSync(OUT + '/' + f))], OUT);
    git(['-c', 'user.name=github-actions[bot]', '-c', 'user.email=41898282+github-actions[bot]@users.noreply.github.com', 'commit', '-qm', 'Стан бота'], OUT); git(['push', '-qf', PUSH_URL, 'bot'], OUT); was = now; return;
  } catch (e) {} // адреса містить токен, тож помилку не друкуємо
  console.log('стан не зберігся, спробую ще');
}
let busy = 0; const go = async (m, o) => { busy++; try { await pass(C, m, o); } catch (e) { console.log('помилка проходу:', e.message); } busy--; store(); };
const gs = async p => { try { const r = await fetch('https://gift-satellite.dev/api/' + p, { headers: { Authorization: 'Token ' + GS_KEY }, signal: AbortSignal.timeout(15000) }); return r.ok ? await r.json() : null; } catch (e) { return null; } };
const send = async v => { const r = await tgSend(BOT_TOKEN, 'sendMessage', { chat_id: CHAT_ID, parse_mode: 'HTML', ...v, ...hush() }); return r.ok ? r.json.result.message_id : 0; };

const wh = await tgSend(BOT_TOKEN, 'getWebhookInfo', {}); if (wh.ok && wh.json.result?.url) { console.log('у бота є вебхук — не читаю'); process.exit(0); }
for (let i = 0; i < 5 && !market(); i++) await sleep(5000);
console.log('слухаю'); let alive = true; if (GS_KEY) live(C, { gs, send, store, on: () => alive, busy: () => busy > 0 });
let tick = 0, full = 0, retry = Date.now(), n = 0;
const poll = () => tgSend(BOT_TOKEN, 'getUpdates', { offset: C.st.off || 0, timeout: Math.max(0, Math.min(POLL, Math.round((T0 + RUN - Date.now()) / 1000))), allowed_updates: ['message', 'callback_query'] });
while (Date.now() - T0 < RUN) {
  // раз на 5 хвилин: свіжі ціни, ордери, продажі; раз на 15 — флори й поради. Чат слухаємо й тоді: нове повідомлення перериває перевірку
  const due = Date.now() - tick > 3e5;
  if (due && tick) { if (outdated()) { console.log('є нова версія — передаю зміну'); break; } market(); }
  C.hurry = false; const wait = poll().then(u => { if (u.json?.result?.length) C.hurry = true; return u; });
  if (due) { C.st.msgs = await tidy(BOT_TOKEN, CHAT_ID, C.st.msgs); const f = Date.now() - full > 9e5; await go([], { tick: true, full: f }); const again = C.hurry ? 24e4 : 0; tick = Date.now() - again; if (f) full = C.hurry ? 0 : Date.now(); retry = Date.now(); }
  else if (C.st.todo?.length && Date.now() - retry > 6e4) { retry = Date.now(); await go([]); } // канал не відповів — пробуємо ще
  const u = await wait;
  if (!u.ok) { console.log('getUpdates', u.status); if (u.status === 401) process.exit(1); await sleep(5000); continue; }
  const L = u.json.result || []; if (!L.length) continue;
  if (L.some(x => x.message && String(x.message.chat?.id) === String(CHAT_ID))) await tgSend(BOT_TOKEN, 'sendChatAction', { chat_id: CHAT_ID, action: 'typing' });
  const t = Date.now(); await go(L); console.log('повідомлень', L.length, '· відповів за', ((Date.now() - t) / 1000).toFixed(1), 'с'); n += L.length;
}
alive = false; store(); console.log('кінець зміни · повідомлень', n); if (GITHUB_OUTPUT) fs.appendFileSync(GITHUB_OUTPUT, 'next=1\n'); process.exit(0);
