// Turns stored answers and the answer key into a ranking. Pure: no page, no database.
// docs: [{id, sessions: {sid: {name, level, gear, done, after, blind, ans: [{a, b, p, ta, tb}]}}}]
//   blind, if set, is how many answers came before that listener saw the models. Options: everything skips the counting rules,
//   only(row) narrows the comparisons, who keeps one listener, tests is how many analyses like this one are read together.
//   p runs from -2 (A much better) to 2 (B much better); ta and tb are the faults ticked for A and B, na and nb the written feedback.
// key: {clips: {clipId: [system, sentence]}, names: {system: label}, cats: {sentence: category},
//   voices: {sentence: female or male}}, where a sentence id also names its voice
const MIN_LISTENERS = 8;

// Student t quantile: with x = sqrt(df) tan(u) the density becomes cos(u) ** (df - 1) on a finite range, so no tail is cut off. Then bisection.
function tQuantile(p, df) {
  const area = (to, k = 2000) => { let s = 0; const h = to / k; for (let i = 0; i < k; i++) s += Math.cos((i + .5) * h) ** (df - 1); return s * h }, half = area(Math.PI / 2);
  let lo = 0, hi = Math.PI / 2;
  for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; .5 + .5 * area(mid) / half < p ? lo = mid : hi = mid; }
  return Math.sqrt(df) * Math.tan(lo);
}

function analyse(docs, key, { everything = false, only = () => true, who: just = null, reps = 1000, rand = Math.random, tests = 1 } = {}) {
  const used = { open: 0, finished: 0, failed: 0, notFluent: 0, after: 0, kept: 0, repeatSame: 0, repeats: 0 };
  const rows = [], listeners = new Map(), unknown = new Set(), people = [], all = [];
  for (const doc of docs) for (const [sid, s] of Object.entries(doc.sessions || {})) {
    if (s?.type === 'mos') continue;
    // Several people may share one account or device, so a listener is an account plus a name.
    const who = `${doc.id}|${(s.name || '').trim().toLowerCase()}`;
    if (just && who !== just) continue;
    const sys = id => { const c = key.clips[id]; if (!c) unknown.add(id); return c; };
    const seen = new Map(), mine = [];
    let passed = true, checks = 0, again = 0, same = 0;
    const answers = everything ? s.ans : s.ans.slice(0, s.blind ?? s.ans.length);
    for (let i = 0; i < answers.length; i++) {
      const t = answers[i], A = sys(t.a), B = sys(t.b);
      if (!A || !B) continue;
      const row = { listener: who, name: s.name || '', session: sid, set: s.set, at: i, type: 'pair', sentence: A[1], cat: key.cats[A[1]], voice: key.voices[A[1]], a: A[0], b: B[0], ca: t.a, cb: t.b, p: t.p, ms: t.ms, ta: t.ta || [], tb: t.tb || [], na: t.na || '', nb: t.nb || '' };
      all.push(row);
      if (A[0] === '!' || B[0] === '!') { checks++; row.type = 'check'; row.ok = A[0] === '!' ? t.p > 0 : t.p < 0; if (!row.ok) passed = false; continue; }
      const id = [t.a, t.b].sort().join();
      if (seen.has(id)) { again++; row.type = 'repeat'; row.same = Math.sign(seen.get(id)) === -Math.sign(t.p); if (row.same) same++; continue; }
      seen.set(id, t.p);
      if (only(row)) mine.push(row);
    }
    const why = s.after ? 'after' : !passed ? 'failed' : s.level && !['native', 'fluent'].includes(s.level) ? 'notFluent' : !checks ? 'open' : 'kept';
    people.push({ who, session: sid, set: s.set, name: s.name || '', level: s.level, gear: s.gear, started: s.started, done: !!s.done, answers: s.ans.length, passed, checks, again, same, why });
    if (s.done) used.finished++;
    used.repeats += again; used.repeatSame += same;
    used[why]++;
    if (why !== 'kept' && !everything) continue;
    rows.push(...mine);
    listeners.set(who, [...(listeners.get(who) || []), ...mine]);
  }

  const systems = [...new Set(rows.flatMap(r => [r.a, r.b]))], n = systems.length, at = Object.fromEntries(systems.map((s, i) => [s, i]));
  const grid = () => systems.map(() => new Float64Array(n));
  const tally = (W, r) => { const i = at[r.a], j = at[r.b], w = r.p < 0 ? 1 : r.p > 0 ? 0 : .5; W[i][j] += w; W[j][i] += 1 - w; };

  // Bradley-Terry: chance that i is preferred over j = s[i] / (s[i] + s[j]). A tie is half a win each way.
  // A quarter of a win is added to every cell so that an unbeaten model keeps a finite strength.
  function fit(W) {
    let s = new Float64Array(n).fill(1);
    for (let k = 0; k < 80; k++) {
      const next = s.map((si, i) => {
        let win = 0, den = 0;
        for (let j = 0; j < n; j++) if (j !== i) { win += W[i][j] + .25; den += (W[i][j] + W[j][i] + .5) / (si + s[j]); }
        return win / den;
      });
      const sum = next.reduce((x, y) => x + y, 0);
      s = next.map(x => x * n / sum);
    }
    return s;
  }
  const beat = (s, i, j) => s[i] / (s[i] + s[j]);
  const share = (s, i) => systems.reduce((x, _, j) => j === i ? x : x + beat(s, i, j), 0) / (n - 1);

  const W = grid();
  rows.forEach(r => tally(W, r));
  const base = n > 1 ? fit(W) : null, groups = [...listeners.values()], enough = groups.length >= MIN_LISTENERS;
  const boots = [];
  // Resample whole listeners: answers from one person are not independent of each other.
  if (n > 1 && enough) for (let k = 0; k < reps; k++) {
    const w = grid();
    for (let m = 0; m < groups.length; m++) for (const r of groups[Math.floor(rand() * groups.length)]) tally(w, r);
    boots.push(fit(w));
  }
  // Interval on the log-odds scale: bootstrap standard error times a t quantile for (listeners - 1).
  // Plain percentile intervals were too narrow in simulation at about a dozen listeners.
  const logit = p => Math.log(p / (1 - p)), back = x => 1 / (1 + Math.exp(-x));
  const range = (f, alpha) => {
    if (!boots.length) return null;
    const v = boots.map(b => logit(f(b))), mean = v.reduce((x, y) => x + y, 0) / v.length, m = groups.length;
    const se = Math.sqrt(v.reduce((x, y) => x + (y - mean) ** 2, 0) / (v.length - 1) * m / (m - 1));
    const half = tQuantile(1 - alpha / 2, m - 1) * se, mid = logit(f(base));
    return [back(mid - half), back(mid + half)];
  };

  const ranking = base ? systems.map((s, i) => {
    const clips = rows.flatMap(r => r.a === s ? [r.ta] : r.b === s ? [r.tb] : []), faults = {}, cats = {};
    clips.flat().forEach(t => faults[t] = (faults[t] || 0) + 1);
    for (const r of rows) for (const k of [r.voice, r.cat]) if (r.a === s || r.b === s) {
      const c = cats[k] ||= { n: 0, w: 0 };
      c.n++; c.w += r.p === 0 ? .5 : (r.p < 0) === (r.a === s) ? 1 : 0;
    }
    return { id: s, name: key.names[s] || s, share: share(base, i), ci: range(b => share(b, i), .05), heard: clips.length, faults, cats };
  }).sort((x, y) => y.share - x.share) : [];

  // Intervals on pairs are widened (Bonferroni) for the number of pairs compared.
  const count = n * (n - 1) / 2, pairs = [];
  ranking.forEach((x, k) => ranking.slice(k + 1).forEach(y => {
    const i = at[x.id], j = at[y.id];
    const both = rows.filter(r => (r.a === x.id && r.b === y.id) || (r.a === y.id && r.b === x.id));
    const ci = range(b => beat(b, i, j), .05 / count / tests);
    pairs.push({ a: x.id, b: y.id, x: x.name, y: y.name, n: both.length, p: beat(base, i, j), much: both.filter(r => Math.abs(r.p) === 2).length, ci, clear: !!ci && ci[0] > .5 });
  }));
  const best = ranking.length > 1 && pairs.filter(p => p.x === ranking[0].name).every(p => p.clear);
  return { used, rows, all, people, listeners: groups.length, enough, ranking, pairs, best, unknown: unknown.size };
}
// Word and letter error rates of the recogniser's transcripts, from corpus totals (all errors over all words).
// Intervals resample sentences, keeping both voices and all models of a sentence together.
function wordErrors(asr, key, only = () => true, reps = 1000, rand = Math.random) {
  // Models without transcripts are left out. The rest are compared on the sentences they all have.
  const systems = [...new Set(Object.values(key.current).flatMap(c => Object.keys(c).filter(s => asr.clips[c[s]])))];
  const items = Object.keys(key.current).filter(i => only(i) && systems.every(s => asr.clips[key.current[i][s]]));
  if (!systems.length || !items.length) return [];
  const groups = Object.values(Object.groupBy(items, i => i.slice(0, i.lastIndexOf('.'))));
  const rate = (list, s, k = 'w') => { let e = 0, n = 0; for (const i of list) { const x = asr.clips[key.current[i][s]][k]; e += x[0]; n += x[1]; } return e / n; };
  const best = systems.reduce((x, s) => rate(items, s) < rate(items, x) ? s : x), draws = [];
  for (let k = 0; k < reps; k++) { const pick = groups.flatMap(() => groups[Math.floor(rand() * groups.length)]); draws.push(Object.fromEntries(systems.map(s => [s, rate(pick, s)]))); }
  const ci = f => { const v = draws.map(f).sort((x, y) => x - y); return [v[Math.floor(.025 * reps)], v[Math.floor(.975 * reps)]]; };
  const kinds = [...new Set(items.map(i => key.cats[i]))];
  return systems.map(s => ({
    id: s, name: key.names[s] || s, wer: rate(items, s), ci: ci(d => d[s]), cer: rate(items, s, 'c'),
    voices: Object.fromEntries(['female', 'male'].map(v => [v, items.filter(i => key.voices[i] === v)]).filter(x => x[1].length).map(([v, l]) => [v, rate(l, s)])),
    kinds: Object.fromEntries(kinds.map(k => [k, rate(items.filter(i => key.cats[i] === k), s)])),
    ...(() => { const types = { s: 0, i: 0, d: 0 }, extra = {}; let words = 0; for (const i of items) { const x = asr.clips[key.current[i][s]]; words += x.w[1]; for (const [o, t] of x.path) { if (o !== '=') types[o]++; if (o === 'i') extra[t] = (extra[t] || 0) + 1; } } return { types, words, extra: Object.entries(extra).sort((a, b) => b[1] - a[1]) }; })(),
    gap: s === best ? null : { by: rate(items, s) - rate(items, best), ci: ci(d => d[s] - d[best]) },
  })).sort((x, y) => x.wer - y.wer);
}

// Krippendorff's alpha for ordered answers from 0 to k - 1. units: for each clip or pair of clips, the answers it got.
// 1 is full agreement, 0 is chance. Listeners who gave no answer are allowed.
function krippendorff(units, k = 5) {
  const O = Array.from({ length: k }, () => new Float64Array(k));
  for (const u of units) if (u.length > 1) u.forEach((a, i) => u.forEach((b, j) => { if (i !== j) O[a][b] += 1 / (u.length - 1) }));
  const c = O.map(l => l.reduce((s, e) => s + e, 0)), all = c.reduce((s, e) => s + e, 0); if (!(all > 1)) return null;
  const d = (i, j) => { const [a, b] = i < j ? [i, j] : [j, i]; let s = 0; for (let g = a; g <= b; g++) s += c[g]; return (s - (c[a] + c[b]) / 2) ** 2 };
  let seen = 0, chance = 0; for (let i = 0; i < k; i++) for (let j = 0; j < k; j++) if (i !== j) { seen += O[i][j] * d(i, j); chance += c[i] * c[j] * d(i, j) }
  return chance ? 1 - (all - 1) * seen / chance : null;
}

// The figures a paper needs for one pair of models. rows: counted comparisons, from analyse.
//   p: exact two-sided sign-flip test on the mean preference of each listener, so many answers by one person count once.
//   binomial: exact two-sided test on single answers without ties. It treats them as independent, which they are not.
//   alpha: Krippendorff's alpha, ordinal, on the five-point answers. Listeners who gave no answer to a clip pair are allowed.
function paper(rows, x, y, rand = Math.random) {
  const own = rows.filter(r => (r.a === x && r.b === y) || (r.a === y && r.b === x)).map(r => ({ who: r.listener, unit: [r.ca, r.cb].sort().join(), v: r.a === x ? -r.p : r.p })); // v above 0: x is better
  const n = own.length, win = own.filter(r => r.v > 0).length, lose = own.filter(r => r.v < 0).length, k = win + lose;
  const each = Object.values(Object.groupBy(own, r => r.who)).map(l => l.reduce((s, r) => s + Math.sign(r.v), 0) / l.length), m = each.length;
  let binomial = null, p = null, alpha = null;
  if (k) { let c = 2 ** -k, tail = 0; if (c > 0) { const lo = Math.min(win, lose); for (let i = 0; i <= lo; i++) { tail += c; c = c * (k - i) / (i + 1) } binomial = Math.min(1, 2 * tail) }
    else { const lg = [0]; for (let i = 1; i <= k; i++) lg[i] = lg[i - 1] + Math.log(i); for (let i = 0; i <= Math.min(win, lose); i++) tail += Math.exp(lg[k] - lg[i] - lg[k - i] - k * Math.LN2); binomial = Math.min(1, 2 * tail) } }
  if (m > 1) {
    const real = Math.abs(each.reduce((s, e) => s + e, 0)) - 1e-9; let hit = 0;
    if (m <= 16) { for (let i = 0; i < 2 ** m; i++) { let s = 0; for (let j = 0; j < m; j++) s += i >> j & 1 ? each[j] : -each[j]; if (Math.abs(s) >= real) hit++ } p = hit / 2 ** m }
    else { const N = 50000; for (let i = 0; i < N; i++) { let s = 0; for (const e of each) s += rand() < .5 ? e : -e; if (Math.abs(s) >= real) hit++ } p = (hit + 1) / (N + 1) }
  }
  alpha = krippendorff(Object.values(Object.groupBy(own, r => r.unit)).map(u => u.map(r => r.v + 2)));
  return { n, listeners: m, win, tie: n - k, lose, share: n ? (win + (n - k) / 2) / n : null, favour: each.filter(e => e > 0).length, p, binomial, alpha };
}

// 1-5 MOS naturalness ratings and correlation with UTMOS22 vs. Native-SQUIM.
function pearson(xs, ys) {
  const n = xs.length; if (n < 3) return null;
  const mx = xs.reduce((a, b) => a + b, 0) / n, my = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0, dx = 0, dy = 0;
  for (let i = 0; i < n; i++) { const a = xs[i] - mx, b = ys[i] - my; num += a * b; dx += a * a; dy += b * b; }
  return dx > 0 && dy > 0 ? num / Math.sqrt(dx * dy) : null;
}
function ranks(arr) {
  const idx = arr.map((v, i) => [v, i]).sort((a, b) => a[0] - b[0]), out = new Float64Array(arr.length);
  for (let i = 0; i < idx.length;) {
    let j = i; while (j + 1 < idx.length && idx[j + 1][0] === idx[i][0]) j++;
    const r = (i + j) / 2 + 1; for (let k = i; k <= j; k++) out[idx[k][1]] = r; i = j + 1;
  }
  return [...out];
}
function spearman(xs, ys) { return xs.length < 3 ? null : pearson(ranks(xs), ranks(ys)); }
// 95% interval of a rank correlation over n clips, from Fisher's z with the variance 1.06 / (n - 3).
function rankRange(rho, n) { if (rho == null || n < 5 || Math.abs(rho) > .9999) return null; const z = Math.atanh(rho), h = 1.96 * Math.sqrt(1.06 / (n - 3)); return [Math.tanh(z - h), Math.tanh(z + h)]; }

// Is voice x scored higher than voice y? Each listener counts once, with the difference between their two averages.
// A t interval over listeners, widened (Bonferroni) for the number of pairs of voices that are compared.
function mosGap(rows, x, y, tests = 1) {
  const mean = l => l.reduce((a, b) => a + b, 0) / l.length, of = (l, s) => l.filter(r => r.system === s).map(r => r.r);
  const each = Object.values(Object.groupBy(rows, r => r.listener)).map(l => [of(l, x), of(l, y)]).filter(([a, b]) => a.length && b.length).map(([a, b]) => mean(a) - mean(b)), n = each.length; if (!n) return null;
  const by = mean(each); if (n < 3) return { by, ci: null, listeners: n, clear: false };
  const half = tQuantile(1 - .025 / tests, n - 1) * Math.sqrt(each.reduce((s, d) => s + (d - by) ** 2, 0) / (n - 1) / n);
  return { by, ci: [by - half, by + half], listeners: n, clear: n >= MIN_LISTENERS && by - half > 0 };
}

function analyseMos(docs, key, { everything = false, who: just = null, reps = 10000, rand = Math.random } = {}) {
  const meta = key?.mos || {};
  const rows = [], people = [];
  for (const doc of docs) for (const [sid, s] of Object.entries(doc.sessions || {})) {
    if (s?.type !== 'mos' || !Array.isArray(s.ans)) continue;
    const who = `${doc.id}|${(s.name || '').trim().toLowerCase()}`;
    if (just && who !== just) continue;
    const keep = everything || (!s.after && s.level !== 'some');
    people.push({ who, session: sid, name: s.name || '', lang: s.lang || 'am', level: s.level || '', gear: s.gear || '', started: s.started || '', done: !!s.done, answers: s.ans.length, after: !!s.after, why: s.after ? 'after' : s.level === 'some' ? 'notFluent' : 'kept' });
    if (!keep) continue;
    const seen = new Set();
    for (const [at, t] of s.ans.entries()) {
      if (!t || typeof t.c !== 'string' || ![1, 2, 3, 4, 5].includes(t.r) || seen.has(t.c)) continue;
      seen.add(t.c);
      const m = meta[t.c]; if (!m) continue;
      rows.push({
        listener: who, name: s.name || '', level: s.level || '', gear: s.gear || '', session: sid, started: s.started || '', done: !!s.done,
        lang: m.lang || s.lang || 'am', clip: t.c, system: m.system, system_name: m.system_name || m.system,
        source_id: m.source_id || '', r: t.r, utmos22: m.utmos22, squim: m.squim,
        plays: t.plays || null, ms: t.ms || null, at, faults: t.t || [], note: t.n || '',
      });
    }
  }
  const byLang = {};
  const allLangs = [...new Set([...Object.values(meta).map(m => m.lang), ...rows.map(r => r.lang)])].filter(Boolean);
  for (const lang of allLangs) {
    const lrows = rows.filter(r => r.lang === lang);
    const lwho = [...new Set(lrows.map(r => r.listener))];
    const bySys = Object.groupBy(lrows, r => r.system);
    const systems = Object.entries(bySys).map(([sys, srows]) => {
      const mean = srows.reduce((a, r) => a + r.r, 0) / srows.length;
      const byPerson = Object.values(Object.groupBy(srows, r => r.listener));
      let ci = null;
      if (byPerson.length >= 3 && reps > 0) {
        const bs = new Float64Array(reps), of = byPerson.map(l => [l.reduce((a, r) => a + r.r, 0), l.length]);
        for (let k = 0; k < reps; k++) {
          let sum = 0, cnt = 0;
          for (let m = 0; m < of.length; m++) { const [s, n] = of[Math.floor(rand() * of.length)]; sum += s; cnt += n; }
          bs[k] = sum / cnt;
        }
        bs.sort();
        ci = [bs[Math.floor(.025 * bs.length)], bs[Math.floor(.975 * bs.length)]];
      }
      const uclips = [...new Map(srows.map(r => [r.clip, r])).values()];
      const ut = uclips.map(r => r.utmos22).filter(v => typeof v === 'number');
      const sq = uclips.map(r => r.squim).filter(v => typeof v === 'number');
      return {
        id: sys, name: srows[0].system_name, mean, ci, spread: [1, 2, 3, 4, 5].map(v => srows.filter(r => r.r === v).length), n: srows.length, listeners: byPerson.length, clips: uclips.length,
        utmos22: ut.length ? ut.reduce((a, b) => a + b, 0) / ut.length : null,
        squim: sq.length ? sq.reduce((a, b) => a + b, 0) / sq.length : null,
      };
    }).sort((a, b) => b.mean - a.mean);
    const clips = Object.entries(Object.groupBy(lrows, r => r.clip)).map(([clip, crows]) => ({
      clip, system: crows[0].system, name: crows[0].system_name, n: crows.length,
      human_mos: crows.reduce((a, r) => a + r.r, 0) / crows.length,
      utmos22: crows[0].utmos22, squim: crows[0].squim,
    }));
    const validU = clips.filter(c => typeof c.utmos22 === 'number');
    const validS = clips.filter(c => typeof c.squim === 'number');
    byLang[lang] = {
      lang, listeners: lwho.length, ratings: lrows.length, systems, clips,
      alpha: krippendorff(Object.values(Object.groupBy(lrows, r => r.clip)).map(u => u.map(r => r.r - 1))),
      corr: {
        utmos_pearson: pearson(validU.map(c => c.human_mos), validU.map(c => c.utmos22)),
        utmos_spearman: spearman(validU.map(c => c.human_mos), validU.map(c => c.utmos22)),
        squim_pearson: pearson(validS.map(c => c.human_mos), validS.map(c => c.squim)),
        squim_spearman: spearman(validS.map(c => c.human_mos), validS.map(c => c.squim)),
        n_clips: clips.length,
      },
    };
  }
  return { rows, people, byLang };
}
if (typeof module !== 'undefined') module.exports = { analyse, analyseMos, mosGap, paper, wordErrors, krippendorff, rankRange, tQuantile, MIN_LISTENERS };
