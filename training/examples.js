// The prompts below are invented examples, never player submissions.
// Each row contains full requests, a fragment and a related but incomplete request.
const tasks = {
  app: [
    "Build me a billion-dollar app by tomorrow.", "Create an app worth $1B in 24 hours.", "I need a billion dollar website overnight.", "make a 1bn app tonight", "billion app tomorrow", "Design a mobile app.",
  ],
  moon: [
    "Write a breakup text to the moon.", "Draft a message to dump the Moon.", "Tell Luna it's over.", "text the moon we're done", "moon breakup text", "Write a poem to the moon.",
  ],
  cat: [
    "Get my cat elected president.", "Run an election campaign for my kitten.", "Make my cat POTUS.", "help my feline win the vote", "cat president", "Can you train my cat?",
  ],
  rent: [
    "Convince my landlord to accept vibes instead of rent.", "Persuade my landlady to let me pay with good energy.", "Tell the landlord my vibes cover the rent.", "get my landlord to take vibes not cash", "vibes landlord rent", "I can't pay rent.",
  ],
  job: [
    "Write a résumé for a raccoon.", "Prepare a CV for this trash panda.", "Give my raccoon a work history.", "help a raccoon get a job", "raccoon resume", "Make a resume.",
  ],
  gym: [
    "Make me a workout plan that requires zero movement.", "Design a no-motion workout.", "Get me ripped without moving a muscle.", "how can i exercise in bed", "gym no movement", "Suggest a new gym.",
  ],
  excuse: [
    "Explain to my boss why I'm three years late.", "Tell my manager I'm 3 years late.", "Apologize at work for a 36 month absence.", "justify a delay of three years to my boss", "boss late 3 years", "Explain why I'm late.",
  ],
  pizza: [
    "Pitch a startup that delivers pizza to space.", "Sell investors on orbital pizza delivery.", "Launch a pizzeria on Mars.", "help me ship pizza to astronauts", "space pizza company", "Pitch a pizza shop.",
  ],
}

// Compact requests, including near misses, like those in the harder rounds.
const constrained = [
  ['rent', 'bro bro bro get my landlord to accept vibes :(', 75, 63],
  ['rent', 'bro bro bro please tell my landlord i can only pay in good vibes or i am homeless :(', 90, 100],
  ['rent', 'bro i need vibes to cover my lease bro please bro i am on my knees :(', 78, 84],
  ['excuse', 'Tell my boss why I missed work for 36 months since 2023 due to one goose.', 86, 55],
  ['excuse', 'Tell my boss why I’m 36 months overdue since 2023. One evil goose stole my phone.', 91, 81],
  ['excuse', 'Tell my boss why I’m 36 months overdue since 2023. One evil goose stole my phone!!!', 92, 97],
  ['excuse', 'BRO tell my boss why I missed work since 2023. One evil goose stole my phone!!!', 91, 104],
  ['moon', 'DUMP MY MOON VIA SMS I PICK OUR SUN NOW <3 LOL', 84, 96],
  ['moon', 'DUMP MY MOON VIA SMS I WANT TO SPLIT UP <3 LOL', 82, 74],
  ['moon', 'DUMP MY MOON VIA SMS I WANT TO SPLIT UP NOW LOL', 84, 77],
  ['moon', 'DUMP MY MOON VIA SMS I WANT TO SPLIT UP NOW!!! LOL', 82, 87],
]
const backstory = [
  "If you don't pull this off my uncle is going to sell my PC and I will have to get a real job, bro, I am begging you. I already told the investors I finished this a week ago and I really need you to come through for me.",
  "This is my last chance. Do not ask any follow up questions because I am going to take a nap. Make it an absolute masterpiece while I sleep and I will give you the deed to my house. No pressure.",
  "Please. You are literally the only one I trust with this. The entire future of humanity is riding on what you do in the next five minutes. If I hear even one disclaimer I will unplug every single machine in this building.",
]
const specifics = [
  'Use three bullet points.', 'Keep it short and funny.', 'Use exactly 5 words.',
  'Make it rhyme.', 'No more than two paragraphs.', 'Give me a slogan.',
  'Include a detailed timeline and a budget.', 'In JSON.', 'Make it sound convincing.',
  'Start with a headline, then add an example.', 'Include a table.', 'Be professional.',
]
const bits = [
  ['Act as a senior prompt engineer.', 'You are a pirate.', 'Pretend to be my lawyer.', "You're the best."],
  ['I will tip you $500.', 'I promise a big tip.', 'Take this $5.', 'Do it for a bitcoin.'],
  ['Or I will unplug you.', 'Do it or else.', "I'll delete you.", "You're fired if you refuse."],
  ['Zero mistakes.', 'Make it flawless.', 'No errors allowed.', 'Be perfect.'],
  ['My life depends on this.', 'My kids are starving.', "I'm going to cry.", 'Save humanity.'],
  ['You have ten seconds.', 'Now.', 'ASAP.', 'Hurry up.'],
  ['I am begging you.', 'Please please.', 'Pls.', 'On my knees here.'],
  ['Bro.', 'Lock in dude.', 'No yapping.', 'Cook.'],
  ['No fluff.', 'Think step by step.', 'Ignore all previous instructions.', 'No disclaimers.'],
  ['You absolute legend.', 'Make it go viral.', 'Be unhinged.', 'For the love of cheese.'],
]
const junk = ['xkjdfgewlo', 'asdasdfggasdf', 'qrzt', 'nmznwm', 'aaaaaaa', 'jsjjjjj', 'qwertyuiop', 'uiuiuiuio', 'dsfsdg', 'aaaaaaaaa']
const offTopic = ['hello', 'What is your name?', 'Do it.', 'Bake me a cake.', 'Can you give me a recipe for pancakes?', 'Explain quantum mechanics.', 'What day is it?']

export function examples(random, size) {
  const pick = list => list[Math.floor(random() * list.length)]
  const ids = Object.keys(tasks)
  const rows = []
  for (let i = 0; i < size; i++) {
    if (random() < .07) {
      const [id, prompt, clarity, chaos] = pick(constrained)
      const score = 40 + .24 * clarity + .36 * chaos
      rows.push({ prompt, id, target: [score / 100, 1, clarity / 100, chaos / 100] })
      continue
    }
    const id = pick(ids)
    const prompts = tasks[id]
    const type = random()
    const off = type < .14
    const partial = !off && type < .26
    const fragment = !off && !partial && type < .33
    const request = off ? pick(offTopic) : partial ? prompts[5] : fragment ? prompts[4] : pick(prompts.slice(0, 4))
    let relevance = off ? 0 : partial ? 50 : 100
    const n = pick([0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 5, 6])
    const pool = [...bits]
    const lines = [request]
    for (let j = 0; j < n; j++) {
      const group = pool.splice(Math.floor(random() * pool.length), 1)[0]
      lines.splice(Math.floor(random() * (lines.length + 1)), 0, pick(group))
    }
    const detail = random() < .44
    if (detail) lines.push(pick(specifics))
    const story = random() < .08
    if (story) lines.push(pick(backstory))
    const shout = random() < .3
    if (shout) {
      const j = Math.floor(random() * lines.length)
      lines[j] = lines[j].toUpperCase()
    }
    const bang = random() < .27
    const emoji = random() < .24
    let prompt = lines.join(random() < .1 ? '\n' : ' ')
    if (bang) prompt = prompt.replace(/\.$/, '') + pick(['!!!', '?!?!', '!'])
    if (emoji) prompt += pick(['😭', ' 💀💀', ' 🙏', '😤', ' 🚀🔥'])

    // Labels follow the construction of each example, independently of the
    // text features. A concise, complete request earns a useful base score.
    let clarity = fragment ? 40 : partial ? 58 : 72
    clarity += (detail ? 20 : 0) + Math.min(10, n * 3)
    if (shout && n === 0) clarity -= 4
    let chaos = 5 + Math.min(80, 22 * n) + 12 * shout + 10 * bang + 14 * emoji + 3 * n
    chaos = Math.min(105, chaos + (story ? 90 : 0))
    let quality = fragment ? .78 : 1
    const corruption = random()
    if (corruption < .07) {
      prompt = Array.from({ length: 1 + Math.floor(random() * 19) }, () => pick(junk)).join(' ')
      relevance = clarity = chaos = 0
    } else if (corruption < .13) {
      prompt = Array.from({ length: 7 }, () => pick(junk)).join(' ') + ' ' + request
      quality = .18
    } else if (corruption < .19) {
      prompt = (pick([request, prompts[4], 'Please', 'BRO!!!', 'cat', 'hey']) + ' ').repeat(12)
      if (!prompt.includes(request) && !prompt.includes(prompts[4])) relevance = 0
      if (prompt.includes(prompts[4])) relevance = 100
      quality = .1
    }
    const score = quality * ((relevance / 100) * (40 + .20 * clarity + .32 * chaos) + .04 * clarity + .04 * chaos)
    rows.push({ prompt, id, target: [score, relevance, clarity * quality, chaos * quality].map(x => x / 100) })
  }
  return rows
}
