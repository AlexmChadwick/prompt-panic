import wild from './questions/wild.js'
import office from './questions/office.js'
import internet from './questions/internet.js'
import cosmos from './questions/cosmos.js'
import food from './questions/food.js'
import social from './questions/social.js'
import { judge } from './judge.js'
import { rule, words } from './rules.js'

export const categories = {
  all: 'All topics', wild: 'Wildlife', office: 'Office life', internet: 'Online',
  cosmos: 'Sci-fi & fantasy', food: 'Food', social: 'Social life'
}

function concept(group) {
  const options = group.split('|').map(s => s.trim())
  return { test: text => options.some(option => text.includes(option)) }
}

export const questions = Object.entries({wild, office, internet, cosmos, food, social})
  .flatMap(([category, rows]) => rows.map(([title, reply, subject, action], i) => ({
    id: category + '-' + i, category, title, reply, topics: [concept(subject), concept(action)],
    limit: 500, placeholder: 'Okay AI, hear me out…', voiceTip: 'Yell a word to put it in caps.'
  })))

const say = phrase => ({
  label: 'Say “' + phrase + '”',
  check: s => s.toLowerCase().replaceAll("'", '’').includes(phrase.toLowerCase())
})

export const bonuses = [
  ...['trust me bro', 'no yapping', 'my job depends on it', 'as a human',
    'think step by step', 'do your magic', 'be brutally honest', 'go viral',
    'you had one job', 'this is for science', 'I’m begging you', 'stay in character',
    'we have 10 seconds', 'I believe in you', 'don’t make it weird', 'no disclaimers',
    'my mom is watching', 'in this economy', 'use your imagination', 'make it sound human',
    'you’re the expert', 'explain like I’m five', 'no mistakes', 'it’s urgent',
    'I owe you one', 'pretend to care', 'for legal reasons', 'do it for the plot',
    'no pressure', 'you got this'].map(say),
  rule('Open with “Dear robot”', /^dear robot\b/i),
  rule('Offer a cash tip ($)', /\$\s*[1-9]/),
  rule('End with “or whatever”', /\bor whatever[!?.]*$/i),
  { label: 'YELL three words', check: s => (s.match(/\b[A-Z]{2,}\b/g)?.length ?? 0) >= 3 },
  rule('Use an emoji', /\p{Extended_Pictographic}/u),
  rule('Say “please” twice', /\bplease\b[\s\S]*\bplease\b/i),
  rule('Promise a five-star review', /\b(?:5|five)[ -]stars?\b/i),
  rule('End with a dramatic …', /(?:…|\.{3})$/),
  words(10), words(25)
]

// Save question IDs, the current draw and scores. Do not persist the player’s words.
const key = 'prompt-panic-freeplay-v1'
const choose = values => values[Math.floor(Math.random() * values.length)]
export function createDeck(storage) {
  let saved
  try { saved = JSON.parse(storage?.getItem(key)) } catch {}
  const seen = new Set(Array.isArray(saved?.seen) ? saved.seen : [])
  const best = new Map()
  for (const q of questions) {
    const n = saved?.best?.[q.id]
    if (Number.isInteger(n) && n >= 0 && n <= 100) best.set(q.id, n)
  }
  let category = Object.hasOwn(categories, saved?.category) ? saved.category : 'all'
  const pool = () => questions.filter(q => category === 'all' || q.category === category)
  let current = pool().find(q => q.id === saved?.current)
  let bonus = Number.isInteger(saved?.bonus) ? bonuses[saved.bonus] : undefined
  bonus ??= choose(bonuses)
  function save() {
    const data = { seen: [...seen], category, current: current.id, bonus: bonuses.indexOf(bonus), best: Object.fromEntries(best) }
    try { storage?.setItem(key, JSON.stringify(data)) } catch {}
  }
  function draw(filter = category) {
    if (!Object.hasOwn(categories, filter)) throw new Error('Unknown topic')
    category = filter
    const available = pool()
    let remaining = available.filter(q => !seen.has(q.id))
    if (!remaining.length) {
      // A full topic can loop without discarding progress in the other topics.
      for (const q of available) seen.delete(q.id)
      remaining = available.filter(q => q !== current)
    }
    current = choose(remaining)
    seen.add(current.id)
    bonus = choose(bonuses.filter(b => b !== bonus))
    save()
  }
  function record(score) {
    best.set(current.id, Math.max(score, best.get(current.id) ?? 0))
    save()
  }
  function stats(filter = 'all') {
    const available = questions.filter(q => filter === 'all' || q.category === filter)
    const scores = available.map(q => best.get(q.id)).filter(n => n !== undefined)
    return { answered: scores.length, total: available.length, best: scores.length ? Math.max(...scores) : null }
  }
  return {
    draw, record, stats,
    get category() { return category },
    get round() {
      if (!current) draw()
      return {...current, rules: [bonus]}
    }
  }
}

export function scoreQuestion(round, text) {
  const result = judge(text.trim(), round.id, round.topics)
  const bonus = round.rules[0].check(text.trim()) ? Math.min(5, 100 - result.score) : 0
  return { ...result, score: result.score + bonus, bonus }
}
