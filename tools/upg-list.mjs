// Списки колекцій для сторінки upg.html. r — «Улучшения», m — «Рынок»: назва й найнижча ціна за добу, спершу ті, де більший обіг.
// r: назва, ціна на Black і Onyx Black. Ті, що продаються частіше, — першими. Лише ринкові дані.
// node tools/upg-list.mjs d
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { nk } from './black.mjs';
import { plans } from './orders.mjs';
import { NEW } from './launch.mjs';
// ціна — середина з годинних мінімумів за добу (D.h: по кожному маркету кількість, сума, мінімум), тож один випадковий продаж її не зрушить
export function market(D, fresh) {
  const ks = Object.keys(D.h || {}).sort().slice(-25), L = (D.cols || []).map((c, i) => { const v = [], r = { c, p: 0, s: 0 }; for (const k of ks) { const a = D.h[k][i]; if (!a) continue; r.s += a[1] + a[4]; const m = [a[0] && a[2], a[3] && a[5]].filter(x => x > 0); if (m.length) v.push(Math.min(...m)); } if (v.length) r.p = v.sort((x, y) => x - y)[v.length >> 1]; return r; }).filter(x => x.p > 0).sort((a, b) => b.s - a.s);
  const k = nk(NEW.c), i = L.findIndex(x => nk(x.c) === k); if (fresh) L.unshift(i < 0 ? { c: NEW.c, p: 0 } : L.splice(i, 1)[0]); return L.map((x, j) => [x.c, x.p >= 100 ? Math.round(x.p) : Math.round(x.p * 10) / 10, ...(fresh && !j ? [1] : [])]);
}
export function list(D, now = Date.now()) {
  const R = {}; for (const p of Object.values(plans(D))) if (p.b && p.y >= 47) { const r = R[nk(p.c)] ||= { c: p.c, b: 0, o: 0, n: 0 }; r[/^onyx/i.test(p.b) ? 'o' : 'b'] = Math.round(p.y); r.n += p.n; } // дешевші не дають 5 TON прибутку (LOW в upg.mjs)
  const L = Object.values(R).sort((x, y) => y.n - x.n), k = nk(NEW.c), i = L.findIndex(x => nk(x.c) === k), fresh = now < NEW.till + 14 * 864e5; if (fresh) L.unshift(i < 0 ? { c: NEW.c, b: 0, o: 0 } : L.splice(i, 1)[0]);
  return { r: L.map((x, j) => [x.c, x.b, x.o, ...(fresh && !j ? [1] : [])]), m: market(D, fresh) };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) { const d = process.argv[2] || 'd', v = list(JSON.parse(fs.readFileSync(d + '/market.json', 'utf8'))); if (v.r.length > 5) fs.writeFileSync(d + '/upg.json', JSON.stringify(v)); console.log('колекцій на чорному', v.r.length, '· усього', v.m.length); }
