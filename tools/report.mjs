// Ранковий звіт: раз на день після 08:00 за Києвом надсилає дві картинки — карту і картки подарунків з флором від 40 TON.
// node tools/report.mjs d due — лише перевірка, чи пора (код 0 — пора, 1 — ні); node tools/report.mjs d — зібрати і надіслати.
// Дані: флор, кількість — публічний список колекцій Portals (1 запит) + найдешевший лот MRKT через Gift Satellite (1 запит на колекцію); кількість — supply.json.
// d/report.json: {day — коли надіслано, h: {дата: {колекція: флор}} за 7 днів}. Зміна за добу — від останнього дня до сьогодні. Цей файл читає й аппка (розділ «Карта»).
import fs from 'node:fs';
import { mapHtml, cardsHtml } from './report-html.mjs';

const DIR = process.argv[2] || 'd', MODE = process.argv[3] || '', { BOT_TOKEN, CHAT_ID, GS_KEY } = process.env;
const FORCE = process.env.REPORT_FORCE === 'true', DRY = process.env.DRY === 'true', MIN = 40, HOUR = 8;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const kyiv = (o, d = new Date()) => new Intl.DateTimeFormat('uk-UA', { timeZone: 'Europe/Kyiv', ...o }).format(d);
const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Kyiv' }).format(new Date()); // 2026-12-22
let st = {}; try { st = JSON.parse(fs.readFileSync(DIR + '/report.json', 'utf8')); } catch (e) {}

if (MODE === 'due') process.exit(FORCE || (st.day !== today && +kyiv({ hour: 'numeric', hour12: false }) % 24 >= HOUR) ? 0 : 1);
if (!DRY && (!BOT_TOKEN || !CHAT_ID)) { console.log('BOT_TOKEN/CHAT_ID не задані'); process.exit(0); }

// 1) Portals: усі колекції одним запитом
const P = (await (await fetch('https://portal-market.com/api/collections?limit=500', { signal: AbortSignal.timeout(30000) })).json()).collections || [];
const SU = JSON.parse(fs.readFileSync(new URL('../supply.json', import.meta.url), 'utf8')).total || {};
let rows = P.filter(c => !c.is_premarket && +c.floor_price > 0).map(c => ({ name: c.name, sn: c.short_name, pf: +c.floor_price, sup: SU[c.short_name] || c.supply || 0 }))
  .filter(r => r.sup > 0 && r.pf >= MIN * .7); // з запасом: на MRKT флор може бути нижчим, але не набагато

// 2) MRKT: найдешевший лот кожної кандидатки (видача відсортована від найдешевших)
const gs = async p => { for (let i = 0; i < 2; i++) { try { const r = await fetch('https://gift-satellite.dev/api/' + p, { headers: { Authorization: 'Token ' + GS_KEY }, signal: AbortSignal.timeout(20000) }); if (r.ok) return await r.json(); if (r.status !== 429) return null; } catch (e) {} await sleep(3000); } return null; };
let mk = 0, mok = 0;
for (const r of rows) {
  r.floor = r.pf;
  if (!GS_KEY) continue;
  const l = await gs('search/mrkt/' + encodeURIComponent(r.name.replace(/[^A-Za-z0-9]/g, '')));
  if (Array.isArray(l) && l.length) mok++;
  const m = Array.isArray(l) ? Math.min(...l.map(x => +x.normalizedPrice).filter(p => p > 0)) : Infinity;
  if (m < r.floor) { r.floor = m; mk++; }
  await sleep(700);
}
rows = rows.filter(r => r.floor >= MIN).sort((a, b) => b.floor - a.floor);
st.h ||= st.f && st.day ? { [st.day]: st.f } : {}; delete st.f;
const prevDay = Object.keys(st.h).filter(d => d < today).sort().pop(), prev = st.h[prevDay] || {};
for (const r of rows) { r.cap = r.floor * r.sup; const o = prev[r.sn]; r.ch = o ? (r.floor / o - 1) * 100 : null; }
console.log('колекцій від', MIN, 'TON:', rows.length, '· відповідей MRKT:', mok, '· дешевше на MRKT:', mk, '· порівнюю з:', prevDay || 'немає');
if (rows.length < 5) { console.log('замало даних — звіт не надсилаю'); process.exit(1); }

// 3) Іконки — вбудовуємо в сторінку, щоб скріншот не залежав від завантаження
for (const r of rows) {
  r.icon = '';
  for (const n of [1, 2, 3]) { try { const x = await fetch(`https://nft.fragment.com/gift/${r.sn}-${n}.small.jpg`, { signal: AbortSignal.timeout(15000) }); if (x.ok) { r.icon = 'data:image/jpeg;base64,' + Buffer.from(await x.arrayBuffer()).toString('base64'); break; } } catch (e) {} }
}

// 4) Скріншоти
const date = kyiv({ day: 'numeric', month: 'long' });
const { default: puppeteer } = await import('puppeteer-core');
const exe = process.env.CHROME || ['/usr/bin/google-chrome', '/usr/bin/chromium-browser', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(f => fs.existsSync(f));
const br = await puppeteer.launch({ executablePath: exe, headless: true, args: ['--no-sandbox'] });
const shots = [];
for (const [name, html] of [['map', mapHtml(rows, date)], ['cards', cardsHtml(rows, date)]]) {
  const pg = await br.newPage(); await pg.setViewport({ width: 1080, height: 1000 });
  await pg.setContent(html, { waitUntil: 'networkidle0', timeout: 60000 }); await pg.evaluate(() => document.fonts.ready);
  const f = `${DIR}/report-${name}.png`; await pg.screenshot({ path: f, fullPage: true }); shots.push(f); await pg.close();
}
await br.close();
console.log('картинки:', shots.join(', '));

// 5) Відправка альбомом
if (!DRY) {
  const fd = new FormData();
  fd.append('chat_id', CHAT_ID);
  fd.append('media', JSON.stringify(shots.map((f, i) => ({ type: 'photo', media: 'attach://p' + i, ...(i ? {} : { caption: `Подарунки від ${MIN} TON · ${date}` }) }))));
  shots.forEach((f, i) => fd.append('p' + i, new Blob([fs.readFileSync(f)], { type: 'image/png' }), `report-${i}.png`));
  let ok = false;
  for (let i = 0; i < 3 && !ok; i++) {
    try { const r = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMediaGroup`, { method: 'POST', body: fd }); const j = await r.json(); ok = j.ok; if (!ok) console.log('Telegram:', j.description); } catch (e) { console.log('немає звʼязку'); }
    if (!ok) await sleep(5000);
  }
  if (!ok) process.exit(1);
  console.log('звіт надіслано');
}
// зберігаємо сьогоднішні флори для завтрашнього порівняння; тест уночі не скасовує ранковий звіт
if (!DRY) {
  st.h[today] = Object.fromEntries(rows.map(r => [r.sn, +r.floor.toFixed(2)]));
  for (const d of Object.keys(st.h).sort().slice(0, -7)) delete st.h[d];
  fs.writeFileSync(DIR + '/report.json', JSON.stringify({ day: +kyiv({ hour: 'numeric', hour12: false }) % 24 >= HOUR ? today : st.day, h: st.h }));
}
