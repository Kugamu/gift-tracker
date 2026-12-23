// Продажі від 100 TON з публічного каналу t.me/giftwhalefeed (канал giftwhalefeed200 — його частина від 200 TON, тож окремо не читаємо).
// Навіщо: там є Telegram, Getgems, Fragment, Marketapp, яких немає в наших каналах, і видно, за скільки подарунок купили минулого разу.
// node tools/whales.mjs d2/whales.json → { last, s: [[id, хв, колекція, №, модель, фон, TON, маркет, $, минула ціна $ або 0, минулий продаж менше доби тому 1/0]] } за 3 дні
import fs from 'node:fs';
const FILE = process.argv[2] || 'whales.json', DAYS = 3, MAX = +process.env.PAGES || 30, sleep = ms => new Promise(r => setTimeout(r, ms));
let W = { last: 0, s: [] }; try { W = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch (e) {}
const un = s => s.replace(/<br\/?>/g, '\n').replace(/<[^>]+>/g, '').replace(/&#0?36;/g, '$').replace(/&#0?39;/g, "'").replace(/&amp;/g, '&').replace(/&quot;/g, '"'), num = s => +String(s).replace(/,/g, '');
export function parse(h) {
  return h.split('tgme_widget_message_wrap').slice(1).map(x => {
    const id = +x.match(/data-post="[^"\/]*\/(\d+)/)?.[1], t = Math.floor(Date.parse(x.match(/<time[^>]*datetime="([^"]*)/)?.[1]) / 6e4), b = un(x.match(/tgme_widget_message_text[^>]*>([\s\S]*?)<\/div>/)?.[1] || '');
    const a = b.match(/([^\n]+?) #(\d+)/), p = b.match(/Price: ([\d.,]+) \w+ \(~\$([\d.,]+)/), l = b.match(/Last sale: \$([\d.,]+) · ([^\n]+)/);
    return { id, t, row: a && p ? [id, t, a[1].replace(/^[^\p{L}\d]+/u, ''), +a[2], b.match(/Model: ([^\n]+)/)?.[1] || '', b.match(/Backdrop: ([^\n]+)/)?.[1] || '', num(p[1]), b.match(/Sold on ([^\n]+)/)?.[1].trim() || '', num(p[2]), l ? num(l[1]) : 0, l && /^\d+[smh] ago/.test(l[2]) ? 1 : 0] : null };
  }).filter(x => x.id);
}
const got = new Map(), cut = Math.floor(Date.now() / 6e4) - DAYS * 1440; let before = 0, n = 0, ok = true;
for (; n < MAX; n++) {
  let l = null; for (let i = 0; i < 3 && !l; i++) { try { const r = await fetch('https://t.me/s/giftwhalefeed' + (before ? '?before=' + before : ''), { signal: AbortSignal.timeout(15000) }); if (r.ok) l = parse(await r.text()); } catch (e) {} if (!l) await sleep(3000); }
  if (!l) { ok = false; break; } if (!l.length) break;
  for (const x of l) if (x.id > W.last) got.set(x.id, x);
  before = Math.min(...l.map(x => x.id)); if (before <= W.last || Math.min(...l.map(x => x.t)) < cut) break; await sleep(400);
}
if (!ok && W.last) console.log('кити: сторінка не відкрилась, спробую наступного разу');
else { // обрив посередині не зберігаємо, щоб не лишити дірку
  W.s.push(...[...got.values()].filter(x => x.row).map(x => x.row)); W.s = W.s.filter(x => x[1] >= cut).sort((a, b) => a[0] - b[0]); W.last = Math.max(W.last, ...got.keys());
  fs.writeFileSync(FILE, JSON.stringify(W)); console.log('кити: сторінок', n + 1, '· нових', got.size, '· всього', W.s.length);
}
