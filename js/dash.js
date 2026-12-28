// The admin dashboard: one set of filters, six views, for everyone or for one listener.
// Everything that comes from listeners, the key or the transcripts goes through esc() before it is drawn.
function makeDashboard({ $, esc, tasks, taskOf, D, FAULTS, play, stop, playing }) {
  const pct = x => Math.round(100 * x) + '%', one = x => (100 * x).toFixed(1) + '%', cap = s => s ? s[0].toUpperCase() + s.slice(1) : '';
  const many = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`, med = v => { const s = [...v].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : null };
  const WHY = { kept: 'Counted', open: 'No hidden check yet', failed: 'Failed a hidden check', notFluent: 'Not fluent', after: 'Knew the models' };
  const CHOICE = ['A much better', 'A slightly better', 'No difference', 'B slightly better', 'B much better'];
  const VIEWS = { overview: 'Overview', tasks: 'Tasks', listeners: 'Listeners', audio: 'Audio', clarity: 'Clarity', feedback: 'Feedback', about: 'About' };
  const S = { view: 'overview', task: '', plan: null, note: '', who: '', use: null, voice: '', cat: '', sort: '', q: '' };
  // Listeners the admin has unticked, such as their own trial runs. Kept in this browser. Their answers are never deleted.
  const OUT = 'tts-dash-left-out';
  let out = new Set(); try { out = new Set(JSON.parse(localStorage.getItem(OUT) || '[]')) } catch {}
  const leaveOut = (list, on) => { for (const w of list) on ? out.add(w) : out.delete(w); try { localStorage.setItem(OUT, JSON.stringify([...out])) } catch {} };
  const whoIs = (d, s) => `${d.id}|${(s.name || '').trim().toLowerCase()}`; // as in stats.js
  const gone = () => new Set(everybody.people.map(p => p.who).filter(w => out.has(w))).size;
  // Answers from sets that are in no current task are kept under 'old'.
  const idOf = set => taskOf(set)?.id || 'old', several = () => tasks().length > 1, inTask = (list, id) => list.map(d => ({ ...d, sessions: Object.fromEntries(Object.entries(d.sessions).filter(([, s]) => !id || idOf(s.set) === id)) }));
  const modelsIn = t => t.models || [...new Set(D().sets.slice(t.from, t.to).flat().flatMap(([, a, b]) => [a, b]).map(c => key.clips[c]?.[0]).filter(m => m && m !== '!'))].sort((x, y) => Object.keys(key.names).indexOf(x) - Object.keys(key.names).indexOf(y));
  const title = t => modelsIn(t).map(m => key.names[m] || m).join(' vs '), titleHtml = t => modelsIn(t).map(m => dot(m) + label(m)).join(' <span class="mut">vs</span> ');
  const plain = id => { const t = tasks().find(t => t.id === id); return t ? title(t) : 'Earlier sets' };
  let docs, counted, byTask, chosen, everybody, key, asr, R, G, models, mounted = false;

  // A model keeps its colour in every view, whatever is filtered or ranked.
  const hue = m => `--c:var(--m${Object.keys(key.names).indexOf(m) % 6})`, label = m => esc(key.names[m] || m);
  const dot = m => `<i class="dot" style="${hue(m)}"></i>`, tip = t => `data-tip="${esc(t)}" tabindex="0"`;
  const base = i => i.slice(0, i.lastIndexOf('.')), empty = t => `<p class="mut">${t}</p>`;
  const winner = r => r.p === 0 ? null : r.p < 0 ? r.a : r.b;
  const tally = rows => Object.fromEntries(models.map(m => { const l = rows.filter(r => r.a === m || r.b === m); return [m, { n: l.length, w: l.reduce((s, r) => s + (r.p === 0 ? .5 : +(winner(r) === m)), 0) }] }));
  const table = (head, rows) => `<div class="scroll"><table><thead><tr>${head.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(c => `<tr>${c.map(x => `<td>${esc(x)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  const asTable = (head, rows) => `<details class="tbl"><summary>Show as a table</summary>${table(head, rows)}</details>`;
  const panel = (title, note, body, wide) => `<section class="panel${wide ? ' wide' : ''}"><h2>${title}</h2>${note ? `<p class="mut small">${note}</p>` : ''}${body}</section>`;
  const legend = () => `<p class="legend">${models.map(m => `<span>${dot(m)}${label(m)}</span>`).join('')}</p>`;

  // Two models: one bar split between them. More: a dot for each on a 0 to 100% line, one line per model.
  function share(rows) {
    const t = tally(rows), n = rows.length, had = models.filter(m => t[m].n);
    if (!n) return '<span class="mut small">No answers</span>';
    if (had.length === 2) { const [x, y] = had, s = t[x].w / t[x].n; return `<div class="split" ${tip(`${key.names[x]} ${pct(s)}, ${key.names[y]} ${pct(1 - s)}, from ${many(n, 'answer')}. Ties count as half each.`)}><b>${pct(s)}</b><div>${s > 0 ? `<i style="${hue(x)};flex:${s}"></i>` : ''}${s < 1 ? `<i style="${hue(y)};flex:${1 - s}"></i>` : ''}</div><b>${pct(1 - s)}</b></div>` }
    return models.filter(m => t[m].n).map(m => `<div class="track" ${tip(`${key.names[m]} preferred ${pct(t[m].w / t[m].n)} of ${many(t[m].n, 'answer')}`)}><u style="${hue(m)};left:${100 * t[m].w / t[m].n}%"></u></div>`).join('');
  }
  const shareRows = list => `<div class="rows">${list.map(([name, rows, attr]) => `<div class="srow"><span>${attr ? `<button class="text" ${attr}>${name}</button>` : name}</span><div>${share(rows)}</div><small>${rows.length}</small></div>`).join('')}</div>`;
  // Bars grouped by label, one bar for each model, on a common scale.
  function bars(list, show) {
    const max = Math.max(...list.flatMap(r => models.map(m => r.hi?.[m] ?? r.v[m] ?? 0)), 1e-9);
    return `<div class="rows">${list.map(r => `<div class="brow"><span>${r.name}</span><div>${models.filter(m => r.v[m] != null).map(m => `<div class="bar" ${tip(`${key.names[m]}: ${show(r.v[m])}${r.lo ? `, 95% interval ${show(r.lo[m])} to ${show(r.hi[m])}` : ''}`)}><div><i style="${hue(m)};width:${100 * r.v[m] / max}%"></i>${r.lo ? `<s style="left:${100 * r.lo[m] / max}%;width:${100 * (r.hi[m] - r.lo[m]) / max}%"></s>` : ''}</div><b>${show(r.v[m])}</b></div>`).join('')}</div></div>`).join('')}</div>`;
  }

  const groupsOf = rows => { const v = [...new Set(rows.map(r => r.voice))].sort(), c = [...new Set(rows.map(r => r.cat))]; return [...v.map(k => [`${cap(esc(k))} voice`, rows.filter(r => r.voice === k)]), ...c.map(k => [cap(esc(k)), rows.filter(r => r.cat === k)])] };
  const figure = (v, l, t, extra = '') => `<div><span>${l}</span><b>${v}</b>${extra}${t ? `<small>${t}</small>` : ''}</div>`;
  const meter = (n, max, what) => `<div class="meter" role="img" aria-label="${esc(what)}"><i style="width:${Math.min(100, 100 * n / max)}%"></i></div>`;
  const setSize = (n = tasks()[0].from) => (D().sets[n] || D().sets[0]).length;
  function figures(rows, all) {
    const rep = all.filter(a => a.type === 'repeat'), agree = rep.filter(a => a.same).length, side = rows.filter(r => r.p), a = side.filter(r => r.p < 0).length, t = med(rows.map(r => r.ms).filter(Boolean)), done = R.people.filter(p => p.done).length;
    return `<div class="figs">${S.who ? '' : figure(G.enough ? G.listeners : `${G.listeners}<em> of ${MIN_LISTENERS}</em>`, 'Listeners counted', G.enough ? `Enough, ${MIN_LISTENERS} are needed` : 'Needed for a verdict', meter(G.listeners, MIN_LISTENERS, `${G.listeners} of ${MIN_LISTENERS} listeners`))}${figure(rows.length, 'Comparisons', `${rows.filter(r => !r.p).length} said no difference`)}${figure(`${done}<em> of ${R.people.length}</em>`, 'Sets finished', `${setSize()} pairs in a set`)}${figure(rep.length ? pct(agree / rep.length) : '–', 'Same answer on repeats', rep.length ? `${agree} of ${rep.length}` : 'Two repeats in each full set')}${figure(side.length ? pct(a / side.length) : '–', 'Chose side A', 'Should sit near 50%')}${figure(t ? Math.round(t / 1000) + ' s' : '–', 'Typical time per pair', '')}</div>`;
  }
  // What the person running the test should know or do next. Always about the whole group, whatever is filtered.
  function advice() {
    const all = analyse(counted, key, { reps: 0 }), u = all.used, list = [], add = (level, text) => list.push([level, text]), need = MIN_LISTENERS - all.listeners;
    if (several()) for (const { t, r } of byTask) r.listeners < MIN_LISTENERS ? add('todo', `${titleHtml(t)} has ${r.listeners} of the ${MIN_LISTENERS} listeners it needs.`) : add('good', `${titleHtml(t)} has ${many(r.listeners, 'listener')}, enough for a verdict.`);
    else if (need > 0) add('todo', `Invite ${many(need, 'more listener')} who are native or fluent. A verdict needs ${MIN_LISTENERS}.`);
    else add('good', `${many(all.listeners, 'listener')} counted, enough for a verdict.`);
    if (u.open) add('todo', `${many(u.open, 'set')} stopped before the first hidden check, so ${u.open === 1 ? 'it does' : 'they do'} not count yet. Ask ${u.open === 1 ? 'that listener' : 'those listeners'} to carry on.`);
    if (u.failed) add('warn', `${many(u.failed, 'set')} failed a hidden check and ${u.failed === 1 ? 'is' : 'are'} left out. If this keeps happening, ask about their headphones.`);
    const side = all.rows.filter(r => r.p), a = side.filter(r => r.p < 0).length / side.length;
    if (side.length >= 30 && Math.abs(a - .5) > 1 / Math.sqrt(side.length)) add('warn', `Side ${a > .5 ? 'A' : 'B'} was chosen ${pct(Math.max(a, 1 - a))} of the time, more than chance explains. Sides are shuffled, so this adds noise rather than favouring a model.`);
    if (u.repeats >= 10 && u.repeatSame / u.repeats < .6) add('warn', `Only ${pct(u.repeatSame / u.repeats)} of repeated pairs got the same answer. The models may be hard to tell apart.`);
    const heard = new Set(all.rows.map(r => r.sentence)), items = Object.keys(key.current).filter(i => D().texts[i]), gaps = items.filter(i => !heard.has(i)).length;
    if (gaps) add('todo', `${gaps} of ${items.length} sentences have no counted answer yet. More sets will fill them.`);
    if (all.unknown) add('warn', `${many(all.unknown, 'clip')} missing from the answer key.`);
    const mark = { good: ['✓', 'Good'], todo: ['→', 'To do'], warn: ['!', 'Check'] };
    return `<ul class="advice">${list.map(([l, t]) => `<li class="${l}"><b>${mark[l][0]} ${mark[l][1]}</b><span>${t}</span></li>`).join('')}</ul><p><button id="invite">Copy an invitation to send</button></p>`;
  }
  // One line for each task. Every task is judged alone, with intervals widened for the number of tasks.
  const taskTable = () => `<div>${byTask.map(({ t, r }) => {
    const p = r.pairs.length === 1 ? r.pairs[0] : null, win = p?.clear ? `${dot(p.a)}${label(p.a)} sounds more natural` : r.pairs.length > 1 && r.best ? `${dot(r.ranking[0].id)}${label(r.ranking[0].id)} sounds the most natural` : r.enough ? 'No clear winner' : `${r.listeners} of ${MIN_LISTENERS} listeners`;
    return `<div class="trow"><div><b>${titleHtml(t)}</b><small>${many(r.rows.length, 'comparison')}. ${r.used.finished} of ${many(r.people.length, 'set')} finished</small></div><div>${share(r.rows)}</div><div class="state ${p?.clear || r.best ? 'yes' : ''}">${win}${p?.ci ? `<small>${label(p.a)} preferred ${pct(p.p)}, interval ${pct(p.ci[0])} to ${pct(p.ci[1])}</small>` : ''}</div><button data-task="${esc(t.id)}">See results</button></div>` }).join('')}</div>`;
  // Models can only be ranked together when comparisons link them all, directly or through others.
  function linked() {
    const ids = R.ranking.map(x => x.id), seen = new Set(ids.slice(0, 1));
    for (let grew = true; grew;) { grew = false; for (const p of R.pairs) if (p.n && seen.has(p.a) !== seen.has(p.b)) { seen.add(p.a).add(p.b); grew = true } }
    return seen.size === ids.length;
  }
  // Choosing the tasks. Nothing changes for listeners until the file is on GitHub.
  const alike = (t, l) => { const m = modelsIn(t); return m.length === l.length && l.every(x => m.includes(x)) };
  // Everything that can be ticked: each pair of models, and any current task that mixes more than two.
  function choices() {
    const all = Object.keys(key.names).filter(m => m !== '!' && Object.values(key.current).some(c => c[m]));
    return [...all.flatMap((a, i) => all.slice(i + 1).map(b => [a, b])), ...tasks().map(modelsIn).filter(m => m.length > 2)];
  }
  // Ticking a current task again brings back the same task, with its answers.
  const tick = (l, on) => { S.plan = S.plan.filter(t => !alike(t, l)); if (on) { const now = tasks().filter(t => alike(t, l)); S.plan.push(...(now.length ? now.map(t => ({ ...t })) : [{ models: l }])) } };
  function planner() {
    S.plan ||= tasks().map(t => ({ ...t }));
    const list = choices(), on = list.map(l => S.plan.some(t => alike(t, l))), n = S.plan.length;
    const changed = S.plan.some(t => t.models) || S.plan.length !== tasks().length, repo = location.hostname.endsWith('.github.io') ? `https://github.com/${location.hostname.split('.')[0]}/${location.pathname.split('/')[1]}/upload/main/data` : '';
    return `<div class="ticks">${list.map((l, i) => `<label><input type="checkbox" data-pair="${i}" ${on[i] ? 'checked' : ''}><span>${titleHtml({ models: l })}${tasks().some(t => alike(t, l)) ? '<small>running now</small>' : ''}</span></label>`).join('')}</div>
      <p class="row add"><b>${many(n, 'task')} ticked</b>${n ? `<span class="mut">about ${n * 12 < 90 ? `${n * 12} minutes` : `${+(n / 5).toFixed(1)} hours`} for each person</span>` : ''}${list.length > 1 ? `<button id="tickAll" ${on.every(Boolean) ? 'disabled' : ''}>Tick all</button><button id="tickNone" ${n ? '' : 'disabled'}>Untick all</button>` : ''}</p>
      <p class="small" role="status" id="planNote">${esc(S.note)}</p>
      <p class="row"><button class="go" id="makeTasks" ${changed && S.plan.length ? '' : 'disabled'}>Download the new test</button>${changed ? '<button class="text" id="undoPlan">Undo changes</button>' : ''}</p>
      <p class="mut small">This saves a file called trials.json. To put it online, ${repo ? `<a href="${esc(repo)}" target="_blank" rel="noopener">open the data folder on GitHub</a>` : 'open the data folder of your repository on GitHub'}, drop the file there and choose Commit changes. Listeners see the new tasks about a minute later. Unticking a task hides it from listeners and keeps its answers.</p>`;
  }
  async function makeTasks() {
    const say = t => { S.note = t; draw() };
    try {
      const now = await (await fetch('data/trials.json', { cache: 'no-store' })).json();
      if (now.sets.length !== D().sets.length || JSON.stringify(now.tasks) !== JSON.stringify(D().tasks)) return say('The test has changed since this page was opened. Reload, then choose the tasks again.');
      const { pack, from, ...rest } = now, sets = [...now.sets];
      const list = S.plan.map(t => { if (!t.models) return { id: t.id, from: t.from, to: t.to }; const start = sets.length; sets.push(...makeSets(key, t.models, now.texts)); return { id: 's' + start, from: start, to: sets.length } });
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ ...rest, sets, tasks: list })], { type: 'application/json' })); a.download = 'trials.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      say(`Saved a test with ${many(list.length, 'task')}. The file must keep the name trials.json.`);
    } catch (e) { say(e.message) }
  }
  // Sets started on each day, from the first to the latest, at most the last 30 days.
  function activity() {
    const day = d => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12), when = R.people.map(p => new Date(p.started)).filter(d => !isNaN(d) && d <= Date.now() + 864e5).map(day);
    if (!when.length) return empty('No dates recorded.');
    const last = new Date(Math.max(...when)), first = new Date(Math.max(Math.min(...when), last - 29 * 864e5)), days = [];
    for (let d = day(first); d <= last; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, 12)) days.push([d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }), when.filter(w => +w === +d).length]);
    const max = Math.max(...days.map(d => d[1]));
    return `<div class="chart" style="max-width:${Math.max(days.length * 38, 120)}px"><small class="mut">Busiest day: ${max}</small><div class="days">${days.map(([d, n]) => `<div ${tip(`${d}: ${many(n, 'set')} started`)}><i style="height:${100 * n / max}%"></i></div>`).join('')}</div><div class="ends small mut"><span>${days[0][0]}</span>${days.length > 1 ? `<span>${days.at(-1)[0]}</span>` : ''}</div></div>` + asTable(['Day', 'Sets started'], days);
  }
  function split5(p) { // answers for one pair of models, from "x much better" to "y much better"
    const rows = R.rows.filter(r => (r.a === p.a && r.b === p.b) || (r.a === p.b && r.b === p.a)), n = [0, 0, 0, 0, 0];
    rows.forEach(r => n[(r.a === p.a ? r.p : -r.p) + 2]++);
    const names = [`${key.names[p.a]} much better`, `${key.names[p.a]} slightly better`, 'No difference', `${key.names[p.b]} slightly better`, `${key.names[p.b]} much better`], col = [hue(p.a), hue(p.a), '--c:var(--none)', hue(p.b), hue(p.b)];
    if (!rows.length) return '';
    return `<div class="five" role="img" aria-label="${esc(names.map((x, i) => `${x}: ${n[i]}`).join(', '))}">${n.map((k, i) => k ? `<i class="${i % 2 ? 'slight' : ''}" style="${col[i]};flex:${k}" ${tip(`${names[i]}: ${k} of ${rows.length}`)}></i>` : '').join('')}</div>
      <div class="fkey">${names.map((x, i) => `<span><i class="${i % 2 ? 'slight' : ''}" style="${col[i]}"></i>${esc(x)}<b>${n[i]}</b></span>`).join('')}</div>`;
  }

  const V = {
    overview() {
      if (!R.rows.length) return everybody.people.length ? figures(R.rows, R.all) + `<div class="grid">${panel('What to do next', '', advice(), true)}</div>` + empty('No comparisons match these filters.') : empty( 'No answers yet. Share the page with Amharic speakers and they will appear here.');
      const clearer = R.rows.map(r => { const c = key.current[r.sentence], x = asr.clips[c?.[r.a]], y = asr.clips[c?.[r.b]]; return x && y && r.p ? Math.sign(x.w[0] - y.w[0]) * Math.sign(r.p) : 0 }).filter(Boolean), clear = clearer.filter(x => x > 0).length;
      return figures(R.rows, R.all) + `<div class="grid">` +
        (several() && !S.task && !S.who ? panel('Results by task', 'Each task is judged on its own. Intervals are widened for the number of tasks.', taskTable(), true) : '') +
        (!linked() ? '' : panel('How often each model is preferred', `Chance of being chosen over another model. The dashed line is an even match.${R.enough ? ' The band is the 95% interval.' : ''}`, R.ranking.map(x => `<div class="rank"><b>${dot(x.id)}${label(x.id)}</b><output>${pct(x.share)}</output><div class="track" ${tip(`${key.names[x.id]}: ${pct(x.share)}${x.ci ? `, 95% interval ${pct(x.ci[0])} to ${pct(x.ci[1])}` : ''}`)}>${x.ci ? `<i style="${hue(x.id)};left:${100 * x.ci[0]}%;width:${100 * (x.ci[1] - x.ci[0])}%"></i>` : ''}<u style="${hue(x.id)};left:${100 * x.share}%"></u></div></div>`).join(''))) +
        panel('How strong the preference is', 'Every answer, from one end of the scale to the other.', R.pairs.map(split5).join('')) +
        (S.who ? '' : panel('What to do next', '', advice(), true)) +
        panel('Where each model wins', 'Share of comparisons won, with ties as half. The number on the right is how many answers each row has. Rows with few answers can swing a lot.', legend() + shareRows(groupsOf(R.rows)) + asTable(['', ...models.map(m => key.names[m]), 'Answers'], groupsOf(R.rows).map(([n, l]) => { const t = tally(l); return [n, ...models.map(m => t[m].n ? pct(t[m].w / t[m].n) : ''), l.length] })), true) +
        (clearer.length ? panel('Do clearer clips win?', '', `<p class="big">${pct(clear / clearer.length)}</p><p>of the time, listeners preferred the clip with fewer word errors, in the ${many(clearer.length, 'comparison')} where the two clips differed. Near 50% would mean that word errors say little about what people prefer.</p>`, true) : '') +
        panel('Head to head', '', table(['Pair', 'First preferred', '95% interval, widened', 'Answers', 'Verdict'], R.pairs.filter(p => p.n).map(p => [`${p.x} over ${p.y}`, pct(p.p), p.ci ? `${pct(p.ci[0])} to ${pct(p.ci[1])}` : `Needs ${MIN_LISTENERS} listeners`, p.n, p.clear ? 'Better' : 'Not settled'])), true) + '</div>';
    },

    tasks() {
      return '<div class="grid">' + panel('Results by task', 'Every listener does one set of each task. They see only "Task 1", "Task 2" and so on, each person in an order of their own.', taskTable(), true) + panel('Choose the tasks', 'Tick the pairs of models you want compared. Each tick is one task, and the same people can do all of them.', planner(), true) + '</div>';
    },

    listeners() {
      if (S.who) return person();
      const by = Object.groupBy(everybody.people, p => p.who), n = Object.keys(by).length, off = gone();
      if (!n) return empty('Nobody has started yet.');
      return `<div class="grid">` + panel('Everyone who has listened', 'Untick anyone whose answers you do not want, such as your own trial runs. They leave every result and export, but nothing is deleted and you can tick them again. Choose a name to see that person alone.', `<p class="row pick"><b>${n - off} of ${n} included</b><button data-all="in" ${off ? '' : 'disabled'}>Include everyone</button><button data-all="out" ${off === n ? 'disabled' : ''}>Untick everyone</button></p>` + legend() + `<div class="ppl">${Object.entries(by).map(([who, sets]) => {
        const all = everybody.all.filter(a => a.listener === who), rows = all.filter(a => a.type === 'pair'), rep = all.filter(a => a.type === 'repeat'), checks = sets.reduce((n, s) => n + s.checks, 0), t = med(rows.map(r => r.ms).filter(Boolean));
        return `<div class="prow ${out.has(who) ? 'off' : ''}"><input type="checkbox" data-in="${esc(who)}" ${out.has(who) ? '' : 'checked'} aria-label="Include ${esc(sets[0].name || 'No name')} in the results"><div><button class="text name" data-who="${esc(who)}">${esc(sets[0].name || 'No name')}</button><small>${esc(cap(sets[0].level))}, ${esc(sets[0].gear || 'device not given')}</small></div><div>${progress(sets)}</div><div>${share(rows)}</div><small>${t ? `${Math.round(t / 1000)} s a pair<br>` : ''}${checks ? `${sets.every(s => s.passed) ? 'Passed' : 'Failed one of'} ${many(checks, 'hidden check')}` : 'No hidden check yet'}${rep.length ? `, repeats ${rep.filter(a => a.same).length} of ${rep.length}` : ''}</small><span class="state ${!out.has(who) && sets.some(s => s.why === 'kept') ? 'yes' : ''}">${out.has(who) ? 'Left out by you' : [...new Set(sets.map(s => WHY[s.why]))].join(', ')}</span></div>` }).join('')}</div>`, true) + panel('Sets started each day', '', activity(), true) + '</div>';
    },

    clarity() {
      const w = wordErrors(asr, key, i => (!S.voice || key.voices[i] === S.voice) && (!S.cat || key.cats[i] === S.cat));
      if (!w.length) return empty('No transcripts match these filters.');
      const by = f => Object.fromEntries(w.map(x => [x.id, f(x)])), kinds = Object.keys(w[0].kinds), gap = w.filter(x => x.gap);
      const left = models.filter(m => !w.some(x => x.id === m));
      return `<p class="mut lead">${left.length ? `No transcripts yet for ${left.map(label).join(', ')}. ` : ''}Each clip was transcribed by ${esc(asr.model)} and compared with its sentence. This shows how clearly a model speaks, not how natural it sounds, and it includes the recogniser's own mistakes. It does not depend on listeners.</p><div class="grid">` +
        panel('Word error rate', 'Lower is better. The thin line is the 95% interval.', bars([{ name: 'Words', v: by(x => x.wer), lo: by(x => x.ci[0]), hi: by(x => x.ci[1]) }, { name: 'Letters', v: by(x => x.cer) }], one) + legend() + gap.map(x => `<p>${label(x.id)} makes ${(100 * x.gap.by).toFixed(1)} more errors per 100 words than ${label(w[0].id)} (95% interval ${(100 * x.gap.ci[0]).toFixed(1)} to ${(100 * x.gap.ci[1]).toFixed(1)}).</p>`).join('')) +
        panel('What goes wrong', 'Errors per 100 words of the sentences.', bars([['s', 'Heard differently'], ['i', 'Added'], ['d', 'Not heard']].map(([k, name]) => ({ name, v: by(x => x.types[k] / x.words) })), x => (100 * x).toFixed(1)) + legend()) +
        panel('By voice and kind of sentence', 'Word error rate.', bars([...Object.keys(w[0].voices).map(v => ({ name: `${cap(esc(v))} voice`, v: by(x => x.voices[v]) })), ...kinds.map(k => ({ name: cap(esc(k)), v: by(x => x.kinds[k]) }))], one) + legend() + asTable(['Model', 'Words', 'Letters', 'Added', ...kinds.map(cap)], w.map(x => [x.name, one(x.wer), one(x.cer), x.types.i, ...kinds.map(k => one(x.kinds[k]))])), true) +
        w.map(x => panel(`Words added by ${label(x.id)}`, 'Heard by the recogniser but not in the sentence.', x.extra.length ? `<p class="extra">${x.extra.slice(0, 14).map(([t, n]) => `<span><b class="t">${esc(t)}</b>${n > 1 ? ` ${n} times` : ''}</span>`).join('')}</p>` : empty('None.'))).join('') + '</div>';
    },

    audio() {
      return `<div class="row tools"><input type="text" id="sQ" placeholder="Search Amharic or English" aria-label="Search sentences" value="${esc(S.q)}"><select id="sSort" aria-label="Order">${[['', 'In test order'], ['wer', 'Most word errors first'], ['gap', 'Biggest difference in word errors'], ['n', 'Most answers first'], ['fb', 'Most feedback first']].map(([v, t]) => `<option value="${v}" ${S.sort === v ? 'selected' : ''}>${t}</option>`).join('')}</select></div>${legend()}<div id="clips">${clipList()}</div>`;
    },

    feedback() {
      const f = notes(), heard = tally(R.rows), ticks = Object.keys(FAULTS).map(k => ({ name: FAULTS[k], v: Object.fromEntries(models.map(m => [m, heard[m].n ? f.filter(x => x.sys === m && x.faults.includes(k)).length / heard[m].n : null])) })), w = f.filter(x => x.note);
      return '<div class="grid">' + panel('Faults ticked', 'Share of each model\'s clips where a listener ticked the fault.', f.some(x => x.faults.length) ? bars(ticks, pct) + legend() : empty('No faults ticked yet.')) +
        panel('Written comments', '', w.map(x => `<blockquote><p>${esc(x.note)}</p><div class="cite"><button data-c="${esc(x.clip)}" data-i="${esc(x.item)}">Play</button><span class="small mut">${esc(x.name || 'No name')} on ${dot(x.sys)}${label(x.sys)}, ${esc(key.voices[x.item])}<br><span class="t">${esc(D().texts[x.item] || x.item)}</span></span></div></blockquote>`).join('') || empty('Nothing written yet.')) + '</div>';
    },

    about() {
      const u = G.used;
      return `<div class="grid">` + panel('Which answers count', '', `<p>${many(G.people.length, 'set')} started, ${u.finished} finished. ${u.kept} counted, ${u.open} not at a hidden check yet, ${u.failed} failed a hidden check, ${u.notFluent} from listeners who are not fluent, ${u.after} started after the models were known.${gone() ? ` ${many(gone(), 'listener')} left out by you, not included in these numbers.` : ''}${G.unknown ? ` ${G.unknown} clips are missing from the answer key.` : ''}</p>
        <p>Answers count if the listener is native or fluent and preferred the clean clip in every hidden check so far, where one clip is deliberately broken. Each set has two, and one must have been reached. A set stopped early counts on the same terms (added on 27 December 2026, when one answer had come in). Two pairs in a full set come back with sides swapped, and are not counted twice.</p>`) +
        panel('How the numbers are made', '', `<p>The ranking is a Bradley-Terry model with ties as half a win. Intervals resample whole listeners and need at least ${MIN_LISTENERS}. One model is called better only when its interval, widened for the number of pairs, stays above 50%.</p><p>For word errors, digits are written out as words on both sides, punctuation is dropped and letters that sound the same share one spelling. Those intervals resample sentences.</p>`) +
        panel('Add a model', '', `<p>On your computer, in this project's folder:</p><ol class="steps"><li><code>uv run tools/build.py --list</code> writes the sentences to synthesise and the file names to use.</li><li>Put the clips in <code>models/Model name/</code>, one folder for each model.</li><li><code>uv run tools/build.py</code> makes the new sets. The first time, it asks for the build key.</li><li>Commit and push.</li></ol><p>Answers so far are kept. The build key opens the answer key, so do not share it.</p><p><button id="buildKey">Copy build key</button></p>`, true) +
        panel('Add answers sent as a code', 'Listeners whose answers cannot be saved here get a code to send you. Paste one per line.', `<textarea id="paste" aria-label="Answer codes"></textarea><p class="row"><button id="add">Add answers</button><span id="addMsg" class="small" role="status"></span></p>`, true) + '</div>';
    },
  };

  const notes = () => R.rows.flatMap(r => [[r.a, r.na, r.ta, r.ca], [r.b, r.nb, r.tb, r.cb]].map(([sys, note, faults, clip]) => ({ item: r.sentence, sys, note, faults, clip, name: r.name }))).filter(f => f.note || f.faults.length);
  const said = p => p.map(([o, a, b]) => o === '=' ? esc(a) : o === 's' ? `<ins ${tip(`Expected ${a}`)}>${esc(b)}</ins>` : o === 'i' ? `<ins ${tip('Added')}>${esc(a)}</ins>` : `<s ${tip('Not heard')}>${esc(a)}</s>`).join(' ');
  const clipBox = (m, c, item, line, extra = '') => { const a = asr.clips[c]; return `<div class="clip"><button data-c="${esc(c)}" data-i="${esc(item)}" aria-label="Play ${label(m)}">Play</button><div><p><b>${dot(m)}${label(m)}</b> <span class="small mut">${line}${a ? `${line ? ', ' : ''}${many(a.w[0], 'word error')} in ${a.w[1]}` : ''}</span></p>${a ? `<p class="hyp" lang="am">${said(a.path)}</p>` : ''}${extra}</div></div>` };
  const head = item => { const ref = asr.refs[base(item)]; return `<p>${esc(D().en[item])}</p>${ref && ref !== D().texts[item] ? `<p class="mut small">Read out as: <span class="t">${esc(ref)}</span></p>` : ''}` };

  function clipList() {
    const f = notes(), q = S.q.trim().toLowerCase(), err = (item, m) => { const a = asr.clips[key.current[item][m]]; return a ? a.w[0] / a.w[1] : 0 };
    const rows = Object.keys(key.current).filter(i => D().texts[i] && (!S.voice || key.voices[i] === S.voice) && (!S.cat || key.cats[i] === S.cat) && (!q || (D().texts[i] + ' ' + D().en[i]).toLowerCase().includes(q))).map(item => { const e = models.filter(m => key.current[item][m]).map(m => err(item, m)); return { item, votes: R.rows.filter(r => r.sentence === item), fb: f.filter(x => x.item === item), wer: Math.max(...e), gap: Math.max(...e) - Math.min(...e) } });
    const rank = { wer: r => r.wer, gap: r => r.gap, n: r => r.votes.length, fb: r => r.fb.length }[S.sort]; if (rank) rows.sort((x, y) => rank(y) - rank(x));
    return `<p class="mut small">${many(rows.length, 'row')}, one for each sentence in each voice. Open a sentence to see what the recogniser heard and what listeners said. Underlined words were heard differently or added. Struck words were not heard.</p>` + rows.map(r => {
      const have = models.filter(m => key.current[r.item][m]);
      return `<div class="item"><details><summary><span><span class="t">${esc(D().texts[r.item])}</span><small>${cap(esc(key.voices[r.item]))}, ${esc(key.cats[r.item])}${r.fb.length ? `. ${many(r.fb.length, 'comment')}` : ''}</small></span></summary><div class="body">${head(r.item)}${Object.entries(key.current[r.item]).map(([m, c]) => { const t = tally(r.votes)[m]; return clipBox(m, c, r.item, t?.n ? `Preferred ${+t.w.toFixed(1)} of ${t.n}` : '', r.fb.filter(x => x.sys === m).map(x => `<p class="small">${esc(x.name || 'No name')}: ${esc([...x.faults.map(k => FAULTS[k] || k), x.note].filter(Boolean).join('. '))}</p>`).join('')) }).join('')}</div></details>
        <div class="plays">${have.map(m => `<div><button data-c="${esc(key.current[r.item][m])}" data-i="${esc(r.item)}" aria-label="Play ${label(m)}">Play</button><span>${dot(m)}${label(m)}<small>${asr.clips[key.current[r.item][m]] ? `${pct(err(r.item, m))} word errors` : ''}</small></span></div>`).join('')}<div class="mini">${r.votes.length ? share(r.votes) : '<small>No answers yet</small>'}</div></div></div>`;
    }).join('');
  }
  // Which model, voice and sentence is behind every file in audio/. Only made here, after the dashboard is unlocked.
  function clipTable() {
    const now = new Set(Object.values(key.current).flatMap(Object.values));
    return [['file', 'model', 'in_ranking', 'voice', 'kind', 'word_errors', 'words', 'sentence_id', 'sentence', 'english'], Object.entries(key.clips).map(([c, [m, i]]) => [`audio/${c}.mp3`, m === '!' ? 'deliberately broken' : key.names[m] || m, now.has(c) ? 'yes' : 'no', key.voices[i], key.cats[i], asr.clips[c]?.w[0] ?? '', asr.clips[c]?.w[1] ?? '', i, D().texts[i], D().en[i]]).sort((x, y) => (x[7] + x[1] < y[7] + y[1] ? -1 : 1))];
  }
  function nowPlaying(c) {
    $('player').hidden = !c; if (!c) return;
    const [m, i] = key.clips[c] || [];
    $('plName').innerHTML = `${m === '!' ? 'Deliberately broken clip' : dot(m) + label(m)}, ${esc(key.voices[i])}. <span class="t">${esc(D().texts[i] || i)}</span>`;
  }

  // How far one person is. With several tasks: each task, begun or not, and all of them together.
  function progress(sets) {
    const line = (n, max, name) => `<div class="prog" ${tip(`${name ? name + ': ' : ''}${n} of ${max} pairs`)}>${meter(n, max, `${name} ${n} of ${max} pairs`)}<small>${n}/${max}</small></div>`;
    if (!several()) return sets.map(s => line(s.answers, setSize(s.set ?? undefined), '')).join('');
    const l = tasks().map(t => { const own = sets.filter(s => idOf(s.set) === t.id); return [Math.max(0, ...own.map(s => s.answers)), setSize(t.from), title(t)] }), old = sets.filter(s => idOf(s.set) === 'old'), n = l.reduce((x, y) => x + y[0], 0), max = l.reduce((x, y) => x + y[1], 0);
    return `<small>${n} of ${max} pairs in all, ${pct(n / max)}</small>` + l.map(x => line(...x)).join('') + (old.length ? `<small>and ${old.reduce((x, s) => x + s.answers, 0)} in earlier sets</small>` : '');
  }

  // One listener: every answer in the order it was given, hidden checks and repeats included.
  function person() {
    const all = R.all, sets = R.people, what = a => a.type === 'check' ? `Hidden check, ${a.ok ? 'passed' : 'failed'}` : a.p === 0 ? 'No difference' : `${key.names[winner(a)]} ${Math.abs(a.p) === 2 ? 'much' : 'slightly'} better`;
    return figures(R.rows, all) + '<div class="grid">' + panel('Every answer in order', 'Colour shows the model chosen, paler when only slightly better. Grey is no difference. A tick or cross is a hidden check. A ring is a repeated pair.', legend() + sets.map((s, k) => `<div class="strip">${all.filter(a => a.session === s.session).map(a => `<a href="#ans-${k}-${a.at}" data-go="ans-${k}-${a.at}" class="${a.type} ${Math.abs(a.p) === 1 ? 'slight' : ''}" style="${a.type === 'check' || !a.p ? '--c:var(--none)' : hue(winner(a))}" ${tip(`${a.at + 1}. ${what(a)}`)} aria-label="${esc(`Answer ${a.at + 1}: ${what(a)}`)}">${a.type === 'check' ? (a.ok ? '✓' : '✕') : ''}</a>`).join('')}</div>`).join(''), true) +
      (R.rows.length ? panel('What this person prefers', '', legend() + shareRows(groupsOf(R.rows)), true) : '') +
      panel('Answers in full', '', sets.map((s, k) => all.filter(a => a.session === s.session).map(a => `<details id="ans-${k}-${a.at}" class="ans"><summary><span><span class="t">${esc(D().texts[a.sentence] || a.sentence)}</span><small>${a.at + 1}. ${esc(what(a))}${a.type === 'repeat' ? `, repeat, ${a.same ? 'same answer as before' : 'different from before'}` : ''}${a.ms ? `, ${Math.round(a.ms / 1000)} s` : ''}${a.na || a.nb || a.ta.length || a.tb.length ? ', with feedback' : ''}</small></span></summary><div class="body">${head(a.sentence)}<p>Said: ${CHOICE[a.p + 2]}</p>${[['A', a.a, a.ca, a.ta, a.na], ['B', a.b, a.cb, a.tb, a.nb]].map(([side, m, c, t, n]) => m === '!' ? `<div class="clip"><button data-c="${esc(c)}" data-i="${esc(a.sentence)}">Play</button><div><p><b>Deliberately broken clip</b> <span class="small mut">${side}</span></p></div></div>` : clipBox(m, c, a.sentence, side, t.length || n ? `<p class="small">${esc([...t.map(x => FAULTS[x] || x), n].filter(Boolean).join('. '))}</p>` : '')).join('')}</div></details>`).join('')).join('') || empty('No answers yet.'), true) + '</div>';
  }

  function compute() {
    const only = r => (!S.voice || r.voice === S.voice) && (!S.cat || r.cat === S.cat);
    if (S.task && S.task !== 'old' && !tasks().some(t => t.id === S.task)) S.task = '';
    counted = docs.map(d => ({ ...d, sessions: Object.fromEntries(Object.entries(d.sessions || {}).filter(([, s]) => !out.has(whoIs(d, s)))) }));
    everybody = analyse(docs, key, { only, reps: 0 }); // for the list of listeners, unticked ones included
    chosen = inTask(counted, S.task);
    const tests = tasks().length;
    G = analyse(chosen, key, { only, tests });
    // Until something counts, open on everything rather than on an empty page.
    if (S.use === null) S.use = !G.rows.length && G.all.length ? 'all' : '';
    const everyone = analyse(chosen, key, { only, tests, everything: true });
    if (S.who && !everybody.people.some(p => p.who === S.who)) S.who = '';
    R = S.who ? analyse(inTask(docs, S.task), key, { only, everything: true, who: S.who }) : S.use ? everyone : G;
    models = [...new Set([...Object.keys(key.names).filter(m => Object.values(key.current).some(c => c[m])), ...R.rows.flatMap(r => [r.a, r.b])])];
  }
  function computeTasks() {
    const only = r => (!S.voice || r.voice === S.voice) && (!S.cat || r.cat === S.cat);
    byTask = tasks().map(t => ({ t, r: analyse(inTask(counted, t.id), key, { only, tests: tasks().length, everything: !!S.use }) }));
  }
  function heading() {
    const r = R.ranking, p = R.people;
    if (S.who) {
      const s = p[0], t = tally(R.rows), top = models.reduce((x, m) => t[m].w > t[x].w ? m : x), even = models.every(m => t[m].w === t[top].w);
      $('verdict').textContent = s.name || 'No name';
      return $('basis').textContent = `${cap(s.level)}, ${s.gear || 'device not given'}. ${many(p.reduce((n, x) => n + x.answers, 0), 'answer')} in ${many(p.length, 'set')}. ${R.rows.length ? even ? 'No preference so far.' : `Prefers ${key.names[top]}, ${+t[top].w.toFixed(1)} of ${t[top].n}.` : 'No comparisons match these filters.'} In the group result: ${out.has(S.who) ? 'left out by you' : [...new Set(p.map(x => WHY[x.why]))].join(', ').toLowerCase()}.`;
    }
    const part = [S.voice && `${S.voice} voice`, S.cat && `${S.cat} sentences`].filter(Boolean).join(', ');
    const won = byTask.filter(x => x.r.enough && x.r.best).length;
    if (several() && !S.task && r.length) $('verdict').textContent = S.use ? `Early look at ${tasks().length} tasks` : `${won} of ${tasks().length} tasks have a clear winner`;
    else $('verdict').textContent = !r.length ? (everybody.people.length ? 'No answers to show' : 'No answers yet') : S.use ? (r[0].share > .505 ? `Early look: ${r[0].name} is ahead` : 'Early look: an even match') : !R.enough ? `${r[0].name} is ahead, but it is too early to say` : R.best ? `${r[0].name} sounds the most natural` : 'No single winner yet';
    const off = gone();
    $('basis').textContent = (off ? `${many(off, 'listener')} left out by you. ` : '') + (S.use && r.length ? 'Includes answers that have not passed the checks, so do not report this. ' : '') + (S.task ? `Task: ${plain(S.task)}. ` : '') + (part ? `Showing ${part} only.` : r.length && !S.use && !R.enough ? `Intervals and a verdict appear at ${MIN_LISTENERS} listeners.` : '');
  }
  function draw() {
    stop(); compute(); computeTasks(); heading();
    const opt = (id, list, v) => $(id).innerHTML = list.map(([a, b]) => `<option value="${esc(a)}" ${a === v ? 'selected' : ''}>${esc(b)}</option>`).join('');
    opt('fTask', [['', 'All tasks'], ...tasks().map(t => [t.id, title(t)]), ...(docs.some(d => Object.values(d.sessions).some(s => idOf(s.set) === 'old')) ? [['old', 'Earlier sets']] : [])], S.task); $('fTask').hidden = $('fTask').options.length < 3;
    opt('fWho', [['', 'Everyone'], ...[...new Map(everybody.people.map(p => [p.who, (p.name || 'No name') + (out.has(p.who) ? ' (left out)' : '')]))]], S.who);
    opt('fUse', [['', 'Counted answers'], ['all', 'All answers']], S.who ? 'all' : S.use); $('fUse').disabled = !!S.who;
    opt('fVoice', [['', 'Both voices'], ['female', 'Female voice'], ['male', 'Male voice']], S.voice);
    opt('fKind', [['', 'All kinds'], ...[...new Set(Object.keys(key.current).map(i => key.cats[i]))].map(k => [k, cap(k)])], S.cat);
    $('fClear').hidden = !(S.task || S.who || S.voice || S.cat); $('filters').hidden = S.view === 'about';
    $('tabs').innerHTML = Object.entries(VIEWS).map(([v, t]) => `<button role="tab" id="tab-${v}" aria-selected="${v === S.view}" tabindex="${v === S.view ? 0 : -1}" data-view="${v}">${t}</button>`).join('');
    $('view').setAttribute('aria-labelledby', 'tab-' + S.view); $('view').innerHTML = V[S.view]();
  }
  function mount() {
    for (const [id, k] of [['fTask', 'task'], ['fWho', 'who'], ['fUse', 'use'], ['fVoice', 'voice'], ['fKind', 'cat']]) $(id).onchange = e => { S[k] = e.target.value; if (k === 'who' && S.who && ['clarity', 'about'].includes(S.view)) S.view = 'listeners'; draw() };
    $('fClear').onclick = () => { Object.assign(S, { task: '', who: '', use: null, voice: '', cat: '' }); draw() }; $('plStop').onclick = stop;
    $('tabs').onclick = e => { const v = e.target.dataset.view; if (v) { S.view = v; draw(); $('tab-' + v).focus({ preventScroll: true }) } };
    $('tabs').onkeydown = e => { const l = Object.keys(VIEWS), d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { S.view = l[(l.indexOf(S.view) + d + l.length) % l.length]; draw(); $('tab-' + S.view).focus() } };
    $('view').addEventListener('click', e => {
      const b = e.target.closest('[data-c]'), who = e.target.closest('[data-who]'), go = e.target.closest('[data-go]');
      if (b) { const was = playing() === b.dataset.c; play(b.dataset.c); if (!was) b.textContent = 'Stop'; return }
      if (who) { S.who = who.dataset.who; draw(); $('open').scrollIntoView() }
      if (go) { e.preventDefault(); const d = $(go.dataset.go); d.open = true; d.scrollIntoView({ block: 'center' }) }
    });
    $('view').addEventListener('input', e => { if (e.target.id === 'sQ') { S.q = e.target.value; stop(); $('clips').innerHTML = clipList() } });
    $('view').addEventListener('change', e => { if (e.target.id === 'sSort') { S.sort = e.target.value; stop(); $('clips').innerHTML = clipList() } });
    $('view').addEventListener('change', e => {
      const w = e.target.dataset.in; if (w === undefined) return;
      leaveOut([w], !e.target.checked); draw();
      [...$('view').querySelectorAll('[data-in]')].find(x => x.dataset.in === w)?.focus({ preventScroll: true });
    });
    $('view').addEventListener('click', e => { const a = e.target.dataset.all; if (a) { leaveOut(new Set(everybody.people.map(p => p.who)), a === 'out'); draw() } });
    $('view').addEventListener('click', e => {
      const d = e.target.dataset, id = e.target.id;
      if (d.task) { S.task = d.task; S.view = 'overview'; draw(); $('open').scrollIntoView() }
      else if (d.pair) { tick(choices()[d.pair], e.target.checked); S.note = ''; draw(); $('view').querySelector(`[data-pair="${d.pair}"]`).focus({ preventScroll: true }) }
      else if (id === 'tickAll' || id === 'tickNone') { for (const l of choices()) if (id === 'tickNone' || !S.plan.some(t => alike(t, l))) tick(l, id === 'tickAll'); S.note = ''; draw() }
      else if (id === 'undoPlan') { S.plan = null; S.note = ''; draw() }
      else if (id === 'makeTasks') makeTasks();
    });
    // One tooltip for every mark: pointer, keyboard focus and tap.
    const box = $('tip'), place = t => { const r = t.getBoundingClientRect(); box.textContent = t.dataset.tip; box.hidden = false; const w = box.offsetWidth, h = box.offsetHeight; box.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px'; box.style.top = (r.top > h + 14 ? r.top - h - 8 : r.bottom + 8) + 'px' };
    for (const ev of ['pointerover', 'focusin']) $('view').addEventListener(ev, e => { const t = e.target.closest?.('[data-tip]'); t ? place(t) : box.hidden = true });
    for (const ev of ['pointerleave', 'focusout']) $('view').addEventListener(ev, () => box.hidden = true); addEventListener('scroll', () => box.hidden = true, { passive: true });
    mounted = true;
  }
  return { show(d, k, a) { docs = d; key = k; asr = a; if (!mounted) mount(); draw() }, rows: () => R.rows.map(r => ({ ...r, task: plain(idOf(r.set)) })), clipTable, playing: nowPlaying };
}
