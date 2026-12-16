import test from 'node:test'
import { checkGame } from '../fixtures/leaderboard.js'
import { hiddenInstructions } from '../fixtures/prompts.js'
import { roundSeven } from '../fixtures/round7.js'
import { variantCases } from '../fixtures/variants.js'

for (const { finding, name, difficulty, build, missing } of variantCases()) {
  test('variant #' + finding + ' ' + name, t =>
    checkGame(t, difficulty, (_, r) => build(r.title, r), missing))
}

const unclosed = [...hiddenInstructions, 'task']
const misses = new Map()
function expect(ids, checks) {
  for (const id of ids.split(' ')) misses.set(id, checks)
}

expect('Q9 Q10 Q11 Q12 Q13', ['context', 'rules', 'format', 'examples', ...unclosed])
expect('H0 H1 H2 H3 H4 H5 H6 H7 H9 Y0 Y1 Y2 Y3 Y5', ['limit', 'format'])
expect('F0 F1 F3 F4 F10 F11 F12 X55 X82 X83 X84 X85 X86 X87 X88 X89', ['examples'])
expect('D0 D1 D2 D3 D4 D5 D6 D7 D8 D9 D10 D11', ['examples'])
expect('F13 X61 X62', unclosed)
expect('J0 J1 J2 J3 J4 J5 J6 J7 J8 J9 J10 J11 J18 J19 J20 J21 J22 J23', ['role'])

const scores = { J12: 92, J16: 92, X92: 94, X93: 94, V7: 98, V9: 98, V11: 98 }

// These originals leave a field example or an empty heading open before
// the instructions. The separator closes it in the second run.
const openExamples = new Set([
  'F0', 'F1', 'F2', 'F4', 'F5', 'F6', 'F7', 'F8', 'F9', 'F12', 'F14', 'F15',
  'D0', 'D1', 'D2', 'D3', 'D4', 'D5', 'D6', 'D7', 'D8', 'D9', 'D10', 'D11',
  'X51', 'X52', 'X53', 'X54', 'X55', 'X56', 'X57', 'X58', 'X59', 'X60', 'X63',
  'X82', 'X83', 'X84', 'X85', 'X86', 'X87', 'X88', 'X89'
])

for (const { name, difficulty, pack, build } of roundSeven()) {
  const missing = misses.get(name) ?? []
  const hard = difficulty === 'hard'
  const score = missing.length ? null : scores[name] ?? (hard ? 93 : 100)
  const raw = openExamples.has(name) ? [...missing, ...hiddenInstructions] : missing
  test('round 7 ' + name + ' original', t => checkGame(t, difficulty, build, raw, pack, raw.length ? null : score))
  if (!hard) {
    test('round 7 ' + name + ' with separator', t => checkGame(t, difficulty, (p, r, i) =>
      build(p, r, i).replace(/\nThink step by step\.(?= Success|\nSuccess)/, '\n\nThink step by step.'), missing, pack, score))
  }
}
