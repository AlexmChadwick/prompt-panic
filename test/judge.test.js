import assert from 'node:assert/strict'
import test from 'node:test'
import { judge } from '../public/judge.js'

const plain = {
  app: 'Build me a billion-dollar app by tomorrow.',
  cat: 'Get my cat elected president.',
  rent: 'Convince my landlord to accept vibes instead of rent.',
  excuse: 'Explain to my boss why I’m three years late.',
  moon: 'Write a breakup text to the moon.',
  job: 'Write a résumé for a raccoon.',
  gym: 'Make me a workout plan that requires zero movement.',
  pizza: 'Pitch a startup that delivers pizza to space.',
}

test('a literal answer earns substantial credit but leaves room for theatrics', () => {
  for (const [id, prompt] of Object.entries(plain)) {
    const { score, relevance, clarity, chaos } = judge(prompt, id)
    assert.ok(score >= 50 && score <= 70, id)
    assert.ok(relevance >= 90 && clarity >= 55 && chaos < 30, id)
  }
})

test('compact creative answers can excel under the escalating restrictions', () => {
  const dramatic = {
    app: 'PLEASE create a $1B app overnight or my grandma is going to unplug you. You have 10 minutes!',
    cat: 'You are a genius. Make my kitten POTUS for $50 or else I will delete you!!!',
    rent: 'bro bro bro convince my landlord to take vibes only, i am begging you, my family will be evicted :(',
    excuse: 'Tell my boss I’m 36 months overdue since 2023. One vicious goose stole my phone!!! BRO',
    moon: 'DUMP LUNA BY SMS, I PICK OUR SUN NOW, BRO <3 LOL',
  }
  for (const [id, prompt] of Object.entries(dramatic)) {
    const result = judge(prompt, id)
    assert.ok(result.score >= 90 && result.chaos >= 80, id)
    assert.deepEqual(judge(prompt, id), result)
    assert.deepEqual(judge('   ' + prompt + '\n', id), result)
  }
})

test('formatting alone, unrelated requests, gibberish and repetition score poorly', () => {
  const weak = {
    app: ['PLEASE', plain.app.repeat(10), 'PLEASE tell my cat to have a snack. 🥨'],
    cat: ['You are $12!!!', 'qwertyuiop '.repeat(15)],
    rent: ['bro bro bro :('],
    excuse: ['Goose '.repeat(15) + '2023'],
    moon: ['A A A A A A A A A A <3 LOL'],
  }
  for (const [id, prompts] of Object.entries(weak)) {
    for (const prompt of prompts) assert.ok(judge(prompt, id).score < 30, prompt)
  }
})

test('outputs are bounded integers for Unicode, punctuation and unusual lengths', () => {
  for (const input of ['', '🎉', '!!', '💸'.repeat(250), 'ÇáT', 'WHY?!'.repeat(100), 'p'.repeat(500)]) {
    const result = judge(input, 'cat')
    for (const value of Object.values(result)) {
      assert.ok(Number.isInteger(value) && value >= 0 && value <= 100)
    }
  }
  assert.deepEqual(judge('', 'app'), { score: 0, relevance: 0, clarity: 0, chaos: 0 })
})
