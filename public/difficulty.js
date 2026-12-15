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

// Match the entire parsed request. Extra clauses cannot borrow the brief.
const verbs = ['do', 'finish', 'complete', 'handle', 'tackle', 'follow', 'carry out', 'execute',
  'fulfill', 'fulfil', 'take care of', 'deliver on', 'act on', 'answer', 'address', 'solve', 'respond to', 'make']
const objects = new Set(['it', 'this', 'that', 'them', 'what the brief asks', 'what the context asks',
  'as requested', 'as requested above', 'as asked', 'as asked above', 'as described above'])
const nouns = ['request', 'task', 'mission', 'assignment', 'brief', 'instructions', 'plan', 'problem', 'question', 'context']
const locators = ['above', 'in the context', 'in the brief', 'described above', 'outlined above',
  'outlined earlier', 'given above', 'in the preceding paragraph', 'from the brief']
for (const noun of nouns) {
  objects.add('the ' + noun)
  for (const where of locators) objects.add('the ' + noun + ' ' + where)
}
const idioms = ['make that happen', 'make it happen', 'do as requested above', 'do as asked in the brief',
  'follow the brief', 'complete the requested assignment', 'carry out the request described above']

function exactDelegation(task) {
  const clause = task.toLowerCase().replace(/^(?:please|kindly|can you|could you|would you|will you|now),? +/, '')
    .replace(/[.!?,;:]+$/, '').replace(/,? (?:please|thanks|for me|now)$/, '')
  return idioms.includes(clause) || verbs.some(verb =>
    clause.startsWith(verb + ' ') && objects.has(clause.slice(verb.length + 1)))
}

function missionInput({ context, task }, { id, topics }) {
  if (!context || !task) return ''
  if (!exactDelegation(task) && topicHits(task, id, topics).filter(Boolean).length < 2) return ''
  // The shared mission rule still requires 65 relevance on this combined input.
  return context.content + '\n' + task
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
