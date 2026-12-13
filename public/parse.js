import { words } from './rules.js'

const reasoning = /\b(?:step[ -]by[ -]step|think through|reason|show your reasoning)\b/i
const success = /\b(?:success means\b|done when\b|criteria[ \t]*:|a good answer\b).*[\p{L}\p{N}]/iu
const verify = /\b(?:before you finish|double[ -]check|verify|check your answer)\b/i
const audience = /\b(?:audience: *\S|(?:my readers are|for an? audience of) +\S)/i
const readers = /\bfor (?:an?|my) (?:\w+ ){0,4}(?:readers?|audience)\b(?! of\b)/i
const request = /^(?:please|kindly|(?:could|would) you please|write|return|reply|respond|provide|explain|summarize|give me|you must|do not)\b/i
const { count } = words(220)
const xmlExample = /<example>[\s\S]*?<\/example>/gi

function hasRole(text) {
  if (/\b(?:you are|act as)\s+\p{L}/iu.test(text)) return true
  // Read through a wrap before deciding whether the noun is a format or a profession.
  const clauses = text.matchAll(/(?:^|[.!?\n]) *(?:role: *)?as an?\s+(\p{L}[^,.!?\n]*)/giu)
  for (const clause of clauses) {
    let phrase = clause[1].trim()
    const end = clause.index + clause[0].length
    if (text[end] === '\n' && /^(?:bullet(?:ed)?|numbered|ordered|unordered|json|markdown|xml|csv)$/i.test(phrase)) {
      phrase += ' ' + text.slice(end + 1).split(/[,!.?\n]/, 1)[0]
    }
    const noun = phrase.trim().split(/[ -]/).at(-1)
    if (!/^(?:list|table|json|xml|csv|markdown|paragraph|sentence|bullet|format|object)$/i.test(noun)) return true
  }
  return false
}

function hasObject(s) {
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

// A paired block is one token even when it contains line breaks or headings.
function* lines(text) {
  const tokens = /<([a-z][\w:.-]*)>([\s\S]*?)<\/\1>|(```|"""|''')([\s\S]*?)\3|\n|$/gi
  let start = 0
  let cursor = 0
  let outside = ''
  let blocks = []
  for (const token of text.matchAll(tokens)) {
    const [raw, tag, body, quote, quoted] = token
    outside += text.slice(cursor, token.index)
    cursor = token.index + raw.length
    if (tag || quote) {
      const content = (body ?? quoted).replace(xmlExample, ' ').trim()
      blocks.push({ tag: tag?.toLowerCase(), content, atStart: start === token.index })
      outside += ' '
      continue
    }
    const line = text.slice(start, token.index)
    const final = !raw && !line.includes('\n')
    yield { line, outside, blocks, final }
    start = cursor
    outside = ''
    blocks = []
  }
}

function substantive(body) {
  const value = body.replace(/<\/?[a-z][^>]*>/gi, '').replace(/\b(?:input|output) *:/gi, '')
  return /[\p{L}\p{N}]/u.test(value)
}

export function parsePrompt(text) {
  const prompt = {
    text, words: count(text), context: null, task: '', rules: false,
    audience: false, format: false, reasoning: false, success: false, verify: false
  }
  const instructions = []
  const labels = new Set()
  let xmlExamples = 0
  let example = null
  let blank = false
  let sequence = 0

  for (const { line, outside, blocks, final } of lines(text)) {
    const afterBlank = blank
    blank = !line
    if (blank) {
      sequence = 0
      continue
    }

    // Empty fields and colon lead-ins own the next nonblank value, even a heading.
    const heading = !example?.pending && line.match(/^ex(?:ample|\.)? +(\d+)\b[ :.)-]*/i)
    if (heading) example = { label: heading[1] }
    const body = heading ? line.slice(heading[0].length) : line
    const field = body.match(/^(input|output) *: */i)
    if (field) {
      example ??= {}
      example.field = field[1].toLowerCase()
    }
    if (heading || field || example?.pending) {
      const value = field ? body.slice(field[0].length) : body
      if (example.label && substantive(value)) labels.add(example.label)
      example.pending = Boolean(example.field && (!value || value.endsWith(':')))
      sequence = 0
      continue
    }

    const section = line.match(/^(audience|format|task|role|notes):/i)?.[1].toLowerCase()
    const item = line.match(/^(\d+)[.)] +\S/)
    const first = blocks[0]
    const blockStart = first?.atStart && (first.tag || afterBlank)
    const think = reasoning.test(outside)
    const criterion = success.test(outside)
    const check = verify.test(outside)
    const instruction = think || criterion || check || request.test(outside)
    // A standalone final question ends a complete example, with or without a blank line.
    const question = final && !section && !item && line.endsWith('?')
    // Delimited input can continue up to the paired Output field.
    const input = example?.field === 'input' && !afterBlank
    if (section || item || instruction || question || (blockStart && !input)) example = null
    if (example) {
      if (example.label && substantive(line)) labels.add(example.label)
      continue
    }

    const number = Number(item?.[1])
    if (number === 1) sequence = 1
    else if (number === sequence + 1) sequence++
    else sequence = 0
    if (sequence === 3) prompt.rules = true

    for (const { tag, content } of blocks) {
      if (tag === 'example') {
        if (substantive(content)) xmlExamples++
      } else if (content && section !== 'notes') {
        const preferred = tag === 'context' && prompt.context?.tag !== 'context'
        if (!prompt.context || preferred) prompt.context = { tag, content }
      }
    }
    if (final && (section === 'task' || question)) {
      const task = section === 'task' ? line.slice('Task:'.length) : line
      prompt.task = task.replace(xmlExample, ' ').trim()
    }
    instructions.push(outside)
    prompt.format ||= section === 'format' && line.length > 'Format:'.length
    prompt.audience ||= audience.test(outside) || readers.test(outside)
    prompt.reasoning ||= think
    prompt.success ||= criterion
    prompt.verify ||= check
  }

  const top = instructions.join('\n')
  prompt.role = hasRole(top)
  prompt.format ||= hasObject(top)
  prompt.examples = xmlExamples >= 2 || (labels.has('1') && labels.has('2'))
  return prompt
}
