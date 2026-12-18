import { judge } from './judge.js'
import { keyword, parsePrompt } from './parse.js'
import { words } from './rules.js'

export const difficulties = { classic: 'Classic', hard: 'Hard', veryhard: 'Very Hard' }

export function normalizePrompt(text, difficulty, limit = Infinity) {
  const structured = difficulty === 'hard' || difficulty === 'veryhard'
  if (structured) text = text.replace(/\r\n?/g, '\n')
  // Match textarea length before removing padding.
  if (text.length > limit) throw new Error('Incomplete round')
  if (!structured) return text.trim()
  return text.normalize('NFKC')
    .replace(/[\u0085\u2028\u2029]/g, '\n')
    .replace(/[\p{Default_Ignorable_Code_Point}\p{Cf}]/gu, '')
    .split('\n')
    .map(line => line.replace(/[\s\u2800]+/gu, ' ').trim())
    .join('\n').trim()
}

function requirement(label, sourceKey, test) {
  return { label, detail: label, sourceKey, test }
}

const role = requirement('Start a line with “you are”, “act as” or “role:” and add text on that line. Write all labels without a space before the colon.', 'openai', p => p.role)
const limitWords = keyword(/must|never|do not|\p{Nd}+ \p{L}[\p{L}\p{M}]*/u)
const formatWords = keyword(/json|table|(?:bulleted|numbered) list|\p{Nd}+ sentences?/u)
const hard = [
  role,
  requirement('Use “must”, “never”, “do not” or decimal digits, a space and a word, like “3 hours”.',
    'google', p => limitWords.test(p.instructions)),
  requirement('Use “json”, “table”, “bulleted list”, “numbered list” or decimal digits, a space and “sentence” or “sentences”.',
    'google', p => formatWords.test(p.instructions)),
  requirement('Use “step by step” or “success means”.', 'survey', p => p.reasoning || p.successPhrase)
]

const { count, target } = words(220)
const veryHard = [
  role,
  requirement('Start a line with “audience:” and add text on that line.', 'bsharat', p => p.audience),
  requirement('Put text between <context> and the next </context> anywhere in the prompt.', 'openai', p => p.context),
  requirement('Start lines with 1, 2, 3 (ASCII digits) in order. Follow each number with a dot or closing parenthesis, a space and text, like “1. Go” or “2) Stop”.',
    'google', p => p.rules),
  requirement('Outside examples, start a line with “format:” and text, or fence one JSON object with at least two distinct keys. Open with 3+ backticks and an optional label without backticks. Only an empty label or “json” counts after trimming, ignoring case. Close that fence with at least as many backticks as its opener, alone on a line. An unclosed fence runs to the end.',
    'google', p => p.format),
  requirement('Give examples 1 and 2. Start each with “Example N:”, “Ex N:” or “Ex. N:”, optionally after a list marker. With no “input:” or “output:” labels, put text on the heading line. With either label, give a filled “input:” followed by a filled “output:”. A field label starts the body or follows whitespace.',
    'brown', p => p.examples),
  requirement('Use “step by step”.', 'kojima', p => p.reasoning),
  requirement('Use “success means” followed by text on the same line.', 'overview', p => p.success),
  requirement('Use “double-check”, “double check”, “verify” or “check your answer”.', 'madaan', p => p.verify),
  requirement('End the last nonempty line outside examples with “?” or finish with a “task:” section containing text. The section ends at the next numbered step (ASCII digits) with text (a letter or decimal digit), example or line starting with <context>, “role:”, “audience:”, “format:”, “rules:”, “notes:”, “task:”, “success:” or “context:”.',
    'anthropic', p => p.task),
  {
    ...requirement('Use 90 to 220 words. Spaces and line breaks separate words.', 'google', p => p.words >= 90 && p.words <= target),
    count: (text, model) => model?.words ?? count(normalizePrompt(text, 'veryhard')), target
  }
]

export function evaluatePrompt(round, text, limit) {
  const structured = round.difficulty === 'hard' || round.difficulty === 'veryhard'
  const clean = normalizePrompt(text, round.difficulty, limit)
  const model = structured ? parsePrompt(clean) : { text: clean }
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
    requirement('Score at least 65 for mission relevance. Classic’s judge reads the whole normalized prompt. U+3164 is removed and U+2800 becomes a space.',
      'anthropic', p => p.result.relevance >= 65)
  ].map(({ test, ...rule }) => ({
    ...rule, check: (text, model = evaluatePrompt(mission, text)) => test(model)
  }))
  mission.placeholder = very ? 'role: …\naudience: …\n<context>…</context>' : 'act as a coach. think step by step. reply in 3 sentences.'
  mission.voiceTip = 'say “new line” between instructions. type the punctuation after.'
  mission.hint = very
    ? 'try “example 1: rain? pack boots.” add a second example. leave a blank line before ending with “task:” and your request.'
    : 'try “act as a coach. think step by step. reply in 3 sentences.” add your mission.'
  if (round.id === 'loading') mission.hint += ' tell the bar to hit 100%.'
  return mission
}
