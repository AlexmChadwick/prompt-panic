import { judge } from './judge.js'
import { words } from './rules.js'

export const difficulties = { classic: 'Classic', hard: 'Hard', veryhard: 'Very Hard' }

function requirement(label, sourceKey, check) {
  return { label, sourceKey, check }
}

const role = requirement('Give me a job (“You are…”)', 'openai',
  s => /\b(?:you are|act as)\s+\p{L}/iu.test(s) || /(?:^|[.!?])[ \t]*as an?[ \t]+(?!table\b)\p{L}/imu.test(s))
const constraint = requirement('Set a limit or say “must”', 'google',
  s => /\b(?:must|never|do not|\d+\s+(?:word|bullet(?![ -]list\b)|item|minute|character|line|paragraph|step)s?)\b/i.test(s))
const format = requirement('Pick a format like JSON or 3 sentences', 'google',
  s => /\b(?:json|table|(?:bullet(?:ed)?|numbered)[ -]list|\d+\s+sentences?)\b/i.test(s))
const reasoning = requirement('Think step by step', 'kojima',
  s => /\b(?:step[ -]by[ -]step|think through|reason|show your reasoning)\b/i.test(s))
const success = requirement('Say “Success means…”', 'overview',
  s => /\b(?:success means\b|done when\b|criteria[ \t]*:|a good answer\b).*[\p{L}\p{N}]/iu.test(s))
const hard = [
  role, constraint, format,
  requirement('Step by step or “success means…”', 'survey', s => reasoning.check(s) || success.check(s))
]

function context(brief) {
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

function startsSection(line) {
  return !line || /^(?:\d+[.)]\s+|[\w -]+:|<[a-z])/i.test(line) ||
    /^(?:think\b|step[ -]by[ -]step|reason\b|show your reasoning|success means|done when|a good answer)/i.test(line) ||
    /^(?:before you finish|double[ -]check|verify\b|check your answer)/i.test(line)
}

function parseExamples(s) {
  let blocks = 0
  const text = s.replace(/<example>([\s\S]*?)<\/example>/gi, (_, body) => {
    if (body.trim()) blocks++
    return ' '
  })
  const brief = []
  const labels = new Set()
  let label
  // A labelled example runs to the next Example N, blank line, numbered rule,
  // section heading, opening tag or standalone reasoning, success or review instruction.
  for (const line of text.split(/\r?\n|(?=\bexample[ \t]+\d+\b)/i)) {
    const part = line.trim()
    const match = part.match(/^example[ \t]+(\d+)\b[ \t:.)-]*(.*)/i)
    if (match) label = match[1]
    else if (startsSection(part)) label = undefined
    if (!label) brief.push(line)
    else if (match?.[2] ?? part) labels.add(label)
  }
  return { brief: brief.join('\n'), enough: blocks >= 2 || (labels.has('1') && labels.has('2')) }
}

const lastLine = s => s.trim().split('\n').at(-1).trim()
const { count, target } = words(220)
const veryHard = [
  role,
  requirement('Name the crowd (“Audience:”)', 'bsharat',
    s => /\b(?:audience:[ \t]*\S|(?:my readers are|for an? audience of)[ \t]+\S)/i.test(s) ||
      /\bfor (?:an?|my) (?:\w+ ){0,4}(?:readers?|audience)\b(?! of\b)/i.test(s)),
  requirement('Fence in <context>', 'openai', s => Boolean(context(parseExamples(s).brief))),
  requirement('List 3 rules on lines 1. 2. 3.', 'google', numbered),
  requirement('Specify “Format:” or JSON with 2 keys', 'google', schema),
  requirement('Give Example 1 and Example 2', 'brown', s => parseExamples(s).enough),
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
  if (round.difficulty !== 'veryhard') return judge(text.trim(), round.id, round.topics)
  const { brief } = parseExamples(text)
  return judge((context(brief) + '\n' + lastLine(brief)).trim(), round.id, round.topics)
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
    : 'Try “Act as a coach. Think step by step. You must reply in 3 sentences.” Add the mission. My mind reader is on lunch.'
  if (round.id === 'loading') mission.hint += ' Tell the bar to hit 100%. It won’t take a hint.'
  return mission
}
