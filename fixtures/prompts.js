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
