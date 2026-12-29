{
const $ = id => document.getElementById(id), esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const OPTS = ['A much better', 'A slightly better', 'No difference', 'B slightly better', 'B much better'];
const FAULTS = { word: 'Wrong or missing word', number: 'Number read wrong', gemination: 'Wrong gemination', robotic: 'Robotic or flat', rhythm: 'Odd pauses or speed', noise: 'Noise or glitch' };
const STORE = 'tts-blind-v2', pct = x => Math.round(100 * x) + '%';
let D, db = null, uid = null, editor = false, me = { lid: crypto.randomUUID(), sessions: {}, cur: null, name: '', revealed: [] };
try { me = { ...me, ...JSON.parse(localStorage.getItem(STORE) || '{}') } } catch {}
let away = false; // another tab has taken over, so this one must not write
const keep = () => { if (!away) try { localStorage.setItem(STORE, JSON.stringify(me)) } catch {} };
const show = id => { stop(); $('map').close(); for (const s of ['intro', 'hub', 'test', 'elsewhere', 'done', 'results']) $(s).hidden = s !== id; $('foot').hidden = id === 'test' || id === 'results'; scrollTo(0, 0) };

addEventListener('storage', e => { if (e.key !== STORE || away) return; away = true; if ($('results').hidden) show('elsewhere') });

/* Playback: a clip counts as heard only when it has played through without skipping */
const player = new Audio(), urls = {}; let on = null, raf = 0, loading = false;
const grab = (id, tries = 3) => fetch(`audio/${id}.mp3`).then(r => { if (!r.ok) throw Error(r.status); return r.blob() }).catch(e => { if (tries < 2) throw e; return new Promise(r => setTimeout(r, 700)).then(() => grab(id, tries - 1)) });
// The whole clip is fetched before it plays, so a slow connection cannot put gaps into the speech.
const load = id => urls[id] ||= grab(id).then(b => URL.createObjectURL(new Blob([b], { type: 'audio/mpeg' })), e => { delete urls[id]; throw e });
const isSide = s => s === 0 || s === 1, status = (s, t) => $('two').children[s].querySelector('.st').textContent = t;
function stop() { player.pause(); cancelAnimationFrame(raf); loading = false; if (isSide(on)) paintSide(on); document.querySelectorAll('[data-c]').forEach(b => b.textContent = 'Play'); on = null; dash.playing(null) }
function ring() { if (!isSide(on)) return; const c = $('two').children[on]?.querySelector('.p'); if (c && player.duration) c.style.strokeDashoffset = 100 - 100 * player.currentTime / player.duration; raf = requestAnimationFrame(ring) }
async function play(side, id) {
  if (on === side && loading) return;
  if (on === side) {
    if (!isSide(side)) return stop();
    if (player.paused) { player.play(); ring() } else player.pause();
    status(side, player.paused ? 'Paused. Tap to go on' : 'Playing'); return ready();
  }
  stop(); on = side; loading = true; if (isSide(side)) { $('two').children[side].classList.add('on'); status(side, 'Loading'); ready() }
  try {
    const url = await load(id); if (on !== side) return;
    loading = false; player.src = url; await player.play();
    if (isSide(side)) { status(side, 'Playing'); ring(); ready() } else if (side !== 'volume') dash.playing(side);
  } catch (e) {
    if (on !== side || e.name === 'AbortError') return;
    stop(); const m = 'That clip did not load. Tap again.';
    if (isSide(side)) { status(side, m); ready() } else if (side === 'volume') { $('need').hidden = false; $('need').textContent = m } else document.querySelectorAll('[data-c]').forEach(b => { if (b.dataset.c === side) b.textContent = 'Retry' });
  }
}
const hear = s => play(s, trial()[s + 1]);
player.onended = () => {
  const s = on; if (!isSide(s)) return stop();
  draft.heard[s]++; keep(); stop(); ready();
  if (draft.heard[1 - s]) return;
  const now = me.cur.at; status(1 - s, 'Up next');
  setTimeout(() => { if (on === null && !$('test').hidden && !$('map').open && me.cur?.at === now && !draft.heard[1 - s]) hear(1 - s) }, 700);
};
// Paused from outside the page, for example when headphones are unplugged.
player.onpause = () => { if (isSide(on) && !loading && player.paused && !player.ended) { status(on, 'Paused. Tap to go on'); ready() } };
player.ontimeupdate = () => { if (player.duration) $('plBar').firstChild.style.width = 100 * player.currentTime / player.duration + '%' };

/* Tasks */
// A task is a range of sets in trials.json, for example one pair of models. Each person does one set of each task.
// Which task an answer belongs to follows from its set number, so nothing extra is stored.
const tasks = () => D.tasks?.length ? D.tasks : [{ id: 's' + (D.from || 0), from: D.from || 0, to: D.sets.length }];
const taskOf = set => tasks().find(t => set >= t.from && set < t.to);
// Tasks are for speakers of one language. Listeners see only those of the language they chose, or that their link names (?lang=om).
const LANGS = { am: 'Amharic', om: 'Afaan Oromo', ti: 'Tigrinya', so: 'Somali', en: 'English' }, tongue = t => t?.lang || 'am', langs = () => [...new Set(tasks().map(tongue))];
const mine = () => tasks().filter(t => tongue(t) === me.lang), several = () => mine().length > 1;
// In tasks with a language every set holds the same pairs, so nobody needs a second one.
const once = () => !!mine()[0]?.lang, listed = () => several() || once();
const size = t => D.sets[t.from].length, minutes = t => t.min || Math.max(1, Math.round(size(t) * 12 / 34)), sum = (l, f) => l.reduce((n, x) => n + f(x), 0);
const setLang = l => { if (me.lang !== l) { if (me.lang) me.level = null; me.lang = l } };
// This person's set in a task: a finished one if there is one, otherwise the one with the most answers.
const mineIn = t => Object.entries({ ...stored, ...me.sessions, ...(me.cur ? { [me.cur.sid]: me.cur } : {}) }).map(([sid, s]) => ({ ...s, sid })).filter(s => Array.isArray(s.ans) && low(s.name) === low(me.name) && s.set >= t.from && s.set < t.to && valid(s)).sort((x, y) => !!y.done - !!x.done || y.ans.length - x.ans.length)[0];
const mix = s => { let h = 7; for (const c of s) h = Math.imul(h ^ c.codePointAt(0), 0x5bd1e995); h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; h = Math.imul(h, 0x297a2d39); return (h ^ h >>> 15) >>> 0 };
// Everyone gets the tasks in an order of their own, so that tiredness does not fall on the same comparison each time.
// Tasks already begun come first and keep their number.
const myTasks = () => mine().map(t => ({ t, s: mineIn(t), size: size(t) })).sort((x, y) => !!y.s - !!x.s || (x.s ? (x.s.started || '').localeCompare(y.s.started || '') : mix(low(me.name) + x.t.id) - mix(low(me.name) + y.t.id)));
const totals = l => ({ done: l.reduce((n, x) => n + (x.s?.ans.length || 0), 0), all: l.reduce((n, x) => n + x.size, 0), finished: l.filter(x => x.s?.done).length });
function drawTasks() {
  const l = listed() ? myTasks() : [], n = totals(l), next = l.find(x => x.s && !x.s.done) || l.find(x => !x.s);
  const html = !l.length ? '' : `<p class="total"><b>${n.done} of ${n.all} pairs done</b> <span class="mut">${n.finished} of ${l.length} ${l.length === 1 ? 'task' : 'tasks'} finished</span></p><div class="pbar"><i style="width:${100 * n.done / n.all}%"></i></div><ol class="tasks">${l.map((x, i) => { const k = x.s?.ans.length || 0; return `<li><div><b>Task ${i + 1}</b><small>${k ? `${k} of ${x.size} pairs` : `${x.size} pairs, about ${minutes(x.t)} minutes`}</small><div class="pbar"><i style="width:${100 * k / x.size}%"></i></div></div>${x.s?.done ? '<span class="fin">✓ Done</span>' : `<button data-task="${esc(x.t.id)}" class="${x === next ? 'go' : ''}" aria-label="${x.s ? 'Continue' : 'Start'} task ${i + 1}">${x.s ? 'Continue' : 'Start'}</button>`}</li>` }).join('')}</ol>`;
  document.querySelectorAll('.tasklist').forEach(e => e.innerHTML = html); $('hubTitle').textContent = `Your tasks, ${me.name.trim()}`;
}
function openTask(t) {
  wake(); const s = mineIn(t); if (s?.done) return drawTasks();
  if (me.cur && me.cur.sid !== s?.sid) { me.sessions[me.cur.sid] = me.cur; me.cur = null }
  if (!s) return begin(t);
  if (!me.cur) { me.cur = me.sessions[s.sid] || { ...s, at: D.sets[s.set].length - 1, drafts: {} }; if (!me.sessions[s.sid]) me.cur.at = nextOpen() ?? me.cur.at; delete me.sessions[s.sid] }
  me.cur.level = me.level || me.cur.level; me.cur.gear = me.gear || me.cur.gear; keep(); show('test'); pair();
}
document.querySelectorAll('.tasklist').forEach(e => e.onclick = e => { const id = e.target.dataset.task; if (id) openTask(tasks().find(t => t.id === id)) });

/* One pair at a time */
// Answers are kept in the order they were given, and each is matched to its pair by its two clips.
let draft;
const trial = (n = me.cur.at) => D.sets[me.cur.set][n], given = (n = me.cur.at) => me.cur.ans.findIndex(x => x.a === trial(n)[1] && x.b === trial(n)[2]);
const nextOpen = () => { const all = D.sets[me.cur.set].length; for (let i = 1; i < all; i++) { const n = (me.cur.at + i) % all; if (given(n) < 0) return n } return null };
const shape = x => JSON.stringify([x.p, x.ta, x.tb, x.na, x.nb]);
// Leaving a pair records it if both clips were heard and a choice was made. Otherwise it waits as a draft.
function leave() {
  stop(); draft.ms += Date.now() - draft.from; draft.from = Date.now();
  if (lacks() !== null || draft.p === null) return keep();
  const t = trial(), i = given(), x = { a: t[1], b: t[2], p: draft.p, ta: draft.t[0], tb: draft.t[1], na: draft.note[0].trim(), nb: draft.note[1].trim(), plays: draft.heard, ms: draft.ms };
  if (i < 0) me.cur.ans.push(x);
  else if (shape(x) !== shape(me.cur.ans[i])) {
    if (me.cur.blind > i) { me.cur.ans.splice(i, 1); me.cur.ans.push(x); me.cur.blind-- } // changed after the models were known
    else me.cur.ans[i] = x;
  }
  delete me.cur.drafts[me.cur.at]; keep();
}
const tell = (text, kind) => { $('hint').textContent = text; $('hint').className = kind };
function go(n) {
  const from = me.cur.at, had = me.cur.ans.length, begun = draft.heard[0] || draft.heard[1] || draft.p !== null; leave(); const ok = given() >= 0;
  me.cur.at = n; keep(); pair(); save(); scrollTo(0, 0);
  const done = me.cur.ans.length, all = D.sets[me.cur.set].length;
  if (ok && had < done && done === all >> 1) tell('✓ Saved. You are halfway', 'good'); else if (ok && had < done && all - done === 5) tell('✓ Saved. Only 5 to go', 'good');
  else if (ok) tell(`✓ Pair ${from + 1} saved`, 'good'); else if (begun) tell(`Pair ${from + 1} is not finished`, 'warn');
}
function paintSide(s) { const el = $('two').children[s]; if (!el) return; el.classList.remove('on'); el.querySelector('.p').style.strokeDashoffset = draft.heard[s] ? 0 : 101; status(s, draft.heard[s] ? 'Heard. Tap to replay' : 'Tap to listen') }
const lacks = () => !draft.heard[0] ? 0 : !draft.heard[1] ? 1 : null; // the side still to be heard to its end
// The main button always names the next thing to do, so it is enough to follow it from start to finish.
function ready() {
  const l = lacks(), full = l === null && draft.p !== null, busy = l !== null && isSide(on) && !player.paused || loading, b = $('next');
  b.textContent = busy ? `Playing ${'AB'[on]}` : l !== null ? (on === l ? `Go on with ${'AB'[l]}` : draft.heard[0] || draft.heard[1] ? `Listen to ${'AB'[l]}` : 'Listen to both') : !full ? 'Choose one' : nextOpen() === null ? 'Finish' : 'Next pair';
  b.setAttribute('aria-disabled', busy || (l === null && !full));
  $('scale').disabled = l !== null;
  $('hint').textContent = l !== null ? (isSide(on) ? 'Listen to the end' : '') : full && given() >= 0 ? '✓ Saved' : ''; $('hint').className = '';
}
function pair() {
  const all = D.sets[me.cur.set].length;
  if (me.cur.draft) { (me.cur.drafts ||= {})[me.cur.ans.length] = me.cur.draft; me.cur.draft = null } // saved before pairs could be taken in any order
  me.cur.drafts ||= {}; if (!trial()) { me.cur.at = all - 1; me.cur.at = nextOpen() ?? all - 1 }
  const n = me.cur.at, t = trial(), was = me.cur.ans[given()], done = me.cur.ans.length;
  draft = me.cur.drafts[n] ||= was ? { heard: [...was.plays], p: was.p, t: [[...was.ta], [...was.tb]], note: [was.na, was.nb], ms: was.ms } : { heard: [0, 0], p: null, t: [[], []], note: ['', ''], ms: 0 };
  draft.ms ||= 0; draft.from = Date.now();
  const mineAll = several() && taskOf(me.cur.set) ? myTasks() : [], spot = mineAll.findIndex(x => x.s?.sid === me.cur.sid), all3 = totals(mineAll);
  $('pos').textContent = spot < 0 ? `Pair ${n + 1} of ${all}` : `Task ${spot + 1}, pair ${n + 1} of ${all}`; $('overall').hidden = spot < 0; $('overall').textContent = `${all3.done} of ${all3.all} pairs done in all ${mineAll.length} tasks`;
  $('prev').hidden = !n; $('bar').innerHTML = (spot < 0 ? [done / all] : mineAll.map(x => (x.s?.ans.length || 0) / x.size)).map(x => `<span><i style="width:${100 * x}%"></i></span>`).join('');
  $('mapSum').textContent = `${done} of ${all} pairs done`;
  $('cells').innerHTML = Array.from({ length: all }, (_, i) => { const ok = given(i) >= 0; return `<button data-n="${i}" class="${ok ? 'ok' : ''}" ${i === n ? 'aria-current="true"' : ''} aria-label="Pair ${i + 1}, ${ok ? 'done' : 'not done'}">${i + 1}</button>` }).join('');
  $('line').textContent = D.texts[t[0]]; $('line').lang = tongue(taskOf(me.cur.set)); $('en').textContent = D.en[t[0]] || '';
  $('two').innerHTML = ['A', 'B'].map((l, s) => `<button class="play" id="play${l}" data-s="${s}" aria-label="Play ${l}" aria-describedby="st${l}"><span class="dial"><svg viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="16.5" pathLength="100"/><circle class="p" cx="18" cy="18" r="16.5" pathLength="100"/></svg>${l}</span><span class="st" id="st${l}"></span></button>`).join('');
  $('notes').innerHTML = ['A', 'B'].map((l, s) => `<fieldset><legend>What is wrong with ${l}?</legend><div class="pills">${Object.entries(FAULTS).map(([k, v]) => `<label><input type="checkbox" id="x${l}${k}" data-s="${s}" value="${k}" ${draft.t[s].includes(k) ? 'checked' : ''}>${v}</label>`).join('')}</div><textarea id="note${l}" data-s="${s}" maxlength="600" placeholder="Anything else about ${l}" aria-label="Written feedback on ${l}">${esc(draft.note[s])}</textarea></fieldset>`).join('');
  $('fb').open = draft.t.some(t => t.length) || draft.note.some(Boolean);
  $('opts').innerHTML = OPTS.map((o, i) => `<label><input type="radio" name="p${n}" id="p${i}" value="${i - 2}" ${draft.p === i - 2 ? 'checked' : ''}>${o}</label>`).join('');
  paintSide(0); paintSide(1); ready();
  load(t[1]).then(() => load(t[2])).catch(() => {});
  const up = D.sets[me.cur.set][n + 1]; if (up) setTimeout(() => load(up[1]).then(() => load(up[2])).catch(() => {}), 1500);
}
$('two').addEventListener('click', e => { const b = e.target.closest('.play'); if (b) hear(+b.dataset.s) });
$('notes').addEventListener('input', e => { if (e.target.tagName === 'TEXTAREA') { draft.note[e.target.dataset.s] = e.target.value; keep() } });
// Safari does not always send 'change' for radios and checkboxes that were just drawn, so read the state on click too.
for (const ev of ['click', 'change']) {
  $('opts').addEventListener(ev, e => { if (e.target.type === 'radio') { draft.p = +e.target.value; keep(); ready() } });
  $('notes').addEventListener(ev, e => { if (e.target.type === 'checkbox') { const s = e.target.dataset.s; draft.t[s] = [...$('notes').children[s].querySelectorAll('input:checked')].map(x => x.value); keep() } });
}
$('next').onclick = () => {
  const l = lacks();
  if (l !== null) { if (!loading && !(isSide(on) && !player.paused)) hear(l); return }
  if (draft.p === null) return tell('Choose which one sounds more natural', 'warn');
  const n = nextOpen(); if (n !== null) return go(n);
  leave();
  me.cur.done = new Date().toISOString(); me.last = me.cur.sid; const s = me.cur; me.sessions[s.sid] = s; me.cur = null; keep(); finish(); save();
};
$('prev').onclick = () => go(me.cur.at - 1);
addEventListener('keydown', e => {
  if ($('test').hidden || $('map').open || e.target.tagName === 'TEXTAREA' || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
  const k = e.key.toLowerCase();
  if (k === 'a' || k === 'b') hear(+(k === 'b'));
  else if (/^[1-5]$/.test(k)) $('p' + (k - 1)).click();
  else if (k === 'enter' && !/BUTTON|SUMMARY/.test(document.activeElement.tagName)) { e.preventDefault(); $('next').click() }
});

/* Saving: this device always; the shared store when the viewer may write there */
const bare = s => ({ name: s.name, set: s.set, level: s.level, gear: s.gear, started: s.started, done: s.done || null, after: !!s.after, blind: s.blind ?? null, ans: s.ans });
let saving = false, dirty = false, synced = false, stored = {};
let again = 0, pause = 4000; // after a failed save: try again on its own, less and less often
addEventListener('online', () => { if (again) save() });
async function save() {
  if (away) return; clearTimeout(again); again = 0;
  if (!db || !uid || D.rehearsal) { $('saved').textContent = 'Kept on this device'; return }
  if (saving) { dirty = true; return }
  saving = true; synced = false; $('saved').textContent = 'Saving'; const last = me.last;
  const all = { ...me.sessions, ...(me.cur ? { [me.cur.sid]: me.cur } : {}) };
  try { await db.doc('votes/' + uid).set({ sessions: { ...stored, ...Object.fromEntries(Object.entries(all).map(([k, s]) => [k, bare(s)])) } }); $('saved').textContent = 'Saved'; me.saved = last; synced = true; pause = 4000; keep() }
  catch { $('saved').textContent = 'Kept on this device'; again = setTimeout(save, pause); pause = Math.min(pause * 2, 120000) }
  saving = false; if (!$('done').hidden) finish(false); if (dirty) { dirty = false; save() }
}
const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s) }, unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const encode = o => b64(new TextEncoder().encode(JSON.stringify(o))), decode = s => JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(s.trim()), c => c.charCodeAt(0))));
function finish(move = true) {
  const open = !!me.cur, s = me.cur || me.sessions[me.last], ok = open ? synced : me.saved === me.last, all = D.sets[s.set].length;
  $('thanks').textContent = open ? `Saved, ${s.name}` : `Thank you, ${s.name}`; $('resume').hidden = !open || (listed() && !!taskOf(s.set)); drawTasks(); $('see').hidden = !editor;
  $('doneMsg').textContent = D.rehearsal ? 'This was a rehearsal, so nothing was sent.' : open && ok ? `${s.ans.length} of ${all} pairs answered. Carry on now, or come back on this device and type the same name.` : open ? `${s.ans.length} of ${all} pairs answered, kept on this device. To hand in what you have so far, copy the code below and send it to the person who invited you.` : ok && several() ? (totals(myTasks()).finished === mine().length ? 'All your tasks are finished and saved. That was a great help.' : 'That task is finished and saved. The next one is ready below, now or another day.') : ok ? !once() && freeSets().length ? 'Your set is finished and saved. Another set uses different pairs, and every extra set makes the result firmer.' : 'Your answers are finished and saved. That was a great help.' : 'Your answers are on this device only. Copy the code below and send it to the person who invited you.';
  $('codeBox').hidden = ok || D.rehearsal || !s.ans.length; $('code').value = encode({ lid: me.lid, sid: s.sid, s: bare(s) });
  $('more').hidden = open || listed() || !freeSets().length; if (move) show('done');
}
$('copy').onclick = async () => { try { await navigator.clipboard.writeText($('code').value); $('copy').textContent = 'Copied' } catch { $('code').select() } };

/* Start */
// Sets this person has not had, and if possible ones nobody on this device has had.
const freeSets = (t = mine()[0]) => {
  const past = [...Object.values(me.sessions), ...Object.values(stored)], used = l => new Set(l.map(s => s.set)), mine = used(past.filter(s => low(s.name) === low(me.name))), any = used(past);
    const left = D.sets.map((_, i) => i).filter(i => i >= t.from && i < t.to && !mine.has(i)), fresh = left.filter(i => !any.has(i)); return fresh.length ? fresh : left;
};
const picked = n => document.querySelector(`input[name=${n}]:checked`)?.value;
const low = s => (s || '').trim().toLowerCase();
function begin(t = mine()[0]) { const free = freeSets(t); me.cur = { sid: crypto.randomUUID().slice(0, 8), name: me.name.trim(), set: free[Math.floor(Math.random() * free.length)], level: me.level, gear: me.gear, started: new Date().toISOString(), after: me.revealed.includes(low(me.name)), ans: [], at: 0, drafts: {} }; keep(); show('test'); pair() }
const parked = () => [me.cur, ...Object.values(me.sessions)].find(s => s && !s.done && valid(s) && low(s.name) === low(me.name) && taskOf(s.set) && tongue(taskOf(s.set)) === me.lang);
const canStart = () => { me.name = $('name').value; if (D && picked('lang') && picked('lang') !== me.lang) { setLang(picked('lang')); describe() } me.level = picked('level'); me.gear = picked('gear'); const ok = D && mine().length && low(me.name) && me.level && me.gear; $('start').disabled = !ok; $('need').hidden = !!ok; $('start').textContent = D && low(me.name) && (several() ? mine().some(mineIn) : parked()) ? 'Continue' : 'Start' };
// The words on the start page that depend on the language.
function describe() {
  const l = mine(), n = LANGS[me.lang] || me.lang, pairs = sum(l, size), time = sum(l, minutes);
  $('sameLang').textContent = l.length ? `the same ${n} sentence` : 'the same sentence'; $('levelQ').textContent = l.length ? `Your ${n}` : 'How well you speak it';
  $('size').textContent = !l.length ? 'a few short tasks' : l.length > 1 ? `${l.length} short tasks with ${pairs} pairs, about ${time} minutes in all` : `${pairs} pairs, about ${time} minutes`;
  document.querySelectorAll('input[name=level]').forEach(x => x.checked = x.value === me.level);
}
$('intro').addEventListener('input', () => { canStart(); keep() });
const wake = () => { player.src = 'data:audio/wav;base64,UklGRiYAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQIAAAAAAA=='; player.play().catch(() => {}) };
$('start').onclick = () => {
  wake();
  if (several() || once() && mineIn(mine()[0])?.done) { keep(); drawTasks(); return show('hub') }
  const open = parked();
  if (me.cur && me.cur !== open) me.sessions[me.cur.sid] = me.cur; // someone else's unfinished set waits for them
  if (!open) return begin();
  delete me.sessions[open.sid]; me.cur = open; me.cur.level = me.level; me.cur.gear = me.gear; keep(); show('test'); pair();
};
$('other').onclick = () => { me.name = ''; me.level = me.gear = null; keep(); $('name').value = ''; document.querySelectorAll('#intro input[type=radio]').forEach(x => x.checked = false); show('intro'); canStart(); $('name').focus() };
$('more').onclick = () => begin(); $('hubOther').onclick = () => $('other').click();
$('quit').onclick = () => { leave(); finish(); save() };
$('openMap').onclick = () => { if (isSide(on) && !player.paused) hear(on); $('map').showModal(); $('cells').querySelector('[aria-current]').focus() };
$('closeMap').onclick = () => $('map').close();
$('map').onclick = e => { if (e.target === $('map')) $('map').close() };
$('cells').onclick = e => { const n = e.target.dataset.n; if (n === undefined) return; $('map').close(); if (+n !== me.cur.at) go(+n) };
$('resume').onclick = () => { wake(); show('test'); pair() };
$('see').onclick = () => $('toResults').click();
$('vol').onclick = () => { if (D) play('volume', D.sets[(mine()[0] || tasks()[0]).from][0][1]) };

/* Results, for editors: the answer key sits behind a read rule, so nobody else can load it */
let docs, key, asr, buildKey, login, vault; // login: only outside claude.ai, where the admin signs in by username. vault: the database as the admin sees it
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
/* data/box.json holds the answer key and transcripts, encrypted. Its secret sits in the database, itself encrypted
   with the admin's password (PBKDF2, AES-GCM) once one is chosen. The password is never stored. */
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
/* data/kits.json holds the answers of tasks loaded by tools/kit.py, locked with a key of their own. The admin pastes it once.
   It is then kept, encrypted with the build key, in the database if its rules allow that and otherwise in this browser. */
const KITS = 'tts-kits-key'; let kits = null; // the locked box, while its key is still missing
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
        // Logged in, but the key was locked with an earlier password. Ask for it once, then lock it with this one.
        if (!$('old').value) { $('oldBox').hidden = false; $('old').focus(); return say('You are logged in. The answer key is still locked with the password you chose on the claude.ai dashboard. Enter it once, and from then on this login is enough.') }
        try { secret = await unseal($('old').value, l.data()) } catch { return say('The earlier password does not match.') }
        await vault.doc('key/lock').set(await seal(pw, secret));
      }
    }
    else if (m.exists) { secret = m.data().box; await vault.doc('key/lock').set(await seal(pw, secret)); await vault.doc('key/main').delete() }
    else return say('The answer key has not been loaded yet.');
    ({ key, asr } = await openBox(secret, await (await fetch('data/box.json')).json())); buildKey = secret;
    if (Object.keys(D.texts).some(i => i.startsWith('kit-'))) { kits = await (await fetch('data/kits.json', { cache: 'no-cache' })).json(); await openKits() }
  } catch { return say('The dashboard could not be opened. Try again.') }
  $('pw').value = $('pw2').value = $('old').value = '';
  const who = low($('admin').value); if (who && !me.revealed.includes(who)) me.revealed.push(who); for (const s of [me.cur, ...Object.values(me.sessions)]) if (s && !s.done && s.blind == null && low(s.name) === who) s.blind = s.ans.length; keep(); if (me.cur) save(); results();
};
$('refresh').onclick = () => results();
document.querySelectorAll('.back').forEach(b => b.onclick = () => { show('intro'); canStart() });
// People can write anything into their own document, so keep only what the test could have produced.
function tidy(sessions) {
  const text = (x, n) => typeof x === 'string' ? x.slice(0, n) : '', of = (x, list) => list.includes(x) ? x : '', faults = x => Array.isArray(x) ? Object.keys(FAULTS).filter(k => x.includes(k)) : [], out = {};
  for (const [sid, s] of Object.entries(sessions || {})) {
    if (!Array.isArray(s?.ans)) continue;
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
    // The same set can arrive twice, saved and as a pasted code. Keep the fuller copy.
    const best = {}; for (const d of docs) for (const [sid, s] of Object.entries(d.sessions || {})) if (!best[sid] || s.ans.length > best[sid].n) best[sid] = { id: d.id, n: s.ans.length };
    for (const d of docs) d.sessions = Object.fromEntries(Object.entries(d.sessions || {}).filter(([sid]) => best[sid].id === d.id));
  } catch { $('verdict').textContent = 'The answers could not be read. Reload to try again.'; return }
  dash.show(docs, key, asr);
}
const dash = makeDashboard({ $, esc, FAULTS, LANGS, tongue, langs, minutes, tasks, taskOf, stop, D: () => D, playing: () => on, play: id => play(id, id) });
$('view').addEventListener('click', async e => {
  if (e.target.id !== 'add') return;
  let ok = 0, bad = 0;
  for (const line of $('paste').value.split('\n').filter(x => x.trim())) try {
    const { lid, sid, s } = decode(line); if (!/^[\w-]{8,40}$/.test(lid) || !/^[\w-]{4,40}$/.test(sid) || !Array.isArray(s.ans)) throw 0;
    const ref = vault.doc('votes/code-' + lid), was = await ref.get(); await ref.set({ sessions: { ...(was.exists ? was.data().sessions : {}), [sid]: s } }); ok++;
  } catch { bad++ }
  const said = `${ok} added` + (bad ? `, ${bad} not readable` : ''); if (ok) await results(); if ($('addMsg')) $('addMsg').textContent = said;
});
// A file where the browser allows it. Inside claude.ai downloads are blocked, so the text is copied instead.
async function hand(button, name, head, rows) {
  const cell = v => { v = Array.isArray(v) ? v.join(' ') : String(v ?? ''); if (/^[=+@-]/.test(v) && isNaN(v)) v = "'" + v; return /[",\n]/.test(v) ? `"${v.replaceAll('"', '""')}"` : v };
  const text = [head, ...rows].map(r => r.map(cell).join(',')).join('\n'), label = button.dataset.label ||= button.textContent;
  if (window.claude?.own) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + text], { type: 'text/csv' })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); button.textContent = `${rows.length} rows saved` }
  else try { await navigator.clipboard.writeText(text); button.textContent = `${rows.length} rows copied` } catch { button.textContent = 'Copying was blocked' }
  setTimeout(() => { button.textContent = label }, 2500);
}
$('view').addEventListener('click', async e => {
  const l = e.target.dataset.invite, own = l && tasks().filter(t => tongue(t) === l), n = LANGS[l] || l;
  const text = l ? `Hello! Please help with a short ${n} listening test. You hear two voices read the same sentence and choose the one that sounds more natural. It takes about ${sum(own, minutes)} minutes, you can stop and come back, and headphones are best. It is for people who speak ${n} well.\n${location.origin}${location.pathname}${langs().length > 1 ? '?lang=' + l : ''}` : e.target.id === 'buildKey' ? buildKey : '';
  if (!text) return;
  try { await navigator.clipboard.writeText(text); e.target.textContent = 'Copied' } catch { e.target.textContent = 'Copying was blocked' }
});
// Three files: every answer, the figures for the paper, and what is behind each clip.
document.addEventListener('click', e => {
  const k = e.target.dataset?.csv; if (!k || $('results').hidden) return;
  const day = new Date().toLocaleDateString('sv');
  hand(e.target, { answers: `answers-${day}.csv`, results: `results-${day}.csv`, clips: 'audio-list.csv' }[k], ...{ answers: dash.answerTable, results: dash.resultTable, clips: dash.clipTable }[k]());
});

/* Boot */
const valid = s => !!D.sets[s.set] && s.ans.every(x => D.sets[s.set].some(t => x.a === t[1] && x.b === t[2]));
$('name').value = me.name;
for (const n of ['level', 'gear']) { const x = document.querySelector(`input[name=${n}][value="${me[n]}"]`); if (x) x.checked = true }
const booted = fetch('data/trials.json').then(r => r.json()).then(d => {
  D = d; const asked = new URLSearchParams(location.search).get('lang'), all = langs();
  if (all.length === 1 || all.includes(asked)) setLang(all.length === 1 ? all[0] : asked); else if (!all.includes(me.lang)) me.lang = '';
  $('f_lang').hidden = all.length === 1 || all.includes(asked);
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
