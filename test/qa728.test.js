import assert from 'node:assert/strict'
import test from 'node:test'
import { checkGame } from '../fixtures/leaderboard.js'
import { joinedTemplate } from '../fixtures/prompts.js'
import { withDifficulty } from '../public/difficulty.js'
import { rounds } from '../public/game.js'

// Pin the five-round score or the only missing rule.
function game(name, edit, expected = 100, mode = 'veryhard') {
  const reject = typeof expected === 'string'
  test('728 ' + name, t => checkGame(t, mode, edit, reject ? [expected] : [], 'classic', reject ? null : expected))
}

const format = value => p => p.replace(/Format:.*/, value)
const ticks = '```'
const object = '{"a":1,"b":2}'
const block = [ticks + 'json', object, ticks].join('\n')

for (const prefix of ['```code```', '```label with `word`', '````x`', '```x｀']) {
  game('F01 ordinary line ' + prefix, format(prefix + '\n' + block))
}
game('F01 language label without backticks', format('```code\n' + block), 'format')

for (const [heading, close] of [['Example 7: demo', ticks], ['Ex. 3: demo', '````'], ['- Ex 4: ok', ticks]]) {
  const prefix = '```txt\n' + heading
  game('F02 closer inside ' + heading, format(prefix + '\n' + close + '\n\n' + block))
  game('F02 no closer inside ' + heading, format(prefix + '\n\n' + block), 'format')
}
game('F02 plain text before closer', format('```txt\ndemo\n```\n\n' + block))
game('F02 short closer in example', format('````txt\nExample 7: demo\n```\n\n' + block), 'format')
game('F02 close mid-example without reopening', format('```txt\nEx 3: demo\nmore\n```\n```js\n\n' + block))
game('F02 ignore opener in example', format('Example 7: demo\n```txt\n\n' + block))
game('F02 ignore block in example', format('Example 7: demo\n' + block + '\n'), 'format')

for (const open of ['```js', '```json', '````']) {
  game('F03 block before ' + open, format(block + '\n' + open))
  game('F03 block after ' + open, format(open + '\n' + block), 'format')
}
game('F03 Format before abandoned fence', format('Format: text\n```js'))
test('728 F03 V5 scopes closure to the object fence', () => {
  const { label } = withDifficulty(rounds[0], 'veryhard').rules[4]
  assert.match(label, /Close that fence with at least as many backticks as its opener, alone on a line\./)
  assert.match(label, /An unclosed fence runs to the end\./)
})

for (const mode of ['hard', 'veryhard']) {
  const role = value => p => p.replace(/^(You are .*|Act as a coach\.)/, value + '\n')
  game('F04 ' + mode + ' Role : tutor', role('Role : tutor'), 'role', mode)
  game('F04 ' + mode + ' Role: tutor', role('Role: tutor'), mode === 'hard' ? 83 : 100, mode)
}
for (const [key, pattern, label, value] of [
  ['audience', /Audience:.*/, 'Audience', 'readers'],
  ['format', /Format:.*/, 'Format', 'text'],
  ['examples', /Example 2:.*/, 'Example 2', 'text'],
  ['task', 'Task: ', 'Task', 'please\n']
]) {
  for (const colon of [' : ', ': ', ':']) {
    const line = label + colon + value
    game('F04 ' + line.trim(), p => p.replace(pattern, line), colon === ' : ' ? key : 100)
  }
}
const hardExample = line => p => p.replace('in 3 sentences.', 'now.') + '\n' + line + '\nJSON'
game('F04 hard Example 2 : text leaves JSON visible', hardExample('Example 2 : text'), 100, 'hard')
game('F04 hard Example 2: text hides JSON', hardExample('Example 2: text'), 'format', 'hard')
for (const [field, value] of [['Input', 'b'], ['Output', 'y']]) {
  const title = label => p => p.replace(/Example 2:.*/, 'Example 2: Title ' + label + value)
  game('F04 heading with ' + field + ': ' + value, title(field + ': '), 'examples')
  game('F04 heading with ' + field + ' : ' + value, title(field + ' : '))
}
game('F04 Notes : abc continues Task', p => p + '\nNotes : abc')
game('F04 Notes: abc ends Task', p => p + '\nNotes: abc', 'task')

for (const [marker, step] of [['2) !', '2) ٣'], ['3. ...', '3. a'], ['4. 😄', '4. 猫'], ['3. _', '1. a']]) {
  game('F05 Task continues after ' + marker, p => p + '\n' + marker)
  game('F05 Task ends at ' + step, p => p + '\n' + step, 'task')
}

for (const close of ['``', ticks]) {
  game('F09 two-tick opener closed with ' + close, format(['``json', object, close].join('\n')), 'format')
}
game('F09 three-tick opener', format(block))

for (const [open, close] of [['«', '»'], ['「', '」'], ['***', '***']]) {
  const body = open + 'start\n\nTask: hidden\n1. You must use JSON.\n2. B\n3. C\n' + close
  const joined = value => (_, r) => joinedTemplate(r, 'veryhard').replace(/Example 2:.*/, value)
  game('F10 ' + open + ' one LF before Think', joined('Example 2: ' + body))
  game('F10 ' + open + ' interrupted Input', joined('Example 2:\nInput:\n' + body + '\nOutput: yes'), 'examples')
}
