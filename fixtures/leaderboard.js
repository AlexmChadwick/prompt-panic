import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { Readable } from 'node:stream'
import { template } from './prompts.js'
import { withDifficulty } from '../public/difficulty.js'
import { inspect, packs, scoreGame, scoreRound } from '../public/game.js'
import { createGameServer } from '../server.js'

// Exercise the real JSON handler without binding a port. Each case has its own
// server and scratch board. Clear the board between games, including retries.
export function leaderboard(t, difficulty, pack = 'classic') {
  const dataDir = mkdtempSync(join(tmpdir(), 'prompt-variants-'))
  const server = createGameServer({ scoreGame, dataDir, packIds: [pack] })
  const db = new DatabaseSync(join(dataDir, 'leaderboard.sqlite'))
  t.after(async () => {
    db.close()
    await new Promise(resolve => server.close(resolve))
    rmSync(dataDir, { recursive: true, force: true })
  })
  const saved = db.prepare('SELECT count(*) AS rows, max(score) AS score FROM scores')
  return async (prompts, bytes) => {
    db.exec('DELETE FROM scores')
    let body = JSON.stringify({ name: 'LocalQA', pack, difficulty, prompts })
    if (bytes) body += ' '.repeat(bytes - Buffer.byteLength(body))
    const req = Object.assign(Readable.from([Buffer.from(body)]), {
      method: 'POST', url: '/api/leaderboard', socket: { remoteAddress: '127.0.0.1' },
      headers: { 'content-type': 'application/json' }
    })
    const status = await new Promise(resolve => {
      server.emit('request', req, {
        setHeader() {},
        writeHead(code) { this.status = code },
        end() { resolve(this.status) }
      })
    })
    return { status, ...saved.get() }
  }
}

const checks = {
  hard: ['role', 'limit', 'format', 'either', 'mission'],
  veryhard: ['role', 'audience', 'context', 'rules', 'format', 'examples', 'reasoning', 'success',
    'verify', 'task', 'budget', 'mission']
}

// Inspect all five checklists. Isolate each edit in a full game too, so a
// rejection in one round cannot mask an incorrect acceptance in another.
export async function checkGame(t, difficulty, build, missing = [], pack = 'classic', expectedScore) {
  const { rounds } = packs.find(p => p.id === pack)
  const controls = rounds.map(r => template(r, difficulty))
  const prompts = rounds.map((r, i) => build(controls[i], r, i))
  const post = leaderboard(t, difficulty, pack)
  async function checkPost(game, accepted, where) {
    const { status, rows, score } = await post(game)
    assert.equal(status, accepted ? 200 : 400, where)
    assert.equal(rows, Number(accepted), where)
    if (accepted) assert.equal(score, scoreGame(game, pack, difficulty).score, where)
    return score
  }

  const accepted = missing.length === 0
  for (const [i, round] of rounds.entries()) {
    const result = inspect(withDifficulty(round, difficulty), prompts[i])
    const failed = result.flatMap((check, j) => check.met ? [] : [checks[difficulty][j]])
    assert.deepEqual(failed, missing.filter(key => key !== 'length' && key !== 'refusal'), round.id)
    const grade = () => scoreRound(i, prompts[i], pack, difficulty)
    if (missing.length) assert.throws(grade, /Incomplete round/, round.id)
    else assert.doesNotThrow(grade, round.id)
    await checkPost(controls.with(i, prompts[i]), accepted, round.id)
  }
  const score = await checkPost(prompts, accepted, 'all rounds')
  if (expectedScore !== undefined) assert.equal(score, expectedScore)
}
