import { words } from './rules.js'

const { count } = words(220)
const example = /^(?:(?:[-*+•]|\d+[.)]) +)?(?:example|ex\.?) +(\d+) *: */i
const heading = /^(role|audience|format|rules|notes|task|success|context) *: */i
const numbered = /^(\d+)\.(.*)$/
const field = /^(input|output) *: */i
const inlineOutput = /(?<!\S)output *: */i
const delimiter = /^("""|'''|```|~~~|["'“‘])/
const closing = { '“': '”', '‘': '’' }

export function keyword(pattern) {
  const word = String.raw`[\p{L}\p{M}\p{Nd}\p{Pc}]`
  return new RegExp(`(?<!${word})(?:${pattern.source})(?!${word})`, 'iu')
}
const roleWords = keyword(/^(?:you are|act as)/)
const steps = keyword(/step by step/)
const successWords = keyword(/success means/)
const verification = keyword(/double[ -]check|verify|check your answer/)

// Match compatibility forms, but test the original suffix for visible text.
// Decomposed lengths let us locate the end even if folding changed the width.
function afterKeyword(line, pattern) {
  const folded = line.normalize('NFKC')
  const match = folded.match(pattern)
  if (!match) return
  const end = match.index + match[0].length
  if (folded === line) return line.slice(end)
  let remaining = folded.slice(0, end).normalize('NFKD').length, offset = 0
  for (const char of line) {
    remaining -= char.normalize('NFKD').length
    offset += char.length
    if (remaining <= 0) break
  }
  return line.slice(offset)
}

function visible(value) {
  const tagStart = /<\/?\p{L}/uy
  const text = /[\p{L}\p{Nd}]/uy
  for (let i = 0; i < value.length; i++) {
    tagStart.lastIndex = text.lastIndex = i
    if (text.test(value)) return true
    if (value[i] !== '<' || !tagStart.test(value)) continue
    let quote = ''
    for (i = tagStart.lastIndex; i < value.length; i++) {
      const char = value[i]
      if (quote) {
        if (char === quote) quote = ''
      } else if (char === '"' || char === "'") quote = char
      else if (char === '>') break
    }
    // An unfinished tag is literal, including the letter in its name.
    if (i === value.length) return true
  }
  return false
}

function hasContext(text) {
  let start
  for (const tag of text.matchAll(/<\/?context>/gi)) {
    if (tag[0][1] !== '/') start ??= tag.index + tag[0].length
    else if (start !== undefined) {
      if (visible(text.slice(start, tag.index))) return true
      start = undefined
    }
  }
  return false
}

// Track the grammar while scanning so an invalid or unfinished parent leaves
// its complete children available. A valid parent replaces them. Only disjoint
// outer spans reach JSON.parse, which handles key escapes and duplicates.
function hasObject(text) {
  const string = /"(?:[^"\\\x00-\x1f]|\\(?:["\\/bfnrt]|u[\da-fA-F]{4}))*"/y
  const scalar = /true|false|null|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[Ee][+-]?\d+)?/y
  const stack = [], objects = []
  for (let i = 0; i < text.length; i++) {
    const char = text[i]
    const parent = stack.at(-1)
    if (!parent && char !== '{') continue
    if (/[ \n\t\r]/.test(char)) continue
    const next = parent?.next
    const value = next === 'value' || next === 'firstValue'
    if (char === '{' || (char === '[' && value)) {
      if (!value) stack.length = 0
      else parent.next = 'comma'
      const object = char === '{'
      stack.push({ start: i, children: objects.length, end: object ? '}' : ']', next: object ? 'firstKey' : 'firstValue' })
    } else if (char === parent.end) {
      stack.pop()
      // A matching close bounds the enclosing object even with a trailing
      // comma. Its nested values aren't standalone schema candidates.
      if (char === '}') objects.length = parent.children
      if (next !== 'comma' && next !== 'firstKey' && next !== 'firstValue') stack.length = 0
      else if (char === '}') objects.push([parent.start, i + 1])
    } else if (char === ',' && next === 'comma') {
      parent.next = parent.end === '}' ? 'key' : 'value'
    } else if (char === ':' && next === 'colon') {
      parent.next = 'value'
    } else {
      const token = char === '"' ? string : scalar
      const key = char === '"' && (next === 'key' || next === 'firstKey')
      token.lastIndex = i
      if ((key || value) && token.test(text)) {
        parent.next = key ? 'colon' : 'comma'
        i = token.lastIndex - 1
      } else stack.length = 0
    }
  }
  return objects.some(([start, end]) => Object.keys(JSON.parse(text.slice(start, end))).length >= 2)
}

export function parsePrompt(text, invisibleValues = new Set()) {
  const lines = text.split('\n')
  const top = [], context = [], examples = new Set(), span = []
  let i = 0, sample, task, sequence = 0, json = false

  function endSpan() {
    if (span.length) json ||= hasObject(span.join(''))
    span.length = 0
  }

  function finishExample() {
    if (sample && (sample.fields ? sample.complete : sample.title)) examples.add(sample.id)
    sample = undefined
  }

  function plain(rest) {
    return { rest, own: '', whole: '' }
  }

  // Consume a pending seal before the next line can start a section. Only
  // the opening line can supply text for a same-line requirement.
  function readValue(raw, pending) {
    const following = pending && !raw && delimiter.test(lines[i])
    if (following) raw = lines[i++]
    const open = raw.match(delimiter)?.[0]
    if (!open) return plain(raw)
    const close = closing[open] ?? open
    const code = open === '```' || open === '~~~'
    const parts = []
    let part = raw.slice(open.length), rest = '', closed = false
    while (true) {
      const end = open.length === 3 ? part.indexOf(close) : part.endsWith(close) ? part.length - 1 : -1
      if (end >= 0) {
        parts.push(part.slice(0, end))
        rest = part.slice(end + close.length)
        closed = true
        break
      }
      if (!parts.length && code && /^\w+$/.test(part)) part = ''
      parts.push(part)
      if (i === lines.length) break
      part = lines[i++]
    }
    const body = parts.join('\n')
    if (!sample && code && closed) json ||= hasObject(body)
    return {
      rest, multiline: following || parts.length > 1,
      own: !following && visible(parts[0]) ? 'x' : '...',
      whole: visible(body) ? 'x' : '...'
    }
  }

  // Context keeps literal labels, including those in examples. JSON gets
  // uninterrupted runs of top-level text only. Neither view sees quote data.
  function record(prefix, value, rest = value.rest) {
    const gap = value.multiline && rest ? '\n' : ''
    context.push(prefix, gap, rest)
    if (!sample) {
      span.push(prefix)
      if (value.whole) endSpan()
      span.push(rest)
    }
    return { own: prefix + value.own + gap + rest, whole: prefix + value.whole + rest }
  }

  function addFieldText(name, body) {
    if (!visible(body)) return
    if (name === 'input') sample.input = true
    if (name === 'output' && sample.input) sample.complete = true
  }

  // Both kinds of Input use this path, including Output on the same line.
  function readField(line, label) {
    const name = label[1].toLowerCase()
    const raw = line.slice(label[0].length)
    const invisible = (!raw && invisibleValues.has(i - 1)) || /^[ \u2800]+$/.test(raw)
    const value = readValue(invisible ? '' : raw, true)
    const body = value.whole + value.rest
    const output = name === 'input' && body.match(inlineOutput)
    const rest = output ? body.slice(value.whole.length, output.index) : value.rest
    const result = record(label[0], value, rest)
    if (sample) {
      sample.fields = true
      sample.field = value.whole || invisible ? undefined : name
      addFieldText(name, value.whole + rest)
    }
    if (output) {
      const tail = body.slice(output.index)
      const second = readField(tail, tail.match(field))
      result.own += second.own
      result.whole += second.whole
    }
    return result
  }

  while (i < lines.length) {
    const line = lines[i++]
    const start = line.match(example)
    const rule = line.match(numbered)
    const header = line.match(heading)
    const section = start || header || rule || /^<context>/i.test(line)
    const body = start ? line.slice(start[0].length) : line
    const label = body.match(field)
    if (!line || section || (sample?.title && !sample.fields && !label)) finishExample()
    if (section) task = undefined
    if (start) {
      endSpan()
      sample = { id: start[1] }
      context.push(start[0])
    }
    if (sample) {
      if (label) readField(body, label)
      else {
        const value = record('', start ? readValue(body, false) : plain(body))
        if (start) sample.title = visible(value.whole)
        else if (sample.field) addFieldText(sample.field, body)
      }
    } else {
      const suffix = header ? line.slice(header[0].length) : rule?.[2] ?? afterKeyword(line, roleWords)
      const raw = suffix?.trimStart() ?? line
      const prefix = line.slice(0, line.length - raw.length)
      let value
      if (label) value = readField(line, label)
      else if (prefix || delimiter.exec(raw)?.[0].length === 3) value = record(prefix, readValue(raw, Boolean(header)))
      else value = record('', plain(line))
      const unsealed = value.own.split('\n')
      top.push(...unsealed)
      if (rule && rule[1] === String(sequence + 1) && visible(unsealed[0].slice(prefix.length))) sequence++
      if (header?.[1].toLowerCase() === 'task') task = [value.whole.slice(prefix.length)]
      else if (task) task.push(value.whole)
      span.push('\n')
    }
    context.push('\n')
  }

  const question = !sample && top.at(-1)?.endsWith('?')
  finishExample()
  endSpan()
  const instructions = top.join('\n').normalize('NFKC')
  const hasLabel = pattern => top.some(line => {
    const match = line.match(pattern)
    return match && visible(line.slice(match[0].length))
  })
  return {
    text, instructions, words: count(text.replaceAll('\u2800', '')),
    role: hasLabel(/^role *:/i) || top.some(line => visible(afterKeyword(line, roleWords) ?? '')),
    audience: hasLabel(/^audience *:/i),
    context: hasContext(context.join('')),
    rules: sequence >= 3,
    format: hasLabel(/^format *:/i) || json,
    examples: examples.has('1') && examples.has('2'),
    reasoning: steps.test(instructions),
    successPhrase: successWords.test(instructions),
    success: top.some(line => visible(afterKeyword(line, successWords) ?? '')),
    verify: verification.test(instructions),
    task: visible(task?.join('\n') ?? '') || question
  }
}
