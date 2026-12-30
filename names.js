// Сторінка «Юзернеймы»: читає готові дані з гілки names; введене імʼя оцінює сама, тією ж формулою, що й збирач
import * as U from './tools/uname.mjs?v=2';
const $ = i => document.getElementById(i), app = $('app'), tg = window.Telegram && Telegram.WebApp, inTg = !!tg && tg.platform !== 'unknown', APP = /[?&]a=1/.test(location.search);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])), LS = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} } };
const f = v => (v >= 10 ? Math.round(v) : Math.round(v * 10) / 10).toLocaleString('ru-RU'), buzz = () => { try { tg.HapticFeedback.selectionChanged(); } catch (e) {} }, min = () => Date.now() / 6e4;
const w = (n, a, b, c) => n % 10 === 1 && n % 100 !== 11 ? a : n % 10 > 1 && n % 10 < 5 && (n % 100 < 12 || n % 100 > 14) ? b : c;
const ago = t => { const m = Math.max(0, Math.round(min() - t)); return m < 1 ? 'сейчас' : m < 60 ? m + ' мин назад' : m < 1440 ? Math.floor(m / 60) + ' ч назад' : Math.floor(m / 1440) + ' дн назад'; }, left = t => { const m = Math.round(t - min()); return m < 1 ? 'вот-вот' : m < 60 ? 'через ' + m + ' мин' : m < 1440 ? 'через ' + Math.round(m / 60) + ' ч' : 'через ' + Math.round(m / 1440) + ' дн'; };
const RAW = 'https://raw.githubusercontent.com/Kugamu/gift-tracker/', API = 'https://api.github.com/repos/Kugamu/gift-tracker/contents/', SITE = 'https://fragment.com/', TC = { 'S+': 3, S: 2, A: 1, B: 0, C: 0 }, BG = [['#3a3e46', '#202329'], ['#2b5d8f', '#12283f'], ['#5a3f94', '#251a43'], ['#8a6412', '#33250a']];
let D = LS.get('gifts.nm'), F = { k: 'buy', p: 50, t: '', s: 0, ...(LS.get('gifts.nmf') || {}) }, q = '', far = 40, busy = false, bad = false, X = null, G = null, asked = false;

// ---- дані ----
const json = (u, h) => fetch(u, { cache: 'no-store', headers: h || {} }).then(r => r.ok ? r.json() : Promise.reject());
async function load() {
  if (busy) return; busy = true; $('ago').textContent = 'обновляю…'; let fresh = false; const take = j => { if (Array.isArray(j?.L) && !(D && j.t <= D.t)) { D = j; G = null; LS.set('gifts.nm', j); fresh = true; } };
  await Promise.all([json(RAW + 'names/names.json?' + Date.now()).then(take).catch(() => {}), json(API + 'names.json?ref=names', { Accept: 'application/vnd.github.raw+json' }).then(take).catch(() => {})]); busy = false; bad = !D; stamp(); if (fresh || bad) draw();
}
const stamp = () => { $('ago').textContent = D ? ago(D.t) : ''; };
// словник потрібен лише тоді, коли імʼя вводять руками або дивляться схожі
const dict = async () => { if (X || asked) return; asked = true; try { X = U.lexicon(await (await fetch('names-seed.json?v=1')).json()); } catch (e) { asked = false; return; } if (q) list(); if ($('det').open) sheet(cur); };
const mk = () => X && D && (G ||= U.market(D.S, X, D.t, D.C || {}));

// ---- імʼя: друге слово іншим тоном ----
const name = (u, i) => '<u>@</u>' + (i ? esc(u.slice(0, i)) + '<i>' + esc(u.slice(i)) + '</i>' : esc(u)), tr = t => `<span class="tr t${TC[t]}">${t}</span>`;
const O = r => ({ u: r[0], p: r[1], a: r[2], e: r[3], t: r[4], cap: r[5], lo: r[6], hi: r[7], i: r[8], s: r[9], seen: r[10], got: r[11] });
const cheap = o => o.p <= o.cap, near = o => o.p <= o.lo * (1 - U.FEE);
const word = o => cheap(o) ? (o.a ? 'пока дёшево' : 'дёшево') : 'брать до ' + f(o.cap);

// ---- список ----
const pass = o => (F.k === 'auc' ? o.a : !o.a) && (!F.p || o.p <= F.p) && (!F.t || (F.t === 'S' ? TC[o.t] > 1 : TC[o.t] > 0)) && (!F.s || o.u.length <= 8);
const chip = (k, v, t, on) => `<button type="button" data-a="set" data-k="${k}" data-v="${v}" aria-pressed="${on}">${t}</button>`;
const row = o => `<button type="button" class="row t${TC[o.t]}" data-a="open" data-k="${o.u}">${tr(o.t)}<span><span class="un">${name(o.u, o.i)}</span><small>${o.a ? 'аукцион закончится ' + left(o.e) : o.i ? `дорого ушли ${Math.max(1, Math.round(o.s / 10))} из 10 похожих` : `одно слово, похожие от ${f(o.lo)} TON`}</small></span><span class="r"><span class="n">${f(o.p)}</span><small${cheap(o) ? ' class="ok"' : ''}>${word(o)}</small></span></button>`;
function look() { // введене імʼя
  const u = q.replace(/^@/, '').toLowerCase(), have = (D.L || []).map(O).find(o => o.u === u); if (!/^[a-z0-9_]{4,32}$/.test(u) || have) return ''; const go = `<button type="button" data-a="site" data-k="username/${u}">Посмотреть @${esc(u)} на Fragment</button>`; if (!X) { dict(); return `<div class="chk"><span class="un">${name(u, 0)}</span><p>Считаю…</p></div>`; }
  const c = U.cls(u, X), v = c && mk() && U.value(u, c, G); return `<div class="chk t${v ? TC[v.t] : 0}"><span class="un">${name(u, c?.a ? c.a.length : 0)}</span><p>${v ? v.t === 'C' ? 'Обычное имя, такие редко перепродают. Для перепродажи не бери.' : `${tr(v.t)} Бери до ${f(v.cap)} TON. Похожие уходят за ${f(v.lo)}–${f(v.hi)}, но небыстро.` : 'Ходовых слов в нём не вижу. Для перепродажи не бери.'}</p>${go}</div>`;
}
function list() {
  if (!D) { $('app').innerHTML = `<div class="none">${bad ? 'Данные пока не загрузились.<button type="button" data-a="load">Попробовать ещё раз</button>' : 'Загружаю имена…'}</div>`; return; }
  const s = q.replace(/^@/, '').toLowerCase(), A = D.L.map(O).filter(o => !o.e || o.e > min()), sold = F.k === 'sold', L = sold ? D.S.filter(x => !s || x[0].includes(s)) : A.filter(o => (!s || o.u.includes(s)) && (s ? (F.k === 'auc' ? o.a : !o.a) : pass(o))), at = app.querySelector('.chips')?.scrollLeft || 0;
  const seg = `<div class="seg">${[['buy', 'Купить'], ['auc', 'Аукционы'], ['sold', 'Продано']].map(([k, t]) => `<button type="button" data-a="set" data-k="k" data-v="${k}" aria-pressed="${F.k === k}">${t}</button>`).join('')}</div>`;
  const chips = s || sold ? '' : `<div class="chips">${[[20, 'до 20 TON'], [50, 'до 50'], [100, 'до 100'], [0, 'любая цена']].map(([v, t]) => chip('p', v, t, F.p === v)).join('')}<s></s>${chip('t', 'S', 'S и S+', F.t === 'S')}${chip('t', 'A', 'от A', F.t === 'A')}${chip('s', 1, 'до 8 букв', !!F.s)}</div>`;
  const body = sold ? L.slice(0, far).map(x => `<button type="button" class="row t0" data-a="site" data-k="username/${x[0]}" style="grid-template-columns:minmax(0,1fr) auto"><span><span class="un">${name(x[0], 0)}</span><small>${ago(x[2])}</small></span><span class="r"><span class="n">${f(x[1])}</span></span></button>`).join('') : L.slice(0, far).map(row).join('');
  const none = s ? 'С этим словом ничего недорогого не нашлось.' : F.k === 'auc' ? 'Подходящих аукционов сейчас нет.' : 'Под этот фильтр сейчас ничего нет.', reset = s || sold ? '' : '<button type="button" data-a="reset">Сбросить фильтр</button>', all = s ? `<button type="button" class="more" data-a="site" data-k="?query=${encodeURIComponent(s)}&amp;filter=${F.k === 'auc' ? 'auction' : F.k === 'sold' ? 'sold' : 'sale'}">Искать «${esc(s.length > 14 ? s.slice(0, 13) + '…' : s)}» на Fragment</button>` : '';
  app.innerHTML = (s ? look() : '') + seg + chips + (body || `<div class="none">${none}${reset}</div>`) + (L.length > far ? `<button type="button" class="more" data-a="more">Показать ещё</button>` : '') + all
    + `<p class="note">${sold ? 'Продажи от 30 TON за год. Дешевле обычно продают первый раз, цену имени это не показывает.' : '«Дорого» — от 30 TON. Чем чаще так уходят похожие имена, тем выше тир. Fragment берёт 5% с продажи.'} Частота слов: <a href="https://www.datamuse.com/api/" target="_blank" rel="noopener">Datamuse</a>.</p>`; const c = app.querySelector('.chips'); if (c) c.scrollLeft = at;
}
// шапка — найкраще зараз
const size = u => Math.max(20, Math.min(44, Math.floor(Math.min(innerWidth - 32, 568) / ((u.length + 1) * .64)))) + 'px';
let last = ''; function hero() {
  const A = (D?.L || []).map(O).filter(o => !o.a && (!o.e || o.e > min())), o = A.find(o => cheap(o) && TC[o.t] > 0) || A.filter(o => TC[o.t] > 0).sort((a, b) => a.p / a.cap - b.p / b.cap)[0] || A[0], z = BG[o ? TC[o.t] : 1], st = $('stage').style; st.setProperty('--c1', z[0]); st.setProperty('--c2', z[1]); try { tg.setHeaderColor(z[1]); } catch (e) {}
  const h = o ? `<button type="button" class="top t${TC[o.t]}" data-a="open" data-k="${o.u}"><span class="un" style="--fs:${size(o.u)}">${name(o.u, o.i)}</span><span class="pr">${tr(o.t)}<span class="n">${f(o.p)}<small>TON</small></span></span><span class="fact">${cheap(o) ? `Похожие уходят за ${f(o.lo)}–${f(o.hi)} TON, но небыстро. Бери до ${f(o.cap)}` : `Ближе всех к хорошей цене. Бери до ${f(o.cap)} TON`}</span></button>` : '<span class="top"><span class="fact">Собираю имена с Fragment</span></span>'; if (h !== last) $('hero').innerHTML = last = h;
}
const draw = () => { hero(); list(); };

// ---- картка ----
let cur = null; function sheet(o) {
  cur = o; const lo = Math.min(o.p, o.cap) * .62, hi = Math.max(o.p, o.hi) * 1.35, x = v => Math.max(0, Math.min(100, Math.log(v / lo) / Math.log(hi / lo) * 100)), c = X && U.cls(o.u, X), L = c && mk() ? U.like(o.u, c, G) : null; if (!X) dict();
  const say = o.a ? cheap(o) ? `Аукцион закончится ${left(o.e)}. Ставь не выше ${f(o.cap)} TON.` : `Ставка уже выше, чем стоит платить. Бери такое до ${f(o.cap)} TON.` : cheap(o) ? `Можно брать, если готов ждать. Похожие уходят за ${f(o.lo)}–${f(o.hi)} TON.` : near(o) ? `Для перепродажи дороговато. Жди до ${f(o.cap)} TON.` : `Дорого. Такое бери до ${f(o.cap)} TON.`;
  $('det').className = 't' + TC[o.t]; $('det').innerHTML = `<span class="un" style="--fs:${size(o.u)}">${name(o.u, o.i)}</span><p class="say">${tr(o.t)} ${say}</p>
<div class="rul"><em style="${x(o.p) > 60 ? `right:${100 - x(o.p)}%` : `left:${x(o.p)}%`}">${f(o.p)} TON</em><b><i class="lo" style="width:${x(o.cap)}%"></i><i class="se" style="left:${x(o.lo)}%;right:${100 - x(o.hi)}%"></i><i class="at" style="left:${x(o.p)}%"></i></b><span style="right:${100 - x(o.cap)}%">до ${f(o.cap)}</span><span style="${x(o.lo) > 52 ? 'right:0' : `left:${x(o.lo)}%`}">похожие ${f(o.lo)}–${f(o.hi)}</span></div>
${o.got ? `<p class="note" style="margin:0">Владелец купил его за ${f(o.got)} TON.</p>` : ''}${L?.length ? `<h2>Похожие продажи</h2><dl class="like">${L.map(([u, p]) => `<dt>@${esc(u)}</dt><dd>${f(p)} TON</dd>`).join('')}</dl>` : ''}
<button type="button" class="go" data-a="site" data-k="username/${o.u}">${o.a ? 'Открыть аукцион на Fragment' : 'Открыть на Fragment'}</button><p class="note">${TC[o.t] > 0 ? 'Такие имена, купленные дёшево, перепродают дорого примерно в 1 случае из 5, обычно через 5 месяцев.' : 'Обычные имена перепродают дорого примерно в 1 случае из 12, обычно через 5 месяцев.'} Бери только на свободные деньги.</p>`;
  if (!$('det').open) { $('det').showModal(); document.activeElement.blur(); $('det').scrollTop = 0; }
}

// ---- дотики ----
const site = u => { u = SITE + u; try { if (inTg) return tg.openLink(u); } catch (e) {} open(u, '_blank', 'noopener'); };
const back = () => { if ($('det').open) return $('det').close(); if (APP) { try { tg.BackButton.hide(); } catch (e) {} if (history.length > 1) history.back(); else location.replace('./'); } }; try { tg.BackButton.onClick(back); if (APP) tg.BackButton.show(); } catch (e) {} $('back').hidden = !APP;
const act = { load, back, more: () => { far += 60; list(); }, site, open: k => { const r = D.L.find(x => x[0] === k); if (r) sheet(O(r)); }, reset: () => { F = { ...F, p: 0, t: '', s: 0 }; keep(); }, set: (k, v) => { if (k === 'k') F.k = v; else if (k === 'p') F.p = +v; else if (k === 't') F.t = F.t === v ? '' : v; else F.s = F.s ? 0 : 1; keep(); } };
const keep = () => { LS.set('gifts.nmf', F); far = 40; list(); };
document.addEventListener('click', e => { const t = e.target.closest('[data-a]'); if (!t) { if (e.target.tagName === 'DIALOG') e.target.close(); return; } buzz(); act[t.dataset.a]?.(t.dataset.k, t.dataset.v); });
let qt; $('q').addEventListener('input', e => { clearTimeout(qt); qt = setTimeout(() => { q = e.target.value.trim().replace(/\s+/g, ''); far = 40; list(); }, 140); }); $('q').addEventListener('keydown', e => { if (e.key === 'Enter') e.target.blur(); });

// ---- початок ----
const theme = () => { const t = APP ? LS.get('gifts.theme') || 'dark' : 'auto'; document.documentElement.classList.toggle('light', t === 'light' || t === 'auto' && (inTg ? tg.colorScheme === 'light' : matchMedia('(prefers-color-scheme: light)').matches)); };
theme(); if (inTg) { tg.ready(); tg.expand(); try { tg.disableVerticalSwipes(); } catch (e) {} tg.onEvent('themeChanged', theme); } else matchMedia('(prefers-color-scheme: light)').addEventListener?.('change', theme);
stamp(); draw(); load(); setInterval(stamp, 2e4); setInterval(() => { if (!document.hidden) load(); }, 3e5); document.addEventListener('visibilitychange', () => { if (!document.hidden && D && min() - D.t > 6) load(); }); addEventListener('resize', () => { last = ''; hero(); });
