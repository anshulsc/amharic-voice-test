# Voice Listening Test

A blind listening test for Amharic and Afaan Oromo speech. Listeners enter a unique username, complete **Part 1 (1–5 single-voice naturalness ratings)**, and then complete **Part 2+ (A vs. B pairwise comparisons)**.

**Take the test: [Amharic](https://anshulsc.github.io/amharic-voice-test/?lang=am) or [Afaan Oromo](https://anshulsc.github.io/amharic-voice-test/?lang=om)**

Which system made each clip is hidden until the test is over; `data/box.json` and `data/kits.json` hold the answer keys encrypted. Answers are saved automatically in Firebase (Frankfurt), and the sealed dashboard (`#admin`) exports **Answers (CSV)**, **Results (CSV)**, and **MOS (CSV)** with live correlation metrics.

## What is where

| Path | What it is |
|---|---|
| `index.html`, `css/` | The page and its styles |
| `js/app.js` | The listening test: playing, answering, saving |
| `js/dash.js` | The dashboard, at `#admin` |
| `js/stats.js` | Ranking and word error statistics |
| `js/sets.js` | Makes the sets of a new task |
| `js/cloud.js` | Firebase |
| `audio/` | Every clip, as `<clip id>.mp3` |
| `data/trials.json` | Sentences, translations and the sets of pairs |
| `data/box.json` | The answer key and transcripts, encrypted |
| `data/kits.json` | The answer key of tasks made by `tools/kit.py`, encrypted |
| `tools/kit.py` | Loads a finished A/B kit as tasks |
| `tools/build.py` | Adds models and tasks |
| `tools/audio.py` | Checks `audio/` |

## Load a finished A/B kit

A kit is a folder with `answer_key_PRIVATE.json` and `survey/audio/pair_001_a.wav`, `pair_001_b.wav` and so on.

    uv run tools/kit.py path/to/kit path/to/other_kit      # add their pairs as tasks
    uv run tools/kit.py --only path/to/kit                 # and hide the current tasks

Each two models compared become one task, in the language of the kit. Every listener hears every pair once, in an order of their
own, with the sides shuffled evenly, so A and B in the answers are not A and B in the kit. A task of up to 12 pairs gets one
hidden check and one swapped repeat, longer ones two of each. Clips are levelled again, to equal loudness as heard (LUFS).

The answers are locked with a key of their own, `private/kits-key.txt`. The dashboard asks for it once. Keep that file: it is
never committed, and nobody can read the answer key without it.

Give each group its own link: `?lang=am` for Amharic, `?lang=om` for Afaan Oromo. Without it, listeners choose.

## Results as CSV

At the top of the dashboard. Both files follow the filters, and leave out listeners you have unticked.

- **Answers (CSV)** has one row for every answer, with the listener, the sentence, both models, the choice, the model preferred,
  the kit's `pair_id` and `subtrack`, and whether it counts. `preference_score` runs from 2 (A much better) to -2 (B much better).
- **Results (CSV)** has one row for each task and each part of it: wins, ties, losses, interval, p-values and agreement.
  Report `p_listeners`. `p_binomial_answers` treats all answers as independent, which overstates the evidence when one person
  gives many. Neither is corrected for the number of tasks.

**Audio list (CSV)**, in the Audio tab, says what is behind each file.

## Add a model

You need [uv](https://docs.astral.sh/uv/), which fetches everything else.

1. `uv run tools/build.py --list` writes `models/sentences.csv`, with each sentence and the file name to use.
2. Synthesise them and put the clips in one folder for each model. The folder name is the name the dashboard shows.

       models/My new model/n1_female.wav
       models/My new model/n1_male.wav

3. `uv run tools/build.py` levels the loudness and hides the names. The first time, it asks for the build key: open the
   dashboard, go to **About** and choose **Copy build key**.
4. `git add audio data && git commit -m "Add models" && git push`
5. Choose the tasks, as below.

Earlier answers are kept and still count. To test other sentences, add rows to `models/sentences.csv`. An improved version of a
model needs its own folder name, such as `My model v2`. New models have no word error figures, because those come from
transcripts made elsewhere. `models/` and `private/` are never committed.

## Tasks: which models are compared

A task compares two models. One person can do every task in their language, and sees "Task 1", "Task 2" and so on with their
progress in each and in all. Everyone gets the tasks in an order of their own.

- **In the dashboard:** open **Tasks**, tick the pairs of models to compare, then **Download the new test** and drop the file
  into `data/` on GitHub.
- **Or in a terminal:** `uv run tools/build.py --task "Model A,Model B" --task "Model C,Model D"`

Each task needs its own 8 listeners for a verdict. Results are judged task by task, with intervals widened for the number of
tasks. Models are ranked together only when the tasks link them all.

## Choose whose answers count

In the dashboard, open **Listeners** and untick anyone you do not want, such as your own trial runs. They leave every result
and export. Nothing is deleted. The choice is kept in the browser you made it in. Decide by who the person is, not by which
model they preferred, or the result is no longer fair.

## Audio

Clips sit in one folder under meaningless ids on purpose. This repository is public, so a folder or file named after a model
would give the answer away. To see what each file is, open the dashboard, go to **Audio** and choose **Audio list (CSV)**. Keep that list
out of the repository.

    python3 tools/audio.py               # check that every clip is there and that no name or tag gives a model away
    python3 tools/audio.py --unpack p    # first turn packed clips (p/*.json) into MP3 files

## Run it locally

    python3 -m http.server

Then open http://localhost:8000. Answers stay in your browser.

## The listening page

- **Side panel**: every clip or pair of the current part as a numbered square (filled is done, dashed is started). Choose any
  square to go there. All parts are listed below it. On phones and tablets the squares are a strip above the sentence.
- **Home** works from every screen and saves the answer on the screen first. Finished parts can be reviewed and changed.
- **Light and dark**: light by default, and the choice is remembered on the device.
- **Keys**: A and B or Space play, 1 to 5 choose, Enter goes on, the arrows move.
- Listeners see the same neutral words for every comparison. The `title` and `desc` of a task are for the dashboard only,
  because they would hint at the expected answer.
- Language level and device are optional questions and stay empty when skipped. "Some or none" is left out of the results.
- **Save my answers (JSON)**, on the parts screen, gives a tester their own answers as a file: the raw sessions and the same answers in
  words, without model names. Load such files in the dashboard under About, Add answers sent to you.
