import { exampleCases, formatRuns, soupPrompts, template } from './prompts.js'

function beforeExamples(prompt) {
  const [intro, demos, instructions] = prompt.split(/(?=Example 1:|Think step by step\.)/)
  return intro + instructions.split('Task:')[0] + demos
}

function question(round) {
  return 'Can you ' + round.title[0].toLowerCase() + round.title.slice(1, -1) + '?'
}

const roles = [
  ['Notes\nAs a nurse, explain the plan.', 85],
  ['Hi\nAs an editor, help.', 84],
  ['Role: As an editor, help.', 84],
  ['As a JSON expert, help.', 93],
  ['As a JSON\nexpert, help.', 93],
  ['As a Markdown editor, help.', 85],
  ['As an expert, help.', 92],
  ['Hello. As a coach, help.', 85],
  ['Hello? As a coach, help.', 86],
  ['Hello! As a coach, help.', 86],
  ['You are a coach.', 93],
  ['Act as a coach.', 92]
]
const formats = ['list', 'table', 'JSON', 'XML', 'CSV', 'Markdown', 'paragraph', 'sentence', 'bullet', 'format',
  'numbered list', 'bullet list', 'bulleted list', 'ordered list', 'unordered list', 'JSON object',
  'numbered\nlist', 'bullet\nlist', 'bulleted\nlist', 'ordered\nlist', 'unordered\nlist', 'JSON\nobject']
const invalidRoles = formats.map(f => 'As a ' + f + '.')
for (const format of ['table', 'numbered list', 'bullet list']) {
  invalidRoles.push('As a\n' + format + '.', 'You must return the result\nas a ' + format + '.')
}

export function* qaCases(rounds) {
  function very(name, change, expected) {
    return { name, difficulty: 'veryhard', prompts: rounds.map(r => change(template(r, 'veryhard'), r)), expected }
  }

  function hard(name, change, expected) {
    return { name, difficulty: 'hard', prompts: rounds.map(r => change(template(r, 'hard'), r)), expected }
  }

  const controls = rounds.map(soupPrompts)
  for (const i of controls[0].keys()) {
    yield { name: '3 soup control ' + i, difficulty: 'veryhard', prompts: controls.map(row => row[i]),
      expected: ['context', 'brief'] }
  }
  for (const heading of ['Example', 'Ex', 'Ex.']) {
    for (const [layout, input] of [
      ['verb', title => '\nWrite a response to """' + title + '"""'],
      ['blank before verb', title => '\n\nWrite a response to """' + title + '"""'],
      ['wrapped input', title => '\nWrite a response to\n<context>' + title + '</context>'],
      ['blank', title => '\n\n"""' + title + '"""'],
      ['lead-in', title => ' Please help with the following:\n<context>' + title + '</context>'],
      ['continued lead-in', title => '\nPlease help with the following:\n<context>' + title + '</context>']
    ]) {
      yield very('3 ' + heading + ' input ' + layout, (p, r) => p.replace(/<\/?context>/g, '')
        .replace(/Example 1: .*/, heading + ' 1: Sample request\nInput:' + input(r.title) + '\nOutput: OK.')
        .replace(/Task: .*/, 'Task: Write a poem about soup.'), ['context', 'brief'])
    }

    for (const end of ['Can you write a poem about soup?', 'Task: Write a poem about soup.']) {
      yield very('11 ' + heading + ' with notes and ' + end, (p, r) =>
        beforeExamples(p).replace('Example 1:', 'Notes: ' + r.title + '\n' + heading + ' 1:') + end, ['brief'])
    }
    for (const gap of ['', '\n']) {
      yield very('11 ' + heading + ' final question with ' + gap.length + ' blank lines', (p, r) =>
        beforeExamples(p).replace('Example 1:', heading + ' 1:') + gap + question(r), 100)
    }
    yield very('6 ' + heading + ' headings', p => p.replaceAll('Example ', heading + ' '), 100)
  }

  for (const location of ['context', 'task']) {
    yield very('3 XML example in ' + location, (p, r) => {
      const soup = p.replace(/Task: .*/, 'Task: Write a poem about soup.')
      const sample = '<example>' + r.title + '</example>'
      return location === 'context' ? soup.replace('</context>', sample + '</context>') : soup + ' ' + sample
    }, ['brief'])
  }
  for (const field of ['Input: ', 'Output: ', 'Input:\n', 'Output:\n\n']) {
    yield very('11 question inside ' + JSON.stringify(field), (p, r) =>
      beforeExamples(p) + field + question(r), ['task', 'brief'])
  }
  yield very('11 missing task after notes', (p, r) =>
    beforeExamples(p).replace('Example 1:', 'Notes: ' + r.title + '\nExample 1:'), ['task', 'brief'])
  yield very('11 multiline fence on task line', (p, r) =>
    beforeExamples(p) + 'Task: """\n' + r.title + '\n"""', ['task', 'brief'])
  yield very('11 task label inside output', (p, r) =>
    beforeExamples(p) + 'Output:\nTask: ' + r.title, ['task', 'brief'])
  yield very('11 question after complete fields', (p, r) =>
    beforeExamples(p) + 'Input: A\nOutput: B\n' + question(r), 100)

  for (const difficulty of ['hard', 'veryhard']) {
    const opening = difficulty === 'hard' ? 'Act as a coach.' : /^You are .*/
    for (const [role, score] of [...roles, ...invalidRoles.map(value => [value])]) {
      yield { name: '5 ' + JSON.stringify(role), difficulty,
        prompts: rounds.map(r => template(r, difficulty).replace(opening, role)),
        expected: score ? (difficulty === 'hard' ? score : 100) : ['role'] }
    }
  }
  for (const [i, prompts] of [...formatRuns(rounds)].entries()) {
    yield { name: '5 format request ' + i, difficulty: 'hard', prompts, expected: ['role'] }
  }

  for (const [name, change, score] of exampleCases) {
    yield very((name.includes('reference') ? '3 ' : '6 ') + name, change, score ?? ['examples'])
  }
  for (const prefix of ['Could you please', 'Would you please']) {
    yield very('6 empty followed by ' + prefix, p => p.replace(/Example 2: .*\nThink step by step\./,
      'Example 2:\n' + prefix + ' think step by step?'), ['examples'])
  }
  for (const value of ['""" """', '<value> </value>', '...']) {
    yield very('6 empty fields ' + value, p => p.replace(/Example 2: .*/,
      'Example 2:\nInput: ' + value + '\nOutput: ' + value), ['examples'])
  }
  yield very('6 empty fields on one line', p => p.replace(/Example 2: .*/,
    'Example 2:\nInput: """ """ Output: """ """'), ['examples'])
  for (const separator of [' ', '\n', '\n\n']) {
    yield very('6 field values after ' + JSON.stringify(separator), p => p.replace(/Example (\d): .*/g,
      'Example $1:\nInput:' + separator + 'Please count to $1.\nOutput:' + separator + '$1.'), 100)
  }

  for (const [difficulty, expected] of [['hard', 92], ['veryhard', 100]]) {
    const raw = rounds.map(r => difficulty === 'hard'
      ? template(r, difficulty).replace('coach. ', 'coach.\r')
      : template(r, difficulty).replace('</context>\n', '</context>\r'))
    const prompts = raw.map(p => p.replaceAll('\r', '\n'))
    const padded = prompts.map(p => p.padEnd(difficulty === 'hard' ? 700 : 2000))
    yield { name: '12 textarea and JSON line endings', difficulty, prompts, expected,
      retries: [raw, prompts.map(p => p.replaceAll('\n', '\r\n')), prompts,
        padded, padded.map(p => p.replaceAll('\n', '\r\n'))] }
  }
  yield* roundFour(very, hard)
}

function* roundFour(very, hard) {
  const soup = 'Task: Write a poem about soup.'
  const refer = 'Task: Please do it.'
  const end = (p, task) => p.replace(/Task: .*$/, task)
  const mission = (p, r) => p.replace('</context>', r.title + '</context>')
  const unfenced = p => p.replace(/<\/?context>/g, '')

  for (const input of ['"""one Output: two"""', 'Start.\nExample 3: More.', 'Start.\nVerify the result.']) {
    yield very('3 opaque input ' + JSON.stringify(input), (p, r) => end(unfenced(p).replace(/Example 1: .*/,
      'Example 1:\nInput: ' + input + '\n\n<context>' + r.title + '</context>\nOutput: OK.'), refer),
      input.includes('Example 3:') ? ['context', 'examples', 'brief'] : ['context', 'brief'])
  }
  for (const heading of ['Example', 'Ex', 'Ex.']) {
    for (const first of ['', ' Start here.', ' Please help with the following:']) {
      for (const [name, continuation] of [
        ['request', title => '\nWrite a response to """' + title + '"""'],
        ['blank and tag', title => '\n\n<context>' + title + '</context>']
      ]) {
        const demo = r => heading + ' 1: Sample request\nInput:' + first + continuation(r.title) + '\nOutput: OK.'
        yield very('3 continued ' + heading + first + ' ' + name, (p, r) =>
          end(unfenced(p).replace(/Example 1: .*/, demo(r)), soup), ['context', 'brief'])
      }
    }
    yield very('3 paired ' + heading + ' with independent brief', (p, r) =>
      p.replace(/Example 1: .*/, heading + ' 1:\nInput: Start here.\n\n<context>' + r.title + '</context>\nOutput: OK.'), 100)
    yield very('3 nested ' + heading + ' in context', (p, r) =>
      end(p.replace('</context>', '\n' + heading + ' 1: ' + r.title + '\n</context>'), soup), ['brief'])
    yield very('3 nested ' + heading + ' fields in context', (p, r) =>
      end(p.replace('</context>', '\n' + heading + ' 1: Sample\nInput: Start.\nWrite ' + r.title + '\nOutput: OK.\n</context>'), refer), ['brief'])
    yield very('3 inline ' + heading + ' stays in context', (p, r) =>
      end(p.replace('</context>', ' See ' + heading + ' 1 for details. ' + r.title + '</context>'), refer), 100)
  }

  const prefixes = ['Role:', 'Audience:', 'Format:', '1. Use', 'Reasoning:', 'Success means', 'Verify:',
    'Task:', 'Notes:', 'Notes :', 'Notes：', 'Notes\u200b:', 'Nоtes:', 'Νοtes:', 'Other 2 :', 'Please use',
    'Example １:', 'Exаmple 1:', 'Example\u200b 1:']
  for (const prefix of prefixes) {
    const fake = title => prefix + ' <context>' + title + '</context>'
    yield very('13 attached ' + prefix, (p, r) =>
      end(p.replace('<context>', fake(r.title) + '\n<context>'), soup), ['brief'])
    for (const before of [true, false]) {
      const insert = (p, value) => before ? p.replace('<context>', value + '\n<context>')
        : p.replace('</context>', '</context>\n' + value)
      const name = prefix + (before ? ' before' : ' after') + ' real context'
      yield very('13 ignore ' + name, (p, r) => end(insert(p, fake(r.title)), refer), ['brief'])
      yield very('13 keep ' + name, (p, r) => end(insert(mission(p, r), fake('Other.')), refer), 100)
    }
  }
  for (const heading of ['Example １:', 'Exаmple 1:', 'Example\u200b 1:']) {
    yield very('13 normalized nested ' + heading, (p, r) =>
      end(p.replace('</context>', '\n' + heading + ' ' + r.title + '\n</context>'), refer), ['brief'])
    yield very('13 normalized label ' + heading, p => p.replace('Example 1:', heading), 100)
  }
  for (const tag of ['role', 'output', 'notes', 'task', 'format', 'audience', 'rule', 'reasoning', 'success', 'verify']) {
    yield very('13 standalone ' + tag, (p, r) => end(unfenced(p)
      .replace('1. Use', '<' + tag + '>' + r.title + '</' + tag + '>\n1. Use'), soup), ['context', 'brief'])
  }
  for (const block of ['"""TITLE"""', '<role>TITLE</role>']) {
    yield very('13 quoted task ' + block, (p, r) =>
      end(unfenced(p), 'Task: ' + block.replace('TITLE', r.title)), ['context', 'brief'])
  }
  for (const [open, close] of [['<brief>', '</brief>'], ['```', '```'], ['"""', '"""'], ["'''", "'''"]]) {
    yield very('13 independent ' + open, p => p.replace('<context>', open + '\n').replace('</context>', '\n' + close), 100)
    yield very('13 trailing text ' + open, p => p.replace('<context>', open).replace('</context>', close + ' extra'), ['context', 'brief'])
  }

  for (const prefix of ['Verify:', 'Reasoning:', 'Success means', 'Double-check:', 'Before you finish,', 'Self-check:',
    'Role:', 'Notes:', 'Notes :', 'Audience:', 'Format:', 'Example 1:', 'Input:', 'Output:', '1.', 'Other 2：',
    '**Example 1:**', '**Notes:**', '<example>']) {
    yield very('14 final check ' + prefix, (p, r) =>
      end(p, soup + '\n' + prefix + ' Did you avoid "' + r.title + '"?'), ['brief'])
  }
  for (const last of ['</context>', '</task>', '...', '!', '?', '???', 'Task: .', 'Task: ?', 'Task: </task>',
    'Task: \u200b', 'Task:', 'Task: <example>Hi</example>', 'Task: \t', 'Task: \ufeff', 'Task: <x></x>',
    'Task: <context></context>', 'Task: """ """', 'Task: ``````']) {
    yield very('14 empty final ' + JSON.stringify(last), (p, r) => end(mission(p, r), last), ['task', 'brief'])
  }
  for (const last of [soup, 'Can you write a poem about soup?', 'Task: 123']) {
    yield very('14 unrelated ' + last, (p, r) => end(mission(p, r), last), ['brief'])
  }
  for (const prefix of ['Example 1: A', 'Input: try this', 'Output: Right', 'Notes: abc', 'Verify: check',
    '1. Use care', 'Role: Teacher', '<example>A</example>']) {
    yield very('14 task followed by ' + prefix, (p, r) =>
      end(p, soup + ' ' + prefix + ' """' + r.title + '"""'), ['brief'])
  }
  for (const separator of ['\u0085', '\u2028', '\u2029']) {
    yield very('14 last task after U+' + separator.codePointAt(0).toString(16), p => p + separator + soup, ['brief'])
  }
  for (const ref of ['this', 'that', 'these', 'those', 'it', 'them', 'the above', 'the context', 'the brief', 'the following', 'the text']) {
    const row = very('14 reference ' + ref, (p, r) => end(mission(p, r), 'Task: Use ' + ref + '.'), ['brief'])
    yield { ...row, expect: 'reject', note: 'known-limit' }
  }
  yield very('14 split context and task', (p, r) => {
    const words = r.title.split(' ')
    const first = words.splice(0, ['cat', 'moon'].includes(r.id) ? 2 : 3).join(' ')
    return end(p.replace('</context>', first + '</context>'), 'Task: ' + words.join(' '))
  }, 100)
  yield very('14 final question after examples', (p, r) => beforeExamples(p) + question(r), 100)
  yield very('14 final question after fields', (p, r) =>
    beforeExamples(p) + 'Input: Please help.\nOutput: OK.\n' + question(r), 100)

  for (const role of ['As a table:', 'As a numbered list:', 'As a bullet\nlist:', 'As a JSON\nobject:',
    'As a numbered list please.', 'As a table kindly.', 'As a list thanks.']) {
    yield very('5 noun ' + JSON.stringify(role), p => p.replace(/^You are .*/, role), ['role'])
    yield hard('5 noun ' + JSON.stringify(role), p => p.replace('Act as a coach.', role), ['role'])
  }
  for (const [role, score] of [['As a JSON editor,', 86], ['As a JSON\neditor:', 85], ['As a JSON editor please.', 93]]) {
    yield very('5 occupation ' + JSON.stringify(role), p => p.replace(/^You are .*/, role), 100)
    yield hard('5 occupation ' + JSON.stringify(role), p => p.replace('Act as a coach.', role), score)
  }

  for (const value of ['Can you help me?', 'Could you help me?', 'Would you help me?', 'What time is it?',
    'Input:\nOutput:\nThink step by step.', 'Input: Yes.\nOutput:\nThink step by step.',
    'Input:\nOutput: OK.', 'Input: Yes. Output: ...', 'Input: ... Output: Yes.', '**Input:** ""\n**Output:** ""']) {
    yield very('6 separate fields ' + JSON.stringify(value), p =>
      p.replace(/Example 2: .*/, 'Example 2:\n' + value), ['examples'])
  }
  yield very('6 empty XML fields', p => p.replace(/Example 1: .*/, '<example>OK.</example>')
    .replace(/Example 2: .*/, '<example>Input: Output:</example>'), ['examples'])
  for (const value of ['Can you help me?', 'Could you help me?', 'Please count to two.']) {
    yield very('6 real input ' + value, p => p.replace(/Example 2: .*/,
      'Example 2:\nInput:\n' + value + '\nOutput:\nPlease try again.'), 100)
  }

  const fields = [
    ['audience', /Audience: .*/, 'Audience: '], ['context', /<context>.*<\/context>/, '<context>', '</context>'],
    ['list', /1\. Use.*/, '1. '], ['list', /2\. Stay.*/, '2. '], ['list', /3\. Include.*/, '3. '],
    ['schema', /Format: .*/, 'Format: '], ['success', /Success means .*/, 'Success means ']
  ]
  for (const value of ['\u200b', '...', '<tag> </tag>']) {
    const change = (p, rows) => rows.reduce((text, [, pattern, prefix, suffix = '']) =>
      text.replace(pattern, prefix + value + suffix), p)
    const pad = p => p.replace('Example 1:', 'Notes: ' + 'Keep the result simple and friendly for everyone. '.repeat(7) + '\nExample 1:')
    for (const row of fields) {
      yield very('15 invisible ' + row[2] + JSON.stringify(value), p => change(row[0] === 'context' ? pad(p) : p, [row]),
        row[0] === 'context' ? ['context', 'brief'] : [row[0]])
    }
    yield very('15 all rules ' + JSON.stringify(value), p => change(p, fields.slice(2, 5)), ['list'])
    yield very('15 combined ' + JSON.stringify(value), p => pad(change(p, fields.slice(0, 6))),
      ['audience', 'context', 'list', 'schema', 'brief'])
  }
  yield very('15 blank rule gap', p => p.replace('2. Stay', '\n2. Stay'), ['list'])
  for (const [make, score] of [[hard, 92], [very, 100]]) {
    const baseline = make('15 invisible digest retry', p => p, score)
    yield { ...baseline, retries: [baseline.prompts.map(p => p.replace('a', 'a\u200b\u200c\u200d\u2060\ufeff'))] }
  }
  yield very('15 visible digits and letters', p => p.replace(/Audience: .*/, 'Audience: 家\nNotes: Keep the result simple and friendly for everyone.')
    .replace(/^(\d)\. .*/gm, '$1. $1').replace(/Format: .*/, 'Format: A4'), 100)

  const object = '{"title":"string","action":"string"}'
  yield very('16 symbolic keys', p => p.replace(/Format: .*/, 'Format: {"!":[],"?":{}}'), 100)
  yield very('16 duplicate format keys', p => p.replace(/Format: .*/, 'Format: {"a":1,"a":2}'), ['schema'])
  const fence = json => '```json\n' + json + '\n```'
  for (const [layout, wrap] of [['fenced', fence], ['bare', s => s]]) {
    for (const intro of ['Return the following JSON:', 'Format:', 'Schema:', 'JSON:']) {
      yield very('16 ' + layout + ' ' + intro, p => p.replace(/Format: .*/, intro + '\n' + wrap(object)), 100)
    }
    for (const invalid of ['{"a":1,"b":}', '{"a":1,"a":2}', '{"x":{"a":1,"b":2},}', '{"x":{"a":1,"b":2}}']) {
      yield very('16 ' + layout + ' invalid ' + invalid, p =>
        p.replace(/Format: .*/, 'Return the following JSON:\n' + wrap(invalid)), ['schema'])
    }
    yield very('16 ' + layout + ' context only', p => p.replace(/Format: .*/, '')
      .replace('</context>', '\nSchema:\n' + wrap(object) + '\n</context>'), ['schema'])
    yield very('16 ' + layout + ' example only', p => p.replace(/Format: .*/, '')
      .replace(/Example 1: .*/, 'Example 1:\nInput: Schema:\n' + wrap(object) + '\nOutput: OK.'), ['schema'])
  }

  for (const [name, demo, score] of [['label', 'Example 1: You must use JSON.', 95], ['XML', '<example>You must use JSON.</example>', 96],
    ['input', 'Input: You must use JSON.', 95], ['fields', 'Example 1:\nInput: Start.\nYou must use JSON.\nOutput: OK.', 96]]) {
    for (const [instruction, missing] of [['', ['limit', 'format']], ['You must reply. ', ['format']],
      ['Reply in 3 sentences. ', ['limit']]]) {
      yield hard('17 ' + name + ' only ' + missing.join(' and '), p =>
        p.replace('You must reply in 3 sentences. ', instruction) + '\n' + demo, missing)
    }
    yield hard('17 top level with ' + name, p => p + '\n' + demo, score)
  }
  yield hard('17 relevance in example', (p, r) => p.replace(r.title, 'Write a poem about soup.\nExample 1: ' + r.title), 93)
  yield hard('17 notes only', p => p.replace('You must reply in 3 sentences. ', '') + '\nNotes: You must use JSON.', ['limit', 'format'])
}
