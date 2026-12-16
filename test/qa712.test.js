import assert from 'node:assert/strict'
import test from 'node:test'
import { checkGame } from '../fixtures/leaderboard.js'
import { hiddenInstructions } from '../fixtures/prompts.js'
import { evaluatePrompt, normalizePrompt, withDifficulty } from '../public/difficulty.js'
import { inspect, rounds } from '../public/game.js'
import { judge } from '../public/judge.js'

// review-structure.log, one test per checklist decision. Expected values
// follow the new rules, including where both earlier reviews used other rules.
function matrix(line, ids, input, expected, words) {
  for (const id of ids.split(' ')) {
    const mode = id[0] === 'H' ? 'hard' : 'veryhard'
    const round = withDifficulty(rounds[0], mode)
    const label = words === undefined ? JSON.stringify(input) : words + ' normalized words'
    test('712 matrix L' + line + ' ' + id + ' ' + label, () => {
      const item = inspect(round, input)[Number(id.slice(1)) - 1]
      assert.equal(item.met, expected)
      if (words !== undefined) assert.equal(item.count, words + '/220')
    })
  }
}

matrix(93, 'V3', '<context><context></context>note</context>', true)
matrix(103, 'V3', '<i title="<context>fake</context>"></i>', true)
matrix(104, 'V3', '<context><!-- note --></context>', true)
matrix(138, 'V5', '[ {"p":3,"q":4} ]', false)
matrix(170, 'V8', '<i title="success means victory"></i>', true)
matrix(213, 'V11', 'ink '.repeat(89) + '\u2800', false, 89)
matrix(221, 'V11', 'ink '.repeat(219) + '\u2800 x', true, 220)
matrix(251, 'V6', 'Example 1: tea\nExample 2: Input: a\n\u2800\nOutput: b', false)
matrix(254, 'H2 H3', 'Example 1: Input: a\nOutput: b\n\u2800\nmust JSON', true)
matrix(285, 'H1 V1', 'Role: <!-- bird -->', true)
matrix(286, 'H1 V1', 'Role: <!DOCTYPE html>', true)
matrix(287, 'H1 V1', 'Role: <?xml version="1.0"?>', true)
matrix(373, 'V6', 'Example 1: tea\nExample 2: Input: "rain" Output: "boots"', true)
matrix(374, 'V6', 'Example 1: tea\nExample 2: Input: “rain” Output: “boots”', true)
matrix(375, 'V6', "Example 1: tea\nExample 2: Input: 'rain' Output: 'boots'", true)
matrix(377, 'H2', 'Output: """seed"""must JSON step by step', true)
matrix(378, 'H2', 'Input: ~~~seed~~~must JSON step by step', true)
matrix(379, 'V2', 'Notes: """opening\nclosing"""Audience: everyone', false)
matrix(380, 'V2', 'Notes: ~~~opening\nclosing~~~Audience: everyone', false)
matrix(381, 'H1 V1', 'Notes: """opening\nclosing"""Role: writer', false)
matrix(382, 'V5', 'Notes: """opening\nclosing"""Format: chat', false)
matrix(383, 'V6', 'Example 1: tea\nExample 2:\nInput: Count.\nOutput:\n1.', true)
matrix(384, 'V6', 'Example 1: tea\nExample 2:\r\nInput: Count.\r\nOutput:\r\n2.', true)
matrix(385, 'V6', 'Example 1: tea\nExample 2:\nInput: Count.\nOutput:\n4.', true)
matrix(387, 'V3', '<i x="<context>fake</context>" y=\'quote\'></i>', true)
matrix(388, 'V3', '<context><!-- fake --></context>', true)
matrix(389, 'H2 H3 H4 V7 V9', 'Notes: <i title="must JSON step by step verify"></i>', true)

// Agreeing records include controls whose interpretation changed in round 10.
matrix(14, 'H1 V1', 'Role： coach', true)
matrix(27, 'H2', 'musté', false)
matrix(32, 'H2', '4\u2800steps', true)
matrix(54, 'H3', 'table‿row', false)
matrix(65, 'H4 V7', 'Example 1: step by step', false)
matrix(83, 'V2', 'Audience: {}', false)
matrix(92, 'V3', '<context>\nExample 8:\n</context>', true)
matrix(96, 'V3', '<context>\u2060</context>', false)
matrix(105, 'V4', '1.Blue\n2.Red\n3.Green', false)
matrix(106, 'V4', '1. 9\n2. ٣\n3. 猫', true)
matrix(121, 'V5', '{"p":3,"q":4}', false)
matrix(123, 'V5', '```json\n{"p":3,"q":4}\n```', true)
matrix(152, 'V6', 'Example 1: tea\nExample 2: Weather\r\nInput: rain', false)
matrix(167, 'V8', 'success means\r\nwinning', false)
matrix(184, 'V9', 'Output: "verify"', true)
matrix(198, 'V10', 'Task: yes\n2. after', false)
matrix(202, 'V10', 'What?\nExample 9: foo', true)
matrix(226, 'H5 V12', 'app today OK ... my ! ? help ZZZZZ 😃', true)
matrix(230, 'H5 V12', 'app today help ! PLEASE ... ZZZZZ 😃 ... we', false)
matrix(376, 'V6', 'Example 1: tea\nExample 2: Input: """rain""" Output: """boots"""', true)

function game(name, mode, edit, missing = []) {
  test('712 ' + name, t => checkGame(t, mode, edit, missing))
}
const second = body => p => p.replace(/Example 2:.*/, 'Example 2: ' + body)
const hardWords = body => p => p.replace('You must reply in 3 sentences. ', '') + '\n' + body
const format = value => p => p.replace(/Format:.*/, value)
const context = value => p => 'Use ordinary words and give a helpful answer for beginners.\n' + p.replace(/<context>.*<\/context>/, value)

for (const [style, open, close = open] of [
  ['double', '"'], ['single', "'"], ['curly double', '“', '”'], ['curly single', '‘', '’'], ['triple', '"""']
]) {
  for (const gap of [' ', '\r\n']) {
    game('R9-01 ' + style + (gap === ' ' ? ' inline' : ' split'), 'veryhard',
      second('Input: ' + open + 'rain' + close + gap + 'Output: ' + open + 'boots' + close))
  }
}
game('R9-01 title with empty output', 'veryhard', second('Weather\nInput: "rain" Output: ""'), ['examples'])
game('R9-01 title with inline pair', 'veryhard', second('Weather Input: "rain" Output: "coat"'))
game('R9-02 no new role line', 'hard', p => p.replace('Act as a coach.', 'Notes: """opening\nclosing"""Role: writer'), ['role'])
game('R9-02 punctuation before must', 'hard', hardWords('Output: """seed"""must JSON'))
game('R9-02 real line starts role', 'hard', p => p.replace('Act as a coach.', 'Notes: """opening\nclosing"""\nRole: writer'))
game('R9-03 blank breaks pair', 'veryhard', second('Input: rain\n\u2800\nOutput: boots'), ['examples'])
game('R9-03 blank releases instructions', 'hard', hardWords('Example 1: Input: x Output: y\n\u2800\nmust JSON'))
game('R9-03 blank after label permits continuation', 'veryhard', second('Input: x\nOutput: \u2800\nordinary continuation'))

for (const n of [89, 90, 220, 221]) {
  game('R9-03 word budget ' + n, 'veryhard', p => {
    const base = p.replace(/<context>.*<\/context>/, '<context>facts</context>').replace(/^You are .*/, 'Role: coach')
    const padding = n - base.split(/\s+/).length
    return base.replace('coach', 'coach' + '\u2800ink'.repeat(padding) + ' \u2800 ')
  }, n === 89 || n === 221 ? ['budget'] : [])
}

for (const mode of ['hard', 'veryhard']) {
  test('712 R9-03 single normalization ' + mode, () => {
    const raw = '\r\n Ｒｏｌｅ：\u00a0猫\u2800a\u2003b\r\u2060\u0085mu\u034fst\u2028ＪＳＯＮ\u2029step\u0600 by\tstep  '
    const clean = 'Role: 猫 a b\n\nmust\nJSON\nstep by step'
    const round = withDifficulty(rounds[0], mode)
    const model = evaluatePrompt(round, raw)
    assert.equal(model.text, clean)
    assert.equal(model.words, clean.split(/\s+/).length)
    assert.deepEqual(model.result, judge(clean, round.id, round.topics))
    assert.equal(normalizePrompt(raw, 'classic'), raw.trim())
    assert.equal(evaluatePrompt(round, 'A\u034f\u030a').text, 'A\u030a')
    assert.equal(normalizePrompt('ﬃ\r\nx', mode, 3), 'ffi\nx')
    assert.throws(() => normalizePrompt('Ａ\u200b', mode, 1), /Incomplete round/)
    if (mode === 'veryhard') assert.equal(round.rules[10].count(raw), model.words)
  })
  game('R9-03 ' + mode + ' normalized labels and spaces', mode, p => p.replace(/^(You are|Act as)/, 'Ｒｏ\u200bｌｅ：')
    .replaceAll(' ', '\u2800').replaceAll('\n', '\u2029'))
  game('R9-03 ' + mode + ' normalized refusal', mode, p => p + '！'.repeat(10), ['refusal'])
  game('R9-04 ' + mode + ' midline label', mode, p => p.replace(/^(You are|Act as)/, '<i title="role: x">'), ['role'])
  for (const quote of ['"', "'"]) {
    game('R9-11 ' + mode + ' opening tag ' + quote, mode, p => p.replace(/^(You are .*|Act as a coach\.)/,
      'Role: <i title=' + quote + 'a > b' + quote + '>\n'))
  }
}
game('R9-04 comment inside context', 'veryhard', context('<context><!-- bird --></context>'))
game('R9-04 success in attribute', 'veryhard', p => p.replace(/Success means.*/, '<i title="success means victory"></i>'))
game('R9-04 keywords in attribute', 'hard', hardWords('Notes: <i title="must JSON"></i>'))
game('R9-05 literal pair in attribute', 'veryhard', context('<i title="<context>fake</context>"></i>'))
game('R9-05 nested opening supplies letters', 'veryhard', context('<context><context></context>note</context>'))
game('R9-05 opening with attributes', 'veryhard', context('<context id="a">note</context>'), ['context'])
game('R9-05 text after first closing', 'veryhard', context('<context>...</context>note</context>'), ['context'])

const object = '{"p":3,"q":4}'
const fence = (body, open = '```json', close = '```') => [open, body, close].join('\n')
for (const [name, value, valid] of [
  ['object', fence(object), true], ['no language', fence(object, '```'), true],
  ['closing suffix', fence(object, '```JSON', '``` end'), false],
  ['nested values', fence('{"a":[],\n\n"b":{"c":null}}'), true],
  ['label with digit', 'Format: ٣', true], ['label without text', 'Format: ...', false],
  ['array', fence('[' + object + ']'), false], ['null', fence('null'), false],
  ['string', fence('"hello"'), false], ['one key', fence('{"root":' + object + '}'), false],
  ['duplicate', fence('{"a":1,"\\u0061":2}'), false], ['invalid', fence('{"p":1,"q":}'), false],
  ['two objects', fence(object + '\n' + object), false], ['prose', fence('Use ' + object), false],
  ['array outside', '[ ' + object + ' ]', false], ['attribute', "<i title='" + object + "'></i>", false],
  ['other language', fence(object, '```js'), false], ['space before json', fence(object, '``` json'), true],
  ['extra ticks', fence(object, '````'), false], ['no closing', fence(object, '```', ''), false],
  ['valid after another language', fence('hello', '```text') + '\n' + fence(object), true],
  ['valid after invalid json', fence('null') + '\n' + fence(object), true],
  ['inside example', 'Example 3: demo\n' + fence(object) + '\n', false]
]) game('R9-06 ' + name, 'veryhard', format(value), valid ? [] : ['format'])

const numeric = 'Example 2:\nInput: Count.\nOutput:\n1.'
game('R9-07 R149 with blank', 'veryhard', p => p.replace(/Example 2:.*/, numeric))
game('R9-07 R149 without blank', 'veryhard', p => p.replace(/Example 2:.*\n/, numeric), hiddenInstructions)
game('R9-07 R149 blank before task', 'veryhard', p => p.replace(/Example 2:.*\n/, numeric)
  .replace('Task:', '\nTask:'), ['reasoning', 'success', 'verify'])
game('R9-07 step markers inside example', 'veryhard', p => p.replace(/1\. Use.*\n2\..*\n3\..*/,
  'Example 3: count\n1. Use everyday language.\n2) Stay under fifty words.\n3. Include one concrete action.\n'), ['rules'])
game('R9-07 mixed step markers', 'veryhard', p => p.replace('2. Stay', '2) Stay'))
game('R9-07 compact steps', 'veryhard', p => p.replace('2. Stay', '2.Stay'), ['rules'])
