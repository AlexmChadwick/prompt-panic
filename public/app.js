import { packs, evaluate, inspect, refusal, scoreGame, scoreRound } from './game.js'
import { categories, createDeck, scoreQuestion } from './freeplay.js'
import { createVoice } from './voice.js'
import { difficulties, withDifficulty } from './difficulty.js'
import { followCitation, sources } from './sources.js'

const $ = id => document.getElementById(id)
const editor = $('prompt')
let storage
try { storage = localStorage } catch {}
const deck = createDeck(storage)
const freeplay = {
  id: 'freeplay', title: 'Freeplay', index: 0, stage: 'play', draft: '', prompts: [],
  get rounds() { return [deck.round] }
}
const modes = new Map()
for (const [difficulty, label] of Object.entries(difficulties)) {
  const ranked = packs.map(pack => {
    const bestKey = 'best-' + pack.id + (difficulty === 'classic' ? '' : '-' + difficulty)
    let best = null
    try { best = storage?.getItem(bestKey) ?? null } catch {}
    return {
      ...pack, difficulty, bestKey, best: best === null ? null : Number(best),
      rounds: pack.rounds.map(round => withDifficulty(round, difficulty)),
      prompts: [], index: 0, posted: false, stage: 'play', draft: '', hint: false,
      nickname: '', status: '', attempts: 0
    }
  })
  modes.set(difficulty, [...ranked, freeplay])
  const button = document.createElement('button')
  button.textContent = label
  button.value = difficulty
  button.onclick = () => switchPack(ranked[sessions.indexOf(game)])
  $('difficulty').append(button)
  if (difficulty !== 'classic') {
    const { limit, bonus, rules } = ranked[0].rounds[0]
    const heading = document.createElement('h3')
    heading.textContent = label.toLowerCase() + ' · ' + limit + ' characters · +' + bonus + ' points'
    const list = document.createElement('ol')
    for (const rule of rules) {
      const item = document.createElement('li')
      item.textContent = rule.detail + ' '
      const cite = document.createElement('a')
      cite.href = '#source-' + rule.sourceKey
      cite.onclick = followCitation
      cite.textContent = sources[rule.sourceKey][0]
      item.append(cite)
      list.append(item)
    }
    $('checklists').append(heading, list)
  }
}
for (const [id, label] of Object.entries(categories)) {
  $('topic').add(new Option(label + ' (' + deck.stats(id).total + ')', id))
}
const requested = new URL(location.href).searchParams
let sessions = modes.get(requested.get('difficulty')) ?? modes.get('classic')
let game = sessions.find(s => s.id === requested.get('pack')) || sessions[0]
let rounds = game.rounds
let restoring = false
let boardRequest = 0
const glyph = id => '<svg aria-hidden="true"><use href="#' + id + '"/></svg>'
let audio
let muted = false
try { muted = localStorage.getItem('muted') === 'true' } catch {}

function chirp(notes, duration = .07) {
  if (restoring || muted || voice.active || !window.AudioContext) return
  audio ??= new AudioContext()
  if (audio.state === 'suspended') audio.resume()
  notes.forEach((hz, i) => {
    const t = audio.currentTime + i * duration
    const signal = audio.createOscillator()
    const volume = audio.createGain()
    signal.type = 'triangle'
    signal.frequency.value = hz
    volume.gain.setValueAtTime(0, t)
    volume.gain.linearRampToValueAtTime(.105, t + .009)
    volume.gain.exponentialRampToValueAtTime(.001, t + duration * 1.6)
    signal.connect(volume).connect(audio.destination)
    signal.start(t)
    signal.stop(t + duration * 2)
  })
}

function soundIcon() {
  const label = muted ? 'Unmute sound' : 'Mute sound'
  $('volume').title = label
  $('volume').setAttribute('aria-label', label)
  $('volume').innerHTML = glyph(muted ? 'mute' : 'sound')
}
const voice = createVoice({
  editor, onChange: refresh,
  sensitivity: () => Number($('sensitivity').value),
  onReading({db, threshold, loud}) {
    const percent = value => Math.max(0, Math.min(100, 100 * (value + 55) / 55)) + '%'
    $('levels').hidden = false
    $('levelBar').style.setProperty('--line', percent(threshold))
    $('levelFill').style.width = percent(db)
    $('levels').classList.toggle('loud', loud)
    $('micLabel').textContent = loud ? 'YELL!' : 'Voice'
  },
  onState(state, message) {
    const active = state !== 'off'
    const label = active ? 'Stop dictation' : 'Voice mode'
    $('voice').title = label
    $('voice').setAttribute('aria-label', label)
    $('voice').classList.toggle('recording', active)
    $('voice').innerHTML = glyph(active ? 'stop' : 'mic') + '<span>' + (active ? 'Stop' : 'Voice mode') + '</span>'
    $('voice').disabled = state === 'stopping'
    $('submit').disabled = active
    if (!active) $('levels').hidden = true
    $('micStatus').hidden = !message
    $('micStatus').textContent = message
    $('message').hidden = true
  }
})
let voiceIntro = true
$('voice').onclick = () => {
  if (voice.active) return voice.stop()
  if (voiceIntro || !voice.available) {
    $('micSetup').hidden = !voice.available
    $('micUnavailable').hidden = voice.available
    $('micUnavailable').textContent = !window.isSecureContext
      ? 'Voice mode requires HTTPS or localhost. You can still type your prompt.'
      : 'This browser doesn’t offer speech recognition. Try Chrome or use the microphone on your keyboard.'
    showModal('dictate', 'Voice mode')
  } else voice.start(rounds[game.index].voiceTip)
}
$('startMic').onclick = () => {
  voiceIntro = false
  $('dialog').close()
  voice.start(rounds[game.index].voiceTip)
}
document.addEventListener('visibilitychange', () => { if (document.hidden) voice.cancel() })
window.addEventListener('pagehide', voice.cancel)
document.addEventListener('keydown', e => { if (e.key === 'Escape') voice.cancel() })
editor.addEventListener('input', () => { $('micStatus').hidden = true })

soundIcon()
$('volume').onclick = () => {
  muted = !muted
  try { localStorage.setItem('muted', String(muted)) } catch {}
  soundIcon()
  chirp([550, 880])
}

function animate(el, name) {
  el.classList.remove(name)
  void el.offsetHeight
  el.classList.add(name)
}

function react(mood) {
  const face = {
    happy: 'M111 102q8 12 17 0',
    panic: 'M114 107a6 7 0 1 1 12 0a6 7 0 1 1-12 0',
    upset: 'M110 111q9-12 19 0',
    smug: 'M110 103q13 8 21-3'
  }
  $('mouth').setAttribute('d', face[mood])
  $('eyes').setAttribute('fill', mood === 'upset' ? '#ff9471' : '#6dffda')
  $('head').setAttribute('transform', 'rotate(' + ({happy:-8, panic:5, upset:-14, smug:-4})[mood] + ' 108 88)')
}

const segments = ['#75eac3','#75eac3','#a8e775','#cfe65a','#ffdf45','#ffcc3c','#ffa034','#ff853b','#ff623b','#ff4545']
for (const color of segments) {
  const cell = document.createElement('i')
  cell.style.setProperty('--fill', color)
  $('segments').append(cell)
}

function refresh() {
  const text = editor.value
  const round = rounds[game.index]
  $('counter').textContent = text.length + ' / ' + round.limit
  $('counter').classList.toggle('low', text.length >= round.limit * .9)
  $('message').hidden = true
  const { checks, result } = evaluate(round, text)
  let earned = false
  checks.forEach(({met, count}, i) => {
    const item = $('rules').children[i]
    if (met && !item.classList.contains('met')) earned = true
    item.classList.toggle('met', met)
    item.classList.remove('missing')
    item.setAttribute('aria-checked', String(met))
    item.querySelector('small').textContent = count
  })
  if (earned) chirp(checks.every(r => r.met) ? [620, 840] : [620])
  const { chaos } = result
  $('meter').setAttribute('aria-valuenow', chaos)
  Array.from($('segments').children).forEach((el, i) => el.classList.toggle('on', i < Math.round(chaos / 10)))
  react(chaos > 65 ? 'panic' : chaos > 35 ? 'smug' : 'happy')
}

function startRound(index, focus = true) {
  $('micStatus').hidden = true
  game.index = index
  game.stage = 'play'
  const round = rounds[index]
  $('feedback').hidden = $('clue').hidden = $('final').hidden = true
  $('play').hidden = $('composer').hidden = $('hint').hidden = false
  $('hint').setAttribute('aria-expanded', 'false')
  const free = game === freeplay
  $('rankedControls').hidden = free
  $('freeControls').hidden = !free
  $('topic').value = deck.category
  $('topic').disabled = false
  $('skip').hidden = false
  $('tryAgain').hidden = !free
  $('rules').classList.toggle('optional', free)
  $('rules').classList.toggle('long', Boolean(round.difficulty))
  editor.classList.toggle('structured', Boolean(round.difficulty))
  $('round').textContent = 'ROUND ' + (index + 1) + '/' + rounds.length
  Array.from($('steps').children).forEach((el, i) => el.classList.toggle('lit', i <= index))
  $('task').textContent = round.title
  $('clue').textContent = round.hint ?? ''
  $('rules').replaceChildren()
  for (const rule of round.rules) {
    const li = document.createElement('li')
    li.setAttribute('role', 'checkbox')
    li.setAttribute('aria-readonly', 'true')
    li.innerHTML = glyph('check')
    if (free) {
      const points = document.createElement('b')
      points.textContent = 'Bonus +5'
      li.prepend(points)
    }
    const label = document.createElement('span')
    label.textContent = rule.label
    li.append(label, document.createElement('small'))
    $('rules').append(li)
  }
  editor.value = restoring ? game.draft : ''
  editor.placeholder = round.placeholder
  editor.maxLength = round.limit
  refresh()
  if (focus) {
    animate($('play'), 'pop')
    editor.focus({ preventScroll: true })
    document.querySelector('.mission').scrollIntoView({block:'nearest'})
  }
}

function nextQuestion(category) {
  voice.cancel()
  deck.draw(category)
  freeplay.prompts = []
  rounds = freeplay.rounds
  startRound(0, false)
  animate($('play'), 'pop')
  chirp([640, 850])
}
$('skip').onclick = () => nextQuestion()
$('topic').onchange = () => nextQuestion($('topic').value)
$('tryAgain').onclick = () => {
  const text = game.prompts[0]
  game.prompts = []
  startRound(0)
  editor.value = text
  refresh()
  editor.setSelectionRange(text.length, text.length)
}

$('hint').onclick = () => {
  $('clue').hidden = !$('clue').hidden
  $('hint').setAttribute('aria-expanded', String(!$('clue').hidden))
  chirp([800, 610])
}
editor.addEventListener('input', refresh)
editor.addEventListener('keydown', e => {
  if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
    e.preventDefault()
    $('composer').requestSubmit()
  }
})

function stats(container, result) {
  container.replaceChildren()
  for (const [label, value] of [['On task', result.relevance], ['Clarity', result.clarity], ['Chaos', result.chaos]]) {
    const cell = document.createElement('span')
    const b = document.createElement('b')
    b.textContent = value + '%'
    cell.append(label + ' ', b)
    container.append(cell)
  }
}

function reaction(round, result, text) {
  if (game === freeplay) {
    if (result.relevance >= 30) return round.reply
    const confused = [
      'I asked for clarification and you sent me a side quest.',
      'I fed that into the other AI. It just sent back a picture of a door.',
      'I’m going to need a second prompt explaining the first prompt.',
      'I checked the assignment again. Are we in the same class?',
      'I read it three times. The third time was for me.'
    ]
    return confused[Number(round.id.split('-').at(-1)) % confused.length]
  }
  if (result.relevance < 35) return 'I ran your prompt through a translator. It came back as “sent from my pocket.” Did you read the assignment?'
  if (result.relevance < 65) return 'I’ve taken some creative liberties with the parts you left out. Legally, I can’t tell you which ones.'
  if (result.chaos < 38 && game.index === 0 && !game.attempts) {
    const calm = {
      classic: 'Clear. Reasonable. Professional. You do understand this is a game about having a meltdown, right?',
      coding: 'A perfectly civil bug report. I’ve marked it low priority. Estimated response time is eleven years.',
      hustle: 'Your raccoon is qualified, but I’m getting very little sense of his personal brand. Has he ever cried on LinkedIn?',
      offline: 'Your resting heart rate stayed exactly the same while typing that. Excellent form.'
    }
    return calm[game.id]
  }
  if (game.attempts % 2) return round.alternate
  if (round.id === 'cat') {
    const money = text.match(/\$\s*[1-9][\d,.]*/)?.[0]
    if (money?.length < 13) return 'For ' + money.replace(/[.,]+$/, '') + ' I got your cat elected. His first act as president was to push the nuclear codes off the table.'
  }
  if (round.id === 'app' && /no (?:bugs|mistakes|errors)|perfect|flawless/i.test(text)) return 'Good call on “no mistakes.” I was about to add several. Your billion-dollar app is now a PDF.'
  return round.reply
}

$('composer').onsubmit = e => {
  e.preventDefault()
  if (voice.active || $('composer').hidden || $('dialog').open) return
  const text = editor.value
  const draft = game.difficulty === 'hard' || game.difficulty === 'veryhard' ? evaluate(rounds[game.index], text) : null
  const issue = refusal(draft?.normalized ?? text)
  if (issue) {
    $('reason').textContent = '“' + issue[0] + '”'
    $('fix').textContent = issue[1]
    showModal('refusal', 'Claude has encountered an issue')
    chirp([300, 210, 120], .115)
    return
  }
  const missing = (draft?.checks ?? inspect(rounds[game.index], text)).filter(r => !r.met)
  if (game === freeplay ? !text.trim() : missing.length) {
    for (const el of $('rules').children) el.classList.toggle('missing', !el.classList.contains('met'))
    $('message').textContent = text.trim() ? 'Still missing - ' + missing.map(r => r.label).join(' · ') : 'Even artificial intelligence needs a prompt.'
    $('message').hidden = false
    animate($('composer'), 'shake')
    chirp([260, 165])
    editor.focus()
    return
  }
  game.prompts.push(text)
  feedback(text)
}

function feedback(text) {
  game.stage = 'feedback'
  const round = rounds[game.index]
  const free = game === freeplay
  const result = free ? scoreQuestion(round, text) : scoreRound(game.index, text, game.id, game.difficulty)
  if (free) {
    if (!restoring) deck.record(result.score)
    $('skip').hidden = true
    $('topic').disabled = true
  }
  $('composer').hidden = $('clue').hidden = $('hint').hidden = true
  $('feedback').hidden = false
  $('grade').textContent = 'SMOL AI SAYS…'
  if (round.bonus) $('grade').textContent = 'STRUCTURE +' + round.bonus + ' · MAX 100'
  $('points').textContent = result.score + ' / 100'
  if (free && result.bonus) $('grade').textContent = 'BONUS +' + result.bonus + ' INCLUDED'
  $('roast').textContent = reaction(round, result, text)
  stats($('stats'), result)
  const label = free ? 'Next question' : game.index === rounds.length - 1 ? 'Get final score' : 'Next round'
  $('advance').innerHTML = label + glyph('next')
  if (!restoring) $('advance').focus({preventScroll: true})
  react(result.score >= 70 ? 'smug' : 'upset')
  animate($('feedback'), 'pop')
  if (!restoring) $('feedback').scrollIntoView({block:'nearest'})
  chirp([523, 660, 784], .095)
}

$('advance').onclick = () => {
  if (game === freeplay) {
    nextQuestion()
    $('skip').focus({preventScroll:true})
    $('play').scrollIntoView({block:'nearest'})
    return
  }
  if (game.index + 1 < rounds.length) startRound(game.index + 1)
  else finish()
}

function finish() {
  game.stage = 'final'
  const result = scoreGame(game.prompts, game.id, game.difficulty)
  const next = sessions[(sessions.indexOf(game) + 1) % sessions.length]
  $('nextPack').innerHTML = next.title + ' ' + glyph('next')
  $('nextPack').onclick = () => switchPack(next)
  if (!restoring) {
    game.best = Math.max(game.best || 0, result.score)
    try { storage?.setItem(game.bestKey, game.best) } catch {}
    updatePacks()
  }
  game.score = result.score
  const [title, report] = result.score >= 90
    ? ['Chief Vibe Officer', 'You made a machine feel something. Unfortunately, it was fear.']
    : result.score >= 80 ? ['Senior Prompt Engineer', 'You turned five simple requests into a workplace incident. Welcome aboard.']
    : result.score >= 66 ? ['Certified Button Pusher', 'You have a bright future in asking someone else to do things.']
    : result.score >= 45 ? ['LinkedIn Thought Leader', 'You used a lot of words. We’re still investigating what they meant.']
    : ['Human CAPTCHA', 'Please select all squares containing a coherent thought.']
  $('play').hidden = true
  $('final').hidden = false
  $('post').hidden = game.posted
  $('score').textContent = result.score + '/100'
  $('rankTitle').textContent = title
  $('report').textContent = report
  $('status').textContent = restoring ? game.status : ''
  $('share').textContent = 'Copy result'
  stats($('averages'), result)
  $('review').open = false
  $('history').replaceChildren()
  result.results.forEach((round, i) => {
    const li = document.createElement('li')
    const heading = document.createElement('strong')
    heading.textContent = 'Round ' + (i + 1) + ' · ' + round.score + '/100'
    const text = document.createElement('p')
    text.textContent = game.prompts[i]
    li.append(heading, text)
    $('history').append(li)
  })
  $('name').value = restoring ? game.nickname : ''
  animate($('final'), 'pop')
  if (!restoring) $('final').scrollIntoView({block:'nearest'})
  chirp([523, 660, 784, 1046, 784, 1046], .105)
}
$('replay').onclick = () => {
  game.attempts++
  game.prompts = []
  $('history').replaceChildren()
  game.posted = false
  startRound(0)
}
function boardTitle() {
  return game.difficulty === 'classic' ? game.title : game.title + ' · ' + difficulties[game.difficulty]
}

function gameParams() {
  const params = new URLSearchParams({ pack: game.id })
  if (game !== freeplay && game.difficulty !== 'classic') params.set('difficulty', game.difficulty)
  return params
}

$('share').onclick = async () => {
  const text = 'Prompt Panic! ' + boardTitle() + ' · ' + game.score + '/100 · ' + $('rankTitle').textContent + '\n' + location.origin + location.pathname + '?' + gameParams()
  try {
    await navigator.clipboard.writeText(text)
    $('share').textContent = 'Copied!'
  } catch {
    $('status').textContent = text
  }
}

function showModal(id, title) {
  voice.cancel()
  for (const panel of ['board','how','refusal','dictate','personal','research']) $(panel).hidden = panel !== id
  $('modalTitle').textContent = title
  $('dialog').showModal()
  $('dialog').scrollTop = 0
}
$('instructions').onclick = () => showModal('how', 'How to play')
$('why').onclick = () => showModal('research', 'why these rules?')
for (const [key, [author, year, title, url, tip]] of Object.entries(sources)) {
  const item = document.createElement('li')
  const link = document.createElement('a')
  item.id = 'source-' + key
  link.href = url
  link.target = '_blank'
  link.rel = 'noreferrer'
  link.textContent = title
  const credit = document.createElement('small')
  credit.textContent = author + ' · ' + (year ?? 'Undated guide')
  item.append(link, credit)
  if (tip) item.append(tip)
  $('sources').append(item)
}
$('closeBtn').onclick = $('gotIt').onclick = $('retry').onclick = () => $('dialog').close()
$('dialog').onclose = () => { if (!$('refusal').hidden) editor.focus() }
$('dialog').onclick = e => {
  const rect = $('dialog').getBoundingClientRect()
  if (e.target === $('dialog') && (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom)) $('dialog').close()
}

function displayEntries(entries) {
  $('entries').replaceChildren()
  if (!entries.length) $('entries').textContent = 'No scores yet. Five rounds stand between you and a completely uncontested first place.'
  entries.forEach(({name, score}, index) => {
    const row = document.createElement('div')
    row.className = 'entry'
    for (const [tag, text] of [['strong', '#' + (index + 1)], ['span', name], ['b', score]]) {
      const el = document.createElement(tag)
      el.textContent = text
      row.append(el)
    }
    $('entries').append(row)
  })
}

async function leaderboard(body) {
  const options = body ? {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body)} : {}
  const response = await fetch('./api/leaderboard?' + gameParams(), {...options, signal:AbortSignal.timeout(8000)})
  const data = await response.json()
  if (!response.ok) throw new Error(data.error)
  return data
}
function showPersonalStats() {
  const all = deck.stats()
  $('freeTotal').textContent = all.answered + ' of ' + all.total + ' answered'
  $('topicStats').replaceChildren()
  for (const [id, label] of Object.entries(categories)) {
    if (id === 'all') continue
    const {answered, total, best} = deck.stats(id)
    const row = document.createElement('div')
    row.className = 'entry'
    const name = document.createElement('span')
    name.textContent = label
    const count = document.createElement('small')
    count.textContent = answered + '/' + total
    const score = document.createElement('b')
    score.textContent = best === null ? '-' : 'Best ' + best
    row.append(name, count, score)
    $('topicStats').append(row)
  }
  showModal('personal', 'Freeplay stats')
}

$('leaders').onclick = async () => {
  if (game === freeplay) return showPersonalStats()
  const request = ++boardRequest
  showModal('board', boardTitle() + ' leaderboard')
  $('entries').textContent = 'Counting very important points…'
  try {
    const data = await leaderboard()
    if (request === boardRequest) displayEntries(data.entries)
  } catch { if (request === boardRequest) $('entries').textContent = 'The leaderboard is unavailable. You can still play and score on this device.' }
}
$('post').onsubmit = async e => {
  e.preventDefault()
  const form = e.currentTarget
  if (game.posted || $('replay').disabled) return
  const name = $('name').value.trim()
  if (!/^[\p{L}\p{N} _-]{1,16}$/u.test(name) || !/[\p{L}\p{N}]/u.test(name)) {
    $('status').textContent = 'Use a letter or number. Spaces, hyphens and underscores are fine too.'
    return
  }
  $('status').textContent = 'Checking score…'
  form.querySelector('button').disabled = $('replay').disabled = true
  try {
    const data = await leaderboard({name, prompts:game.prompts, pack:game.id, difficulty:game.difficulty})
    ++boardRequest
    game.posted = true
    form.hidden = true
    $('status').textContent = 'Posted as ' + name + ' · Rank #' + data.rank
    chirp([659, 988])
    displayEntries(data.entries)
    if (!$('dialog').open) showModal('board', 'You placed #' + data.rank + '!')
  } catch (error) {
    $('status').textContent = /^(This run|Too many|Invalid run|Use )/.test(error.message) ? error.message : 'Couldn’t post your score. Try again shortly.'
  } finally {
    form.querySelector('button').disabled = $('replay').disabled = false
  }
}
function updatePacks() {
  $('modeBar').hidden = game === freeplay
  for (const button of $('difficulty').children) {
    button.setAttribute('aria-pressed', String(button.value === game.difficulty))
  }
  $('leaders').innerHTML = glyph('trophy') + (game === freeplay ? 'My stats' : 'Leaderboard')
  for (const [i, button] of Array.from($('packs').children).entries()) {
    const session = sessions[i]
    button.setAttribute('aria-pressed', String(session === game))
    if (session === freeplay) {
      button.title = 'Freeplay · ' + deck.stats().total + ' questions'
      continue
    }
    button.title = session.title + (session.best !== null ? ' · Best ' + session.best + '/100' : ' · 5 missions')
    button.classList.toggle('complete', session.best !== null)
  }
}

function switchPack(next) {
  if (game === next || $('replay').disabled) return
  voice.cancel()
  game.draft = editor.value
  game.hint = !$('clue').hidden
  game.nickname = $('name').value
  game.status = $('status').textContent
  game = next
  if (game !== freeplay) sessions = modes.get(game.difficulty)
  rounds = next.rounds
  const stage = game.stage
  restoring = true
  startRound(game.index, false)
  if (stage === 'feedback') feedback(game.prompts[game.index])
  else if (stage === 'final') finish()
  else if (game.hint) $('hint').click()
  restoring = false
  updatePacks()
  const url = new URL(location.href)
  url.searchParams.delete('difficulty')
  for (const [key, value] of gameParams()) url.searchParams.set(key, value)
  history.replaceState(null, '', url)
  animate(stage === 'final' ? $('final') : $('play'), 'pop')
  $('packs').scrollIntoView({block:'nearest'})
  chirp([520, 690])
}

for (const [i, session] of sessions.entries()) {
  const button = document.createElement('button')
  if (session === freeplay) button.className = 'free-tab'
  button.innerHTML = glyph(session.id) + session.title
  button.onclick = () => switchPack(sessions[i])
  $('packs').append(button)
}
updatePacks()
startRound(0, false)
