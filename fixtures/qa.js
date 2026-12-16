import { exampleCases, formatRuns, hiddenInstructions, incompleteExample, joinedTemplate, template } from './prompts.js'

function beforeExamples(prompt) {
  const [intro, demos, instructions] = prompt.replace('\n\nThink', '\nThink').split(/(?=Example 1:|Think step by step\.)/)
  return intro + instructions.split('Task:')[0] + demos
}

function question(round) {
  return 'Can you ' + round.title[0].toLowerCase() + round.title.slice(1, -1) + '?'
}

function contextCases(round) {
  const soup = template(round, 'veryhard').replace(/<\/?context>/g, '').replace(/Task: .*/, 'Task: Write a poem about soup.')
  const title = `"""${round.title}"""`
  const quoted = soup.replace(/Example 1: .*/, 'Example 1: ' + title)
  return [
    quoted,
    quoted.replace(/Example [12]: (.*)/g, '<example>$1</example>'),
    soup.replace(/Example 1: .*/, `Example 1: Sample request\nInput: ${title}\nOutput: OK.`),
    soup.replace('Example 1:', `Ex 1: ${title}\nExample 1:`),
    soup.replace(/Example 1: .*/, `Example 1:\nInput:\n<context>${round.title}</context>\nOutput: OK.`)
  ]
}

export function* qaCases(rounds) {
  function very(name, change, expected) {
    return { name, difficulty: 'veryhard', prompts: rounds.map(r => change(template(r, 'veryhard'), r)), expected }
  }

  function hard(name, change, expected) {
    return { name, difficulty: 'hard', prompts: rounds.map(r => change(template(r, 'hard'), r)), expected }
  }

  function adjacent(name, change, expected) {
    return { name, difficulty: 'veryhard', prompts: rounds.map(r => change(joinedTemplate(r, 'veryhard'), r)), expected }
  }

  const contexts = rounds.map(contextCases)
  const misses = [['context'], ['context', 'examples'], ['context'], ['context'], 100]
  for (const [i, expected] of misses.entries()) {
    yield { name: 'R' + i + ' context and examples', difficulty: 'veryhard',
      prompts: contexts.map(row => row[i]), expected }
  }

  let id = 5
  for (const heading of ['Example', 'Ex', 'Ex.']) {
    for (const [layout, input] of [
      ['verb', title => '\nWrite a response to """' + title + '"""'],
      ['blank before verb', title => '\n\nWrite a response to """' + title + '"""'],
      ['wrapped input', title => '\nWrite a response to\n<context>' + title + '</context>'],
      ['blank', title => '\n\n"""' + title + '"""'],
      ['lead-in', title => ' Please help with the following:\n<context>' + title + '</context>'],
      ['continued lead-in', title => '\nPlease help with the following:\n<context>' + title + '</context>']
    ]) {
      yield very('R' + id++ + ' ' + heading + ' input ' + layout, (p, r) => p.replace(/<\/?context>/g, '')
        .replace(/Example 1: .*/, heading + ' 1: Sample request\nInput:' + input(r.title) + '\nOutput: OK.')
        .replace(/Task: .*/, 'Task: Write a poem about soup.'), layout === 'verb' ? ['context']
          : input('').includes('<context>') ? 100 : ['context', 'examples'])
    }

    for (const end of ['Can you write a poem about soup?', 'Task: Write a poem about soup.']) {
      yield very('R' + id++ + ' ' + heading + ' with notes and ' + end, (p, r) =>
        beforeExamples(p).replace('Example 1:', 'Notes: ' + r.title + '\n' + heading + ' 1:') + end, ['task'])
    }
    for (const gap of ['', '\n']) {
      yield very('R' + id++ + ' ' + heading + ' final question with ' + gap.length + ' blank lines', (p, r) =>
        beforeExamples(p).replace('Example 1:', heading + ' 1:') + gap + question(r), gap ? 100 : ['task'])
    }
    yield very('R' + id++ + ' ' + heading + ' headings', p => p.replaceAll('Example ', heading + ' '), 100)
  }

  id = 40
  for (const field of ['Input: ', 'Output: ', 'Input:\n', 'Output:\n\n']) {
    yield very('R' + id++ + ' question after ' + JSON.stringify(field), (p, r) =>
      beforeExamples(p) + field + question(r), field.endsWith('\n\n') ? ['examples'] : ['examples', 'task'])
  }
  yield very('R' + id++ + ' missing task after notes', (p, r) =>
    beforeExamples(p).replace('Example 1:', 'Notes: ' + r.title + '\nExample 1:'), ['task'])
  yield very('R' + id++ + ' multiline fence on task line', (p, r) =>
    beforeExamples(p) + 'Task: """\n' + r.title + '\n"""', ['task'])
  yield very('R' + id++ + ' task label inside output', (p, r) =>
    beforeExamples(p) + 'Output:\nTask: ' + r.title, ['examples', 'task'])
  yield very('R' + id++ + ' question after complete fields', (p, r) =>
    beforeExamples(p) + 'Input: A\nOutput: B\n' + question(r), ['task'])

  id = 128
  for (const prompts of formatRuns(rounds)) {
    yield { name: 'R' + id++ + ' wrapped format', difficulty: 'hard', prompts,
      expected: prompts[0].includes('bullet list') ? ['role', 'format'] : ['role'] }
  }
  for (const [name, change, expected] of exampleCases) {
    yield very('R' + id++ + ' ' + name, change, expected)
  }
  for (const prefix of ['Could you please', 'Would you please']) {
    yield adjacent('R' + id++ + ' empty followed by ' + prefix, p => p.replace(/Example 2: .*/,
      'Example 2:\n' + prefix + ' think step by step?'), incompleteExample)
  }

  for (const value of ['""" """', '<value> </value>', '...']) {
    yield adjacent('R' + id++ + ' empty fields ' + value, p => p.replace(/Example 2: .*/,
      'Example 2:\nInput: ' + value + '\nOutput: ' + value), value.startsWith('<') ? hiddenInstructions : incompleteExample)
  }
  yield adjacent('R' + id++ + ' empty fields on one line', p => p.replace(/Example 2: .*/,
    'Example 2:\nInput: """ """ Output: """ """'), incompleteExample)
  for (const separator of [' ', '\n', '\n\n']) {
    yield adjacent('R' + id++ + ' field values after ' + JSON.stringify(separator), p => p.replace(/Example (\d): .*/g,
      'Example $1:\nInput:' + separator + 'Please count to $1.\nOutput:' + separator + '$1.'), separator === '\n\n' ? ['examples'] : hiddenInstructions)
  }

  for (const [difficulty, expected] of [['hard', 92], ['veryhard', 100]]) {
    const raw = rounds.map(r => difficulty === 'hard'
      ? template(r, difficulty).replace('coach. ', 'coach.\r')
      : template(r, difficulty).replace('</context>\n', '</context>\r'))
    const prompts = raw.map(p => p.replaceAll('\r', '\n'))
    const padded = prompts.map(p => p.padEnd(difficulty === 'hard' ? 700 : 2000))
    yield { name: 'R' + id++ + ' textarea and JSON line endings', difficulty, prompts, expected,
      retries: [raw, prompts.map(p => p.replaceAll('\n', '\r\n')), prompts,
        padded, padded.map(p => p.replaceAll('\n', '\r\n'))] }
  }
  for (const value of ['Can you help me?', 'Could you help me?', 'Would you help me?', 'What time is it?',
    'Input:\nOutput:\nThink step by step.',
    'Input:\nOutput: OK.', 'Input: Yes. Output: ...', 'Input: ... Output: Yes.', '**Input:** ""\n**Output:** ""']) {
    yield adjacent('6 separate fields ' + JSON.stringify(value), p =>
      p.replace(/Example 2: .*/, 'Example 2:\n' + value), value === 'Input: Yes. Output: ...' ? hiddenInstructions : incompleteExample)
  }
  yield adjacent('6 output on the next line', p => p.replace(/Example 2: .*/,
    'Example 2:\nInput: Yes.\nOutput:\nThink step by step.'), hiddenInstructions)
  yield adjacent('6 empty XML fields', p => p.replace(/Example 1: .*/, '<example>OK.</example>')
    .replace(/Example 2: .*/, '<example>Input: Output:</example>'), ['examples'])
  for (const value of ['Can you help me?', 'Could you help me?', 'Please count to two.']) {
    yield adjacent('6 real input ' + value, p => p.replace(/Example 2: .*/,
      'Example 2:\nInput:\n' + value + '\nOutput:\nPlease try again.'), hiddenInstructions)
  }

  const fields = [
    ['audience', /Audience: .*/, 'Audience: '], ['context', /<context>.*<\/context>/, '<context>', '</context>'],
    ['list', /1\. Use.*/, '1. '], ['list', /2\. Stay.*/, '2. '], ['list', /3\. Include.*/, '3. '],
    ['schema', /Format: .*/, 'Format: '], ['success', /Success means .*/, 'Success means ']
  ]
  for (const value of ['\u200b', '...', '<tag> </tag>']) {
    const letters = value.includes('tag')
    const change = (p, rows) => rows.reduce((text, [, pattern, prefix, suffix = '']) =>
      text.replace(pattern, prefix + value + suffix), p)
    const pad = p => p.replace('Example 1:', 'Notes: ' + 'Keep the result simple and friendly for everyone. '.repeat(7) + '\nExample 1:')
    for (const row of fields) {
      yield very('15 invisible ' + row[2] + JSON.stringify(value), p => change(row[0] === 'context' ? pad(p) : p, [row]),
        letters ? (row[0] === 'context' ? 93 : 100) : [row[0]])
    }
    yield very('15 all rules ' + JSON.stringify(value), p => change(p, fields.slice(2, 5)), letters ? 100 : ['list'])
    yield very('15 combined ' + JSON.stringify(value), p => pad(change(p, fields.slice(0, 6))),
      letters ? 91 : ['audience', 'context', 'list', 'schema'])
  }
  yield very('15 blank rule gap', p => p.replace('2. Stay', '\n2. Stay'), 100)
  for (const [make, score] of [[hard, 92], [very, 100]]) {
    const baseline = make('15 invisible digest retry', p => p, score)
    yield { ...baseline, retries: [baseline.prompts.map(p => p.replace('a', 'a\u200b\u200c\u200d\u2060\ufeff'))] }
  }
  yield very('15 visible digits and letters', p => p.replace(/Audience: .*/, 'Audience: 家\nNotes: Keep the result simple and friendly for everyone.')
    .replace(/^(\d)\. .*/gm, '$1. $1').replace(/Format: .*/, 'Format: A4'), 100)

  const object = '{"title":"string","action":"string"}'
  yield very('16 symbolic keys', p => p.replace(/Format: .*/, 'Format: {"!":[],"?":{}}'), ['schema'])
  yield very('16 duplicate format keys', p => p.replace(/Format: .*/, 'Format: {"a":1,"a":2}'), 100)
  const fence = json => '```json\n' + json + '\n```'
  for (const [layout, wrap] of [['fenced', fence], ['bare', s => s]]) {
    const expected = layout === 'fenced' ? 100 : ['schema']
    for (const intro of ['Return the following JSON:', 'Format:', 'Schema:', 'JSON:']) {
      yield very('16 ' + layout + ' ' + intro, p => p.replace(/Format: .*/, intro + '\n' + wrap(object)), expected)
    }
    for (const invalid of ['{"a":1,"b":}', '{"a":1,"a":2}', '{"x":{"a":1,"b":2},}', '{"x":{"a":1,"b":2}}']) {
      yield very('16 ' + layout + ' invalid ' + invalid, p =>
        p.replace(/Format: .*/, 'Return the following JSON:\n' + wrap(invalid)), ['schema'])
    }
    yield very('16 ' + layout + ' context only', p => p.replace(/Format: .*/, '')
      .replace('</context>', '\nSchema:\n' + wrap(object) + '\n</context>'), expected)
    yield very('16 ' + layout + ' example only', p => p.replace(/Format: .*/, '')
      .replace(/Example 1: .*/, 'Example 1:\nInput: Schema:\n' + wrap(object) + '\nOutput: OK.'), ['schema'])
  }

  yield hard('17 relevance in example', (p, r) => p.replace(r.title, 'Write a poem about soup.\nExample 1: ' + r.title), 93)
  yield hard('17 notes only', p => p.replace('You must reply in 3 sentences. ', '') + '\nNotes: You must use JSON.', 89)
}
