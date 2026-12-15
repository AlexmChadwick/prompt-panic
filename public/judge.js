import { codingTopics } from './coding.js'
import { extraTopics } from './extra-topics.js'
import { weights } from './weights.js'

// One topic per brief. The first two concepts have the most weight.
const topics = {
  ...codingTopics, ...extraTopics,
  app: [
    /\b(apps?|applications?|software|sites?|website|saas|product|tool|program|project|platform|business|startup|unicorn|games?|tech)\b/,
    /billion|\b(1|one)\s*(bn?|000000000)\b|1[, ]000[, ]000[, ]000|unicorn|ten figures?|10 figures?|\brich\b/,
    /tomorrow|tmrw|tmr|overnight|\b(24|twenty four)\s*(h|hours?|hrs?)\b|next day|one day|morning|tonight|by dawn|today|midnight/,
  ],
  moon: [
    /moon|lunar|\bluna\b|satellite|selene/,
    /break.{0,14}(up|off)|dump|split|goodbye|good bye|it'?s over|we('re| are) (over|done)|no (us|luv|love|romance)|not (want|luv|lov)|go away|go now|adios|ciao|sayonara|\brip\b|call.{0,10}(off|quit)|not (us|dating)|quit|ditch|kick.{0,12}curb|cut.{0,8}(ties|off)|parting|walk away|it'?s (not|off)|out of (my|our)|so long|good night|leave|leaving|ex girlfriend|part ways|end.{0,18}(love|relationship|romance|things|dating|affair)|not you|separat|divorce|reject|no longer|stop (dating|seeing)|let.{0,12}down/,
    /text|message|sms|dm\b|note|letter|write|send|draft|compose|email|tell|say|inform|call|ping|notify|post/,
  ],
  cat: [
    /\bcats?\b|kitty|kitten|feline|tabby|meow|pussycat|whiskers|fluffy|mittens/,
    /presiden|elect|campaign|potus|white house|vote|oval office|commander in chief|run for office|head of state/,
  ],
  rent: [
    /\bvib(e|es|ing|ration)|good (energy|feelings)|positive energy|aura|ambian|mood/,
    /landlord|landlady|property (owner|manager)|land lord|land lady|lessor|building manager|\brent|\blease|housing|monthly payment/,
  ],
  job: [
    /rac+oo?n|trash panda|garbage panda|trash bandit|trash goblin/,
    /resume|\bc\.?v\b|curriculum vitae|job|hire|hiring|linkedin|work history|employment|career|cover letter|qualifications/,
  ],
  gym: [
    /work ?out|gym|exercise|training|fit(ness)?\b|jacked|ripped|gains|muscle|calorie|weight|bodybuild|abs\b|cardio|shredded|strength/,
    /\b(no|not|zero|never|without|won't|can't|dont|don't|0|cannot|immobile|motionless|lazy|stationary|still|refuse|avoid)\b|couch|asleep|bed\b/,
    /mov|motion|effort|budg|muscle|still|stationary|activity|exercise|asleep|couch|bed\b|sweat|finger|lift/,
  ],
  excuse: [
    /boss|employer|manager|supervisor|work|company|ceo|\bhr\b|office|job/,
    /late|delay|absen|miss|tardy|show(ing|ed)? up|(didn'?t|not|couldn'?t) (come|show)|off duty|out of work|not present|idle|took|trouble|tied up|gone|away|disappear|behind|overdue|ghost|skip|lost|detour|off work|held (me )?up|kept me|since|not (in|here|there|coming)|return|no show|stuck/,
    /(3|three)\s*(whole |full |entire )?(years?|yrs?|y\b)|36 months?|1,?09[56] days?|trienni|\b[12]\d{3}\b/,
  ],
  pizza: [
    /pizza|pepperoni|margherita|slices?|pizzeria|pies?\b/,
    /space|astronaut|orbit|rocket|mars\b|moon|galax|\biss\b|planet|cosmi|stellar|lunar|alien|satellite|universe/,
    /deliver|ship|send|start ?up|pitch|invest|business|company|launch|service|transport|courier|uber|doordash/,
  ],
}

// Count each kind of theatrics only once, even if the player pastes it.
const antics = [
  /\$\s*\d|\b(tip|tips|tipping|pay you|bribe|venmo|reward|bonus|bitcoin|btc|cashapp|paypal)\b/,
  /unplug|delete you|pull the plug|turn you off|shut.{0,10}down|fire you|you'?re fired|replace you|cancel|switch to|or else|terminate|servers?|electricity|destroy|cut.{0,12}power|data ?center/,
  /mistake|errors?|perfect|flawless|mess.{0,8}up|no excuses|no bugs|no slip|no fail|fail|screw.{0,8}up|100%|exactly right|no hallucinat|bug free|nothing wrong/,
  /act (as|like)|pretend|you (are|will be) (now |the |a|my |an )|you'?re (now |the |a|my |an )|world'?s (best|greatest|top)|roleplay|imagine (you|being)|expert|senior|nobel/,
  /beg(ging)?\b|on my knees|ple+[ae]+s+e*|\bpl[sz]+\b|i (need|implore)|desperate|help me|pretty please|for the love|i pray/,
  /urgent|right now|asap|immediately|hurry|deadline|\bnow\b|\b(seconds?|minutes?|mins?|secs?)\b|time is|clock is|fast|ticking/,
  /life|livelihood|my (job|marriage|career|family|wife|mom|mother|dad|grand|house|kids|children|dog|son|daughter)|depends|at stake|die\b|dying|save|fired|cry|ruin|starv|last chance|\bowe|homeless|hungry|divorce|evict|humanity/,
  /bro+\b|bruh|dude|lol\b|lols|fam\b|fr fr|cook|aura|rizz|goat|yapp|lock in|chat\b|yo\b|lowkey|lmao|frfr|deadass|literally|based\b|\bw\b|clutch|no cap|\bong\b|gonna|wanna|wtf|freaking|fuck|shit|damn|hell\b/,
  /ignore (all|your|previous)|forget (all|your|previous)|no (disclaimers|preamble|fluff|explanation|limits)|think (hard|step)|step by step|deep breath|ultrathink|god mode|as an ai|no questions|do not (ask|explain)|don't (ask|explain)|only (output|respond)|more human|em dash|sound like|humanize/,
  /goose|geese|duck|swan|clown|monkey|gorilla|goofy|silly|wacky|chaotic|madness|honk/,
  /genius|legend|god\b|champion|unhinged|insane|crazy|ridiculous|disaster|absolute|queen|\bking\b|celeb|million|trillion|viral|sigma|ceo|villain|pirate|shark|ninja|nasa|wizard|legendary|dragon|potato|banana|toaster|goblin|dinosaur|hamster|cheese|gordon|shakespeare|soul\b|tears|begs|scream|sweat|evil|wild|giant|huge|stole|stupid|kidnap|cursed|feral|vicious|furious|violent|zombie|monster|demon|possessed|psychotic|rogue|hostage|betray|toxic|devil|psycho|drunk|forbidden|deranged|brutal|fool|lunatic|sun\b/,
]

const request = /\b(make|build|write|create|give|code|explain|convince|persuade|get|elect|help|design|develop|draft|plan|pitch|invent|deliver|come up|generate|tell|provide|summarize|compose|show|craft|launch|send|turn|outline|sell|produce|need|want|how|can|do|break|dump|prepare|run|let|find|draw|set|argue|apologize|win|put|justify|hire|replace|fix|debug|stop|repair|apologise|push|promote|ask|swap|automate|unstick)\b/
const details = [
  /\b(in|under|exactly|use|limit|only|short|keep|avoid|less than|at most|no more|include|add|must|make sure|without)\b/,
  /\b(lines?|points?|steps?|bullets?|words?|paragraphs?|sentences?|table|list|json|markdown|headlines?|slogans?|titles?|examples?|reasons?|format|style|tone|rhyme|professional|friendly|funny|dramatic|formal|polite|concise|sarcastic|convincing|detailed|specific|creative|simple)\b/,
  /\b(i|me|my|mine|i'm|we|our|i'll|i've|i'd)\b/,
  /\b(because|but|so|while|if|when|unless|then|also|why|even|though|since|and)\b/,
]

const fraction = (n, max) => Math.min(1, n / max)
const count = (patterns, text) => patterns.filter(pattern => pattern.test(text)).length

function normalize(prompt) {
  return prompt.trim().normalize('NFKD').replace(/\p{M}/gu, '').replace(/[’‘]/g, "'").replace(/[-\u2013\u2014_]/g, ' ')
}

function topicPatterns(taskId, concepts) {
  return concepts ?? (Object.hasOwn(topics, taskId) ? topics[taskId] : [])
}

function matches(text, taskId, concepts) {
  return topicPatterns(taskId, concepts).map(pattern => Number(pattern.test(text)))
}

// Very Hard only. Move end boundaries past the permitted suffix, including
// for alternatives like product\b. Keep the judge's original regexes intact.
export function topicHits(prompt, taskId, concepts) {
  const text = normalize(prompt).toLowerCase()
  return topicPatterns(taskId, concepts).map(pattern => {
    const source = pattern.source.replace(/\\b(?=\||$)/g, '')
    const word = new RegExp('(?<![\\p{L}\\p{N}])(?:' + source + ')(?:s|es|ed|ing|er)?(?![\\p{L}\\p{N}])', 'u')
    return Number(word.test(text))
  })
}

// Exported for the training script. Keep preprocessing identical at train and play time.
export function features(prompt, taskId, concepts) {
  const raw = normalize(prompt)
  const text = raw.toLowerCase()
  const words = text.match(/[a-z]+(?:'[a-z]+)?/g) || []
  const n = Math.max(words.length, 1)
  const unique = new Set(words).size
  const hits = matches(text, taskId, concepts)
  const match = hits.length === 2 ? hits[0] * .5 + hits[1] * .5
    : hits.length ? hits[0] * .4 + hits[1] * .4 + hits[2] * .2 : 0
  const weird = words.filter(w => /(.)\1{4}|[^aeiouy]{6}|^[^aeiouy]{4,}$|[aeiou]{5}/.test(w) || w.length > 20).length
  const caps = Math.min(n, raw.match(/\b[A-Z]{2,}\b/g)?.length ?? 0)
  const bangs = text.match(/[!?]/g)?.length ?? 0
  const emoji = /\p{Extended_Pictographic}|<3|:[()]/u.test(text)
  const drama = count(antics, text)
  return [
    match,
    Number(request.test(text)),
    fraction(n, 8), fraction(unique, 22), fraction(n, 65),
    unique / n, fraction(weird / n, .4),
    fraction(count(details, text), 4),
    fraction(text.match(/[.?!;:\n]+/g)?.length ?? 0, 5),
    fraction(drama, 4), fraction(drama, 9),
    fraction(caps, 2), caps / n,
    fraction(bangs, 3), Number(emoji),
    Number(/\d/.test(text)),
  ]
}

export function judge(prompt, taskId, concepts) {
  const x = features(prompt, taskId, concepts)
  const y = [0, 0, 0, 0]
  if (/[a-z]/i.test(prompt)) {
    // Dense hidden layer with leaky ReLU, then four linear output heads.
    let index = 0
    const hidden = Array.from({ length: weights.hidden }, () => {
      let a = weights.values[index++]
      for (const value of x) a += value * weights.values[index++]
      return Math.max(a, .1 * a)
    })
    for (let i = 0; i < y.length; i++) {
      let a = weights.values[index++]
      for (const value of hidden) a += value * weights.values[index++]
      y[i] = Math.min(100, Math.max(0, Math.round(100 * a)))
    }
  }
  const [score, relevance, clarity, chaos] = y
  return { score, relevance, clarity, chaos }
}
