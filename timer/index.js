// Таймер: раз на 15 хвилин запускає перевірку ринку на GitHub, бо власний розклад GitHub запізнюється на години.
// Секрет GH_TOKEN — fine-grained токен лише для репозиторію gift-tracker з правом Actions: Read and write.
const API = 'https://api.github.com/repos/Kugamu/gift-tracker/actions/workflows/market.yml/';

export async function tick(env, f = fetch) {
  if (!env.GH_TOKEN) throw new Error('немає секрету GH_TOKEN');
  const headers = { Authorization: 'Bearer ' + env.GH_TOKEN, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'gift-timer' };
  const r = await f(API + 'runs?per_page=5', { headers });
  if (!r.ok) throw new Error('GitHub: список запусків ' + r.status);
  if ((await r.json()).workflow_runs.some(x => x.status !== 'completed')) return 'попередня перевірка ще триває';
  const d = await f(API + 'dispatches', { method: 'POST', headers, body: JSON.stringify({ ref: 'main' }) });
  if (!d.ok) throw new Error('GitHub: запуск ' + d.status);
  return 'запущено';
}

export default { async scheduled(ev, env) { console.log(await tick(env)); } };
