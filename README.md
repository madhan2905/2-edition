# 🧩 PuzzioG

A little word-guessing game made by the PsioG BT/TAC team. Guess the hidden word in 6 tries. Words aren't always 5 letters — the grid adjusts to fit. Solve it (or don't) and PuzzioG reveals **the connection**: the theme the word belongs to (Technology, Business, Advisory, Culture...) and a short, usually slightly funny, note on why it made the list.

This is the polished, "actual game" version — streaks, confetti, character quips, the works.

## Play locally

No build step, no install. Just open the file:

```
open index.html
```

or double-click `index.html`. It also runs fine straight from GitHub Pages, since every asset path is relative.

## Deploy to GitHub Pages

1. Push this folder's contents to a GitHub repository (e.g. `puzziog`).
2. In the repo, go to **Settings → Pages**.
3. Under **Build and deployment**, set **Source** to `Deploy from a branch`.
4. Choose the branch (e.g. `main`) and root folder `/`.
5. Save. GitHub publishes the site at `https://<your-username>.github.io/<repo-name>/`.

No server, database, or environment variables are needed — it's a static site.

## Project structure

```
puzziog/
│
├── index.html        # markup for start screen, game screen, modals, result card
├── style.css          # brand colors, layout, animation, confetti
├── game.js            # word bank + game logic
│
├── assets/
│   └── psiog-logo.png
│
└── README.md
```

## How scoring works

- Standard Wordle-style evaluation, with correct duplicate-letter handling: correct positions are matched first, then remaining letters are checked against what's left in the answer, so a repeated letter is never over-credited.
- Stats (games played, win %, current streak, best streak, average guesses to win) are tracked locally in the browser via `localStorage`. They never leave the device — there's no backend.
- Losing a game resets the current streak but never touches best streak or total games.

## How the word bank works

Every word lives in the `WORD_BANK` array at the top of `game.js`:

```js
{
  word: "CLOUD",
  category: "TECHNOLOGY",
  description: "A place where a lot of modern technology lives."
}
```

- `word` — the answer, uppercase. Any length works; the grid and keyboard adapt automatically.
- `category` — shown only after the game ends, in the "connection" reveal. Existing categories are `TECHNOLOGY`, `BUSINESS`, `ADVISORY`, `TECHNOLOGY / AI`, and `CULTURE`, but you can introduce new ones freely.
- `description` — the short line explaining why the word made the list.
- `easterEgg` *(optional)* — an extra one-off quip that sometimes appears alongside the win message for that specific word.

### Adding a new word or category

Just add another object to the array — no other code changes needed:

```js
const WORD_BANK = [
  { word: "CLOUD", category: "TECHNOLOGY", description: "A place where a lot of modern technology lives." },
  // ...existing words...
  {
    word: "OUTCOME",
    category: "BUSINESS",
    description: "The thing every good advisory engagement is judged on."
  },
];
```

New categories don't need to be registered anywhere else — the only category-aware code is `categoryIcon()` in `game.js`, which picks an emoji for the reveal screen based on keywords in the category name (falls back to 🔎 for anything it doesn't recognise). Add a keyword branch there if you want a specific new category to get its own icon.

PuzzioG avoids repeating the same word twice in a row — it won't repeat any word until the whole pool has been played once — so the bigger the word bank, the fresher it feels. Designed to comfortably grow to 50–100+ words.

## A note on "invalid guesses"

There's no dictionary bundled with the game, so PuzzioG can only detect one kind of invalid guess: an incomplete one (fewer letters than the answer). If you want real word validation later, drop a word list into a new file (e.g. `wordlist.js` exporting a `Set` of valid words) and check against it at the top of `submitGuess()` in `game.js`.

## What's not built yet (on purpose)

The code is structured so a **PuzzioG of the Day** mode can be added later without touching the core engine — swap the random `getNextWord()` picker for a date-based `getDailyWord()` and the grid, keyboard, evaluation, and reveal all keep working as-is.

## A couple of things to notice

There are a few small, unexplained things in the game. That's intentional.
