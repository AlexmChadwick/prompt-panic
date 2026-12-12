import { judge } from './judge.js'
import { words } from './rules.js'

export const difficulties = { classic: 'Classic', hard: 'Hard', veryhard: 'Very Hard' }

function requirement(label, sourceKey, check) {
  return { label, sourceKey, check }
}

const role = requirement('Give me a job (“You are…”)', 'openai',
  s => /\b(?:you are|act as|as an?)\s+\p{L}/iu.test(s))
const constraint = requirement('Set a limit or say “must”', 'google',
  s => /\b(?:must|never|do not|\d+\s+(?:word|sentence|bullet|item|minute|character|line|paragraph|step)s?)\b/i.test(s))
const format = requirement('Pick a format like JSON or 3 sentences', 'google',
  s => /\b(?:json|table|(?:bullet(?:ed)?|numbered)[ -]list|\d+\s+sentences?)\b/i.test(s))
const reasoning = requirement('Think step by step', 'kojima',
  s => /\b(?:step[ -]by[ -]step|think through|reason|show your reasoning)\b/i.test(s))
const success = requirement('Say “Success means…”', 'overview',
  s => /\b(?:success means\b|done when\b|criteria\s*:|a good answer\b)[ \t]*\S/i.test(s))
const hard = [
  role, constraint, format,
  requirement('Step by step or “success means…”', 'survey', s => reasoning.check(s) || success.check(s))
]

function context(s) {
  // Demonstrations have their own check. They are not the mission brief.
  const brief = s.replace(/<example>[\s\S]*?<\/example>/gi, '')
  const named = brief.match(/<context>([\s\S]*?)<\/context>/)?.[1].trim()
  if (named) return named
  for (const match of brief.matchAll(/<([a-zA-Z][\w:.-]*)>([\s\S]*?)<\/\1>|(```|"""|''')([\s\S]*?)\3/g)) {
    const content = (match[2] ?? match[4]).trim()
    if (content) return content
  }
  return ''
}

function numbered(s) {
  let next = 1
  for (const line of s.split(/\r?\n/)) {
    const item = line.match(/^\s*(\d+)[.)]\s+\S/)
    if (Number(item?.[1]) === next) next++
    if (next > 3) return true
  }
  return false
}

function schema(s) {
  if (/^[ \t]*format:[ \t]*\S/im.test(s)) return true
  // Parse complete object literals, including nested fields and quoted braces.
  for (const match of s.matchAll(/\{\s*"/g)) {
    let depth = 0
    let quoted = false
    for (let i = match.index; i < s.length; i++) {
      if (quoted && s[i] === '\\') i++
      else if (s[i] === '"') quoted = !quoted
      else if (!quoted && s[i] === '{') depth++
      else if (!quoted && s[i] === '}' && --depth === 0) {
        try {
          if (Object.keys(JSON.parse(s.slice(match.index, i + 1))).length >= 2) return true
        } catch {}
        break
      }
    }
  }
  return false
}

function examples(s) {
  const blocks = [...s.matchAll(/<example>([\s\S]*?)<\/example>/gi)]
  if (blocks.filter(m => m[1].trim()).length >= 2) return true
  const labels = new Set()
  for (const part of s.split(/\bexample\s+(?=\d+\b)/i).slice(1)) {
    const label = part.match(/^(\d+)\b[\s:.)-]*[^\s:.)-]/)
    if (label) labels.add(label[1])
  }
  return labels.size >= 2
}

const lastLine = s => s.trim().split('\n').at(-1).trim()
const { count, target } = words(220)
const veryHard = [
  role,
  requirement('Name the crowd (“Audience:”)', 'bsharat',
    s => /\b(?:audience:[ \t]*\S|(?:my readers are|for an? audience of)[ \t]+\S)/i.test(s) ||
      /\bfor (?:an?|my) (?:\w+ ){0,4}(?:readers?|audience)\b(?! of\b)/i.test(s)),
  requirement('Fence in <context>', 'openai', s => Boolean(context(s))),
  requirement('List 3 rules on lines 1. 2. 3.', 'google', numbered),
  requirement('Specify “Format:” or JSON with 2 keys', 'google', schema),
  requirement('Give Example 1 and Example 2', 'brown', examples),
  reasoning, success,
  requirement('Demand a double-check', 'madaan',
    s => /\b(?:before you finish|double[ -]check|verify|check your answer)\b/i.test(s)),
  requirement('End with a “Task:” line or question', 'anthropic',
    s => /^(?:task:\s*\S|\S.*\?$)/i.test(lastLine(s))),
  {
    ...requirement('Spend 90 to 220 words', 'google', s => {
      const n = count(s)
      return n >= 90 && n <= target
    }),
    count, target
  }
]

export function judgePrompt(round, text) {
  const task = round.difficulty === 'veryhard' ? context(text) + '\n' + lastLine(text) : text
  return judge(task.trim(), round.id, round.topics)
}

export function withDifficulty(round, difficulty = 'classic') {
  if (!round || difficulty === 'classic') return round
  if (difficulty !== 'hard' && difficulty !== 'veryhard') throw new Error('Unknown difficulty')
  const very = difficulty === 'veryhard'
  const mission = { ...round, difficulty, limit: very ? 2000 : 700, bonus: very ? 15 : 5 }
  mission.rules = [
    ...(very ? veryHard : hard),
    requirement('Remember the mission', 'anthropic', s => judgePrompt(mission, s).relevance >= 65)
  ]
  mission.placeholder = very ? 'You are…\nAudience: …\n<context>…</context>' : 'Act as a wildly overqualified…'
  mission.voiceTip = 'Say “new line” between instructions. Type the punctuation after.'
  mission.hint = very
    ? 'Wrap the brief in <context> and </context>. Try “Format: headline, then pitch”. Finish with “Task:” and the mission. Yes, this is still one question.'
    : 'Try “Act as a coach. Think step by step. Reply in 3 sentences.” Add the mission. My mind reader is on lunch.'
  if (round.id === 'loading') mission.hint += ' Tell the bar to hit 100%. It won’t take a hint.'
  return mission
}
