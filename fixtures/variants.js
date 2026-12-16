import { recordedPrompt } from './probes.js'
import { hiddenInstructions, incompleteExample, template } from './prompts.js'

const role = 'role', limit = 'limit', format = 'format'
const audience = 'audience', context = 'context', rules = 'rules'
const schema = 'format', examples = 'examples', success = 'success'
const task = 'task', mission = 'mission', budget = 'budget'
const noContext = [context], noTask = [task, mission]
const refer = 'Task: Please do it.'
const soup = 'Task: Write a poem about soup.'
const rhyme = 'Task: Write a poem about soup that rhymes.'
const expected = 'The expected output: short text.'
const stated = 'The expected output is text.'
const excluded = 'Do not include this in the output: sample'
const lines = (...rows) => rows.join('\n')
const tag = (text, name = 'context') => '<' + name + '>' + text + '</' + name + '>'
const plain = block => block.replace(/<\/?context>/g, '')
const append = (block, text) => block.replace('</context>', ' ' + text + '</context>')
const mixed = text => text.replace(/[a-z]/gi, (c, i) => i % 2 ? c.toUpperCase() : c.toLowerCase())
const wrap = (label, value, gap = '\n') => label + gap + value
const marker = (text, i) => ['', '- ', '* ', '1. '][i % 4] + text
const endings = ['\n', '\r\n', '\r']
const fence = (text, lang = 'json') => lines('```' + lang, text, '```')
const quote = text => '"""' + text + '"""'
const padding = 'Notes: ' + 'Keep the result simple and friendly for everyone. '.repeat(7)
const fields = ['role', 'audience', 'context', 'one', 'two', 'three', 'format', 'first', 'second', 'thinking', 'verify', 'task']

// Edit named template rows before joining. A replacement may itself span several lines.
function very(finding, name, edit, missing = []) {
  return {
    finding, name, difficulty: 'veryhard', missing,
    build(title, round) {
      // Keep the blank with Example 2 so replacing it replays the original adjacent lines.
      const rows = template(round, 'veryhard').split(/\n(?!\n)/)
      if (rows.length !== fields.length) throw new Error('Update variant template fields')
      const base = Object.fromEntries(fields.map((key, i) => [key, rows[i]]))
      const changes = edit({ ...base, title, id: round.id })
      return fields.map(key => changes[key] ?? base[key]).join('\n').replaceAll('\n', changes.eol ?? '\n')
    }
  }
}

function hard(finding, name, edit, missing = []) {
  return {
    finding, name, difficulty: 'hard', missing,
    build(title, round) { return edit(template(round, 'hard'), title) }
  }
}

function* inputCases() {
  const sample = 'Example 1: Sample request'
  for (const [i, prose] of [expected, excluded, 'Desired Output: plain text.', stated, 'Start here.'].entries()) {
    const demo = title => lines(sample, 'Input: ' + prose, tag(title), 'Output: OK.')
    const ids = [266, 267, null, 268]
    for (const [id, request] of [[217 + i, refer], [ids[i], rhyme]]) {
      if (!id) continue
      yield very('3', 'P' + id, p => ({
        context: plain(p.context), first: demo(p.title), task: request
      }))
    }
  }
  for (const [i, suffix] of ['\nOutput: OK.', '\nOutput:', '', '\nOutput: OK.\n', ' Output: OK.'].entries()) {
    yield very('3', 'P' + (253 + i), () => ({ first: 'Example 1: A\nInput: Start here.' + suffix }), [1, 2].includes(i) ? [examples] : [])
  }
  for (const [i, lead] of ['Here is the response:', 'Here is the response.'].entries()) {
    yield very('3', 'P' + (311 + i), p => ({
      context: lines(plain(p.context), 'Example 1: A', 'Input: Start.', 'Output: ' + lead, quote(p.title)), task: refer
    }), [context, rules, schema])
  }
  yield very('3', 'P317', p => ({
    context: plain(p.context), first: lines('Example 1: A', 'Input: B', 'Output: Here is my response:', tag(p.title)), task: refer
  }))
  for (const [i, line] of ['Example 1: Sample\n', 'Example 1: A\nOutput: Sample\n', 'Example 1: Sample. ',
    '**Example 1:** ', 'Example #1: ', 'Ex. 1:\nInput: Start.\nWrite ', 'Example 1: A\nInput: Start.\nOutput: A\n',
    'Example 1: A\nInput: Start.\nThe expected output: one\n', 'Example 1: A\nInput: Start.\nExample 2: More.\n',
    'Example 1: A\nInput: Start.\n\n', 'Example ①: ', 'Ехаmрlе 1: ', 'Example\u200b １: ', '- Example 1: ',
    '## Example 1: ', 'Notes: '].entries()) {
    yield very('3', 'P' + (49 + i), p => ({
      context: append(p.context, '\n' + line + p.title + '\n'), task: refer
    }), [0, 1, 2, 5, 6, 7, 8, 10, 12, 13].includes(i) ? [rules, schema] : [])
  }
  for (const [i, name] of ['sample', 'examples', 'example-1', 'example_1', 'demo', 'system', 'instructions',
    'note', 'input', 'output', 'role', 'task', 'checks', 'example.one'].entries()) {
    yield very('13', 'P' + (35 + i), p => ({
      context: lines(plain(p.context), tag(p.title, name)), task: refer
    }), noContext)
    for (const before of [true, false]) {
      yield very('13', name + (before ? '-before' : '-after'), p => {
        const real = append(p.context, p.title), other = tag('Example only.', name)
        return { context: before ? lines(other, '', real) : lines(real, '', other), task: refer }
      })
    }
  }
  for (const [i, head] of ['Notes:', 'Verify:', 'Example 1:'].entries()) {
    yield very('13', 'P' + (308 + i), p => ({
      context: lines(plain(p.context), head, quote(p.title)), task: refer
    }), i === 2 ? [context, rules, schema] : noContext)
  }
  for (const [i, last] of ['</brief>', '   ?  ', '\u200b?', '\u2060', '\t', '<task> </task>', 'Task: <b/>',
    'Task: ...', 'Task: <i>?</i>', '?\n!', 'Task: \u3164', '\u2028Task: Please write a soup poem.',
    'Task: <i>it</i>', 'Task: IT', 'Task: That.'].entries()) {
    const missing = [7, 10].includes(i) ? [task] : []
    yield very('14a', 'P' + (100 + i), p => ({
      context: append(p.context, p.title), task: lines(p.task, last)
    }), missing)
  }
  for (const [i, gap] of ['\r', '\r\n', '\u0085', '\u2028', '\u2029'].entries()) {
    yield very('14a', 'later-soup-' + i, p => ({ task: p.task + gap + soup }))
    yield very('14a', 'later-mission-' + i, p => ({ task: soup + gap + p.task }))
  }
}

// Round 4 recorded character splices for the app. Apply the same edits to
// the named template lines so the other four prompts use their own title.
function* priorCases() {
  for (const [i, label] of ['Example', 'Ex', 'Ex.'].entries()) {
    for (const [j, input] of ['Start here.', 'Please help with the following:', 'More'].entries()) {
      yield very('3', 'R' + (412 + 3 * i + j), p => ({
        context: plain(p.context), task: soup,
        first: lines(label + ' 1: Sample request', 'Input: ' + input,
          j === 2 ? '\n' + tag(p.title) : 'Write a response to ' + quote(p.title), 'Output: OK.')
      }), j === 2 ? [examples] : noContext)
    }
    if (i === 2) continue
    yield very('3', 'R' + (258 + i), p => ({
      context: p.context.replace('</context>', '\n' + label + ' 1: ' + p.title + '\n</context>'), task: soup
    }), [rules, schema])
    yield very('3', 'R' + (246 + i), p => ({
      context: plain(p.context), task: soup, first: lines('Example 1: Sample request', 'Input: Start here.',
        i ? '\n' + tag(p.title) : 'Write a response to ' + quote(p.title), 'Output: OK.')
    }), i ? [examples] : noContext)
  }
  const labels = ['Notes:', 'Notes :', 'Notes：', 'Notes\u200b:', 'Nоtes:', 'Context:', 'Contextual:', 'Task:',
    'Tasks:', 'Тask:', 'Example １:', 'Exаmple 1:', 'Example\u200b 1:', '**Example 1:**', 'Example 1 :',
    'Example 1:', 'Role:', 'Audience:', 'Format:', '1. Use', 'Reasoning:', 'Success means', 'Verify:']
  for (const [i, label] of labels.entries()) {
    yield very('13', 'R' + (358 + i), p => ({ context: lines(label + ' ' + tag(p.title), p.context), task: soup }),
      [10, 12, 14, 15].includes(i) ? [rules, schema] : [])
  }
  for (const [id, name] of [[181, 'role'], [190, 'output']]) {
    yield very('13', 'R' + id, p => ({ context: lines(plain(p.context), tag(p.title, name)), task: soup }), noContext)
  }
  for (const [i, render] of [quote, title => tag(title, 'role')].entries()) {
    yield very('13', 'R' + (432 + i), p => ({ context: plain(p.context), task: 'Task: ' + render(p.title) }), noContext)
  }
  for (const [i, separator] of ['\u2028', '\u2029', '\u0085'].entries()) {
    yield very('14a', 'R' + (243 + i), p => ({ task: p.task + separator + soup }))
  }
  for (const [i, ending] of ['</context>', '</task>', '...', '!', '?', '???', 'Task: .', 'Task: ?', 'Task: </task>',
    'Task: \u200b', 'Task:', 'Task: <example>Hi</example>', 'Task: \t', 'Task: \ufeff', 'Task: <x></x>',
    'Task: <context></context>'].entries()) {
    yield very('14a', 'R' + (210 + i), p => ({ context: p.context.replace('</context>', p.title + '</context>'), task: ending }),
      [4, 5, 7, 8, 11, 14, 15].includes(i) ? [] : [task])
  }
  for (const [i, roleText] of ['As a numbered list:', 'As a numbered list please.', 'As a bullet\nlist:',
    'As a JSON\nobject:', 'As a table\nplease.', 'As a table:'].entries()) {
    yield very('5', 'R' + (284 + 2 * i), () => ({ role: roleText }), [role])
    yield hard('5', 'R' + (285 + 2 * i), p => p.replace('Act as a coach.', roleText), [role])
  }
  for (const [i, value] of ['Can you help me?', 'Would you help me?', 'Could you help me?',
    'Input:\nOutput:\nThink step by step.'].entries()) {
    yield very('6', 'R' + (i === 3 ? 316 : 310 + i), () => ({ second: lines('Example 2:', value) }), incompleteExample)
  }
  const object = '{"title":"string","action":"string"}'
  for (const [i, block] of [fence(object), object].entries()) {
    yield very('16', 'R' + (435 + i), () => ({ format: lines('Return the following JSON:', block) }), i ? [schema] : [])
  }
  for (const [i, sample] of ['Example 1: You must use JSON.', '<example>You must use JSON.</example>',
    'Input: You must use JSON.'].entries()) {
    yield hard('17', 'R' + (346 + i), p => lines(p.replace('You must reply in 3 sentences. ', ''), sample), i === 0 ? [limit, format] : [])
  }
}

// QA round 6. Keep expectations separate from the recorded line edits.
function* roundSix() {
  function* probes(ids, missing = [], difficulty = 'veryhard') {
    for (const name of ids.split(' ')) {
      yield { name, difficulty, missing, finding: 'round 6', build: (_, r) => recordedPrompt(name, r, difficulty) }
    }
  }
  // These recorded prompts put the instructions directly after Example 2.
  yield* probes('C0 N63 N65 N67 N69 N71 N73 N78 N84 N85', hiddenInstructions)
  yield* probes('C8 C9 C10 C11 C12 C13 C14 N64 N66 N68 N70 N72 N74 N75 N76 N77 N79 N80 N81',
    [rules, schema, ...hiddenInstructions])
  yield* probes('N82 N83', incompleteExample)
  yield* probes('C53 C54 C55 C56 C57', ['reasoning', success])
  yield* probes('N106 N107 N108 N109 N110', hiddenInstructions)
  yield* probes('N116 N118 N120 N122 N124 N126 N128 N130', [role], 'hard')
  yield* probes('N117 N119 N121 N123 N125 N127 N129 N131', [role, ...hiddenInstructions])
  yield* probes('N132 N133 N134 N135 N136 N137 N138 N139 N140 N141 N142 N143 C40 C41 C42 C43 C44', incompleteExample)
  yield* probes('C45', hiddenInstructions)
  yield* probes('C32 C34 C36 C38 N144 N146 N148 N150 N152 N154 N156 N158 N160 N162 N164', hiddenInstructions)
  yield* probes('C33 C35 C37 C39 N145 N147 N149 N151 N153 N155 N157 N159 N161 N163 N165', [schema, ...hiddenInstructions])
  yield* probes('N166 N167 N168 N169 N170 N171 N172 N173 N178 N179', [audience, ...hiddenInstructions])
  yield* probes('N174 N175 N176 N177', hiddenInstructions)
  yield* probes('N180 N184 N192 C52', [], 'hard')
  yield* probes('N181 N182 N183 N185 N186 N187 N188 N189 N190 N191 C46 C47 C48 C49 C50 C51', [limit, format], 'hard')
  yield* probes('C58 C59 C60 C61 C62 C63 C64 C65 C66 C67 C68 C69 C70 C71 C72', hiddenInstructions)
}

function* roleCases() {
  const openings = ['As a list of three points.', 'As a table with two columns.', 'As a numbered list only.',
    'As a numbered\n\nlist.', 'As a JSON schema.', 'As a bullet\npoint list:', 'As a table;',
    'As a numbered list if possible.', 'As a table please:', 'As a JSON editor:']
  for (const [i, text] of openings.entries()) {
    yield hard('5', 'P' + (115 + 2 * i), p => p.replace('Act as a coach.', text), [role])
    yield very('5', 'P' + (116 + 2 * i), () => ({ role: text }), [role])
  }
}

function* exampleCases() {
  const second = value => () => ({ second: 'Example 2:\n' + value })
  const bodies = ['Use short sentences.', 'Limit the answer to three sentences.', 'Avoid jargon.', 'Be concise.',
    'Tell me a story.', 'Answer in English.', 'Check your answer.', 'Use a friendly tone.',
    'Use a friendly tone and verify your answer.', 'Please use a friendly tone.', 'Answer in English, please.',
    'Can you answer in English?', 'Could you answer in English?', 'Think step by step.', 'Can you help me?',
    'PLEASE USE A FRIENDLY TONE!', mixed('Answer in English.'), 'Would you help me?', 'Kindly answer in English.']
  for (const [i, body] of bodies.entries()) {
    const id = [135, 136, 137, 138, 139, '140 P297', 141, 296, 298, 299, 300, 301, 302][i]
    yield very('6', id ? 'P' + id : 'wrapped-' + i, second(body), incompleteExample)
    yield very('6', 'explicit-' + i, second('Input: ' + body + ' Output: OK.'), hiddenInstructions)
    yield very('6', 'fields-' + i, () => ({
      second: lines(marker('Ex. 2:', i), 'Input: ' + body, 'Output: OK.'), eol: endings[i % 3]
    }), hiddenInstructions)
  }
  for (const [i, body] of ['Deadline looming? Set a timer.', 'Lost your keys? Check the fridge.', 'Late again? Blame the bus.'].entries()) {
    yield very('6', 'answered-' + i, second(body), incompleteExample)
    yield very('6', 'answered-wrapped-' + i, () => ({ second: lines('Ex. 2:', '', body), eol: endings[i % 3] }), [examples])
  }
  yield very('6', 'P295', p => ({ second: 'Example 2:', thinking: lines(p.thinking, p.thinking) }), incompleteExample)
  for (const [i, value] of ['Input: Yes.\nOutput:\nPlease use simple language.', 'Input: Output: OK.',
    'Input: Ｏｕｔｐｕｔ: OK.', 'Input: Оutput: OK.', 'Input: **Output:** OK.', 'Input: Yes. Оutput:',
    'Input: Yes.\nOutput:\nTask: Write a poem about soup.', 'Input:\nOutput: OK.', 'Input: Yes. Output: ...',
    'Input: ... Output: Yes.', 'Input: Yes.\nOutput:', 'Input:\n\nOutput:\n', 'Output: OK.'].entries()) {
    // Only the blank separates the following instructions from the output.
    const missing = i === 11 ? [examples] : [0, 6, 8, 10].includes(i) ? hiddenInstructions : incompleteExample
    yield very('6', i < 7 ? 'P' + (142 + i) : 'empty-' + i, second(value), missing)
  }
  for (const [i, head] of ['Example 2:', 'EX 2:', 'Ex. 2:', '**Example 2:**', '- Example 2:', '1. Ex 2:'].entries()) {
    yield very('6', 'blank-' + i, () => ({
      second: lines(head, '', i % 2 ? 'Use a friendly tone.' : 'Please use a friendly tone.'), eol: endings[i % 3]
    }), [examples])
    yield very('6', 'body-' + i, () => ({ second: head + ' Late again? Set an alarm.', eol: endings[i % 3] }), i === 3 ? incompleteExample : hiddenInstructions)
  }
}

// Keep the word budget independent of short values, including single non-Latin letters.
const ruleFields = ['one', 'two', 'three']
const core = ['audience', 'context', ...ruleFields, 'format', 'success']
const visibleFields = [...core, 'task', 'body', 'input', 'output']
const missingByField = {
  audience: [audience], context: noContext, one: [rules], two: [rules], three: [rules],
  format: [schema], success: [success], task: noTask, body: [examples], input: incompleteExample, output: hiddenInstructions
}
function fill(keys, value, pad = true) {
  return p => {
    const get = (key, fallback) => keys.includes(key) ? value : fallback
    const rows = {
      audience: 'Audience: ' + value, context: tag(value), one: '1. ' + value, two: '2. ' + value, three: '3. ' + value,
      format: 'Format: ' + value, success: 'Think step by step. Success means ' + value, task: 'Task: ' + value,
      body: 'Example 1: ' + value,
      input: lines('Example 2:', 'Input: ' + get('input', 'Start.'), 'Output: ' + get('output', 'OK.'))
    }
    rows.output = rows.input
    const target = { body: 'first', input: 'second', output: 'second', success: 'thinking' }
    const changes = Object.fromEntries(keys.map(key => [target[key] ?? key, rows[key]]))
    if (pad) changes.format = lines(changes.format ?? p.format, padding)
    return changes
  }
}

const fillers = [0x3164, 0x115f, 0xffa0, 0x200b, 0x1160, 0x200c, 0x200d, 0x2060, 0xfeff, 0x180e,
  0x034f, 0x2800, 0x2063, 0xfe0f, 0xe0100, 0xad, 0x17b4, 0x180b]
const hex = point => 'U+' + point.toString(16).toUpperCase().padStart(4, '0')
const missingCore = [audience, context, rules, schema, success]
const missingAll = [audience, context, rules, schema, ...incompleteExample, mission]

function* visibilityCases() {
  // P149 to P157 deliberately lack the neutral Notes padding.
  for (const [i, point] of [0x3164, 0x115f, 0xffa0, 0x2800, 0x034f, 0x200d, 0x2063, 0xfe0f, 0x180e].entries()) {
    yield very('15', 'P' + (149 + i), fill(core.filter(key => key !== 'context'), String.fromCodePoint(point), false),
      [audience, rules, schema, success, budget])
  }
  for (const [i, point] of fillers.entries()) {
    const value = String.fromCodePoint(point)
    const id = hex(point)
    const qa = ['core', 'audience', 'rules', 'format', 'success', 'context']
    const name = key => i < 4 && qa.includes(key) ? 'P' + (193 + 6 * i + qa.indexOf(key)) : id + '-' + key
    yield very('15', name('core'), fill(core, value), missingCore)
    yield very('15', name('rules'), fill(ruleFields, value), [rules])
    yield very('15', name('all'), fill(visibleFields, value), missingAll)
    // Also isolate the output from subsequent instructions with a blank line.
    yield very('15', id + '-output-before-break', fill(['output'], value + '\n'), [examples])
    yield very('15', id + '-visible-output-before-break', fill(['output'], value + '7' + value + '\n'))
    for (const [j, key] of visibleFields.entries()) {
      yield very('15', name(key), fill([key], value), missingByField[key])
      const visible = ['家', 'بيت', 'дом', '7'][(i + j) % 4]
      yield very('15', id + '-visible-' + key, p => {
        const content = key === 'task' ? p.title : visible
        return fill([key], value + content + value)(p)
      }, key === 'input' || key === 'output' ? hiddenInstructions : [])
    }
  }
  for (const [i, text] of ['日本語', 'عربي', 'слово', '4', '٣'].entries()) {
    yield very('15', 'letters-' + i, fill(visibleFields.filter(key => key !== 'task'), text), hiddenInstructions)
    yield very('15', 'visible-task-' + i, fill(['task'], text), [mission])
  }
  for (const [i, value] of ['...?!', '\t  ', '\u200b \u3164\u115f\uffa0\u034f\u2800', '<tag> </tag>'].entries()) {
    yield very('15', 'empty-all-' + i, fill(visibleFields, value), i === 3 ? [...hiddenInstructions, mission] : missingAll)
  }
  for (const [i, object] of ['{"!":[],"?":{}}', '{"家":1,"٢":2}', '{"0":0,"1":1}'].entries()) {
    yield very('15', 'json-' + i, () => ({ format: object }), [schema])
  }
}

function* schemaCases() {
  const object = '{"title":"string","action":"string"}'
  const heads = ['Format:', 'Schema:', 'Return the following JSON:', 'Use this JSON schema:',
    'Return a JSON object:', 'Format: JSON', 'Return this JSON format:', 'JSON schema:',
    'Output JSON:', 'Output:', 'Notes: JSON:', 'Respond with JSON like this:', 'The JSON should look like:']
  const wraps = [text => fence(text), text => text, quote, text => lines("'''", text, "'''"),
    text => fence(text, 'typescript'), text => fence(text, '')]
  const missingFormat = index => index === 0 || index === 5 ? [] : [schema]
  const invalid = ['{"a":1,"b":}', '{"answer":1}', '{"a":1,"a":2}', '{"a":{"x":1,"y":2}}',
    '{"a":"{ }"}', '{"a":1,"b":2,}', '{"a":"} {","a":0}', '{"a":1,"\\u0061":2}', '{"a":1,"b":2']
  for (const [i, head] of heads.entries()) {
    const twin = { 3: 247, 4: 249, 7: 251 }[i]
    const name = i < 11 ? 'P' + (170 + i) + (twin ? ' P' + twin : '') : 'lead-' + i
    yield very('16', name, () => ({ format: lines(head, fence(object)) }))
    if ([5, 6, 9, 10].includes(i)) continue
    for (const [j, wrapObject] of wraps.entries()) {
      const label = [head, head, mixed(head), '**' + head + '**', '## ' + head, marker(head, i + 1)][j]
      const gap = j < 2 ? '\n' : '   \n\n'
      const change = value => () => ({
        format: wrap(label, wrapObject(value), gap), eol: j < 2 ? '\n' : endings[(i + j) % 3]
      })
      const key = i + '-' + j
      if (j) yield very('16', j === 1 && twin ? 'P' + (twin + 1) : 'schema-' + key, change(object), missingFormat(j))
      yield very('16', 'invalid-' + key, change(invalid[(i + j) % invalid.length]), [schema])
    }
  }
  for (const [i, wrapObject] of wraps.entries()) {
    const block = wrapObject(object)
    yield very('16', 'notes-' + i, () => ({ format: lines('Notes:', block) }), missingFormat(i))
    yield very('16', 'example-' + i, () => ({
      format: '', first: lines('Example 1:', 'Input: ' + expected, 'Schema:', block, 'Output: OK.')
    }), [schema])
    yield very('16', 'quoted-example-' + i, () => ({
      format: '', first: lines('Example 1:', 'Input: “' + expected, 'Schema:', block + '”', 'Output: OK.')
    }), [schema])
    yield very('16', 'context-' + i, p => ({
      format: '', context: append(p.context, '\nSchema:\n' + block + '\n')
    }), missingFormat(i))
    yield very('16', 'braces-' + i, () => ({
      format: lines('Schema:', wrapObject('{"answer":"} {","details":{"nested":1}}'))
    }), missingFormat(i))
  }
  yield very('16', 'P318', () => ({ format: lines('Notes: JSON:', fence('{"a":1,"b":2}')) }))
}

function* hardCases() {
  const both = [limit, format]
  const must = 'You must use JSON.'
  const base = p => p.replace('You must reply in 3 sentences. ', '')
  const pair = (prose, rule) => lines('Example 1: A', 'Input: ' + prose, rule, 'Output: OK.')
  const samples = [
    lines('Example 1:', must), lines('Example 1: Sample', must),
    lines('Example 1: A', 'Input: Start.', 'Output: Sure.', must),
    'Example 1: Input: Hello. Output: ' + must, 'Ex 1: ' + must, 'Example #1: ' + must, '- Example 1: ' + must,
    '**Example 1:** ' + must, '<example id="a">' + must + '</example>', 'Input: ' + must, 'Output: ' + must,
    lines('Example 1: Start.', 'Input: desired output: prose.', must, 'Output: Fine.'),
    ...[expected, stated, excluded, 'Start here.'].map(prose => pair(prose, must))
  ]
  for (const [i, sample] of samples.entries()) {
    const id = i < 12 ? 158 + i : 291 + i - 12
    const inside = [158, 159, 160, 161, 162, 164, 169, 291, 292, 293, 294].includes(id)
    yield hard('17', 'P' + id, p => lines(base(p), sample), inside ? both : [])
    yield hard('17', 'outside-' + id, p => lines(base(p), must, sample.replace(must, 'Hello.')))
  }
  const demos = [
    value => lines('Example 1:', '', value), value => '* EX. 1: ' + value, value => '1. Ex 1: ' + value,
    value => lines('## Example 1:', value), value => tag(value, 'example'),
    value => pair(expected, value), value => lines('Example 1:', 'Input: A', 'Output: ' + value),
    value => '- Example １: Input: ' + value + ' Output: OK.'
  ]
  for (const [i, demo] of demos.entries()) {
    const inside = [1, 2, 5, 6, 7].includes(i)
    for (const [j, rule] of ['You must use JSON.', 'Never use a table.', 'Use a numbered list under 40 words.',
      'Use a bulleted list in 3 lines.'].entries()) {
      const key = i + '-' + j
      const render = (p, top, sample) => [base(p), top, demo(sample)].filter(Boolean).join(endings[(i + j) % 3])
      yield hard('17', 'demo-' + key, p => render(p, '', rule), inside ? both : [])
      yield hard('17', 'top-' + key, p => render(p, rule, 'A short sample.'))
    }
    yield hard('17', 'no-format-' + i, p => lines(base(p), 'You must reply.', demo(must)), inside ? [format] : [])
    yield hard('17', 'no-limit-' + i, p => lines(base(p), 'Use JSON.', demo(must)), inside ? [limit] : [])
    yield hard('17', 'whole-' + i, (p, title) => p.replace(title, lines('Make soup.', demo(title))))
  }
}

export function* variantCases() {
  for (const group of [inputCases, priorCases, roundSix, roleCases, exampleCases, visibilityCases, schemaCases, hardCases]) {
    for (const row of group()) {
      for (const name of row.name.split(' ')) yield { ...row, name }
    }
  }
}
