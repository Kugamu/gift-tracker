// Колір плашки NFT-юзернейма на картинці Fragment (nft.fragment.com/username/<імʼя>.webp). Його не обирають: він рахується із самого імені —
// перші 4 байти sha256(імʼя), молодший байт перший, остача від ділення на 20. Перевірено 30.12.2026 на 174 картинках: збіглися всі, на 44 із них правило вгадувало наперед.
// Синхронний sha256, бо в браузері вбудований лише асинхронний. Імена — до 32 латинських символів, тож завжди один блок.
const P = []; for (let n = 2; P.length < 64; n++) if (P.every(p => n % p)) P.push(n);
const fr = x => (x - Math.floor(x)) * 2 ** 32 | 0, K = P.map(p => fr(Math.cbrt(p))), I = P.slice(0, 8).map(p => fr(Math.sqrt(p))), rot = (x, n) => x >>> n | x << 32 - n;
export function first4(s) {
  const W = new Int32Array(64); for (let i = 0; i < s.length; i++) W[i >> 2] |= (s.charCodeAt(i) & 255) << 24 - i % 4 * 8; W[s.length >> 2] |= 128 << 24 - s.length % 4 * 8; W[15] = s.length * 8;
  for (let i = 16; i < 64; i++) { const a = W[i - 15], b = W[i - 2]; W[i] = W[i - 16] + (rot(a, 7) ^ rot(a, 18) ^ a >>> 3) + W[i - 7] + (rot(b, 17) ^ rot(b, 19) ^ b >>> 10); }
  let [a, b, c, d, e, f, g, h] = I; for (let i = 0; i < 64; i++) { const t = h + (rot(e, 6) ^ rot(e, 11) ^ rot(e, 25)) + (e & f ^ ~e & g) + K[i] + W[i] | 0, u = (rot(a, 2) ^ rot(a, 13) ^ rot(a, 22)) + (a & b ^ a & c ^ b & c) | 0; h = g; g = f; f = e; e = d + t | 0; d = c; c = b; b = a; a = t + u | 0; }
  const x = a + I[0] >>> 0; return ((x & 255) << 24 | (x >>> 8 & 255) << 16 | (x >>> 16 & 255) << 8 | x >>> 24) >>> 0;
}
export const BLACK = 6, HEX = ['66a14d', '288576', '5863d1', '377e8a', '998655', '8d66e3', '111518', '6f7d8a', '984d4b', 'd47650', 'e06054', 'bd66da', '3ba76e', '14acb9', '43a34e', 'c49a3f', '7a6147', '73589a', '368deb', 'd35e9e'];
export const color = u => first4(u.toLowerCase()) % 20;
