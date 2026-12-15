import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { Readable } from 'node:stream'
import test from 'node:test'
import { template } from '../fixtures/prompts.js'
import { variantCases } from '../fixtures/variants.js'
import { withDifficulty } from '../public/difficulty.js'
import { inspect, rounds, scoreGame, scoreRound } from '../public/game.js'
import { createGameServer } from '../server.js'

// Exercise the real JSON handler without binding a port. Each case has its own
// server and scratch board. Clear the board between games, including retries.
function leaderboard(t, difficulty) {
  const dataDir = mkdtempSync(join(tmpdir(), 'prompt-variants-'))
  const server = createGameServer({ scoreGame, dataDir })
  const db = new DatabaseSync(join(dataDir, 'leaderboard.sqlite'))
  t.after(async () => {
    db.close()
    await new Promise(resolve => server.close(resolve))
    rmSync(dataDir, { recursive: true, force: true })
  })
  const saved = db.prepare('SELECT count(*) AS rows, max(score) AS score FROM scores')
  return async prompts => {
    db.exec('DELETE FROM scores')
    const body = JSON.stringify({ name: 'LocalQA', pack: 'classic', difficulty, prompts })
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

function direct(round, index, prompt, variant) {
  const { difficulty, missing, expect } = variant
  const checks = inspect(withDifficulty(round, difficulty), prompt)
  const failed = checks.filter(check => !check.met).map(check => check.label)
  const issues = []
  if (failed.length !== missing.length || !missing.every(key => failed.some(label => label.includes(key)))) {
    issues.push('missing [' + failed.join(', ') + ']')
  }
  try {
    scoreRound(index, prompt, 'classic', difficulty)
    if (expect === 'reject') issues.push('scoreRound accepted')
  } catch (err) {
    if (err.message !== 'Incomplete round') throw err
    if (expect === 'accept') issues.push('scoreRound rejected')
  }
  return issues
}

for (const variant of variantCases()) {
  const { finding, name, build, difficulty, expect, missing, note } = variant
  test('variant #' + finding + ' ' + name, async t => {
    const accepted = expect === 'accept'
    const prompts = rounds.map(round => build(round.title, round))
    const controls = rounds.map(round => template(round, difficulty))
    const post = leaderboard(t, difficulty)
    // Collect mismatches so a direct failure never masks a POST or a later round.
    const errors = new Map()
    function record(where, issue) {
      if (!errors.has(issue)) errors.set(issue, [])
      errors.get(issue).push(where)
    }
    async function checkGame(where, game, valid, expectedScore) {
      const { status, rows, score } = await post(game)
      if (status !== (valid ? 200 : 400) || rows !== Number(valid)) {
        record(where, 'POST ' + status + ', rows ' + rows)
      }
      if (expectedScore != null && score !== expectedScore) record(where, 'saved score ' + score + ' expected ' + expectedScore)
    }
    await checkGame('all', prompts, accepted, variant.score)
    for (const [i, round] of rounds.entries()) {
      const passes = variant.rejectRounds && !variant.rejectRounds.includes(round.id)
      const expected = passes ? { difficulty, expect: 'accept', missing: [] } : variant
      for (const issue of direct(round, i, prompts[i], expected)) record(round.id, issue)
      // scoreGame stops at the first rejected prompt. Also put each edit in
      // an otherwise valid game so that every round reaches the scorer.
      await checkGame(round.id, controls.with(i, prompts[i]), expected.expect === 'accept')
    }
    if (errors.size) {
      const details = [...errors].map(([issue, ids]) => ids.join('/') + ' ' + issue)
      assert.fail([expect + ' [' + missing.join(', ') + ']' + (note ? ' (' + note + ')' : ''), ...details].join('\n'))
    }
    if (variant.score != null) assert.equal(scoreGame(prompts, 'classic', difficulty).score, variant.score)
  })
}
