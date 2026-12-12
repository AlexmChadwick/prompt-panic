import { applyYells, openMeter } from './loudness.js'

// Only the dictated portion is transformed. Existing typed text stays intact.
export function formatSpeech(text) {
  const words = text.trim()
    .replace(/\s*\bnew line\b[.,]?\s*/gi, '\n')
    .replace(/\s*\bunderscore\b\s*/gi, '_')
    .replace(/\bquestion mark\b/gi, '?')
    .replace(/\bfour (?:zero|oh) four\b/gi, '404')
    .replace(/\b(99|100) percent\b/gi, '$1%')
    .replace(/\b(?:triple (?:bang|exclamation(?: mark| point)?s?)|three exclamation (?:marks|points))\b[.]?/gi, '!!!')
    .replace(/\bexclamation (?:mark|point)\b/gi, '!')
    .replace(/\b(?:sad face|frowny face)\b[.]?/gi, ':(')
    .replace(/\b(?:heart symbol|less than (?:three|3))\b/gi, '<3')
    .replace(/\b(?:l\.?\s*o\.?\s*l|ell oh ell)\b\.?$/i, 'LOL')
    .replace(/\b(\d+(?:,\d{3})*) dollars?\b/gi, (_, amount) => '$' + amount)
    .replace(/\b(?:yell|shout)\s+([a-z]+)\b/gi, (_, word) => word.toUpperCase())
    .replace(/\s+([?!.,])/g, '$1')
  if (/^all caps\b/i.test(words)) return words.replace(/^all caps[.,:!]?\s*/i, '').toUpperCase()
  if (/^lower ?case\b/i.test(words)) return words.replace(/^lower ?case[.,:!]?\s*/i, '').toLowerCase()
  return words
}

const errors = {
  'not-allowed': 'Microphone access was blocked. Allow it in site settings or keep typing.',
  'service-not-allowed': 'Speech recognition is disabled. Try keyboard dictation or type your prompt.',
  'audio-capture': 'No working microphone found. Check your microphone and try again.',
  'network': 'The browser couldn’t reach its speech service. Try keyboard dictation or keep typing.',
  'no-speech': 'No speech detected. Try again a little louder.',
  'language-not-supported': 'English dictation is unavailable. Try keyboard dictation or type your prompt.'
}

// Recognition belongs to one draft. Late callbacks must never edit the next round.
export function createVoice({ editor, onChange, onState, onReading = () => {}, sensitivity = () => 0 }) {
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition
  let current, deadline, watchdog, meter, started = false, stopping = false
  function finish(message = '', abort = false) {
    const previous = current
    current = null
    clearTimeout(deadline)
    clearTimeout(watchdog)
    meter?.close()
    meter = null
    if (abort && previous && started) previous.abort()
    started = stopping = false
    editor.readOnly = false
    onState('off', message)
  }

  function stop() {
    if (!current || stopping) return
    if (!started) return finish()
    stopping = true
    onState('stopping', 'Finishing dictation…')
    clearTimeout(deadline)
    watchdog = setTimeout(() => finish('', true), 2400)
    current.stop()
  }

  async function start(tip) {
    if (current || !Recognition) return
    const draft = editor.value
    const prefix = draft + (draft && !/\s$/.test(draft) ? ' ' : '')
    if (prefix.length >= editor.maxLength) return finish('Make some room in your prompt before dictating.')
    try {
      const mic = current = new Recognition()
      mic.lang = 'en-US'
      mic.continuous = true
      mic.interimResults = true
      mic.maxAlternatives = 1
      editor.readOnly = true
      onState('starting', 'Waiting for the microphone…')
      mic.onstart = () => {
        if (mic !== current || stopping) return
        onState('listening', 'Listening… ' + (meter ? tip : 'Say “shout” before a word for caps.'))
        deadline = setTimeout(stop, 45000)
      }
      mic.onresult = event => {
        if (mic !== current) return
        const transcript = Array.from(event.results, result => result[0].transcript.trim()).join(' ')
        const addition = formatSpeech(meter ? applyYells(transcript, meter.frames) : transcript)
        const full = addition ? prefix + addition : draft
        editor.value = full.slice(0, editor.maxLength)
        editor.scrollTop = editor.scrollHeight
        onChange()
        if (full.length >= editor.maxLength) finish('Character limit reached. Check the end of your prompt.', true)
      }
      mic.onerror = event => {
        if (mic === current) finish(errors[event.error] || 'Dictation stopped. Try again or keep typing.')
      }
      mic.onend = () => {
        if (mic === current) finish(editor.value === draft ? errors['no-speech'] : '')
      }
      let track
      try {
        meter = openMeter(onReading, sensitivity)
        if (meter) track = await meter.ready
      } catch (error) {
        if (mic !== current) return
        meter?.close()
        meter = null
        if (error.name === 'NotAllowedError') return finish(errors['not-allowed'])
      }
      if (mic !== current) return
      started = true
      if (track) {
        try { mic.start(track) }
        catch { mic.start() }
      } else mic.start()
    } catch {
      finish('Dictation couldn’t start. Check your browser permissions or keep typing.')
    }
  }
  function cancel() { if (current) finish('', true) }
  return { start, stop, cancel, available: !!Recognition && window.isSecureContext, get active() { return !!current } }
}
