// Сповіщення в Telegram від твого бота. Працює тільки якщо в Settings → Secrets репозиторію є BOT_TOKEN і CHAT_ID.
// GS_KEY (ключ Gift Satellite) — необовʼязково: без нього лише курс TON, з ним ще й дешеві лоти 50–500 TON.
import fs from 'node:fs';
import { nk, isBlack, heat, blackRef } from './black.mjs';

const [, , DIR = 'd'] = process.argv;
const { BOT_TOKEN, CHAT_ID, GS_KEY } = process.env;
if (!BOT_TOKEN || !CHAT_ID) { console.log('BOT_TOKEN/CHAT_ID не задані — сповіщення вимкнені'); process.exit(0); }

const S = JSON.parse(fs.readFileSync(DIR + '/stats.json', 'utf8'));
let st = {}; try { st = JSON.parse(fs.readFileSync(DIR + '/alerts.json', 'utf8')); } catch (e) {}
st = Object.assign({ ton: 0, seen: {} }, st);
const now = Date.now(), FEE = 0.02, sleep = ms => new Promise(r => setTimeout(r, ms));
const f2 = v => (Math.round(v * 100) / 100).toLocaleString('ru-RU');
const msgs = [], DRY = process.env.DRY === 'true'; // DRY — лише журнал, без повідомлень
const gs = async p => { for (let i = 0; i < 2; i++) { try { const r = await fetch('https://gift-satellite.dev/api/' + p, { headers: { Authorization: 'Token ' + GS_KEY }, signal: AbortSignal.timeout(20000) }); if (r.ok) return await r.json(); if (r.status !== 429) { console.log('GS', p.split('?')[0], r.status); return null; } } catch (e) {} await sleep(2500); } return null; };
const MKN = { mrkt: 'MRKT', portals: 'Portals' };
if (process.env.ALERT_TEST === 'true') msgs.push('Бот подключён. Буду писать, когда TON резко изменится' + (GS_KEY ? ' или появится дешёвый лот 50–500 TON.' : '. Добавь GS_KEY — буду искать и дешёвые лоты.'));

// 1) курс TON різко змінився (±3% за 3 години), не частіше ніж раз на 6 годин
if (S.ton && S.ton.d3 != null && Math.abs(S.ton.d3) >= 3 && now - st.ton > 6 * 36e5) {
  msgs.push(`TON ${S.ton.d3 > 0 ? 'вырос' : 'упал'} на ${f2(Math.abs(S.ton.d3))}% за 3 часа — сейчас ${S.ton.p} $`);
  st.ton = now;
}

// 2) чорний фон: дешевше, ніж зазвичай платять, і ажіотаж на модель середній або вищий
let load = null;
if (GS_KEY) {
  load = await gs('filters-load');
  console.log('ажіотаж: колекцій', load ? Object.keys(load).length : 'немає даних');
  if (load) {
    const cols = [...new Set((S.bk || []).filter(x => x[3] >= 50 && x[3] <= 800).map(x => x[0]))], hit = []; let seen = 0, low = 0; const near = [];
    for (const c of cols) {
      const nm = Object.keys(load).find(k => nk(k) === nk(c)) || c.replace(/[^A-Za-z0-9]/g, '');
      const res = await Promise.all(['portals', 'mrkt'].map(mk => gs('search/' + mk + '/' + encodeURIComponent(nm) + '?backdrops=' + encodeURIComponent('Black,Onyx Black'))));
      for (const x of res.flat()) {
        const p = x && +x.normalizedPrice; if (!(p > 0 && p <= 500) || !isBlack(x.backdropName)) continue; seen++;
        const ref = blackRef(S, c, x.modelName, x.backdropName); if (!ref) continue;
        if (DRY) { const h = heat(load, c, x.modelName); if (h) near.push([c, x.modelName, x.backdropName, x.market, p, ref.p, ref.own ? 'мод' : 'кол', h.n, +h.avg.toFixed(1), p / ref.p]); }
        const pr = ref.p * (1 - FEE) - p; if (pr < Math.max(3, p * .07)) continue;
        const h = heat(load, c, x.modelName); if (!h || h.n < h.avg) { low++; continue; }
        hit.push({ c, x, p, ref, pr, h });
      }
      await sleep(600);
    }
    console.log('чорний фон: колекцій', cols.length, '· лотів', seen, '· дешеві, але без ажіотажу', low, '· знайдено', hit.length);
    if (DRY) { for (const z of near.filter(z => z[7] >= z[8]).sort((x, y) => x[9] - y[9]).slice(0, 25)) console.log('близько', z.slice(0, 9).join(' | '), '×' + z[9].toFixed(2)); }
    let sent = 0;
    for (const { c, x, p, ref, pr, h } of hit.sort((a, b) => b.pr / b.p - a.pr / a.p)) {
      console.log('чорний', c, '|', x.modelName, '|', x.backdropName, '|', x.market, p, '→', ref.p, '(' + ref.n + (ref.own ? ' модель)' : ' колекція)'), 'ажіотаж', h.n, 'сер', h.avg.toFixed(1), 'місце', h.place + '/' + h.of);
      const k = 'b' + x.slug + '@' + p; if (st.seen[k] || sent >= 5) continue; sent++; if (!DRY) st.seen[k] = now;
      msgs.push(`Чёрный фон: ${c} · ${x.modelName} · ${x.backdropName}\n${MKN[x.market] || x.market} за ${f2(p)} TON, ${ref.own ? 'такую модель на этом фоне продают по' : 'на этом фоне обычно не дешевле'} ${f2(ref.p)} (продаж: ${ref.n})\nАжиотаж: ${h.n} — в среднем по коллекции ${f2(Math.round(h.avg * 10) / 10)}, место ${h.place} из ${h.of}\nЗаработок ≈ +${f2(pr)} TON${x.link ? '\n' + x.link : ''}`);
    }
  }
}

// 3) дешеві лоти в ліквідних колекціях 50–500 TON
if (GS_KEY) {
  const liq = S.cols.filter(c => c.p >= 50 && c.p <= 500 && c.n24 >= 8).slice(0, 10);
  const mod = {}, mb = {}; for (const [c, m, n, md] of S.mods) if (n >= 3) mod[c + '|' + m] = md;
  for (const [c, m, b, n, md] of S.mb || []) if (n >= 3) mb[c + '|' + m + '|' + b] = md;
  // «зазвичай»: та сама модель і фон; якщо таких продажів мало — нижча з цін моделі та колекції
  // колекції з великим розкидом цін (як Mini Oscar 95–224) без точних даних по моделі+фону не беремо
  const refOf = (c, x) => mb[c.c + '|' + x.modelName + '|' + x.backdropName] || (c.lo && c.lo >= c.p * .85 ? Math.min(mod[c.c + '|' + x.modelName] || c.p, c.lo) : 0);
  const found = [];
  for (const c of liq) for (const mk of ['portals', 'mrkt']) {
    try {
      let r;
      for (const nm of [c.c, c.c.replace(/[^A-Za-z0-9]/g, '')]) { r = await fetch(`https://gift-satellite.dev/api/search/${mk}/${encodeURIComponent(nm)}`, { headers: { Authorization: 'Token ' + GS_KEY } }); if (r.ok) break; await sleep(700); }
      if (r.ok) for (const x of (await r.json()).slice(0, 15)) {
        if (isBlack(x.backdropName)) continue; // чорний фон перевіряється окремо
        const p = +x.normalizedPrice, ref = refOf(c, x), pr = ref * (1 - FEE) - p;
        if (p > 0 && ref > 0 && pr >= Math.max(2, p * .05)) found.push({ c: c.c, mo: x.modelName, bd: x.backdropName, mk, p, ref, pr, slug: x.slug, link: x.link });
      }
    } catch (e) {}
    await sleep(700);
  }
  for (const x of found) console.log('лот', x.c, '|', x.mo, '|', x.bd, '|', x.mk, x.p, '→ зазвичай', Math.round(x.ref * 100) / 100);
  for (const x of found.sort((a, b) => b.pr - a.pr).slice(0, 5)) {
    const k = x.slug + '@' + x.p; if (st.seen[k]) continue; st.seen[k] = now;
    const h = heat(load, x.c, x.mo);
    msgs.push(`Дешёвый лот: ${x.c} · ${x.mo}${x.bd ? ' · ' + x.bd : ''}\n${x.mk === 'mrkt' ? 'MRKT' : 'Portals'} за ${f2(x.p)} TON, обычно продают по ${f2(x.ref)}${h ? `\nАжиотаж: ${h.n}, в среднем ${f2(Math.round(h.avg * 10) / 10)}` : ''}\nЗаработок ≈ +${f2(x.pr)} TON${x.link ? '\n' + x.link : ''}`);
  }
  for (const [k, t] of Object.entries(st.seen)) if (now - t > 3 * 864e5) delete st.seen[k];
}

if (DRY && load) {
  const D = JSON.parse(fs.readFileSync(DIR + '/market.json', 'utf8')), hi = [], lo = [], med = a => a.sort((x, y) => x - y)[a.length >> 1];
  for (const x of D.s) { const b = D.bds[x[5]]; if (!isBlack(b)) continue; const r = S.bk.find(z => z[0] === D.cols[x[2]] && z[1] === b), h = heat(load, D.cols[x[2]], D.mods[x[3]]); if (r && h) (h.n >= h.avg ? hi : lo).push(x[4] / r[4]); }
  console.log('чорні продажі: ажіотаж ≥ середнього', hi.length, 'ціна ×' + med(hi)?.toFixed(2), '| нижче', lo.length, '×' + med(lo)?.toFixed(2), 'від медіани');
  { const miss = {}; let ok = 0, no = 0; const B = {};
    for (const x of D.s) { const b = D.bds[x[5]], c = D.cols[x[2]], m = D.mods[x[3]]; if (!isBlack(b)) continue; const key = Object.keys(load).find(k => nk(k) === nk(c)); if (!key) { miss['кол ' + c] = 1; continue; } const f = Object.keys(load[key].byModel || {}).some(k => nk(k) === nk(m)); f ? ok++ : (no++, miss[c + '/' + m] = 1);
      const r = S.bk.find(z => z[0] === c && z[1] === b), h = heat(load, c, m); if (r && h) { const q = h.n / h.avg, g = q === 0 ? '0' : q < .5 ? '<0.5' : q < 1 ? '<1' : q < 1.5 ? '<1.5' : q < 2 ? '<2' : '2+'; (B[g] ||= []).push(x[4] / r[4]); } }
    console.log('назви моделей: знайдено', ok, 'ні', no, Object.keys(miss).slice(0, 12).join('; '));
    for (const g in B) { const v = B[g].sort((x, y) => x - y), q = p => v[Math.floor(v.length * p)].toFixed(2); console.log('ажіотаж/середній', g, 'n', v.length, 'p10', q(.1), 'p25', q(.25), 'мед', q(.5), 'p75', q(.75)); } }
  console.log('приклад', JSON.stringify(load[Object.keys(load)[0]]).slice(0, 300));
}
for (const text of msgs) {
  if (DRY) { console.log('— повідомлення:\n' + text); continue; }
  const r = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: CHAT_ID, text, disable_web_page_preview: true }) });
  console.log('надіслано', r.status);
  await sleep(400);
}
console.log('сповіщень', msgs.length);
fs.writeFileSync(DIR + '/alerts.json', JSON.stringify(st));
