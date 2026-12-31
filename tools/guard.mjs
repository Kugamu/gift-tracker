// Бот тільки для одного: власник — той, чий номер у секреті CHAT_ID (просив користувач 31.12). Усе від інших відкидаємо ще до розбору, без відповіді.
// Номер у коді й журналі не пишемо: репозиторій відкритий
const id = x => String(x?.id ?? '');
// чи від власника це оновлення. Виняток — новини про саму групу «Ленты»: її власник підключив сам, і треба знати, що бота з неї прибрали
export function mine(C, x) {
  const o = String(C.chat || ''), m = x?.message, c = x?.callback_query, j = x?.my_chat_member; if (!o) return false;
  if (c) return id(c.from) === o; if (m) return id(m.from) === o; return !!j && (id(j.from) === o || !!C.st.rm && id(j.chat) === String(C.st.rm.id));
}
// чужий додав бота у свою групу чи канал — номер того чату, щоб вийти звідти. Свої групи й групу «Ленты» не чіпаємо
export function strange(C, x) {
  const j = x?.my_chat_member; if (!j || mine(C, x) || !/^(group|supergroup|channel)$/.test(j.chat?.type)) return 0;
  return /^(member|administrator)$/.test(j.new_chat_member?.status) && /^(left|kicked)$/.test(j.old_chat_member?.status || 'left') ? j.chat.id : 0;
}
// розділити пачку: own — розбираємо, out — звідки вийти, off — номер, з якого читати далі, якщо все розібрано
export const sift = (C, L) => ({ own: L.filter(x => mine(C, x)), out: [...new Set(L.map(x => strange(C, x)).filter(Boolean))], off: L.at(-1).update_id + 1 });
