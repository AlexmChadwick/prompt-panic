import test from 'node:test'
import { checkGame } from '../fixtures/leaderboard.js'

function game(name, edit, missing = []) {
  test('732 ' + name, t => checkGame(t, 'veryhard', edit, missing, 'classic', missing.length ? null : 100))
}

for (const line of ['٢) ٣', '१२. 猫', '๔. x']) {
  game('F1 Task continues after ' + line, p => p + '\n' + line)
}
for (const line of ['2) ٣', '12. 猫', '4. x']) {
  game('F1 Task ends at ' + line, p => p + '\n' + line, ['task'])
}
game('F1 Task ends at ２) ٣ after NFKC', p => p + '\n２) ٣', ['task'])

const block = body => ['```json', body, '```'].join('\n')
const format = (first, second) => p => p.replace(/Format:.*/, block(first) + '\n' + block(second))
const valid = '{"a":1,"b":2}'
for (const body of ['{}', '[1,2]', '{"x":1}', 'bad']) {
  game('F4 valid block before ' + body, format(valid, body))
  game('F4 valid block after ' + body, format(body, valid))
}
game('F4 neither block qualifies', format('{}', '[1,2]'), ['format'])
