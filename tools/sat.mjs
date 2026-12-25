// Запити до Satellite зі спільною чергою (не частіше одного на 550 мс) і памʼяттю: відповідь, молодшу за max мс, вдруге не питаємо
export function satellite(key, gap = 550) {
  const mem = new Map(), sleep = ms => new Promise(r => setTimeout(r, ms)); let next = 0;
  const get = async (p, max = 0) => {
    const c = mem.get(p); if (c && Date.now() - c.t < max) return c.v;
    const at = Math.max(Date.now(), next); next = at + gap; if (at > Date.now()) await sleep(at - Date.now());
    try { const r = await fetch('https://gift-satellite.dev/api/' + p, { headers: { Authorization: 'Token ' + key }, signal: AbortSignal.timeout(15000) }), v = r.ok ? await r.json() : null; if (Array.isArray(v) && /^(history\/orders|search\/)/.test(p)) { mem.set(p, { v, t: Date.now() }); if (mem.size > 150) for (const [k, z] of mem) if (Date.now() - z.t > 6e5) mem.delete(k); } return v; } catch (e) { return null; }
  };
  get.age = p => mem.has(p) ? Date.now() - mem.get(p).t : Infinity; return get;
}
