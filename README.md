# Uptick

Uptick is a pixel-art browser game about finance and economics. You answer questions, and good answers move your character (black suit, black briefcase) up a 60-floor New York skyscraper.

You start at street level, among the yellow cabs and halal carts. As you climb, the sky goes from daylight to sunset to stars. Only a perfect run reaches the rooftop, where a helicopter picks you up.

It's built with plain JavaScript and Canvas 2D. There are no dependencies and no build step.

## Running it

The game loads its questions with `fetch`, so opening `index.html` directly won't work. You need a local server:

```bash
git clone https://github.com/tiffanieiscoding/Uptick.git
cd Uptick
python3 -m http.server 8000
```

Then go to http://localhost:8000. If you use VS Code, the Live Server extension works too, and that's how I run it. I mostly test in Safari on a computer.

## How a run works

A run is 7 questions, with 15 seconds for each. They get harder as you go, and the game tries not to repeat ones you've seen recently.

| Type | What you do | Scoring |
| --- | --- | --- |
| Multiple choice | Pick one of four answers | A second try is worth half points |
| Year | Type the year something happened | Close guesses get partial points |
| Estimate | Type a number | Based on how many times too high or too low you are |
| Name | Type a person, place or institution | Accents and capitals don't matter |

Each question is worth up to 100 points. Answer within 2 seconds and you get 10 more, as long as you earned at least half points.

After each question you get a short fact about the answer.

## Practice mode

Practice has no timer and no tower. You pick one of 10 themes, from investing basics to crypto, or mix them all. Questions come in sets of 10, all multiple choice, and the ones you missed come back first.

## Controls

| Key | Action |
| --- | --- |
| `1` to `4` | Choose an answer |
| `Enter` | Start, confirm, next question |
| `Esc` | Back to the menu (press twice during a run) |
| `M` | Mute |
| `F` | Fullscreen |

You can change your name, skin tone and hair from the title screen. Your profile, best floor and practice progress are saved in your browser's `localStorage`. There's no account or server, so clearing your browser data erases them, still working on this ^^

## Project structure

```
index.html              page markup and HUD
css/style.css           layout and animations
js/main.js              loads the questions and starts the game
js/game.js              rounds, timer, score, altitude, profile
js/practice.js          practice mode
js/scoring.js           scoring for years, numbers and names
js/scene.js             sky, street, tower, character, helicopter
js/floors.js            office interiors inside the tower
js/title.js             logo and ticker on the title screen
js/audio.js             sound effects, street noise and wind
data/questions.json     the question bank (256 questions)
data/practice.json      practice themes
tools/                  Python scripts that generate both data files
```

## Adding questions

Don't edit the JSON files by hand, because the scripts overwrite them.

1. Add your question at the end of the matching list (`MCQ`, `DATES`, `NUMBERS` or `NAMES`) in `tools/build_questions.py`. IDs come from the position in the list, so inserting one in the middle shifts all the others.
2. Add its ID to a theme in `tools/build_practice.py`. Name questions also need three wrong options there, for practice mode.
3. Regenerate the files:

```bash
python3 tools/build_questions.py data/questions.json
python3 tools/build_practice.py
```

The second script stops with an error if a question has no theme.

If you spot a wrong answer or an outdated fact, please open an issue.
