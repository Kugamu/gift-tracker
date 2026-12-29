// Збирач ринку: раз на годину читає публічні канали продажів MRKT і Portals та курс TON.
// Зберігає: продажі 20–1000 TON за 7 днів (детально), погодинні підсумки всіх колекцій за 7 днів, курс TON за 14 днів.
import fs from 'node:fs';
import { learnAll } from './learn.mjs';
import { blackStats } from './black.mjs';
import { maskStats } from './mask.mjs';

const FILE = process.argv[2] || 'market.json';
const CH = { m: 'mrktnotification', p: 'portals_notifications' };
const KEEP_DAYS = 7, RAW_MIN = 20, RAW_MAX = 1000, MAX_PAGES = +process.env.PAGES || 2000, FIRST_PAGES = 150, PAR = +process.env.PAR || 4;
const SINCE = process.env.SINCE || ''; // разове докачування історії: SINCE=2026-12-16T00:00 (файл має бути порожній)
const sleep = ms => new Promise(r => setTimeout(r, ms));

let D = {};
if (fs.existsSync(FILE)) D = JSON.parse(fs.readFileSync(FILE, 'utf8')); // зіпсований файл — помилка, а не порожня історія
D = Object.assign({ v: 1, last: {}, cols: [], mods: [], bds: [], s: [], h: {}, ton: [] }, D);
const ci = name => { let i = D.cols.indexOf(name); if (i < 0) { D.cols.push(name); i = D.cols.length - 1; } return i; };
const bi = name => { let i = D.bds.indexOf(name); if (i < 0) { D.bds.push(name); i = D.bds.length - 1; } return i; };
const mi = name => { let i = D.mods.indexOf(name); if (i < 0) { D.mods.push(name); i = D.mods.length - 1; } return i; };

const strip = s => s.replace(/<br\/?>/g, '\n').replace(/<[^>]+>/g, '').replace(/&#33;/g, '!').replace(/&amp;/g, '&')
  .replace(/&quot;/g, '"').replace(/&#036;/g, '$').replace(/&#39;/g, "'");
const parsePage = h => [...h.matchAll(/data-post="[^\/]+\/(\d+)"[\s\S]*?tgme_widget_message_text[^>]*>([\s\S]*?)<\/div>[\s\S]*?datetime="([^"]+)"/g)]
  .map(x => ({ id: +x[1], t: Buffer.from(x[3]).toString(), s: Buffer.from(strip(x[2])).toString() })); // копії, щоб не тримати в пам’яті всю сторінку
const parseSale = s => {
  if (/pinned «/.test(s)) return null; // закріплення дорогої покупки — це не другий продаж
  const nm = s.match(/Gift Sold\s*\n*\s*([^\n#]+?)\s*#(\d+)/), pr = s.match(/Price:\s*([\d.,]+)/);
  if (!nm || !pr) return null;
  const mo = s.match(/Model:\s*([^(\n]+?)\s*\(/), bd = s.match(/Backdrop:\s*([^(\n]+?)\s*\(/);
  return { c: nm[1].trim(), n: +nm[2], mo: mo ? mo[1].trim() : '', bd: bd ? bd[1].trim() : '', p: +pr[1].replace(',', '') };
};

// сторінка каналу; null — не вдалося завантажити (це не те саме, що «порожньо»)
async function page(ch, before) {
  for (let a = 0; a < 4; a++) {
    try {
      const r = await fetch('https://t.me/s/' + ch + (before ? '?before=' + before : ''), { headers: { 'User-Agent': 'Mozilla/5.0 (market-stats)' }, signal: AbortSignal.timeout(20000) });
      if (r.ok) return parsePage(await r.text());
    } catch (e) {}
    await sleep(2000 * (a + 1));
  }
  return null;
}

// Усі нові повідомлення без пропусків. Одна сторінка = до 20 id перед before, тож діапазон ріжемо по 20.
// Якщо сторінка не завантажилась — беремо лише те, що старше за неї; решту добере наступний запуск.
async function fresh(ch, lastId) {
  const top = await page(ch); if (!top || !top.length) return [];
  const out = new Map(top.map(x => [x.id, x])), hi = Math.max(...top.map(x => x.id)) + 1;
  let from = lastId ? lastId + 1 : hi - FIRST_PAGES * 20, bad = Infinity, to = hi;
  const run = async list => { let i = 0; await Promise.all(Array.from({ length: PAR }, async () => { while (i < list.length) { const b = list[i++], m = await page(ch, b); if (!m) bad = Math.min(bad, b - 20); else m.forEach(x => out.set(x.id, x)); await sleep(150); } })); };
  if (!lastId && SINCE) { // назад порціями, доки не дійдемо до потрібного часу
    for (let b = hi; ;) { const l = []; for (let i = 0; i < 100; i++, b -= 20) l.push(b); await run(l); const old = [...out.values()].reduce((a, x) => x.id < a.id ? x : a); console.log(ch, out.size, old.t); if (old.t < SINCE || b < 20) break; }
    from = 0;
  } else {
    if (to - from > MAX_PAGES * 20) to = from + MAX_PAGES * 20; // дуже велика перерва: спершу старіше
    const l = []; for (let b = to; b > from; b -= 20) l.push(b); await run(l);
  }
  if (bad < Infinity) console.log(ch, 'не завантажилась сторінка біля', bad, '— решту доберу наступного разу');
  return [...out.values()].filter(x => x.id >= from && x.id < to && x.id < bad && (!SINCE || lastId || x.t >= SINCE)).sort((a, b) => a.id - b.id);
}

const now = Date.now(), cut = Math.floor((now - KEEP_DAYS * 864e5) / 6e4);
let added = 0, fake = 0;
const got = Object.fromEntries(await Promise.all(Object.entries(CH).map(async ([k, ch]) => [k, await fresh(ch, D.last[k] || 0)]))); // обидва канали одночасно
for (const [k, ch] of Object.entries(CH)) {
  const msgs = got[k], bought = new Map(); // на Portals перекидають гроші: купують подарунок по 10 TON і за хвилину «продають» його ж по 250 (29.12: 43 рази за добу на 12 тисяч TON). Це не ціна, тож другий такий продаж не рахуємо. На MRKT такого немає, там це справжній вдалий перепродаж
  for (const x of msgs) {
    const s = parseSale(x.s); if (!s || !(s.p > 0)) continue;
    const tm = Math.floor(new Date(x.t).getTime() / 6e4), id = s.c + '#' + s.n, was = bought.get(id); bought.set(id, [tm, s.p]); if (k === 'p' && was && tm - was[0] <= 10 && s.p >= 8 * was[1]) { fake++; continue; }
    const c = ci(s.c), hk = x.t.slice(0, 13);
    const hh = D.h[hk] || (D.h[hk] = {}), a = hh[c] || (hh[c] = [0, 0, 0, 0, 0, 0]), o = k === 'm' ? 0 : 3;
    a[o]++; a[o + 1] = +(a[o + 1] + s.p).toFixed(2); a[o + 2] = a[o + 2] ? Math.min(a[o + 2], s.p) : s.p;
    if (s.p >= RAW_MIN && s.p <= RAW_MAX) { D.s.push([tm, k === 'm' ? 0 : 1, c, mi(s.mo), s.p, bi(s.bd)]); added++; }
  }
  if (msgs.length) D.last[k] = msgs[msgs.length - 1].id;
  console.log(ch, 'нових повідомлень', msgs.length);
}

// курс TON: останні ~60 повідомлень, середнє за годину
{
  // ~1 повідомлення на хвилину: 20 на сторінку, тож беремо по одній сторінці на кожну пропущену годину
  const m1 = await page('tonusdprices') || [], m = [...m1], lastT = D.ton.length ? D.ton[D.ton.length - 1][0] : (SINCE || '').slice(0, 13);
  if (m1.length) { const gap = lastT ? Math.ceil((now - new Date(lastT + ':00:00Z')) / 36e5) : 1; for (let i = 1, b = Math.min(...m1.map(x => x.id)); i <= Math.min(80, gap); i++, b -= 60) { m.push(...(await page('tonusdprices', b) || [])); await sleep(150); } }
  const by = {};
  for (const x of m) { const p = +(x.s.match(/([\d.]+)\s*\$/) || [])[1]; if (p > 0) (by[x.t.slice(0, 13)] = by[x.t.slice(0, 13)] || []).push(p); }
  for (const [hk, v] of Object.entries(by)) {
    const avg = +(v.reduce((a, b) => a + b, 0) / v.length).toFixed(4), i = D.ton.findIndex(z => z[0] === hk);
    if (i >= 0) D.ton[i][1] = avg; else D.ton.push([hk, avg]);
  }
  D.ton.sort((a, b) => a[0] < b[0] ? -1 : 1);
  const tcut = new Date(now - 14 * 864e5).toISOString().slice(0, 13);
  D.ton = D.ton.filter(z => z[0] >= tcut);
}

// чистка старого
D.s = D.s.filter(x => x[0] >= cut);
const hcut = new Date(now - KEEP_DAYS * 864e5).toISOString().slice(0, 13);
for (const hk of Object.keys(D.h)) if (hk < hcut) delete D.h[hk];
D.upd = new Date(now).toISOString();
fs.writeFileSync(FILE, JSON.stringify(D));
console.log('додано детальних продажів', added, '· перекидань грошей пропущено', fake, '· всього', D.s.length, '· годин', Object.keys(D.h).length, '· розмір', (fs.statSync(FILE).size / 1024).toFixed(0), 'КБ');

// ---------- аналітика для додатку: stats.json поруч ----------
{
  const med = a => { a = a.slice().sort((x, y) => x - y); return a.length ? a[(a.length - 1) >> 1] : null; }; // з двох середніх — нижча, щоб не завищувати ціну
  const pct = (a, q) => { a = a.slice().sort((x, y) => x - y); return a.length ? a[Math.min(a.length - 1, Math.floor(a.length * q))] : null; };
  const r2 = v => v == null ? null : Math.round(v * 100) / 100;
  const hk = t => new Date(t).toISOString().slice(0, 13);
  const H24 = hk(now - 24 * 36e5), H48 = hk(now - 48 * 36e5);
  // погодинні підсумки: всі ціни
  const agg = {};
  for (const [h, row] of Object.entries(D.h)) for (const [c, a] of Object.entries(row)) {
    const o = agg[c] || (agg[c] = { n24: 0, s24: 0, nm: 0, sm: 0, np: 0, sp: 0, mn: 0, nP: 0, sP: 0, n7: 0 });
    const n = a[0] + a[3], s = a[1] + a[4]; o.n7 += n;
    if (h >= H24) { o.n24 += n; o.s24 += s; o.nm += a[0]; o.sm += a[1]; o.np += a[3]; o.sp += a[4]; const mn = Math.min(a[2] || 1e9, a[5] || 1e9); o.mn = o.mn ? Math.min(o.mn, mn) : mn; }
    else if (h >= H48) { o.nP += n; o.sP += s; }
  }
  const t24 = Math.floor((now - 24 * 36e5) / 6e4), t48 = Math.floor((now - 48 * 36e5) / 6e4);
  const raw = {}; for (const x of D.s) (raw[x[2]] || (raw[x[2]] = [])).push(x);
  const cols = [];
  for (const [ci_, o] of Object.entries(agg)) {
    if (!o.n24) continue;
    const r = raw[ci_] || [], a24 = r.filter(x => x[0] >= t24).map(x => x[4]), a48 = r.filter(x => x[0] >= t48 && x[0] < t24).map(x => x[4]);
    // детальні продажі є лише для 20–1000 TON: медіану беремо з них, тільки якщо це більшість продажів колекції
    const ok = a24.length >= 3 && a24.length >= o.n24 * .6, okP = a48.length >= 3 && a48.length >= o.nP * .6;
    const m24 = ok ? med(a24) : o.s24 / o.n24, mP = okP ? med(a48) : (o.nP ? o.sP / o.nP : null);
    cols.push({ c: D.cols[ci_], n24: o.n24, n7: o.n7, p: r2(m24), lo: r2(ok && a24.length >= 5 ? pct(a24, .2) : null), mn: r2(o.mn),
      m: o.nm ? r2(o.sm / o.nm) : null, pt: o.np ? r2(o.sp / o.np) : null, tr: mP && (a24.length >= 5 || o.n24 >= 5) && (a48.length >= 5 || o.nP >= 5) ? Math.round((m24 / mP - 1) * 1000) / 10 : null });
  }
  cols.sort((a, b) => b.n24 - a.n24);
  // моделі за 7 днів
  const mods = {};
  for (const x of D.s) { const k = x[2] + '|' + x[3]; (mods[k] || (mods[k] = [])).push(x); }
  const M = [];
  for (const [k, v] of Object.entries(mods)) {
    if (v.length < 3) continue; const [c, m] = k.split('|').map(Number), p = v.map(x => x[4]), last = v.reduce((a, x) => x[0] > a[0] ? x : a);
    M.push([D.cols[c], D.mods[m], v.length, r2(med(p)), r2(Math.min(...p)), r2(last[4])]);
  }
  // модель + фон за 7 днів (фон сильно впливає на ціну)
  const mb = {};
  for (const x of D.s) if (x[5] != null) { const k = x[2] + '|' + x[3] + '|' + x[5]; (mb[k] || (mb[k] = [])).push(x[4]); }
  const MB = [];
  for (const [k, p] of Object.entries(mb)) if (p.length >= 3) { const [c, m, b] = k.split('|').map(Number); MB.push([D.cols[c], D.mods[m], D.bds[b], p.length, r2(med(p))]); }
  // активність по годинах (UTC) за 7 днів
  const hrs = Array(24).fill(0); for (const [h, row] of Object.entries(D.h)) for (const a of Object.values(row)) hrs[+h.slice(11, 13)] += a[0] + a[3];
  const T = D.ton, tl = T.length ? T[T.length - 1][1] : null, tAt = h => { const f = T.filter(z => z[0] <= h); return f.length ? f[f.length - 1][1] : null; };
  const t24v = tAt(H24), t3 = tAt(hk(now - 3 * 36e5));
  const S = { upd: D.upd, hours: Object.keys(D.h).length, ton: { p: tl, d24: tl && t24v ? Math.round((tl / t24v - 1) * 1000) / 10 : null, d3: tl && t3 ? Math.round((tl / t3 - 1) * 1000) / 10 : null, s: T.slice(-48).map(z => z[1]) },
    hrs, cols, mods: M, mb: MB, ...blackStats(D) };
  try { S.mask = maskStats(D); console.log('маски', Object.entries(S.mask).map(([b, v]) => b + ' ' + v.md + ' ' + JSON.stringify(v.ord)).join(' | ')); } catch (e) { console.log('маски: помилка', e.message); }
  try { S.learn = learnAll(D); console.log('навчання', JSON.stringify(S.learn.gates), '· порад', S.learn.tips.length); } catch (e) { console.log('навчання не вдалося', e.message); }
  const SF = FILE.replace(/[^\/\\]*$/, '') + 'stats.json';
  fs.writeFileSync(SF, JSON.stringify(S));
  console.log('stats.json', (fs.statSync(SF).size / 1024).toFixed(0), 'КБ · колекцій', cols.length, '· моделей', M.length);
}
