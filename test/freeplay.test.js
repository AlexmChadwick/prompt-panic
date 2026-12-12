import assert from 'node:assert/strict'
import test from 'node:test'
import { createDeck, questions, categories, bonuses, scoreQuestion } from '../public/freeplay.js'
import { packs, refusal, scoreGame } from '../public/game.js'
import { judge } from '../public/judge.js'

test('300 original requests have distinct punchlines and recognizable topics', () => {
  assert.equal(questions.length, 300)
  const titles = new Set(packs.flatMap(p => p.rounds.map(r => r.title.toLowerCase())))
  const replies = new Set()
  for (const q of questions) {
    assert.ok(!titles.has(q.title.toLowerCase()), q.title)
    titles.add(q.title.toLowerCase())
    assert.ok(!replies.has(q.reply) && q.reply.trim().length, q.id)
    replies.add(q.reply)
    assert.equal(refusal(q.title), null, q.id)
    assert.ok(judge(q.title, q.id, q.topics).relevance >= 90, q.id)
    assert.ok(judge('Please do this for me now as fast as you can', q.id, q.topics).relevance < 65, q.id)
  }
})

test('every topic and the mixed deck shuffle without repetition, then loop indefinitely', () => {
  for (const category of Object.keys(categories)) {
    const deck = createDeck()
    const count = category === 'all' ? 300 : 50
    const seen = new Set()
    let previousBonus
    for (let i = 0; i < count; i++) {
      deck.draw(category)
      const round = deck.round
      if (category !== 'all') assert.equal(round.category, category)
      seen.add(round.id)
      assert.notEqual(previousBonus, round.rules[0])
      previousBonus = round.rules[0]
    }
    assert.equal(seen.size, count)
    const last = deck.round.id
    deck.draw()
    assert.notEqual(deck.round.id, last)
    assert.equal(deck.stats().answered, 0)
  }
})

test('mixed and single topic draws share progress and restore after reload', () => {
  let saved
  const storage = {getItem: () => saved, setItem: (_, value) => { saved = value }}
  const deck = createDeck(storage)
  const seen = new Set()
  for (const topic of ['office', 'all', 'wild', 'office', 'food', 'social', 'food']) {
    deck.draw(topic)
    assert.ok(!seen.has(deck.round.id))
    seen.add(deck.round.id)
  }
  deck.record(91)
  deck.record(62)
  assert.doesNotMatch(saved, /prompt|reply|title/i)
  const next = createDeck(storage)
  assert.equal(next.round.id, deck.round.id)
  assert.equal(next.round.rules[0], deck.round.rules[0])
  assert.equal(next.category, 'food')
  assert.deepEqual(next.stats(), {answered:1, total:300, best:91})
  next.draw()
  assert.ok(!seen.has(next.round.id))
  next.record(0)
  assert.deepEqual(next.stats('food'), {answered:2, total:50, best:91})
})

test('the bonus is optional, scores cap at 100 and ranked packs reject Freeplay runs', () => {
  const q = questions[0]
  const round = {...q, rules:[bonuses[0]]}
  const plain = scoreQuestion(round, q.title)
  assert.equal(plain.score, judge(q.title, q.id, q.topics).score)
  const text = q.title + ' Trust me bro.'
  const result = scoreQuestion(round, text)
  assert.equal(result.score, Math.min(100,judge(text, q.id, q.topics).score + 5))
  assert.equal(result.bonus, 5)
  assert.throws(() => scoreGame(Array(5).fill(text), 'freeplay'))
})

test('Freeplay works even when storage is blocked or corrupt', () => {
  const deck = createDeck({getItem: () => '{junk', setItem() { throw new Error('Blocked') }})
  assert.ok(deck.round.title)
  deck.record(48)
  deck.draw()
  assert.equal(deck.stats().best, 48)
})
