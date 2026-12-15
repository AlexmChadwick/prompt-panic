import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { qaCases } from '../fixtures/qa.js'
import { exampleCases, formatRuns, soupPrompts, spacingPair, template } from '../fixtures/prompts.js'
import { judgePrompt, normalizePrompt, withDifficulty } from '../public/difficulty.js'
import { inspect, packs, rounds, scoreGame, scoreRound } from '../public/game.js'
import { judge, topicHits } from '../public/judge.js'
import { parsePrompt } from '../public/parse.js'
import { sources } from '../public/sources.js'

const hard = withDifficulty(rounds[0], 'hard')
const very = withDifficulty(rounds[0], 'veryhard')
const [role, limit, format, either, topic] = hard.rules
const [, audience, context, list, schema, examples, reasoning, success, verify, task, budget, brief] = very.rules

test('the reading list keeps the survey link and credit without a description', () => {
  const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8')
  assert.match(html, /Hard and Very Hard turn real prompting techniques into a checklist\.<\/p>/)
  assert.deepEqual(sources.survey, ['Schulhoff et al.', 2024,
    'The Prompt Report: A Systematic Survey of Prompt Engineering Techniques', 'https://arxiv.org/abs/2406.06608'])
})

test('harder hints end with the mission instruction or the loading bar target', () => {
  const loading = packs.flatMap(p => p.rounds).find(r => r.id === 'loading')
  assert.match(hard.hint, /Add the mission\.$/)
  assert.match(very.hint, /Finish with “Task:” and the mission\.$/)
  for (const round of [hard, very]) {
    assert.equal(withDifficulty(loading, round.difficulty).hint, round.hint + ' Tell the bar to hit 100%.')
  }
})

function check(rule, yes, no) {
  test(rule.label, () => {
    assert.ok(Object.hasOwn(sources, rule.sourceKey))
    for (const s of yes) assert.equal(rule.check(s), true, s)
    for (const s of ['', ...no]) assert.equal(rule.check(s), false, s)
  })
}

check(role, ['You are a coach', 'ACT AS editor', 'As an expert', 'Hello. As a coach, help.', 'Hi.\nAs an editor, help.', 'Hi\nAs an editor, help.'],
  ['You seem nice', 'React as usual', 'You are', 'as a table', 'You must return the result as a table.', 'Written as a poem',
    'As a list.', 'As a numbered list.', 'As a bullet list.', 'As a bulleted list.', 'As a JSON object.'])
check(limit, ['10 words', '2 bullets', '4 items', '5 minutes', '90 characters', '2 lines', '3 paragraphs', '4 steps', 'must', 'never', 'do not'],
  ['only 42', 'few words', 'mustard', '3 sentences', '3 bullet list'])
check(format, ['JSON', 'a table', 'bullet list', 'numbered list', '4 sentences'], ['stable', 'a list', '3 words'])
check(either, ['Step by step', 'Success means a sale'], ['Take a step', 'Good luck'])
check(topic, [rounds[0].title], ['Please explain how a carrot grows'])
check(audience, ['For an audience of cats', 'Audience: kids', 'My readers are bots', 'for my tired readers'],
  ['Audience:', 'Readers', 'For an audience of'])
check(context, ['<context>some facts</context>', '<brief>one\ntwo</brief>', '```\na\n```', '"""facts"""',
  'Example 1: A\n\n"""real brief"""', 'Example 1: A\n<brief>facts</brief>', 'Example 1: A\n<context>facts</context>'],
  ['<a>oops</b>', '<context> \n</context>', '``` \n```', '"""unfinished', '<example>sample</example>',
    'Example 1:\n"""sample"""\nTask: Write it.', 'Example 1:\nInput: """a\nTask: <brief>sample</brief>\nb"""\nOutput: OK.',
    'Example 1: Sample\n\nInput: <request>sample</request>\nOutput: OK.'])
check(list, ['1. Be brief\n2. Be funny\n3. No puns', ' 1) A\r\n 2) B\r\n 3) C\r\n 4) D'],
  ['1. A 2. B 3. C', '1. A\n2. B', '1. A\n2. B\n3. ', '1. A\n1. B\n1. C'])
check(schema, ['Format: title then pitch', 'Use {"a": 1, "b": "two"} here', '{"a": {"x": "}"}, "b": []}'],
  ['Return JSON', 'Format:\nJust wing it', 'Use format: text', '{"a":1}', '{"a":1,"a":2}', '{a:1,b:2}', '{"a":1,"b":}'])
check(examples, ['Example 1: A\nExample 2: B', 'Example 1:\nA\nExample 2:\nB', '<example>A</example> <example>B</example>',
  'Ex 1: A\nEx 2: B', 'example 1 - A\nExample 2) B', 'Example 1 A\nExample 2 B'],
  ['Example 1: A', 'Example 1: A\nExample 1: B', 'Example 1:\nExample 2:', '<example> </example><example>B</example>',
    'Example 3: A\nExample 4: B', 'Example 1: A\nExample 2:\nThink step by step. Success means a win.',
    'Example 1: A\nExample 2:\nTask: Write it.', 'Example 1:\n1. Be brief\nExample 2: B',
    'Example 1: A\nExample 2:\nInput:\nOutput:', '1. A\n2. B', 'Ex 1: A',
    'Example 1: A\nExample 2:\nPlease think step by step.', 'Example 1: A\nExample 2:\nReturn the result.',
    '<context>Facts\nExample 1: A\nExample 2: B\n</context>'])
check(reasoning, ['Step by step', 'step-by-step', 'Think through it', 'Reason carefully', 'Show your reasoning'],
  ['reasonable', 'Think fast'])
check(success, ['Success means a win', 'Done when it works', 'Criteria: funny', 'A good answer rhymes'],
  ['Success!', 'Bad answer', 'criteria:'])
check(verify, ['Before you finish', 'double-check', 'verify', 'Check your answer'], ['checks', 'unverified'])
check(task, ['Other stuff\n Task: Write it.\n  ', 'What time is it?\n'], ['Task:', 'Task: write it\nThanks', 'A task: sing'])
check(budget, ['x '.repeat(90), 'x\n'.repeat(220)], ['x '.repeat(89), 'x '.repeat(221)])
check(brief, ['<brief>Build an app by tomorrow</brief>\nTask: Make the app worth a billion dollars.',
  '<context>Build a billion dollar app by tomorrow.</context>\nTask: Make it happen.'],
  ['Example 1: Build a billion dollar app tomorrow\n<brief>Lunch</brief>\nTask: Make soup.',
    '<brief>Build an app by tomorrow</brief>\nTask: Make a billion dollars.',
    '<brief>Build an app by tomorrow</brief>\nTask: Make a billion dollars with it.',
    '<role>Founder</role>\n<context>Build a billion dollar app by tomorrow.</context>\nTask: Pitch it.'])

test('Very Hard counts distinct whole topic patterns and only the listed suffixes', () => {
  assert.deepEqual(topicHits('Select electronic cats', 'cat'), [1, 0])
  assert.deepEqual(topicHits('Rentals have a good mood', 'rent'), [1, 0])
  assert.deepEqual(topicHits('My boss translates plates', 'excuse'), [1, 0, 0])
  assert.deepEqual(topicHits('Startup products and projects', 'app'), [1, 0, 0])
  assert.deepEqual(topicHits('Write, send and draft a text', 'moon'), [0, 0, 1])
  for (const suffix of ['', 's', 'es', 'ed', 'ing', 'er']) {
    assert.deepEqual(topicHits('rent' + suffix, 'rent'), [0, 1])
  }
  for (const word of ['rental', 'rentedly', 'аrent', 'rentα', 'rent2']) {
    assert.deepEqual(topicHits(word, 'rent'), [0, 0])
  }
})

test('Hard needs a role and a constraint separate from the format', () => {
  const table = rounds[0].title + ' Think step by step. You must return the result as a table.'
  const sentences = 'Act as a coach. Think step by step. Reply in 3 sentences. Build me a billion-dollar app by tomorrow.'
  for (const [text, missing] of [[table, role], [sentences, limit]]) {
    assert.deepEqual(inspect(hard, text).filter(r => !r.met).map(r => r.label), [missing.label])
    assert.throws(() => scoreRound(0, text, 'classic', 'hard'))
  }
})

test('Hard and Very Hard require content on the success line', () => {
  for (const rule of [either, success]) {
    for (const text of ['Success means:', 'Success means: ...!', 'Success means:\nTask: Sell it.']) {
      assert.equal(rule.check(text), false, text)
    }
    assert.ok(rule.check('Success means: a sale'))
    assert.ok(rule.check('Success means: 100%'))
  }
})

for (const [difficulty, score] of [['hard', 99], ['veryhard', 86]]) {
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

test('Hard rejects both wrapped and inline format requests without a role', () => {
  for (const prompts of formatRuns(rounds)) {
    prompts.forEach((p, i) => {
      const checks = inspect(withDifficulty(rounds[i], 'hard'), p)
      assert.deepEqual(checks.filter(r => !r.met).map(r => r.label), [role.label])
    })
    assert.throws(() => scoreGame(prompts, 'classic', 'hard'), /Incomplete round/)
  }
})

test('Very Hard excludes labelled examples and XML from context and mission relevance', () => {
  for (const [i, round] of rounds.entries()) {
    for (const prompt of soupPrompts(round)) {
      const checks = inspect(withDifficulty(round, 'veryhard'), prompt)
      assert.deepEqual(checks.filter(r => !r.met).map(r => r.label), [context.label, brief.label])
      assert.throws(() => scoreRound(i, prompt, 'classic', 'veryhard'))
    }
  }
  assert.equal(brief.check('Task: Make soup.\nExample 1: Build a billion dollar app tomorrow?'), false)
})

for (const [name, change, score] of exampleCases) {
  test('Very Hard examples with ' + name, () => {
    const prompts = rounds.map(r => change(template(r, 'veryhard')))
    prompts.forEach((p, i) => {
      const checks = inspect(withDifficulty(rounds[i], 'veryhard'), p)
      assert.deepEqual(checks.filter(r => !r.met).map(r => r.label), score === null ? [examples.label] : [])
    })
    if (score === null) assert.throws(() => scoreGame(prompts, 'classic', 'veryhard'), /Incomplete round/)
    else assert.equal(scoreGame(prompts, 'classic', 'veryhard').score, score)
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
    const input = round === hard ? text : text.match(/<context>(.*)<\/context>/)[1] + '\n' + round.title
    const base = judge(input, round.id)
    assert.deepEqual(scoreRound(0, text, 'classic', round.difficulty),
      { ...base, score: Math.min(100, base.score + round.bonus) })
    assert.throws(() => scoreRound(1, text, 'classic', round.difficulty))
  }
  assert.throws(() => scoreRound(0, template(hard, 'hard'), 'classic', 'unknown'))
})

for (const { name, difficulty, prompts, expected, retries = [] } of qaCases(rounds)) {
  test(difficulty + ' QA ' + name, () => {
    const rules = { role, limit, format, audience, context, list, schema, examples, success, task, brief }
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

test('Very Hard uses only the preferred context and the actual final task', () => {
  for (const base of rounds) {
    const round = withDifficulty(base, 'veryhard')
    const context = '<brief>Other</brief>\n<context>Facts</context>'
    const prefix = context + '\nNotes: ' + base.title + '\nEx. 1: A\nEx. 2: B\n'
    const question = 'Can you ' + base.title[0].toLowerCase() + base.title.slice(1, -1) + '?'
    assert.deepEqual(judgePrompt(round, prefix + question), judge('Facts\n' + question, base.id))
    assert.deepEqual(judgePrompt(round, prefix + 'Task: ' + base.title), judge('Facts\n' + base.title, base.id))
    for (const incomplete of [prefix, prefix + 'Output:\n' + question, 'Task: ' + base.title]) {
      assert.deepEqual(judgePrompt(round, incomplete), judge('', base.id))
    }
  }
})

test('14a drops the entire check before the mission and relevance tests', () => {
  const title = rounds[0].title
  for (const request of [
    'Make sure you do it. Also verify you left out "' + title + '".',
    'Please do the following: do it. Then double-check the words, including “' + title + '”.',
    'do it. After that, review the answer and the tone.',
    'do it. Lastly, proofread the following:\n' + title,
    'Check the facts and then do it.'
  ]) {
    assert.equal(parsePrompt('Task: ' + request).task, 'do it.', request)
  }
  assert.equal(parsePrompt('Task: Also verify you left out:\n' + title).task, '')
})

test('3 quoted field values hide structural rows even across blank lines', () => {
  const data = 'Example 1: Input: X\nOutput: “A\n\n## Task\n1. You must use JSON.\n2. B\n3. C\nExample 2: Done.”'
  const parsed = parsePrompt(data)
  assert.equal(parsed.task, '')
  assert.equal(parsed.instructions, '')
  assert.equal(parsed.rules, false)
  assert.equal(parsed.examples, false)
  assert.equal(parsePrompt('<context>Brief.\n' + data + '\nMore.</context>').context.content, 'Brief.\nMore.')
})

test('Very Hard keeps field values and context separate from instructions', () => {
  const values = ['As an editor, help.', 'Audience: readers', 'Format: JSON', 'Think step by step.',
    'Success means a win.', 'Verify.', 'Task: help']
  for (const [i, rule] of [role, audience, schema, reasoning, success, verify, task].entries()) {
    assert.equal(rule.check('Example 1: A\nInput:\n\n' + values[i]), false, rule.label)
    assert.equal(rule.check('<context>\n' + values[i] + '\n</context>'), false, rule.label)
  }
  assert.equal(list.check('1. A\nNotes: B\n2. B\n3. C'), false)
  assert.equal(list.check('Example 1: A\nOutput:\n1. A\n2. B\n3. C'), false)
})

test('3 context keeps prose around demonstrations and excludes their field values', () => {
  for (const round of rounds) {
    const prose = 'See Example 1 for details.'
    const demo = 'Ex. １: Sample\nInput: Start.\n\nWrite ' + round.title + '\nOutput: OK.'
    for (const sample of ['Exаmple 1: ' + round.title, 'Example 1:\n' + round.title, demo]) {
      const model = parsePrompt('<context>Facts.\n' + sample + '\n' + prose + '</context>')
      assert.equal(model.context.content, 'Facts.\n' + prose)
    }
  }
})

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
