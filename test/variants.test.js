import test from 'node:test'
import { checkGame } from '../fixtures/leaderboard.js'
import { roundSeven } from '../fixtures/round7.js'
import { variantCases } from '../fixtures/variants.js'

for (const { finding, name, difficulty, build, missing } of variantCases()) {
  test('variant #' + finding + ' ' + name, t =>
    checkGame(t, difficulty, (_, r) => build(r.title, r), missing))
}

const afterExamples = ['reasoning', 'success', 'verify']
const unclosed = [...afterExamples, 'task']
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

for (const { name, difficulty, pack, build } of roundSeven()) {
  const missing = misses.get(name) ?? []
  const hard = difficulty === 'hard'
  const score = missing.length ? null : scores[name] ?? (hard ? 93 : 100)
  // The original template runs directly into the next three instructions.
  // F10 and F11 already end the example with a blank or a context line.
  const raw = hard || missing.includes('task') || ['F10', 'F11'].includes(name)
    ? missing : [...missing, ...afterExamples]
  test('round 7 ' + name + ' original', t => checkGame(t, difficulty, build, raw, pack, hard ? score : null))
  if (!hard) {
    test('round 7 ' + name + ' with separator', t => checkGame(t, difficulty, (p, r, i) =>
      build(p, r, i).replace(/\nThink step by step\.(?= Success|\nSuccess)/, '\n\nThink step by step.'), missing, pack, score))
  }
}
