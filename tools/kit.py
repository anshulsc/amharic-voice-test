#!/usr/bin/env python3
# /// script
# requires-python = ">=3.9"
# dependencies = ["cryptography", "imageio-ffmpeg"]
# ///
"""Load finished blind A/B kits: folders with answer_key_PRIVATE.json and survey/audio/pair_NNN_a.wav, pair_NNN_b.wav.

    uv run tools/kit.py KIT [KIT ...]          add their pairs as tasks, one for each two models compared
    uv run tools/kit.py --only KIT [KIT ...]   and hide the current tasks from listeners. Their answers are kept

Every listener gets every pair of a task once, in an order of their own. Which model is A is shuffled, evenly. Hidden checks and
swapped repeats are added, clips are levelled like all others, and nothing public names a model or a kit.

The answers are locked in data/kits.json with a key of their own, private/kits-key.txt. The dashboard asks for it once.
"""
import argparse, base64, collections, concurrent.futures, gzip, hashlib, hmac, json, os, random, re, subprocess, sys
from pathlib import Path

sys.dont_write_bytecode = True
from build import AUDIO, BOX, ROOT, TRIALS, encode, lock

KITS, KEYFILE = ROOT / 'data/kits.json', ROOT / 'private/kits-key.txt'
DECIDE = 6  # seconds to choose, on top of hearing both clips, for the time shown to listeners
EMPTY = {'clips': {}, 'names': {}, 'cats': {}, 'voices': {}, 'current': {}, 'pairs': {}}


def open_key():
    from cryptography.exceptions import InvalidTag
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM
    if not KITS.exists():
        if not KEYFILE.exists():
            KEYFILE.parent.mkdir(exist_ok=True)
            with os.fdopen(os.open(KEYFILE, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), 'w') as f: f.write(base64.b64encode(os.urandom(32)).decode())
        return base64.b64decode(KEYFILE.read_text()), json.loads(json.dumps(EMPTY))
    if not KEYFILE.exists(): sys.exit(f'{KEYFILE} is missing. It is needed to add to data/kits.json.')
    secret, box = base64.b64decode(KEYFILE.read_text()), json.loads(KITS.read_text())
    try: return secret, json.loads(gzip.decompress(AESGCM(secret).decrypt(base64.b64decode(box['iv']), base64.b64decode(box['data']), None)))
    except InvalidTag: sys.exit(f'{KEYFILE} does not open data/kits.json.')


def voice_of(p):
    g = str(p['meta_a'].get('gender') or '').upper()[:1]
    if g in ('F', 'M'): return 'female' if g == 'F' else 'male'
    m = re.search(r'_(female|male)_', p['source_wav_a'])
    return m[1] if m else 'unstated'


def plan_sets(items, broken, count, rng):
    """items: [(item, clip, clip)]. Every set holds every pair. Sets come in twos with opposite sides, so each side gets its even share."""
    n = len(items); extra = 1 if n <= 12 else 2; sets = []
    while len(sets) < count:
        flip = [i < n // 2 + (n % 2 and rng.random() < .5) for i in range(n)]; rng.shuffle(flip)
        for turn in (False, True):
            real = [(i, b, a) if f != turn else (i, a, b) for (i, a, b), f in zip(items, flip)]
            for _ in range(5000):
                order = real[:]; rng.shuffle(order); early = rng.sample(order[:n // 3 + 1], extra)
                checks = [(i, g, broken[i]) if rng.random() < .5 else (i, broken[i], g) for i, a, b in rng.sample(items, extra) for g in [rng.choice([a, b])]]
                late = lambda: len(order) * 3 // 5
                # One check early, so that a set stopped halfway can still count. The other checks and the repeats come late.
                order.insert(rng.randint(3, 7), checks[0])
                for c in checks[1:]: order.insert(rng.randint(late(), len(order) - 1), c)
                for i, a, b in early: order.insert(rng.randint(late(), len(order)), (i, b, a))
                at = collections.defaultdict(list)
                for k, t in enumerate(order): at[t[0]].append(k)
                # The same sentence never comes back within four pairs.
                if all(y - x >= 4 for l in at.values() for x, y in zip(l, l[1:])): break
            else: sys.exit('A task is too short to keep repeated sentences apart.')
            sets.append([list(t) for t in order])
    return sets[:count]


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('kits', nargs='+', type=Path, metavar='KIT')
    ap.add_argument('--only', action='store_true', help='hide the current tasks from listeners. Their answers are kept')
    ap.add_argument('--sets', type=int, default=40, help='how many different orders to make for each task (default 40)')
    args = ap.parse_args()
    trials = json.loads(TRIALS.read_text())
    secret, key = open_key()
    name = lambda *parts, n=12: hmac.new(secret, b'|'.join(p if isinstance(p, bytes) else str(p).encode() for p in parts), hashlib.sha256).hexdigest()[:n]

    groups, files, length = collections.OrderedDict(), {}, {}  # files: clip -> (file, model, item)
    for kit in args.kits:
        try: answers = json.loads((kit / 'answer_key_PRIVATE.json').read_text())
        except FileNotFoundError: sys.exit(f'{kit} has no answer_key_PRIVATE.json.')
        study, pairs = answers['study_id'], answers['pairs'].values()
        if any(p['study'] == study for p in key['pairs'].values()): sys.exit(f'{study} is loaded already. Nothing was changed.')
        # An Amharic kit can hold a few English sentences. The listeners' language is that of most pairs.
        lang = collections.Counter(p['language'] for p in pairs).most_common(1)[0][0]
        subs = collections.defaultdict(set)
        for p in pairs:
            subs[frozenset((p['sys_1'], p['sys_2']))].add(p['subtrack'])
            for m in (p['sys_1'], p['sys_2']): key['names'].setdefault(m, m)  # the dashboard lists them in this order
        for p in pairs:
            models = frozenset((p['sys_1'], p['sys_2'])); voice = voice_of(p); clips = {}
            for side in 'ab':
                f = kit / 'survey/audio' / f"{p['pair_id']}_{side}.wav"; sound = f.read_bytes()
                if hashlib.sha256(sound).hexdigest() != p[f'sha256_{side}']: sys.exit(f'{f} is not the clip its answer key describes. Nothing was changed.')
                clips[side] = (f, p[f'system_{side}'], sound)
            # The same sentence in the same voice is one item, unless a model has two different clips of it.
            item = f"kit-{name(lang, p['source_case_id'], p['prompt_text'], voice, n=8)}.{voice}"
            ids = {s: name(m, item, sound) for s, (_, m, sound) in clips.items()}
            if any(key['current'].get(item, {}).get(clips[s][1], ids[s]) != ids[s] for s in 'ab'):
                item = f"kit-{name(study, p['pair_id'], n=8)}.{voice}"; ids = {s: name(m, item, sound) for s, (_, m, sound) in clips.items()}
            for s, (f, m, _) in clips.items():
                files[ids[s]] = (f, m, item); length[ids[s]] = p[f'dsp_{s}']['duration_s']
                key['clips'][ids[s]] = [m, item]; key['current'].setdefault(item, {})[m] = ids[s]
            trials['texts'][item], trials['en'][item] = p['prompt_text'], ''
            key['voices'][item] = voice; key['cats'].setdefault(item, p['subtrack'] if len(subs[models]) > 1 else p['category'])
            key['pairs'][','.join(sorted(ids.values()))] = {k: p[k] for k in ('pair_id', 'track', 'subtrack')} | {'study': study}
            groups.setdefault((study, lang, models), []).append((item, ids['a'], ids['b']))

    broken = {}
    for clip, (f, m, item) in list(files.items()):
        if item not in broken: broken[item] = b = name('!', item, f.read_bytes()); key['clips'][b] = ['!', item]; files[b] = (f, '!', item)
    print(f'Encoding {len(files)} clips')
    def work(x):
        f, m, _ = x
        try: return encode(f, 'acrusher=bits=4:mode=log:mix=1:samples=12,tremolo=f=9:d=0.9' if m == '!' else '')
        except Exception as e: return f'{f}: {e}'
    with concurrent.futures.ThreadPoolExecutor(min(4, os.cpu_count() or 1)) as pool: sounds = list(pool.map(work, files.values()))
    bad = [s for s in sounds if isinstance(s, str)]
    if bad: sys.exit('Nothing was changed.\n' + '\n'.join(bad[:20]))

    start = trials.pop('from', 0)
    now = trials.get('tasks') or [{'id': f's{start}', 'from': start, 'to': len(trials['sets'])}]
    # Hidden tasks stay on the shelf, so that the dashboard can bring them back with their answers.
    if args.only: trials['shelf'] = trials.get('shelf', []) + now; now = []
    rng = random.SystemRandom()
    for (study, lang, models), items in groups.items():
        sets = plan_sets(items, broken, args.sets, rng); at = len(trials['sets']); trials['sets'] += sets
        secs = sum(sum(length.get(c, length.get(next(o for o in t[1:] if o in length))) for c in t[1:]) + DECIDE for s in sets for t in s) / len(sets)
        now.append({'id': f's{at}', 'from': at, 'to': at + len(sets), 'lang': lang, 'min': round(secs / 60)})
        print(f'{lang}  {" against ".join(sorted(models))}: {len(items)} pairs, {len(sets[0])} with checks and repeats, about {round(secs / 60)} minutes')
    trials['tasks'] = now; trials.pop('pack', None)

    for clip, sound in zip(files, sounds): (AUDIO / f'{clip}.mp3').write_bytes(sound)
    for path, content in ((KITS, lock(secret, key)), (TRIALS, trials)):
        tmp = path.with_suffix('.tmp'); tmp.write_text(json.dumps(content, ensure_ascii=False)); tmp.replace(path)
    subprocess.run([sys.executable, ROOT / 'tools/audio.py'], check=True)
    print(f'\nPut it online:\n  git add audio data && git commit -m "Update the test" && git push\nThen open the dashboard and paste the key in {KEYFILE}.')


if __name__ == '__main__': main()
