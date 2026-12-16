import { judge } from './judge.js'
import { keyword, parsePrompt } from './parse.js'
import { words } from './rules.js'

export const difficulties = { classic: 'Classic', hard: 'Hard', veryhard: 'Very Hard' }

export function normalizePrompt(text, difficulty, limit = Infinity, invisibleValues) {
  const structured = difficulty === 'hard' || difficulty === 'veryhard'
  if (structured) text = text.replace(/\r\n?/g, '\n')
  // Match textarea length before removing padding.
  if (text.length > limit) throw new Error('Incomplete round')
  if (!structured) return text.trim()
  const lines = []
  for (const raw of text.split(/[\n\u0085\u2028\u2029]/)) {
    const line = raw.replace(/[\p{Default_Ignorable_Code_Point}\p{Cf}]/gu, '').trim().replace(/\s+/gu, ' ')
    if (!line && !lines.length) continue
    // An explicitly invisible field cannot borrow ordinary continuation text.
    // Keep this out of the prompt used by the judge, word meter and digest.
    if (invisibleValues && line.endsWith(':') && /[\p{Default_Ignorable_Code_Point}\p{Cf}]/u.test(raw.slice(raw.lastIndexOf(':') + 1))) {
      invisibleValues.add(lines.length)
    }
    lines.push(line)
  }
  return lines.join('\n').trimEnd()
}

function requirement(label, sourceKey, test, detail = label) {
  return { label, sourceKey, test, detail }
}

const role = requirement('“you are”, “act as” or “role:” + text', 'openai', p => p.role,
  'start a line with “you are”, “act as” or “role:” and add text.')
const limitWords = keyword(/must|never|do not|\p{Nd}+ (?:word|bullet|item|line|sentence|paragraph|step|character|minute)s?/u)
const formatWords = keyword(/json|table|(?:bulleted|numbered) list|\p{Nd}+ sentences?/u)
const hard = [
  role,
  requirement('“must”, “never”, “do not” or a number + unit', 'google',
    p => limitWords.test(p.instructions),
    'use “must”, “never”, “do not” or a number of words, bullets, items, lines, sentences, paragraphs, steps, characters or minutes.'),
  requirement('json, table, bulleted or numbered list, or a sentence count', 'google',
    p => formatWords.test(p.instructions),
    'mention json, a table, a bulleted or numbered list, or a number of sentences.'),
  requirement('“step by step” or “success means”', 'survey',
    p => p.reasoning || p.successPhrase)
]

const { count, target } = words(220)
const veryHard = [
  role,
  requirement('“audience:” + text', 'bsharat', p => p.audience, 'start a line with “audience:” and add text.'),
  requirement('<context>text</context>', 'openai', p => p.context, 'put text between <context> and </context> outside sealed values.'),
  requirement('1. 2. 3. in order, one per line', 'google', p => p.rules, 'start three lines with 1. 2. 3. in order and add text to each.'),
  requirement('“format:” + text or json with 2+ keys', 'google', p => p.format,
    'start a line with “format:” and text, or give a bare or fenced json object with 2+ distinct keys outside examples.'),
  requirement('example 1: and example 2:', 'brown', p => p.examples,
    'for each of “example 1:” and “example 2:”, add text on its line or fill in “input:” then “output:”.'),
  requirement('“step by step”', 'kojima', p => p.reasoning),
  requirement('“success means” + text', 'overview', p => p.success, 'use “success means” followed by text on the same line.'),
  requirement('“double-check”, “double check”, “verify” or “check your answer”', 'madaan', p => p.verify),
  requirement('end with “task:” + text or ?', 'anthropic', p => p.task,
    'end with a “task:” section with text on that line or below, or finish with a question mark.'),
  {
    ...requirement('90 to 220 words', 'google', p => p.words >= 90 && p.words <= target),
    count: (text, model) => model?.words ?? count(text), target
  }
]

export function evaluatePrompt(round, text, limit) {
  const structured = round.difficulty === 'hard' || round.difficulty === 'veryhard'
  const invisibleValues = structured ? new Set() : undefined
  const clean = normalizePrompt(text, round.difficulty, limit, invisibleValues)
  const model = structured ? parsePrompt(clean, invisibleValues) : { text: clean }
  model.result = judge(model.text, round.id, round.topics)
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
    requirement('mission 65+ · scored like classic', 'anthropic', p => p.result.relevance >= 65,
      'get at least 65 relevance. classic’s judge reads the whole prompt.')
  ].map(({ test, ...rule }) => ({
    ...rule, check: (text, model = evaluatePrompt(mission, text)) => test(model)
  }))
  mission.placeholder = very ? 'role: …\naudience: …\n<context>…</context>' : 'act as a coach. think step by step. reply in 3 sentences.'
  mission.voiceTip = 'say “new line” between instructions. type the punctuation after.'
  mission.hint = very
    ? 'try “example 1: rain? pack boots.” add a second example. end with “task:” and your request.'
    : 'try “act as a coach. think step by step. reply in 3 sentences.” add your mission.'
  if (round.id === 'loading') mission.hint += ' tell the bar to hit 100%.'
  return mission
}
