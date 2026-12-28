// Makes the sets of one task: which clips a listener compares, in which order. Pure: no page, no database.
// The same rules as make_sets in tools/build.py. Pairs of models, sentences and sides each get an even share.
// key: the answer key. models: ids of two or more. texts: the sentences the test knows.
function makeSets(key, models, texts, count = 40, rand = Math.random) {
  const SIZE = 32, base = i => i.slice(0, i.lastIndexOf('.')), n = {}, get = k => n[k] || 0, add = k => n[k] = get(k) + 1;
  const int = (lo, hi) => lo + Math.floor(rand() * (hi - lo + 1)), pick = l => l[Math.floor(rand() * l.length)];
  const least = (l, cost) => { let best = [], c = Infinity; for (const x of l) { const v = cost(x); if (v < c) { c = v; best = [x] } else if (v === c) best.push(x) } return pick(best) };
  const shuffle = l => { for (let i = l.length - 1; i > 0; i--) { const j = int(0, i); [l[i], l[j]] = [l[j], l[i]] } return l };
  const broken = {}; for (const [c, [m, i]] of Object.entries(key.clips)) if (m === '!') broken[i] = c;
  const clips = key.current, items = Object.keys(clips).filter(i => broken[i] && texts[i]);
  const pairs = models.flatMap((x, i) => models.slice(i + 1).map(y => [x, y])), both = p => items.filter(i => clips[i][p[0]] && clips[i][p[1]]);
  const lists = new Map(pairs.map(p => [p, both(p)]));
  if (pairs.some(p => !lists.get(p).length)) throw Error('These models have no sentence in common.');
  const size = Math.min(SIZE, new Set([...lists.values()].flat().map(base)).size);
  if (size < 16) throw Error(`These models share only ${size} different sentences. A task needs at least 16.`);
  return Array.from({ length: count }, () => {
    const used = new Set(), real = [], free = l => l.filter(i => !used.has(base(i)));
    while (real.length < size - 2) {
      const open = pairs.filter(p => free(lists.get(p)).length); if (!open.length) break;
      const p = least(open, p => get('p' + p)), item = least(free(lists.get(p)), i => get(`i${i}|${p}`));
      const [x, y] = get(`f${p[0]}|${p[1]}`) <= get(`f${p[1]}|${p[0]}`) ? p : [p[1], p[0]];
      add('p' + p); add(`i${item}|${p}`); add(`f${x}|${y}`); used.add(base(item)); real.push([item, clips[item][x], clips[item][y]]);
    }
    // One pair with a deliberately broken clip comes early, so that a set stopped halfway can still count, and one late.
    const checks = [0, 1].map(() => {
      const item = least(free(items).filter(i => models.some(m => clips[i][m])), i => get('c' + i)); add('c' + item); used.add(base(item));
      const good = clips[item][pick(models.filter(m => clips[item][m]))]; return rand() < .5 ? [item, good, broken[item]] : [item, broken[item], good];
    });
    const order = shuffle(real), late = () => Math.floor(order.length * 3 / 5);
    order.splice(int(3, 7), 0, checks[0]); order.splice(int(late(), order.length - 2), 0, checks[1]);
    // Two early pairs come back later with the sides swapped.
    for (const [i, a, b] of shuffle(order.slice(0, Math.floor(order.length / 3) + 1).filter(t => !checks.includes(t))).slice(0, 2)) order.splice(int(late(), order.length), 0, [i, b, a]);
    return order;
  });
}
if (typeof module !== 'undefined') module.exports = { makeSets };
