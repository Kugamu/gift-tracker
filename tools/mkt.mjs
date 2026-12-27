// Стеження за ринком колекції: ціни, нові лоти, продажі, покращення, крафти. На кожну колекцію — одне повідомлення, яке бот сам оновлює; окремо пишемо лише про різкі зміни.
// Звідки дані (перевірка на живому ринку 27.12):
//  search/{mrkt|portals}/<колекція> — 50 найдешевших лотів, createdAt — коли виставили; search/tg — лоти без часу;
//  POST history/<колекція> — продажі всіх маркетів, по 20 на сторінку, свіжі за пів хвилини;
//  t.me/nft/<подарунок> — «Quantity: покращено/усього». Крафт спалює подарунки, тож «усього» меншає; скільки «усього» зменшилось — стільки й згоріло. Нові покращення = приріст першого числа + згоріле.
// Різка зміна — 5% за годину, двічі поспіль і за третім найдешевшим лотом: за продажами стрибки здебільшого випадкові (27.12: 75% «падінь» за 3 години зникали), один дивний лот нічого не означає.
import fs from 'node:fs';
import { nk } from './black.mjs';
import { NEW } from './launch.mjs';
import { best, topsOf, mineOf } from './orders.mjs';
const E = encodeURIComponent, MIN = 6e4, H = 36e5, DAY = 24 * H;
export const MAX = 5, EVERY = 5 * MIN, JUMP = .05, QUIET = 3 * H, SURGE = 3;
const f = v => (Math.abs(v) >= 100 ? Math.round(v) : Math.round(v * 10) / 10).toLocaleString('ru-RU').replace('-', '−'), esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'), q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor((s.length - 1) * p)]; };
const f2 = v => (Math.round(v * 100) / 100).toLocaleString('ru-RU'), pct = v => (v > 0 ? '+' : '−') + Math.abs(Math.round(v * 100)) + '%', clk = t => new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Kyiv', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(t)), ago = ms => { const m = Math.max(0, Math.round(ms / MIN)); return m < 1 ? 'только что' : m < 60 ? m + ' мин назад' : Math.floor(m / 60) + ' ч назад'; };
const getPage = u => fetch(u, { signal: AbortSignal.timeout(9000) }).then(r => r.ok ? r.text() : '');
export const mrkt = c => 'https://t.me/mrkt/app?startapp=market_' + String(c).replace(/[^A-Za-z0-9]/g, '');

// ---- вибір ----
export const names = C => { const L = [...(C.M?.cols || [])]; if (!L.some(c => nk(c) === nk(NEW.c))) L.unshift(NEW.c); return L; };
export const findCol = (C, s) => { const k = nk(s || ''); if (k.length < 3) return null; const L = names(C); return L.find(c => nk(c) === k) || L.filter(c => nk(c).includes(k)).sort((a, b) => a.length - b.length)[0] || null; };
export const parseMkt = t => { const m = /^\/?(?:рынок|рынки|ринок|ринки|market)(?:\s+(.{2,40}))?$/i.exec(String(t || '').trim()); return m ? { q: m[1] || '' } : null; };
// почати стежити або показати знову внизу чату; цикл побачить w.go і одразу надішле повідомлення
export function start(C, c) { const W = C.st.mk ||= {}, k = nk(c); if (!W[k] && Object.keys(W).length >= MAX) return false; (W[k] ||= { c, on: Date.now(), p: [], q: [] }).go = 1; C.wake = 1; return true; }
export const stop = (C, k) => { const w = C.st.mk?.[k]; if (w) delete C.st.mk[k]; if (C.ml) delete C.ml[k]; return w; };
export const full = { text: `Одновременно слежу за ${MAX} коллекциями. Сначала убери одну: под её сообщением есть «Не следить».` };
// відповідь сторінки upg.html?m=1: { m: 1, c: [назви] }. Приходить від клієнта, тож беремо лише колекції, які знаємо
export function setMkt(C, data) {
  let j; try { j = JSON.parse(data); } catch (e) { return null; } if (!j || j.m !== 1) return null; const L = [...new Set((Array.isArray(j.c) ? j.c : []).filter(z => typeof z === 'string' && z.length < 40).map(z => names(C).find(c => nk(c) === nk(z))).filter(Boolean))].slice(0, MAX), keep = new Set(L.map(nk)), out = Object.keys(C.st.mk || {}).filter(k => !keep.has(k)).map(k => stop(C, k));
  for (const w of out) if (w.id) (C.st.mkx ||= []).push([w.id, w.c]); for (const c of L) start(C, c); C.wake = 1; return L.length ? { ok: L.length } : { text: 'За рынками больше не слежу. Выбрать снова можно кнопкой «Рынок».' };
}

// ---- збір ----
// останні точки за 90 хвилин — усі, старіші — одна на годину, не довше доби
export const thin = (a, now) => { const seen = new Set(); return a.filter(x => { const t = now - x[0]; if (t > 25 * H) return false; if (t <= 1.5 * H) return true; const h = Math.floor(x[0] / H); if (seen.has(h)) return false; seen.add(h); return true; }); };
// значення ms тому: найближча точка, якщо вона відрізняється не більше ніж на чверть цього часу
export const back = (a, now, ms) => { let r = null; for (const x of a) { const d = Math.abs(now - x[0] - ms); if (d <= ms * .25 && (!r || d < r.d)) r = { d, x }; } return r?.x || null; };
const lot = (x, mk) => ({ s: x.slug, p: +x.normalizedPrice, m: x.modelName, b: x.backdropName, mk, t: Date.parse(x.createdAt) || 0 }), good = L => Array.isArray(L) ? L.filter(x => x?.slug && +x.normalizedPrice > 0) : null;
export async function lots(m, c, ask, now, wait) {
  const R = {}; for (const mk of ['mrkt', 'portals', 'tg']) { if (mk === 'tg') await wait(900); const L = good(await ask(`search/${mk}/${E(c)}`)); if (!L) continue; R[mk] = 1; const S = L.map(x => lot(x, mk)).sort((a, b) => a.p - b.p); (m.fl ||= {})[mk] = S[0] ? { p: S[0].p, t: now } : null; m['l' + mk] = S;
    if (mk !== 'tg') for (const x of S) if (x.t && now - x.t < H) (m.nw ||= {})[x.s] = { ...m.nw?.[x.s], ...x }; }
  for (const k in m.nw || {}) if (now - m.nw[k].t > H) delete m.nw[k]; for (const mk in m.fl || {}) if (m.fl[mk] && now - m.fl[mk].t > 30 * MIN) { m.fl[mk] = null; m['l' + mk] = []; } return !!(R.mrkt || R.portals);
}
// третій найдешевший лот на MRKT і Portals разом: один дивний лот ціну не зрушить
export const level = m => { const a = [...(m.lmrkt || []), ...(m.lportals || [])].map(x => x.p).sort((x, y) => x - y); return a.length >= 5 ? a[2] : a.length ? a[0] : 0; };
// продажі за годину: спершу до 8 сторінок, далі лише до вже бачених. Розіграші («lucky_buy», gamble) — не продажі
export async function sales(m, c, post, now, pages = 8) {
  m.s ||= {}; let cur = null, ok = false, more = false; for (let i = 0; i < pages; i++) { const r = await post('history/' + E(c), { sortBy: 'date', pageSize: 20, ...(cur ? { cursor: cur } : {}) }), L = r?.content; if (!Array.isArray(L)) { more = i > 0; break; } ok = true; let old = false; for (const x of L) { const t = Date.parse(x.soldAt), id = x.slug + ':' + x.soldAt; if (!(t > now - H) || m.s[id]) { old = true; continue; } m.s[id] = [t, +x.normalizedPrice, x.kind === 'lucky_buy' || x.gamble === true ? 0 : 1, /^(mrkt|portals)$/.test(x.market) ? 1 : 0]; } cur = r.nextCursor; if (old || !cur) break; more = i === pages - 1; }
  // m.from — з якого часу продажі відомі всі: якщо сторінок не вистачило на годину, кажемо «більше ніж»
  if (ok) { if (more) m.from = Math.min(...Object.values(m.s).map(x => x[0])); m.more = !!m.from && m.from > now - 55 * MIN; } for (const k in m.s) if (now - m.s[k][0] > H) delete m.s[k]; return ok;
}
export const sold = m => Object.values(m.s || {}).filter(x => x[2] && x[1] > 0);
export const qty = h => { const m = /<th>Quantity<\/th><td>([^<]*)/.exec(h || ''); if (!m) return null; const [a, b] = m[1].split('/').map(x => +x.replace(/\D/g, '')); return a > 0 && b >= a ? [a, b] : null; };
// згоріло й покращили між двома точками [час, покращено, усього]
export const diff = (a, b) => a && b ? { burn: Math.max(0, a[2] - b[2]), up: Math.max(0, b[1] - a[1] + Math.max(0, a[2] - b[2])), ms: b[0] - a[0] } : null;
let SUP; const supply = c => { if (SUP === undefined) try { SUP = JSON.parse(fs.readFileSync(new URL('../supply.json', import.meta.url), 'utf8')); } catch (e) { SUP = null; } const v = SUP?.total?.[nk(c)], t = Date.parse(SUP?.updated); return v > 0 && t ? [t, 0, v] : null; };
// крафти за добу: своя точка добової давнини, інакше — остання щотижнева перевірка кількості (supply.json)
export function burnDay(w, now, sup = supply(w.c)) { const z = w.q.at(-1); if (!z) return null; const a = back(w.q, now, DAY); if (a) return Math.max(0, a[2] - z[2]); if (sup && z[0] - sup[0] > DAY / 2) return Math.max(0, Math.round((sup[2] - z[2]) * DAY / (z[0] - sup[0]))); return null; }
// звичайна кількість продажів за годину (MRKT і Portals) за тиждень
export function usual(D, c) { const i = D?.cols?.findIndex(x => nk(x) === nk(c)); if (!(i >= 0) || !D.h) return 0; const ks = Object.keys(D.h).sort().slice(-168, -1); return ks.length < 48 ? 0 : ks.reduce((s, k) => { const a = D.h[k][i]; return s + (a ? a[0] + a[3] : 0); }, 0) / ks.length; }

// ---- що показати ----
export function view(w, m, X, now) {
  const O = X.tops || {}, line = (n, p, o) => p || o ? `${n} ${p ? `<b>${f(p)}</b>` : 'лотов нет'}${o ? `, ордер <b>${f2(o)}</b>` : ''}` : '', L = [line('MRKT', m.fl?.mrkt?.p, O['']?.mrkt), line('Portals', m.fl?.portals?.p, O['']?.portals), line('Telegram', m.fl?.tg?.p), line('Black', X.black, top(O.b)), line('Onyx', X.onyx, top(O.o))].filter(Boolean), v = m.v, h1 = v && back(w.p, now, H), d1 = v && back(w.p, now, DAY), ch = [h1 && ['за час', v / h1[1] - 1], d1 && ['за сутки', v / d1[1] - 1]].filter(Boolean).map(([t, x]) => Math.abs(x) < .005 ? `${t} без изменений` : `${t} ${pct(x)}`);
  const S = sold(m), z = w.q.at(-1), q1 = z && back(w.q, now, H), d = z && q1 && diff(q1, z), bd = burnDay(w, now), nw = Object.values(m.nw || {}).sort((a, b) => b.t - a.t), W = [];
  if (m.sok) W.push(S.length ? `Продали <b>${m.more ? 'больше ' : ''}${S.length}</b>, обычно по ${f(q(S.map(x => x[1]), .5))}` : 'Продаж не было'); if (m.lok) W.push(nw.length ? `Новых дешёвых лотов <b>${nw.length}</b>` : 'Новых дешёвых лотов нет'); if (d) W.push(`Улучшили <b>${f(d.up)}</b>`);
  const cr = bd === null && !d ? '' : d?.burn ? `Сгорело в крафтах <b>${f(d.burn)}</b>` : bd === 0 ? 'Крафтов нет' : d ? 'Крафтов за час не было' : '', day = bd > 0 ? `${cr ? ', ' : 'Сгорело в крафтах '}за сутки ${f(bd)}` : ''; if (cr || day) W.push(cr + day); if (!d && z) W.push('Улучшения за час покажу позже, считаю');
  return { text: `<b>${esc(w.c)}</b>, рынок\n<blockquote>${L.join('\n') || 'Лотов сейчас нет'}</blockquote>${X.ord ? `\n${X.ord}\n` : ''}${ch.length ? '\nЦена ' + ch.join(', ') + '\n' : ''}${W.length ? `\n<b>За последний час</b>\n${W.join('\n')}` : ''}${nw.length ? `\n\n<b>Свежие лоты</b>\n${nw.slice(0, 3).map(x => `<a href="https://t.me/nft/${E(x.s)}">${f(x.p)}</a> ${esc(x.m || '')}${x.b ? ', ' + esc(x.b) : ''}, ${ago(now - x.t)}`).join('\n')}` : ''}\n\n<i>На ${clk(now)}, обновляю сам</i>`,
    reply_markup: { inline_keyboard: [[{ text: 'Новые лоты с оценкой', callback_data: `j:${nk(w.c)}:0:0` }], [{ text: 'Открыть на MRKT', url: mrkt(w.c) }, { text: 'Ордер', callback_data: `y:${nk(w.c)}:o` }], [{ text: 'Обновить', callback_data: `y:${nk(w.c)}:r` }, { text: 'Не следить', callback_data: `y:${nk(w.c)}:x` }]] } };
}
export const gone = c => ({ text: `<b>${esc(c)}</b>\nБольше не слежу за этим рынком.`, reply_markup: { inline_keyboard: [[{ text: 'Следить снова', callback_data: `y:${nk(c)}` }]] } });
// чужі ордери: '' — на будь-який подарунок колекції, b — на Black, o — на Onyx Black. Там, де є план, вони ж ідуть і до картки колекції
const KIND = { '': '', b: 'Black', o: 'Onyx Black' }, top = t => Math.max(t?.mrkt || 0, t?.portals || 0);
export async function orders(C, k, c, ask, now) { const O = {}; for (const z in KIND) { const t = await topsOf({ c, b: KIND[z] }, ask); if (!t) continue; O[z] = { ...t }; const kk = k + (z && '-' + z); if (C.P?.[kk]) C.B[kk] = { ...t, t: now }; } return O; }
export const topLine = t => { const a = [['MRKT', t?.mrkt], ['Portals', t?.portals]].filter(x => x[1] > 0).map(([n, p]) => `${n} <b>${f2(p)}</b>`); return a.length ? `Ордера: ${a.join(', ')}` : ''; };
// свій ордер і де новий ще дасть заробіток
export function ordLine(C, k) {
  const R = Object.keys(KIND).map(z => { const kk = k + (z && '-' + z), p = C.P?.[kk], o = p && mineOf(C.st.o, p), s = p && !o ? best(p, C.B?.[kk]) : null, n = z ? KIND[z] + ': ' : ''; return o ? `${n}твой стоит <b>${f2(o.p)}</b>` : s ? `${n}ставь <code>${s.p.toFixed(2)}</code> на ${s.mk === 'mrkt' ? 'MRKT' : 'Portals'}, заработок <b>${f(s.net)} TON</b>` : ''; }).filter(Boolean), know = Object.keys(KIND).some(z => C.P?.[k + (z && '-' + z)] && C.B?.[k + (z && '-' + z)]);
  return R.length ? '<b>Ордер для тебя</b>\n' + R.map(x => x[0].toUpperCase() + x.slice(1)).join('\n') : know ? 'Ставить ордер сейчас невыгодно' : '';
}

// ---- різкі зміни ----
// не частіше одного такого повідомлення на 3 години, по активності — на 6. Нове стрибання порівнюємо з ціною годину тому
export function event(w, m, now, use = 0, tops = null) {
  const a = w.a ||= {}, v = m.v, was = v ? w.p.filter(x => now - x[0] >= 40 * MIN && now - x[0] <= 80 * MIN).map(x => x[1]) : [], base = was.length ? q(was, .5) : 0, d = base ? v / base - 1 : 0, side = d <= -JUMP ? 'dn' : d >= JUMP ? 'up' : '', twice = side && m.side === side; m.side = side;
  const link = [[{ text: 'Показать рынок', callback_data: `y:${nk(w.c)}` }, { text: 'Открыть на MRKT', url: mrkt(w.c) }]], S = sold(m).filter(x => x[3]).length, z = w.q.at(-1), q1 = z && back(w.q, now, H), b = z && q1 ? diff(q1, z).burn : 0, bd = burnDay(w, now), ol = topLine(tops), say = (k, text) => ({ k, v: { text: ol ? text.replace('</blockquote>', '\n' + ol + '</blockquote>') : text, reply_markup: { inline_keyboard: link } } });
  if (twice && now - (a.p || 0) > QUIET) return say('p', `<b>${esc(w.c)} ${side === 'dn' ? 'дешевеет' : 'дорожает'}</b>\n<blockquote>За час <b>${pct(d)}</b>\nСейчас от <b>${f(v)}</b>, было ${f(base)}</blockquote>\n${side === 'dn' ? 'Ордер ставь ниже новой цены, старый мог стать слишком высоким' : 'Не догоняй цену ордером: сначала посмотри, удержится ли она'}`);
  if (now - (a.b || 0) > 2 * QUIET && b >= 20 && bd > 0 && b >= SURGE * bd / 24) return say('b', `<b>${esc(w.c)}: много крафтов</b>\n<blockquote>За час сгорело <b>${f(b)}</b>\nОбычно ${f(bd / 24)}</blockquote>\nДля крафта берут самые дешёвые, поэтому следи за нижней ценой`);
  if (now - (a.s || 0) > 2 * QUIET && use >= 1 && S >= 15 && S >= SURGE * use) return say('s', `<b>${esc(w.c)}: резко покупают</b>\n<blockquote>За час на MRKT и Portals <b>${m.more ? 'больше ' : ''}${S}</b> продаж\nОбычно ${f(use)}${v ? `\nСейчас от <b>${f(v)}</b>` : ''}</blockquote>`);
  return null;
}

// ---- цикл ----
export async function markets(C, { gs, send, edit, del = async () => {}, store, on = () => true, page = getPage, clock = Date.now, step = +(process.env.MKSTEP || 1500), every = +(process.env.MKEVERY || EVERY) }) {
  const sleep = ms => new Promise(r => setTimeout(r, ms)), A = C.ml ||= {}, F = {};
  const floors = async now => { if (F.t && now - F.t < every * .8) return; const get = async b => { const R = {}; for (const mk of ['mrkt', 'portals']) { const r = await gs(`history/floors?market=${mk}&${b}=true`); for (const [c, p] of Object.entries(r && typeof r === 'object' && !Array.isArray(r) ? r : {})) if (+p > 0) R[nk(c)] = Math.min(R[nk(c)] || 1e9, +p); } return R; }; F.black = await get('black'); F.onyx = await get('onyxBlack'); F.t = now; };
  while (on()) {
    try {
      for (const [id, c] of (C.st.mkx || []).splice(0)) { await edit(id, gone(c)); store(); }
      const W = C.st.mk || {}, now = clock(); C.wake = 0;
      // одразу відповідаємо по всіх нових, цифри підставимо за кілька секунд
      for (const [k, w] of Object.entries(W)) if (w.go) { const old = w.id, id = await send({ text: `<b>${esc(w.c)}</b>, рынок\nСобираю данные…` }); if (!id) { await sleep(5000); break; } w.go = 0; if (C.st.mk?.[k] !== w) { await edit(id, gone(w.c)); continue; } w.id = id; (A[k] ||= {}).now = 1; A[k].scr = 0; if (old) await del(old); store(); }
      const k = Object.keys(W).find(k => A[k]?.now) || Object.keys(W).find(k => now - (A[k]?.at || 0) >= every);
      if (k) {
        const w = W[k], m = A[k] ||= {}, live = () => C.st.mk?.[k] === w; m.at = now; m.now = 0; const busy = () => clock() - (m.scr || 0) < 30 * MIN; // у цьому повідомленні зараз відкриті нові лоти (lots.mjs) — не перебиваємо
        m.lok = await lots(m, w.c, gs, now, sleep); m.sok = await sales(m, w.c, gs.post, now); const any = [...(m.lmrkt || []), ...(m.lportals || []), ...(m.ltg || [])][0]?.s || Object.keys(m.s || {})[0]?.split(':')[0]; const z = any && qty(await page('https://t.me/nft/' + E(any)).catch(() => ''));
        m.v = m.lok ? level(m) : 0; if (m.v) w.p = thin([...w.p, [now, m.v]], now); if (z) w.q = thin([...w.q, [now, ...z]], now);
        await floors(now); const O = await orders(C, k, w.c, gs, now);
        if (live() && (m.lok || m.sok)) { const e0 = event(w, m, now, usual(C.M, w.c), O['']), e = e0?.k === 's' && now - (C.st.pm?.a?.[k] || 0) < 6 * H ? null : e0, id = e && await send(e.v); if (id) { w.a[e.k] = now; store(); console.log('ринок: різка зміна', e.k); } if (live() && w.id) { const v = view(w, m, { black: F.black?.[k], onyx: F.onyx?.[k], tops: O, ord: ordLine(C, k) }, now); m.last = v; if (!busy() && !await edit(w.id, v)) console.log('ринок: повідомлення не оновилось'); } }
        else if (live() && w.id && !m.bad) { m.bad = 1; if (!busy()) await edit(w.id, { text: `<b>${esc(w.c)}</b>, рынок\nМаркеты сейчас не отвечают, попробую через пару минут.` }); m.at = now - every + 2 * MIN; }
        if (m.lok || m.sok) m.bad = 0; if (!m.log) { m.log = 1; console.log('ринок: стежу, лоти', !!m.lok, 'продажі', !!m.sok, 'кількість', !!z); }
      }
    } catch (e) { console.log('ринок: помилка', e.message); }
    for (let t = 0; t < step && !C.wake; t += 200) await sleep(200);
  }
}
