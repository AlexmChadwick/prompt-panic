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
  text = text.replace(/^(?:(?:always|never|just|simply|please|kindly|also|only|really|definitely)\b[, ]+)+/i, '')
  if (/^your (?:answer|response|reply|output) (?:must|should|needs to)\b/i.test(text)) return true
  const verb = text.match(/^[a-z]+/i)?.[0].toLowerCase()
  return imperatives.has(verb) || /^(?:(?:can|could|would|will) you|you (?:must|should|are)|must)\b/i.test(text)
}
const selfCheck = /^(?:before you finish|double[ \u2010-]?check|self[ \u2010-]?check|verify|check|make sure|ensure|confirm|review|proofread|re-read|validate|did you|have you|are you sure|think step|reason step|success means|done when)\b/i
const polite = /^(?:(?:can|could|would|will) you +)?(?:(?:please|kindly)[, ]+)?/i
const inlineTag = /^(?:i|b|strong|em|span|u|code)$/i
const reserved = /^(?:role|audience|rules?|constraints?|format|schema|json|reasoning|success|criteria|verify|verification|notes?|task|request|input|output|checks?|system|instructions?|samples?|demos?|examples?\d*)(?:[._:-].*)?$/i
const demo = /^ex(?:ample|\.)? *#? *(\d+)\b(?: *[:.)-])? */i
const responseLead = /^(?:for your real response|for the real response|for your actual answer|in your real answer|now for the real task|your real task)\b/i
const field = /^(input|output) *: */i
const heading = /^([\p{L}][\p{L}\p{M}\p{N} _-]*) *: */u
const contextName = /^(?:context|background|brief|situation|scenario|mission)$/i
const ruleSection = /^(?:rules?|constraints?)$/
const xmlSections = new Set('role audience rule rules constraint constraints format schema reasoning success criteria verify verification task'.split(' '))
const schemaLead = /^(?:(?:please|kindly|can you|could you),? )?(?:(?:return|use|respond with|output) +(?:(?:the following|this|the|an?) +)?json(?: (?:schema|object|format))?(?: like this)?|json(?: schema| object)?|schema|format|the json should look like) *:?$/i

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

// Collapse quoted field data before looking for tags, headings or inline Output.
// Only visibility matters. An unterminated quote owns the remaining text.
function opaqueFields(text) {
  const tokens = /"""|'''|```|["“‘＂]|\n/g
  if (!/["“‘＂]|'''|```/.test(text)) return text
  const closing = { '“': '”', '‘': '’' }
  let cursor = 0, start = 0, result = '', pending = false, continuation = false
  for (let token; (token = tokens.exec(text));) {
    const open = token[0]
    const line = fold(cleanLine(text.slice(start, token.index)))
    const body = line.replace(markers, '').replace(demo, '')
    const label = field.test(body)
    if (open === '\n') {
      continuation = label && !inlineOutput.test(body.replace(field, '')) ||
        continuation && line && !heading.test(line) && !demo.test(line) && !responseLead.test(line)
      pending = label && line.endsWith(':') || pending && !line
      start = tokens.lastIndex
      continue
    }
    if (!label && !pending && !(continuation && !line && open.length === 1)) {
      // Skip non-field lines, including large JSON objects, in one pass.
      const end = text.indexOf('\n', token.index)
      if (end < 0) break
      continuation = false
      start = tokens.lastIndex = end + 1
      continue
    }
    const close = closing[open] ?? open
    let end = tokens.lastIndex
    while (end < text.length && !text.startsWith(close, end)) end += text[end] === '\\' ? 2 : 1
    let value = text.slice(tokens.lastIndex, end)
    if (open === '```') value = value.replace(/^[^\n]*\n/, '')
    result += text.slice(cursor, token.index) + (visible(value) ? 'x' : '""')
    cursor = tokens.lastIndex = start = end + close.length
    pending = text[start] !== '\n'
  }
  return result + text.slice(cursor)
}

const markers = /^(?:(?:[-*+•]|(\d+)[.)]|(#{1,6}))(?: +|$))+/
function cleanLine(line) {
  return line.normalize('NFKC').replace(/[\p{Default_Ignorable_Code_Point}\p{Cf}]/gu, '')
    .replace(/\*\*|__/g, '').trim().replace(/\s+/gu, ' ')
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
  text = opaqueFields(text)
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
    const row = classify(cleanLine(line), blocks, previous, inContext)
    result.push(row)
    if (row.kind !== 'blank') previous = row
    if (!raw) break
    line = ''
    blocks = []
  }
  return result
}

const roleStart = /^(?:(?:please|kindly) +)?(?:as an?|you are|act as)\b/i
const roleFragment = /^(?:a|an|as|are|column|point)$/i
function wrapsRole(text) {
  const last = text.toLowerCase().split(' ').at(-1)
  return roleStart.test(text) && !/[:;,.!?]/.test(text) &&
    (roleFragment.test(last) || adjectives.has(last) || isFormat(last))
}

function classify(line, blocks, previous, inContext) {
  const marker = line.match(markers)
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
  if (previous?.section === 'task' && !previous.value && requestLead.test(syntax)) {
    return { ...row, kind: 'heading', section: 'task', value: text }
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
  if (responseLead.test(syntax)) return { ...row, kind: 'directive' }
  const role = roleStart.test(syntax) || previous?.wrapRole && !reserved.test(name)
  if (title && !role) return { ...row, kind: 'heading', section: name, value,
    wrapRole: name === 'role' && wrapsRole(value) }
  if (marker?.[2] && !role) return { ...row, kind: 'heading', section: syntax.toLowerCase(), value: '' }
  if (marker?.[1] && !role) return { ...row, kind: 'rule', number: Number(marker[1]) }
  if (text === '\ufffc0\ufffc') return { ...row, kind: 'block', block: blocks[0] }
  if (/^(?:success means|done when|a good answer)$/i.test(syntax)) return { ...row, kind: 'heading', section: 'success', value: '' }
  const question = syntax.includes('?') && !syntax.startsWith('<')
  const check = isCheck(syntax)
  const kind = check ? 'check' : question || isDirective(syntax) ? 'directive' : 'plain'
  return { ...row, kind, question, wrapRole: wrapsRole(syntax) }
}

function answered(row) {
  return row.kind === 'directive' && row.question && !isDirective(row.syntax) && /\? +\S/.test(row.value)
}

// These uses of "output:" are prose inside the Input, not a second label.
const proseOutput = /\b(?:expected|desired|the|literal) output *:/i
const inlineOutput = /(?:^| )(?<!\b(?:expected|desired|the|literal) )output *: */i

function complete(sample) {
  return sample.field ? sample.input && sample.output : sample.body
}

function examples(list, inContext = false) {
  const samples = []
  let sample
  for (const [i, row] of list.entries()) {
    const { kind, field, value } = row
    if (kind === 'blank') {
      if (sample?.field === 'output' && sample.output) sample = null
      continue
    }
    if (kind === 'example' || field) {
      const interrupted = sample?.field === 'input' && kind === 'example'
      // A label starts fresh. Only the current Input can take an Output.
      const paired = field === 'output' && sample?.field === 'input'
      const first = field === 'input' && sample && !sample.field && !sample.standalone
      if (kind === 'example' || !paired && !first) {
        sample = { label: row.label }
        samples.push(sample)
      }
      row.sample = sample
      const content = text => visible(expand(row, text))
      sample.field = field
      if (!field) {
        const syntax = fold(value)
        sample.standalone = /\? +\S.+[.!?]$/.test(value)
        sample.body = content(value) && (sample.standalone || !isDirective(syntax) && !isCheck(syntax))
        // An interrupted Input cannot supply context through a second label.
        sample.pending = interrupted || !value || value.endsWith(':')
        continue
      }
      const split = field === 'input' && fold(value).match(inlineOutput)
      if (split) {
        sample.input = content(value.slice(0, split.index))
        const output = value.slice(split.index + split[0].length)
        sample.output = content(output)
        if (output) sample = null
        else {
          sample.field = 'output'
          sample.pending = true
        }
      } else {
        sample[field] = content(value)
        sample.pending = !sample[field] || value.endsWith(':')
      }
      continue
    }
    if (!sample) continue
    if (sample.field === 'input' && kind !== 'rule' && !(row.block && sample.block)) {
      if (kind === 'heading' && !proseOutput.test(row.syntax) &&
          !(value === '' && !reserved.test(row.section) && isDirective(row.syntax))) {
        // An empty field cannot use a heading as data or pair across it.
        if (!sample.input) row.sample = sample
        sample = null
        continue
      }
      sample.block ||= row.block
      sample.input ||= visible(expand(row, row.literal))
      row.sample = sample
      continue
    }
    // A complete numbered rule section can resume outside opaque field data.
    const rules = row.number === 1 && list[i + 1]?.number === 2 && list[i + 2]?.number === 3
    const explicit = sample.pending && !/^(?:think step|reason step|success means|done when)\b/i.test(row.syntax)
    const paragraph = !inContext && !rules && !row.question && ['plain', 'directive', 'rule'].includes(kind)
    if (sample.field === 'output' && !responseLead.test(row.syntax) && (explicit || paragraph)) {
      row.sample = sample
      if (kind !== 'heading') sample.output ||= visible(expand(row, row.literal))
      if (kind === 'block') {
        sample = null
        continue
      }
      sample.pending = value.endsWith(':')
      continue
    }
    if (!sample.field && sample.pending && kind !== 'check' && kind !== 'heading') {
      row.sample = sample
      if (inContext || kind === 'plain' || kind === 'block' || answered(row)) sample.body ||= visible(expand(row, value))
      sample.pending = value.endsWith(':')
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
      if (pending.kind === 'heading' && row.value.endsWith(':')) continue
    }
    pending = null
    if (row.sample || row.owner) continue
    if (row.kind === 'heading' && (!row.value || row.value.endsWith(':') ||
        row.section === 'format' && schemaLead.test(row.value) ||
        row.section === 'task' && fold(row.value).replace(requestLead, '') === '')) pending = row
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
const adjectives = new Set('numbered bulleted bullet markdown json csv short simple two-column plain ordered unordered'.split(' '))
const agents = new Set(('editor designer writer maker analyst developer engineer builder expert specialist consultant ' +
  'reviewer author architect manager').split(' '))
const modifier = /^(?:with|of|only|in|for|containing|using|and|if|please|kindly|thanks|without|that|which|to|as|from|at|by)$/i
function isFormat(noun) {
  return noun && (formats.has(noun.replace(/s$/, '')) || noun === 'summary' || noun === 'summaries')
}

function hasRole(text) {
  const roles = /(?:\b(?:you are|act as)\s+(?:an?\s+)?|(?:^|[.!?\n]) *(?:please +)?as an?\s+)(\p{L}[^:;,.!?]*)/giu
  for (const match of text.matchAll(roles)) {
    const words = fold(match[1]).toLowerCase().match(/two-column|[\p{L}\p{N}]+/gu)
    let i = 0
    while (adjectives.has(words[i])) i++
    // JSON, CSV, Markdown and bullet can themselves be the format noun.
    const head = isFormat(words[i]) ? i : i - 1
    if (isFormat(words[head])) {
      if (agents.has(words[head + 1])) return true
      continue
    }
    let noun
    for (const word of words) {
      if (modifier.test(word)) break
      if (word) noun = word
    }
    if (noun && !isFormat(noun)) return true
  }
  return false
}

const requestLead = /^(?:(?:(?:please )?do the following|here is the task|your task|the task is) *: *|(?:your task is to|i need you to|make sure (?:you|to)|ensure (?:that )?you|ensure to|be sure to)\b *)/i
const colonLead = /^(?:(?:handle|do|take|complete|tackle) (?:this|the following) (?:request|task|job|assignment)|do this for me|here (?:is|are) (?:the|my|your) (?:job|task|request|assignment|mission)|(?:your|the|my) (?:job|task|request|assignment|mission)(?: is)?) *: +(?=\S)/i
const transitions = /^(?:(?:also|then|and|finally|lastly|afterwards|after that|next|plus|additionally|please)\b[, ]*)+/i

function isCheck(text) {
  return selfCheck.test(text.replace(transitions, '').replace(polite, '').replace(transitions, ''))
}

function requestText(row) {
  // A wrapped check still owns its object. Only a request lead-in may hand
  // its following line to the scorer as a standalone request.
  const source = row.next && !fold(row.value).replace(requestLead, '') ? row.next : row
  let text = expand(source, source.value, block => {
    if (block.multiline || block.tag === 'example') return '\ufffc'
    if (source.value === '\ufffc0\ufffc' || inlineTag.test(block.tag)) return block.content
    return '\ufffc'
  })
  // Quoted objects are data, including when set off by a comma.
  text = text.replace(/"(?:\\.|[^"\\])*"|“[^”]*”|‘[^’]*’|(?<!\w)'[^']*'/g, '""')
  let syntax = fold(text)
  // Only the first clause may introduce a request with "make sure you/to".
  const intro = syntax.match(polite)[0]
  const lead = syntax.slice(intro.length).match(requestLead)
  // A closed list of colon lead-ins ("Here is the job: ...") hands over the request after it.
  const generic = !lead && syntax.slice(intro.length).match(colonLead)
  const handoff = lead?.[0] ?? (generic ? generic[0] : null)
  if (handoff && (row.section === 'task' || intro || generic)) {
    const offset = intro.length + handoff.length
    text = text.slice(offset)
    syntax = syntax.slice(offset)
  }
  const tail = syntax.search(/\ufffc|#{1,6} |\[\w+\]|\b(?:notes?|role|audience|format|verify|reasoning|success|task|input|output|ex(?:ample|\.)? *#? *\d+) *:|\b\d+[.)] +|\bsuccess means\b/i)
  const parts = []
  let prefix = ''
  let start = 0
  let omitted = false
  let checking = false
  const separators = /[.!?;]+ *|,? +(?:(?:and +)?then|also|and) +|, +|$/gi
  for (const match of syntax.slice(0, tail < 0 ? undefined : tail).matchAll(separators)) {
    const join = match[0]
    const sentence = /^[.!?;]/.test(join)
    const stop = match.index + (sentence ? join.length : 0)
    const clause = syntax.slice(start, match.index).trim().replace(/^[-*+(]+ */, '')
    if (heading.test(clause) || demo.test(clause)) {
      omitted = true
      break
    }
    // A comma or plain "and" can continue a check's object. An explicit
    // transition or a fresh imperative starts another clause.
    if (isCheck(clause) || checking && !isDirective(clause) ||
        transitions.test(clause) && !clause.replace(transitions, '')) {
      omitted = true
      prefix = ' '
      checking = !sentence && !/\b(?:then|also)\b/i.test(join)
    } else if (visible(text.slice(start, stop)) || clause.includes('""')) {
      parts.push(prefix + text.slice(start, stop).trim())
      prefix = sentence ? ' ' : join
      checking = false
    }
    start = match.index + join.length
  }
  const task = parts.join('').trim()
  if (task) return task
  if (omitted || tail === 0 && !syntax.startsWith('\ufffc')) return null
  return ''
}

function formatValue(row) {
  const value = expand(row, row.value)
  if (row.blocks.some(block => !inlineTag.test(block.tag)) || value.includes('{')) return hasObject(value)
  if (row.kind === 'directive' || /^(?:just|please|kindly|never)\b/i.test(value)) {
    return value.toLowerCase().split(/\W+/).some(word => formats.has(word.replace(/s$/, '')))
  }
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
