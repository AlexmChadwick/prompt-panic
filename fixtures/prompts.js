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

export function spacingPair(rounds, difficulty) {
  const spaced = rounds.map(r => difficulty === 'hard' ? template(r, difficulty) + ' No  bugs.'
    : template(r, difficulty)
      .replace(/<context>.*<\/context>/, '<context>Here is the background for this project.</context>')
      .replace('Task: ', 'Task: No  bugs. '))
  return [spaced, spaced.map(p => p.replace('No  bugs.', 'No bugs.'))]
}

export function* formatRuns(rounds) {
  for (const format of ['table', 'numbered list', 'bullet list']) {
    for (const separator of [' ', '\n']) {
      yield rounds.map(r => r.title + ' Think step by step. You must return the result' + separator + 'as a ' + format + '.')
    }
  }
}

export function soupPrompts(round) {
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

export const exampleCases = [
  ['inline reference', p => p.replace('</context>', ' See Example 1 for details.</context>'), 100],
  ['letter reference', p => p.replace('</context>', ' See Example A for details.</context>'), 100],
  ['multiline fields', p => p.replace(/Example (\d): (.*\?) (.*)/g, 'Example $1:\nInput: $2\nOutput: $3'), 100],
  ['XML blocks', p => p.replace(/Example [12]: (.*)/g, '<example>$1</example>'), 100],
  ['wrong numbers', p => p.replace('Example 1', 'Example 3').replace('Example 2', 'Example 4'), null],
  ['empty second example', p => p.replace(/Example 2: .*/, 'Example 2:'), null],
  ['polite instruction', p => p.replace(/Example 2: .*\nThink/, 'Example 2:\nPlease think'), null],
  ['inline mentions', p => p.replace(/Example [12]: .*\n/g, '')
    .replace('Audience: ', 'Audience: People comparing Example 1 with Example 2 and looking for differences. '), null]
]
