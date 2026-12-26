// Список колекцій для сторінки upg.html: назва, ціна на Black і Onyx Black. Ті, що продаються частіше, — першими. Лише ринкові дані.
// node tools/upg-list.mjs d
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { nk } from './black.mjs';
import { plans } from './orders.mjs';
import { NEW } from './launch.mjs';
export function list(D, now = Date.now()) {
  const R = {}; for (const p of Object.values(plans(D))) if (p.b && p.y >= 47) { const r = R[nk(p.c)] ||= { c: p.c, b: 0, o: 0, n: 0 }; r[/^onyx/i.test(p.b) ? 'o' : 'b'] = Math.round(p.y); r.n += p.n; } // дешевші не дають 5 TON прибутку (LOW в upg.mjs)
  const L = Object.values(R).sort((x, y) => y.n - x.n), k = nk(NEW.c), i = L.findIndex(x => nk(x.c) === k), fresh = now < NEW.till + 14 * 864e5; if (fresh) L.unshift(i < 0 ? { c: NEW.c, b: 0, o: 0 } : L.splice(i, 1)[0]);
  return { r: L.map((x, j) => [x.c, x.b, x.o, ...(fresh && !j ? [1] : [])]) };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) { const d = process.argv[2] || 'd', v = list(JSON.parse(fs.readFileSync(d + '/market.json', 'utf8'))); if (v.r.length > 5) fs.writeFileSync(d + '/upg.json', JSON.stringify(v)); console.log('колекцій на чорному', v.r.length); }
