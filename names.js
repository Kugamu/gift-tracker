// Сторінка «Юзернеймы»: читає готові дані з гілки names; введене імʼя оцінює сама, тією ж формулою, що й збирач
import * as U from './tools/uname.mjs?v=2'; import { color, HEX, BLACK } from './tools/ucol.mjs?v=1'; import { STYLES, MINI, own } from './tools/uname-gen.mjs?v=1';
const $ = i => document.getElementById(i), app = $('app'), tg = window.Telegram && Telegram.WebApp, inTg = !!tg && tg.platform !== 'unknown', APP = /[?&]a=1/.test(location.search);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])), LS = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} } };
const f = v => (v >= 10 ? Math.round(v) : Math.round(v * 10) / 10).toLocaleString('ru-RU'), buzz = () => { try { tg.HapticFeedback.selectionChanged(); } catch (e) {} }, min = () => Date.now() / 6e4;
const w = (n, a, b, c) => n % 10 === 1 && n % 100 !== 11 ? a : n % 10 > 1 && n % 10 < 5 && (n % 100 < 12 || n % 100 > 14) ? b : c;
const ago = t => { const m = Math.max(0, Math.round(min() - t)); return m < 1 ? 'сейчас' : m < 60 ? m + ' мин назад' : m < 1440 ? Math.floor(m / 60) + ' ч назад' : Math.floor(m / 1440) + ' дн назад'; }, left = t => { const m = Math.round(t - min()); return m < 1 ? 'вот-вот' : m < 60 ? 'через ' + m + ' мин' : m < 1440 ? 'через ' + Math.round(m / 60) + ' ч' : 'через ' + Math.round(m / 1440) + ' дн'; };
const RAW = 'https://raw.githubusercontent.com/Kugamu/gift-tracker/', API = 'https://api.github.com/repos/Kugamu/gift-tracker/contents/', SITE = 'https://fragment.com/', TC = { 'S+': 3, S: 2, A: 1, B: 0, C: 0 };
let D = LS.get('gifts.nm'), F = { k: 'gen', p: 50, t: '', s: 0, b: 0, g: '', fr: 1, ...(z => z?.v === 2 ? z : z ? { ...z, k: 'gen' } : {})(LS.get('gifts.nmf')), v: 2 }, q = '', far = 40, busy = false, bad = false, X = null, G = null, asked = false;

// ---- дані ----
const json = (u, h) => fetch(u, { cache: 'no-store', headers: h || {} }).then(r => r.ok ? r.json() : Promise.reject());
async function load() {
  if (busy) return; busy = true; $('ago').textContent = 'обновляю…'; let fresh = false; const take = j => { if (Array.isArray(j?.L) && !(D && j.t <= D.t)) { D = j; G = null; LS.set('gifts.nm', j); fresh = true; } };
  await Promise.all([json(RAW + 'names/names.json?' + Date.now()).then(take).catch(() => {}), json(API + 'names.json?ref=names', { Accept: 'application/vnd.github.raw+json' }).then(take).catch(() => {})]); busy = false; bad = !D; stamp(); if (fresh || bad) draw();
}
const stamp = () => { $('ago').textContent = D ? ago(D.t) : ''; };
// словник потрібен лише тоді, коли імʼя вводять руками або дивляться схожі
const dict = async () => { if (X || asked) return; asked = true; try { X = U.lexicon(await (await fetch('names-seed.json?v=1')).json()); } catch (e) { asked = false; return; } if (q) list(); if ($('det').open) cur.t ? sheet(cur) : gsheet(cur); };
const mk = () => X && D && (G ||= U.market(D.S, X, D.t, D.C || {}));

// ---- імʼя на плашці свого кольору, як на картинці NFT ----
const CM = new Map(), col = u => { let c = CM.get(u); if (c === undefined) CM.set(u, c = color(u)); return c; }, blk = u => col(u) === BLACK;
const name = (u, fs) => `<span class="un${blk(u) ? ' k' : ''}" style="--pc:#${HEX[col(u)]}${fs ? ';--fs:' + fs : ''}"><b>@${esc(u)}</b></span>`, tr = t => `<span class="tr t${TC[t]}">${t}</span>`;
const O = r => ({ u: r[0], p: r[1], a: r[2], e: r[3], t: r[4], cap: r[5], lo: r[6], hi: r[7], i: r[8], s: r[9], seen: r[10], got: r[11] });
const cheap = o => o.p <= o.cap, near = o => o.p <= o.lo * (1 - U.FEE);
const word = o => cheap(o) ? (o.a ? 'пока дёшево' : 'дёшево') : 'брать до ' + f(o.cap);

// ---- список ----
const pass = o => (F.k === 'auc' ? o.a : !o.a) && (!F.p || o.p <= F.p) && (!F.t || (F.t === 'S' ? TC[o.t] > 1 : TC[o.t] > 0)) && (!F.s || o.u.length <= 8) && (!F.b || blk(o.u));
const chip = (k, v, t, on) => `<button type="button" data-a="set" data-k="${k}" data-v="${v}" aria-pressed="${on}">${t}</button>`;
const row = o => `<button type="button" class="row t${TC[o.t]}" data-a="open" data-k="${o.u}">${tr(o.t)}<span>${name(o.u)}<small>${o.a ? 'аукцион закончится ' + left(o.e) : o.i ? `дорого ушли ${Math.max(1, Math.round(o.s / 10))} из 10 похожих` : `одно слово, похожие от ${f(o.lo)} TON`}</small></span><span class="r"><span class="n">${f(o.p)}</span><small${cheap(o) ? ' class="ok"' : ''}>${word(o)}</small></span></button>`;
// до якої ціни брати чорне імʼя заради фону: 60% від того, за скільки такі йдуть зараз. Попиту немає — нуль
const bcap = () => D?.bk && D.bk.m >= D.bk.o * 1.3 ? Math.floor(D.bk.m * .6) : 0, plain = (u, t) => t + (blk(u) && bcap() ? ` Ценность только в фоне: дороже ${bcap()} TON не бери.` : ' Для перепродажи не бери.');
// чорні на продажу — усі підряд, навіть без сенсу: беруть їх заради фону
const K = () => (D?.K || []).map(r => ({ u: r[0], p: r[1], a: r[2], e: r[3], seen: r[4], k: r[2] ? 'a' : 's', kk: 1 })).filter(o => (!o.e || o.e > min()) && (F.k === 'auc' ? o.a : !o.a));
const krow = o => { const c = bcap(), ok = o.p <= c; return `<button type="button" class="row t0" data-a="kopen" data-k="${o.u}" style="grid-template-columns:minmax(0,1fr) auto"><span>${name(o.u)}<small>${o.a && o.e ? 'аукцион закончится ' + left(o.e) : `проверено ${ago(o.seen)}`}</small></span><span class="r"><span class="n">${f(o.p)}</span><small${ok ? ' class="ok"' : ''}>${ok ? o.a ? 'пока дёшево' : 'дёшево' : c ? 'брать до ' + c : 'TON'}</small></span></button>`; };
const ktip = L => { const c = bcap(), n = L.filter(o => o.p <= c).length, free = (D.B || []).some(x => x[3] === 'f'); return `<p class="tip">${!c ? 'Чёрные сейчас не дороже остальных. Ради фона не бери.' : n ? `Дешёвых чёрных: <b>${n}</b>. Их забирают за минуты.` : `Чёрных до ${c} TON сейчас нет: их забирают сразу.`}${free && !n ? ' <button type="button" class="lk" data-a="set" data-k="k" data-v="gen">Возьми свободный ник</button>' : ''}</p>`; };
function look() { // введене імʼя
  const u = q.replace(/^@/, '').toLowerCase(), have = (D.L || []).map(O).find(o => o.u === u); if (!/^[a-z0-9_]{4,32}$/.test(u) || have) return ''; const go = `<button type="button" data-a="site" data-k="username/${u}">Посмотреть @${esc(u)} на Fragment</button>`; if (!X) { dict(); return `<div class="chk">${name(u)}<p>Считаю…</p></div>`; }
  const c = U.cls(u, X), v = c && mk() && U.value(u, c, G); return `<div class="chk t${v ? TC[v.t] : 0}">${name(u)}<p>${blk(u) ? 'Фон чёрный, такой выпадает 1 имени из 20. ' : ''}${v ? v.t === 'C' ? plain(u, 'Обычное имя, такие редко перепродают.') : `${tr(v.t)} Бери до ${f(v.cap)} TON. Похожие уходят за ${f(v.lo)}–${f(v.hi)}, но небыстро.` : plain(u, 'Ходовых слов в нём не вижу.')}</p>${go}</div>`;
}
function list() {
  if (!D) { $('app').innerHTML = `<div class="none">${bad ? 'Данные пока не загрузились.<button type="button" data-a="load">Попробовать ещё раз</button>' : 'Загружаю имена…'}</div>`; return; }
  const s = q.replace(/^@/, '').toLowerCase(), gen = F.k === 'gen', A = D.L.map(O).filter(o => !o.e || o.e > min()), sold = F.k === 'sold', L = sold ? D.S.filter(x => s ? x[0].includes(s) : !F.b || blk(x[0])) : A.filter(o => (!s || o.u.includes(s)) && (s ? (F.k === 'auc' ? o.a : !o.a) : pass(o))), at = app.querySelector('.chips')?.scrollLeft || 0;
  const seg = `<div class="seg">${[['gen', 'Генератор'], ['buy', 'Купить'], ['auc', 'Аукционы'], ['sold', 'Продано']].map(([k, t]) => `<button type="button" data-a="set" data-k="k" data-v="${k}" aria-pressed="${F.k === k}">${t}</button>`).join('')}</div>`;
  if (gen) { app.innerHTML = (s ? look() : '') + seg + gens(s); const c = app.querySelector('.chips'); if (c) c.scrollLeft = at; return; }
  const chips = s ? '' : `<div class="chips">${chip('b', 1, 'Чёрный фон', !!F.b)}${sold || F.b ? '' : `<s></s>${[[20, 'до 20 TON'], [50, 'до 50'], [100, 'до 100'], [0, 'любая цена']].map(([v, t]) => chip('p', v, t, F.p === v)).join('')}<s></s>${chip('t', 'S', 'S и S+', F.t === 'S')}${chip('t', 'A', 'от A', F.t === 'A')}${chip('s', 1, 'до 8 букв', !!F.s)}`}</div>`;
  const ks = F.b && !sold && !s, Z = ks ? K() : null; const body = ks ? ktip(Z) + (Z.length ? Z.slice(0, far).map(krow).join('') : `<div class="none">${F.k === 'auc' ? 'Чёрных на аукционе до 60 TON нет.' : 'Чёрных до 60 TON пока не видно.'}</div>`) : sold ? L.slice(0, far).map(x => `<button type="button" class="row t0" data-a="site" data-k="username/${x[0]}" style="grid-template-columns:minmax(0,1fr) auto"><span>${name(x[0])}<small>${ago(x[2])}</small></span><span class="r"><span class="n">${f(x[1])}</span></span></button>`).join('') : L.slice(0, far).map(row).join('');
  const none = s ? 'С этим словом ничего недорогого не нашлось.' : F.k === 'auc' ? 'Подходящих аукционов сейчас нет.' : 'Под этот фильтр сейчас ничего нет.', reset = s ? '' : '<button type="button" data-a="reset">Сбросить фильтр</button>', all = s ? `<button type="button" class="more" data-a="site" data-k="?query=${encodeURIComponent(s)}&amp;filter=${F.k === 'auc' ? 'auction' : F.k === 'sold' ? 'sold' : 'sale'}">Искать «${esc(s.length > 14 ? s.slice(0, 13) + '…' : s)}» на Fragment</button>` : '';
  app.innerHTML = (s ? look() : '') + seg + chips + (body || `<div class="none">${none}${reset}</div>`) + ((Z || L).length > far ? `<button type="button" class="more" data-a="more">Показать ещё</button>` : '') + all
    + `<p class="note">${ks ? 'Чёрный фон выпадает 1 имени из 20. Такие имена покупают ради фона, смысл слова почти не важен. Спрос появился в конце декабря и может пропасть.' : sold ? 'Продажи от 30 TON за год. Дешевле обычно продают первый раз, цену имени это не показывает.' : '«Дорого» — от 30 TON. Чем чаще так уходят похожие имена, тем выше тир. Fragment берёт 5% с продажи.'} Частота слов: <a href="https://www.datamuse.com/api/" target="_blank" rel="noopener">Datamuse</a>.</p>`; const c = app.querySelector('.chips'); if (c) c.scrollLeft = at;
}
// ---- генератор: стан імені перевіряє збирач (names.mjs), тут лише роздаємо; своє слово підставляємо в ті самі набори ----
const ST = { f: () => 'свободно', s: p => f(p) + ' TON', a: p => 'аукцион, ' + f(p) + ' TON', v: p => 'от ' + f(p) + ' TON', '': () => 'не проверено' }, RK = { f: 0, s: 1, a: 1, '': 2, v: 3 };
const B = r => ({ u: r[0], g: r[1], i: r[2], k: r[3], p: r[4], seen: r[5] }); let deck = [], key = '', off = 0;
function pick(s) { // колода: перемішана, доки не зміниться фільтр або не натиснуть «Ещё»
  const all = (D?.B || []).map(B), k = [s, F.g, F.fr, D?.t].join(); if (k === key) return deck; key = k; off = 0;
  if (s) { const M = new Map(all.map(o => [o.u, o])), no = new Set((D?.bt || '').split(' ')); deck = own(s.replace(/[^a-z0-9]/g, '')).filter(([u]) => !no.has(u)).map(([u, i]) => M.get(u) || { u, i, k: '', p: 0 }).sort((a, b) => RK[a.k] - RK[b.k] || a.u.length - b.u.length); return deck; }
  deck = mix(all.filter(o => (!F.g || o.g === F.g) && (!F.fr || o.k === 'f'))); return deck;
}
const mix = L => L.map(o => [RK[o.k] + Math.random(), o]).sort((a, b) => a[0] - b[0]).map(x => x[1]); // спершу вільні, далі виставлені, наприкінці дорогі від самого Telegram
const at = i => deck[(off + i) % deck.length], nft = o => `<button type="button" class="nft" data-a="gen" data-k="${o.u}">${name(o.u)}<small class="${o.k}">${ST[o.k](o.p)}</small></button>`;
const pulse = () => D?.bk && D.bk.m >= D.bk.o * 1.3 ? `Чёрные сейчас уходят дороже: в среднем за <b>${f(D.bk.m)} TON</b>, остальные за ${f(D.bk.o)}.${D.bk.w && Math.abs(D.bk.w / D.bk.m - 1) > .12 ? ` Вчера было ${f(D.bk.w)}.` : ''}` : 'Чёрный фон выпадает 1 имени из 20. Его задают сами буквы, поменять нельзя.';
function gens(s) {
  pick(s); const n = (D.B || []).filter(x => x[3] === 'f').length, chips = s ? '' : `<div class="chips">${chip('fr', 1, `Свободные ${n || ''}`, !!F.fr)}<s></s>${[['', 'Все'], ['mini', MINI], ...Object.entries(STYLES).map(([k, x]) => [k, x.n])].map(([k, t]) => chip('g', k, t, F.g === k)).join('')}</div>`;
  const L = s ? deck.slice(0, far) : Array.from({ length: Math.min(12, Math.max(0, deck.length - 1)) }, (_, i) => at(i + 1));
  return `${chips}<p class="tip">${s ? `Чёрный фон со словом «${esc(s)}»` : pulse()}</p>${L.length ? `<div class="gr">${L.map(nft).join('')}</div>` : deck.length ? '' : `<div class="none">${s ? 'С этим словом чёрных имён не вышло. Попробуй другое.' : n ? 'В этом стиле свободных пока нет.<button type="button" data-a="set" data-k="fr" data-v="1">Показать и платные</button>' : 'Проверяю имена, загляни через несколько минут.'}</div>`}${s ? deck.length > far ? '<button type="button" class="more" data-a="more">Показать ещё</button>' : '' : deck.length > 13 ? '<button type="button" class="more" data-a="roll">Ещё ники</button>' : ''}<p class="note">Свободно — значит, имени нет на Fragment и у него нет владельца в Telegram. Точно скажет сам Telegram, когда будешь его занимать.</p>`;
}
const SAY = { f: 'Похоже, свободно. Занять можно бесплатно', s: p => `Продаётся за ${f(p)} TON`, a: p => `Идёт аукцион, ставка ${f(p)} TON`, v: p => `Продаёт Telegram, ставка от ${f(p)} TON`, '': 'Свободно ли, ещё не проверено' }, say = o => typeof SAY[o.k] === 'function' ? SAY[o.k](o.p) : SAY[o.k];
function ghero() { pick(q.replace(/^@/, '').toLowerCase()); const o = deck.length ? at(0) : null; return o ? `<div class="top">${name(o.u, size(o.u))}<span class="st ${o.k}">${say(o)}</span><div class="act"><button type="button" class="m" data-a="gen" data-k="${o.u}">${o.k === 'f' ? 'Как забрать' : 'Подробнее'}</button><button type="button" data-a="roll">Ещё ники</button></div></div>` : '<span class="top"><span class="fact">Подбираю ники с чёрным фоном</span></span>'; }
let rt; function roll() { off = (off + 13) % Math.max(1, deck.length); if (off < 13) deck = mix(deck); last = ''; hero(); list(); const b = $('hero').querySelector('.un b'), u = deck.length && at(0).u; if (!b || !u || matchMedia('(prefers-reduced-motion:reduce)').matches) return; let n = 0; clearInterval(rt); rt = setInterval(() => { b.textContent = '@' + u.slice(0, n) + [...u.slice(n)].map(() => 'abcdefghiklmnoprstuvxyz'[Math.random() * 23 | 0]).join(''); if (n++ >= u.length) { clearInterval(rt); b.textContent = '@' + u; } }, 32); }

// шапка — ник із генератора або найкраще, що продається
const size = u => Math.max(17, Math.min(38, Math.floor(Math.min(innerWidth - 32, 568) / ((u.length + 1) * .63 + .95)))) + 'px';
const tone = u => { const c = u ? HEX[col(u)] : '111518', m = [0x24, 0x38, 0x45], k = c === HEX[BLACK] ? 0 : .42; return '#' + m.map((v, i) => Math.round(v * (1 - k) + parseInt(c.slice(i * 2, i * 2 + 2), 16) * k).toString(16).padStart(2, '0')).join(''); };
let last = ''; function hero() {
  const st = $('stage').style, paint = u => { st.setProperty('--c1', tone(u)); st.setProperty('--c2', '#16222c'); try { tg.setHeaderColor('#16222c'); } catch (e) {} }; if (F.k === 'gen') { paint(''); const h = ghero(); if (h !== last) $('hero').innerHTML = last = h; return; }
  const A = (D?.L || []).map(O).filter(o => !o.a && (!o.e || o.e > min()) && (!F.b || blk(o.u))), kz = F.b && F.k === 'buy' && K()[0], o = kz || A.find(o => cheap(o) && TC[o.t] > 0) || A.filter(o => TC[o.t] > 0).sort((a, b) => a.p / a.cap - b.p / b.cap)[0] || A[0]; paint(o?.u);
  const h = kz ? `<button type="button" class="top" data-a="kopen" data-k="${o.u}">${name(o.u, size(o.u))}<span class="pr"><span class="n">${f(o.p)}<small>TON</small></span></span><span class="fact">Самый дешёвый чёрный.${bcap() ? ` Ради фона бери до ${bcap()} TON` : ''}</span></button>` : o ? `<button type="button" class="top t${TC[o.t]}" data-a="open" data-k="${o.u}">${name(o.u, size(o.u))}<span class="pr">${tr(o.t)}<span class="n">${f(o.p)}<small>TON</small></span></span><span class="fact">${cheap(o) ? `Похожие уходят за ${f(o.lo)}–${f(o.hi)} TON, но небыстро. Бери до ${f(o.cap)}` : `Ближе всех к хорошей цене. Бери до ${f(o.cap)} TON`}</span></button>` : '<span class="top"><span class="fact">Собираю имена с Fragment</span></span>'; if (h !== last) $('hero').innerHTML = last = h;
}
const draw = () => { hero(); list(); };

// ---- картка ----
let cur = null; function sheet(o) {
  cur = o; const lo = Math.min(o.p, o.cap) * .62, hi = Math.max(o.p, o.hi) * 1.35, x = v => Math.max(0, Math.min(100, Math.log(v / lo) / Math.log(hi / lo) * 100)), c = X && U.cls(o.u, X), L = c && mk() ? U.like(o.u, c, G) : null; if (!X) dict();
  const say = o.a ? cheap(o) ? `Аукцион закончится ${left(o.e)}. Ставь не выше ${f(o.cap)} TON.` : `Ставка уже выше, чем стоит платить. Бери такое до ${f(o.cap)} TON.` : cheap(o) ? `Можно брать, если готов ждать. Похожие уходят за ${f(o.lo)}–${f(o.hi)} TON.` : near(o) ? `Для перепродажи дороговато. Жди до ${f(o.cap)} TON.` : `Дорого. Такое бери до ${f(o.cap)} TON.`;
  $('det').className = 't' + TC[o.t]; $('det').innerHTML = `${name(o.u, size(o.u))}<p class="say">${tr(o.t)} ${blk(o.u) ? 'Фон чёрный, 1 из 20. ' : ''}${say}</p>
<div class="rul"><em style="${x(o.p) > 60 ? `right:${100 - x(o.p)}%` : `left:${x(o.p)}%`}">${f(o.p)} TON</em><b><i class="lo" style="width:${x(o.cap)}%"></i><i class="se" style="left:${x(o.lo)}%;right:${100 - x(o.hi)}%"></i><i class="at" style="left:${x(o.p)}%"></i></b><span style="right:${100 - x(o.cap)}%">до ${f(o.cap)}</span><span style="${x(o.lo) > 52 ? 'right:0' : `left:${x(o.lo)}%`}">похожие ${f(o.lo)}–${f(o.hi)}</span></div>
${o.got ? `<p class="note" style="margin:0">Владелец купил его за ${f(o.got)} TON.</p>` : ''}${L?.length ? `<h2>Похожие продажи</h2><dl class="like">${L.map(([u, p]) => `<dt>@${esc(u)}</dt><dd>${f(p)} TON</dd>`).join('')}</dl>` : ''}
<button type="button" class="go" data-a="site" data-k="username/${o.u}">${o.a ? 'Открыть аукцион на Fragment' : 'Открыть на Fragment'}</button><p class="note">${TC[o.t] > 0 ? 'Такие имена, купленные дёшево, перепродают дорого примерно в 1 случае из 5, обычно через 5 месяцев.' : 'Обычные имена перепродают дорого примерно в 1 случае из 12, обычно через 5 месяцев.'} Бери только на свободные деньги.</p>`;
  show();
}
const show = () => { if (!$('det').open) { $('det').showModal(); document.activeElement.blur(); } $('det').scrollTop = 0; };
// картка ніка з генератора: що це і що з ним зробити
function gsheet(o) {
  cur = o; const c = X && U.cls(o.u, X), v = c && mk() && U.value(o.u, c, G), pay = D.bk && D.bk.m >= D.bk.o * 1.3 ? ` Чёрные сейчас уходят в среднем за ${f(D.bk.m)} TON.` : ''; if (!X) dict(); $('det').className = 't' + (v ? TC[v.t] : 0);
  $('det').innerHTML = `${name(o.u, size(o.u))}<p class="say">${v && v.t !== 'C' ? tr(v.t) + ' ' : ''}${say(o)}.${v && v.t !== 'C' ? ` Похожие уходят за ${f(v.lo)}–${f(v.hi)} TON, но небыстро.` : pay}${o.k === 's' || o.k === 'a' ? !bcap() ? ' Ради фона не бери.' : o.p <= bcap() ? ' Ради фона брать можно.' : ` Ради фона бери до ${bcap()} TON.` : ''}</p>
${o.k === 'f' ? `<ol class="steps"><li>Создай в Telegram публичный канал с этим именем. Приняло — оно твоё, бесплатно.</li><li>Чтобы сделать из него NFT с чёрным фоном, выставь имя на аукцион на Fragment. Сразу не получится: Telegram ждёт, пока ты им какое-то время повладеешь, и нужен пароль 2FA.</li><li>Первая ставка, около 10 TON, твоя. Не перебьют — имя у тебя, комиссия около 5,5 TON. Перебьют — получишь деньги.</li></ol>` : ''}
<button type="button" class="go" data-a="${o.k === 'f' ? 'copy' : 'site'}" data-k="${o.k === 'f' ? o.u : 'username/' + o.u}">${o.k === 'f' ? 'Скопировать имя' : o.k ? 'Открыть на Fragment' : 'Проверить на Fragment'}</button><button type="button" class="go s" data-a="${o.k === 'f' ? 'site' : 'copy'}" data-k="${o.k === 'f' ? 'username/' + o.u : o.u}">${o.k === 'f' ? 'Проверить на Fragment' : 'Скопировать имя'}</button>${o.seen ? `<p class="note">Проверено ${ago(o.seen)}. Продажа не гарантирована: спрос на чёрный фон появился недавно.</p>` : ''}`; show();
}
let tt; const toast = s => { $('toast').textContent = s; $('toast').classList.add('on'); clearTimeout(tt); tt = setTimeout(() => $('toast').classList.remove('on'), 1600); };
const copy = async u => { try { await navigator.clipboard.writeText(u); } catch (e) { const t = document.createElement('textarea'); t.value = u; t.style.cssText = 'position:fixed;opacity:0'; $('det').append(t); t.select(); const ok = document.execCommand('copy'); t.remove(); if (!ok) return toast('Не скопировалось: ' + u); } $('det').open ? ($('det').querySelector('[data-a=copy]').textContent = 'Скопировано') : toast('Скопировано'); };

// ---- дотики ----
const site = u => { u = SITE + u; try { if (inTg) return tg.openLink(u); } catch (e) {} open(u, '_blank', 'noopener'); };
const back = () => { if ($('det').open) return $('det').close(); if (APP) { try { tg.BackButton.hide(); } catch (e) {} if (history.length > 1) history.back(); else location.replace('./'); } }; try { tg.BackButton.onClick(back); if (APP) tg.BackButton.show(); } catch (e) {} $('back').hidden = !APP;
const act = { load, back, roll, copy, gen: k => { const o = deck.find(x => x.u === k); if (o) gsheet(o); }, kopen: k => { const r = D.L.find(x => x[0] === k), o = K().find(x => x.u === k); if (r) sheet(O(r)); else if (o) gsheet(o); }, more: () => { far += 60; list(); }, site, open: k => { const r = D.L.find(x => x[0] === k); if (r) sheet(O(r)); }, reset: () => { F = { ...F, p: 0, t: '', s: 0, b: 0 }; keep(); }, set: (k, v) => { if (k === 'k') F.k = v; else if (k === 'g') F.g = v; else if (k === 'fr') F.fr = F.fr ? 0 : 1; else if (k === 'b') F.b = F.b ? 0 : 1; else if (k === 'p') F.p = +v; else if (k === 't') F.t = F.t === v ? '' : v; else F.s = F.s ? 0 : 1; keep(); } };
const keep = () => { LS.set('gifts.nmf', F); far = 40; hint(); draw(); }, hint = () => { $('q').placeholder = F.k === 'gen' ? 'Своё слово, например ton' : 'Слово или готовое имя'; };
document.addEventListener('click', e => { const t = e.target.closest('[data-a]'); if (!t) { if (e.target.tagName === 'DIALOG') e.target.close(); return; } buzz(); act[t.dataset.a]?.(t.dataset.k, t.dataset.v); });
let qt; $('q').addEventListener('input', e => { clearTimeout(qt); qt = setTimeout(() => { q = e.target.value.trim().replace(/\s+/g, ''); far = 40; draw(); }, 140); }); $('q').addEventListener('keydown', e => { if (e.key === 'Enter') e.target.blur(); });

// ---- початок ----
const theme = () => { const t = APP ? LS.get('gifts.theme') || 'dark' : 'auto'; document.documentElement.classList.toggle('light', t === 'light' || t === 'auto' && (inTg ? tg.colorScheme === 'light' : matchMedia('(prefers-color-scheme: light)').matches)); };
theme(); if (inTg) { tg.ready(); tg.expand(); try { tg.disableVerticalSwipes(); } catch (e) {} tg.onEvent('themeChanged', theme); } else matchMedia('(prefers-color-scheme: light)').addEventListener?.('change', theme);
hint(); stamp(); draw(); load(); setInterval(stamp, 2e4); setInterval(() => { if (!document.hidden) load(); }, 3e5); document.addEventListener('visibilitychange', () => { if (!document.hidden && D && min() - D.t > 6) load(); }); addEventListener('resize', () => { last = ''; hero(); });
