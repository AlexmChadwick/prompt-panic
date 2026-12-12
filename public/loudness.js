// Keep a trace of energy, never samples. At ~50 observations/second this is
// small enough to align again when the recognizer revises a partial result.
export function rmsDb(samples) {
  let sum = 0
  for (const x of samples) sum += x * x
  return 10 * Math.log10(Math.max(1e-9, sum / samples.length))
}

export function createDetector() {
  const frames = []
  let limit = -16
  let lastUpdate = -Infinity
  let loudUntil = -Infinity

  function sample(time, db, sensitivity = 0) {
    // Follow the conversational level over the previous few seconds. Ignore
    // silence and already loud frames so a sustained shout stays a shout.
    if (time - lastUpdate >= 180) {
      lastUpdate = time
      const speech = frames.slice(-180).filter(f => f.time > time - 3500 &&
        f.db > -47 && !f.loud).map(f => f.db).sort((a,b) => a - b)
      if (speech.length >= 18) {
        const typical = speech[Math.floor(speech.length * .65)]
        limit = Math.max(-31, Math.min(-13, typical + 10))
      }
    }
    const threshold = limit - sensitivity
    const frame = { time, db, over: db >= threshold, loud: false }
    frames.push(frame)
    // A single click or plosive shouldn't capitalize anything.
    const recent = frames.slice(-8).filter(f => f.time >= time - 125 && f.over)
    if (recent.length >= 4 && time - recent[0].time >= 60 && frame.over) {
      for (const f of recent) f.loud = true
      loudUntil = time + 250
    }
    return { db, threshold, loud: time < loudUntil }
  }
  return { frames, sample }
}

// The Web Speech API gives us text without word timestamps. Prefer distinct
// spoken bursts; for connected speech, apportion voiced time among the words.
export function applyYells(text, frames) {
  if (!frames.some(f => f.loud)) return text
  const tokens = [...text.matchAll(/[a-z]+(?:['’][a-z]+)*|[0-9]+/gi)]
  if (!tokens.length) return text
  const voice = frames.filter(f => f.db > -47)
  const groups = []
  let last = -Infinity
  for (const frame of voice) {
    if (frame.time - last > 105) groups.push([])
    groups.at(-1).push(frame)
    last = frame.time
  }
  const distinct = groups.filter(g => g.length >= 3)
  const counts = tokens.map((_,i) => {
    const samples = distinct.length === tokens.length ? distinct[i]
      : voice.slice(Math.floor(i * voice.length / tokens.length), Math.floor((i+1) * voice.length / tokens.length))
    return samples.filter(f => f.loud).length / Math.max(1, samples.length)
  })
  const best = Math.max(...counts)
  let i = 0
  return text.replace(/[a-z]+(?:['’][a-z]+)*|[0-9]+/gi, word => {
    const fraction = counts[i++]
    return fraction >= .38 || (fraction > 0 && fraction === best) ? word.toUpperCase() : word
  })
}

// Attach a meter to the same microphone track where supported. Dictation
// still works via the browser's default speech input if metering is absent.
export function openMeter(onReading, sensitivity) {
  const Audio = window.AudioContext || window.webkitAudioContext
  const media = window.navigator?.mediaDevices
  if (!Audio || !media?.getUserMedia) return null
  const context = new Audio()
  const detector = createDetector()
  let stream, timer, closed = false
  function close() {
    if (closed) return
    closed = true
    clearInterval(timer)
    stream?.getTracks().forEach(t => t.stop())
    context.close().catch(() => {})
  }
  const ready = (async () => {
    const resumed = context.resume().catch(() => {})
    stream = await media.getUserMedia({ audio: { autoGainControl: false, channelCount: 1 } })
    if (closed) {
      stream.getTracks().forEach(t => t.stop())
      return
    }
    await resumed
    if (closed) return
    const source = context.createMediaStreamSource(stream)
    const analyser = context.createAnalyser()
    analyser.fftSize = context.sampleRate > 32000 ? 1024 : 512
    source.connect(analyser)
    const buffer = new Float32Array(analyser.fftSize)
    timer = setInterval(() => {
      analyser.getFloatTimeDomainData(buffer)
      onReading(detector.sample(performance.now(), rmsDb(buffer), sensitivity()))
    }, 20)
    return stream.getAudioTracks()[0]
  })()
  return { ready, close, frames: detector.frames }
}
