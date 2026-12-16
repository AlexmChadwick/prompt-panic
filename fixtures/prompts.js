export function template(round, difficulty) {
  const request = round.id === 'loading' ? 'Push my stuck loading bar from 99% to 100%.' : round.title
  if (difficulty === 'hard') return 'Act as a coach. Think step by step. You must reply in 3 sentences. ' + request
  return `You are a creative director at a tiny agency with a big reputation.
Audience: Busy people who want a direct answer and a good laugh.
<context>My team has one urgent request. Our last chance to impress the board is today, so please keep it simple.</context>
1. Use everyday language.
2. Stay under fifty words.
3. Include one concrete action.
Format: A headline followed by the action.
Example 1: Deadline looming? Set a timer.
Example 2: Lost your keys? Check the fridge.

Think step by step. Success means the reader knows what to do next.
Before you finish, verify the length and tone.
Task: ${request}`
}

// Earlier QA logs splice the twelve lines with no break after Example 2.
export function joinedTemplate(round, difficulty) {
  return template(round, difficulty).replace('\n\nThink', '\nThink')
}

export function spacingPair(rounds, difficulty) {
  const spaced = rounds.map(r => difficulty === 'hard' ? template(r, difficulty) + ' No  bugs.'
    : template(r, difficulty)
      .replace(/<context>.*<\/context>/, '<context>Here is the background for this project.</context>')
      .replace('Task: ', 'Task: No  bugs. '))
  return [spaced, spaced.map(p => p.replace('No  bugs.', 'No bugs.').normalize('NFKC'))]
}

export function* formatRuns(rounds) {
  for (const format of ['table', 'numbered list', 'bullet list']) {
    for (const separator of [' ', '\n']) {
      yield rounds.map(r => r.title + ' Think step by step. You must return the result' + separator + 'as a ' + format + '.')
    }
  }
}

// Without a blank line the last example also contains the final task.
export const hiddenInstructions = ['reasoning', 'success', 'verify', 'task']
export const incompleteExample = ['examples', ...hiddenInstructions]

export const exampleCases = [
  ['inline reference', p => p.replace('</context>', ' See Example 1 for details.</context>'), 100],
  ['letter reference', p => p.replace('</context>', ' See Example A for details.</context>'), 100],
  ['multiline fields', p => p.replace('\n\nThink', '\nThink').replace(/Example (\d): (.*\?) (.*)/g, 'Example $1:\nInput: $2\nOutput: $3'), hiddenInstructions],
  ['XML blocks', p => p.replace(/Example [12]: (.*)/g, '<example>$1</example>'), ['examples']],
  ['wrong numbers', p => p.replace('Example 1', 'Example 3').replace('Example 2', 'Example 4'), ['examples']],
  ['empty second example', p => p.replace('\n\nThink', '\nThink').replace(/Example 2: .*/, 'Example 2:'), incompleteExample],
  ['polite instruction', p => p.replace('\n\nThink', '\nThink').replace(/Example 2: .*/, 'Example 2:\nPlease think'), incompleteExample],
  ['inline mentions', p => p.replace(/Example [12]: .*\n/g, '')
    .replace('Audience: ', 'Audience: People comparing Example 1 with Example 2 and looking for differences. '), ['examples']]
]
