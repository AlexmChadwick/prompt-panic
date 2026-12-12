import assert from 'node:assert/strict'
import test from 'node:test'
import { withDifficulty } from '../public/difficulty.js'
import { inspect, packs, rounds, scoreGame, scoreRound } from '../public/game.js'
import { judge } from '../public/judge.js'
import { sources } from '../public/sources.js'

const hard = withDifficulty(rounds[0], 'hard')
const very = withDifficulty(rounds[0], 'veryhard')
const [role, limit, format, either, topic] = hard.rules
const [, audience, context, list, schema, examples, reasoning, success, verify, task, budget, brief] = very.rules

function check(rule, yes, no) {
  test(rule.label, () => {
    assert.ok(Object.hasOwn(sources, rule.sourceKey))
    for (const s of yes) assert.equal(rule.check(s), true, s)
    for (const s of ['', ...no]) assert.equal(rule.check(s), false, s)
  })
}

check(role, ['You are a coach', 'ACT AS editor', 'As an expert'], ['You seem nice', 'React as usual', 'You are'])
check(limit, ['10 words', '3 sentences', '2 bullets', '4 items', '5 minutes', '90 characters', 'must', 'never', 'do not'],
  ['only 42', 'few words', 'mustard'])
check(format, ['JSON', 'a table', 'bullet list', 'numbered list', '4 sentences'], ['stable', 'a list', '3 words'])
check(either, ['Step by step', 'Success means a sale'], ['Take a step', 'Good luck'])
check(topic, [rounds[0].title], ['Please explain how a carrot grows'])
check(audience, ['For an audience of cats', 'Audience: kids', 'My readers are bots', 'for my tired readers'],
  ['Audience:', 'Readers', 'For an audience of'])
check(context, ['<context>some facts</context>', '<brief>one\ntwo</brief>', '```\na\n```', '"""facts"""'],
  ['<a>oops</b>', '<context> \n</context>', '``` \n```', '"""unfinished', '<example>sample</example>'])
check(list, ['1. Be brief\n2. Be funny\n3. No puns', ' 1) A\r\n 2) B\r\n 3) C\r\n 4) D'],
  ['1. A 2. B 3. C', '1. A\n2. B', '1. A\n2. B\n3. ', '1. A\n1. B\n1. C'])
check(schema, ['Format: title then pitch', 'Use {"a": 1, "b": "two"} here', '{"a": {"x": "}"}, "b": []}'],
  ['Return JSON', 'Format:\nJust wing it', 'Use format: text', '{"a":1}', '{"a":1,"a":2}', '{a:1,b:2}', '{"a":1,"b":}'])
check(examples, ['Example 1: A\nExample 2: B', '<example>A</example> <example>B</example>'],
  ['Example 1: A', 'Example 1: A\nExample 1: B', 'Example 1:\nExample 2:', '<example> </example><example>B</example>'])
check(reasoning, ['Step by step', 'step-by-step', 'Think through it', 'Reason carefully', 'Show your reasoning'],
  ['reasonable', 'Think fast'])
check(success, ['Success means a win', 'Done when it works', 'Criteria: funny', 'A good answer rhymes'],
  ['Success!', 'Bad answer', 'criteria:'])
check(verify, ['Before you finish', 'double-check', 'verify', 'Check your answer'], ['checks', 'unverified'])
check(task, ['Other stuff\n Task: Write it.\n  ', 'What time is it?\n'], ['Task:', 'Task: write it\nThanks', 'A task: sing'])
check(budget, ['x '.repeat(90), 'x\n'.repeat(220)], ['x '.repeat(89), 'x '.repeat(221)])
check(brief, ['<brief>Build an app by tomorrow</brief>\nTask: Make a billion dollars.',
  '<role>Founder</role>\n<context>Build a billion dollar app by tomorrow.</context>\nTask: Pitch it.'],
  ['Example 1: Build a billion dollar app tomorrow\n<brief>Lunch</brief>\nTask: Make soup.'])

function template(round, difficulty) {
  const request = round.id === 'loading' ? 'Push my stuck loading bar from 99% to 100%.' : round.title
  if (difficulty === 'hard') return 'Act as a coach. Think step by step. Reply in 3 sentences. ' + request
  return `You are a creative director at a tiny agency with a big reputation.
Audience: Busy people who want a direct answer and a good laugh.
<context>My team has one urgent request. Our last chance to impress the board is today, so please keep it simple.</context>
1. Use everyday language.
2. Stay under fifty words.
3. Include one concrete action.
Format: A headline followed by the action.
Example 1: Deadline looming? Set a timer.
Example 2: Lost your keys? Check the fridge.
Think step by step. Success means the reader knows what to do next.
Before you finish, verify the length and tone.
Task: ${request}`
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
    const input = round === hard ? text : text.match(/<context>(.*)<\/context>/)[1] + '\n' + text.split('\n').at(-1)
    const base = judge(input, round.id)
    assert.deepEqual(scoreRound(0, text, 'classic', round.difficulty),
      { ...base, score: Math.min(100, base.score + round.bonus) })
    assert.throws(() => scoreRound(1, text, 'classic', round.difficulty))
  }
  assert.throws(() => scoreRound(0, template(hard, 'hard'), 'classic', 'unknown'))
})
