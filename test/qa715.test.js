import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { checkGame, leaderboard } from '../fixtures/leaderboard.js'
import { normalizePrompt, withDifficulty } from '../public/difficulty.js'
import { inspect, rounds, scoreGame } from '../public/game.js'
import { followCitation } from '../public/sources.js'

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8')
const hard = withDifficulty(rounds[0], 'hard')
const very = withDifficulty(rounds[0], 'veryhard')
const hardWords = value => p => p.replace('You must reply in 3 sentences. ', '') + '\n' + value
const format = value => p => p.replace(/Format:.*/, value)
const examples = value => p => p.replace(/Example 1:.*\nExample 2:.*/, value)
const ticks = '```'
const fence = (body, close = ticks, open = ticks + 'json') => [open, body, close].join('\n')
const object = '{"a":1,"b":2}'

// The last 22 games.log IDs are the inputs of the disputed structure.log rows.
// Test the bare decision as well as each edit in isolation and all five together.
function matrix(line, id, input, expected, finding) {
  const [round, edit] = {
    H2: [hard, hardWords(input + ' JSON')], H3: [hard, hardWords('must ' + input)],
    V5: [very, format(input)], V6: [very, examples(input)]
  }[id]
  const key = { H2: 'limit', H3: 'format', V5: 'format', V6: 'examples' }[id]
  test('715 matrix L' + line + ' ' + id + ' ' + JSON.stringify(input) + ' ' + finding, async t => {
    assert.equal(inspect(round, input)[Number(id.slice(1)) - 1].met, expected !== null)
    await checkGame(t, round.difficulty, edit, expected === null ? [key] : [], 'classic', expected)
  })
}
matrix(200, 'H2', '3 hours', 91, 'F02')
matrix(201, 'H2', '20 seconds', 97, 'F02')
matrix(202, 'H2', '2 pages', 91, 'F02')
matrix(203, 'H2', '16 tokens', 91, 'F02')
matrix(204, 'H2', '2 days', 91, 'F02')
matrix(205, 'H2', '5words', null, 'F02')
matrix(206, 'H2', 'five words', null, 'F02')
matrix(253, 'H3', 'three sentences', null, 'F02')
matrix(254, 'H3', '3sentences', null, 'F02')
matrix(255, 'H3', 'bullet list', null, 'F02')
matrix(453, 'V5', '```js\norphan\n' + fence(object), null, 'F01')
matrix(454, 'V5', '```json\ninvalid\n' + fence(object), null, 'F01')
matrix(455, 'V5', '```x\n' + fence(object), null, 'F01')
matrix(492, 'V5', fence(object, '```js', ticks), null, 'F01')
matrix(493, 'V5', fence(object, '```done', ticks), null, 'F01')
matrix(494, 'V5', fence(object, '``` end', ticks), null, 'F01')
matrix(495, 'V5', fence(object, '```｀', ticks), 100, 'F01') // CommonMark: a longer closer closes
matrix(496, 'V5', fence(object, '``````', ticks), 100, 'F01') // CommonMark: a longer closer closes
matrix(497, 'V5', fence(object, '```json', ticks), null, 'F01')
matrix(517, 'V6', 'Example 1: OK\nExample 2: Title Input: b', null, 'F03')
matrix(518, 'V6', 'Example 1: OK\nExample 2: Title\nOutput: x', null, 'F03')
matrix(519, 'V6', 'Example 1: OK\nExample 2: Weather\nInput: x\nOutput: ...', null, 'F03')

// A number pins the five-round average. A string names the only missing rule.
function game(name, mode, edit, expected = 100) {
  const reject = typeof expected === 'string'
  test('715 ' + name, t => checkGame(t, mode, edit, reject ? [expected] : [], 'classic', reject ? null : expected))
}

game('F10 array2', 'veryhard', format(fence('[1,2]')), 'format')
game('F10 numeric keys', 'veryhard', format(fence('{"0":1,"1":2}')))
for (const [id, body, expected] of [
  ['orig', 'Input: "rain" Output: "boots"'], ['guillemet', 'Input: «sun» Output: «hat»'],
  ['CR', 'Input: 『山』\rOutput: 「石」'], ['compat', 'Ｉnput： Ⅳ\u2800Ｏutput： ⑤'],
  ['quote', "Input: «a» Output: '?'", 'examples'], ['gap', 'Input: 9\n\u2800\nOutput: a', 'examples'],
  ['mixed', 'Input: 9\r\u2061\u2800\rOutput: a', 'examples'],
  ['double', 'Input: 9\r\n\u2800\u2800\r\nOutput: a', 'examples'],
  ['next', 'Input: 9\nOutput: \u2800\nordinary continuation'], ['field', 'Input: 9\nOutput: \u2800b'],
  ['1', 'Input: Count.\nOutput:\n1.'], ['44', 'Input: X\nOutput:\n44)'], ['wide', 'Input: X\rOutput:\r９．'],
  ['step', 'Input: X\nOutput:\n2) text'], ['attr', 'Input: X\nOutput:\n1. <b>'],
  ['heading only', 'Title'], ['embedded label', 'Title-Xinput: b'], ['title and pair', 'Title Input: b Output: c']
]) game('F03 ' + id, 'veryhard', p => p.replace(/Example 2:.*/, 'Example 2: ' + body), expected)

for (const [i, [value, score]] of [
  ['<i title="a > b">', 85], ["<em data-k='>'>", 84], ['<hr x=">">', 84],
  ['<x a=\'x > 4\' b=">">', 85], ['<!DOCTYPE html>', 73], ['<!-- x -->', 85],
  ['<?xml version="1.0"?>', 87], ['<x:y/>', 84], ['<i a="9">', 84], ['<span>', 83],
  ['Notes: """opening\nclosing"""Role: writer'], ['Notes: ｢q\rline｣Role: writer'],
  ['Notes: ***x\r\ny***Role: writer'], ['Notes: start\u0085end”Role: writer']
].entries()) {
  for (const mode of ['hard', 'veryhard']) {
    const role = score ? 'Role: ' + value : value
    game('F04 ' + mode + i, mode, p => p.replace(/^(You are .*|Act as a coach\.)/, role + '\n'),
      score ? (mode === 'hard' ? score : 100) : 'role')
  }
}
for (const [i, [value, expected]] of [
  ['<i title="<context>fake</context>"></i>', 98], ['<context><context></context>note</context>', 98],
  ['<context><!-- bird --></context>', 99], ['<CoNtext>5</CONTEXT>', 100], ['<context d>α</context>', 'context'],
  ['＜context＞②＜/context＞', 98], ['<context><context></context>', 98],
  ['<context>xxx', 'context'], ['<context>...</context>x</context>', 'context']
].entries()) {
  game('F04 ctx' + i, 'veryhard', p => 'Notes: We want to use the available time wisely today and get started early.\n' +
    p.replace(/<context>.*<\/context>/, value), expected)
}

const sample = '{"p":3,"q":4}'
for (const [i, value] of [
  '[ ' + sample + ' ]', "<i title='" + sample + "'></i>", sample, fence(sample), fence('42'),
  fence('[' + sample + ']'), fence('{"x":' + sample + '}'), fence(sample, '```js'), fence(sample, '``` end'),
  fence(sample, '````'), '```js\norphan\n' + fence(sample), fence(sample, '```json'),
  fence(sample, '``````'), fence(sample, '```done')
].entries()) game('F01 fmt' + i, 'veryhard', format(value), [3, 9, 12].includes(i) ? 100 : 'format') // 9 and 12 close with a longer backtick run, per CommonMark

for (const [input, expected] of [
  ['Output: """seed"""must JSON step by step', 92], ['Output: ”seed”must JSON', 88],
  ['Input: ＜a＞must JSON', 89], ['Note: ｜must JSON', 88],
  ['Example 1: Input: a\nOutput: b\n\u2800\nmust JSON', 94],
  ['3 hours JSON', 91], ['2 pages JSON', 91], ['16 tokens JSON', 91], ['5 minutes JSON', 97],
  ['must three sentences', 'format'], ['must 3sentences', 'format'], ['must bullet list', 'format'],
  ['must bulleted list', 87]
]) game('F02 ' + JSON.stringify(input), 'hard', hardWords(input), expected)

game('F01 trimmed info and matching long fence', 'veryhard', format(fence(object, '````   ', '```` JsOn ')))
game('F01 too short', 'veryhard', format(fence(object, ticks, '````json')), 'format')
game('F01 closed language then JSON', 'veryhard', format(fence(object, ticks, '```js') + '\n' + fence(object)))
game('F01 abandoned language across example', 'veryhard', format('```js\nEx 4: note\n\n' + fence(object)), 'format')
game('F01 JSON inside example', 'veryhard', format('Example 3: note\n' + fence(object) + '\n'), 'format')

// The old "sealed" names identify the original cases. A blank ends the example in every style.
for (const [open, close = open] of [['"'], ["'"], ['“', '”'], ['‘', '’'], ['"""'], ["'''"], ['```text', '```'], ['~~~text', '~~~']]) {
  const body = open + 'start\n\nTask: hidden\n1. You must use JSON.\n2. B\n3. C\n' + close
  game('F05 veryhard sealed body ' + open + ' closed', 'veryhard', p => p.replace(/Example 2:.*\n/, 'Example 2: ' + body))
  game('F05 veryhard sealed input ' + open + ' closed', 'veryhard', p =>
    p.replace(/Example 2:.*/, 'Example 2:\nInput:\n' + body + '\nOutput: yes'), 'examples')
}

const readme = read('README.md')
const backend = read('backend/README.md')
const app = read('public/app.js')
const html = read('public/index.html')
const css = read('public/style.css')

for (const [mode, round] of [['Hard', hard], ['Very Hard', very]]) {
  test('715 F04 ' + mode + ' checklist, Why and README agree in order', () => {
    const section = readme.split('### ' + mode + '\n')[1].split('\n##')[0]
    const labels = inspect(round, '').map(c => c.label)
    assert.deepEqual(labels, round.rules.map(r => r.detail))
    const documented = section.split('\n').filter(line => /^\d+\. /.test(line))
      .map(line => line.replace(/^\d+\. /, '').replace(/^`|`$/g, ''))
    assert.deepEqual(documented, labels)
    assert.match(labels.at(-1), /U\+3164 is removed and U\+2800 becomes a space/)
    assert.equal(normalizePrompt('a\u3164b\u2800c', round.difficulty), 'ab c')
  })
}
test('715 F04 example headings and field boundaries', () => {
  const text = very.rules[5].detail
  for (const form of ['Example N:', 'Ex N:', 'Ex. N:', 'input:', 'output:', 'whitespace']) assert.ok(text.includes(form))
  for (const heading of ['Ex', 'Ex.', 'Example']) {
    const example = heading + ' 3: sample'
    assert.equal(hard.rules[1].check(example + '\nmust'), false)
    assert.equal(hard.rules[1].check(example + '\n\nmust'), true)
  }
})
test('715 F04 Task boundaries and continuations', () => {
  const task = very.rules[9]
  for (const next of ['1. a', '2) ٣', 'Ex 4: sample', '<context>', 'role:', 'audience:', 'format:',
    'rules:', 'notes:', 'task:', 'success:', 'context:']) {
    assert.equal(task.check('Task: w\n' + next), false, next)
    assert.equal(task.check('Task: w\n' + next + '\n\nTask: final'), true, next)
  }
  for (const next of ['1.', '1.a', '2) !', 'ordinary text']) {
    assert.equal(task.check('Task: w\n' + next), true, next)
    assert.equal(task.check('Task: w\n' + next + '\n\nTask: final'), true, next)
  }
})

// Native Enter activation sends a click with detail 0. Model the sticky bar
// and the scrolled item in viewport coordinates, including a nonzero offset.
for (const [action, detail, scrollTop] of [['click', 1, 0], ['Enter', 0, 347]]) {
  test('715 F06 ' + action + ' scrolls just the dialog and focuses the cited link', () => {
    const bar = { getBoundingClientRect: () => ({ bottom: 112 }) }
    const calls = []
    const link = { focus: options => calls.push(options) }
    const item = {
      getBoundingClientRect: () => ({ top: 1800 - dialog.scrollTop }),
      querySelector: selector => selector === 'a' && link
    }
    const dialog = {
      scrollTop,
      querySelector: selector => ({ '.bar': bar, '#source-openai': item })[selector]
    }
    const cite = new EventTarget()
    cite.hash = '#source-openai'
    cite.closest = selector => selector === 'dialog' && dialog
    cite.addEventListener('click', followCitation)
    const click = Object.assign(new Event('click', { cancelable: true }), { detail })
    cite.dispatchEvent(click)
    assert.ok(click.defaultPrevented)
    assert.equal(item.getBoundingClientRect().top, bar.getBoundingClientRect().bottom)
    assert.deepEqual(calls, [{ preventScroll: true }])
  })
}
test('715 F06 fixed dialog keeps Close sticky and allows native reverse navigation and Escape', () => {
  assert.match(app, /cite\.onclick = followCitation/)
  assert.doesNotMatch(followCitation.toString(), /scrollIntoView|window\.scroll|location\.hash/)
  assert.match(css, /dialog:has\(#research:not\(\[hidden\]\)\)\{position:fixed/)
  assert.match(css, /dialog \.bar\{[^}]*position:sticky;top:0/)
  assert.match(html, /<dialog [^>]*>\s*<div class="bar">.*id="closeBtn"/)
  assert.match(app, /\$\('closeBtn'\)\.onclick = .*\.close\(\)/)
  assert.doesNotMatch(app, /dialog'\)\.oncancel|key === 'Tab'/)
})

// F07 and F08 cover the behavior behind the PR wording, without relying on external copy.
game('F07 mission in an example counts', 'veryhard', (p, r) =>
  p.replace(/Task:.*/, 'Task: Please help.').replace('Example 1:', 'Example 1: ' + r.title))
game('F07 missing mission', 'veryhard', p => p.replace(/Task:.*/, 'Task: Please help.'), 'mission')
game('F07 question before example', 'veryhard', p => p.replace('Task: ', '') + '?\nEx 5: later')
game('F07 question only inside example', 'veryhard', p => p.replace('Task: ', '') + '\nEx 5: later?', 'task')
game('F08 simple Format value', 'veryhard', format('Format: 猫'))
game('F08 empty Format value', 'veryhard', format('Format: ...'), 'format')
test('715 F08 Classic scoring stays the same across padding up to the shared request cap', async t => {
  const prompts = [
    'PLEASE build the app', 'You are my cat president for $5!!!', 'bro bro bro vibes :(',
    'Tell my boss I’m 36 months overdue since 2023. One vicious goose stole my phone!!! BRO',
    'DUMP LUNA BY SMS, I PICK OUR SUN NOW, BRO <3 LOL'
  ]
  const score = scoreGame(prompts).score
  const post = leaderboard(t, 'classic')
  for (const bytes of [17000, 65536]) assert.deepEqual(await post(prompts, bytes), { status: 200, rows: 1, score })
  assert.deepEqual(await post(prompts, 65537), { status: 413, rows: 0, score: null })
})

test('715 F09 retain hosting and normalization advice without the redundant opener', () => {
  assert.doesNotMatch(backend, /This is a casual leaderboard\./)
  assert.match(backend, /For high traffic, apply additional rate limits at the reverse proxy/)
  assert.match(backend, /fold CRLF and CR to LF before checking length.*NFKC.*U\+2800.*Internal line breaks and blank lines remain significant\./)
})

for (const [name, steps, expected] of [
  ['spaced', '1. P\n2. Y\n3. Z'], ['empty', '1. P\n2. \n3. Z', 'rules'],
  ['order', '1. P\n3. Z\n2. Y', 'rules'], ['compact', '1.P\n2.Y\n3.Z', 'rules']
]) game('F11 ' + name, 'veryhard', p => p.replace(/1\. Use.*\n2\..*\n3\..*/, steps), expected)

test('715 F12 Close focus uses dark ink on purple', () => {
  assert.match(css, /#closeBtn:focus-visible\{outline-color:var\(--ink\)/)
  assert.match(css, /--ink:#1d1b22;.*--purple:#c5b9ff/)
  assert.match(css, /\.bar\{[^}]*background:var\(--purple\)/)
})
test('715 F12 Classic and structured placeholders share the darker color', () => {
  assert.match(css, /#prompt::placeholder,#prompt\.structured::placeholder\{color:#645f5b;opacity:1/)
  assert.doesNotMatch(css, /#8b8891/i)
})

test('715 F13 ASCII title, alert, empty best and name ranges', () => {
  const server = read('server.js')
  assert.match(html, /<title>Prompt Panic! - A prompt engineering game<\/title>/)
  assert.ok(app.includes("'Still missing - '"))
  assert.ok(app.includes("best === null ? '-'"))
  assert.match(server, /Use 1-16 letters/)
  assert.match(backend, /1-16 Unicode letters/)
  for (const copy of [html, app, server, backend, readme, read('public/difficulty.js')]) {
    assert.doesNotMatch(copy, /[\u2013\u2014]/)
  }
})
