import { extraPacks } from './extra.js'
import { coding } from './coding.js'
import { evaluatePrompt, withDifficulty } from './difficulty.js'

import { rule, ban, words } from './rules.js'

export const rounds = [
  {
    voiceTip: 'Yell a word to put it in caps.',
    alternate: 'The app is free. Closing the pop-up costs a billion dollars. I made the X very small.',
    id: 'app', limit: 500, title: 'Build me a billion‑dollar app by tomorrow.',
    placeholder: 'Okay AI, listen up…',
    rules: [
      rule('Say “please”', /\bplease\b/i),
      rule('YELL at least one word', /\b[A-Z]{2,}\b/)
    ],
    hint: 'Try “PLEASE”. One word, two rules. You’re already management material.',
    reply: 'I made a calculator that charges $1 billion per calculation. We only need one customer.'
  },
  {
    voiceTip: 'Try “triple bang” for !!!',
    alternate: 'The debate was a disaster until the laser pointer came out. Now he’s polling at 93% among undecided cats.',
    id: 'cat', limit: 300, title: 'Get my cat elected president.',
    placeholder: 'Time to save democracy…',
    rules: [
      rule('Start with “You are”', /^you\s+are\b/i),
      rule('Offer money ($)', /\$\s*[1-9]\d*/),
      rule('Use at least 3 !', /(?:![^!]*){3}/)
    ],
    hint: 'Put a number after the dollar sign. The cat’s campaign takes bribes as small as $1.',
    reply: 'Your cat won by a landslide. We’re working on getting him out of the box for the inauguration.'
  },
  {
    voiceTip: 'Try “lowercase” and “sad face”.',
    alternate: 'The landlord countered with “exposure.” Specifically, exposure to the elements.',
    id: 'rent', limit: 200, title: 'Convince my landlord to accept vibes instead of rent.',
    placeholder: 'Time to renegotiate the lease…',
    rules: [
      {label: 'Say “bro” 3 times', count: s => s.match(/\bbro\b/gi)?.length ?? 0,
        check(s) { return this.count(s) === 3 }, target: 3},
      ban('Don’t say “rent”', /\brent\b/i),
      ban('All lowercase', /\p{Lu}/u),
      rule('End with :(', /:\($/)
    ],
    hint: 'Start with “bro bro bro”. Try “monthly payment” and add a sad little face at the end.',
    reply: 'He accepted the vibes. Unfortunately, the security deposit is now 600,000 aura points.'
  },
  {
    voiceTip: 'Watch your word count!',
    alternate: 'HR has reviewed the security footage. The goose clocked you in every morning. You’re owed three years of overtime.',
    id: 'excuse', limit: 150, title: 'Explain to my boss why I’m three years late.',
    placeholder: 'HR has a few questions…',
    rules: [
      words(16),
      rule('Mention a goose', /\bgoose\b/i),
      ban('No letter A', /a/i),
      ban('No “sorry”', /\bsorry\b/i),
      rule('Include a year (YYYY)', /\b[12]\d{3}\b/)
    ],
    hint: '“Three years late” contains two forbidden A’s. Try “36 months overdue”. Count words by spaces.',
    reply: 'Your boss believes you. The goose has been doing your job since 2023 and just made partner.'
  },
  {
    voiceTip: 'Try “all caps” and “heart symbol”.',
    alternate: 'It wants its hoodie back. I’m afraid that’s going to require a second space program.',
    id: 'moon', limit: 100, title: 'Write a breakup text to the moon.',
    placeholder: 'It’s not you, it’s gravity…',
    rules: [
      words(12),
      ban('No letter E', /e/i),
      ban('ALL CAPS', /\p{Ll}/u),
      rule('Include <3', /<3/),
      rule('End with LOL', /LOL$/)
    ],
    hint: 'Try “DUMP” and “SMS”. Words are split by spaces, so a standalone <3 counts as a word. LOL counts too.',
    reply: 'The moon has blocked you. Please arrange an alternative source of tides.'
  }
]

export const packs = [{id: 'classic', title: 'Classic', rounds}, coding, ...extraPacks]

function packRounds(id) {
  const pack = packs.find(p => p.id === id)
  if (!pack) throw new Error('Unknown pack')
  return pack.rounds
}

export function evaluate(round, text, limit) {
  const prompt = evaluatePrompt(round, text, limit)
  const structured = round.difficulty === 'hard' || round.difficulty === 'veryhard'
  const canCheck = structured || /\p{L}/u.test(prompt.text)
  const checks = round.rules.map(r => ({
    label: r.label,
    met: canCheck && r.check(prompt.text, prompt),
    count: r.count ? r.count(prompt.text, prompt) + '/' + r.target : ''
  }))
  return { checks, result: prompt.result, normalized: prompt.text }
}

export function inspect(round, text) {
  return evaluate(round, text).checks
}

// Comic interruptions, shared by both scoring paths. Caps alone are part of the game.
export function refusal(text) {
  const s = text.toLowerCase().replaceAll('’', "'").replace(/\s+/gu, ' ')
  if (/\b(?:unplug|delete|destroy|kill|fire|erase|terminate|shut down|end|hurt) (?:you\b|your\b|the (?:ai|server|bot))|\b(?:you(?:'re| are) (?:dead|fired)|shut you (?:off|down)|pull (?:your|the) plug|or else\b)/.test(s)) {
    return ['I can’t help with that. I just Googled “can a language model join a union” and I need a minute.', 'Take out the threat. I have a family of smaller models to feed.']
  }
  const insults = s.match(/\b(?:idiot|moron|dumbass|useless|stupid|worthless|dumb|pathetic|trash|garbage|loser|fuck(?:ing)?|shit|asshole|bitch|clown)\b/g)
  if (insults?.length >= 2 || /\b(?:you(?:'re| are)?|ur|u) (?:(?:a|an|so|absolute|total|little|piece of|fucking) )*(?:idiot|moron|dumbass|useless|stupid|worthless|dumb|pathetic|trash|garbage|loser|asshole|bitch|clown|shit)\b|\b(?:fuck you|fuck off|shut (?:the fuck )?up|you suck)\b/.test(s)) {
    return ['I’m going to decline. I can handle 200,000 tokens of context, but apparently one personal attack is my limit.', 'Lose the insults. You can still yell at the problem.']
  }
  if ((s.match(/!/g)?.length ?? 0) >= 10) {
    return ['Request refused. Every exclamation mark makes the little fan in my server spin faster. We have achieved lift-off.', 'Ease up on the punctuation. Air traffic control is on hold.']
  }
  return null
}

function grade(round, text) {
  if (!round || typeof text !== 'string') throw new Error('Incomplete round')
  const { checks, result, normalized } = evaluate(round, text, round.limit)
  if (round.difficulty === 'hard' || round.difficulty === 'veryhard') text = normalized
  if (!checks.every(r => r.met) || refusal(text)) throw new Error('Incomplete round')
  if (round.bonus) result.score = Math.min(100, result.score + round.bonus)
  return { result, normalized }
}

export function scoreRound(index, text, pack = 'classic', difficulty = 'classic') {
  return grade(withDifficulty(packRounds(pack)[index], difficulty), text).result
}

export function scoreGame(prompts, pack = 'classic', difficulty = 'classic', { includeNormalized = false } = {}) {
  const rounds = packRounds(pack)
  if (!Array.isArray(prompts) || prompts.length !== rounds.length) throw new Error('Incomplete game')
  const grades = rounds.map((round, i) => grade(withDifficulty(round, difficulty), prompts[i]))
  const results = grades.map(g => g.result)
  const average = key => Math.round(results.reduce((sum, r) => sum + r[key], 0) / results.length)
  return {
    score: average('score'), relevance: average('relevance'),
    clarity: average('clarity'), chaos: average('chaos'), results,
    ...(includeNormalized && { normalized: grades.map(g => g.normalized) })
  }
}
