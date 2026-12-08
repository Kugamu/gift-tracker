// Збирає загальну кількість кожної колекції (друге число з «Quantity: X/Y issued» на публічних
// сторінках t.me/nft/...) і записує її в supply.json. Без жодного акаунта Telegram.
// Запускається щодня через GitHub Actions (.github/workflows/supply.yml).
import { readFile, writeFile } from 'node:fs/promises';

const OUT = new URL('../supply.json', import.meta.url);
const sleep = ms => new Promise(r => setTimeout(r, ms));

let old = {};
try { old = JSON.parse(await readFile(OUT, 'utf8')).total || {}; } catch {}

const cols = (await (await fetch('https://portal-market.com/api/collections?limit=500')).json()).collections || [];
const names = [...new Set(cols.map(c => String(c.short_name || '').toLowerCase()).filter(Boolean))];

async function total(sn) {
  for (const n of [1, 2, 3, 5, 10]) {
    for (let t = 0; t < 3; t++) {
      try {
        const r = await fetch(`https://t.me/nft/${sn}-${n}`, { headers: { 'user-agent': 'Mozilla/5.0 (gift-tracker supply bot)' } });
        const html = await r.text();
        const m = html.match(/<th>Quantity<\/th><td>([^<]*)<\/td>/i);
        if (m) {
          const p = m[1].replace(/[\s  ,.]/g, '').match(/(\d+)\/(\d+)/);
          if (p) return +p[2];
        }
        if (r.ok && /tgme_page/.test(html) && !/Quantity/i.test(html)) break; // такого номера немає — пробуємо інший
      } catch {}
      await sleep(1500 * (t + 1));
    }
  }
  return 0;
}

const res = {};
for (const sn of names) {
  const t = await total(sn);
  if (t > 0) res[sn] = t; else if (old[sn]) res[sn] = old[sn];
  await sleep(700);
}
await writeFile(OUT, JSON.stringify({ updated: new Date().toISOString(), total: res }) + '\n');
console.log(`supply.json: ${Object.keys(res).length}/${names.length} collections`);
