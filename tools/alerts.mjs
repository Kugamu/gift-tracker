// Сповіщення в Telegram від твого бота. Працює тільки якщо в Settings → Secrets репозиторію є BOT_TOKEN і CHAT_ID.
// GS_KEY (ключ Gift Satellite) — необовʼязково: без нього лише курс TON, з ним ще й дешеві лоти 50–500 TON.
import fs from 'node:fs';

const [, , DIR = 'd'] = process.argv;
const { BOT_TOKEN, CHAT_ID, GS_KEY } = process.env;
if (!BOT_TOKEN || !CHAT_ID) { console.log('BOT_TOKEN/CHAT_ID не задані — сповіщення вимкнені'); process.exit(0); }

const S = JSON.parse(fs.readFileSync(DIR + '/stats.json', 'utf8'));
let st = {}; try { st = JSON.parse(fs.readFileSync(DIR + '/alerts.json', 'utf8')); } catch (e) {}
st = Object.assign({ ton: 0, seen: {} }, st);
const now = Date.now(), FEE = 0.02, sleep = ms => new Promise(r => setTimeout(r, ms));
const f2 = v => (Math.round(v * 100) / 100).toLocaleString('ru-RU');
const msgs = [];
if (process.env.ALERT_TEST === 'true') msgs.push('Бот подключён. Буду писать, когда TON резко изменится' + (GS_KEY ? ' или появится дешёвый лот 50–500 TON.' : '. Добавь GS_KEY — буду искать и дешёвые лоты.'));

// 1) курс TON різко змінився (±3% за 3 години), не частіше ніж раз на 6 годин
if (S.ton && S.ton.d3 != null && Math.abs(S.ton.d3) >= 3 && now - st.ton > 6 * 36e5) {
  msgs.push(`TON ${S.ton.d3 > 0 ? 'вырос' : 'упал'} на ${f2(Math.abs(S.ton.d3))}% за 3 часа — сейчас ${S.ton.p} $`);
  st.ton = now;
}

// 2) дешеві лоти в ліквідних колекціях 50–500 TON
if (GS_KEY) {
  const liq = S.cols.filter(c => c.p >= 50 && c.p <= 500 && c.n24 >= 8).slice(0, 10);
  const mod = {}, mb = {}; for (const [c, m, n, md] of S.mods) if (n >= 3) mod[c + '|' + m] = md;
  for (const [c, m, b, n, md] of S.mb || []) if (n >= 3) mb[c + '|' + m + '|' + b] = md;
  // «зазвичай»: та сама модель і фон; якщо таких продажів мало — нижча з цін моделі та колекції
  // колекції з великим розкидом цін (як Mini Oscar 95–224) без точних даних по моделі+фону не беремо
  const refOf = (c, x) => mb[c.c + '|' + x.modelName + '|' + x.backdropName] || (c.lo && c.lo >= c.p * .85 ? Math.min(mod[c.c + '|' + x.modelName] || c.p, c.lo) : 0);
  const found = [];
  for (const c of liq) for (const mk of ['portals', 'mrkt']) {
    try {
      let r;
      for (const nm of [c.c, c.c.replace(/[^A-Za-z0-9]/g, '')]) { r = await fetch(`https://gift-satellite.dev/api/search/${mk}/${encodeURIComponent(nm)}`, { headers: { Authorization: 'Token ' + GS_KEY } }); if (r.ok) break; await sleep(700); }
      if (r.ok) for (const x of (await r.json()).slice(0, 15)) {
        const p = +x.normalizedPrice, ref = refOf(c, x), pr = ref * (1 - FEE) - p;
        if (p > 0 && ref > 0 && pr >= Math.max(2, p * .05)) found.push({ c: c.c, mo: x.modelName, bd: x.backdropName, mk, p, ref, pr, slug: x.slug, link: x.link });
      }
    } catch (e) {}
    await sleep(700);
  }
  for (const x of found) console.log('лот', x.c, '|', x.mo, '|', x.bd, '|', x.mk, x.p, '→ зазвичай', Math.round(x.ref * 100) / 100);
  for (const x of found.sort((a, b) => b.pr - a.pr).slice(0, 5)) {
    const k = x.slug + '@' + x.p; if (st.seen[k]) continue; st.seen[k] = now;
    msgs.push(`Дешёвый лот: ${x.c} · ${x.mo}${x.bd ? ' · ' + x.bd : ''}\n${x.mk === 'mrkt' ? 'MRKT' : 'Portals'} за ${f2(x.p)} TON, обычно продают по ${f2(x.ref)}\nЗаработок ≈ +${f2(x.pr)} TON${x.link ? '\n' + x.link : ''}`);
  }
  for (const [k, t] of Object.entries(st.seen)) if (now - t > 3 * 864e5) delete st.seen[k];
}

for (const text of msgs) {
  const r = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: CHAT_ID, text, disable_web_page_preview: true }) });
  console.log('надіслано', r.status);
  await sleep(400);
}
console.log('сповіщень', msgs.length);
fs.writeFileSync(DIR + '/alerts.json', JSON.stringify(st));
