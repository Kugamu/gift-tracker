// Нік власника подарунка через офіційний публічний API see.tg (https://kartoshka.free, правила — там же). Питаємо лише про подарунок, який зараз покажемо.
// Правила API: не викачувати базу, вказувати джерело (рядок у «Что умею»). Дорогий метод /who, що шукає людей за прихованим профілем, не використовуємо: хто сховався, той не хоче листів.
const CAP = 200; // запитів на добу: 25 безкоштовно, далі 0,002 TON за кожен і лише якщо користувач сам поповнив баланс (GET /v1/pricing, 27.12)
const nick = w => { const L = [w?.username, ...(Array.isArray(w?.usernames) ? w.usernames : [])].map(z => String((z && typeof z === 'object' ? z.username ?? z.name : z) || '').replace(/^@/, '')); return L.find(z => /^[A-Za-z]\w{3,31}$/.test(z)); };
// { u } — нік; { no: 1 } — власник прихований або це канал; null — не знаємо (збій, ліміт, ніка немає): тоді лишається кнопка пошуку
export function parseSee(j) { const w = j?.ok && (j.result?.owner ?? j.result?.gift?.owner); if (!w || typeof w !== 'object') return null; const t = String(w.type || ''); if (w.hidden === true || /hidden|channel|chat|wallet|blockchain/i.test(t)) return { no: 1 }; const u = nick(w); return u ? { u } : null; }
export function seeOwner(key, get = fetch, clock = Date.now) {
  let stop = 0, day = 0, n = 0, told = 0;
  return async slug => {
    const now = clock(), d = Math.floor(now / 864e5); if (d !== day) { day = d; n = 0; } if (now < stop || n >= CAP) return null; n++;
    try {
      const r = await get('https://kartoshka.free/v1/gift/' + encodeURIComponent(slug), { headers: { Authorization: 'Bearer ' + key }, signal: AbortSignal.timeout(8000) });
      if (!r.ok) { if (r.status === 404) return null; stop = now + (r.status === 429 ? 6e4 : 36e5); console.log('see.tg: відповідь', r.status); return null; }
      const j = await r.json(), v = parseSee(j); if (told++ < 3) console.log('see.tg: поля власника', Object.keys(j?.result?.owner || j?.result || {}).join(',').slice(0, 200), v?.u ? 'нік є' : v?.no ? 'прихований' : 'невідомо'); return v; // у журнал лише назви полів
    } catch (e) { stop = now + 6e4; return null; }
  };
}
