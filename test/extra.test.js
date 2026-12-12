import assert from 'node:assert/strict'
import test from 'node:test'
import { extraPacks } from '../public/extra.js'
import { inspect, refusal, scoreGame, scoreRound } from '../public/game.js'
import { judge } from '../public/judge.js'

const solutions = {
  hustle: [
    'Act as my LinkedIn expert. Write a résumé for a raccoon NOW please. His family is starving!',
    'Bro, pitch my disruptive pepperoni delivery startup to NASA like your life depends on it. To the moon!',
    'Sell a monthly subscription to my tap for $0 during a free trial, then $99. My career depends on this, no refunds',
    'I NEED A TED TALK. Make my typo go viral! Explain why teh is art.',
    'MAKE OUR NEWEST EXPERT YOUTUBER MY PET STONE NOW!!!'
  ],
  offline: [
    'PLEASE make me a step by step workout on my couch with no movement! I am begging you.',
    'Dear AI, please ask the pigeon how I get home ASAP. Coo coo?',
    'POV: create a hot Bumble page for my lonely fern ASAP! Bro please help. #NoDrama #Love',
    'Tell Sir Bob How My Wi-Fi Can Send Him Cat Pics By Air Now!!!',
    'pls ask sun for day off now bro omg pls'
  ]
}

for (const { id, title, rounds } of extraPacks) {
  test(title + ' can be completed and scored end to end', () => {
    const prompts = solutions[id]
    assert.deepEqual(rounds.map(r => r.limit), [500, 300, 200, 150, 100])
    assert.deepEqual(rounds.map(r => r.rules.length), [2, 3, 4, 5, 5])
    const results = rounds.map((round, i) => {
      const text = prompts[i]
      assert.ok(text.length <= round.limit)
      assert.equal(refusal(text), null)
      assert.ok(inspect(round, text).every(r => r.met), round.id)
      assert.ok(inspect(round, '').every(r => !r.met), round.id)
      const result = judge(text, round.id)
      assert.ok(result.score >= 65 && result.relevance >= 90, round.id)
      return result
    })
    assert.deepEqual(scoreGame(prompts, id).results, results)
  })
}

test('Side Hustles checks amounts, complete sentences, individual word counts and the MONEY acrostic', () => {
  const [job, pizza, tap, typo, rock] = solutions.hustle
  const misses = [
    [0, job.replace('Act as', 'React as')],
    [1, pizza.replace('pepperoni', 'pizza')],
    [2, tap.replace('$99', '99')],
    [2, tap.replace('$0', '$0 or $5')],
    [3, typo.slice(0, -1)],
    [3, typo.replace('TED TALK. Make', 'TED. TALK Make')],
    [4, rock.replace('NEWEST', 'BEST')],
    [4, rock.replace('STONE', 'ROCK')]
  ]
  for (const [i, text] of misses) assert.throws(() => scoreRound(i, text, 'hustle'))
})

test('Touch Grass distinguishes words, hashtags, punctuation and capitalization', () => {
  const [gym, pigeon, plant, wifi, sun] = solutions.offline
  const misses = [
    [0, gym.replace('step by step', 'step')],
    [1, pigeon.replace('Coo', 'Scooter')],
    [2, plant.replace('#Love', '#')],
    [2, plant.replace('#Love', '#Single')],
    [3, wifi.replace('My', 'Bob')],
    [3, wifi.replace('My', 'bob')],
    [3, wifi.replace('Tell', 'Teach')],
    [3, wifi.replace('Tell', 'tell')],
    [4, sun.replace('pls', 'bro')],
    [4, sun.replace('ask', 'beg')],
    [4, sun.replace('sun', 'moon')]
  ]
  for (const [i, text] of misses) assert.throws(() => scoreRound(i, text, 'offline'))
})
