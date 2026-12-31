// «апдейт баланс 180»: дрібні угоди ніхто не записує, тож порівнюємо справжній баланс із тим, що мав би бути за записами, а різницю рахуємо як прибуток.
// st.base = { v, at } — баланс, який назвали останнім. st.adj — різниці: { i, b: новий баланс, t, bf: попередній, at: коли його назвали (0 — «з самого початку»), fr: звідки рахувати дні, dp: поповнення, wd: вивід, v: прибуток }.
// n — різницю для цього балансу пораховано. До 31.12 просте «баланс 180» лише ставило суму: капітал ріс, а прибуток ні, і користувач це помітив. Тепер будь-який названий баланс рахує різницю, а стару можна дописати (lost)
// v щоразу рахуємо з угод наново: якщо продаж чи покупка з того часу знайдеться пізніше, вона стане окремою угодою, а різниця сама зменшиться. Суми особисті: у журнал не пишемо
import { randomBytes } from 'node:crypto';
import { span, tonAt, lost } from './own.mjs';
export { lost };
const MIN = 6e4, DAY = 864e5, LAG = 3 * MIN, AGAIN = 30 * MIN, LONG = 6 * 60 * MIN, FIX = 14 * DAY;
const r2 = v => Math.round(v * 100) / 100 + 0, f2 = v => r2(Math.abs(v)).toLocaleString('ru-RU', { maximumFractionDigits: 2 }), sg = v => (r2(v) > 0 ? '+' : r2(v) < 0 ? '−' : '') + f2(v), sum = a => a.reduce((x, y) => x + y, 0);
const NUM = String.raw`(\d{1,3}(?:[ \u00a0]\d{3})+(?:[.,]\d+)?|\d{1,6}(?:[.,]\d+)?)(?:\s*(?:ton|тон[аыи]?|gram|грам+[аів]*))?`, val = s => parseFloat(s.replace(/[ \u00a0]/g, '').replace(',', '.'));
const V = 'апде[йи]т(?:ни|нуть|нути)?|апдейд|update|обнови(?:ть)?|онови(?:ти)?|обновить|оновлення|обновление|пересчитай|перерахуй', B = 'баланс[а-яіїє]*|balance|bal', SEP = String.raw`[\s:=–—-]*(?:(?:теперь|сейчас|щас|тепер|зараз)\s*)?`;
const FULL = new RegExp(`^/?(?:(?:${V})\\s+(?:мой\\s+|мій\\s+)?(?:${B})|(?:${B})\\s+(?:${V})|(?:новый|новий)\\s+(?:${B}))(?:${SEP}${NUM})?\\s*$`, 'i'), SHORT = new RegExp(`^/?(?:${V})(?:${SEP}${NUM})?\\s*$`, 'i'), BARE = new RegExp(`^${NUM}$`, 'i');
// { b: число } — новий баланс, { b: null } — спитати його, null — не наша команда
export function parseUpd(t) { const s = String(t || '').trim(), m = FULL.exec(s) || SHORT.exec(s); return m && { b: m[1] === undefined ? null : val(m[1]) }; }
export function parseBare(t) { const m = BARE.exec(String(t || '').trim()); return m ? val(m[1]) : null; }
// відповідь на запитання людина пише словами: «вчера было 510», «около 510», «510 было». Приймаємо лише ці слова й одне число, решта — команди
const FILL = String.raw`(?:вчера|вчора|было|було|был|был[аои]|вечером|вечора|ввечері|увечері|где-?то|десь|примерно|приблизно|около|близько|біля|под|під|свободно|вільно|у меня|у мене|в?роде|наче|кажется|здається|думаю|сейчас|сегодня|зараз|ну|а|это|це)`;
const SAID = new RegExp(String.raw`^[~≈\s]*(?:${FILL}[\s,.:—–-]+)*[~≈]?\s*${NUM}(?:[\s,]+${FILL})*[\s.!)]*$`, 'i');
const said = t => { const m = SAID.exec(String(t || '').trim()); return m ? val(m[1]) : null; };

// що змінило баланс після at (і до to). Канали пишуть про угоду із запізненням, тож їхні пости в перші хвилини належать ще до названого балансу
const after = (t, late, at) => at === 0 || t > at + (late ? LAG : 0);
export function flow(st, at, to = Infinity) {
  const D = st.done || [], inn = (t, l) => after(t, l, at) && !(to < Infinity && after(t, l, to));
  return sum(D.filter(x => inn(x.t, x.mk)).map(x => x.net)) - sum([...(st.g || []), ...D].filter(x => inn(x.bt, x.bm)).map(x => x.buy));
}
const worth = (st, x) => r2(x.b - x.bf - flow(st, x.at, x.t) - (x.dp || 0) + (x.wd || 0));
// старші за два тижні не чіпаємо: давні угоди вже могли випасти зі списку
export function recalc(st, now = Date.now()) { for (const x of st.adj || []) if (now - x.t < FIX) x.v = worth(st, x); }
export const extra = st => sum((st.adj || []).map(x => x.v));
// частка різниць за проміжок [a, b]: прибуток збирався поступово від попереднього балансу, а не в день запису
export const extraIn = (st, a, b) => sum((st.adj || []).map(x => { const beg = Math.min(x.fr, x.t - 36e5); return x.v * Math.max(0, Math.min(b, x.t) - Math.max(a, beg)) / (x.t - beg); }));
const total = st => sum((st.done || []).filter(x => x.buy > 0 && x.net > 0).map(x => x.net - x.buy)) + extra(st);
const begin = (st, t) => Math.min(t - DAY, ...[...(st.g || []), ...(st.done || [])].map(x => x.bt).filter(x => x > 0));

const btn = (text, k, i) => ({ text, callback_data: `ub:${k}:${i}` });
function view(st, x) {
  const u = tonAt(x.t), hand = sum((st.g || []).map(g => g.buy)), ex = x.b - x.v, more = [x.dp && `пополнением ${f2(x.dp)}`, x.wd && `выводом ${f2(x.wd)}`].filter(Boolean).join(' и ');
  const when = x.at ? 'за ' + span(x.t - Math.min(x.at, x.fr)) : 'с самого начала', usd = u ? `, ${x.v < 0 ? '−' : '+'}$${f2(x.v * u)}` : '';
  return { text: `<b>Баланс обновлён: ${f2(x.b)} TON</b>\n${x.at ? 'По записям' : `Завёл ${f2(x.bf)}, по записям`}${more ? ` с ${more}` : ''} было бы ${ex < 0 ? '−' : ''}${f2(ex)}\n\n`
    + (Math.abs(x.v) < .05 ? 'Разницы нет, в прибыль ничего не добавил' : x.v > 0 ? `Мелкие сделки ${when}: <b>${sg(x.v)} TON</b>${usd}\nДобавил в прибыль` : `Не хватает <b>${f2(x.v)} TON</b>, записал как минус\nЕсли на них куплены подарки, пришли «купил» и ссылку, пересчитаю сам`)
    + `\nВсего заработано: <b>${sg(total(st))} TON</b>\n\n`
    + (hand > 0 && x.v > hand / 2 ? 'Баланс нужен без подарков на руках. Если вписал вместе с ними, пришли правильный.\n' : '') + 'Пополнял или выводил TON? Нажми, и я уберу это из прибыли.',
    reply_markup: { inline_keyboard: [[btn('Пополнял', 'd', x.i), btn('Выводил', 'w', x.i)], [btn('Отменить', 'x', x.i)]] } };
}
const add = (st, x) => { x.v = worth(st, x); st.adj = [...(st.adj || []).filter(z => z.i !== x.i), x].slice(-400); return view(st, x); }, drop = (st, i) => { st.adj = (st.adj || []).filter(z => z.i !== i); st.del = [...(st.del || []), i].slice(-50); };
// чекаємо на число: b — баланс, n — скільки завели спочатку, d і w — поповнення й вивід
const wait = (st, k, i) => { st.upq = { k, t: Date.now(), ...(i ? { i } : {}) }; st.bud = 0; };
export function askBal(st) { wait(st, 'b'); return { text: '<b>Сколько сейчас свободных TON?</b>\nНапиши число, подарки на руках не считай.' + (st.free != null ? `\nПо записям должно быть ${f2(st.free)}.` : '') }; }
// «Баланс» без числа: скільки вільно. Наступне число — новий баланс
export function balView(st) {
  if (!(st.free > 0)) { wait(st, 'b'); return { text: 'Напиши, сколько у тебя свободных TON, например 130.' }; } wait(st, 'b');
  return { text: `Свободно <b>${f2(st.free)} TON</b>\nИзменился? Напиши новое число, разницу добавлю в прибыль.`, reply_markup: { inline_keyboard: [...(lost(st) ? [[btn('Записать прошлую разницу', 'p', 0)]] : []), [{ text: 'Подобрать ордер на эту сумму', callback_data: 'q:' + st.free }]] } };
}
// початок дня (Київ), коли назвали баланс: питаємо, скільки було вчора ввечері, бо це людина памʼятає, і саме так рахується «за день»
const dawn = t => { const [h, m, s] = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Kyiv', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).format(new Date(t)).split(':').map(Number); return Math.floor(t / 1000) * 1000 - (h * 3600 + m * 60 + s) * 1000; };
const askLost = st => { wait(st, 'p'); const d = dawn(st.base.at), now = dawn(Date.now()) === d; return `Сколько TON было свободно ${now ? 'вчера вечером' : 'вечером ' + new Intl.DateTimeFormat('ru-RU', { timeZone: 'Europe/Kyiv', day: 'numeric', month: 'long' }).format(new Date(d - 36e5))}? Напиши число, и я добавлю разницу в прибыль за ${now ? 'сегодня' : 'следующий день'}. Записанные сделки второй раз не посчитаю.`; };
// попереднього балансу немає ніде: питаємо самі, один раз
function askFirst(st) { st.base.q = 1; return { text: `<b>Баланс ${f2(st.base.v)} TON записал, а прибыль ещё нет</b>\nРаньше баланса у меня не было, сравнить не с чем.\n\n${askLost(st)}`, reply_markup: { inline_keyboard: [[btn('Не нужно', 'z', 0)]] } }; }
// новий баланс v, названий у момент t. Повторне повідомлення протягом пів години виправляє попереднє, а не додає ще одну різницю
export function update(st, v, t = Date.now()) {
  if (!st.base && st.free != null) st.base = { v: st.free, at: t - 1 };
  // питали про вчора, а прийшло «баланс 510»: це може бути і відповідь, і новий баланс
  if (lost(st) && st.base.q && Math.min(Math.abs(v - st.base.v), Math.abs(v - st.free)) >= .05) return { text: `<b>${f2(v)} TON: это вчера вечером или сейчас?</b>`, reply_markup: { inline_keyboard: [[btn('Вчера вечером', 'y', v), btn('Сейчас', 'c', v)]] } };
  st.upq = null; const miss = lost(st), now = { v, at: t, s: 1, n: 1 }, last = st.adj?.at(-1), B = st.base; st.base = now; st.free = v;
  if (!B) { delete now.n; wait(st, 'n'); return { text: `<b>Запомнил: свободно ${f2(v)} TON</b>\nРаньше баланса у меня не было, сравнить не с чем.\n\nСколько TON ты завёл с самого начала? Напиши число, и посчитаю всю прибыль. Или ничего не пиши: в следующий раз посчитаю от ${f2(v)}.` }; }
  const again = last && B.at === last.t && t - last.t < AGAIN, x = again ? { ...last, b: v, t } : { i: randomBytes(6).toString('hex'), b: v, t, bf: B.v, at: B.at, fr: B.at };
  if (Math.abs(worth(st, x)) < .05 && !x.dp && !x.wd) { if (again) drop(st, x.i); if (miss) { delete now.n; now.q = 1; return { text: `<b>Баланс: ${f2(v)} TON</b>\nЭту сумму я уже записал раньше, но прибыль тогда не посчитал.\n\n${askLost(st)}` }; } return { text: `<b>Баланс обновлён: ${f2(v)} TON</b>\nС записями сходится, добавлять нечего.` }; }
  return add(st, x);
}
// число у відповідь на запитання бота; null — ми ні про що не питали
export function answer(st, text, t = Date.now()) {
  const q = st.upq, v = q ? said(text) : null; if (!q || v == null || Date.now() - q.t > (q.k === 'p' ? LONG : AGAIN) || (st.bud || 0) > q.t) return null; if (q.k === 'b') return update(st, v, t); st.upq = null;
  if (q.k === 'p') { const B = st.base; if (!B) return null; B.n = 1; const at = dawn(B.at), W = (st.adj || []).filter(x => x.t >= at && x.t < B.at), dp = sum(W.map(x => x.dp || 0)), wd = sum(W.map(x => x.wd || 0)); for (const x of W) drop(st, x.i); return add(st, { i: randomBytes(6).toString('hex'), b: B.v, t: B.at, bf: v, at, fr: at, ...(dp ? { dp } : {}), ...(wd ? { wd } : {}) }); } // число — за вчорашній вечір, тож різниці того ж дня вже всередині
  if (q.k === 'n' && st.base) st.base.n = 1; if (q.k === 'n') return st.base ? add(st, { i: randomBytes(6).toString('hex'), b: st.base.v, t: st.base.at, bf: v, at: 0, fr: begin(st, st.base.at) }) : null;
  const x = (st.adj || []).find(z => z.i === q.i); return x ? add(st, { ...x, [q.k === 'd' ? 'dp' : 'wd']: v }) : null;
}
// баланс уже записали без різниці: шукаємо у власних давніх станах, що було записано перед цим, і дописуємо її самі. Кілька таких оновлень поспіль — кожне окремо, але не далі, ніж за добу.
// list() → [{ sha, t }], load(sha) → стан або null. Повертає повідомлення про записане або питання, якщо балансу раніше справді не було; null — нічого казати
export async function regain(st, { list, load }, now = Date.now()) {
  if (!lost(st) || now - st.base.at > DAY) return null; const L = (await list()).sort((a, b) => b.t - a.t), add = []; let B = st.base, none = false;
  for (let i = 0; i < 6 && B?.s && now - B.at <= DAY && !(st.adj || []).some(x => x.t === B.at); i++) {
    let P = null; for (const z of L.filter(z => z.t < B.at).slice(0, 4)) { const o = await load(z.sha); if (!o) continue; P = o.base?.at < B.at ? o.base : !o.base && o.free != null ? { v: o.free, at: z.t } : null; none = !P; break; }
    if (!P) break; add.unshift({ i: randomBytes(6).toString('hex'), b: B.v, t: B.at, bf: P.v, at: P.at, fr: P.at }); B = P;
  }
  if (!add.length) return none && !st.base.q ? askFirst(st) : null; for (const x of add) x.v = worth(st, x); const real = add.filter(x => Math.abs(x.v) >= .05); st.adj = [...(st.adj || []), ...real].sort((a, b) => a.t - b.t).slice(-400); st.base.n = 1; if (!real.length) return null;
  const x = real.at(-1), s = sum(real.map(z => z.v)), u = tonAt(x.t); return { text: `<b>Записал разницу баланса: ${sg(s)} TON</b>${u ? `, ${s < 0 ? '−' : '+'}$${f2(s * u)}` : ''}\nРаньше бот обновил только сумму, без прибыли. Исправил, в приложении плюс появится сам.\nВсего заработано: <b>${sg(total(st))} TON</b>\n\nПополнял или выводил TON? Нажми, и я уберу это из прибыли.`, reply_markup: view(st, x).reply_markup };
}
// кнопки: v — що показати, edit — замість того самого повідомлення, no — підказка зверху
export function tap(st, k, i) {
  if (k === 'y' || k === 'c') { if (!lost(st)) return { no: 'Разница уже записана' }; if (k === 'c') { st.base = { v: +i, at: Date.now(), s: 1, q: 1 }; st.free = +i; return { edit: 1, v: { text: `<b>Баланс обновлён: ${f2(+i)} TON</b>\n${askLost(st)}`, reply_markup: { inline_keyboard: [[btn('Не нужно', 'z', 0)]] } } }; } wait(st, 'p'); return { edit: 1, v: answer(st, String(i)) }; }
  if (k === 'z') { if (lost(st)) st.base.n = 1; st.upq = null; return { edit: 1, v: { text: `Хорошо, дальше считаю от ${f2(st.base?.v ?? st.free ?? 0)} TON.` } }; }
  if (k === 'p') return lost(st) ? { v: { text: `Сейчас записано <b>${f2(st.base.v)} TON</b>.\n${askLost(st)}` } } : { no: 'Разница уже записана' };
  const x = (st.adj || []).find(z => z.i === i); if (!x) return { no: 'Этой записи уже нет' };
  if (k === 'd' || k === 'w') { wait(st, k, i); return { v: { text: k === 'd' ? 'Сколько TON ты пополнил? Напиши число.' : 'Сколько TON ты вывел? Напиши число.' } }; }
  if (st.base?.at !== x.t) return { no: 'Отменить можно только последнее обновление' };
  drop(st, i); st.upq = null; if (x.at) { st.base = { v: x.bf, at: x.at, s: 1, n: 1 }; st.free = Math.max(0, r2(x.bf + flow(st, x.at))); } return { edit: 1, v: { text: x.at ? `Отменил. По записям снова ${f2(st.free)} TON.` : `Отменил, из прибыли убрал. Баланс ${f2(st.free)} TON оставил.` } };
}
