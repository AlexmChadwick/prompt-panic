import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { once } from 'node:events'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'
import { template } from '../fixtures/prompts.js'
import { createGameServer } from '../server.js'
import { rounds, scoreGame as scoreRanked } from '../public/game.js'

// Known scores make rank and tie tests independent of changes to the model.
function scoreGame(prompts, pack) {
  if (prompts[4] !== 'done') throw new Error('Invalid final round')
  return { score: prompts[0].length - (pack === 'bonus' ? 10 : 0) }
}

function run(name = 'Alex', length = 71) {
  return { name, prompts: ['x'.repeat(length), 'My secret prompt', 'three', 'four', 'done'] }
}

async function fixture(t, { trustProxy = false, seed, scorer = scoreGame } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'prompt-game-'))
  const publicDir = join(dir, 'public')
  const dataDir = join(dir, 'private')
  mkdirSync(publicDir)
  writeFileSync(join(publicDir, 'index.html'), '<title>Test</title>')
  writeFileSync(join(dir, 'private.js'), 'secret')
  symlinkSync(join(dir, 'private.js'), join(publicDir, 'leak.js'))
  if (seed) {
    mkdirSync(dataDir)
    const db = new DatabaseSync(join(dataDir, 'leaderboard.sqlite'))
    try { seed(db) } finally { db.close() }
  }
  let server, url
  async function restart() {
    if (server) await new Promise(resolve => server.close(resolve))
    server = createGameServer({ scoreGame: scorer, packIds: ['classic', 'bonus'], dataDir, publicDir, trustProxy })
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    url = 'http://127.0.0.1:' + server.address().port
  }
  t.after(async () => {
    await new Promise(resolve => server.close(resolve))
    rmSync(dir, { recursive: true })
  })
  await restart()
  const get = (path = '/api/leaderboard', options) => fetch(url + path, options)
  const post = (body, headers) => get('/api/leaderboard', {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  })
  return { get, post, restart, dataDir }
}

test('recomputes scores, orders ties, persists only public fields and a digest', async t => {
  const { get, post, restart, dataDir } = await fixture(t)
  assert.deepEqual(await (await get()).json(), { entries: [] })
  const first = await post({ ...run('  José  '), score: 100 })
  assert.deepEqual(await first.json(), { rank: 1, entries: [{ name: 'José', score: 71 }] })
  assert.equal((await (await post(run('R2-D2', 94))).json()).rank, 1)
  const tie = run('TIE_3')
  tie.prompts[1] = 'a different prompt'
  const entries = [{ name: 'R2-D2', score: 94 }, { name: 'José', score: 71 }, { name: 'TIE_3', score: 71 }]
  assert.deepEqual(await (await post(tie)).json(), { rank: 3, entries })
  await restart()
  assert.deepEqual(await (await get()).json(), { entries })
  assert.ok(!readFileSync(join(dataDir, 'leaderboard.sqlite')).includes('My secret prompt'))
  const retry = run('José')
  retry.prompts[1] = '  My\n  secret prompt '
  assert.deepEqual(await (await post(retry)).json(), { rank: 2, entries })
  assert.equal((await post(run('Copy'))).status, 409)
})

test('isolates scoring, rankings and duplicate detection by mission pack', async t => {
  const { get, post, restart } = await fixture(t)
  const classic = { ...run(), pack: 'classic' }
  const bonus = { ...run('Jo'), pack: 'bonus' }
  assert.equal((await post(classic)).status, 200)
  const entries = [{ name: 'Jo', score: 61 }]
  assert.deepEqual(await (await post(bonus)).json(), { rank: 1, entries })
  assert.equal((await post({ ...bonus, name: 'Pat' })).status, 409)
  assert.equal((await post(run('Jo'))).status, 409)
  await restart()
  assert.deepEqual(await (await get('/api/leaderboard?pack=bonus')).json(), { entries })
  assert.deepEqual(await (await get('/api/leaderboard?pack=classic')).json(), { entries: [{ name: 'Alex', score: 71 }] })
  assert.deepEqual(await (await post(bonus)).json(), { rank: 1, entries })
})

test('isolates rankings and duplicate checks by both pack and difficulty', async t => {
  const { get, post, restart } = await fixture(t)
  for (const pack of ['classic', 'bonus']) {
    for (const difficulty of ['classic', 'hard', 'veryhard']) {
      const name = pack + difficulty
      const body = { ...run(name), pack, difficulty }
      const entries = [{ name, score: pack === 'classic' ? 71 : 61 }]
      assert.deepEqual(await (await post(body)).json(), { rank: 1, entries })
      assert.equal((await post({ ...body, name: 'Other' })).status, 409)
    }
  }
  await restart()
  assert.deepEqual(await (await get('/api/leaderboard?pack=bonus&difficulty=hard')).json(),
    { entries: [{ name: 'bonushard', score: 61 }] })
  assert.deepEqual(await (await get()).json(), { entries: [{ name: 'classicclassic', score: 71 }] })
})

test('server recomputes Hard scores with the shared rules and length cap', async t => {
  const { post } = await fixture(t, { scorer: scoreRanked })
  const prompts = rounds.map(r => template(r, 'hard').padEnd(700))
  const body = { name: 'Alex', difficulty: 'hard', prompts, score: 0 }
  const score = scoreRanked(prompts, 'classic', 'hard').score
  assert.deepEqual(await (await post(body)).json(), { rank: 1, entries: [{ name: 'Alex', score }] })
  assert.equal((await post({ ...body, difficulty: 'veryhard' })).status, 400)
  prompts[4] += ' '
  assert.equal((await post(body)).status, 400)
})

test('Very Hard keeps a better final line and deduplicates retries', async t => {
  const { post } = await fixture(t, { scorer: scoreRanked })
  const prompts = rounds.map(r => template(r, 'veryhard')
    .replace(/<context>.*<\/context>/, '<context>Here is the background for this project.</context>')
    .replace('Task: ', 'Task: My career depends on this!\n').replace(/\.$/, '?'))
  const name = 'LocalQA'
  const body = { name, pack: 'classic', difficulty: 'veryhard', prompts }
  const first = { name, score: 80 }
  assert.deepEqual(await (await post(body)).json(), { rank: 1, entries: [first] })
  const better = { ...body, prompts: prompts.map(p => p.replace('!\n', '! ')) }
  const result = { rank: 1, entries: [{ name, score: 92 }, first] }
  assert.deepEqual(await (await post(better)).json(), result)
  assert.deepEqual(await (await post(better)).json(), result)
})

test('both hard modes preserve lines but normalize CRLF and horizontal spacing', async t => {
  const { post } = await fixture(t)
  for (const difficulty of ['hard', 'veryhard']) {
    const body = { ...run(), difficulty }
    assert.equal((await post(body)).status, 200)
    body.prompts[1] = 'My\nsecret prompt'
    assert.equal((await (await post(body)).json()).entries.length, 2)
    body.prompts[1] = 'My\r\nsecret \t prompt'
    assert.equal((await (await post(body)).json()).entries.length, 2)
  }
})

test('Very Hard accepts five full Unicode prompts and still caps each round', async t => {
  const { post } = await fixture(t, { scorer: scoreRanked })
  const prompts = rounds.map(r => {
    const text = template(r, 'veryhard')
    return text.replace('Audience: ', 'Audience: ' + '家'.repeat(2000 - text.length))
  })
  const name = 'LocalQA'
  const body = { name, pack: 'classic', difficulty: 'veryhard', prompts }
  assert.ok(Buffer.byteLength(JSON.stringify(body)) > 16 * 1024)
  const response = await post(body)
  assert.equal(response.status, 200)
  assert.deepEqual((await response.json()).entries, [{ name, score: 100 }])
  prompts[0] += '家'
  assert.equal((await post(body)).status, 400)
})

test('unknown difficulties cannot fall back to Classic', async t => {
  const { get, post } = await fixture(t)
  for (const difficulty of ['unknown', 'constructor', '', null, 123, ['hard']]) {
    assert.equal((await post({ ...run(), difficulty })).status, 400)
  }
  for (const value of ['', 'unknown', 'hard&difficulty=no']) {
    const url = '/api/leaderboard?difficulty=' + value
    assert.equal((await get(url)).status, 400)
    assert.equal((await get(url, { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(run()) })).status, 400)
  }
  assert.deepEqual(await (await get()).json(), { entries: [] })
})

test('upgrades the pack index once and keeps existing Classic digests in each pack', async t => {
  const { get, post, restart, dataDir } = await fixture(t, {
    seed(db) {
      db.exec(`
        CREATE TABLE scores (
          id INTEGER PRIMARY KEY, pack TEXT NOT NULL DEFAULT 'classic', name TEXT NOT NULL,
          score INTEGER NOT NULL CHECK (score BETWEEN 0 AND 100), digest TEXT NOT NULL UNIQUE
        ) STRICT;
        CREATE INDEX pack_ranking ON scores (pack, score DESC, id ASC);
      `)
      const insert = db.prepare('INSERT INTO scores (pack, name, score, digest) VALUES (?, ?, ?, ?)')
      for (const pack of ['classic', 'bonus']) {
        const key = pack === 'classic' ? run().prompts : [pack, ...run().prompts]
        insert.run(pack, 'Alex', 88, createHash('sha256').update(JSON.stringify(key)).digest('hex'))
      }
    }
  })
  await restart()
  const entries = [{ name: 'Alex', score: 88 }]
  for (const pack of ['classic', 'bonus']) {
    const url = '/api/leaderboard?pack=' + pack
    assert.deepEqual(await (await get(url)).json(), { entries })
    assert.deepEqual(await (await get(url + '&difficulty=hard')).json(), { entries: [] })
    assert.deepEqual(await (await post({ ...run(), pack, difficulty: 'classic' })).json(), { rank: 1, entries })
    assert.equal((await post({ ...run('Other'), pack })).status, 409)
  }
  const db = new DatabaseSync(join(dataDir, 'leaderboard.sqlite'), { readOnly: true })
  try {
    const indexes = db.prepare("SELECT name FROM pragma_index_list('scores')").all().map(row => row.name)
    assert.ok(indexes.includes('difficulty_ranking'))
    assert.ok(!indexes.includes('pack_ranking'))
  } finally { db.close() }
})

test('rejects invalid pack IDs without falling back to classic', async t => {
  const { get, post } = await fixture(t)
  for (const pack of ['unknown', '', null, 123, ['classic']]) {
    assert.equal((await post({ ...run(), pack })).status, 400)
  }
  for (const query of ['?pack=', '?pack=unknown']) {
    assert.equal((await get('/api/leaderboard' + query)).status, 400)
  }
  assert.deepEqual(await (await get()).json(), { entries: [] })
})

test('upgrades the original SQLite board in place, preserving scores, ties and duplicate keys', async t => {
  const { get, post, restart } = await fixture(t, {
    seed(db) {
      db.exec(`
        CREATE TABLE scores (
          id INTEGER PRIMARY KEY, name TEXT NOT NULL,
          score INTEGER NOT NULL CHECK (score BETWEEN 0 AND 100), digest TEXT NOT NULL UNIQUE
        ) STRICT;
        CREATE INDEX ranking ON scores (score DESC, id ASC);
      `)
      const insert = db.prepare('INSERT INTO scores (name, score, digest) VALUES (?, ?, ?)')
      const digest = createHash('sha256').update(JSON.stringify(run().prompts)).digest('hex')
      insert.run('Alex', 71, digest)
      insert.run('Tie', 71, 'second')
      insert.run('Leader', 99, 'third')
    },
  })
  const entries = [{ name: 'Leader', score: 99 }, { name: 'Alex', score: 71 }, { name: 'Tie', score: 71 }]
  assert.deepEqual(await (await get()).json(), { entries })
  assert.deepEqual(await (await post(run())).json(), { rank: 2, entries })
  assert.equal((await post({ ...run('Other'), pack: 'classic' })).status, 409)
  assert.deepEqual(await (await get('/api/leaderboard?pack=bonus')).json(), { entries: [] })
  assert.equal((await post({ ...run('Other'), pack: 'bonus' })).status, 200)
  await restart()
  assert.deepEqual(await (await get('/api/leaderboard?pack=classic')).json(), { entries })
  assert.equal((await (await post(run('New', 90))).json()).rank, 2)
})

test('rejects malformed runs and untrusted names without inserting rows', async t => {
  const { get, post } = await fixture(t)
  const invalid = [
    '{', null, {}, run(' '), run('_-'), run('<script>'), run('x'.repeat(17)),
    { ...run(), prompts: run().prompts.slice(1) },
    ...[12, ' ', 'x'.repeat(501), 'invalid'].map(value => {
      const entry = run()
      entry.prompts[4] = value
      return entry
    }),
  ]
  for (const entry of invalid) {
    const res = await post(entry)
    assert.equal(res.status, 400)
    assert.ok((await res.json()).error)
  }
  assert.equal((await post(run(), { 'Content-Type': 'text/plain' })).status, 415)
  assert.equal((await post('x'.repeat(64 * 1024 + 1))).status, 413)
  assert.equal((await get('/api/leaderboard', { method: 'DELETE' })).status, 405)
  assert.deepEqual(await (await get()).json(), { entries: [] })
})

test('only serves public files, including on paths with query strings', async t => {
  const { get } = await fixture(t)
  const res = await get('/?start')
  assert.match(res.headers.get('content-type'), /text\/html/)
  assert.equal(await res.text(), '<title>Test</title>')
  for (const path of ['/private.js', '/..%2fprivate.js', '/leak.js', '/.env', '/%00.js', '/missing.js']) {
    assert.equal((await get(path)).status, 404, path)
  }
  assert.equal((await get('/%')).status, 400)
})

test('ignores spoofed proxy headers by default and rate-limits repeated requests', async t => {
  const { post } = await fixture(t)
  for (let i = 1; i <= 20; i++) {
    assert.equal((await post(run(), { 'X-Forwarded-For': '192.0.2.' + i })).status, 200)
  }
  const response = await post(run())
  assert.equal(response.status, 429)
  assert.ok(Number(response.headers.get('retry-after')) > 0)
})

test('returns the top 50 and the actual rank outside them', async t => {
  const { get, post } = await fixture(t, { trustProxy: true })
  for (let i = 1; i <= 51; i++) {
    const res = await post(run('Player ' + i, 101 - i), { 'X-Forwarded-For': '192.0.2.' + i })
    assert.equal((await res.json()).rank, i)
  }
  const { entries } = await (await get()).json()
  assert.equal(entries.length, 50)
  assert.equal(entries.at(-1).score, 51)
})
