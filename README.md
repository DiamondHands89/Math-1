# Digit Dash

Beat the clock. Build the combo. Math from Kindergarten to Calculus.

A learning game from **Diamond Hands Development**, playable in any browser on phone, tablet or desktop, and
listed under **Learning** in Diamond Hub.

A rapid-fire math arcade. Pick a grade from Kindergarten to Grade 12 (Algebra 1, Geometry, Algebra 2,
Precalculus and Calculus at the top), then answer as many problems and expressions as you can.

- **Sprint**: 60 seconds; each wrong answer costs 3 seconds.
- **Survival**: three lives, and the clock for each problem shrinks as your streak grows.
- **Daily Dash**: the same 60-second set for everyone at your grade, with a once-a-day coin bonus.
- **Practice**: no clock; earns nothing.

Right answers build a combo (up to ×5) with speed bonuses. Rounds pay Dash Coins (spend them on six themes) and
XP (player levels), and there are 12 badges and personal bests per grade. Missed problems are reviewed with a
worked explanation at the end of each round.

Problems come from `js/mathlib.js`: 84 topics, each with an endless generator. Digit Dash uses the quick ones,
mixing in a few from the grade below. Number answers are typed on the keypad (fractions like 3/4 and negatives
work; any equal value counts); the rest are multiple choice (keys 1–4).

## Run it

```
python3 -m http.server 8000      # then open http://localhost:8000
```

Any static file server works. Opening `index.html` straight from disk won't work, because browsers block
JavaScript modules on `file://` URLs. There is no build step.

## Deploy on GitHub Pages

Settings → Pages → Deploy from a branch → `main` / root. The `.nojekyll` file is already in place. The game then
lives at `https://diamondhands89.github.io/Math-1/`, which is the address Diamond Hub links to.

## Classroom Credits

Digit Dash is a Diamond Hands learning game for **Math**. Every finished round earns Classroom Credits; the most
a round can earn grows exponentially with the grade the player picks (K–5: 1–10, middle school: 18–54, high school:
94–503). A round under 50% correct earns nothing. A full round is 12 answers; answering fewer scales credits down.

- Opened from Diamond Hub, the game knows the student and the hub's address, and tags each round with the student.
- If the game and the hub share a site (both on `diamondhands89.github.io`), the hub reads the rounds directly.
  Otherwise the **Send to Diamond Hub** button on the home screen carries them over in a link.
- Teachers see the credits in Diamond Classroom, under the rules they set for their class (daily or weekly,
  minimum minutes, cap, minimum grade, and only courses aligned with Math).

`js/classroom.js` is shared, unchanged, with Diamond Hub and the other learning games; `js/kit.js` and
`css/kit.css` are shared by the games. Update every copy together.

## Files

```
index.html        screens: home, play, results, themes, badges, bests
css/style.css     look and themes
js/main.js        the game
js/mathlib.js     K–12 math topics and question generators (shared with Concept Vault and Problem Pathfinder)
js/classroom.js   Classroom Credits (shared with Diamond Hub)
js/kit.js         shared game helpers: grade picker, sound, confetti, storage
css/kit.css       shared styles for the grade picker and Classroom Credits card
icon.svg          favicon
```
