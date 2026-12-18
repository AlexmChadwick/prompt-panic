import { words } from './rules.js'

const { count } = words(220)
const example = /^(?:(?:[-*+•]|\d+[.)]) )?(?:example|ex\.?) (\d+): ?/i
const heading = /^(role|audience|format|rules|notes|task|success|context): */i
const numbered = /^(\d+)[.)]\s+(\S.*)$/
const textValue = /[\p{L}\p{Nd}]/u

export function keyword(pattern) {
  const word = String.raw`[\p{L}\p{M}\p{Nd}\p{Pc}]`
  return new RegExp(`(?<!${word})(?:${pattern.source})(?!${word})`, 'iu')
}
const roleWords = keyword(/^(?:you are|act as)/)
const steps = keyword(/step by step/)
const successWords = keyword(/success means/)
const verification = keyword(/double[ -]check|verify|check your answer/)

function hasValue(line, pattern) {
  const match = line.match(pattern)
  return match && textValue.test(line.slice(match.index + match[0].length))
}

function completeExample(lines) {
  // A field value runs up to the next label, including continuation lines.
  const parts = lines.join('\n').split(/(?<!\S)(input|output):/i)
  if (parts.length === 1) return textValue.test(lines[0])
  let input = false
  for (let i = 1; i < parts.length; i += 2) {
    if (!textValue.test(parts[i + 1])) continue
    if (parts[i].toLowerCase() === 'input') input = true
    else if (input) return true
  }
  return false
}

function hasContext(text) {
  const closed = text.split(/<\/context>/i).slice(0, -1)
  return closed.some(part => hasValue(part, /<context>/i))
}

function isFormatObject(body) {
  try {
    const value = JSON.parse(body)
    return value !== null && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length >= 2
  } catch {
    return false
  }
}

export function parsePrompt(text) {
  const lines = text.split('\n')
  const top = [], examples = new Set()
  let task, sequence = 0, fence, json = false

  // Examples can close a fence opened earlier, but cannot open a new one.
  function closeFence(i) {
    const close = lines[i].match(/^`+(?= *$)/)
    if (close && close[0].length >= fence.marker.length) {
      if (fence.eligible) json ||= isFormatObject(lines.slice(fence.start, i).join('\n'))
      fence = undefined
    }
  }

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    const start = line.match(example)
    if (start) {
      task = undefined
      const body = [line.slice(start[0].length)]
      while (lines[i + 1] && !example.test(lines[i + 1])) {
        body.push(lines[++i])
        if (fence) closeFence(i)
      }
      if (completeExample(body)) examples.add(start[1])
      continue
    }
    if (!line) continue
    top.push(line)

    if (fence) closeFence(i)
    else if (line.startsWith('```')) {
      const marker = line.match(/^`+/)[0]
      const info = line.slice(marker.length).trim().toLowerCase()
      if (!info.includes('`')) fence = { marker, start: i + 1, eligible: !info || info === 'json' }
    }

    const rule = line.match(numbered)
    const step = rule && textValue.test(rule[2])
    if (step && rule[1] === String(sequence + 1)) sequence++
    const header = line.match(heading)
    if (header?.[1].toLowerCase() === 'task') task = textValue.test(line.slice(header[0].length))
    else if (header || step || /^<context>/i.test(line)) task = undefined
    else if (task === false) task = textValue.test(line)
  }

  const instructions = top.join('\n')
  return {
    text, instructions, words: count(text),
    role: top.some(line => hasValue(line, /^role:/i) || hasValue(line, roleWords)),
    audience: top.some(line => hasValue(line, /^audience:/i)),
    context: hasContext(text),
    rules: sequence >= 3,
    format: json || top.some(line => hasValue(line, /^format:/i)),
    examples: examples.has('1') && examples.has('2'),
    reasoning: steps.test(instructions),
    successPhrase: successWords.test(instructions),
    success: top.some(line => hasValue(line, successWords)),
    verify: verification.test(instructions),
    task: Boolean(task || top.at(-1)?.endsWith('?'))
  }
}
