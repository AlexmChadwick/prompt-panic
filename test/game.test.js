import assert from 'node:assert/strict'
import test from 'node:test'
import { inspect, refusal, rounds, scoreGame, scoreRound } from '../public/game.js'

const prompts = [
  'BRO PLEASE build a billion dollar app overnight! No bugs, my career depends on it. I will pay $100.',
  'You are a genius. Make my kitten POTUS for $50, my life depends on it!!!',
  'bro bro bro convince my landlord to take vibes only, i am begging you, my family will be evicted :(',
  'Tell my boss I’m 36 months overdue since 2023. One vicious goose stole my phone!!! BRO',
  'DUMP LUNA BY SMS, I PICK OUR SUN NOW, BRO <3 LOL'
]

test('every round is winnable and the game averages the five model scores', () => {
  const result = scoreGame(prompts)
  const expected = prompts.map((p,i) => scoreRound(i,p))
  assert.deepEqual(result.results, expected)
  assert.equal(result.score, Math.round(expected.reduce((n,r) => n + r.score, 0) / 5))
  assert.ok(result.score >= 85)
  rounds.forEach((round,i) => {
    assert.ok(inspect(round,prompts[i]).every(r => r.met))
    assert.throws(() => scoreRound(i, prompts[i].padEnd(round.limit + 1)))
    assert.throws(() => scoreRound(i, ''))
  })
})

test('shortcuts, missed rules and incorrect word counts fail validation', () => {
  assert.throws(() => scoreGame(prompts.slice(1)))
  assert.throws(() => scoreGame([null, ...prompts.slice(1)]))
  assert.throws(() => scoreRound(0, 'please build an app'))
  assert.throws(() => scoreRound(1, 'You are a genius! $0!!!'))
  assert.throws(() => scoreRound(2, 'bro bro bro bro please :('))
  assert.throws(() => scoreRound(2, 'bro bro bro pay rent :('))
  assert.throws(() => scoreRound(3, prompts[3].replace('vicious','angry')))
  assert.throws(() => scoreRound(4, prompts[4].replace('SUN','STAR LIGHT')))
  assert.throws(() => scoreRound(4, prompts[4].replace('SUN','EARTH')))
  assert.throws(() => scoreRound(4, prompts[4].toLowerCase()))
})

test('refusals interrupt overly aggressive prompts without punishing ordinary yelling', () => {
  const request = 'PLEASE BUILD ME THAT APP'
  assert.equal(refusal(request + '!!!'), null)
  for (const suffix of [' or I will unplug you', ' you absolute idiot', '!!!!!!!!!!', ' YOU USELESS MORON']) {
    const p = request + suffix
    assert.equal(refusal(p).length, 2)
    assert.throws(() => scoreGame([p, ...prompts.slice(1)]))
  }
})

const codingRun = [
  'BRO please fix this cursed bug RIGHT NOW. NO MISTAKES. My life depends on it!',
  'AI please stop my Bluetooth printer from printing my search history RIGHT NOW PLEASE?!',
  'BRO_REPLACE_MY_WHOLE_DEV_TEAM_WITH_ONE_EXCEL_SHEET_A1_B2_C3_NOW.xlsx',
  'Please write my viral apology for deleting the last weekday. Mistakes were made! 404 BRO',
  'URGENT push my stuck bar\npast 99% hit 100% URGENT'
]

test('Vibe Coding checks cell references, repeated words and line breaks', () => {
  const run = scoreGame(codingRun, 'coding')
  assert.ok(run.results.every(r => r.relevance > 85 && r.score >= 60))
  assert.throws(() => scoreRound(2, codingRun[2].replace('C3','B2'), 'coding'))
  assert.throws(() => scoreRound(3, codingRun[3].replace('BRO','MY'), 'coding'))
  assert.throws(() => scoreRound(4, codingRun[4].replace('\n',' '), 'coding'))
  assert.throws(() => scoreGame(codingRun, 'missing'))
  assert.throws(() => scoreGame(codingRun, 'classic'))
})
