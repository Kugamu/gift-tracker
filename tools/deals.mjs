// Швидкі алерти: нові й вигідні лоти 100–200 TON на звичайному фоні (чорний фон перевіряє alerts.mjs). Працює паралельно з основною перевіркою.
// node tools/deals.mjs d d2 — ходить по колу, доки не вийде час UNTIL (секунди); DRY=true — одне коло, лише журнал.
// d/market.json — продажі; d2/deals.json — що вже надсилали; d2/whales.json — продажі з giftwhalefeed; d2/grid.json — сітка для аппки
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tgSend, tidy, hush } from './tg.mjs';
import { worth, shortCard } from './card.mjs';
import { lotInfo } from './lotinfo.mjs';
import { nk, isBlack, heat, lotLink } from './black.mjs';
import { LOTS, monoOf, monoFit } from './cfg.mjs';
import { salesByModel, refAt, gain, LO, HI } from './deals-ref.mjs';

const [, , DIR = 'd', OUT = 'd2'] = process.argv, { BOT_TOKEN, CHAT_ID, GS_KEY } = process.env, DRY = process.env.DRY === 'true';
if (!GS_KEY || (!DRY && (!BOT_TOKEN || !CHAT_ID))) { console.log('немає ключів — швидка перевірка вимкнена'); process.exit(0); }
const UNTIL = (+process.env.UNTIL || 0) * 1000, sleep = ms => new Promise(r => setTimeout(r, ms)), left = () => UNTIL - Date.now();
let st = {}; try { st = JSON.parse(fs.readFileSync(OUT + '/deals.json', 'utf8')); } catch (e) {} st.seen ||= {}; st.sent ||= {}; st.known ||= {}; st.mono ||= {};
const save = () => { if (!DRY) fs.writeFileSync(OUT + '/deals.json', JSON.stringify(st)); };
let asks = 0, busy = 0, pause = 1600; // пауза сама росте, коли маркет каже «забагато запитів»: основна перевірка важливіша
const gs = async (p, body) => { for (let i = 0; i < 2; i++) { asks++; try { const r = await fetch('https://gift-satellite.dev/api/' + p, { method: body ? 'POST' : 'GET', headers: { Authorization: 'Token ' + GS_KEY, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body && JSON.stringify(body), signal: AbortSignal.timeout(15000) }); if (r.ok) { pause = Math.max(1600, pause * .96); return await r.json(); } if (r.status !== 429) return null; busy++; pause = Math.min(5000, pause * 1.7); } catch (e) {} await sleep(8000); } return null; };
const MKN = { mrkt: 'MRKT', portals: 'Portals' }, run = (f, ...a) => { try { console.log(execFileSync('node', ['tools/' + f, ...a], { encoding: 'utf8', timeout: 90000 }).split('\n').filter(x => /кити|сітка|додано/.test(x)).join('\n')); } catch (e) { console.log(f, 'не вдалося'); } };

let D, M, T, load = null, fed = 0, lim = monoOf(st.cfg);
// відсоток для монохрому користувач міняє повідомленням боту (my.mjs → cfg.json у гілці bot); не прочиталось — лишаємо попередній
const readCfg = () => { const git = (...a) => execFileSync('git', a, { encoding: 'utf8', timeout: 30000, stdio: ['ignore', 'pipe', 'ignore'] }); try { git('fetch', '-q', '--depth=1', 'origin', 'bot'); if (git('ls-tree', '--name-only', 'FETCH_HEAD').split('\n').includes('cfg.json')) st.cfg = JSON.parse(git('show', 'FETCH_HEAD:cfg.json')); } catch (e) { console.log('налаштування не прочитались'); } lim = monoOf(st.cfg); console.log('монохром: поріг', lim); };
async function refresh() { // раз на 5 хвилин — свіжі продажі, канал китів і сітка
  if (T && Date.now() - fed < 5 * 6e4) return; fed = Date.now(); readCfg();
  run('market.mjs', DIR + '/market.json'); run('whales.mjs', OUT + '/whales.json'); run('grid.mjs', DIR + '/market.json', OUT + '/whales.json', OUT + '/grid.json');
  D = JSON.parse(fs.readFileSync(DIR + '/market.json', 'utf8')); M = salesByModel(D); load ||= await gs('filters-load');
  const now = Date.now() / 6e4, name = Object.fromEntries(D.mods.map(m => [nk(m), m])), col = Object.fromEntries(D.cols.map(c => [nk(c), c])); T = {};
  for (const [k, l] of Object.entries(M)) { const ref = refAt(l, now); if (!ref || ref.p < LO * 1.03 || ref.p > HI * 1.5) continue; const [c, m] = k.split('|'); if (name[m]) (T[c] ||= { c: col[c], m: {} }).m[m] = { name: name[m], ref }; }
  console.log('стежу: колекцій', Object.keys(T).length, '· моделей', Object.values(T).reduce((a, x) => a + Object.keys(x.m).length, 0));
}
// монохром: колір моделі збігається з кольором фону. mono.json — {колекція: {модель: [фони]}}, пораховано з картинок моделей і кольорів фонів
const MONO = JSON.parse(fs.readFileSync(new URL('../mono.json', import.meta.url), 'utf8')), MLO = 50, MHI = 500, MPER = 6; // MPER — колекцій за коло
let mt = st.mt || 0;
async function mono() {
  const cs = Object.keys(MONO), out = []; let lots = 0; if (lim === 'off') return out;
  for (let i = 0; i < (DRY ? 12 : MPER); i++) {
    if (!DRY && left() < 30e3) break;
    const c = cs[mt++ % cs.length], M1 = MONO[c], nm = Object.keys(load || {}).find(k => nk(k) === nk(c)) || c.replace(/[^A-Za-z0-9]/g, ''), names = Object.keys(M1), bds = [...new Set(Object.values(M1).flat())];
    for (const mk of ['portals', 'mrkt']) {
      const r = await gs(`search/${mk}/${encodeURIComponent(nm)}?models=${encodeURIComponent(names.join(','))}&backdrops=${encodeURIComponent(bds.join(','))}`); await sleep(pause); if (!Array.isArray(r)) continue;
      const known = st.known['mono|' + nk(c) + '|' + mk];
      for (const x of r) {
        const p = +x?.normalizedPrice, k = names.find(n => nk(n) === nk(x?.modelName)); if (!x?.slug || !(p > 0) || !k || !M1[k].some(b => nk(b) === nk(x.backdropName))) continue; lots++;
        const was = st.mono[x.slug], old = st.sent[x.slug]; st.mono[x.slug] = { t: Date.now(), p }; if (!DRY && (was ? p >= was.p * .98 : !known) || p < MLO || p > MHI || (old && p > old.p * .95)) continue; /* новий або подешевшав */ out.push({ c, x: { ...x, market: x.market || mk, p } });
      }
      st.known['mono|' + nk(c) + '|' + mk] = 1;
    }
  }
  st.mt = mt % cs.length; console.log('монохром: лотів', lots, '· нових 50–500 TON', out.length); return out;
}
let turn = 0;
// колекції, де багато моделей за 100–200 TON, — щокола; решта — по черзі, третина за коло: так удвічі менше запитів
const queue = () => { const a = Object.values(T), big = a.filter(x => Object.keys(x.m).length >= 5), rest = a.filter(x => !big.includes(x)); turn++; return [...big, ...rest.filter((x, i) => i % 3 === turn % 3)]; };
async function pass() {
  if (!LOTS) { if (!DRY) { st.msgs = await tidy(BOT_TOKEN, CHAT_ID, st.msgs); save(); } return; }
  const hits = [], t0 = Date.now(); let lots = 0, bad = 0, fresh = 0;
  for (const { c, m } of queue()) {
    if (!DRY && left() < 45e3) break; // лишаємо час перевірити знайдене
    const nm = Object.keys(load || {}).find(k => nk(k) === nk(c)) || c.replace(/[^A-Za-z0-9]/g, ''), names = Object.values(m).map(x => x.name), all = [], done = [];
    for (const mk of ['portals', 'mrkt']) { const r = await gs(`search/${mk}/${encodeURIComponent(nm)}?models=${encodeURIComponent(names.join(','))}`); await sleep(pause); if (!Array.isArray(r)) { bad++; continue; } done.push(mk); for (const x of r) if (x?.slug && +x.normalizedPrice > 0 && m[nk(x.modelName)] && !isBlack(x.backdropName)) all.push({ ...x, market: x.market || mk, p: +x.normalizedPrice }); }
    all.sort((a, b) => a.p - b.p); lots += all.length;
    for (const x of all) {
      const isNew = !st.seen[x.slug] && st.known[nk(c) + '|' + nk(x.modelName) + '|' + x.market]; // модель бачимо вперше — її лоти лише запамʼятовуємо
      st.seen[x.slug] = Date.now(); if (isNew) fresh++;
      if (x.p < LO || x.p > HI) continue; const ref = m[nk(x.modelName)].ref, same = all.filter(z => z.slug !== x.slug && nk(z.modelName) === nk(x.modelName)); if (same[0] && same[0].p < x.p) continue; // лише найдешевший лот моделі
      const h = heat(load, c, x.modelName), g = gain(x.p, ref, same[0]?.p), was = st.sent[x.slug]; if (was && x.p > was.p * .95) continue;
      const good = g >= x.p * .03, nice = !good && (isNew || DRY) && h && h.n > 0 && h.place <= 5 && x.p <= ref.p; // «цікавий» — новий лот топ-5 моделі, не дорожчий за звичайну ціну
      if (good || nice) hits.push({ c, x, ref, h, g, good });
    }
    for (const mk of done) for (const k of Object.keys(m)) st.known[nk(c) + '|' + k + '|' + mk] = 1;
  }
  for (const { c, x } of await mono()) { if (hits.some(z => z.x.slug === x.slug)) { const z = hits.find(z => z.x.slug === x.slug); z.mono = monoFit(x.p, z.ref, 1e9); continue; } const q = refAt(M[nk(c) + '|' + nk(x.modelName)], Date.now() / 6e4); // звичайна ціна моделі на будь-якому фоні
    const v = monoFit(x.p, q, lim); if (v == null) continue;
    hits.push({ c, x, ref: q, h: heat(load, c, x.modelName), g: q ? gain(x.p, q) : 0, good: false, mono: v }); }
  hits.sort((a, b) => b.good - a.good || b.g / b.x.p - a.g / a.x.p);
  console.log(`коло ${Math.round((Date.now() - t0) / 1000)} с · лотів ${lots} · нових ${fresh} · вигідних ${hits.filter(z => z.good).length} · цікавих ${hits.filter(z => !z.good).length} · без відповіді ${bad} · запитів ${asks} · «забагато запитів» ${busy}`);
  if (!DRY) st.msgs = await tidy(BOT_TOKEN, CHAT_ID, st.msgs);
  let sent = 0;
  for (const z of hits) {
    const { c, x, ref, h, good, mono } = z; console.log(good ? 'вигідний' : mono != null ? 'монохром' : 'цікавий', c, '|', x.modelName, '|', x.backdropName, '|', x.market, x.p, '→', ref?.p, `(${ref?.n} продажів)`, z.g.toFixed(1)); if (sent >= 4) { if (mono != null) delete st.mono[x.slug]; continue; } // не вмістився — надішлемо, коли знову дійде черга до колекції
   
    let more = {}; try { more = await lotInfo({ gs, sleep, load, D, late: () => !DRY && left() < -40e3 })(x); } catch (e) {}
    // без ордерів, покупок чи таких самих лотів «вигідно» — лише здогад: не надсилаємо, перевіримо на наступному колі
    if (!more.own || !more.lots || !more.orders) { console.log('  відкладено: не вдалося перевірити'); if (mono != null) delete st.mono[x.slug]; delete st.seen[x.slug]; continue; }
    const d = { c, m: x.modelName, b: x.backdropName, mk: x.market, p: x.p, ...more, ref: ref && { p: ref.p, own: ref.own ?? true, n: ref.n }, h, mono }, W = worth(d);
    st.sent[x.slug] = { t: Date.now(), p: x.p }; if (!W) { console.log('  відкинуто: заробітку не видно'); continue; } sent++;
    const l = lotLink(x), nft = 'https://t.me/nft/' + encodeURIComponent(x.slug), text = shortCard(d, W) + '\n\n' + nft; if (DRY) { console.log('— повідомлення:\n' + text); continue; }
    const kb = [[l && l !== nft && { text: 'Открыть на ' + (MKN[x.market] || 'маркете'), url: l, style: 'success' }, { text: 'Подарок', url: nft }].filter(Boolean)];
    const r = await tgSend(BOT_TOKEN, 'sendMessage', { chat_id: CHAT_ID, text, parse_mode: 'HTML', link_preview_options: { url: nft, prefer_large_media: true, show_above_text: true }, reply_markup: { inline_keyboard: kb }, ...hush() });
    console.log('надіслано', r.status, r.ok ? '' : r.json.description); if (r.ok && r.json.result?.message_id) (st.msgs ||= []).push({ id: r.json.result.message_id, t: Date.now() }); if (r.unsent) delete st.sent[x.slug]; save(); await sleep(400);
  }
  for (const o of [st.seen, st.sent, st.mono]) for (const [k, v] of Object.entries(o)) if (Date.now() - (v.t || v) > 3 * 864e5) delete o[k]; save();
}
if (DRY) { await refresh(); await pass(); } // друге коло перевірки — щоб побачити звичайну тривалість
do { await refresh(); await pass(); if (!DRY) await sleep(Math.max(0, Math.min(15000, left()))); } while (!DRY && left() > 120e3);
