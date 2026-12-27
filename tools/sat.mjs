// Запити до Satellite зі спільною чергою (не частіше одного на 550 мс) і памʼяттю: відповідь, молодшу за max мс, вдруге не питаємо
export function satellite(key, gap = 550) {
  const mem = new Map(), sleep = ms => new Promise(r => setTimeout(r, ms)); let next = 0; const turn = async () => { const at = Math.max(Date.now(), next); next = at + gap; if (at > Date.now()) await sleep(at - Date.now()); };
  const get = async (p, max = 0) => {
    const c = mem.get(p); if (c && Date.now() - c.t < max) return c.v;
    await turn();
    try { const r = await fetch('https://gift-satellite.dev/api/' + p, { headers: { Authorization: 'Token ' + key }, signal: AbortSignal.timeout(15000) }), v = r.ok ? await r.json() : null; if (Array.isArray(v) && /^(history\/orders|search\/)/.test(p)) { mem.set(p, { v, t: Date.now() }); if (mem.size > 150) for (const [k, z] of mem) if (Date.now() - z.t > 6e5) mem.delete(k); } return v; } catch (e) { return null; }
  };
  // продажі віддають 4 відповіді за 2 секунди (27.12: пʼята поспіль діставала відмову), тож тримаємо паузу й один раз повторюємо
  let pn = 0; get.post = async (p, body, again = 1) => { const at = Math.max(Date.now(), pn); pn = at + Math.max(gap, gap && 620); if (at > Date.now()) await sleep(at - Date.now()); await turn(); try { const r = await fetch('https://gift-satellite.dev/api/' + p, { method: 'POST', headers: { Authorization: 'Token ' + key, 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(15000) }); if (r.status === 429 && again) { await sleep(gap && 2100); return get.post(p, body, 0); } return r.ok ? await r.json() : null; } catch (e) { return null; } };
  get.age = p => mem.has(p) ? Date.now() - mem.get(p).t : Infinity; return get;
}
