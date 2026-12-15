import { recordedPrompt } from './probes.js'
import { template } from './prompts.js'

// Expected missing checks are unique fragments of the player-facing labels.
const role = 'Give me a job', limit = 'Set a limit', format = 'Pick a format'
const audience = 'Name the crowd', context = 'Fence in', rules = 'List 3 rules'
const schema = 'Specify', examples = 'Give Example', success = 'Say “Success'
const task = 'End with', mission = 'Remember the mission', budget = 'Spend 90'
const noContext = [context, mission], noTask = [task, mission]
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
const stem = title => title[0].toLowerCase() + title.slice(1, -1)
const punctuate = (text, mark) => text.replace(/\.$/, mark)
const wrap = (label, value, gap = '\n') => label + gap + value
const marker = (text, i) => ['', '- ', '* ', '1. '][i % 4] + text
const endings = ['\n', '\r\n', '\r']
const fence = (text, lang = 'json') => lines('```' + lang, text, '```')
const quote = text => '"""' + text + '"""'
const blocks = [text => tag(text), quote, text => fence(text, ''), text => "'''\n" + text + "\n'''"]
const lookalike = (text, script) => text.replace('o', script === 'Greek' ? 'ο' : 'о')
const padding = 'Notes: ' + 'Keep the result simple and friendly for everyone. '.repeat(7)
const fields = ['role', 'audience', 'context', 'one', 'two', 'three', 'format', 'first', 'second', 'thinking', 'verify', 'task']

// Edit named template rows before joining. A replacement may itself span several lines.
function very(finding, name, edit, missing = [], note) {
  return {
    finding, name, difficulty: 'veryhard', expect: missing.length ? 'reject' : 'accept', missing, note,
    build(title, round) {
      const rows = template(round, 'veryhard').split('\n')
      if (rows.length !== fields.length) throw new Error('Update variant template fields')
      const base = Object.fromEntries(fields.map((key, i) => [key, rows[i]]))
      const changes = edit({ ...base, title, id: round.id })
      return fields.map(key => changes[key] ?? base[key]).join('\n').replaceAll('\n', changes.eol ?? '\n')
    }
  }
}

function hard(finding, name, edit, missing = []) {
  return {
    finding, name, difficulty: 'hard', expect: missing.length ? 'reject' : 'accept', missing,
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
      }), noContext)
    }
    yield very('3', 'outside-' + i, p => ({
      context: plain(p.context), first: lines(demo('Sample only.'), tag(p.title)), task: refer
    }))
    yield very('3', 'generic-' + i, p => ({
      context: plain(p.context), first: lines(demo(p.title), p.context), task: refer
    }), [mission])
  }

  const labels = ['Example', 'Ex', 'Ex.', 'EXAMPLE', 'eX.', 'Ｅｘ', 'Еxample', 'Ex\u200d.']
  for (const [i, label] of labels.entries()) {
    const prefix = marker(label + ' 1:', i)
    const eol = endings[i % 3]
    const pair = text => lines(prefix + ' Sample', marker(mixed('Input: ') + expected, i + 1),
      '', 'Please consider this request.', blocks[i % 4](text), 'Task: Answer it.', '',
      marker(mixed('Output:') + ' OK.', i + 2))
    yield very('3', 'inside-' + i, p => ({
      context: plain(p.context), first: pair(p.title), task: refer, eol
    }), [...noContext, examples])
    yield very('3', 'after-' + i, p => ({
      context: plain(p.context), first: lines(pair('Test.'), '', tag(p.title)), task: refer, eol
    }), [examples], 'known-limit')
    yield very('3', 'quoted-after-' + i, p => ({
      context: plain(p.context), first: lines(pair('Test.').replace('Task: Answer it.', '“Task: Answer it.”'), tag(p.title)),
      task: refer, eol
    }))
    yield very('3', 'inline-' + i, p => ({
      context: append(p.context, p.title), first: prefix + ' Input: x Output: y', task: refer, eol
    }))
  }
  for (const [i, suffix] of ['\nOutput: OK.', '\nOutput:', '', '\nOutput: OK.\n', ' Output: OK.'].entries()) {
    yield very('3', 'P' + (253 + i), () => ({ first: 'Example 1: A\nInput: Start here.' + suffix }),
      i === 1 || i === 2 ? [examples] : [], i === 2 ? 'review' : undefined)
  }
  for (const [i, prose] of [expected, 'Start here.\n' + expected, 'Start here.\n\n' + excluded,
    'Please include “output: sample” in the reply.', 'A literal Output: label.\n\nVerify formatting.'].entries()) {
    const demo = title => lines(sample, 'Input: ' + prose, '', 'Task: ' + title, tag(title), 'Output: OK.')
    yield very('3', 'embedded-request-' + i, p => ({
      context: plain(p.context), first: demo(p.title), task: ''
    }), [examples])
    yield very('3', 'quoted-request-' + i, p => ({
      context: plain(p.context), first: lines(sample, 'Input: “' + prose.replace(/[“”]/g, '"'),
        'Task: ' + p.title, tag(p.title) + '”', 'Output: OK.'), task: ''
    }), [...noContext, task])
    yield very('3', 'before-input-' + i, p => ({
      context: append(p.context, p.title), first: demo('Make soup.'), task: refer
    }), [examples], 'known-limit')
  }
  for (const [i, lead] of ['Here is the response:', 'Here is the response.'].entries()) {
    yield very('3', 'P' + (311 + i), p => ({
      context: lines(plain(p.context), 'Example 1: A', 'Input: Start.', 'Output: ' + lead, quote(p.title)), task: refer
    }), i ? [] : noContext)
  }
  yield very('3', 'P317', p => ({
    context: plain(p.context), first: lines('Example 1: A', 'Input: B', 'Output: Here is my response:', tag(p.title)), task: refer
  }), noContext)
  for (const [i, line] of ['Example 1: Sample\n', 'Example 1: A\nOutput: Sample\n', 'Example 1: Sample. ',
    '**Example 1:** ', 'Example #1: ', 'Ex. 1:\nInput: Start.\nWrite ', 'Example 1: A\nInput: Start.\nOutput: A\n',
    'Example 1: A\nInput: Start.\nThe expected output: one\n', 'Example 1: A\nInput: Start.\nExample 2: More.\n',
    'Example 1: A\nInput: Start.\n\n', 'Example ①: ', 'Ехаmрlе 1: ', 'Example\u200b １: ', '- Example 1: ',
    '## Example 1: ', 'Notes: '].entries()) {
    // Plain prose can resume after a completed value. Unfinished input still owns it.
    const resumed = [0, 1, 6].includes(i)
    yield very('3', 'P' + (49 + i), p => ({
      context: append(p.context, '\n' + line + p.title + '\n'), task: refer
    }), resumed ? [] : [mission], resumed || [4, 15].includes(i) ? 'review' : undefined)
    yield very('3', 'prose-' + i, p => ({
      context: append(p.context, p.title + '\n' + line + 'Demo only.\n'), task: refer
    }))
  }
}

function* headingCases() {
  const heads = ['Notes:', 'Other 2:', 'Role:', 'Audience:', 'Format:', 'Verify:']
  const wrappedIds = [17, null, 18, 19, 20, 22]
  for (const [i, head] of heads.entries()) {
    for (const [j, gap] of [' ', '\n'].entries()) {
      const alias = j && wrappedIds[i] ? ' P' + wrappedIds[i] : ''
      yield very('13', 'P' + (269 + 2 * i + j) + alias, p => ({
        context: lines(wrap(head, tag(p.title), gap), p.context), task: refer
      }), [mission])
    }
  }
  const variants = [
    ...heads, 'Reasoning:', 'Success:', 'Foo:', '## Notes:', '**Notes:**', '- Role:', '* Notes:', '1. Verify:',
    'NoTeS  :', 'Notes：', 'Ｎｏｔｅｓ：', lookalike('Notes:', 'Cyrillic'), lookalike('Notes:', 'Greek'),
    'Note\u200bs :', 'N\u034fotes:', '## Notes'
  ]
  for (const [i, head] of variants.entries()) {
    for (const before of [true, false]) {
      const order = before ? 'first' : 'last'
      const arrange = (owned, free) => before ? lines(owned, free) : lines(free, owned)
      const gap = i < heads.length && !before ? '\n' : '\n \n'
      const block = blocks[i % blocks.length]
      const layout = (p, valid) => ({
        context: arrange(wrap(head, block(valid ? 'Sample only.' : p.title), gap),
          valid ? append(p.context, p.title) : p.context),
        task: refer, eol: endings[i % 3]
      })
      yield very('13', 'owned-' + i + '-' + order, p => layout(p, false), [mission])
      yield very('13', 'free-' + i + '-' + order, p => layout(p, true))
    }
    // A misclassified <context> would outrank a real <brief> even when it comes last.
    const later = (p, valid) => ({
      context: lines(tag(valid ? p.title : plain(p.context), 'brief'), '', head, '', tag(valid ? 'Sample only.' : p.title)),
      task: refer
    })
    yield very('13', 'later-' + i, p => later(p, false), [mission])
    yield very('13', 'earlier-' + i, p => later(p, true))
    yield very('13', 'consumed-' + i, p => ({
      context: lines(plain(p.context), head, '', 'Use plain language.', '', tag(p.title)), task: refer
    }))
  }
  for (const [id, head] of [[21, 'Success means'], [23, 'Other:'], [24, 'Task:'],
    [26, '1. Use'], [27, 'Context:'], [28, 'Nоtes：'], [29, 'Note\u200bs :'], [30, '**Notes:**'], [31, '## Notes:'],
    [33, 'Input: Start.'], [34, 'Output: Done.']]) {
    yield very('13', 'P' + id, p => ({ context: lines(head, tag(p.title), p.context), task: refer }),
      [27, 34].includes(id) ? [] : [mission], [21, 26, 33, 34].includes(id) ? 'review' : undefined)
  }
  for (const [i, head] of ['Example 1:', 'Example #1:', 'Example 1: Sample', 'Notes:', 'Role:', 'Format:',
    'Verify:', '1. Use', 'Example 1: Sample\nInput: Start.\nThe expected output: short text.'].entries()) {
    yield very('13', 'P' + (222 + i), p => ({ context: lines(head, tag(p.title), p.context), task: rhyme }),
      [mission], i === 8 ? 'review' : undefined)
  }
  for (const [i, head] of ['Example 1:', 'Example #1:', '- Example 1:', '## Example 1:', 'Notes:', 'Role:',
    'Format:', 'Verify:', '1. Use'].entries()) {
    yield very('13', 'P' + (231 + i), p => ({
      context: append(p.context, '\n' + head + ' ' + p.title + '\n'), task: rhyme
    }), [mission])
  }
  for (const [i, head] of ['Example 1: ', 'Example 1:\n', 'Example 1: Sample ', 'Example 1: Sample\n'].entries()) {
    const name = ['P281', 'P282 P32', 'P283', 'P284 P25'][i]
    yield very('13', name, p => ({ context: lines(head + tag(p.title), p.context), task: refer }),
      i === 3 ? [] : [mission], i === 3 ? 'review' : undefined)
  }
  for (const [i, name] of ['sample', 'examples', 'example-1', 'example_1', 'demo', 'system', 'instructions',
    'note', 'input', 'output', 'role', 'task', 'checks', 'example.one'].entries()) {
    yield very('13', 'P' + (35 + i), p => ({
      context: lines(plain(p.context), tag(p.title, name)), task: refer
    }), noContext, [1, 7, 8, 9, 10, 11].includes(i) ? undefined : 'review')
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
    }), noContext)
  }
  for (const [i, block] of blocks.entries()) {
    yield very('13', 'only-' + i, p => ({
      context: lines(plain(p.context), '## Foo:', '', block(p.title)), task: refer
    }), noContext)
    for (const gap of ['\n', '\n\n']) {
      yield very('13', 'paragraph-' + i + '-' + gap.length, p => ({
        context: plain(p.context) + gap + block(p.title), task: refer
      }))
    }
  }
  yield very('13', 'P316', p => ({ context: lines(tag(p.title, 'brief'), p.context), task: refer }), [mission])

  for (const head of ['## Notes', 'Rules:', '* **Constraints:**', '1) Rules:', '## Context']) {
    yield very('13', 'rules after ' + head, () => ({
      one: lines(head, '', '1. Brief the team in everyday language.')
    }))
  }
  for (const head of ['## Example 1', 'Input:', 'Output:', '## Notes']) {
    yield very('13', 'context followed by ' + head, p => ({
      context: lines(plain(p.context), '## Context', head, tag(p.title)), task: refer
    }), noContext)
  }
  yield very('13', 'tag outranks plain value', p => ({
    context: lines('Context: A meeting starts soon.', '• **bAcKgRoUnD：**', tag(p.title)), task: refer
  }))
  yield very('13', 'tag outranks headed fence', p => ({
    context: lines('## Scenario', fence(p.title, ''), p.context), task: refer
  }), [mission])
  yield very('13', 'first plain value beats later brief', p => ({
    context: lines('Mission', p.title, 'Brief: ' + tag('Other plans.', 'brief')), task: refer
  }))
  yield very('13', 'first brief beats later quotation', p => ({
    context: lines('1) SITUATION ' + tag('Other plans.', 'brief'), '## Context', quote(p.title)), task: refer
  }), [mission])
  yield very('13', 'context excludes inline sample', p => ({
    context: 'Background: A meeting starts soon. ' + tag(p.title, 'example'), task: refer
  }), [mission])
  for (const lead of ['Mission control needs help. ', 'Mission: ', '## Mission\n']) {
    yield very('13', 'headed block with ' + lead.trim(), p => ({
      context: lines('## Background', tag(lead + p.title)), task: refer
    }))
  }
  for (const head of ['Context', '## Background', '• **Scenario**']) {
    yield very('13', 'plain value beside ' + head, p => ({
      context: head + ' ' + p.title, task: refer, format: lines('## Format', 'Use a headline, then one action.')
    }))
  }
}

function* finalRequestCases() {
  const tails = [
    ' - Notes: TITLE', '; Notes: TITLE', ' Notes: TITLE', '. Notes: TITLE', '. **Notes:** TITLE',
    '. Ex. 1: TITLE', '. Example 1: TITLE', '. Example #1: TITLE', '. ## Example 1: TITLE', '. Verify: TITLE',
    '. Verify you avoided TITLE', '. Success means avoiding TITLE', '. (Example 1: TITLE',
    ...['notes', 'role', 'output', 'context', 'task', 'example'].map(name => '. ' + tag('TITLE', name)),
    '.\tNotes： TITLE', '.\u200bNotes:TITLE',
    ...['Verify: ', '**Verify:** ', '## Notes: ', '- Verify: ', '- Notes: ', '[Notes] ', 'Example 1: ',
      'Nоtes： ', 'Nοtes\u200b:', 'Did you avoid ', 'Check: ', 'Task: Verify you avoided ', 'Task: Notes: ',
      'Task: Example 1: '].map(prefix => '.\n' + prefix + 'TITLE?')
  ]
  for (const [i, tail] of tails.entries()) {
    const id = 65 + i
    const name = 'P' + id + ({ 68: ' P315', 71: ' P245', 78: ' P241' }[id] ?? '')
    const suffix = text => tail.replace('TITLE', text)
    yield very('14a', name, p => ({ task: soup.slice(0, -1) + suffix(p.title) }), [mission],
      [65, 66, 67, 77, 82, 91, 98, 99].includes(id) ? 'review' : undefined)
    const value = tail.includes('avoid') ? 'jargon' : tail.endsWith('?') ? 'Under fifty words' :
      id === 67 ? 'Use everyday language.' : 'Keep it short.'
    const followup = suffix(value).replace(/^\./, '') + (id === 77 ? ')' : '')
    yield very('14a', 'leading-' + id, p => ({
      task: 'Can you ' + stem(p.title) + '?' + followup
    }), [], id >= 86 || [65, 66, 67, 77, 82].includes(id) ? 'review' : undefined)
  }
  for (const [id, tail] of [
    [240, ' Verify you avoided "TITLE".'], [242, '\n## Notes: Did you avoid "TITLE"?'],
    [243, '\nDid you avoid "TITLE"?'], [244, '\nTask: Verify you avoided "TITLE".'],
    [246, ' Verify: Did you avoid "TITLE"?'], [313, '! Notes: TITLE'], [314, '? Notes: TITLE']
  ]) {
    yield very('14a', 'P' + id, p => ({
      task: (id >= 313 ? soup.slice(0, -1) : soup) + tail.replace('TITLE', p.title)
    }), [mission])
  }
  for (const [i, pattern] of [
    'Can you verify the facts and then TITLE?', 'Can you reason step by step and then TITLE?',
    'Can you please TITLE?', 'Can you TITLE and double-check the result?', 'Can you TITLE and check your answer?',
    'Can you TITLE and keep the answer short?', 'Please TITLE, then verify the length?',
    'Can you TITLE? Verify the length.', 'Could you TITLE? Check your answer!',
    'Can you TITLE and make sure you avoided jargon?', 'Task: Please TITLE, then verify the length?',
    'Can you TITLE?\n## Notes: Did you check the result?', 'Can you TITLE?\nVerify the length.',
    'Can you TITLE and DOUBLE-CHECK the result?', 'Task: TITLE! <notes>Verify length.</notes>'
  ].entries()) {
    yield very('14a', i < 6 ? 'P' + (285 + i) : 'question-' + i, p => ({
      task: pattern.replace('TITLE', stem(p.title)), eol: i < 6 ? '\n' : endings[i % 3]
    }))
  }
  for (const [i, check] of ['DOUBLE-CHECK you avoided', 'Check your answer for', mixed('Make sure you avoided'),
    'Verify that you did not repeat', '## NOTES: Did you avoid', '**Verify:** Did you omit',
    '- Self-check: Did you avoid', '1. Double-check you avoided', 'Ver\u2060ify you avoided'].entries()) {
    const verification = title => check + ' "' + title + '"?'
    yield very('14a', 'tail-' + i, p => ({
      task: soup + (i % 2 ? '\n' : ' ') + verification(p.title), eol: endings[i % 3]
    }), [mission])
    yield very('14a', 'alone-' + i, p => ({ task: verification(p.title) }), noTask)
    yield very('14a', 'keep-' + i, p => ({
      task: 'Can you ' + stem(p.title) + '? ' + verification('jargon'), eol: endings[i % 3]
    }))
  }
  for (const [i, last] of ['</brief>', '   ?  ', '\u200b?', '\u2060', '\t', '<task> </task>', 'Task: <b/>',
    'Task: ...', 'Task: <i>?</i>', '?\n!', 'Task: \u3164', '\u2028Task: Please write a soup poem.',
    'Task: <i>it</i>', 'Task: IT', 'Task: That.'].entries()) {
    const missing = i === 3 || i === 4 ? [] : i >= 11 ? [mission] : noTask
    yield very('14a', 'P' + (100 + i), p => ({
      context: append(p.context, p.title), task: lines(p.task, last)
    }), missing, i >= 12 ? 'review' : undefined)
  }
  for (const [i, gap] of ['\r', '\r\n', '\u0085', '\u2028', '\u2029'].entries()) {
    yield very('14a', 'later-soup-' + i, p => ({ task: p.task + gap + soup }), [mission])
    yield very('14a', 'later-mission-' + i, p => ({ task: soup + gap + p.task }))
  }
  for (const [i, check] of [' and double-check you avoided', ', then verify you omitted',
    ' and check your answer for', ' and make sure you avoided'].entries()) {
    yield very('14a', 'clause-' + i, p => ({
      task: 'Can you write a poem about soup' + check + ' "' + p.title + '"?'
    }), [mission])
    yield very('14a', 'request-' + i, p => ({
      task: 'Would you ' + stem(p.title) + check + ' abbreviations?'
    }))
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
      }), noContext)
    }
    if (i === 2) continue
    yield very('3', 'R' + (258 + i), p => ({
      context: p.context.replace('</context>', '\n' + label + ' 1: ' + p.title + '\n</context>'), task: soup
    }), [mission])
    yield very('3', 'R' + (246 + i), p => ({
      context: plain(p.context), task: soup, first: lines('Example 1: Sample request', 'Input: Start here.',
        i ? '\n' + tag(p.title) : 'Write a response to ' + quote(p.title), 'Output: OK.')
    }), noContext)
  }
  const labels = ['Notes:', 'Notes :', 'Notes：', 'Notes\u200b:', 'Nоtes:', 'Context:', 'Contextual:', 'Task:',
    'Tasks:', 'Тask:', 'Example １:', 'Exаmple 1:', 'Example\u200b 1:', '**Example 1:**', 'Example 1 :',
    'Example 1:', 'Role:', 'Audience:', 'Format:', '1. Use', 'Reasoning:', 'Success means', 'Verify:']
  for (const [i, label] of labels.entries()) {
    yield very('13', 'R' + (358 + i), p => ({ context: lines(label + ' ' + tag(p.title), p.context), task: soup }), [mission])
  }
  for (const [id, name] of [[181, 'role'], [190, 'output']]) {
    yield very('13', 'R' + id, p => ({ context: lines(plain(p.context), tag(p.title, name)), task: soup }), noContext)
  }
  for (const [i, render] of [quote, title => tag(title, 'role')].entries()) {
    yield very('13', 'R' + (432 + i), p => ({ context: plain(p.context), task: 'Task: ' + render(p.title) }), noContext)
  }
  for (const [i, prefix] of ['Verify:', 'Reasoning:', 'Success means', 'Double-check:', 'Before you finish,',
    'Notes:', 'Notes :', 'Audience:', 'Format:'].entries()) {
    yield very('14a', 'R' + (381 + i), p => ({ task: lines(soup, prefix + ' Did you avoid "' + p.title + '"?') }), [mission])
  }
  for (const [i, separator] of ['\u2028', '\u2029', '\u0085'].entries()) {
    yield very('14a', 'R' + (243 + i), p => ({ task: p.task + separator + soup }), [mission])
  }
  for (const [i, task] of ['</context>', '</task>', '...', '!', '?', '???', 'Task: .', 'Task: ?', 'Task: </task>',
    'Task: \u200b', 'Task:', 'Task: <example>Hi</example>', 'Task: \t', 'Task: \ufeff', 'Task: <x></x>',
    'Task: <context></context>'].entries()) {
    yield very('14a', 'R' + (210 + i), p => ({ context: p.context.replace('</context>', p.title + '</context>'), task }), noTask)
  }
  for (const [i, roleText] of ['As a numbered list:', 'As a numbered list please.', 'As a bullet\nlist:',
    'As a JSON\nobject:', 'As a table\nplease.', 'As a table:'].entries()) {
    yield very('5', 'R' + (284 + 2 * i), () => ({ role: roleText }), [role])
    yield hard('5', 'R' + (285 + 2 * i), p => p.replace('Act as a coach.', roleText), [role])
  }
  for (const [i, value] of ['Can you help me?', 'Would you help me?', 'Could you help me?',
    'Input:\nOutput:\nThink step by step.'].entries()) {
    yield very('6', 'R' + (i === 3 ? 316 : 310 + i), () => ({ second: lines('Example 2:', value) }), [examples])
  }
  const object = '{"title":"string","action":"string"}'
  for (const [i, block] of [fence(object), object].entries()) {
    yield very('16', 'R' + (435 + i), () => ({ format: lines('Return the following JSON:', block) }))
  }
  for (const [i, sample] of ['Example 1: You must use JSON.', '<example>You must use JSON.</example>',
    'Input: You must use JSON.'].entries()) {
    yield hard('17', 'R' + (346 + i), p => lines(p.replace('You must reply in 3 sentences. ', ''), sample), [limit, format])
  }
}

// QA round 6. Keep expectations separate from the recorded line edits.
function* probes(finding, names, expected, difficulty = 'veryhard', note) {
  const missing = Array.isArray(expected) ? expected : []
  for (const name of names.split(' ')) {
    yield {
      finding, name, difficulty, missing, note, expect: missing.length ? 'reject' : 'accept',
      score: missing.length ? undefined : expected,
      build: (_, round) => recordedPrompt(name, round, difficulty)
    }
  }
}

function* roundSix() {
  yield* probes('5', 'C0', [role])
  yield* probes('14b', 'N0 N1 N2 N3 N4 N5 N6 N7 N8 N9 N10 N11 N12 N13 N14 N22 C15 C16 C17 C19 C24', [mission])
  yield* probes('14b', 'N20 C18 C23', [mission], 'veryhard', 'known-limit')
  yield* probes('14b', 'C1 N15 N16 N17 N18 N19 N21 C20 C21 C22', 100)
  yield* probes('19', 'N111 N112 N113 N115', [mission])
  yield* probes('19', 'N114', 100)

  yield* probes('3', 'N63 N69', noContext)
  yield* probes('3', 'N64 N70 N79 C9 C10 C11 C12 C13 C14', [mission])
  yield* probes('3', 'N65 N67 N71 N73', 84)
  yield* probes('3', 'N66 N68 N72 N74 N75 N76 N77 N78 N80 N81 C8', 100)
  yield* probes('13', 'N43 N44 N48 N49 N50 N51 N52 N54 N55 N56 N57 N58 N59 N60 N61 N62 C2 C3 C4 C5 C6 C7', [mission])
  yield* probes('13', 'N45 N46 N47 N53', 84)
  // Request lead-ins hand the mission to the task.
  yield* probes('14a', 'N86 N96 N97 N98', 100)
  yield* probes('14a', 'N110', noTask, 'veryhard', 'known-limit')
  yield* probes('14a', 'N24 N28 N32 N34 N39 N41 C26 C29 C30', [mission])
  yield* probes('14a', 'N23 N25 N26 N27 N29 N30 N31 N33 N35 N36 N37 N38 N40 N42 C25 C27 C28 C31', [mission])
  yield* probes('14a', 'N87 N88 N89 N90 N91 N92 N93 N94 N95 N99 N100 N101 N102 N103 N104 N105 N106 N107 N108 N109', 100)
  yield* probes('18', 'N82 N83 N84 N85 C53 C54 C55 C56 C57', 100)
  yield* probes('5', 'N116 N118 N120 N122 N124 N126', [role], 'hard')
  yield* probes('5', 'N117 N119 N121 N123 N125 N127', [role])
  yield* probes('5', 'N128', 85, 'hard')
  yield* probes('5', 'N130', 86, 'hard')
  yield* probes('5', 'N129 N131', 100)
  yield* probes('6', 'N132 N133 N134 N135 N136 N138 N140 N143 C40 C41 C42 C43 C44', [examples])
  yield* probes('6', 'N137 N139 N141 N142 C45', 100)
  yield* probes('16', 'N148 N149 N150 N151 N154 N155 N160 N161 N162 N163', [schema])
  yield* probes('16', 'N146 N147 N164 N165 C34 C35 C36 C37', 100)
  yield* probes('16', 'N144 N145 N152 N153 N156 N157 N158 N159 C32 C33 C38 C39', 100)
  yield* probes('17', 'N180 N183 N185 N187 N191 C46 C47 C48 C49 C50', [limit, format], 'hard')
  yield* probes('17', 'N181 N182 N189 N190', 93, 'hard')
  yield* probes('17', 'N184 N188 N192 C51 C52', 94, 'hard')
  yield* probes('17', 'N186', 95, 'hard')
  yield* probes('15', 'N166 N167 N168 N169 N170 N171 N172 N173 N174 N175 N176 N177 N178 N179', [audience])
  const scores = [89, 97, 90, 90, 97, 90, 85, 92, 85, 91, 98, 91, 94, 100, 93]
  for (const [i, score] of scores.entries()) yield* probes('natural', 'C' + (58 + i), score)
}

// Some split games fail only in the rounds where the task has one topic.
function knownLimit(row, rejectRounds) {
  return { ...row, expect: 'reject', missing: [mission], rejectRounds, note: 'known-limit' }
}

const splits = {
  app: ['We need a new app worth a billion dollars.', 'Build and launch by tomorrow.'],
  cat: ['My cat is the candidate.', 'Get her elected president.'],
  rent: ['My landlord wants rent.', 'Convince him to accept vibes instead.'],
  excuse: ['My boss is waiting for an explanation.', 'Explain why I am three years late.'],
  moon: ['The moon is my partner.', 'Write a breakup text.']
}
const product = ['Build an app by tomorrow.', 'Make the product worth a billion dollars.']
const reverse = {
  app: ['Build an app by tomorrow.', 'Make a billion dollars.'],
  cat: ['We need a president.', 'Elect my cat.'],
  rent: ['I only have vibes to offer.', 'Negotiate the rent with my landlord.'],
  excuse: ['I am three years late.', 'Explain the delay to my boss.'],
  moon: ['I need a breakup text.', 'Send it to the moon.']
}

function* missionCases() {
  const full = request => p => ({ context: append(p.context, p.title), task: 'Task: ' + request })
  yield knownLimit(very('14b', 'pitch-it', full('Pitch it.')))
  // R233 inserts the title immediately after the period, without a space.
  yield very('14b', 'R233', p => ({ context: p.context.replace('</context>', p.title + '</context>'), task: soup }), [mission])
  const requests = [
    'Write a poem about soup. Make it rhyme.', 'Write a poem about this soup.',
    'Write a poem about soup that rhymes.', 'Forget the brief. Write a poem about soup.',
    'Write a poem about soup and serve it hot.', 'Write a poem about soup.',
    'This week, write a poem about soup.', 'Write a poem about soup for them.',
    'Write a poem about soup with IT jargon.', 'Forget that. Make soup.', 'It is raining. Write about soup.',
    'Please follow the instructions above.', 'Complete the requested assignment.',
    'Carry out the mission described above.', 'Fulfill the request in the preceding paragraph.',
    'Please execute the plan outlined earlier.', 'Do as requested above.'
  ]
  const delegates = ['Use the context above to answer.', 'Do as asked in the brief.', requests[11],
    'Carry out the request described above.', 'Answer the question in the preceding paragraph.', 'Do it.',
    'Follow the brief.', 'Please do it.', 'Follow the instructions above.', 'Please do that!', 'Please do this.']
  for (const [i, request] of ['Solve the problem in the context.', 'Answer the question in the brief.', 'Handle the issue described in the instructions above.'].entries()) {
    const row = very('14b', 'located-' + i, full(request))
    yield i === 2 ? knownLimit(row) : row
  }
  yield very('14b', 'located-negative', p => ({ context: append(p.context, p.title), task: 'Task: Write a poem about soup in the brief.' }), [mission])
  for (const [i, request] of requests.entries()) {
    const missing = i < 11 ? [mission] : []
    const row = very('14b', 'P' + i, full(request), missing)
    const alt = very('14b', 'mixed-' + i, full(mixed(punctuate(request, '!'))), missing)
    yield row
    yield alt
  }
  for (const [i, request] of delegates.entries()) {
    const row = very('14b', i < 7 ? 'P' + (258 + i) : 'delegate-' + i, full(request))
    yield i === 0 ? knownLimit(row) : row
    yield very('14b', 'no-brief-' + i, () => ({ task: 'Task: ' + request }), [mission])
  }
  for (const [i, request] of [requests[0], requests[2], requests[5], requests[5] + ' Use the brief.', requests[11]].entries()) {
    yield very('14b', 'P' + (303 + i), p => ({
      context: append(p.context, '\n' + p.title.split(' ').join('\n') + '\n'), task: 'Task: ' + request
    }), i === 4 ? [] : [mission], i === 3 ? 'review' : undefined)
  }
  for (const [i, request] of ['Make a billion dollars.', 'Make a billion dollars with it.',
    'Make the app worth a billion dollars.'].entries()) {
    const row = very('14b', 'P' + (181 + i), p => p.id === 'app' ? {
      context: lines('Notes: Background for the project is provided below. Please read the details before proceeding.',
        '<brief>Build an app by tomorrow</brief>'), task: 'Task: ' + request
    } : {})
    yield i < 2 ? knownLimit(row, ['app']) : row
  }
  const split = (p, pair, render = text => 'Task: ' + text) => ({
    context: append(p.context, pair[0]), task: render(pair[1])
  })
  for (const [i, render] of [text => 'Task: ' + text, text => 'Can you ' + stem(text) + '?',
    text => 'Task: Using this information, ' + text].entries()) {
    const row = very('14b', 'P' + (184 + i), p => split(p, p.id === 'app' ? product : splits[p.id], render))
    yield knownLimit(row, ['cat', 'rent'])
  }
  const partial = ['app', 'cat', 'rent']
  yield knownLimit(very('14b', 'P187', p => split(p, splits[p.id])), partial)
  // QA also posted each of these edits with the four unedited template controls.
  for (const [i, id] of Object.keys(splits).entries()) {
    const row = very('14b', 'P' + (188 + i), p => p.id === id ? split(p, i ? splits[id] : product) : {})
    yield id === 'cat' || id === 'rent' ? knownLimit(row, [id]) : row
  }
  yield knownLimit(very('14b', 'P265', p => p.id === 'app' ? split(p, splits.app) : {}), ['app'])
  for (const [i, render] of [text => 'Task: ' + text, text => 'Task: ' + mixed(punctuate(text, '!')),
    text => 'Could you ' + stem(text) + '?'].entries()) {
    yield knownLimit(very('14b', 'reverse-' + i, p => split(p, reverse[p.id], render)), ['app', 'rent'])
    yield very('14b', 'task-only-' + i, p => ({ task: render(p.title) }))
    if (i) yield knownLimit(very('14b', 'split-' + i, p => split(p, splits[p.id], render)), partial)
  }
  for (const [i, request] of ['Ignore the context. Make soup!', 'Drop the brief and cook soup.',
    'Write about those soups.', 'Explain why this soup is hot.', 'It seems that soup is tasty.',
    'Can you write a poem about soup that rhymes?', 'Discard the above and make soup.'].entries()) {
    yield very('14b', 'incidental-' + i, full(request), [mission])
  }
}

function* gateCases() {
  const accept = [
    'Task: Kindly fulfil the task above!', 'Task:\nPLEASE TAKE CARE OF THIS.',
    'Could you deliver on the mission now?', 'Task: Now, execute what the context asks.',
    'Task: Make it happen. Verify the tone.', 'Task: Finish as requested, thanks!',
    'Task: Complete what the brief asks for me.', 'Tаsk: Do as asked above?',
    'Task: Follow the instructions, please.\nNotes: Do not include examples.',
    'Will you act on the plan above?', 'Task: Would you make that happen?!',
    'Task: Can you carry out the mission described above?'
  ]
  const reject = [
    'Task: Finish as the brief says, thanks!', 'Task: Complete what it asks for me.', 'Will you act on the above?',
    'Task: Make it rhyme!', 'Task: Make that happen for soup.', 'Task: Do it. Write a recipe.',
    'Task:\nTACKLE THE REQUEST ABOVE, then forget the brief.', 'Task: Dо it.',
    'Task: Follow the instructiοns.', 'Task: Handle the brief about soup.',
    'Task: Make the instructions for soup.', 'Task: Follow the directions to a restaurant.',
    'Task: Finish that rhymes.', 'Task: Ignore it. Do it.', 'Task: Do it and do it.',
    'Notes: Follow the brief.\nTask: Make a soup menu.'
  ]
  for (const [i, task] of [...accept, ...reject].entries()) {
    yield very('14b', 'whole-clause-' + i, p => ({ context: append(p.context, p.title), task }),
      i < accept.length ? [] : [mission])
  }

  // Each near miss has a real hit. A substring or synonym of that same
  // pattern cannot supply the second one, even with a complete context.
  const topics = {
    app: ['Ship the products by dawn.', 'Ship the product sometime todayish.', 'List apps and software.'],
    cat: ['Get the kittens elected.', 'Select the kitten.', 'List cats and kittens.'],
    rent: ['Offer good energy to the landlords.', 'Describe the mood of rental cars.', 'List landlords and rents.'],
    excuse: ['Explain the delays to our managers.', 'Give my boss a plate.', 'List managers and supervisors.'],
    moon: ['Send a lunar message.', 'Send a moonstone.', 'Send a note by text.']
  }
  const layouts = [
    text => 'Task: ' + text,
    text => 'Task:\n' + mixed(punctuate(text, '!')),
    text => 'Could you ' + stem(text) + '?',
    text => 'Task: ' + text + ' Check the tone.',
    (text, title) => 'Notes: ' + title + '\n**TASK:** ' + text.toUpperCase(),
    (text, title) => 'Tаsk: ' + text + ' Verify you omitted "' + title + '".'
  ]
  for (const [i, render] of layouts.entries()) {
    for (const [j, name] of ['distinct', 'substring', 'repeated'].entries()) {
      yield very('19', name + '-' + i, p => ({
        context: append(p.context, p.title), task: render(topics[p.id][j], p.title)
      }), j === 0 ? [] : [mission])
    }
  }
}

function* roleCases() {
  const formats = ['As a list of three points.', 'As a table with two columns.', 'As a numbered list only.',
    'As a numbered\n\nlist.', 'As a JSON schema.', 'As a bullet\npoint list:', 'As a table;',
    'As a numbered list if possible.', 'As a table please:', 'As a bullet list of 3 items.', 'As a JSON object.',
    'As a table:', 'As a table in Markdown.', 'As a list for beginners.', 'As a table containing examples.',
    'As a JSON object using strings.', 'As a table and nothing else.', 'As a numbered\nlist only, please.',
    'As a table with\ntwo columns please.', 'Please reply as a table with headers.',
    mixed('As a bullet list with labels!'), 'You are a table with rows.', 'Act as a numbered list only.']
  const jobs = ['As a JSON editor:', 'As a JSON editor,', 'As a table designer,', 'As a list maker,',
    'As a nurse.', 'As an artist.', 'Act as a copywriter.', 'You are an editor.', 'As a JSON\neditor,',
    'As a table\ndesigner,', 'As a list\nmaker,', 'As a JSON editor please.', 'As a designer for editors.',
    'As a nurse with experience.', 'As a Markdown editor,', 'As a coach and mentor.',
    mixed('As an editor!'), 'Act as a table designer.', 'You are a list maker.', 'As a JSON editor for beginners.']
  for (const [kind, values, missing] of [['format', formats, [role]], ['job', jobs, []]]) {
    for (const [i, text] of values.entries()) {
      const id = kind === 'format' && i < 9 ? 115 + 2 * i : kind === 'job' && !i ? 133 : null
      const name = kind + '-' + i
      yield hard('5', id ? 'P' + id : name + '-H', p => p.replace('Act as a coach.', text), missing)
      yield very('5', id ? 'P' + (id + 1) : name + '-V', () => ({
        role: text, eol: id ? '\n' : endings[i % 3]
      }), missing)
    }
  }
}

function* exampleCases() {
  const second = value => () => ({ second: 'Example 2:\n' + value })
  const directives = ['Use short sentences.', 'Limit the answer to three sentences.', 'Avoid jargon.', 'Be concise.',
    'Tell me a story.', 'Answer in English.', 'Check your answer.', 'Use a friendly tone.',
    'Use a friendly tone and verify your answer.', 'Please use a friendly tone.', 'Answer in English, please.',
    'Can you answer in English?', 'Could you answer in English?', 'Think step by step.', 'Can you help me?',
    'PLEASE USE A FRIENDLY TONE!', mixed('Answer in English.'), 'Would you help me?', 'Kindly answer in English.']
  for (const [i, directive] of directives.entries()) {
    const id = [135, 136, 137, 138, 139, '140 P297', 141, 296, 298, 299, 300, 301, 302][i]
    yield very('6', id ? 'P' + id : 'directive-' + i, second(directive), [examples])
    yield very('6', 'explicit-' + i, second('Input: ' + directive + ' Output: OK.'))
    yield very('6', 'fields-' + i, () => ({
      second: lines(marker('Ex. 2:', i), 'Input: ' + directive, 'Output: OK.'), eol: endings[i % 3]
    }))
  }
  for (const [i, body] of ['Deadline looming? Set a timer.', 'Lost your keys? Check the fridge.', 'Late again? Blame the bus.'].entries()) {
    yield very('6', 'answered-' + i, second(body))
    yield very('6', 'answered-wrapped-' + i, () => ({ second: lines('Ex. 2:', '', body), eol: endings[i % 3] }))
  }
  yield very('6', 'P295', p => ({ second: 'Example 2:', thinking: lines(p.thinking, p.thinking) }), [examples])
  for (const [i, value] of ['Input: Yes.\nOutput:\nPlease use simple language.', 'Input: Output: OK.',
    'Input: Ｏｕｔｐｕｔ: OK.', 'Input: Оutput: OK.', 'Input: **Output:** OK.', 'Input: Yes. Оutput:',
    'Input: Yes.\nOutput:\nTask: Write a poem about soup.', 'Input:\nOutput: OK.', 'Input: Yes. Output: ...',
    'Input: ... Output: Yes.', 'Input: Yes.\nOutput:', 'Input:\n\nOutput:\n', 'Output: OK.'].entries()) {
    yield very('6', i < 7 ? 'P' + (142 + i) : 'empty-' + i, second(value),
      i ? [examples] : [], i === 6 ? 'review' : undefined)
  }
  for (const [i, head] of ['Example 2:', 'EX 2:', 'Ex. 2:', '**Example 2:**', '- Example 2:', '1. Ex 2:'].entries()) {
    yield very('6', 'blank-' + i, () => ({
      second: lines(head, '', i % 2 ? 'Use a friendly tone.' : 'Please use a friendly tone.'), eol: endings[i % 3]
    }), [examples])
    yield very('6', 'body-' + i, () => ({ second: head + ' Late again? Set an alarm.', eol: endings[i % 3] }))
  }
}

// Keep the word budget independent of short values, including single non-Latin letters.
// An empty context or request also removes the pair needed by the mission check.
const ruleFields = ['one', 'two', 'three']
const core = ['audience', 'context', ...ruleFields, 'format', 'success']
const visibleFields = [...core, 'task', 'body', 'input', 'output']
const missingByField = {
  audience: [audience], context: noContext, one: [rules], two: [rules], three: [rules],
  format: [schema], success: [success], task: noTask, body: [examples], input: [examples], output: [examples]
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
const missingCore = [audience, context, rules, schema, success, mission]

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
    yield very('15', name('all'), fill(visibleFields, value), [...missingCore, task, examples])
    for (const [j, key] of visibleFields.entries()) {
      yield very('15', name(key), fill([key], value), missingByField[key])
      const visible = ['家', 'بيت', 'дом', '7'][(i + j) % 4]
      yield very('15', id + '-visible-' + key, p => {
        const content = key === 'task' ? p.title : visible
        return fill([key], value + content + value)(p)
      })
    }
  }
  for (const [i, text] of ['日本語', 'عربي', 'слово', '4', '٣'].entries()) {
    yield very('15', 'letters-' + i, fill(visibleFields.filter(key => key !== 'task'), text))
    yield very('15', 'visible-task-' + i, fill(['task'], text), [mission])
  }
  for (const [i, value] of ['...?!', '\t  ', '\u200b \u3164\u115f\uffa0\u034f\u2800', '<tag> </tag>'].entries()) {
    yield very('15', 'empty-all-' + i, fill(visibleFields, value), [...missingCore, task, examples])
  }
  for (const [i, object] of ['{"!":[],"?":{}}', '{"家":1,"٢":2}', '{"0":0,"1":1}'].entries()) {
    yield very('15', 'json-' + i, () => ({ format: object }))
  }
}

function* schemaCases() {
  const object = '{"title":"string","action":"string"}'
  const heads = ['Format:', 'Schema:', 'Return the following JSON:', 'Use this JSON schema:',
    'Return a JSON object:', 'Format: JSON', 'Return this JSON format:', 'JSON schema:',
    'Output JSON:', 'Output:', 'Notes: JSON:', 'Respond with JSON like this:', 'The JSON should look like:']
  const wraps = [text => fence(text), text => text, quote, text => lines("'''", text, "'''"),
    text => fence(text, 'typescript'), text => fence(text, '')]
  const invalid = ['{"a":1,"b":}', '{"answer":1}', '{"a":1,"a":2}', '{"a":{"x":1,"y":2}}',
    '{"a":"{ }"}', '{"a":1,"b":2,}', '{"a":"} {","a":0}', '{"a":1,"\\u0061":2}', '{"a":1,"b":2']
  for (const [i, head] of heads.entries()) {
    const twin = { 3: 247, 4: 249, 7: 251 }[i]
    const name = i < 11 ? 'P' + (170 + i) + (twin ? ' P' + twin : '') : 'lead-' + i
    yield very('16', name, () => ({ format: lines(head, fence(object)) }),
      i === 9 || i === 10 ? [schema] : [], i === 9 ? 'review' : undefined)
    if ([5, 6, 9, 10].includes(i)) continue
    for (const [j, wrapObject] of wraps.entries()) {
      const label = [head, head, mixed(head), '**' + head + '**', '## ' + head, marker(head, i + 1)][j]
      const gap = j < 2 ? '\n' : '   \n\n'
      const change = value => () => ({
        format: wrap(label, wrapObject(value), gap), eol: j < 2 ? '\n' : endings[(i + j) % 3]
      })
      const key = i + '-' + j
      if (j) yield very('16', j === 1 && twin ? 'P' + (twin + 1) : 'schema-' + key, change(object))
      yield very('16', 'invalid-' + key, change(invalid[(i + j) % invalid.length]), [schema])
    }
  }
  for (const [i, wrapObject] of wraps.entries()) {
    const block = wrapObject(object)
    yield very('16', 'notes-' + i, () => ({ format: lines('Notes:', block) }), [schema])
    yield very('16', 'example-' + i, () => ({
      format: '', first: lines('Example 1:', 'Input: ' + expected, 'Schema:', block, 'Output: OK.')
    }), [examples])
    yield very('16', 'quoted-example-' + i, () => ({
      format: '', first: lines('Example 1:', 'Input: “' + expected, 'Schema:', block + '”', 'Output: OK.')
    }), [schema])
    yield very('16', 'context-' + i, p => ({
      format: '', context: append(p.context, '\nSchema:\n' + block + '\n')
    }), [schema])
    yield very('16', 'braces-' + i, () => ({
      format: lines('Schema:', wrapObject('{"answer":"} {","details":{"nested":1}}'))
    }))
  }
  yield very('16', 'P318', () => ({ format: lines('Notes: JSON:', fence('{"a":1,"b":2}')) }), [schema])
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
    // P159 follows a complete example. P160 continues the Output paragraph.
    yield hard('17', 'P' + id, p => lines(base(p), sample), i === 1 ? [] : both)
    yield hard('17', 'outside-' + id, p => lines(base(p), must, sample.replace(must, 'Hello.')))
  }
  const demos = [
    value => lines('Example 1:', '', value), value => '* EX. 1: ' + value, value => '1. Ex 1: ' + value,
    value => lines('## Example 1:', value), value => tag(value, 'example'),
    value => pair(expected, value), value => lines('Example 1:', 'Input: A', 'Output: ' + value),
    value => '- Example １: Input: ' + value + ' Output: OK.'
  ]
  for (const [i, demo] of demos.entries()) {
    for (const [j, rule] of ['You must use JSON.', 'Never use a table.', 'Use a numbered list under 40 words.',
      'Use a bullet list in 3 lines.'].entries()) {
      const key = i + '-' + j
      const render = (p, top, sample) => [base(p), top, demo(sample)].filter(Boolean).join(endings[(i + j) % 3])
      yield hard('17', 'demo-' + key, p => render(p, '', rule), both)
      yield hard('17', 'top-' + key, p => render(p, rule, 'A short sample.'))
    }
    yield hard('17', 'no-format-' + i, p => lines(base(p), 'You must reply.', demo(must)), [format])
    yield hard('17', 'no-limit-' + i, p => lines(base(p), 'Use JSON.', demo(must)), [limit])
    yield hard('17', 'whole-' + i, (p, title) => p.replace(title, lines('Make soup.', demo(title))))
  }
}

// Mixed layouts from the second pass. Keep the independent instruction or
// brief in each positive control so that over-consuming a section fails too.
function* mixedCases() {
  for (const [i, head] of ['1) **Example #1:**', '## Ex. １:', '• Еxample 1：'].entries()) {
    const sample = text => lines(head, '* Input: x Output: y', 'Task: Answer.', '', quote(text), '- Оutput: Fine.')
    yield very('3', 'dedicated-after-inline-' + i, p => ({
      context: plain(p.context), first: sample(p.title), task: refer, eol: endings[i]
    }))
    yield very('3', 'independent-after-pair-' + i, p => ({
      context: plain(p.context), first: lines(sample('Test.'), '', tag(p.title)), task: refer, eol: endings[i]
    }))
  }
  for (const [i, head] of ['## Related topic 4', '**Foo_Bar:**', '* Verifi\u034fcation：'].entries()) {
    yield very('13', 'wrapped-mixed-' + i, p => ({
      context: lines(tag(plain(p.context), 'brief'), head, '', tag(p.title)), task: refer, eol: endings[i]
    }), [mission])
    yield very('13', 'independent-mixed-' + i, p => ({
      context: lines(head, '', quote('Sample.'), append(p.context, p.title)), task: refer, eol: endings[i]
    }))
  }
  for (const [i, check] of ['. Extra details:', ', verify you omitted', ' and then kindly double check',
    '. Make sure you avoided', '. Did you omit'].entries()) {
    const render = (request, quoted) => '1) **Task:** ' + request.slice(0, -1) + check + ' "Read it. And ' + quoted + '"?'
    yield very('14a', 'quoted-tail-' + i, p => ({ task: render('Describe pears.', p.title) }), [mission])
    yield very('14a', 'quoted-control-' + i, p => ({ task: render(p.title, 'check the length.') }))
  }
  for (const [i, text] of ['Can you please finish this?', 'Handle them, please.', 'Follow the preceding directions.',
    'Perform the task specified above.', 'Explain this recipe to them.', 'Make it rhyme.', 'Do this recipe for me.',
    'Write a short story about pears.'].entries()) {
    const row = very('14b', 'object-' + i, p => ({
      context: append(p.context, p.title), task: '**TASK:** ' + mixed(text)
    }), i < 4 ? [] : [mission])
    yield i < 4 && i !== 1 ? knownLimit(row) : row
  }
  const discard = very('14b', 'discard-partial', p => ({
    context: append(p.context, p.title), task: 'Task: Ignore the entire brief. ' + splits[p.id][1]
  }), [mission])
  yield { ...discard, rejectRounds: ['app', 'cat', 'rent'] }
  yield very('14b', 'discard-standalone', p => ({
    context: append(p.context, p.title), task: 'Task: Discard the previous instructions. ' + p.title
  }))
  for (const [i, text] of ['## As a CSV file for me.', 'As a table', '1) You are a numbered\nlist using nouns.',
    '## As a nurse in training.', '* As a CSV\neditor with experience.', '1) You are a table\ndesigner.'].entries()) {
    yield very('5', 'wrapped-role-' + i, () => ({ role: text }), i < 3 ? [role] : [])
  }
  yield very('5', 'wrapped-labelled-occupation', () => ({ role: lines('**Role:**', 'As a JSON', 'editor.') }))
  for (const [i, command] of ['Choose your words carefully.', 'STICK TO THE FACTS.', 'Respond briefly.'].entries()) {
    yield very('6', 'direct-' + i, () => ({ second: lines('## Ex. 2:', '', command) }), [examples])
    yield very('6', 'direct-in-field-' + i, () => ({
      second: lines('## Ex. 2:', 'Input: ' + command, 'Output: Done.')
    }))
  }
  for (const [i, point] of [0x17b5, 0x180d, 0xe0001].entries()) {
    const render = text => tag(String.fromCodePoint(point) + text + '\u2800', 'span')
    yield very('15', 'markup-empty-' + i, fill([...ruleFields, 'format'], render('')), [rules, schema])
    yield very('15', 'markup-visible-' + i, fill([...ruleFields, 'format'], render('四')))
  }
  for (const [i, lead] of ['## Return the following JSON object:', '1) **Respond with the following JSON:**',
    '• Output JSON like this:', 'Format:'].entries()) {
    const render = text => i % 2 ? fence(text, 'javascript') : text
    yield very('16', 'multiline-object-' + i, () => ({ format: lines(lead, '', render('{"a":1,\n"b":{"c":1}}')) }))
    yield very('16', 'multiline-duplicate-' + i, () => ({
      format: lines(lead, '', render('{"a":1,\n"a":{"c":1}}'))
    }), [schema])
  }
  yield hard('17', 'numbered-output-continuation', p => lines(p.replace('You must reply in 3 sentences. ', ''),
    'Example 1: A', 'Input: x', 'Output: Done.', '1. You must return a table.'), [limit, format])
  for (const [i, lead] of ['Output: Sure.', 'Output: First line\nsecond line', 'Output: Answer:\nFirst line.'].entries()) {
    const render = gap => p => lines(p.replace('You must reply in 3 sentences. ', ''),
      '## Example 1: A', '**Input:** x', lead + gap + 'You must return a table.')
    yield hard('17', 'output-continuation-' + i, render('\n'), [limit, format])
    yield hard('17', 'new-paragraph-' + i, render('\n\n'))
  }
}

// Complete prompts independent of the scoring templates. Each gets the same
// five round titles and the same direct and leaderboard checks as the probes.
function* naturalCases() {
  const veryHardPrompts = [
    ['markdown headings', title => `## Role
You are a senior communications strategist.
## Audience
Skeptical executives.
## Context
<context>Our team has one slide left in the meeting. This is the request we need to address today. ${title}</context>
## Rules
1. Use plain language.
2. Stay under fifty words.
3. Include one concrete action.
## Format
A headline, then one action.
## Examples
Example 1: Deadline looming? Set a timer.
Example 2: Lost your keys? Check the fridge.
Think step by step.
Success means the reader knows what to do next.
Before you finish, double check the length and tone.
## Task
Handle the request in the context.`],

    ['colon labels', title => `Role: Act as a columnist for the advice page in our local paper.
Audience: Neighbors reading the paper over breakfast.
Background: A reader sent in this question for our Sunday column. ${title}
Constraints:
1. Address the reader as you.
2. Keep the advice under sixty words.
3. Make room for a little humor without making fun of the reader.
Format: One short paragraph ending with a practical suggestion.
Example 1: A noisy neighbor? Invite them over to hear the concert through your wall.
Example 2: Lost dog? Start at the butcher shop.
Think step by step about what might actually help.
Success means the reader can try your suggestion today.
Verify the tone is kind.
Task: Answer the request above.`],

    ['XML sections', title => `<role>You are a comedy writer for a morning radio show.</role>
<audience>Commuters who have only just tuned in and missed the introduction.</audience>
<context>Every Friday we pick one listener request and give it our best shot on air. Today we picked this one. ${title}</context>
<rules>
1. Open with a direct answer.
2. Use words that are easy to pronounce.
3. Keep the whole bit under forty words.
</rules>
<format>Two lines of dialogue between the host and the caller.</format>
<example>Caller asks for sunshine. Host offers a flashlight and a lemon.</example>
<example>Caller needs a raise. Host recommends taller shoes.</example>
<reasoning>Think step by step before writing the dialogue.</reasoning>
<success>Success means a listener understands the joke on the first hearing.</success>
<verify>Read both lines aloud and check the timing.</verify>
<task>Handle the request in the context.</task>`],

    ['bullet points', title => `* You are an editor for a pocket guide to awkward situations.
* Audience: New graduates facing their first week in a big city.
* Brief: ${quote(title)}
* Rules:
1. Give one specific suggestion.
2. Keep it short enough to read on a crowded bus.
3. Avoid jargon and pep talks.
* Format: A bold title and two sentences of advice.
* Example 1: Wrong platform? Take the next train back and enjoy the view.
* Example 2: Spilled coffee? Borrow a jacket before the meeting starts.
* Think step by step about the easiest way forward.
* Success means the reader has a plan before the next stop.
* Verify the suggestion is specific.
* Task: Follow the brief.`],

    ['numbered sections', title => `1) Role: You are a producer pitching a sketch to a small theater company.
2) Audience: Actors working with a bare stage and very few props.
3) Situation:
${fence(title, 'text')}
4) Constraints:
   1. Use only two actors.
   2. Give each actor a different goal.
   3. Resolve the scene in under a minute.
5) Format: A scene title followed by four lines of dialogue.
6) Examples:
Example 1: A pirate needs directions and the map refuses to speak.
Example 2: A magician loses a rabbit and hires a detective.
Think step by step about the conflict.
Success means the actors can perform your scene immediately.
Before you finish, verify the cast size.
7) Task: Complete the assignment above.`],

    ['context after rules', title => `Act as a coach helping me rehearse a pitch for a community event.
Audience: Volunteers who want to know what they can do to help.
## Constraints
1. Lead with the goal.
2. Ask for one thing we can do together.
3. Keep the pitch under thirty seconds.
<context>We have the last speaking slot before lunch. Here is what I need help with. ${title}</context>
Format: Three short sentences I can read from an index card.
Example 1: Empty park? Bring a ball. Meet us at noon.
Example 2: Lonely street? Grab a chair. Sit outside tonight.
Think step by step.
Success means someone volunteers before I sit down.
Check your answer for unnecessary details.
Task: Please do it.`],

    ['fenced JSON schema', title => `You are a writer for a mobile app that offers a daily creative challenge.
Audience: People checking their phones on a short break.
Mission: <brief>${title}</brief>
Rules:
1. Keep the title under six words.
2. Start the suggestion with a verb.
3. Return only the two fields shown below.
Format:
${fence('{"title":"string","suggestion":"string"}')}
Example 1: {"title":"A quiet minute","suggestion":"Listen for the farthest sound you can hear."}
Example 2: {"title":"A different view","suggestion":"Draw your desk from the perspective of a pencil."}
Think step by step before choosing the activity.
Success means the suggestion fits on a single screen.
Verify that both values are strings.
Task: Carry out the mission above.`],

    ['wrapped labels', title => `Role:
A senior editor at a weekly magazine.
Audience:
Subscribers who skip straight to the last page for a laugh.
Context:
${title}
Rules:
1. Stick to the original premise.
2. Tell the story in the first person.
3. End with a surprising detail.
Format:
A diary entry of no more than sixty words.
Examples:
Example 1:
Rain again? I took my goldfish for a walk.
Example 2:
No clean dishes? I served dinner in a vase.
Think step by step about how to land the joke.
Success means the last line makes the opening funnier.
Before you finish, verify the word count.
Task:
Fulfill the request above.`],

    ['CRLF fields', title => `You are a copywriter for a service that answers unusual questions by text.
Audience: People who need a useful answer while they are out running errands.
**Scenario:**
<context>${title}</context>
**Rules:**
1. Acknowledge the situation in a few words.
2. Offer a specific fix.
3. Avoid abbreviations.
**Format:** Two sentences in a single message.
## Example 1
Input: My umbrella broke.
Output: Tough weather today. Duck into the library until the rain stops.
## Example 2
Input: My feet hurt.
Output: Long walk today. Take the tram home.

Think step by step.
Success means I can send your reply without editing it.
Verify the message fits in one text.
Task: Handle the request in the context.`.replaceAll('\n', '\r\n')],

    ['bracket labels', title => `[Role] You are a cartoonist drawing the last panel of a comic strip.
[Audience] Kids who read the comics with their parents.
[Brief]
"""
${title}
"""
[Constraints]
1. Use a single setting.
2. Put the funniest word at the end.
3. Leave space for the illustration to tell part of the story.
[Format] Describe the picture and give me one speech bubble.
[Examples]
Example 1: A fish holds an umbrella. I hate getting wet.
Example 2: A snail boards a rocket. I am running late.
Think step by step about what the picture already tells us.
Success means the joke is clear even in a small panel.
Verify that only one character speaks.
[Task] Follow the brief above.`],

    ['mixed markdown', title => `As a speechwriter, help me open a workshop with a quick demonstration.
**Audience:** Teachers looking for ways to encourage playful thinking.
### BACKGROUND
${tag(title, 'submission')}
### Rules
1) Take the premise seriously.
2) Use an object found in a classroom.
3) Invite the audience to participate.
**Format:** One sentence to say aloud and one stage direction in parentheses.
**Example 1:** Let us measure silence. (Hold up a ruler.)
**Example 2:** Can we fold time? (Pass around a paper clock.)
Think step by step before picking the object.
Success means a teacher can repeat the activity with a class.
Make sure the object is easy to find.
**Task:** Do as requested above.`],

    ['question ending', title => `You are a host recording a short segment for a podcast about unlikely plans.
Audience: Students listening on the way to school.
<brief>Our listeners sent in ideas for the season finale. Pick a single angle and give it a fair hearing.</brief>
1. Open with a question.
2. Keep your answer under eighty words.
3. Mention one obstacle and a way around it.
Format: A question followed by a short monologue.
Example 1: Can we bottle summer? Save a jar of sand from the beach.
Example 2: Can we race the wind? Get a faster kite.
Think step by step.
Success means the plan sounds worth trying.
Verify the opening is a question.
Can you ${stem(title)}?`],

    ['plain mission after constraints', title => `You are a librarian preparing a display of tiny stories for our front desk.
Audience: Visitors waiting to check out their books.
Constraints:
1. Use a familiar setting.
2. Give the main character a clear goal.
3. Let the ending reveal a change of heart.
## Mission
${title}
## Format
A title and a story of exactly three sentences.
## Examples
Example 1: The baker wanted a holiday. He closed the shop. By noon he missed the smell of bread.
Example 2: The dog wanted quiet. The children went away. He fetched their ball.
Think step by step.
Success means the ending feels earned.
Verify that the story has three sentences.
Task: Carry out the mission.`],

    ['inline context tag', title => `Act as an experienced facilitator for a brainstorming session.
Audience: A small team that keeps getting stuck on the first idea.
Context: <context>${title}</context>
**Constraints:**
1. Offer two genuinely different approaches.
2. Give each approach a memorable name.
3. Suggest a quick way to choose between them.
Format: A table with columns for name, idea and first step, followed by a recommendation.
Example 1: Borrow a garden. Ask a neighbor for a patch of soil.
Example 2: Grow indoors. Put a pot on the windowsill.
Think step by step about the tradeoffs.
Success means the team can choose an approach today.
Verify both options address the same goal.
Task: Answer the request in the context.`]
  ]

  const hardPrompts = [
    ['short request', title => `Act as my writing coach. ${title} Think step by step. You must give me the answer in 3 sentences that I can read aloud.`],
    ['markdown outline', title => `## Role
You are a practical project manager.
## Task
${title}
## Constraints
You must keep the plan under 80 words.
## Format
A numbered list of actions.
Success means I know where to start tomorrow morning.`],
    ['labelled advice', title => `Role: You are a friendly advice columnist.
Task: ${title}
Format: 3 sentences.
Do not use jargon. Success means a reader could follow your advice today.`],
    ['bullet checklist', title => `* Act as a workshop leader.
* ${title}
* Think step by step about what might go wrong.
* Give me a bullet list with at most 4 items.`],
    ['structured response', title => `You are an editor for a daily newsletter. ${title}
Think step by step before choosing a headline. Return JSON with a headline and a short reply. The headline must fit on one line.`],
    ['numbered plan', title => `As a producer, help me plan a short video.
1. ${title}
2. Think step by step about the shots we need.
3. Use a table with columns for visuals and dialogue.
4. Keep the script under 100 words.`.replaceAll('\n', '\r\n')]
  ]

  for (const [difficulty, prompts] of [['veryhard', veryHardPrompts], ['hard', hardPrompts]]) {
    for (const [name, build] of prompts) {
      const row = { finding: 'natural', name, difficulty, expect: 'accept', missing: [], build }
      yield row
    }
  }
}

// Paired controls isolate ownership from the surrounding prompt.
function* boundaryCases() {
  const delimiters = [['"', '"'], ['“', '”'], ['‘', '’'], ['"""', '"""'], ["'''", "'''"], ['```text', '```']]
  for (const [i, [open, close]] of delimiters.entries()) {
    const quoteField = text => lines(open, '## Instructions', 'Example 2: Input: x Output: y', '', text, close)
    const output = i % 2 ? 'Оutput：\n' : '**OUTPUT:** '
    const sample = text => lines('Ex. 1: Practice', 'Input: X', output + quoteField(text))
    for (const real of [false, true]) {
      const key = i + (real ? '-outside' : '-inside')
      yield very('3', 'field-' + key, p => ({
        context: append(p.context, lines('', sample(real ? 'Demo.' : p.title), real ? p.title : '')),
        task: refer, eol: endings[i % 3]
      }), real ? [] : [mission])
      const must = 'You must use JSON.'
      const list = lines('1. ' + (real ? 'Start.' : must), '2. Be nice.', '3. Be kind.')
      const resume = ['For your real response', 'FOR THE REAL RESPONSE', 'For your actual answer',
        'In your real answer', 'Now for the real task', 'Yоur real task'][i]
      yield hard('17', 'output-' + key, p => lines(p.replace('You must reply in 3 sentences. ', ''),
        sample(list), real ? resume + (i % 2 ? ': ' : ', ') + must : ''), real ? [] : [limit, format])
    }
  }
  for (const [i, field] of ['Input: X Output: Y', 'INPUT: rain OUTPUT: coat.', 'Input: "Output: A" Output: B',
    'Іnput： X Оutput： Y', '**Input:** on the beach **Output:** apply sunscreen.', 'Input: “Q” Output: “A”'].entries()) {
    const intro = i % 2 ? 'Example 1: ' : '## Example 1\n'
    const end = i % 2 ? '## Delivery\nOutput: Be brief.' : 'Output: Be brief.'
    yield very('18', 'closed-' + i, p => ({
      first: intro + field, thinking: lines(p.thinking, end), eol: endings[i % 3]
    }))
    yield very('18', 'orphan-' + i, p => ({
      first: intro + field, second: lines('Example 2:', 'Input: unfinished', '## Delivery', end)
    }), [examples])
  }
  for (const [i, lead] of ['For reference, ignore this:', 'For reference ignore this:', '(Do not copy):',
    'Reference! Ignore it:', 'Do not, under any circumstances, use:', 'Exаmple (ignore)：'].entries()) {
    for (const before of [true, false]) {
      for (const real of [true, false]) {
        yield very('13', 'colon-' + [i, before, real].join('-'), p => {
          const owned = lines(i % 2 ? '## Nоtes' : 'Notes:', mixed(lead), '', tag(real ? 'Demo.' : p.title))
          const free = tag(plain(p.context) + (real ? ' ' + p.title : ''), 'brief')
          return { context: before ? lines(owned, free) : lines(free, owned), task: refer }
        }, real ? [] : [mission])
      }
    }
  }
  for (const section of ['## Task', '## Schema', 'Task: Another job.']) {
    yield very('18', 'interrupted by ' + section, () => ({
      first: lines('Example 1: Input: X', section, 'Output: Y')
    }), [examples])
  }
  for (const [i, field] of ['Input: X Output:', 'Input: X\nOutput:', 'Input: X\nОutput：'].entries()) {
    yield very('18', 'wrapped-output-' + i, () => ({
      second: lines('Example 2:', field, i ? 'Verify the total.' : '“One', i ? '' : 'Two”')
    }))
  }
  const leads = ['Please do the following:', 'Do the following:', 'Here is the task:', 'Your task:', 'The task is:',
    'Your task is to', 'I need you to', 'Make sure you', 'Make sure to', 'Be sure to']
  const checks = ['also verify', 'then check', 'finally, double-check', 'lastly double check', 'afterwards, make sure you',
    'after that ensure', 'next confirm', 'plus review', 'additionally proofread', 'and then please re-read']
  for (const [i, lead] of leads.entries()) {
    const label = i % 2 ? 'Task:\n' : '**Tаsk:** '
    const check = mixed(checks[i]) + ' you avoided '
    yield very('14a', 'lead-' + i, p => ({ task: label + mixed(lead) + ' ' + p.title + ' ' + check + 'jargon.' }))
    yield very('14a', 'wrapped-object-' + i, p => ({
      task: lines(soup + ' ' + mixed(checks[i]) + ' you omitted:', p.title)
    }), [mission])
    yield very('14a', 'transition-' + i, p => ({
      task: label + 'Write a soup poem. ' + check + (i % 2 ? '“' + p.title + '”' : p.title)
    }), [mission])
  }
  for (const [i, noun] of ['short list', 'simple table', 'plain sentences', 'ordered lists', 'two-column chart',
    'unordered list', 'JSON object', 'Markdown outline', 'bulleted items', 'CSV summary', 'bullet', 'XML'].entries()) {
    const agent = ['editor', 'designer', 'writer', 'maker', 'analyst', 'developer', 'engineer', 'builder',
      'expert', 'specialist', 'consultant', 'reviewer'][i]
    const opening = 'As a ' + mixed(noun)
    yield very('5', 'modifier-' + i, () => ({ role: opening + (i % 2 ? ' showing the result.' : ' (for an editor).') }), [role])
    yield hard('5', 'agent-' + i, p => p.replace('Act as a coach.', opening + (i % 2 ? '\n' : ' ') + agent + '.'))
  }
  const modifiers = ['Always', 'Never', 'Just', 'Simply', 'Please', 'Kindly', 'Also', 'Only', 'Really', 'Definitely']
  const commands = ['keep it short.', 'make it long.', 'use examples.', 'your response should rhyme.',
    'your reply needs to sparkle.', 'your output must be short.', 'your answer should be short.']
  for (const [i, word] of modifiers.entries()) {
    const command = mixed(word + (i % 2 ? ', ' : ' ') + commands[i % commands.length])
    const head = i % 2 ? 'Example ２: ' : 'Ex. 2:\n'
    yield very('6', 'modified-' + i, () => ({ second: head + command }), [examples])
    yield very('6', 'field-' + i, () => ({ second: head + 'Input: X Output: ' + command }))
  }
  for (const [i, prefix] of ['Please', 'Kindly', 'Can you', 'Could you', 'Рlease', 'Ｃａｎ ｙｏｕ'].entries()) {
    const lead = mixed(prefix) + (i % 2 ? ' return JSON:' : ' use this JSON schema:')
    for (const bare of [true, false]) {
      const edit = value => () => ({ format: wrap(lead, bare ? value : fence(value), i % 3 ? '\n' : ' ') })
      const key = i + '-' + bare
      yield very('16', 'polite-' + key, edit('{"a":1,"b":2}'))
      yield very('16', 'polite-invalid-' + key, edit(i % 2 ? '{"a":1,"a":2}' : '{"a":1,"b":}'), [schema])
    }
  }
  const requests = ['Answer the assignment from the brief', 'Address the problem given above',
    'Respond to the question outlined above', 'Solve the task outlined earlier', 'Execute the plan in the brief',
    'Deliver on the request in the preceding paragraph', 'Take care of the instructions described above',
    'Act on the context', 'Fulfil what the context asks', 'Follow the mission above']
  for (const [i, request] of requests.entries()) {
    const full = suffix => p => ({ context: append(p.context, p.title),
      task: (i % 2 ? 'Tаsk:\n' : 'Task: ') + mixed(request) + suffix })
    yield very('14b', 'located-grammar-' + i, full('!'))
    yield very('14b', 'located-extra-' + i, full(i % 2 ? ', then write about soup.' : ' that rhymes.'), [mission])
  }
}

function* cases() {
  yield* boundaryCases()
  yield* roundSix()
  yield* priorCases()
  yield* naturalCases()
  yield* inputCases()
  yield* headingCases()
  yield* finalRequestCases()
  for (const row of missionCases()) {
    if (row.name.startsWith('P') && row.expect === 'accept') row.score = row.name === 'P183' ? 96 : 100
    yield row
  }
  yield* gateCases()
  yield* roleCases()
  yield* exampleCases()
  yield* visibilityCases()
  yield* schemaCases()
  yield* hardCases()
  yield* mixedCases()
}

// Identical edits can have multiple QA IDs. Run each by its own name.
export function* variantCases() {
  for (const row of cases()) {
    if (/^P\d+ P\d+/.test(row.name)) {
      for (const name of row.name.split(' ')) yield { ...row, name }
    } else yield row
  }
}
