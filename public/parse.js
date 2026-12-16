import { words } from './rules.js'

const { count } = words(220)
const example = /^(?:(?:[-*+•]|\d+[.)]) +)?(?:example|ex\.?) +(\d+) *: *(.*)$/i
const heading = /^(?:role|audience|format|rules|notes|task|success|context) *: */i
const numbered = /^(\d+)\. +/
const field = /^(input|output) *: *(.*)$/i
const delimiter = /^("""|'''|```|~~~|["'“‘])/
const closing = { '“': '”', '‘': '’' }

function visible(value) {
  return /[\p{L}\p{N}]/u.test(value.replace(/<\/?\p{L}[^<>]*>|[\p{Default_Ignorable_Code_Point}\p{Cf}\u2800]/gu, ''))
}

// Parse complete outer objects only. Braces and escaped quotes in strings are data.
function hasObject(text) {
  let depth = 0, start = 0, quoted = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (quoted && c === '\\') i++
    else if (quoted) quoted = c !== '"'
    else if (c === '{') {
      if (depth === 0) start = i
      depth++
    } else if (depth && c === '"') quoted = true
    else if (depth && c === '}' && --depth === 0) {
      try {
        if (Object.keys(JSON.parse(text.slice(start, i + 1))).length >= 2) return true
      } catch { /* keep looking for another object */ }
    }
  }
  return false
}

export function parsePrompt(text) {
  const lines = text.split('\n')
  const top = [], unsealed = [], examples = new Set()
  let sample, task, pending = false, sequence = 0, json = false
  let i = 0

  // Reduce a sealed value to a visibility marker before scanning another line.
  function value(raw) {
    const open = raw.match(delimiter)?.[0]
    if (!open) return raw
    const close = closing[open] ?? open
    const fence = open.length === 3
    let part = raw.slice(open.length)
    const parts = []
    while (true) {
      const end = fence ? part.indexOf(close) : part.endsWith(close) ? part.length - 1 : -1
      if (end >= 0) {
        parts.push(part.slice(0, end))
        const body = parts.join('\n')
        if (!sample && fence) json ||= hasObject(body)
        return (visible(body) ? 'x' : '...') + part.slice(end + close.length)
      }
      if (!parts.length && (open === '```' || open === '~~~') && /^\w+$/.test(part)) part = ''
      parts.push(part)
      if (i === lines.length) return visible(parts.join('\n')) ? 'x' : '...'
      part = lines[i++]
    }
  }

  // A label starts a value. Only its first character can open a seal.
  function readExample(line, first) {
    const label = line.match(field)
    if (label) {
      // Fields turn a titled example into a field example that runs to a blank line.
      sample.field = label[1].toLowerCase()
      sample.oneLine = false
    }
    if (first || label || sample.pending) {
      const raw = label ? label[2] : line
      sample.pending = Boolean(label && !raw)
      line = value(raw)
      if (label && sample.field === 'input') {
        const pair = line.match(/^(.*?)(?:^| )output *: *(.*)$/i)
        if (pair) {
          sample.input = visible(pair[1])
          return pair[1] + ' ' + readExample('Output: ' + pair[2], false)
        }
      }
      if (first && !label && visible(line)) {
        examples.add(sample.id)
        sample.oneLine = true
      }
      // Once a sealed field ends, later prose cannot fill an empty value.
      if (delimiter.test(raw) && !visible(line)) sample.field = null
    }
    if (sample.field === 'input' && visible(line)) sample.input = true
    if (sample.field === 'output' && sample.input && visible(line)) examples.add(sample.id)
    return line
  }

  while (i < lines.length) {
    let line = lines[i++]
    const start = line.match(example)
    const rule = line.match(numbered)
    const header = line.match(heading)
    const section = header || /^<context>/i.test(line)
    // A one-line example ends at its line unless an Input: or Output: line follows.
    if (sample?.oneLine && !field.test(line)) sample = null
    if (!line || section || rule) sample = null
    if (start) sample = { id: start[1] }
    if (start || section) task = undefined
    if (sample) {
      pending = false
      unsealed.push(readExample(start ? start[2] : line, Boolean(start)))
      continue
    }

    // Outside examples a fenced object can supply format, never instructions.
    const label = line.match(/^(?:input|output) *: */i)?.[0]
    const prefix = header?.[0] ?? rule?.[0] ?? label ?? ''
    const raw = line.slice(prefix.length)
    if (prefix || pending || raw.match(delimiter)?.[0].length === 3) {
      let body = value(raw)
      if (/^input/i.test(prefix)) body = body.replace(/\boutput *: *(.*)$/i, (_, rest) => 'Output: ' + value(rest))
      line = prefix + body
    }
    pending = Boolean((label || header) && !raw)
    unsealed.push(line)
    top.push(line)
    if (rule && rule[1] === String(sequence + 1) && visible(line.slice(prefix.length))) sequence++
    if (/^task *:/i.test(line)) task = line.slice(line.indexOf(':') + 1)
    else if (task !== undefined) task += '\n' + line
  }

  const instructions = top.join('\n')
  const hasLine = pattern => top.some(line => {
    const match = line.match(pattern)
    return match && visible(line.slice(match.index + match[0].length))
  })
  return {
    text, instructions, words: count(text.replaceAll('\u2800', '')),
    role: hasLine(/^(?:you are\b|act as\b|role *:)/i),
    audience: hasLine(/^audience *:/i),
    context: Array.from(unsealed.join('\n').matchAll(/<context>([\s\S]*?)<\/context>/gi)).some(m => visible(m[1])),
    rules: sequence >= 3,
    format: hasLine(/^format *:/i) || json || hasObject(instructions),
    examples: examples.has('1') && examples.has('2'),
    reasoning: /\bstep by step\b/i.test(instructions),
    success: hasLine(/\bsuccess means\b/i),
    verify: /\b(?:double[ -]check|verify|check your answer)\b/i.test(instructions),
    task: visible(task ?? '') || (!sample && instructions.endsWith('?'))
  }
}
