// «Юзернеймы»: круті й дешеві імена на Fragment (так попросив користувач 30.12). Лише публічні сторінки fragment.com, без входу й без гаманця; купує користувач сам.
// Окремий повільний процес поруч із ботом (bot.yml): один запит на 12 секунд, уночі вдвічі рідше. Дані — гілка names: names.json (для сторінки names.html) і db.json (памʼять).
// Нові лоти, аукціони й продажі — по одній сторінці (до 500 імен); решту виставленого обходимо по колу, слово за словом. Пошук Fragment віддає лише імена, що починаються зі слова, і не більше ~50,
// тож відсутність у ньому нічого не означає: продане викреслюємо за сторінкою продажів, а показане ще й перевіряємо поодинці. Оцінка імені — uname.mjs.
import fs from 'node:fs'; import { execFile } from 'node:child_process'; import { promisify } from 'node:util'; import { pathToFileURL } from 'node:url';
import { lexicon, cls, market, value, hot, words, RESALE, YEAR } from './uname.mjs'; import { color, BLACK } from './ucol.mjs'; import { pool } from './uname-gen.mjs';
const MIN = 6e4, SITE = 'https://fragment.com/', env = process.env;
export const PER = { new: 4, auc: 10, sold: 45, end: 120, pub: 5 }, TOP = 3000, OLD = 1440; // хвилини; дорожче 3000 TON не памʼятаємо: це вже не «дешеві». Добу не бачили — не показуємо, доки не перевіримо

// ---- сторінки Fragment ----
const ton = s => parseFloat(String(s || '').replace(/,/g, '')) || 0;
export function parse(h) { const out = []; for (const r of String(h).split('<tr class="tm-row-selectable">').slice(1)) { const u = /href="\/username\/([a-z0-9_]+)"/i.exec(r)?.[1]?.toLowerCase(), p = ton(/icon-ton">([\d,.]+)</.exec(r)?.[1]), t = /datetime="([^"]+)"/.exec(r)?.[1]; if (u && p > 0) out.push({ u, p, t: t ? Math.round(Date.parse(t) / MIN) : 0 }); } return out; }
// сторінка одного імені: s — продається, a — аукціон, x — уже ні; bought — за скільки купив теперішній власник
export function page(h) { const st = /tm-section-header-status[^>]*>([^<]+)</.exec(h)?.[1]?.trim() || '', buy = ton(/icon-before icon-ton tm-amount">([\d,.]+)</.exec(h)?.[1]), top = ton(/tm-value icon-before icon-ton">([\d,.]+)</.exec(h)?.[1]), i = h.indexOf('Ownership History'), own = i > 0 ? h.slice(i, h.indexOf('</table>', i)) : '', k = /for sale/i.test(st) ? 's' : /auction/i.test(st) ? 'a' : st ? 'x' : ''; return { k, p: k === 'a' ? top || buy : buy || top, bought: ton(/icon-ton">([\d,.]+)</.exec(own)?.[1]) }; }

// ---- памʼять: L — виставлені [ціна, 0 продаж | 1 аукціон, кінець, коли бачили, куплено за (−1 — не знаємо)]; S — продані від 30 TON; C — скільки разів слово йшло дешево, до хвилини ct ----
export const blank = () => ({ L: {}, S: [], C: {}, ct: 0, w: {}, n: 0, B: {}, bk: null, K: {}, bh: [] });
// ---- чорний фон: B — ніки з генератора [стан, ціна, коли перевірили]. f — на Fragment такого імені немає і ніхто його не зайняв (мабуть, вільне), v — продає сам Telegram, s — продається, a — аукціон, t — зайняте, x — куплене й не продається ----
const KIND = { Taken: 't', Available: 'v', 'For sale': 's', 'On auction': 'a', Sold: 'x' };
// невідоме імʼя Fragment перенаправляє на пошук; так само він відповідає й тоді, коли запитів забагато, тож «немає такого» віримо лише рядку саме з цим іменем
export function state(h, u) { const st = /tm-section-header-status[^>]*>([^<]+)</.exec(h)?.[1]?.trim(); if (!st) { const i = h.indexOf(`>@${u}<`), z = i > 0 && /tm-status-\w+"?>\s*([^<]*)/.exec(h.slice(i, i + 1500))?.[1]?.trim(); return z === 'Unavailable' ? ['f', 0] : z === 'Taken' ? ['t', 0] : null; } const k = KIND[st]; return k ? [k, k === 't' || k === 'x' ? 0 : ton(/icon-before icon-ton[^>]*>([\d,.]+)</.exec(h)?.[1])] : null; }
export const taken = h => /<title>Telegram/.test(h) ? /tgme_page_title/.test(h) : null; // сторінка t.me: є власник, немає, або щось не те
// вільне й виставлене змінюється швидко, решта — ні. Хвилини
const AGAIN = { f: 360, s: 720, a: 180, v: 10080, t: 7200, x: 7200 };
export function nextBlack(db, P, now) { let b = null, s = 1; for (const u of P.keys()) { const z = db.B[u], k = z ? (now - z[2]) / AGAIN[z[0]] : 1e6; if (k > s) { s = k; b = u; } } return b; }
export const black = (db, P) => [...P].flatMap(([u, [s, i]]) => { const z = db.B[u]; return z && 'fsav'.includes(z[0]) ? [[u, s, i, z[0], z[1], z[2]]] : []; });
// як чорні йдуть зараз: частка серед останніх продажів і середня ціна поруч з рештою
export function pulse(rows, now) { const m = L => { const s = L.map(x => x.p).sort((a, b) => a - b); return s.length ? s[s.length >> 1] : 0; }, Z = rows.filter(r => color(r.u) === BLACK); return rows.length < 200 || Z.length < 8 ? null : { t: now, n: Z.length, of: rows.length, m: m(Z), o: m(rows.filter(r => color(r.u) !== BLACK)) }; }
// якою була середня ціна чорних добу тому: bh — [хвилина, ціна], по одному запису на сторінку продажів
export const before = (bh, now) => { const L = (bh || []).filter(x => now - x[0] > 1200 && now - x[0] < 1700).map(x => x[1]).sort((a, b) => a - b); return L.length ? L[L.length >> 1] : 0; };
// ---- чорні на продажу: K — [ціна, аукціон, кінець, коли бачили], будь-які імена до KMAX TON, навіть без сенсу. 30.12: серед 500 найдешевших імен чорних немає зовсім, їх розбирають одразу, тож ловимо серед щойно виставлених ----
export const KMAX = 60;
export function grab(db, rows, a, now) { let n = 0; for (const { u, p, t } of rows) { if (color(u) !== BLACK) continue; if (p > KMAX || t && t <= now) { delete db.K[u]; continue; } const o = db.K[u]; if (!o || o[0] > p) n++; db.K[u] = [p, a, t, now]; } return n; }
export const onSale = (db, now) => Object.entries(db.K).filter(([, z]) => !(z[2] && z[2] <= now) && now - z[3] < OLD).sort((a, b) => a[1][0] - b[1][0]).slice(0, 150).map(([u, z]) => [u, ...z]);
// дешеві перевіряємо щогодини, решту — раз на чотири
export function nextSale(db, now) { let b = null, s = 1; for (const [u, z] of Object.entries(db.K)) { const k = (now - z[3]) / (z[0] <= 20 ? 60 : 240); if (k > s) { s = k; b = u; } } return b; }
export function put(db, rows, a, now, X) { let n = 0; for (const { u, p, t } of rows) { const o = db.L[u]; if (p > TOP || t && t < now) { delete db.L[u]; continue; } if (!o && !cls(u, X)) continue; db.L[u] = [p, a, t, now, o ? o[4] ?? -1 : -1]; n++; } return n; }
export function sold(db, rows, X) { const have = new Map(db.S.map((x, i) => [x[0], i])), from = db.ct; let n = 0; for (const { u, p, t } of rows) { if (db.L[u] && !(db.L[u][3] > t + 60)) delete db.L[u]; if (db.K?.[u] && !(db.K[u][3] > t + 60)) delete db.K[u]; if (!t) continue; if (t > from) { if (t > db.ct) db.ct = t; const c = p < RESALE && cls(u, X); if (c) for (const w of words(c)) db.C[w] = (db.C[w] || 0) + 1; } if (p < RESALE) continue; const i = have.get(u); if (i === undefined) { have.set(u, db.S.push([u, p, t]) - 1); n++; } else if (db.S[i][2] < t) { db.S[i] = [u, p, t]; n++; } } return n; } // виставлене знову вже після продажу лишаємо
// лишаємо те, що варто показати: нових лотів ~20 на хвилину, і все памʼятати ні до чого. Подешевшає — зʼявиться серед нових знову
export function tidy(db, now, X, G, max = 4000) { for (const [u, z] of Object.entries(db.L)) if (z[2] && z[2] < now || now - z[3] > 14 * 1440) delete db.L[u]; for (const [u, z] of Object.entries(db.K || {})) if (z[2] && z[2] < now || now - z[3] > 2 * 1440) delete db.K[u]; if (G) { const keep = new Set(pickNames(db, X, G, now, max, 14 * 1440).map(x => x[0])); for (const u of Object.keys(db.L)) if (!keep.has(u)) delete db.L[u]; } db.S = db.S.filter(x => now - x[2] < YEAR * 1440); }

// ---- що показуємо: спершу дешеві від найкрутіших до звичайних, далі решта за тим, наскільки ціна близька до «брати до». Рядок: імʼя, ціна, аукціон, кінець, тир, брати до, межі схожих, де друге слово, частка дорогих %, коли бачили, куплено за ----
const RANK = { 'S+': 5, S: 4, A: 3, B: 2, C: 1 };
export function pickNames(db, X, G, now, max = 700, old = OLD) {
  const out = []; for (const [u, z] of Object.entries(db.L)) { if (z[2] && z[2] <= now || now - z[3] > old) continue; const c = cls(u, X), v = c && value(u, c, G); if (!v || z[0] > (v.t === 'C' ? color(u) === BLACK ? 40 : v.cap : v.hi)) continue; /* чорний фон рідкісний: показуємо і звичайні імена */ out.push({ g: z[0] <= v.cap ? RANK[v.t] : 0, r: v.cap / z[0], row: [u, z[0], z[1], z[2], v.t, v.cap, v.lo, v.hi, c.a ? c.a.length : 0, Math.round(v.s * 100), z[3], Math.max(0, z[4] ?? 0)] }); }
  return out.sort((a, b) => b.g - a.g || b.r - a.r).slice(0, max).map(x => x.row);
}
// чергу слів ведемо за давністю; ходові — удвічі частіше
export function nextWord(db, words, G, now) { let b = null, s = -1; for (const w of words) { const k = (now - (db.w[w] || 0)) * (hot(G, w, '') >= 5 ? 2 : 1); if (k > s) { s = k; b = w; } } return b; }
export function view(db, X, now, P) { const G = market(db.S, X, now, db.C), H = [...G.H].map(([w, L]) => [w, L.length]).filter(x => x[1] >= 2).sort((a, b) => b[1] - a[1]); return { t: now, n: Object.keys(db.L).length, L: pickNames(db, X, G, now), S: db.S.filter(x => x[1] <= 1e5 && cls(x[0], X)).sort((a, b) => b[2] - a[2]).slice(0, 1500), hot: H.slice(0, 40), C: db.C, B: P ? black(db, P) : [], bt: P ? [...P.keys()].filter(u => 'tx'.includes(db.B[u]?.[0] || '-')).join(' ') : '', bk: db.bk && { ...db.bk, w: before(db.bh, now) }, K: onSale(db, now) }; }

export async function main(OUT = 'n', { get, clock = Date.now, until } = {}) {
  const run = promisify(execFile), sleep = ms => new Promise(r => setTimeout(r, ms)), RUN = (+env.RUN_FOR || 18000) * 1000, T0 = clock(), GAP = +(env.NAMES_GAP ?? 12000), PUSH = env.PUSH_URL, now = () => Math.floor(clock() / MIN), log = (...a) => console.log('юзернейми:', ...a); let ask = 0, bad = 0;
  const seed = JSON.parse(fs.readFileSync(new URL('../names-seed.json', import.meta.url), 'utf8')), X = lexicon(seed); fs.mkdirSync(OUT, { recursive: true });
  const git = async (...a) => (await run('git', a, { cwd: OUT, maxBuffer: 1 << 27, timeout: 60000 })).stdout; // адреса містить токен, тож помилок git не друкуємо
  if (!fs.existsSync(OUT + '/.git')) await git('init', '-q');
  // не читається — не починаємо з порожнього, щоб не стерти історію продажів
  let db = null; for (let i = 0; i < 4 && !db; i++) { if (i) await sleep(Math.min(GAP, 5000)); try { const h = (await git('ls-remote', PUSH, 'refs/heads/names')).trim(); if (h) { await git('fetch', '-q', '--depth=1', PUSH, 'names'); db = { ...blank(), ...JSON.parse(await git('show', 'FETCH_HEAD:db.json')) }; } else db = blank(); } catch (e) {} } if (!db) { log('гілка не читається'); return null; }
  if (db.S.length < seed.s.length / 2) { sold(db, seed.s.map(([u, p, d]) => ({ u, p, t: d * 1440 })), X); db.C = { ...seed.c }; db.ct = seed.ct; } const P = pool(); try { const s = JSON.parse(fs.readFileSync(new URL('../names-black.json', import.meta.url), 'utf8')); for (const [u, k, p] of s.L) if (P.has(u) && !(db.B[u]?.[2] >= s.t)) db.B[u] = [k, p, s.t]; } catch (e) {} for (const u of Object.keys(db.B)) if (!P.has(u)) delete db.B[u];
  log('у памʼяті виставлених', Object.keys(db.L).length, '· продажів', db.S.length, '· чорних ніків', Object.keys(db.B).length, 'з', P.size);
  get ||= async u => { const r = await fetch(/^https:/.test(u) ? u : SITE + u, { signal: AbortSignal.timeout(20000) }); if (!r.ok) throw new Error('код ' + r.status); return r.text(); };
  const load = async u => { ask++; try { return await get(u); } catch (e) { bad++; if (bad % 10 === 1) log('не відповіла сторінка:', e.message); return null; } }, due = { new: 0, auc: 0, sold: 0, end: 0, pub: now() + 2 }; let G = market(db.S, X, now(), db.C), fails = 0, was = '';
  async function publish() {
    const t = now(); G = market(db.S, X, t, db.C); tidy(db, t, X, G); const v = view(db, X, t, P);
    fs.writeFileSync(OUT + '/names.json', JSON.stringify(v)); fs.writeFileSync(OUT + '/db.json', JSON.stringify(db)); await git('add', 'names.json', 'db.json'); const tree = (await git('write-tree')).trim(), id = (await git('-c', 'user.name=github-actions[bot]', '-c', 'user.email=41898282+github-actions[bot]@users.noreply.github.com', 'commit-tree', tree, '-m', 'Юзернейми')).trim(); await git('push', '-qf', PUSH, id + ':refs/heads/names');
    log(`виставлених ${v.n} · показуємо ${v.L.length} · дешевих ${v.L.filter(x => x[1] <= x[5]).length} · продажів ${db.S.length} · чорних вільних ${v.B.filter(x => x[3] === 'f').length} · чорних на продажу ${v.K.length} · запитів ${ask}, відмов ${bad}`); ask = bad = 0;
  }
  // показане перевіряємо поодинці: верх списку — щогодини, решту — що 8 годин. Заразом дізнаємось, за скільки імʼя купив власник
  const stale = () => { const t = now(); let b = null, s = 1; pickNames(db, X, G, t, 700, 5 * 1440).forEach(([u], i) => { const z = db.L[u], k = (t - z[3]) / (i < 50 ? 60 : 480) + (i < 50 && z[4] < 0 ? 2 : 0); if (k > s) { s = k; b = u; } }); return b; };
  while (clock() - T0 < RUN && !(until && until({ db, ask, due }))) {
    const t = now(); let h = null; if (t >= due.pub) { due.pub = t + PER.pub; try { await publish(); } catch (e) { log('не опубліковано'); } }
    if (t >= due.new) { due.new = t + PER.new; h = await load('?sort=listed&filter=sale'); if (h) { const L = parse(h); put(db, L, 0, t, X); grab(db, L, 0, t); } }
    else if (t >= due.auc) { due.auc = t + PER.auc; h = await load('?sort=ending&filter=auction'); if (h) { const L = parse(h); put(db, L, 1, t, X); grab(db, L, 1, t); if (L.length && L.length < 500) for (const M of [db.L, db.K]) for (const [u, z] of Object.entries(M)) if (z[1] === 1 && z[3] < t) delete M[u]; } }
    else if (t >= due.sold) { due.sold = t + PER.sold; h = await load('?sort=ending&filter=sold'); if (h) { const L = parse(h); const k = pulse(L, t); if (k) { db.bk = k; db.bh = [...(db.bh || []), [t, k.m]].slice(-60); } if (sold(db, L, X)) G = market(db.S, X, t, db.C); } }
    else if (t >= due.end) { due.end = t + PER.end; h = await load('?sort=ending&filter=sale'); if (h) { const L = parse(h); put(db, L, 0, t, X); grab(db, L, 0, t); } }
    else {
      const r = ++db.n % 3, ks = r === 1 && db.n % 2 && nextSale(db, t), bl = r === 1 && !ks && nextBlack(db, P, t), u = r === 0 && stale();
      if (ks) { h = await load('username/' + ks); if (h) { const v = page(h); if ((v.k === 's' || v.k === 'a') && v.p) grab(db, [{ u: ks, p: v.p, t: db.K[ks][2] }], v.k === 'a' ? 1 : 0, t); else if (v.k) delete db.K[ks]; else db.K[ks][3] = t - 200; } } else
      if (bl) { h = await load('username/' + bl); let z = h && state(h, bl); if (z?.[0] === 'f') { const o = await load('https://t.me/' + bl), y = o ? taken(o) : null; z = y === null ? null : y ? ['t', 0] : z; } if (z) { db.B[bl] = [...z, t]; if ('sa'.includes(z[0])) grab(db, [{ u: bl, p: z[1], t: 0 }], z[0] === 'a' ? 1 : 0, t); } else { const [k, p] = db.B[bl] || ['t', 0]; db.B[bl] = [k, p, t - AGAIN[k] + 120]; } } /* не зрозуміли відповідь — спитаємо за дві години */
      else if (u) { h = await load('username/' + u); if (h) { const v = page(h); if (v.k === 'x') delete db.L[u]; else if (v.k && v.p) db.L[u] = [v.p, v.k === 'a' ? 1 : 0, db.L[u][2], t, v.bought]; } }
      else { const w = nextWord(db, seed.q, G, t); db.w[w] = t; h = await load('?sort=price_asc&filter=sale&query=' + w); if (h) { const L = parse(h); put(db, L, 0, t, X); grab(db, L, 0, t); } }
    }
    fails = h ? 0 : fails + 1; await sleep(GAP * (fails > 3 ? Math.min(20, 2 ** (fails - 3)) : 1) * ((new Date(clock()).getUTCHours() + 2) % 24 < 7 ? 2 : 1)); // не відповідає — питаємо дедалі рідше
  }
  await publish().catch(() => log('не опубліковано')); return db;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main(process.argv[2] || 'n');
