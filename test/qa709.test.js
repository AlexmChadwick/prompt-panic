import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { checkGame, leaderboard } from '../fixtures/leaderboard.js'
import { hiddenInstructions, template } from '../fixtures/prompts.js'
import { roundSeven } from '../fixtures/round7.js'
import { normalizePrompt, withDifficulty } from '../public/difficulty.js'
import { evaluate, rounds, scoreGame, scoreRound } from '../public/game.js'
import { judge } from '../public/judge.js'

const note = 'Notes: ' + 'Keep this easy to read. '.repeat(6) + '\n'
const context = /<context>.*<\/context>/
const rules = /1\. Use.*\n2\..*\n3\..*/
const patterns = {
  role: /^You are .*/, audience: /Audience:.*/, context, rules, format: /Format:.*/,
  examples: /Example 2:.*/, reasoning: /Think step by step\./, success: /Success means.*/,
  verify: /Before you finish.*/, task: /Task:.*/
}

function game(name, difficulty, edit, missing = []) {
  test('709 ' + name, t => checkGame(t, difficulty, edit, missing))
}

// Keep the mission and word budget independent of short edits.
function veryEdit(key, value) {
  return (p, r) => {
    if (key === 'task' && !value.includes('TITLE')) p = p.replace('<context>', '<context>' + r.title + ' ')
    return note + p.replace(patterns[key], value.replace('TITLE', r.title))
  }
}
function very(name, key, value, met = true) {
  game(name, 'veryhard', veryEdit(key, value), met ? [] : [key])
}

const missingHard = ['limit', 'format', 'either']
const hardPrefix = 'Act as a coach. Think step by step. You must reply in 3 sentences.'
function hardBlock(name, value, missing = []) {
  game(name, 'hard', p => p.replace(hardPrefix, 'Role: editor\n') + '\n' + value, missing)
}
function hardFields(name, block, met = false) {
  game(name, 'hard', p => p.replace(hardPrefix, 'Role: coach. Think step by step.') + '\n' + block,
    met ? [] : ['limit', 'format'])
}

// review-games.log, in log order. Repeated IDs use a zero-based suffix.
very('F5 role0', 'role', 'Role: <i title="a > b"></i>')
very('F7 role1', 'role', 'You areé', false)
very('F7 role2', 'role', 'Act así', false)
very('F6 role3', 'role', 'Role: ½')
very('F4 role4', 'role', 'Role: "  \nnurse"', false)
very('F4 aud0', 'audience', 'Audience: " \nNewcomers"', false)
very('F5 aud1', 'audience', 'Audience: <b title=">x"></b>')
very('F6 ctx0', 'context', '<context>½</context>')
game('F13 ctx1', 'veryhard', veryEdit('context', '<context>\nExample 8:\n</context>'), ['rules', 'format'])
game('F13 ctx2', 'veryhard', veryEdit('context', '<context>\nExample 8: Input:\nOutput:\n</context>'), ['rules', 'format'])
very('F5 ctx3', 'context', '<context><i title=">abc"></i></context>')
very('F4 rules0', 'rules', '1. "\nX"\n2. Y\n3. Z', false)
very('F14 rules1', 'rules', '1.P\n2.Y\n3.Z', false)
very('F15 rules2', 'rules', '1. 3\n2. 1\n3. 9')
very('F4 format0', 'format', 'Format: " \nY"', false)
very('F8 format1', 'format', '{"p":3,\nExample 3: no\n"q":4}', false)
very('F9 format2', 'format', 'Bad {\n{"p":3,"q":4}', false)
very('F8 format3', 'format', 'Input: """{"p":3,"q":4}"""', false)
very('F9 format4', 'format', '{\n"bad":42,\n\nHere is the schema:\n{"p":3,"q":4}', false)
very('F8 format5', 'format', '{"p":1,\n"q":4}', false)
very('F3 ex0', 'examples', 'Ex 2: Title\nInput: x\n', false)
very('F3 ex1', 'examples', 'Ex 2: Title\nOutput: y\n', false)
very('F2 ex2', 'examples', 'Ex 2: Input: a\n \u200b\nOutput: b\n', false)
very('F3 ex3', 'examples', 'Ex 2: Title\nInput: x\nOutput: ""\n', false)
very('F6 ex4', 'examples', 'Ex 2: ½')
very('F5 ex5', 'examples', 'Ex 2: <i title="a > b"></i>')
very('F3 ex6', 'examples', 'Ex 2: Title\nInput: x\nOutput: y\n')
very('F7 reason0', 'reasoning', 'step by stepé', false)
very('F7 success0', 'success', 'success meansé', false)
very('F6 success1', 'success', 'success means ½')
very('F7 verify0', 'verify', 'verifyé', false)
very('F7 verify1', 'verify', 'éverify', false)
very('F10 task0', 'task', 'Task: TITLE\n1. After', false)
very('F10 task1', 'task', 'Task: TITLE\nNotes: After', false)
very('F10 task2', 'task', 'Task: TITLE\n1. After?')
hardBlock('F7 hard0', 'musté tableé success meansé', missingHard)
hardBlock('F7 hard1', '３ sentences step by step')
hardBlock('F7 hard2', '٣ words JSON step by step')
hardBlock('F2 hard3', 'Ex 1: Input: yes\nOutput: sure\n \u200b\nmust JSON step by step')
hardBlock('F2 hard4', 'Ex 1: Input: yes\nOutput: sure\n\nmust JSON step by step')
hardBlock('F2 hard5', 'Ex 1: Input: yes\nOutput: sure\n## Delivery\nmust JSON step by step', missingHard)
hardBlock('F14 hard6', 'Ex 1: Input: yes\nOutput: sure\n1. must JSON step by step', missingHard)
hardBlock('F1 hard7', 'Ex 1: Input: yes\nOutput: "sure\n1. must JSON step by step"', missingHard)

for (const [mode, cap] of [['hard', 700], ['veryhard', 2000]]) {
  for (const n of [cap - 1, cap, cap + 1]) {
    game(mode + n + ' cap', mode, p => p.padEnd(n).replaceAll('\n', '\r\n'), n > cap ? ['length'] : [])
  }
  for (const bytes of [65536, 65537]) {
    test('709 body ' + mode + ' ' + bytes, async t => {
      const prompts = rounds.map((r, i) => {
        const p = template(r, mode)
        assert.ok(evaluate(withDifficulty(r, mode), p).checks.every(c => c.met))
        assert.doesNotThrow(() => scoreRound(i, p, 'classic', mode))
        return p
      })
      const post = leaderboard(t, mode)
      const score = scoreGame(prompts, 'classic', mode).score
      assert.deepEqual(await post(prompts, bytes), bytes === 65536
        ? { status: 200, rows: 1, score } : { status: 413, rows: 0, score: null })
    })
  }
  game(mode + 'M1 mission', mode, (p, r) => p.replace(r.title, 'Write a poem about soup. Never ' + r.title))
  game(mode + ' mission control', mode, (p, r) => p.replace(r.title, 'Write a poem about soup.'), ['mission'])
}

function budget(n, token = 'now') {
  return p => {
    const base = p.replace(context, '<context>facts</context>').replace(/^You are .*/, 'Role: coach')
    return base.replace('coach', 'coach' + (' ' + token).repeat(n - base.split(/\s+/).length))
  }
}
for (const n of [89, 90, 220, 221]) {
  game('budget' + n, 'veryhard', budget(n), n === 89 || n === 221 ? ['budget'] : [])
}

const quote = '\n"start\n1. must JSON\nend"'
const fence = '\n```\n1. must JSON\n```'
for (const [i, field] of [
  'Input: x Output:', 'Input: x\nOutput:', 'Example 1: Input: x Output:',
  'Example 1: Input: x\nOutput: \u200b', 'Example 1: Input: x\nOutput:', 'Example 1: Input: x\nOutput:\u200b'
].entries()) {
  hardFields('F1 F2 M6 seal' + i, field + quote, i < 2)
  hardFields('F1 F2 M6 fence' + i, field + fence, i < 2)
}
hardFields('F1 inline0', 'Input: x non-output: "must JSON"', true)
hardFields('F1 inline1', 'Input: x non-result: "must JSON"', true)
hardFields('F1 joined after quote', 'Input: """x"""output: "must JSON"', true)
hardFields('F1 unsealed after output', 'Input: x Output: "data"\nmust JSON', true)
for (const [i, gap] of [' ', '\n'].entries()) {
  very('F1 M6 ctx ' + i, 'context', 'Input: x' + gap + 'Output:\n"start\n<context>secretary</context>\nend"')
}
for (const [i, value] of ['"', '"A', '"""', '\u200b', 'Ⅵ', '&#65;', '<i title="x > y"></i>'].entries()) {
  game('F4 F5 F6 role ' + i, 'hard', p =>
    p.replace(hardPrefix, 'Think step by step. JSON must.') + '\nRole: ' + value, [1, 4, 5, 6].includes(i) ? [] : ['role'])
}
for (const [i, ending] of ['Task:\n1. After', 'Task: yes\n1. After', 'Task: yes\n2. After', 'Task: yes\nRole: After'].entries()) {
  very('F10 task ' + i, 'task', ending, false)
}

for (const [padding, gap] of [['space', ' '], ['tab', '\t'], ['none', '']]) {
  const invisible = gap + '\u200b' + gap
  test('709 F2 normalized ' + padding, () => {
    for (const mode of ['hard', 'veryhard']) {
      assert.equal(normalizePrompt('Output:' + invisible + '\n' + invisible + '\nend', mode), 'Output:\n\nend')
    }
  })
  hardBlock('F2 separator ' + padding, 'Ex 1: Input: x Output: y\n' + invisible + '\nmust JSON step by step')
  very('F2 split pair ' + padding, 'examples', 'Ex 2: Input: x\n' + invisible + '\nOutput: y\n', false)
  very('F2 invisible prose ' + padding, 'examples', 'Ex 2: Input: x Output:' + invisible + '\nprose\n')
  very('F2 invisible quote ' + padding, 'examples', 'Ex 2: Input: x Output:' + invisible + '\n"\ny"\n')
  hardFields('F2 invisible fence ' + padding, 'Input: x Output:' + invisible + fence, true)
}
very('F2 ordinary continuation', 'examples', 'Ex 2: Input: x Output:\nprose\n')
very('F3 previous complete ID', 'examples', 'Ex 2: done\nEx 2: title\nInput: x\n')
very('F3 separate incomplete IDs', 'examples', 'Ex 2: Input: x\nEx 2: Output: y\n', false)
very('F3 title only', 'examples', 'Ex 2: Title')
for (const prefix of ['Role:', 'Act as', 'You are']) {
  very('F4 ' + prefix + ' opening only', 'role', prefix + ' "\ncoach"', false)
  very('F4 ' + prefix + ' opening text', 'role', prefix + ' "coach\nmore"')
}
very('F4 closing line suffix', 'role', 'Role: """\ncoach""" later', false)
very('F4 sealed task', 'task', 'Task: "\nanswer"')
very('F4 sealed fields', 'examples', 'Ex 2: Input: "\nx"\nOutput: "\ny"\n')
hardFields('F4 role continuation hidden', 'Act as "\n1. must JSON"', true)
for (const [value, met] of [
  ["<i title='a > b'></i>", true], ['<b></b>', true], ['<b>Hi</b>', true],
  ['<i title="a > b"', true], ['<i', true], ['<', false]
]) very('F5 ' + value, 'role', 'Role: ' + value, met)
for (const value of ['0', '٣', '猫', 'Ⅵ', '²', '½']) {
  very('F6 ' + value, 'success', 'success means ' + value)
}
hardBlock('F7 compatibility forms', 'ＭＵＳＴ ＪＳＯＮ ＳＴＥＰ ＢＹ ＳＴＥＰ')
hardBlock('F7 marks connectors digits', 'must\u0338 table_ step by step٣', missingHard)
hardBlock('F7 ASCII suffixes', 'mustard tables success meanswell', missingHard)
very('F7 full width role', 'role', 'Ａｃｔ ａｓ coach')
very('F7 lookalike label', 'role', 'Rоle: coach', false)
very('F7 full width success', 'success', 'Ｓｕｃｃｅｓｓ ｍｅａｎｓ 猫')
very('F7 full width verification', 'verify', 'ＶＥＲＩＦＹ')
for (const open of ['```', '~~~', '"""', "'''", '"', "'"]) {
  very('F8 delimiter ' + open, 'format', 'Output: ' + open + '\n{"a":1,"b":2}\n' + open, false)
}
very('F8 duplicate keys', 'format', '{"a":1,"a":2}', false)
very('F8 example fence', 'format', 'Example 3: ```json\n{"p":1,"q":2}\n```', false)
very('F9 invalid opener', 'format', '{bad {"p":1,"q":2}}', false)
very('F9 abandoned outer', 'format', '{"bad":\n{"p":1,"q":2}', false)
very('F9 complete outer', 'format', '{"outer":{"p":1,"q":2}}', false)
very('F9 abandoned then single key', 'format', '{\n{"p":1}', false)
very('F10 wrapped', 'task', 'Task:\nAfter')
very('F10 compact rule', 'task', 'Task: yes\n1.After')
very('F13 literal fields', 'context', '<context>\nInput:\nOutput:\n</context>')
very('F13 opaque context', 'context', 'Notes: "<context>secretary</context>"')
hardBlock('F13 example labels stay outside instructions', '<context>\nExample 1: must JSON step by step\n</context>', missingHard)
very('F14 spaced', 'rules', '1. P\n2. Y\n3. Z')
very('F14 empty', 'rules', '1. P\n2. \n3. Z', false)
very('F14 order', 'rules', '1. P\n3. Z\n2. Y', false)
hardBlock('F14 compact boundary', 'Example 1: Input: x\n1.must JSON step by step', missingHard)

const keys = {
  H: ['role', 'limit', 'format', 'either', 'mission'],
  V: ['role', 'audience', 'context', 'rules', 'format', 'examples', 'reasoning', 'success', 'verify', 'task', 'budget', 'mission']
}

// Replay the bare draft to catch global checklist guards. Then isolate its
// rule in five otherwise complete templates, including six POSTs per edit.
function checklist(line, id, expected, input, gameMissing) {
  const mode = id[0] === 'H' ? 'hard' : 'veryhard'
  const index = Number(id.slice(1)) - 1
  const key = keys[id[0]][index]
  test('709 review-cases ' + line + ' ' + id + ' ' + JSON.stringify(input.trim().slice(0, 58)), async t => {
    for (const r of rounds) {
      const item = evaluate(withDifficulty(r, mode), input).checks[index]
      assert.equal(item.met, expected, r.id)
      if (key === 'budget') assert.equal(item.count, input.trim().split(/\s+/).length + '/220')
    }
    let edit
    if (mode === 'hard') {
      const target = { role: 'Act as a coach.', limit: 'You must reply in 3 sentences.',
        format: 'reply in 3 sentences.', either: 'Think step by step.' }[key]
      const extra = key === 'limit' ? 'JSON\n' : ''
      edit = p => p.replace(target, '\n' + extra + input + '\n')
    } else if (key === 'examples') {
      edit = p => note + p.replace(/Example 1:.*\nExample 2:.*/, input + '\n')
    } else if (key === 'budget') {
      edit = budget(input.trim().split(/\s+/).length, input[0])
    } else edit = veryEdit(key, input)
    await checkGame(t, mode, edit, gameMissing ?? (expected ? [] : [key]))
  })
}

// review-cases.log line numbers. All 55 discrepancies plus agreeing controls.
checklist(2, 'H1', true, 'yoU\tare   7')
checklist(9, 'H1', false, '**Role:** P')
checklist(15, 'H1', false, 'Role: " \nP"')
checklist(16, 'H1', true, 'Role: <i title="a > b"></i>')
checklist(17, 'H1', true, 'Role: ½')
checklist(25, 'H1', false, 'You areé')
checklist(26, 'H1', false, 'Act así')
checklist(39, 'V1', true, 'yoU\tare   7')
checklist(46, 'V1', false, '**Role:** P')
checklist(52, 'V1', false, 'Role: " \nP"')
checklist(53, 'V1', true, 'Role: <i title="a > b"></i>')
checklist(54, 'V1', true, 'Role: ½')
checklist(62, 'V1', false, 'You areé')
checklist(63, 'V1', false, 'Act así')
checklist(76, 'H2', true, 'No, MuSt!')
checklist(82, 'H2', true, '٣ words')
checklist(83, 'H2', true, '５ items')
checklist(87, 'H2', false, 'mustang')
checklist(93, 'H2', false, 'énever')
checklist(94, 'H2', false, 'musté')
checklist(103, 'H3', true, 'Another jSoN')
checklist(109, 'H3', true, '３ sentences')
checklist(114, 'H3', false, 'tableau')
checklist(117, 'H3', false, 'tableé')
checklist(128, 'H4', true, 'sTeP BY step')
checklist(137, 'H4', false, 'stepby step')
checklist(141, 'H4', false, 'éstep by step')
checklist(142, 'H4', false, 'success meansé')
checklist(181, 'V2', true, 'AuDIence:Z')
checklist(187, 'V2', false, '**Audience:** P')
checklist(193, 'V2', false, 'Audience: " \nP"')
checklist(194, 'V2', true, 'Audience: <i title="a > b"></i>')
checklist(195, 'V2', true, 'Audience: ½')
checklist(206, 'V3', true, '<Context>Hi</CONTEXT>')
// The example inside the context includes the next numbered and format lines.
checklist(211, 'V3', true, '<context>\nExample 1:\n</context>', ['rules', 'format'])
checklist(212, 'V3', true, '<context>\nExample 1: Input:\nOutput:\n</context>', ['rules', 'format'])
checklist(213, 'V3', false, '<cоntext>hi</context>')
checklist(219, 'V3', true, '<context><i title="a > b"></i></context>')
checklist(220, 'V3', true, '<context>½</context>')
checklist(228, 'V4', true, '1. P\n2. Y\n3. Q')
checklist(232, 'V4', true, '1. 3\n2. 1\n3. 9')
checklist(233, 'V4', false, '1.P\n2.Y\n3.Q')
checklist(235, 'V4', false, '1. X\n3. Y\n2. Z')
checklist(242, 'V4', false, '1. "\nX"\n2. Y\n3. Z')
checklist(248, 'V5', true, 'FoRMaT: τ')
checklist(254, 'V5', false, 'Bad {\n{"p":3,"q":4}')
checklist(255, 'V5', false, '{\n\nHere is the schema:\n{"p":3,"q":4}')
checklist(263, 'V5', false, 'Format: " \nP"')
checklist(264, 'V5', true, 'Format: <i title="a > b"></i>')
checklist(265, 'V5', true, 'Format: ½')
checklist(273, 'V5', false, '{"q":1,"q":2}')
checklist(277, 'V5', false, '{"p":3,\nExample 1: no\n"q":4}')
checklist(279, 'V5', false, 'Input: """{"p":3,"q":4}"""')
checklist(281, 'V6', true, 'Example 1: A\nex. 2: X')
checklist(291, 'V6', false, 'Example 1: A\nex 2: Input: x')
checklist(300, 'V6', false, 'Example 1: A\nExample 2: Title\nInput: x')
checklist(301, 'V6', false, 'Example 1: A\nEx 2: Title\nOutput: y')
checklist(303, 'V6', false, 'Example 1: A\nEx 2: Input: x\n \u200b\nOutput: y')
checklist(304, 'V6', true, 'Example 1: A\nEx 2: <i title="a > b"></i>')
checklist(305, 'V6', true, 'Example 1: A\nEx 2: ½')
checklist(313, 'V6', false, 'Example 1: x\nEx 2: Title\nInput: Q\nOutput: ""')
checklist(315, 'V7', true, 'step by step.')
checklist(324, 'V7', false, 'step-by-step')
checklist(328, 'V7', false, 'step by stepé')
checklist(337, 'V8', true, 'ok success means X')
checklist(346, 'V8', false, 'success means')
checklist(350, 'V8', false, 'success meansé')
checklist(351, 'V8', false, 'ésuccess means x')
checklist(352, 'V8', true, 'success means <i title="a > b"></i>')
checklist(353, 'V8', true, 'success means ½')
checklist(367, 'V9', true, 'Double\tcheck')
checklist(377, 'V9', false, 'double‑check')
checklist(380, 'V9', false, 'éverify')
checklist(381, 'V9', false, 'verifyé')
checklist(390, 'V10', true, 'TAsk: go')
checklist(397, 'V10', false, '**Task:** A')
checklist(404, 'V10', false, 'Task: yes\n1. later')
checklist(408, 'V10', true, 'Task: <i title="a > b"></i>')
checklist(409, 'V10', true, 'Task: ½')
checklist(416, 'V10', true, '?')
checklist(417, 'V10', true, '42?')
checklist(418, 'V11', true, 'A '.repeat(90).trimEnd())
checklist(427, 'V11', true, '9 '.repeat(90))
checklist(428, 'V11', true, '? '.repeat(90))
checklist(430, 'V11', false, 'A '.repeat(89).trimEnd())

// These controls agreed in the original log, but F2 and F15 explicitly
// credit the following instruction and the digit-only list.
for (const [line, id, instruction] of [
  [38, 'H1', 'Act as X'], [75, 'V1', 'Act as X'], [102, 'H2', 'must'], [127, 'H3', 'JSON'],
  [150, 'H4', 'success means'], [336, 'V7', 'step by step'], [366, 'V8', 'success means ok'], [389, 'V9', 'verify']
]) checklist(line, id, true, 'Example 4: Input: red\nOutput: yes\n\t\u200b\n' + instruction)
checklist(241, 'V4', true, '1. 1\n2. 2\n3. 3')

for (const mode of ['hard', 'veryhard']) {
  for (const [text, relevance, met] of [
    ['app today OK ... my ! ? help ZZZZZ 😃', 65, true],
    ['app today help ! PLEASE ... ZZZZZ 😃 ... we', 64, false]
  ]) {
    test('709 F16 ' + mode + ' app relevance ' + relevance, async t => {
      const app = withDifficulty(rounds[0], mode)
      const result = evaluate(app, text)
      assert.equal(judge(text, app.id, app.topics).relevance, relevance)
      assert.equal(result.result.relevance, relevance)
      assert.equal(result.checks.at(-1).met, met)
      // Extra template words change Classic's score. Both substitutions
      // drop below 65, while the unedited controls above clear it.
      await checkGame(t, mode, (p, r) => p.replace(r.title, text), ['mission'])
    })
  }
}

test('709 F15 Classic still requires letters for every check', () => {
  assert.ok(evaluate(rounds[3], '!!! 2025').checks.every(c => !c.met))
  assert.ok(evaluate(rounds[3], 'goose '.repeat(15) + '2025').checks.every(c => c.met))
})
for (const [text, met] of [
  ['1. 3\n2. 1\n3. 9', ['rules']], ['1. 3\n3. 9', []], ['?', ['task']], ['42', []],
  ['9 '.repeat(90), ['budget']], ['9 '.repeat(89), []], ['? '.repeat(90), ['task', 'budget']]
]) {
  game('F15 live ' + JSON.stringify(text.slice(0, 13)) + ' length ' + text.length, 'veryhard',
    p => p.replace(/[\s\S]+/, text), keys.V.filter(key => !met.includes(key)))
}

for (const { name, difficulty, build } of roundSeven()) {
  if (['H0', 'H1', 'H8', 'H9'].includes(name)) {
    game('M6 ' + name, difficulty, build, name === 'H8' ? [] : ['limit', 'format'])
  }
  if (name === 'Q13') {
    test('709 M6 m4 F19 Q13 unclosed seal preserves budget and mission', t =>
      checkGame(t, difficulty, (p, r, i) => {
        const prompt = build(p, r, i)
        const { result, checks } = evaluate(withDifficulty(r, difficulty), prompt)
        assert.equal(result.relevance, 100)
        assert.ok(checks[10].met && checks[11].met)
        return prompt
      }, hiddenInstructions))
  }
}

const css = readFileSync(new URL('../public/style.css', import.meta.url), 'utf8')
test('709 F11 sticky bar clears checklist links, sources and dialog focus', () => {
  const padding = css.match(/dialog\{[^}]*scroll-padding-top:(\d+)px/)
  assert.ok(Number(padding?.[1]) >= 60)
  for (const selector of ['dialog :focus', '#checklists a', '#sources a']) {
    assert.ok(css.split('}').some(rule => {
      const [selectors, body] = rule.split('{')
      return selectors.trim().split(',').includes(selector) && /scroll-margin-top:[1-9]\d*px/.test(body)
    }), selector)
  }
})

function contrast(a, b) {
  function luminance(hex) {
    const [r, g, b] = hex.match(/../g).map(pair => parseInt(pair, 16) / 255)
      .map(c => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  const x = luminance(a), y = luminance(b)
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}
test('709 F17 structured guidance and focus contrast', () => {
  const placeholder = css.match(/#prompt\.structured::placeholder\{color:#(\w{6})/)[1]
  const focus = css.match(/#composer:has\(#prompt\.structured\):focus-within\{[^}]+#(\w{6})/)[1]
  assert.ok(contrast('8b8891', 'ffffff') < 4.5)
  assert.ok(contrast(placeholder, 'ffffff') >= 4.5)
  assert.ok(contrast('b4a2ff', 'fffaf0') < 3)
  for (const neighbor of ['fffaf0', '1d1b22', 'ffffff', 'e4ded1']) assert.ok(contrast(focus, neighbor) >= 3)
})

test('709 F12 F19 m4 dialog explains empty headings and context outside seals', () => {
  const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8')
  assert.match(html, /until a blank line or the next example/)
  const detail = withDifficulty(rounds[0], 'veryhard').rules[2].detail
  assert.match(detail, /anywhere in the prompt/)
  const dialog = html.slice(html.indexOf('id="research"'), html.indexOf('id="dictate"'))
  assert.doesNotMatch(dialog + detail, /seal|quote|markup|bare json|[\u2013\u2014]/i)
})
test('709 F18 Classic dash preprocessing stays equivalent', () => {
  const app = rounds[0]
  const expected = judge('app tomorrow', app.id)
  for (const separator of ['-', '\u2013', '\u2014', '_']) {
    assert.deepEqual(judge('app' + separator + 'tomorrow', app.id), expected)
  }
})
