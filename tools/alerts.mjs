// Сповіщення в Telegram від твого бота. Працює тільки якщо в Settings → Secrets репозиторію є BOT_TOKEN і CHAT_ID.
// GS_KEY (ключ Gift Satellite) — необовʼязково: без нього лише курс TON, з ним ще й дешеві лоти 50–500 TON.
import fs from 'node:fs';
import { tgSend } from './tg.mjs';
import { maskRef } from './mask.mjs';
import { tasteRef, niceNew } from './nice.mjs';
import { goldNames, goldLots, goldNew } from './gold.mjs';
import { nk, isBlack, heat, blackRef, heatFactors, backtest, lotLink } from './black.mjs';

const [, , DIR = 'd'] = process.argv;
const { BOT_TOKEN, CHAT_ID, GS_KEY } = process.env;
if (!BOT_TOKEN || !CHAT_ID) { console.log('BOT_TOKEN/CHAT_ID не задані — сповіщення вимкнені'); process.exit(0); }

const S = JSON.parse(fs.readFileSync(DIR + '/stats.json', 'utf8'));
let st = {}; try { st = JSON.parse(fs.readFileSync(DIR + '/alerts.json', 'utf8')); } catch (e) {}
st = Object.assign({ ton: 0, seen: {} }, st);
const now = Date.now(), FEE = 0.02, sleep = ms => new Promise(r => setTimeout(r, ms));
const f2 = v => (Math.round(v * 100) / 100).toLocaleString('ru-RU');
// про той самий лот — удруге лише тоді, коли він подешевшав щонайменше на 5%
const again = (slug, p) => { const o = st.seen[slug]; if (o && p > o.p * .95) return false; if (process.env.DRY !== 'true') st.seen[slug] = { t: Date.now(), p }; return true; };
// текст «Вид: подарунок \n Маркет за N TON, деталі» → картка подарунка, назва й ціна жирним, під нею флор цього фону (lotSend)
const lotMsg = (text, x) => { const l = lotLink(x), nft = x.slug ? 'https://t.me/nft/' + encodeURIComponent(x.slug) : ''; return { text, x, kb: [[l && l !== nft && { text: 'Открыть на ' + (MKN[x.market] || 'маркете'), url: l }, nft && { text: 'Подарок', url: nft }].filter(Boolean)] }; };
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'), cap = s => s[0].toUpperCase() + s.slice(1), flC = {};
// два найдешевші лоти колекції на цьому фоні з обох маркетів; null — якийсь маркет не відповів, тож флор був би неточним
async function floorOf(x) {
  const c = x.collectionName, b = x.backdropName; if (!GS_KEY || !c || !b) return null; const k = nk(c) + '|' + nk(b);
  if (!(k in flC)) { const r = []; for (const mk of ['portals', 'mrkt']) { r.push(await gs('search/' + mk + '/' + encodeURIComponent(c) + '?backdrops=' + encodeURIComponent(b))); await sleep(600); }
    flC[k] = r.every(Array.isArray) ? r.flatMap((l, i) => l.filter(z => +z.normalizedPrice > 0 && nk(z.backdropName) === nk(b)).map(z => ({ slug: z.slug, p: +z.normalizedPrice, mk: i ? 'MRKT' : 'Portals' }))).sort((u, v) => u.p - v.p) : null; }
  return flC[k];
}
async function lotHtml({ text, x }) {
  const [h, pl, ...rest] = text.split('\n'), i = h.indexOf(': '), m = pl.match(/^(\S+) за (.+? TON)(?:, (.*))?$/), p = +x.normalizedPrice, F = await floorOf(x), o = F && F.find(z => z.slug !== x.slug);
  const fl = !F ? [] : !o ? ['Других лотов на этом фоне нет'] : [`<b>Флор на ${esc(x.backdropName)}${p < o.p ? ' без этого лота' : ''}: ${f2(o.p)} TON</b> · ${o.mk}`, p < o.p ? 'Этот лот самый дешёвый на этом фоне' : p === o.p ? 'Цена равна флору' : `Дороже флора на ${f2(p - o.p)} TON`];
  return [`<b>${esc(h.slice(i + 2))}</b>`, esc(h.slice(0, i)), '', `<b>Цена: ${esc(m[2])}</b> · ${m[1]}`, ...fl, '', ...(m[3] ? [esc(cap(m[3]))] : []), ...rest.map(esc)].join('\n').trim();
}
const msgs = [], DRY = process.env.DRY === 'true'; // DRY — лише журнал, без повідомлень
const gs = async p => { for (let i = 0; i < 2; i++) { try { const r = await fetch('https://gift-satellite.dev/api/' + p, { headers: { Authorization: 'Token ' + GS_KEY }, signal: AbortSignal.timeout(20000) }); if (r.ok) return await r.json(); if (r.status !== 429) { console.log('GS', p.split('?')[0], r.status); return null; } } catch (e) {} await sleep(2500); } return null; };
const MKN = { mrkt: 'MRKT', portals: 'Portals' };
const LIGHT = process.env.LIGHT === 'true';
const TEST = process.env.ALERT_TEST === 'true', tested = new Set(); // тест: по одному справжньому лоту з кожного маркету
if (TEST && !GS_KEY) msgs.push('Бот подключён. Буду писать, когда TON резко изменится' + (GS_KEY ? ' или появится дешёвый лот 50–500 TON.' : '. Добавь GS_KEY — буду искать и дешёвые лоты.'));

// 1) курс TON різко змінився (±3% за 3 години), не частіше ніж раз на 6 годин
if (S.ton && S.ton.d3 != null && Math.abs(S.ton.d3) >= 3 && now - st.ton > 6 * 36e5) {
  msgs.push(`TON ${S.ton.d3 > 0 ? 'вырос' : 'упал'} на ${f2(Math.abs(S.ton.d3))}% за 3 часа — сейчас ${S.ton.p} $`);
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
      msgs.push(lotMsg(`Чёрный фон: ${c} · ${x.modelName} · ${x.backdropName}\n${MKN[x.market] || x.market} за ${f2(p)} TON, ${ref.own ? 'такую модель на этом фоне продают по' : 'эту модель на чёрном ещё не продавали, другие — до'} ${f2(ref.p)} (продаж: ${ref.n})\nАжиотаж: ${h.n} — в среднем по коллекции ${f2(Math.round(h.avg * 10) / 10)}, место ${h.place} из ${h.of}\nЗаработок ≈ +${f2(pr)} TON`, x));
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
    msgs.push(lotMsg(`Недооценённая маска: Myth Mask · ${x.modelName} · ${b}\n${MKN[x.market]} за ${f2(p)} TON, ${ref.own ? 'эту модель на таком фоне обычно покупают за' : 'маски на таком фоне обычно покупают за'} ${f2(ref.p)} (продаж: ${ref.n})${h ? `\nАжиотаж: ${h.n}, в среднем ${f2(Math.round(h.avg * 10) / 10)}` : ''}\nЗаработок ≈ +${f2(pr)} TON`, x));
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
    if (TEST && lots.length) { const x = lots[0]; tested.add(mk); msgs.push(lotMsg(`ТЕСТ, не совет покупать: ${x.collectionName} · ${x.modelName} · ${x.backdropName}\n${MKN[mk]} за ${f2(+x.normalizedPrice)} TON`, x)); }
    for (const x of fresh) {
      const p = +x.normalizedPrice, a = (S.bm || []).find(z => nk(z[0]) === nk(x.collectionName) && nk(z[1]) === nk(x.modelName) && nk(z[2]) === nk(x.backdropName)), c = (S.bk || []).find(z => nk(z[0]) === nk(x.collectionName) && nk(z[1]) === nk(x.backdropName));
      msgs.push(lotMsg(`Новый золотой на чёрном: ${c ? c[0] : x.collectionName} · ${x.modelName} · ${x.backdropName}\n${MKN[mk]} за ${f2(p)} TON${a ? `\nТакой же покупали за ${f2(a[4])} (продаж: ${a[3]})` : c ? `\nДругие модели на этом фоне обычно покупают за ${f2(c[4])}` : ''}`, x));
    }
  }
}

// 5) новий «гарний» лот на чорному фоні — за смаком користувача, навіть якщо заробітку немає (це чесно пишемо)
if (GS_KEY && load && DD && blackAll.length) {
  st.nice ||= {}; const had = Object.keys(st.nice.known || {}).length, fresh = niceNew(st.nice, blackAll, tasteRef(DD), load, now), sent = new Set(msgs.filter(m => m.x).map(m => m.x.slug));
  console.log('гарні на чорному: лотів', blackAll.length, '· відомих груп', had, '· нових гарних', fresh.length);
  for (const { c, mk, x, p, h, r } of fresh) {
    const pr = r.p * (1 - FEE) - p; console.log('гарний', c, '|', x.modelName, '|', x.backdropName, '|', mk, p, '→', r.p, 'ажіотаж', h.n + '/' + h.avg.toFixed(1));
    if (sent.has(x.slug)) continue; // про нього вже є інше повідомлення
    msgs.push(lotMsg(`Новый хороший на чёрном: ${c} · ${x.modelName} · ${x.backdropName}\n${MKN[mk]} за ${f2(p)} TON, обычно покупают за ${f2(r.p)}\nАжиотаж: ${h.n}, в среднем ${f2(Math.round(h.avg * 10) / 10)}\n${pr >= 0 ? 'Заработок ≈ +' : 'Если продать по обычной цене: −'}${f2(Math.abs(pr))} TON`, x));
  }
}

// 6) звичайні дешеві лоти — вимкнено 19.12: оцінюючи добірку, користувач відкинув усі лоти не на чорному фоні («нічого такого немає»)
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
        if (TEST && !tested.has(mk)) { tested.add(mk); msgs.push(lotMsg(`ТЕСТ, не совет покупать: ${c.c} · ${x.modelName} · ${x.backdropName}\n${MKN[mk]} за ${f2(+x.normalizedPrice)} TON`, x)); }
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
    msgs.push(lotMsg(`Дешёвый лот: ${x.c} · ${x.mo}${x.bd ? ' · ' + x.bd : ''}\n${x.mk === 'mrkt' ? 'MRKT' : 'Portals'} за ${f2(x.p)} TON, обычно продают по ${f2(x.ref)}${h ? `\nАжиотаж: ${h.n}, в среднем ${f2(Math.round(h.avg * 10) / 10)}` : ''}\nЗаработок ≈ +${f2(x.pr)} TON`, x.x));
  }
}
for (const [k, t] of Object.entries(st.seen)) if (now - (t.t || t) > 3 * 864e5) delete st.seen[k];

const tg = (method, body) => tgSend(BOT_TOKEN, method, { chat_id: CHAT_ID, ...body });
for (const m of msgs) {
  const lot = typeof m !== 'string', text = lot ? await lotHtml(m) : m;
  if (DRY) { console.log('— повідомлення:\n' + text); continue; }
  const extra = lot ? { parse_mode: 'HTML', ...(m.kb[0].length ? { reply_markup: { inline_keyboard: m.kb } } : {}) } : {}; let r;
  // посилання t.me/nft — Telegram сам показує за ним картку подарунка
  const nft = lot && m.x.slug ? 'https://t.me/nft/' + encodeURIComponent(m.x.slug) : '';
  r = await tg('sendMessage', { text: nft ? text + '\n\n' + nft : text, link_preview_options: nft ? { url: nft, prefer_large_media: true, show_above_text: true } : { is_disabled: true }, ...extra });
  const j = r.json; console.log('надіслано', r.status, j.ok ? 'картка: ' + JSON.stringify(j.result?.link_preview_options || null) : j.description || '');
  if (r.unsent && lot) { delete st.seen[m.x.slug]; if (st.gold?.seen) delete st.gold.seen[m.x.slug]; if (st.nice?.seen) delete st.nice.seen[m.x.slug]; } // не дійшло — спробуємо наступного разу
  await sleep(400);
}
console.log('сповіщень', msgs.length);
fs.writeFileSync(DIR + '/alerts.json', JSON.stringify(st));
