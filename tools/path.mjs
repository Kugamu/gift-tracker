// Чорний фон після виходу колекції: нижня чверть цін проти 36–48-ї години торгів. Спільне для бота, збирача й сторінки.
// Середина пʼяти великих виходів 2026 року (Myth Mask, Mirage Lamp, Pool Float, Mood Pack, Timeless Book); Victory Medal не дешевшав. Найнижче — близько 30-ї доби
export const PATH = [[1.75, 1], [7, .84], [14, .76], [21, .69], [30, .65], [45, .71]], LOWEST = 30;
export const along = d => { if (d <= PATH[0][0]) return 1; for (let i = 1; i < PATH.length; i++) if (d <= PATH[i][0]) { const [a, x] = PATH[i - 1], [b, y] = PATH[i]; return x + (y - x) * (d - a) / (b - a); } return PATH.at(-1)[1]; };
// скільки чорний може коштувати на найнижчому: від теперішньої ціни, а не від стартової
export const bottom = (price, d) => price > 0 && d >= 1.75 && d < LOWEST - 3 ? price * along(LOWEST) / along(d) : 0;
