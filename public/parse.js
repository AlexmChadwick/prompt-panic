import { words } from './rules.js'

const { count } = words(220)
const reasoning = /\b(?:step[ -]by[ -]step|think through|reason|show your reasoning)\b/i
const criterion = /\b(?:success means\b|done when\b|criteria *:|a good answer\b) *:? */i
const verify = /\b(?:before you finish|double[ \u2010-]?check|verify|check your answer|self[ \u2010-]?check|make sure)\b/i
const readers = /\bfor (?:an?|my) (?:\w+ ){0,4}(?:readers?|audience)\b(?! of\b)/i
const imperatives = new Set([
  'use', 'avoid', 'answer', 'limit', 'be', 'tell', 'write', 'return', 'reply', 'respond', 'provide',
  'explain', 'summarize', 'give', 'make', 'keep', 'think', 'include', 'create', 'build', 'get', 'convince',
  'describe', 'list', 'show', 'follow', 'set', 'stay', 'help', 'act', 'choose', 'stick', 'select', 'format',
  'prefer', 'speak', 'say', 'present', 'adopt', 'maintain', 'add', 'omit', 'exclude', 'restrict', 'focus',
  'start', 'end', 'begin', 'finish', 'complete', 'do', 'draft', 'compose', 'ask', 'output', 'count',
  'generate', 'translate', 'solve', 'consider', 'read', 'apply', 'address', 'outline', 'send', 'design'
])
function isDirective(text) {
  const verb = text.match(/^[a-z]+/i)?.[0].toLowerCase()
  return imperatives.has(verb) || /^(?:just|please|kindly|(?:can|could|would|will) you|you (?:must|should|are)|never|must)\b/i.test(text)
}
const selfCheck = /^(?:before you finish|double[ \u2010-]?check|self[ \u2010-]?check|verify|check|make sure|ensure|confirm|review|validate|did you|have you|are you sure|think step|reason step|success means|done when)\b/i
const polite = /^(?:(?:can|could|would|will) you +)?(?:(?:please|kindly)[, ]+)?/i
const inlineTag = /^(?:i|b|strong|em|span|u|code)$/i
const reserved = /^(?:role|audience|rules?|constraints?|format|schema|json|reasoning|success|criteria|verify|verification|notes?|task|request|input|output|checks?|system|instructions?|samples?|demos?|examples?\d*)(?:[._:-].*)?$/i
const demo = /^ex(?:ample|\.)? *#? *(\d+)\b(?: *[:.)-])? */i
const field = /^(input|output) *: */i
const heading = /^([\p{L}][\p{L}\p{M}\p{N} _-]*) *: */u
const contextName = /^(?:context|background|brief|situation|scenario|mission)$/i
const ruleSection = /^(?:rules?|constraints?)$/
const xmlSections = new Set('role audience rule rules constraint constraints format schema reasoning success criteria verify verification task'.split(' '))
const schemaLead = /^(?:(?:return|use|respond with|output) +(?:(?:the following|this|the|an?) +)?json(?: (?:schema|object|format))?(?: like this)?|json(?: schema| object)?|schema|format|the json should look like) *:?$/i

const latin = { а:'a', α:'a', в:'b', β:'b', с:'c', е:'e', ε:'e', н:'h', η:'h', і:'i', ι:'i',
  ј:'j', к:'k', κ:'k', м:'m', μ:'m', ν:'v', о:'o', ο:'o', р:'p', ρ:'p', ѕ:'s', т:'t', τ:'t',
  у:'y', υ:'y', х:'x', χ:'x', ζ:'z', Ν:'N' }
function fold(text) {
  return text.replace(/[\p{Script=Cyrillic}\p{Script=Greek}]/gu, c => latin[c] ?? latin[c.toLowerCase()] ?? c)
}

function visible(text) {
  return /[\p{L}\p{N}]/u.test(text.replace(/<\/?[a-z][^>]*>|[\p{Default_Ignorable_Code_Point}\p{Cf}\p{C}\p{Z}\p{P}\u2800]/giu, ''))
}

// Locate complete outer objects without treating braces inside strings as syntax.
function objectEnd(text, start) {
  let depth = 0
  let quoted = false
  for (let i = start; i < text.length; i++) {
    const c = text[i]
    if (quoted && c === '\\') i++
    else if (c === '"') quoted = !quoted
    else if (!quoted && c === '{') depth++
    else if (!quoted && c === '}' && --depth === 0) return i + 1
  }
  return -1
}

function hasObject(text) {
  try {
    const value = JSON.parse(text)
    return value !== null && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length >= 2
  } catch {
    return false
  }
}

// Block references survive normalization and slicing, including an inline field split.
const reference = /\ufffc(\d+)\ufffc/g
function expand(row, value, render = block => block.content) {
  return value.replace(reference, (_, index) => render(row.blocks[index]))
}

function rows(text, inContext = false) {
  const result = []
  const tokens = /<([\p{L}][\p{L}\d_:.-]*)(?: [^>\n]*)?>([\s\S]*?)<\/\1>|(```|"""|''')([\s\S]*?)\3|\{|\n|$/giu
  let cursor = 0
  let line = ''
  let blocks = []
  let previous
  let unfinished = false
  text = text.replace(/\r\n?|[\u0085\u2028\u2029]/g, '\n').replaceAll('\ufffc', '')
  for (let token; (token = tokens.exec(text));) {
    const [raw, tag, body, quote, quoted] = token
    line += text.slice(cursor, token.index)
    cursor = tokens.lastIndex
    const json = raw === '{'
    if (json) {
      const end = unfinished ? -1 : objectEnd(text, token.index)
      if (end < 0) {
        unfinished = true
        line += raw
        continue
      }
      cursor = tokens.lastIndex = end
    }
    if (tag || quote || json) {
      let content = json ? text.slice(token.index, cursor) : body ?? quoted
      if (quote === '```') content = content.replace(/^[^\n]*\n/, '')
      line += '\ufffc' + blocks.length + '\ufffc'
      blocks.push({ tag: tag && fold(tag.normalize('NFKC')).toLowerCase(), json,
        content: content.trim(), multiline: raw.includes('\n') || content.includes('\n') })
      continue
    }
    const clean = line.normalize('NFKC').replace(/[\p{Default_Ignorable_Code_Point}\p{Cf}]/gu, '')
      .replace(/\*\*|__/g, '').trim().replace(/\s+/gu, ' ')
    const row = classify(clean, blocks, previous, inContext)
    result.push(row)
    if (row.kind !== 'blank') previous = row
    if (!raw) break
    line = ''
    blocks = []
  }
  return result
}

const roleStart = /^(?:(?:please|kindly) +)?(?:as an?|you are|act as)\b/i
const roleFragment = /^(?:a|an|as|are|bullet(?:ed)?|numbered|ordered|unordered|json|markdown|xml|csv|table|list|column|point)$/i
function wrapsRole(text) {
  return roleStart.test(text) && !/[:;,.!?]/.test(text) && roleFragment.test(text.split(/[ -]/).at(-1))
}

function classify(line, blocks, previous, inContext) {
  const marker = line.match(/^(?:(?:[-*+•]|(\d+)[.)]|(#{1,6}))(?: +|$))+/)
  const text = line.slice(marker?.[0].length ?? 0)
  const syntax = fold(text)
  const row = { text, syntax, blocks, value: text, literal: line }
  if (!line || /^\u2800+$/.test(line)) return { ...row, kind: 'blank' }

  const label = syntax.match(demo)
  const start = label?.[0].length ?? 0
  const key = syntax.slice(start).match(field)
  if (label || key) {
    const value = text.slice(start + (key?.[0].length ?? 0))
    return { ...row, kind: label ? 'example' : 'field', label: label?.[1], field: key?.[1].toLowerCase(), value }
  }
  const title = syntax.match(heading) ?? syntax.match(/^\[([^\]]+)\] */)
  const name = title?.[1].trim().toLowerCase()
  const value = text.slice(title?.[0].length ?? 0)
  const intro = syntax.split('\ufffc', 1)[0].trim()
  // Preserve prose inside a brief and numbered rules like "1. Brief the team."
  const lead = inContext || marker?.[1] ? intro : intro.split(' ', 1)[0]
  if (!title && contextName.test(lead)) {
    return { ...row, kind: 'heading', section: lead.toLowerCase(), value: text.slice(lead.length).trim() }
  }
  if (schemaLead.test(intro) && (title || blocks.length || / json/i.test(syntax))) {
    return { ...row, kind: 'heading', section: name === 'format' ? name : 'schema',
      value: title ? value : text.slice(intro.length).trim() }
  }
  const role = roleStart.test(syntax) || previous?.wrapRole && !reserved.test(name)
  if (title && !role) return { ...row, kind: 'heading', section: name, value,
    wrapRole: name === 'role' && wrapsRole(value) }
  if (marker?.[2] && !role) return { ...row, kind: 'heading', section: syntax.toLowerCase(), value: '' }
  if (marker?.[1] && !role) return { ...row, kind: 'rule', number: Number(marker[1]) }
  if (text === '\ufffc0\ufffc') return { ...row, kind: 'block', block: blocks[0] }
  if (/^(?:success means|done when|a good answer)$/i.test(syntax)) return { ...row, kind: 'heading', section: 'success', value: '' }
  const question = syntax.includes('?') && !syntax.startsWith('<')
  const check = selfCheck.test(syntax.replace(polite, ''))
  const kind = check ? 'check' : question || isDirective(syntax) ? 'directive' : 'plain'
  return { ...row, kind, question, wrapRole: wrapsRole(syntax) }
}

function answered(row) {
  return row.kind === 'directive' && row.question && !isDirective(row.syntax) && /\? +\S/.test(row.value)
}

// Find dedicated outputs first. A new pair starts a different example.
function pairFields(list) {
  let output
  let input = false
  for (let i = list.length - 1; i >= 0; i--) {
    const row = list[i]
    if (row.field === 'output') {
      output = i
      input = false
    }
    if (row.field === 'input') {
      row.output = output
      input = true
    }
    if (row.kind === 'example' && input) output = undefined
  }
}

function addField(sample, row) {
  const { field, value } = row
  const content = text => visible(expand(row, text))
  sample.field = field
  const split = field === 'input' && row.output == null && fold(value).match(/(?:^|\s)output *: */i)
  if (split) {
    sample.input = content(value.slice(0, split.index))
    sample.field = 'output'
    sample.output = content(value.slice(split.index + split[0].length))
  } else {
    sample[field] = content(value)
  }
  sample.pending = !sample[sample.field] || value.endsWith(':')
}

function complete(sample) {
  return sample.field ? sample.input && sample.output : sample.body
}

function examples(list, inContext = false) {
  pairFields(list)
  const samples = []
  let sample
  let blank = false
  for (let i = 0; i < list.length; i++) {
    const row = list[i]
    const { kind, field, value } = row
    if (kind === 'blank') {
      blank = true
      continue
    }
    const gap = blank
    blank = false
    // Until the paired output even apparent headings and requests are input.
    if (!inContext && sample?.field === 'input' && sample.until == null &&
        (kind === 'example' || kind === 'rule' || kind === 'block' && sample.block)) sample = null
    if (sample?.field === 'input' && (sample.until == null || i < sample.until)) {
      sample.block ||= row.block
      sample.input ||= visible(expand(row, row.literal))
      row.sample = sample
      continue
    }
    if (kind === 'example' || field) {
      if (kind === 'example' || !sample || sample.standalone) {
        sample = { label: row.label }
        samples.push(sample)
      }
      row.sample = sample
      if (field) {
        addField(sample, row)
        sample.until = row.output
      } else {
        sample.body = visible(expand(row, value))
        // A complete one-line question and answer needs no following fields.
        sample.standalone = sample.body && /\? +\S.+[.!?]$/.test(value)
        sample.pending = !value || value.endsWith(':')
      }
      continue
    }
    if (!sample) continue
    // A directive cannot supply a missing example body. Explicit fields
    // may contain imperative text, but a heading cannot fill an empty field.
    if (sample.pending && kind !== 'check' && (kind !== 'heading' || sample.field)) {
      row.sample = sample
      if (sample.field && kind !== 'heading') sample.output ||= visible(expand(row, row.literal))
      // An answered question ("Deadline looming? Set a timer.") is demonstration prose.
      else if (inContext || kind === 'plain' || kind === 'block' || answered(row)) sample.body ||= visible(expand(row, value))
      sample.pending = value.endsWith(':')
      continue
    }
    // Prose in an output paragraph is still demonstration, even if imperative.
    const rules = row.number === 1 && list[i + 1]?.number === 2 && list[i + 2]?.number === 3
    if (!inContext && !gap && sample.field === 'output' && !rules &&
        (kind === 'plain' || kind === 'rule' || kind === 'directive' && !row.question)) {
      row.sample = sample
      continue
    }
    sample = null
  }
  return samples
}

function xmlExample(block) {
  const list = rows(block.content)
  const fields = examples(list)
  return fields.length ? fields.some(complete) : visible(block.content)
}

// A label owns one text value or block. Structural rows always start fresh.
function ownValues(list) {
  let pending
  for (const row of list) {
    if (row.kind === 'blank') continue
    if (pending && !row.sample && ['plain', 'directive', 'check', 'block'].includes(row.kind)) {
      pending.next = row
      row.owner = true
    }
    pending = null
    if (row.sample || row.owner) continue
    if (row.kind === 'heading' && (!row.value || row.value.endsWith(':') ||
        row.section === 'format' && schemaLead.test(row.value))) pending = row
    if (row.kind === 'rule' && /^(?:use|include|return|provide)$/i.test(row.syntax)) pending = row
  }
}

function sections(text, inContext = false) {
  const list = rows(text, inContext)
  const samples = examples(list, inContext)
  ownValues(list)
  return { list, samples }
}

function contextValue(row) {
  return expand(row, row.value, block => reserved.test(block.tag) ? '' : block.content)
}

function contextText(content) {
  const { list } = sections(content, true)
  const parts = []
  for (const row of list) {
    if (row.sample || row.owner) continue
    if (row.kind === 'heading') {
      if (contextName.test(row.section)) parts.push(contextValue(row.next ?? row))
    } else if (['plain', 'directive', 'block'].includes(row.kind)) {
      parts.push(contextValue(row))
    }
  }
  return parts.join('\n').trim()
}

const formats = new Set('list table json xml csv markdown paragraph sentence bullet format object item schema array column row point file document chart outline code block section heading headline'.split(' '))
const modifier = /^(?:with|of|only|in|for|containing|using|and|if|please|kindly|thanks|without|that|which|to|as|from|at|by)$/i
function hasRole(text) {
  const roles = /(?:\b(?:you are|act as)\s+(?:an?\s+)?|(?:^|[.!?\n]) *(?:please +)?as an?\s+)(\p{L}[^:;,.!?]*)/giu
  for (const match of text.matchAll(roles)) {
    let noun
    for (const word of match[1].toLowerCase().split(/[\s-]+/)) {
      if (modifier.test(word)) break
      if (word) noun = word
    }
    if (noun && !formats.has(noun.replace(/s$/, ''))) return true
  }
  return false
}

// Quotes protect sentence breaks and conjunctions inside the quoted material.
function requestText(row) {
  const source = row.next ?? row
  const text = expand(source, source.value, block => {
    if (block.multiline || block.tag === 'example') return '\ufffc'
    if (source.value === '\ufffc0\ufffc' || inlineTag.test(block.tag)) return block.content
    return '\ufffc'
  })
  const syntax = fold(text).replace(/"[^"]*"|“[^”]*”|‘[^’]*’|(?<!\w)'[^']*'/g, s => 'x'.repeat(s.length))
  const tail = syntax.search(/\ufffc|#{1,6} |\b(?:notes?|role|audience|format|verify|reasoning|success|task|input|output|ex(?:ample|\.)? *#? *\d+) *:|\b\d+[.)] +|\bsuccess means\b/i)
  const end = tail < 0 ? syntax.length : tail
  const parts = []
  let prefix = ''
  let start = 0
  let checking = false
  let omitted = false
  const separators = /[.!?;]+ *|,? +(?:(?:and +)?then|and) +|, +|$/gi
  for (const match of syntax.slice(0, end).matchAll(separators)) {
    const join = match[0]
    const sentence = /^[.!?;]/.test(join)
    const stop = match.index + (sentence ? join.length : 0)
    const clause = syntax.slice(start, match.index).trim().replace(/^[-*+(]+ */, '')
    if (heading.test(clause) || demo.test(clause)) {
      omitted = true
      break
    }
    const check = selfCheck.test(clause.replace(polite, ''))
    if (check || checking && !isDirective(clause)) {
      checking = true
      omitted = true
      prefix = ' '
    } else if (visible(text.slice(start, stop))) {
      parts.push(prefix + text.slice(start, stop))
      prefix = sentence ? '' : text.slice(stop, stop + join.length)
      checking = false
    }
    if (sentence) checking = false
    start = match.index + join.length
  }
  const task = parts.join('').trim()
  // An empty explicit task invalidates a previous one. A check is not a new task.
  if (task) return task
  if (omitted || tail === 0 && !syntax.startsWith('\ufffc')) return null
  return ''
}

function formatValue(row) {
  const value = expand(row, row.value)
  if (row.blocks.some(block => !inlineTag.test(block.tag)) || value.includes('{')) return hasObject(value)
  if (row.kind === 'directive') return value.toLowerCase().split(/\W+/).some(word => formats.has(word.replace(/s$/, '')))
  return visible(value)
}

function readHeading(prompt, row, instructions) {
  const { section } = row
  const source = row.next ?? row
  if (contextName.test(section)) {
    const block = source.value === '\ufffc0\ufffc' ? source.blocks[0] : { content: contextValue(source) }
    return readContext(prompt, block)
  }
  if (ruleSection.test(section) && row.block) {
    const { list: rules } = sections(row.block.content)
    prompt.rules ||= hasRules(rules)
    for (const rule of rules) {
      if (rule.sample || rule.owner || !['rule', 'plain', 'directive'].includes(rule.kind)) continue
      instructions.push(rule.syntax.replace(reference, ' '))
    }
    return
  }
  const value = expand(source, source.value)
  if (section === 'format' || ruleSection.test(section)) instructions.push(source.value.replace(reference, ' '))
  if (section === 'schema') instructions.push(row.syntax.split(':', 1)[0])
  if (section === 'task') prompt.task = requestText(row) ?? prompt.task
  if (section === 'audience') prompt.audience ||= visible(value)
  if (section === 'format') prompt.format ||= formatValue(source)
  if (section === 'schema') prompt.format ||= hasObject(value)
  if (section === 'reasoning') prompt.reasoning ||= reasoning.test(value)
  if (/^(?:success|success means|criteria|done when)$/.test(section)) prompt.success ||= visible(value)
  if (verify.test(section)) prompt.verify = true
}

function readContext(prompt, block) {
  const { tag } = block
  if (block.json || reserved.test(tag)) return
  if (prompt.context && (tag !== 'context' || prompt.context.tag === tag)) return
  const content = contextText(block.content)
  if (visible(content)) prompt.context = { tag, content }
}

function hasRules(list) {
  let sequence = 0
  for (const row of list) {
    const number = row.kind === 'rule' && !row.owner && !row.sample && visible(expand(row, row.value)) ? row.number : 0
    sequence = number === 1 || number === sequence + 1 ? number : 0
    if (sequence === 3) return true
  }
  return false
}

// Interpret standalone XML sections only after resolving examples and ownership.
function xmlSection(row) {
  const section = row.block?.tag
  if (!xmlSections.has(section)) return row
  return { ...row, kind: 'heading', section, value: row.block.content, blocks: [] }
}

function readInstruction(prompt, row, outside) {
  if (row.question) prompt.task = requestText(row) ?? prompt.task
  else if (['plain', 'directive'].includes(row.kind) && !/^<[a-z]/i.test(outside)) prompt.task = ''
  const audience = outside.match(/\b(?:my readers are|for an? audience of) +(.+)/i)
  prompt.audience ||= readers.test(outside) || !!audience && visible(audience[1])
  prompt.reasoning ||= reasoning.test(outside)
  const line = row.kind === 'heading' ? outside : row.syntax
  const success = line.match(criterion)
  prompt.success ||= !!success && visible(expand(row, line.slice(success.index + success[0].length)))
  prompt.verify ||= verify.test(outside)
}

export function parsePrompt(text) {
  const prompt = {
    text, words: count(text.replaceAll('\u2800', '')), context: null, task: '', rules: false,
    audience: false, format: false, reasoning: false, success: false, verify: false
  }
  const { list, samples } = sections(text)

  const instructions = []
  const roles = []
  let wrapRole = false
  let xml = 0
  prompt.rules = hasRules(list)
  for (const entry of list) {
    if (entry.kind === 'blank' || entry.owner || entry.sample) continue
    const row = xmlSection(entry)
    const { kind, section, syntax, blocks, block, next } = row
    const continuation = wrapRole && (kind === 'plain' || /^list\b/i.test(syntax))
    wrapRole = (next ?? row).wrapRole

    let outside = syntax.replace(reference, ' ').trim()
    if (kind === 'heading') {
      readHeading(prompt, row, instructions)
      if (section !== 'role') continue
      // A role can introduce a paragraph of separate instructions on its line.
      const [role, ...rest] = row.value.replace(reference, ' ').split(/(?<=[.!?]) +/)
      const job = next ? expand(next, next.value) : role
      const occupation = !next?.blocks.length && !roleStart.test(job) && !isDirective(job)
      roles.push(occupation ? 'You are ' + job : job)
      if (!rest.length) continue
      outside = rest.join(' ')
    } else {
      for (const item of blocks) {
        if (item.json) prompt.format ||= hasObject(item.content)
        if (item.tag === 'example' && xmlExample(item)) xml++
      }
      if (kind === 'block') {
        if (!visible(block.content)) prompt.task = ''
        readContext(prompt, block)
        continue
      }
    }
    readInstruction(prompt, row, outside)
    instructions.push(outside)
    if (continuation) roles[roles.length - 1] += ' ' + outside
    else roles.push(outside)
  }

  prompt.instructions = instructions.join('\n')
  prompt.role = roles.some(hasRole)
  const labels = new Set(samples.filter(complete).map(e => e.label))
  prompt.examples = xml >= 2 || (labels.has('1') && labels.has('2'))
  return prompt
}
