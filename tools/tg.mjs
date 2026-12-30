// Запит до Telegram із повторами, якщо немає зʼєднання. Обрив після відправки не повторюємо, щоб не було дублів. Не кидає помилок.
const sleep = ms => new Promise(r => setTimeout(r, ms)), codes = e => [e?.code, e?.cause?.code, ...(e?.cause?.errors || []).map(x => x.code)];
export async function tgSend(token, method, body, pause = 5000) {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(`https://api.telegram.org/bot${token}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }), j = await r.json().catch(() => ({}));
      if (r.status === 429 && i < 4) { await sleep(Math.min(60, j.parameters?.retry_after || 5) * 1000); continue; }
      return { ok: r.ok, status: r.status, json: j };
    } catch (e) {
      const c = codes(e), retry = c.some(x => ['ETIMEDOUT', 'ENETUNREACH', 'ECONNREFUSED', 'ENOTFOUND', 'EAI_AGAIN', 'EHOSTUNREACH', 'UND_ERR_CONNECT_TIMEOUT'].includes(x));
      if (!retry || i >= 4) return { ok: false, status: 0, json: { description: 'немає звʼязку: ' + c.filter(Boolean).join(',') }, unsent: retry };
      await sleep(pause * (i + 1));
    }
  }
}
// прибирання чату: алерт про лот живе KEEP годин (лот уже або куплений, або продовжує висіти). Telegram дає боту видаляти лише свої повідомлення до 48 годин
export const KEEP = 12;
export async function tidy(token, chat, list, now = Date.now()) {
  const old = (list || []).filter(x => now - x.t > KEEP * 36e5), live = old.filter(x => now - x.t < 47 * 36e5), rest = (list || []).filter(x => now - x.t <= KEEP * 36e5); if (!live.length) return rest;
  const r = await tgSend(token, 'deleteMessages', { chat_id: chat, message_ids: live.slice(0, 100).map(x => x.id) }); console.log('прибрано старих алертів', live.length, r.status); return r.ok ? [...rest, ...live.slice(100)] : [...rest, ...live];
}
// уночі за Києвом (00:00–08:00) алерти приходять без звуку; продажі своїх подарунків і відповіді на команди — як завжди
export const night = (t = Date.now()) => +new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Kyiv', hour: '2-digit', hour12: false }).format(t) % 24 < 8;
export const hush = t => night(t) ? { disable_notification: true } : {};
// кнопки під полем вводу: кожна просто надсилає свій напис, його читає my.mjs
export const KEYS = { keyboard: [[{ text: 'Live', web_app: { url: 'https://kugamu.github.io/gift-tracker/live.html?v=1' } }, { text: 'Инструменты', web_app: { url: 'https://kugamu.github.io/gift-tracker/scan.html?v=1' } }, { text: 'Ордера', web_app: { url: 'https://kugamu.github.io/gift-tracker/orders.html?v=1' } }], [{ text: 'Анализ', web_app: { url: 'https://kugamu.github.io/gift-tracker/deep.html?v=1' } }, { text: 'Подобрать ордер' }, { text: 'Рынок', web_app: { url: 'https://kugamu.github.io/gift-tracker/upg.html?m=1&v=2' } }], [{ text: 'Мои' }, { text: 'Баланс' }, { text: 'Цель' }, { text: 'Лента' }], [{ text: 'Коллекции' }, { text: 'Статистика' }, { text: 'Перенос' }], [{ text: 'Крипта' }, { text: 'Улучшения' }, { text: 'Юзернеймы', web_app: { url: 'https://kugamu.github.io/gift-tracker/names.html?v=1' } }]], resize_keyboard: true, is_persistent: true, input_field_placeholder: 'купил и ссылка' };

// сторінки «Ордера», «Инструменты» й «Live» читають ордери та налаштування, зашифровані цим ключем; він стоїть після #, тож на сервер не потрапляє
export const keysFor = ak => ak ? { ...KEYS, keyboard: KEYS.keyboard.map(r => r.map(b => ['Ордера', 'Инструменты', 'Live'].includes(b.text) ? { ...b, web_app: { url: b.web_app.url + '#bk=' + ak } } : b)) } : KEYS;
