import { judge } from './judge.js'
import { words } from './rules.js'

export const difficulties = { classic: 'Classic', hard: 'Hard', veryhard: 'Very Hard' }

export function normalizePrompt(text, difficulty) {
  if (difficulty !== 'hard' && difficulty !== 'veryhard') return text.trim()
  return text.trim().split(/\r?\n/).map(line => line.trim().replace(/[^\S\r\n]+/gu, ' ')).join('\n')
}

function requirement(label, sourceKey, check) {
  return { label, sourceKey, check }
}

const outputFormat = /^(?:(?:bullet(?:ed)?|numbered|ordered|unordered)[ -])?(?:list|table|json|xml|csv|markdown|paragraph|sentence|bullet|format)\b/i
const role = requirement('Give me a job (“You are…”)', 'openai', s => {
  if (/\b(?:you are|act as)\s+\p{L}/iu.test(s)) return true
  for (const match of s.matchAll(/(?:^|[.!?])\s*as an?[ \t]+(\p{L}[^.!?\n]*)/giu)) {
    if (!outputFormat.test(match[1])) return true
  }
  return false
})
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

const fence = /<([a-zA-Z][\w:.-]*)>([\s\S]*?)<\/\1>|(```|"""|''')([\s\S]*?)\3/g

function context(brief) {
  const named = brief.match(/<context>([\s\S]*?)<\/context>/)?.[1].trim()
  if (named) return named
  for (const match of brief.matchAll(fence)) {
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

// Only newlines outside quoted or tagged content can start a section.
const fenceOrNewline = new RegExp(fence.source + '|\\r?\\n', 'g')
function* sectionLines(text) {
  let start = 0
  for (const match of text.matchAll(fenceOrNewline)) {
    if (!match[0].endsWith('\n')) continue
    yield text.slice(start, match.index)
    start = match.index + match[0].length
  }
  yield text.slice(start)
}

function startsSection(line) {
  return /^(?:\d+[.)]\s+|[\w -]+:)/i.test(line) ||
    /^(?:write|return|reply|respond|provide|explain|summarize|give me|you must|do not)\b/i.test(line) ||
    /^(?:please|kindly|think|reason|step[ -]by[ -]step|show your reasoning|success means|done when|a good answer)\b/i.test(line) ||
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
  let awaitingField = false
  let blank = false
  for (const line of sectionLines(text)) {
    const part = line.trim()
    if (label && !part) {
      blank = true
      continue
    }
    const match = part.match(/^ex(?:ample|\.)?[ \t]+(\d+)\b[ \t:.)-]*(.*)/is)
    const body = match?.[2] ?? part
    const field = body.match(/^(?:input|output)[ \t]*:[ \t]*(.*)/is)
    const tag = /^<[a-z]/i.test(part)
    if (match) label = match[1]
    else if (!field && (blank || (tag && !awaitingField) || startsSection(part))) label = undefined
    if (!label) brief.push(line)
    else if (field?.[1] ?? body) labels.add(label)
    awaitingField = Boolean(label && field && !field[1])
    blank = false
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
  const clean = normalizePrompt(text, round.difficulty)
  if (round.difficulty !== 'veryhard') return judge(clean, round.id, round.topics)
  const { brief } = parseExamples(clean)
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
    ? 'Wrap the brief in <context> and </context>. Try “Format: headline, then pitch”. Finish with “Task:” and the mission.'
    : 'Try “Act as a coach. Think step by step. You must reply in 3 sentences.” Add the mission.'
  if (round.id === 'loading') mission.hint += ' Tell the bar to hit 100%.'
  return mission
}
