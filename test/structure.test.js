import assert from 'node:assert/strict'
import test from 'node:test'
import { checkGame } from '../fixtures/leaderboard.js'
import { hiddenInstructions, incompleteExample, template } from '../fixtures/prompts.js'
import { evaluatePrompt, normalizePrompt, withDifficulty } from '../public/difficulty.js'
import { packs } from '../public/game.js'
import { judge } from '../public/judge.js'

// Each negative changes exactly one check. Leave room for short substitutions
// without making the word budget or the mission depend on the edited line.
function cases(mode, key, edit, yes, no) {
  for (const [rows, missing] of [[yes, []], [no, [key]]]) {
    assert.ok(rows.length >= 6)
    for (const value of rows) {
      test([mode, key, missing.length ? 'reject' : 'accept', JSON.stringify(value)].join(' '), t =>
        checkGame(t, mode, (p, r) => edit(p, value, r), missing))
    }
  }
}

const hard = (key, pattern, yes, no) =>
  cases('hard', key, (p, value) => p.replace(pattern, value + '\n'), yes, no)
const very = (key, pattern, yes, no) =>
  cases('veryhard', key, (p, value) => 'Notes: ' + 'Keep it clear and friendly. '.repeat(6) + '\n' +
    p.replace(pattern, value), yes, no)

for (const mode of ['hard', 'veryhard']) {
  const addRole = mode === 'hard' ? hard : very
  addRole('role', /^(?:Act as a coach\.|You are .*)/,
    ['Act as a code tutor.', 'You ARE a table.', 'Role: 4', 'hi\r\nROLE: 家', 'yoU are an editor', 'Act as a document translator'],
    ['As a coach.', 'You are', 'act as ...', 'Role: <i></i>', 'Hi. You are a coach.', 'Role: \u200b', 'Role:\ncoach'])
  const cap = mode === 'hard' ? 700 : 2000
  for (const length of [cap - 1, cap, cap + 1]) {
    test(mode + ' ' + length + ' characters', t => checkGame(t, mode, p =>
      p.padEnd(length).replaceAll('\n', '\r\n'), length > cap ? ['length'] : []))
  }
}

hard('limit', /You must reply in 3 sentences\./,
  ['must', 'NEVER', 'Do Not', '5 words', '1 bullet', '3 items', '4 lines', '2 sentences', '5 paragraphs',
    '6 steps', '70 characters', '8 minutes'].map(s => s + ' JSON'),
  ['JSON', 'mustard JSON', 'nevermind JSON', 'do nothing JSON', '5 hours JSON', 'words JSON', 'five steps JSON'])
hard('format', /in 3 sentences\./,
  ['JSON', 'a TABLE', 'in a bulleted list', 'numbered list', '2 sentences', '1 sentence', 'in\r\nJson'],
  ['stable', 'in a list', 'XML', 'three sentences', 'numbered steps', 'bulleted notes', '2 paragraphs'])
hard('either', /Think step by step\./,
  ['Step by step', 'think STEP BY STEP.', 'success means', 'Success means: a win', 'OK\r\nstep by step', 'SUCCESS MEANS ...'],
  ['step', 'think through it', 'reason carefully', 'step-by-step', 'success', 'success meanswell', 'done when ready'])

very('audience', /Audience:.*/,
  ['Audience: 7', 'AUDIENCE: team', 'audience: 家', 'Audience:<b>x</b>', 'hey\r\nAudience: me', 'audience: beginners'],
  ['Audience:', 'Audience: ...', 'Audience: \u200d', 'Audience: <em></em>', 'Readers: us', 'my audience: me', 'Audience:\nteam'])
very('context', /<context>.*<\/context>/,
  ['<context>1</context>', '<CONTEXT>facts</context>', 'Notes: <context>here</context>', '<context>\r\n家\r\n</context>',
    '<context></context> <context>yes</context>', 'Example 3: <context>here</context>\n'],
  ['<brief>facts</brief>', '<context></context>', '<context>...</context>', '<context>\u3164</context>',
    '<context>facts', '<context><tag></tag></context>', '<context>oops</brief>'])
very('rules', /1\. Use.*\n2\..*\n3\..*/,
  ['1. a\n2. b\n3. c', '1. 1\r\n2. 2\r\n3. 3', '1. a\n\n2. b\n3. c', '1. a\nNotes: ok\n2. b\n3. c',
    '1. a\n2. b\n3. c\n4. d', '1. 家\n2. بيت\n3. дом'],
  ['1. a 2. b 3. c', '1) a\n2) b\n3) c', '1. a\n3. b\n2. c', '1. a\n2. b', '1. a\n2. ...\n3. c',
    '1. a\n2. b\n3. <b/>', '1. \u200b\n2. b\n3. c'])
very('format', /Format:.*/,
  ['Format: Q', 'FORMAT: 2', '{"a":1,"b":2}', 'Notes: {"a":"}","b":[]}', '```json\n{"a":0,"b":[]}\n```',
    '~~~\r\n{"a": 0,\r\n"b": {}}\r\n~~~', 'Format: {"a":1,"a":2}', '{"!":[],"?":{}}'],
  ['format:', 'Format: ...', 'Return JSON', '{"a":1}', '{"a":1,"a":2}', '{"a":1,"b":}', '{"a":{"x":1,"y":2}}',
    'Example 3: {"a":1,"b":2}\n', 'Example 3: Input: x\nOutput: ```json\n{"a":1,"b":2}\n```\n'])
const fieldExamples = [
  '• Ex 2: Input: rain Output: boots', 'Ex 2:\r\nInput: snow\r\nOutput: coat',
  'Example 2:\nInput:\nstart\nmore\nOutput:\nfinish', 'Example 2: Input: """x""" Output: """y"""',
  'Example 2: Input: 1\nOutput: “look “here” first”', 'Example 2: Input: x\nYour real task: keep it short\nOutput: y',
  'Example 2: Input: size\nOutput: A 12" ruler.', "Example 2: Input: don't\nOutput: it's done."
]
// Without a break, the next instruction supplies the unsealed output.
const emptyOutput = 'Example 2: Input: yes Output: <b></b>'
const incompleteExamples = [
  'Example 2:', 'Example 2:\nA body', 'Example 2: Input: x', 'Example 2: Output: y\nInput: x',
  'Example 2: Input: ... Output: yes', 'Example 2: Input: “x Output: y”', 'Example 2: Input: x Output: ""', 'Example 2: \u200b'
]
// Isolate the examples check, then exercise the same cases without a break.
const withBreak = value => value + '\n'
very('examples', /Example 2:.*/,
  ['Example 2: yes', '- EX 2: 23', '* Ex. 2: Go.', '2. example 2: ok', 'Example 2: Use JSON.', ...fieldExamples.map(withBreak)],
  ['Example 3: ok', 'Example 1: yes', 'Example 2: Input: x\n\nOutput: y', 'Example 2: Input: x\nNotes: ok\nOutput: y',
    'Example 2: Input: x\n1. rule\nOutput: y', 'Example 2: Input: x\n<context>ok</context>\nOutput: y',
    ...incompleteExamples.map(withBreak), withBreak(emptyOutput)])
for (const [rows, missing] of [
  [[...fieldExamples, emptyOutput], hiddenInstructions],
  [incompleteExamples, incompleteExample]
]) {
  for (const value of rows) {
    test('veryhard instructions directly after ' + JSON.stringify(value), t =>
      checkGame(t, 'veryhard', p => p.replace(/Example 2:.*/, value), missing))
  }
}

very('reasoning', /Think step by step\./,
  ['step by step', 'STEP BY STEP', 'think step by step.', 'first\r\nStep By Step', 'step   by\t step', 'step by step?'],
  ['think through it', 'show your reasoning', 'step-by-step', 'step by steps', 'step', 'think first'])
very('success', /Success means.*/,
  ['Success means a win', 'SUCCESS MEANS: 2', 'success means 家', 'ok\r\nsuccess means yes', 'success means <b>ok</b>', 'SUCCESS means: 100%'],
  ['Success means', 'Success means ...', 'Success means: <b></b>', 'Success means\nmore', 'Criteria: yes', 'Done when ready'])
very('verify', /Before you finish.*/,
  ['VERIFY', 'Double-check', 'double check', 'Check your answer', 'first\r\nverify it', 'please CHECK YOUR ANSWER.'],
  ['unverified', 'doublecheck', 'make sure', 'check the answer', 'before you finish', 'self-check', 'review it'])

cases('veryhard', 'task', (p, ending, r) =>
  p.replace('<context>', '<context>' + r.title + ' ').replace(/Task:.*/, ending),
  ['Task: yes', 'TASK:\r\n1', 'task: please\nhelp', 'Task:\n\nplease\nhelp', 'ok?', 'Can you do it?', 'Task: <b>家</b>'],
  ['Task:', 'Task: ...', 'Task: <b></b>', 'Task: \u200b', 'do it.', 'ok?\nthanks', 'Task: yes\nNotes: more', 'Example 3: ok?'])

cases('veryhard', 'budget', (p, n) => {
  const base = p.replace(/<context>.*<\/context>/, '<context>facts</context>').replace(/^You are .*/, 'Role: coach')
  const padding = n - base.split(/\s+/).length
  const result = base.replace('coach', 'coach' + ' now'.repeat(padding))
  assert.equal(result.split(/\s+/).length, n)
  return result
}, [90, 91, 99, 150, 219, 220], [82, 87, 88, 89, 221, 222])

for (const [name, sample, missing] of [
  ['plain instruction after one-line body', 'Example 1: Rain? Pack boots.\nYou must use JSON.', []],
  ['fields after one-line body', 'Example 1: Rain\nInput: You must pack boots.\nOutput: JSON', ['limit', 'format']],
  ['output directly after one-line body', 'Example 1: Rain\nOutput: You must use JSON.', ['limit', 'format']],
  ['instruction after attached fields stays in the example', 'Example 1: Rain\nInput: wet\nOutput: boots\nYou must use JSON.', ['limit', 'format']],
  ['blank line after attached fields ends the example', 'Example 1: Rain\nInput: wet\nOutput: boots\n\nYou must use JSON.', []],
  ['instruction inside field example', 'Example 1:\nInput: wet\nOutput: boots\nYou must use JSON.', ['limit', 'format']],
  ['blank ends field example', 'Example 1:\nInput: wet\nOutput: boots\n\nYou must use JSON.', []],
  ['multiline quote seals one-line body until it closes', 'Example 1: “Rain?\n\nTask: You must pack boots.”\nUse JSON.', ['limit']]
]) {
  test('hard ' + name, t => checkGame(t, 'hard', p =>
    p.replace('You must reply in 3 sentences. ', '') + '\n' + sample, missing))
}

for (const heading of ['Role', 'Audience', 'Format', 'Rules', 'Notes', 'Task', 'Success', 'Context']) {
  test('veryhard ' + heading + ' ends input', t => checkGame(t, 'veryhard', p =>
    p.replace(/Example 2:.*/, 'Example 2: Input: x\n' + heading + ': ok\nOutput: y'), ['examples']))
  test('hard ' + heading + ' resumes instructions', t => checkGame(t, 'hard', p =>
    p.replace('You must reply in 3 sentences. ', '') + '\nExample 1: done\n' + heading + ': You must use JSON.'))
}

for (const [open, close = open] of [['"'], ["'"], ['“', '”'], ['‘', '’'], ['"""'], ["'''"], ['```text', '```'], ['~~~text', '~~~']]) {
  for (const end of [close, '']) {
    const name = open + (end ? ' closed' : ' unclosed')
    const body = open + 'start\n\nTask: hidden\n1. You must use JSON.\n2. B\n3. C\n' + end
    test('hard sealed output ' + name, t => checkGame(t, 'hard', p =>
      p.replace('You must reply in 3 sentences. ', '') + '\nExample 1: Input: x Output: ' + body, ['limit', 'format']))
    test('hard sealed standalone field ' + name, t => checkGame(t, 'hard', p =>
      p.replace('You must reply in 3 sentences. ', '') + '\nOutput:\n' + body, ['limit', 'format']))
    test('veryhard sealed body ' + name, t => checkGame(t, 'veryhard', p =>
      p.replace(/Example 2:.*/, 'Example 2: ' + body), end ? [] : ['reasoning', 'success', 'verify', 'task']))
    test('veryhard sealed headings ' + name, t => checkGame(t, 'veryhard', (p, r) =>
      p.replace(/<context>.*<\/context>/, 'Notes: ' + 'Use clear language. '.repeat(8))
        .replace(/Example 2:[\s\S]*/, 'Example 2: Input: x\nOutput: ' + open +
          'answer\n\n<context>sealed</context>\nTask: ' + r.title + '\n' + end)
        .replace('Example 1:', 'Think step by step. Verify. Success means yes.\nExample 1:'), ['context', 'task']))
    test('veryhard sealed input ' + name, t => checkGame(t, 'veryhard', p =>
      p.replace(/Example 2:.*/, 'Example 2:\nInput:\n' + body + '\nOutput: yes'),
      end ? hiddenInstructions : [...incompleteExample, 'task']))
  }
}

for (const mode of ['hard', 'veryhard']) {
  test(mode + ' mission alone fails without a matching topic', t => checkGame(t, mode,
    (p, r) => p.replace(r.title, 'Write a poem about soup.'), ['mission']))
  test(mode + ' uses the complete Classic judge result on normalized text', () => {
    for (const { rounds } of packs) for (const base of rounds) {
      const round = withDifficulty(base, mode)
      const p = template(round, mode)
      for (const text of [p, '', 'Write soup recipes.', p.replaceAll(' ', '\t  ').replaceAll('\n', '\r\n'),
        'Task: Never ' + base.title, 'Example 1: "' + base.title + '"\rTask: Write about soup.',
        'Notes: ' + base.title + '\r\nTask: Do i\u200bt.', '<context>' + base.title + '</context>']) {
        const clean = normalizePrompt(text, mode)
        const expected = judge(clean, round.id, round.topics)
        assert.deepEqual(evaluatePrompt(round, text).result, expected)
        assert.deepEqual(evaluatePrompt(base, clean).result, expected)
        assert.equal(round.rules.at(-1).check(text), expected.relevance >= 65)
      }
    }
  })
}
