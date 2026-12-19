// Текст сповіщення про лот. Перший рядок — висновок (його видно в самому сповіщенні), далі подарунок, ціна і з чим її порівняти.
const FEE = 0.02, esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export const f2 = v => (Math.round(v * 100) / 100).toLocaleString('ru-RU');
// ref: { p, own, n } — звичайна ціна; own: за продажами саме цієї моделі на цьому фоні, інакше за іншими моделями
// next: найдешевший інший лот тієї самої моделі на цьому фоні, floor: найдешевший інший лот на цьому фоні; null — немає, undefined — не вдалося перевірити
export function verdict({ p, ref, next, gold, test }) {
  if (test) return 'ТЕСТ, не совет покупать';
  // 1–2 продажі моделі — слабка підказка: дорожче за такий самий лот, що вже стоїть на маркеті, не продати
  const few = ref && ref.own && ref.n < 3, us = ref ? few && next ? Math.min(ref.p, next.p) : ref.p : null, pr = ref ? us * (1 - FEE) - p : null, pn = next ? next.p * (1 - FEE) - p : null, g = gold ? 'Золотая модель. ' : '';
  if (pr != null && pr >= Math.max(1, p * .03)) return `${g}${few ? 'Возможно, выгодно: до' : 'Выгодно: ≈'} +${f2(pr)} TON`;
  if (!(ref && ref.own) && pn != null && pn >= Math.max(2, p * .04)) return `${g}Есть запас: такая же от ${f2(next.p)} TON`;
  if (ref && p > us * 1.03) return `${g || 'Хорошая модель. '}Дороже обычного на ${f2(p - us)} TON`;
  return ref ? `${g || 'Хорошая модель. '}Обычная цена` : gold ? 'Новая золотая модель' : 'Новый лот';
}
export function card(o) {
  const { c, m, b, mk, p, ref, next, floor, h } = o, v = verdict(o), B = esc(b), L = [];
  if (floor !== undefined) L.push(floor ? `<b>Флор ${B}: ${f2(floor.p)}</b> · ${floor.mk}` : `Флор ${B}: других лотов нет`);
  if (next !== undefined) L.push(next ? `Такая же модель: от ${f2(next.p)} · ${next.mk}` : 'Такая же модель: других лотов нет');
  if (ref) L.push(ref.own ? `Эту модель покупают за ${f2(ref.p)} (продаж: ${ref.n})` : `${ref.hot ? 'Похожие по ажиотажу' : 'Другие модели'} покупают за ${f2(ref.p)}`);
  const room = v.includes('Есть запас') ? ['', `Продашь по цене такой же: до +${f2(next.p * (1 - FEE) - p)} TON`, '<i>Это цена продавца: продаж этой модели пока мало</i>'] : [];
  return [`<b>${esc(v)}</b>`, `<b>${esc([c, m, b].filter(Boolean).join(' · '))}</b>`, '', `<b>Цена: ${f2(p)} TON</b> · ${mk}`, ...L, ...room, ...(h && h.avg ? ['', `Ажиотаж: ${h.n} (средний ${f2(Math.round(h.avg * 10) / 10)})`] : [])].join('\n');
}
