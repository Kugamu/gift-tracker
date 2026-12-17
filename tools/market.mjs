// Збирач ринку: раз на годину читає публічні канали продажів MRKT і Portals та курс TON.
// Зберігає: продажі 20–1000 TON за 7 днів (детально), погодинні підсумки всіх колекцій за 7 днів, курс TON за 14 днів.
import fs from 'node:fs';

const FILE = process.argv[2] || 'market.json';
const CH = { m: 'mrktnotification', p: 'portals_notifications' };
const KEEP_DAYS = 7, RAW_MIN = 20, RAW_MAX = 1000, MAX_PAGES = +process.env.PAGES || 150;
const sleep = ms => new Promise(r => setTimeout(r, ms));

let D = {};
try { D = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch (e) {}
D = Object.assign({ v: 1, last: {}, cols: [], mods: [], s: [], h: {}, ton: [] }, D);
const ci = name => { let i = D.cols.indexOf(name); if (i < 0) { D.cols.push(name); i = D.cols.length - 1; } return i; };
const mi = name => { let i = D.mods.indexOf(name); if (i < 0) { D.mods.push(name); i = D.mods.length - 1; } return i; };

const strip = s => s.replace(/<br\/?>/g, '\n').replace(/<[^>]+>/g, '').replace(/&#33;/g, '!').replace(/&amp;/g, '&')
  .replace(/&quot;/g, '"').replace(/&#036;/g, '$').replace(/&#39;/g, "'");
const parsePage = h => [...h.matchAll(/data-post="[^\/]+\/(\d+)"[\s\S]*?tgme_widget_message_text[^>]*>([\s\S]*?)<\/div>[\s\S]*?datetime="([^"]+)"/g)]
  .map(x => ({ id: +x[1], t: x[3], s: strip(x[2]) }));
const parseSale = s => {
  const nm = s.match(/Gift Sold\s*\n*\s*([^\n#]+?)\s*#(\d+)/), pr = s.match(/Price:\s*([\d.,]+)/);
  if (!nm || !pr) return null;
  const mo = s.match(/Model:\s*([^(\n]+?)\s*\(/);
  return { c: nm[1].trim(), mo: mo ? mo[1].trim() : '', p: +pr[1].replace(',', '') };
};

async function page(ch, before) {
  for (let a = 0; a < 3; a++) {
    try {
      const r = await fetch('https://t.me/s/' + ch + (before ? '?before=' + before : ''), { headers: { 'User-Agent': 'Mozilla/5.0 (market-stats)' } });
      if (r.ok) return parsePage(await r.text());
    } catch (e) {}
    await sleep(3000);
  }
  return [];
}

// нові повідомлення каналу — від найновіших назад до останнього збереженого id
async function fresh(ch, lastId) {
  const out = new Map(); let before = '';
  for (let i = 0; i < MAX_PAGES; i++) {
    const m = await page(ch, before); if (!m.length) break;
    let done = false;
    for (const x of m) { if (lastId && x.id <= lastId) done = true; else out.set(x.id, x); }
    before = Math.min(...m.map(x => x.id));
    if (done) break;
    await sleep(400);
  }
  return [...out.values()].sort((a, b) => a.id - b.id);
}

const now = Date.now(), cut = Math.floor((now - KEEP_DAYS * 864e5) / 6e4);
let added = 0;
for (const [k, ch] of Object.entries(CH)) {
  const msgs = await fresh(ch, D.last[k] || 0);
  for (const x of msgs) {
    const s = parseSale(x.s); if (!s || !(s.p > 0)) continue;
    const tm = Math.floor(new Date(x.t).getTime() / 6e4), c = ci(s.c), hk = x.t.slice(0, 13);
    const hh = D.h[hk] || (D.h[hk] = {}), a = hh[c] || (hh[c] = [0, 0, 0, 0, 0, 0]), o = k === 'm' ? 0 : 3;
    a[o]++; a[o + 1] = +(a[o + 1] + s.p).toFixed(2); a[o + 2] = a[o + 2] ? Math.min(a[o + 2], s.p) : s.p;
    if (s.p >= RAW_MIN && s.p <= RAW_MAX) { D.s.push([tm, k === 'm' ? 0 : 1, c, mi(s.mo), s.p]); added++; }
  }
  if (msgs.length) D.last[k] = msgs[msgs.length - 1].id;
  console.log(ch, 'нових повідомлень', msgs.length);
}

// курс TON: останні ~60 повідомлень, середнє за годину
{
  const m1 = await page('tonusdprices'), m = m1.length ? [...m1, ...await page('tonusdprices', Math.min(...m1.map(x => x.id)))] : [];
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
console.log('додано детальних продажів', added, '· всього', D.s.length, '· годин', Object.keys(D.h).length, '· розмір', (fs.statSync(FILE).size / 1024).toFixed(0), 'КБ');
