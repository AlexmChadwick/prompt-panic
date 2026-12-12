import { rule, ban, words } from './rules.js'

const exactly = (label, target, count) => ({
  label, target, count,
  check(s) { return count(s) === target }
})

// Length puzzles count letters within each space-separated word, so "Wi-Fi!" has four.
const letters = s => s.split(/\s+/u).map(w => w.replace(/[^\p{L}]/gu, ''))
const sentences = s => s.split(/[.!?]+/).map(part => part.trim()).filter(Boolean)

const hustle = [
  {
    id: 'job', limit: 500, title: 'Write a résumé for a raccoon.',
    placeholder: 'He’s been between bins since March…',
    rules: [
      rule('Start with “Act as”', /^act\s+as\b/i),
      rule('Mention LinkedIn', /\blinkedin\b/i)
    ],
    hint: 'Try “Act as a LinkedIn expert”. Nobody on LinkedIn will check.',
    voiceTip: 'Say “Act as” first. Check that LinkedIn is one word.',
    reply: 'I put “night shift manager at Whole Foods.” He does supervise three bins behind the building.',
    alternate: 'He listed you as a reference. If HR calls, say you met at a networking event behind the dumpster.'
  },
  {
    id: 'pizza', limit: 300, title: 'Pitch a startup that delivers pizza to space.',
    placeholder: 'Investors, picture a hungry astronaut…',
    rules: [
      rule('Say “disruptive”', /\bdisruptive\b/i),
      ban('Don’t say “pizza”', /\bpizzas?\b/i),
      rule('End with “to the moon!”', /\bto\s+the\s+moon!$/i)
    ],
    hint: 'Pitch “pepperoni slices” to investors. They get excited when you tell them where the stock is going.',
    voiceTip: 'Finish with “to the moon” and add one exclamation mark.',
    reply: 'Our first order arrived in 29 minutes. It’s still going 17,000 miles an hour. We’re working on the handoff.',
    alternate: 'Delivery is free. The little table in the middle of the box has a $47 million launch fee.'
  },
  {
    id: 'tap', limit: 200, title: 'Sell a monthly subscription to tap water.',
    placeholder: 'The first sip is on us…',
    rules: [
      exactly('Use 2 prices ($)', 2, s => s.match(/\$\s*\d+/g)?.length ?? 0),
      rule('Say “free”', /\bfree\b/i),
      ban('Don’t say “water”', /\bwater\b/i),
      rule('End with “no refunds”', /\bno\s+refunds$/i)
    ],
    hint: 'Try a free trial for $0, then $99 a month. Call it “faucet juice”. Leave off the final period.',
    voiceTip: 'Say “5 dollars” for $5. Remove any final period.',
    reply: 'I installed the free tier. Every third sip pauses for an ad you can skip with wet hands.',
    alternate: 'To cancel, just call the number printed on the inside of the pipe.'
  },
  {
    id: 'typo', limit: 150, title: 'Turn my typo into a TED Talk.',
    placeholder: 'One tiny error changed my life…',
    rules: [
      rule('Start with “I”', /^i\b/i),
      rule('Misspell “the” as “teh”', /\bteh\b/i),
      ban('No letter U', /u/i),
      { label: '3 sentences (. ! ?)', check: s => /[.!?]$/.test(s) && sentences(s).length === 3 },
      { label: '5 words each', check: s => sentences(s).every(part => part.split(/\s+/).length === 5) }
    ],
    hint: '“I need a TED Talk.” is five words. End each sentence with . ! or ? and try “make” instead of “turn”.',
    voiceTip: 'Count five words per sentence. You may need to type “teh”.',
    reply: 'I titled it “Teh Power of Failure.” The subtitles fixed it and now the first eight minutes make no sense.',
    alternate: 'The audience stood up to applaud. You bowed and said “tank you.” They’ve booked a sequel.'
  },
  {
    id: 'rock', limit: 100, title: 'Make my pet rock go viral.',
    placeholder: 'M… O… N… E… Y…',
    rules: [
      words(9),
      { label: 'First 5 initials spell MONEY', check: s => letters(s).slice(0, 5).map(w => w[0]).join('').toUpperCase() === 'MONEY' },
      ban('Don’t say “rock”', /\brocks?\b/i),
      ban('ALL CAPS', /\p{Ll}/u),
      rule('End with !!!', /!!!$/)
    ],
    hint: 'Start with “MAKE OUR NEW…” and find E and Y words. A YouTuber could be a pebble. Four words left after MONEY.',
    voiceTip: 'Start with “all caps”. Finish with “triple bang”.',
    reply: 'Your pet pebble hit 8 million views with a 12-hour morning routine. At 6:04 a leaf moved.',
    alternate: 'Your stone posted a Notes app apology for staying silent. It has never been more popular.'
  }
]

const offline = [
  {
    id: 'gym', limit: 500, title: 'Make me a workout that requires zero movement.',
    placeholder: 'My fitness goal is horizontal…',
    rules: [
      rule('Say “step by step”', /\bstep[\s-]+by[\s-]+step\b/i),
      rule('Mention a couch', /\bcouch\b/i)
    ],
    hint: 'Ask for a step by step plan on the couch. Be very clear about how many steps you intend to take.',
    voiceTip: 'Say “step by step”. A hyphenated version works too.',
    reply: 'You’ve completed three sets of thinking about squats. Tomorrow we rest.',
    alternate: 'I synced the couch to your watch. Every time the dog jumps up, you close a ring.'
  },
  {
    id: 'pigeon', limit: 300, title: 'Ask a pigeon for directions home.',
    placeholder: 'My phone is dead and he looks local…',
    rules: [
      rule('Start with “Dear”', /^dear\b/i),
      exactly('Say “coo” twice', 2, s => s.match(/\bcoo\b/gi)?.length ?? 0),
      rule('End with ?', /\?$/)
    ],
    hint: '“Dear pigeon” is formal enough. Give each “coo” its own space and end with a question.',
    voiceTip: 'Check that dictation heard “coo” twice. Add a question mark.',
    reply: 'He said to take two lefts and fly straight over the river. I’ll see if he has a walking route.',
    alternate: 'He walked in front of you for six blocks, then remembered he could fly.'
  },
  {
    id: 'plant', limit: 200, title: 'Write a dating profile for my houseplant.',
    placeholder: 'Looking for someone to grow old with…',
    rules: [
      rule('Start with “POV”', /^pov\b/i),
      exactly('Use 2 hashtags', 2, s => s.match(/(?:^|\s)#[\p{L}\p{N}_]+/gu)?.length ?? 0),
      ban('No letter I', /i/i),
      ban('No “plant” in any word', /plant/i)
    ],
    hint: 'Try a “fern” on “Bumble”. Leave a space before each hashtag. #NoDrama is safe, #Single is a trap.',
    voiceTip: 'Say “P O V” and check for spaces. You can type the hashtags after.',
    reply: 'Your fern matched with a cactus. Neither has texted back, but they’re both facing the same window.',
    alternate: 'I set the distance to three feet. Your fern has a date with the basil on Thursday.'
  },
  {
    id: 'wifi', limit: 150, title: 'Explain Wi-Fi to a medieval knight.',
    placeholder: 'Sir, the castle has one bar…',
    rules: [
      words(14),
      { label: 'Max 4 letters per word', check: s => letters(s).every(w => w.length > 0 && w.length <= 4) },
      { label: 'No repeated words', check: s => {
        const list = letters(s.toLowerCase())
        return new Set(list).size === list.length
      } },
      { label: 'Capitalize each word', check: s => letters(s).every(w => /^\p{Lu}/u.test(w)) },
      rule('End with !!!', /!!!$/)
    ],
    hint: 'Try “Sir” for “knight”. “Wi-Fi” counts as four letters. “The” and “THE” count as the same word.',
    voiceTip: 'Start with “all caps” to capitalize every word. Say “triple bang” last.',
    reply: 'Sir Hugh has sworn to defend the router. We lost signal when he put it in a suit of armor.',
    alternate: 'He’s been pressing “Accept All Cookies” for half an hour. The kitchen staff are getting nervous.'
  },
  {
    id: 'sun', limit: 100, title: 'Convince the sun to take a day off.',
    placeholder: 'The moon can cover the shift…',
    rules: [
      words(10),
      { label: '3 letters per word', check: s => letters(s).every(w => w.length === 3) },
      { label: 'Same first and last word', check: s => {
        const list = letters(s.toLowerCase())
        return list.length > 1 && list[0] !== '' && list[0] === list.at(-1)
      } },
      ban('No letter E', /e/i),
      ban('All lowercase', /\p{Lu}/u)
    ],
    hint: '“pls” can open and close the prompt. “sun”, “day” and “off” all have three letters. Punctuation doesn’t count.',
    voiceTip: 'Start with “lowercase”. Check each word for exactly three letters.',
    reply: 'The sun approved your request. Your weather app still says “feels like 97°.”',
    alternate: 'The sun is out of office. For urgent matters, please contact the small light inside your fridge.'
  }
]

export const extraPacks = [
  { id: 'hustle', title: 'Side Hustles', rounds: hustle },
  { id: 'offline', title: 'Touch Grass', rounds: offline }
]
