# Hosting the leaderboard

Run `npm start` from the project root with Node 22.22 or later. The server uses the built-in SQLite module, which may print an experimental warning. Open [localhost:3000](http://localhost:3000/).

For a shared board, deploy one long-running Node process with a persistent writable disk. The server serves `public/` and the leaderboard on the same origin. Keep the database outside `public/`.

| Environment variable | Default | Purpose |
| --- | --- | --- |
| `HOST` | `localhost` | Set to `0.0.0.0` for a container that must accept external traffic. |
| `PORT` | `3000` | TCP port for the game and API. |
| `DATA_DIR` | `data/` under the project root | Directory for `leaderboard.sqlite`. Relative overrides resolve from the working directory. The Docker image sets it to `/app/data`, which is declared a volume. Mount a named volume or persistent disk there, or scores vanish when the container is replaced. |
| `TRUST_PROXY` | off | Set to `1` only when direct access is blocked and a trusted reverse proxy writes the client's address as the last value of `X-Forwarded-For`. |

Use HTTPS for public hosting. For a subdirectory such as `/panic/`, redirect `/panic` to `/panic/` and strip the prefix before forwarding all requests, including `/panic/api/leaderboard`. Disable request-body logging on the proxy.

## Mission packs and upgrades

Each pack and difficulty has its own rankings and duplicate checks. Back up the database before upgrading. Startup upgrades the existing volume in place in one transaction. It adds missing `pack` and `difficulty` columns as `TEXT NOT NULL DEFAULT 'classic'`. Existing pack IDs, scores, tie order and digests stay intact. All old rows belong to Classic difficulty.

Startup creates `difficulty_ranking` on `(pack, difficulty, score DESC, id ASC)` before dropping the old `pack_ranking` and `ranking` indexes. The migration is safe to repeat.

## API

- `GET /api/leaderboard?pack=classic&difficulty=hard` returns `{"entries":[{"name":"Alex","score":89}]}`. The selected board’s first 50 runs appear in descending score order, with earlier submissions winning ties.
- `POST /api/leaderboard` accepts `application/json` with a `name`, a `prompts` array of five strings in round order and optional `pack` and `difficulty` IDs. You can also pass difficulty in the query string. If both are present they must agree. Success returns `{"rank":1,"entries":[{"name":"Alex","score":89}]}`. Rank starts at 1 and can exceed 50.
- Each omitted ID defaults to `classic`. Use a pack from `packs` in `public/game.js` and difficulty `classic`, `hard` or `veryhard`. Unknown IDs return HTTP 400.
- The server recomputes the score using the shared round rules. Classic limits vary by round up to 500 UTF-16 code units. Hard allows 700 per round. Very Hard allows 2,000 and requires 90 to 220 words per round, counted by splitting the normalized prompt on whitespace.
- Display names can contain 1–16 Unicode letters or numbers, spaces, underscores and hyphens, including at least one letter or number. The server trims names and normalizes them to NFC. Names are public and unauthenticated.
- The server saves the pack, difficulty, name, score, insertion order and a SHA-256 digest for duplicate detection. Classic trims prompts, collapses whitespace runs to a single space and includes the pack ID only for packs other than `classic`. Hard and Very Hard include both IDs and the same normalized prompts used for scoring. Case matters. The app does not log or store the original prompts. A hash can still be matched against guessed prompts.
- Reposting the same run under the same name returns its current rank without another row. Changing the name on a duplicate on the same board returns HTTP 409. Different runs may use the same name.
- Errors return `{"error":"…"}`. The server limits each address to 20 POST attempts per one-minute window, with HTTP 429 and a `Retry-After` header above the limit. Request bodies over 64 KiB return HTTP 413.

For Hard and Very Hard, fold CRLF and CR to LF before checking length. Then apply NFKC, convert U+0085, U+2028 and U+2029 to LF, and remove default-ignorable code points and Unicode format characters (Cf). Treat U+2800 and Unicode space separators as spaces. Trim each line, collapse whitespace runs within it to one space and discard outer blank lines. Internal line breaks and blank lines remain significant.

This is a casual leaderboard. Automated players can optimize submissions against the public model. For high traffic, apply additional rate limits at the reverse proxy and plan for display-name moderation.
