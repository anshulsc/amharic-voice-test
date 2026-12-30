{
const $ = id => document.getElementById(id), all = q => document.querySelectorAll(q), esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const ic = (n, s = 16) => `<svg class="ic" width="${s}" height="${s}" aria-hidden="true"><use href="#i-${n}"/></svg>`;
const OPTS = ['A much better', 'A slightly better', 'No difference', 'B slightly better', 'B much better'];
const MOS_OPTS = [[1, 'Very unnatural'], [2, 'Unnatural'], [3, 'Fair'], [4, 'Natural'], [5, 'Human-like']];
const FAULTS = { word: 'Wrong or missing word', number: 'Number read wrong', gemination: 'Sound too short or long', robotic: 'Robotic or flat', rhythm: 'Odd pauses or speed', noise: 'Noise or glitch' };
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
const LEVELS = { native: 'First language', fluent: 'Fluently', some: 'A little or not at all' }, GEAR = { headphones: 'Headphones', speakers: 'Speakers', phone: 'Phone speaker' };
const STORE = 'tts-blind-v2';
let D, db = null, uid = null, editor = false, me = { lid: crypto.randomUUID(), sessions: {}, cur: null, name: '', revealed: [] };
try { me = { ...me, ...JSON.parse(localStorage.getItem(STORE) || '{}') } } catch {}
let away = false; // another tab has taken over, so this one must not write
const keep = () => { if (!away) try { localStorage.setItem(STORE, JSON.stringify(me)) } catch {} };

/* Pages, the top bar, and panels that cover the page on a small screen */
const PAGES = ['intro', 'hub', 'guide', 'mos', 'test', 'elsewhere', 'done', 'results'], at = () => document.body.dataset.at;
const show = id => {
  stop(); sheet(null); keysOpen(false); clearTimeout(hop);
  for (const s of PAGES) $(s).hidden = s !== id;
  $('work').hidden = id !== 'mos' && id !== 'test'; $('fb').hidden = id !== 'test';
  document.body.dataset.at = id; bar(); if (id !== 'intro' && id !== 'elsewhere') hold(); scrollTo(0, 0);
};
function bar() {
  const p = at(), work = p === 'mos' || p === 'test', none = p === 'intro' || p === 'elsewhere';
  $('home').hidden = none || p === 'hub'; $('toGuide').hidden = none || p === 'guide'; $('whoami').hidden = none; $('whoName').textContent = me.name.trim();
  $('crumb').hidden = !(work || p === 'guide' || p === 'done'); $('brand').hidden = !$('crumb').hidden;
  $('crumbLang').textContent = LANGS[work ? tongueNow() : me.lang] || '';
  if (p === 'guide') $('crumbPart').textContent = 'Guidelines';
  if (work) { const x = plan().find(x => x.s?.sid === me.cur.sid); $('crumbPart').textContent = `Part ${x?.no || 1}, ${WHAT[me.cur.type === 'mos' ? 'mos' : 'ab']}` }
  files(); paintSaved();
}
/* Light unless the listener chooses dark. The page head applies it before anything is drawn. */
const themed = t => { document.documentElement.dataset.theme = t; for (const b of all('.themer')) { b.innerHTML = ic(t === 'dark' ? 'sun' : 'moon'); b.title = `Switch to ${t === 'dark' ? 'light' : 'dark'} colours`; b.setAttribute('aria-label', b.title) } };
themed(document.documentElement.dataset.theme || 'light');
all('.themer').forEach(b => b.onclick = () => { const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; themed(t); try { localStorage.setItem('tts-theme', t) } catch {} });
// A panel over the page. Everything behind it is out of reach until it closes.
let opener = null;
function sheet(id) {
  all('[data-held]').forEach(e => { e.inert = false; delete e.dataset.held }); all('.sheet.open').forEach(e => e.classList.remove('open'));
  if (!id) { opener?.focus?.({ preventScroll: true }); opener = null; return }
  const el = $(id); opener = document.activeElement; el.classList.add('open'); el.scrollTop = 0;
  for (let e = el; e !== document.body; e = e.parentElement) for (const s of e.parentElement.children) if (s !== e && !s.inert) { s.inert = true; s.dataset.held = '' }
  el.querySelector('.sheet-head button').focus({ preventScroll: true });
}
for (const w of [860, 1180]) matchMedia(`(max-width:${w}px)`).addEventListener('change', () => sheet(null));
const KEYS = { mos: [['Space', 'Play the clip'], ['1 to 5', 'Give a score'], ['Enter', 'Go on'], ['← →', 'Move between clips'], ['F', 'Flag for later']], test: [['A', 'Play voice A'], ['B', 'Play voice B'], ['1 to 5', 'Choose an answer'], ['Enter', 'Go on'], ['← →', 'Move between pairs'], ['F', 'Flag for later']] };
function keysOpen(on) { $('keys').hidden = !on; $('toKeys').setAttribute('aria-expanded', on); if (on) $('keys').innerHTML = '<h2>Keyboard shortcuts</h2>' + KEYS[at()].map(([k, t]) => `<p><span>${t}</span><kbd>${k}</kbd></p>`).join('') }
$('toKeys').onclick = () => keysOpen($('keys').hidden);
document.addEventListener('click', e => {
  const b = e.target.closest('[data-sheet]'); if (b) return sheet(b.dataset.sheet || null);
  if (!e.target.closest('.pop')) keysOpen(false);
});
// Settings that appear in more than one place.
const wants = { auto: () => me.auto !== false, next: () => !!me.next };
const paintSets = () => all('[data-set]').forEach(b => b.checked = wants[b.dataset.set]()); paintSets();
all('[data-set]').forEach(b => b.onchange = () => { me[b.dataset.set] = b.checked; keep(); paintSets() });

addEventListener('storage', e => { if (e.key !== STORE || away) return; away = true; if ($('results').hidden) show('elsewhere') });

/* Playback: a clip counts as heard only when it has played through without skipping */
const player = new Audio(), urls = {}; let on = null, raf = 0, loading = false, hop = 0;
const grab = (id, tries = 3) => fetch(`audio/${id}.mp3`).then(r => { if (!r.ok) throw Error(r.status); return r.blob() }).catch(e => { if (tries < 2) throw e; return new Promise(r => setTimeout(r, 700)).then(() => grab(id, tries - 1)) });
// The whole clip is fetched before it plays, so a slow connection cannot put gaps into the speech.
const load = id => urls[id] ||= grab(id).then(b => URL.createObjectURL(new Blob([b], { type: 'audio/mpeg' })), e => { delete urls[id]; throw e });
const isSide = s => s === 0 || s === 1, isMos = s => s === 'mos', isVoice = s => isSide(s) || isMos(s);
const box = s => isMos(s) ? $('one').firstElementChild : isSide(s) ? $('two').children[s] : null, heardAt = s => isMos(s) ? mdraft.heard : draft.heard[s];
const voiceHtml = s => { const m = isMos(s), l = m ? '' : 'AB'[s], id = m ? 'Mos' : l; return `<div class="voice">${m ? '' : `<b aria-hidden="true">${l}</b>`}<button class="btn play" id="play${id}" data-hear="${s}" aria-describedby="st${id}">${ic('play')}<span></span>${m ? '' : `<kbd aria-hidden="true">${l}</kbd>`}</button><span class="track" aria-hidden="true"><i class="p"></i></span><span class="st" id="st${id}" role="status"></span></div>` };
// The play button and the words next to it, for whatever state the clip is in.
function face(s, bad) {
  const el = box(s); if (!el) return;
  const live = on === s, run = live && !loading && !player.paused, h = !!heardAt(s), l = isMos(s) ? '' : ' ' + 'AB'[s], st = el.querySelector('.st'), b = el.querySelector('.play');
  el.classList.toggle('done', h); b.querySelector('use').setAttribute('href', run ? '#i-pause' : '#i-play');
  b.querySelector('span').textContent = (run ? 'Pause' : live && !loading ? 'Continue' : h && !l ? 'Play again' : 'Play') + l;
  st.className = 'st' + (bad ? ' bad' : !live && h ? ' ok' : '');
  all(`.replay[data-hear="${s}"]`).forEach(r => { r.querySelector('use').setAttribute('href', run ? '#i-pause' : '#i-play'); r.querySelector('span').textContent = isMos(s) ? (run ? 'Pause' : 'Play the clip') : (run ? 'Pause' : 'Play') + l });
  st.innerHTML = bad ? 'Did not load' : live ? (loading ? 'Loading' : run ? 'Playing' : 'Paused') : h ? ic('check') + '<span>Heard</span>' : 'Not heard yet';
  if (!live) el.querySelector('.p').style.width = h ? '100%' : '0';
}
const mark = (b, now) => { b.classList.toggle('on', now); b.querySelector('use')?.setAttribute('href', now ? '#i-stop' : '#i-play'); const s = b.querySelector('span'); if (s) s.textContent = now ? 'Stop' : b.dataset.say || 'Play'; if (b.dataset.name) b.setAttribute('aria-label', (now ? 'Stop ' : 'Play ') + b.dataset.name) };
function stop() {
  const was = on; player.pause(); cancelAnimationFrame(raf); loading = false; on = null; clearTimeout(hop);
  if (isVoice(was)) face(was); if (was === 'volume') $('volBar').style.width = 0;
  all('[data-c].on').forEach(b => mark(b, false)); dash.playing(null);
}
function tick() {
  const el = isVoice(on) ? box(on)?.querySelector('.p') : on === 'volume' ? $('volBar') : on === null ? null : $('plBar').firstElementChild; if (!el) return;
  if (player.duration) el.style.width = 100 * player.currentTime / player.duration + '%';
  raf = requestAnimationFrame(tick);
}
async function play(side, id) {
  if (on === side && loading) return;
  if (on === side) {
    if (!isVoice(side)) return stop();
    if (player.paused) { player.play(); tick() } else player.pause();
    face(side); return ready();
  }
  stop(); on = side; loading = true;
  if (isVoice(side)) { box(side).querySelector('.p').style.width = 0; face(side); ready() }
  try {
    const url = await load(id); if (on !== side) return;
    loading = false; player.src = url; await player.play(); if (on !== side) return;
    if (isVoice(side)) { face(side); tick(); ready() }
    else { if (side !== 'volume') dash.playing(side); tick() }
  } catch (e) {
    if (on !== side || e.name === 'AbortError') return;
    stop();
    if (isVoice(side)) { face(side, true); ready(); tell('The clip did not load. Check your internet, then play it again.', 'warn') }
    else if (side === 'volume') $('volSays').textContent = 'The sound did not start. Tap Play again.';
    else all('[data-c]').forEach(b => { if (b.dataset.c === side && b.querySelector('span')) b.querySelector('span').textContent = 'Retry' });
  }
}
const hear = s => { clearTimeout(hop); return isMos(s) ? play('mos', mosItem().clip) : play(s, trial()[s + 1]) };
$('work').addEventListener('click', e => { const b = e.target.closest('[data-hear]'); if (b) hear(b.dataset.hear === 'mos' ? 'mos' : +b.dataset.hear) });
player.onended = () => {
  const s = on;
  if (!isVoice(s)) { stop(); if (s === 'volume') toned(); return }
  if (isMos(s)) mdraft.heard++; else draft.heard[s]++;
  keep(); stop(); record(); ready();
  if (isMos(s) || draft.heard[1 - s]) return;
  const now = me.cur.at; box(1 - s).querySelector('.st').textContent = 'Up next';
  setTimeout(() => { if (on === null && !$('test').hidden && me.cur?.at === now && !draft.heard[1 - s]) hear(1 - s) }, 700);
};
// Paused from outside the page, for example when headphones are unplugged.
player.onpause = () => { if (isVoice(on) && !loading && player.paused && !player.ended) { face(on); ready() } };
player.ontimeupdate = () => { if (player.duration) $('plBar').firstChild.style.width = 100 * player.currentTime / player.duration + '%' };

/* Test your sound: a few tones, as loud as the clips. No voice, so nobody hears one of the test before it counts. */
let tones = 0;
function toneClip() {
  tones = 2 + Math.floor(Math.random() * 4); const rate = 16000, long = .3, step = .6, n = Math.round(rate * (.2 + tones * step)), v = new DataView(new ArrayBuffer(44 + 2 * n)), text = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  text(0, 'RIFF'); v.setUint32(4, 36 + 2 * n, true); text(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true); v.setUint32(28, 2 * rate, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); text(36, 'data'); v.setUint32(40, 2 * n, true);
  for (let i = 0; i < n; i++) { const t = i / rate - .2, u = t - Math.floor(t / step) * step; v.setInt16(44 + 2 * i, t >= 0 && u < long ? 2600 * Math.min(1, u / .02, (long - u) / .02) * Math.sin(2 * Math.PI * 660 * u) : 0, true) }
  return URL.createObjectURL(new Blob([v], { type: 'audio/wav' }));
}
function toned() { $('volAsk').hidden = false }
$('vol').onclick = () => { if (on === 'volume') return stop(); urls.tones?.then(URL.revokeObjectURL); urls.tones = Promise.resolve(toneClip()); $('volSays').textContent = ''; $('volAsk').hidden = true; all('[name=tones]').forEach(x => x.checked = false); play('volume', 'tones') };
$('volAsk').onchange = e => { const ok = +e.target.value === tones; $('volSays').className = ok ? 'ok' : ''; $('volSays').textContent = ok ? 'Right. Your sound works.' : 'Not quite. Turn it up a little and play again.' };

/* Parts and tasks */
const tasks = () => D.tasks?.length ? D.tasks : [{ id: 's' + (D.from || 0), from: D.from || 0, to: D.sets.length }];
const taskOf = set => tasks().find(t => set >= t.from && set < t.to);
const LANGS = { am: 'Amharic', om: 'Afaan Oromo', ti: 'Tigrinya', so: 'Somali', en: 'English' }, OWN = { am: 'አማርኛ, Amharic' }, tongue = t => t?.lang || 'am', langs = () => [...new Set(tasks().map(tongue))];
const mine = (lang = me.lang) => tasks().filter(t => tongue(t) === lang);
const mosPool = (lang = me.lang) => D?.mos?.[lang] || [];
// Part 1 shows a sentence for every clip of a language or for none, so that a missing one cannot tell clips apart.
const mosSaid = (clip, lang) => mosPool(lang).every(m => m.text) ? mosPool(lang).find(m => m.clip === clip)?.text || '' : '';
const listed = () => mine().length > 1 || !!mine()[0]?.lang || mosPool().length > 0;
const size = t => D.sets[t.from].length, minutes = t => t.min || Math.max(1, Math.round(size(t) * 12 / 34)), mosMin = lang => Math.max(1, Math.ceil(mosPool(lang).length / 4)), sum = (l, f) => l.reduce((n, x) => n + f(x), 0);
const setLang = l => { if (me.lang !== l) { if (me.lang) me.lv = null; me.lang = l } };
const low = s => (s || '').trim().toLowerCase();
const allSessions = () => Object.entries({ ...stored, ...me.sessions, ...(me.cur ? { [me.cur.sid]: me.cur } : {}) }).map(([sid, s]) => ({ ...s, sid }));
const best = l => l.sort((x, y) => !!y.done - !!x.done || y.ans.length - x.ans.length)[0], own = s => Array.isArray(s.ans) && low(s.name) === low(me.name) && valid(s);
// This person's set in a part: a finished one if there is one, otherwise the one with the most answers.
const mineIn = t => best(allSessions().filter(s => s.type !== 'mos' && s.set >= t.from && s.set < t.to && own(s)));
const mineMos = (lang = me.lang) => best(allSessions().filter(s => s.type === 'mos' && (s.lang || 'am') === lang && own(s)));
const mix = s => { let h = 7; for (const c of s) h = Math.imul(h ^ c.codePointAt(0), 0x5bd1e995); h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; h = Math.imul(h, 0x297a2d39); return (h ^ h >>> 15) >>> 0 };
const myMosItems = (lang = me.lang) => [...mosPool(lang)].sort((a, b) => mix(low(me.name) + a.clip) - mix(low(me.name) + b.clip));
const myTasks = () => mine().map(t => ({ t, s: mineIn(t), size: size(t) })).sort((x, y) => !!y.s - !!x.s || (x.s ? (x.s.started || '').localeCompare(y.s.started || '') : mix(low(me.name) + x.t.id) - mix(low(me.name) + y.t.id)));
// The same neutral words for every comparison. What a part is about would hint at the answer we hope for.
const WHAT = { mos: 'score one voice from 1 to 5', ab: 'compare two voices' }, cap = s => s[0].toUpperCase() + s.slice(1);
// Every part of this language, in this person's own order.
function plan() {
  const m = mosPool().length, l = m ? [{ kind: 'mos', s: mineMos(), size: m, min: mosMin() }] : [];
  for (const x of myTasks()) l.push({ kind: 'ab', ...x, min: minutes(x.t) });
  return l.map((p, i) => { const n = p.s?.ans.length || 0; return { ...p, no: i + 1, n, fin: !!p.s && (!!p.s.done || n >= p.size), unit: p.kind === 'mos' ? 'clip' : 'pair' } });
}
const total = l => ({ done: sum(l, p => p.n), all: sum(l, p => p.size), fin: l.filter(p => p.fin).length, left: sum(l, p => p.fin ? 0 : p.min * (1 - p.n / p.size)) });
const upNext = (l = plan()) => l.find(p => p.kind === 'mos' && !p.fin) || l.find(p => p.s && !p.fin) || l.find(p => !p.s);
const about = m => `about ${Math.max(1, Math.round(m))} minute${Math.round(m) > 1 ? 's' : ''}`;
const enter = p => p.kind === 'mos' ? openMos() : openTask(p.t);
const partAttr = p => p.kind === 'mos' ? 'data-mos="1"' : `data-task="${esc(p.t.id)}"`;
function drawTasks() {
  const l = plan(), n = total(l), next = upNext(l), name = me.name.trim();
  const row = p => {
    const word = p.fin ? 'Review' : p.n ? 'Carry on' : 'Start', state = p.fin ? ['ok', ic('check', 13) + 'Done'] : p.n ? ['run', 'In progress'] : ['', 'Not started'];
    return `<li><b>Part ${p.no}</b><span class="what">${cap(WHAT[p.kind])}</span><span class="prog"><span class="pbar${p.fin ? ' ok' : ''}"><i style="width:${100 * p.n / p.size}%"></i></span><span>${p.n} of ${p.size}</span></span><span class="when mut">${p.min} min</span><span class="state"><span class="chip ${state[0]}">${state[1]}</span></span><span class="act"><button ${partAttr(p)} class="btn" aria-label="${word} part ${p.no}">${word}</button></span></li>`;
  };
  const go = !next ? `<div id="carry" class="fin"><div><b>All done. Thank you, ${esc(name)}</b><span>You can still review any part and change an answer.</span></div></div>`
    : `<div id="carry"><div><b>${next.n ? `You stopped in part ${next.no}, with ${next.n} of ${next.size} done` : `${n.done ? 'Next is' : 'Start with'} part ${next.no}, ${next.size} ${next.unit}s`}</b><span>${cap(WHAT[next.kind])}. ${cap(about(next.min * (1 - next.n / next.size)))}${next.n ? ' left in this part' : ''}.</span></div><button class="go" ${partAttr(next)}>${next.n ? 'Carry on' : 'Start'}</button></div>`;
  all('.tasklist').forEach(e => e.innerHTML = !l.length ? '' : go + `<ol class="tasks"><li aria-hidden="true"><span>Part</span><span>What you do</span><span>Progress</span><span>Time</span><span>Status</span><span></span></li>${l.map(row).join('')}</ol>`);
  all('.total').forEach(e => e.textContent = `${n.done} of ${n.all} answers done. ${n.fin} of ${l.length} ${l.length === 1 ? 'part' : 'parts'} finished.${next ? ` ${cap(about(n.left))} left.` : ''}`);
  const lv = l.find(p => p.s?.level)?.s.level || me.lv, gr = l.find(p => p.s?.gear)?.s.gear || me.gr;
  $('youAre').innerHTML = [['Username', name], [LANGS[me.lang] || 'Language', LEVELS[me.lv || lv] || 'Not said'], ['Listening on', GEAR[me.gr || gr] || 'Not said']].map(([a, b]) => `<dt>${esc(a)}</dt><dd>${esc(b)}</dd>`).join('');
  $('hubLangBox').hidden = langs().length < 2; $('hubLang').innerHTML = langs().map(x => `<option value="${esc(x)}" ${x === me.lang ? 'selected' : ''}>${esc(OWN[x] || LANGS[x] || x)}</option>`).join('');
  const f = l.flatMap(p => flagsOf(p)); $('flagCard').hidden = !f.length; $('flagList').innerHTML = flagRows(f, false);
  hubSave(); files();
}
$('hubLang').onchange = e => { setLang(e.target.value); const s = plan().find(p => p.s?.level)?.s; if (s) me.lv = s.level; keep(); describe(); if (plan().some(p => p.s)) return drawTasks(); show('intro'); canStart() };
// Flags stay on this device. They are a reminder for the listener, not an answer.
const flagsOf = p => { const l = p.s?.flags || []; if (!l.length) return []; const keys = p.kind === 'mos' ? myMosItems(p.s.lang).map(x => x.clip) : D.sets[p.s.set].map(t => t[1] + ',' + t[2]); return l.map(k => ({ p, k, n: keys.indexOf(k) })).filter(x => x.n >= 0).sort((x, y) => x.n - y.n) };
const flagRows = (l, done) => l.slice(0, 8).map(x => { const a = x.p.s.ans.find(a => x.p.kind === 'mos' ? a.c === x.k : a.a + ',' + a.b === x.k), said = !a ? 'No answer yet' : x.p.kind === 'mos' ? `You gave it ${a.r}, ${MOS_OPTS[a.r - 1][1].toLowerCase()}` : `You said: ${OPTS[a.p + 2]}`; return `<li>${ic('flag')}<span><b>${done ? '' : `Part ${x.p.no}, `}${done ? cap(x.p.unit) : x.p.unit} ${x.n + 1}</b><br><small>${said}</small></span><button class="btn sm" data-goto="${esc(x.p.s.sid)}|${x.n}">Listen again</button>${done ? `<button class="ghost sm" data-unflag="${esc(x.p.s.sid)}|${esc(x.k)}">Keep my answer</button>` : ''}</li>` }).join('');
document.addEventListener('click', e => {
  const g = e.target.closest('[data-goto]'), u = e.target.closest('[data-unflag]');
  if (g) { const [sid, n] = g.dataset.goto.split('|'), p = plan().find(p => p.s?.sid === sid); if (p) { enter(p); go(+n) } }
  if (u) { const [sid, k] = u.dataset.unflag.split('|'), s = me.cur?.sid === sid ? me.cur : me.sessions[sid]; if (s) { s.flags = (s.flags || []).filter(x => x !== k); keep() } finish(false) }
});
// Records what is on the screen before going anywhere else.
const putAway = () => { if (me.cur && !$('work').hidden) leave() };
/* A tester's own answers as a file: the raw sessions, which the dashboard can load, and the same answers in words. */
const myAnswers = () => allSessions().filter(s => s.ans?.length && own(s));
function myFile() {
  const l = myAnswers(), raw = Object.fromEntries(l.map(s => [s.sid, bare(s)])), secs = x => Math.round((x.ms || 0) / 100) / 10;
  const answers = l.flatMap(s => s.type === 'mos'
    ? s.ans.map(x => ({ test: 'rate one voice', language: LANGS[s.lang || 'am'], sentence: mosSaid(x.c, s.lang || 'am'), clip: x.c, rating: x.r, rating_words: MOS_OPTS[x.r - 1]?.[1] || '', problems: (x.t || []).map(k => FAULTS[k]), comment: x.n || '', plays: x.plays, seconds: secs(x) }))
    : s.ans.map(x => ({ test: 'compare two voices', language: LANGS[tongue(taskOf(s.set))], sentence: D.texts[D.sets[s.set].find(t => t[1] === x.a && t[2] === x.b)?.[0]] || '', clip_a: x.a, clip_b: x.b, choice: OPTS[x.p + 2], problems_a: (x.ta || []).map(k => FAULTS[k]), problems_b: (x.tb || []).map(k => FAULTS[k]), comment_a: x.na, comment_b: x.nb, plays: x.plays, seconds: secs(x) })));
  return { format: 'voice-test-answers', version: 1, saved: new Date().toISOString(), username: me.name.trim(), lid: me.lid, sessions: raw, answers };
}
const files = () => { const none = !D || at() === 'elsewhere' || !myAnswers().length; all('.myjson,.mycode').forEach(e => e.hidden = none) };
const said = (b, t) => { const s = b.querySelector('span') || b, was = b.dataset.was ||= s.textContent; u = b.querySelector('use'), pic = u && (b.dataset.pic ||= u.getAttribute('href')); s.textContent = t; u?.setAttribute('href', '#i-check'); clearTimeout(b.back); b.back = setTimeout(() => { s.textContent = was; u?.setAttribute('href', pic) }, 2500) };
all('button.myjson').forEach(b => b.onclick = () => {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(myFile(), null, 2)], { type: 'application/json' }));
  a.download = `voice-test-${low(me.name).replace(/[^\p{L}\p{N}_-]+/gu, '-')}-${new Date().toISOString().slice(0, 10)}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  said(b, 'Saved to your downloads');
});
const codes = () => [...Object.values(me.sessions), ...(me.cur ? [me.cur] : [])].filter(x => x.ans?.length).map(x => encode({ lid: me.lid, sid: x.sid, s: bare(x) })).join('\n');
all('button.mycode').forEach(b => b.onclick = async () => { try { await navigator.clipboard.writeText(codes()); said(b, 'Copied') } catch { byHand() } });

/* Opening a part */
const parkCur = () => { if (me.cur) { me.sessions[me.cur.sid] = me.cur; me.cur = null } };
const isM = (s = me.cur) => s?.type === 'mos', tongueNow = () => isM() ? me.cur.lang || 'am' : tongue(taskOf(me.cur.set));
const count = (s = me.cur) => isM(s) ? mosPool(s.lang || 'am').length : D.sets[s.set].length;
const has = (n = me.cur.at) => (isM() ? mosGiven(n) : given(n)) >= 0;
// The next one without an answer, going round, not counting the one on the screen.
const nextOpen = () => { const all = count(); for (let i = 1; i < all; i++) { const n = (me.cur.at + i) % all; if (!has(n)) return n } return null };
function openPart(s, page, draw) {
  if (me.cur && me.cur.sid !== s?.sid) parkCur();
  if (!me.cur) { me.cur = me.sessions[s.sid] || { ...s, at: 0, drafts: {} }; delete me.sessions[s.sid] }
  if (!(me.cur.at >= 0 && me.cur.at < count())) me.cur.at = 0;
  // A finished part opens at its beginning, any other at the first one that still needs an answer.
  if (me.cur.done) me.cur.at = 0; else if (has()) me.cur.at = nextOpen() ?? me.cur.at;
  me.cur.level = me.lv || me.cur.level; me.cur.gear = me.gr || me.cur.gear; filt = 'all'; keep(); show(page); draw();
}
function openTask(t) { putAway(); wake(); const s = mineIn(t); if (!s) { parkCur(); return begin(t) } openPart(s, 'test', pair) }
function openMos() {
  if (!mosPool().length) return;
  putAway(); wake(); let s = mineMos();
  if (!s) { parkCur(); s = me.cur = { sid: 'mos_' + me.lang + '_' + crypto.randomUUID().slice(0, 8), type: 'mos', lang: me.lang, name: me.name.trim(), level: me.lv || '', gear: me.gr || '', started: new Date().toISOString(), after: me.revealed.includes(low(me.name)), ans: [], at: 0, drafts: {} } }
  openPart(s, 'mos', renderMos);
}
const pickPart = e => { const b = e.target.closest('[data-mos],[data-task]'); if (!b) return; if (b.getAttribute('aria-current')) return sheet(null); b.dataset.mos ? openMos() : openTask(tasks().find(t => t.id === b.dataset.task)); return true };
all('.tasklist').forEach(e => e.onclick = pickPart);

/* One clip or pair at a time. Part 1 scores a single voice, every other part compares two. */
let mdraft, draft, filt = 'all', praise = 0; // praise: until when a message stays readable although the next clip already plays
const mosItem = (n = me.cur.at) => myMosItems(me.cur.lang)[n], mosGiven = (n = me.cur.at) => { const c = mosItem(n)?.clip; return me.cur.ans.findIndex(x => x.c === c) };
const trial = (n = me.cur.at) => D.sets[me.cur.set][n], given = (n = me.cur.at) => me.cur.ans.findIndex(x => x.a === trial(n)[1] && x.b === trial(n)[2]);
const lacks = () => !draft.heard[0] ? 0 : !draft.heard[1] ? 1 : null;
const due = () => isM() ? (mdraft.heard ? null : 'mos') : lacks(), answered = () => isM() ? !!mdraft.r : draft.p !== null; // what still has to be heard, and whether an answer is chosen
const following = () => me.cur.done ? (me.cur.at + 1 < count() ? me.cur.at + 1 : null) : nextOpen(); // a finished part is read through in order
const unitOf = (M = isM()) => M ? 'Clip' : 'Pair', draw = () => isM() ? renderMos() : pair();
const shape = x => JSON.stringify([x.p, x.ta, x.tb, x.na, x.nb]);
// Puts the answer on the screen into this person's answers, as soon as it is complete. Until they move on, it keeps its time and plays up to date.
function record() {
  const M = isM(), d = M ? mdraft : draft; d.ms += Date.now() - d.from; d.from = Date.now();
  if (due() !== null || !answered()) return keep();
  if (M) {
    const i = mosGiven(), n = d.n.trim(), x = { c: mosItem().clip, r: d.r, plays: d.heard, ms: d.ms, ...(d.t.length ? { t: d.t } : {}), ...(n ? { n } : {}) };
    if (i < 0) me.cur.ans.push(x); else me.cur.ans[i] = x;
    unsent = true;
  } else {
    const t = trial(), i = given(), x = { a: t[1], b: t[2], p: d.p, ta: d.t[0], tb: d.t[1], na: d.note[0].trim(), nb: d.note[1].trim(), plays: d.heard, ms: d.ms }, other = i >= 0 && shape(x) !== shape(me.cur.ans[i]);
    if (i < 0) me.cur.ans.push(x);
    else if (other && me.cur.blind > i) { me.cur.ans.splice(i, 1); me.cur.ans.push(x); me.cur.blind-- }
    else if (other || d.first) me.cur.ans[i] = x;
    else return keep();
    unsent = true;
  }
  keep();
}
function leave() { stop(); record(); if (has()) delete me.cur.drafts[me.cur.at]; keep(); if (unsent) save() }
function tell(text, kind = '') { const h = $(isM() ? 'mhint' : 'hint'); h.textContent = text; h.className = 'hint ' + kind; clearTimeout(tell.t); if (kind) { praise = Date.now() + 2500; tell.t = setTimeout(() => { if (!$('work').hidden) ready() }, 2600) } }
// The main button always names the next thing to do.
function ready() {
  const M = isM(), d = due(), full = answered(), busy = d !== null && (loading || isVoice(on) && !player.paused), l = s => M ? '' : ' ' + 'AB'[s], b = $(M ? 'mnext' : 'next');
  b.firstElementChild.textContent = busy ? 'Playing' + l(on) : d !== null ? (on === d ? 'Continue' + l(d) : M ? 'Play the clip' : d ? 'Listen to B' : 'Listen to both') : !full ? (M ? 'Choose a score' : 'Choose an answer') : following() === null ? 'Finish' : 'Next ' + unitOf(M).toLowerCase();
  b.setAttribute('aria-disabled', busy || d === null && !full);
  $(M ? 'mscale' : 'scale').disabled = d !== null;
  if (M) { $('mn1').className = 'num ' + (d === null ? 'ok' : 'now'); $('mn2').className = 'num ' + (d !== null ? '' : full ? 'ok' : 'now') }
  all('[data-skip]').forEach(b => b.hidden = has() || nextOpen() === null);
  if (Date.now() < praise) return;
  tell(d !== null ? (M ? 'Listen to the end, then give it a score' : 'Listen to both, then choose') : !full ? (M ? 'Now give it a score' : 'Now choose an answer') : 'Answer saved. You can still change it');
}
/* The panel on the left: every part, and every clip or pair of this one. Numbers only, because some sentences come twice on purpose. */
const keyAt = (n = me.cur.at) => isM() ? mosItem(n).clip : trial(n)[1] + ',' + trial(n)[2], flagged = (n = me.cur.at) => (me.cur.flags || []).includes(keyAt(n));
function drawSide() {
  const M = isM(), l = plan(), t = total(l), size = count(), here = me.cur.at, unit = unitOf(M), p = l.find(p => p.s?.sid === me.cur.sid), n = me.cur.ans.length, every = Array.from({ length: size }, (_, i) => i);
  const begun = i => { const d = me.cur.drafts?.[i]; return !!d && (M ? d.heard > 0 : d.heard[0] + d.heard[1] > 0) }, lists = { all: every, todo: every.filter(i => !has(i)), flag: every.filter(i => flagged(i)) };
  all('.posn').forEach(e => e.textContent = `${unit} ${here + 1} of ${size}`); $('pos').textContent = `${unit} ${here + 1} of ${size}`; $('topline').firstElementChild.style.width = 100 * n / size + '%';
  $('sideName').textContent = p ? `Part ${p.no}, all ${unit.toLowerCase()}s` : `All ${unit.toLowerCase()}s`; $('sideGo').textContent = `Open ${unit.toLowerCase()} ${here + 1}`; $('nextBox').hidden = !M;
  $('allDone').textContent = `${t.done} of ${t.all} done`; $('allLeft').textContent = t.fin === l.length ? 'All parts finished' : `about ${Math.max(1, Math.round(t.left))} min left`; $('allBar').style.width = 100 * t.done / t.all + '%';
  $('parts').innerHTML = l.map(x => `<button ${partAttr(x)} class="${x.fin ? 'fin' : ''}" ${x === p ? 'aria-current="true"' : ''}><i>${x.fin ? ic('check') : x === p ? ic('right') : ''}</i><span>Part ${x.no}, ${x.kind === 'mos' ? 'score 1 to 5' : 'compare'}</span><em>${x.n} of ${x.size}</em></button>`).join('');
  $('sTitle').textContent = unit + 's'; $('sCount').textContent = `${n} of ${size} done`;
  for (const b of $('filter').children) { const f = b.dataset.f; b.textContent = `${{ all: 'All', todo: 'To do', flag: 'Flagged' }[f]} ${lists[f].length}`; b.setAttribute('aria-pressed', f === filt) }
  const focus = $('cells').contains(document.activeElement);
  $('cells').innerHTML = lists[filt].map(i => { const ok = has(i), half = !ok && begun(i), f = flagged(i); return `<button data-n="${i}" class="${ok ? 'ok' : half ? 'half' : ''}" ${i === here ? 'aria-current="true"' : ''} aria-label="${unit} ${i + 1}, ${ok ? 'done' : half ? 'started' : 'to do'}${f ? ', flagged' : ''}">${i + 1}${f ? ic('flag', 12) : ''}</button>` }).join('');
  if (focus) ($('cells').querySelector('[aria-current]') || $('cells').firstElementChild)?.focus({ preventScroll: true });
  $('noCells').hidden = lists[filt].length > 0; $('noCells').textContent = filt === 'flag' ? `Nothing is flagged. Use “Flag for later” when you want to hear a ${unit.toLowerCase()} again.` : 'Everything here is done.';
  const f = flagged(); all('[data-flag]').forEach(b => { b.setAttribute('aria-pressed', f); const s = b.querySelector('span'); if (s) s.textContent = f ? 'Flagged' : 'Flag for later' });
  all('[data-step]').forEach(b => b.disabled = !(here + +b.dataset.step in every)); $('mprev').disabled = $('prev').disabled = !here;
}
$('filter').onclick = e => { const f = e.target.dataset.f; if (f) { filt = f; drawSide() } };
$('cells').onclick = e => { const n = e.target.closest('[data-n]')?.dataset.n; if (n === undefined) return; +n === me.cur.at ? sheet(null) : go(+n) };
$('parts').onclick = pickPart;
const flag = () => { const k = keyAt(), l = me.cur.flags ||= [], i = l.indexOf(k); i < 0 ? l.push(k) : l.splice(i, 1); keep(); drawSide() };
const step = d => { const n = me.cur.at + d; if (n >= 0 && n < count()) go(n) };
all('[data-flag]').forEach(b => b.onclick = flag); all('[data-step]').forEach(b => b.onclick = () => step(+b.dataset.step));
$('mprev').onclick = $('prev').onclick = () => step(-1);
all('[data-skip]').forEach(b => b.onclick = () => { const n = nextOpen(), was = me.cur.at; if (n === null) return; go(n); tell(`${unitOf()} ${was + 1} is skipped. You find it again under “To do”`, 'warn'); if (me.auto !== false && untouched()) hear(due()) });
const untouched = () => isM() ? !mdraft.heard : !draft.heard[0] && !draft.heard[1];

/* Moving on */
function go(n) {
  const from = me.cur.at, had = me.cur.done ? -1 : me.cur.ans.length, began = !untouched() || answered(), unit = unitOf(); leave();
  const ok = has(from), done = me.cur.ans.length, size = count(); praise = 0; me.cur.at = n; sheet(null); draw(); scrollTo(0, 0);
  if (!ok && began) tell(`${unit} ${from + 1} is not finished. You find it again under “To do”`, 'warn');
  else if (had >= 0 && !go.told?.[me.cur.sid + done] && (done === size >> 1 || size - done === 5)) { (go.told ||= {})[me.cur.sid + done] = 1; tell(size - done === 5 ? 'Saved. Only 5 to go' : 'Saved. You are halfway', 'good') }
}
function onward() {
  const d = due(), M = isM(); clearTimeout(hop);
  if (d !== null) { if (!loading && !(isVoice(on) && !player.paused)) hear(d); return }
  if (!answered()) return tell(M ? 'Choose a score from 1 to 5' : 'Choose which voice sounds more natural', 'warn');
  const n = following(); if (n !== null) { go(n); if (me.auto !== false && untouched()) hear(due()); return }
  leave(); const s = me.cur; s.done = new Date().toISOString(); me.last = s.sid; me.sessions[s.sid] = s; me.cur = null; keep(); byHand.on = false; save(); finish();
}
$('mnext').onclick = $('next').onclick = onward;
function chose() { clearTimeout(hop); record(); if (has()) soon(); praise = 0; ready(); drawSide() }
const marked = n => n ? `${n} marked` : 'Optional';

/* Part 1 */
function renderMos() {
  me.cur.drafts ||= {}; if (!mosItem()) me.cur.at = 0;
  const n = me.cur.at, it = mosItem(), was = me.cur.ans[mosGiven()], lang = me.cur.lang || 'am';
  mdraft = me.cur.drafts[n] ||= was ? { heard: was.plays || 1, r: was.r, t: [...(was.t || [])], n: was.n || '', ms: was.ms || 0 } : { heard: 0, r: null, ms: 0 };
  mdraft.t ||= []; mdraft.n ||= ''; mdraft.from = Date.now();
  $('mline').textContent = mosSaid(it.clip, lang); $('mline').lang = $('mqNative').lang = lang; $('mqNative').textContent = COPY[lang]?.mosQNative || '';
  $('one').innerHTML = voiceHtml('mos');
  $('mopts').innerHTML = MOS_OPTS.map(([v, t]) => `<label><input type="radio" name="mr${n}" id="mr${v}" value="${v}" ${mdraft.r === v ? 'checked' : ''}><span class="f"><b>${v}</b><span>${t}</span></span></label>`).join('');
  $('mfaults').innerHTML = Object.entries(FAULTS).map(([k, v]) => `<label><input type="checkbox" id="m_${k}" value="${k}" ${mdraft.t.includes(k) ? 'checked' : ''}><span class="f">${v}</span></label>`).join('');
  $('mnote').value = mdraft.n; $('mprobN').textContent = marked(mdraft.t.length + !!mdraft.n.trim());
  face('mos'); ready(); drawSide(); ahead([it.clip], n);
}
// Has this clip ready first, then the one that comes next.
const ahead = (now, n) => { const get = l => l.reduce((p, c) => p.then(() => load(c)), Promise.resolve()).catch(() => {}); get(now).then(() => { if ($('work').hidden || me.cur?.at !== n) return; const f = following(); if (f !== null) get(isM() ? [mosItem(f).clip] : trial(f).slice(1, 3)) }) };
$('mopts').addEventListener('change', e => { mdraft.r = +e.target.value; chose(); if (me.next && following() !== null) hop = setTimeout(onward, 900) });
$('mfaults').addEventListener('change', () => { mdraft.t = [...$('mfaults').querySelectorAll(':checked')].map(x => x.value); $('mprobN').textContent = marked(mdraft.t.length + !!mdraft.n.trim()); chose() });
$('mnote').addEventListener('input', e => { mdraft.n = e.target.value; $('mprobN').textContent = marked(mdraft.t.length + !!mdraft.n.trim()); wrote() });
$('mprob').addEventListener('focusin', () => clearTimeout(hop));
const wrote = () => { clearTimeout(hop); record(); if (has()) soon() };

/* Parts 2 and up */
function pair() {
  if (me.cur.draft) { (me.cur.drafts ||= {})[me.cur.ans.length] = me.cur.draft; me.cur.draft = null }
  me.cur.drafts ||= {}; if (!trial()) { me.cur.at = count() - 1; me.cur.at = nextOpen() ?? count() - 1 }
  const n = me.cur.at, t = trial(), was = me.cur.ans[given()], lang = tongueNow(), en = D.en?.[t[0]] || '';
  draft = me.cur.drafts[n] ||= was ? { heard: [...was.plays], p: was.p, t: [[...was.ta], [...was.tb]], note: [was.na, was.nb], ms: was.ms } : { heard: [0, 0], p: null, t: [[], []], note: ['', ''], ms: 0 };
  draft.ms ||= 0; draft.from = Date.now(); if (!was) draft.first = true;
  $('line').textContent = D.texts[t[0]]; $('line').lang = $('qNative').lang = lang; $('qNative').textContent = COPY[lang]?.abQNative || '';
  $('toEn').hidden = !en; $('toEn').textContent = me.en === false ? 'Show English' : 'Hide English'; $('toEn').setAttribute('aria-pressed', me.en !== false); $('en').textContent = me.en === false ? '' : en;
  $('two').innerHTML = voiceHtml(0) + voiceHtml(1);
  $('opts').innerHTML = OPTS.map((o, i) => `<label><input type="radio" name="p${n}" id="p${i}" value="${i - 2}" ${draft.p === i - 2 ? 'checked' : ''}><span class="f">${o}<kbd aria-hidden="true">${i + 1}</kbd></span></label>`).join('');
  $('notes').innerHTML = `<table class="t"><thead><tr><th scope="col">Problem</th><th scope="col">A</th><th scope="col">B</th></tr></thead><tbody>${Object.entries(FAULTS).map(([k, v]) => `<tr><th scope="row">${v}</th>${['A', 'B'].map((l, s) => `<td><label><input type="checkbox" id="x${l}${k}" data-s="${s}" value="${k}" aria-label="${v}, voice ${l}" ${draft.t[s].includes(k) ? 'checked' : ''}></label></td>`).join('')}</tr>`).join('')}</tbody></table>` + ['A', 'B'].map((l, s) => `<label class="note"><span>Comment on ${l}</span><textarea id="note${l}" data-s="${s}" rows="2" maxlength="600" placeholder="In any language">${esc(draft.note[s])}</textarea></label>`).join('');
  paintMarks(); face(0); face(1); ready(); drawSide(); ahead(t.slice(1, 3), n);
}
const paintMarks = () => $('fbN').textContent = marked(draft.t[0].length + draft.t[1].length + draft.note.filter(x => x.trim()).length);
$('toEn').onclick = () => { me.en = me.en === false; keep(); const en = D.en[trial()[0]]; $('en').textContent = me.en ? en : ''; $('toEn').textContent = me.en ? 'Hide English' : 'Show English'; $('toEn').setAttribute('aria-pressed', me.en) };
$('opts').addEventListener('change', e => { draft.p = +e.target.value; chose() });
$('notes').addEventListener('input', e => { if (e.target.tagName === 'TEXTAREA') { draft.note[e.target.dataset.s] = e.target.value; paintMarks(); wrote() } });
$('notes').addEventListener('change', e => { if (e.target.type === 'checkbox') { const s = e.target.dataset.s; draft.t[s] = [...$('notes').querySelectorAll(`[data-s="${s}"]:checked`)].map(x => x.value); paintMarks(); chose() } });

addEventListener('keydown', e => {
  const open = document.querySelector('.sheet.open');
  if (e.key === 'Escape') { if (!$('keys').hidden) { keysOpen(false); $('toKeys').focus() } else if (open) sheet(null); return }
  if ($('work').hidden || open || /TEXTAREA|SELECT/.test(e.target.tagName) || (e.target.type === 'checkbox' && e.key === ' ') || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
  const k = e.key.toLowerCase(), M = isM(), onButton = document.activeElement.tagName === 'BUTTON';
  if (k === 'arrowleft' || k === 'arrowright') { if (e.target.type !== 'radio') { e.preventDefault(); step(k === 'arrowright' ? 1 : -1) } } // between the answers, arrows change the answer
  else if (/^[1-5]$/.test(k)) $(M ? 'mr' + k : 'p' + (k - 1)).click();
  else if (k === 'f') flag();
  else if (k === 'enter') { if (!onButton) { e.preventDefault(); onward() } }
  else if (M && (k === 'p' || k === ' ' && !onButton)) { e.preventDefault(); hear('mos') }
  else if (!M && (k === 'a' || k === 'b')) hear(+(k === 'b'));
});

/* Guidelines, from anywhere and back to the same place */
let cameFrom = 'hub';
function guide() {
  if (at() === 'guide') return; cameFrom = at(); putAway(); sheet(null);
  const off = mosPool().length ? 1 : 0, last = off + mine().length; $('g-five').hidden = !off; $('gParts').textContent = last === off + 1 ? `Part ${last}` : `Parts ${off + 1} to ${last}`; $('gAm').hidden = me.lang !== 'am';
  $('guideBack').lastElementChild.textContent = me.cur && /mos|test/.test(cameFrom) ? `Back to ${unitOf().toLowerCase()} ${me.cur.at + 1}` : 'Back'; show('guide');
}
const guideBack = () => { if (me.cur && /mos|test/.test(cameFrom)) { show(cameFrom); draw() } else if (cameFrom === 'done') finish(); else home() };
$('toGuide').onclick = guide; all('[data-guide]').forEach(b => b.onclick = guide); $('guideBack').onclick = guideBack;
document.querySelector('.toc').onclick = e => { const a = e.target.closest('a'); if (a) { e.preventDefault(); document.querySelector(a.getAttribute('href')).scrollIntoView() } }; // without touching the address, which the login page watches

/* Saving: this device always; Firebase when available */
const bare = s => s.type === 'mos'
  ? { type: 'mos', lang: s.lang || 'am', name: s.name, level: s.level || '', gear: s.gear || '', started: s.started, done: s.done || null, after: !!s.after, ans: s.ans }
  : { name: s.name, set: s.set, level: s.level || '', gear: s.gear || '', started: s.started, done: s.done || null, after: !!s.after, blind: s.blind ?? null, ans: s.ans };
const KEPT = 'Kept on this device';
let link = null, linking = true; // the database itself, and whether it is still being reached. `db` is set once this browser's earlier answers have been read.
let saving = false, dirty = false, unsent = false, stored = {}, saveState = '', again = 0, pause = 4000, later = 0;
const local = () => ({ ...me.sessions, ...(me.cur ? { [me.cur.sid]: me.cur } : {}) });
const sorted = x => JSON.stringify(x, (k, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort()) : v);
const behind = () => Object.entries(local()).some(([sid, s]) => s.ans?.length && sorted(bare(s)) !== sorted(stored[sid]));
const setSaved = t => { saveState = t; paintSaved(); hubSave(); if (D) files() };
const put = (e, html) => { if (e.dataset.now !== html) { e.dataset.now = html; e.innerHTML = html } };
function paintSaved() {
  const p = at(), any = !!D && !!saveState && !/intro|elsewhere|results/.test(p) && myAnswers().length > 0, late = saveState === KEPT, busy = saveState === 'Saving';
  $('saved').className = late ? 'late' : busy ? 'busy' : ''; $('saved').title = any ? saveState : ''; put($('saved'), any ? ic(late ? 'warn' : busy ? 'up' : 'check', 15) + `<span>${saveState}</span>` : '');
  $('net').hidden = !(any && late && !D.rehearsal && p !== 'done');
  if (!$('net').hidden) put($('net').querySelector('p'), link ? `<b>${navigator.onLine === false ? 'You are offline.' : 'Your last answers are not online yet.'}</b> Carry on. They are kept on this device and go up by themselves.` : '<b>Your answers are only on this device.</b> Carry on, then save them as a file and send it to the person who invited you.');
}
// On the home page: whether everything is safe.
function hubSave() {
  if (!D) return; const n = sum(myAnswers(), s => s.ans.length), late = saveState === KEPT, e = $('hubSave');
  e.className = late ? 'warn' : ''; put(e, !n ? '<span class="mut">Nothing to save yet.</span>' : late ? `${ic('warn')}<span>Kept on this device, but not online yet. You can send them as a file or a code.</span>` : saveState === 'Saved' ? `${ic('check')}<span>${n === 1 ? 'Your answer is' : `All ${n} answers are`} saved online</span>` : '<span class="mut">Saving your answers</span>');
}
const soon = () => { if (saveState !== KEPT) setSaved(D.rehearsal ? KEPT : 'Saving'); clearTimeout(later); later = setTimeout(save, 1200) };
async function connect() { const s = await link.doc('votes/' + uid).get(); stored = s.exists && s.data().sessions || {}; db = link }
async function save() {
  if (away) return; clearTimeout(again); clearTimeout(later); again = later = 0;
  if (linking && performance.now() < 15000) return setSaved('Saving'); // it is sent as soon as the database answers
  if (!link || !uid || D.rehearsal) { unsent = false; return setSaved(KEPT) }
  if (saving) { dirty = true; return }
  saving = true; unsent = false; if (saveState !== KEPT || $('done').hidden) setSaved(saveState === KEPT ? KEPT : 'Saving'); const last = me.last;
  try { if (!db) await connect(); await db.doc('votes/' + uid).set({ sessions: { ...stored, ...Object.fromEntries(Object.entries(local()).map(([k, s]) => [k, bare(s)])) } }); if (me.saved !== last) { me.saved = last; keep() } pause = 4000; saving = false; if (!dirty) setSaved('Saved') }
  catch { saving = false; setSaved(KEPT); again = setTimeout(save, pause); pause = Math.min(pause * 2, 120000) }
  if (!$('done').hidden) finish(false); if (dirty) { dirty = false; save() }
}
addEventListener('online', () => { if (again) save() }); addEventListener('offline', () => paintSaved());
// Sends what is left when the page is put away. It must not write to this device here: a page that is just opening would take that for a second tab.
document.addEventListener('visibilitychange', () => { if (document.hidden && unsent && !away) save() });
$('netTry').onclick = () => link ? save() : location.reload();
const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s) }, unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const encode = o => b64(new TextEncoder().encode(JSON.stringify(o))), decode = s => JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(s.trim()), c => c.charCodeAt(0))));

/* The end of a part, and of everything */
function finish(move = true) {
  const l = plan(), t = total(l), s = me.cur || me.sessions[me.last] || Object.values(me.sessions).at(-1); if (!s) return home();
  const open = !!me.cur, p = l.find(p => p.s?.sid === s.sid), next = upNext(l), end = !next && !open, kept = saveState === KEPT, name = me.name.trim() || s.name, M = isM(s);
  const got = (end ? l.map(p => p.s) : [s]).flatMap(s => s.ans), marks = sum(got, x => (x.t || x.ta || []).length + (x.tb || []).length), notes = sum(got, x => [x.n, x.na, x.nb].filter(Boolean).length), flags = end ? l.flatMap(flagsOf) : p ? flagsOf(p) : [], pl = (n, w) => n === 1 ? w : w + 's';
  $('crumbPart').textContent = end ? 'All parts' : p ? `Part ${p.no}, ${WHAT[p.kind]}` : ''; $('thanks').textContent = open ? 'Your answers so far' : end ? `All done. Thank you, ${name}` : `Part ${p?.no || ''} is finished`;
  $('doneMsg').textContent = D.rehearsal ? 'This was a rehearsal, so nothing was sent.' : kept ? 'Your answers are on this device only. Save them as a file, or copy the code below, and send that to the person who invited you.' : saveState === 'Saving' ? 'Saving your answers.' : end ? `All ${t.done} answers are saved online. There is nothing more to send.` : open ? `${t.done} of ${t.all} answers done and saved.` : `Saved. ${t.done} of ${t.all} answers are done. Give your ears a short rest before the next part.`;
  $('stats').innerHTML = (end ? [[`${t.fin} of ${l.length}`, 'parts'], [t.done, 'answers']] : [[`${s.ans.length} of ${count(s)}`, M ? 'clips scored' : 'pairs compared']]).concat([[marks, pl(marks, 'problem') + ' marked'], [notes, pl(notes, 'comment')]], end ? [] : [[flags.length, 'flagged']]).map(([b, x]) => `<div><b>${b}</b><span>${x}</span></div>`).join('');
  $('again').hidden = !flags.length || open; $('againTitle').textContent = `Look at ${flags.length === 1 ? 'this one' : 'these'} again?`; $('againList').innerHTML = flagRows(flags, !end);
  $('codeBox').hidden = !(kept || byHand.on) || D.rehearsal || !s.ans.length; $('code').value = codes(); $('keepWhy').textContent = kept ? 'Save this file and send it to the person who invited you. It holds every answer you have given.' : 'You do not have to, because everything is saved online. It is there just in case.'; files(); $('keepCopy').hidden = !myAnswers().length;
  $('nextPart').hidden = open || !next; if (next) $('nextPart').textContent = `${next.n ? 'Carry on with' : 'Start'} part ${next.no}`;
  $('resume').hidden = !open; $('review').hidden = open || !p; $('review').textContent = end ? 'See all my answers' : M ? 'See all my scores' : 'See my answers'; $('review').onclick = () => { if (end && listed()) return home(); wake(); enter(p) };
  const o = end && langs().find(x => x !== me.lang && mine(x).length); $('otherLang').hidden = !o; if (o) { $('otherLang').textContent = `I speak ${LANGS[o] || o} too`; $('otherLang').onclick = () => { setLang(o); keep(); describe(); show('intro'); canStart() } }
  $('more').hidden = open || listed() || !freeSets().length; $('stopNow').hidden = end || open || kept; $('other').hidden = !end; $('see').hidden = !editor; if (move) show('done');
}
function byHand() { byHand.on = true; finish(); $('code').focus(); $('code').select() }
$('copy').onclick = async () => { try { await navigator.clipboard.writeText($('code').value); said($('copy'), 'Copied') } catch { $('code').select() } };
$('nextPart').onclick = () => { const n = upNext(); if (n) enter(n) };
$('stopNow').onclick = () => { $('doneMsg').textContent = `Everything is saved, so you can close this page. To carry on, open it again on this device and enter ${me.name.trim()}.`; $('stopNow').hidden = true; scrollTo(0, 0) };
$('resume').onclick = () => { wake(); show(isM() ? 'mos' : 'test'); draw() };

/* Start: a unique username is all it takes */
const freeSets = (t = mine()[0]) => {
  const past = [...Object.values(me.sessions), ...Object.values(stored)].filter(s => s.type !== 'mos'), used = l => new Set(l.map(s => s.set)), mineU = used(past.filter(s => low(s.name) === low(me.name))), any = used(past);
  const left = D.sets.map((_, i) => i).filter(i => i >= t.from && i < t.to && !mineU.has(i)), fresh = left.filter(i => !any.has(i)); return fresh.length ? fresh : left;
};
const picked = n => document.querySelector(`input[name=${n}]:checked`)?.value;
function begin(t = mine()[0]) { const free = freeSets(t); me.cur = { sid: crypto.randomUUID().slice(0, 8), name: me.name.trim(), set: free[Math.floor(Math.random() * free.length)], level: me.lv || '', gear: me.gr || '', started: new Date().toISOString(), after: me.revealed.includes(low(me.name)), ans: [], at: 0, drafts: {} }; filt = 'all'; keep(); show('test'); pair() }
function canStart() {
  me.name = $('name').value;
  if (D && picked('lang') && picked('lang') !== me.lang) { setLang(picked('lang')); describe() }
  me.lv = picked('level') || me.lv; me.gr = picked('gear') || me.gr;
  const n = low(me.name).length, ok = !!D && mine().length > 0 && n >= 2, l = ok ? plan() : [], t = total(l), back = l.some(p => p.s);
  $('start').disabled = !ok; $('start').textContent = back ? 'Carry on' : 'Start';
  $('need').textContent = !D ? 'The test is loading.' : !mine().length ? 'Choose a language to start.' : !n ? 'Enter a username to start.' : !ok ? 'The username needs at least 2 characters.' : back ? `Welcome back. ${t.done} of ${t.all} answers are done.` : '';
  files();
}
const amount = l => ({ parts: mine(l).length + (mosPool(l).length ? 1 : 0), answers: mosPool(l).length + sum(mine(l), size), min: sum(mine(l), minutes) + (mosPool(l).length ? mosMin(l) : 0) });
function describe() {
  const n = LANGS[me.lang] || '', cp = COPY[me.lang] || {}, w = amount(me.lang);
  document.title = cp.title || (n ? `${n} Voice Test` : 'Voice Listening Test');
  $('introNative').textContent = cp.nativeTitle || ''; $('introNative').lang = me.lang || 'en'; $('introNative').hidden = !cp.nativeTitle; $('name').placeholder = cp.placeholder || 'e.g. dawit94 or caalaa01';
  $('levelQ').textContent = n ? `How well do you speak ${n}?` : 'How well do you speak it?';
  for (const [k, v] of [['lang', me.lang], ['level', me.lv], ['gear', me.gr]]) all(`input[name=${k}]`).forEach(x => x.checked = x.value === v);
  $('introPlan').textContent = w.answers ? `${w.parts} ${w.parts === 1 ? 'part' : 'short parts'}, ${w.answers} answers, about ${w.min} minutes in all.` : '';
}
$('intro').addEventListener('input', e => { if (e.target.name !== 'tones') { canStart(); keep() } });
$('name').addEventListener('keydown', e => { if (e.key === 'Enter' && !$('start').disabled) { e.preventDefault(); $('start').click() } });
// Browsers only let a page play sound after a tap. This uses the tap that opens a part.
const wake = () => { player.src = 'data:audio/wav;base64,UklGRiYAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQIAAAAAAA=='; player.play().catch(() => {}) };
$('start').onclick = () => { wake(); keep(); const n = upNext(); if (listed() || !n) { drawTasks(); show('hub') } else enter(n) };
const toStart = () => { describe(); show('intro'); canStart() };
$('other').onclick = $('hubOther').onclick = () => { parkCur(); me.name = ''; me.lv = me.gr = null; keep(); $('name').value = ''; toStart(); $('name').focus() };
$('more').onclick = () => begin(); $('hubEdit').onclick = toStart;
// Home works from everywhere. Whatever is on the screen is recorded and saved first.
function home() {
  if (away) return; const p = at(); putAway(); if (/mos|test/.test(p) && me.cur?.done) parkCur(); keep();
  if (!D || p === 'hub' || low(me.name).length < 2 || !mine().length || !listed()) return toStart();
  drawTasks(); show('hub');
}
$('home').onclick = home; $('whoami').onclick = () => at() === 'hub' ? $('youAre').scrollIntoView({ block: 'center' }) : home();
$('see').onclick = () => $('toResults').click();
// The Back button of a phone or browser closes a panel, then goes to the tasks, then to the first page, and only then leaves.
const hold = () => { try { if (!history.state?.in) history.pushState({ in: 1 }, '') } catch {} };
addEventListener('popstate', () => {
  const p = at(); if (away || p === 'intro' || p === 'elsewhere') return;
  if (document.querySelector('.sheet.open')) sheet(null); else if (p === 'guide') guideBack(); else if (p === 'results') toStart(); else home();
  if (at() !== 'intro') hold();
});

/* Results, for editors: the answer key sits behind a read rule, so nobody else can load it */
let docs, key, asr, buildKey, login, vault, rawDocs = []; // rawDocs: the answers exactly as they are in the database, for the backup file
$('toResults').onclick = async () => {
  show('results'); if (key) return results();
  $('admin').value ||= me.name; $('lockMsg').textContent = 'Checking the lock';
  try {
    login = window.claude.own ? await window.claude.use('admin') : null; vault = login ? null : link; $('userBox').hidden = !login; $('user').required = !!login;
    fresh = login ? !await login.isSet() : !(await link.doc('key/lock').get()).exists; if (login) $('userLabel').textContent = fresh ? 'Choose a username' : 'Username';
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
all('.back').forEach(b => b.onclick = toStart); $('lockNow').onclick = () => location.reload();
function tidy(sessions) {
  const text = (x, n) => typeof x === 'string' ? x.slice(0, n) : '', of = (x, list) => list.includes(x) ? x : '', faults = x => Array.isArray(x) ? Object.keys(FAULTS).filter(k => x.includes(k)) : [], out = {};
  for (const [sid, s] of Object.entries(sessions || {})) {
    if (!Array.isArray(s?.ans)) continue;
    if (s.type === 'mos') {
      const seen = new Set(), ans = s.ans.filter(t => {
        if (typeof t?.c !== 'string' || ![1, 2, 3, 4, 5].includes(t.r) || seen.has(t.c)) return false;
        seen.add(t.c); return true;
      }).slice(0, 64).map(t => ({ c: t.c, r: t.r, plays: t.plays > 0 && t.plays < 1000 ? t.plays : null, ms: t.ms > 0 && t.ms < 1e9 ? t.ms : null, t: faults(t.t), n: text(t.n, 600) }));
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
  $('gate').hidden = true; $('open').hidden = false; $('results').classList.add('in'); $('kits').hidden = !kits; $('verdict').textContent = 'Reading the answers';
  try {
    const v = await vault.collection('votes').limit(1000).get(); rawDocs = v.docs.map(d => ({ lid: d.id.replace(/^code-/, ''), sessions: d.data().sessions || {} })); docs = v.docs.map(d => ({ id: d.id, sessions: tidy(d.data().sessions) }));
    const best = {}; for (const d of docs) for (const [sid, s] of Object.entries(d.sessions || {})) if (!best[sid] || s.ans.length > best[sid].n) best[sid] = { id: d.id, n: s.ans.length };
    for (const d of docs) d.sessions = Object.fromEntries(Object.entries(d.sessions || {}).filter(([sid]) => best[sid].id === d.id));
  } catch { $('verdict').textContent = 'The answers could not be read. Reload to try again.'; return }
  $('dWhen').textContent = `Updated ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`; dash.show(docs, key, asr);
}
const dash = makeDashboard({ $, esc, ic, all, mark, FAULTS, OPTS, MOS_OPTS, LEVELS, GEAR, LANGS, tongue, langs, minutes, mosMin, tasks, taskOf, stop, D: () => D, playing: () => on, play: id => play(id, id) });
// Answers that came by message, as codes or as files. An older copy never replaces a longer one. One write for each person.
async function addAnswers(list, bad) {
  let ok = 0, same = 0; const known = new Set(docs.flatMap(d => Object.entries(d.sessions || {}).map(([sid, s]) => sid + s.ans.length))), say = t => { if ($('addMsg')) $('addMsg').textContent = t };
  const fine = (lid, sid, s) => { try { return /^[\w-]{8,40}$/.test(lid) && /^[\w-]{4,40}$/.test(sid) && Array.isArray(s?.ans) && !!tidy({ [sid]: s })[sid] && valid(s) } catch { return false } };
  if (list.length) say('Adding the answers');
  for (const [lid, own] of Object.entries(Object.groupBy(list, x => x[0]))) {
    const good = own.filter(x => fine(...x)), add = {}; bad += own.length - good.length; if (!good.length) continue;
    try {
      const ref = vault.doc('votes/code-' + lid), was = await ref.get(), had = was.exists ? was.data().sessions || {} : {};
      for (const [, sid, s] of good) known.has(sid + s.ans.length) || (add[sid] || had[sid])?.ans?.length > s.ans.length ? same++ : add[sid] = s;
      if (Object.keys(add).length) await ref.set({ sessions: { ...had, ...add } }); ok += Object.keys(add).length;
    } catch { bad += good.length }
  }
  const said = [`${ok} ${ok === 1 ? 'part' : 'parts'} added`, same && `${same} already here`, bad && `${bad} not readable`].filter(Boolean).join(', ');
  if (ok) await results(); say(said);
}
$('view').addEventListener('click', e => {
  if (!e.target.closest('#add')) return; const list = []; let bad = 0;
  for (const line of $('paste').value.split('\n').filter(x => x.trim())) try { const { lid, sid, s } = decode(line); list.push([lid, sid, s]) } catch { bad++ }
  addAnswers(list, bad);
});
// Files from listeners, and backups made on the Export page, chosen or dropped.
async function addFiles(files) {
  const list = []; let bad = 0;
  for (const f of files) try { const o = JSON.parse(await f.text()), people = o.format === 'voice-test-backup' ? o.people : o.format === 'voice-test-answers' ? [o] : null; for (const p of people) for (const [sid, s] of Object.entries(p.sessions)) list.push([p.lid, sid, s]) } catch { bad++ }
  addAnswers(list, bad);
}
$('view').addEventListener('change', e => { if (e.target.id === 'addFiles') addFiles(e.target.files) });
for (const ev of ['dragover', 'dragleave', 'drop']) $('view').addEventListener(ev, e => { const z = e.target.closest?.('#drop'); if (!z) return; e.preventDefault(); z.classList.toggle('over', ev === 'dragover'); if (ev === 'drop') addFiles(e.dataTransfer.files) });
async function handFile(button, name, content, mime, msg) {
  if (window.claude?.own || location.hostname === 'localhost' || location.hostname === '127.0.0.1' || location.protocol === 'file:') {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([content], { type: mime })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); said(button, msg || 'Downloaded');
  } else try { await navigator.clipboard.writeText(content); said(button, 'Copied') } catch { said(button, 'Copy blocked') }
}
async function hand(button, name, head, rows) {
  const cell = v => { v = Array.isArray(v) ? v.join(' ') : String(v ?? ''); if (/^[=+@-]/.test(v) && isNaN(v)) v = "'" + v; return /[",\n]/.test(v) ? `"${v.replaceAll('"', '""')}"` : v };
  const text = [head, ...rows].map(r => r.map(cell).join(',')).join('\n');
  return handFile(button, name, '\ufeff' + text, 'text/csv', `${rows.length} rows saved`);
}
// The message to send to a new listener, and the build key.
$('results').addEventListener('click', async e => {
  const b = e.target.closest('[data-invite],#buildKey'); if (!b) return; const l = b.dataset.invite, w = l && amount(l), clips = l ? mosPool(l).length : 0, one = 'score each voice from 1 to 5', two = 'listen to A and B and choose the more natural one';
  const text = l ? `Hello! Please help with our ${LANGS[l] || l} voice test. It takes about ${w.min} minutes. Headphones are best, and your voice is not recorded.\n${location.origin}${location.pathname}${langs().length > 1 ? '?lang=' + l : ''}\n\n1. Enter any username and press Start.\n2. ${clips ? `Part 1: ${one}. The other parts: ${two}.` : cap(two) + '.'}\n3. Every answer is saved by itself. You can stop at any time and carry on later on the same device with the same username.` : buildKey;
  try { await navigator.clipboard.writeText(text); said(b, 'Copied') } catch { said(b, 'Copying was blocked') }
});
document.addEventListener('click', async e => {
  const btn = $('results').hidden ? null : e.target.closest('[data-csv],[data-json],[data-latex]'); if (!btn) return;
  const day = new Date().toLocaleDateString('sv'), scope = btn.dataset.scope || '', tag = scope ? '-' + scope.replace(/[^a-z0-9]+/gi, '_') : '', { csv, json } = btn.dataset;
  if (csv) {
    const make = { answers: () => dash.answerTable(scope), results: () => dash.resultTable(scope), mos: () => dash.mosTable(scope), mos_summary: () => dash.mosSummaryTable(scope), clips: () => dash.clipTable(), listeners: () => dash.peopleTable(), problems: () => dash.problemTable() }[csv];
    if (make) return hand(btn, `${csv}${tag}-${day}.csv`, ...make());
  } else if (json === 'backup') return handFile(btn, `voice-test-backup-${day}.json`, JSON.stringify({ format: 'voice-test-backup', version: 1, saved: new Date().toISOString(), people: rawDocs }), 'application/json', 'JSON saved');
  else if (json) return handFile(btn, `voice-eval-${json}${tag}-${day}.json`, JSON.stringify(dash.jsonBundle(json, scope), null, 2), 'application/json', 'JSON saved');
  else try { await navigator.clipboard.writeText(dash.latexSnippet()); said(btn, 'Copied') } catch { said(btn, 'Copy blocked') }
});

/* Starting the page */
const valid = s => s?.type === 'mos'
  ? (Array.isArray(s.ans) && mosPool(s.lang || 'am').length > 0 && s.ans.every(x => mosPool(s.lang || 'am').some(m => m.clip === x.c)))
  : (!!D.sets[s.set] && s.ans.every(x => D.sets[s.set].some(t => x.a === t[1] && x.b === t[2])));
$('name').value = me.name; bar();
const booted = fetch('data/trials.json', { cache: 'no-cache' }).then(r => r.json()).then(d => {
  D = d; const asked = new URLSearchParams(location.search).get('lang'), all = langs();
  if (all.length === 1 || all.includes(asked)) setLang(all.length === 1 ? all[0] : asked); else if (!all.includes(me.lang)) me.lang = '';
  $('f_lang').hidden = all.length === 1;
  $('langs').innerHTML = all.map(l => { const w = amount(l); return `<label><input type="radio" name="lang" id="lang_${esc(l)}" value="${esc(l)}"><span class="f">${esc(OWN[l] || LANGS[l] || l)}<small>${w.answers} answers, about ${w.min} minutes</small></span></label>` }).join(''); describe();
  if (me.cur && !valid(me.cur)) { me.cur = null; keep() }
  if (D.rehearsal) { $('banner').hidden = false; $('banner').textContent = 'Rehearsal: these clips are stand-in voices, not the models. Nothing is saved.'; $('privacy').hidden = true }
  canStart();
}).catch(() => { $('need').textContent = 'The test did not load. Reload the page.' });
(async () => {
  const [d, user] = await Promise.all([window.claude?.use?.('db'), window.claude?.use?.('user')]);
  if (!d || !user) { $('privacy').textContent = 'Your answers stay on this device until you send them.'; return }
  await booted; if (!D) return;
  uid = await user.id(); editor = (await user.canEdit()) ?? false; link = d;
  if (uid) await connect().catch(() => {}); // tried again with the next save
  if (editor) db = d;
})().catch(() => {}).finally(async () => {
  linking = false; await booted; if (!D) return;
  $('toResults').hidden = !editor; canStart();
  if (behind()) save(); else setSaved(!db || D.rehearsal ? KEPT : 'Saved');
  if (!$('hub').hidden) drawTasks();
  if (location.hash === '#admin' && editor) $('toResults').click();
});
}
