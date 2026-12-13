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
}
