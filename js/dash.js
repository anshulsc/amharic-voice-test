// The dashboard: one set of filters and eleven pages, for everyone or for one listener.
// Everything that comes from listeners, the key or the transcripts goes through esc() before it is drawn.
function makeDashboard({ $, esc, ic, all: every, mark, FAULTS, OPTS, MOS_OPTS, LEVELS, GEAR, LANGS, tongue, langs, minutes, mosMin, tasks, taskOf, D, play, stop, playing }) {
  const pct = x => Math.round(100 * x) + '%', one = x => (100 * x).toFixed(1) + '%', cap = s => s ? s[0].toUpperCase() + s.slice(1) : '', dec = (v, d = 2) => v == null || isNaN(v) ? '–' : v.toFixed(d).replace(/^-(0\.0+)$/, '$1');
  const many = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`, med = v => { const s = [...v].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : null }, sum = (l, f = x => x) => l.reduce((n, x) => n + f(x), 0), avg = l => l.length ? sum(l) / l.length : null;
  const and = l => l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' and ' + l.at(-1);
  // Pages: id, name in the menu, icon, title, what it is for, and the filters that matter there.
  const PAGES = [['Results', [
    ['overview', 'Overview', 'chart', 'Results', '', 'Task Who Use Voice Kind'],
    ['scores', 'Scores 1 to 5', 'star', 'Scores from 1 to 5', 'Part 1, next to UTMOS22 and Native-SQUIM.', 'Who Use'],
    ['compare', 'Comparisons', 'scale', 'Comparisons', 'Two voices side by side. Which one do people prefer?', 'Task Who Use Voice Kind'],
  ]], ['Look closer', [
    ['listeners', 'Listeners', 'users', 'Listeners', 'Who has listened, how far they are, and whose answers count.', ''],
    ['answers', 'Answers', 'table', 'Answers', 'Every single answer, the latest part first. Choose one to hear it.', 'Task Who Voice Kind'],
    ['audio', 'Clips', 'sound', 'Clips', 'Hear any clip next to its results.', 'Who Use Voice Kind'],
    ['feedback', 'Problems', 'flag', 'Problems and comments', 'What listeners marked and wrote.', 'Task Who Use Voice Kind'],
    ['clarity', 'Clarity', 'msg', 'Clarity', 'Can a computer understand the words? This does not say how natural a voice is.', 'Voice Kind'],
  ]], ['Manage', [
    ['tasks', 'Tests', 'tune', 'Tests', 'What people listen to, and how to invite them.', ''],
    ['exports', 'Export', 'save', 'Export', 'Every file follows the filters above, and leaves out the listeners you have unticked.', 'Task Who Use Voice Kind'],
    ['about', 'Data and method', 'book', 'Data and method', 'What counts, how it is calculated, and how to add more.', ''],
  ]]], page = id => PAGES.flatMap(g => g[1]).find(p => p[0] === id), MAIN = ['overview', 'scores', 'compare', 'listeners'], BRIEF = { scores: 'Scores', compare: 'Compare' };
  const WHY = { kept: 'Counted', open: 'No hidden check yet', failed: 'Failed a hidden check', notFluent: 'Not fluent', after: 'Knew the models' };
  const FAST = 3000, FEW = 25; // an answer in under 3 seconds can hardly come from listening. FEW is the number of answers on a page.
  const S = { view: 'overview', lang: '', task: '', plan: null, note: '', who: '', use: null, voice: '', cat: '', sort: '', q: '', clips: '', quick: '', from: 0, open: null, cell: '', by: '', tex: 'scores', more: false };
  const clean = { q: '', sort: '', quick: '', from: 0, open: null, cell: '', by: '', more: false }; // what belongs to one page only
  // Listeners the admin has unticked, such as their own trial runs. Kept in this browser. Their answers are never deleted.
  const OUT = 'tts-dash-left-out';
  let out = new Set(); try { out = new Set(JSON.parse(localStorage.getItem(OUT) || '[]')) } catch {}
  const leaveOut = (list, on) => { for (const w of list) on ? out.add(w) : out.delete(w); try { localStorage.setItem(OUT, JSON.stringify([...out])) } catch {} };
  const whoIs = (d, s) => `${d.id}|${(s.name || '').trim().toLowerCase()}`; // as in stats.js
  const gone = () => folk.filter(p => p.out).length;
  // Answers from sets that are in no current task are kept under 'old'.
  const idOf = set => taskOf(set)?.id || 'old', visibleTasks = () => tasks().filter(t => !S.lang || tongue(t) === S.lang), several = () => visibleTasks().length > 1;
  const inLang = (list, lang) => !lang ? list : list.map(d => ({ ...d, sessions: Object.fromEntries(Object.entries(d.sessions).filter(([, s]) => s.type === 'mos' ? (s.lang || 'am') === lang : tongue(taskOf(s.set)) === lang)) }));
  const inTask = (list, id) => list.map(d => ({ ...d, sessions: Object.fromEntries(Object.entries(d.sessions).filter(([, s]) => !id || (s.type !== 'mos' && idOf(s.set) === id))) }));
  const modelsIn = t => t.models || [...new Set(D().sets.slice(t.from, t.to).flat().flatMap(([, a, b]) => [a, b]).map(c => key.clips[c]?.[0]).filter(m => m && m !== '!'))].sort((x, y) => Object.keys(key.names).indexOf(x) - Object.keys(key.names).indexOf(y));
  const tongues = () => S.lang ? [S.lang] : langs(), lname = l => LANGS[l] || l, mixed = () => langs().length > 1 && !S.lang; // answers in several languages are on the page
  const mosClips = l => Object.entries(key.mos || {}).filter(([, m]) => m.lang === l), mosSize = l => (D().mos?.[l] || []).length, clipNo = c => { for (const l of Object.values(D().mos || {})) { const i = l.findIndex(x => x.clip === c); if (i >= 0) return i + 1 } return '' };
  const named = t => langs().length > 1 && !t.models ? lname(tongue(t)) : ''; // the language, where there are several
  const tongueOf = t => mixed() ? named(t) : ''; // on the screen: only while several languages are shown
  const short = t => (t.title || '').replace(/\s*\(A vs\.? B\)\s*$/, ''), pairName = t => modelsIn(t).map(nameOf).join(' vs ') || 'key missing';
  const title = t => (named(t) ? named(t) + ' · ' : '') + (t.title ? t.title + ' — ' : '') + pairName(t);
  const plain = id => { const t = tasks().find(t => t.id === id); return t ? title(t) : 'Earlier sets' };
  const partName = id => { const t = tasks().find(t => t.id === id); return t ? short(t) || pairName(t) : 'Earlier sets' }; // short, for tables
  let docs, counted, byTask, chosen, everybody, key, asr, R, G, M, Mall, Mg, folk = [], models, mounted = false, stamp = 0, last = '';

  // A model keeps its colour in every view, whatever is filtered or ranked. The human voice is always drawn in the colour of the text.
  // Models that meet in a task or share a language never share a colour, as long as there are six or fewer.
  let tint, mosName;
  const isHuman = m => /^human/.test(m), nameOf = m => isHuman(m) ? 'Human voice' : key.names[m] || mosName[m] || m;
  function paint() {
    tint = {}; mosName = Object.fromEntries(Object.values(key.mos || {}).map(m => [m.system, m.system_name || m.system]));
    const each = [...shelf(), ...tasks()].map(modelsIn), all = [...each, ...langs().map(l => [...new Set([...tasks().filter(t => tongue(t) === l).flatMap(modelsIn), ...mosClips(l).map(([, m]) => m.system).filter(m => !isHuman(m))])])];
    const order = [...new Set([...tasks().flatMap(modelsIn), ...all.flat(), ...Object.keys(key.names)])];
    order.forEach((m, i) => { const near = new Set(all.filter(l => l.includes(m)).flat().map(x => tint[x])), uses = c => Object.values(tint).filter(x => x === c).length; tint[m] = [0, 1, 2, 3, 4, 5].filter(c => !near.has(c)).sort((x, y) => uses(x) - uses(y) || x - y)[0] ?? i % 6 });
  }
  const shelf = () => (D().shelf || []).filter(t => !tasks().some(x => x.id === t.id)); // tasks hidden from listeners for now
  const hue = m => isHuman(m) ? '--c:var(--ink)' : `--c:var(--m${tint[m] ?? 0})`, label = m => esc(nameOf(m));
  const dot = m => `<i class="dot" style="${hue(m)}"></i>`, model = m => `<span class="mdl">${dot(m)}<span>${label(m)}</span></span>`;
  const tip = t => `data-tip="${esc(t)}" tabindex="0"`, hint = t => `data-tip="${esc(t)}"`; // hint: too many of them to stop at each with the keyboard
  const base = i => i.slice(0, i.lastIndexOf('.')), empty = t => `<p class="mut none">${t}</p>`;
  const winner = r => r.p === 0 ? null : r.p < 0 ? r.a : r.b;
  const tally = rows => Object.fromEntries(models.map(m => { const l = rows.filter(r => r.a === m || r.b === m); return [m, { n: l.length, w: l.reduce((s, r) => s + (r.p === 0 ? .5 : +(winner(r) === m)), 0) }] }));
  // Plain words for the kinds of sentence in the key.
  const KINDS = { gemination: 'Doubled sounds', chat: 'Everyday talk', codeswitch: 'Mixed with English', english: 'English words', news: 'News', phone: 'Phone numbers', numbers: 'Numbers', time: 'Times' };
  const kindName = k => KINDS[k] || (/clon/.test(k) ? 'Voice cloning' : /clean|addis/.test(k) ? 'Clean speech' : cap(String(k ?? '').replace(/[_-]+/g, ' '))), voiceName = v => ({ female: 'Woman', male: 'Man', unstated: 'Not stated' })[v] || cap(v || ''), spokenBy = v => ({ female: 'Spoken by a woman', male: 'Spoken by a man', unstated: 'Speaker not stated' })[v] || `Spoken by: ${voiceName(v)}`;

  // Building blocks
  const btn = (text, icon, at, cls = 'btn') => `<button class="${cls}" ${at}>${icon ? ic(icon) : ''}<span>${text}</span></button>`;
  const csv = (kind, text, scope = '', cls = 'btn') => btn(text, 'save', `data-csv="${kind}"${scope ? ` data-scope="${esc(scope)}"` : ''}`, cls), json = (kind, text, scope = '', cls = 'btn') => btn(text, 'save', `data-json="${kind}"${scope ? ` data-scope="${esc(scope)}"` : ''}`, cls);
  const card = (title, note, body, { cls = '', acts = '', id = '' } = {}) => `<section class="card ${cls}"${id ? ` id="${id}"` : ''}>${title ? `<div class="chead"><div><h2>${title}</h2>${note ? `<p class="mut">${note}</p>` : ''}</div>${acts ? `<div class="right">${acts}</div>` : ''}</div>` : ''}${body}</section>`;
  // A table. On a phone each row turns into a small card that repeats the names of the columns.
  const grid = (cols, rows, cls = '') => { const c = cols.map(x => Array.isArray(x) ? x : [x, '']); return `<div class="scroll"><table class="g ${cls}"><thead><tr>${c.map(([t, k]) => `<th scope="col" class="${k}">${esc(t)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr ${r.at || ''}>${(r.c || r).map((x, i) => `<td class="${c[i][1]}" data-l="${esc(c[i][0])}">${x}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` };
  const table = (head, rows) => grid(head, rows.map(r => r.map(x => esc(x))));
  const asTable = (head, rows) => `<details class="tbl"><summary>Show as a table</summary>${table(head, rows)}</details>`;
  const legend = (list = models) => list.length < 2 ? '' : `<p class="legend">${list.map(model).join('')}</p>`;
  const pbar = (n, max, cls = '') => `<span class="pbar ${cls}"><i style="width:${max ? Math.min(100, 100 * n / max) : 0}%"></i></span>`;
  const figure = (v, l, t = '') => `<div><b>${v}</b><span>${l}</span>${t ? `<small>${t}</small>` : ''}</div>`;
  const chip = (cls, text, icon = '') => `<span class="chip ${cls}">${icon ? ic(icon, 13) : ''}${text}</span>`;
  const hear = (c, name, cls = 'btn sm', say = 'Play') => `<button class="${cls}" data-c="${esc(c)}" data-name="${esc(name)}" data-say="${esc(say)}" aria-label="Play ${esc(name)}">${ic('play')}<span>${esc(say)}</span></button>`;
  const hearIcon = (c, name) => `<button class="icon sm" data-c="${esc(c)}" data-name="${esc(name)}" aria-label="Play ${esc(name)}">${ic('play')}</button>`;
  const secs = ms => ms ? `${ms < 9950 ? (ms / 1000).toFixed(ms < 3000 ? 1 : 0) : Math.round(ms / 1000)} s` : '–', day = d => { const x = new Date(d); return isNaN(x) ? '–' : x.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) };
  const said5 = p => p === 0 ? 'No difference' : `${OPTS[p + 2]}`;

  // Two models: one bar split between them. More: a dot for each on a 0 to 100% line, one line per model.
  function share(rows) {
    const t = tally(rows), n = rows.length, had = models.filter(m => t[m].n);
    if (!n) return '<span class="mut">No answers</span>';
    if (had.length === 2) { const [x, y] = had, s = t[x].w / t[x].n; return `<div class="split" ${tip(`${nameOf(x)} ${pct(s)}, ${nameOf(y)} ${pct(1 - s)}, from ${many(n, 'answer')}. Ties count as half each.`)}><b>${pct(s)}</b><div>${s > 0 ? `<i style="${hue(x)};flex:${s}"></i>` : ''}${s < 1 ? `<i style="${hue(y)};flex:${1 - s}"></i>` : ''}</div><b>${pct(1 - s)}</b></div>` }
    return had.map(m => `<div class="line half" ${tip(`${nameOf(m)} preferred ${pct(t[m].w / t[m].n)} of ${many(t[m].n, 'answer')}`)}><u style="${hue(m)};left:${100 * t[m].w / t[m].n}%"></u></div>`).join('');
  }
  const shareRows = list => `<div class="rows">${list.map(([name, rows]) => `<div class="srow"><span>${name}</span><div>${share(rows)}</div><small>${many(rows.length, 'answer')}</small></div>`).join('')}</div>`;
  // Bars grouped by label, one bar for each model, on a common scale.
  function bars(list, show) {
    const max = Math.max(...list.flatMap(r => models.map(m => r.hi?.[m] ?? r.v[m] ?? 0)), 1e-9);
    return `<div class="rows">${list.map(r => `<div class="brow"><span>${r.name}</span><div>${models.filter(m => r.v[m] != null).map(m => `<div class="bar" ${tip(`${nameOf(m)}: ${show(r.v[m])}${r.lo ? `, 95% interval ${show(r.lo[m])} to ${show(r.hi[m])}` : ''}`)}><div><i style="${hue(m)};width:${100 * r.v[m] / max}%"></i>${r.lo ? `<s style="left:${100 * r.lo[m] / max}%;width:${100 * (r.hi[m] - r.lo[m]) / max}%"></s>` : ''}</div><b>${show(r.v[m])}</b></div>`).join('')}</div></div>`).join('')}</div>`;
  }
  const groupsOf = rows => { const v = [...new Set(rows.map(r => r.voice))].sort(), c = [...new Set(rows.map(r => r.cat))]; return [...(v.length > 1 ? v.map(k => [esc(spokenBy(k)), rows.filter(r => r.voice === k)]) : []), ...(c.length > 1 ? c.map(k => [esc(kindName(k)), rows.filter(r => r.cat === k)]) : [])] };
  // A dot on a line, with its 95% interval as a thicker piece of the line. The scale is written once, under the last row.
  const at = (v, lo, hi) => Math.max(0, Math.min(100, 100 * (v - lo) / (hi - lo)));
  const line = (v, ci, lo, hi, color, text, cls = '') => `<div class="line ${cls}" style="${color}" ${tip(text)}>${ci ? `<i style="left:${at(ci[0], lo, hi)}%;width:${at(ci[1], lo, hi) - at(ci[0], lo, hi)}%"></i>` : ''}${v == null ? '' : `<u style="left:${at(v, lo, hi)}%"></u>`}</div>`;
  const drow = (name, plot, value) => `<div class="drow"><span>${name}</span>${plot}<b>${value}</b></div>`;
  const scale = (list, lo, hi) => `<div class="drow scale" aria-hidden="true"><span></span><div class="line">${list.map(([v, t]) => `<em style="left:${at(v, lo, hi)}%">${t ?? v}</em>`).join('')}</div><b></b></div>`;
  // How many people gave a 1, a 2 and so on, as one bar.
  const spread = n => { const all = sum(n) || 1; return `<div class="spread" ${tip(n.map((k, i) => `${i + 1}: ${k}`).join(', '))}>${n.map((k, i) => k ? `<i style="flex:${k};background:var(--s${i + 1})"></i>` : '').join('')}</div>` };
  const spreadKey = '<p class="legend">' + [1, 2, 3, 4, 5].map(n => `<span class="mdl"><i class="sq" style="background:var(--s${n})"></i>${n}</span>`).join('') + '</p>';
  // Each dot is one clip: what people gave it, and what a program gave it. On the dashed line both agree.
  function scatter(clips, k, name) {
    const W = 330, H = 262, L = 26, B = 40, x = v => L + (v - 1) / 4 * (W - L - 12), y = v => H - B - (v - 1) / 4 * (H - B - 10), l = clips.filter(c => typeof c[k] === 'number');
    return `<svg class="scatter" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(`${name} against people, ${l.length} clips`)}">${[1, 2, 3, 4, 5].map(v => `<path class="gl" d="M${L} ${y(v)}H${W - 12}"/><text x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${v}</text><text x="${x(v)}" y="${H - B + 17}" text-anchor="middle">${v}</text>`).join('')}<path class="dia" d="M${x(1)} ${y(1)}L${x(5)} ${y(5)}"/><text x="${(L + W - 12) / 2}" y="${H - 5}" text-anchor="middle">Score from people</text>${l.map(c => `<circle cx="${x(c.human_mos).toFixed(1)}" cy="${y(Math.max(1, Math.min(5, c[k]))).toFixed(1)}" r="5" data-clip="${esc(c.clip)}" ${hint(`Clip ${clipNo(c.clip)}, ${nameOf(c.system)}: people ${dec(c.human_mos)}, ${name} ${dec(c[k])}`)}/>`).join('')}</svg>`;
  }
  const agreement = r => r == null ? 'Too few clips to say.' : r >= .8 ? 'Puts the clips in almost the same order as people do.' : r >= .6 ? 'Puts the clips in much the same order as people do.' : r >= .4 ? 'Agrees with people only partly.' : r >= .2 ? 'Agrees with people only a little.' : r > -.2 ? 'No clear link with what people say.' : 'Tends to put the clips in the opposite order.';
  const setSize = (n = tasks()[0].from) => (D().sets[n] || D().sets[0]).length;

  // Part 1, for each language on the page that has scores.
  const blocks = () => tongues().map(l => M.byLang[l]).filter(b => b?.ratings), voicesIn = b => b.systems.filter(s => !isHuman(s.id)), pairsOf = n => n * (n - 1) / 2;
  // The best voice of part 1, once enough people have listened. Two voices are told apart by the difference each listener makes between them.
  function leader(b) {
    const v = voicesIn(b), [x, y] = v; if (!x) return null;
    const enough = b.listeners >= MIN_LISTENERS && !S.use && !S.who, g = y && mosGap(M.rows.filter(r => r.lang === b.lang), x.id, y.id, pairsOf(v.length));
    return { x, y, h: b.systems.find(s => isHuman(s.id)), n: v.length, enough, clear: enough && (!y || g.clear) };
  }
  const of8 = n => `${n} of the ${MIN_LISTENERS} listeners`;
  // One sentence on a language, and one that explains it.
  function verdictOf(l) {
    const b = M.byLang[l], L = b?.ratings ? leader(b) : null, r = byTask.filter(x => tongue(x.t) === l), ab = r.filter(x => x.r.rows.length), done = r.filter(x => x.r.enough), wins = done.filter(x => x.r.best).map(x => x.r.ranking[0].id);
    const tests = done.length ? `${wins.length} of ${many(r.length, 'comparison test')} ${wins.length === 1 ? 'has' : 'have'} a clear winner.` : '';
    if (L?.enough) {
      const human = L.h ? `The human voice gets ${dec(L.h.mean, L.clear ? 1 : 2)}. ` : '', also = wins.length && wins.every(m => m === L.x.id) ? `When people compare two voices, they also prefer ${nameOf(L.x.id)}.` : tests;
      return L.clear ? [2, `${nameOf(L.x.id)} is the best ${L.n > 2 ? `of the ${L.n} voices` : 'voice'}, with ${dec(L.x.mean, 1)} of 5`, human + also] : [2, `${nameOf(L.x.id)} and ${nameOf(L.y.id)} are too close to call`, `They get ${dec(L.x.mean)} and ${dec(L.y.mean)} of 5. ${human}${also}`];
    }
    if (S.use) { if (!L && !ab.length) return [0, 'No answers yet', '']; const top = L ? nameOf(L.x.id) : ab.length === 1 ? nameOf(ab[0].r.ranking[0].id) : ''; return [1, top ? `Early look: ${top} is ahead` : `Early look at ${many(ab.length, 'test')}`, ''] }
    if (!L && done.length) return [2, r.length === 1 ? (wins.length ? `${nameOf(wins[0])} sounds more natural` : 'No clear winner') : `${wins.length} of ${r.length} tests have a clear winner`, ''];
    const n = Math.max(b?.listeners || 0, ...r.map(x => x.r.listeners)); if (!n) return [0, 'No answers yet', ''];
    const top = L ? nameOf(L.x.id) : r.length === 1 && ab.length ? nameOf(ab[0].r.ranking[0].id) : '';
    return [1, top ? `${top} is ahead, but it is too early to say` : 'It is too early to name a winner', `${of8(L ? b.listeners : n)} needed so far${L && ab.length ? ' in part 1' : ''}.`];
  }
  function heading() {
    const v = $('verdict'), b = $('basis'), off = gone(), part = [S.cat && `of the kind “${kindName(S.cat)}”`, S.voice && spokenBy(S.voice).toLowerCase()].filter(Boolean).join(', '), join = (...l) => l.filter(Boolean).join(' ');
    const extra = join(S.use && R.rows.length + M.rows.length && 'This includes answers that have not passed the checks, so do not report it.', off && `${many(off, 'listener')} left out by you.`, part && `Only sentences ${part}.`);
    if (S.who) { v.textContent = `Only ${folk.find(p => p.who === S.who).name}`; b.textContent = 'All answers of this person, whether they count or not. Choose Clear to see everyone.'; return }
    if (S.view === 'compare' || S.task ? !R.rows.length : !R.rows.length && !M.rows.length) { v.textContent = folk.length ? 'No answers to show' : 'No answers yet'; b.textContent = folk.length ? join(extra, !off && 'Nothing counts so far. Choose All next to Answers to see everything.') : 'Send people the invitation to start.'; return }
    if (S.task || (S.view === 'compare' && byTask.length === 1)) { // one test
      const r = (S.task ? byTask.find(x => x.t.id === S.task) : byTask[0])?.r || R, [x] = r.ranking;
      v.textContent = S.use ? (x.share > .505 ? `Early look: ${x.name} is ahead` : 'Early look: an even match') : !r.enough ? `${x.name} is ahead, but it is too early to say` : r.best ? `${x.name} sounds more natural` : 'Too close to call';
      b.textContent = join(!r.enough && !S.use && `${r.listeners} of the ${MIN_LISTENERS} listeners needed so far.`, extra); return;
    }
    if (S.view === 'compare') { const won = byTask.filter(x => x.r.enough && x.r.best).length, ready = byTask.filter(x => x.r.enough).length; v.textContent = S.use ? `Early look at ${many(byTask.length, 'test')}` : `${won} of ${byTask.length} tests ${won === 1 ? 'has' : 'have'} a clear winner`; b.textContent = join(!S.use && ready < byTask.length && `${ready} of ${byTask.length} have the ${MIN_LISTENERS} listeners they need.`, extra); return }
    const l = tongues().map(x => [x, verdictOf(x)]);
    if (l.length === 1) { v.textContent = l[0][1][1]; b.textContent = join(l[0][1][2], extra); return }
    const ready = l.filter(x => x[1][0] === 2).length;
    v.textContent = ready ? `Enough listeners for a verdict in ${ready} of ${l.length} languages` : S.use ? 'Early look at every language' : 'It is too early to name the best voice';
    b.innerHTML = l.map(([x, [, t, more]]) => `<span class="per"><b>${esc(lname(x))}:</b> ${esc(t)}. ${esc(more)}</span>`).join('') + (extra ? `<span class="per">${esc(extra)}</span>` : '');
  }

  // What to know or do next. Always about the whole group, whatever is filtered besides the language.
  function advice() {
    const list = [], add = (icon, text, act = '', cls = '') => list.push(`<li class="${cls}">${ic(icon, 18)}<span>${text}</span>${act}</li>`), all = analyse(counted, key, { reps: 0 }), u = all.used;
    const look = p => btn('Look', '', `data-who="${esc(p.who)}" aria-label="Look at ${esc(p.name)}"`, 'btn sm'), invite = l => btn('Invite', 'copy', `data-invite="${esc(l)}" aria-label="Copy the invitation, ${esc(lname(l))}"`, 'btn sm');
    for (const l of tongues()) {
      const n = [...(mosSize(l) ? [Mg.byLang[l]?.listeners || 0] : []), ...group.filter(x => tongue(x.t) === l).map(x => x.r.listeners)], low = Math.min(...n), name = langs().length > 1 ? `<b>${esc(lname(l))}</b>` : 'The test';
      low < MIN_LISTENERS ? add('users', `${name} needs ${many(MIN_LISTENERS - low, 'more listener')}. A verdict takes ${MIN_LISTENERS} in ${n.length > 1 ? `each part, and the smallest has ${low}` : `all, and there ${low === 1 ? 'is' : 'are'} ${low}`}.`, invite(l)) : add('check', `${name} has enough listeners for a verdict${n.length > 1 ? ' in every part' : ''}.`, '', 'good');
    }
    const mine = folk.filter(p => !p.out), bad = mine.filter(p => p.missed), quick = mine.filter(p => !p.missed && p.times.length >= 10 && p.fast / p.times.length > .3), busy = mine.filter(p => p.todo > 0 && p.done);
    for (const p of bad.slice(0, 3)) add('warn', `<b>${esc(p.name)}</b> missed ${p.missed} of ${many(p.checks, 'hidden check')}. ${p.mrows.length ? 'The scores from part 1 still count, so untick this person if you doubt them.' : 'Those parts are not counted.'}`, look(p), 'warn');
    if (bad.length > 3) add('warn', `${many(bad.length - 3, 'more listener')} missed a hidden check. If this keeps happening, ask about their headphones.`, btn('Open', '', 'data-view="listeners"', 'btn sm'), 'warn');
    for (const p of quick.slice(0, 2)) add('clock', `<b>${esc(p.name)}</b> gave ${p.fast} of ${many(p.times.length, 'answer')} in under 3 seconds.`, look(p), 'warn');
    for (const p of busy.slice(0, 2)) add('clock', `<b>${esc(p.name)}</b> has done ${p.done} of ${p.done + p.todo} answers and can carry on.`, look(p));
    if (busy.length > 2) add('clock', `${many(busy.length - 2, 'more listener')} ${busy.length === 3 ? 'has' : 'have'} not finished.`, btn('Open', '', 'data-view="listeners"', 'btn sm'));
    for (const { t, r } of group) if (r.enough && !r.best) add('scale', `${modelsIn(t).map(m => `<b>${label(m)}</b>`).join(' and ')} are too close to call. More listeners may settle it.`, invite(tongue(t)));
    const side = all.rows.filter(r => r.p), a = side.filter(r => r.p < 0).length / side.length;
    if (side.length >= 30 && Math.abs(a - .5) > 1 / Math.sqrt(side.length)) add('warn', `Side ${a > .5 ? 'A' : 'B'} was chosen ${pct(Math.max(a, 1 - a))} of the time, more than chance explains. Sides are shuffled, so this adds noise rather than favouring a model.`, '', 'warn');
    if (u.repeats >= 10 && u.repeatSame / u.repeats < .6) add('warn', `Only ${pct(u.repeatSame / u.repeats)} of repeated pairs got the same answer. The voices may be hard to tell apart.`, '', 'warn');
    if (all.unknown) add('warn', `${many(all.unknown, 'clip')} missing from the answer key.`, '', 'warn');
    return `<ul class="advice">${list.slice(0, 8).join('')}</ul>`;
  }

  // One line for each test. Every test is judged alone, with intervals widened for the number of tests.
  function outcome(r, full) {
    if (!r.rows.length) return chip('', 'No answers yet');
    if (S.who) return chip('', 'One listener');
    if (S.use) return chip('warn', 'Early look');
    if (!r.enough) return chip('run', `${r.listeners} of ${MIN_LISTENERS} listeners`);
    return r.best ? chip('ok', full ? `${esc(r.ranking[0].name)} is better` : 'Clear winner', 'check') : chip('', 'Too close to call');
  }
  function testTable(full) {
    const nums = full ? Object.groupBy(paperRows().filter(r => !r.kind), r => r.t.id) : {};
    return grid([['Test', 'test'], ...(full ? [['Voices', 'pair']] : []), ['First preferred', 'pre k3'], ['Interval', 'plot k8'], ...(full ? [['Answers', 'rt k4'], ['Listeners', 'rt k4'], ['p', 'rt k4']] : []), ['Result', 'res'], ...(full ? [['', 'end k4']] : [])], byTask.map(({ t, r }) => {
      const ms = modelsIn(t), two = ms.length === 2, x = ms[0], p = r.pairs[0], w = tallyOf(r.rows, x), ci = two && p?.ci && (p.a === x ? p.ci : [1 - p.ci[1], 1 - p.ci[0]]), n = nums[t.id]?.[0], won = r.best && !S.use && !S.who && r.ranking[0].id, voices = ms.map(m => m === won ? `<b>${model(m)}</b>` : model(m)).join('') || 'Key missing';
      return { at: 'class="trow"', c: [`<button class="text" data-task="${esc(t.id)}">${esc(partName(t.id))}</button>${tongueOf(t) ? `<small>${esc(tongueOf(t))}</small>` : ''}${full ? '' : `<div class="under">${voices}</div>`}`, ...(full ? [voices] : []), !r.rows.length ? '–' : two ? `<b>${pct(w)}</b>${ci ? `<small>${Math.round(100 * ci[0])} to ${Math.round(100 * ci[1])}</small>` : ''}` : '', !r.rows.length ? '' : two ? line(w, ci, 0, 1, '--c:var(--ink)', `${nameOf(x)} preferred in ${pct(w)} of ${many(r.rows.length, 'answer')}${ci ? `, 95% interval ${pct(ci[0])} to ${pct(ci[1])}` : ''}`, 'half') : share(r.rows),
        ...(full ? [r.rows.length, r.listeners, small(n?.p) || '–'] : []), outcome(r), ...(full ? [iconBtn('save', `Results of this test, CSV`, `data-csv="results" data-scope="task:${esc(t.id)}"`)] : [])] };
    }), 'tests flow');
  }
  const tallyOf = (rows, x) => rows.length ? sum(rows, r => r.p === 0 ? .5 : +(winner(r) === x)) / rows.length : null;
  const iconBtn = (icon, text, attrs) => `<button class="icon sm" ${attrs} title="${esc(text)}">${ic(icon)}<span class="sr">${esc(text)}</span></button>`;
  function split5(p, rows = R.rows) { // answers for one pair of models, from "x much better" to "y much better"
    rows = rows.filter(r => (r.a === p.a && r.b === p.b) || (r.a === p.b && r.b === p.a)); const n = [0, 0, 0, 0, 0];
    rows.forEach(r => n[(r.a === p.a ? r.p : -r.p) + 2]++); if (!rows.length) return '';
    const names = [`${nameOf(p.a)} much better`, `${nameOf(p.a)} slightly better`, 'No difference', `${nameOf(p.b)} slightly better`, `${nameOf(p.b)} much better`], col = [hue(p.a), hue(p.a), '--c:var(--none)', hue(p.b), hue(p.b)];
    return `<div class="five" role="img" aria-label="${esc(names.map((x, i) => `${x}: ${n[i]}`).join(', '))}">${n.map((k, i) => k ? `<i class="${i % 2 ? 'slight' : ''}" style="${col[i]};flex:${k}" ${tip(`${names[i]}: ${k} of ${rows.length}`)}></i>` : '').join('')}</div>
      <div class="fkey">${names.map((x, i) => `<span><i class="${i % 2 ? 'slight' : ''}" style="${col[i]}"></i>${esc(x)}<b>${n[i]}</b></span>`).join('')}</div>`;
  }
  // Every voice against every voice, for a language with three or more of them.
  function matrix(l) {
    const tests = byTask.filter(x => tongue(x.t) === l), ms = [...new Set(tests.flatMap(x => modelsIn(x.t)))], met = {}, due = {}; if (ms.length < 3 || ms.length > 9) return '';
    for (const { t } of tests) for (const a of modelsIn(t)) for (const b of modelsIn(t)) due[a + '|' + b] = t;
    for (const { t, r } of tests) for (const p of r.pairs) if (p.n) { const own = r.rows.filter(q => [q.a, q.b].includes(p.a) && [q.a, q.b].includes(p.b)), s = tallyOf(own, p.a); met[p.a + '|' + p.b] = { t, s, ci: p.ci, win: p.clear ? 1 : 0 }; met[p.b + '|' + p.a] = { t, s: 1 - s, ci: p.ci && [1 - p.ci[1], 1 - p.ci[0]], win: p.clear ? -1 : 0 } }
    const free = choices().filter(c => !c.id), cell = (a, b) => {
      if (a === b) return '<span class="self">–</span>'; const c = met[a + '|' + b];
      if (c) return `<button class="cell ${c.win > 0 ? 'up' : c.win < 0 ? 'dn' : ''}" data-task="${esc(c.t.id)}" aria-label="${esc(`${nameOf(a)} preferred over ${nameOf(b)}: ${pct(c.s)}`)}"><b>${pct(c.s)}</b><small>${c.ci ? `${Math.round(100 * c.ci[0])} to ${Math.round(100 * c.ci[1])}` : 'early'}</small></button>`;
      if (due[a + '|' + b]) return `<button class="cell" data-task="${esc(due[a + '|' + b].id)}" aria-label="${esc(`${nameOf(a)} and ${nameOf(b)}: no answers yet`)}"><small>No answers yet</small></button>`;
      return free.some(f => alike(f, [a, b])) ? `<button class="cell add" data-test="${esc(a)}|${esc(b)}">Test</button>` : '<span class="self mut">Not compared</span>';
    };
    return card(`Every voice against every voice${mixed() ? `, ${esc(lname(l))}` : ''}`, 'How often the voice in the row was preferred over the one in the column. Choose a cell to see that test.', `<div class="scroll"><table class="g mx stick"><thead><tr><th scope="col">Row over column</th>${ms.map(m => `<th scope="col">${model(m)}</th>`).join('')}</tr></thead><tbody>${ms.map(a => `<tr><th scope="row">${model(a)}</th>${ms.map(b => `<td>${cell(a, b)}</td>`).join('')}</tr>`).join('')}</tbody></table></div><p class="legend"><span class="mdl"><i class="sq up"></i>Row voice is better</span><span class="mdl"><i class="sq dn"></i>Row voice is worse</span><span class="mdl"><i class="sq"></i>Not settled</span></p>`);
  }

  // Choosing the tests. Nothing changes for listeners until the file is on GitHub.
  const alike = (t, l) => { const m = modelsIn(t); return m.length === l.length && l.every(x => m.includes(x)) };
  // Everything that can be ticked: tests made before, hidden ones included, then each pair of models with enough sentences in common.
  function choices() {
    const made = [...tasks(), ...shelf()].filter(t => modelsIn(t).length), all = Object.keys(key.names).filter(m => m !== '!' && Object.values(key.current).some(c => c[m]));
    const shared = (a, b) => new Set(Object.keys(key.current).filter(i => !i.startsWith('kit-') && key.current[i][a] && key.current[i][b]).map(base)).size;
    return [...made, ...all.flatMap((a, i) => all.slice(i + 1).map(b => ({ models: [a, b] }))).filter(t => !made.some(x => alike(x, t.models)) && shared(...t.models) >= 16)];
  }
  const same = (x, y) => x.id ? x.id === y.id : !y.id && alike(y, x.models), ticked = c => S.plan.some(t => same(c, t));
  // Ticking a test that was made before brings back the same test, with its answers.
  const tick = (c, on) => { S.plan = S.plan.filter(t => !same(c, t)); if (on) S.plan.push({ ...c }) };
  const long = m => m < 90 ? many(m, 'minute') : `${+(m / 60).toFixed(1)} hours`;
  function planner() {
    S.plan ||= tasks().map(t => ({ ...t }));
    const list = choices().map((c, i) => [c, i]), on = list.map(([c]) => ticked(c)), n = S.plan.length, fin = Object.fromEntries(tasks().map(t => [t.id, folk.filter(p => p.parts.some(x => x.id === t.id && x.n >= x.size)).length]));
    const changed = S.plan.some(t => !tasks().some(x => x.id === t.id)) || n !== tasks().length, repo = location.hostname.endsWith('.github.io') ? `https://github.com/${location.hostname.split('.')[0]}/${location.pathname.split('/')[1]}/upload/main/data` : '';
    const row = ([c, i]) => ({ at: `class="${on[i] ? '' : 'off'}"`, c: [`<input type="checkbox" data-pair="${i}" id="pair${i}" ${on[i] ? 'checked' : ''}>`, `<label for="pair${i}">${c.id ? esc(partName(c.id) === 'Earlier sets' ? short(c) || 'Earlier test' : partName(c.id)) : 'New test'}${tongueOf(c) ? `<small>${esc(tongueOf(c))}</small>` : ''}</label>`, modelsIn(c).map(model).join('') || 'Key missing', c.id ? `${setSize(c.from)} pairs` : '34 pairs', `${c.models ? 12 : minutes(c)} min`, tasks().some(t => t.id === c.id) ? fin[c.id] : '–', tasks().some(t => t.id === c.id) ? chip('ok', 'Running now') : c.id ? chip('', 'Hidden') : on[i] ? chip('run', 'New') : chip('', 'Not tested yet')] });
    const shown = list.filter(([c]) => !S.lang || c.models || tongue(c) === S.lang), first = tongues().filter(mosSize).map(l => ({ c: [ic('check'), `Part 1, scores from 1 to 5${mixed() ? `<small>${esc(lname(l))}</small>` : ''}`, `${new Set(mosClips(l).map(([, m]) => m.system)).size || ''} voices`, `${mosSize(l)} clips`, `${mosMin(l)} min`, folk.filter(p => p.parts.some(x => x.id === 'mos:' + l && x.n >= x.size)).length, chip('ok', 'Always first')] }));
    const time = langs().map(l => [l, sum(S.plan.filter(t => tongue(t) === l), t => t.models ? 12 : minutes(t)) + (mosSize(l) ? mosMin(l) : 0)]).filter(x => x[1]);
    return card('What people listen to', 'Tick the tests that listeners should get. Unticking a test hides it and keeps its answers.', grid([['On', 'on'], ['Test', 'test'], ['Voices', 'pair'], ['Size', 'nw k4'], ['Time', 'nw k4'], ['Finished by', 'rt k3'], ['Status', 'nw corner']], [...first, ...shown.map(row)], 'ticks flow') +
      `<div class="add"><p><b>${many(n, 'comparison test')} ticked</b>${time.map(([l, m]) => `<span class="mut">${langs().length > 1 ? `${esc(lname(l))}: ` : ''}about ${long(m)} for each person</span>${m > 30 ? chip('warn', 'Over 30 minutes, people get tired') : ''}`).join('')}</p>${shown.length > 1 ? `<div class="row"><button class="btn sm" id="tickAll" ${shown.every(([, i]) => on[i]) ? 'disabled' : ''}>Tick all</button><button class="btn sm" id="tickNone" ${n ? '' : 'disabled'}>Untick all</button></div>` : ''}</div>`) +
      card('Put the new test online', '', `<ol class="steps"><li><span>${btn('Save the new test', 'save', `id="makeTasks" ${changed && n ? '' : 'disabled'}`, 'go')} ${changed ? '<button class="btn" id="undoPlan">Undo changes</button>' : ''}<small>${changed ? 'This saves a file called trials.json.' : 'Tick or untick a test first.'}</small></span></li><li><span>${repo ? `<a href="${esc(repo)}" target="_blank" rel="noopener">Open the data folder on GitHub</a>` : 'Open the data folder of your repository on GitHub'} and drop the file there.</span></li><li><span>Choose Commit changes. Listeners see the new test about a minute later.</span></li></ol><p role="status" id="planNote">${esc(S.note)}</p>`);
  }
  async function makeTasks() {
    const say = t => { S.note = t; draw() };
    try {
      const now = await (await fetch('data/trials.json', { cache: 'no-store' })).json();
      if (now.sets.length !== D().sets.length || JSON.stringify(now.tasks) !== JSON.stringify(D().tasks)) return say('The test has changed since this page was opened. Reload, then choose the tests again.');
      const { pack, from, ...rest } = now, sets = [...now.sets];
      const list = S.plan.map(t => { if (!t.models) return t; const start = sets.length; sets.push(...makeSets(key, t.models, now.texts)); return { id: 's' + start, from: start, to: sets.length } }), hidden = [...tasks(), ...shelf()].filter(t => !list.some(x => x.id === t.id));
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ ...rest, sets, tasks: list, shelf: hidden })], { type: 'application/json' })); a.download = 'trials.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      say(`Saved a test with ${many(list.length, 'comparison test')}. The file must keep the name trials.json.`);
    } catch (e) { say(e.message) }
  }
  // Who has done what: one row for each person, one column for each part.
  function whoDid(l) {
    const cols = [...(mosSize(l) ? [['mos:' + l, 'Part 1']] : []), ...tasks().filter(t => tongue(t) === l).map(t => [t.id, partName(t.id)])], list = folk.filter(p => p.parts.some(x => cols.some(c => c[0] === x.id)));
    return list.length ? card(`Who has done what${mixed() ? `, ${esc(lname(l))}` : ''}`, 'The same person can do every test.', grid(['Listener', ...cols.map(c => c[1])], list.slice(0, 40).map(p => [`<button class="text" data-who="${esc(p.who)}">${esc(p.name)}</button>`, ...cols.map(([id]) => { const x = p.parts.find(x => x.id === id); return !x?.n ? '<span class="mut">Not started</span>' : x.n >= x.size ? `<span class="yes">${ic('check')}Done</span>` : `<b class="part">${x.n} of ${x.size}</b>` })]), 'stick')) : '';
  }
  const link = l => `${location.origin}${location.pathname}${langs().length > 1 ? '?lang=' + l : ''}`;
  const invites = () => card('Invite listeners', 'Send each person the message for their language. It holds the link and says what to do.', tongues().map(l => `<div class="inv"><label for="link_${esc(l)}">${esc(lname(l))}</label><input type="text" id="link_${esc(l)}" readonly value="${esc(link(l))}">${btn('Copy the message', 'copy', `data-invite="${esc(l)}"`)}</div>`).join(''));

  // Sentences and clips in words. Clips of part 1 have no text on this page, so they go by their number.
  const sn = i => `<span class="sn">${esc(D().texts[i] || i)}</span>`, sideOf = r => winner(r) === r.a ? 'A' : 'B';
  const chose = r => r.p === 0 ? 'No difference' : `<span class="mdl">${dot(winner(r))}<span>${winner(r) === '!' ? 'The broken clip' : label(winner(r))} ${Math.abs(r.p) === 2 ? 'much' : 'slightly'} better</span></span>`;
  const faultList = l => l.map(k => FAULTS[k] || k).join(', ');
  // Every problem or comment that a listener left, from both kinds of question.
  const onlyPairs = () => S.task || S.voice || S.cat; // these filters say nothing about part 1
  const notes = () => [...R.rows.flatMap(r => [[r.a, r.na, r.ta, r.ca], [r.b, r.nb, r.tb, r.cb]].map(([sys, note, faults, clip]) => ({ item: r.sentence, sys, note, faults, clip, name: r.name, who: r.listener, part: partName(idOf(r.set)), lang: tongue(taskOf(r.set)), session: r.session, at: r.at }))),
    ...(onlyPairs() ? [] : M.rows.map(r => ({ item: '', sys: r.system, note: r.note, faults: r.faults, clip: r.clip, name: r.name, who: r.listener, part: 'Part 1', lang: r.lang, session: r.session, at: r.at })))].filter(f => f.note || f.faults.length);
  const what = f => f.item ? sn(f.item) : `Clip ${clipNo(f.clip)} of part 1`;
  const scoreRows = b => b.systems.map(s => drow(isHuman(s.id) ? `<b>${label(s.id)}</b>` : label(s.id), line(s.mean, s.ci, 1, 5, `--c:var(--${isHuman(s.id) ? 'ink' : 'ac'})`, `${nameOf(s.id)}: ${dec(s.mean)} of 5${s.ci ? `, 95% interval ${dec(s.ci[0])} to ${dec(s.ci[1])}` : ''}, from ${many(s.n, 'score')}`), dec(s.mean, 1))).join('') + scale([[1], [2], [3], [4], [5]], 1, 5);
  const early = b => b.listeners < MIN_LISTENERS ? chip('run', `Early, ${b.listeners} of ${MIN_LISTENERS} listeners`) : '';
  const PROG = [['squim', 'Native-SQUIM'], ['utmos', 'UTMOS22']];
  const agreeRows = b => PROG.map(([k, name]) => { const r = b.corr[k + '_spearman'], ci = rankRange(r, b.corr.n_clips); return `<div class="ag"><p><span>${name}</span><b>${dec(r)}</b></p>${line(r, ci, -1, 1, '--c:var(--ac)', `${name}: Spearman ${dec(r)}${ci ? `, 95% interval ${dec(ci[0])} to ${dec(ci[1])}` : ''}, over ${b.corr.n_clips} clips`, 'half')}<small>${agreement(r)}</small></div>` }).join('');
  const inviteAll = () => `<p class="row">${tongues().map(l => btn(`Copy the ${langs().length > 1 ? esc(lname(l)) + ' ' : ''}invitation`, 'copy', `data-invite="${esc(l)}"`)).join('')}</p>`;

  const V = {
    overview() {
      const bl = blocks(), has = tongues().some(mosSize) && !S.task, part = b => mixed() ? `<h3 class="lh">${esc(lname(b.lang))}${early(b)}</h3>` : early(b) ? `<p class="lh">${early(b)}</p>` : '';
      return (has ? `<div class="duo">` + card('Scores from 1 to 5', bl.length ? 'Part 1. The average for each voice. The line is the 95% interval.' : '', bl.map(b => part(b) + scoreRows(b)).join('') || empty('Nobody has scored a voice yet.'), { acts: btn('Open the scores', '', 'data-view="scores"', 'btn sm') }) +
        card('Do UTMOS22 and Native-SQUIM agree with people?', bl.length ? 'Do they put the clips in the same order? 1 is the same order, 0 is no link, −1 is the opposite order.' : '', bl.map(b => part(b) + agreeRows(b)).join('') || empty('This needs scores from people first.'), { acts: btn('See the clips', '', 'data-view="audio" data-clips="mos"', 'btn sm') }) + '</div>' : '') +
        `<div class="duo">` + card('Comparisons', 'How often people preferred the first voice of each test. The dashed line is an even match.', byTask.length ? testTable() : empty('No comparison tests.'), { acts: btn('Open the comparisons', '', 'data-view="compare"', 'btn sm') }) + card('What to do next', '', advice()) + '</div>';
    },

    scores() {
      const bl = blocks();
      return bl.length ? bl.map(b => {
        const far = b.clips.filter(c => typeof c.utmos22 === 'number').sort((x, y) => Math.abs(y.human_mos - y.utmos22) - Math.abs(x.human_mos - x.utmos22)).slice(0, 6), own = M.rows.filter(r => r.lang === b.lang), v = b.systems, tests = pairsOf(v.length);
        const gaps = v.flatMap((x, i) => v.slice(i + 1).map(y => [x, y, mosGap(own, x.id, y.id, tests)])).filter(g => g[2]);
        return (mixed() ? `<h2 class="sec">${esc(lname(b.lang))}</h2>` : '') +
          card('Each voice', `The average score from people, and what the two programs gave the same clips. ${early(b)}`, grid([['Voice', 'who'], ['People', 'top corner'], ['95% interval', 'k3'], ['How the scores spread', 'wide'], ['Native-SQUIM', 'rt k3'], ['UTMOS22', 'rt k3'], ['Clips', 'rt k3'], ['Scores', 'rt k3']], v.map(s => [isHuman(s.id) ? `<b>${label(s.id)}</b>` : label(s.id), `<b>${dec(s.mean)}</b>`, s.ci ? `${dec(s.ci[0])} to ${dec(s.ci[1])}` : '<span class="mut">From 3 listeners</span>', spread(s.spread), dec(s.squim), dec(s.utmos22), s.clips, s.n]), 'flow voices') +
            (gaps.length ? `<details class="tbl"><summary>Which differences are certain?</summary><p class="mut">The first voice minus the second, with a 95% interval over listeners, widened for ${many(tests, 'pair')}. It does not cover the choice of sentences: each voice has its own few clips.</p>${grid(['Voices', ['Difference', 'rt k3'], ['95% interval, widened', 'k8'], ['Result', 'res']], gaps.map(([x, y, g]) => [`${label(x.id)} over ${label(y.id)}`, `<b>${g.by > 0 ? '+' : ''}${dec(g.by)}</b>`, g.ci ? `${dec(g.ci[0])} to ${dec(g.ci[1])}` : '–', g.listeners < MIN_LISTENERS || S.use || S.who ? chip('run', `${g.listeners} of ${MIN_LISTENERS} listeners`) : g.clear ? chip('ok', 'Higher', 'check') : chip('', 'Too close to call')]), 'flow')}</details>` : ''), { acts: spreadKey }) +
          '<div class="duo">' + card('Do the programs agree with people?', 'Each dot is one clip. On the dashed line, the program gives the same score as people. Choose a dot to open the clip.', `<div class="plots">${PROG.map(([k, name]) => `<figure><figcaption><b>${name}</b><span class="mut">Spearman ρ <b>${dec(b.corr[k + '_spearman'])}</b>, Pearson r <b>${dec(b.corr[k + '_pearson'])}</b></span></figcaption>${scatter(b.clips, k === 'squim' ? 'squim' : 'utmos22', name)}</figure>`).join('')}</div>`) +
          card('Where UTMOS22 is furthest from people', 'Hear these clips first.', grid([['', 'on'], 'Clip', ['People', 'rt'], ['SQUIM', 'rt'], ['UTMOS22', 'rt']], far.map(c => [hearIcon(c.clip, `clip ${clipNo(c.clip)}, ${nameOf(c.system)}`), `<button class="text" data-clip="${esc(c.clip)}">Clip ${clipNo(c.clip)}</button><small>${label(c.system)}</small>`, `<b>${dec(c.human_mos, 1)}</b>`, dec(c.squim, 1), dec(c.utmos22, 1)]), 'tight'), { acts: btn(`All ${b.clips.length} clips`, '', 'data-view="audio" data-clips="mos"', 'btn sm') }) + '</div>';
      }).join('') : card('No scores yet', tongues().some(mosSize) ? 'The scores from part 1 appear here as soon as people give them.' : 'This test has no part with scores from 1 to 5.', inviteAll());
    },

    compare() {
      const list = visibleTasks(), id = S.task || (list.length === 1 ? list[0].id : ''), rows = paperRows().filter(r => r.n && (id || !r.kind));
      return (S.task ? '' : card('Every test', `Each test compares two voices without saying which is which. The interval is widened for ${many(list.length, 'test')}.`, testTable(true))) + (id ? detail(id) : tongues().map(matrix).join('')) +
        card('Numbers for the paper', 'The same figures are in the results file. p compares listeners, so each person counts once. Agreement is Krippendorff’s alpha: 1 is full agreement, 0 is chance.', rows.length ? paperTable(rows) : empty('No counted answers yet.'), { acts: csv('results', 'Results CSV', '', 'btn sm') + csv('answers', 'Answers CSV', '', 'btn sm') });
    },

    listeners() {
      if (S.who) return person();
      if (!folk.length) return card('Nobody has started yet', 'Send people the invitation for their language.', inviteAll());
      const n = folk.length, off = gone(), on = folk.filter(p => !p.out && p.counts).length, ck = sum(folk, p => p.checks), rp = sum(folk, p => p.rep), test = tongues().some(mosSize);
      return '<div class="duo">' + card(`${on} of ${n} listeners count in the results`, 'Untick anyone you do not want, such as your own trial runs. They leave every result and export, but nothing is deleted and you can tick them again.', `<div class="figs">${figure(sum(folk, p => p.count), 'answers stored') + figure(ck ? `${ck - sum(folk, p => p.missed)} of ${ck}` : '–', 'hidden checks passed') + figure(rp ? `${sum(folk, p => p.same)} of ${rp}` : '–', 'repeats answered the same')}</div>`) + card('Answers per day', 'By the day a part was started, everyone included.', activity()) + '</div>' +
        `<div class="row pick"><b>${n - off} of ${n} ticked</b>${btn('Tick everyone', '', `data-all="in" ${off ? '' : 'disabled'}`, 'btn sm')}${btn('Untick everyone', '', `data-all="out" ${off === n ? 'disabled' : ''}`, 'btn sm')}<span class="mut">Choose a name to see that person alone.</span></div>` +
        grid([['Counts', 'on'], ['Listener', 'who'], ['Speaks it', 'wrap k2'], ['Listens on', 'wrap k2'], ...(test ? [['Part 1', 'bar1']] : []), ['Comparisons', 'bar1'], ['Checks', 'k4'], ['Repeats', 'k4'], ...(test ? [['Agrees', 'rt k4']] : []), ['Per answer', 'rt k4'], ['Status', 'corner']], folk.map(p => { const a = p.parts.filter(x => x.id.startsWith('mos:')), b = p.parts.filter(x => !x.id.startsWith('mos:')), bar = l => { const k = sum(l, x => Math.min(x.n, x.size)), m = sum(l, x => x.size); return m ? `<span class="prog" ${hint(l.map(x => `${x.name}: ${x.n} of ${x.size}`).join('\n'))}>${pbar(k, m, k >= m ? 'ok' : '')}<span>${k}/${m}</span></span>` : '–' };
          return { at: `class="prow ${p.out ? 'off' : ''}"`, c: [`<input type="checkbox" data-in="${esc(p.who)}" ${p.out ? '' : 'checked'} aria-label="Count ${esc(p.name)} in the results">`, `<button class="text name" data-who="${esc(p.who)}">${esc(p.name)}</button>${mixed() ? `<small>${esc(and(p.langs.map(lname)))}</small>` : ''}`, esc(LEVELS[p.level] || 'Not said'), esc(GEAR[p.gear] || 'Not said'), ...(test ? [bar(a)] : []), bar(b), p.checks ? `<span class="${p.missed ? 'bad' : ''}">${p.checks - p.missed} of ${p.checks}</span>` : '–', p.rep ? `${p.same} of ${p.rep}` : '–', ...(test ? [dec(p.agree)] : []), `<span class="${med(p.times) < FAST ? 'bad' : ''}">${secs(med(p.times))}</span>`, stateChip(p)] } }), 'people flow') +
        `<p class="mut">${test ? 'Agrees: how closely this person’s scores follow the average of the others, from −1 to 1. ' : ''}Per answer: the time in the middle, counted from when the clip can first be played.</p>`;
    },

    answers() {
      const n = answerRows().length;
      return `<div class="row tools"><span class="find">${ic('search')}<input type="text" id="aQ" placeholder="Sentence, listener or comment" aria-label="Search the answers" value="${esc(S.q)}"></span>${[['fast', 'Faster than 3 s', 'clock'], ['problem', 'With a problem', 'flag']].map(([k, t, i]) => btn(t, i, `data-quick="${k}" aria-pressed="${S.quick === k}"`)).join('')}<div class="right">${onlyPairs() ? '' : csv('mos', 'Scores CSV')}${csv('answers', 'Comparisons CSV')}</div></div><div id="alist">${n ? answerList() : empty('No answers match these filters.')}</div>`;
    },

    audio() {
      const l = tongues().some(mosSize) && !(S.voice || S.cat), mode = clipMode(), nm = sum(tongues(), l => mosClips(l).length), opts = mode === 'mos' ? [['', 'Lowest score first'], ['high', 'Highest score first'], ['utmos22', 'Furthest from UTMOS22'], ['squim', 'Furthest from Native-SQUIM'], ['fb', 'Most problems first'], ['no', 'Clip number']] : [['', 'In test order'], ['n', 'Most answers first'], ['fb', 'Most problems first'], ['close', 'Closest calls first'], ['wer', 'Most word errors first'], ['gap', 'Biggest difference in word errors']];
      return `<div class="sides clips${S.open ? ' chosen' : ''}"><section class="card pane">${l && nm ? `<div class="seg3" role="group" aria-label="Kind of clip"><button data-clips="mos" aria-pressed="${mode === 'mos'}">Part 1, ${many(nm, 'clip')}</button><button data-clips="ab" aria-pressed="${mode !== 'mos'}">Comparisons</button></div>` : ''}<span class="find">${ic('search')}<input type="text" id="sQ" placeholder="${mode === 'mos' ? 'Search by voice or number' : 'Search the sentences'}" aria-label="Search the clips" value="${esc(S.q)}"></span><label class="sort">Sort by <select id="sSort">${opts.map(([v, t]) => `<option value="${v}" ${S.sort === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label><div id="clips">${clipList()}</div></section><section class="card" id="clip">${clipDetail()}</section></div>`;
    },

    feedback() {
      const f = notes(), h = tally(R.rows), mr = onlyPairs() ? [] : M.rows, heard = {}, bump = (m, n) => heard[m] = (heard[m] || 0) + n; models.forEach(m => h[m].n && bump(m, h[m].n)); mr.forEach(r => bump(r.system, 1));
      const cols = Object.keys(heard).sort((x, y) => isHuman(y) - isHuman(x) || models.indexOf(x) - models.indexOf(y)), n = (k, m) => f.filter(x => x.sys === m && x.faults.includes(k)).length, all = Object.keys(FAULTS).flatMap(k => cols.map(m => ({ k, m, n: n(k, m), s: n(k, m) / heard[m] }))), max = Math.max(...all.map(x => x.s), 1e-9), top = all.filter(x => x.n > 1 && !isHuman(x.m)).sort((x, y) => y.s - x.s || y.n - x.n).slice(0, 3);
      const cell = x => x.n ? `<button class="heat h${Math.max(1, Math.ceil(5 * x.s / max))}" data-cell="${x.k}|${esc(x.m)}" aria-pressed="${S.cell === x.k + '|' + x.m}" ${hint(`${FAULTS[x.k]}, ${nameOf(x.m)}: marked ${x.n} times in ${many(heard[x.m], 'clip')} heard`)} aria-label="${esc(`${FAULTS[x.k]}, ${nameOf(x.m)}: ${pct(x.s)}`)}">${x.s < .005 ? '<1%' : pct(x.s)}</button>` : '<span class="heat">–</span>';
      const [ck, cm] = S.cell.split('|'), picked = S.cell ? f.filter(x => x.sys === cm && x.faults.includes(ck)) : [], w = f.filter(x => x.note && (!S.by || x.sys === S.by)), wrote = [...new Set(f.filter(x => x.note).map(x => x.sys))];
      return card('Which problem in which voice', 'How often listeners marked a problem, out of the times they heard the voice. Choose a number to hear those clips.', f.some(x => x.faults.length) ? `<div class="scroll"><table class="g hm stick"><thead><tr><th scope="col">Voice</th>${Object.values(FAULTS).map(t => `<th scope="col">${t}</th>`).join('')}</tr></thead><tbody>${cols.map(m => `<tr><th scope="row">${model(m)}${isHuman(m) && cols.filter(isHuman).length > 1 ? `<small>${esc(lname(Object.values(key.mos).find(x => x.system === m)?.lang))}</small>` : ''}</th>${all.filter(x => x.m === m).map(x => `<td>${cell(x)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : empty('No problems marked yet.')) +
        (top.length ? card('Fix these first', 'The problems marked most often.', `<ol class="top3">${top.map((x, i) => `<li><i class="num on">${i + 1}</i><span><b>${FAULTS[x.k]}</b><small>${label(x.m)}</small><small>Marked in ${pct(x.s)} of the clips, ${x.n} times</small>${btn('Hear them', 'sound', `data-cell="${x.k}|${esc(x.m)}"`, 'btn sm')}</span></li>`).join('')}</ol>`) : '') +
        (picked.length ? card(`${FAULTS[ck]}, ${label(cm)}`, `${many(picked.length, 'time')}.${picked.length > 1 ? ' The same clip can appear more than once.' : ''}`, noteRows(picked.slice(0, 30)), { id: 'picked', acts: btn('Close', 'x', 'data-cell=""', 'btn sm') }) : '') +
        card('Written comments', `${many(f.filter(x => x.note).length, 'comment')}`, w.length ? noteRows(w.slice(0, S.more ? 500 : 20)) + (w.length > 20 && !S.more ? `<p class="row">${btn(`Show all ${w.length}`, '', 'data-more="1"')}</p>` : '') : empty('Nothing written yet.'), { acts: wrote.length > 1 ? `<label class="sort">Voice <select id="fbBy"><option value="">All</option>${wrote.map(m => `<option value="${esc(m)}" ${S.by === m ? 'selected' : ''}>${label(m)}</option>`).join('')}</select></label>` : '' });
    },

    clarity() {
      const w = wordErrors(asr, key, i => (!S.voice || key.voices[i] === S.voice) && (!S.cat || key.cats[i] === S.cat)), left = models.filter(m => !w.some(x => x.id === m));
      const none = left.length ? `<p class="note">${ic('warn')}<span>${w.length ? 'No' : 'There are no'} transcripts yet for ${and(left.map(label))}.${w.length ? ' The voices below come from earlier tests or are waiting for one.' : ''}</span></p>` : '';
      if (!w.length) return card('No transcripts to show', 'This page compares what a speech recogniser heard with the sentence that was read.', none || empty('None match these filters.'));
      const shown = models; models = w.map(x => x.id); // the voices with transcripts, whichever test they belong to
      const by = f => Object.fromEntries(w.map(x => [x.id, f(x)])), kinds = Object.keys(w[0].kinds), gap = w.filter(x => x.gap), errs = (i, m) => { const a = asr.clips[key.current[i]?.[m]]; return a ? a.w[0] / a.w[1] : null };
      const hard = Object.keys(key.current).filter(i => D().texts[i] && (!S.voice || key.voices[i] === S.voice) && (!S.cat || key.cats[i] === S.cat)).map(i => models.map(m => [i, m, errs(i, m)]).filter(x => x[2] != null).sort((x, y) => y[2] - x[2])[0]).filter(x => x?.[2] > 0).sort((x, y) => y[2] - x[2]).slice(0, 5);
      const clearer = R.rows.map(r => { const c = key.current[r.sentence], x = asr.clips[c?.[r.a]], y = asr.clips[c?.[r.b]]; return x && y && r.p ? Math.sign(x.w[0] - y.w[0]) * Math.sign(r.p) : 0 }).filter(Boolean), clear = clearer.filter(x => x > 0).length;
      const h = none + '<div class="duo even">' +
        card('How much is understood wrongly', 'The share of words and letters that the recogniser got wrong. Lower is better. The thin line is the 95% interval.', legend() + bars([{ name: 'Words', v: by(x => x.wer), lo: by(x => x.ci[0]), hi: by(x => x.ci[1]) }, { name: 'Letters', v: by(x => x.cer) }], one) + gap.map(x => `<p class="mut">${label(x.id)} makes ${(100 * x.gap.by).toFixed(1)} more errors per 100 words than ${label(w[0].id)} (95% interval ${(100 * x.gap.ci[0]).toFixed(1)} to ${(100 * x.gap.ci[1]).toFixed(1)}).</p>`).join('')) +
        card('What goes wrong', 'Errors for every 100 words.', legend() + bars([['s', 'Heard differently'], ['d', 'Not heard'], ['i', 'Added']].map(([k, name]) => ({ name, v: by(x => x.types[k] / x.words) })), x => (100 * x).toFixed(1))) +
        card('By kind of sentence', 'The share of words that were wrong.', legend() + bars([...kinds.map(k => ({ name: esc(kindName(k)), v: by(x => x.kinds[k]) })), ...(Object.keys(w[0].voices).length > 1 ? Object.keys(w[0].voices).map(v => ({ name: esc(spokenBy(v)), v: by(x => x.voices[v]) })) : [])], one) + asTable(['Voice', 'Words', 'Letters', 'Added', ...kinds.map(kindName)], w.map(x => [x.name, one(x.wer), one(x.cer), x.types.i, ...kinds.map(k => one(x.kinds[k]))]))) +
        '<div class="stack">' + (clearer.length ? card('Do clearer clips win?', '', `<p class="huge">${pct(clear / clearer.length)}</p><p>of the time, people preferred the clip with fewer word errors. That is from the ${many(clearer.length, 'comparison')} where the two clips differed.</p>${pbar(clear, clearer.length)}<p class="ends"><span>0%</span><span>50%, no link</span><span>100%</span></p>`) : '') +
        card('Hardest sentences', 'The share of words that were wrong, for the worst voice.', hard.length ? `<ul class="notes">${hard.map(([i, m, e]) => `<li>${hearIcon(key.current[i][m], `${nameOf(m)}, ${D().texts[i]}`)}<span><button class="text plain" data-item="${esc(i)}">${sn(i)}</button><small>${model(m)}</small></span><b>${pct(e)}</b></li>`).join('')}</ul>` : empty('No errors.'), { acts: btn('All clips', '', 'data-view="audio" data-clips="ab"', 'btn sm') }) +
        w.filter(x => x.extra.length).map(x => card(`Words added by ${label(x.id)}`, 'Heard by the recogniser but not in the sentence.', `<p class="added">${x.extra.slice(0, 14).map(([t, n]) => `<span><b class="sn">${esc(t)}</b>${n > 1 ? ` ${n} times` : ''}</span>`).join('')}</p>`)).join('') + '</div></div>' +
        `<p class="mut">Each clip was transcribed by ${esc(asr.model)} and compared with its sentence. The numbers include the recogniser’s own mistakes, and they do not depend on listeners.</p>`;
      models = shown; return h;
    },

    tasks() { return `<div class="duo tests"><div class="stack">${planner()}</div><div class="stack">${invites()}${card('Add a new voice', 'A voice that has no clips here yet is added on your computer.', btn('Show me how', 'book', 'data-view="about" data-go="addModel"'))}</div></div>` + tongues().map(whoDid).join('') },

    exports() {
      const line = (name, note, acts) => `<div class="ex"><span><b>${name}</b><small>${note}</small></span><span class="row">${acts}</span></div>`, has = tongues().filter(mosSize);
      return '<div class="duo even">' + (has.length ? card('Scores from 1 to 5', 'Part 1', line('Averages', 'For each voice: the score from people, its interval, UTMOS22 and Native-SQUIM', csv('mos_summary', 'CSV', '', 'btn sm') + json('mos', 'JSON', '', 'btn sm')) + line('Every score', 'One line for each person and clip, with time, problems and comments', csv('mos', 'CSV', '', 'btn sm'))) : '') +
        card('Comparisons', 'Two voices side by side', line('Results', 'For each test: wins, ties, interval, p value and agreement', csv('results', 'CSV', '', 'btn sm')) + line('Every answer', 'One line for each person and pair, with voices, choice, problems and hidden checks', csv('answers', 'CSV', '', 'btn sm'))) +
        card('One test at a time', '', has.map(l => line(`Part 1${mixed() ? `, ${esc(lname(l))}` : ''}`, `${mosSize(l)} clips, ${many(M.byLang[l]?.ratings || 0, 'score')}`, csv('mos', 'CSV', 'mos:' + l, 'btn sm') + json('mos', 'JSON', 'mos:' + l, 'btn sm'))).join('') + byTask.map(({ t, r }) => line(esc(partName(t.id)) + (tongueOf(t) ? `, ${esc(tongueOf(t))}` : ''), `${esc(pairName(t))}. ${many(r.rows.length, 'comparison')}`, csv('answers', 'CSV', 'task:' + t.id, 'btn sm') + json('task', 'JSON', 'task:' + t.id, 'btn sm'))).join('')) +
        card('Everything', '', line('Backup of all answers', 'Exactly as stored, for every listener. You can load this file again under Data and method', json('backup', 'JSON', '', 'btn sm')) + line('Whole study', 'All results, listeners and answers in one file', json('all', 'JSON', '', 'btn sm')) + line('Listeners', 'Who listened, how far they are, checks, repeats and time', csv('listeners', 'CSV', '', 'btn sm')) + line('Problems and comments', 'One line for each clip that somebody marked', csv('problems', 'CSV', '', 'btn sm')) + line('Audio key', 'Which voice is behind each clip. Keep it private until the study is over', csv('clips', 'CSV', '', 'btn sm'))) + '</div>' +
        card('Tables for the paper, in LaTeX', 'Filled in from the counted answers.', `<div class="row tx"><div class="seg" role="group" aria-label="Which table">${[...(has.length ? [['scores', 'Scores and UTMOS22']] : []), ['tests', 'Comparisons']].map(([k, t]) => `<button data-tex="${k}" aria-pressed="${texKind() === k}">${t}</button>`).join('')}</div>${btn('Copy LaTeX', 'copy', 'data-latex="1"', 'go')}</div><pre class="tex" tabindex="0">${esc(latexSnippet())}</pre>`);
    },

    about() {
      const c = counting(), max = c[0][2] || 1; let at = max;
      return '<div class="duo even loose"><div class="stack">' + card('Which answers count', 'From all answers down to the ones in the results. A person’s parts are judged one by one.', c[0][2] ? `<div class="fall">${c.map(([name, note, n, kind], i) => { const from = kind === 'cut' ? (at -= n) : 0, w = 100 * n / max; return kind === 'cut' && !n ? '' : `<div><span>${name}${note ? `<small>${note}</small>` : ''}</span><div class="fl"><i class="${kind}" style="left:${100 * from / max}%;width:${w}%"></i></div><b>${kind === 'cut' ? '−' : ''}${n}</b></div>` }).join('')}</div>` : empty('No answers yet.')) +
        card('When does an answer count?', '', `<p>Scores count if the person speaks the language, or did not say, and had not seen which voice is which. Comparisons also need a hidden check: in one or two pairs of each test, one clip is broken on purpose. A test counts once a check has been reached and every check so far was passed. One or two pairs come back with the sides swapped. They show how steady a person is, and are not counted twice.</p>${G.unknown ? `<p>${many(G.unknown, 'clip')} missing from the answer key.</p>` : ''}`) +
        card('Add answers sent to you', 'Listeners can send their answers as a JSON file or as a code. Answers that are already here are not counted twice.', `<div class="drop" id="drop"><p>Drop JSON files here</p><label class="btn" for="addFiles">${ic('up')}Choose files</label><input type="file" id="addFiles" accept=".json,application/json" multiple class="sr"></div><label for="paste">Or paste codes, one on each line</label><textarea id="paste" rows="3"></textarea><p class="row"><button class="btn" id="add">Add these answers</button><span id="addMsg" role="status"></span></p>`) + '</div><div class="stack">' +
        card('How the numbers are made', '', `<dl class="explain">${[['Scores from 1 to 5', `The average over all scores of a voice. The interval comes from drawing listeners again and again. Each voice has its own few clips, so the interval says how sure we are about listeners, not about other sentences.`], ['UTMOS22 and Native-SQUIM', 'Both programs score the same clips. Spearman’s ρ says how well their order matches the order from people. Pearson’s r looks at the scores themselves.'], ['Comparisons', `No difference counts as half a win each. The ranking is a Bradley-Terry model. Intervals draw whole listeners, need ${MIN_LISTENERS} of them, and are widened for the number of tests. A voice is called better only when its interval stays above 50%.`], ['p value', 'An exact sign-flip test on each listener’s average, so each person counts once. It is not corrected for the number of tests. The results file also has the binomial test on single answers, which looks more certain than it should.'], ['Agreement between listeners', 'Krippendorff’s alpha for ordered answers. 1 is full agreement, 0 is chance.'], ['Word errors', 'Digits are written out as words, punctuation is dropped, and letters that sound the same share one spelling. The intervals draw sentences.']].map(([t, x]) => `<dt>${t}</dt><dd>${x}</dd>`).join('')}</dl>`) +
        card('Add a voice', 'On your computer, in the folder of this project.', `<ol class="steps"><li><span><code>uv run tools/build.py --list</code> writes the sentences and the file names to use.</span></li><li><span>Put the clips in <code>models/Name of the voice/</code>, one folder for each voice.</span></li><li><span><code>uv run tools/build.py</code> makes the new tests. The first time, it asks for the build key. ${btn('Copy build key', 'copy', 'id="buildKey"', 'btn sm')}</span></li><li><span>Commit and push. Then <button class="text" data-view="tasks">tick the new tests</button>.</span></li></ol><p class="mut">Answers so far are kept. The build key opens the answer key, so do not share it. A finished A/B kit with its own key is added with <code>uv run tools/kit.py folder</code>.</p>`, { id: 'addModel' }) + '</div></div>';
    },
  };

  // One test in full: how strong the preference is, for which sentences, and for whom.
  function detail(id) {
    const r = byTask.find(x => x.t.id === id)?.r || R, rows = r.rows, prs = paperRows().filter(p => p.t.id === id && !p.kind && p.n), acts = btn('Hear the clips', 'sound', 'data-view="audio" data-clips="ab"', 'btn sm') + btn('See the answers', 'table', 'data-view="answers"', 'btn sm');
    if (!rows.length) return card('No answers in this test yet', 'They appear here once somebody has passed the first hidden check.', '', { acts: btn('See the answers', 'table', 'data-view="answers"', 'btn sm') });
    const by = groupsOf(rows), each = Object.values(Object.groupBy(rows, q => q.listener)).map(l => [esc(l[0].name || 'No name'), l]);
    const rank = r.ranking.length > 2 ? card('How often each voice is preferred', `The chance of being chosen over another voice. The dashed line is an even match.${r.enough ? ' The thick line is the 95% interval.' : ''}`, r.ranking.map(x => drow(model(x.id), line(x.share, x.ci, 0, 1, hue(x.id), `${x.name}: ${pct(x.share)}${x.ci ? `, 95% interval ${pct(x.ci[0])} to ${pct(x.ci[1])}` : ''}`, 'half'), pct(x.share))).join('')) : '';
    return rank + '<div class="duo even loose"><div class="stack">' + prs.map(p => card(`${label(p.x)} and ${label(p.y)}`, outcome(r, true), split5({ a: p.x, b: p.y }, rows) + `<dl class="facts">${[[`${label(p.x)} preferred`, `<b>${pct(p.share)}</b>`], ['95% interval, widened', p.ci ? `${pct(p.ci[0])} to ${pct(p.ci[1])}` : S.who ? '–' : `From ${MIN_LISTENERS} listeners`], ['p, counting each listener once', small(p.p) || '–'], ['Agreement between listeners', dec(p.alpha)], ['Answers, listeners', `${p.n}, ${p.listeners}`], ['Same answer on a repeat', p.repeats ? `${p.same} of ${p.repeats}` : '–']].map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl>`, { acts })).join('') +
      (each.length > 1 ? card('Listener by listener', 'How often each person chose each voice.', legend() + shareRows(each.slice(0, 40))) : '') + '</div>' +
      (by.length ? card('By kind of sentence', 'The share of answers each voice won. Rows with few answers can swing a lot.', legend() + shareRows(by) + asTable(['', ...models.map(nameOf), 'Answers'], by.map(([n, l]) => { const t = tally(l); return [n.replace(/&#(\d+);/g, (_, c) => String.fromCharCode(c)), ...models.map(m => t[m].n ? pct(t[m].w / t[m].n) : ''), l.length] }))) : '') + '</div>';
  }
  const paperTable = rows => grid(['Voices', 'Sentences', ['First preferred', 'rt'], '95% interval, widened', 'Won, tied, lost', ['Listeners', 'rt'], ['p', 'rt'], ['Agreement', 'rt']], rows.map(r => [`${label(r.x)} over ${label(r.y)}`, r.kind ? esc(kindName(r.kind)) : 'All', `<b>${pct(r.share)}</b>`, r.ci ? `${pct(r.ci[0])} to ${pct(r.ci[1])}` : '–', `${r.win}, ${r.tie}, ${r.lose}`, r.listeners, small(r.p) || '–', dec(r.alpha)]), 'stick paper');

  // Answers on each day, by the day a part was started: the last 14 days that had any.
  function activity() {
    const by = {}; for (const p of folk) for (const [d, n] of p.days) if (d) by[d] = (by[d] || 0) + n;
    const l = Object.entries(by).sort().slice(-14), max = Math.max(...l.map(x => x[1]), 1); if (!l.length) return empty('No dates recorded.');
    return `<div class="days">${l.map(([d, n], i) => `<div ${hint(`${day(d)}: ${many(n, 'answer')}`)}><b>${n}</b><i style="height:${Math.max(2, 74 * n / max)}px"></i><small>${+d.slice(8)}<br>${!i || l[i - 1][0].slice(0, 7) !== d.slice(0, 7) ? day(d).split(' ')[1] : '&nbsp;'}</small></div>`).join('')}</div>`;
  }
  const stateChip = p => `<span class="state">${chip(p.state[0], p.state[1], p.state[0] === 'ok' ? 'check' : '')}${p.state[2] ? `<small>${p.state[2]}</small>` : ''}</span>`;
  const noteRows = l => `<ul class="notes wide">${l.map(f => `<li>${hearIcon(f.clip, `${nameOf(f.sys)}, ${f.item ? D().texts[f.item] || '' : 'clip ' + clipNo(f.clip)}`)}<span>${f.note ? `<span class="said">${esc(f.note)}</span>` : ''}<small>${what(f)}</small></span><span class="mut">${esc(faultList(f.faults))}</span>${model(f.sys)}<button class="text" data-who="${esc(f.who)}">${esc(f.name || 'No name')}</button></li>`).join('')}</ul>`;

  // One listener: what the numbers say about how they listened, and every answer in the order it was given.
  function person() {
    const p = folk.find(p => p.who === S.who), few = p.mrows.length, own = [1, 2, 3, 4, 5].map(v => p.mrows.filter(r => r.r === v).length), top = own.indexOf(Math.max(...own)), flat = few >= 8 && own[top] / few >= .75, bad = p.missed > 0;
    const facts = [p.missed && `Missed ${p.missed} of ${many(p.checks, 'hidden check')}.`, p.fast && `${p.fast} of ${many(p.count, 'answer')} came in under 3 seconds.`, flat && `In part 1, ${own[top]} of ${few} clips got a ${top + 1}.`].filter(Boolean);
    const head = bad || (flat && p.fast > 5) ? 'This person may not have been listening' : p.out ? 'Left out by you' : p.counts ? 'These answers count' : p.state[1];
    const box = `<section class="card ${bad ? 'bad' : ''}"><h2>${head}</h2><p>${facts.join(' ') || 'Nothing in the numbers looks wrong.'}</p><p class="row"><label class="btn check"><input type="checkbox" data-in="${esc(p.who)}" ${p.out ? '' : 'checked'}>Count this person</label><span class="mut">${p.out ? 'Left out of every result and export.' : bad && p.counts ? 'Parts with a missed check are left out. The others count.' : p.counts ? '' : 'Nothing counts so far.'}</span></p></section>`;
    const dl = [[p.langs.map(lname).join(', ') || 'Language', LEVELS[p.level] || 'Not said'], ['Listens on', GEAR[p.gear] || 'Not said'], ['Last started', p.started ? new Date(p.started).toLocaleString('en-GB', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) : '–'], ['Answers', `${p.done} of ${p.done + p.todo}`], ['Repeats answered the same', p.rep ? `${p.same} of ${p.rep}` : '–'], ...(few ? [['Agrees with the others', dec(p.agree)]] : []), ['Usual time for an answer', secs(med(p.times))]];
    // Seconds before each answer, part by part.
    const parts = [...p.mos.map(s => ({ s, name: 'Part 1', l: p.mrows.filter(r => r.session === s.session) })), ...p.sets.map(s => ({ s, name: partName(idOf(s.set)), l: p.rows.filter(r => r.session === s.session) }))].filter(x => x.l.length).sort((x, y) => (x.s.started || '').localeCompare(y.s.started || '')), cut = Math.max(10000, Math.min(60000, [...p.times].sort((a, b) => a - b)[Math.floor(p.times.length * .95)] || 0));
    const secCard = p.times.length ? card('Seconds before each answer', `In the order they were given. The tallest bars are ${Math.round(cut / 1000)} seconds or more.`, `<div class="secs">${parts.map(x => `<div style="flex:${x.l.length}"><div class="sb">${x.l.map(r => `<i class="${r.ms && r.ms < FAST ? 'fast' : ''}" style="height:${r.ms ? Math.max(3, 100 * Math.min(1, r.ms / cut)) : 0}%" ${hint(`${x.name}, answer ${r.at + 1}: ${secs(r.ms)}`)}></i>`).join('')}</div>${p.checks ? `<div class="sc">${x.l.map(r => `<span>${r.type === 'check' ? (r.ok ? '✓' : '✕') : ''}</span>`).join('')}</div>` : ''}<small>${esc(x.name)}</small></div>`).join('')}</div><p class="legend"><span class="mdl"><i class="sq fast"></i>Under 3 seconds</span>${p.checks ? '<span>✓ hidden check passed</span><span>✕ missed</span>' : ''}</p>`) : '';
    const rest = Mg.rows.filter(r => r.listener !== p.who && p.langs.includes(r.lang)), hist = (l, name, cls) => { const n = [1, 2, 3, 4, 5].map(v => l.filter(r => r.r === v).length), m = Math.max(...n, 1); return `<div class="hist ${cls}"><b>${name}</b><div>${n.map((k, i) => `<div><small>${pct(k / l.length)}</small><i style="height:${Math.max(1, 80 * k / m)}px"></i><span>${i + 1}</span></div>`).join('')}</div></div>` };
    const histCard = few ? card('Scores given in part 1', 'The share of clips that got each score.', `<div class="hists">${hist(p.mrows, esc(p.name), '')}${rest.length ? hist(rest, 'The other counted listeners', 'rest') : ''}</div>`) : '';
    const strips = p.sets.length ? card('Every comparison in order', 'The colour is the voice this person chose, paler for slightly. Grey is no difference. A tick or cross is a hidden check, a ring is a repeated pair. Choose one to open it.', legend() + p.sets.map(s => `<div class="strip2"><span>${esc(partName(idOf(s.set)))}</span><div>${p.rows.filter(a => a.session === s.session).map(a => `<button data-see="${esc([a.listener, a.session, a.at].join('|'))}" class="${a.type} ${Math.abs(a.p) === 1 ? 'slight' : ''}" style="${a.type === 'check' || !a.p ? '--c:var(--none)' : hue(winner(a))}" ${hint(`${a.at + 1}. ${inWords(a)}`)} aria-label="${esc(`Answer ${a.at + 1}: ${inWords(a)}`)}">${a.type === 'check' ? (a.ok ? '✓' : '✕') : ''}</button>`).join('')}</div></div>`).join('')) : '';
    const byTest = Object.entries(Object.groupBy(p.rows.filter(r => r.type === 'pair'), r => idOf(r.set))).map(([id, l]) => [esc(partName(id)), l]), pref = byTest.length ? card('What this person prefers', '', legend() + shareRows(byTest)) : '';
    const sys = Object.entries(Object.groupBy(p.mrows, r => r.system)).map(([m, l]) => [m, avg(l.map(r => r.r)), avg(rest.filter(r => r.system === m).map(r => r.r))]).sort((x, y) => y[1] - x[1]), mosCard = sys.length ? card('Average score for each voice', '', grid(['Voice', ['This person', 'rt'], ['Everyone else', 'rt']], sys.map(([m, a, b]) => [label(m), `<b>${dec(a, 1)}</b>`, dec(b, 1)]))) : '';
    return `<div class="duo even">${box}<section class="card"><dl class="facts">${dl.map(([a, b]) => `<dt>${esc(a)}</dt><dd>${esc(b)}</dd>`).join('')}</dl></section></div>` + (histCard ? `<div class="duo">${secCard}${histCard}</div>` : secCard) + strips + (mosCard && pref ? `<div class="duo even">${mosCard}${pref}</div>` : mosCard + pref);
  }
  const inWords = a => a.type === 'check' ? `Hidden check, ${a.ok ? 'passed' : 'missed'}` : (a.p === 0 ? 'No difference' : `${nameOf(winner(a))} ${Math.abs(a.p) === 2 ? 'much' : 'slightly'} better`) + (a.type === 'repeat' ? `, repeat, ${a.same ? 'same answer as before' : 'different from before'}` : '');

  // Every answer of both kinds in one list, the latest part first.
  let listed = null;
  function answerRows() {
    if (listed) return listed; const info = Object.fromEntries(folk.flatMap(p => [...p.sets, ...p.mos].map(s => [p.who + '|' + s.session, s]))), good = new Set(Gall.rows.map(r => [r.listener, r.session, r.at].join('|')));
    const no = { failed: ['err', 'Failed a check'], open: ['run', 'No check yet'], notFluent: ['warn', 'Not fluent'], after: ['warn', 'Knew the voices'] }, off = ['', 'Left out by you'];
    const ab = Eall.all.filter(r => (!S.task || idOf(r.set) === S.task) && (!S.who || r.listener === S.who) && (!S.voice || r.voice === S.voice) && (!S.cat || r.cat === S.cat)).map(r => {
      const id = [r.listener, r.session, r.at].join('|'), s = info[r.listener + '|' + r.session], text = D().texts[r.sentence] || '', notes = [r.na, r.nb].filter(Boolean).join(' ');
      return { id, r, kind: 'ab', who: r.listener, name: r.name, started: s?.started || '', at: r.at, part: partName(idOf(r.set)), ms: r.ms, marks: r.ta.length + r.tb.length + notes.length > 0, state: out.has(r.listener) ? off : r.type === 'check' ? (r.ok ? ['', 'Check passed'] : ['err', 'Check missed']) : r.type === 'repeat' ? ['', 'Repeat'] : good.has(id) ? ['ok', 'Counted'] : no[s?.why] || no.after, find: [text, D().en[r.sentence], r.name, notes].join(' ').toLowerCase() };
    });
    const mos = onlyPairs() ? [] : Mall.rows.filter(r => !S.who || r.listener === S.who).map(r => { const s = info[r.listener + '|' + r.session]; return { id: [r.listener, r.session, r.at].join('|'), r, kind: 'mos', who: r.listener, name: r.name, started: r.started, at: r.at, part: 'Part 1', ms: r.ms, marks: r.faults.length + r.note.length > 0, state: out.has(r.listener) ? off : no[s?.why] || ['ok', 'Counted'], find: [`clip ${clipNo(r.clip)}`, r.name, r.note].join(' ').toLowerCase() } });
    return listed = [...ab, ...mos].sort((x, y) => y.started.localeCompare(x.started) || x.who.localeCompare(y.who) || y.at - x.at);
  }
  const found = () => { const q = S.q.trim().toLowerCase(); return answerRows().filter(x => (!S.quick || (S.quick === 'fast' ? x.ms && x.ms < FAST : x.marks)) && (!q || x.find.includes(q))) };
  function answerList() {
    const l = found(), n = l.length; if (!n) return empty('No answers match.');
    S.from = Math.max(0, Math.min(S.from, Math.floor((n - 1) / FEW) * FEW)); const part = l.slice(S.from, S.from + FEW), cur = l.find(x => x.id === S.open);
    return `<div class="sides ans${cur ? ' chosen' : ''}"><div class="list">${grid(['Listener', ['Sentence', 'wide'], ['Answer', 'pair'], ['Took', 'rt'], 'Counts'], part.map(x => ({ at: `data-row="${esc(x.id)}"${x === cur ? ' class="now"' : ''}`, c: [`<button class="text" data-who="${esc(x.who)}">${esc(x.name || 'No name')}</button><small>${day(x.started)}</small>`, `<button class="text plain" aria-label="Open this answer">${x.kind === 'mos' ? `Clip ${clipNo(x.r.clip)}, ${label(x.r.system)}` : sn(x.r.sentence)}</button><small>${x.marks ? `<span class="flagged" title="With a problem or comment">${ic('flag', 13)}</span>` : ''}${esc(x.part)}</small>`, x.kind === 'mos' ? `<b>${x.r.r}</b> of 5` : chose(x.r), `<span class="${x.ms && x.ms < FAST ? 'bad' : ''}">${secs(x.ms)}</span>`, chip(...x.state)] })), 'flow rows')}<div class="row pages"><span class="mut">${S.from + 1} to ${S.from + part.length} of ${many(n, 'answer')}</span><div class="right">${btn('Back', 'left', `data-page="-1" ${S.from ? '' : 'disabled'}`, 'btn sm')}${btn('More', 'right', `data-page="1" ${S.from + FEW < n ? '' : 'disabled'}`, 'btn sm')}</div></div></div><section class="card one" id="ansBox" aria-live="polite">${cur ? answerDetail(cur) : '<p class="mut">Choose an answer to hear its clips and see everything about it.</p>'}</section></div>`;
  }
  function answerDetail(x) {
    const r = x.r, back = `<div class="chead"><div><p class="mut">${esc(x.name || 'No name')}, ${esc(x.part)}, answer ${x.at + 1}</p></div><button class="icon sm" data-row="" aria-label="Close">${ic('x')}</button></div>`, dl = l => `<dl class="facts">${l.filter(Boolean).map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl>`, who = btn('See this listener', 'users', `data-who="${esc(x.who)}"`, 'btn sm');
    if (x.kind === 'mos') { const others = Mg.rows.filter(q => q.clip === r.clip && q.listener !== x.who).map(q => q.r); return back + `<h2>Clip ${clipNo(r.clip)} of part 1</h2><p>${model(r.system)}</p><div class="plays">${hear(r.clip, `clip ${clipNo(r.clip)}`)}</div>` + dl([['Score', `<b>${r.r} of 5</b>, ${MOS_OPTS[r.r - 1][1].toLowerCase()}`], ['The others gave', others.length ? dec(avg(others), 1) : '–'], ['UTMOS22, Native-SQUIM', `${dec(r.utmos22, 1)}, ${dec(r.squim, 1)}`], r.faults.length && ['Problems', esc(faultList(r.faults))], r.note && ['Comment', esc(r.note)], ['Took', secs(r.ms)], ['Counts', x.state[1]]]) + `<div class="row">${who}${btn('See this clip', 'sound', `data-clip="${esc(r.clip)}"`, 'btn sm')}</div>` }
    return back + `<p class="lead sn">${esc(D().texts[r.sentence] || r.sentence)}</p><p class="mut">${esc(D().en[r.sentence] || '')}</p><div class="plays">${[['A', r.a, r.ca], ['B', r.b, r.cb]].map(([s, m, c]) => `<div>${hear(c, `voice ${s}`, 'btn', 'Play ' + s)}<span>${m === '!' ? 'Broken on purpose' : model(m)}</span></div>`).join('')}</div>` + dl([['Answer', `<b>${said5(r.p)}</b>`], r.type === 'check' && ['Hidden check', r.ok ? 'Passed' : 'Missed'], r.type === 'repeat' && ['Repeated pair', r.same ? 'Same answer as before' : 'Different from before'], ...[['A', r.ta, r.na], ['B', r.tb, r.nb]].map(([s, t, n]) => (t.length || n) && [`About ${s}`, esc([faultList(t), n].filter(Boolean).join('. '))]), ['Took', secs(r.ms)], ['Kind of sentence', esc(kindName(r.cat))], ['Counts', x.state[1]]]) + `<div class="row">${who}${key.current[r.sentence] ? btn('See this sentence', 'sound', `data-item="${esc(r.sentence)}"`, 'btn sm') : ''}</div>`;
  }

  // Clips: those of part 1 by themselves, and the sentences that voices are compared on.
  const clipMode = () => !tongues().some(l => mosClips(l).length) || S.voice || S.cat ? 'ab' : S.clips || 'mos';
  const wordRate = (i, m) => { const a = asr.clips[key.current[i]?.[m]]; return a ? a.w[0] / a.w[1] : null };
  function clipRows() {
    const q = S.q.trim().toLowerCase(), nil = (v, d) => v == null ? Infinity : v * d;
    if (clipMode() === 'mos') {
      const own = Object.groupBy(M.rows, r => r.clip), off = (x, k) => x.mean == null || typeof x.m[k] !== 'number' ? null : Math.abs(x.mean - x.m[k]);
      const l = tongues().flatMap(mosClips).map(([c, m]) => ({ id: c, m, l: own[c] || [], mean: avg((own[c] || []).map(r => r.r)), no: clipNo(c), fb: (own[c] || []).filter(r => r.faults.length || r.note).length })).filter(x => !q || `clip ${x.no} ${nameOf(x.m.system)}`.toLowerCase().includes(q));
      const rank = { '': x => nil(x.mean, 1), high: x => nil(x.mean, -1), utmos22: x => nil(off(x, 'utmos22'), -1), squim: x => nil(off(x, 'squim'), -1), fb: x => -x.fb, no: x => x.no }[S.sort] || (x => nil(x.mean, 1));
      return l.map(x => ({ ...x, k: rank(x) })).sort((x, y) => x.k === y.k ? x.no - y.no : x.k - y.k);
    }
    const votes = Object.groupBy(R.rows, r => r.sentence), f = Object.groupBy(notes().filter(x => x.item), x => x.item), inTests = {}; for (const t of tasks()) for (const s of D().sets.slice(t.from, t.to)) for (const [i] of s) (inTests[i] ||= new Set()).add(t.id);
    const here = new Set(visibleTasks().map(t => t.id)), ok = i => S.task && S.task !== 'old' ? inTests[i]?.has(S.task) : !S.lang || (inTests[i] ? [...inTests[i]].some(t => here.has(t)) : S.lang === 'am');
    const l = Object.keys(key.current).filter(i => D().texts[i] && ok(i) && (!S.voice || key.voices[i] === S.voice) && (!S.cat || key.cats[i] === S.cat) && (!q || (D().texts[i] + ' ' + D().en[i]).toLowerCase().includes(q))).map((i, n) => {
      const v = votes[i] || [], e = Object.keys(key.current[i]).map(m => wordRate(i, m)).filter(x => x != null), x = Object.keys(key.current[i])[0], s = v.length ? Math.abs(sum(v, r => r.p === 0 ? .5 : +(winner(r) === x)) / v.length - .5) : null;
      return { id: i, item: i, n, votes: v, fb: f[i] || [], wer: e.length ? Math.max(...e) : null, gap: e.length ? Math.max(...e) - Math.min(...e) : null, close: s, used: !!inTests[i] };
    });
    const rank = { n: x => -x.votes.length, fb: x => -x.fb.length, close: x => nil(x.close, 1), wer: x => nil(x.wer, -1), gap: x => nil(x.gap, -1) }[S.sort] || (x => x.used ? 0 : 1);
    return l.map(x => ({ ...x, k: rank(x) })).sort((x, y) => x.k === y.k ? x.n - y.n : x.k - y.k);
  }
  const openClip = l => l.find(x => x.id === S.open) || l[0];
  function clipList() {
    const l = clipRows(), cur = openClip(l); if (!l.length) return empty('Nothing matches.');
    return l.map(x => `<button data-open="${esc(x.id)}" ${x === cur ? 'aria-current="true"' : ''}>${x.m ? `<span><b>Clip ${x.no}${mixed() ? `, ${esc(lname(x.m.lang))}` : ''}</b><small>${model(x.m.system)}</small></span><b>${dec(x.mean, 1)}</b>` : `<span>${sn(x.item)}<small>${esc(kindName(key.cats[x.item]))}, ${esc(voiceName(key.voices[x.item])).toLowerCase()}${x.fb.length ? `, ${many(x.fb.length, 'problem')}` : ''}</small></span><small>${x.votes.length || ''}</small>`}</button>`).join('');
  }
  const said = p => p.map(([o, a, b]) => o === '=' ? esc(a) : o === 's' ? `<ins ${tip(`Expected ${a}`)}>${esc(b)}</ins>` : o === 'i' ? `<ins ${tip('Added')}>${esc(a)}</ins>` : `<s ${tip('Not heard')}>${esc(a)}</s>`).join(' ');
  // The answers of one test to one sentence: the bar for both voices, then who chose what.
  function took(l) {
    const had = models.filter(m => l.some(r => r.a === m || r.b === m)), way = Object.groupBy(l, r => r.p ? `${winner(r)}|${Math.abs(r.p)}` : ''), order = had.length === 2 ? [had[0] + '|2', had[0] + '|1', '', had[1] + '|1', had[1] + '|2'] : Object.keys(way);
    return `<section class="won"><p class="mut">${esc(partName(idOf(l[0].set)))}, ${many(l.length, 'answer')}</p>${had.length === 2 ? `<p class="ends2">${had.map(model).join('')}</p>` : ''}${share(l)}<ul>${order.filter(k => way[k]).map(k => `<li>${chose(way[k][0])}<span>${way[k].map(r => `<button class="text" data-who="${esc(r.listener)}">${esc(r.name || 'No name')}</button>`).join('')}</span></li>`).join('')}</ul></section>`;
  }
  function clipDetail() {
    const l = clipRows(), x = openClip(l); if (!x) return empty('Choose a clip.'); const n = l.indexOf(x);
    const nav = `<div class="right"><button class="btn sm back1" data-open="">${ic('left')}<span>All clips</span></button><button class="icon sm" data-step="-1" ${n ? '' : 'disabled'} aria-label="Previous clip">${ic('left')}</button><button class="icon sm" data-step="1" ${n < l.length - 1 ? '' : 'disabled'} aria-label="Next clip">${ic('right')}</button></div>`;
    if (x.m) {
      const c = Object.keys(FAULTS).map(k => [k, x.l.filter(r => r.faults.includes(k)).length]).filter(k => k[1]), w = x.l.filter(r => r.note), near = x.mean == null ? '' : Math.abs(x.mean - x.m.utmos22) < .5 ? 'UTMOS22 is close to people here.' : x.m.utmos22 > x.mean ? 'UTMOS22 gives more than people here.' : 'UTMOS22 gives less than people here.', row = (name, v, col) => drow(name, line(v, null, 1, 5, `--c:var(--${col})`, `${name}: ${dec(v)}`), dec(v, 1));
      return `<div class="chead"><div><h2>Clip ${x.no}${mixed() ? `, ${esc(lname(x.m.lang))}` : ''}</h2><p>${model(x.m.system)}</p></div>${nav}</div><div class="plays">${hear(x.id, `clip ${x.no}`, 'go')}</div><div class="duo even"><div><h3>Scores for this clip</h3><p class="mut">${near}</p>${row('People', x.mean, 'ac')}${row('UTMOS22', x.m.utmos22, 'mut')}${row('Native-SQUIM', x.m.squim, 'mut')}${scale([[1], [2], [3], [4], [5]], 1, 5)}</div><div><h3>What each listener gave</h3>${x.l.length ? `<div class="gave">${x.l.map(r => `<button data-who="${esc(r.listener)}" ${hint(`${r.name}: ${r.r} of 5`)}><b class="h${r.r}">${r.r}</b><small>${esc(r.name || 'No name')}</small></button>`).join('')}</div>` : empty('No scores yet.')}</div></div>` +
        (c.length || w.length ? `<h3>Problems and comments</h3>${c.map(([k, n]) => `<div class="srow"><span>${FAULTS[k]}</span>${pbar(n, x.l.length)}<small>${n} of ${x.l.length}</small></div>`).join('')}${w.map(r => `<p><b>${esc(r.name || 'No name')}</b> wrote: ${esc(r.note)}</p>`).join('')}` : '');
    }
    const t = tally(x.votes), ref = asr.refs[base(x.item)], cl = key.current[x.item];
    return `<div class="chead"><div><p class="mut">${esc(kindName(key.cats[x.item]))}, ${esc(voiceName(key.voices[x.item])).toLowerCase()}</p></div>${nav}</div><p class="lead sn">${esc(D().texts[x.item])}</p><p class="mut">${esc(D().en[x.item])}</p>${ref && ref !== D().texts[x.item] ? `<p class="mut">Read out as: ${`<span class="sn">${esc(ref)}</span>`}</p>` : ''}<div class="plays col">${Object.entries(cl).map(([m, c]) => { const a = asr.clips[c]; return `<div>${hear(c, `${nameOf(m)}`)}<div><b>${model(m)}</b><small>${[t[m]?.n ? `Preferred in ${pct(t[m].w / t[m].n)} of ${many(t[m].n, 'answer')}` : '', a ? `${many(a.w[0], 'word error')} in ${a.w[1]}` : ''].filter(Boolean).join(', ') || 'No answers yet'}</small>${a ? `<p class="hyp sn">${said(a.path)}</p>` : ''}</div></div>` }).join('')}</div>` +
      (x.votes.length ? `<h3>What people chose</h3>${Object.values(Object.groupBy(x.votes, r => idOf(r.set))).map(took).join('')}` : '') + (x.fb.length ? `<h3>Problems and comments</h3>${noteRows(x.fb)}` : '') + (Object.values(cl).some(c => asr.clips[c]) ? '<p class="mut">Underlined words were heard differently or added by the speech recogniser. Struck words were not heard.</p>' : '');
  }

  // Every stored answer is in exactly one group: counted, or left out for one reason.
  function counting() {
    const good = new Set(Gall.rows.map(r => [r.listener, r.session, r.at].join('|'))), why = Object.fromEntries(folk.flatMap(p => [...p.sets, ...p.mos].map(s => [p.who + '|' + s.session, s.why]))), n = { out: 0, failed: 0, open: 0, notFluent: 0, after: 0, check: 0 }, who = Object.fromEntries(Object.keys(n).map(k => [k, new Set()])); let ab = 0, mos = 0;
    const cut = (k, r) => { n[k]++; who[k].add(r.name || 'No name') }, of = r => why[r.listener + '|' + r.session];
    for (const r of Eall.all) out.has(r.listener) ? cut('out', r) : good.has([r.listener, r.session, r.at].join('|')) ? ab++ : of(r) !== 'kept' ? cut(of(r) || 'after', r) : cut(r.type === 'pair' ? 'after' : 'check', r);
    for (const r of Mall.rows) out.has(r.listener) ? cut('out', r) : of(r) !== 'kept' ? cut(of(r) || 'after', r) : mos++;
    const names = k => { const l = [...who[k]]; return esc(l.length > 4 ? `${l.slice(0, 3).join(', ')} and ${l.length - 3} more` : and(l)) };
    return [['Answers stored', '', Eall.all.length + Mall.rows.length, 'all'], ['Left out by you', names('out'), n.out, 'cut'], ['Failed a hidden check', names('failed'), n.failed, 'cut'], ['No hidden check yet', names('open'), n.open, 'cut'], ['Not fluent', names('notFluent'), n.notFluent, 'cut'], ['Knew the voices', names('after'), n.after, 'cut'], ['Hidden checks and repeats', 'Used to check listeners, not to rank voices', n.check, 'cut'], ['Counted', `${many(mos, 'score')} and ${many(ab, 'comparison')}`, ab + mos, 'ok']];
  }

  // Tables to export. One line per test, and per part of a test where it has several. Follows the filters and the listeners left out.
  function paperRows(taskId = '') {
    const pick = taskId ? tasks().filter(t => t.id === taskId) : visibleTasks().filter(t => !S.task || t.id === S.task).concat(S.task === 'old' ? [{ id: 'old' }] : []);
    return pick.flatMap(t => {
      const baseDocs = taskId ? inTask(counted, taskId) : chosen;
      const srcR = taskId ? analyse(baseDocs, key, { only, everything: !!S.use, reps: 0 }) : R;
      const rows = srcR.rows.filter(r => idOf(r.set) === t.id), ms = t.from == null ? [...new Set(rows.flatMap(r => [r.a, r.b]))] : modelsIn(t), kinds = [...new Set(rows.map(r => r.cat))];
      const of = byTask.find(b => b.t.id === t.id)?.r;
      return ms.flatMap((x, i) => ms.slice(i + 1).flatMap(y => ['', ...(kinds.length > 1 ? kinds : [])].map(kind => {
        const f = paper(rows.filter(r => !kind || r.cat === kind), x, y, seed()), q = kind || S.who ? null : of?.pairs.find(p => (p.a === x && p.b === y) || (p.a === y && p.b === x)), ci = q?.ci && (q.a === x ? q.ci : [1 - q.ci[1], 1 - q.ci[0]]);
        const all = kind ? null : srcR.all.filter(a => a.type === 'repeat' && idOf(a.set) === t.id && [a.a, a.b].includes(x) && [a.a, a.b].includes(y));
        return { t, x, y, kind, ...f, ci, repeats: all?.length, same: all?.filter(a => a.same).length };
      })));
    });
  }
  const fix = (v, d = 3) => v == null ? '' : v.toFixed(d), small = p => p == null ? '' : p < .001 ? '< 0.001' : p.toFixed(3);
  function resultTable(scope = '') {
    const tid = scope.startsWith('task:') ? scope.slice(5) : '';
    return [['language', 'test_id', 'test_name', 'part', 'model_1', 'model_2', 'answers_used', 'listeners', 'answers', 'model_1_better', 'no_difference', 'model_2_better', 'model_1_preferred', 'ci_low', 'ci_high', 'ci_level', 'listeners_for_model_1', 'p_listeners', 'p_binomial_answers', 'krippendorff_alpha', 'repeats', 'repeats_same'],
      paperRows(tid).map(r => [lname(tongue(r.t)), r.t.id, r.t.title || plain(r.t.id), r.kind || 'all', key.names[r.x], key.names[r.y], S.who ? 'one listener' : S.use ? 'all, checks ignored' : 'counted', r.listeners, r.n, r.win, r.tie, r.lose, fix(r.share), fix(r.ci?.[0]), fix(r.ci?.[1]), r.ci ? fix(1 - .05 / visibleTasks().length / Math.max(1, byTask.find(b => b.t.id === r.t.id)?.r.pairs.length || 1), 4) : '', r.favour, r.p == null ? '' : r.p.toPrecision(3), r.binomial == null ? '' : r.binomial.toPrecision(3), fix(r.alpha), r.repeats ?? '', r.same ?? ''])];
  }
  function answerTable(scope = '') {
    const tid = scope.startsWith('task:') ? scope.slice(5) : S.task;
    const baseDocs = tid ? inTask(S.who ? docs : counted, tid) : (S.who ? inLang(docs, S.lang) : chosen);
    const src = S.who ? analyse(baseDocs, key, { everything: true, reps: 0, who: S.who }) : analyse(baseDocs, key, { everything: true, reps: 0 }), all = src.all;
    const person = Object.fromEntries(src.people.map(p => [p.who + p.session, p])), counts = new Set(analyse(baseDocs, key, { reps: 0 }).rows.map(r => `${r.listener}|${r.session}|${r.at}`));
    const choice = { '-2': 'A_much', '-1': 'A_slight', 0: 'tie', 1: 'B_slight', 2: 'B_much' }, model = m => m === '!' ? 'broken on purpose' : key.names[m] || m;
    return [['language', 'test_id', 'task', 'listener', 'level', 'device', 'session', 'started', 'finished', 'order', 'type', 'counted', 'reason', 'study', 'pair_id', 'track', 'subtrack', 'sentence_id', 'sentence', 'kind', 'voice', 'clip_a', 'clip_b', 'model_a', 'model_b', 'choice', 'preference_score', 'preferred_model', 'check_passed', 'same_on_repeat', 'seconds', 'faults_a', 'faults_b', 'comment_a', 'comment_b'],
      all.filter(r => (!S.voice || r.voice === S.voice) && (!S.cat || r.cat === S.cat)).map(r => {
        const p = person[r.listener + r.session], t = taskOf(r.set), k = key.pairs?.[[r.ca, r.cb].sort().join()] || {}, yes = counts.has(`${r.listener}|${r.session}|${r.at}`), left = out.has(r.listener);
        return [lname(tongue(t)), idOf(r.set), plain(idOf(r.set)), r.name, p.level, p.gear, r.session, p.started, p.done ? 'yes' : 'no', r.at + 1, r.type, yes ? 'yes' : 'no', yes ? '' : left ? 'Left out by you' : p.why !== 'kept' ? WHY[p.why] : r.type === 'pair' ? 'Knew the models' : 'Hidden check or repeat', k.study, k.pair_id, k.track, k.subtrack, r.sentence, D().texts[r.sentence], r.cat, r.voice, r.ca, r.cb, model(r.a), model(r.b), choice[r.p], 0 - r.p, r.p === 0 ? 'tie' : model(winner(r)), r.type === 'check' ? (r.ok ? 'yes' : 'no') : '', r.type === 'repeat' ? (r.same ? 'yes' : 'no') : '', r.ms ? (r.ms / 1000).toFixed(1) : '', r.ta.map(x => FAULTS[x]).join('; '), r.tb.map(x => FAULTS[x]).join('; '), r.na, r.nb];
      })];
  }
  function mosTable(scope = '') {
    const langF = scope.startsWith('mos:') ? scope.slice(4) : S.lang, rows = M.rows.filter(r => !langF || r.lang === langF);
    return [['language', 'listener', 'level', 'device', 'session', 'started', 'finished', 'clip_id', 'system', 'system_name', 'source_id', 'human_mos', 'utmos22_mos', 'native_squim_mos', 'plays', 'seconds', 'problems', 'comment'],
      rows.map(r => [lname(r.lang), r.name, r.level, r.gear, r.session, r.started, r.done ? 'yes' : 'no', r.clip, r.system, r.system_name, r.source_id, r.r, r.utmos22 ?? '', r.squim ?? '', r.plays ?? '', r.ms ? (r.ms / 1000).toFixed(1) : '', r.faults.map(x => FAULTS[x]).join('; '), r.note])];
  }
  function mosSummaryTable(scope = '') {
    const langF = scope.startsWith('mos:') ? scope.slice(4) : S.lang, rows = [];
    for (const b of Object.values(M.byLang).filter(b => !langF || b.lang === langF)) for (const s of b.systems) rows.push([lname(b.lang), s.id, s.name, b.listeners, s.clips, s.n, fix(s.mean, 3), s.ci ? fix(s.ci[0], 3) : '', s.ci ? fix(s.ci[1], 3) : '', fix(s.utmos22, 3), fix(s.squim, 3), fix(b.corr.utmos_spearman, 4), fix(b.corr.utmos_pearson, 4), fix(b.corr.squim_spearman, 4), fix(b.corr.squim_pearson, 4), ...s.spread, fix(b.alpha)]);
    return [['language', 'system_id', 'system_name', 'lang_listeners', 'clips', 'ratings', 'human_mos_mean', 'ci_low', 'ci_high', 'utmos22_mean', 'native_squim_mean', 'lang_utmos_spearman', 'lang_utmos_pearson', 'lang_squim_spearman', 'lang_squim_pearson', 'scores_1', 'scores_2', 'scores_3', 'scores_4', 'scores_5', 'lang_krippendorff_alpha'], rows];
  }
  function peopleTable() {
    const some = (p, mos) => p.parts.filter(x => x.id.startsWith('mos:') === mos), n = l => sum(l, x => Math.min(x.n, x.size)), of = l => sum(l, x => x.size);
    return [['listener', 'languages', 'level', 'device', 'last_started', 'ticked', 'status', 'scores', 'scores_in_test', 'comparisons', 'comparisons_in_test', 'parts_finished', 'parts', 'hidden_checks', 'hidden_checks_passed', 'repeats', 'repeats_same', 'agreement_part_1', 'median_seconds', 'answers_under_3_seconds'],
      folk.filter(p => !S.who || p.who === S.who).map(p => [p.name, p.langs.map(lname).join('; '), p.level, p.gear, p.started, p.out ? 'no' : 'yes', p.state[1], n(some(p, true)), of(some(p, true)), n(some(p, false)), of(some(p, false)), p.parts.filter(x => x.n >= x.size).length, p.parts.length, p.checks, p.checks - p.missed, p.rep, p.same, fix(p.agree), p.times.length ? (med(p.times) / 1000).toFixed(1) : '', p.fast])];
  }
  const problemTable = () => [['language', 'test', 'listener', 'voice', 'clip_id', 'sentence_id', 'sentence', 'problems', 'comment'], notes().map(f => [lname(f.lang), f.part, f.name, nameOf(f.sys), f.clip, f.item, f.item ? D().texts[f.item] : '', f.faults.map(k => FAULTS[k]).join('; '), f.note])];
  function clipTable() {
    const now = new Set(Object.values(key.current).flatMap(Object.values));
    return [['file', 'model', 'in_ranking', 'voice', 'kind', 'word_errors', 'words', 'sentence_id', 'sentence', 'english'], [...Object.entries(key.clips).map(([c, [m, i]]) => [`audio/${c}.mp3`, m === '!' ? 'deliberately broken' : key.names[m] || m, now.has(c) ? 'yes' : 'no', key.voices[i], key.cats[i], asr.clips[c]?.w[0] ?? '', asr.clips[c]?.w[1] ?? '', i, D().texts[i], D().en[i]]).sort((x, y) => (x[7] + x[1] < y[7] + y[1] ? -1 : 1)),
      ...Object.entries(key.mos || {}).map(([c, m]) => [`audio/${c}.mp3`, m.system_name || m.system, 'part 1', '', '', '', '', m.source_id, '', '']).sort((x, y) => (x[1] + x[7] < y[1] + y[7] ? -1 : 1))]];
  }
  const objects = ([head, rows]) => rows.map(r => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ''])));
  function jsonBundle(kind = 'all', scope = '') {
    const meta = { exported_at_utc: new Date().toISOString(), language_filter: S.lang || 'all', answers_used: S.who ? 'one_listener' : S.use ? 'all_including_unchecked' : 'counted_only' }, byLang = l => Object.fromEntries(Object.entries(M.byLang).filter(([k]) => !l || k === l));
    if (kind === 'mos') { const l = scope.startsWith('mos:') ? scope.slice(4) : S.lang; return { ...meta, kind: 'mos', mos: byLang(l), raw_ratings: M.rows.filter(r => !l || r.lang === l) } }
    if (kind === 'task') {
      const tid = scope.startsWith('task:') ? scope.slice(5) : S.task, t = tasks().find(x => x.id === tid);
      return { ...meta, kind: 'ab_task', task_id: tid, language: t ? lname(tongue(t)) : '', test_name: t?.title || '', models: t ? modelsIn(t).map(m => key.names[m] || m) : [], summary: paperRows(tid).map(({ t: _, ...rest }) => rest), raw_answers: answerTable(`task:${tid}`)[1] };
    }
    // One listener, in the same format as the file that listeners save themselves.
    if (kind === 'listener') { const id = S.who.slice(0, S.who.indexOf('|')), d = docs.find(d => d.id === id); return { format: 'voice-test-answers', version: 1, saved: meta.exported_at_utc, username: folk.find(p => p.who === S.who)?.name || '', lid: id.replace(/^code-/, ''), sessions: Object.fromEntries(Object.entries(d?.sessions || {}).filter(([, s]) => whoIs(d, s) === S.who)), scores: objects(mosTable()), comparisons: objects(answerTable()) } }
    return { ...meta, kind: 'whole_study', mos: byLang(S.lang), ab_summary: paperRows().map(({ t, ...rest }) => ({ task_id: t.id, language: lname(tongue(t)), test_name: t.title || plain(t.id), ...rest })), excluded_listeners_count: gone(), listeners: objects(peopleTable()), scores: objects(mosTable()), comparisons: objects(answerTable()) };
  }
  // Complete LaTeX tables, for the booktabs package.
  const texKind = () => tongues().some(mosSize) ? S.tex : 'tests', tex = s => String(s).replace(/[\\{}]/g, '').replace(/[&%$#_]/g, '\\$&').replace(/~/g, '\\textasciitilde{}').replace(/\^/g, '\\textasciicircum{}');
  function latexSnippet() {
    const num = (v, d = 2) => v == null || isNaN(v) ? '---' : v.toFixed(d).replace('-', '$-$'), wrap = (cols, head, rows) => ['\\begin{tabular}{' + cols + '}', '\\toprule', head + ' \\\\', '\\midrule', ...rows, '\\bottomrule', '\\end{tabular}'].join('\n'), early = n => S.use || S.who || n < MIN_LISTENERS ? '% Early numbers: do not report them yet.\n' : '';
    if (texKind() === 'scores') return blocks().map(b => `% ${lname(b.lang)}: ${many(b.listeners, 'listener')}, ${many(b.ratings, 'score')}, ${b.clips.length} clips\n` + early(b.listeners) + wrap('lcccc', 'Voice & MOS & 95\\% CI & UTMOS22 & Native-SQUIM', [
      ...b.systems.map(s => `${tex(nameOf(s.id))} & ${num(s.mean)} & ${s.ci ? `[${num(s.ci[0])}, ${num(s.ci[1])}]` : '---'} & ${num(s.utmos22)} & ${num(s.squim)} \\\\`), '\\midrule', `Spearman $\\rho$ with MOS & & & ${num(b.corr.utmos_spearman)} & ${num(b.corr.squim_spearman)} \\\\`, `Pearson $r$ with MOS & & & ${num(b.corr.utmos_pearson)} & ${num(b.corr.squim_pearson)} \\\\`])).join('\n\n') || '% No counted answers yet.';
    const ab = paperRows().filter(r => r.n && !r.kind); if (!ab.length) return '% No counted answers yet.';
    return early(Math.min(...ab.map(r => r.listeners))) + wrap('llcccccc', 'Language & Voices & $N$ & Win/Tie/Loss & Preferred & 95\\% CI & $p$ & $\\alpha$', ab.map(r => `${tex(lname(tongue(r.t)))} & ${tex(nameOf(r.x))} vs.\\ ${tex(nameOf(r.y))} & ${r.listeners} & ${r.win}/${r.tie}/${r.lose} & ${Math.round(100 * r.share)}\\% & ${r.ci ? `[${Math.round(100 * r.ci[0])}, ${Math.round(100 * r.ci[1])}]` : '---'} & ${r.p == null ? '---' : r.p < .001 ? '$<$0.001' : r.p.toFixed(3)} & ${num(r.alpha)} \\\\`));
  }

  // The clip that plays, in the bar at the bottom, and a stop sign on its buttons.
  function nowPlaying(c) {
    $('player').hidden = !c; $('plBar').firstElementChild.style.width = 0; if (!c) return;
    for (const b of $('results').querySelectorAll('[data-c]')) if (b.dataset.c === c) mark(b, true);
    const [m, i] = key.clips[c] || [], p = key.mos?.[c];
    $('plName').innerHTML = p ? `${dot(p.system)}${label(p.system)}, clip ${clipNo(c)} of part 1` : `${m === '!' ? 'Broken on purpose' : dot(m) + label(m)} <span class="sn">${esc(D().texts[i] || i)}</span>`;
  }

  const only = r => (!S.voice || r.voice === S.voice) && (!S.cat || r.cat === S.cat);
  // The same draws every time, so that the same answers always give the same figures.
  const seed = () => { let n = 7; return () => { n = n + 0x6D2B79F5 | 0; let t = Math.imul(n ^ n >>> 15, 1 | n); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } };
  let Eall, Gall, group = [];
  function people() {
    const ab = Object.groupBy(Eall.all, r => r.listener), mr = Object.groupBy(Mall.rows, r => r.listener), others = Object.groupBy(Mg.rows, r => r.clip), pick = (l, k) => l.find(x => x[k])?.[k] || '';
    return [...new Set([...Mall.people, ...everybody.people].map(p => p.who))].map(who => {
      const sets = everybody.people.filter(p => p.who === who), mos = Mall.people.filter(p => p.who === who), rows = ab[who] || [], mrows = mr[who] || [], both = [...mos, ...sets], left = out.has(who), why = new Set(both.map(x => x.why)), counts = why.has('kept');
      const own = [...new Set([...mos.map(x => x.lang), ...sets.filter(s => taskOf(s.set)).map(s => tongue(taskOf(s.set)))])], parts = own.flatMap(l => [...(mosSize(l) ? [{ id: 'mos:' + l, name: 'Part 1', n: Math.max(0, ...mos.filter(x => x.lang === l).map(x => x.answers)), size: mosSize(l) }] : []), ...tasks().filter(t => tongue(t) === l).map(t => ({ id: t.id, name: partName(t.id), n: Math.max(0, ...sets.filter(s => idOf(s.set) === t.id).map(s => s.answers)), size: setSize(t.from) }))]);
      const done = sum(parts, x => Math.min(x.n, x.size)), checks = rows.filter(r => r.type === 'check'), rep = rows.filter(r => r.type === 'repeat'), missed = checks.filter(r => !r.ok).length, times = [...rows, ...mrows].map(r => r.ms).filter(Boolean), pairs = mrows.map(r => { const o = (others[r.clip] || []).filter(x => x.listener !== who); return o.length > 1 ? [r.r, avg(o.map(x => x.r))] : null }).filter(Boolean);
      const state = left ? ['', 'Left out by you'] : why.has('failed') ? ['err', 'Missed a check', counts ? 'Other parts count' : ''] : why.has('after') ? ['warn', 'Knew the voices', counts ? 'Earlier parts count' : ''] : why.has('notFluent') ? ['warn', 'Not fluent', counts ? 'Other parts count' : ''] : counts ? ['ok', 'Counted', why.has('open') ? 'One part waits' : ''] : ['run', 'Not yet', 'No check so far'];
      return { who, name: pick(both, 'name') || 'No name', level: pick(both, 'level'), gear: pick(both, 'gear'), sets, mos, rows, mrows, langs: own, parts, done, todo: sum(parts, x => x.size) - done, count: rows.length + mrows.length, checks: checks.length, missed, rep: rep.length, same: rep.filter(r => r.same).length, times, fast: times.filter(t => t < FAST).length, agree: pairs.length >= 5 ? pearson(pairs.map(x => x[0]), pairs.map(x => x[1])) : null, started: both.map(x => x.started || '').sort().at(-1) || '', days: both.map(x => [isNaN(new Date(x.started)) || !x.started ? '' : new Date(x.started).toLocaleDateString('sv'), x.answers]), out: left, counts, state };
    }).sort((x, y) => y.started.localeCompare(x.started) || x.name.localeCompare(y.name));
  }
  function compute() {
    if (S.lang && !langs().includes(S.lang)) S.lang = '';
    if (S.task && S.task !== 'old' && !visibleTasks().some(t => t.id === S.task)) S.task = '';
    const sign = () => JSON.stringify([stamp, S.lang, S.task, S.who, S.use, S.voice, S.cat, [...out].sort()]); if (last && sign() === last) return; listed = null;
    const langDocs = inLang(docs, S.lang), tests = visibleTasks().length, one = S.task || tests === 1, plain = { reps: 0 };
    counted = langDocs.map(d => ({ ...d, sessions: Object.fromEntries(Object.entries(d.sessions || {}).filter(([, s]) => !out.has(whoIs(d, s)))) }));
    everybody = analyse(langDocs, key, plain); Eall = analyse(langDocs, key, { everything: true, ...plain }); Gall = analyse(counted, key, plain); // for the lists, whatever is filtered
    Mall = analyseMos(langDocs, key, { everything: true, ...plain }); Mg = analyseMos(counted, key, plain); folk = people();
    if (S.who && !folk.some(p => p.who === S.who)) S.who = '';
    chosen = inTask(counted, S.task); G = analyse(chosen, key, { only, tests, reps: one ? 1000 : 0, rand: seed() });
    // Until something counts, open on everything rather than on an empty page.
    if (S.use === null) S.use = !G.rows.length && !Mg.rows.length && (Eall.all.length || Mall.rows.length) ? 'all' : '';
    M = S.who ? analyseMos(langDocs, key, { everything: true, who: S.who, rand: seed() }) : analyseMos(counted, key, { everything: !!S.use, rand: seed() });
    R = S.who ? analyse(inTask(langDocs, S.task), key, { only, everything: true, who: S.who, ...plain }) : S.use ? analyse(chosen, key, { only, tests, everything: true, reps: one ? 1000 : 0, rand: seed() }) : G;
    byTask = visibleTasks().map(t => ({ t, r: S.who ? analyse(inTask(langDocs, t.id), key, { only, everything: true, who: S.who, ...plain }) : analyse(inTask(counted, t.id), key, { only, tests, everything: !!S.use, rand: seed() }) }));
    group = S.who || S.use || S.voice || S.cat ? visibleTasks().map(t => ({ t, r: analyse(inTask(counted, t.id), key, { tests, rand: seed() }) })) : byTask;
    // The voices of the tests shown, those in the answers, and new ones that no test has used yet.
    const known = [...tasks(), ...shelf()].flatMap(modelsIn), now = visibleTasks().find(t => t.id === S.task), here = new Set([...(now ? modelsIn(now) : S.task ? [] : visibleTasks().flatMap(modelsIn)), ...R.rows.flatMap(r => [r.a, r.b])]);
    models = Object.keys(key.names).filter(m => here.has(m) || (!S.task && !S.lang && !known.includes(m) && Object.values(key.current).some(c => c[m]))); last = sign();
  }

  // The four numbers in the summary, and the buttons at the top of each page.
  function figs() {
    const kept = new Set(everybody.people.filter(p => p.why === 'kept').map(p => p.who + p.session)), rep = R.all.filter(a => a.type === 'repeat' && (S.use || S.who || kept.has(a.listener + a.session))), same = rep.length ? figure(pct(rep.filter(a => a.same).length / rep.length), 'same answer on a repeat') : figure('–', 'same answer on a repeat'), who = new Set([...R.rows, ...(S.task ? [] : M.rows)].map(r => r.listener)).size;
    if (S.view === 'scores') { const n = blocks().flatMap(b => b.clips.map(c => c.n)), lo = Math.min(...n), hi = Math.max(...n); return figure(M.rows.length, S.who || S.use ? 'scores' : 'scores counted') + figure(n.length ? lo === hi ? lo : `${lo} to ${hi}` : '–', 'scores for each clip') + figure(new Set(M.rows.map(r => r.listener)).size, 'listeners') + figure(blocks().map(b => dec(b.alpha)).join(' and ') || '–', 'agreement between listeners', blocks().length ? '1 is full, 0 is chance' : '') }
    if (S.view === 'compare') return figure(R.rows.length, 'comparisons') + figure(new Set(R.rows.map(r => r.listener)).size, 'listeners') + (S.task ? '' : figure(`${byTask.filter(x => x.r.enough).length} of ${byTask.length}`, 'tests with enough listeners')) + same;
    return figure(`${who} of ${folk.length}`, S.use ? 'listeners shown' : 'listeners counted') + (tongues().some(mosSize) && !S.task ? figure(M.rows.length, 'scores from 1&nbsp;to&nbsp;5') : '') + figure(R.rows.length, 'comparisons') + same;
  }
  const ACTS = {
    overview: () => btn('Export', 'save', 'data-view="exports"', 'go'), scores: () => csv('mos_summary', 'Averages CSV') + csv('mos', 'All scores CSV') + json('mos', 'JSON'),
    listeners: () => S.who ? json('listener', 'JSON') + csv('answers', 'Comparisons CSV') + btn('Answers in full', 'table', 'data-view="answers" data-keep="1"') : csv('listeners', 'CSV') + tongues().map(l => btn(langs().length > 1 && !S.lang ? `Invite, ${esc(lname(l))}` : 'Invite', 'copy', `data-invite="${esc(l)}"`)).join(''),
    feedback: () => csv('problems', 'CSV'), clarity: () => csv('clips', 'CSV'), audio: () => csv('clips', 'Audio key CSV'), exports: () => json('all', 'Everything, JSON', '', 'go'),
  };
  function draw() {
    stop(); paint(); compute(); if (S.view === 'overview' && S.who) S.view = 'listeners';
    const p = page(S.view), one = S.view === 'listeners' && S.who ? folk.find(x => x.who === S.who) : null, test = S.view === 'compare' && S.task, opt = (id, list, v) => $(id).innerHTML = list.map(([a, b]) => `<option value="${esc(a)}" ${a === v ? 'selected' : ''}>${esc(b)}</option>`).join('');
    $('vTitle').textContent = one ? one.name : test ? partName(S.task) : p[3];
    $('vSub').innerHTML = one ? `<button class="text" data-up="who">Listeners</button> / ${esc(one.name)}` : test ? `<button class="text" data-up="task">Comparisons</button> / ${esc(partName(S.task))}` : esc(p[4]); $('vSub').hidden = !$('vSub').textContent;
    $('langPills').hidden = langs().length < 2; $('langPills').innerHTML = [...langs().map(l => [l, lname(l)]), ['', langs().length === 2 ? 'Both' : 'All']].map(([v, t]) => `<button type="button" data-langpill="${esc(v)}" aria-pressed="${v === S.lang}">${esc(t)}</button>`).join('');
    $('vActs').innerHTML = (ACTS[S.view] || (() => ''))();
    const use = p[5].split(' ').filter(Boolean), old = docs.some(d => Object.values(d.sessions).some(s => s.type !== 'mos' && idOf(s.set) === 'old')), voices = [...new Set(Object.values(key.voices))].sort(), kinds = [...new Set(Object.keys(key.current).map(i => key.cats[i]))];
    opt('fTask', [['', 'All tests'], ...visibleTasks().map(t => [t.id, (tongueOf(t) ? tongueOf(t) + ': ' : '') + partName(t.id)]), ...(old ? [['old', 'Earlier sets']] : [])], S.task); opt('fWho', [['', 'Everyone'], ...folk.map(x => [x.who, x.name + (x.out ? ' (left out)' : '')])], S.who);
    opt('fUse', [['', 'Counted'], ['all', 'All']], S.who ? 'all' : S.use); $('fUse').disabled = !!S.who; opt('fVoice', [['', 'All'], ...voices.map(v => [v, voiceName(v)])], S.voice); opt('fKind', [['', 'All kinds'], ...kinds.map(k => [k, kindName(k)])], S.cat);
    $('bTask').hidden = !use.includes('Task') || $('fTask').options.length < 3; $('bWho').hidden = !use.includes('Who'); $('bUse').hidden = !use.includes('Use'); $('bVoice').hidden = !use.includes('Voice') || voices.length < 2; $('bKind').hidden = !use.includes('Kind') || kinds.length < 2;
    $('fClear').hidden = !(S.task || S.who || S.voice || S.cat); $('filters').hidden = !use.length;
    $('sum').hidden = !['overview', 'scores', 'compare'].includes(S.view); if (!$('sum').hidden) { heading(); $('figs').innerHTML = figs(); $('sum').firstElementChild.hidden = S.view === 'scores' && !S.who && !S.use && M.rows.length > 0 }
    for (const b of $('tabs').querySelectorAll('[data-view]')) b.toggleAttribute('aria-current', b.dataset.view === S.view); for (const b of $('tabs').querySelectorAll('[aria-current]')) b.setAttribute('aria-current', 'page'); $('tabMore').classList.toggle('now', !MAIN.includes(S.view));
    $('view').className = 'v-' + S.view; $('view').innerHTML = V[S.view]();
  }
  // Going to another page. Filters stay, what belongs to one page does not.
  function goto(view, more = {}) { if (S.view === 'listeners' && S.who && !('who' in more)) S.who = ''; Object.assign(S, clean, more, { view }); menu(false); draw(); scrollTo(0, 0); $('vTitle').focus({ preventScroll: true }) }
  const menu = on => { $('tabs').classList.toggle('open', on); $('tabMore').setAttribute('aria-expanded', on); $('dmain').inert = on };
  function mount() {
    const m = $('dmain'), again = sel => $('view').querySelector(sel)?.focus({ preventScroll: true });
    $('tabs').innerHTML = `<div class="mhead"><b>All pages</b><button class="icon" id="tabShut" aria-label="Close the menu">${ic('x')}</button></div>` + PAGES.map(([name, l]) => `<div class="g"><h2>${name}</h2>${l.map(([v, t, i]) => `<button id="tab-${v}" data-view="${v}" class="${MAIN.includes(v) ? 'main' : ''}">${ic(i)}<span${BRIEF[v] ? ` data-brief="${BRIEF[v]}"` : ''}>${t}</span></button>`).join('')}</div>`).join('') + `<div class="g"><button id="tabOut">${ic('out')}<span>Open the test</span></button></div><button id="tabMore" aria-expanded="false">${ic('list')}<span>More</span></button>`;
    $('vTitle').tabIndex = -1; $('plStop').onclick = stop; $('tabMore').onclick = () => { menu(true); $('tabShut').focus() }; $('tabShut').onclick = () => { menu(false); $('tabMore').focus() }; $('tabOut').onclick = () => { menu(false); $('results').querySelector('.back').click() };
    $('tabs').addEventListener('click', e => { const b = e.target.closest('[data-view]'); if (b) goto(b.dataset.view) }); addEventListener('keydown', e => { if (e.key === 'Escape' && $('tabs').classList.contains('open')) $('tabShut').click() });
    matchMedia('(max-width:860px)').addEventListener('change', () => menu(false));
    for (const [id, k] of [['fTask', 'task'], ['fWho', 'who'], ['fUse', 'use'], ['fVoice', 'voice'], ['fKind', 'cat']]) $(id).onchange = e => { S[k] = e.target.value; Object.assign(S, { from: 0, open: null, cell: '' }); draw(); $(id).focus({ preventScroll: true }) };
    $('fClear').onclick = () => { Object.assign(S, clean, { task: '', who: '', use: null, voice: '', cat: '' }); last = ''; draw() };
    m.addEventListener('click', e => {
      if (e.target.matches('td.on')) return e.target.querySelector('input')?.click(); // the whole cell ticks its box, which is easier to hit on a phone
      const q = s => e.target.closest(s), id = e.target.closest('button,input')?.id; let b;
      if (b = q('[data-c]')) { const c = b.dataset.c, was = playing() === c; play(c); if (!was) mark(b, true) }
      else if (b = q('[data-langpill]')) { Object.assign(S, clean, { lang: b.dataset.langpill, task: '' }); if (S.who) S.who = ''; draw(); m.querySelector(`[data-langpill="${S.lang}"]`)?.focus({ preventScroll: true }) }
      else if (b = q('[data-who]')) goto('listeners', { who: b.dataset.who });
      else if (b = q('[data-up]')) { S[b.dataset.up] = ''; goto(b.dataset.up === 'who' ? 'listeners' : 'compare', { who: S.who }) }
      else if (b = q('[data-task]')) { S.task = b.dataset.task; goto('compare') }
      else if (b = q('[data-clip]')) goto('audio', { clips: 'mos', open: b.dataset.clip });
      else if (b = q('[data-item]')) goto('audio', { clips: 'ab', open: b.dataset.item });
      else if (b = q('[data-see]')) { const at = b.dataset.see; goto('answers', { who: S.who, open: at }); S.from = Math.floor(Math.max(0, found().findIndex(x => x.id === at)) / FEW) * FEW; $('alist').innerHTML = answerList() }
      else if (b = q('[data-test]')) { const [x, y] = b.dataset.test.split('|'), c = choices().find(c => !c.id && alike(c, [x, y])); S.plan ||= tasks().map(t => ({ ...t })); if (c && !ticked(c)) tick(c, true); goto('tasks') }
      else if (b = q('[data-view]')) { const { view, clips, go, keep } = b.dataset; goto(view, { ...(clips && { clips }), ...(keep && { who: S.who }) }); if (go) $(go)?.scrollIntoView({ block: 'center' }) }
      else if (b = q('[data-clips]')) { Object.assign(S, clean, { clips: b.dataset.clips }); draw(); again(`[data-clips="${S.clips}"]`) }
      else if (b = q('[data-open]')) pickClip(b.dataset.open, true);
      else if (b = q('[data-step]')) { const l = clipRows(); pickClip(l[l.indexOf(openClip(l)) + +b.dataset.step].id); again(`[data-step="${b.dataset.step}"]:enabled`) }
      else if (b = q('[data-quick]')) { S.quick = S.quick === b.dataset.quick ? '' : b.dataset.quick; S.from = 0; S.open = null; draw(); again(`[data-quick="${b.dataset.quick}"]`) }
      else if (b = q('[data-page]')) { S.from += FEW * b.dataset.page; S.open = null; stop(); $('alist').innerHTML = answerList(); $('alist').scrollIntoView() }
      else if (b = q('[data-row]')) { const was = S.open; S.open = b.dataset.row || null; stop(); $('alist').innerHTML = answerList(); const row = [...$('alist').querySelectorAll('tr[data-row]')].find(r => r.dataset.row === (S.open || was)); if (narrow()) (S.open ? $('ansBox') : row)?.scrollIntoView({ block: S.open ? 'start' : 'center' }); (S.open && narrow() ? $('ansBox').querySelector('button') : row?.querySelector('.plain'))?.focus({ preventScroll: true }) }
      else if (b = q('[data-cell]')) { S.cell = S.cell === b.dataset.cell ? '' : b.dataset.cell; draw(); $('picked')?.scrollIntoView({ block: 'nearest' }) }
      else if (q('[data-more]')) { S.more = true; draw() }
      else if (b = q('[data-tex]')) { S.tex = b.dataset.tex; draw(); again(`[data-tex="${S.tex}"]`) }
      else if (b = q('[data-all]')) { leaveOut(folk.map(p => p.who), b.dataset.all === 'out'); draw() }
      else if (id === 'tickAll' || id === 'tickNone') { for (const c of choices().filter(c => !S.lang || c.models || tongue(c) === S.lang)) if (id === 'tickNone' || !ticked(c)) tick(c, id === 'tickAll'); S.note = ''; draw() }
      else if (id === 'undoPlan') { S.plan = null; S.note = ''; draw() } else if (id === 'makeTasks') makeTasks();
    });
    m.addEventListener('input', e => { if (e.target.id === 'sQ') { S.q = e.target.value; S.open = null; stop(); $('clips').innerHTML = clipList(); $('clip').innerHTML = clipDetail() } else if (e.target.id === 'aQ') { S.q = e.target.value; S.from = 0; S.open = null; stop(); $('alist').innerHTML = answerList() } });
    m.addEventListener('change', e => {
      const t = e.target, w = t.dataset.in;
      if (t.id === 'sSort') { S.sort = t.value; S.open = null; stop(); $('clips').innerHTML = clipList(); $('clip').innerHTML = clipDetail() } else if (t.id === 'fbBy') { S.by = t.value; draw(); $('fbBy')?.focus({ preventScroll: true }) }
      else if (t.dataset.pair) { tick(choices()[t.dataset.pair], t.checked); S.note = ''; draw(); again(`[data-pair="${t.dataset.pair}"]`) }
      else if (w !== undefined) { leaveOut([w], !t.checked); draw(); [...$('view').querySelectorAll('[data-in]')].find(x => x.dataset.in === w)?.focus({ preventScroll: true }) }
    });
    // One tooltip for every mark: pointer, keyboard focus and tap.
    const box = $('tip'), place = t => { const r = t.getBoundingClientRect(); box.textContent = t.dataset.tip; box.hidden = false; const w = box.offsetWidth, h = box.offsetHeight; box.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px'; box.style.top = (r.top > h + 14 ? r.top - h - 8 : r.bottom + 8) + 'px' };
    for (const ev of ['pointerover', 'focusin']) m.addEventListener(ev, e => { const t = e.target.closest?.('[data-tip]'); t ? place(t) : box.hidden = true });
    for (const ev of ['pointerleave', 'focusout', 'click']) m.addEventListener(ev, () => box.hidden = true); addEventListener('scroll', () => box.hidden = true, { passive: true });
    mounted = true;
  }
  const narrow = () => innerWidth <= 1180;
  function pickClip(id, move) {
    const l = clipRows(), was = S.open; S.open = id || null; stop(); const x = openClip(l), split = $('clip').parentElement; split.classList.toggle('chosen', !!S.open);
    for (const b of $('clips').querySelectorAll('[data-open]')) b.dataset.open === x?.id ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current'); $('clip').innerHTML = clipDetail();
    if (innerWidth <= 860 && move) { if (S.open) scrollTo(0, 0); else [...$('clips').children].find(b => b.dataset.open === was)?.scrollIntoView({ block: 'center' }) }
  }
  return { show(d, k, a) { docs = d; key = k; asr = a; stamp++; if (!mounted) mount(); draw() }, answerTable, resultTable, mosTable, mosSummaryTable, peopleTable, problemTable, jsonBundle, latexSnippet, clipTable, playing: nowPlaying };
}
