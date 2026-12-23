// Сітка ринку: один рядок на колекцію. node tools/grid.mjs d/market.json d2/whales.json d2/grid.json
import fs from 'node:fs';
import { nk, isBlack } from './black.mjs';
const [, , MF, WF, OUT] = process.argv, D = JSON.parse(fs.readFileSync(MF, 'utf8')); let W = { s: [] }; try { W = JSON.parse(fs.readFileSync(WF, 'utf8')); } catch (e) {}
const q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor((s.length - 1) * p)]; }, r1 = v => v == null ? null : Math.round(v * 10) / 10;
const end = D.s.reduce((a, x) => Math.max(a, x[0]), 0), by = {}, wh = {};
for (const x of D.s) if (!isBlack(D.bds[x[5]])) (by[x[2]] ||= []).push(x);
for (const x of W.s) if (x[1] > end - 1440) (wh[nk(x[2])] ||= []).push(x);
const rows = [];
for (const [c, a] of Object.entries(by)) {
  const w = (f, t, m) => a.filter(x => x[0] > end - f * 60 && x[0] <= end - t * 60 && (m == null || x[1] === m)).map(x => x[4]);
  // ціна — нижня чверть продажів за 6 годин; мало продажів — за 24 години
  const n6 = w(6, 0), day = w(24, 0), now = n6.length >= 6 ? n6 : day; if (now.length < 6 || day.length < 15) continue;
  if (q(a.map(x => x[4]), .02) < 21) continue; // історія є лише від 20 TON: у дешевших колекцій ціна вийшла б завищена
  const p = q(now, .25), ch = (f, t) => { const o = w(f, t); return o.length >= 6 ? r1((p / q(o, .25) - 1) * 100) : null; };
  const m = w(24, 0, 0), o = w(24, 0, 1), week = w(168, 24), k = wh[nk(D.cols[c])] || [];
  const line = []; for (let i = 13; i >= 0; i--) { const v = w((i + 1) * 12, i * 12); line.push(v.length >= 3 ? r1(q(v, .25)) : line.at(-1) ?? null); }
  rows.push({ c: D.cols[c], p: r1(p), d1: ch(30, 24), d7: ch(168, 144), n: day.length, x: r1(day.length / (week.length / 6 || day.length)), m: m.length >= 6 ? r1(q(m, .25)) : null, o: o.length >= 6 ? r1(q(o, .25)) : null,
    k: k.length, kt: k.filter(z => !/^(MRKT|Portals)/.test(z[7])).length, kw: k.filter(z => z[9]).length, kp: k.filter(z => z[9] && z[8] > z[9]).length, line });
}
rows.sort((a, b) => b.p - a.p); fs.writeFileSync(OUT, JSON.stringify({ t: end, rows })); console.log('сітка: колекцій', rows.length);
