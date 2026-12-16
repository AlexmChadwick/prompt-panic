// Both pointer activation and Enter on an anchor dispatch a click.
export function followCitation(event) {
  event.preventDefault()
  const cite = event.currentTarget
  const dialog = cite.closest('dialog')
  const item = dialog.querySelector(cite.hash)
  const bar = dialog.querySelector('.bar')
  dialog.scrollTop += item.getBoundingClientRect().top - bar.getBoundingClientRect().bottom
  item.querySelector('a').focus({ preventScroll: true })
}

// The guides have no publication year in the supplied reading list.
export const sources = {
  openai: ['OpenAI', null, 'Prompt engineering',
    'https://platform.openai.com/docs/guides/prompt-engineering', 'Give the model a role and mark off the context.'],
  google: ['Google', null, 'Prompt design strategies (Gemini API)',
    'https://ai.google.dev/gemini-api/docs/prompting-strategies', 'Specify limits and the shape of the answer.'],
  anthropic: ['Anthropic', null, 'Prompting best practices',
    'https://docs.claude.com/en/docs/build-with-claude/prompt-engineering/claude-prompting-best-practices', 'Put the request last and ask for a final check.'],
  overview: ['Anthropic', null, 'Prompt engineering overview',
    'https://docs.anthropic.com/en/docs/build-with-claude/prompt-engineering/overview', 'Decide what counts as success.'],
  bsharat: ['Bsharat et al.', 2023, 'Principled Instructions Are All You Need for Questioning LLaMA-1/2, GPT-3.5/4',
    'https://arxiv.org/abs/2312.16171', 'Tell the model who will read the answer.'],
  brown: ['Brown et al.', 2020, 'Language Models are Few-Shot Learners',
    'https://arxiv.org/abs/2005.14165', 'Demonstrate the task with examples.'],
  min: ['Min et al.', 2022, 'Rethinking the Role of Demonstrations: What Makes In-Context Learning Work?',
    'https://arxiv.org/abs/2202.12837', 'Show the expected format and labels.'],
  wei: ['Wei et al.', 2022, 'Chain-of-Thought Prompting Elicits Reasoning in Large Language Models',
    'https://arxiv.org/abs/2201.11903', 'Show intermediate steps for tricky problems.'],
  kojima: ['Kojima et al.', 2022, 'Large Language Models are Zero-Shot Reasoners',
    'https://arxiv.org/abs/2205.11916', 'Try asking for step-by-step reasoning.'],
  zhou: ['Zhou et al.', 2022, 'Least-to-Most Prompting Enables Complex Reasoning in Large Language Models',
    'https://arxiv.org/abs/2205.10625', 'Split a big task into smaller ones.'],
  madaan: ['Madaan et al.', 2023, 'Self-Refine: Iterative Refinement with Self-Feedback',
    'https://arxiv.org/abs/2303.17651', 'Ask for a review and a revision.'],
  liu: ['Liu et al.', 2023, 'Lost in the Middle: How Language Models Use Long Contexts',
    'https://arxiv.org/abs/2307.03172', 'Where you put key facts can matter.'],
  survey: ['Schulhoff et al.', 2024, 'The Prompt Report: A Systematic Survey of Prompt Engineering Techniques',
    'https://arxiv.org/abs/2406.06608']
}
