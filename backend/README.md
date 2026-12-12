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

Each mission pack has its own scores, rankings and duplicate checks. On startup, the server upgrades an existing single-board database in place. All previous rows belong to `classic`, preserving their scores, tie order and duplicate checks. Back up the database before upgrading.

## API

- `GET /api/leaderboard?pack=classic` returns `{"entries":[{"name":"Alex","score":89}]}`. The selected pack’s first 50 runs appear in descending score order, with earlier submissions winning ties.
- `POST /api/leaderboard` accepts `application/json` with a `name`, a `pack` ID and a `prompts` array of five strings in round order. Each prompt must fit its round’s limit, up to 500 UTF-16 code units. The server validates and scores the run using the selected pack’s rules and ignores any client-supplied score. Success returns `{"rank":1,"entries":[{"name":"Alex","score":89}]}`. Rank starts at 1 and can exceed 50.
- Both endpoints default to `classic` when the pack is omitted. Use a pack ID from `packs` in `public/game.js`. Unknown IDs return HTTP 400.
- Display names can contain 1–16 Unicode letters or numbers, spaces, underscores and hyphens, including at least one letter or number. The server trims names and normalizes them to NFC. Names are public and unauthenticated.
- The server processes all five prompts when a player submits a score. It saves the pack ID, name, score, insertion order and a SHA-256 digest for duplicate detection. The digest uses trimmed prompts with whitespace runs collapsed to a single space and includes the pack ID for packs other than `classic`. Case and punctuation count. The app does not log or store the original prompts. A hash can still be matched against guessed prompts.
- Reposting the same run under the same name returns its current rank without another row. Changing the name on a duplicate in the same pack returns HTTP 409. Different runs may use the same name.
- Errors return `{"error":"…"}`. The server limits each address to 20 POST attempts per one-minute window, with HTTP 429 and a `Retry-After` header above the limit. Request bodies over 16 KiB return HTTP 413.

This is a casual leaderboard. Automated players can optimize submissions against the public model. For high traffic, apply additional rate limits at the reverse proxy and plan for display-name moderation. Back up the SQLite file before replacing the server or moving the volume.
