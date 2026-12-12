import assert from 'node:assert/strict'
import test from 'node:test'
import { createDetector, applyYells, rmsDb } from '../public/loudness.js'
import { createVoice, formatSpeech } from '../public/voice.js'

test('dictation supports voice shortcuts for the escalating rules', () => {
  assert.equal(formatSpeech('Shout please build it now'), 'PLEASE build it now')
  assert.equal(formatSpeech('You are great for 50 dollars triple bang.'), 'You are great for $50!!!')
  assert.equal(formatSpeech('Lower case Bro bro Bro sad face.'), 'bro bro bro :(')
  assert.equal(formatSpeech('All caps, dump Luna by SMS heart symbol L O L.'), 'DUMP LUNA BY SMS <3 LOL')
})

test('partial transcripts replace each other, preserve the draft, and stop at the cap', t => {
  let mic, state, message
  class MockMic {
    start() { mic = this; this.onstart() }
    stop() { this.onend() }
    abort() { this.onend() }
    say(transcript) { this.onresult({results: [[{transcript}]]}) }
  }
  globalThis.window = { webkitSpeechRecognition: MockMic, isSecureContext: true }
  const editor = { value:'Hey', maxLength: 20 }
  const voice = createVoice({
    editor, onChange() {},
    onState(s, m) { state = s; message = m }
  })
  t.after(() => { voice.cancel(); delete globalThis.window })
  assert.ok(voice.available)
  voice.start('hint')
  assert.equal(state, 'listening')
  mic.say('shout')
  mic.say('shout please')
  assert.equal(editor.value, 'Hey PLEASE')
  voice.stop()
  assert.equal(state, 'off')
  assert.equal(editor.readOnly, false)
  const old = mic
  voice.start('hint')
  old.say('this must be ignored')
  assert.equal(editor.value, 'Hey PLEASE')
  mic.say('build a very important app')
  assert.equal(editor.value.length, 20)
  assert.equal(state, 'off')
  assert.match(message, /limit/)
  editor.value = 'Saved'
  voice.start('hint')
  mic.onerror({error:'not-allowed'})
  assert.equal(voice.active, false)
  assert.equal(editor.readOnly, false)
  assert.match(message, /blocked/)
  assert.equal(editor.value,'Saved')
})


function sampleTrace(sequence, sensitivity = 0) {
  const detector = createDetector()
  let time = 0
  for (const [db, ms] of sequence) {
    for (let i = 0; i < ms; i += 20) detector.sample(time += 20, db, sensitivity)
  }
  return detector.frames
}

test('measures RMS, ignores silence, room noise, brief clicks and regular speaking volume', () => {
  assert.equal(rmsDb([0,0]), -90)
  assert.ok(Math.abs(rmsDb([-.5,.5]) + 6.02) < .01)
  const samples = sampleTrace([[-63,300],[-30,600],[-6,40],[-31,420],[-90,200]])
  assert.equal(applyYells('build please now', samples), 'build please now')
})

test('yelling a whole phrase or a single word is detected without spoken commands', () => {
  const samples = sampleTrace([[-34,480],[-62,200],[-18,200],[-60,240],[-31,500]])
  assert.equal(applyYells('build please now!', samples), 'build PLEASE now!')
  const loud = sampleTrace([[-11,1200]])
  assert.equal(applyYells('no mistakes', loud), 'NO MISTAKES')
  assert.equal(applyYells('please', loud), 'PLEASE')
  assert.equal(formatSpeech(applyYells('lowercase yes', loud)), 'yes')
})

test('the detector adapts to a quieter mic and supports manual sensitivity', () => {
  const quiet = sampleTrace([[-41,600],[-25,400]])
  assert.equal(applyYells('please hurry', quiet), 'please HURRY')
  const mild = [[-21,280]]
  assert.equal(applyYells('now', sampleTrace(mild)), 'now')
  assert.equal(applyYells('now', sampleTrace(mild,7)), 'NOW')
  assert.equal(applyYells('now', sampleTrace([[-13,280]],-6)), 'now')
})

test('voice commands cover filenames, punctuation and the two-line coding challenge', () => {
  assert.equal(formatSpeech('Excel underscore A1 underscore B2'), 'Excel_A1_B2')
  assert.equal(formatSpeech('please question mark exclamation point'), 'please?!')
  assert.equal(formatSpeech('past 99 percent new line hit 100 percent'), 'past 99%\nhit 100%')
  assert.equal(formatSpeech('error four oh four'), 'error 404')
})
