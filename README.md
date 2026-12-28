# Amharic voice blind test

A listening test. You hear two voices read the same Amharic sentence and say which sounds more natural.

**Take the test: https://anshulsc.github.io/amharic-voice-test/**

Which model made each clip is hidden until the test is over, and `data/box.json` holds it encrypted. Answers are saved in
Firebase, in Frankfurt. Only the person running the test can read them.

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
| `tools/build.py` | Adds models and tasks |
| `tools/audio.py` | Checks `audio/` |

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

A task compares two models. One person can do any number of tasks, and sees "Task 1", "Task 2" and so on with their
progress in each and in all. Everyone gets the tasks in an order of their own.

- **In the dashboard:** open **Tasks**, pick two models, choose **Add task**, then **Download the new test** and drop the file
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
would give the answer away. To see what each file is, open the dashboard and choose **Export audio list**. Keep that list
out of the repository.

    python3 tools/audio.py               # check that every clip is there and that no name or tag gives a model away
    python3 tools/audio.py --unpack p    # first turn packed clips (p/*.json) into MP3 files

## Run it locally

    python3 -m http.server

Then open http://localhost:8000. Answers stay in your browser.
