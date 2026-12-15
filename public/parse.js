import { words } from './rules.js'

const reasoning = /\b(?:step[ -]by[ -]step|think through|reason|show your reasoning)\b/i
const success = /\b(?:success means\b|done when\b|criteria *:|a good answer\b)/i
const verify = /\b(?:before you finish|double[ -]check|verify|check your answer|self[ -]check)\b/i
const readers = /\bfor (?:an?|my) (?:\w+ ){0,4}(?:readers?|audience)\b(?! of\b)/i
const request = /^(?:please|kindly|(?:can|could|would) you|write|return|reply|respond|provide|explain|summarize|give me|you must|do not|make|keep)\b/i
const reserved = /^(?:role|audience|rules?|constraints?|format|schema|json|reasoning|success|criteria|verify|verification|notes?|task|request|input|output|examples?\d*)$/i
const heading = /^([\p{L}\p{N} -]+):/u
const numbered = /^(\d+)[.)](?: |$)/
const demonstration = /^ *ex(?:ample|\.)? +(\d+)\b(?: *[:.)-])?/i
const field = /^ *(input|output) *:/i
const { count } = words(220)

// Fold lookalikes only for syntax comparisons. Keep the player's words for the judge.
const latin = { а:'a', α:'a', в:'b', β:'b', с:'c', е:'e', ε:'e', н:'h', η:'h', і:'i', ι:'i',
  ј:'j', к:'k', κ:'k', м:'m', μ:'m', ν:'v', о:'o', ο:'o', р:'p', ρ:'p', ѕ:'s', т:'t', τ:'t',
  у:'y', υ:'y', х:'x', χ:'x', ζ:'z' }
function headingText(line) {
  return line.normalize('NFKC').replace(/\p{Cf}/gu, '').replaceAll('**', '  ').replaceAll('Ν', 'N').toLowerCase()
    .replace(/[\p{Script=Cyrillic}\p{Script=Greek}]/gu, c => latin[c] ?? c)
}

function plainText(value) {
  return value.replace(/<example\b[^>]*>[\s\S]*?<\/example>/gi, ' ')
    .replace(/<\/?[a-z][^>]*>|\p{Cf}|```(?:json\b)?|"""|'''/giu, '').trim()
}

function isVisible(value) {
  return /[\p{L}\p{N}]/u.test(plainText(value))
}

function hasRole(text) {
  if (/\b(?:you are|act as)\s+\p{L}/iu.test(text)) return true
  const clauses = text.matchAll(/(?:^|[.!?\n]) *(?:role *: *)?as an?\s+(\p{L}[^:,.!?\n]*)/giu)
  for (const clause of clauses) {
    let phrase = clause[1].trim()
    const end = clause.index + clause[0].length
    // Resolve one wrapped noun before classifying a modifier such as JSON.
    if (text[end] === '\n' && /\b(?:bullet(?:ed)?|numbered|ordered|unordered|json|markdown|xml|csv|column)$/i.test(phrase)) {
      phrase += ' ' + text.slice(end + 1).split(/[:,!.?\n]/, 1)[0]
    }
    const noun = phrase.trim().replace(/(?: +(?:please|kindly|thanks))+$/i, '').split(/[ -]/).at(-1)
    if (!/^(?:list|table|json|xml|csv|markdown|paragraph|sentence|bullet|format|object|items?)$/i.test(noun)) return true
  }
  return false
}

function hasObject(text) {
  let depth = 0
  let start = 0
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (!depth) {
      if (c === '{') {
        start = i
        depth = 1
      }
    } else if (quoted && c === '\\') i++
    else if (c === '"') quoted = !quoted
    else if (!quoted && c === '{') depth++
    else if (!quoted && c === '}' && --depth === 0) {
      try {
        if (Object.keys(JSON.parse(text.slice(start, i + 1))).length >= 2) return true
      } catch {}
    }
  }
  return false
}

// Paired blocks are opaque to line grammar, including any internal line breaks.
function* lines(text) {
  const tokens = /<([a-z][\w:.-]*)(?: [^>\n]*)?>([\s\S]*?)<\/\1>|(```|"""|''')([\s\S]*?)\3|\n|$/gi
  let start = 0
  let cursor = 0
  let outside = ''
  let blocks = []
  for (const token of text.matchAll(tokens)) {
    const [raw, tag, body, quote, quoted] = token
    outside += text.slice(cursor, token.index)
    cursor = token.index + raw.length
    if (tag || quote) {
      const content = quote === '```' ? quoted.replace(/^json *\n/i, '') : body ?? quoted
      blocks.push({ tag: tag?.toLowerCase(), content: content.trim(), start: token.index - start })
      // Preserve offsets so an inline Output label can split the original values.
      outside += ' '.repeat(raw.length)
      continue
    }
    const line = text.slice(start, token.index)
    const final = !raw && !line.includes('\n')
    const alone = blocks.length === 1 && !outside.trim() ? blocks[0] : null
    yield { line, outside, syntax: headingText(outside), blocks, alone, final }
    start = cursor
    outside = ''
    blocks = []
  }
}

function addValue(example, row, start = 0) {
  const label = row.syntax.slice(start).match(field)
  if (label) {
    example.key = label[1]
    start += label[0].length
  }
  const split = example.key === 'input' && row.outside.slice(start).match(/\boutput *:/i)
  if (split) {
    example.input ||= isVisible(row.line.slice(start, start + split.index))
    example.key = 'output'
    start += split.index + split[0].length
  }
  const value = row.line.slice(start).trim()
  example[example.key ?? 'body'] ||= isVisible(value)
  example.pending = example.key === 'input' || (example.key === 'output' && (!value || value.endsWith(':')))
}

function complete(example) {
  const { input, output, body } = example
  return input === undefined && output === undefined ? body : (input ?? true) && (output ?? true)
}

// Assign each line and its blocks to a section before choosing any scored fields.
function* sections(text, inContext = false) {
  let example
  let blank = false
  let schema = false
  for (const row of lines(text)) {
    const { line, outside, syntax, alone } = row
    const afterBlank = blank
    blank = !line.trim()
    if (blank) {
      yield example?.pending ? { ...row, example } : row
      continue
    }

    const think = reasoning.test(syntax)
    const criterion = syntax.match(success)
    const check = verify.test(syntax)
    const demo = !example?.pending && syntax.match(demonstration)
    if (demo) example = { label: demo[1] }
    // Input owns continuations through Output. A reasoning or self-check line
    // cannot supply an empty output, but a genuine field may contain a request.
    const pending = example?.pending && (example.key === 'input' || !(think || criterion || check))
    if (demo || field.test(syntax) || pending) {
      example ??= {}
      addValue(example, row, demo ? demo[0].length : 0)
      schema = false
      yield { ...row, example }
      continue
    }

    const title = syntax.match(heading)
    const section = title?.[1].trim()
    const item = syntax.match(numbered)
    const directive = title || item || think || criterion || check
    const question = !directive && outside.endsWith('?') && !outside.startsWith('<')
    const independent = alone && (alone.tag || afterBlank)
    // Context prose resumes after a labelled value or a completed field pair.
    const boundary = inContext ? example?.body : directive || question || request.test(outside) || independent
    if (boundary || example?.key === 'output') example = null
    if (example) {
      addValue(example, row)
      yield { ...row, example }
      continue
    }

    // An introduced schema owns its fence. Only independent blocks compete for context.
    let owner = 'instruction'
    if (alone) {
      if (schema && !alone.tag) owner = 'schema'
      else if (!reserved.test(alone.tag)) owner = 'context'
    }
    schema = !row.blocks.length && section !== 'notes' && /^(?:format|schema) *:[ .]*$|\bjson *:$/.test(syntax)
    const start = (title ?? item)?.[0].length ?? 0
    const value = line.slice(start).trim()
    yield { ...row, owner, section, value, item, think, criterion, check, question, start }
  }
}

// A new labelled section after a sentence is outside the task, even on the same line.
function finalTask({ line, syntax, start, blocks }) {
  let end = blocks.find(block => block.tag === 'example')?.start ?? line.length
  for (const boundary of syntax.matchAll(/[.!?] /g)) {
    const next = boundary.index + 2
    if (next >= end) break
    const rest = syntax.slice(next)
    if (heading.test(rest) || demonstration.test(rest) || numbered.test(rest)) {
      end = next
      break
    }
  }
  const task = plainText(line.slice(start, end))
  return isVisible(task) ? task : ''
}

function contextText(content) {
  const kept = []
  for (const row of sections(content, true)) {
    if (!row.example) kept.push(row.line)
  }
  return plainText(kept.join('\n'))
}

export function parsePrompt(text) {
  const prompt = {
    text, words: count(text), context: null, task: '', rules: false,
    audience: false, format: false, reasoning: false, success: false, verify: false
  }
  const instructions = []
  const examples = new Set()
  let xmlExamples = 0
  let sequence = 0

  for (const row of sections(text)) {
    const { line, outside, blocks, alone, owner, example, section, item, value, think, criterion, check } = row
    const number = item && isVisible(value) ? Number(item[1]) : 0
    sequence = number === 1 || number === sequence + 1 ? number : 0
    if (sequence === 3) prompt.rules = true
    if (example) {
      examples.add(example)
      continue
    }
    if (!line || section === 'notes') continue

    if (owner === 'context') {
      const { tag } = alone
      const content = contextText(alone.content)
      const preferred = tag === 'context' && prompt.context?.tag !== 'context'
      if (isVisible(content) && (!prompt.context || preferred)) prompt.context = { tag, content }
    } else if (owner === 'schema') {
      prompt.format ||= hasObject(alone.content)
    }
    for (const block of blocks) {
      if (block.tag !== 'example') continue
      const sample = {}
      for (const row of lines(block.content)) addValue(sample, row)
      if (complete(sample)) xmlExamples++
    }
    if (row.final && (section === 'task' || row.question)) prompt.task = finalTask(row)
    instructions.push(outside.trim())
    prompt.format ||= section === 'format' && !value.startsWith('{') && isVisible(value)
    const audience = outside.match(/\b(?:my readers are|for an? audience of) +(.+)/i)
    prompt.audience ||= (section === 'audience' && isVisible(value)) || readers.test(outside) || !!audience && isVisible(audience[1])
    prompt.reasoning ||= think
    prompt.success ||= !!criterion && isVisible(line.slice(criterion.index + criterion[0].length))
    prompt.verify ||= check
  }

  prompt.instructions = instructions.join('\n')
  prompt.role = hasRole(headingText(prompt.instructions))
  prompt.format ||= hasObject(prompt.instructions)
  const labels = new Set([...examples].filter(complete).map(e => e.label))
  prompt.examples = xmlExamples >= 2 || (labels.has('1') && labels.has('2'))
  return prompt
}
