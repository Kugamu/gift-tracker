// Картинки ранкового звіту (як пост у канал): HTML, який фотографує headless Chrome.
// rows: [{name, icon, floor, ch, sup, cap}] — ch: зміна флору за добу у %, або null; icon — data:-адреса або ''
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const sp = n => Math.round(n).toLocaleString('uk-UA').replace(/\s/g, '\u202f');
const fl = v => v >= 1000 ? sp(v) : v >= 100 ? v.toFixed(0) : v.toFixed(1);
const big = v => v >= 1e6 ? (v / 1e6).toFixed(1) + 'M' : (v / 1e3).toFixed(0) + 'K';
const pct = c => c == null ? '' : Math.abs(c) < .05 ? '0%' : (c > 0 ? '+' : '−') + Math.abs(c).toFixed(1) + '%';
const cls = c => c == null || Math.abs(c) < .05 ? 'z' : c > 0 ? 'up' : 'dn';
const TON = s => `<svg viewBox="0 0 56 56" width="${s}" height="${s}" style="flex:none"><circle cx="28" cy="28" r="28" fill="#2ea6ff"/><path d="M37.6 15.6H18.4c-3.5 0-5.7 3.8-4 6.9l11.8 20.5c.8 1.3 2.7 1.3 3.5 0l11.8-20.5c1.8-3.1-.4-6.9-3.9-6.9zM26.3 36.8l-2.6-5-6.2-11.1c-.4-.7.1-1.6.9-1.6h7.9v17.7zm12.2-16.1-6.2 11.1-2.6 5V19.1h7.9c.8 0 1.3.9.9 1.6z" fill="#fff"/></svg>`;
const HEAD = `<!doctype html><html lang="uk"><head><meta charset="utf-8"><link href="https://fonts.googleapis.com/css2?family=Manrope:wght@500;600;700;800&family=Unbounded:wght@700;800&display=block" rel="stylesheet"><style>
*{box-sizing:border-box;margin:0}body{width:1080px;background:#090c16;color:#fff;font-family:Manrope,sans-serif;font-variant-numeric:tabular-nums}
.t{display:flex;align-items:center;justify-content:space-between;margin:0 4px 28px}h1{font:800 44px Unbounded;display:flex;gap:14px;align-items:center;letter-spacing:-.01em}
.d{font-size:26px;color:#8a93b8;font-weight:600}.up{color:#34d399}.dn{color:#fb7185}.z{color:#8a93b8}`;

// Картки: сітка 4 колонки, відсортовано за флором
export function cardsHtml(rows, date) {
  return `${HEAD}
.w{padding:44px 36px 40px;background:radial-gradient(900px 400px at 50% -10%,rgba(46,166,255,.26),transparent 70%),#090c16}
.g{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}
.c{background:linear-gradient(160deg,rgba(255,255,255,.09),rgba(255,255,255,.03));border:1px solid rgba(255,255,255,.07);border-radius:22px;padding:14px;display:flex;gap:12px;align-items:center}
.c img,.c .ph{width:62px;height:62px;border-radius:16px;flex:none;background:rgba(255,255,255,.06)}.c>div{min-width:0}
.n{font-size:19px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#cfd5f0}
.f{font-size:28px;font-weight:800;display:flex;align-items:baseline;gap:7px}.f i{font-style:normal;font-size:16px;font-weight:700}
.m{font-size:15px;color:#7b84a8;font-weight:600;margin-top:2px;white-space:nowrap}
</style></head><body><div class="w"><div class="t"><h1>${TON(46)} Флори від 40</h1><div class="d">${esc(date)}</div></div><div class="g">
${rows.map(r => `<div class="c">${r.icon ? `<img src="${r.icon}">` : '<div class="ph"></div>'}<div><div class="n">${esc(r.name)}</div><div class="f">${fl(r.floor)}<i class="${cls(r.ch)}">${pct(r.ch)}</i></div><div class="m">кап ${big(r.cap)} · ${sp(r.sup)} шт</div></div></div>`).join('')}
</div></div></body></html>`;
}

// Карта: площа ~ капіталізація, колір — зміна флору за добу
function squarify(items, x, y, w, h, out) {
  if (!items.length) return;
  const tot = items.reduce((a, b) => a + b.v, 0);
  if (items.length === 1) return void out.push({ ...items[0], x, y, w, h });
  const short = Math.min(w, h), area = v => v * w * h / tot;
  const worst = row => { const S = row.reduce((a, b) => a + area(b.v), 0), mx = Math.max(...row.map(r => area(r.v))), mn = Math.min(...row.map(r => area(r.v))); return Math.max(short * short * mx / (S * S), S * S / (short * short * mn)); };
  let row = [items[0]], i = 1;
  while (i < items.length && worst([...row, items[i]]) <= worst(row)) row.push(items[i++]);
  const rs = row.reduce((a, b) => a + b.v, 0), frac = rs / tot;
  if (w >= h) { const rw = w * frac; let yy = y; for (const r of row) { const rh = h * r.v / rs; out.push({ ...r, x, y: yy, w: rw, h: rh }); yy += rh; } squarify(items.slice(i), x + rw, y, w - rw, h, out); }
  else { const rh = h * frac; let xx = x; for (const r of row) { const rw = w * r.v / rs; out.push({ ...r, x: xx, y, w: rw, h: rh }); xx += rw; } squarify(items.slice(i), x, y + rh, w, h - rh, out); }
}
const tint = c => {
  if (c == null || Math.abs(c) < .05) return ['#262c40', '#1d2233'];
  const k = Math.sqrt(Math.min(1, Math.abs(c) / 6)), L = 20 + 17 * k;
  return c > 0 ? [`hsl(152 58% ${L + 5}%)`, `hsl(156 62% ${L - 3}%)`] : [`hsl(350 62% ${L + 6}%)`, `hsl(346 60% ${L - 2}%)`];
};
export function mapHtml(rows, date) {
  const W = 1008, H = 1150, G = 6, tm = [];
  squarify(rows.map(r => ({ ...r, v: Math.pow(r.cap, .55) })).sort((a, b) => b.v - a.v), 0, 0, W, H, tm);
  const tiles = tm.map(r => {
    const w = r.w - G, h = r.h - G, s = Math.min(w, h), [c1, c2] = tint(r.ch), inner = w - 20;
    const fit = (want, text, k) => Math.max(11, Math.min(want, inner / (String(text).length * k)));
    const F = pct(r.ch) || fl(r.floor), T = r.ch == null ? '' : fl(r.floor) + ' TON', z = Math.min(1.45, s / 150, h / 205);
    let body;
    if (h >= 150 && w >= 130) { // велика: іконка, назва, флор, зміна і кап
      const ic = Math.round(Math.min(92, s * .34, h * .27));
      body = `${r.icon ? `<img src="${r.icon}" style="width:${ic}px;height:${ic}px">` : ''}<div class="n" style="font-size:${fit(23 * z, r.name, .56)}px">${esc(r.name)}</div><div class="f" style="font-size:${fit(44 * z, F, .66)}px">${F}</div><div class="s" style="font-size:${fit(19 * z, T, .6)}px">${T}</div>`;
    } else if (h >= 92) { // середня: маленька іконка, назва, флор, зміна
      const ic = Math.round(Math.min(44, h * .3));
      body = `${r.icon && h >= 112 ? `<img src="${r.icon}" style="width:${ic}px;height:${ic}px">` : ''}<div class="n" style="font-size:${fit(17, r.name, .56)}px">${esc(r.name)}</div><div class="f" style="font-size:${fit(30, F, .66)}px">${F}</div><div class="s" style="font-size:${fit(15, T, .6)}px">${T}</div>`;
    } else { // маленька: назва і зміна
      body = `<div class="n" style="font-size:${fit(14, r.name, .56)}px">${esc(r.name)}</div><div class="f" style="font-size:${fit(Math.min(26, h * .36), F, .66)}px">${F}</div>`;
    }
    return `<div class="b" style="left:${r.x + G / 2}px;top:${r.y + G / 2}px;width:${w}px;height:${h}px;background:linear-gradient(165deg,${c1},${c2})">${body}</div>`;
  }).join('');
  return `${HEAD}
.w{padding:40px 36px 36px}.m{position:relative;width:${W}px;height:${H}px}
.b{position:absolute;border-radius:16px;overflow:hidden;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:8px 10px;box-shadow:inset 0 1px 0 rgba(255,255,255,.12)}
.b img{border-radius:24%;margin-bottom:8px;box-shadow:0 6px 16px rgba(0,0,0,.25)}
.b .n{font-weight:700;white-space:nowrap;opacity:.92;line-height:1.2}
.b .f{font-weight:800;line-height:1.1;letter-spacing:-.01em}
.b .s{font-weight:700;opacity:.8;white-space:nowrap;margin-top:2px}
</style></head><body><div class="w"><div class="t"><h1>${TON(44)} Карта подарунків</h1><div class="d">${esc(date)}</div></div><div class="m">${tiles}</div></div></body></html>`;
}
