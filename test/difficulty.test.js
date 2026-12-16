import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { qaCases } from '../fixtures/qa.js'
import { spacingPair, template } from '../fixtures/prompts.js'
import { judgePrompt, normalizePrompt, withDifficulty } from '../public/difficulty.js'
import { inspect, packs, rounds, scoreGame, scoreRound } from '../public/game.js'
import { judge } from '../public/judge.js'
import { parsePrompt } from '../public/parse.js'
import { sources } from '../public/sources.js'

const hard = withDifficulty(rounds[0], 'hard')
const very = withDifficulty(rounds[0], 'veryhard')
const [role, , format] = hard.rules
const [, audience, context, list, schema, examples, reasoning, success, verify, task] = very.rules

test('both checklists cite the reading list and describe the shared score', () => {
  const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8')
  assert.match(html, /score the whole prompt like classic/)
  assert.equal(Object.keys(sources).length, 13)
  for (const rule of [...hard.rules, ...very.rules]) {
    assert.ok(Object.hasOwn(sources, rule.sourceKey))
    assert.ok(rule.detail)
  }
  assert.deepEqual(sources.survey, ['Schulhoff et al.', 2024,
    'The Prompt Report: A Systematic Survey of Prompt Engineering Techniques', 'https://arxiv.org/abs/2406.06608'])
})

test('loading bar hints still include the target', () => {
  const loading = packs.flatMap(p => p.rounds).find(r => r.id === 'loading')
  for (const round of [hard, very]) {
    assert.equal(withDifficulty(loading, round.difficulty).hint, round.hint + ' tell the bar to hit 100%.')
  }
})

for (const [difficulty, score] of [['hard', 99], ['veryhard', 100]]) {
  test(difficulty + ' judges the same text it hashes, including the live checks', () => {
    const [spaced, single] = spacingPair(rounds, difficulty)
    const expected = scoreGame(single, 'classic', difficulty)
    assert.equal(expected.score, score)
    for (const prompts of [spaced, spaced.map(p => p.replaceAll(' ', ' \t ').replaceAll('\n', '  \r\n  '))]) {
      prompts.forEach((p, i) => {
        const round = withDifficulty(rounds[i], difficulty)
        assert.equal(normalizePrompt(p, difficulty), single[i])
        assert.deepEqual(inspect(round, p), inspect(round, single[i]))
        assert.deepEqual(judgePrompt(round, p), judgePrompt(round, single[i]))
      })
      assert.deepEqual(scoreGame(prompts, 'classic', difficulty), expected)
    }
  })
}

for (const pack of packs) {
  for (const difficulty of ['hard', 'veryhard']) {
    test(pack.title + ' is winnable on ' + difficulty, () => {
      const prompts = pack.rounds.map(round => template(round, difficulty))
      const run = scoreGame(prompts, pack.id, difficulty)
      assert.ok(run.score >= 70, run.score)
      pack.rounds.forEach((base, i) => {
        const round = withDifficulty(base, difficulty)
        const text = prompts[i]
        assert.equal(round.title, base.title)
        assert.equal(round.reply, base.reply)
        assert.equal(round.limit, difficulty === 'hard' ? 700 : 2000)
        assert.ok(inspect(round, text).every(r => r.met), round.id)
        const result = run.results[i]
        assert.ok(result.score <= 100 && result.relevance >= 65)
        assert.deepEqual(scoreRound(i, text, pack.id, difficulty), result)
        assert.throws(() => scoreRound(i, text.padEnd(round.limit + 1), pack.id, difficulty))
        assert.throws(() => scoreRound(i, text.replace(/Act as|You are/, 'Hire'), pack.id, difficulty))
      })
    })
  }
}

test('structure earns a capped bonus and cannot rescue an unrelated mission', () => {
  for (const round of [hard, very]) {
    const text = template(round, round.difficulty)
    const base = judge(text, round.id)
    assert.deepEqual(scoreRound(0, text, 'classic', round.difficulty),
      { ...base, score: Math.min(100, base.score + round.bonus) })
    assert.throws(() => scoreRound(1, text, 'classic', round.difficulty))
  }
  assert.throws(() => scoreRound(0, template(hard, 'hard'), 'classic', 'unknown'))
})

for (const { name, difficulty, prompts, expected, retries = [] } of qaCases(rounds)) {
  test(difficulty + ' QA ' + name, () => {
    const rules = { role, format, audience, context, list, schema, examples, reasoning, success, verify, task }
    const missing = Array.isArray(expected) ? expected.map(key => rules[key].label) : []
    let baseline
    for (const run of [prompts, ...retries]) {
      const results = run.map((text, i) => {
        const round = withDifficulty(rounds[i], difficulty)
        const checks = inspect(round, text)
        assert.deepEqual(checks.filter(c => !c.met).map(c => c.label), missing, round.id)
        const score = () => scoreRound(i, text, 'classic', difficulty)
        if (missing.length) return assert.throws(score, /Incomplete round/)
        const base = judgePrompt(round, text)
        const result = score()
        assert.deepEqual(result, { ...base, score: Math.min(100, base.score + round.bonus) })
        return result
      })
      const play = () => scoreGame(run, 'classic', difficulty)
      if (missing.length) assert.throws(play, /Incomplete round/)
      else {
        const game = play()
        assert.equal(game.score, expected)
        assert.deepEqual(game.results, results)
        baseline ??= game
        assert.deepEqual(game, baseline)
      }
    }
  })
}

test('16 nested JSON scans linearly and parses each outer object once', t => {
  const nested = depth => '{"x":'.repeat(depth) + '0' + '}'.repeat(depth)
  const small = nested(5461)
  const large = nested(10922)
  const parse = t.mock.method(JSON, 'parse')
  assert.equal(parsePrompt(large).format, false)
  assert.equal(parse.mock.callCount(), 1)
  parse.mock.restore()

  function median(text) {
    const times = []
    for (let i = 0; i < 9; i++) {
      const start = performance.now()
      parsePrompt(text)
      times.push(performance.now() - start)
    }
    return times.sort((a, b) => a - b)[4]
  }
  const half = median(small)
  const full = median(large)
  assert.ok(full < 500 && full < half * 3.5 + 5, '32 and 64 KiB in ms ' + [half, full])
})

test('15 format characters disappear only in the structured modes', () => {
  const value = 'a\u200bb\u200cc\u200dd\u2060e\ufefff'
  assert.equal(normalizePrompt(value, 'classic'), value)
  for (const difficulty of ['hard', 'veryhard']) {
    assert.equal(normalizePrompt(value, difficulty), 'abcdef')
    assert.throws(() => normalizePrompt(value, difficulty, 6), /Incomplete round/)
  }
})
