import { createHash } from 'node:crypto'
import { mkdirSync, realpathSync } from 'node:fs'
import { readFile, realpath } from 'node:fs/promises'
import { createServer } from 'node:http'
import { isIP } from 'node:net'
import { extname, join, resolve, sep } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { pathToFileURL } from 'node:url'
import { difficulties, normalizePrompt } from './public/difficulty.js'

const types = new Map(Object.entries({
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.png': 'image/png',
  '.webp': 'image/webp', '.jpg': 'image/jpeg', '.woff2': 'font/woff2',
  '.woff': 'font/woff', '.ttf': 'font/ttf', '.txt': 'text/plain; charset=utf-8',
}))

class RequestError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

function json(res, status, value) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
  res.end(JSON.stringify(value))
}

async function serveFile(root, path, res) {
  const missing = new RequestError(404, 'File not found.')
  if (path === '/') path = '/index.html'
  if (!path.startsWith('/') || /[\\\x00]/u.test(path) || path.split('/').some(s => s.startsWith('.'))) throw missing
  const type = types.get(extname(path))
  if (!type) throw missing
  try {
    const file = await realpath(join(root, path))
    if (!file.startsWith(root + sep)) throw missing
    const content = await readFile(file)
    res.writeHead(200, { 'Content-Type': type, 'Content-Length': content.length, 'Cache-Control': 'no-cache' })
    res.end(content)
  } catch (err) {
    if (['ENOENT', 'ENOTDIR', 'EISDIR', 'ENAMETOOLONG'].includes(err.code)) throw missing
    throw err
  }
}

async function submission(req) {
  if (req.headers['sec-fetch-site'] === 'cross-site') throw new RequestError(403, 'Cross-site submission blocked.')
  if (!/^application\/json\s*(?:;|$)/i.test(req.headers['content-type'] || '')) {
    throw new RequestError(415, 'Expected JSON.')
  }
  const chunks = []
  let size = 0
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length
    if (size > 64 * 1024) throw new RequestError(413, 'Submission too large.')
    chunks.push(chunk)
  }
  let body
  try {
    body = JSON.parse(Buffer.concat(chunks).toString())
  } catch {
    throw new RequestError(400, 'Invalid JSON.')
  }
  const { prompts } = body ?? {}
  const name = typeof body?.name === 'string' ? body.name.trim().normalize('NFC') : ''
  if (!/^[\p{L}\p{N} _-]{1,16}$/u.test(name) || !/[\p{L}\p{N}]/u.test(name)) {
    throw new RequestError(400, 'Use 1-16 letters, numbers, spaces, hyphens or underscores. Include a letter or number.')
  }
  if (!Array.isArray(prompts) || prompts.length !== 5 ||
      prompts.some(p => typeof p !== 'string' || !p.trim())) {
    throw new RequestError(400, 'Expected five prompts.')
  }
  return { prompts, name, pack: body.pack, difficulty: body.difficulty }
}

function validateDifficulty(query, value = query.get('difficulty') ?? 'classic') {
  if (typeof value !== 'string' || !Object.hasOwn(difficulties, value) ||
      query.getAll('difficulty').some(id => id !== value)) {
    throw new RequestError(400, 'Unknown difficulty.')
  }
  return value
}

function makeLimiter(trustProxy) {
  const attempts = new Map()
  let resetAt = 0
  return (req, res) => {
    const now = Date.now()
    if (now >= resetAt) {
      attempts.clear()
      resetAt = now + 60_000
    }
    const forwarded = trustProxy && req.headers['x-forwarded-for']?.split(',').at(-1).trim()
    const ip = forwarded && isIP(forwarded) ? forwarded : req.socket.remoteAddress
    const count = attempts.get(ip) || 0
    if (count >= 20 || (!count && attempts.size >= 10_000)) {
      res.setHeader('Retry-After', Math.ceil((resetAt - now) / 1000))
      throw new RequestError(429, 'Too many submissions. Try again in a minute.')
    }
    attempts.set(ip, count + 1)
  }
}

export function createGameServer({ scoreGame, packIds = ['classic'], publicDir = join(import.meta.dirname, 'public'),
  dataDir = join(import.meta.dirname, 'data'), trustProxy = false }) {
  function validatePack(pack = 'classic') {
    if (!packIds.includes(pack)) throw new RequestError(400, 'Unknown mission pack.')
    return pack
  }

  const root = realpathSync(publicDir)
  mkdirSync(dataDir, { recursive: true, mode: 0o700 })
  const db = new DatabaseSync(join(dataDir, 'leaderboard.sqlite'))
  db.exec(`
    PRAGMA busy_timeout = 3000;
    BEGIN IMMEDIATE;
    CREATE TABLE IF NOT EXISTS scores (
      id INTEGER PRIMARY KEY,
      pack TEXT NOT NULL DEFAULT 'classic',
      difficulty TEXT NOT NULL DEFAULT 'classic',
      name TEXT NOT NULL,
      score INTEGER NOT NULL CHECK (score BETWEEN 0 AND 100),
      digest TEXT NOT NULL UNIQUE
    ) STRICT;
  `)
  // Upgrade both earlier schemas in place. Existing IDs and digests stay intact.
  const column = db.prepare("SELECT 1 FROM pragma_table_info('scores') WHERE name = ?")
  for (const name of ['pack', 'difficulty']) {
    if (!column.get(name)) db.exec(`ALTER TABLE scores ADD COLUMN ${name} TEXT NOT NULL DEFAULT 'classic'`)
  }
  db.exec(`
    CREATE INDEX IF NOT EXISTS difficulty_ranking ON scores (pack, difficulty, score DESC, id ASC);
    DROP INDEX IF EXISTS pack_ranking;
    DROP INDEX IF EXISTS ranking;
    COMMIT;
  `)
  const top = db.prepare('SELECT name, score FROM scores WHERE pack = ? AND difficulty = ? ORDER BY score DESC, id ASC LIMIT 50')
  const insert = db.prepare('INSERT INTO scores (pack, difficulty, name, score, digest) VALUES (?, ?, ?, ?, ?) ON CONFLICT (digest) DO NOTHING')
  const find = db.prepare('SELECT id, name, score FROM scores WHERE digest = ?')
  const rank = db.prepare('SELECT 1 + COUNT(*) AS rank FROM scores WHERE pack = ? AND difficulty = ? AND (score > ? OR (score = ? AND id < ?))')
  const limit = makeLimiter(trustProxy)

  const server = createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Content-Security-Policy', "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'none'")
    try {
      let path
      try {
        path = decodeURIComponent(req.url.split('?')[0])
      } catch {
        throw new RequestError(400, 'Malformed path.')
      }
      const api = path === '/api/leaderboard'
      const query = api && new URL(req.url, 'http://localhost').searchParams
      if (req.method === 'GET' || req.method === 'HEAD') {
        if (api) {
          const pack = validatePack(query.get('pack') ?? undefined)
          const difficulty = validateDifficulty(query)
          return json(res, 200, { entries: top.all(pack, difficulty) })
        }
        return await serveFile(root, path, res)
      }
      if (!api || req.method !== 'POST') {
        res.setHeader('Allow', api ? 'GET, HEAD, POST' : 'GET, HEAD')
        throw new RequestError(405, 'Method not allowed.')
      }
      limit(req, res)
      const body = await submission(req)
      const { name, prompts } = body
      const pack = validatePack(body.pack)
      const difficulty = validateDifficulty(query, body.difficulty)
      let run
      try {
        run = scoreGame(prompts, pack, difficulty, { includeNormalized: difficulty !== 'classic' })
      } catch {
        throw new RequestError(400, 'Invalid run. Finish all five rounds before posting.')
      }
      // Reuse the scored text. Custom scorers may return only a score.
      const normalized = difficulty === 'classic'
        ? prompts.map(p => p.trim().replace(/\s+/gu, ' '))
        : run.normalized ?? prompts.map(p => normalizePrompt(p, difficulty))
      // Retain the classic digest format so pre-upgrade submissions still deduplicate.
      const key = difficulty !== 'classic' ? [pack, difficulty, ...normalized]
        : pack === 'classic' ? normalized : [pack, ...normalized]
      const digest = createHash('sha256').update(JSON.stringify(key)).digest('hex')
      insert.run(pack, difficulty, name, run.score, digest)
      const saved = find.get(digest)
      if (saved.name !== name) throw new RequestError(409, 'This run is already on the leaderboard under another name.')
      json(res, 200, { ...rank.get(pack, difficulty, saved.score, saved.score, saved.id), entries: top.all(pack, difficulty) })
    } catch (err) {
      req.resume()
      if (err instanceof RequestError) return json(res, err.status, { error: err.message })
      console.error('Game server error', err.code || err.name)
      json(res, 500, { error: 'Leaderboard unavailable. Try again later.' })
    }
  })
  server.on('close', () => db.close())
  return server
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const { scoreGame, packs } = await import('./public/game.js')
  const host = process.env.HOST || 'localhost'
  const server = createGameServer({
    scoreGame, packIds: packs.map(pack => pack.id),
    dataDir: resolve(process.env.DATA_DIR || join(import.meta.dirname, 'data')),
    trustProxy: process.env.TRUST_PROXY === '1',
  })
  server.listen(Number(process.env.PORT || 3000), host, () => {
    console.log(`Game listening on http://${host}:${server.address().port}/`)
  })
}
