#!/usr/bin/env python3
# /// script
# requires-python = ">=3.9"
# dependencies = ["cryptography", "imageio-ffmpeg"]
# ///
"""Add models to the blind test, and choose which are compared.

    uv run tools/build.py --list      write models/sentences.csv: what to synthesise and how to name the files
    uv run tools/build.py             load models/<Model name>/*.wav. Then choose the tasks in the dashboard, or here:
    uv run tools/build.py --task "Model A,Model B" --task "Model C,Model D"      add two tasks
    uv run tools/build.py --replace --task "Model A,Model B"                     make this the only task

It levels every clip to the same loudness and format, gives it a meaningless name and locks the answer key again.
Earlier sets, clips and answers are kept. Nothing is written unless every step works.

models/ and private/ stay on your computer (.gitignore): their names give the answer away.
"""
import argparse, base64, collections, concurrent.futures, csv, getpass, gzip, hashlib, hmac, itertools, json, os, random, re, subprocess, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MODELS, AUDIO, KEYFILE = ROOT / 'models', ROOT / 'audio', ROOT / 'private/key.txt'
TRIALS, BOX, SHEET = ROOT / 'data/trials.json', ROOT / 'data/box.json', MODELS / 'sentences.csv'
SOUNDS = {'.wav', '.mp3', '.flac', '.ogg', '.opus', '.m4a'}
# Every clip already in the test sits within 0.3 LU of this. A louder model would be recognised, and preferred.
LOUDNESS, PEAK = -26.3, -1.0
SENTENCES, CHECKS, REPEATS, MAX_MODELS = 32, 2, 2, 6


def base(item): return item.rsplit('.', 1)[0]
def voice_of(item): return 'female' if 'female' in item.rsplit('.', 1)[-1] else 'male'
def own(trials): return {i: t for i, t in trials['texts'].items() if not i.startswith('kit-')}  # sentences from tools/kit.py have their own key
def short(item): return f'{base(item)}_{voice_of(item)}'


# The answer key

def get_secret(box):
    from cryptography.exceptions import InvalidTag
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM
    text = KEYFILE.read_text().strip() if KEYFILE.exists() else getpass.getpass('Build key (dashboard, About, "Copy build key"): ').strip()
    try:
        secret = base64.b64decode(text, validate=True)
        opened = json.loads(gzip.decompress(AESGCM(secret).decrypt(base64.b64decode(box['iv']), base64.b64decode(box['data']), None)))
    except (ValueError, InvalidTag):
        sys.exit('That build key does not open data/box.json. Copy it again from the dashboard' + (f', and delete {KEYFILE}.' if KEYFILE.exists() else '.'))
    if not KEYFILE.exists():
        KEYFILE.parent.mkdir(exist_ok=True)
        with os.fdopen(os.open(KEYFILE, os.O_WRONLY | os.O_CREAT, 0o600), 'w') as f: f.write(text)
    return secret, opened


def lock(secret, content):
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM
    iv = os.urandom(12)
    data = AESGCM(secret).encrypt(iv, gzip.compress(json.dumps(content, ensure_ascii=False).encode()), None)
    return {'iv': base64.b64encode(iv).decode(), 'data': base64.b64encode(data).decode()}


# Sound

def ffmpeg(*args, data=None):
    import imageio_ffmpeg
    r = subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(), '-hide_banner', *map(str, args)], input=data or b'', capture_output=True)
    if r.returncode: raise ValueError(r.stderr.decode(errors='replace').strip().splitlines()[-1])
    return r


def measure(source, chain, data=None):
    log = ffmpeg('-i', source, '-af', f'{chain}ebur128=peak=true', '-f', 'null', '-', data=data).stderr.decode(errors='replace')
    end = log[log.rindex('Summary:'):]
    return [float(re.search(p, end)[1]) for p in (r'I:\s+(-?[\d.]+|-inf)', r'Peak:\s+(-?[\d.]+|-inf)')]


def encode(source, effect=''):
    """The clip as MP3 bytes: 24 kHz, mono, 96 kb/s, no tags, at the common loudness."""
    # Mixed to mono first: the same speech measures louder in stereo.
    chain = 'aformat=channel_layouts=mono,aresample=24000,' + (effect + ',' if effect else '')
    loud, peak = measure(source, chain)
    if loud < -60: raise ValueError('silent, or shorter than half a second')
    gain = LOUDNESS - loud
    for _ in range(4):  # the limiter and the encoder can shift the level a little, so check the result
        limit = f',alimiter=limit={PEAK}dB:level=disabled' if peak + gain > PEAK else ''
        sound = ffmpeg('-i', source, '-map', '0:a:0', '-map_metadata', '-1', '-af', f'{chain}volume={gain:.2f}dB{limit}', '-ac', 1, '-ar', 24000,
                       '-c:a', 'libmp3lame', '-b:a', '96k', '-id3v2_version', 0, '-write_id3v1', 0, '-f', 'mp3', 'pipe:1').stdout
        off = LOUDNESS - measure('pipe:0', '', sound)[0]
        if abs(off) <= .3: return sound
        gain += off
    raise ValueError(f'could not be levelled to {LOUDNESS} LUFS, still {off:+.1f} away')


# Sentences

def write_sheet(trials):
    MODELS.mkdir(exist_ok=True)
    if SHEET.exists(): sys.exit(f'{SHEET} exists already. Move it away first to write a new one.')
    with open(SHEET, 'w', newline='', encoding='utf-8-sig') as f:
        w = csv.writer(f); w.writerow(['file', 'voice', 'kind', 'text', 'english'])
        for item, text in own(trials).items(): w.writerow([short(item) + '.wav', voice_of(item), '', text, trials['en'][item]])
    print(f'{SHEET}\n{len(own(trials))} rows. Synthesise "text" in the given voice, and save it as models/<Model name>/<file>.\nTo test new sentences, add rows.')


def read_sheet(trials, key):
    """Rows for sentences the test does not have yet are added to it."""
    if not SHEET.exists(): return
    known = {short(i): i for i in own(trials)}
    with open(SHEET, newline='', encoding='utf-8-sig') as f:
        for n, row in enumerate(csv.DictReader(f), 2):
            stem, voice, text = Path(row.get('file') or '').stem, (row.get('voice') or '').strip().lower(), (row.get('text') or '').strip()
            if not stem: continue
            if stem in known:
                if text != trials['texts'][known[stem]]: sys.exit(f'sentences.csv, line {n}: the text of {stem} was changed. Give a new sentence a new file name.')
                continue
            if voice not in ('female', 'male') or not text or not stem.endswith('_' + voice): sys.exit(f'sentences.csv, line {n}: a new row needs a text, a voice (female or male), and a file name ending in _female or _male.')
            item = f'{stem[:-len(voice) - 1]}.{voice}'
            known[stem] = item
            trials['texts'][item], trials['en'][item] = text, (row.get('english') or '').strip()
            key['voices'][item], key['cats'][item] = voice, (row.get('kind') or '').strip() or 'other'


# Sets

def make_sets(models, clips, broken, count, rng):
    """clips: {item: {model: clip}}. Each pair of models, each sentence and each side gets its even share."""
    pairs = list(itertools.combinations(models, 2))
    items = {p: [i for i in clips if p[0] in clips[i] and p[1] in clips[i]] for p in pairs}
    for p in pairs:
        if not items[p]: sys.exit(f'"{p[0]}" and "{p[1]}" have no sentence in common, so they cannot be compared.')
    n_pair, n_item, n_first, sets = collections.Counter(), collections.Counter(), collections.Counter(), []
    least = lambda options, cost: min(options, key=lambda x: (cost(x), rng.random()))
    size = min(SENTENCES, len({base(i) for l in items.values() for i in l}))
    if size < 16: sys.exit(f'Only {size} different sentences can be compared. A set needs at least 16.')
    for _ in range(count):
        used, real, checks = set(), [], []
        while len(real) < size - CHECKS:
            open_pairs = {p: [i for i in items[p] if base(i) not in used] for p in pairs}
            open_pairs = {p: l for p, l in open_pairs.items() if l}
            if not open_pairs: break
            p = least(open_pairs, lambda p: n_pair[p]); item = least(open_pairs[p], lambda i: n_item[i, p])
            x, y = p if n_first[p] <= n_first[p[::-1]] else p[::-1]
            n_pair[p] += 1; n_item[item, p] += 1; n_first[x, y] += 1; used.add(base(item))
            real.append([item, clips[item][x], clips[item][y]])
        for k in range(CHECKS):
            item = least([i for i in clips if base(i) not in used and any(m in clips[i] for m in models)], lambda i: n_item[i, 'check'])
            n_item[item, 'check'] += 1; used.add(base(item))
            good = clips[item][rng.choice([m for m in models if m in clips[item]])]
            checks.append([item, good, broken[item]] if rng.random() < .5 else [item, broken[item], good])
        rng.shuffle(real)
        # One check early, so that a set stopped halfway can still count, and one late.
        order = real[:]
        order.insert(rng.randint(3, 7), checks[0]); order.insert(rng.randint(len(order) * 3 // 5, len(order) - 2), checks[1])
        # Two early pairs come back later with the sides swapped.
        early = [t for t in order[:len(order) // 3 + 1] if t not in checks]
        for item, a, b in rng.sample(early, REPEATS):
            order.insert(rng.randint(len(order) * 3 // 5, len(order)), [item, b, a])
        sets.append(order)
    return sets, n_pair


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--list', action='store_true', help='write models/sentences.csv and stop')
    ap.add_argument('--task', action='append', default=[], metavar='NAMES', help='add a task that compares these models, separated by commas. Can be repeated')
    ap.add_argument('--replace', action='store_true', help='hide the current tasks from listeners. Their answers are kept')
    ap.add_argument('--sets', type=int, default=40, help='how many different sets to make for each task (default 40)')
    args = ap.parse_args()
    trials = json.loads(TRIALS.read_text())
    if args.list: return write_sheet(trials)

    secret, opened = get_secret(json.loads(BOX.read_text()))
    key = opened['key']
    read_sheet(trials, key)
    files = {short(i): i for i in own(trials)} | {i: i for i in own(trials)}
    folders = sorted(d for d in MODELS.iterdir() if d.is_dir() and not d.name.startswith('.')) if MODELS.exists() else []
    if args.replace and not args.task: sys.exit('--replace needs at least one --task.')
    if not folders and not args.task: sys.exit('Nothing to add. Put clips in models/<Model name>/, named as in models/sentences.csv (made by --list).')

    # Match files to sentences
    by_name, jobs, problems = {v: k for k, v in key['names'].items()}, [], []
    for d in folders:
        if d.name not in by_name:
            slug = re.sub(r'[^a-z0-9]+', '-', d.name.lower()).strip('-') or 'model'
            sid = next(s for s in itertools.chain([slug], (f'{slug}-{n}' for n in itertools.count(2))) if s not in key['names'])
            by_name[d.name] = sid; key['names'][sid] = d.name
        found = {}
        for f in sorted(d.iterdir()):
            if f.name.startswith('.'): continue
            if f.suffix.lower() not in SOUNDS or f.stem not in files: problems.append(f'{d.name}/{f.name}: no sentence has this file name'); continue
            if files[f.stem] in found: problems.append(f'{d.name}/{f.name}: second file for the same sentence'); continue
            found[files[f.stem]] = f
        if not found: problems.append(f'{d.name}: no clips')
        elif len(found) < len(own(trials)): print(f'Note: {d.name} has {len(found)} of {len(own(trials))} sentences. Only those are compared.')
        for item, f in found.items():
            sid = by_name[d.name]
            clip = hmac.new(secret, f'{sid}|{item}|'.encode() + f.read_bytes(), hashlib.sha256).hexdigest()[:12]
            old = key['current'].get(item, {}).get(sid)
            if old == clip: continue
            if old: problems.append(f'{d.name}/{f.name}: the test already has another clip of {d.name} for this sentence. Name the folder "{d.name} v2", so that answers about the two are not mixed'); continue
            jobs.append((f, '', clip, sid, item))
    if len(key['names']) > MAX_MODELS: problems.append(f'More than {MAX_MODELS} models. The dashboard has {MAX_MODELS} colours.')
    if problems: sys.exit('Nothing was changed.\n' + '\n'.join(problems[:20]) + (f'\nand {len(problems) - 20} more' if len(problems) > 20 else ''))

    # Sentences that are new need a deliberately broken clip for the hidden checks
    broken = {item: c for c, (sid, item) in key['clips'].items() if sid == '!'}
    for f, _, _, _, item in list(jobs):
        if item not in broken:
            clip = hmac.new(secret, f'!|{item}|'.encode() + f.read_bytes(), hashlib.sha256).hexdigest()[:12]
            broken[item] = clip; jobs.append((f, 'acrusher=bits=4:mode=log:mix=1:samples=12,tremolo=f=9:d=0.9', clip, '!', item))

    print(f'Encoding {len(jobs)} clips')
    def work(j):
        try: return encode(j[0], j[1])
        except Exception as e: return f'{j[0].parent.name}/{j[0].name}: {e}'
    with concurrent.futures.ThreadPoolExecutor(min(4, os.cpu_count() or 1)) as pool: sounds = list(pool.map(work, jobs))
    bad = [s for s in sounds if isinstance(s, str)]
    if bad: sys.exit('Nothing was changed.\n' + '\n'.join(bad[:20]))
    for _, _, clip, sid, item in jobs:
        key['clips'][clip] = [sid, item]
        if sid != '!': key['current'].setdefault(item, {})[sid] = clip

    ready = [n for n, sid in by_name.items() if any(sid in c for c in key['current'].values())]
    pool = {i: c for i, c in key['current'].items() if i in broken and i in trials['texts']}
    start = trials.pop('from', 0)
    tasks = trials.get('tasks') or [{'id': f's{start}', 'from': start, 'to': len(trials['sets'])}]
    if args.replace: trials['shelf'] = trials.get('shelf', []) + tasks; tasks = []  # the dashboard can bring them back
    for wanted in args.task:
        names = [n.strip() for n in wanted.split(',') if n.strip()]
        if len(set(names)) < 2 or len(set(names)) < len(names) or set(names) - set(ready):
            sys.exit(f'Nothing was changed. --task "{wanted}" needs two or more different names from: {", ".join(ready)}')
        sets, n_pair = make_sets([by_name[n] for n in names], pool, broken, args.sets, random.SystemRandom())
        tasks.append({'id': f's{len(trials["sets"])}', 'from': len(trials['sets']), 'to': len(trials['sets']) + len(sets)})
        trials['sets'] += sets
        print(f'New task: {" against ".join(names)}, {len(sets)} sets of {len(sets[0])} pairs')
    trials['tasks'] = tasks

    trials.pop('pack', None)  # sets are only ever added, so that every answer still finds its own
    for (_, _, clip, _, _), sound in zip(jobs, sounds): (AUDIO / f'{clip}.mp3').write_bytes(sound)
    for path, content in ((BOX, lock(secret, opened)), (TRIALS, trials)):
        tmp = path.with_suffix('.tmp'); tmp.write_text(json.dumps(content, ensure_ascii=False)); tmp.replace(path)
    subprocess.run([sys.executable, ROOT / 'tools/audio.py'], check=True)
    print(f'\nModels ready: {", ".join(ready)}\nTasks: {len(tasks)}')
    print('\nPut it online:\n  git add audio data && git commit -m "Update the test" && git push')
    if not args.task: print('Then open the dashboard and go to Tasks, to choose which models are compared.')


if __name__ == "__main__": main()
