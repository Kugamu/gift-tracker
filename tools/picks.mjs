// Добірка для оцінки: найкращі живі лоти (чорний фон і звичайні) з номерами. Параметри зберігаються в alerts.json → picks,
// щоб на відповідях «гарний / не гарний» можна було вчитися. Запускається лише вручну: workflow → pick.
import fs from 'node:fs';
import { nk, isBlack, heat, lotLink } from './black.mjs';
const DIR = process.argv[2] || 'd', { BOT_TOKEN, CHAT_ID, GS_KEY } = process.env, DRY = process.env.DRY === 'true';
if (!GS_KEY) { console.log('немає GS_KEY'); process.exit(0); }
const D = JSON.parse(fs.readFileSync(DIR + '/market.json', 'utf8')); let st = {}; try { st = JSON.parse(fs.readFileSync(DIR + '/alerts.json', 'utf8')); } catch (e) {}
const sleep = ms => new Promise(r => setTimeout(r, ms)), r2 = v => Math.round(v * 100) / 100, f2 = v => r2(v).toLocaleString('ru-RU');
const srt = a => [...a].sort((x, y) => x - y), q = (a, p) => srt(a)[Math.floor((a.length - 1) * p)];
const gs = async p => { for (let i = 0; i < 3; i++) { try { const r = await fetch('https://gift-satellite.dev/api/' + p, { headers: { Authorization: 'Token ' + GS_KEY }, signal: AbortSignal.timeout(20000) }); if (r.ok) return await r.json(); if (r.status !== 429) return null; } catch (e) {} await sleep(2500); } return null; };
const end = D.s.reduce((a, x) => Math.max(a, x[0]), 0), days = 2, rec = D.s.filter(x => x[0] > end - days * 1440), P = a => a.map(x => x[4]);
const MAXP = +process.env.MAXP || 150;
const load = await gs('filters-load'), G = (f, l) => { const o = {}; for (const x of l) { const k = f(x); if (k != null) (o[k] ||= []).push(x); } return o; };
const blk = x => isBlack(D.bds[x[5]]);
// групи: чорний фон — колекція+фон; звичайні — колекція
const B = G(x => blk(x) ? x[2] + '|' + x[5] : null, rec), N = G(x => blk(x) ? null : x[2], rec), allM = G(x => x[2] + '|' + x[3] + '|' + (blk(x) ? x[5] : '-'), D.s);
const bl = Object.entries(B).filter(([, v]) => v.length >= 12 && q(P(v), .1) >= 24 && q(P(v), .5) <= MAXP * 1.1), bc = [...new Set(bl.sort((a, b) => b[1].length - a[1].length).map(([k]) => +k.split('|')[0]))].slice(0, 24);
const nc = Object.entries(N).filter(([, v]) => v.length >= 40 && q(P(v), .1) >= 24 && q(P(v), .1) <= MAXP).sort((a, b) => b[1].length - a[1].length).slice(0, 22).map(([k]) => +k);
const cand = [];
const take = (c, x, mk) => {
  const p = +x.normalizedPrice; if (!(p > 0 && p <= MAXP)) return; x.market ||= mk; const b = isBlack(x.backdropName), bi = D.bds.findIndex(z => nk(z) === nk(x.backdropName)), mi = D.mods.findIndex(z => nk(z) === nk(x.modelName));
  const grp = b ? B[c + '|' + bi] : N[c]; if (!grp || grp.length < 10) return; const base = b ? q(P(grp), .5) : q(P(grp), .2), own = allM[c + '|' + mi + '|' + (b ? bi : '-')] || [], om = own.length ? q(P(own), .5) : null;
  const ref = own.length >= 3 ? (b ? (om > base * 1.15 ? om : Math.min(om * 1.05, base)) : om) : base;
  cand.push({ c: D.cols[c], mo: x.modelName, bd: x.backdropName, mk, p, ref: r2(ref), own: own.length, pr: r2(ref * .98 - p), t: r2(grp.length / days), black: b ? 1 : 0, slug: x.slug, link: lotLink(x), nm: x.collectionName });
};
for (const [list, qs] of [[bc, '?backdrops=' + encodeURIComponent('Black,Onyx Black')], [nc, '']]) for (const c of list) {
  const nm = Object.keys(load || {}).find(k => nk(k) === nk(D.cols[c])) || D.cols[c];
  const r = await Promise.all(['portals', 'mrkt'].map(mk => gs('search/' + mk + '/' + encodeURIComponent(nm) + qs))); r.forEach((l, i) => (l || []).forEach(x => { if (!qs && isBlack(x.backdropName)) return; take(c, x, i ? 'mrkt' : 'portals'); })); await sleep(700);
}
// один лот на модель+фон, не більше двох на колекцію
const seen = new Set(), per = {}, uniq = a => a.sort((x, y) => y.pr / y.p - x.pr / x.p).filter(x => { const k = x.c + x.mo + x.bd; if (seen.has(k) || (per[x.c + x.black] || 0) >= 2) return false; seen.add(k); per[x.c + x.black] = (per[x.c + x.black] || 0) + 1; return true; });
const top = [...uniq(cand.filter(x => x.black)).slice(0, 12), ...uniq(cand.filter(x => !x.black)).slice(0, 12)];
for (const x of top) { // найвищий ордер саме на цей подарунок — за скільки можна віддати одразу
  const j = await gs('history/orders?collection=' + encodeURIComponent(x.nm || x.c) + '&model=' + encodeURIComponent(x.mo) + '&backdrop=' + encodeURIComponent(x.bd)); x.ord = Array.isArray(j) && j.length ? r2(Math.max(...j.map(o => +o.normalizedPrice || 0))) : null;
  const h = heat(load, x.c, x.mo); if (h) { x.heat = h.n; x.heatAvg = r2(h.avg); } await sleep(550);
}
console.log('лотів переглянуто', cand.length, '· чорний фон', bc.length, 'кол. · звичайні', nc.length, 'кол.');
const sc = x => x.pr / x.p + (x.ord ? Math.max(-.1, (x.ord * .98 - x.p) / x.p) * .5 : -.05), pick = [...top.filter(x => x.black).sort((a, b) => sc(b) - sc(a)).slice(0, 5), ...top.filter(x => !x.black).sort((a, b) => sc(b) - sc(a)).slice(0, 5)];
for (const x of top) console.log(pick.includes(x) ? '+' : ' ', x.black ? 'Ч' : 'З', x.c, '|', x.mo, '|', x.bd, '|', x.mk, x.p, '→', x.ref, '(' + x.own + ')', 'зар', x.pr, '· ордер', x.ord, '· прод/добу', x.t, '· ажіотаж', x.heat + '/' + x.heatAvg);
if (DRY) process.exit(0);
st.picks ||= []; let no = st.picks.reduce((a, x) => Math.max(a, x.no || 0), 0), sent = 0;
for (const x of pick) {
  x.no = ++no; x.at = new Date().toISOString(); const nft = 'https://t.me/nft/' + encodeURIComponent(x.slug);
  const text = `№${x.no} · ${x.c} · ${x.mo} · ${x.bd}\n${x.mk === 'mrkt' ? 'MRKT' : 'Portals'} за ${f2(x.p)} TON, обычно покупают за ${f2(x.ref)}\n${x.ord ? `Самый высокий ордер на него: ${f2(x.ord)}\n` : ''}Продаж в сутки: ${f2(x.t)}${x.heat != null ? ` · ажиотаж ${x.heat}, в среднем ${f2(x.heatAvg)}` : ''}\n${x.pr >= 0 ? 'Заработок ≈ +' : 'Сейчас ≈ −'}${f2(Math.abs(x.pr))} TON`;
  const r = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chat_id: CHAT_ID, text, link_preview_options: { url: nft, prefer_large_media: true }, reply_markup: { inline_keyboard: [[{ text: 'Открыть на ' + (x.mk === 'mrkt' ? 'MRKT' : 'Portals'), url: x.link }]] } }) });
  if (r.ok) { sent++; st.picks.push(x); } console.log('№' + x.no, r.status, x.c, x.mo, x.bd, x.p); await sleep(500);
}
st.picks = st.picks.slice(-300); fs.writeFileSync(DIR + '/alerts.json', JSON.stringify(st)); console.log('надіслано', sent);
