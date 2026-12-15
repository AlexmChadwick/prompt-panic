import { judge, topicHits } from './judge.js'
import { parsePrompt } from './parse.js'
import { words } from './rules.js'

export const difficulties = { classic: 'Classic', hard: 'Hard', veryhard: 'Very Hard' }

export function normalizePrompt(text, difficulty, limit = Infinity) {
  const structured = difficulty === 'hard' || difficulty === 'veryhard'
  if (structured) text = text.replace(/\r\n?/g, '\n')
  // Match textarea length before removing padding.
  if (text.length > limit) throw new Error('Incomplete round')
  if (!structured) return text.trim()
  // Preserve the presence of an explicitly supplied, invisible value. It
  // must fail visibility without turning the next row into its value.
  return text.replace(/(?<=[ \t])[\p{Default_Ignorable_Code_Point}\p{Cf}]+(?=[ \t]*$)/gmu, '\u2800')
    .replace(/[\p{Default_Ignorable_Code_Point}\p{Cf}]/gu, '').replace(/[\u0085\u2028\u2029]/g, '\n').trim().split('\n')
    .map(line => line.trim().replace(/[^\S\n]+/gu, ' ')).join('\n')
}

function requirement(label, sourceKey, test) {
  return { label, sourceKey, test }
}

const role = requirement('Give me a job (“You are…”)', 'openai', p => p.role)
const hard = [
  role,
  requirement('Set a limit or say “must”', 'google',
    p => /\b(?:must|never|do not|\d+\s+(?:word|bullet(?![ -]list\b)|item|minute|character|line|paragraph|step)s?)\b/i.test(p.instructions)),
  requirement('Pick a format like JSON or 3 sentences', 'google',
    p => /\b(?:json|table|(?:bullet(?:ed)?|numbered)[ -]list|\d+\s+sentences?)\b/i.test(p.instructions)),
  requirement('Step by step or “success means…”', 'survey', p => p.reasoning || p.success)
]

const { count, target } = words(220)
const veryHard = [
  role,
  requirement('Name the crowd (“Audience:”)', 'bsharat', p => p.audience),
  requirement('Fence in <context>', 'openai', p => Boolean(p.context)),
  requirement('List 3 rules on lines 1. 2. 3.', 'google', p => p.rules),
  requirement('Specify “Format:” or JSON with 2 keys', 'google', p => p.format),
  requirement('Give Example 1 and Example 2', 'brown', p => p.examples),
  requirement('Think step by step', 'kojima', p => p.reasoning),
  requirement('Say “Success means…”', 'overview', p => p.success),
  requirement('Demand a double-check', 'madaan', p => p.verify),
  requirement('End with a “Task:” line or question', 'anthropic', p => Boolean(p.task)),
  {
    ...requirement('Spend 90 to 220 words', 'google', p => p.words >= 90 && p.words <= target),
    count: (text, model) => model?.words ?? count(text), target
  }
]

// Delegation is a request with a direct object. A pronoun elsewhere in a
// sentence (including a second request about an earlier result) is incidental.
const pronoun = /^(?:it|them|this|that|these|those)(?: (?:now|please|too|for me|as requested|as described))*$/
const action = /^(?:carry out|take care of|follow|do|use|handle|fulfill?|execute|implement|complete|answer|perform|finish|tackle|address|solve|deliver|make|build|write|create|pitch|explain|summarize|turn|fix|help with) +/
const discard = /\b(?:forget|ignore|discard|disregard|drop|skip|dismiss|set aside) +/g
const briefNoun = /^(?:context|brief|text|instructions?|mission|assignment|task|request|plan|question|directions?|requirements?|prompt)\b/

function pointsToBrief(object) {
  const noun = object.replace(/^(?:all (?:of )?)?(?:(?:the|this|that|my|our|your) )?/, '')
  if (/^(?:above|following)(?:$|[.!?,;]| (?:please|now|for me|as |to |and ))/.test(noun)) return true
  // A short object that names where the work lives, such as "the problem in the context".
  if (!/\babout\b/.test(noun) && /^(?:\S+ ){0,4}?(?:in|from|within|described in|outlined in|given in|stated in|set out in) (?:the |this )?(?:above|context|brief|instructions?|text)\b/.test(noun)) return true
  return briefNoun.test(noun.replace(/^(?:(?:above|preceding|previous|given|requested|provided|following|entire|original) )+/, ''))
}

function delegates(task) {
  const request = task.split(/[.!?;\n]/, 1)[0].trim()
    .replace(/^(?:(?:can|could|would|will) you )?(?:(?:please|kindly|now)[, ]+)?/, '')
  const verb = request.match(action)
  if (!verb) return false
  const object = request.slice(verb[0].length).replace(/, *(?:please|thanks)$/, '')
  return pronoun.test(object) || pointsToBrief(object) || /^as (?:asked|requested|instructed|described|directed)\b/.test(object)
}

function discardsBrief(request) {
  for (const match of request.matchAll(discard)) {
    const object = request.slice(match.index + match[0].length)
    if (pointsToBrief(object) || /^(?:it|them|this|that|these|those)\b/.test(object)) return true
  }
  return false
}

function missionInput({ context, task }, { id, topics }) {
  if (!context || !task) return ''
  const request = task.toLowerCase()
  const combined = context.content + '\n' + task
  if (discardsBrief(request)) return judge(task, id, topics).relevance >= 65 ? combined : ''
  if (delegates(request)) return combined

  // Generic writing verbs also match the judge's communication topic.
  // Look for a concept in what the player asks us to write.
  const substance = request.replace(/\b(?:write|draft|compose|tell|say|send|inform|notify|context)\b/g, ' ')
  return topicHits(substance, id, topics).some(Boolean) ? combined : ''
}

export function evaluatePrompt(round, text, limit) {
  const clean = normalizePrompt(text, round.difficulty, limit)
  const structured = round.difficulty === 'hard' || round.difficulty === 'veryhard'
  const model = structured ? parsePrompt(clean) : { text: clean }
  const input = round.difficulty === 'veryhard' ? missionInput(model, round) : model.text
  model.result = judge(input, round.id, round.topics)
  return model
}

export function judgePrompt(round, text) {
  return evaluatePrompt(round, text).result
}

export function withDifficulty(round, difficulty = 'classic') {
  if (!round || difficulty === 'classic') return round
  if (difficulty !== 'hard' && difficulty !== 'veryhard') throw new Error('Unknown difficulty')
  const very = difficulty === 'veryhard'
  const mission = { ...round, difficulty, limit: very ? 2000 : 700, bonus: very ? 15 : 5 }
  mission.rules = [
    ...(very ? veryHard : hard),
    requirement('Remember the mission', 'anthropic', p => p.result.relevance >= 65)
  ].map(({ test, ...rule }) => ({
    ...rule, check: (text, model = evaluatePrompt(mission, text)) => test(model)
  }))
  mission.placeholder = very ? 'You are…\nAudience: …\n<context>…</context>' : 'Act as a wildly overqualified…'
  mission.voiceTip = 'Say “new line” between instructions. Type the punctuation after.'
  mission.hint = very
    ? 'Wrap the brief in <context> and </context>. Try “Format: headline, then pitch”. Finish with “Task:” and the mission.'
    : 'Try “Act as a coach. Think step by step. You must reply in 3 sentences.” Add the mission.'
  if (round.id === 'loading') mission.hint += ' Tell the bar to hit 100%.'
  return mission
}
