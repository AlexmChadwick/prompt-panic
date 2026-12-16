# Prompt Panic!

An original browser game about getting increasingly unreasonable things out of an AI. Twenty missions span four packs of five rounds. Players can switch packs mid-run without losing their drafts until the page reloads. Each pack has its own leaderboard and a personal best stored in the browser.

| Pack | Link parameter | First job |
| --- | --- | --- |
| Classic | `?pack=classic` | Build a billion-dollar app by tomorrow. |
| Vibe Coding | `?pack=coding` | Fix a bug with no useful details. |
| Side Hustles | `?pack=hustle` | Write a résumé for a raccoon. |
| Touch Grass | `?pack=offline` | Work out without moving. |

## Difficulty

Each ranked pack has separate drafts, personal bests and leaderboards for three difficulties. Classic keeps the original puzzles and scores. Switch modes above the mission or add `?difficulty=hard` or `?difficulty=veryhard` to the game URL. For example, try [Very Hard Vibe Coding](http://localhost:3000/?pack=coding&difficulty=veryhard).

- **Hard** gives you 700 characters. Assign a role, set a constraint, specify the output format and ask for reasoning or define success.
- **Very Hard** gives you 2,000 characters and a budget of 90 to 220 words. Include a role, audience, delimited context, three numbered constraints, an exact format, two labelled examples, reasoning, success criteria and a self-check. Put the task last or end with a question mark.

one-line examples end on that line. examples with `input:` or `output:` fields continue until a blank line or a new section, even if they have a title. quoted or fenced values stay together across lines.

Both modes use Classic’s judge on the entire normalized prompt and require relevance of at least 65. Completing the structure adds 5 or 15 points respectively, capped at 100. Open **Why these rules?** for the exact checklist and reading list.

## Freeplay

[Play Freeplay locally](http://localhost:3000/?pack=freeplay) for 300 extra questions. Choose any of six topics, or shuffle them together. Each draw has a matching punchline and an optional challenge worth up to five points, capped at 100 per question. Skips and retries are unlimited. Questions cycle when the selected pool runs out.

Freeplay stays off the public leaderboards. The browser remembers seen question IDs, the current draw and each question’s high score. Drafts only last while the tab stays open. The bank lives in `public/questions/` with one file per topic. Append new rows to preserve existing question IDs. Each row holds a request, reply, and two groups of synonyms for matching the prompt to the request.

## Play locally

Use Node.js 22.22 or a current Node.js 24 LTS release. There are no package dependencies, build step, model downloads or API keys.

```sh
npm start
```

Open [localhost:3000](http://localhost:3000/). Run `npm test` to exercise the scoring model, rules, volume detection, dictation commands and leaderboards. The server tests listen on temporary loopback ports and use disposable databases.

## Put it on your site

Deploy `public/`, `server.js` and `package.json` together on a Node host. Use one process with a persistent writable directory for the SQLite leaderboard. A container can use the included Dockerfile.

```sh
docker build -t prompt-panic .
docker run --rm -p 127.0.0.1:3000:3000 -v prompt-panic-data:/app/data prompt-panic
```

Serve over HTTPS through your reverse proxy. To mount at `/panic/`, strip that prefix for the game and API requests. See [hosting and API notes](backend/README.md) for settings, moderation considerations and the data retained. A static server can serve just `public/` for solo play. The leaderboard needs the Node endpoint.

## What runs where

- The browser runs a [340-parameter neural network](training/README.md) trained on invented English prompts. It predicts the round score and three feedback metrics. Unusual paraphrases may score poorly, and the model can be gamed. The overall result averages the five round scores.
- The game picks from written jokes. The game uses no generative AI service.
- Voice mode uses the browser's English speech recognition when available on HTTPS or localhost. The browser may process speech remotely. The game server receives no audio. A local volume meter estimates which English words were yelled and capitalizes them. Start at a normal volume, then emphasize a word. Try High sensitivity for a quiet mic and Low for a hot one. Word boundaries are estimates, so background noise and fast speech can affect capitalization. If a microphone meter is unavailable, dictation still supports spoken formatting commands. A player can say “shout please”, “triple bang”, “heart symbol” or “sad face”. Starting dictation with “all caps” or “lowercase” applies to that dictation. Stop to edit the transcript and submit it manually.
- Only posting a score sends prompts to the game server. It checks all five rounds and recomputes the score. SQLite retains a digest for duplicate detection, the nickname, score and insertion order. The game never saves raw prompts on the server. Names are public and unmoderated.
- Edit `public/game.js`, `public/coding.js` and `public/extra.js` for missions and rules. `public/judge.js` defines topic matches and scoring features. The interface, audio cues and reaction selection live in `public/app.js`. Fonts are served locally with their licenses in `public/fonts/`.
