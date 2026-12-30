// Оцінка юзернейма: чи круте імʼя і до якої ціни його брати. Одна на збирача (names.mjs) і сторінку «Юзернеймы» (names.html).
// Перевірено 30.12.2026 на 30 тисячах продажів Fragment: медіану ціни конкретне слово не вгадує, а от частку дорогих продажів — так: важить, як часто дорого йшли інші імена з цими словами і чи обидва слова ходові.
// На іменах, яких модель не бачила: у тирі S 85% пішли від 30 TON, у найгіршій десятій частині — 8%. Скільки дешевих справді перепродають — біля value().
export const RESALE = 30, FEE = .05, YEAR = 365, HALF = 180; // дешевше 30 TON — перший аукціон або викид: ціни імені він не показує. 5% бере Fragment
const q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor((s.length - 1) * p)]; };

// словник names-seed.json: слова 3–10 літер за частотою (Datamuse); n — іменник, j — прикметник, o — решта, p — власні назви
export function lexicon(seed) { const F = new Map(), N = new Set(), J = new Set(); seed.w.forEach((g, i) => { for (const k of ['n', 'j', 'o']) for (const w of (g[k] || '').split(' ')) if (w) { F.set(w, seed.t[i]); if (k === 'n') N.add(w); else if (k === 'j') J.add(w); } }); return { F, N, J, P: new Set(seed.p.split(' ')) }; }
// короткі слова, які в іменах справді щось означають; решта трилітерних — здебільшого скорочення
const SHORT = new Set('tg ai ton vip my go pc bot app bet pro vpn nft btc dev bro hub lab win top fun fan run big one the get buy car art old new red hot max sir man boy cat dog ape fox pet pay job tv dj mr us uk ok up sun sky ice bar bag box cup day eye fly gem god gun hat key kid law leg map men mom oil pen pig pop raw sea sad shy spy tea toy war web zoo owl bee rat ram jet cash net'.split(' '));
const DULL = new Set('and for that with this from have which their were been they would there other into than only some these then when very such more also most over after between both under same does upon however therefore thus yet still say says said ask asked while where what whom whose your ours them here just even ever once much many each every'.split(' '));
// чого в імені краще не мати
const RUDE = /sex|porn|nude|fuck|shit|cum(?!in)|dick|cock(?!pit|tail)|pussy|slut|whore|rape(?!r)|nazi|hitler|jihad|terror|cocain|heroin(?!e?s$)|drug|weed|meth(?!od)|kill|suicid|lolita|incest|slave|nigg|fag|bitch|onlyfan|escort|bdsm|hentai|murder|isis(?!t)|carding|scam|toxic|dirty|corpse|vomit|toilet|theft|poor(?!l)|sick|ugly|hell(?!o)/;
export function cls(u, X) {
  const n = u.length, f = w => X.F.get(w) || 0; if (n < 4 || n > 15 || /_/.test(u) || RUDE.test(u)) return null;
  if (/^[a-z]+$/.test(u)) {
    const v = f(u); if (v >= .5) return { k: X.P.has(u) ? 'name' : 'word', v, o: X.N.has(u) || X.J.has(u) ? 0 : 1 }; const g = w => w.length >= 4 ? f(w) : SHORT.has(w) ? Math.max(f(w), 15) : 0; let b = null;
    for (let i = 2; i <= n - 2; i++) { const a = u.slice(0, i), z = u.slice(i), m = Math.min(g(a), g(z)); if (m > (b?.v || 0) && !DULL.has(a) && !DULL.has(z)) b = { k: 'two', v: m, a, z }; } if (b && b.v >= 1.5 && n <= 13) return { ...b, nn: X.N.has(b.z) && (X.N.has(b.a) || X.J.has(b.a)) ? 1 : 0 };
    return null;
  }
  const m = /^([a-z]+)(\d{1,4})$/.exec(u); return m && (f(m[1]) >= 5 || SHORT.has(m[1])) && !DULL.has(m[1]) ? { k: 'num', v: f(m[1]), a: m[1], z: m[2] } : null;
}

// S — продані від 30 TON за рік: [імʼя, ціна, хвилина]; C — скільки дешевих продажів було з кожним словом. now — хвилини
export function market(S, X, now, C = {}) { const H = new Map(), K = {}; for (const [u, p, t] of S) { if (p < RESALE || now - t > YEAR * 1440) continue; const c = cls(u, X); if (!c) continue; const x = { u, p, t, c }; if (now - t <= HALF * 1440) (K[c.k] ||= []).push(x); if (c.a) for (const w of words(c)) (H.get(w) || H.set(w, []).get(w)).push(x); } return { H, K, C }; }
export const words = c => c.k === 'two' ? [...new Set([c.a, c.z])] : c.a ? [c.a] : [];
export const hot = (G, w, u) => { const L = G.H.get(w); return L ? L.length - (L.some(x => x.u === u) ? 1 : 0) : 0; };
// як часто імена з цим словом ішли дорого; мало продажів — тягнемо до середнього (41%)
const odds = (G, w, u) => { const g = hot(G, w, u), r = (g + 1.64) / (g + (G.C[w] || 0) + 4); return Math.log(r / (1 - r)); }, sig = (f, W) => 1 / (1 + Math.exp(-f.reduce((s, v, i) => s + v * W[i], 0)));
export const W2 = [-1.02, .13, .02, .71, .66, .31], WN = [2.15, .83, -1.27, .31];
export const feats = (u, c, G) => c.k === 'two' ? [1, Math.log(c.v), 8 - u.length, odds(G, c.a, u) + odds(G, c.z, u), Math.log(1 + Math.min(hot(G, c.a, u), hot(G, c.z, u))), c.nn] : [1, odds(G, c.a, u), c.z.length, Math.log(1 + hot(G, c.a, u))];
// частка дорогих серед проданих схожих; одне справжнє слово майже завжди йде від 500 TON, дієслівні форми — слабше
export const share = (u, c, G) => c.k === 'word' || c.k === 'name' ? c.o ? .6 : 1 : c.k === 'two' ? sig(feats(u, c, G), W2) : sig(feats(u, c, G), WN);
// слово з цифрами й дієслівна форма (trudged) продаються не гірше, але крутими їх не назвеш: вище за A і B не ставимо
export const tier = (c, s) => c.k === 'word' ? c.o ? 'B' : 'S+' : c.k === 'name' || s >= .75 && c.k !== 'num' ? 'S' : s >= .55 ? 'A' : s >= .35 ? 'B' : 'C';
// за скільки продають схожі: для слів — близькі за частотою, для решти — той самий вид. Мало даних — рахуємо як дешевший вид
const band = (G, c) => { const Q = G.Q ||= {}, key = c.k === 'word' ? 'w' + c.v : c.k; if (Q[key] !== undefined) return Q[key]; let L = G.K[c.k] || []; if (c.k === 'word') L = L.filter(x => Math.max(x.c.v, c.v) / Math.min(x.c.v, c.v) <= 3.4); if (L.length < 6) L = G.K.two || []; const P = L.map(x => x.p); return Q[key] = P.length < 6 ? null : { lo: Math.round(q(P, .25)), mid: Math.round(q(P, .5)), hi: Math.round(q(P, .75)), n: P.length }; };
// «Брати до». За історіями власників (180 імен, пів року): куплене дешево перепродають дорожче за 30 TON у крутих (тири S і A) приблизно 1 раз із 5, у решти — 1 з 12, зазвичай через ~5 місяців;
// більшість дорогих продажів — це перший продаж від першого власника. Тож шанс перепродати ≈ чверть від частки дорогих, і вище за шанс × ціну × (1 − 5%) платити нема сенсу.
export const FLIP = .25;
export function value(u, c, G) { const b = band(G, c); if (!b) return null; const s = share(u, c, G); return { s, t: tier(c, s), ...b, cap: Math.max(1, Math.round(s * b.lo * (1 - FEE) * FLIP)) }; }
// схожі продажі для картки: спершу з тими самими словами
export const like = (u, c, G, n = 4) => { const seen = new Set([u]), out = []; if (c.a) for (const w of [c.a, c.z]) for (const x of [...(G.H.get(w) || [])].sort((a, b) => b.t - a.t).slice(0, n)) if (!seen.has(x.u)) { seen.add(x.u); out.push(x); } if (out.length < 2) for (const x of [...(G.K[c.k] || [])].sort((a, b) => Math.abs(Math.log(a.c.v / c.v)) - Math.abs(Math.log(b.c.v / c.v)) || b.t - a.t)) { if (out.length >= n) break; if (!seen.has(x.u)) { seen.add(x.u); out.push(x); } } return out.sort((a, b) => b.t - a.t).slice(0, n).map(x => [x.u, Math.round(x.p)]); };
