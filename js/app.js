{
const $ = id => document.getElementById(id), esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const OPTS = ['A much better', 'A slightly better', 'No difference', 'B slightly better', 'B much better'];
const MOS_OPTS = [[1, 'Very unnatural'], [2, 'Unnatural'], [3, 'Fair'], [4, 'Natural'], [5, 'Human-like']];
const FAULTS = { word: 'Wrong or missing word', number: 'Number read wrong', gemination: 'Wrong gemination', robotic: 'Robotic or flat', rhythm: 'Odd pauses or speed', noise: 'Noise or glitch' };
const COPY = {
  am: {
    title: 'Amharic Voice Test',
    nativeTitle: 'የአማርኛ ድምፅ ግምገማ',
    placeholder: 'e.g. dawit94 or selam_aa',
    mosQNative: 'ይህ ድምፅ ምን ያህል ተፈጥሯዊ እና እንደ እውነተኛ ሰው ይሰማል?',
    abQNative: 'የትኛው ድምፅ የበለጠ ተፈጥሯዊ እና እንደ እውነተኛ ሰው ይሰማል?',
  },
  om: {
    title: 'Afaan Oromo Voice Test',
    nativeTitle: 'Qorannoo Sagalee Afaan Oromoo',
    placeholder: 'e.g. caalaa01 or boontuu_9',
    mosQNative: 'Sagaleen kun hangam uumamaa fi akka nama dhugaa fakkaata?',
    abQNative: 'Sagalee kamtu caalaatti uumamaa fi akka nama dhugaa fakkaata?',
  },
};
const STORE = 'tts-blind-v2', pct = x => Math.round(100 * x) + '%';
let D, db = null, uid = null, editor = false, me = { lid: crypto.randomUUID(), sessions: {}, cur: null, name: '', revealed: [] };
try { me = { ...me, ...JSON.parse(localStorage.getItem(STORE) || '{}') } } catch {}
let away = false; // another tab has taken over, so this one must not write
const keep = () => { if (!away) try { localStorage.setItem(STORE, JSON.stringify(me)) } catch {} };
const show = id => { stop(); for (const s of ['intro', 'hub', 'mos', 'test', 'elsewhere', 'done', 'results']) $(s).hidden = s !== id; const work = id === 'mos' || id === 'test'; $('work').hidden = !work; $('foot').hidden = work || id === 'results';
  $('home').hidden = id === 'intro' || id === 'elsewhere'; if (!work) $('pos').textContent = $('saved').textContent = ''; scrollTo(0, 0) };
/* Light unless the listener chooses dark. The page head applies it before anything is drawn. */
const themed = t => { document.documentElement.dataset.theme = t; $('theme').innerHTML = t === 'dark' ? '☀<span>Light</span>' : '☾<span>Dark</span>'; $('theme').setAttribute('aria-label', `Switch to ${t === 'dark' ? 'light' : 'dark'} mode`) };
themed(document.documentElement.dataset.theme || 'light');
$('theme').onclick = () => { const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; themed(t); try { localStorage.setItem('tts-theme', t) } catch {} };

addEventListener('storage', e => { if (e.key !== STORE || away) return; away = true; if ($('results').hidden) show('elsewhere') });

/* Playback: a clip counts as heard only when it has played through without skipping */
const player = new Audio(), urls = {}; let on = null, raf = 0, loading = false;
const grab = (id, tries = 3) => fetch(`audio/${id}.mp3`).then(r => { if (!r.ok) throw Error(r.status); return r.blob() }).catch(e => { if (tries < 2) throw e; return new Promise(r => setTimeout(r, 700)).then(() => grab(id, tries - 1)) });
// The whole clip is fetched before it plays, so a slow connection cannot put gaps into the speech.
const load = id => urls[id] ||= grab(id).then(b => URL.createObjectURL(new Blob([b], { type: 'audio/mpeg' })), e => { delete urls[id]; throw e });
const isSide = s => s === 0 || s === 1, isMos = s => s === 'mos';
const status = (s, t) => { const el = isMos(s) ? $('one').firstElementChild : $('two').children[s]; if (el) el.querySelector('.st').textContent = t; };
function stop() {
  player.pause(); cancelAnimationFrame(raf); loading = false;
  if (isSide(on)) paintSide(on); else if (isMos(on)) paintMos();
  document.querySelectorAll('[data-c]').forEach(b => b.textContent = 'Play'); on = null; dash.playing(null);
}
function ring() {
  if (!isSide(on) && !isMos(on)) return;
  const host = isMos(on) ? $('one').firstElementChild : $('two').children[on];
  const c = host?.querySelector('.p');
  if (c && player.duration) c.style.strokeDashoffset = 100 - 100 * player.currentTime / player.duration;
  raf = requestAnimationFrame(ring);
}
async function play(side, id) {
  if (on === side && loading) return;
  if (on === side) {
    if (!isSide(side) && !isMos(side)) return stop();
    if (player.paused) { player.play(); ring() } else player.pause();
    status(side, player.paused ? 'Paused. Tap to continue' : 'Playing');
    return isMos(side) ? mosReady() : ready();
  }
  stop(); on = side; loading = true;
  if (isSide(side)) { $('two').children[side].classList.add('on'); status(side, 'Loading'); ready() }
  else if (isMos(side)) { $('one').firstElementChild.classList.add('on'); status(side, 'Loading'); mosReady() }
  try {
    const url = await load(id); if (on !== side) return;
    loading = false; player.src = url; await player.play();
    if (isSide(side)) { status(side, 'Playing'); ring(); ready() }
    else if (isMos(side)) { status(side, 'Playing'); ring(); mosReady() }
    else if (side !== 'volume') dash.playing(side);
  } catch (e) {
    if (on !== side || e.name === 'AbortError') return;
    stop(); const m = 'That clip did not load. Tap again.';
    if (isSide(side)) { status(side, m); ready() }
    else if (isMos(side)) { status(side, m); mosReady() }
    else if (side === 'volume') { $('need').hidden = false; $('need').textContent = m }
    else document.querySelectorAll('[data-c]').forEach(b => { if (b.dataset.c === side) b.textContent = 'Retry' });
  }
}
const hear = s => play(s, trial()[s + 1]);
player.onended = () => {
  const s = on;
  if (isMos(s)) { mdraft.heard++; keep(); stop(); mosReady(); return }
  if (!isSide(s)) return stop();
  draft.heard[s]++; keep(); stop(); ready();
  if (draft.heard[1 - s]) return;
  const now = me.cur.at; status(1 - s, 'Up next');
  setTimeout(() => { if (on === null && !$('test').hidden && me.cur?.at === now && !draft.heard[1 - s]) hear(1 - s) }, 700);
};
// Paused from outside the page, for example when headphones are unplugged.
player.onpause = () => {
  if ((isSide(on) || isMos(on)) && !loading && player.paused && !player.ended) {
    status(on, 'Paused. Tap to continue');
    isMos(on) ? mosReady() : ready();
  }
};
player.ontimeupdate = () => { if (player.duration) $('plBar').firstChild.style.width = 100 * player.currentTime / player.duration + '%' };

/* Tasks & MOS Part 1 */
const tasks = () => D.tasks?.length ? D.tasks : [{ id: 's' + (D.from || 0), from: D.from || 0, to: D.sets.length }];
const taskOf = set => tasks().find(t => set >= t.from && set < t.to);
const LANGS = { am: 'Amharic', om: 'Afaan Oromo', ti: 'Tigrinya', so: 'Somali', en: 'English' }, tongue = t => t?.lang || 'am', langs = () => [...new Set(tasks().map(tongue))];
const mine = () => tasks().filter(t => tongue(t) === me.lang), several = () => mine().length > 1;
const mosPool = (lang = me.lang) => D?.mos?.[lang] || [], hasMos = (lang = me.lang) => mosPool(lang).length > 0;
// Part 1 shows a sentence for every clip of a language or for none, so that a missing one cannot tell clips apart.
const mosSaid = (clip, lang) => mosPool(lang).every(m => m.text) ? mosPool(lang).find(m => m.clip === clip)?.text || '' : '';
const once = () => !!mine()[0]?.lang, listed = () => several() || once() || hasMos();
const size = t => D.sets[t.from].length, minutes = t => t.min || Math.max(1, Math.round(size(t) * 12 / 34)), sum = (l, f) => l.reduce((n, x) => n + f(x), 0);
const setLang = l => { if (me.lang !== l) { if (me.lang) me.lv = null; me.lang = l } };
const low = s => (s || '').trim().toLowerCase();
const allSessions = () => Object.entries({ ...stored, ...me.sessions, ...(me.cur ? { [me.cur.sid]: me.cur } : {}) }).map(([sid, s]) => ({ ...s, sid }));
// This person's set in an A/B task: a finished one if there is one, otherwise the one with the most answers.
const mineIn = t => allSessions().filter(s => s.type !== 'mos' && Array.isArray(s.ans) && low(s.name) === low(me.name) && s.set >= t.from && s.set < t.to && valid(s)).sort((x, y) => !!y.done - !!x.done || y.ans.length - x.ans.length)[0];
const mineMos = (lang = me.lang) => allSessions().filter(s => s.type === 'mos' && (s.lang || 'am') === lang && Array.isArray(s.ans) && low(s.name) === low(me.name) && valid(s)).sort((x, y) => !!y.done - !!x.done || y.ans.length - x.ans.length)[0];
const mix = s => { let h = 7; for (const c of s) h = Math.imul(h ^ c.codePointAt(0), 0x5bd1e995); h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; h = Math.imul(h, 0x297a2d39); return (h ^ h >>> 15) >>> 0 };
const myMosItems = (lang = me.lang) => [...mosPool(lang)].sort((a, b) => mix(low(me.name) + a.clip) - mix(low(me.name) + b.clip));
const myTasks = () => mine().map(t => ({ t, s: mineIn(t), size: size(t) })).sort((x, y) => !!y.s - !!x.s || (x.s ? (x.s.started || '').localeCompare(y.s.started || '') : mix(low(me.name) + x.t.id) - mix(low(me.name) + y.t.id)));
// The same neutral words for every comparison. What a part is about would hint at the answer we hope for.
const partNo = (idx, offset) => `Part ${offset + idx + 1}`;
const abTitle = (t, idx, total, offset) => `${partNo(idx, offset)} · Compare two voices`;
const mosTitle = () => 'Part 1 · Rate one voice', mosMin = lang => Math.max(1, Math.ceil(mosPool(lang).length / 4));
const mosDesc = lang => `${mosPool(lang).length} clips, about ${mosMin(lang)} minutes`;
const abDesc = t => `${size(t)} pairs, about ${minutes(t)} minutes`;
const totals = (l, ms) => {
  const mAll = hasMos() ? mosPool().length : 0, mDone = ms?.ans?.length || 0;
  return {
    done: mDone + l.reduce((n, x) => n + (x.s?.ans.length || 0), 0),
    all: mAll + l.reduce((n, x) => n + x.size, 0),
    finished: (hasMos() && ms?.done ? 1 : 0) + l.filter(x => x.s?.done).length,
    parts: (hasMos() ? 1 : 0) + l.length,
  };
};
function nextPendingPart() {
  if (hasMos()) { const ms = mineMos(); if (!ms?.done) return { kind: 'mos', label: mosTitle() }; }
  const l = myTasks(), off = hasMos() ? 1 : 0;
  const idx = l.findIndex(x => x.s && !x.s.done);
  const pick = idx >= 0 ? idx : l.findIndex(x => !x.s);
  if (pick >= 0) return { kind: 'ab', task: l[pick].t, label: abTitle(l[pick].t, pick, l.length, off) };
  return null;
}
function drawTasks() {
  const l = listed() ? myTasks() : [], ms = hasMos() ? mineMos() : null, n = totals(l, ms);
  const next = nextPendingPart(), off = hasMos() ? 1 : 0;
  const rows = [];
  if (hasMos()) {
    const mAll = mosPool().length, k = ms?.ans?.length || 0, isNext = next?.kind === 'mos';
    rows.push(`<li><div><b>${esc(mosTitle())}</b><small>${k ? `${k} of ${mAll} clips done` : esc(mosDesc(me.lang))}</small><div class="pbar"><i style="width:${100 * k / mAll}%"></i></div></div><button data-mos="1" class="${isNext ? 'go' : ''}" aria-label="${ms?.done ? 'Review' : k ? 'Continue' : 'Start'} part 1">${ms?.done ? '✓ Review' : k ? 'Continue' : 'Start'}</button></li>`);
  }
  l.forEach((x, i) => {
    const k = x.s?.ans.length || 0, isNext = next?.kind === 'ab' && next.task.id === x.t.id;
    rows.push(`<li><div><b>${esc(abTitle(x.t, i, l.length, off))}</b><small>${k ? `${k} of ${x.size} pairs done` : esc(abDesc(x.t))}</small><div class="pbar"><i style="width:${100 * k / x.size}%"></i></div></div><button data-task="${esc(x.t.id)}" class="${isNext ? 'go' : ''}" aria-label="${x.s?.done ? 'Review' : k ? 'Continue' : 'Start'} part ${off + i + 1}">${x.s?.done ? '✓ Review' : k ? 'Continue' : 'Start'}</button></li>`);
  });
  const html = !rows.length ? '' : `<p class="total"><b>${n.done} of ${n.all} done</b> <span class="mut">${n.finished} of ${n.parts} ${n.parts === 1 ? 'part' : 'parts'} finished</span></p><div class="pbar"><i style="width:${100 * n.done / n.all}%"></i></div><ol class="tasks">${rows.join('')}</ol>`;
  document.querySelectorAll('.tasklist').forEach(e => e.innerHTML = html);
  const langName = LANGS[me.lang] || '';
  $('hubTitle').textContent = `Hello, ${me.name.trim()}`; $('hubOther').textContent = `Change username${langs().length > 1 ? ' or language' : ''}`; hubSave();
  document.querySelectorAll('.myjson').forEach(e => e.hidden = !myAnswers().length);
}
// Records the pair or clip on screen before going anywhere else.
const away_ = () => { if (!me.cur) return; if (!$('mos').hidden) mosLeave(); else if (!$('test').hidden) leave() };
// A tester's own answers as a file: the raw sessions, which the dashboard can load, and the same answers in words.
const myAnswers = () => allSessions().filter(s => Array.isArray(s.ans) && s.ans.length && low(s.name) === low(me.name) && valid(s));
function myFile() {
  const l = myAnswers(), raw = Object.fromEntries(l.map(s => [s.sid, bare(s)]));
  const answers = l.flatMap(s => s.type === 'mos'
    ? s.ans.map(x => ({ test: 'rate one voice', language: LANGS[s.lang || 'am'], sentence: mosSaid(x.c, s.lang || 'am'), clip: x.c, rating: x.r, rating_words: MOS_OPTS[x.r - 1]?.[1] || '', plays: x.plays, seconds: Math.round((x.ms || 0) / 100) / 10 }))
    : s.ans.map(x => ({ test: 'compare two voices', language: LANGS[tongue(taskOf(s.set))], sentence: D.texts[D.sets[s.set].find(t => t[1] === x.a && t[2] === x.b)?.[0]] || '', clip_a: x.a, clip_b: x.b, choice: OPTS[x.p + 2], problems_a: (x.ta || []).map(k => FAULTS[k]), problems_b: (x.tb || []).map(k => FAULTS[k]), comment_a: x.na, comment_b: x.nb, plays: x.plays, seconds: Math.round((x.ms || 0) / 100) / 10 })));
  return { format: 'voice-test-answers', version: 1, saved: new Date().toISOString(), username: me.name.trim(), lid: me.lid, sessions: raw, answers };
}
document.querySelectorAll('button.myjson').forEach(b => b.onclick = () => {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(myFile(), null, 2)], { type: 'application/json' }));
  a.download = `voice-test-${low(me.name).replace(/[^\p{L}\p{N}_-]+/gu, '-')}-${new Date().toISOString().slice(0, 10)}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  b.textContent = '✓ Saved to your downloads'; setTimeout(() => { b.textContent = 'Save my answers (JSON)' }, 2500);
});
function parkCur() { if (me.cur) { me.sessions[me.cur.sid] = me.cur; me.cur = null } }
function openTask(t) {
  away_(); wake(); const s = mineIn(t);
  if (me.cur && me.cur.sid !== s?.sid) parkCur();
  if (!s) return begin(t);
  if (!me.cur) { me.cur = me.sessions[s.sid] || { ...s, at: D.sets[s.set].length - 1, drafts: {} }; if (!me.sessions[s.sid]) me.cur.at = nextOpen() ?? me.cur.at; delete me.sessions[s.sid] }
  me.cur.level = me.lv || me.cur.level; me.cur.gear = me.gr || me.cur.gear; keep(); show('test'); pair();
}
function openMos() {
  wake(); if (!hasMos()) return;
  away_(); const s = mineMos();
  if (me.cur && me.cur.sid !== s?.sid) parkCur();
  if (!s) {
    me.cur = { sid: 'mos_' + me.lang + '_' + crypto.randomUUID().slice(0, 8), type: 'mos', lang: me.lang, name: me.name.trim(), level: me.lv || '', gear: me.gr || '', started: new Date().toISOString(), after: me.revealed.includes(low(me.name)), ans: [], at: 0, drafts: {} };
  } else if (!me.cur) {
    me.cur = me.sessions[s.sid] || { ...s, at: 0, drafts: {} };
    if (!me.sessions[s.sid]) me.cur.at = nextMosOpen() ?? 0;
    delete me.sessions[s.sid];
  }
  keep(); show('mos'); renderMos();
}
document.querySelectorAll('.tasklist').forEach(e => e.onclick = e => {
  if (e.target.dataset.mos) return openMos();
  const id = e.target.dataset.task; if (id) openTask(tasks().find(t => t.id === id));
});

/* Part 1: Single Voice MOS (1-5) */
let mdraft;
const mosItem = (n = me.cur.at) => myMosItems(me.cur.lang)[n];
const mosGiven = (n = me.cur.at) => { const it = mosItem(n); return it ? me.cur.ans.findIndex(x => x.c === it.clip) : -1 };
const nextMosOpen = () => { const all = myMosItems(me.cur.lang).length; for (let i = 1; i <= all; i++) { const n = (me.cur.at + i) % all; if (mosGiven(n) < 0) return n } return null };
function mosLeave() {
  stop(); mdraft.ms += Date.now() - mdraft.from; mdraft.from = Date.now();
  if (!mdraft.heard || !mdraft.r) return keep();
  const it = mosItem(), i = mosGiven(), x = { c: it.clip, r: mdraft.r, plays: mdraft.heard, ms: mdraft.ms };
  if (i < 0) me.cur.ans.push(x); else me.cur.ans[i] = x;
  delete me.cur.drafts[me.cur.at]; keep();
}
let praise = 0; // until when "saved" stays readable although the next clip already plays
const mtell = (text, kind) => { $('mhint').textContent = text; $('mhint').className = kind; if (kind === 'good') praise = Date.now() + 2500 };
function paintMos() {
  const el = $('one').firstElementChild; if (!el) return;
  el.classList.remove('on'); el.querySelector('.p').style.strokeDashoffset = mdraft.heard ? 0 : 101;
  status('mos', mdraft.heard ? 'Heard. Tap to replay' : 'Tap to listen');
}
function paintSteps(ids, step) { ids.forEach((id, i) => $(id).className = i < step ? 'done' : i === step ? 'on' : '') }
/* The side panel: every clip or pair of this part, and every part. On a phone it is a strip above the sentence. */
function drawSide() {
  const m = me.cur.type === 'mos', all = m ? mosPool(me.cur.lang).length : D.sets[me.cur.set].length, l = myTasks(), off = hasMos() ? 1 : 0, ms = hasMos() ? mineMos() : null;
  const at = me.cur.at, has = i => (m ? mosGiven(i) : given(i)) >= 0, begun = i => { const d = me.cur.drafts?.[i]; return !!d && (m ? d.heard > 0 : d.heard[0] + d.heard[1] > 0) }, unit = m ? 'Clip' : 'Pair';
  const done = me.cur.ans.length, spot = m ? 0 : l.findIndex(x => x.s?.sid === me.cur.sid) + off, parts = l.length + off;
  $('pos').textContent = (parts > 1 && spot >= 0 ? `Part ${spot + 1} of ${parts} · ` : '') + `${unit} ${at + 1} of ${all}`;
  $('sTitle').textContent = m ? 'Clips' : 'Pairs'; $('sCount').textContent = `${done} of ${all} done`; $('sBar').style.width = 100 * done / all + '%';
  const focus = $('cells').contains(document.activeElement);
  $('cells').innerHTML = Array.from({ length: all }, (_, i) => { const ok = has(i), half = !ok && begun(i); return `<button data-n="${i}" class="${ok ? 'ok' : half ? 'half' : ''}" ${i === at ? 'aria-current="true"' : ''} aria-label="${unit} ${i + 1}, ${ok ? 'done' : half ? 'started' : 'not done'}">${i + 1}</button>` }).join('');
  const now = $('cells').children[at]; if (focus) now.focus({ preventScroll: true }); $('cells').scrollLeft = now.offsetLeft - $('cells').clientWidth / 2 + now.offsetWidth / 2;
  const row = (attr, i, name, k, size, fin) => `<button ${attr} ${i === spot ? 'aria-current="true"' : ''}><span>Part ${i + 1}<small>${name}</small></span><em>${fin ? '✓' : `${k}/${size}`}</em></button>`;
  $('parts').innerHTML = (off ? row('data-mos="1"', 0, 'Rate one voice', ms?.ans.length || 0, mosPool().length, ms?.done) : '') + l.map((x, i) => row(`data-task="${esc(x.t.id)}"`, i + off, 'Compare two voices', x.s?.ans.length || 0, x.size, x.s?.done)).join('');
  $('keys').innerHTML = `Keys: ${m ? '<kbd>Space</kbd> play' : '<kbd>A</kbd> <kbd>B</kbd> play'}, <kbd>1</kbd>–<kbd>5</kbd> choose, <kbd>Enter</kbd> next, <kbd>←</kbd> <kbd>→</kbd> move`;
}
$('cells').onclick = e => { const n = e.target.dataset.n; if (n !== undefined && +n !== me.cur.at) me.cur.type === 'mos' ? mosGo(+n) : go(+n) };
$('parts').onclick = e => { const b = e.target.closest('button'); if (!b || b.getAttribute('aria-current')) return; b.dataset.mos ? openMos() : openTask(tasks().find(t => t.id === b.dataset.task)); save() };
$('auto').checked = me.auto !== false; $('auto').onchange = e => { me.auto = e.target.checked; keep() };
function mosReady() {
  const needListen = !mdraft.heard, full = !needListen && !!mdraft.r, busy = needListen && isMos(on) && !player.paused || loading, b = $('mnext');
  const lastUnrated = nextMosOpen() === null || (nextMosOpen() === me.cur.at && mosGiven() < 0);
  b.textContent = busy ? 'Playing clip' : needListen ? (on === 'mos' ? 'Continue clip' : 'Play clip') : !full ? 'Choose 1–5' : lastUnrated ? 'Finish' : 'Next clip';
  b.setAttribute('aria-disabled', busy || (!needListen && !full));
  $('mscale').disabled = needListen;
  paintSteps(['ms1', 'ms2', 'ms3'], needListen ? 0 : !full ? 1 : 2);
  if (needListen && Date.now() < praise) return;
  $('mhint').textContent = needListen ? (isMos(on) ? 'Listen to the end' : '') : full && mosGiven() >= 0 ? '✓ Saved' : ''; $('mhint').className = '';
}
function renderMos() {
  const items = myMosItems(me.cur.lang), all = items.length;
  me.cur.drafts ||= {}; if (!mosItem()) me.cur.at = 0;
  const n = me.cur.at, it = mosItem(), was = me.cur.ans[mosGiven()];
  mdraft = me.cur.drafts[n] ||= was ? { heard: was.plays || 1, r: was.r, ms: was.ms || 0 } : { heard: 0, r: null, ms: 0 };
  mdraft.from = Date.now();
  $('mprev').hidden = !n;
  $('mline').textContent = mosSaid(it.clip, me.cur.lang); $('mline').lang = me.cur.lang || 'am';
  $('mqNative').textContent = COPY[me.cur.lang]?.mosQNative || '';
  $('one').innerHTML = `<button class="play" id="playMos" aria-label="Play voice clip" aria-describedby="stMos"><span class="dial"><svg viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="16.5" pathLength="100"/><circle class="p" cx="18" cy="18" r="16.5" pathLength="100"/></svg>▶</span><span class="st" id="stMos"></span></button>`;
  $('mopts').innerHTML = MOS_OPTS.map(([v, txt]) => `<label><input type="radio" name="mr${n}" id="mr${v}" value="${v}" ${mdraft.r === v ? 'checked' : ''}><b>${v}</b><span>${txt}</span></label>`).join('');
  paintMos(); mosReady(); drawSide();
  load(it.clip).catch(() => {});
  const up = items[n + 1]; if (up) setTimeout(() => load(up.clip).catch(() => {}), 1000);
}
$('one').addEventListener('click', e => { if (e.target.closest('.play')) play('mos', mosItem().clip) });
for (const ev of ['click', 'change']) {
  $('mopts').addEventListener(ev, e => { if (e.target.type === 'radio') { mdraft.r = +e.target.value; keep(); mosReady() } });
}
function mosGo(n) {
  praise = 0; const from = me.cur.at; mosLeave(); const ok = mosGiven() >= 0;
  me.cur.at = n; keep(); renderMos(); save(); scrollTo(0, 0);
  if (ok) mtell(`✓ Clip ${from + 1} saved`, 'good');
}
$('mnext').onclick = () => {
  if (!mdraft.heard) { if (!loading && !(isMos(on) && !player.paused)) play('mos', mosItem().clip); return }
  if (!mdraft.r) return mtell('Choose a rating from 1 to 5', 'warn');
  mosLeave();
  const n = nextMosOpen(); if (n !== null) { mosGo(n); if (me.auto !== false && !mdraft.heard) play('mos', mosItem().clip); return }
  me.cur.done = new Date().toISOString(); me.last = me.cur.sid; const s = me.cur; me.sessions[s.sid] = s; me.cur = null; keep(); finish(); save();
};
$('mprev').onclick = () => mosGo(me.cur.at - 1);

/* Part 2+: One pair at a time (A vs B) */
let draft;
const trial = (n = me.cur.at) => D.sets[me.cur.set][n], given = (n = me.cur.at) => me.cur.ans.findIndex(x => x.a === trial(n)[1] && x.b === trial(n)[2]);
const nextOpen = () => { const all = D.sets[me.cur.set].length; for (let i = 1; i < all; i++) { const n = (me.cur.at + i) % all; if (given(n) < 0) return n } return null };
const shape = x => JSON.stringify([x.p, x.ta, x.tb, x.na, x.nb]);
function leave() {
  stop(); draft.ms += Date.now() - draft.from; draft.from = Date.now();
  if (lacks() !== null || draft.p === null) return keep();
  const t = trial(), i = given(), x = { a: t[1], b: t[2], p: draft.p, ta: draft.t[0], tb: draft.t[1], na: draft.note[0].trim(), nb: draft.note[1].trim(), plays: draft.heard, ms: draft.ms };
  if (i < 0) me.cur.ans.push(x);
  else if (shape(x) !== shape(me.cur.ans[i])) {
    if (me.cur.blind > i) { me.cur.ans.splice(i, 1); me.cur.ans.push(x); me.cur.blind-- }
    else me.cur.ans[i] = x;
  }
  delete me.cur.drafts[me.cur.at]; keep();
}
const tell = (text, kind) => { $('hint').textContent = text; $('hint').className = kind; if (kind === 'good') praise = Date.now() + 2500 };
function go(n) {
  praise = 0; const from = me.cur.at, had = me.cur.ans.length, begun = draft.heard[0] || draft.heard[1] || draft.p !== null; leave(); const ok = given() >= 0;
  me.cur.at = n; keep(); pair(); save(); scrollTo(0, 0);
  const done = me.cur.ans.length, all = D.sets[me.cur.set].length;
  if (ok && had < done && done === all >> 1) tell('✓ Saved. You are halfway', 'good'); else if (ok && had < done && all - done === 5) tell('✓ Saved. Only 5 to go', 'good');
  else if (ok) tell(`✓ Pair ${from + 1} saved`, 'good'); else if (begun) tell(`Pair ${from + 1} is not finished`, 'warn');
}
function paintSide(s) { const el = $('two').children[s]; if (!el) return; el.classList.remove('on'); el.querySelector('.p').style.strokeDashoffset = draft.heard[s] ? 0 : 101; status(s, draft.heard[s] ? 'Heard. Tap to replay' : 'Tap to listen') }
const lacks = () => !draft.heard[0] ? 0 : !draft.heard[1] ? 1 : null;
function ready() {
  const l = lacks(), full = l === null && draft.p !== null, busy = l !== null && isSide(on) && !player.paused || loading, b = $('next');
  b.textContent = busy ? `Playing ${'AB'[on]}` : l !== null ? (on === l ? `Continue ${'AB'[l]}` : draft.heard[0] || draft.heard[1] ? `Listen to ${'AB'[l]}` : 'Listen to both') : !full ? 'Choose one' : nextOpen() === null ? 'Finish' : 'Next pair';
  b.setAttribute('aria-disabled', busy || (l === null && !full));
  $('scale').disabled = l !== null;
  paintSteps(['ts1', 'ts2', 'ts3'], l !== null ? 0 : !full ? 1 : 2);
  if (l !== null && Date.now() < praise) return;
  $('hint').textContent = l !== null ? (isSide(on) ? 'Listen to the end' : '') : full && given() >= 0 ? '✓ Saved' : ''; $('hint').className = '';
}
function pair() {
  const all = D.sets[me.cur.set].length;
  if (me.cur.draft) { (me.cur.drafts ||= {})[me.cur.ans.length] = me.cur.draft; me.cur.draft = null }
  me.cur.drafts ||= {}; if (!trial()) { me.cur.at = all - 1; me.cur.at = nextOpen() ?? all - 1 }
  const n = me.cur.at, t = trial(), was = me.cur.ans[given()];
  draft = me.cur.drafts[n] ||= was ? { heard: [...was.plays], p: was.p, t: [[...was.ta], [...was.tb]], note: [was.na, was.nb], ms: was.ms } : { heard: [0, 0], p: null, t: [[], []], note: ['', ''], ms: 0 };
  draft.ms ||= 0; draft.from = Date.now();
  $('prev').hidden = !n;
  const lang = tongue(taskOf(me.cur.set));
  $('line').textContent = D.texts[t[0]]; $('line').lang = lang; $('en').textContent = D.en[t[0]] || '';
  $('qNative').textContent = COPY[lang]?.abQNative || '';
  $('two').innerHTML = ['A', 'B'].map((l, s) => `<button class="play" id="play${l}" data-s="${s}" aria-label="Play ${l}" aria-describedby="st${l}"><span class="dial"><svg viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="16.5" pathLength="100"/><circle class="p" cx="18" cy="18" r="16.5" pathLength="100"/></svg>${l}</span><span class="st" id="st${l}"></span></button>`).join('');
  $('notes').innerHTML = ['A', 'B'].map((l, s) => `<fieldset><legend>What is wrong with ${l}?</legend><div class="pills">${Object.entries(FAULTS).map(([k, v]) => `<label><input type="checkbox" id="x${l}${k}" data-s="${s}" value="${k}" ${draft.t[s].includes(k) ? 'checked' : ''}>${v}</label>`).join('')}</div><textarea id="note${l}" data-s="${s}" maxlength="600" placeholder="Anything else about ${l}" aria-label="Written feedback on ${l}">${esc(draft.note[s])}</textarea></fieldset>`).join('');
  $('fb').open = draft.t.some(t => t.length) || draft.note.some(Boolean);
  $('opts').innerHTML = OPTS.map((o, i) => `<label><input type="radio" name="p${n}" id="p${i}" value="${i - 2}" ${draft.p === i - 2 ? 'checked' : ''}>${o}</label>`).join('');
  paintSide(0); paintSide(1); ready(); drawSide();
  load(t[1]).then(() => load(t[2])).catch(() => {});
  const up = D.sets[me.cur.set][n + 1]; if (up) setTimeout(() => load(up[1]).then(() => load(up[2])).catch(() => {}), 1500);
}
$('two').addEventListener('click', e => { const b = e.target.closest('.play'); if (b) hear(+b.dataset.s) });
$('notes').addEventListener('input', e => { if (e.target.tagName === 'TEXTAREA') { draft.note[e.target.dataset.s] = e.target.value; keep() } });
for (const ev of ['click', 'change']) {
  $('opts').addEventListener(ev, e => { if (e.target.type === 'radio') { draft.p = +e.target.value; keep(); ready() } });
  $('notes').addEventListener(ev, e => { if (e.target.type === 'checkbox') { const s = e.target.dataset.s; draft.t[s] = [...$('notes').children[s].querySelectorAll('input:checked')].map(x => x.value); keep() } });
}
$('next').onclick = () => {
  const l = lacks();
  if (l !== null) { if (!loading && !(isSide(on) && !player.paused)) hear(l); return }
  if (draft.p === null) return tell('Choose which voice sounds more natural', 'warn');
  const n = nextOpen(); if (n !== null) { go(n); if (me.auto !== false && lacks() === 0) hear(0); return }
  leave();
  me.cur.done = new Date().toISOString(); me.last = me.cur.sid; const s = me.cur; me.sessions[s.sid] = s; me.cur = null; keep(); finish(); save();
};
$('prev').onclick = () => go(me.cur.at - 1);
addEventListener('keydown', e => {
  if ($('work').hidden || e.target.tagName === 'TEXTAREA' || (e.target.id === 'auto' && e.key === ' ') || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
  const k = e.key.toLowerCase();
  if (k === 'arrowleft' || k === 'arrowright') {
    if (e.target.type === 'radio') return; // arrows move between the answers there
    const n = me.cur.at + (k === 'arrowright' ? 1 : -1), m = me.cur.type === 'mos', all = m ? mosPool(me.cur.lang).length : D.sets[me.cur.set].length;
    if (n >= 0 && n < all) { e.preventDefault(); m ? mosGo(n) : go(n) }
    return;
  }
  if (!$('mos').hidden) {
    if (k === ' ' && document.activeElement.tagName === 'BUTTON') return;
    if (k === ' ' || k === 'p') { e.preventDefault(); play('mos', mosItem().clip) }
    else if (/^[1-5]$/.test(k)) $('mr' + k)?.click();
    else if (k === 'enter' && !/BUTTON|SUMMARY/.test(document.activeElement.tagName)) { e.preventDefault(); $('mnext').click() }
    return;
  }
  if ($('test').hidden) return;
  if (k === 'a' || k === 'b') hear(+(k === 'b'));
  else if (/^[1-5]$/.test(k)) $('p' + (k - 1))?.click();
  else if (k === 'enter' && !/BUTTON|SUMMARY/.test(document.activeElement.tagName)) { e.preventDefault(); $('next').click() }
});

/* Saving: this device always; Firebase when available */
const bare = s => s.type === 'mos'
  ? { type: 'mos', lang: s.lang || 'am', name: s.name, level: s.level || '', gear: s.gear || '', started: s.started, done: s.done || null, after: !!s.after, ans: s.ans }
  : { name: s.name, set: s.set, level: s.level || '', gear: s.gear || '', started: s.started, done: s.done || null, after: !!s.after, blind: s.blind ?? null, ans: s.ans };
let saving = false, dirty = false, synced = false, stored = {};
let again = 0, pause = 4000;
const setSaved = t => { if (!$('work').hidden) $('saved').textContent = t; saveState = t; hubSave() };
let saveState = '';
// On the home screen: whether everything is safe, and the way to hand answers in when it is not.
function hubSave() {
  const any = me.cur?.ans.length || Object.values(me.sessions).some(s => s.ans?.length), local = saveState === 'Kept on this device';
  $('hubSave').hidden = !any || !saveState; $('hubSave').className = local ? 'warn' : '';
  $('hubSave').innerHTML = local ? 'Your answers are kept on this device but are not online yet. <button class="text" id="getCode">Get a code to send them</button>' : saveState === 'Saving' ? 'Saving' : '✓ All your answers are saved';
}
$('hubSave').onclick = e => { if (e.target.id !== 'getCode') return; if (!me.cur && !me.sessions[me.last]) me.last = Object.keys(me.sessions).at(-1); finish() };
addEventListener('online', () => { if (again) save() });
async function save() {
  if (away) return; clearTimeout(again); again = 0;
  if (!db || !uid || D.rehearsal) { setSaved('Kept on this device'); return }
  if (saving) { dirty = true; return }
  saving = true; synced = false; setSaved('Saving'); const last = me.last;
  const all = { ...me.sessions, ...(me.cur ? { [me.cur.sid]: me.cur } : {}) };
  try { await db.doc('votes/' + uid).set({ sessions: { ...stored, ...Object.fromEntries(Object.entries(all).map(([k, s]) => [k, bare(s)])) } }); setSaved('Saved'); me.saved = last; synced = true; pause = 4000; keep() }
  catch { setSaved('Kept on this device'); again = setTimeout(save, pause); pause = Math.min(pause * 2, 120000) }
  saving = false; if (!$('done').hidden) finish(false); if (dirty) { dirty = false; save() }
}
const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s) }, unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const encode = o => b64(new TextEncoder().encode(JSON.stringify(o))), decode = s => JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(s.trim()), c => c.charCodeAt(0))));
function finish(move = true) {
  const open = !!me.cur, s = me.cur || me.sessions[me.last], ok = open ? synced : me.saved === me.last;
  const isM = s?.type === 'mos', all = isM ? mosPool(s.lang).length : D.sets[s.set].length;
  const next = nextPendingPart();
  $('thanks').textContent = open ? (ok ? `Saved, ${s.name}` : `Almost there, ${s.name}`) : next ? `Part finished, ${s.name}` : `Thank you, ${s.name}`;
  $('resume').hidden = !open || listed();
  $('nextPart').hidden = open || !next;
  if (next) $('nextPart').textContent = `Go on to part ${next.label.match(/\d+/)[0]}`;
  drawTasks(); $('see').hidden = !editor;
  const unit = isM ? 'clips' : 'pairs';
  $('doneMsg').textContent = D.rehearsal ? 'This was a rehearsal, so nothing was sent.'
    : open && ok ? `${s.ans.length} of ${all} ${unit} answered and saved. Go on now, or come back later on this device.`
    : open ? `${s.ans.length} of ${all} ${unit} answered, kept on this device. To hand in what you have so far, copy the code below and send it back.`
    : ok && next ? 'Your answers for this part are saved. Go on now, or come back later on this device.'
    : ok ? 'Every part is finished and saved. That was a great help.'
    : 'Your answers are on this device only. Copy the code below and send it to the person who invited you.';
  $('codeBox').hidden = ok || D.rehearsal || !s.ans.length; $('code').value = [...Object.values(me.sessions), ...(me.cur ? [me.cur] : [])].filter(x => x.ans?.length).map(x => encode({ lid: me.lid, sid: x.sid, s: bare(x) })).join('\n');
  $('more').hidden = open || listed() || !freeSets().length; if (move) show('done');
}
$('copy').onclick = async () => { try { await navigator.clipboard.writeText($('code').value); $('copy').textContent = 'Copied' } catch { $('code').select() } };
$('nextPart').onclick = () => { const n = nextPendingPart(); if (!n) return; if (n.kind === 'mos') openMos(); else openTask(n.task) };

/* Start — Unique username only */
const freeSets = (t = mine()[0]) => {
  const past = [...Object.values(me.sessions), ...Object.values(stored)].filter(s => s.type !== 'mos'), used = l => new Set(l.map(s => s.set)), mineU = used(past.filter(s => low(s.name) === low(me.name))), any = used(past);
  const left = D.sets.map((_, i) => i).filter(i => i >= t.from && i < t.to && !mineU.has(i)), fresh = left.filter(i => !any.has(i)); return fresh.length ? fresh : left;
};
const picked = n => document.querySelector(`input[name=${n}]:checked`)?.value;
function begin(t = mine()[0]) { const free = freeSets(t); me.cur = { sid: crypto.randomUUID().slice(0, 8), name: me.name.trim(), set: free[Math.floor(Math.random() * free.length)], level: me.lv || '', gear: me.gr || '', started: new Date().toISOString(), after: me.revealed.includes(low(me.name)), ans: [], at: 0, drafts: {} }; keep(); show('test'); pair() }
const hasProgress = () => (hasMos() && !!mineMos()) || mine().some(mineIn);
const canStart = () => {
  me.name = $('name').value;
  if (D && picked('lang') && picked('lang') !== me.lang) { setLang(picked('lang')); describe() }
  me.lv = picked('level') || me.lv; me.gr = picked('gear') || me.gr;
  const uname = low(me.name), ok = D && mine().length && uname.length >= 2;
  $('start').disabled = !ok; $('need').hidden = !!ok;
  $('need').textContent = !D ? 'Loading test...' : !mine().length ? 'Choose your language above.' : uname.length === 0 ? 'Enter a unique username to start.' : 'Username needs at least 2 characters.';
  $('start').textContent = ok && hasProgress() ? 'Continue' : 'Start';
};
function describe() {
  const l = mine(), n = LANGS[me.lang] || '', cp = COPY[me.lang] || {};
  const pairs = sum(l, size), mCnt = hasMos() ? mosPool().length : 0, mMin = mCnt ? mosMin() : 0, time = sum(l, minutes) + mMin, parts = l.length + (mCnt ? 1 : 0);
  document.title = cp.title || (n ? `${n} Voice Test` : 'Voice Listening Test');
  $('introTitle').textContent = cp.title || (n ? `${n} Voice Test` : 'Voice Listening Test');
  $('introNative').textContent = cp.nativeTitle || '';
  if (cp.placeholder) $('name').placeholder = cp.placeholder;
  $('sameLang').textContent = n ? `each ${n} voice` : 'each voice';
  $('levelQ').textContent = n ? `How well do you speak ${n}?` : 'How well do you speak it?';
  document.querySelectorAll('input[name=level]').forEach(x => x.checked = x.value === me.lv); document.querySelectorAll('input[name=gear]').forEach(x => x.checked = x.value === me.gr);
  const plan = $('introPlan');
  if (!l.length) { plan.hidden = true; plan.innerHTML = '' }
  else {
    const items = [];
    if (mCnt) items.push(`<li><b>${mosTitle()}</b><span>${mosDesc()}</span></li>`);
    const off = mCnt ? 1 : 0;
    l.forEach((t, i) => items.push(`<li><b>${esc(abTitle(t, i, l.length, off))}</b><span>${abDesc(t)}</span></li>`));
    plan.hidden = false;
    plan.innerHTML = `<h2>${parts} ${parts === 1 ? 'part' : 'short parts'}, about ${time} minutes in all</h2><ul>${items.join('')}</ul>`;
  }
}
$('intro').addEventListener('input', () => { canStart(); keep() });
$('name').addEventListener('keydown', e => { if (e.key === 'Enter' && !$('start').disabled) { e.preventDefault(); $('start').click() } });
const wake = () => { player.src = 'data:audio/wav;base64,UklGRiYAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQIAAAAAAA=='; player.play().catch(() => {}) };
$('start').onclick = () => {
  wake(); keep();
  if (listed()) { drawTasks(); return show('hub') }
  const n = nextPendingPart();
  if (n?.kind === 'mos') return openMos();
  if (n?.kind === 'ab') return openTask(n.task);
  drawTasks(); show('hub');
};
$('other').onclick = () => { me.name = ''; me.lv = me.gr = null; if (D) describe(); keep(); $('name').value = ''; show('intro'); canStart(); $('name').focus() };
$('more').onclick = () => begin(); $('hubOther').onclick = () => $('other').click();
// Home works from everywhere: to the parts, and from the parts to the first page. Whatever is on the screen is recorded and saved first.
$('home').onclick = () => {
  if (away) return; const busy = !$('work').hidden; away_(); if (busy && me.cur?.done) parkCur(); keep();
  if (!D || !$('hub').hidden || low(me.name).length < 2 || !mine().length || !listed()) { show('intro'); return canStart() }
  drawTasks(); show('hub'); if (busy) save();
};
$('resume').onclick = () => { wake(); if (me.cur?.type === 'mos') { show('mos'); renderMos() } else { show('test'); pair() } };
$('see').onclick = () => $('toResults').click();
$('vol').onclick = () => { if (D) { const clip = mosPool()[0]?.clip || D.sets[(mine()[0] || tasks()[0]).from][0][1]; play('volume', clip) } };

/* Results, for editors: the answer key sits behind a read rule, so nobody else can load it */
let docs, key, asr, buildKey, login, vault;
$('toResults').onclick = async () => {
  show('results'); if (key) return results();
  $('admin').value ||= me.name; $('lockMsg').textContent = 'Checking the lock';
  try {
    login = window.claude.own ? await window.claude.use('admin') : null; vault = login ? null : db; $('userBox').hidden = !login; $('user').required = !!login;
    fresh = login ? !await login.isSet() : !(await db.doc('key/lock').get()).exists; if (login) $('userLabel').textContent = fresh ? 'Choose a username' : 'Username';
    $('pwLabel').textContent = fresh ? 'Choose a password, 8 characters or more' : 'Password'; $('pw').autocomplete = fresh ? 'new-password' : 'current-password'; $('pw2Box').hidden = !fresh; $('pw2').required = fresh;
    $('lockMsg').textContent = fresh ? (login ? 'This is set up once, and becomes the only login. ' : '') + 'The password encrypts the answer key. Nobody can look it up later, so keep it somewhere safe.' : ''; $('reveal').disabled = false;
  } catch { $('lockMsg').textContent = 'The dashboard could not be reached. Reload to try again.' }
};
let fresh = false;
const derive = async (pw, salt) => crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', iterations: 600000, salt }, await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveKey']), { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
async function seal(pw, secret) {
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  return { salt: b64(salt), iv: b64(iv), data: b64(new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await derive(pw, salt), unb64(secret)))) };
}
const unseal = async (pw, l) => b64(new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(l.iv) }, await derive(pw, unb64(l.salt)), unb64(l.data))));
const aes = secret => crypto.subtle.importKey('raw', unb64(secret), 'AES-GCM', false, ['encrypt', 'decrypt']);
async function openBox(secret, box) {
  const zip = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(box.iv) }, await aes(secret), unb64(box.data));
  return new Response(new Blob([zip]).stream().pipeThrough(new DecompressionStream('gzip'))).json();
}
const KITS = 'tts-kits-key'; let kits = null;
async function openKits(pasted) {
  const tries = pasted ? [pasted] : [], unwrap = async w => new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(w.iv) }, await aes(buildKey), unb64(w.data)));
  if (!pasted) {
    try { tries.push(await unwrap(JSON.parse(localStorage.getItem(KITS)))) } catch {}
    try { const d = await vault.doc('key/kits').get(); if (d.exists) tries.push(await unwrap(d.data())) } catch {}
  }
  for (const t of tries) try {
    const more = await openBox(t, kits); for (const [k, v] of Object.entries(more)) key[k] = { ...key[k], ...v }; kits = null;
    if (pasted) {
      const iv = crypto.getRandomValues(new Uint8Array(12)), w = { iv: b64(iv), data: b64(new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await aes(buildKey), new TextEncoder().encode(t)))) };
      try { localStorage.setItem(KITS, JSON.stringify(w)) } catch {} await vault.doc('key/kits').set(w).catch(() => {});
    }
    return true;
  } catch {}
  return false;
}
$('kits').onsubmit = async e => {
  e.preventDefault(); $('kitsMsg').textContent = 'Opening';
  if (!await openKits($('kitsKey').value.trim())) return $('kitsMsg').textContent = 'That key does not fit. Copy the whole line of private/kits-key.txt.';
  $('kitsKey').value = ''; results();
};
$('lock').onsubmit = async e => {
  e.preventDefault(); const pw = $('pw').value, say = m => { $('lockMsg').textContent = m; $('reveal').disabled = false };
  if (fresh && pw !== $('pw2').value) return say('The two passwords are different.');
  $('reveal').disabled = true; $('lockMsg').textContent = 'Opening';
  if (login) try { vault = await login.login($('user').value, pw, fresh) } catch (e) { return say(/credential|password|user/.test(e.code) ? 'That username or password does not match.' : /too-many/.test(e.code) ? 'Too many tries. Wait a few minutes.' : /permission/.test(e.code) ? 'The dashboard already has an owner. Reload and log in.' : 'The login did not go through. Try again.') }
  try {
    fresh = false; $('pw2Box').hidden = true; $('pw2').required = false;
    const [l, m] = await Promise.all(['lock', 'main'].map(x => vault.doc('key/' + x).get()));
    let secret;
    if (l.exists) {
      try { secret = await unseal(pw, l.data()) } catch {
        if (!login) return say('That password does not match.');
        if (!$('old').value) { $('oldBox').hidden = false; $('old').focus(); return say('You are logged in. The answer key is still locked with the password you chose on the claude.ai dashboard. Enter it once, and from then on this login is enough.') }
        try { secret = await unseal($('old').value, l.data()) } catch { return say('The earlier password does not match.') }
        await vault.doc('key/lock').set(await seal(pw, secret));
      }
    }
    else if (m.exists) { secret = m.data().box; await vault.doc('key/lock').set(await seal(pw, secret)); await vault.doc('key/main').delete() }
    else return say('The answer key has not been loaded yet.');
    ({ key, asr } = await openBox(secret, await (await fetch('data/box.json')).json())); buildKey = secret;
    if (Object.keys(D.texts).some(i => i.startsWith('kit-')) || D.mos) { kits = await (await fetch('data/kits.json', { cache: 'no-cache' })).json(); await openKits() }
  } catch { return say('The dashboard could not be opened. Try again.') }
  $('pw').value = $('pw2').value = $('old').value = '';
  const who = low($('admin').value); if (who && !me.revealed.includes(who)) me.revealed.push(who); for (const s of [me.cur, ...Object.values(me.sessions)]) if (s && !s.done && s.blind == null && low(s.name) === who) s.blind = s.ans.length; keep(); if (me.cur) save(); results();
};
$('refresh').onclick = () => results();
document.querySelectorAll('.back').forEach(b => b.onclick = () => { show('intro'); canStart() });
function tidy(sessions) {
  const text = (x, n) => typeof x === 'string' ? x.slice(0, n) : '', of = (x, list) => list.includes(x) ? x : '', faults = x => Array.isArray(x) ? Object.keys(FAULTS).filter(k => x.includes(k)) : [], out = {};
  for (const [sid, s] of Object.entries(sessions || {})) {
    if (!Array.isArray(s?.ans)) continue;
    if (s.type === 'mos') {
      const seen = new Set(), ans = s.ans.filter(t => {
        if (typeof t?.c !== 'string' || ![1, 2, 3, 4, 5].includes(t.r) || seen.has(t.c)) return false;
        seen.add(t.c); return true;
      }).slice(0, 64).map(t => ({ c: t.c, r: t.r, plays: t.plays > 0 && t.plays < 1000 ? t.plays : null, ms: t.ms > 0 && t.ms < 1e9 ? t.ms : null }));
      out[sid] = { type: 'mos', lang: text(s.lang, 10) || 'am', name: text(s.name, 60), level: of(s.level, ['native', 'fluent', 'some']), gear: of(s.gear, ['headphones', 'speakers', 'phone']), started: text(s.started, 40), done: s.done ? 'yes' : null, after: !!s.after, ans };
      continue;
    }
    const seen = new Set(), ans = s.ans.filter(t => {
      if (typeof t?.a !== 'string' || typeof t.b !== 'string' || ![-2, -1, 0, 1, 2].includes(t.p) || seen.has(t.a + t.b)) return false;
      seen.add(t.a + t.b); const A = key.clips[t.a], B = key.clips[t.b]; return !A || !B || A[1] === B[1];
    }).slice(0, Math.max(...D.sets.map(l => l.length))).map(t => ({ a: t.a, b: t.b, p: t.p, ta: faults(t.ta), tb: faults(t.tb), na: text(t.na, 600), nb: text(t.nb, 600), ms: t.ms > 0 && t.ms < 1e9 ? t.ms : null }));
    out[sid] = { set: Number.isInteger(s.set) ? s.set : null, name: text(s.name, 60), level: of(s.level, ['native', 'fluent', 'some']), gear: of(s.gear, ['headphones', 'speakers', 'phone']), started: text(s.started, 40), done: s.done ? 'yes' : null, after: !!s.after, blind: Number.isInteger(s.blind) ? s.blind : null, ans };
  }
  return out;
}
async function results() {
  $('gate').hidden = true; $('open').hidden = false; $('kits').hidden = !kits; $('verdict').textContent = 'Reading the answers';
  try {
    const v = await vault.collection('votes').limit(1000).get(); docs = v.docs.map(d => ({ id: d.id, sessions: tidy(d.data().sessions) }));
    const best = {}; for (const d of docs) for (const [sid, s] of Object.entries(d.sessions || {})) if (!best[sid] || s.ans.length > best[sid].n) best[sid] = { id: d.id, n: s.ans.length };
    for (const d of docs) d.sessions = Object.fromEntries(Object.entries(d.sessions || {}).filter(([sid]) => best[sid].id === d.id));
  } catch { $('verdict').textContent = 'The answers could not be read. Reload to try again.'; return }
  dash.show(docs, key, asr);
}
const dash = makeDashboard({ $, esc, FAULTS, LANGS, tongue, langs, minutes, tasks, taskOf, stop, D: () => D, playing: () => on, play: id => play(id, id) });
// Answers that came by message, as codes or as files. An older copy never replaces a longer one.
async function addAnswers(list, bad) {
  let ok = 0; const known = new Set(docs.flatMap(d => Object.entries(d.sessions || {}).map(([sid, s]) => sid + s.ans.length))); let same = 0;
  for (const [lid, sid, s] of list) try {
    if (!/^[\w-]{8,40}$/.test(lid) || !/^[\w-]{4,40}$/.test(sid) || !Array.isArray(s?.ans) || !tidy({ [sid]: s })[sid] || !valid(s)) throw 0;
    const ref = vault.doc('votes/code-' + lid), was = await ref.get(), had = was.exists ? was.data().sessions || {} : {};
    if (known.has(sid + s.ans.length) || had[sid]?.ans?.length > s.ans.length) { same++; continue }
    await ref.set({ sessions: { ...had, [sid]: s } }); ok++;
  } catch { bad++ }
  const said = [`${ok} ${ok === 1 ? 'part' : 'parts'} added`, same && `${same} already here`, bad && `${bad} not readable`].filter(Boolean).join(', ');
  if (ok) await results(); if ($('addMsg')) $('addMsg').textContent = said;
}
$('view').addEventListener('click', e => {
  if (e.target.id !== 'add') return; const list = []; let bad = 0;
  for (const line of $('paste').value.split('\n').filter(x => x.trim())) try { const { lid, sid, s } = decode(line); list.push([lid, sid, s]) } catch { bad++ }
  addAnswers(list, bad);
});
$('view').addEventListener('change', async e => {
  if (e.target.id !== 'addFiles') return; const list = []; let bad = 0;
  for (const f of e.target.files) try { const o = JSON.parse(await f.text()); if (o.format !== 'voice-test-answers') throw 0; for (const [sid, s] of Object.entries(o.sessions)) list.push([o.lid, sid, s]) } catch { bad++ }
  addAnswers(list, bad);
});
async function handFile(button, name, content, mime, msg) {
  const label = button.dataset.label ||= button.textContent;
  if (window.claude?.own || location.hostname === 'localhost' || location.hostname === '127.0.0.1' || location.protocol === 'file:') {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([content], { type: mime })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); button.textContent = msg || 'Downloaded';
  } else try { await navigator.clipboard.writeText(content); button.textContent = 'Copied' } catch { button.textContent = 'Copy blocked' }
  setTimeout(() => { button.textContent = label }, 2500);
}
async function hand(button, name, head, rows) {
  const cell = v => { v = Array.isArray(v) ? v.join(' ') : String(v ?? ''); if (/^[=+@-]/.test(v) && isNaN(v)) v = "'" + v; return /[",\n]/.test(v) ? `"${v.replaceAll('"', '""')}"` : v };
  const text = [head, ...rows].map(r => r.map(cell).join(',')).join('\n');
  return handFile(button, name, '\ufeff' + text, 'text/csv', `${rows.length} rows saved`);
}
$('view').addEventListener('click', async e => {
  const l = e.target.dataset.invite, own = l && tasks().filter(t => tongue(t) === l), n = LANGS[l] || l, mCnt = l ? mosPool(l).length : 0;
  const mins = l ? sum(own, minutes) + (mCnt ? Math.max(1, Math.ceil(mCnt / 8)) : 0) : 0;
  const text = l ? `Hello! Please help with our ${n} Voice Test (takes about ${mins} minutes, headphones recommended, nothing is recorded):\n${location.origin}${location.pathname}${langs().length > 1 ? '?lang=' + l : ''}\n\nHow it works:\n1. Enter any unique username and tap Continue.\n2. ${mCnt ? `Part 1: rate ${mCnt} short voices (1–5). Part 2+: compare A vs. B voice pairs and pick the more natural one.` : 'Listen to A and B voice pairs and pick the one that sounds more natural.'}\n3. Your answers save automatically online — you can pause and come back anytime with the same username.` : e.target.id === 'buildKey' ? buildKey : '';
  if (!text) return;
  try { await navigator.clipboard.writeText(text); e.target.textContent = 'Copied' } catch { e.target.textContent = 'Copying was blocked' }
});
document.addEventListener('click', async e => {
  if ($('results').hidden) return;
  const btn = e.target.closest('[data-csv],[data-json],[data-latex]');
  if (!btn) return;
  const day = new Date().toLocaleDateString('sv'), scope = btn.dataset.scope || '';
  if (btn.dataset.csv) {
    const k = btn.dataset.csv;
    const tag = scope ? '-' + scope.replace(/[^a-z0-9]+/gi, '_') : '';
    const map = {
      answers: () => dash.answerTable(scope),
      results: () => dash.resultTable(scope),
      mos: () => dash.mosTable(scope),
      mos_summary: () => dash.mosSummaryTable(scope),
      clips: () => dash.clipTable(),
    };
    if (!map[k]) return;
    const [head, rows] = map[k]();
    return hand(btn, `${k}${tag}-${day}.csv`, head, rows);
  }
  if (btn.dataset.json) {
    const k = btn.dataset.json, tag = scope ? '-' + scope.replace(/[^a-z0-9]+/gi, '_') : '';
    const obj = dash.jsonBundle(k, scope);
    return handFile(btn, `voice-eval-${k}${tag}-${day}.json`, JSON.stringify(obj, null, 2), 'application/json', 'JSON saved');
  }
  if (btn.dataset.latex) {
    const tex = dash.latexSnippet();
    try { await navigator.clipboard.writeText(tex); btn.textContent = 'LaTeX copied!' } catch { btn.textContent = 'Copy blocked' }
    setTimeout(() => { btn.textContent = btn.dataset.label ||= 'Copy ACL LaTeX' }, 2500);
  }
});

/* Boot */
const valid = s => s?.type === 'mos'
  ? (Array.isArray(s.ans) && mosPool(s.lang || 'am').length > 0 && s.ans.every(x => mosPool(s.lang || 'am').some(m => m.clip === x.c)))
  : (!!D.sets[s.set] && s.ans.every(x => D.sets[s.set].some(t => x.a === t[1] && x.b === t[2])));
$('name').value = me.name;
const booted = fetch('data/trials.json').then(r => r.json()).then(d => {
  D = d; const asked = new URLSearchParams(location.search).get('lang'), all = langs();
  if (all.length === 1 || all.includes(asked)) setLang(all.length === 1 ? all[0] : asked); else if (!all.includes(me.lang)) me.lang = '';
  $('f_lang').hidden = all.length === 1;
  $('langs').innerHTML = all.map(l => `<label><input type="radio" name="lang" id="lang_${esc(l)}" value="${esc(l)}" ${l === me.lang ? 'checked' : ''}>${esc(LANGS[l] || l)}</label>`).join(''); describe();
  if (me.cur && !valid(me.cur)) { me.cur = null; keep() }
  if (D.rehearsal) { $('banner').hidden = false; $('banner').textContent = 'Rehearsal: these clips are stand-in voices, not the models. Nothing is saved.'; $('privacy').hidden = true }
  canStart();
}).catch(() => { $('need').textContent = 'The test did not load. Reload the page.' });
(async () => {
  const [d, user] = await Promise.all([window.claude?.use?.('db'), window.claude?.use?.('user')]);
  if (!d || !user) { $('privacy').textContent = 'Your answers stay on this device until you send them.'; return }
  await booted; if (!D) return;
  uid = await user.id(); editor = (await user.canEdit()) ?? false; $('toResults').hidden = !editor;
  if (uid) try { const s = await d.doc('votes/' + uid).get(); if (s.exists) stored = s.data().sessions || {}; db = d; canStart(); if (!$('hub').hidden) drawTasks(); if (me.cur?.ans.length || (me.last && me.saved !== me.last)) save() } catch {}
  if (editor) db = d;
  if (location.hash === '#admin' && editor) $('toResults').click();
})().catch(() => {});
}
