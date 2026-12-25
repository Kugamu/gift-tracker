// Налаштування, які користувач міняє повідомленням боту: «моно 10», /mono_10, «моно выкл», просто «моно» — показати поточне.
// Лежать у cfg.json гілки bot: {mono: 10}; mono — на скільки % монохром може бути дорожчим за звичайну ціну моделі, 'off' — не надсилати
export const MONO = 10;
export const monoOf = c => c?.mono === 'off' || Number.isFinite(c?.mono) ? c.mono : MONO;
// null — не наша команда; {} — лише показати; {mono} — змінити; {bad: 1} — число поза межами
// користувач купує лише ордерами (25.12) — сповіщення про лоти з ринку вимкнено; true поверне їх
export const LOTS = false;
export function parseCfg(text) {
  const m = /^\/?(?:моно(?:хром)?|mono)(?:@\w+)?(?:[\s_:+]*(выкл|викл|off|[-−–]?\d{1,4}(?:[.,]\d+)?)\s*%?)?$/i.exec(String(text || '').trim()); if (!m) return null; if (!m[1]) return {};
  if (/^(выкл|викл|off)$/i.test(m[1])) return { mono: 'off' }; const v = parseFloat(m[1].replace(/[−–]/, '-').replace(',', '.')); return v >= -50 && v <= 100 ? { mono: v } : { bad: 1 };
}
const f = v => String(Math.abs(v)).replace('.', ',') + '%';
export function cfgText(c, bad) {
  const v = monoOf(c);
  return (bad ? 'Можно от −50 до 100.\n\n' : '') + (v === 'off' ? '<b>Монохром: выключен</b>' : `<b>Монохром: ${v < 0 ? 'дешевле обычной цены модели минимум на ' : v ? 'до +' : 'не дороже обычной цены модели'}${v ? f(v) : ''}${v > 0 ? ' к обычной цене модели' : ''}</b>`) + '\n\nИзменить: /mono_5  /mono_10  /mono_15  /mono_25\nСвой процент: напиши «моно 12»\nВыключить: /mono_off';
}
// чи підходить монохромний лот: відсоток до звичайної ціни; null — не надсилати (дорого, вимкнено або звичайна ціна невідома)
export const monoFit = (p, ref, lim) => { if (lim === 'off' || !(ref?.p > 0)) return null; const v = (p / ref.p - 1) * 100; return v <= lim + 1e-9 ? v : null; };
