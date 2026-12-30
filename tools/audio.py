#!/usr/bin/env python3
"""Fill audio/ from packed clips, and check that the test is complete and still blind.

    python3 tools/audio.py                 check audio/ against data/trials.json
    python3 tools/audio.py --unpack p      first unpack p/*.json (clip id -> base64 MP3) into audio/

Clips stay in one flat folder under opaque ids. Folders or file names that say which
model made a clip would unblind anyone who opens the network tab or this repository.
"""
import argparse, base64, json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
AUDIO = ROOT / 'audio'


def unpack(folder):
    n = 0
    for pack in sorted(Path(folder).glob('*.json')):
        for clip, data in json.loads(pack.read_text()).items():
            if not re.fullmatch(r'[0-9a-f]{12}', clip):
                sys.exit(f'{pack}: "{clip}" is not an opaque clip id')
            (AUDIO / f'{clip}.mp3').write_bytes(base64.b64decode(data, validate=True))
            n += 1
    print(f'{n} clips unpacked into {AUDIO}')


def check():
    trials = json.loads((ROOT / 'data/trials.json').read_text())
    used = {clip for s in trials['sets'] for t in s for clip in t[1:]}
    mos_clips = {it['clip'] for items in trials.get('mos', {}).values() for it in items}
    used |= mos_clips
    have = {f.stem: f for f in AUDIO.glob('*.mp3')}
    bad = [f'missing: {c}.mp3' for c in sorted(used - have.keys())]
    bad += [f'name is not an opaque id: {f.name}' for f in AUDIO.iterdir() if not re.fullmatch(r'[0-9a-f]{12}\.mp3', f.name)]
    bad += [f'no text for {t[0]}' for s in trials['sets'] for t in s if t[0] not in trials['texts'] or t[0] not in trials['en']]
    bad += [f'part 1 ({lang}): only some clips have a sentence, which tells them apart' for lang, items in trials.get('mos', {}).items() if len({bool(it.get('text')) for it in items}) > 1]
    for clip, f in have.items():
        head = f.read_bytes()[:3]
        if head == b'ID3':
            bad.append(f'{f.name} has ID3 tags, which could name the model')
        elif head[:1] != b'\xff':
            bad.append(f'{f.name} is not an MP3')
    if bad:
        sys.exit('\n'.join(bad))
    print(f'OK: {len(have)} clips ({len(mos_clips)} MOS), {len(used)} used in {len(trials["sets"])} sets of {len(trials["sets"][0])} pairs')


args = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
args.add_argument('--unpack', metavar='FOLDER')
args = args.parse_args()
AUDIO.mkdir(exist_ok=True)
if args.unpack:
    unpack(args.unpack)
check()
