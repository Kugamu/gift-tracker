// Сповіщення в Telegram від твого бота. Працює тільки якщо в Settings → Secrets репозиторію є BOT_TOKEN і CHAT_ID.
// GS_KEY (ключ Gift Satellite) — необовʼязково: без нього лише курс TON, з ним ще й дешеві лоти 50–500 TON.
import fs from 'node:fs';
import { tgSend, tidy, hush } from './tg.mjs';
import { LOTS } from './cfg.mjs';
import { card, worth, shortCard, f2 } from './card.mjs';
import { lotInfo } from './lotinfo.mjs';
import { maskRef } from './mask.mjs';
import { waves, waveText, isGo } from './wave.mjs';
import { tasteRef, niceNew } from './nice.mjs';
import { valueNew, isTop } from './value.mjs';
import { goldNames, goldLots, goldNew } from './gold.mjs';
import { nk, isBlack, heat, blackRef, heatFactors, backtest, lotLink } from './black.mjs';

const [, , DIR = 'd'] = process.argv;
const { BOT_TOKEN, CHAT_ID } = process.env, GS_KEY = LOTS || process.env.ALERT_TEST === 'true' ? process.env.GS_KEY : ''; // без лотів Satellite тут не потрібен
if (!BOT_TOKEN || !CHAT_ID) { console.log('BOT_TOKEN/CHAT_ID не задані — сповіщення вимкнені'); process.exit(0); }

const S = JSON.parse(fs.readFileSync(DIR + '/stats.json', 'utf8'));
let st = {}; try { st = JSON.parse(fs.readFileSync(DIR + '/alerts.json', 'utf8')); } catch (e) {}
st = Object.assign({ ton: 0, seen: {} }, st);
const T0 = Date.now(), now = T0, FEE = 0.02, sleep = ms => new Promise(r => setTimeout(r, ms));
// про той самий лот — удруге лише тоді, коли він подешевшав щонайменше на 5%
const again = (slug, p) => { const o = st.seen[slug]; if (o && p > o.p * .95) return false; if (process.env.DRY !== 'true') st.seen[slug] = { t: Date.now(), p }; return true; };
// info — дані для картки (card.mjs): c, ref, h, gold, test; решту (такі самі лоти, покупки, ордери, рідкість) додає lotinfo.mjs перед відправкою
const lotMsg = (info, x) => { const l = lotLink(x), nft = x.slug ? 'https://t.me/nft/' + encodeURIComponent(x.slug) : ''; return { info, x, kb: [[l && l !== nft && { text: 'Открыть на ' + (MKN[x.market] || 'маркете'), url: l }, nft && { text: 'Подарок', url: nft }].filter(Boolean)] }; };
let askLot = null; // швидка перевірка має 200 с, тож після 135-ї секунди нових запитів не робимо: сповіщення піде з тим, що вже відомо
async function lotData({ info, x }) {
  askLot ||= lotInfo({ gs, sleep, load, D: DD, late: () => Date.now() - T0 > (LIGHT ? 135e3 : 420e3) }); let more = {}; try { more = GS_KEY ? await askLot(x) : {}; } catch (e) { console.log('дані лота', x.slug, e.message); }
  return { c: x.collectionName, m: x.modelName, b: x.backdropName, mk: x.market, p: +x.normalizedPrice, ...more, ...info };
}
const msgs = [], DRY = process.env.DRY === 'true'; // DRY — лише журнал, без повідомлень
const gs = async (p, body) => { for (let i = 0; i < 2; i++) { try { const r = await fetch('https://gift-satellite.dev/api/' + p, { method: body ? 'POST' : 'GET', headers: { Authorization: 'Token ' + GS_KEY, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body && JSON.stringify(body), signal: AbortSignal.timeout(20000) }); if (r.ok) return await r.json(); if (r.status !== 429) { console.log('GS', p.split('?')[0], r.status); return null; } } catch (e) {} await sleep(2500); } return null; };
const MKN = { mrkt: 'MRKT', portals: 'Portals' };
const LIGHT = process.env.LIGHT === 'true';
const TEST = process.env.ALERT_TEST === 'true', tested = new Set(); // тест: по одному справжньому лоту з кожного маркету
if (TEST && !GS_KEY) msgs.push('Бот подключён. Буду писать, когда TON резко изменится' + (GS_KEY ? ' или появится дешёвый лот 50–500 TON.' : '. Добавь GS_KEY — буду искать и дешёвые лоты.'));

// 1) курс TON різко змінився (±3% за 3 години), не частіше ніж раз на 6 годин
if (S.ton && S.ton.d3 != null && Math.abs(S.ton.d3) >= 3 && now - st.ton > 6 * 36e5) {
  msgs.push({ html: `<b>TON: ${f2(S.ton.p)} $</b>\nЗа 3 часа: <b>${S.ton.d3 > 0 ? '+' : '−'}${f2(Math.abs(S.ton.d3))}%</b>` });
  st.ton = now;
}

// 2) чорний фон: дешевше, ніж зазвичай платять, і ажіотаж на модель середній або вищий
let load = null, hf = [], DD = null; const blackAll = []; // blackAll — усі чорні лоти запуску для «гарних»
if (GS_KEY) {
  load = await gs('filters-load');
  console.log('ажіотаж: колекцій', load ? Object.keys(load).length : 'немає даних');
  if (load) {
    const D = JSON.parse(fs.readFileSync(DIR + '/market.json', 'utf8')); DD = D; hf = heatFactors(D, S, load);
    if (DRY) console.log('перевірка прогнозу (ціна продажу / прогноз)', JSON.stringify(backtest(D, load, hf)));
    console.log('множники ажіотажу [рази від середнього, продажів, p25, медіана]', JSON.stringify(hf));
    S.hf = hf; fs.writeFileSync(DIR + '/stats.json', JSON.stringify(S)); // лише множники — для пошуку в додатку
    const tn = {}; for (const r of S.bk || []) tn[r[0]] = (tn[r[0]] || 0) + r[2];
    let cols = [...new Set((S.bk || []).filter(x => x[3] <= 800 && (x[3] >= 50 || x[3] >= 24 && x[2] >= 45) && x[0] !== 'Myth Mask').map(x => x[0]))], hit = []; if (LIGHT) cols = cols.sort((a, b) => tn[b] - tn[a]).slice(0, 25); // швидка перевірка — лише найактивніші
    let seen = 0, low = 0, extra = 0; const near = [];
    for (const c of cols) {
      const nm = Object.keys(load).find(k => nk(k) === nk(c)) || c.replace(/[^A-Za-z0-9]/g, '');
      const res = await Promise.all(['portals', 'mrkt'].map(mk => gs('search/' + mk + '/' + encodeURIComponent(nm) + '?backdrops=' + encodeURIComponent('Black,Onyx Black'))));
      for (let i = 0; i < 2; i++) if (res[i] && res[i].length >= 50) { // видача обмежена 50 найдешевшими: фон, до звичайної ціни якого вона не дійшла, питаємо окремо
        const mx = Math.max(...res[i].map(x => +x.normalizedPrice || 0));
        for (const r of S.bk.filter(r => r[0] === c && r[5] * 1.1 > mx)) { const l = await gs('search/' + ['portals', 'mrkt'][i] + '/' + encodeURIComponent(nm) + '?backdrops=' + encodeURIComponent(r[1])); extra++; await sleep(400); if (Array.isArray(l)) res[i] = [...res[i].filter(x => nk(x.backdropName) !== nk(r[1])), ...l]; }
      }
      res.forEach((l, i) => { for (const x of l || []) if (x && x.slug && +x.normalizedPrice > 0 && isBlack(x.backdropName)) { x.market ||= ['portals', 'mrkt'][i]; blackAll.push({ c, mk: x.market, x }); } });
      for (const x of res.flat()) {
        const p = x && +x.normalizedPrice; if (!(p > 0 && p <= 500) || !isBlack(x.backdropName)) continue; seen++;
        const h = heat(load, c, x.modelName); if (!h || !h.avg || h.n < h.avg) { low++; continue; } // ажіотаж нижчий за середній
        const ref = blackRef(S, hf, h, c, x.modelName, x.backdropName); if (!ref) continue;
        near.push([c, x.modelName, x.backdropName, x.market, p, Math.round(ref.p * 100) / 100, ref.own ? 'модель' : 'колекція', h.n, +h.avg.toFixed(1), p / ref.p]);
        const pr = ref.p * (1 - FEE) - p; if (pr < Math.max(1.5, p * .05)) continue;
        if (hit.some(z => z.c === c && z.x.modelName === x.modelName && z.x.backdropName === x.backdropName && z.p <= p)) continue; // однакові лоти — лише найдешевший
        hit.push({ c, x, p, ref, pr, h });
      }
      await sleep(600);
    }
    console.log('чорний фон: колекцій', cols.length, '· лотів', seen, '· дозапитів', extra, '· без ажіотажу', low, '· знайдено', hit.length);
    if (DRY) { for (const z of near.sort((x, y) => x[9] - y[9]).slice(0, 12)) console.log('близько', z.slice(0, 9).join(' | '), '×' + z[9].toFixed(2)); }
    let sent = 0;
    for (const { c, x, p, ref, pr, h } of hit.sort((a, b) => b.pr / b.p - a.pr / a.p)) {
      console.log('чорний', c, '|', x.modelName, '|', x.backdropName, '|', x.market, p, '→', ref.p, '(' + ref.n + (ref.own ? ' модель)' : ' колекція)'), 'ажіотаж', h.n, 'сер', h.avg.toFixed(1), 'місце', h.place + '/' + h.of);
      if (sent >= 5 || !again(x.slug, p)) continue; sent++;
      msgs.push(lotMsg({ c, ref: { p: ref.p, own: ref.own, n: ref.n, hot: !ref.own }, h }, x));
    }
  }
}

// 3) маски на чорному фоні: дешевші за звичайну ціну останніх 48 годин щонайменше на 3% після комісії
if (GS_KEY && S.mask) {
  const hit = []; let seen = 0;
  for (const b in S.mask) for (const mk of ['portals', 'mrkt']) {
    for (const x of await gs('search/' + mk + '/' + encodeURIComponent('Myth Mask') + '?backdrops=' + encodeURIComponent(b)) || []) {
      const p = +x.normalizedPrice; if (!(p > 0 && p <= 500) || nk(x.backdropName) !== nk(b)) continue; seen++; x.market ||= mk; if (x.slug) blackAll.push({ c: 'Myth Mask', mk, x });
      const ref = maskRef(S.mask[b], x.modelName), pr = ref.p * (1 - FEE) - p; if (DRY) hit.near = [...(hit.near || []), [pr / p, x.modelName, b, mk, p, ref.p]];
      if (pr >= Math.max(1, p * .03)) hit.push({ x, b, p, ref, pr });
    }
    await sleep(600);
  }
  console.log('маски: лотів', seen, '· недооцінених', hit.length);
  for (const z of (hit.near || []).sort((a, b) => b[0] - a[0]).slice(0, 4)) console.log('маска близько', z.slice(1).join(' | '), (z[0] * 100).toFixed(1) + '%');
  let sent = 0;
  for (const { x, b, p, ref, pr } of hit.sort((a, b) => b.pr / b.p - a.pr / a.p)) {
    console.log('маска', x.modelName, '|', b, '|', x.market, p, '→', ref.p); if (sent >= 5 || !again(x.slug, p)) continue; sent++;
    const h = heat(load, 'Myth Mask', x.modelName);
    msgs.push(lotMsg({ c: 'Myth Mask', ref: { p: ref.p, own: ref.own, n: ref.n }, h }, x));
  }
}

// 4) новий лот із золотою моделлю на чорному фоні — будь-яка колекція й ціна
if (GS_KEY && load) {
  const names = goldNames(load, (S.mods || []).map(x => x[1]).concat((S.bm || []).map(x => x[1]))); st.gold ||= {};
  for (const mk of ['portals', 'mrkt']) {
    const all = []; let ok = true;
    for (let i = 0; i < names.length; i += 40) { const part = names.slice(i, i + 40), l = await goldLots(gs, mk, part, sleep); if (l) all.push([part, l]); else ok = false; }
    const lots = all.flatMap(z => z[1]), fresh = goldNew(st.gold, mk, all.flatMap(z => z[0]), lots, now);
    console.log('золото на чорному', mk, '· моделей', names.length, '· лотів', lots.length, '· нових', fresh.length, ok ? '' : '· частина не перевірена');
    if (DRY) for (const x of lots.slice(0, 6)) console.log('  золото', x.collectionName, '|', x.modelName, '|', x.backdropName, x.normalizedPrice);
    if (TEST && lots.length) { const x = lots[0]; tested.add(mk); msgs.push(lotMsg({ test: true }, x)); }
    for (const x of fresh) {
      const p = +x.normalizedPrice, a = (S.bm || []).find(z => nk(z[0]) === nk(x.collectionName) && nk(z[1]) === nk(x.modelName) && nk(z[2]) === nk(x.backdropName)), c = (S.bk || []).find(z => nk(z[0]) === nk(x.collectionName) && nk(z[1]) === nk(x.backdropName));
      msgs.push(lotMsg({ c: c ? c[0] : x.collectionName, gold: true, ref: a ? { p: a[4], own: true, n: a[3] } : c ? { p: c[4], own: false } : null, h: heat(load, x.collectionName, x.modelName) }, x));
    }
  }
}

// 5) новий лот із цінною моделлю на чорному фоні: рейтинг Satellite середній або вищий; топ-5 моделей колекції картка позначає
if (GS_KEY && load && blackAll.length) {
  st.nice ||= {}; const v = valueNew(st.nice, blackAll, load, now, LIGHT ? 4 : 8, new Set(msgs.filter(m => m.x).map(m => m.x.slug))), ref = DD && tasteRef(DD);
  console.log('цінні моделі: нових', v.fresh.length, '· топ-5', v.fresh.filter(z => isTop(z.h)).length, '· чекають', v.left);
  for (const { c, mk, x, p, h } of v.fresh) {
    console.log('цінний', c, '|', x.modelName, '|', x.backdropName, '|', mk, p, 'місце', h.place + '/' + h.of, 'рейтинг', h.n + '/' + h.avg.toFixed(1));
    const r = ref && ref(c, x.modelName, x.backdropName); msgs.push(lotMsg({ c, ref: r ? { p: r.p, own: r.own >= 3, n: r.own } : null, h }, x));
  }
}

// 6) новий «гарний» лот на чорному фоні — за смаком користувача, навіть якщо заробітку немає (це чесно пишемо)
if (GS_KEY && load && DD && blackAll.length) {
  st.nice ||= {}; const had = Object.keys(st.nice.known || {}).length, fresh = niceNew(st.nice, blackAll, tasteRef(DD), load, now), sent = new Set(msgs.filter(m => m.x).map(m => m.x.slug));
  console.log('гарні на чорному: лотів', blackAll.length, '· відомих груп', had, '· нових гарних', fresh.length);
  for (const { c, mk, x, p, h, r } of fresh) {
    const pr = r.p * (1 - FEE) - p; console.log('гарний', c, '|', x.modelName, '|', x.backdropName, '|', mk, p, '→', r.p, 'ажіотаж', h.n + '/' + h.avg.toFixed(1));
    if (sent.has(x.slug)) continue; // про нього вже є інше повідомлення
    delete st.nice.wait?.[x.slug]; msgs.push(lotMsg({ c, ref: { p: r.p, own: r.own >= 3, n: r.own }, h }, x));
  }
}

// 7) звичайні дешеві лоти — вимкнено 19.12: оцінюючи добірку, користувач відкинув усі лоти не на чорному фоні («нічого такого немає»)
const PLAIN = false;
if (GS_KEY && PLAIN) {
  const liq = S.cols.filter(c => c.p >= 50 && c.p <= 500 && c.n24 >= 8).slice(0, 10);
  const mod = {}, mb = {}; for (const [c, m, n, md] of S.mods) if (n >= 3) mod[c + '|' + m] = md;
  for (const [c, m, b, n, md] of S.mb || []) if (n >= 3) mb[c + '|' + m + '|' + b] = md;
  // «зазвичай»: та сама модель і фон; якщо таких продажів мало — нижча з цін моделі та колекції
  // колекції з великим розкидом цін (як Mini Oscar 95–224) без точних даних по моделі+фону не беремо
  // модель+фон часто має лише 3–4 продажі, тож ціна не вища за звичайну для самої моделі
  const refOf = (c, x) => { const a = mb[c.c + '|' + x.modelName + '|' + x.backdropName], m = mod[c.c + '|' + x.modelName]; return a ? Math.min(a, m || a) : (c.lo && c.lo >= c.p * .85 ? Math.min(mod[c.c + '|' + x.modelName] || c.p, c.lo) : 0); };
  const found = [];
  let shown = !DRY;
  for (const c of liq) for (const mk of ['portals', 'mrkt']) {
    try {
      let r;
      for (const nm of [c.c, c.c.replace(/[^A-Za-z0-9]/g, '')]) { r = await fetch(`https://gift-satellite.dev/api/search/${mk}/${encodeURIComponent(nm)}`, { headers: { Authorization: 'Token ' + GS_KEY } }); if (r.ok) break; await sleep(700); }
      if (r.ok) for (const x of (await r.json()).slice(0, 15)) {
        x.market ||= mk;
        if (TEST && !tested.has(mk)) { tested.add(mk); msgs.push(lotMsg({ test: true }, x)); }
        if (!shown) { shown = true; console.log('приклад силки', x.market, lotLink(x), '| link від Satellite:', x.link || 'немає'); }
        if (isBlack(x.backdropName)) continue; // чорний фон перевіряється окремо
        const p = +x.normalizedPrice, ref = refOf(c, x), pr = ref * (1 - FEE) - p;
        if (p > 0 && ref > 0 && pr >= Math.max(2, p * .05)) found.push({ c: c.c, mo: x.modelName, bd: x.backdropName, mk, p, ref, pr, slug: x.slug, x });
      }
    } catch (e) {}
    await sleep(700);
  }
  for (const x of found) console.log('лот', x.c, '|', x.mo, '|', x.bd, '|', x.mk, x.p, '→ зазвичай', Math.round(x.ref * 100) / 100);
  for (const x of found.sort((a, b) => b.pr - a.pr).slice(0, 5)) {
    if (!again(x.slug, x.p)) continue;
    const h = heat(load, x.c, x.mo);
    msgs.push(lotMsg({ c: x.c, ref: { p: x.ref, own: false }, h }, x.x));
  }
}
// 8) колекцію почали скуповувати: продажів за годину в рази більше, ціна рушила вгору
{
  const D = DD || JSON.parse(fs.readFileSync(DIR + '/market.json', 'utf8')), end = D.s.reduce((a, x) => Math.max(a, x[0]), 0); st.wave ||= {};
  const L = now / 6e4 - end < 30 ? waves(D, st.wave) : []; console.log('сплески:', L.map(w => w.c + ' ' + w.n + ' шт, звичайно ' + w.rate.toFixed(1) + ', +' + w.up.toFixed(1) + '%').join('; ') || 'немає');
  for (const w of L.filter(isGo).slice(0, 2)) { msgs.push({ html: waveText(D, w) }); if (!DRY) st.wave[w.c] = w.t; }
  for (const [c, t] of Object.entries(st.wave)) if (end - t > 2880) delete st.wave[c];
}
for (const [k, t] of Object.entries(st.seen)) if (now - (t.t || t) > 3 * 864e5) delete st.seen[k];

// перевірка без відправки: як виглядали б справжні лоти
if (DRY) for (const { c, x } of [...new Map(blackAll.filter(z => isTop(heat(load, z.c, z.x.modelName))).map(z => [z.c, z])).values()].slice(0, 3)) { const t = tasteRef(DD)(c, x.modelName, x.backdropName); console.log('— приклад:\n' + card(await lotData(lotMsg({ c, ref: t && { p: t.p, own: t.own >= 3, n: t.own }, h: heat(load, c, x.modelName) }, x)))); }
const tg = (method, body) => tgSend(BOT_TOKEN, method, { chat_id: CHAT_ID, ...body });
// забути, що лот бачили: тоді наступна перевірка знайде його знову
const forget = slug => { delete st.seen[slug]; if (st.gold?.seen) delete st.gold.seen[slug]; if (st.nice?.seen) delete st.nice.seen[slug]; };
let held = 0, weak = 0; if (!DRY) st.msgs = await tidy(BOT_TOKEN, CHAT_ID, st.msgs);
for (const m of msgs) {
  const lot = !!m.x, d = lot ? await lotData(m) : null;
  // без ордерів, покупок чи таких самих лотів оцінка — лише здогад: не надсилаємо, перевіримо наступного разу
  if (lot && !m.info.test && !(d.own && d.lots && d.orders)) { held++; console.log('відкладено: не вдалося перевірити', m.x.slug, ['own', 'lots', 'orders'].filter(k => !d[k]).join(',')); if (!DRY) forget(m.x.slug); continue; }
  const W = lot && !m.info.test ? worth(d) : null; if (lot && !m.info.test && !W) { weak++; continue; } // заробітку не видно — чат не засмічуємо
  const text = W ? shortCard(d, W) : lot ? card(d) : m.html || m; if (W) console.log('вигідно', m.x.slug, d.p, '→', W.sell, W.order ? 'ордер' : 'продажі');
  if (W && m.kb[0][0]) m.kb[0][0].style = 'success';
  if (DRY) { console.log('— повідомлення:\n' + text); continue; }
  const extra = lot || m.html ? { parse_mode: 'HTML', ...(lot && m.kb[0].length ? { reply_markup: { inline_keyboard: m.kb } } : {}) } : {}; let r;
  // посилання t.me/nft — Telegram сам показує за ним картку подарунка
  const nft = lot && m.x.slug ? 'https://t.me/nft/' + encodeURIComponent(m.x.slug) : '';
  r = await tg('sendMessage', { text: nft ? text + '\n\n' + nft : text, link_preview_options: nft ? { url: nft, prefer_large_media: true, show_above_text: true } : { is_disabled: true }, ...hush(), ...extra });
  const j = r.json; console.log('надіслано', r.status, j.ok ? 'картка: ' + JSON.stringify(j.result?.link_preview_options || null) : j.description || '');
  if (r.ok && lot && j.result?.message_id) (st.msgs ||= []).push({ id: j.result.message_id, t: Date.now() });
  if (r.unsent && lot) forget(m.x.slug); // не дійшло — спробуємо наступного разу
  fs.writeFileSync(DIR + '/alerts.json', JSON.stringify(st)); // якщо перевірку обірве ліміт часу, надіслане не прийде вдруге
  await sleep(400);
}
console.log('сповіщень', msgs.length - held - weak, '· відкладено', held, '· без заробітку', weak);
if (!DRY) fs.writeFileSync(DIR + '/alerts.json', JSON.stringify(st));
